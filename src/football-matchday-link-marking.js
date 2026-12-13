import { readOpponentFixtureIdentity } from "./football-opponent-identity.js";
import { resolveActivePhaseResponsibilities } from "./football-matchday-phase-responsibilities.js";

// V16 explicit local scenario: named simulated XI, not observed marking.
// Handoff must precede the released marker's next assignment. One defender
// cannot cover the halfspace and follow the overlapping fullback at once.
const validTime=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=6;
const fit=p=>p?.matchFitKnown===true&&Number.isFinite(p.matchScore)&&p.matchScore>=0&&p.matchScore<=100;
export function resolveLeagueLinkMarking(session,{linkId,receiverId,decoyId,side,releaseSeconds,receptionSeconds}={}){
  const s=session?.leagueLinkMarkingScenario,identity=readOpponentFixtureIdentity(session);
  const xi=session?.lineupSnapshot,planId=session?.activePlanSnapshot?.id||session?.tacticSnapshot?.id||session?.selectedTacticId;
  if(session?.causalLeagueLinkMarkingVersion!==1||!identity||
    s?.basis!=="authored_local_link_marking"||s.evidence!=="supported"||
    s.fixtureId!==identity.fixtureId||s.period!==session.timeline?.length||s.planId!==planId||
    s.linkId!==linkId||s.receiverId!==receiverId||s.decoyId!==decoyId||
    !["left_wide","right_wide"].includes(side)||s.side!==side||
    !Array.isArray(xi)||xi.length!==11||new Set(xi.map(p=>p.playerId)).size!==11||
    new Set(xi.map(p=>p.slotId)).size!==11||
    ![releaseSeconds,receptionSeconds,s.handoffSeconds,s.recoverTravelSeconds].every(validTime)||
    releaseSeconds>=receptionSeconds||s.recoverTravelSeconds<=0||
    !["recover_central","follow_back"].includes(s.nextDuty))return null;
  const get=id=>xi.find(p=>p.playerId===id),link=get(linkId),receiver=get(receiverId),decoy=get(decoyId);
  if(![link,receiver,decoy].every(fit)||new Set([linkId,receiverId,decoyId]).size!==3||
    link.position!=="ST"||link.roleId!=="linking_striker"||receiver.position!=="CM"||
    decoy.position!==(side==="left_wide"?"LW":"RW"))return null;
  const marker=identity.lineup.find(p=>p.playerId===s.markerId),replacement=identity.lineup.find(p=>p.playerId===s.replacementId);
  const eligible=p=>["CB","LB","RB","WB","DM","CM"].includes(p?.position);
  if(!eligible(marker)||!eligible(replacement)||marker.playerId===replacement.playerId)return null;
  // If takeover has not happened by reception, don't pretend that the
  // marker was released. The authored sequence is not a qualified counter.
  if(s.handoffSeconds>receptionSeconds)return null;
  const recoverAt=s.handoffSeconds+s.recoverTravelSeconds;
  let backMovement=null;
  if(s.nextDuty==="follow_back"){
    const back=get(s.backId),left=side==="left_wide";
    const duties=resolveActivePhaseResponsibilities(session)?.phases.in_possession;
    const reserved=new Set(duties?[duties.depth_cover.playerId,duties.screen.playerId]:[]);
    if(!fit(back)||[linkId,receiverId,decoyId].includes(back.playerId)||
      back.position!==(left?"LB":"RB")||back.slotId!==(left?"lb1":"rb1")||
      !["support_fullback","attacking_fullback","overlapping_fullback","wing_back"].includes(back.roleId)||
      reserved.has(back.playerId)||
      ![s.backStartSeconds,s.backReadySeconds,s.followTravelSeconds].every(validTime)||
      s.backReadySeconds<=s.backStartSeconds||s.followTravelSeconds<=0)return null;
    const from={x:left?5:61,y:35},to={x:left?5:61,y:43},distance=8;
    const speed=distance/(s.backReadySeconds-s.backStartSeconds);
    const followStart=Math.max(s.handoffSeconds,s.backStartSeconds),followReady=followStart+s.followTravelSeconds;
    if(speed>7||s.backReadySeconds>releaseSeconds||followReady>releaseSeconds)return null;
    backMovement={playerId:back.playerId,slotId:back.slotId,from,to,distanceMeters:distance,
      assumedSpeedMetersPerSecond:speed,startSeconds:s.backStartSeconds,readySeconds:s.backReadySeconds,
      markerFollowStart:followStart,markerFollowReady:followReady};
  }
  const centralCovered=s.nextDuty==="recover_central"&&recoverAt<=receptionSeconds;
  return {basis:"authored_named_local_marking_handoff_not_tracking",fixtureId:identity.fixtureId,period:s.period,planId,
    markerId:marker.playerId,replacementId:replacement.playerId,decoyId,receiverId,linkId,
    handoffSeconds:s.handoffSeconds,nextDuty:s.nextDuty,centralRecoverySeconds:s.nextDuty==="recover_central"?recoverAt:null,
    releaseSeconds,receptionSeconds,centralCovered,...(backMovement?{backMovement}:{}),
    extraRandomDraws:0,additionalPasses:0,scoring:"existing_execution_only"};
}
