// FM AI 11.7: compare existing pre-match plans for one verified XI.
import {prepareOpponentAdvice} from "./football-manager-opponent-advisor.js";
import {chooseAdaptiveLineup} from "./football-manager-adaptive-lineup.js";
const text=x=>typeof x==="string"&&x.trim().length>0;
const stable=(a,b)=>a<b?-1:a>b?1:0;
const statuses=["perfekt","god","brukbar","feilbrukt"];
const validIntensity=x=>Number.isFinite(x)&&x>=0.6&&x<=1.6;
export const MAX_OPPONENT_PLANS=24;
export function prepareSeasonPlanCatalogue({plans,formationId,currentPlan,evaluateForPlan,intensityForPlan,matchIntensity}={}){
  if(!text(formationId)||!text(currentPlan?.id)||!Array.isArray(plans)||plans.length>MAX_OPPONENT_PLANS||
    plans.some(p=>!text(p?.id))||new Set(plans.map(p=>p.id)).size!==plans.length||
    !plans.some(p=>p.id===currentPlan.id)||typeof evaluateForPlan!=="function"||typeof intensityForPlan!=="function")return null;
  try{if(!validIntensity(matchIntensity)||intensityForPlan(currentPlan)!==matchIntensity)return null;}catch{return null;}
  return {plans:plans.filter(p=>p.id!==currentPlan.id&&p.formation===formationId&&Array.isArray(p.gameStates)&&p.gameStates.includes("level")).sort((a,b)=>stable(a.id,b.id)),
    currentPlan,evaluateForPlan,intensityForPlan};
}
export function rankOpponentPlanAlternatives(current,alternatives,bestBalance){
  if(!Number.isFinite(current?.assessment?.edge)||!Number.isFinite(bestBalance))return current;
  return alternatives.filter(a=>Number.isFinite(a?.assessment?.edge)&&a.assessment.edge>current.assessment.edge&&
    Number.isFinite(a.choice?.balanceValue)&&a.choice.balanceValue>=bestBalance-1)
    .sort((a,b)=>b.assessment.edge-a.assessment.edge||b.choice.balanceValue-a.choice.balanceValue||stable(a.plan.id,b.plan.id))[0]??current;
}
export function chooseOpponentPlan({catalogue,fixture,choice,conditions,roleFamiliarity,matchIntensity}={}){
  if(!catalogue||!choice?.candidate||!Array.isArray(choice.candidate.usage))return null;
  const {currentPlan,plans,evaluateForPlan,intensityForPlan}=catalogue;
  const assess=(plan,fit)=>{try{return prepareOpponentAdvice({fixture,plan,allowFuture:fixture?.isCurrent===false})?.assess(fit)??null;}catch{return null;}};
  const baselineAssessment=assess(currentPlan,choice.candidate.fit);
  const current={plan:currentPlan,choice,intensity:matchIntensity,assessment:baselineAssessment};
  const alternatives=[];let attempted=0;
  if(baselineAssessment){
    const original=choice.candidate.usage;
    const lineup=Object.fromEntries(original.map(p=>[p.slotId,{playerId:p.playerId,roleId:p.roleId}]));
    for(const plan of plans){
      attempted++;
      try{
        const intensity=intensityForPlan(plan);if(!validIntensity(intensity))continue;
        const fit=evaluateForPlan(plan,lineup);
        if(fit?.completeCount!==11||fit.totalSlots!==11||!Array.isArray(fit.assignments))continue;
        const assignments=fit.assignments.filter(a=>a?.isComplete===true);
        if(assignments.length!==11)continue;
        const usage=original.map(p=>{
          const matches=assignments.filter(a=>a.slot?.slotId===p.slotId&&a.player?.id===p.playerId&&a.role?.id===p.roleId);
          return {...p,status:matches.length===1?matches[0].fit?.status:null};
        });
        if(usage.some(p=>!statuses.includes(p.status)))continue;
        const assessment=assess(plan,fit);if(!assessment)continue;
        const alternative=chooseAdaptiveLineup({candidates:[{usage,teamScore:fit.teamScore,fit}],conditions,roleFamiliarity,matchIntensity:intensity});
        if(alternative)alternatives.push({plan,choice:alternative,intensity,assessment});
      }catch{/* Failed candidates are excluded. */}
    }
  }
  const selected=rankOpponentPlanAlternatives(current,alternatives,choice.bestBalanceValue),assessment=selected.assessment;
  return {choice:selected.choice,intensity:selected.intensity,assessment,report:{
    planId:selected.plan.id,planName:selected.plan.name,currentPlanId:currentPlan.id,currentPlanName:currentPlan.name,
    changed:selected!==current,baselineEdge:baselineAssessment?.edge??null,edge:assessment?.edge??null,
    verdict:assessment?.verdict??null,notes:assessment?.notes??[],opportunities:assessment?.opportunities??[],
    attempted,assessed:alternatives.length,eligible:alternatives.filter(a=>a.choice.balanceValue>=choice.bestBalanceValue-1).length,
    baselineFit:choice.teamScore,baselineLoad:choice.meanPostMatchLoad,baselineBalance:choice.balanceValue,
    reason:!baselineAssessment?"missing_opponent_evidence":selected===current?"no_verified_improvement":"verified_improvement",
    styleBasis:baselineAssessment?"authored_game_style_not_observed_lineup":null}};
}
