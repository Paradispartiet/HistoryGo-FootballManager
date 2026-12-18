// FM 10.5: compare one explicit swap, same formation/roles/tactic.
// No mutation, match simulation, optimization or automatic selection.
import {createManagerConsultation} from "./football-manager-consultation.js";
import {prepareOpponentAdvice} from "./football-manager-opponent-advisor.js";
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

 
// FM AI 10.6: bounded, read-only search of complete starting elevens.
// Rank only verified, physically documented XIs within 90-minute guidance.
const portfolioLimit=180;
const stable=(a,b)=>a<b?-1:a>b?1:0;
const xiKey=xi=>JSON.stringify(xi.map(r=>[r.slotId,r.playerId,r.roleId]));
const physicalOrder=(a,b)=>a.blocked-b.blocked||a.unknown-b.unknown||a.overGuidance-b.overGuidance;
const lowMetric=r=>Math.min(...keys.map(k=>r.metrics[k]));
const sportOrder=(a,b)=>b.teamScore-a.teamScore||b.weakest-a.weakest||stable(a.key,b.key);
const rotationOrder=(a,b)=>(a.meanProjectedLoad??101)-(b.meanProjectedLoad??101)||sportOrder(a,b);
const followupOrder=(a,b)=>b.historyCoverage-a.historyCoverage||b.developmentPlayers-a.developmentPlayers||b.promisePlayers-a.promisePlayers||sportOrder(a,b);
function describeXI(original,xi,fit,roster,facts,opponentAdvisor){
  const players=xi.map(r=>facts.get(r.playerId));
  const count=k=>players.filter(p=>p.status===k).length;
  const measured=players.filter(p=>p.projectedLoad!==null);
  const actual=fitRows(fit);
  let opponentAssessment=null;
  if(opponentAdvisor){try{opponentAssessment=opponentAdvisor.assess(fit);}catch{/* No unsupported opponent ranking. */}}
  return {key:xiKey(xi),opponentAssessment,relationshipScore:score(fit.relationships?.relationshipScore)?fit.relationships.relationshipScore:null,teamScore:fit.teamScore,weakest:lowMetric(fit),metrics:{teamScore:fit.teamScore,...Object.fromEntries(keys.map(k=>[k,fit.metrics[k]]))},
    plannedMinutes:990,blocked:count("blocked"),unknown:count("unknown"),overGuidance:count("over_guidance"),
    projectionCoverage:measured.length,meanProjectedLoad:measured.length===11?round(measured.reduce((s,p)=>s+p.projectedLoad,0)/11):null,
    historyCoverage:players.filter(p=>p.historyKnown).length,
    developmentPlayers:players.filter(p=>p.developmentPending&&p.status==="within_guidance").length,
    promisePlayers:players.filter(p=>p.status==="within_guidance"&&p.openPromises?.some(v=>v.remainingMinutes>0&&v.remainingMinutes<=90&&v.remainingOpportunities>0)).length,
    motivationCoverage:players.filter(p=>p.motivationBand!==null).length,
    concernedPlayers:players.filter(p=>p.motivationBand==="concerned").length,
    lineup:actual.map(r=>({slotId:r.slotId,position:r.position,roleId:r.roleId,playerId:r.playerId,name:roster.get(r.playerId).name,fit:r.fit})),
    changes:xi.flatMap((r,i)=>r.playerId===original[i].playerId?[]:[{slotId:r.slotId,position:r.position,fromId:original[i].playerId,from:roster.get(original[i].playerId).name,toId:r.playerId,to:roster.get(r.playerId).name}])};
}
const opponentOrder=(a,b)=>(b.opponentAssessment?.edge??-Infinity)-(a.opponentAssessment?.edge??-Infinity)||sportOrder(a,b);
export function buildLineupPortfolio({snapshot,teamFit,evaluate,maxEvaluations=120,opponentContext=null,includeRotationCandidates=false}={}){
  const fail=reason=>({status:"unavailable",reason,execution:false});
  const roster=uniqueRoster(snapshot),original=fitRows(teamFit),date=snapshot?.asOf;
  if(!roster||!original||original.some(r=>!roster.has(r.playerId))||typeof evaluate!=="function"||
     !Number.isSafeInteger(date?.season)||date.season<1||!Number.isSafeInteger(date?.week)||date.week<1||
     !Number.isSafeInteger(date?.day)||date.day<1||date.day>7||
     !Number.isSafeInteger(maxEvaluations)||maxEvaluations<12||maxEvaluations>portfolioLimit)return fail("En gyldig startellever, aktiv karriere og avgrenset beregningsbudsjett kreves.");
  let baseline;
  try{baseline=evaluate(lineup(original));}catch{return fail("Lagmotoren kunne ikke bekrefte nåværende lag.");}
  if(!matches(fitRows(baseline),original)||!sameFit(teamFit,baseline))return fail("Laggrunnlaget har endret seg. Åpne vurderingen på nytt.");
  const facts=new Map([...roster.keys()].map(playerId=>{
    const dose=playerDose(snapshot,playerId,90),h=createManagerConsultation(snapshot,playerId)?.history;
    return [playerId,{...dose,historyKnown:!!h,developmentPending:!!h&&h.developmentPlans>h.developmentFollowups}];
  }));
  const opponentAdvisor=opponentContext&&teamFit.relationships?.relationshipScore===baseline.relationships?.relationshipScore?prepareOpponentAdvice(opponentContext):null;
  const current=describeXI(original,original,baseline,roster,facts,opponentAdvisor);
  const used=new Set(original.map(r=>r.playerId));
  const reserves=[...roster.keys()].filter(x=>!used.has(x)&&facts.get(x).status==="within_guidance"&&facts.get(x).projectedLoad!==null)
    .sort((a,b)=>facts.get(a).projectedLoad-facts.get(b).projectedLoad||stable(a,b));
  const results=[],seen=new Set([xiKey(original)]);
  let evaluations=1,invalid=0;
  function attempt(xi){
    const key=xiKey(xi);
    if(seen.has(key)||evaluations>=maxEvaluations)return;
    seen.add(key);evaluations++;
    let fit;
    try{fit=evaluate(lineup(xi));}catch{invalid++;return;}
    if(!matches(fitRows(fit),xi)){invalid++;return;}
    results.push({xi,record:describeXI(original,xi,fit,roster,facts,opponentAdvisor)});
  }
  // First explore one replacement across slots; reserve a budget for two replacements.
  const firstLimit=Math.floor(maxEvaluations*0.65);
  outer:for(let j=0;j<reserves.length;j++)for(let i=0;i<original.length;i++){
    if(evaluations>=firstLimit)break outer;
    const playerId=reserves[(j+i)%reserves.length];
    attempt(original.map((r,k)=>i===k?{...r,playerId}:r));
  }
  // Keep distinct seeds from different priorities, including incomplete repairs.
  const first=results.slice(),seeds=[];
  const seedOrders=[sportOrder,rotationOrder,followupOrder,(a,b)=>b.weakest-a.weakest||sportOrder(a,b)];
  if(opponentAdvisor)seedOrders.unshift(opponentOrder);
  for(const order of seedOrders){
    const seed=first.slice().sort((a,b)=>physicalOrder(a.record,b.record)||order(a.record,b.record))[0];
    if(seed&&!seeds.some(s=>s.record.key===seed.record.key))seeds.push(seed);
  }
  second:for(let j=0;j<reserves.length;j++)for(let i=0;i<original.length;i++)for(const seed of seeds){
    if(evaluations>=maxEvaluations)break second;
    if(seed.xi[i].playerId!==original[i].playerId)continue;
    const playerId=reserves[(j+i)%reserves.length];
    if(seed.xi.some(r=>r.playerId===playerId))continue;
    attempt(seed.xi.map((r,k)=>i===k?{...r,playerId}:r));
  }
  const safe=results.map(r=>r.record).filter(r=>!r.blocked&&!r.unknown&&!r.overGuidance&&r.projectionCoverage===11);
  const eligible=[...safe];
  if(!current.blocked&&!current.unknown&&!current.overGuidance&&current.projectionCoverage===11)eligible.push(current);
  const fullHistory=eligible.length>0&&eligible.every(r=>r.historyCoverage===11);
  const balanceValue=r=>fullHistory?
    0.40*r.teamScore+0.25*r.weakest+0.25*(100-r.meanProjectedLoad)+0.10*(100*Math.max(r.developmentPlayers,r.promisePlayers)/11):
    0.45*r.teamScore+0.25*r.weakest+0.30*(100-r.meanProjectedLoad);
  const profiles=[];
  function choose(profile,order,pool=eligible){
    const best=pool.slice().sort(order)[0];
    if(best)profiles.push({profile,alternative:best});
  }
  choose("sport",sportOrder);
  choose("rotation",rotationOrder);
  choose("followup",followupOrder,eligible.filter(r=>r.historyCoverage===11&&(r.developmentPlayers>0||r.promisePlayers>0)));
  choose("balance",(a,b)=>balanceValue(b)-balanceValue(a)||sportOrder(a,b));
  const opponentEligible=eligible.filter(r=>r.opponentAssessment!==null);
  if(current.opponentAssessment)choose("opponent",opponentOrder,opponentEligible);
  return {status:"portfolio",execution:false,engineAuthority:true,current,profiles,
    search:{evaluations,budget:maxEvaluations,validAlternatives:results.length,withinGuidanceAlternatives:safe.length,
      twoChangeAlternatives:results.filter(r=>r.record.changes.length===2).length,invalidAlternatives:invalid,
      eligibleReserves:reserves.length,totalReserves:roster.size-11,maxChanges:2,exhaustive:false},
    ...(includeRotationCandidates===true?{rotationCandidates:[current,...results.map(r=>r.record)]}:{}),
    balanceUsesHistory:fullHistory,
    opponent:opponentAdvisor?{...opponentAdvisor.context,baselineVerified:current.opponentAssessment!==null,
      assessedAlternatives:results.filter(r=>r.record.opponentAssessment!==null).length,rankableLineups:opponentEligible.length}:null,
    limitation:"Avgrenset, ikke uttømmende søk med opptil to spillerbytter fra nåværende XI. Samme formasjon, roller og kampplan. Bare fullstendig dokumenterte 90-minutters alternativer innen fysisk veiledning kan rangeres; dette er ikke kampgodkjenning. Oppfølging bruker dokumenterte rolletreningsplaner og åpne spilletidsløfter, ikke talentpotensial eller forventet vekst. Ingen løfter oppfylles av beregningen. Lagfit er ikke kampresultat. Ingen endringer gjennomføres."};
}
