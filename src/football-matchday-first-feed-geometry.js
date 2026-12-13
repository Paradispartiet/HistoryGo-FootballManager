// Explicit nominal first-press scenario, not reconstructed opponent
// tracking. Slots fix the initial ball location; a continuous moving
// rectangular band approximates the collective first pressing line.
// All positions, times, dimensions and shifts are game-model assumptions.
const coordinates=Object.freeze({
  cb1:{position:"CB",x:18,y:18},cb2:{position:"CB",x:48,y:18},
  cm1:{position:"CM",x:21,y:30},cm2:{position:"CM",x:33,y:30},
  cm3:{position:"CM",x:45,y:30},st1:{position:"ST",x:33,y:35}
});
const finite=v=>typeof v==="number"&&Number.isFinite(v);
// Each inequality is affine over the interval. Intersect their feasible
// time intervals, including a tangential touch as a conservative screen.
export function intersectsMovingFeedBand(start,end,band){
  if(![start?.x,start?.y,end?.x,end?.y,band?.start?.left,band?.start?.right,
    band?.start?.y,band?.end?.left,band?.end?.right,band?.end?.y,band?.halfDepth].every(finite)||
    band.halfDepth<=0||band.start.left>=band.start.right||band.end.left>=band.end.right)return null;
  const values=(p,b)=>[p.x-b.left,b.right-p.x,p.y-b.y+band.halfDepth,b.y+band.halfDepth-p.y];
  const a=values(start,band.start),b=values(end,band.end);
  let lo=0,hi=1;
  for(let i=0;i<a.length;i++){
    if(a[i]<0&&b[i]<0)return false;
    if(a[i]<0)lo=Math.max(lo,-a[i]/(b[i]-a[i]));
    else if(b[i]<0)hi=Math.min(hi,a[i]/(a[i]-b[i]));
  }
  return lo<=hi;
}
// V14: adapt the first pressing line only after two consecutive completed
// two-pass exits with the same actual linking striker and movement side.
// Aggregate nominal cover, not an individual opponent tracking claim.
export function recentLinkMovements(session,from,to,wideLane){
  if(session.causalLeagueLinkReactionVersion!==1||session.causalLeagueLinkMovementVersion!==1||
    !["cb1","cb2"].includes(from.slotId)||session.timeline.length<2)return null;
  const planId=session.activePlanSnapshot?.id||session.tacticSnapshot?.id||session.selectedTacticId;
  if(!planId||!session.opponent?.id)return null;
  const targetX=from.slotId==="cb1"?23:43,observations=[];
  for(const segment of [session.timeline.length-2,session.timeline.length-1]){
    const p=session.timeline[segment],phase=p?.tacticalPhase,m=phase?.evidence?.meetingForward;
    const s=m?.passSequence,move=s?.linkMovement,origin=m?.spatialChoice?.opponentReaction?.scenarioOrigin;
    if(p?.segment!==segment||phase?.situation!=="high_press_vs_build_up"||
      phase.route!=="third_man"||phase.status!=="breakthrough"||phase.side!=="for"||
      phase.planId!==planId||m.forwardId!==to.playerId||m.spatialChoice?.period!==segment||
      origin?.profileId!==session.opponent.id||origin.wideLane!==wideLane||
      move?.basis!=="nominal_link_movement_requalified_both_passes_not_tracking"||
      move.playerId!==to.playerId||move.to?.x!==targetX||move.to?.y!==35||
      move.secondPassRequalified!==true||s.fromId!==from.playerId||s.linkId!==to.playerId||
      s.firstFeedGeometry?.fromSlot!==from.slotId||s.firstFeedGeometry?.screened!==false||
      s.failedLeg!==null||s.legs?.length!==2||
      s.legs[0]?.fromId!==from.playerId||s.legs[0]?.toId!==to.playerId||
      s.legs[1]?.fromId!==to.playerId||s.legs[1]?.toId!==m.receiverId||
      !s.legs.every(l=>l.result==="completed"))return null;
    observations.push({segment,passerId:from.playerId,linkId:to.playerId,targetX});
  }
  return {basis:"two_consecutive_completed_link_movements_not_tracking",observations,
    shiftMeters:targetX<33?-10:10,durationPeriods:1,extraRandomDraws:0};
}
export function qualifyLeagueFirstFeed(session,meeting,sequence){
  const r=meeting?.spatialChoice?.opponentReaction,origin=r?.scenarioOrigin;
  const shape=session?.opponent?.tacticalBehaviour,traits=session?.opponent?.styleTraits;
  const formation=session?.formationSnapshot?.id||session?.selectedFormationId;
  if(session?.causalLeagueFirstFeedGeometryVersion!==1||session.causalLeaguePassSequenceVersion!==1||
    session.causalLeagueReactionPilotVersion!==8||formation!=="modern_433"||
    sequence?.basis!=="conditional_two_pass_attribution_not_tracking"||
    sequence.firstPassWindowKnown!==false||!finite(sequence.sequenceProbability)||sequence.sequenceProbability<=0||
    origin?.version!==8||origin.profileId!==session.opponent?.id||
    !["left_wide","right_wide"].includes(origin.wideLane)||
    r?.formationGeometry?.basis!=="simulated_aggregate_screening_bands_not_tracking"||
    shape?.pressCoordination!=="collective"||shape.passingLaneCover!=="central"||
    ![traits?.defensiveCompactness,traits?.highLine].every(v=>finite(v)&&v>=0&&v<=100)||
    !Array.isArray(meeting?.players)||!Array.isArray(session.lineupSnapshot))return null;
  const from=meeting.players.find(p=>p.playerId===sequence.fromId),to=meeting.forward;
  const a=coordinates[from?.slotId],b=coordinates[to?.slotId];
  if(!a||!b||a.position!==from.position||b.position!==to.position||to.playerId!==sequence.linkId||
    (meeting.retainedRestart?from.position!=="CM":from.position!=="CB")||
    ![from,to].every(p=>session.lineupSnapshot.filter(x=>x.playerId===p.playerId&&x.slotId===p.slotId&&x.position===p.position&&x.roleId===p.roleId).length===1))return null;
  const width=18-4*traits.defensiveCompactness/100;
  const y=27+(traits.highLine-70)*.05,direction=origin.wideLane==="left_wide"?-1:1;
  // Model first feed from .35 to 1.75 seconds, before the existing
  // 2-second release at the linking striker. The first line shifts
  // five nominal metres toward the threatened flank during this feed.
  const release=.35,reception=1.75;
  const rect=centre=>({left:centre-width/2,right:centre+width/2,y});
  const link=origin.linkReception;
  const moved=session.causalLeagueLinkMovementVersion===1&&link?.basis==="nominal_link_reception_trial"&&
    link.playerId===to.playerId&&link.fromSlot===from.slotId&&link.period===session.timeline.length&&
    link.profileId===session.opponent.id&&link.wideLane===origin.wideLane&&
    link.target?.x===(from.slotId==="cb1"?23:from.slotId==="cb2"?43:0)&&link.target?.y===35&&
    link.readySeconds===1.6&&link.readySeconds<=reception;
  const reaction=recentLinkMovements(session,from,to,origin.wideLane);
  // The additional lateral shift applies to the repeated movement trial,
  // not to the other initial passer or to an unmoved reception.
  const counter=r.ownLeagueCounter;
  const counterFrom=session.lineupSnapshot.find(p=>p.playerId===counter?.originalPasserId);
  const counterReaction=session.causalLeagueLinkCounterVersion===1&&
    counter?.action==="wide_decoy_opposite_halfspace"&&counter.alternatePasserId===from.playerId&&
    counter.receiverId===sequence.toId&&counterFrom?.position==="CB"&&counterFrom.slotId!==from.slotId&&
    recentLinkMovements(session,counterFrom,to,origin.wideLane);
  const band={start:rect(33),end:rect(33+direction*5+(moved&&reaction?reaction.shiftMeters:counterReaction?counterReaction.shiftMeters:0)),halfDepth:1};
  const start={x:a.x,y:a.y},end=moved?{...link.target}:{x:b.x,y:b.y};
  const screened=intersectsMovingFeedBand(start,end,band);
  if(screened===null)return null;
  return {basis:"nominal_moving_first_press_band_not_tracking",fromId:from.playerId,toId:to.playerId,
    fromSlot:from.slotId,toSlot:to.slotId,start,end,releaseSeconds:release,receptionSeconds:reception,
    band,laneState:screened?"covered":"open",screened,wideLane:origin.wideLane,
    inputs:{defensiveCompactness:traits.defensiveCompactness,highLine:traits.highLine},
    firstPassWindowKnown:true,observedTracking:false,...(moved?{linkReception:{...link,target:{...link.target}}}:{}),
    ...(reaction?{linkMovementReaction:{...reaction,appliedToMovementTrial:!!moved}}:{}),
    ...(counterReaction?{counterReaction:{...counterReaction,appliedToAlternateFeed:true}}:{}),extraRandomDraws:0};
}
export function applyLeagueFirstFeedGeometry(sequence,geometry){
  if(!sequence||!geometry)return sequence;
  return {...sequence,firstPassWindowKnown:true,firstFeedGeometry:geometry,
    baselineSequenceProbability:sequence.sequenceProbability,
    ...(geometry.screened?{feedProbability:0,exitGivenFeed:null,sequenceProbability:0}:{}),
    scoring:"existing_execution_only"};
}

