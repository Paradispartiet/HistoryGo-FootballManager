// Coach AI 2.2: select a specialist XI from the existing FM portfolio.
// No new match, fit, injury, familiarity or progression calculation.
import { buildLineupPortfolio } from "./football-manager-lineup-advisor.js";
import { createManagerConsultation } from "./football-manager-consultation.js";
import { summarizeLineupFamiliarity } from "./football-role-familiarity-engine.js";

export const COACH_LINEUP_VERSION="coach-dna-lineup-prototype.v1";
const policies=Object.freeze({
  "knutsen-glimt":{priorities:["pressScore","buildUpScore","widthScore"],claimIds:["K04","K02","K03"]},
  "eggen-rbk-1990s":{priorities:["familiarity","relationshipScore","depthScore"],claimIds:["E05","E04","E03"]}
});
const FIT_WINDOW=4; // authored shortlist margin, not a learned coach parameter
const FORM_WINDOW=1; // authored tolerance, in total form points across the XI
const validForm=x=>Number.isFinite(x)&&x>=-3&&x<=3;
const LOAD_CEILING=95; // conservative game-policy ceiling on projected 90-min load
const text=x=>typeof x==="string"&&x.trim().length>0;
const score=x=>Number.isFinite(x)&&x>=0&&x<=100;
const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const stable=(a,b)=>a<b?-1:a>b?1:0;
const sameDate=(a,b)=>a&&b&&["season","week","day"].every(k=>a[k]===b[k]);
const assignmentKey=x=>JSON.stringify(Object.entries(x).sort((a,b)=>stable(a[0],b[0])).map(([slot,r])=>[slot,r.playerId,r.roleId]));
const toLineup=rows=>Object.fromEntries(rows.map(r=>[r.slotId,{playerId:r.playerId,roleId:r.roleId}]));
const fitStatus=new Set(["perfekt","god","brukbar"]);

