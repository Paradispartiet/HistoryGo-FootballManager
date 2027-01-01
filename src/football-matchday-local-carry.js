import {localCapacity,capacityArrival,capacityPath} from "./football-matchday-local-capacity.js";
import {validLocalDuel} from "./football-matchday-local-duel.js";
// V24: bounded controlled ground carry in the shared local geometry.
// Uses current observation for the decision, actual moving defenders for
// contact. No historical dribbling ratings, successful feint assumption,
// additional chance, xG or random draw.
const finite=Number.isFinite;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const mix=(a,b,u)=>({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u});
export function chooseLocalCarry(space,config,xi,state,end,pass,keeperOutlet=false){
 if(config?.carryPolicy!=="controlled_ground_carry_v1"||!["for","against"].includes(state?.control))return null;
 const m=config.model,carrier=config.players.find(p=>p.id===state.playerId&&p.side===state.control);
 if(!carrier||(carrier.isKeeper&&!(keeperOutlet&&config.keeperOutletPolicy==="bounded_keeper_ground_outlet_v1"))||!finite(m.carrySpeed)||m.carrySpeed<1||m.carrySpeed>6||
   !finite(m.carryDistance)||m.carryDistance<3||m.carryDistance>8||
   (state.control==="for"&&!xi.some(p=>p.playerId===carrier.id&&p.matchFitKnown===true&&finite(p.matchScore))))return null;
 const capacity=localCapacity(config,carrier.id,m.carrySpeed);
 const start=state.seconds,origin=space.pos(carrier.id,start),release=start+.25,dir=state.control==="for"?1:-1;
 if(!origin||release>=end)return null;
 const opponents=config.players.filter(p=>p.side!==state.control).map(p=>space.pos(p.id,start));
 if(opponents.some(p=>!p))return null;
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),options=[];
 for(const dx of [0,-m.carryDistance*.6,m.carryDistance*.6]){
   const dy=Math.sqrt(m.carryDistance*m.carryDistance-dx*dx);
   const target={x:clamp(origin.x+dx,1,config.width-1),y:clamp(origin.y+dir*dy,1,config.length-1)};
   const dist=distance(origin,target),progress=dir*(target.y-origin.y);
   if(progress<2||dist<2)continue;
   const arrival=release+(capacity?capacityArrival(capacity,dist):dist/Math.min(m.carrySpeed,state.control==="for"?m.ownSpeed:m.defenderSpeed));
   if(arrival>end)continue;
   const clearance=Math.min(...opponents.map(p=>{
     const u=clamp(((p.x-origin.x)*(target.x-origin.x)+(p.y-origin.y)*(target.y-origin.y))/(dist*dist),0,1);
     return distance(p,mix(origin,target,u));
   }));
   if(clearance<=config.contactRadius+.3)continue;
   options.push({target,progress,clearance,arrival});
 }
 options.sort((a,b)=>b.progress-a.progress||b.clearance-a.clearance||a.target.x-b.target.x);
 const best=options[0];if(!best)return null;
 // Do not displace a clearly progressive pass with a weaker carry.
 if(pass?.forward&&pass.forward.progress>=best.progress-1)return null;
 return {basis:"simulated_observed_ground_carry_not_tracking",carrierId:carrier.id,side:state.control,
   startSeconds:start,releaseSeconds:release,arrivalSeconds:best.arrival,origin,target:best.target,
   progress:best.progress,observedClearance:best.clearance};
}

