// Fotballboka V18: bounded handoff from an explicitly resolved previous
// event. A period is not tracking. If intervening chances/goals make the
// last control ambiguous, keep the existing phase selection unchanged.
const id=v=>typeof v==="string"&&v.trim().length>0;
function activePlayer(session,playerId,keeper=false){
  if(!id(playerId)||!Array.isArray(session.lineupSnapshot))return false;
  const matches=session.lineupSnapshot.filter(p=>p?.playerId===playerId);
  return matches.length===1&&(keeper?matches[0].position==="GK":true);
}
// V21: a known carrier can execute an authored local action. This is an
// alternative owner of ONE open-play period, not an extra pass or shot on
// top of the existing league/build-up mechanisms. No historical inference.
const seconds=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=20;
function fittedPlayer(session,playerId){
  return activePlayer(session,playerId)&&session.lineupSnapshot.some(p=>p.playerId===playerId&&
    p.matchFitKnown===true&&Number.isFinite(p.matchScore)&&p.matchScore>=0&&p.matchScore<=100);
}
export function resolveIndividualBallAction(session,handoff){
  if(session?.causalIndividualBallVersion!==1||session.causalContinuousBallVersion!==1||
    session.matchClockVersion!==2||handoff?.control!=="for"||!fittedPlayer(session,handoff.controllerId)||
    !Array.isArray(session.individualBallScenarios)||session.individualBallScenarios.length>18)return null;
  const segment=session.timeline.length,planId=session.activePlanSnapshot?.id||session.tacticSnapshot?.id||session.selectedTacticId;
  const candidates=session.individualBallScenarios.filter(c=>c?.segment===segment);
  if(candidates.length!==1||!planId||handoff.segment!==segment)return null;
  const c=candidates[0];
  if(c.version!==1||c.basis!=="authored_scenario"||c.evidence!=="supported"||c.planId!==planId||
    c.carrierId!==handoff.controllerId||c.sourceSegment!==handoff.sourceSegment||
    !seconds(c.windowSeconds)||c.windowSeconds<=0||!seconds(c.pressureSeconds)||!seconds(c.shieldUntilSeconds)||
    !["wins","contested","unknown"].includes(c.challenge)||!c.primary||!c.support||
    new Set([c.carrierId,c.primary.receiverId,c.support.receiverId]).size!==3)return null;
  for(const p of [c.primary,c.support]){
    if(!fittedPlayer(session,p.receiverId)||!["open","covered","unknown"].includes(p.lane)||
      !["clear","offside","unknown"].includes(p.offside)||
      ![p.releaseSeconds,p.ballArrivalSeconds,p.receiverArrivalSeconds,p.defenderArrivalSeconds].every(seconds)||
      p.ballArrivalSeconds<p.releaseSeconds||p.defenderArrivalSeconds<p.releaseSeconds)return null;
  }
  const choices=[["forward",c.primary],["support",c.support]].map(([route,p])=>{
    const receiptAt=Math.max(p.ballArrivalSeconds,p.receiverArrivalSeconds);
    return {route,receiverId:p.receiverId,lane:p.lane,offside:p.offside,
      releaseSeconds:p.releaseSeconds,ballArrivalSeconds:p.ballArrivalSeconds,
      receiverArrivalSeconds:p.receiverArrivalSeconds,defenderArrivalSeconds:p.defenderArrivalSeconds,receiptAt,
      available:p.lane==="open"&&p.offside==="clear"&&p.releaseSeconds<c.pressureSeconds&&receiptAt<=c.windowSeconds};
  });
  // Preference uses the known lane and release/arrival window. The
  // subsequent defensive race decides actual receipt; never re-route
  // an already released pass to erase a turnover.
  const selected=choices.find(p=>p.available);
  let route,status,controllerId=null;
  if(selected){
    route=selected.route;
    status=selected.receiptAt<selected.defenderArrivalSeconds?"received":
      selected.receiptAt===selected.defenderArrivalSeconds?"contested":"intercepted";
    if(status==="received")controllerId=selected.receiverId;
  }else{
    route="retain";
    if(c.pressureSeconds>c.windowSeconds||c.shieldUntilSeconds>=c.windowSeconds){
      status="retained";controllerId=c.carrierId;
    }else status=c.challenge==="wins"?"dispossessed":c.challenge==="contested"?"contested":"unresolved";
  }
  const cause=route==="retain"?"Fremover- og støttepasningen er ikke bekreftet tilgjengelig; ballføreren forsøker å beholde ballen.":
    route==="forward"?"Ballføreren velger det tilgjengelige fremovervinduet.":"Ballføreren velger støttepasningen fordi fremovervinduet er stengt.";
  return {version:6,situation:"individual_ball_action",planId,route,status,side:null,xgDeltaFor:0,xgDeltaAgainst:0,cause,
    steps:[{order:1,action:"Vurder kjent ballfører, mottakere og forsvarspress",result:"completed"},
      {order:2,action:cause,result:route},{order:3,action:"Avgjør kontroll etter den valgte handlingen",result:status}],
    evidence:{basis:"authored_individual_ball_action_not_tracking",individualAction:{
      segment,sourceSegment:handoff.sourceSegment,carrierId:c.carrierId,windowSeconds:c.windowSeconds,
      pressureSeconds:c.pressureSeconds,shieldUntilSeconds:c.shieldUntilSeconds,challenge:c.challenge,
      choices,selectedReceiverId:selected?.receiverId??null,controllerId,status},
      eventCount:1,randomDraws:0}};
}
// V20: propagate only an explicit terminal open-play outcome. A chance
// (even if missed), half-time, an ambiguous outcome or no executed
// specialist ends the chain. Team control does not imply a named carrier.
function terminalControl(phase,incoming){
  if(incoming==="for"&&phase.situation==="high_press_vs_build_up"){
    if(["breakthrough","retained"].includes(phase.status)&&!phase.transition)return "for";
    if(phase.status==="turnover"){
      if(phase.transition?.outcome==="regained")return "for";
      if(!phase.transition||phase.transition.outcome==="counterattack")return "against";
    }
  }
  if(incoming==="for"&&phase.situation==="compact_block_vs_attack"&&phase.status==="breakthrough")return "for";
  if(incoming==="against"&&phase.situation==="our_press_vs_opponent_build_up"){
    if(phase.status==="regain"&&phase.evidence?.regainCounterpress?.status!=="regain_lost")return "for";
    if(["escaped","regain_lost","recycled"].includes(phase.status))return "against";
    if(phase.status==="contained"&&["released","wide_reply"].includes(phase.evidence?.secondBallRelease?.status))return "for";
  }
  return null;
}
function resolveContinuousHandoff(session,previous,phase){
  const incoming=phase?.evidence?.ballHandoff;
  const segment=session.timeline.length;
  if(session.causalContinuousBallVersion!==1||session.matchClockVersion!==2||
    segment<2||segment>=18||previous.chances!==0||
    previous.range?.to!==segment*5||previous.range?.from!==(segment-1)*5+1||
    !incoming||incoming.segment!==previous.segment||incoming.sourceSegment!==previous.segment-1)return null;
  // Re-derive the incoming state from the prior prefix rather than accepting
  // arbitrary stored control. The recursion is bounded by the 18 periods.
  const prefix=session.timeline.slice(0,-1);
  const verified=resolveBallHandoff({...session,timeline:prefix,score:prefix.at(-1).scoreAfter});
  if(!verified||Object.keys(verified).length!==Object.keys(incoming).length||
    Object.keys(verified).some(k=>verified[k]!==incoming[k]))return null;
  let control,controllerId=null;
  if(phase.situation==="individual_ball_action"){
    const executed=resolveIndividualBallAction({...session,timeline:prefix,score:prefix.at(-1).scoreAfter,
      activePlanSnapshot:{id:phase.planId}},verified);
    if(!executed||executed.route!==phase.route||executed.status!==phase.status||
      JSON.stringify(executed.evidence.individualAction)!==JSON.stringify(phase.evidence.individualAction))return null;
    control=["received","retained"].includes(phase.status)?"for":
      ["intercepted","dispossessed"].includes(phase.status)?"against":phase.status==="contested"?"loose":null;
    controllerId=executed.evidence.individualAction.controllerId;
    if(control==="for"&&!activePlayer(session,controllerId))return null;
  }else control=terminalControl(phase,verified.control);
  if(!control)return null;
  return {basis:"simulated_terminal_control_not_tracking",source:verified.source,
    sourceSegment:previous.segment,segment,localState:phase.transition?.outcome||phase.status,control,
    controllerId,rootSegment:verified.rootSegment??verified.sourceSegment,
    chainDepth:(verified.chainDepth??1)+1,extraRandomDraws:0,additionalShot:false};
}
export function resolveBallHandoff(session){
  if(session?.causalBallContinuationVersion!==1||!Array.isArray(session.timeline)||!session.timeline.length)return null;
  const segment=session.timeline.length,previous=session.timeline[segment-1],phase=previous?.tacticalPhase,e=phase?.evidence;
  if(previous?.segment!==segment-1||previous.goalsFor!==0||previous.goalsAgainst!==0||
    !previous.scoreAfter||!session.score||previous.scoreAfter.for!==session.score.for||
    previous.scoreAfter.against!==session.score.against)return null;
  if(session.causalContinuousBallVersion===1&&session.matchClockVersion===2&&previous.range?.to===45)return null;
  if(e?.ballHandoff)return resolveContinuousHandoff(session,previous,phase);
  if(!Number.isInteger(e?.period))return null;
  const event=session.events?.[e.period];
  if(!event||event.id!==e.eventId)return null;
  if(session.matchClockVersion===2){
    if(previous.clockBlock!==e.period||previous.endsManagerBlock!==true)return null;
  }else if(e.period!==previous.segment)return null;
  let source,localState,control,controllerId=null;
  if(phase.situation==="restart_rule"&&phase.status==="play_on"&&previous.chances===0&&
    event.id==="restart_rule_scenario"&&event.restartScenario?.side==="for"&&
    event.restartScenario?.period===e.period&&event.restartScenario?.continuation?.version===1&&
    e.rule?.status==="play_on"){
    const c=e.continuation;
    if(c?.basis!=="authored_restart_continuation_not_tracking"||c.ballInPlay!==true||
      c.additionalShot!==false||c.extraRandomDraws!==0||
      !activePlayer(session,c.takerId)||!activePlayer(session,c.receiverId)||!activePlayer(session,c.nextReceiverId))return null;
    source="restart";localState=c.nextState;
    if(localState==="own_control"){
      controllerId=c.controllingPlayerId;
      if(controllerId!==(c.nextAttempted?c.nextReceiverId:c.receiverId))return null;
      control="for";
    }else if(localState==="opponent_control")control="against";
    else if(localState==="contested")control="loose";
    else return null; // offside or unresolved rule is not open play
  }else if(phase.situation==="finishing_duel"&&phase.status==="saved"&&previous.chances===1&&
    event.id==="finishing_duel_scenario"&&event.finishingScenario?.side==="against"&&
    event.finishingScenario?.period===e.period&&event.finishingScenario?.keeperContinuation?.version===1&&
    e.duelShot?.outcome==="saved"&&e.duelShot.side==="against"&&e.duelShot.scored===false){
    const c=e.keeperContinuation;
    if(c?.basis!=="authored_keeper_continuation_not_tracking"||c.additionalShot!==false||c.extraRandomDraws!==0||
      c.keeperId!==e.actorPlayerId||!activePlayer(session,c.keeperId,true))return null;
    source="keeper";localState=c.nextState;
    if(localState==="own_outlet_control"&&c.distributed===true&&c.recovery==="keeper_control"){
      controllerId=c.outletId;control="for";
    }else if(localState==="keeper_holds"&&c.recovery==="keeper_control"&&c.distributed===false){
      controllerId=c.keeperId;control="for";
    }else if(localState==="own_defender_control"&&c.recovery==="defender_control"&&c.distributed===false){
      controllerId=e.defenderPlayerId;control="for";
    }else if(localState==="opponent_rebound_control"&&c.recovery==="opponent_control"&&c.distributed===false)control="against";
    else if(localState==="loose_ball"&&c.recovery==="contested"&&c.distributed===false)control="loose";
    else return null;
  }else return null;
  if(control==="for"&&!activePlayer(session,controllerId))return null;
  return {basis:"bounded_previous_event_control_not_tracking",source,sourceSegment:previous.segment,
    segment,localState,control,controllerId,extraRandomDraws:0,additionalShot:false};
}
// A handoff selects which existing specialist may own the next period.
// It does not duplicate its xG, and it cannot claim a second dedicated shot.
export function attachBallHandoff(phase,handoff,planId){
  if(!handoff)return phase;
  if(phase)return {...phase,evidence:{...phase.evidence,ballHandoff:handoff}};
  const cause=handoff.control==="loose"?"Returen er omstridt; ingen sikker oppbyggings- eller presskjede kan aktiveres.":
    handoff.control==="for"?"Eget lag har kontroll fra forrige hendelse; ingen kompatibel spesialistkjede er etablert.":
    "Motstanderen har kontroll fra forrige hendelse; ingen kompatibel spesialistkjede er etablert.";
  return {version:6,situation:"ball_continuation",planId,route:"bounded_handoff",status:handoff.control,
    side:null,xgDeltaFor:0,xgDeltaAgainst:0,cause,steps:[{order:1,action:cause,result:handoff.control}],
    evidence:{basis:"bounded_previous_event_control_not_tracking",ballHandoff:handoff,eventCount:0,randomDraws:0}};
}
