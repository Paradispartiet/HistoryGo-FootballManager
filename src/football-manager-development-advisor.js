// FM AI 10.9 — current-squad individual development advice; no saved actions.
import {createManagerConsultation} from "./football-manager-consultation.js";
import {calculateIndividualCapacity,getIndividualTrack,evaluateIndividualAssignment,resolveIndividualTrainingWeek} from "./football-individual-training.js";
import {getRoleFamiliarity,recordMatchRoleUsage,applyTrainingRoleGrowth,describeRoleFamiliarity} from "./football-role-familiarity-engine.js";
import {applyMatchLoad,applyWeeklyRecovery,applyIndividualTrainingEffects,isInjured,returnToPlayAdvice} from "./football-player-condition.js";
const rows=x=>Array.isArray(x)?x:[];
const id=x=>typeof x==="string"&&x.trim().length>0;
const num=(x,a,b)=>typeof x==="number"&&Number.isFinite(x)&&x>=a&&x<=b;
const validDate=d=>Number.isSafeInteger(d?.season)&&d.season>0&&Number.isSafeInteger(d.week)&&d.week>0&&Number.isSafeInteger(d.day)&&d.day>=1&&d.day<=7;
const earlier=(a,b)=>validDate(a)&&(a.season<b.season||a.season===b.season&&(a.week<b.week||a.week===b.week&&a.day<b.day));
const stable=(a,b)=>a<b?-1:a>b?1:0;
const fitStatuses=["perfekt","god","brukbar","feilbrukt"];
const recoveryThreshold=65; // Conservative advisory policy, not a new engine limit.
function unique(list,key){
  const m=new Map(),duplicates=new Set();
  for(const x of rows(list)){const k=x?.[key];if(!id(k))continue;if(m.has(k))duplicates.add(k);else m.set(k,x);}
  for(const k of duplicates)m.delete(k);
  return m;
}
function knownCondition(c,physical,intensity){
  return c&&physical&&num(c.load,0,100)&&num(c.form,-3,3)&&Number.isSafeInteger(c.returnWeeks)&&c.returnWeeks>=0&&
    Number.isSafeInteger(c.matchesPlayed)&&c.matchesPlayed>=0&&num(c.minutesPlayed,0,Number.MAX_SAFE_INTEGER)&&
    Number.isSafeInteger(c.consecutiveFullMatches)&&c.consecutiveFullMatches>=0&&
    (c.injury==null||Number.isSafeInteger(c.injury.weeksOut)&&c.injury.weeksOut>0)&&
    physical.currentLoad===c.load&&physical.injured===isInjured(c)&&physical.recommendedMinutes===returnToPlayAdvice(c,{intensity}).recommendedMinutes;
}
function currentRoles(teamFit,roleMap,active){
  const a=rows(teamFit?.assignments).filter(x=>x?.isComplete===true);
  const seen=new Set(),duplicate=new Set(),out=new Map();
  for(const x of a){
    const playerId=x.player?.id,roleId=x.role?.id;
    if(!active.has(playerId)||!roleMap.has(roleId)||!fitStatuses.includes(x.fit?.status)||!num(x.fit?.matchScore,0,100))continue;
    if(seen.has(playerId))duplicate.add(playerId);
    seen.add(playerId);out.set(playerId,{roleId,status:x.fit.status,score:x.fit.matchScore});
  }
  for(const key of duplicate)out.delete(key);
  return out;
}
function careerFacts(row,packet,asOf){
  const h=packet?.history,review=row.decisionReview;
  const current=h?rows(review?.development).filter(p=>p.source==="football-inbox-events"&&p.opened?.season===asOf.season&&earlier(p.opened,asOf)&&["no_documented_followup","followup_recorded"].includes(p.status)):null;
  const past=row.careerMemory;
  const previous=past&&Number.isSafeInteger(past.decisions)&&past.decisions>=0&&Number.isSafeInteger(past.developmentCompleted)&&past.developmentCompleted>=0?
    {decisions:past.decisions,developmentCompleted:past.developmentCompleted,broken:Number.isSafeInteger(past.broken)&&past.broken>=0?past.broken:null}:null;
  return {currentPlans:current?.length??null,followups:current?.filter(p=>p.status==="followup_recorded").length??null,
    pending:current?.filter(p=>p.status==="no_documented_followup").length??null,
    openPromises:h?rows(h.promises).filter(p=>p.engineStatus==="active"&&p.openedSeason===asOf.season).map(p=>({remainingMinutes:p.targetMinutes-p.observedMinutes,remainingOpportunities:p.targetMatches-p.observedMatches})):null,
    previous};
}
function resolveOne({catalogue,track,player,condition,roleId,starter,staffCategories}){
  const assignment={playerId:player.id,trackId:track.id,roleId:roleId||null,attributeId:null};
  if(!evaluateIndividualAssignment({track,player,condition,roleId}).valid)return null;
  const output=resolveIndividualTrainingWeek({catalogue,assignments:[assignment],
    playersById:{[player.id]:player},conditionsById:{[player.id]:condition},staffCategories,
    playsRoleThisWeek:starter?{[player.id]:starter.roleId}:{}});
  if(output.reports.length!==1||output.reports[0].applied!==true)return null;
  return {loadDelta:output.loadDeltas[player.id]??0,rehabWeeks:output.rehabWeeks[player.id]??0,
    familiarityGain:output.familiarityGains.find(g=>g.playerId===player.id&&g.roleId===roleId)?.growth??0,
    staffSupport:output.reports[0].staffSupport,output};
}
function projectedRole({catalogue,track,player,condition,roleId,starter,staffCategories,store,matchIntensity,trainingIntensity}){
  const start=getRoleFamiliarity(store,player.id,roleId),initial={...condition,injury:condition.injury?{...condition.injury}:null};
  const run=withTraining=>{
    let c=[initial],f=store;const steps=[];
    for(let week=1;week<=3;week++){
      const before=c[0],minutes=starter?90:0;
      if(isInjured(before)||minutes>returnToPlayAdvice(before,{intensity:matchIntensity}).recommendedMinutes)break;
      c=applyMatchLoad(c,{played:minutes?[{playerId:player.id,minutes}]:[],intensity:matchIntensity});
      if(starter?.roleId===roleId)f=recordMatchRoleUsage(f,[{playerId:player.id,roleId,status:starter.status}]);
      c=applyWeeklyRecovery(c,{trainingIntensity});
      let trainingGain=0;
      if(withTraining){
        if(isInjured(c[0])||c[0].returnWeeks>0||c[0].load>=recoveryThreshold)break;
        const x=resolveOne({catalogue,track,player,condition:c[0],roleId,starter,staffCategories});
        if(!x)break;
        f=applyTrainingRoleGrowth(f,x.output.familiarityGains);
        c=applyIndividualTrainingEffects(c,{loadDeltas:x.output.loadDeltas,formDeltas:x.output.formDeltas,rehabWeeks:x.output.rehabWeeks});
        trainingGain=x.familiarityGain;
      }
      steps.push({week,minutes,trainingGain,roleFamiliarity:getRoleFamiliarity(f,player.id,roleId),load:c[0].load});
    }
    return steps;
  };
  const trained=run(true),reference=run(false),comparableWeeks=Math.min(trained.length,reference.length);
  return {start,scenarioMinutesPerWeek:starter?90:0,trained,reference,comparableWeeks,
    extraFamiliarity:comparableWeeks?trained[comparableWeeks-1].roleFamiliarity-reference[comparableWeeks-1].roleFamiliarity:null};
}
export function buildPlayerDevelopmentAdvice({snapshot,teamFit,players,conditions,roles,catalogue,assignments=[],staffCategories=[],roleFamiliarity,
  matchIntensity,trainingIntensity}={}){
  const fail=reason=>({status:"unavailable",reason,execution:false});
  if(snapshot?.version!=="fm-ai-evidence.v1"||snapshot.mode!=="read_only_simulation"||!validDate(snapshot.asOf)||
    !num(matchIntensity,0.6,1.6)||!num(trainingIntensity,0.5,1.6)||!Array.isArray(catalogue?.tracks)||!Array.isArray(assignments)||
    !Array.isArray(staffCategories)||!roleFamiliarity||typeof roleFamiliarity!=="object"||Array.isArray(roleFamiliarity))return fail("Aktivt karrieregrunnlag, treningskatalog og dokumenterte intensiteter kreves.");
  const active=unique(snapshot.evidence,"playerId"),playerMap=unique(players,"id"),conditionMap=unique(conditions,"playerId"),roleMap=unique(roles,"id");
  if(active.size!==rows(snapshot.evidence).length||!active.size)return fail("Aktiv tropp mangler eller inneholder duplikater.");
  const starters=currentRoles(teamFit,roleMap,active);
  const scheduled=unique(assignments,"playerId");
  const capacity=calculateIndividualCapacity(catalogue,{staffCategories}),reserved=assignments.length,free=Math.max(0,capacity-reserved);
  const roleTrack=catalogue.tracks.find(t=>t.requires==="role"&&t.familiarityGrowth>0);
  const recovery=catalogue.tracks.find(t=>t.requires==="none"&&t.loadDelta<0&&t.rehabWeeks===0);
  const rehab=catalogue.tracks.find(t=>t.requires==="injured"&&t.rehabWeeks>0);
  const result=[];
  for(const [playerId,row] of active){
    const player=playerMap.get(playerId),condition=conditionMap.get(playerId),packet=createManagerConsultation(snapshot,playerId,90);
    const starter=starters.get(playerId),scheduledAssignment=scheduled.get(playerId),history=careerFacts(row,packet,snapshot.asOf);
    const entry={playerId,name:row.name,starter:starter??null,history,physicalKnown:false,scheduled:scheduledAssignment?{trackId:scheduledAssignment.trackId,trackName:getIndividualTrack(catalogue,scheduledAssignment.trackId)?.name??null,roleId:scheduledAssignment.roleId??null}:null,proposal:null,priority:null,reason:null,role:null,projection:null};
    result.push(entry);
    if(!player||!knownCondition(condition,packet?.physical,matchIntensity)||row.minuteComparison?.intensity!==matchIntensity){entry.reason="Fysisk grunnlag eller aktiv spilleridentitet mangler eller er endret.";continue;}
    entry.physicalKnown=true;entry.load=condition.load;entry.recommendedMinutes=packet.physical.recommendedMinutes;
    // Use a verified current role, explicit role assignment, or documented
    // familiarity. Never invent a new role for a reserve.
    const priorRoles=[...roleMap.keys()].filter(k=>getRoleFamiliarity(roleFamiliarity,playerId,k)>0)
      .sort((a,b)=>getRoleFamiliarity(roleFamiliarity,playerId,b)-getRoleFamiliarity(roleFamiliarity,playerId,a)||stable(a,b));
    const assignedRole=scheduledAssignment&&getIndividualTrack(catalogue,scheduledAssignment.trackId)?.requires==="role"&&roleMap.has(scheduledAssignment.roleId)?scheduledAssignment.roleId:null;
    const roleId=assignedRole||starter?.roleId||priorRoles[0]||null;
    if(roleId)entry.role={roleId,name:roleMap.get(roleId).name??roleId,
      basis:assignedRole?"scheduled":starter?.roleId===roleId?"current_lineup":"recorded_familiarity",
      familiarity:describeRoleFamiliarity(getRoleFamiliarity(roleFamiliarity,playerId,roleId))};
    let track=null,priority=null,reason=null;
    if(isInjured(condition)){track=rehab;priority=0;reason="Registrert skade: vurder opptrening.";}
    else if(condition.returnWeeks>0||condition.load>=recoveryThreshold){track=recovery;priority=1;reason="Gradvis retur eller høy belastning: vurder restitusjon før ekstra rolletrening.";}
    else if(starter?.status==="feilbrukt"){reason="Rollen er registrert som feilbrukt. Vurder rolle eller posisjon før ekstra trening.";}
    else if(roleId&&roleTrack&&entry.role.familiarity.value<100){track=roleTrack;priority=history.pending>0?2:3;reason=history.pending>0?"Registrert rolletreningsplan mangler dokumentert oppfølging.":"Bygg fortrolighet i en rolle med kjent grunnlag.";}
    else reason=roleId?"Ingen ny rolletrening prioritert ut fra dette grunnlaget.":"Velg en rolle manuelt; ingen dokumentert rolle å bygge på.";
    entry.reason=reason;
    if(track){
      const x=resolveOne({catalogue,track,player,condition,roleId:track.requires==="role"?roleId:null,starter,staffCategories});
      if(x)entry.proposal={trackId:track.id,trackName:track.name,roleId:track.requires==="role"?roleId:null,
        loadDelta:x.loadDelta,rehabWeeks:x.rehabWeeks,familiarityGain:x.familiarityGain,staffSupport:x.staffSupport};
      if(x)entry.priority=priority;
    }
    if(roleId&&roleTrack&&condition.returnWeeks===0&&!isInjured(condition)&&condition.load<recoveryThreshold&&starter?.status!=="feilbrukt"&&
      (!scheduledAssignment||assignedRole)){
      entry.projection=projectedRole({catalogue,track:roleTrack,player,condition,roleId,starter,staffCategories,store:roleFamiliarity,matchIntensity,trainingIntensity});
    }
  }
  const ranked=result.filter(p=>p.proposal&&!assignments.some(a=>a?.playerId===p.playerId)).sort((a,b)=>a.priority-b.priority||
    (b.history.pending??0)-(a.history.pending??0)||(b.load??0)-(a.load??0)||
    (a.role?.familiarity.value??101)-(b.role?.familiarity.value??101)||stable(a.playerId,b.playerId));
  const planned=ranked.slice(0,free).map(p=>p.playerId);
  return {status:"development",execution:false,engineAuthority:true,asOf:{...snapshot.asOf},
    capacity:{total:capacity,reserved,free,proposed:planned.length,overCapacity:Math.max(0,reserved-capacity)},
    coverage:{active:active.size,physical:result.filter(x=>x.physicalKnown).length,role:result.filter(x=>x.role).length,history:result.filter(x=>x.history.currentPlans!==null).length},
    proposedPlayerIds:planned,players:result.sort((a,b)=>Number(planned.includes(b.playerId))-Number(planned.includes(a.playerId))||
      (a.priority??9)-(b.priority??9)||stable(a.playerId,b.playerId)),
    assumptions:{weeks:3,recoveryThreshold,matchIntensity,trainingIntensity,learningFactor:1},
    limitation:"Lesebasert rådgivning. Eksisterende treningstildelinger reserverer plass og endres ikke. Ukeeffekter kommer fra treningsmotoren; treukers rollefortrolighet er et betinget scenario med samme rollebruk (90 minutter for nåværende starter, 0 for reserve), ukentlig restitusjon og nøytral læringsfaktor. Ingen nye skader, kampresultater eller fremtidig form simuleres. Rollefortrolighet er ikke talent, generell spillerstyrke eller garantert vekst. Åpne løfter og oppfølgingsstatus endres ikke. Belastning 65 er en konservativ rådgivningsgrense valgt her, ikke en ny motoreffekt."};
}
