import {localCapacity,capacityArrival,capacityPath} from "./football-matchday-local-capacity.js";
// V24: bounded controlled ground carry in the shared local geometry.
// Uses current observation for the decision, actual moving defenders for
// contact. No historical dribbling ratings, successful feint assumption,
// additional chance, xG or random draw.
const finite=Number.isFinite;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const mix=(a,b,u)=>({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u});
export function chooseLocalCarry(space,config,xi,state,end,pass){
 if(config?.carryPolicy!=="controlled_ground_carry_v1"||!["for","against"].includes(state?.control))return null;
 const m=config.model,carrier=config.players.find(p=>p.id===state.playerId&&p.side===state.control);
 if(!carrier||carrier.isKeeper||!finite(m.carrySpeed)||m.carrySpeed<1||m.carrySpeed>6||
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
export function chooseClosingProtection(space,config,xi,state,end){
 if(config?.fullMatchPolicy!=="audited_half_prefix_v1"||
   config.carryPolicy!=="controlled_ground_carry_v1"||
   !(end===2700&&config.halftimeCarryover===undefined||end===5400&&config.halftimeCarryover!==undefined)||
   !["for","against"].includes(state?.control)||!finite(state.seconds))return null;
 const remaining=end-state.seconds;
 if(remaining<=1e-6||remaining>1||!Array.isArray(config.players))return null;
 const p=config.players.find(p=>p.id===state.playerId&&p.side===state.control);
 if(!p||p.isKeeper||state.control==="for"&&!xi.some(q=>q.playerId===p.id&&q.matchFitKnown===true&&finite(q.matchScore)))return null;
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

export function executeLocalCarry(space,config,cue){
 if(!cue)return null;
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