// Select the initial passer before execution, never a free extra transfer.
// A retained restart already has a ball owner.
export function chooseLeagueAlternateFeed(session,meeting,sequence,firstFeed,rebuild){
  if(session?.causalLeagueAlternateFeedVersion!==1||!firstFeed?.screened||
    firstFeed.basis!=="nominal_moving_first_press_band_not_tracking"||
    firstFeed.fromId!==sequence?.fromId||meeting?.retainedRestart||
    !["cb1","cb2"].includes(firstFeed.fromSlot)||
    !Array.isArray(session.lineupSnapshot)||session.lineupSnapshot.length!==11||
    new Set(session.lineupSnapshot.map(p=>p.playerId)).size!==11||
    new Set(session.lineupSnapshot.map(p=>p.slotId)).size!==11||
    !Array.isArray(meeting.players)||typeof rebuild!=="function")return null;
  const original=meeting.players.find(p=>p.playerId===sequence.fromId);
  if(original?.position!=="CB"||original.slotId!==firstFeed.fromSlot)return null;
  const opposite=firstFeed.fromSlot==="cb1"?"cb2":"cb1";
  const alternative=session.lineupSnapshot.find(p=>p.slotId===opposite&&p.position==="CB"&&
    ["ball_playing_centre_back","duel_centre_back","stopper","libero"].includes(p.roleId)&&
    p.matchFitKnown===true&&finite(p.matchScore)&&p.matchScore>=0&&p.matchScore<=100&&
    !meeting.players.some(a=>a.playerId===p.playerId));
  if(!alternative)return null;
  const players=meeting.players.map(p=>p.playerId===original.playerId?alternative:p);
  const rebuilt=rebuild({...meeting,players});
  if(!rebuilt?.meeting||!rebuilt.sequence||rebuilt.sequence.fromId!==alternative.playerId||
    rebuilt.sequence.linkId!==sequence.linkId||rebuilt.sequence.toId!==sequence.toId||
    rebuilt.sequence.choice!==sequence.choice)return null;
  const geometry=qualifyLeagueFirstFeed(session,rebuilt.meeting,rebuilt.sequence);
  if(!geometry||geometry.screened)return null;
  return {...rebuilt,geometry,evidence:{basis:"alternate_initial_passer_selection_not_tracking",
    previousPasserId:original.playerId,selectedPasserId:alternative.playerId,
    previousSlot:original.slotId,selectedSlot:alternative.slotId,
    previousGeometry:firstFeed,selectedGeometry:geometry,
    previousUngatedProbability:sequence.sequenceProbability,
    selectedUngatedProbability:rebuilt.sequence.sequenceProbability,
    initialDistributionAssumed:true,additionalPasses:0,extraRandomDraws:0}};
}

