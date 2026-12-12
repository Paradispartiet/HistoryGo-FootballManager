import { currentScheduledMatchEvent } from "./football-match-clock-events.js";
// IFAB Law 14 (2026/27), deliberately bounded penalty cases.
// No invented referee actions or historical player skills.
const id=v=>typeof v==="string"&&v.trim().length>0;
const finite=v=>typeof v==="number"&&Number.isFinite(v);
const other=side=>side==="for"?"against":"for";
const decision=(c,status,reason,nextKind=null,nextSide=null,discipline=null)=>({
  lawVersion:c.lawVersion,status,reason,nextKind,nextSide,discipline});
export function resolvePenaltyRule(c){
  if(c?.lawVersion!=="2026/27"||c.basis!=="authored_scenario"||c.evidence!=="supported"||
    c.context!=="in_match"||!["for","against"].includes(c.side)||c.otherOffencesExcluded!==true||
    c.refereeSignal!==true||c.penaltyAwarded!==true)return null;
  const o=other(c.side);
  switch(c.case){
    case "legal_shot":
      return c.procedureConfirmed===true?decision(c,"shoot","lawful_attempt"):null;
    case "accidental_double_touch":
      if(!["entered","saved","missed"].includes(c.kickResult)||c.advantageApplied!==false)return null;
      return c.kickResult==="entered"?decision(c,"retake","accidental_double_touch","penalty",c.side):
        decision(c,"award_restart","accidental_double_touch","indirect_free_kick",o);
    case "deliberate_second_touch":
      if(c.otherPlayerTouched!==false||c.handballOffence!==false||c.advantageApplied!==false)return null;
      return decision(c,"award_restart","deliberate_second_touch","indirect_free_kick",o);
    case "backwards":
      return decision(c,"award_restart","backwards_kick","indirect_free_kick",o);
    case "illegal_feint":
      return c.runUpCompleted===true?decision(c,"award_restart","illegal_feint","indirect_free_kick",o,"kicker_caution"):null;
    case "wrong_kicker":
      return decision(c,"award_restart","wrong_kicker","indirect_free_kick",o,"actual_kicker_caution");
    case "attacking_encroachment":
      if(c.encroachmentPenalised!==true||!["entered","saved","missed"].includes(c.kickResult))return null;
      return c.kickResult==="entered"?decision(c,"retake","attacking_encroachment","penalty",c.side):
        decision(c,"award_restart","attacking_encroachment","indirect_free_kick",o);
    case "defending_encroachment":
      if(c.encroachmentPenalised!==true||!["entered","saved","missed"].includes(c.kickResult))return null;
      return c.kickResult==="entered"?decision(c,"goal_permitted","defending_encroachment"):
        decision(c,"retake","defending_encroachment","penalty",c.side);
    case "keeper_offence":
      if(!["entered","saved","missed"].includes(c.kickResult)||
        !Number.isInteger(c.priorKeeperRetakeOffences)||c.priorKeeperRetakeOffences<0)return null;
      if(c.kickResult==="entered")return decision(c,"goal_permitted","keeper_offence");
      if(c.kickResult==="missed"&&typeof c.clearImpactOnKicker!=="boolean")return null;
      if(c.kickResult==="missed"&&!c.clearImpactOnKicker)return decision(c,"no_retake","keeper_no_clear_impact");
      return decision(c,"retake","keeper_offence","penalty",c.side,
        c.priorKeeperRetakeOffences===0?"keeper_warning":"keeper_caution");
    default:return null;
  }
}
// Only a lawful simulated shot or a known invalid attempt enters the clock.
// Permitted known goals and unretaken misses are standalone rule decisions,
// not a second goal-generating pathway.
export function validPenaltyScenario(c,lineup){
  const rule=resolvePenaltyRule(c);
  if(!rule||!["shoot","retake","award_restart"].includes(rule.status)||
    ![0,2].includes(c.period)||!id(c.actorPlayerId))return false;
  if(lineup===undefined)return true;
  if(!Array.isArray(lineup)||lineup.length<7||lineup.length>11||
    new Set(lineup.map(p=>p?.playerId)).size!==lineup.length)return false;
  const p=lineup.find(p=>p?.playerId===c.actorPlayerId);
  // For our penalty the named actor is the actual taker (any eligible
  // player, including our keeper). Against us the actor is our goalkeeper.
  return Boolean(p&&id(p.roleId)&&p.matchFitKnown===true&&finite(p.matchScore)&&
    p.matchScore>=0&&p.matchScore<=100&&(c.side==="for"||p.position==="GK"));
}
// A bounded, legal strategy interaction. Coefficients are game priors,
// never inferred historical penalty skills; one draw still owns the shot.
function resolvePenaltyStrategy(c){
  const s=c.strategy;
  if(s?.version!==1||s.basis!=="authored_scenario"||s.evidence!=="supported"||
    !["left","centre","right"].includes(s.target)||
    !["left","centre","right"].includes(s.keeperChoice)||
    !["placement","power"].includes(s.technique)||
    !["early","late"].includes(s.keeperTiming)||
    !["accurate","off_target_risk"].includes(s.execution))return null;
  const matched=s.target===s.keeperChoice;
  const quality=Math.round(Math.max(.45,Math.min(.90,.75+
    (matched?(s.keeperTiming==="early"?-.13:-.07):.07)+
    (s.technique==="power"?.02:0)-(s.execution==="off_target_risk"?.09:0)))*100)/100;
  const saveShare=matched?(s.keeperTiming==="early"?.82:.68):.38;
  const adjustedSaveShare=s.execution==="off_target_risk"?saveShare*.65:saveShare;
  return {basis:"authored_penalty_strategy_game_prior_not_observed",target:s.target,keeperChoice:s.keeperChoice,
    technique:s.technique,keeperTiming:s.keeperTiming,execution:s.execution,matched,quality,saveShare:adjustedSaveShare};
}

