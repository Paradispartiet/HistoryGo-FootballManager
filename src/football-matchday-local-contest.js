import {localCapacity,capacityArrival,capacityDistance,validateLocalCapacity} from "./football-matchday-local-capacity.js";
// V30: a second, bounded stationary-ball control attempt after a contested
// first reach. Nominal from-rest capacities, not measured tackle/skill ratings.
// No winner by ID or random draw; unresolved simultaneous access stays loose.
const finite=Number.isFinite,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function validContestContinuation(c){
 return c?.contestPolicy==="exclusive_ground_access_v1"&&
  c.looseBallPolicy==="bounded_ground_roll_v1"&&c.continuationPolicy==="resumable_live_play_v1"&&
  validateLocalCapacity(c)&&finite(c.model?.tackleRadius)&&c.model.tackleRadius>0&&
  c.model.tackleRadius<c.receiveRadius;
}
export function resolveContestedAccess(c,xi,race,end){
 if(!validContestContinuation(c)||race?.result!=="contested_recovery"||
   race.terminal?.control!=="loose"||!race.contestId||!race.space)return null;
 const start=race.terminal.seconds,ball=race.ballPosition;
 if(!finite(start)||!finite(end)||!finite(ball?.x)||!finite(ball?.y)||
   ball.x<=0||ball.x>=c.width||ball.y<=0||ball.y>=c.length)return null;
 const rows=c.players.map(p=>{
  const from=race.space.pos(p.id,start),cap=localCapacity(c,p.id);
  if(!from||!finite(from.x)||!finite(from.y)||!cap)return null;
  const d=dist(from,ball);
  return {id:p.id,side:p.side,from:{x:from.x,y:from.y},cap,d,
   eligible:p.side==="against"||xi.some(x=>x.playerId===p.id&&x.matchFitKnown===true&&finite(x.matchScore)),
   centerSeconds:capacityArrival(cap,d),
   accessSeconds:d<=c.model.tackleRadius?0:capacityArrival(cap,d-c.model.tackleRadius)};
 });
 if(rows.some(p=>!p))return null;
 // Allow a nominal 50 ms settling interval after reaching the actual ball.
 // Require every other player (also teammates) to lack tackle-radius access
 // throughout that interval. This conservative contract avoids arbitrary ties.
 const settle=.05;
 const possible=rows.filter(p=>p.eligible&&p.centerSeconds+settle<=1&&start+p.centerSeconds+settle<end&&
   rows.every(q=>q===p||q.accessSeconds>p.centerSeconds+settle+1e-8));
 if(possible.length!==1)return null;
 const winner=possible[0],elapsed=winner.centerSeconds+settle,seconds=start+elapsed;
 const positions=rows.map(p=>{
  const fraction=p.d===0?0:Math.min(1,capacityDistance(p.cap,elapsed)/p.d);
  return {id:p.id,x:p.from.x+(ball.x-p.from.x)*fraction,y:p.from.y+(ball.y-p.from.y)*fraction};
 });
 const actual=positions.find(p=>p.id===winner.id);
 if(dist(actual,ball)>1e-8||positions.some(p=>p.id!==winner.id&&dist(p,ball)<=c.model.tackleRadius))return null;
 return {terminal:{control:winner.side,playerId:winner.id,seconds},
  space:{pos:id=>positions.find(p=>p.id===id)?{x:positions.find(p=>p.id===id).x,y:positions.find(p=>p.id===id).y}:null},
  evidence:{basis:"nominal_stationary_contested_ground_access",startSeconds:start,endSeconds:seconds,
   winnerId:winner.id,winnerSide:winner.side,ballPosition:{x:ball.x,y:ball.y},settleSeconds:settle,
   accessRadius:c.model.tackleRadius,candidates:rows.map(({id,side,from,eligible,centerSeconds,accessSeconds})=>({id,side,from,eligible,centerSeconds,accessSeconds})),
   positions,randomDraws:0}};
}