// Rebuild both legs from a relocated linking striker. No free transfer
// from a retained restart; all movement parameters are model assumptions.
export function chooseLeagueLinkMovement(session,meeting,sequence,firstFeed,rebuild){
  if(session?.causalLeagueLinkMovementVersion!==1||!firstFeed?.screened||
    firstFeed.basis!=="nominal_moving_first_press_band_not_tracking"||
    firstFeed.fromId!==sequence?.fromId||meeting?.retainedRestart||
    meeting?.forward?.roleId!=="linking_striker"||meeting.forward.slotId!=="st1"||
    !["cb1","cb2"].includes(firstFeed.fromSlot)||typeof rebuild!=="function")return null;
  const trial={basis:"nominal_link_reception_trial",playerId:meeting.forward.playerId,
    fromSlot:firstFeed.fromSlot,period:session.timeline.length,profileId:session.opponent.id,
    wideLane:firstFeed.wideLane,target:{x:firstFeed.fromSlot==="cb1"?23:43,y:35},readySeconds:1.6};
  const next=rebuild({...session,leagueLinkReceptionTrial:trial});
  if(!next?.meeting||!next.sequence||next.sequence.fromId!==sequence.fromId||
    next.sequence.linkId!==sequence.linkId||next.meeting.spatialChoice?.executionGate||
    next.meeting.spatialChoice?.opponentReaction?.scenarioOrigin?.linkReception?.playerId!==trial.playerId)return null;
  const geometry=qualifyLeagueFirstFeed(session,next.meeting,next.sequence);
  if(!geometry||geometry.screened||!geometry.linkReception)return null;
  return {...next,geometry,evidence:{basis:"nominal_link_movement_requalified_both_passes_not_tracking",
    playerId:trial.playerId,from:{x:33,y:35},to:{...trial.target},distanceMeters:10,
    assumedSpeedMetersPerSecond:6.25,readySeconds:trial.readySeconds,
    previousGeometry:firstFeed,selectedGeometry:geometry,
    previousExit:sequence.choice,selectedExit:next.sequence.choice,
    previousReceiverId:sequence.toId,selectedReceiverId:next.sequence.toId,
    secondPassRequalified:true,extraRandomDraws:0,additionalPasses:0}};
}
