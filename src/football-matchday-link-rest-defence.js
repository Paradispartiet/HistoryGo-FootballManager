import { resolveActivePhaseResponsibilities } from "./football-matchday-phase-responsibilities.js";
// V17: only an explicitly timed, fixture-local rest defence contract.
// Reuses the existing transition pair and never manufactures a new chance.
const time=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=6;
const fit=p=>p?.matchFitKnown===true&&Number.isFinite(p.matchScore)&&p.matchScore>=0&&p.matchScore<=100;
export function qualifyLinkRestDefence(session,chain,geometry,marking){
  const s=session?.leagueLinkRestDefenceScenario,plan=resolveActivePhaseResponsibilities(session);
  const back=marking?.backMovement;
  if(session?.causalLeagueLinkRestDefenceVersion!==1||session.causalTransitionsVersion!==1||
    !plan||!back||s?.basis!=="authored_local_link_rest_defence"||s.evidence!=="supported"||
    s.fixtureId!==marking.fixtureId||s.fixtureId!==session.opponent?.matchId||
    s.period!==session.timeline?.length||s.period!==marking.period||s.planId!==plan.planId||
    s.backId!==back.playerId||s.linkId!==chain?.linkId||s.receiverId!==chain?.toId||
    marking.linkId!==chain.linkId||marking.receiverId!==chain.toId||geometry?.screened!==false||
    ![geometry.releaseSeconds,geometry.receptionSeconds,marking.releaseSeconds,marking.receptionSeconds,
      back.startSeconds,back.readySeconds,s.backReturnSeconds,s.outletDelaySeconds].every(time)||
    geometry.releaseSeconds>=geometry.receptionSeconds||geometry.receptionSeconds>marking.releaseSeconds||
    marking.releaseSeconds>=marking.receptionSeconds||s.backReturnSeconds<=marking.receptionSeconds||
    s.outletDelaySeconds<=0||marking.receptionSeconds+s.outletDelaySeconds>6||
    !Array.isArray(s.coverArrivals)||s.coverArrivals.length!==2)return null;
  const d=plan.phases.defensive_transition,own=plan.phases.in_possession;
  const flank=back.slotId==="lb1"?"left":back.slotId==="rb1"?"right":null;
  if(!flank||[own.depth_cover.playerId,own.screen.playerId].includes(back.playerId))return null;
  const attackers=new Set([back.playerId,chain.linkId,chain.toId,marking.decoyId]);
  const cover=[d.depth_cover,d.screen];
  // Resolved duty descriptors intentionally omit matchFitKnown; validate
  // their live XI records, not the reduced reporting object.
  if(cover.some(p=>!fit(session.lineupSnapshot.find(x=>x.playerId===p.playerId&&x.slotId===p.slotId&&x.roleId===p.roleId))||attackers.has(p.playerId))||
    attackers.has(d.first_pressure.playerId)&&d.first_pressure.playerId===back.playerId||
    new Set(s.coverArrivals.map(a=>a?.playerId)).size!==2)return null;
  const assignments=cover.map((p,i)=>{
    const a=s.coverArrivals.find(a=>a?.playerId===p.playerId);
    if(!a||!time(a.arrivalSeconds)||!["central","left","right"].includes(a.corridor))return null;
    return {playerId:p.playerId,roleId:p.roleId,duty:i===0?"depth_cover":"screen",
      requiredCorridor:i===0?"central":flank,corridor:a.corridor,arrivalSeconds:a.arrivalSeconds};
  });
  if(assignments.some(a=>!a))return null;
  return {basis:"authored_link_rest_defence_plan_not_tracking",fixtureId:s.fixtureId,period:s.period,
    planId:s.planId,backId:back.playerId,flank,linkId:chain.linkId,receiverId:chain.toId,
    firstPass:{from:geometry.releaseSeconds,to:geometry.receptionSeconds},
    secondPass:{from:marking.releaseSeconds,to:marking.receptionSeconds},
    departureSeconds:back.startSeconds,returnSeconds:s.backReturnSeconds,
    outletDelaySeconds:s.outletDelaySeconds,assignments,extraRandomDraws:0};
}
export function resolveLinkRestDefence(session,phase,responsibility){
  const chain=phase?.evidence?.meetingForward?.passSequence,counter=chain?.linkCounter;
  if(session?.causalLeagueLinkRestDefenceVersion!==1||phase?.situation!=="high_press_vs_build_up"||
    phase.status!=="turnover"||phase.route!=="third_man"||![1,2].includes(chain?.failedLeg)||
    chain.legs?.length!==2||chain.legs[0]?.fromId!==chain.fromId||
    chain.legs[0]?.toId!==chain.linkId||chain.legs[1]?.fromId!==chain.linkId||chain.legs[1]?.toId!==chain.toId||
    chain.legs[0]?.result!==(chain.failedLeg===1?"failed":"completed")||
    chain.legs[1]?.result!==(chain.failedLeg===1?"not_attempted":"failed")||
    !counter?.restDefence||!responsibility?.cover)return null;
  // Revalidate against current fixture and the selected path rather than
  // trusting an arbitrary stored flag or using another period's positions.
  const plan=qualifyLinkRestDefence(session,chain,chain.firstFeedGeometry,counter.markingHandoff);
  if(!plan||JSON.stringify(plan)!==JSON.stringify(counter.restDefence)||
    !plan.assignments.every((a,i)=>responsibility.cover[i]?.playerId===a.playerId))return null;
  const loss=chain.failedLeg===1?plan.firstPass:plan.secondPass;
  // Exact interception time is unknown. Earliest possible loss/outlet is
  // conservative; no claim that a failure happened at a particular second.
  const outlet=loss.from+plan.outletDelaySeconds;
  const assignments=plan.assignments.map(a=>({...a,
    readyAtEarliestLoss:a.arrivalSeconds<=loss.from&&a.corridor===a.requiredCorridor,
    readyBeforeEarliestOutlet:a.arrivalSeconds<outlet&&a.corridor===a.requiredCorridor}));
  const exposedAtLoss=assignments.filter(a=>!a.readyAtEarliestLoss).map(a=>a.requiredCorridor);
  const exposedAtOutlet=assignments.filter(a=>!a.readyBeforeEarliestOutlet).map(a=>a.requiredCorridor);
  return {...plan,basis:"executed_link_loss_rest_defence_not_tracking",failedLeg:chain.failedLeg,
    lossWindow:loss,earliestOutletSeconds:outlet,exactLossTimeKnown:false,assignments,
    exposedAtLoss,exposedAtOutlet,coverAvailable:exposedAtOutlet.length===0,extraRandomDraws:0,eventCount:1};
}