// V62: a controlled player can keep the ball for the final subsecond
// when no complete pass or carry is feasible before the period boundary.
// The same continuous opponent-contact solver must witness the entire
// interval, not just the start/end points. Never pad unknown time.
export function chooseClosingProtection(space,config,xi,state,end,keeperOutlet=false){
 if(config?.fullMatchPolicy!=="audited_half_prefix_v1"||
   config.carryPolicy!=="controlled_ground_carry_v1"||
   !(end===2700&&config.halftimeCarryover===undefined||end===5400&&config.halftimeCarryover!==undefined)||
   !["for","against"].includes(state?.control)||!finite(state.seconds))return null;
 const remaining=end-state.seconds;
 if(remaining<=1e-6||remaining>1||!Array.isArray(config.players))return null;
 const p=config.players.find(p=>p.id===state.playerId&&p.side===state.control);
 if(!p||(p.isKeeper&&!(keeperOutlet&&config.keeperOutletPolicy==="bounded_keeper_ground_outlet_v1"))||state.control==="for"&&!xi.some(q=>q.playerId===p.id&&q.matchFitKnown===true&&finite(q.matchScore)))return null;
 const origin=space.pos(p.id,state.seconds);
 if(!finite(origin?.x)||!finite(origin?.y)||origin.x<0||origin.x>config.width||
   origin.y<0||origin.y>config.length||!finite(config.contactRadius)||config.contactRadius<=0||
   config.players.some(q=>[state.seconds,end].some(t=>{
     const at=space.pos(q.id,t);return !finite(at?.x)||!finite(at?.y);
   }))||space.traceBall(state.control,origin,origin,state.seconds,end))return null;
 return {basis:"simulated_verified_closing_protection",carrierId:p.id,side:p.side,
   startSeconds:state.seconds,releaseSeconds:state.seconds+Math.min(.25,remaining/2),
   arrivalSeconds:end,origin,target:{...origin},progress:0,observedClearance:0};
}

