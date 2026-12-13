import { resolveReactiveExchange } from "./football-matchday-local-space.js";
import { readOpponentFixtureIdentity } from "./football-opponent-identity.js";
import { resolveActivePhaseResponsibilities } from "./football-matchday-phase-responsibilities.js";
// V20 uses the SAME local exchange solver as the corrected restart pilot.
// No inferred owner from a five-minute bucket or automatic control from
// an intercepted ball. All active players' start positions must be given.
const finite=v=>typeof v==="number"&&Number.isFinite(v);
const point=p=>finite(p?.x)&&p.x>=0&&p.x<=66&&finite(p.y)&&p.y>=0&&p.y<=105;
const same=(a,b)=>point(a)&&point(b)&&Math.hypot(a.x-b.x,a.y-b.y)<1e-8;
export function resolveLinkRegainExchange(session,action){
 const q=session?.leagueLinkRegainScenario,identity=readOpponentFixtureIdentity(session);
 const plan=resolveActivePhaseResponsibilities(session),xi=session?.lineupSnapshot;
 if(session?.causalLeagueLinkRegainExchangeVersion!==1||
   action?.basis!=="authored_local_regain_first_action_not_tracking"||
   action.control!=="controlled"||action.executed!==false||
   !["counterattack_candidate","retain_candidate","no_qualified_outlet"].includes(action.decision)||
   !identity||!plan||!Array.isArray(xi)||xi.length!==11||
   q?.fixtureId!==identity.fixtureId||action.fixtureId!==q.fixtureId||
   action.period!==session.timeline?.length||q.period!==action.period||
   q.planId!==plan.planId||action.planId!==q.planId||q.controllerId!==action.controllerId||
   action.controlSeconds!==q.controlSeconds||!finite(q.controlSeconds)||!finite(q.windowSeconds)||
   q.windowSeconds<=0||q.windowSeconds>6||q.controlSeconds+q.windowSeconds>45||
   !Array.isArray(q.ownPositions)||q.ownPositions.length!==11||
   new Set(q.ownPositions.map(p=>p?.playerId)).size!==11||
   !q.ownPositions.every(p=>point(p.position)&&xi.some(x=>x.playerId===p.playerId))||
   !Array.isArray(q.opponents)||q.opponents.length!==11||
   new Set(q.opponents.map(p=>p?.playerId)).size!==11||
   !q.opponents.every(p=>point(p.position)&&identity.lineup.some(x=>x.playerId===p.playerId))||
   !same(q.ownPositions.find(p=>p.playerId===q.controllerId)?.position,q.ballPosition)||
   !q.options.every(o=>same(q.ownPositions.find(p=>p.playerId===o.receiverId)?.position,o.origin)))return null;
 const d=plan.phases.offensive_transition,def=plan.phases.defensive_transition;
 // Preserve explicit duties. Other players hold their local position;
 // opponent pressers are position-qualified generic game-policy actors.
 const own=xi.map(p=>({id:p.playerId,side:"for",
   attackDuty:p.playerId===d.depth_cover.playerId?"hold":p.playerId===d.screen.playerId?"support":
     p.playerId===d.forward_outlet.playerId?"depth":"hold",
   defendDuty:p.playerId===def.first_pressure.playerId?"press":"screen",
   ...q.ownPositions.find(x=>x.playerId===p.playerId).position}));
 const opp=identity.lineup.map(p=>({id:p.playerId,side:"against",
   attackDuty:p.position==="GK"||p.position==="CB"?"hold":["LB","RB","LW","RW","WB"].includes(p.position)?"width":
     p.position==="ST"?"depth":"support",
   defendDuty:["ST","LW","RW","AM","CM"].includes(p.position)?"press":"screen",
   ...q.opponents.find(x=>x.playerId===p.playerId).position}));
 // Shared nominal speeds, not player attributes. No extra xG or RNG.
 const config={basis:"authored_local_initial_state",evidence:"supported",twoSided:true,width:66,length:105,
   contactRadius:1,receiveRadius:.75,model:{ownSpeed:5,defenderSpeed:Math.max(1,q.opponentReachSpeed),
     reactionSeconds:.25,ballSpeed:q.ballSpeed,controlBallSpeed:15,contestRadius:1.5},players:[...own,...opp]};
 const initial={control:"for",playerId:q.controllerId,seconds:q.controlSeconds};
 const exchange=resolveReactiveExchange(config,xi,initial,q.controlSeconds+q.windowSeconds);
 if(!exchange)return null;
 return {basis:"shared_two_sided_regain_episode_not_tracking",initial,...exchange,
   fixtureId:q.fixtureId,period:q.period,planId:q.planId,model:{...config.model},
   sourceAction:action.decision,randomDraws:0,xgDeltaFor:0,xgDeltaAgainst:0,nextBucketControl:"unknown"};
}
