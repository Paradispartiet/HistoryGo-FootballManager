import {localCapacity,capacityArrival} from "./football-matchday-local-capacity.js";
// Bounded goal-to-kickoff model. No inferred restart after a miss.
const finite=Number.isFinite,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const sides=["for","against"],dir=s=>s==="for"?1:-1;
const inside=(c,p)=>finite(p?.x)&&finite(p?.y)&&p.x>=0&&p.x<=c.width&&p.y>=0&&p.y<=c.length;
function layout(c,side){
 const k=c.kickoff?.[side],ball={x:c.width/2,y:c.length/2};
 const kicker=c.players.find(p=>p.id===k?.kickerId&&p.side===side&&!p.isKeeper);
 const receiver=c.players.find(p=>p.id===k?.receiverId&&p.side===side&&!p.isKeeper);
 if(!kicker||!receiver||kicker===receiver)return null;
 const points=c.players.map(p=>({id:p.id,side:p.side,...(p.id===kicker.id?ball:p.id===receiver.id?p.kickoffReceivePosition:p.restartPosition)}));
 if(points.some(p=>!inside(c,p)||dir(p.side)*(p.y-ball.y)>0))return null;
 if(points.some(p=>p.side!==side&&dist(p,ball)<9.15-1e-8))return null;
 const target=points.find(p=>p.id===receiver.id),length=dist(ball,target);
 if(length<Math.max(3,c.organization.spacing)||length>8||dir(side)*(target.y-ball.y)>=0)return null;
 if(points.some((p,i)=>points.some((q,j)=>j>i&&q.side===p.side&&dist(p,q)<c.organization.spacing-1e-8)))return null;
 return {side,kickerId:kicker.id,receiverId:receiver.id,points,ball,target,length};
}
export function validGoalRestart(c){
 return c?.restartPolicy==="goal_kickoff_v1"&&c.continuationPolicy==="resumable_live_play_v1"&&
  c.capacityPolicy==="individual_task_capacity_v1"&&Array.isArray(c.players)&&c.organization&&
  finite(c.kickoff?.setupSeconds)&&c.kickoff.setupSeconds>=2&&c.kickoff.setupSeconds<=15&&
  finite(c.kickoff?.passSpeed)&&c.kickoff.passSpeed>=8&&c.kickoff.passSpeed<=20&&
  !!layout(c,"for")&&!!layout(c,"against");
}
export function resolveGoalKickoff(c,space,state,finish,end){
 if(!validGoalRestart(c)||state?.control!=="unknown"||finish?.status!=="goal"||
   finish.resolvedSeconds!==state.seconds||!sides.includes(finish.side))return null;
 const side=finish.side==="for"?"against":"for",l=layout(c,side),start=state.seconds;
 const assignments=l.points.map(p=>{
   const from=space.pos(p.id,start),capacity=localCapacity(c,p.id);
   if(!inside(c,from)||!capacity)return null;
   return {id:p.id,side:p.side,from:{x:from.x,y:from.y},target:{x:p.x,y:p.y},readySeconds:start+capacityArrival(capacity,dist(from,p))};
 });
 if(assignments.some(p=>!p))return null;
 const releaseSeconds=Math.max(...assignments.map(p=>p.readySeconds))+c.kickoff.setupSeconds;
 const flight=l.length/c.kickoff.passSpeed,arrivalSeconds=releaseSeconds+flight;
 if(arrivalSeconds>=end)return null;
 const clearance=l.points.filter(p=>p.side!==side).map(p=>{
   const dx=l.target.x-l.ball.x,dy=l.target.y-l.ball.y;
   const u=Math.max(0,Math.min(1,((p.x-l.ball.x)*dx+(p.y-l.ball.y)*dy)/(l.length*l.length)));
   return {id:p.id,margin:dist(p,{x:l.ball.x+dx*u,y:l.ball.y+dy*u})-localCapacity(c,p.id).speed*flight-c.contactRadius};
 });
 if(clearance.some(p=>p.margin<=0))return null;
 return {terminal:{control:side,playerId:l.receiverId,seconds:arrivalSeconds},
   space:{pos:id=>{const p=l.points.find(p=>p.id===id);return p?{x:p.x,y:p.y}:null;}},
   geometry:{basis:"simulated_goal_kickoff_not_tracking",scoringSide:finish.side,restartSide:side,
     goalSeconds:start,kickerId:l.kickerId,receiverId:l.receiverId,ball:l.ball,target:{x:l.target.x,y:l.target.y},
     releaseSeconds,arrivalSeconds,deadSeconds:releaseSeconds-start,assignments,clearance,
     modeledFirstPass:"stationary_receipt_with_conservative_opponent_reach_bound",randomDraws:0}};
}