export function resolvePenaltyPhase(session,{rng=Math.random}={}){
  if(session?.causalPenaltyVersion!==1)return null;
  const scheduled=currentScheduledMatchEvent(session);
  if(!scheduled)return null;
  const period=scheduled.authoredPeriod;
  const event=scheduled.event,c=event?.penaltyScenario;
  if(event?.id!=="penalty_scenario"||c?.period!==period||
    !Array.isArray(session.lineupSnapshot)||!validPenaltyScenario(c,session.lineupSnapshot))return null;
  const planId=session.activePlanSnapshot?.id||session.tacticSnapshot?.id||session.selectedTacticId;
  if(!planId)return null;
  const rule=resolvePenaltyRule(c);
  // First version uses one constant documented game prior, not measured
  // penalty-taking or goalkeeping skill. No role-fit bonus.
  const strategy=rule.status==="shoot"?resolvePenaltyStrategy(c):null;
  const quality=rule.status==="shoot" ? (strategy?.quality??.75) : 0;
  let shot=null;
  if(quality){
    const draw=rng();if(!finite(draw))return null;
    const roll=Math.max(0,Math.min(.999999999,draw));
    const saveBoundary=strategy?quality+(1-quality)*strategy.saveShare:.92;
    const outcome=roll<quality?"goal":roll<saveBoundary?"saved":"missed";
    shot={side:c.side,quality,scored:outcome==="goal",outcome,
      actorPlayerId:c.actorPlayerId};
  }
  const cause=shot?({goal:"Straffesparket går i mål.",saved:"Keeperen redder straffesparket.",missed:"Straffesparket går utenfor eller i stolpen."})[shot.outcome]:
    rule.status==="retake"?"Straffesparket annulleres og må tas på nytt.":"Straffesparket annulleres; dommeren tildeler indirekte frispark.";
  return {version:6,situation:"penalty_kick",planId,route:"penalty",status:shot?.outcome||rule.status,
    side:shot?.side||null,probability:quality,xgDeltaFor:shot?.side==="for"?quality:0,
    xgDeltaAgainst:shot?.side==="against"?quality:0,cause,
    steps:[{action:"Kontroller regel 14",order:1,result:rule.status},{action:cause,order:2,result:shot?.outcome||rule.status}],
    evidence:{basis:"authored_penalty_game_prior_not_observed",eventId:event.id,period,rule,
      ...(strategy?{strategy}:{}),
      penaltyShot:shot,actorPlayerId:c.actorPlayerId,eventCount:1,randomDraws:shot?1:0,
      nextRestartExecuted:false}};
}
export function createPenaltyChance(phase,range){
  const shot=phase?.situation==="penalty_kick"?phase.evidence?.penaltyShot:null;
  if(!shot)return null;
  return {minute:Math.round((range.from+range.to)/2),side:shot.side,quality:shot.quality,
    scored:shot.scored,detail:shot.scored?"MÅL – straffespark":shot.outcome==="saved"?"Straffespark reddet":"Straffespark bom",
    penaltyTakerId:shot.side==="for"?shot.actorPlayerId:null,penaltyShot:true,
    tacticalMoment:{kind:"penalty_kick",label:"Straffespark",basis:"simulated_penalty",observed:false,
      side:shot.side,planId:phase.planId,status:shot.outcome,description:phase.cause,
      cause:phase.cause,steps:phase.steps,keyAction:phase.cause,xgDelta:shot.quality}};
}
