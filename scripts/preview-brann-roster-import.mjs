// Read-only Brann rehearsal. Never writes canonical players, clubs, unlocks or saves.
// The 75 classHeight below is a shared TEST input, NOT an assessed player rating.
// Evidence remains in the research register. This does not approve publication.
import fs from "node:fs";
import { calculateTeamFit } from "../src/football-team-fit-engine.js";
import { calculateMatchStrength, createMatchdaySession, advanceMatchClock, finalizeMatchdaySession, OPPONENT_PROFILES } from "../src/football-matchday-engine.js";
import { createLeagueSeason, getNextLeagueOpponent, completeLeagueRound, createLeagueTable, normalizeLeagueSeason, resolveLeagueOutcome } from "../src/football-league-season.js";
import { HISTORICAL_OPPONENT_PROFILES } from "../src/football-historical-opponent-profiles.js";
import { createPositionEvidenceFilter } from "../src/football-brann-position-evidence.js";
import assert from "node:assert/strict";
import { normalizeAttributeCatalogue, derivePlayerAttributeIndex, calculateRoleAttributeFit, resolveAttributeToken, previewPlayerAttributeImport } from "../src/football-player-attributes.js";
import { derivePlayerAttributeIndex as deriveEffectiveIndex, derivePlayerAttributes as deriveEffectiveAttributes } from "../src/football-player-attributes-base.js";
import { listClubPoolPlayers, isSimulationReadyPlayer } from "../src/football-club-squad.js";
import { normalizeWeaknessCatalogue, identifyPlayerWeaknesses } from "../src/football-player-weaknesses.js";
const read = p => JSON.parse(fs.readFileSync(new URL("../"+p,import.meta.url),"utf8"));
assert.ok(!process.argv.includes("--write"),"This preview cannot write canonical data");
const research=read("docs/research/brann-a-team-2026-12-10.json");
const evidenceDocument=read("docs/research/brann-position-evidence-2026-12-10.json");
assert.equal(evidenceDocument.publicationAllowed,false);
const {records:BRANN_POSITION_EVIDENCE,classify:classifyBrannRolePosition,list:listBrannRoleHypotheses}=createPositionEvidenceFilter(evidenceDocument.records);
assert.throws(()=>createPositionEvidenceFilter([evidenceDocument.records[0],evidenceDocument.records[0]]),/Duplicate/);
const original=read("data/football_players.json").players;
const clubs=read("data/football_clubs.json").clubs;
const club=clubs.find(c=>c.id==="brann");
const rawAttributes=read("data/football_attributes.json");
const catalogue=normalizeAttributeCatalogue(rawAttributes);
const roles=read("data/football_roles.json").roles;
const valid=new Set(rawAttributes.attributes.map(a=>a.id));
const norm=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/ø/g,"o").replace(/æ/g,"ae").replace(/ð/g,"d").replace(/[^a-z]/g,"");
const pos=new Set(["GK","CB","LB","RB","WB","DM","CM","AM","LW","RW","ST"]);
// Natural and usable positions are hypotheses for the rehearsal where the
// source only supports a broad role. Review these before any actual import.
// Ononogbo: flank not established; neither flank is asserted to be preferred.
// Hellesøy: academy/reserve only, never a fabricated A-team appearance.
const candidates=[
[12,"simen_vidtun_nilsen","Norge",["GK"],[]],
[null,"tom_bramel","Nederland",["GK"],[]],
[36,"hakon_melas_hellesoy","Norge",["GK"],[],"academy"],
[4,"nana_kwame_boakye","Ghana",["CB"],[]],
[15,"jonas_torsvik","Norge",["LB"],[]],
[21,"neraysho_kasanwirjo","Nederland",["CB"],["DM"]],
[7,"kjartan_mar_kjartansson","Island",["CM"],["DM"]],
[18,"jacob_lungi_sorensen","Danmark",["DM"],["CM","CB"]],
[19,"eggert_aron_gudmundsson","Island",["AM"],[]],
[25,"niklas_jensen_wassberg","Norge",["CM"],[]],
[10,"kristall_mani_ingason","Island",["CM"],[]],
[22,"saevar_atli_magnusson","Island",["RW"],["ST"]],
[30,"chinedu_cyprain_ononogbo","Nigeria",["LW","RW"],[],"academy"]
];
const aliases={36:"Håkon Melås Hellesøy",4:"Nana Kwame Boakye",25:"Niklas Jensen Wassberg",10:"Kristall Máni Ingason"};
assert.equal(research.players.length,27);
assert.equal(candidates.length,13);
assert.equal(new Set(research.players.map(r=>r.number)).size,27);
assert.equal(new Set(original.map(p=>p.id)).size,original.length);
assert.equal(catalogue.attributes.length,58);
const baseline=structuredClone(original);
const before=derivePlayerAttributeIndex(baseline,{catalogue,roles});
const baselineById=new Map(baseline.map(p=>[p.id,p]));
const trial=structuredClone(baseline);
const byId=new Map(trial.map(p=>[p.id,p]));
const rawById=new Map(original.map(p=>[p.id,p]));
const pool=()=>listClubPoolPlayers({clubId:club.id,players:trial});
assert.equal(pool().length,club.playerPoolSize);
assert.equal(pool().filter(isSimulationReadyPlayer).length,club.playablePlayerPoolSize);
const plan=[];
const controlById=new Map();
for(const row of research.players){
  const e=[...research.evidence,...research.existingPlayerEvidence].filter(e=>e.number===row.number);
  assert.equal(e.length,1,"one evidence row: "+row.name);
  const claim=e[0];
  assert.match(claim.source,/^https:\/\//);
  assert.ok(claim.candidateStrengths.every(s=>valid.has(s)));
  assert.equal(new Set(claim.candidateStrengths).size,claim.candidateStrengths.length);
  let p;
  if(row.catalogueId){
    p=byId.get(row.catalogueId);
    assert.ok(p,"missing identity "+row.catalogueId);
    assert.deepEqual(rawById.get(p.id).strengths,row.rawStrengths,"raw strength drift: "+p.id);
    assert.deepEqual(rawById.get(p.id).naturalPositions,row.rawPositions,"position drift: "+p.id);
    assert.equal(p.clubAffiliations.some(a=>a.clubId==="brann"),row.review==="existing_brann_affiliation");
  }else{
    const c=candidates.find(c=>c[0]===row.number);
    assert.ok(c,"missing candidate "+row.name);
    const [,id,nationality,naturalPositions,usablePositions,relation="played_for"]=c;
    assert.ok(!byId.has(id),"duplicate candidate "+id);
    const name=aliases[row.number]||row.name;
    assert.ok(!original.some(p=>[norm(name),norm(row.name)].includes(norm(p.name))),"possible duplicate "+name);
    assert.ok([...naturalPositions,...usablePositions].every(p=>pos.has(p)));
    p={id,name,nationality,era:"modern",eraSource:"belagt",classHeight:75,classSource:"utledet",naturalPositions,usablePositions,poorFits:[],strengths:[],archetypeIds:[],archetypes:[],preferredRoles:[],needs:[],likesTactics:[],dislikesTactics:[],sourcePlaceIds:["brann_stadion"],clubStatus:{brann_stadion:"squad_profile"},clubStatusSource:{brann_stadion:"belagt"},clubAffiliations:[{clubId:"brann",relation,status:"squad_profile",source:"belagt"}],warningWhenMisused:"Prøveprofil; ikke vurdert tallnivå."};
    trial.push(p); byId.set(id,p);
  }
  const old=baselineById.get(p.id);
  const priorStrengths=[...p.strengths];
  const needsAffiliation=!!old&&!p.clubAffiliations.some(a=>a.clubId==="brann");
  if(needsAffiliation)p.clubAffiliations.push({clubId:"brann",relation:"played_for",status:"squad_profile",source:"belagt"});
  // Hold identity, position, class and affiliations fixed to isolate the
  // marginal effect of candidate traits from the effect of adding players.
  controlById.set(p.id,structuredClone(p));
  // Trial union ONLY. Existing overlay claims must not disappear during a real import.
  p.strengths=[...new Set([...priorStrengths,...claim.candidateStrengths])];
  plan.push({id:p.id,name:p.name,action:!old?"new":needsAffiliation?"add_affiliation":"retain_affiliation",priorStrengths,proposedStrengths:claim.candidateStrengths,trialStrengths:p.strengths,source:claim.strengthSource||claim.source,requiresReview:true});
}
assert.equal(new Set(plan.map(p=>p.id)).size,27);
assert.equal(BRANN_POSITION_EVIDENCE.length,plan.length);
assert.equal(new Set(BRANN_POSITION_EVIDENCE.map(p=>p.id)).size,plan.length);
assert.deepEqual(new Set(BRANN_POSITION_EVIDENCE.map(p=>p.id)),new Set(plan.map(p=>p.id)));
const roleById=new Map(roles.map(r=>[r.id,r]));
const evidenceById=new Map(BRANN_POSITION_EVIDENCE.map(p=>[p.id,p]));
for(const evidence of BRANN_POSITION_EVIDENCE){
  const positions=[...evidence.supported,...evidence.conditional];
  assert.ok(positions.length>0&&positions.every(p=>pos.has(p)));
  assert.equal(new Set(positions).size,positions.length);
  assert.ok(evidence.sources.length>0&&evidence.sources.every(s=>s.startsWith("https://")));
  assert.equal(evidence.researchStatus,"pending_independent_source_approval");
}
for(const [id,role,position,expected] of [
  ["leo_cornic","free_creator","RW","excluded"],
  ["vetle_dragsnes","inverted_winger","LW","excluded"],
  ["ulrik_mathisen","pressing_forward","ST","excluded"],
  ["sondre_tronstad","libero","CB","excluded"],
  ["leo_cornic","inverted_fullback","RB","supported_research"],
  ["kristian_eriksen","advanced_forward","ST","supported_research"],
  ["julian_laegreid","wide_dribbler","LW","conditional_research"],
  ["unknown","wide_dribbler","LW","excluded"]
])assert.equal(classifyBrannRolePosition(id,roleById.get(role),position),expected,id+" "+role+" "+position);
assert.equal(trial.length,original.length+13);
assert.equal(pool().length,club.playerPoolSize+24);
// Check the real production path independently. Some historical source layers
// deliberately replace raw strengths; never change their precedence globally.
// Candidate claims must be applied AFTER those layers in a future reviewed import.
const runtimeTrial=structuredClone(trial);
const runtimeResult=derivePlayerAttributeIndex(runtimeTrial,{catalogue,roles});
const runtimeById=new Map(runtimeTrial.map(p=>[p.id,p]));
// Evaluate the proposed post-source union only in this read-only experiment.
// The baseline already contains all existing runtime source overlays.
const result=deriveEffectiveIndex(trial,{catalogue,roles});
// Rehearse the intended production-compatible sequence from raw identities,
// not the already merged experimental objects. Explicit source additions
// are still unapproved, and no catalogue file may be written.
const rawInput=trial.map(p=>rawById.has(p.id)
  ? {...structuredClone(rawById.get(p.id)),clubAffiliations:structuredClone(p.clubAffiliations)}
  : structuredClone(controlById.get(p.id)));
const rawSnapshot=structuredClone(rawInput);
const candidateAdditions=new Map(plan.map(p=>[p.id,p.proposedStrengths]));
const previewOptions={catalogue,roles,referenceScaling:before.scaling,candidateAdditions};
const safe=previewPlayerAttributeImport(rawInput,previewOptions);
const safeById=new Map(safe.players.map(p=>[p.id,p]));
assert.deepEqual(rawInput,rawSnapshot,"preview mutated raw inputs");
assert.equal(safe.publicationAllowed,false);
assert.throws(()=>previewPlayerAttributeImport(rawInput,{catalogue,roles}),/reference calibration/);
assert.throws(()=>previewPlayerAttributeImport(rawInput,{...previewOptions,candidateAdditions:new Map([["__missing__",["pace"]]])}),/Invalid candidate/);
assert.throws(()=>previewPlayerAttributeImport(rawInput,{...previewOptions,candidateAdditions:new Map([[plan[0].id,["__invalid__"]]])}),/Invalid candidate/);
const safeAgain=previewPlayerAttributeImport(rawInput,previewOptions);
assert.deepEqual(safeAgain,safe,"repeat preview not deterministic");
const safeChangedOther=[];
const safeConflicts=[];
const wc=normalizeWeaknessCatalogue({...read("data/football_player_weaknesses.json"),attributes:rawAttributes.attributes,positionDemands:rawAttributes.positionDemands});
const changedOther=[];
const fixedScaleChangedOther=[];
const bandOnlyChangedOther=[];
const percentileOnlyChangedOther=[];
const effectiveScalingChanged=before.scaling.low!==result.scaling.low||before.scaling.high!==result.scaling.high||JSON.stringify(before.scaling.classBand)!==JSON.stringify(result.scaling.classBand);
const fixedOptions={catalogue,roles,scaling:before.scaling};
const bandOptions={catalogue,roles,scaling:{...before.scaling,classBand:result.scaling.classBand}};
const percentileOptions={catalogue,roles,scaling:{...before.scaling,low:result.scaling.low,high:result.scaling.high}};
const differences=(a,b)=>catalogue.attributes.filter(k=>a.values[k.id]!==b.values[k.id]).length;
const driftCounts={dynamic:0,fixed:0,classBandOnly:0,percentilesOnly:0};
const driftExamples=[];
const touched=new Set(plan.map(r=>r.id));
for(const old of baseline){
  const now=byId.get(old.id);
  assert.ok(now);
  assert.deepEqual(now.naturalPositions,old.naturalPositions,"existing position changed "+old.id);
  assert.deepEqual(now.sourcePlaceIds,old.sourcePlaceIds,"existing discovery places changed "+old.id);
  assert.ok(old.clubAffiliations.every(a=>now.clubAffiliations.some(b=>JSON.stringify(a)===JSON.stringify(b))),"historical affiliation removed "+old.id);
  assert.ok(old.strengths.every(s=>now.strengths.includes(s)),"prior effective strength lost "+old.id);
  if(!touched.has(old.id)){
    const prior=before.profiles[old.id];
    if(JSON.stringify(prior)!==JSON.stringify(safe.profiles[old.id]))safeChangedOther.push(old.id);
    const dynamic= result.profiles[old.id];
    const fixed=deriveEffectiveAttributes(now,fixedOptions);
    const band=deriveEffectiveAttributes(now,bandOptions);
    const percentiles=deriveEffectiveAttributes(now,percentileOptions);
    const d=differences(prior,dynamic), f=differences(prior,fixed), b=differences(prior,band), q=differences(prior,percentiles);
    if(d)changedOther.push(old.id);
    if(f)fixedScaleChangedOther.push(old.id);
    if(b)bandOnlyChangedOther.push(old.id);
    if(q)percentileOnlyChangedOther.push(old.id);
    driftCounts.dynamic+=d;driftCounts.fixed+=f;driftCounts.classBandOnly+=b;driftCounts.percentilesOnly+=q;
    if(d&&driftExamples.length<8)driftExamples.push({playerId:old.id,changedAttributes:d,examples:catalogue.attributes.filter(k=>prior.values[k.id]!==dynamic.values[k.id]).slice(0,4).map(k=>({attribute:k.id,original:prior.values[k.id],dynamic:dynamic.values[k.id],fixed:fixed.values[k.id]}))});
  }
}
for(const row of plan){
  const p=byId.get(row.id);
  const values=result.profiles[row.id].values;
  assert.ok(catalogue.attributes.every(a=>Number.isFinite(values[a.id])&&values[a.id]>=1&&values[a.id]<=20),"bad profile "+row.id);
  assert.ok(row.trialStrengths.every(s=>p.strengths.includes(s)),"preview union lost trial strengths "+row.id);
  const production=runtimeById.get(row.id);
  row.productionMissingStrengths=row.trialStrengths.filter(s=>!production.strengths.includes(s));
  row.productionMissingPriorStrengths=row.priorStrengths.filter(s=>!production.strengths.includes(s));
  row.productionMissingClaimProvenance=row.proposedStrengths.filter(s=>runtimeResult.profiles[row.id].provenance[resolveAttributeToken(catalogue,s)]!=="belagt");
  row.productionReady=false;
  row.requiresPostSourceAddition=row.productionMissingStrengths.length>0||row.productionMissingClaimProvenance.length>0;
  row.derivedWeaknessCount=identifyPlayerWeaknesses(p,{roles,catalogue:wc}).length;
  const fixed={catalogue,roles,scaling:before.scaling};
  const control=deriveEffectiveAttributes(controlById.get(row.id),fixed);
  const treatment=deriveEffectiveAttributes(p,fixed);
  const directIds=[...new Set(row.proposedStrengths.map(s=>resolveAttributeToken(catalogue,s)))];
  assert.ok(directIds.every(Boolean),"unmapped proposed strength "+row.id);
  row.claimEffects=directIds.map(id=>({
    attribute:id,
    before:control.values[id],
    after:treatment.values[id],
    delta:treatment.values[id]-control.values[id],
    alreadySourced:control.provenance[id]==="belagt",
    trialProvenance:treatment.provenance[id],
    independentlyVerifiedNumericRating:false
  }));
  assert.ok(row.claimEffects.every(e=>e.trialProvenance==="belagt"),"trait missing from engine provenance "+row.id);
  assert.ok(row.claimEffects.every(e=>e.delta>=0),"candidate trait unexpectedly lowers direct attribute "+row.id);
  row.changedAttributesAtFixedScale=catalogue.attributes.filter(a=>control.values[a.id]!==treatment.values[a.id]).length;
  row.roleEffects=roles.filter(role=>role.validPositions?.some(pos=>[...p.naturalPositions,...p.usablePositions].includes(pos))).map(role=>{
    const previous=calculateRoleAttributeFit(control,role,catalogue);
    const next=calculateRoleAttributeFit(treatment,role,catalogue);
    return {role:role.id,before:previous,after:next,delta:previous===null||next===null?null:next-previous};
  }).filter(r=>r.delta!==null);
  // Source claims are qualitative; these are engine-derived preview values.
  // A zero delta is useful evidence of a duplicate claim, rounding or a cap,
  // not a reason to increase the rating by hand.
  const safePlayer=safeById.get(row.id);
  const safeProfile=safe.profiles[row.id];
  if(!row.trialStrengths.every(s=>safePlayer.strengths.includes(s))||
     directIds.some(id=>safeProfile.provenance[id]!=="belagt"))safeConflicts.push(row.id);
  assert.deepEqual(safeProfile,treatment,"preview API differs from isolated treatment "+row.id);
  // Club-specific positional evidence filters hypotheses; it does not modify
  // attributes, inherited positions, preferredRoles or the match engine.
  const strict=listBrannRoleHypotheses(row.id,roles);
  const all=listBrannRoleHypotheses(row.id,roles,{includeConditional:true});
  const evidence=evidenceById.get(row.id);
  assert.ok(strict.every(r=>r.evidence==="supported_research"));
  assert.ok(all.every(r=>r.publicationAllowed===false));
  assert.ok(all.length>=strict.length);
  row.clubPositionEvidence={supported:evidence.supported,conditional:evidence.conditional,rosterStatus:evidence.rosterStatus};
  row.clubRoleHypotheses=all.map(h=>{
    const role=roleById.get(h.roleId);
    const previous=calculateRoleAttributeFit(control,role,catalogue);
    const next=calculateRoleAttributeFit(treatment,role,catalogue);
    return {...h,before:previous,after:next,delta:previous===null||next===null?null:next-previous};
  });
  row.excludedInheritedRoles=row.roleEffects.filter(r=>!all.some(h=>h.roleId===r.role)).map(r=>r.role);
  // Sensitivity experiment, NOT individual class ratings. Use the same
  // class hypotheses for all players; never write them to the catalogue.
  const {low,high}=before.scaling.classBand;
  const levels=[low,Math.round((low+high)/2),high];
  const levelProfiles=levels.map(classHeight=>deriveEffectiveAttributes({...p,classHeight},fixed));
  for(const a of catalogue.attributes) {
    assert.ok(levelProfiles.every(x=>Number.isFinite(x.values[a.id])));
    assert.ok(levelProfiles[0].values[a.id]<=levelProfiles[1].values[a.id]&&levelProfiles[1].values[a.id]<=levelProfiles[2].values[a.id],"nonmonotonic sensitivity "+row.id+" "+a.id);
  }
  row.levelSensitivity={hypothetical:true,levels,attributesWithLevelEffect:catalogue.attributes.filter(a=>levelProfiles[0].values[a.id]!==levelProfiles[2].values[a.id]).length,roleScenarios:strict.map(h=>({roleId:h.roleId,position:h.position,fits:levelProfiles.map(x=>calculateRoleAttributeFit(x,roleById.get(h.roleId),catalogue))}))};
  row.fixedScaleOnly=true;
  row.previewOnly=true;
}
assert.equal(plan.filter(p=>p.proposedStrengths.length).length,26);
assert.equal(plan.reduce((n,p)=>n+p.proposedStrengths.length,0),47);
assert.deepEqual(original,read("data/football_players.json").players,"raw catalogue changed");
const allEffects=plan.flatMap(p=>p.claimEffects);
const productionConflicts=plan.filter(p=>p.requiresPostSourceAddition).map(p=>({id:p.id,missing:p.productionMissingStrengths,missingPrior:p.productionMissingPriorStrengths,missingProvenance:p.productionMissingClaimProvenance}));
const scaleDiagnostic={baseline:before.scaling,dynamic:result.scaling,unrelatedPlayerChanges:{dynamic:changedOther.length,fixed:fixedScaleChangedOther.length,classBandOnly:bandOnlyChangedOther.length,percentilesOnly:percentileOnlyChangedOther.length},unrelatedAttributeChanges:driftCounts,examples:driftExamples};
const positionSummary={researchProfiles:BRANN_POSITION_EVIDENCE.length,withSupportedPositions:BRANN_POSITION_EVIDENCE.filter(r=>r.supported.length).length,conditionalOnly:BRANN_POSITION_EVIDENCE.filter(r=>!r.supported.length).map(r=>r.id),supportedRolePositionPairs:plan.flatMap(r=>r.clubRoleHypotheses).filter(r=>r.evidence==="supported_research").length,conditionalRolePositionPairs:plan.flatMap(r=>r.clubRoleHypotheses).filter(r=>r.evidence==="conditional_research").length,excludedInheritedRoles:plan.reduce((n,r)=>n+r.excludedInheritedRoles.length,0),canonicalChanges:0,publicationAllowed:false};
// Formation rehearsal only: no current eligibility or lineup recommendation.
// One player per slot; maximize coverage, then minimize conditional positions,
// then maximize role fit. DP over the 11 slots avoids greedy duplicate picks.
function previewFormation(slots,includeConditional){
  const options=plan.filter(p=>p.clubPositionEvidence.rosterStatus==="club_listed").map(p=>({
    id:p.id, roles:p.clubRoleHypotheses.filter(r=>r.after!==null&&(includeConditional||r.evidence==="supported_research"))
  }));
  const better=(a,b)=>!b||a.conditional<b.conditional||(a.conditional===b.conditional&&a.fit>b.fit);
  let dp=new Map([[0,{conditional:0,fit:0,picks:[]}]]);
  for(const p of options){
    const next=new Map(dp);
    for(const [mask,entry] of dp)for(let i=0;i<slots.length;i++){
      if(mask&(1<<i))continue;
      for(const role of p.roles.filter(r=>r.position===slots[i])){
        const candidate={conditional:entry.conditional+(role.evidence==="conditional_research"?1:0),fit:entry.fit+role.after,picks:[...entry.picks,{slot:i,position:slots[i],playerId:p.id,roleId:role.roleId,evidence:role.evidence,fit:role.after}]};
        const key=mask|(1<<i);
        if(better(candidate,next.get(key)))next.set(key,candidate);
      }
    }
    dp=next;
  }
  const filled=mask=>mask.toString(2).replace(/0/g,"").length;
  const best=[...dp.entries()].sort((a,b)=>filled(b[0])-filled(a[0])||a[1].conditional-b[1].conditional||b[1].fit-a[1].fit)[0];
  const picks=best[1].picks.sort((a,b)=>a.slot-b.slot);
  assert.equal(new Set(picks.map(p=>p.playerId)).size,picks.length);
  assert.equal(new Set(picks.map(p=>p.slot)).size,picks.length);
  for(const p of picks){
    assert.equal(classifyBrannRolePosition(p.playerId,roleById.get(p.roleId),p.position),p.evidence);
    assert.ok(includeConditional||p.evidence==="supported_research");
  }
  return {filled:picks.length,conditional:best[1].conditional,unfilled:slots.map((position,slot)=>({position,slot})).filter(s=>!picks.some(p=>p.slot===s.slot)),picks,publicationAllowed:false};
}
const formationFixtures=[
  ["4-3-3",["GK","LB","CB","CB","RB","DM","CM","CM","LW","ST","RW"]],
  ["4-2-3-1",["GK","LB","CB","CB","RB","DM","DM","LW","AM","RW","ST"]],
  ["4-4-2",["GK","LB","CB","CB","RB","LW","CM","CM","RW","ST","ST"]]
].map(([formation,slots])=>{
  const strict=previewFormation(slots,false),conditional=previewFormation(slots,true);
  assert.ok(conditional.filled>=strict.filled);
  assert.equal(strict.conditional,0);
  assert.deepEqual(previewFormation(slots,true),conditional,"non-deterministic lineup");
  return {formation,strict,conditional};
});
// Controlled first-period tests using actual team-fit and matchday engines.
// Freeze the same XI, slots, role IDs, opponent, tactic, score and session ID
// across control/treatment. Only candidate strengths and their derived profiles
// change. Results are not predictions of real Brann matches.
const formationData=read("data/football_formations.json").formations;
const tactics=read("data/football_tactics.json").tactics;
const controlPreview=previewPlayerAttributeImport(rawInput,{catalogue,roles,referenceScaling:before.scaling});
const controlPlayers=new Map(controlPreview.players.map(p=>[p.id,p]));
const matchMetrics=["pressScore","depthScore","widthScore","balanceScore","buildUpScore","restDefenseScore"];
const matchFixtures=[];
const fullMatchFixtures=[];
const seasonFixtures=[];
const leagueData=read("data/football_clubs.json");
const topTier=leagueData.tiers.find(t=>t.level===1);
const leagueClubs=leagueData.clubs.filter(c=>c.tier===topTier.id);
assert.equal(leagueClubs.length,16);
assert.equal(club.tier,topTier.id);
// Re-seed each period independently so a variable number of random draws in
// one period does not shift the random stream for subsequent periods.
// Scoped synchronous override in this Node-only research process.
function withSeed(seed,fn){
  const originalRandom=Math.random;
  let state=seed>>>0;
  Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  try{return fn();}finally{Math.random=originalRandom;}
}
function fullMatch(fit,formation,tactic,opponent,seed){
  let session=withSeed(seed,()=>createMatchdaySession({teamFit:fit,formation,tactic,opponent,activeClassifications:[],roles}));
  session.id="brann-full:"+formation.id+":"+tactic.id+":"+opponent.id+":"+seed;
  session.score={for:0,against:0};
  assert.notEqual(session.matchClockVersion,2,"This rehearsal uses the legacy full-match clock; fine-clock requires explicit decisions");
  const periods=session.events.length+1;
  assert.ok(periods>0&&periods<=18);
  for(let i=0;i<periods;i++){
    session=withSeed(seed+i+1,()=>advanceMatchClock(session));
    assert.equal(session.timeline.length,i+1,"clock did not advance");
  }
  const result=withSeed(seed+periods+1,()=>finalizeMatchdaySession(session));
  assert.ok(result);
  assert.deepEqual(result.score,session.score,"final score differs from played score");
  for(const side of ["for","against"]){
    const sum=session.timeline.reduce((n,p)=>n+p.expectedGoals[side],0);
    assert.ok(Number.isFinite(sum)&&sum>=0);
    assert.ok(Math.abs(result.expectedGoals[side]-Math.round(sum*100)/100)<0.001,"xG ledger mismatch "+side);
  }
  assert.equal(result.outcome,result.score.for>result.score.against?"win":result.score.for<result.score.against?"loss":"draw");
  return {score:result.score,xg:result.expectedGoals,outcome:result.outcome,periods};
}
for(const fixture of formationFixtures){
  const formation=formationData.find(f=>f.id===fixture.formation);
  assert.ok(formation?.slots?.length===11);
  assert.equal(fixture.conditional.filled,11,"incomplete research XI");
  const lineup={};
  for(const pick of fixture.conditional.picks){
    const slot=formation.slots[pick.slot];
    assert.equal(slot.position,pick.position,"fixture/formation mismatch");
    lineup[slot.slotId]={playerId:pick.playerId,roleId:pick.roleId};
  }
  // Preserve all inherited position tags in both arms; the research filter
  // supplies the same position permission to both, not a hidden attribute lift.
  const makePlayers=(byId,profiles)=>fixture.conditional.picks.map(p=>({...structuredClone(byId.get(p.playerId)),attributes:structuredClone(profiles[p.playerId])}));
  const arms=[makePlayers(controlPlayers,controlPreview.profiles),makePlayers(safeById,safe.profiles)];
  assert.deepEqual(arms[0].map(p=>p.id),arms[1].map(p=>p.id));
  for(const tacticId of ["wide_fast_433","central_possession_4231","midfield_press_trap"]){
    const tactic=tactics.find(t=>t.id===tacticId);
    assert.ok(tactic,"missing tactic "+tacticId);
    const fits=arms.map(players=>calculateTeamFit({lineup,formation,tactic,players,roles}));
    for(const fit of fits){assert.equal(fit.completeCount,11);assert.equal(fit.duplicatePlayers.length,0);}
    for(const opponent of HISTORICAL_OPPONENT_PROFILES){
      const paired=fits.map(fit=>{
        const strength=calculateMatchStrength({teamFit:fit,formation});
        for(const metric of matchMetrics){
          assert.ok(Number.isFinite(fit.metrics[metric]));
          assert.equal(strength.tacticalProfile[metric],fit.metrics[metric]);
        }
        const session=createMatchdaySession({teamFit:fit,formation,tactic,opponent,activeClassifications:[],roles});
        session.id="brann-rehearsal:"+formation.id+":"+tacticId+":"+opponent.id;
        session.score={for:0,against:0};
        assert.equal(new Set(session.lineupSnapshot.map(p=>p.playerId)).size,11);
        const first=advanceMatchClock(session);
        const period=first.timeline[0];
        assert.ok(period&&Number.isFinite(period.expectedGoals.for)&&Number.isFinite(period.expectedGoals.against));
        return {metrics:Object.fromEntries(matchMetrics.map(m=>[m,fit.metrics[m]])),xg:period.expectedGoals,phase:period.tacticalPhase?.situation||null};
      });
      // Two full matches per arm, using common initial random streams and
      // the same no-intervention policy. This is not a realistic match forecast.
      for(const seed of [20261211,20261212]){
        const full=fits.map(fit=>fullMatch(fit,formation,tactic,opponent,seed));
        if(fullMatchFixtures.length===0){
          assert.deepEqual(fullMatch(fits[0],formation,tactic,opponent,seed),full[0],"seeded match not repeatable");
        }
        fullMatchFixtures.push({formation:formation.id,tactic:tacticId,opponent:opponent.id,seed,control:full[0],treatment:full[1],scoreChanged:JSON.stringify(full[0].score)!==JSON.stringify(full[1].score),xgChanged:JSON.stringify(full[0].xg)!==JSON.stringify(full[1].xg)});
      }
      matchFixtures.push({formation:formation.id,tactic:tacticId,opponent:opponent.id,control:paired[0],treatment:paired[1],metricChanged:matchMetrics.some(m=>paired[0].metrics[m]!==paired[1].metrics[m]),xgChanged:JSON.stringify(paired[0].xg)!==JSON.stringify(paired[1].xg)});
    }
  }
}
const matchSummary={researchOnly:true,firstPeriodOnly:true,pairs:matchFixtures.length,engineRuns:matchFixtures.length*2,pairsWithMetricChange:matchFixtures.filter(m=>m.metricChanged).length,pairsWithXgChange:matchFixtures.filter(m=>m.xgChanged).length,publicationAllowed:false};
assert.equal(matchFixtures.length,3*3*HISTORICAL_OPPONENT_PROFILES.length);
// Real league state, catalogue participants and 30-round schedule.
// Generic opponent styles are assigned deterministically as test fixtures,
// NOT claims about the clubs' actual tactics. Keep same fixtures and style
// mapping in each arm. No manager interventions, fatigue or transfer updates.
for(const fixture of formationFixtures){
  const formation=formationData.find(f=>f.id===fixture.formation);
  const lineup=Object.fromEntries(fixture.conditional.picks.map(p=>[formation.slots[p.slot].slotId,{playerId:p.playerId,roleId:p.roleId}]));
  const tacticId={"4-3-3":"wide_fast_433","4-2-3-1":"central_possession_4231","4-4-2":"midfield_press_trap"}[fixture.formation];
  const tactic=tactics.find(t=>t.id===tacticId);
  const arms=[[controlPlayers,controlPreview.profiles],[safeById,safe.profiles]].map(([players,profiles])=>calculateTeamFit({lineup,formation,tactic,roles,players:fixture.conditional.picks.map(p=>({...structuredClone(players.get(p.playerId)),attributes:structuredClone(profiles[p.playerId])}))}));
  for(const fit of arms){assert.equal(fit.completeCount,11);assert.equal(fit.duplicatePlayers.length,0);}
  for(const seed of [20261211,20261212]){
    const fresh=()=>createLeagueSeason({managerClub:club,opponents:leagueClubs,tier:topTier,seed:"brann-season-"+seed});
    let seasons=[fresh(),fresh()];
    assert.deepEqual(seasons[0].fixtures,seasons[1].fixtures);
    const matches=[];
    for(let round=1;round<=30;round++){
      const rivals=seasons.map(getNextLeagueOpponent);
      assert.deepEqual(rivals[0],rivals[1]);
      const rival=rivals[0];
      const index=leagueClubs.findIndex(c=>c.id===rival.id);
      assert.ok(index>=0);
      const style=OPPONENT_PROFILES[index%OPPONENT_PROFILES.length];
      const opponent={...style,...rival,baseStyleId:style.id};
      const results=arms.map(fit=>fullMatch(fit,formation,tactic,opponent,seed+round*100));
      seasons=seasons.map((season,i)=>completeLeagueRound(season,results[i]));
      matches.push({round,opponent:rival.id,venue:rival.homeAway,fixtureId:rival.matchId,control:results[0],treatment:results[1]});
    }
    const tables=seasons.map(season=>{
      assert.equal(season.status,"completed");
      assert.equal(season.completedMatchIds.length,240);
      assert.equal(new Set(season.completedMatchIds).size,240);
      assert.equal(getNextLeagueOpponent(season),null);
      assert.deepEqual(normalizeLeagueSeason(JSON.parse(JSON.stringify(season))),season);
      const table=createLeagueTable(season);
      assert.equal(table.length,16);
      assert.ok(table.every(r=>r.played===30&&r.points===3*r.won+r.drawn&&r.goalDifference===r.goalsFor-r.goalsAgainst));
      assert.equal(table.reduce((n,r)=>n+r.won,0),table.reduce((n,r)=>n+r.lost,0));
      assert.equal(table.reduce((n,r)=>n+r.goalsFor,0),table.reduce((n,r)=>n+r.goalsAgainst,0));
      return {manager:table.find(r=>r.isManager),outcome:resolveLeagueOutcome(season)};
    });
    assert.equal(matches.filter(m=>m.venue==="home").length,15);
    assert.equal(matches.filter(m=>m.venue==="away").length,15);
    assert.equal(new Set(matches.map(m=>m.opponent)).size,15);
    for(const [i,key] of ["control","treatment"].entries()){
      const row=tables[i].manager;
      assert.equal(row.goalsFor,matches.reduce((n,m)=>n+m[key].score.for,0));
      assert.equal(row.goalsAgainst,matches.reduce((n,m)=>n+m[key].score.against,0));
      assert.equal(row.points,matches.reduce((n,m)=>n+(m[key].outcome==="win"?3:m[key].outcome==="draw"?1:0),0));
    }
    seasonFixtures.push({formation:fixture.formation,tactic:tacticId,seed,control:tables[0],treatment:tables[1],matches});
  }
}
const seasonSummary={researchOnly:true,opponentStyles:"generic_test_mapping",pairedSeasons:seasonFixtures.length,seasons:seasonFixtures.length*2,managerMatches:seasonFixtures.length*60,leagueFixtures:seasonFixtures.length*480,publicationAllowed:false};
assert.equal(seasonFixtures.length,6);
const fullMatchSummary={researchOnly:true,clock:"legacy_periods",policy:"no_manager_intervention",pairs:fullMatchFixtures.length,completeMatches:fullMatchFixtures.length*2,periods:fullMatchFixtures.reduce((n,f)=>n+f.control.periods+f.treatment.periods,0),scoreChangedPairs:fullMatchFixtures.filter(f=>f.scoreChanged).length,xgChangedPairs:fullMatchFixtures.filter(f=>f.xgChanged).length,publicationAllowed:false};
assert.equal(fullMatchFixtures.length,matchFixtures.length*2);
const levelSummary={hypothetical:true,players:plan.length,profiles:plan.length*3,attributeCalculations:plan.length*3*catalogue.attributes.length,roleScenarios:plan.reduce((n,r)=>n+r.levelSensitivity.roleScenarios.length*3,0),approvedIndividualRatings:0};
const summary={qualitativeClaims:allEffects.length,alreadySourced:allEffects.filter(e=>e.alreadySourced).length,positiveDirectDeltas:allEffects.filter(e=>e.delta>0).length,zeroDirectDeltas:allEffects.filter(e=>e.delta===0).length,profilesWithChangedAttributes:plan.filter(p=>p.changedAttributesAtFixedScale>0).length,profilesWithRoleFitChange:plan.filter(p=>p.roleEffects.some(r=>r.delta!==0)).length,independentlyVerifiedNumericRatings:0,globalScalingChanged:effectiveScalingChanged};
console.log(JSON.stringify({traitImpact:summary,positionSummary,levelSummary,formationFixtures,matchSummary,matchFixtures,fullMatchSummary,fullMatchFixtures,seasonSummary,seasonFixtures,scaleDiagnostic,safePreview:{unrelatedProfilesChanged:safeChangedOther.length,sourceConflicts:safeConflicts,repeatDeterministic:true,rawInputsUnchanged:true,profiles:plan.length,publicationAllowed:false},mode:"read-only post-source preview, NOT production import",productionConflicts,productionImportReady:false,canonicalWrites:0,roster:plan.length,newIdentities:plan.filter(p=>p.action==="new").length,affiliationAdds:plan.filter(p=>p.action==="add_affiliation").length,poolBefore:club.playerPoolSize,poolAfter:pool().length,numericProfiles:plan.length,withEffectiveStrengths:plan.filter(p=>p.trialStrengths.length).length,derivedWeaknessProfiles:plan.filter(p=>p.derivedWeaknessCount>0).length,unrelatedNumericChangeCount:changedOther.length,publicationBlocked:true,plan},null,2));
assert.equal(fixedScaleChangedOther.length,0,"even a fixed calibration changes unrelated player attributes");
assert.equal(safeChangedOther.length,0,"preview API changes unrelated profiles");
assert.equal(safeConflicts.length,0,"preview API loses source claims");
// The dynamic production path remains a mandatory failure until the import is
// truly safe; the fixed-scale diagnostic is evidence, not production approval.
if(changedOther.length>0||productionConflicts.length>0)console.error("PRODUCTION BLOCKED: dynamic scaling and/or source precedence requires a reviewed migration.");
// A diagnostic run may pass while listing conflicts; the readiness mode must not.
if(process.argv.includes("--require-import-ready")) assert.fail("Research is provisional; review claims and implement production post-source addition first");