// V115: a witnessed stationary loose-ball recovery can leave the ball
// within reach but not at the player's center. Near the whistle, verify
// the *actual* ball point throughout the remaining interval. The carrier's
// authored path must be stationary, and must not be moved onto the ball.
export function chooseClosingReceiptProtection(space,config,xi,state,end,latest){
 if(config?.fullMatchPolicy!=="audited_half_prefix_v1"||config.shotSelectionPolicy!=="prefer_clear_advance_v1"||
   config.carryPolicy!=="controlled_ground_carry_v1"||
   !(end===2700&&config.halftimeCarryover===undefined||end===5400&&config.halftimeCarryover!==undefined)||
   !["for","against"].includes(state?.control)||!finite(config.receiveRadius)||config.receiveRadius<=0||!finite(state.seconds)||end-state.seconds<=1e-6||end-state.seconds>1||
   latest?.kind!=="loose_ball"||latest.result!=="controlled_recovery"||
   latest.after?.seconds!==state.seconds||latest.after?.playerId!==state.playerId||latest.after?.control!==state.control)return null;
 const ball=latest.ballPosition,touch=latest.contestPoke?.target;
 if(!finite(ball?.x)||!finite(ball?.y)||ball.x<0||ball.x>config.width||ball.y<0||ball.y>config.length||
   !finite(touch?.x)||!finite(touch?.y)||distance(ball,touch)>1e-8)return null;
 const carrier=config.players.find(p=>p.id===state.playerId&&p.side===state.control&&!p.isKeeper);
 if(!carrier||state.control==="for"&&!xi.some(q=>q.playerId===carrier.id&&q.matchFitKnown===true&&finite(q.matchScore)))return null;
 const at=space.pos(carrier.id,state.seconds),last=space.pos(carrier.id,end),plan=space.targets?.find(q=>q.id===carrier.id);
 if(!at||!last||!plan?.from||!plan?.target||distance(plan.from,at)>1e-8||distance(plan.target,at)>1e-8||
   distance(last,at)>1e-8||distance(at,ball)>config.receiveRadius+1e-8||
   distance(at,ball)<=1e-8)return null;
 const pressure=space.traceBall(state.control,ball,ball,state.seconds,end);
 const cue={basis:"simulated_verified_receipt_closing_protection",carrierId:carrier.id,side:state.control,
   startSeconds:state.seconds,releaseSeconds:state.seconds+Math.min(.25,(end-state.seconds)/2),
   arrivalSeconds:end,origin:{...ball},target:{...ball},carrierPoint:{...at},progress:0,observedClearance:0};
 if(!pressure)return cue;
 // V117: a verified toe-poke receipt can be within the established
 // shielding interval even if proximity pressure reaches the ball.
 // Require the actual ball to remain on the far side of every pressing
 // opponent, and prove no tackle/holding reach over the whole interval.
 const m=config.model,poke=latest.contestPoke,access=poke.firstContestEscape;
 const rival=config.players.find(p=>p.id===poke.rivalId&&p.side!==carrier.side);
 if(!validLocalDuel(config)||end-state.seconds>m.shieldSeconds||
   poke.actorId!==carrier.id||poke.basis!=="nominal_contested_toe_poke_not_tracking"||!rival||
   !finite(poke.endSeconds)||poke.endSeconds>state.seconds||
   access?.basis!=="nominal_observed_secondary_press_access_choice"||
   !finite(access.ownArrival)||!finite(access.opponentArrival)||
   access.opponentArrival-access.ownArrival<=m.contestSeconds+1e-8||
   !Array.isArray(poke.clearance)||poke.clearance.length!==config.players.length-2||
   !config.players.filter(p=>p.id!==carrier.id&&p.id!==rival.id).every(p=>
     poke.clearance.some(q=>q.id===p.id&&finite(q.margin)&&q.margin>0))||
   space.traceBall(state.control,ball,ball,state.seconds,end,[],m.tackleRadius)||
   (config.foulPolicy!==undefined&&(!finite(m.holdReach)||space.traceBall(state.control,ball,ball,state.seconds,end,[],m.holdReach))))return null;
 const opponents=config.players.filter(q=>q.side!==state.control);
 const d=distance(at,ball),projection=q=>((q.x-ball.x)*(at.x-ball.x)+(q.y-ball.y)*(at.y-ball.y))/d;
 const behind=[];
 for(const q of opponents){
   const hit=space.traceBall(state.control,ball,ball,state.seconds,end,opponents.filter(p=>p!==q).map(p=>p.id));
   if(!hit)continue;
   const from=space.pos(q.id,state.seconds),to=space.pos(q.id,end),target=space.targets?.find(p=>p.id===q.id);
   // Reactive capacity paths follow a single segment, even when speed
   // varies. The start and elapsed endpoint bound the linear projection.
   if(!from||!to||!target?.from||!target?.target||distance(target.from,from)>1e-8||
     distance(from,to)+distance(to,target.target)>distance(from,target.target)+1e-8||
     Math.min(projection(from),projection(to))<d-1e-8)return null;
   behind.push({id:q.id,pressureSeconds:hit.seconds,minimumProjection:Math.min(projection(from),projection(to))});
 }
 if(!behind.length)return null;
 return {...cue,basis:"simulated_verified_shielded_receipt_closing_protection",pressureContact:pressure,
   tackleRadius:m.tackleRadius,shieldWitness:{carrierProjection:d,opponents:behind}};
}
export function executeLocalCarry(space,config,cue){
 if(!cue)return null;
 if(["simulated_verified_receipt_closing_protection","simulated_verified_shielded_receipt_closing_protection"].includes(cue.basis)){
   const {side,carrierId,origin,startSeconds,arrivalSeconds}=cue;
   const shielded=cue.basis==="simulated_verified_shielded_receipt_closing_protection";
   const contact=space.traceBall(side,origin,origin,startSeconds,arrivalSeconds,[],shielded?config.model.tackleRadius:undefined);
   return {result:contact?"carry_challenged":"carry_retained",terminal:{control:contact?"loose":side,
     playerId:contact?null:carrierId,seconds:contact?.seconds??arrivalSeconds},point:origin,contact,space};
 }
 // The carrier waits until committing, then follows a continuous bounded
 // trajectory. Other actors keep their existing intentions until replan.
 const {origin,target,startSeconds,releaseSeconds,arrivalSeconds,carrierId,side}=cue;
 const capacity=localCapacity(config,carrierId,config.model.carrySpeed);
 const path=capacity?capacityPath(origin,target,releaseSeconds,arrivalSeconds,capacity):
   [{seconds:releaseSeconds,...origin},{seconds:arrivalSeconds,...target}];
 const position=t=>{
   if(t<=releaseSeconds)return origin;
   const i=path.findIndex(p=>p.seconds>=t);
   if(i<1)return path.at(-1);
   const a=path[i-1],b=path[i];
   return mix(a,b,(t-a.seconds)/(b.seconds-a.seconds));
 };
 let contact=space.traceBall(side,origin,origin,startSeconds,releaseSeconds);
 for(let i=1;!contact&&i<path.length;i++){
   const a=path[i-1],b=path[i];contact=space.traceBall(side,a,b,a.seconds,b.seconds);
 }
 const seconds=contact?.seconds??arrivalSeconds,point=position(seconds);
 const moved={pos:(id,t)=>id===carrierId?position(t):space.pos(id,t)};
 return {result:contact?"carry_challenged":"carry_retained",terminal:{control:contact?"loose":side,
   playerId:contact?null:carrierId,seconds},point,contact,space:moved};
}

