// FM AI 11.0: one read-only strategic review across existing advisors.
// Independent simulations must not be represented as a coupled forecast.
import {buildRotationPlans} from "./football-manager-rotation-advisor.js";
import {buildPlayerDevelopmentAdvice} from "./football-manager-development-advisor.js";
import {createManagerConsultation} from "./football-manager-consultation.js";
const rows=x=>Array.isArray(x)?x:[];
const metrics=["balanceScore","widthScore","depthScore","buildUpScore","pressScore","restDefenseScore"];
const score=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=100;
const stable=(a,b)=>a<b?-1:a>b?1:0;
function firstMatchTactics(match,teamFit,evaluate){
  if(!match||typeof evaluate!=="function")return null;
  try{
    const next=evaluate(Object.fromEntries(match.lineup.map(p=>[p.slotId,{playerId:p.playerId,roleId:p.roleId}])));
    if(next.completeCount!==11||next.teamScore!==match.teamScore||!score(teamFit?.teamScore)||!score(next.teamScore)||
      !metrics.every(k=>score(next.metrics?.[k])&&score(teamFit.metrics?.[k])))return null;
    const a=rows(next.assignments).filter(x=>x?.isComplete===true);
    if(a.length!==11||!match.lineup.every(p=>a.filter(x=>x.slot?.slotId===p.slotId&&x.player?.id===p.playerId&&x.role?.id===p.roleId).length===1))return null;
    return [{key:"teamScore",current:teamFit.teamScore,planned:next.teamScore},...metrics.map(key=>({key,current:teamFit.metrics[key],planned:next.metrics[key]}))];
  }catch{return null;}
}
export function buildStrategicManagerAdvice({snapshot,teamFit,evaluate,rotationContext,developmentContext,horizon=3}={}){
  const fail=reason=>({status:"unavailable",execution:false,reason});
  const date=snapshot?.asOf,active=rows(snapshot?.evidence);
  if(snapshot?.version!=="fm-ai-evidence.v1"||snapshot.mode!=="read_only_simulation"||
    !Number.isSafeInteger(date?.season)||date.season<1||date.season>10000||
    !Number.isSafeInteger(date?.week)||date.week<1||date.week>10000||
    !Number.isSafeInteger(date?.day)||date.day<1||date.day>7||![2,3].includes(horizon)||
    !active.length||active.some(x=>typeof x?.playerId!=="string"||!x.playerId.trim())||
    new Set(active.map(x=>x.playerId)).size!==active.length)return fail("Gyldig karrieregrunnlag og to eller tre serierunder kreves.");
  const shared=rotationContext&&developmentContext?
    rotationContext.matchIntensity===developmentContext.matchIntensity&&rotationContext.trainingIntensity===developmentContext.trainingIntensity:false;
  const rotation=rotationContext?buildRotationPlans({...rotationContext,fixtures:rows(rotationContext.fixtures).slice(0,horizon),snapshot,teamFit,evaluate}):null;
  // Do not silently shorten the selected horizon.
  const options=rotation?.status==="rotation"&&rotation.search.completedMatches===horizon&&rotation.search.requestedMatches===horizon?rotation.profiles:[];
  const selected=options.find(p=>p.profile==="balance")??null;
  const plan=selected?.plan??null;
  const development=developmentContext?buildPlayerDevelopmentAdvice({...developmentContext,snapshot,teamFit}):null;
  const devRows=development?.status==="development"?development.players:[];
  const devMap=new Map(devRows.map(p=>[p.playerId,p]));
  const proposed=new Set(development?.status==="development"?development.proposedPlayerIds:[]);
  const players=active.map(row=>{
    const id=row.playerId,p=devMap.get(id);
    const matchUse=plan?plan.matches.map(m=>{
      const starter=m.lineup.find(x=>x.playerId===id);
      return {round:m.round,minutes:starter?.minutes??0,roleId:starter?.roleId??null};
    }):null;
    const plannedMinutes=matchUse?matchUse.reduce((n,m)=>n+m.minutes,0):null;
    const packet=createManagerConsultation(snapshot,id,matchUse?.[0]?.minutes??null);
    const openPromises=packet?.history?packet.history.promises.filter(v=>v.engineStatus==="active"&&v.openedSeason===date.season)
      .map(v=>({remainingMinutes:v.targetMinutes-v.observedMinutes,remainingOpportunities:v.targetMatches-v.observedMatches})):null;
    const projection=p?.projection;
    const scenarioMatchUseDiffers=projection&&matchUse?matchUse.some(m=>m.minutes!==projection.scenarioMinutesPerWeek||
      (m.minutes>0&&m.roleId!==p.starter?.roleId)):null;
    const proposedTraining=proposed.has(id)?p?.proposal??null:null;
    const existingTraining=p?.scheduled??null;
    // Rotation excludes individual training. Even recovery/rehab effects cannot be added to its results.
    const jointReview=!!(matchUse&&(proposedTraining||existingTraining)&&plannedMinutes>0);
    const reviewReasons=[];
    if(!packet?.physical)reviewReasons.push("missing_physical");
    else if(packet.physical.injured)reviewReasons.push("injury");
    else if(packet.physical.recommendedMinutes<90)reviewReasons.push("limited_minutes");
    if(packet?.psychology?.band==="concerned")reviewReasons.push("documented_motivation");
    if(openPromises?.length)reviewReasons.push("open_promise");
    if(p?.history.pending>0)reviewReasons.push("development_followup");
    if(jointReview)reviewReasons.push("joint_training_review");
    if(scenarioMatchUseDiffers)reviewReasons.push("different_projection_usage");
    return {playerId:id,name:row.name,plannedMinutes,matchUse,physical:packet?.physical??null,psychology:packet?.psychology??null,
      historyKnown:!!packet?.history,openPromises,developmentPending:p?.history.pending??null,
      proposedTraining,existingTraining,jointReview,scenarioMatchUseDiffers,reviewReasons};
  }).sort((a,b)=>stable(a.playerId,b.playerId));
  const coverage={active:active.length,physical:players.filter(p=>p.physical).length,psychology:players.filter(p=>p.psychology).length,
    history:players.filter(p=>p.historyKnown).length,development:devRows.filter(p=>p.physicalKnown).length};
  const warnings=[];
  if(!plan)warnings.push(rotation?.reason??"Ingen komplett balansert rotasjonsplan for valgt horisont.");
  if(development?.status!=="development")warnings.push(development?.reason??"Individuelt treningsgrunnlag mangler.");
  if(!shared&&rotationContext&&developmentContext)warnings.push("Intensitetsforutsetningene er forskjellige; scenarioene kan ikke samordnes.");
  if(rotation?.status==="rotation"&&!rotation.fullOpponentCoverage)warnings.push("Motstanderrangering mangler fullstendig dokumentert kampplangrunnlag.");
  const tactics=firstMatchTactics(plan?.matches[0],teamFit,evaluate);
  if(plan&&!tactics)warnings.push("Taktiske delmål for første kamp kunne ikke verifiseres på nytt.");
  return {status:plan&&development?.status==="development"&&shared?"strategic":"partial",execution:false,engineAuthority:true,
    asOf:{...date},horizon,selectedProfile:selected?.profile??null,plan,tactics,alternatives:options.map(p=>({profile:p.profile,
      key:p.plan.key,meanTeamScore:p.plan.meanTeamScore,meanPostMatchStarterLoad:p.plan.meanPostMatchStarterLoad,
      highLoadAppearances:p.plan.highLoadAppearances,totalOpponentEdge:p.plan.totalOpponentEdge})),
    capacity:development?.status==="development"?development.capacity:null,coverage,players,warnings,
    jointEffectsSimulated:false,sharedIntensityAssumptions:!!shared,
    limitation:"Balanseløsningen er valgt fra eksisterende rotasjonsmotor (55 % lagfit, 45 % lav startbelastning), ikke en ny helhetsscore. Individuell utvikling beregnes separat med eksisterende uttak; den inkluderer ikke rotasjonsplanen og rotasjonen inkluderer ikke individuelle treningseffekter. Marker samordningsbehov før gjennomføring. Motivasjon og løfter er dokumentert simulert historikk, ikke prognoser eller oppfylte løfter. Ingen handlinger lagres."};
}
