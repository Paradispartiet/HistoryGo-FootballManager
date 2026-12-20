// FM AI 11.7: compare fixed and opponent-adapted tactical plans.
import {buildSeasonPlanningAdvice} from "./football-manager-season-planning.js";
import {prepareSeasonPlanCatalogue} from "./football-manager-opponent-plan-selection.js";
const round=x=>Math.round(x*100)/100;
const mean=x=>x.length?round(x.reduce((a,b)=>a+b,0)/x.length):null;
export function buildOpponentSeasonAdvice({opponentPlanContext,...args}={}){
  const rc=args.rotationContext;
  if(!prepareSeasonPlanCatalogue({...opponentPlanContext,currentPlan:rc?.plan,matchIntensity:rc?.matchIntensity}))
    return {status:"unavailable",execution:false,reason:"Gyldig kampplankatalog, formasjon og motorgrunnlag kreves."};
  const baseline=buildSeasonPlanningAdvice({...args,clubPriority:null,experiencePriorityIds:[],opponentPlanContext:null});
  if(baseline.status!=="season")return baseline;
  const revised=buildSeasonPlanningAdvice({...args,clubPriority:null,experiencePriorityIds:[],opponentPlanContext});
  if(revised.status!=="season")return revised;
  const a=baseline.revised,b=revised.revised,n=Math.min(a.completedRounds,b.completedRounds),rounds=[];
  for(let i=0;i<n;i++){
    const x=a.weeks[i],y=b.weeks[i],f=revised.fixtures[i],p=y.selection.opponentPlan;
    if(x.fixtureId!==y.fixtureId||x.fixtureId!==f.fixtureId||!p)return {status:"unavailable",execution:false,reason:"Kampperiodene kunne ikke sammenlignes."};
    rounds.push({fixtureId:f.fixtureId,round:f.round,opponentName:f.opponentName,homeAway:f.homeAway,plan:p,
      reference:{planId:rc.plan.id,teamFit:x.selection.teamScore,meanLoad:x.selection.meanPostMatchLoad,edge:x.selection.opponentEdge,intensity:rc.matchIntensity},
      revised:{planId:p.planId,teamFit:y.selection.teamScore,meanLoad:y.selection.meanPostMatchLoad,edge:y.selection.opponentEdge,intensity:y.selection.matchIntensity},
      lineupChanged:x.selection.key!==y.selection.key});
  }
  const known=rounds.filter(r=>Number.isFinite(r.reference.edge)&&Number.isFinite(r.revised.edge));
  return {status:"opponent_season",execution:false,horizon:revised.horizon,comparableRounds:n,rounds,reference:a,proposed:b,
    completed:{reference:a.completedRounds,proposed:b.completedRounds},coverage:known.length,changedPlans:rounds.filter(r=>r.plan.changed).length,
    meanReferenceEdge:mean(known.map(r=>r.reference.edge)),meanRevisedEdge:mean(known.map(r=>r.revised.edge)),
    meanReferenceLoad:mean(rounds.map(r=>r.reference.meanLoad)),meanRevisedLoad:mean(rounds.map(r=>r.revised.meanLoad)),
    limitation:"Samme faste formasjon og spillerroller. Begge scenarioer bruker dynamisk laguttak. I det tilpassede scenarioet vurderes kampplaner som passer formasjonen og er registrert for lik kampstilling, etter at startelleveren er valgt. Motorens motstanderfordel må øke, og sportslig/fysisk balanse må være innen ett poeng av beste opprinnelige XI eller bedre. Valgt intensitet og motorberegnede rollestatuser videreføres i kamp- og treningssimuleringen. Ufullstendige motstanderprofiler gir ingen planendring. Ikke et uttømmende felles søk etter lag og taktikk, observert motstanderoppstilling eller vinnersjanse. Ingen automatisk endring av spillet."};
}
