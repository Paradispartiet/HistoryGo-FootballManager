// FM AI 8.4: deterministic counterfactuals using existing game mechanics.
import {applyMatchLoad, applyMatchWorkloadReactions, individualInjuryRisk,
  returnToPlayAdvice, isInjured, workloadReaction} from "./football-player-condition.js";

export function comparePlayerMinutes(condition,{intensity=1}={}) {
  if(typeof condition?.playerId!=="string"||!condition.playerId.trim()||
    !Number.isFinite(condition.load)||condition.load<0||condition.load>100||
    !Number.isFinite(condition.returnWeeks)||condition.returnWeeks<0||
    (condition.injury!=null&&!isInjured(condition))||
    !Number.isFinite(intensity)||intensity<0.6||intensity>1.6)return null;
  const injured=isInjured(condition);
  const advice=returnToPlayAdvice(condition,{intensity});
  const minutesOptions=[...new Set([0,30,60,90,advice.recommendedMinutes])].sort((a,b)=>a-b);
  const alternatives=minutesOptions.map(minutes=>{
    if(injured&&minutes>0)return {minutes,eligible:false,reason:"Spilleren er registrert skadet."};
    const played=minutes>0?[{playerId:condition.playerId,minutes}]:[];
    const projected=applyMatchLoad([condition],{played,intensity});
    const next=applyMatchWorkloadReactions([condition],projected,{played,activePlayerIds:[condition.playerId],intensity})[0];
    const risk=individualInjuryRisk(next,minutes);
    return {minutes,eligible:true,withinReturnGuidance:minutes<=advice.recommendedMinutes,
      projectedLoad:next.load,loadChange:Math.round((next.load-condition.load)*10)/10,
      simulatedOverloadAndRelapseRisk:risk.total,workloadTrust:workloadReaction(next).trust,
      riskReasons:[...risk.reasons]};
  });
  return {playerId:condition.playerId,source:"football-player-condition",intensity,
    stage:advice.stage,recommendedMinutes:advice.recommendedMinutes,currentLoad:condition.load,
    currentWorkloadTrust:workloadReaction(condition).trust,alternatives,
    limitation:"Hypotetisk kampbruk uten kontaktskader, kampresultat, ukentlig restitusjon eller skadeutfall. Tillit gjelder bare belastningsstyring. Ikke en medisinsk vurdering av en virkelig person."};
}
