// Explicit opt-in league pilot. Numbers are authored GAME-MODEL assumptions,
// not measured reaction times, body angles or named opponent coordinates.
// The sourced profile qualifies the central collective cover principle only.
// No RNG, scoring, persistent cue or player attribute mutation.
const BASIS="simulated_league_collective_cover_v1_not_tracking";
const model=Object.freeze({releaseSeconds:2,startSeconds:1,readySeconds:2,
  flightSeconds:1,deadlineSeconds:6,reactionSeconds:3,travelSeconds:1});
export function createLeagueOpponentReactionCue(session,forward,alternatives){
  const opponent=session?.opponent,shape=opponent?.tacticalBehaviour;
  if(session?.causalLeagueReactionPilotVersion!==1||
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
  const origin={basis:BASIS,version:1,profileId:opponent.id??null,
    profilePrinciple:"collective_central_cover",wideLane:wide.receiver.position==="LW"?"left_wide":"right_wide",
    timingBasis:"provisional_model_constants_not_observed",orientationBasis:"assumed_sideways_reception",
    pressureBasis:"assumed_light_pressure",coverPolicy:"central_hold_and_delayed_wide_follow",
    timing:{...model},extraRandomDraws:0,scoring:"existing_execution_only"};
  // Adapter into the existing authored-scenario contract. Provenance is
  // separately returned by the resolver; never write this to club data.
  return {origin,cue:{basis:"authored_scenario",evidence:"supported",period:session.timeline.length,
    planId,carrierId:carrier.playerId,orientation:"sideways",pressure:"light",releaseSeconds:model.releaseSeconds,
    movements,staticCoveredLanes:[],coverUnits:[
      {unitId:"model-central-screen",initialLane:"central",policy:"hold",
        reactionSeconds:0,travelSeconds:model.travelSeconds},
      {unitId:"model-wide-response",initialLane:"depth",policy:"follow",triggerChoice:"wide_layoff",
        reactionSeconds:model.reactionSeconds,travelSeconds:model.travelSeconds}
    ]}};
}