export function planCoachLineup(profileId,input={}) {
  if(!Object.hasOwn(policies,profileId))throw new RangeError("Unknown coach profile");
  if(!text(input.saveId)||!text(input.fixtureId)||!int(input.revision,0,Number.MAX_SAFE_INTEGER)||
     !int(input.asOf?.season,1,10000)||!int(input.asOf?.week,1,10000)||!int(input.asOf?.day,1,7))
    throw new TypeError("Missing save, fixture, revision or date");
  const base={version:COACH_LINEUP_VERSION,profileId,saveId:input.saveId,fixtureId:input.fixtureId,revision:input.revision,asOf:{...input.asOf},execution:false};
  const stop=(status,reason,search=null)=>({...base,status,reason,search,proposal:null});
  if(!sameDate(input.asOf,input.snapshot?.asOf)||input.snapshot?.mode!=="read_only_simulation"||input.snapshot?.version!=="fm-ai-evidence.v1")
    return stop("insufficient-evidence","Mangler et ferskt FM-evidenssnapshot.");
  const rosterRows=input.snapshot.evidence;
  if(!Array.isArray(rosterRows)||rosterRows.some(r=>!text(r?.playerId))||
     new Set(rosterRows.map(r=>r.playerId)).size!==rosterRows.length)
    return stop("insufficient-evidence","Ugyldig tropp i evidenssnapshot.");
  const roster=new Set(rosterRows.map(r=>r.playerId));
  const forms=new Map(rosterRows.filter(r=>r.condition?.source==="football-player-condition"&&validForm(r.condition.form)).map(r=>[r.playerId,r.condition.form]));
  const original=input.teamFit?.assignments;
  if(!Array.isArray(original)||original.length!==11||input.teamFit.completeCount!==11||
     input.teamFit.totalSlots!==11||!Array.isArray(input.teamFit.duplicatePlayers)||input.teamFit.duplicatePlayers.length||
     original.some(a=>!text(a?.slot?.slotId)||!text(a?.role?.id)||!roster.has(a?.player?.id)||
       a.isComplete!==true||!score(a.fit?.matchScore))||
     new Set(original.map(a=>a.slot.slotId)).size!==11||new Set(original.map(a=>a.player.id)).size!==11||
     typeof input.evaluate!=="function")return stop("insufficient-evidence","Mangler en komplett, verifiserbar startellever.");
  const rows=original.map(a=>({slotId:a.slot.slotId,playerId:a.player.id,roleId:a.role.id,position:a.slot.position}));
  const slots=new Map(rows.map(r=>[r.slotId,r]));
  const originalKey=assignmentKey(toLineup(rows));
  const allowed=input.allowedPlayerIdsBySlot;
  if(!allowed||typeof allowed!=="object"||Array.isArray(allowed)||
     Object.keys(allowed).length!==11||rows.some(r=>!Object.hasOwn(allowed,r.slotId)||!Array.isArray(allowed[r.slotId])||
       allowed[r.slotId].some(id=>!roster.has(id))||new Set(allowed[r.slotId]).size!==allowed[r.slotId].length))
    return stop("insufficient-evidence","Mangler lovlige spillervalg per posisjon.");
  if(!Array.isArray(input.lockedSlotIds)||new Set(input.lockedSlotIds).size!==input.lockedSlotIds.length||
     input.lockedSlotIds.some(id=>!slots.has(id)))return stop("insufficient-evidence","Ukjente eller dupliserte låste posisjoner.");
  if(!input.roleFamiliarity||typeof input.roleFamiliarity!=="object"||Array.isArray(input.roleFamiliarity)||
     Object.entries(input.roleFamiliarity).some(([k,v])=>!k.includes("::")||!score(v)))
    return stop("insufficient-evidence","Mangler gyldig rollefortrolighet fra karrieren.");
  const locks=new Set(input.lockedSlotIds);
  const validBySlot=new Map(rows.map(r=>[r.slotId,new Set(allowed[r.slotId])]));
  const facts=new Map(rosterRows.map(r=>[r.playerId,createManagerConsultation(input.snapshot,r.playerId,90)?.physical??null]));
  // The engine supplies eligibility, projected load and return guidance.
  function playerReady(id) {
    const p=facts.get(id), a=p?.alternative;
    return p?.injured===false&&p.recommendedMinutes>=90&&a?.eligible===true&&
      score(a.projectedLoad)&&a.projectedLoad<=LOAD_CEILING;
  }
  function legalAssignment(r,x) {
    return x?.roleId===r.roleId&&validBySlot.get(r.slotId).has(x.playerId)&&
      (!locks.has(r.slotId)||x.playerId===r.playerId)&&playerReady(x.playerId);
  }
  function structurallyValid(lineup) {
    return Object.keys(lineup).length===11&&new Set(Object.values(lineup).map(r=>r.playerId)).size===11&&
      rows.every(r=>lineup[r.slotId]?.roleId===r.roleId);
  }
  function legal(lineup) {
    return structurallyValid(lineup)&&rows.every(r=>legalAssignment(r,lineup[r.slotId]));
  }
  function permissibleSearchStep(lineup) {
    // Preserve incomplete repairs as search seeds, never add an illegal player.
    return structurallyValid(lineup)&&rows.every(r=>lineup[r.slotId].playerId===r.playerId||
      legalAssignment(r,lineup[r.slotId]));
  }
  if(rows.some(r=>locks.has(r.slotId)&&(!validBySlot.get(r.slotId).has(r.playerId)||!playerReady(r.playerId))))
    return stop("manual-review","En låst spiller mangler godkjent spillbarhet eller belastningsgrunnlag.");
  const evaluated=new Map();
  let callCount=0;
  const evaluate=lineup=>{
    const key=assignmentKey(lineup);
    // Baseline must be evaluated even where the current XI needs repair.
    if(key!==originalKey&&!permissibleSearchStep(lineup))throw new Error("Forbidden lineup");
    callCount++;
    const fit=input.evaluate(lineup);
    const assigned=fit?.assignments;
    const validAssignment=a=>{
      const slot=a?.slot?.slotId,x=lineup[slot];
      return x&&a.player?.id===x.playerId&&a.role?.id===x.roleId&&
        a.slot.position===slots.get(slot)?.position&&
        Array.isArray(a.role.validPositions)&&a.role.validPositions.includes(a.slot.position)&&
        fitStatus.has(a.fit?.status);
    };
    const suitable=Array.isArray(assigned)&&assigned.length===11&&assigned.every(validAssignment);
    evaluated.set(key,{suitable,relationshipScore:fit?.relationships?.relationshipScore});
    // Reject invalid roles/positions for alternatives; preserve baseline for
    // engine verification even if the manager's present XI contains misuse.
    if(key!==originalKey&&(!Array.isArray(assigned)||assigned.some(a=>{
      const r=slots.get(a?.slot?.slotId);return !r||(lineup[r.slotId].playerId!==r.playerId&&!validAssignment(a));
    })))throw new Error("Unsupported role fit");
    if(key===originalKey&&fit?.relationships?.relationshipScore!==input.teamFit.relationships?.relationshipScore)
      throw new Error("Stale baseline relationship evidence");
    return fit;
  };
  const portfolio=buildLineupPortfolio({snapshot:input.snapshot,teamFit:input.teamFit,evaluate,
    maxEvaluations:input.maxEvaluations??120,includeRotationCandidates:true});
  if(portfolio.status!=="portfolio")return stop("manual-review",portfolio.reason??"Lagmotoren kunne ikke verifisere grunnlaget.");
  const candidates=[];
  for(const record of portfolio.rotationCandidates) {
    const lineup=toLineup(record.lineup),key=assignmentKey(lineup);
    if(!evaluated.get(key)?.suitable||!legal(lineup)||record.blocked||record.unknown||record.overGuidance||
      record.projectionCoverage!==11||!score(record.relationshipScore))continue;
    const familiarity=summarizeLineupFamiliarity(input.roleFamiliarity,record.lineup).averageFamiliarity;
    const metrics={...record.metrics,relationshipScore:record.relationshipScore,familiarity};
    if(!Object.values(metrics).every(score))continue;
    const values=record.lineup.map(r=>forms.get(r.playerId));
    const formTotal=values.every(validForm)?Math.round(values.reduce((sum,v)=>sum+v,0)*100)/100:null;
    candidates.push({record,lineup,key,metrics,formTotal});
  }
  const search={...portfolio.search,canonicalEngineCalls:callCount,legalAlternatives:candidates.length,fitWindow:FIT_WINDOW};
  if(!candidates.length)return stop("manual-review","Ingen lovlig, verifisert ellever ble funnet innen søkebudsjettet.",search);
  const best=Math.max(...candidates.map(x=>x.record.teamScore));
  const policy=policies[profileId];
  const fitShortlist=candidates.filter(x=>x.record.teamScore>=best-FIT_WINDOW);
  // Compare only complete current evidence across all otherwise eligible XIs.
  // Missing legacy form never silently counts as zero or penalizes one candidate.
  const formComparable=fitShortlist.every(x=>x.formTotal!==null);
  const bestForm=formComparable?Math.max(...fitShortlist.map(x=>x.formTotal)):null;
  const shortlist=formComparable?fitShortlist.filter(x=>x.formTotal>=bestForm-FORM_WINDOW):fitShortlist;
  shortlist.sort((a,b)=>{
    for(const metric of policy.priorities){const diff=b.metrics[metric]-a.metrics[metric];if(diff)return diff;}
    return b.record.teamScore-a.record.teamScore||a.record.meanProjectedLoad-b.record.meanProjectedLoad||stable(a.key,b.key);
  });
  const chosen=shortlist[0], current=portfolio.current;
  const previousForms=current.lineup.map(r=>forms.get(r.playerId));
  const formEvidence={source:"football-player-condition",status:formComparable?"comparable":"insufficient-evidence",
    fitCandidates:fitShortlist.length,formCandidates:shortlist.length,window:FORM_WINDOW,
    previousTotal:previousForms.every(validForm)?Math.round(previousForms.reduce((sum,v)=>sum+v,0)*100)/100:null,
    chosenTotal:chosen.formTotal,bestTotal:bestForm};
  const changes=chosen.record.changes.map(c=>({...c,roleId:slots.get(c.slotId).roleId,
    previousFit:current.lineup.find(r=>r.slotId===c.slotId)?.fit,
    selectedFit:chosen.record.lineup.find(r=>r.slotId===c.slotId)?.fit,
    selectedProjectedLoad:facts.get(c.toId).alternative.projectedLoad}));
  return {...base,status:"proposal",search:{...search,shortlisted:shortlist.length,bestTeamScore:best},proposal:{
    lineup:chosen.lineup,players:chosen.record.lineup.map(r=>({...r,plannedMinutes:90,projectedLoad:facts.get(r.playerId).alternative.projectedLoad})),
    changes,canonicalTeamScore:chosen.record.teamScore,canonicalMetrics:chosen.metrics,formEvidence,
    priorityMetrics:[...policy.priorities],claimIds:[...policy.claimIds],
    meanProjectedLoad:chosen.record.meanProjectedLoad,plannedMinutes:990,
    previousTeamScore:current.teamScore,previousMetrics:{...current.metrics,relationshipScore:current.relationshipScore,
      familiarity:summarizeLineupFamiliarity(input.roleFamiliarity,current.lineup).averageFamiliarity},
    limitations:"Regelbasert trenerinspirert rangering, ikke lært atferd. Bevarer formasjon og roller, maks to spillerbytter i eksisterende søk. 90-minutters hypotese, ikke kampgodkjenning eller anvendt laguttak."
  }};
}
