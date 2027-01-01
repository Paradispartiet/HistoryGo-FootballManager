import {localCapacity,capacityArrival,validateLocalCapacity} from "./football-matchday-local-capacity.js";
// V33: explicit modeled holding action, not a foul inferred merely from
// close proximity. Author-supplied tactical intent is not a player rating.
// IFAB Law 12,13,14. No advantage, cards or penalty execution in this slice.
const finite=Number.isFinite,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const sides=["for","against"];
const inside=(c,p)=>finite(p?.x)&&finite(p?.y)&&p.x>=0&&p.x<=c.width&&p.y>=0&&p.y<=c.length;
export function validFoulPolicy(c){
 return c?.foulPolicy==="explicit_holding_v1"&&c.goalLinePolicy==="whole_ball_goal_line_v1"&&
 validateLocalCapacity(c)&&finite(c.model?.holdReach)&&c.model.holdReach>c.model.tackleRadius&&
 c.model.holdReach<c.contactRadius&&c.players.every(p=>p.challengeIntent===undefined||
 ["legal_only","hold_when_beaten"].includes(p.challengeIntent));
}
export function classifyHolding(c,carrier,hold,ballContact,point){
 if(!validFoulPolicy(c)||!sides.includes(carrier?.control)||!inside(c,point)||
 !finite(hold?.seconds)||hold.seconds<carrier.seconds||hold.unitIds?.length!==1||
 (ballContact&&ballContact.seconds<=hold.seconds+1e-8))return null;
 const victim=c.players.find(p=>p.id===carrier.playerId&&p.side===carrier.control);
 const offender=c.players.find(p=>p.id===hold.unitIds[0]&&p.side!==carrier.control&&p.challengeIntent==="hold_when_beaten");
 if(!victim||!offender)return null;
 const goalY=offender.side==="for"?0:c.length;
 const penalty=Math.abs(point.x-c.width/2)<=20.16&&Math.abs(point.y-goalY)<=16.5;
 return {basis:"simulated_explicit_holding_contact",offenderId:offender.id,offenderSide:offender.side,
 victimId:victim.id,awardedSide:victim.side,seconds:hold.seconds,point:{x:point.x,y:point.y},
 holdContact:hold,ballContactBeforeHold:false,kind:penalty?"penalty_awarded":"direct_free_kick",randomDraws:0};
}
function segmentDistance(p,a,b){
 const dx=b.x-a.x,dy=b.y-a.y,L=dx*dx+dy*dy;
 const u=L?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/L)):0;
 return dist(p,{x:a.x+u*dx,y:a.y+u*dy});
}
export function resolveHoldingRestart(c,xi,space,state,foul,end){
 if(!validFoulPolicy(c)||state?.control!=="unknown"||foul?.kind!=="direct_free_kick"||
 state.seconds!==foul.seconds||!inside(c,foul.point))return null;
 const ball=foul.point,side=foul.awardedSide,start=state.seconds;
 // Conservative legal subset: exclude goal-area special placements.
 if(Math.abs(ball.x-c.width/2)<=9.16&&Math.min(ball.y,c.length-ball.y)<=5.5)return null;
 const rows=c.players.map(p=>({id:p.id,side:p.side,keeper:p.isKeeper===true,from:space.pos(p.id,start)}));
 if(rows.some(p=>!inside(c,p.from)))return null;
 const own=rows.filter(p=>p.side===side&&!p.keeper&&(side==="against"||
 xi.some(x=>x.playerId===p.id&&x.matchFitKnown===true&&finite(x.matchScore))));
 const kicker=own.find(p=>p.id===foul.victimId);
 if(!kicker)return null;
 // V112: preserve the original short restart whenever it works.
 // On a boundary only, retry a failed radial retreat using in-field
 // points on the same legal distance circle, never reducing 9.15m.
 const repairBoundary=c.fullMatchPolicy==="audited_half_prefix_v1"&&c.shotSelectionPolicy==="prefer_clear_advance_v1"&&
   Math.min(ball.x,c.width-ball.x,ball.y,c.length-ball.y)<9.16;
 for(const repair of [false,...(repairBoundary?[true]:[])])for(const delta of [[0,side==="for"?-6:6],[6,0],[-6,0]]){
  const target={x:ball.x+delta[0],y:ball.y+delta[1]};
  if(!inside(c,target))continue;
  const receiver=own.filter(p=>p!==kicker).sort((a,b)=>dist(a.from,target)-dist(b.from,target)||a.id.localeCompare(b.id))[0];
  if(!receiver)continue;
  const repairedIds=[];
  const assignments=rows.map(p=>{
   let dest=p===kicker?ball:p===receiver?target:p.from;
   if(p.side!==side&&dist(dest,ball)<9.15){
    const d=dist(dest,ball),u=d?{x:(dest.x-ball.x)/d,y:(dest.y-ball.y)/d}:{x:0,y:side==="for"?1:-1};
    dest={x:ball.x+u.x*9.16,y:ball.y+u.y*9.16};
    if(repair&&!inside(c,dest)){
      const points=Array.from({length:72},(_,i)=>i*Math.PI/36).map(a=>({
        x:ball.x+9.16*Math.cos(a),y:ball.y+9.16*Math.sin(a)}))
        .filter(q=>inside(c,q)&&dist(q,ball)>=9.15)
        .sort((a,b)=>dist(a,p.from)-dist(b,p.from)||a.x-b.x||a.y-b.y);
      dest=points[0];if(!dest)return null;
      repairedIds.push(p.id);
    }
   }
   if(!inside(c,dest))return null;
   return {id:p.id,side:p.side,from:{x:p.from.x,y:p.from.y},target:{x:dest.x,y:dest.y},
    readySeconds:start+capacityArrival(localCapacity(c,p.id),dist(p.from,dest))};
  });
  if(assignments.some(p=>!p||p.side!==side&&dist(p.target,ball)<9.15))continue;
  if(repair&&!repairedIds.length)continue;
  if(repairedIds.some(id=>{
    const p=assignments.find(q=>q.id===id);
    return assignments.some(q=>q!==p&&dist(q.target,p.target)<c.contactRadius);
  }))continue;
  const releaseSeconds=Math.max(...assignments.map(p=>p.readySeconds))+2,flight=.5,arrivalSeconds=releaseSeconds+flight;
  if(arrivalSeconds>=end)continue;
  const clearance=assignments.filter(p=>p.id!==kicker.id&&p.id!==receiver.id).map(p=>({
   id:p.id,margin:segmentDistance(p.target,ball,target)-localCapacity(c,p.id).speed*flight-c.contactRadius}));
  if(clearance.some(p=>p.margin<=0))continue;
  return {terminal:{control:side,playerId:receiver.id,seconds:arrivalSeconds},
   space:{pos:id=>assignments.find(p=>p.id===id)?.target??null},
   geometry:{basis:"nominal_direct_free_kick_short_receipt",foul,restartSide:side,kickerId:kicker.id,receiverId:receiver.id,
    ball,target,releaseSeconds,arrivalSeconds,assignments,clearance,
    ...(repair?{selection:{basis:"nominal_in_field_free_kick_retreat",repairedIds,minimumDistance:9.15,candidateGridSize:72}}:{}),randomDraws:0}};
 }
 return null;
}
