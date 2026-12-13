import { readOpponentFixtureIdentity } from "./football-opponent-identity.js";
import { resolveActivePhaseResponsibilities } from "./football-matchday-phase-responsibilities.js";
import { resolveReactiveExchange } from "./football-matchday-local-space.js";
// V21 shadow pilot: a new nominal local sample, NOT reconstruction of the
// actual ball loss or continuation of another five-minute period. The
// existing phase remains the sole authoritative scoring mechanism.
const ownSlots={gk:["GK",33,5],lb1:["LB",5,21],cb1:["CB",18,18],cb2:["CB",48,18],
 rb1:["RB",61,21],cm1:["CM",21,30],cm2:["CM",33,30],cm3:["CM",45,30],
 lw1:["LW",7,44],st1:["ST",33,35],rw1:["RW",59,44]};
const oppSlots={gk:["GK",33,100],lb:["LB",61,72],lcb:["CB",45,74],rcb:["CB",21,74],
 rb:["RB",5,72],dm:["DM",33,56],lcm:["CM",45,48],rcm:["CM",21,48],
 lw:["LW",58,35],st:["ST",33,28],rw:["RW",8,35]};
const fit=p=>p?.matchFitKnown===true&&Number.isFinite(p.matchScore)&&p.matchScore>=0&&p.matchScore<=100;
const ownAttack=p=>["GK","CB"].includes(p.position)||["holding_midfielder","balancing_six"].includes(p.roleId)?"hold":
 ["LW","RW","LB","RB"].includes(p.position)?"width":p.position==="ST"&&p.roleId!=="linking_striker"?"depth":"support";
const oppAttack=p=>["GK","CB","DM"].includes(p.position)?"hold":
 ["LB","RB","LW","RW"].includes(p.position)?"width":p.position==="ST"?"depth":"support";
export function resolveLeagueLocalPilot(session,phase){
 const identity=readOpponentFixtureIdentity(session),xi=session?.lineupSnapshot;
 const chain=phase?.evidence?.meetingForward?.passSequence,feed=chain?.firstFeedGeometry;
 if(session?.causalLeagueLocalPilotVersion!==1||session.matchClockVersion!==2||
   session.selectedFormationId!=="modern_433"||!identity||identity.formationId!=="4-3-3"||
   phase?.situation!=="high_press_vs_build_up"||phase.route!=="third_man"||
   feed?.basis!=="nominal_moving_first_press_band_not_tracking"||
   feed.fromId!==chain.fromId||!Array.isArray(xi)||xi.length!==11||
   new Set(xi.map(p=>p.slotId)).size!==11||!xi.every(p=>fit(p)&&ownSlots[p.slotId]?.[0]===p.position)||
   !identity.lineup.every(p=>oppSlots[p.slotId]?.[0]===p.position))return null;
 const passer=xi.find(p=>p.playerId===chain.fromId);
 if(passer?.position!=="CB"||feed.fromSlot!==passer.slotId||
   feed.start?.x!==ownSlots[passer.slotId][1]||feed.start?.y!==ownSlots[passer.slotId][2])return null;
 const plan=resolveActivePhaseResponsibilities(session);
 if(session.phaseResponsibilityPlan&&!plan)return null;
 const own=xi.map(p=>{
   const [,x,y]=ownSlots[p.slotId],d=plan?.phases.in_possession,def=plan?.phases.defensive_transition;
   return {id:p.playerId,side:"for",x,y,isKeeper:p.position==="GK",
    attackDuty:d?.depth_cover.playerId===p.playerId||d?.screen.playerId===p.playerId?"hold":ownAttack(p),
    defendDuty:(def?def.first_pressure.playerId===p.playerId:["ST","LW","RW","CM"].includes(p.position))?"press":"screen"};
 });
 const opponent=identity.lineup.map(p=>{
   const [,x,y]=oppSlots[p.slotId];
   return {id:p.playerId,side:"against",x,y,isKeeper:p.position==="GK",attackDuty:oppAttack(p),
    defendDuty:["ST","LW","RW","CM"].includes(p.position)?"press":"screen"};
 });
 // Nominal common movement speeds; the actual catalogue is only used to
 // establish actor identity, role eligibility and the initial slot.
 // Shot policy deliberately absent in this parallel diagnostic.
 const looseBall=session.causalLeagueLocalLooseBallVersion===1;
 const config={basis:"authored_local_initial_state",evidence:"supported",twoSided:true,width:66,length:105,
   ...(looseBall?{looseBallPolicy:"bounded_ground_roll_v1"}:{}),
   contactRadius:1,receiveRadius:.75,organizationPolicy:"complementary_targets_v1",
   organization:{spacing:4,supportDepth:6,coverDepth:5,shiftLimit:8},
   model:{ownSpeed:5,defenderSpeed:4,reactionSeconds:.25,ballSpeed:14,controlBallSpeed:15,contestRadius:1.5,
     ...(looseBall?{residualBallSpeed:3,rollSeconds:.8,contestSeconds:.15}:{})},
   players:[...own,...opponent]};
 const initial={control:"for",playerId:passer.playerId,seconds:0};
 const exchange=resolveReactiveExchange(config,xi,initial,8);
 if(!exchange)return null;
 return {basis:"generated_nominal_league_shadow_episode_not_tracking",fixtureId:identity.fixtureId,
   period:session.timeline.length,planId:phase.planId,initial,startPositions:config.players,
   model:config.model,...exchange,finish:exchange.finish??null,policyVersion:looseBall?22:21,
   authoritative:false,randomDraws:0,xgDeltaFor:0,xgDeltaAgainst:0,nextBucketControl:"unknown"};
}
