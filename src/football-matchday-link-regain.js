import { readOpponentFixtureIdentity } from "./football-opponent-identity.js";
import { resolveActivePhaseResponsibilities } from "./football-matchday-phase-responsibilities.js";
const finite=v=>typeof v==="number"&&Number.isFinite(v);
const point=p=>finite(p?.x)&&p.x>=0&&p.x<=66&&finite(p.y)&&p.y>=0&&p.y<=105;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const time=v=>finite(v)&&v>=0&&v<=6;
const fit=p=>p?.matchFitKnown===true&&finite(p.matchScore)&&p.matchScore>=0&&p.matchScore<=100;
function segmentDistance(p,a,b){
 const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;
 if(!l)return dist(p,a);
 const f=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/l));
 return dist(p,{x:a.x+f*dx,y:a.y+f*dy});
}
// V19: intercepted outlet does NOT prove controlled possession. Explicit
// local control and bounded opponent reach are required for a first-action
// recommendation. No pass execution, shot, new draw or next-period owner.
export function resolveLinkRegainAction(session,phase,rest,decision,outcome){
 const q=session?.leagueLinkRegainScenario,identity=readOpponentFixtureIdentity(session);
 const plan=resolveActivePhaseResponsibilities(session),xi=session?.lineupSnapshot;
 if(session?.causalLeagueLinkRegainVersion!==1||outcome!=="regained"||
   phase?.status!=="turnover"||rest?.basis!=="executed_link_loss_rest_defence_not_tracking"||
   decision?.basis!=="authored_local_link_transition_reach_not_tracking"||decision.choice!=="counterpress"||
   !identity||!plan||q?.basis!=="authored_local_regain_control"||q.evidence!=="supported"||
   q.fixtureId!==identity.fixtureId||q.fixtureId!==rest.fixtureId||q.period!==session.timeline?.length||
   q.period!==rest.period||q.planId!==plan.planId||q.failedLeg!==rest.failedLeg||
   q.controllerId!==decision.firstDefenderId||!["controlled","loose"].includes(q.control)||
   !Array.isArray(xi)||xi.length!==11||!point(q.ballPosition)||!time(q.controlSeconds)||
   !time(q.windowSeconds)||q.windowSeconds<=0||q.controlSeconds<rest.lossWindow.from||
   q.controlSeconds>rest.lossWindow.to+rest.outletDelaySeconds)return null;
 const controller=xi.find(p=>p.playerId===q.controllerId);
 if(!fit(controller))return null;
 const common={basis:"authored_local_regain_first_action_not_tracking",fixtureId:q.fixtureId,period:q.period,
   planId:q.planId,failedLeg:q.failedLeg,controllerId:q.controllerId,control:q.control,
   controlSeconds:q.controlSeconds,extraRandomDraws:0,additionalPasses:0,executed:false,
   nextPeriodPossessionKnown:false};
 if(q.control==="loose")return {...common,decision:"unresolved_control",options:[]};
 if(!finite(q.ballSpeed)||q.ballSpeed<=0||q.ballSpeed>35||
   !finite(q.opponentReachSpeed)||q.opponentReachSpeed<0||q.opponentReachSpeed>7||
   !Array.isArray(q.opponents)||q.opponents.length!==identity.lineup.length||
   new Set(q.opponents.map(p=>p?.playerId)).size!==identity.lineup.length||
   !q.opponents.every(p=>point(p.position)&&identity.lineup.some(x=>x.playerId===p.playerId))||
   !Array.isArray(q.options)||q.options.length!==2||
   new Set(q.options.map(p=>p?.kind)).size!==2)return null;
 const d=plan.phases.offensive_transition;
 const used=new Set([q.controllerId,rest.backId,d.depth_cover.playerId]);
 const options=q.options.map(o=>{
   const forward=o.kind==="forward",expected=forward?d.forward_outlet:d.screen;
   if(!["forward","retain"].includes(o.kind)||o.receiverId!==expected.playerId||used.has(o.receiverId)||
     !point(o.origin)||!point(o.target)||!time(o.readySeconds)||
     !finite(o.movementSpeed)||o.movementSpeed<=0||o.movementSpeed>7||
     !fit(xi.find(p=>p.playerId===o.receiverId)))return null;
   const distance=dist(q.ballPosition,o.target),flight=distance/q.ballSpeed;
   const physicallyReady=dist(o.origin,o.target)<=o.readySeconds*o.movementSpeed;
   const receptionSeconds=o.readySeconds+flight;
   // Conservative reach envelope: any opponent who could reach any point
   // on the lane before reception disqualifies it. This is not tracking.
   const blockingIds=q.opponents.filter(p=>segmentDistance(p.position,q.ballPosition,o.target)<=
      1+q.opponentReachSpeed*receptionSeconds).map(p=>p.playerId);
   const directionOK=forward?o.target.y>q.ballPosition.y+1:o.target.y<=q.ballPosition.y;
   const available=distance>0&&physicallyReady&&directionOK&&receptionSeconds<q.windowSeconds&&!blockingIds.length;
   return {kind:o.kind,receiverId:o.receiverId,target:{...o.target},distanceMeters:distance,flightSeconds:flight,
      readySeconds:o.readySeconds,receptionSeconds,physicallyReady,directionOK,blockingIds,available};
 });
 if(options.some(x=>!x)||new Set(options.map(x=>x.receiverId)).size!==2)return null;
 const chosen=options.find(o=>o.kind==="forward"&&o.available)??options.find(o=>o.kind==="retain"&&o.available);
 return {...common,decision:chosen?.kind==="forward"?"counterattack_candidate":chosen?"retain_candidate":"no_qualified_outlet",
   receiverId:chosen?.receiverId??null,options,windowSeconds:q.windowSeconds,
   assumedBallSpeed:q.ballSpeed,assumedOpponentReachSpeed:q.opponentReachSpeed};
}
