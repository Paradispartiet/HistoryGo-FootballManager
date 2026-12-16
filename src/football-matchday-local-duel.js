import {validFoulPolicy,classifyHolding} from "./football-matchday-local-foul.js";
import {localCapacity,capacityDistance,capacityPath} from "./football-matchday-local-capacity.js";
// V25: separate proximity pressure from a ball challenge. Both use the
// shared continuous contact solver. This is a bounded ground-duel policy,
// not an empirical tackle rating or a foul/disciplinary model.
const finite=Number.isFinite;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mix=(a,b,u)=>({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u});
export function validLocalDuel(config){
 const m=config?.model;
 return config?.duelPolicy==="pressure_and_ball_access_v1"&&m&&
  finite(m.tackleRadius)&&m.tackleRadius>=.2&&m.tackleRadius<config.contactRadius&&
  finite(m.shieldSeconds)&&m.shieldSeconds>=.2&&m.shieldSeconds<=.8&&
  finite(m.shieldSpeed)&&m.shieldSpeed>=.5&&m.shieldSpeed<=3;
}
export function resolveLocalDefensiveDuel(space,config,move,carrier,end){
 if(!validLocalDuel(config)||!move?.contact||!["for","against"].includes(carrier?.control))return null;
 const m=config.model,start=move.terminal.seconds,origin=move.point;
 const finish=Math.min(end,start+m.shieldSeconds);
 if(!finite(start)||finish<=start)return null;
 const side=carrier.control,carrierId=carrier.playerId;
 const challengers=config.players.filter(p=>p.side!==side).map(p=>({id:p.id,at:space.pos(p.id,start)}));
 if(challengers.some(p=>!p.at)||!challengers.length)return null;
 const nearest=[...challengers].sort((a,b)=>dist(a.at,origin)-dist(b.at,origin)||a.id.localeCompare(b.id))[0];
 if(!move.contact.unitIds.includes(nearest.id))return null;
 const d=dist(nearest.at,origin);
 const speed=Math.min(m.shieldSpeed,m.carrySpeed,side==="for"?m.ownSpeed:m.defenderSpeed);
 const capacity=localCapacity(config,carrierId,m.shieldSpeed);
 const length=capacity?capacityDistance(capacity,finish-start):speed*(finish-start);
 // Shield by keeping the ball on the far side of the observed challenge.
 // The carry-point is the controlled-foot proxy. The smaller tackle
 // radius is a declared abstraction, not anatomical body geometry.
 const away=d>1e-9?{x:(origin.x-nearest.at.x)/d,y:(origin.y-nearest.at.y)/d}:{x:0,y:0};
 const targets=[away,{x:-away.y,y:away.x},{x:away.y,y:-away.x},{x:0,y:0}].map(u=>({
   x:clamp(origin.x+u.x*length,0,config.width),y:clamp(origin.y+u.y*length,0,config.length)}));
 // Choose only from present opponent positions; no future path information
 // is used to select the exit. Other defenders continue their current runs.
 const score=p=>Math.min(...challengers.map(q=>dist(q.at,p)));
 targets.sort((a,b)=>score(b)-score(a)||dist(origin,b)-dist(origin,a)||a.x-b.x||a.y-b.y);
 const target=targets[0];
 const path=capacity?capacityPath(origin,target,start,finish,capacity):[{seconds:start,...origin},{seconds:finish,...target}];
 let contact=null;
 for(let i=1;!contact&&i<path.length;i++)contact=space.traceBall(side,path[i-1],path[i],path[i-1].seconds,path[i].seconds,[],m.tackleRadius);
 const position=t=>{const i=path.findIndex(p=>p.seconds>=t);if(i<=0)return i===0?origin:path.at(-1);
   const a=path[i-1],b=path[i];return mix(a,b,clamp((t-a.seconds)/(b.seconds-a.seconds),0,1));};
 let hold=null;
 if(validFoulPolicy(config)){
  for(let i=1;!hold&&i<path.length;i++)hold=space.traceBall(side,path[i-1],path[i],path[i-1].seconds,path[i].seconds,[],m.holdReach);
 }
 const foul=hold?classifyHolding(config,carrier,hold,contact,position(hold.seconds)):null;
 const seconds=foul?.seconds??contact?.seconds??finish,point=position(seconds);
 const moved={pos:(id,t)=>id===carrierId?position(t):space.pos(id,t)};
 return {basis:"simulated_pressure_shield_ball_access_not_tracking",challengerId:nearest.id,
   pressureUnitIds:move.contact.unitIds,startSeconds:start,plannedEndSeconds:finish,
   origin,target,point,pressureDistance:d,tackleRadius:m.tackleRadius,ballContact:contact,
   ...(foul?{foul}:{}),result:foul?"holding_foul":contact?"ball_challenged":"shielded_retained",terminal:{control:foul?"unknown":contact?"loose":side,
     playerId:foul||contact?null:carrierId,seconds},space:moved};
}
