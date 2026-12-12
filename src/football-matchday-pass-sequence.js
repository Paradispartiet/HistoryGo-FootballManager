// Opt-in V10: split the EXISTING phase probability into a two-pass
// chain without a second roll, bonus or fictitious first-pass window.
// This is conditional model attribution, not measured pass completion.
export function createLeaguePassSequence(session,meeting,probability,feedEstimate){
  const s=meeting?.spatialChoice,r=s?.opponentReaction;
  if(session?.causalLeaguePassSequenceVersion!==1||
    session.causalLeagueReactionPilotVersion!==8||
    s?.basis!=="generated_cover_reaction_windows_not_tracking"||
    r?.scenarioOrigin?.version!==8||s.executionGate||
    !["kept","changed"].includes(s.status)||s.selectedChoice!==meeting.choice||
    !["wide_layoff","central_layoff","turn_and_release","shield_and_recycle"].includes(meeting.choice)||
    !Number.isFinite(probability)||probability<=0||probability>1||
    !Number.isFinite(feedEstimate)||feedEstimate<=0||feedEstimate>1||
    !Array.isArray(meeting.players)||!Array.isArray(s.considered)||!Array.isArray(r.options))return null;
  const forward=meeting.forward,receiver=meeting.receiver;
  const from=meeting.retainedRestart?meeting.players[0]:meeting.players.find(p=>p.position==="CB");
  if(![from,forward,receiver].every(p=>typeof p?.playerId==="string"&&p.playerId)||
    from.playerId===forward.playerId||forward.playerId===receiver.playerId||
    ![forward,receiver].every(p=>meeting.players.some(a=>a.playerId===p.playerId))||
    (meeting.retainedRestart&&from.playerId!==meeting.retainedRestart.returnReceiverId)||
    !s.considered.some(o=>o.choice===meeting.choice&&o.receiverId===receiver.playerId&&o.available===true&&o.lane==="open")||
    !r.options.some(o=>o.choice===meeting.choice&&o.receiverId===receiver.playerId&&o.laneState==="open"&&
      Number.isFinite(o.receptionSeconds)&&Number.isFinite(o.deadlineSeconds)&&o.receptionSeconds<=o.deadlineSeconds))return null;
  // The existing estimate uses the actual initial actors. Bound it below
  // by whole-chain success so the conditional second leg never exceeds 1.
  const feedProbability=Math.max(probability,feedEstimate);
  return {basis:"conditional_two_pass_attribution_not_tracking",
    choice:meeting.choice,fromId:from.playerId,linkId:forward.playerId,toId:receiver.playerId,
    initialActors:meeting.players.filter(p=>p.playerId!==receiver.playerId||p.playerId===from.playerId||p.playerId===forward.playerId)
      .map(p=>p.playerId),feedProbability,exitGivenFeed:probability/feedProbability,
    sequenceProbability:probability,firstPassWindowKnown:false,extraRandomDraws:0,scoring:"existing_execution_only"};
}
export function resolveLeaguePassSequence(sequence,roll){
  if(!sequence||!Number.isFinite(roll))return null;
  const u=Math.min(.999999999,Math.max(0,roll));
  const first=u<sequence.feedProbability,second=u<sequence.sequenceProbability;
  return {...sequence,failedLeg:!first?1:!second?2:null,legs:[
    {fromId:sequence.fromId,toId:sequence.linkId,result:first?"completed":"failed"},
    {fromId:sequence.linkId,toId:sequence.toId,result:!first?"not_attempted":second?"completed":"failed"}
  ]};
}
