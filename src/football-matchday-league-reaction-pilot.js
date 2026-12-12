// Explicit opt-in league pilot. Numbers are authored GAME-MODEL assumptions,
// not measured reaction times, body angles or named opponent coordinates.
// The sourced profile qualifies the central collective cover principle only.
// No RNG, scoring, persistent cue or player attribute mutation.
const BASIS="simulated_league_collective_cover_v1_not_tracking";
const model=Object.freeze({releaseSeconds:2,startSeconds:1,readySeconds:2,
  flightSeconds:1,deadlineSeconds:6,reactionSeconds:3,travelSeconds:1});
// V2: only consecutive, actually executed and successful open-wide windows
// in this same simulated plan/lane/profile trigger a one-period response.
// A failed pass, fallback, missing evidence or different lane resets it.
function recentWideBreakthroughs(session,planId,wideLane){
  const period=session.timeline.length,profileId=session.opponent.id;
  if(period<2||typeof profileId!=="string"||!profileId)return null;
  const observations=[];
  for(const segment of [period-2,period-1]){
    const p=session.timeline[segment],phase=p?.tacticalPhase,m=phase?.evidence?.meetingForward;
    const s=m?.spatialChoice,r=s?.opponentReaction,origin=r?.scenarioOrigin;
    if(p?.segment!==segment||!["for","against"].every(side=>
      Number.isFinite(p.expectedGoals?.[side])&&p.expectedGoals[side]>=0)||
      phase?.situation!=="high_press_vs_build_up"||phase.route!=="third_man"||
      phase.status!=="breakthrough"||phase.side!=="for"||phase.planId!==planId||
      m?.choice!=="wide_layoff"||s?.basis!=="generated_cover_reaction_windows_not_tracking"||
      !["kept","changed"].includes(s.status)||s.selectedChoice!==m.choice||
      s.period!==segment||s.planId!==planId||s.carrierId!==m.forwardId||
      r?.basis!=="simulated_collective_cover_reaction_not_tracking"||
      r.period!==segment||r.planId!==planId||r.carrierId!==m.forwardId||
      origin?.basis!=="simulated_league_collective_cover_v2_not_tracking"||
      origin.profileId!==profileId||origin.wideLane!==wideLane||
      !Array.isArray(s.considered)||!Array.isArray(r.options))return null;
    const considered=s.considered.filter(o=>o.choice===m.choice&&o.receiverId===m.receiverId&&o.lane==="open"&&o.available===true);
    const open=r.options.filter(o=>o.choice===m.choice&&o.receiverId===m.receiverId&&o.lane===wideLane&&o.laneState==="open");
    if(considered.length!==1||open.length!==1)return null;
    observations.push({segment,receiverId:m.receiverId});
  }
  return {basis:"two_consecutive_simulated_open_wide_breakthroughs",
    lane:wideLane,observations,baselineReactionSeconds:model.reactionSeconds,
    adjustedReactionSeconds:1,durationPeriods:1,extraRandomDraws:0};
}
export function createLeagueOpponentReactionCue(session,forward,alternatives){
  const opponent=session?.opponent,shape=opponent?.tacticalBehaviour;
  if(![1,2].includes(session?.causalLeagueReactionPilotVersion)||
    session.causalCollectiveOpponentCoverVersion!==1||
    session.causalOpponentReactionWindowsVersion!==1||
    session.causalAutonomousSpaceChoiceVersion!==1||
    opponent?.isClubProfile!==true||opponent.isPlayoff||
    shape?.pressCoordination!=="collective"||shape.passingLaneCover!=="central"||
    shape.ownOpponentReaction!=null||shape.ownSpaceChoice!=null||
    !Array.isArray(opponent.tacticalBehaviourEvidence?.sources)||
    !opponent.tacticalBehaviourEvidence.sources.some(s=>typeof s?.url==="string"&&s.url.startsWith("https://"))||
    !Array.isArray(session.timeline)||!Array.isArray(session.lineupSnapshot)||
    session.lineupSnapshot.length!==11||new Set(session.lineupSnapshot.map(p=>p?.playerId)).size!==11||
    session.lineupSnapshot.some(p=>typeof p?.playerId!=="string"||!p.playerId||
      p.matchFitKnown!==true||!Number.isFinite(p.matchScore)||p.matchScore<0||p.matchScore>100)||
    !Array.isArray(alternatives)||alternatives.length<2||alternatives.length>4||
    new Set(alternatives.map(a=>a?.choice)).size!==alternatives.length)return null;
  const planId=session.activePlanSnapshot?.id||session.tacticSnapshot?.id||session.selectedTacticId;
  if(!["patient_build_up","central_possession_4231"].includes(planId))return null;
  const lineup=new Map(session.lineupSnapshot.map(p=>[p.playerId,p]));
  const carrier=lineup.get(forward?.playerId);
  if(!carrier||carrier.position!=="ST"||carrier.roleId!=="linking_striker")return null;
  const central=alternatives.find(a=>a.choice==="central_layoff"),wide=alternatives.find(a=>a.choice==="wide_layoff");
  if(!central||!wide)return null;
  const validPositions={central_layoff:["DM","CM","AM"],wide_layoff:["LW","RW"],
    turn_and_release:["ST"],shield_and_recycle:["DM","CM"]};
  for(const a of alternatives){
    const receiver=lineup.get(a.receiver?.playerId);
    if(!receiver||receiver.playerId===carrier.playerId||
      receiver.position!==a.receiver.position||receiver.roleId!==a.receiver.roleId||
      !validPositions[a.choice]?.includes(receiver.position))return null;
  }
  const movements=alternatives.map(a=>({choice:a.choice,receiverId:a.receiver.playerId,
    startSeconds:model.startSeconds,readySeconds:model.readySeconds,
    flightSeconds:model.flightSeconds,deadlineSeconds:model.deadlineSeconds}));
  const version=session.causalLeagueReactionPilotVersion;
  const wideLane=wide.receiver.position==="LW"?"left_wide":"right_wide";
  const memory=version===2?recentWideBreakthroughs(session,planId,wideLane):null;
  const reactionSeconds=memory?.adjustedReactionSeconds??model.reactionSeconds;
  const origin={basis:version===1?BASIS:"simulated_league_collective_cover_v2_not_tracking",
    version,profileId:opponent.id??null,
    profilePrinciple:"collective_central_cover",wideLane,
    timingBasis:"provisional_model_constants_not_observed",orientationBasis:"assumed_sideways_reception",
    pressureBasis:"assumed_light_pressure",coverPolicy:memory?"central_hold_and_anticipate_repeated_wide_exit":"central_hold_and_delayed_wide_follow",
    timing:{...model,reactionSeconds},...(version===2?{memory}:{}),
    extraRandomDraws:0,scoring:"existing_execution_only"};
  // Adapter into the existing authored-scenario contract. Provenance is
  // separately returned by the resolver; never write this to club data.
  return {origin,cue:{basis:"authored_scenario",evidence:"supported",period:session.timeline.length,
    planId,carrierId:carrier.playerId,orientation:"sideways",pressure:"light",releaseSeconds:model.releaseSeconds,
    movements,staticCoveredLanes:[],coverUnits:[
      {unitId:"model-central-screen",initialLane:"central",policy:"hold",
        reactionSeconds:0,travelSeconds:model.travelSeconds},
      {unitId:"model-wide-response",initialLane:"depth",policy:"follow",triggerChoice:"wide_layoff",
        reactionSeconds,travelSeconds:model.travelSeconds}
    ]}};
}
