import {localCapacity,capacityArrival,capacityDistance,validateLocalCapacity} from "./football-matchday-local-capacity.js";
// V31: conservative whole-ball touchline witness for an untouched residual
// ground roll, followed by a nominal legal short throw and clear receipt.
// IFAB Laws 9,15: https://www.theifab.com/laws/latest/the-throw-in/
// The pitch coordinates denote the outer edges of the lines. Radius is
// nominal; aerial technique, interference, offside and delay sanctions
// are not modeled by this bounded, opt-in route.
const finite=Number.isFinite,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const sides=["for","against"],radius=.11;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function segmentDistance(p,a,b){
 const dx=b.x-a.x,dy=b.y-a.y,L=dx*dx+dy*dy;
 const u=L?clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/L,0,1):0;
 return dist(p,{x:a.x+u*dx,y:a.y+u*dy});
}
export function validThrowPolicy(c){
 return c?.throwPolicy==="whole_ball_short_throw_v1"&&c.contestPolicy==="exclusive_ground_access_v1"&&
 validateLocalCapacity(c)&&finite(c.width)&&finite(c.length)&&c.width>=45&&c.length>=90&&
 finite(c.model?.residualBallSpeed)&&c.model.residualBallSpeed>0;
}
export function witnessTouchline(c,xi,space,state,point,velocity,end,lastTouch){
 if(!validThrowPolicy(c)||state?.control!=="loose"||!finite(state.seconds)||!finite(end)||
  !sides.includes(lastTouch?.side)||!c.players.some(p=>p.id===lastTouch.id&&p.side===lastTouch.side)||
  !finite(point?.x)||!finite(point?.y)||point.x<0||point.x>c.width||point.y<0||point.y>c.length||
  !finite(velocity?.x)||!finite(velocity?.y)||!velocity.x)return null;
 const norm=Math.hypot(velocity.x,velocity.y),vx=velocity.x/norm*c.model.residualBallSpeed,
  vy=velocity.y/norm*c.model.residualBallSpeed;
 const lineX=vx<0?0:c.width,center=(lineX-point.x)/vx;
 // A small positive margin ensures the ball is fully beyond, not tangent.
 const elapsed=center+(radius+1e-6)/Math.abs(vx);
 if(center<0||elapsed<=0||elapsed>=c.model.rollSeconds||state.seconds+elapsed>=end)return null;
 const crossing={x:lineX,y:point.y+vy*center},outside={x:point.x+vx*elapsed,y:point.y+vy*elapsed};
 // Corner ambiguity or goal-line crossing first is not a throw witness.
 if(crossing.y<=radius||crossing.y>=c.length-radius||outside.y<=radius||outside.y>=c.length-radius)return null;
 const snapshots=c.players.map(p=>{
  const from=space.pos(p.id,state.seconds),cap=localCapacity(c,p.id);
  if(!finite(from?.x)||!finite(from?.y)||!cap)return null;
  // A speed-cap bound over the entire segment is stricter than the
  // nominal acceleration solver; an unqualified actor can still touch.
  const margin=segmentDistance(from,point,outside)-cap.speed*elapsed-Math.max(c.receiveRadius,c.contactRadius)-radius;
  const d=dist(from,crossing),f=d?Math.min(1,capacityDistance(cap,elapsed)/d):0;
  return {id:p.id,side:p.side,from:{x:from.x,y:from.y},margin,
   at:{x:from.x+(crossing.x-from.x)*f,y:from.y+(crossing.y-from.y)*f}};
 });
 if(snapshots.some(p=>!p||p.margin<=0))return null;
 const seconds=state.seconds+elapsed;
 return {result:"out_of_play",terminal:{control:"loose",playerId:null,seconds},
  ballPosition:crossing,candidates:[],space:{pos:id=>snapshots.find(p=>p.id===id)?.at??null},
  boundary:{basis:"whole_ball_touchline_clear_roll",lastTouch:{id:lastTouch.id,side:lastTouch.side},
   crossing,outside,ballRadius:radius,seconds,centerSeconds:state.seconds+center,
   margins:snapshots.map(p=>({id:p.id,margin:p.margin}))}};
}
export function resolveShortThrow(c,xi,race,end){
 const b=race?.boundary;
 if(!validThrowPolicy(c)||race.result!=="out_of_play"||race.terminal?.control!=="loose"||
   b?.basis!=="whole_ball_touchline_clear_roll"||b.seconds!==race.terminal.seconds||!race.space)return null;
 const ball=b.crossing,side=b.lastTouch.side==="for"?"against":"for",start=b.seconds;
 const target={x:ball.x===0?6:c.width-6,y:ball.y};
 const rows=c.players.map(p=>({id:p.id,side:p.side,keeper:p.isKeeper===true,from:race.space.pos(p.id,start)}));
 if(rows.some(p=>!p.from))return null;
 const own=rows.filter(p=>p.side===side&&!p.keeper&&(side==="against"||
   xi.some(x=>x.playerId===p.id&&x.matchFitKnown===true&&finite(x.matchScore))));
 const nearest=(rows,point)=>[...rows].sort((a,b)=>dist(a.from,point)-dist(b.from,point)||a.id.localeCompare(b.id))[0];
 const thrower=nearest(own,ball),receiver=nearest(own.filter(p=>p!==thrower),target);
 if(!thrower||!receiver)return null;
 const assignments=rows.map(p=>{
   const dest=p===thrower?ball:p===receiver?target:p.from;
   return {id:p.id,side:p.side,from:{x:p.from.x,y:p.from.y},target:{x:dest.x,y:dest.y},
    readySeconds:start+capacityArrival(localCapacity(c,p.id),dist(p.from,dest))};
 });
 // Others hold their modeled out-of-play positions. Reject layouts with
 // close opponents rather than silently forcing their legal retreat.
 if(assignments.some(p=>p.side!==side&&dist(p.target,ball)<2))return null;
 const releaseSeconds=Math.max(...assignments.map(p=>p.readySeconds))+2;
 const flight=dist(ball,target)/10,arrivalSeconds=releaseSeconds+flight;
 if(arrivalSeconds>=end)return null;
 const clearance=assignments.filter(p=>p.id!==thrower.id&&p.id!==receiver.id).map(p=>({
  id:p.id,margin:segmentDistance(p.target,ball,target)-localCapacity(c,p.id).speed*flight-c.contactRadius}));
 if(clearance.some(p=>p.margin<=0))return null;
 return {terminal:{control:side,playerId:receiver.id,seconds:arrivalSeconds},
  space:{pos:id=>assignments.find(p=>p.id===id)?.target??null},
  geometry:{basis:"nominal_legal_short_throw_clear_receipt",boundary:b,restartSide:side,
   throwerId:thrower.id,receiverId:receiver.id,ball,target,releaseSeconds,arrivalSeconds,
   assignments,clearance,randomDraws:0}};
}
