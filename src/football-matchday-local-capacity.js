// V27: explicit per-actor nominal task capacities. No conversion of
// matchScore, historical source gaps or injury data into measured speed.
// A readiness factor is supplied by the scenario, not rolled here.
// Travel from rest uses a piecewise linear approximation of acceleration
// so all existing swept-contact solvers still share the same clock.
const finite=Number.isFinite;
const bounded=(n,a,b)=>finite(n)&&n>=a&&n<=b;
export function validateLocalCapacity(config){
 if(config?.capacityPolicy!=="individual_task_capacity_v1"||!Array.isArray(config.players))return false;
 return config.players.every(p=>{
   const c=p?.capacity;
   return c?.basis==="nominal_task_capacity"&&c.evidence==="supported"&&
     bounded(c.speedCap,1,12)&&bounded(c.acceleration,.5,10)&&
     bounded(c.reactionSeconds,.05,3)&&bounded(c.readiness,.5,1);
 });
}
export function localCapacity(config,id,limit=Infinity){
 if(config?.capacityPolicy!=="individual_task_capacity_v1")return null;
 const c=config.players.find(p=>p.id===id)?.capacity;
 if(!c)return null;
 return {speed:Math.min(limit,c.speedCap*c.readiness),acceleration:c.acceleration*c.readiness,
   reaction:c.reactionSeconds,readiness:c.readiness,basis:c.basis};
}
export function capacityDistance(c,t){
 const u=Math.max(0,t-c.reaction),r=c.speed/c.acceleration;
 return u<=r?.5*c.acceleration*u*u:.5*c.speed*r+c.speed*(u-r);
}
export function capacityArrival(c,d){
 if(d<=0)return c.reaction;
 const r=c.speed/c.acceleration,a=.5*c.speed*r;
 return c.reaction+(d<=a?Math.sqrt(2*d/c.acceleration):r+(d-a)/c.speed);
}
export function capacityKnots(c,end){
 const ramp=c.speed/c.acceleration;
 return [0,c.reaction,...[1,2,3,4].map(i=>c.reaction+ramp*i/4),end]
   .filter(t=>t>=0&&t<=end).sort((a,b)=>a-b).filter((t,i,a)=>i===0||t-a[i-1]>1e-9);
}
export function capacityLinearDistance(c,t){
 const ramp=c.speed/c.acceleration, u=Math.max(0,t-c.reaction);
 if(u>=ramp)return capacityDistance(c,t);
 const step=ramp/4, lo=Math.floor(u/step)*step,hi=lo+step;
 return .5*c.acceleration*(lo*lo+(hi*hi-lo*lo)*(u-lo)/step);
}
export function capacityPath(from,to,start,end,c){
 const dist=Math.hypot(to.x-from.x,to.y-from.y),elapsed=end-start;
 const stop=Math.min(elapsed,capacityArrival(c,dist));
 const cuts=[...capacityKnots(c,stop),elapsed].sort((a,b)=>a-b).filter((t,i,a)=>i===0||t-a[i-1]>1e-9);
 return cuts.map(t=>{
   const f=dist===0?0:Math.min(1,capacityDistance(c,t)/dist);
   return {seconds:start+t,x:from.x+(to.x-from.x)*f,y:from.y+(to.y-from.y)*f};
 });
}
