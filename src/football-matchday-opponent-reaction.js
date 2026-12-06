// One abstract opposing cover unit, not a named or tracked footballer.
// The unit reacts to an explicitly timed movement, using authored response
// times. Generate candidate windows, never new opponent skills or xG.
const finite=v=>typeof v==="number"&&Number.isFinite(v);
const time=v=>finite(v)&&v>=0&&v<=20;
const LANES=["central","left_wide","right_wide","depth","support"];
function laneFor(a){
  if(a.choice==="central_layoff")return "central";
  if(a.choice==="turn_and_release")return "depth";
  if(a.choice==="shield_and_recycle")return "support";
  if(a.choice==="wide_layoff")return a.receiver?.position==="LW"?"left_wide":
    a.receiver?.position==="RW"?"right_wide":null;
  return null;
}
export function resolveOpponentReactionWindows(session,forward,alternatives){
  const shape=session?.opponent?.tacticalBehaviour,c=shape?.ownOpponentReaction;
  const period=Array.isArray(session?.timeline)?session.timeline.length:0;
  const planId=session?.activePlanSnapshot?.id||session?.tacticSnapshot?.id||session?.selectedTacticId;
  if(session?.causalOpponentReactionWindowsVersion!==1||
    session.causalAutonomousSpaceChoiceVersion!==1||shape?.ownSpaceChoice!=null||
    shape?.pressCoordination!=="collective"||
    c?.basis!=="authored_scenario"||c.evidence!=="supported"||c.period!==period||
    c.planId!==planId||c.carrierId!==forward?.playerId||
    !["forward","sideways","backwards"].includes(c.orientation)||
    !["free","light","hard"].includes(c.pressure)||!time(c.releaseSeconds)||
    !Array.isArray(alternatives)||alternatives.length<2||
    !Array.isArray(c.movements)||c.movements.length!==alternatives.length||
    new Set(c.movements.map(m=>m?.choice)).size!==alternatives.length||
    !Array.isArray(c.staticCoveredLanes)||new Set(c.staticCoveredLanes).size!==c.staticCoveredLanes.length||
    c.staticCoveredLanes.some(l=>!LANES.includes(l))||
    !LANES.includes(c.coverUnit?.initialLane)||!["hold","follow"].includes(c.coverUnit?.policy)||
    !time(c.coverUnit.reactionSeconds)||!time(c.coverUnit.travelSeconds)||
    c.coverUnit.travelSeconds<=0)return null;
  const options=[];
  for(const a of alternatives){
    const lane=laneFor(a),m=c.movements.find(m=>m?.choice===a.choice);
    if(!lane||!m||m.receiverId!==a.receiver?.playerId||
      ![m.startSeconds,m.readySeconds,m.flightSeconds,m.deadlineSeconds].every(time)||
      m.startSeconds>m.readySeconds||m.flightSeconds<=0||
      m.deadlineSeconds<=c.releaseSeconds)return null;
    const receptionSeconds=Math.max(c.releaseSeconds,m.readySeconds)+m.flightSeconds;
    if(receptionSeconds>20)return null;
    options.push({choice:a.choice,receiverId:m.receiverId,lane,startSeconds:m.startSeconds,
      readySeconds:m.readySeconds,flightSeconds:m.flightSeconds,deadlineSeconds:m.deadlineSeconds,receptionSeconds});
  }
  const unit=c.coverUnit,trigger=options.find(o=>o.choice===unit.triggerChoice);
  if(!trigger||trigger.lane===unit.initialLane)return null;
  const responseStart=unit.policy==="follow"?trigger.startSeconds+unit.reactionSeconds:null;
  const responseEnd=responseStart===null?null:responseStart+unit.travelSeconds;
  if(responseEnd!==null&&responseEnd>20)return null;
  // During the transfer both lanes are conservatively treated as covered.
  // Only after completion can the original lane be released. A separate
  // stationary cover assignment prevents false opening of that lane.
  const resolved=options.map(o=>{
    const originCovered=o.lane===unit.initialLane&&
      (responseEnd===null||c.releaseSeconds<responseEnd);
    const destinationCovered=o.lane===trigger.lane&&responseStart!==null&&
      o.receptionSeconds>=responseStart;
    const stationaryCovered=c.staticCoveredLanes.includes(o.lane);
    const covered=originCovered||destinationCovered||stationaryCovered;
    return {...o,originCovered,destinationCovered,stationaryCovered,
      laneState:covered?"covered":"open"};
  });
  return {cue:{basis:"authored_scenario",evidence:"supported",period,planId,
    carrierId:c.carrierId,orientation:c.orientation,pressure:c.pressure,releaseSeconds:c.releaseSeconds,
    windows:resolved.map(o=>({choice:o.choice,receiverId:o.receiverId,lane:o.laneState,
      arrivalSeconds:o.receptionSeconds,deadlineSeconds:o.deadlineSeconds}))},
    evidence:{basis:"simulated_abstract_cover_reaction_not_tracking",period,planId,
      carrierId:c.carrierId,initialLane:unit.initialLane,targetLane:trigger.lane,
      policy:unit.policy,triggerChoice:trigger.choice,triggerReceiverId:trigger.receiverId,
      responseStart,responseEnd,staticCoveredLanes:c.staticCoveredLanes.slice(),options:resolved,
      extraRandomDraws:0,scoring:"existing_execution_only"}};
}
