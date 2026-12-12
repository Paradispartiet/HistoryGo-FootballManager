import { currentScheduledMatchEvent } from "./football-match-clock-events.js";
// IFAB 2026/27, selected restart cases. Explicit referee/scenario facts,
// never guessed offences, player tracking, elapsed time or scored goals.
const kinds=["direct_free_kick","indirect_free_kick","throw_in","goal_kick","kick_off","dropped_ball"];
const sides=["for","against"];
const other=side=>side==="for"?"against":"for";
const result=(c,status,reason,nextKind=null,nextSide=null)=>({lawVersion:c.lawVersion,
  kind:c.kind,side:c.side,status,reason,nextKind,nextSide});
export function resolveRestartRule(c){
  if(c?.lawVersion!=="2026/27"||!kinds.includes(c.kind)||!sides.includes(c.side)||
    c.basis!=="authored_scenario"||c.evidence!=="supported")return null;
  const k=c.kind,s=c.side,o=other(s);
  // Cases are mutually exclusive and include the relevant referee facts.
  // A rule result is NOT a scored goal, card, or automatically played restart.
  switch(c.case){
    case "countdown_expired":
      if(!["throw_in","goal_kick"].includes(k)||c.refereeCountdownStarted!==true||
        c.ballInPlay!==false||c.countdownExpired!==true)return null;
      return result(c,"award_restart","countdown_expired",k==="throw_in"?"throw_in":"corner",o);
    case "ball_not_in_play":
      if(c.ballInPlay!==false)return null;
      return result(c,"pending","ball_not_in_play",k,s);
    case "retake":
      if(c.refereeRetakeConfirmed!==true)return null;
      return result(c,"retake","referee_confirmed_retake",k,s);
    case "throw_not_entered":
      if(k!=="throw_in"||c.ballInPlay!==false)return null;
      return result(c,"retake","throw_did_not_enter",k,s);
    case "incorrect_throw":
      if(k!=="throw_in"||c.ballInPlay!==true||c.advantageApplied!==false)return null;
      return result(c,"award_restart","incorrect_throw_no_advantage","throw_in",o);
    case "drop_touched_before_ground":
      if(k!=="dropped_ball"||c.ballInPlay!==false)return null;
      return result(c,"retake","drop_touched_before_ground",k,s);
    case "drop_out_untouched":
      if(k!=="dropped_ball"||c.ballInPlay!==true||c.distinctTouchers!==0)return null;
      return result(c,"retake","drop_out_untouched",k,s);
    case "second_touch":
      if(k==="dropped_ball"||c.ballInPlay!==true||c.otherPlayerTouched!==false||
        c.handballOffence!==false||c.advantageApplied!==false)return null;
      return result(c,"award_restart","second_touch_before_other_player","indirect_free_kick",o);
    case "wall_encroachment":
      if(!["direct_free_kick","indirect_free_kick"].includes(k)||
        c.wallPlayers<3||!Number.isInteger(c.wallPlayers)||c.attackerWithinOneMetreBeforeInPlay!==true||
        c.advantageApplied!==false)return null;
      return result(c,"award_restart","attacker_encroached_wall","indirect_free_kick",o);
    case "goal_entry":
      if(c.ballInPlay!==true||c.otherOffenceExcluded!==true||
        !["opponent","own"].includes(c.goalEnd)||
        !Number.isInteger(c.distinctTouchers)||c.distinctTouchers<1||c.distinctTouchers>22)return null;
      if(k==="indirect_free_kick"&&c.distinctTouchers===1&&c.goalEnd==="opponent"){
        if(typeof c.indirectSignalGiven!=="boolean")return null;
        if(!c.indirectSignalGiven)return result(c,"retake","missing_indirect_signal",k,s);
      }
      if(c.distinctTouchers===1&&c.goalEnd==="own")
        return result(c,"award_restart","direct_into_own_goal","corner",o);
      if(c.distinctTouchers===1&&["indirect_free_kick","throw_in","dropped_ball"].includes(k))
        return result(c,"award_restart","direct_goal_not_permitted","goal_kick",o);
      return result(c,"goal_permitted","goal_eligible_under_restart_rule");
    case "legal_play_on":
      if(c.ballInPlay!==true||c.procedureConfirmed!==true||c.otherOffenceExcluded!==true)return null;
      return result(c,"play_on","legal_restart");
    default:return null;
  }
}
// Selected rule decisions can occupy an existing scenario slot. Goal-entry
// cases that permit a goal stay standalone until shot/goal event integration.
export function validRestartScenario(c){
  const rule=resolveRestartRule(c);
  return Boolean(rule&&["play_on","award_restart","retake"].includes(rule.status)&&[0,2].includes(c.period));
}
// A legal delivery and the subsequent open-play pass are distinct actions.
// All times and lanes belong to the authored local scenario, not tracking.
// Only our named active players can be resolved. No shot or extra RNG.
const finite=v=>typeof v==="number"&&Number.isFinite(v);
const validTime=v=>finite(v)&&v>=0&&v<=20;
export function resolveRestartContinuation(c,lineup){
  const rule=resolveRestartRule(c),q=c?.continuation;
  if(rule?.status!=="play_on"||c.side!=="for"||
    q?.version!==1||q.basis!=="authored_scenario"||q.evidence!=="supported"||
    !Array.isArray(lineup)||lineup.length<7||lineup.length>11||
    new Set(lineup.map(p=>p?.playerId)).size!==lineup.length||
    !["short","direct","return"].includes(q.delivery)||
    !["open","covered"].includes(q.deliveryLane)||!["open","covered"].includes(q.nextLane)||
    !["clear","offside","unknown"].includes(q.nextOffside)||
    ![q.deliverySeconds,q.receiverArrivalSeconds,q.firstOpponentArrivalSeconds,q.nextReleaseSeconds,
      q.nextReceiverArrivalSeconds,q.nextOpponentArrivalSeconds].every(validTime)||
    q.nextReleaseSeconds<q.deliverySeconds||q.nextOpponentArrivalSeconds<q.nextReleaseSeconds||
    q.firstOpponentArrivalSeconds<q.deliverySeconds)return null;
  const actors=[q.takerId,q.receiverId,q.nextReceiverId];
  if(new Set(actors).size!==3||actors.some(id=>typeof id!=="string"||!id||
    !lineup.some(p=>p.playerId===id&&p.matchFitKnown===true&&finite(p.matchScore)&&p.matchScore>=0&&p.matchScore<=100)))return null;
  if(c.kind==="goal_kick"&&q.delivery==="return")return null;
  if(c.kind==="dropped_ball")return null;
  // The direct offside exception belongs to the first delivery only.
  const exempt=["throw_in","goal_kick"].includes(c.kind);
  if(!["clear","offside","unknown"].includes(q.directOffside))return null;
  const firstLegal=exempt||q.directOffside==="clear";
  const receiverTime=Math.max(q.deliverySeconds,q.receiverArrivalSeconds);
  const first=(!firstLegal)?"unresolved_offside":q.deliveryLane==="covered"?"contested":
    receiverTime<q.firstOpponentArrivalSeconds?"own_control":
    receiverTime===q.firstOpponentArrivalSeconds?"contested":"opponent_control";
  const nextAttempted=first==="own_control"&&q.nextReleaseSeconds>=receiverTime&&q.nextReleaseSeconds<q.firstOpponentArrivalSeconds;
  const nextArrival=Math.max(q.nextReleaseSeconds,q.nextReceiverArrivalSeconds);
  const next=!nextAttempted?first:q.nextOffside==="unknown"?"unresolved_offside":
    q.nextOffside==="offside"?"offside_blocked":q.nextLane==="covered"?"contested":
    nextArrival<q.nextOpponentArrivalSeconds?"own_control":nextArrival===q.nextOpponentArrivalSeconds?"contested":"opponent_control";
  return {basis:"authored_restart_continuation_not_tracking",delivery:q.delivery,
    takerId:q.takerId,receiverId:q.receiverId,nextReceiverId:q.nextReceiverId,
    directOffsideException:exempt,directOffside:q.directOffside,firstControl:first,
    firstControlSeconds:first==="own_control"?receiverTime:null,nextAttempted,
    nextOffside:q.nextOffside,nextState:next,
    controllingPlayerId:next==="own_control"?(nextAttempted?q.nextReceiverId:q.receiverId):null,
    ballInPlay:true,extraRandomDraws:0,additionalShot:false};
}

