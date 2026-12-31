// FM AI 10.7: read the actual scheduled club profile; reuse the match-plan engine.
import {evaluatePlanVsOpponent} from "./football-match-plan.js";
const text=x=>typeof x==="string"&&x.trim().length>0;
const score=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=100;
const traits=["highLine","shortBuildUp","defensiveCompactness","pressIntensity","transitionThreat"];
const metrics=["balanceScore","widthScore","depthScore","buildUpScore","pressScore","restDefenseScore"];
const planAxes={pressing:["low","medium_low","medium","high","very_high"],tempo:["controlled","direct_when_possible","fast"],
  width:["compact","medium","medium_wide","wide"],defensiveLine:["low","medium_low","medium","medium_high","high"],
  buildUp:["secure_first","structured_build_up","direct_wide","direct_play","aggressive_build_up"]};
const strings=x=>Array.isArray(x)?x.filter(text).slice(0,8):[];
export function prepareOpponentAdvice({fixture,plan,allowFuture=false}={}){
  const o=fixture?.opponent;
  if(!(fixture?.isCurrent===true||(allowFuture===true&&fixture?.isCurrent===false))||!text(fixture.fixtureId)||!o||o.isClubProfile!==true||!text(o.id)||o.clubId!==o.id||!text(o.name)||
    !["home","away"].includes(fixture.homeAway)||!traits.every(k=>score(o.styleTraits?.[k]))||!score(o.pressResistance)||!score(o.defensiveStructure)||
    !text(plan?.id)||!text(plan.name)||!Object.entries(planAxes).every(([k,values])=>values.includes(plan[k])))return null;
  const matchup=fixture.formationMatchup;
  const context={fixtureId:fixture.fixtureId,opponentId:o.id,opponentName:o.name,homeAway:fixture.homeAway,
    planId:plan.id,planName:plan.name,style:text(o.style)?o.style:null,era:text(o.era)?o.era:null,
    inPossessionShape:text(o.inPossessionShape)?o.inPossessionShape:null,
    outOfPossessionShape:text(o.outOfPossessionShape)?o.outOfPossessionShape:null,
    strengths:strings(o.strengths),weaknesses:strings(o.weaknesses),
    formationMatchup:typeof matchup?.score==="number"&&Number.isFinite(matchup.score)&&text(matchup.summary)?{score:matchup.score,summary:matchup.summary}:null,
    source:"football_league_club_profiles",basis:"authored_game_style_not_observed_lineup"};
  return {context,assess(fit){
    if(fit?.completeCount!==11||fit.totalSlots!==11||!score(fit.teamScore)||!metrics.every(k=>score(fit.metrics?.[k])))return null;
    // Preserve unknown relationship data instead of filling it with a made-up value.
    const tacticalProfile={teamScore:fit.teamScore,completeCount:11,totalSlots:11,
      ...Object.fromEntries(metrics.map(k=>[k,fit.metrics[k]]))};
    if(score(fit.relationships?.relationshipScore))tacticalProfile.relationshipScore=fit.relationships.relationshipScore;
    const result=evaluatePlanVsOpponent(plan,o,{tacticalProfile});
    if(!result||!Number.isFinite(result.edge)||!["gunstig","nøytral","risikabel"].includes(result.verdict))return null;
    return {edge:result.edge,verdict:result.verdict,notes:strings(result.notes),
      opportunities:result.opportunities.map(p=>({id:p.id,label:p.label,metric:p.metric,metricValue:p.metricValue,threshold:p.threshold,readiness:p.readiness})),
      combinations:result.combinations.map(c=>({id:c.id,label:c.label,status:c.status,readyCount:c.readyCount,counterStatus:c.counter.status})),
      sequences:result.sequences.map(s=>({id:s.id,title:s.title,status:s.status}))};
  }};
}
