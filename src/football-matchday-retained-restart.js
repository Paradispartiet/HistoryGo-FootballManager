// A period-level restart, not continuous tracking. A retained tactical
// phase is not proof of possession after independent shots or a manager pause.
export function resolveLeagueRetainedRestart(session,forward){
  if(session?.causalLeagueRetainedRestartVersion!==1||session.causalLeagueReactionPilotVersion!==8||
    session.matchClockVersion!==2||session.causalOpponentFormationGeometryVersion!==1||
    session.causalCollectiveOpponentCoverVersion!==1||session.causalOpponentReactionWindowsVersion!==1||
    session.causalAutonomousSpaceChoiceVersion!==1||!Array.isArray(session.timeline)||
    !Array.isArray(session.lineupSnapshot)||session.lineupSnapshot.length!==11)return null;
  const period=session.timeline.length,prior=session.timeline.at(-1),phase=prior?.tacticalPhase;
  const plan=session.activePlanSnapshot?.id||session.tacticSnapshot?.id||session.selectedTacticId;
  const opponent=session.opponent,shape=opponent?.tacticalBehaviour;
  if(plan!=="patient_build_up"||!opponent?.isClubProfile||opponent.isPlayoff||
    shape?.pressCoordination!=="collective"||shape.passingLaneCover!=="central"||
    shape.ownOpponentReaction!=null||shape.ownSpaceChoice!=null||
    !opponent.tacticalBehaviourEvidence?.sources?.some?.(s=>typeof s?.url==="string"&&s.url.startsWith("https://"))||
    ![opponent.styleTraits?.defensiveCompactness,opponent.styleTraits?.highLine].every(v=>Number.isFinite(v)&&v>=0&&v<=100)||
    prior?.segment!==period-1||prior.endsManagerBlock!==false||prior.chances!==0||
    prior.goalsFor!==0||prior.goalsAgainst!==0||phase?.situation!=="high_press_vs_build_up"||
    phase.route!=="third_man"||phase.planId!==plan||phase.status!=="retained"||phase.side!==null||
    phase.xgDeltaFor!==0||phase.xgDeltaAgainst!==0||phase.transition!=null||
    !["for","against"].every(side=>Number.isFinite(session.score?.[side])&&session.score[side]>=0&&
      session.score[side]===prior.scoreAfter?.[side])||
    (session.planChanges||[]).some(c=>c?.atSegment===period))return null;
  const meeting=phase.evidence?.meetingForward,s=meeting?.spatialChoice,r=s?.opponentReaction,origin=r?.scenarioOrigin;
  if(meeting?.choice!=="shield_and_recycle"||meeting.forwardId!==forward?.playerId||
    s?.basis!=="generated_cover_reaction_windows_not_tracking"||s.period!==period-1||s.planId!==plan||
    s.carrierId!==meeting.forwardId||s.selectedChoice!==meeting.choice||!["kept","changed"].includes(s.status)||
    r?.period!==period-1||r.planId!==plan||r.carrierId!==meeting.forwardId||
    origin?.version!==8||origin.profileId!==opponent.id||
    !Array.isArray(s.considered)||!Array.isArray(r.options)||!Array.isArray(phase.evidence?.support))return null;
  const id=meeting.receiverId;
  const old=phase.evidence.support.filter(p=>p.playerId===id);
  const current=session.lineupSnapshot.filter(p=>p.playerId===id);
  if(typeof id!=="string"||id===forward.playerId||old.length!==1||current.length!==1||
    !["DM","CM"].includes(current[0].position)||old[0].position!==current[0].position||
    old[0].roleId!==current[0].roleId||current[0].matchFitKnown!==true||
    !Number.isFinite(current[0].matchScore)||current[0].matchScore<0||current[0].matchScore>100||
    !["balancing_six","holding_midfielder","deep_playmaker","regista","box_to_box"].includes(current[0].roleId)||
    s.considered.filter(o=>o.choice===meeting.choice&&o.receiverId===id&&o.available===true&&o.lane==="open").length!==1||
    r.options.filter(o=>o.choice===meeting.choice&&o.receiverId===id&&o.lane==="support"&&o.laneState==="open"&&
      Number.isFinite(o.receptionSeconds)&&Number.isFinite(o.deadlineSeconds)&&o.receptionSeconds<=o.deadlineSeconds).length!==1)return null;
  return {player:current[0],evidence:{basis:"retained_period_restart_context_not_tracking",
    fromSegment:period-1,toSegment:period,returnReceiverId:id,forwardId:forward.playerId,planId:plan,
    profileId:opponent.id,previousChanceCount:0,continuousPossessionKnown:false,extraRandomDraws:0,
    scoring:"existing_execution_only"}};
}