export function resolveRestartPhase(session){
  if(session?.causalRestartRulesVersion!==1)return null;
  const scheduled=currentScheduledMatchEvent(session);
  if(!scheduled)return null;
  const period=scheduled.authoredPeriod;
  const event=scheduled.event,c=event?.restartScenario;
  if(event?.id!=="restart_rule_scenario"||c?.period!==period||!validRestartScenario(c))return null;
  const rule=resolveRestartRule(c);
  const planId=session.activePlanSnapshot?.id||session.tacticSnapshot?.id||session.selectedTacticId;
  if(!planId)return null;
  const continuation=resolveRestartContinuation(c,session.lineupSnapshot);
  const cause=rule.status==="play_on"?"Igangsettingen er lovlig. Ordinært spill kan fortsette.":
    rule.status==="retake"?"Igangsettingen må tas på nytt.":"Dommeren tildeler en ny igangsetting etter regelbruddet.";
  return {version:6,situation:"restart_rule",planId,route:c.kind,status:rule.status,side:null,
    xgDeltaFor:0,xgDeltaAgainst:0,cause,
    steps:[{action:"Kontroller eksplisitte igangsettingsfakta mot regelutgaven",order:1,result:"completed"},
      {action:cause,order:2,result:rule.status},
      ...(continuation?[{action:"Avgjør direkte mottak etter igangsetting",order:3,result:continuation.firstControl},
        {action:"Avgjør neste ordinære pasning",order:4,result:continuation.nextAttempted?continuation.nextState:"not_attempted"}]:[])],
    evidence:{basis:"authored_restart_rule_case_not_observed",period,eventId:event.id,rule,
      ...(continuation?{continuation}:{}),eventCount:1,randomDraws:0,nextRestartExecuted:false}};
}