// V72: an optional escape when forward play and a known pass are absent.
// A retreat is not a successful dribble: the normal swept contact solver
// and defender duel still own the result. Keeper escape requires the explicit ground outlet policy.
export function choosePressureEscapeCarry(space,config,xi,state,end,keeperOutlet=false){
 if(config?.escapeCarryPolicy!=="lateral_retreat_v1"||config.fullMatchPolicy!=="audited_half_prefix_v1"||
  config.carryPolicy!=="controlled_ground_carry_v1"||!["for","against"].includes(state?.control))return null;
 const p=config.players.find(q=>q.id===state.playerId&&q.side===state.control);
 if(!p||(p.isKeeper&&!(keeperOutlet&&config.keeperOutletPolicy==="bounded_keeper_ground_outlet_v1"))||state.control==="for"&&!xi.some(q=>q.playerId===p.id&&q.matchFitKnown===true&&finite(q.matchScore)))return null;
 const speed=config.model.carrySpeed,cap=localCapacity(config,p.id,speed);
 const start=state.seconds,release=start+.25,origin=space.pos(p.id,start),dir=state.control==="for"?1:-1;
 if(!cap||!finite(origin?.x)||!finite(origin?.y)||release>=end)return null;
 const opponents=config.players.filter(q=>q.side!==state.control).map(q=>space.pos(q.id,start));
 if(!opponents.length||opponents.some(q=>!finite(q?.x)||!finite(q?.y)))return null;
 const nearest=q=>Math.min(...opponents.map(o=>distance(q,o)));
 const initialClearance=nearest(origin),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),options=[];
 for(const length of [2,3,4])for(const angle of [-Math.PI/2,-Math.PI/4,0,Math.PI/4,Math.PI/2]){
  const target={x:clamp(origin.x+length*Math.sin(angle),.5,config.width-.5),
   y:clamp(origin.y-dir*length*Math.cos(angle),.5,config.length-.5)};
  const d=distance(origin,target),progress=dir*(target.y-origin.y);
  if(d<1||progress>1e-8||d>length+1e-8||nearest(target)<initialClearance+.5)continue;
  const arrival=release+capacityArrival(cap,d);
  if(!finite(arrival)||arrival>end)continue;
  const clearance=Math.min(...opponents.map(o=>{
   const u=clamp(((o.x-origin.x)*(target.x-origin.x)+(o.y-origin.y)*(target.y-origin.y))/(d*d),0,1);
   return distance(o,mix(origin,target,u));
  }));
  if(clearance<Math.min(initialClearance,config.contactRadius)-1e-8)continue;
  options.push({target,progress,clearance,arrival,gain:nearest(target)-initialClearance});
 }
 options.sort((a,b)=>b.gain-a.gain||a.arrival-b.arrival||a.target.x-b.target.x||a.target.y-b.target.y);
 const best=options[0];if(!best)return null;
 return {basis:"simulated_observed_pressure_escape_carry",carrierId:p.id,side:state.control,
  startSeconds:start,releaseSeconds:release,arrivalSeconds:best.arrival,origin,target:best.target,
  progress:best.progress,observedClearance:best.clearance};
}
