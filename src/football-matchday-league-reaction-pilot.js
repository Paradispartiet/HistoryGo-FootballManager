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
function recentWideBreakthroughs(session,planId,wideLane,version){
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
      origin?.basis!==`simulated_league_collective_cover_v${version}_not_tracking`||
      origin.profileId!==profileId||origin.wideLane!==wideLane||
      !Array.isArray(s.considered)||!Array.isArray(r.options))return null;
    const considered=s.considered.filter(o=>o.choice===m.choice&&o.receiverId===m.receiverId&&o.lane==="open"&&o.available===true);
    const open=r.options.filter(o=>o.choice===m.choice&&o.receiverId===m.receiverId&&o.lane===wideLane&&o.laneState==="open");
    if(considered.length!==1||open.length!==1)return null;
    const counter=r.ownLeagueCounter;
    const short=version>=6&&counter?.action==="short_wide_support_and_late_check"&&
      counter.receiverId===m.receiverId&&counter.basis==="authored_short_support_counterfactual_not_tracking";
    observations.push({segment,receiverId:m.receiverId,...(version>=6?{carrierId:m.forwardId,short}:{})});
  }
  return {basis:"two_consecutive_simulated_open_wide_breakthroughs",
    lane:wideLane,observations,baselineReactionSeconds:model.reactionSeconds,
    adjustedReactionSeconds:1,durationPeriods:1,extraRandomDraws:0};
}
// V3: bounded, mirrored aggregate screening bands. Coordinates are model
// conventions, not a reconstructed match or positions of named opponents.
// Existing game-model compactness and line-height scores determine the
// band's dimensions; no inference of individual physical capabilities.
function leagueScreeningBands(session,alternatives,wideLane,memory){
  if(session.causalOpponentFormationGeometryVersion!==1)return null;
  const traits=session.opponent.styleTraits;
  const compactness=traits?.defensiveCompactness,highLine=traits?.highLine;
  if(![compactness,highLine].every(v=>Number.isFinite(v)&&v>=0&&v<=100))return null;
  const direction=wideLane==="left_wide"?-1:1;
  const middleWidth=18-4*compactness/100,defenceWidth=26-4*compactness/100;
  const defenceY=70-highLine/10;
  const midShift=direction*(memory?8:2),defShift=direction*(memory?6:2);
  const band=(centre,width,y)=>({left:centre-width/2,right:centre+width/2,y});
  const targets=alternatives.map(a=>{
    const position=a.receiver.position;
    const x=a.choice==="wide_layoff"?(position==="LW"?7:59):33;
    const y=a.choice==="wide_layoff"?55:a.choice==="turn_and_release"?75:
      a.choice==="shield_and_recycle"?30:position==="DM"?40:position==="AM"?55:51;
    return {choice:a.choice,receiverId:a.receiver.playerId,x,y};
  });
  return {basis:"authored_screening_bands",evidence:"supported",
    coordinateFrame:"own_goal_y0_left_x0",pitchWidth:66,pitchLength:105,
    carrier:{x:33,y:35},targets,shiftEndSeconds:2,
    lines:[
      {id:"midfield",halfDepth:1,start:band(33,middleWidth,45),
        end:band(33+midShift,middleWidth,45)},
      {id:"defence",halfDepth:1,start:band(33,defenceWidth,defenceY),
        end:band(33+defShift,defenceWidth,defenceY-(memory?2:0))}
    ]};
}
export function createLeagueOpponentReactionCue(session,forward,alternatives){
  const opponent=session?.opponent,shape=opponent?.tacticalBehaviour;
  if(![1,2,3,4,6,7,8].includes(session?.causalLeagueReactionPilotVersion)||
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
  const memory=version>=2?recentWideBreakthroughs(session,planId,wideLane,version):null;
  let formationGeometry=version>=3?leagueScreeningBands(session,alternatives,wideLane,memory):null;
  if(version>=3&&!formationGeometry)return null;
  const link=session.leagueLinkReceptionTrial;
  const linkValid=session.causalLeagueLinkMovementVersion===1&&version===8&&formationGeometry&&
    link?.basis==="nominal_link_reception_trial"&&link.playerId===carrier.playerId&&
    link.period===session.timeline.length&&link.profileId===opponent.id&&link.wideLane===wideLane&&
    carrier.slotId==="st1"&&link.fromSlot===(link.target?.x===23?"cb1":link.target?.x===43?"cb2":null)&&
    link.target?.y===35&&link.readySeconds===1.6&&link.readySeconds<=model.releaseSeconds;
  if(linkValid){
    formationGeometry={...formationGeometry,carrier:{...link.target}};
    for(const m of movements){
      const target=formationGeometry.targets.find(t=>t.choice===m.choice);
      m.flightSeconds=Math.max(model.flightSeconds,Math.hypot(target.x-link.target.x,target.y-link.target.y)/26);
    }
  }
  const shortAnticipated=version>=6&&!!memory&&memory.observations.every(o=>
    o.short&&o.receiverId===wide.receiver.playerId&&o.carrierId===carrier.playerId);
  const reactionSeconds=shortAnticipated ? .25 : (memory?.adjustedReactionSeconds??model.reactionSeconds);
  const origin={basis:version===1?BASIS:`simulated_league_collective_cover_v${version}_not_tracking`,
    version,profileId:opponent.id??null,
    profilePrinciple:"collective_central_cover",wideLane,
    timingBasis:"provisional_model_constants_not_observed",orientationBasis:"assumed_sideways_reception",
    pressureBasis:"assumed_light_pressure",coverPolicy:memory?"central_hold_and_anticipate_repeated_wide_exit":"central_hold_and_delayed_wide_follow",
    timing:{...model,reactionSeconds},...(version>=2?{memory}:{}),
    ...(version>=6?{shortAnticipated}:{}),
    ...(formationGeometry?{geometryBasis:"nominal_lane_targets_and_aggregate_bands_not_tracking",
      geometryInputs:{defensiveCompactness:opponent.styleTraits.defensiveCompactness,highLine:opponent.styleTraits.highLine},
      geometryConvention:{pitchWidth:66,pitchLength:105,carrier:{...formationGeometry.carrier},shiftEndSeconds:2}}:{}),
    ...(linkValid?{linkReception:{...link,target:{...link.target}}}:{}),
    extraRandomDraws:0,scoring:"existing_execution_only"};
  // Adapter into the existing authored-scenario contract. Provenance is
  // separately returned by the resolver; never write this to club data.
  return {origin,cue:{basis:"authored_scenario",evidence:"supported",period:session.timeline.length,
    planId,carrierId:carrier.playerId,orientation:"sideways",pressure:"light",releaseSeconds:model.releaseSeconds,
    movements,staticCoveredLanes:[],...(formationGeometry?{formationGeometry}:{}),coverUnits:[
      {unitId:"model-central-screen",initialLane:"central",policy:"hold",
        reactionSeconds:0,travelSeconds:model.travelSeconds},
      {unitId:"model-wide-response",initialLane:"depth",policy:"follow",triggerChoice:"wide_layoff",
        reactionSeconds,travelSeconds:model.travelSeconds}
    ]}};
}
