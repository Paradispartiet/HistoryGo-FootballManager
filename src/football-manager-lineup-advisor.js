// FM 10.5: compare one explicit swap, same formation/roles/tactic.
// No mutation, match simulation, optimization or automatic selection.
import {createManagerConsultation} from "./football-manager-consultation.js";
const rows=x=>Array.isArray(x)?x:[];
const id=x=>typeof x==="string"&&x.trim().length>0;
const score=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=100;
const keys=["balanceScore","widthScore","depthScore","buildUpScore","pressScore","restDefenseScore"];
const round=x=>Math.round(x*100)/100;
function uniqueRoster(snapshot){
  if(snapshot?.version!=="fm-ai-evidence.v1"||snapshot.mode!=="read_only_simulation"||!snapshot.asOf)return null;
  const roster=new Map();
  for(const row of rows(snapshot.evidence)){
    if(!id(row?.playerId)||roster.has(row.playerId))return null;
    roster.set(row.playerId,row);
  }
  return roster;
}
function fitRows(fit){
  if(fit?.completeCount!==11||fit.totalSlots!==11||!Array.isArray(fit.duplicatePlayers)||fit.duplicatePlayers.length||
    !score(fit.teamScore)||!keys.every(k=>score(fit.metrics?.[k])))return null;
  const result=rows(fit.assignments).map(a=>({slotId:a?.slot?.slotId,position:a?.slot?.position,playerId:a?.player?.id,
    roleId:a?.role?.id,fit:a?.fit?.matchScore,complete:a?.isComplete===true}));
  if(result.length!==11||!result.every(r=>r.complete&&id(r.slotId)&&id(r.position)&&id(r.playerId)&&id(r.roleId)&&score(r.fit))||
    new Set(result.map(r=>r.slotId)).size!==11||new Set(result.map(r=>r.playerId)).size!==11)return null;
  return result;
}
function lineup(rows){return Object.fromEntries(rows.map(r=>[r.slotId,{playerId:r.playerId,roleId:r.roleId}]));}
function matches(actual,expected){
  return actual&&actual.length===expected.length&&expected.every(x=>actual.some(y=>y.slotId===x.slotId&&y.position===x.position&&y.playerId===x.playerId&&y.roleId===x.roleId));
}
function sameFit(a,b){
  return a.teamScore===b.teamScore&&keys.every(k=>a.metrics[k]===b.metrics[k])&&
    fitRows(a)?.every(x=>fitRows(b)?.some(y=>y.slotId===x.slotId&&y.playerId===x.playerId&&y.roleId===x.roleId&&y.fit===x.fit));
}
export function getLineupAdvisorOptions(snapshot,teamFit){
  const roster=uniqueRoster(snapshot),starters=fitRows(teamFit);
  if(!roster||!starters||starters.some(r=>!roster.has(r.playerId)))return null;
  const used=new Set(starters.map(r=>r.playerId));
  return {slots:starters.map(r=>({slotId:r.slotId,position:r.position,playerId:r.playerId,name:roster.get(r.playerId).name,roleId:r.roleId})),
    candidates:[...roster.values()].filter(r=>!used.has(r.playerId)).map(r=>({playerId:r.playerId,name:r.name}))};
}
function playerDose(snapshot,playerId,minutes){
  const p=createManagerConsultation(snapshot,playerId,minutes),c=p?.physical,a=c?.alternative;
  let status="unknown";
  if(c){
    if(minutes>0&&c.injured)status="blocked";
    else if(minutes>c.recommendedMinutes)status="over_guidance";
    else if(a?.eligible)status="within_guidance";
  }
  const active=p?.history?rows(p.history.promises).filter(v=>v.engineStatus==="active"&&v.openedSeason===v.asOfSeason):null;
  return {playerId,minutes,status,currentLoad:c?.currentLoad??null,recommendedMinutes:c?.recommendedMinutes??null,
    projectedLoad:a?.eligible?a.projectedLoad:null,
    overloadRelapseRisk:a?.eligible?a.overloadRelapseRisk:null,
    openPromises:active===null?null:active.map(v=>({remainingMinutes:v.targetMinutes-v.observedMinutes,remainingOpportunities:v.targetMatches-v.observedMatches})),
    motivationBand:p?.psychology?.band??null};
}
function summary(snapshot,starters){
  const players=starters.map(s=>playerDose(snapshot,s.playerId,90));
  const count=k=>players.filter(p=>p.status===k).length;
  const measured=players.filter(p=>p.projectedLoad!==null);
  return {plannedMinutes:990,players,blocked:count("blocked"),overGuidance:count("over_guidance"),unknown:count("unknown"),
    withinGuidance:count("within_guidance"),projectionCoverage:measured.length,
    meanProjectedLoad:measured.length===11?round(measured.reduce((a,p)=>a+p.projectedLoad,0)/11):null};
}
export function compareLineupSwap({snapshot,teamFit,slotId,candidateId,evaluate}={}){
  const failure=reason=>({status:"unavailable",reason,execution:false});
  const roster=uniqueRoster(snapshot),original=fitRows(teamFit);
  if(!roster||!original||original.some(r=>!roster.has(r.playerId)))return failure("En gyldig startellever og aktiv tropp kreves.");
  const slot=original.find(r=>r.slotId===slotId);
  if(!slot||!roster.has(candidateId)||original.some(r=>r.playerId===candidateId)||typeof evaluate!=="function")return failure("Velg en annen spiller fra aktiv tropp som ikke allerede er i startelleveren.");
  const next=original.map(r=>r.slotId===slotId?{...r,playerId:candidateId}:r);
  let baseline,variant;
  try{baseline=evaluate(lineup(original));variant=evaluate(lineup(next));}
  catch{return failure("Lagmotoren kunne ikke beregne begge alternativene.");}
  if(!matches(fitRows(baseline),original)||!sameFit(teamFit,baseline))return failure("Det opprinnelige laggrunnlaget har endret seg. Åpne vurderingen på nytt.");
  const nextRows=fitRows(variant);
  if(!matches(nextRows,next))return failure("Alternativet kunne ikke verifiseres med samme formasjon og roller.");
  const before=summary(snapshot,original),after=summary(snapshot,next);
  const metrics=[{key:"teamScore",before:baseline.teamScore,after:variant.teamScore,delta:round(variant.teamScore-baseline.teamScore)},
    ...keys.map(k=>({key:k,before:baseline.metrics[k],after:variant.metrics[k],delta:round(variant.metrics[k]-baseline.metrics[k])}))];
  const changed=[{playerId:slot.playerId,name:roster.get(slot.playerId).name,before:playerDose(snapshot,slot.playerId,90),after:playerDose(snapshot,slot.playerId,0)},
    {playerId:candidateId,name:roster.get(candidateId).name,before:playerDose(snapshot,candidateId,0),after:playerDose(snapshot,candidateId,90)}];
  return {status:"comparison",execution:false,engineAuthority:true,slotId,roleId:slot.roleId,
    fit:{before:slot.fit,after:nextRows.find(r=>r.slotId===slotId).fit},metrics,before,after,changed,
    limitation:"Hypotetisk 90 minutter for hver av elleve startere, ingen bytter eller ekstraomganger. Samme formasjon, roller og kampplan. Lagfit er ikke kampresultat. Ingen sum av individuelle skaderisikoer eller automatisk kampgodkjenning. En hvilende spiller er ikke vurdert som utilgjengelig i løftemotoren."};
}
