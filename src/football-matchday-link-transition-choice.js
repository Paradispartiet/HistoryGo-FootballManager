import { readOpponentFixtureIdentity } from "./football-opponent-identity.js";
// V18 local scenario only. A failed pass identifies an interval and a
// segment, not the exact point or second of interception. Test conservative
// reach to both endpoints; no fictitious tracking or added outlet delay.
const finite=v=>typeof v==="number"&&Number.isFinite(v);
const point=p=>finite(p?.x)&&p.x>=0&&p.x<=66&&finite(p.y)&&p.y>=0&&p.y<=105;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const eligible=p=>p?.position!=="GK"&&p?.matchFitKnown===true&&finite(p.matchScore)&&p.matchScore>=0&&p.matchScore<=100;
export function resolveLinkTransitionChoice(session,phase,rest,responsibility){
  const cue=session?.leagueLinkTransitionScenario,identity=readOpponentFixtureIdentity(session);
  const chain=phase?.evidence?.meetingForward?.passSequence;
  const counter=chain?.linkCounter,xi=session?.lineupSnapshot;
  if(session?.causalLeagueLinkTransitionChoiceVersion!==1||
    phase?.status!=="turnover"||phase.route!=="third_man"||!identity||
    rest?.basis!=="executed_link_loss_rest_defence_not_tracking"||
    rest.failedLeg!==chain?.failedLeg||rest.fixtureId!==identity.fixtureId||
    rest.period!==session.timeline?.length||rest.planId!==phase.planId||
    cue?.basis!=="authored_local_loss_reach"||cue.evidence!=="supported"||
    cue.fixtureId!==rest.fixtureId||cue.period!==rest.period||cue.planId!==rest.planId||
    cue.failedLeg!==rest.failedLeg||cue.firstDefenderId!==responsibility?.firstPressureId||
    !Array.isArray(xi)||xi.length!==11||!Array.isArray(rest.assignments)||rest.assignments.length!==2||
    ![cue.firstPosition,cue.supportPosition,cue.outletPosition].every(point)||
    !finite(cue.assumedSpeedMetersPerSecond)||cue.assumedSpeedMetersPerSecond<=0||cue.assumedSpeedMetersPerSecond>7||
    !finite(cue.reactionSeconds)||cue.reactionSeconds<0||
    !finite(rest.outletDelaySeconds)||rest.outletDelaySeconds<=0)return null;
  const first=xi.find(p=>p.playerId===cue.firstDefenderId),support=xi.find(p=>p.playerId===cue.supportId);
  const outlet=identity.lineup.find(p=>p.playerId===cue.outletId);
  const reserved=new Set([rest.backId,...rest.assignments.map(a=>a.playerId)]);
  if(!eligible(first)||!eligible(support)||first.playerId===support.playerId||
    reserved.has(first.playerId)||reserved.has(support.playerId)||!outlet||outlet.position==="GK")return null;
  const start=rest.failedLeg===1?chain.firstFeedGeometry?.start:chain.firstFeedGeometry?.end;
  const end=rest.failedLeg===1?chain.firstFeedGeometry?.end:counter?.target;
  if(!point(start)||!point(end))return null;
  // Positions are authored local bounds at the loss, not observed coordinates.
  // 1m pressure radius and 2m outlet-screen radius are model constants.
  const speed=cue.assumedSpeedMetersPerSecond,deadline=rest.outletDelaySeconds;
  const firstDistance=Math.max(dist(cue.firstPosition,start),dist(cue.firstPosition,end));
  const firstArrival=cue.reactionSeconds+Math.max(0,firstDistance-1)/speed;
  const supportDistance=dist(cue.supportPosition,cue.outletPosition);
  const supportArrival=cue.reactionSeconds+Math.max(0,supportDistance-2)/speed;
  const immediate=firstArrival<deadline,screenReady=supportArrival<deadline;
  const coverReady=rest.coverAvailable===true,coverAtLoss=rest.exposedAtLoss?.length===0;
  const choice=immediate&&screenReady&&coverAtLoss&&coverReady?"counterpress":
    immediate&&coverReady?"delay":"fall";
  return {basis:"authored_local_link_transition_reach_not_tracking",choice,fixtureId:rest.fixtureId,
    period:rest.period,route:phase.route,failedLeg:rest.failedLeg,lossWindow:rest.lossWindow,
    exactLossPointKnown:false,firstDefenderId:first.playerId,supportId:support.playerId,
    outletId:outlet.playerId,firstDistanceMeters:firstDistance,supportDistanceMeters:supportDistance,
    firstArrivalSeconds:firstArrival,supportArrivalSeconds:supportArrival,outletDelaySeconds:deadline,
    pressureAccess:immediate?"immediate":"none",supportAccess:screenReady?"ready":"not_ready",
    depthCover:coverAtLoss?"ready":"exposed",coverAvailable:coverReady,
    assumedSpeedMetersPerSecond:speed,reactionSeconds:cue.reactionSeconds,extraRandomDraws:0,eventCount:1};
}
