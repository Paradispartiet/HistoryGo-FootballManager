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
export function validGoalLinePolicy(c){
 return validThrowPolicy(c)&&c.goalLinePolicy==="whole_ball_goal_line_v1";
}
export function witnessTouchline(c,xi,space,state,point,velocity,end,lastTouch){
 return witnessBoundary(c,space,state,point,velocity,end,lastTouch,false);
}
export function witnessGoalLine(c,xi,space,state,point,velocity,end,lastTouch){
 return validGoalLinePolicy(c)?witnessBoundary(c,space,state,point,velocity,end,lastTouch,true):null;
}
function witnessBoundary(c,space,state,point,velocity,end,lastTouch,goalLine){
 if(!validThrowPolicy(c)||state?.control!=="loose"||!finite(state.seconds)||!finite(end)||
  !sides.includes(lastTouch?.side)||!c.players.some(p=>p.id===lastTouch.id&&p.side===lastTouch.side)||
  !finite(point?.x)||!finite(point?.y)||point.x<0||point.x>c.width||point.y<0||point.y>c.length||
  !finite(velocity?.x)||!finite(velocity?.y)||!(goalLine?velocity.y:velocity.x))return null;
 const norm=Math.hypot(velocity.x,velocity.y),vx=velocity.x/norm*c.model.residualBallSpeed,
  vy=velocity.y/norm*c.model.residualBallSpeed;
 const axisSpeed=goalLine?vy:vx,limit=goalLine?c.length:c.width;
 const line=axisSpeed<0?0:limit,center=(line-(goalLine?point.y:point.x))/axisSpeed;
 // A small positive margin ensures the ball is fully beyond, not tangent.
 const elapsed=center+(radius+1e-6)/Math.abs(axisSpeed);
 if(center<0||elapsed<=0||elapsed>=c.model.rollSeconds||state.seconds+elapsed>=end)return null;
 const crossing=goalLine?{x:point.x+vx*center,y:line}:{x:line,y:point.y+vy*center};
 const outside={x:point.x+vx*elapsed,y:point.y+vy*elapsed};
 // Exclude corner ambiguity and goalmouth/post ambiguity. The nominal
 // 7.32 m opening is widened by 0.12 m post width and ball radius.
 const crossOther=goalLine?crossing.x:crossing.y,outOther=goalLine?outside.x:outside.y;
 const otherLimit=goalLine?c.width:c.length;
 if(Math.min(crossOther,outOther)<=radius||Math.max(crossOther,outOther)>=otherLimit-radius)return null;
 if(goalLine&&Math.min(crossOther,outOther)<=c.width/2+3.9&&Math.max(crossOther,outOther)>=c.width/2-3.9)return null;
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
  boundary:{basis:goalLine?"whole_ball_goal_line_clear_roll":"whole_ball_touchline_clear_roll",...(goalLine?{defendingSide:line===0?"for":"against"}:{}),lastTouch:{id:lastTouch.id,side:lastTouch.side},
   crossing,outside,ballRadius:radius,seconds,centerSeconds:state.seconds+center,
   margins:snapshots.map(p=>({id:p.id,margin:p.margin}))}};
}
export function resolveShortThrow(c,xi,race,end){
 const b=race?.boundary;
 if(!validThrowPolicy(c)||race.result!=="out_of_play"||race.terminal?.control!=="loose"||
   (b?.basis!=="whole_ball_touchline_clear_roll"&&!(c.fullMatchPolicy==="audited_half_prefix_v1"&&b?.basis==="whole_ball_touchline_clear_poke"))||b.seconds!==race.terminal.seconds||!race.space)return null;
 const ball=b.crossing,side=b.lastTouch.side==="for"?"against":"for",start=b.seconds;
 const target={x:ball.x===0?6:c.width-6,y:ball.y};
 const rows=c.players.map(p=>({id:p.id,side:p.side,keeper:p.isKeeper===true,from:race.space.pos(p.id,start)}));
 if(rows.some(p=>!p.from))return null;
 const own=rows.filter(p=>p.side===side&&!p.keeper&&(side==="against"||
   xi.some(x=>x.playerId===p.id&&x.matchFitKnown===true&&finite(x.matchScore))));
 const nearest=(rows,point)=>[...rows].sort((a,b)=>dist(a.from,point)-dist(b.from,point)||a.id.localeCompare(b.id))[0];
 // V47: a normal throw may wait for the required two-metre retreat.
 // Preserve the original route when possible. The fallback selects
 // a short ground-receipt proxy from actual players and bounded paths.
 const fallback=()=>{
   if(c.fullMatchPolicy!=="audited_half_prefix_v1")return null;
   const candidates=[],inward=ball.x===0?1:-1;
   const retreat=p=>{
     const d=dist(p.from,ball);
     if(d>=2.1)return p.from;
     const points=Array.from({length:33},(_,i)=>{
       const angle=-Math.PI/2+i*Math.PI/32;
       return {x:ball.x+inward*2.1*Math.cos(angle),y:ball.y+2.1*Math.sin(angle)};
     }).filter(q=>q.x>=0&&q.x<=c.width&&q.y>=0&&q.y<=c.length);
     return points.sort((a,b)=>dist(a,p.from)-dist(b,p.from)||a.y-b.y)[0];
   };
   const scan=(depths,offsets)=>{
   for(const depth of depths)for(const dy of offsets){
     const dest={x:ball.x+inward*depth,y:ball.y+dy};
     if(dest.y<.11||dest.y>c.length-.11)continue;
     const flight=dist(ball,dest)/10;
     for(const t of own)for(const recv of own.filter(p=>p!==t)){
       const assignments=rows.map(p=>{
         const q=p===t?ball:p===recv?dest:p.side!==side?retreat(p):p.from;
         if(!q)return null;
         return {id:p.id,side:p.side,from:{...p.from},target:{...q},
           readySeconds:start+capacityArrival(localCapacity(c,p.id),dist(p.from,q))};
       });
       if(assignments.some(p=>!p)||assignments.some(p=>p.side!==side&&dist(p.target,ball)<2-1e-8))continue;
       const releaseSeconds=Math.max(...assignments.map(p=>p.readySeconds))+2;
       const arrivalSeconds=releaseSeconds+flight;
       if(arrivalSeconds>=end)continue;
       // All non-receivers start from rest at the modeled restart.
       // Bound possible interception using the same acceleration model.
       const clearance=assignments.filter(p=>p.id!==t.id&&p.id!==recv.id).map(p=>({
         id:p.id,margin:segmentDistance(p.target,ball,dest)-capacityDistance(localCapacity(c,p.id),flight)-c.contactRadius}));
       if(clearance.some(p=>p.margin<=0))continue;
       candidates.push({t,recv,dest,assignments,releaseSeconds,arrivalSeconds,clearance});
     }
   }
   };
   scan([3,5,7],[-8,-5,0,5,8]);
   // V117: a congested corner-side throw may need a shorter target
   // than the normal 3m grid. Keep the exact crossing, legal retreat,
   // independent capacity clearance and existing flight speed. Only
   // after the ordinary scan fails, look for an in-field short receipt.
   const compactSearch=!candidates.length&&c.shotSelectionPolicy==="prefer_clear_advance_v1"&&
     c.touchlineContestPolicy==="bounded_touchline_continuation_v1"&&
     Math.min(ball.y,c.length-ball.y)<=8;
   if(compactSearch)scan([1.5,2,2.5],[-3,-2,-1,0,1,2,3]);
   candidates.sort((a,b)=>a.arrivalSeconds-b.arrivalSeconds||a.t.id.localeCompare(b.t.id)||a.recv.id.localeCompare(b.recv.id)||a.dest.x-b.dest.x||a.dest.y-b.dest.y);
   const selected=candidates[0];
   if(!selected)return null;
   const {t,recv,dest,assignments,releaseSeconds,arrivalSeconds,clearance}=selected;
   return {terminal:{control:side,playerId:recv.id,seconds:arrivalSeconds},
     space:{pos:id=>assignments.find(p=>p.id===id)?.target??null},
     geometry:{basis:"nominal_legal_short_throw_clear_receipt",boundary:b,restartSide:side,
       throwerId:t.id,receiverId:recv.id,ball,target:dest,releaseSeconds,arrivalSeconds,assignments,clearance,
       selection:{basis:"nominal_legal_throw_options",feasibleCount:candidates.length,
         ...(compactSearch?{compactCornerOutlet:true}:{}),
         retreatedIds:assignments.filter(p=>p.side!==side&&dist(p.from,p.target)>0).map(p=>p.id)},randomDraws:0}};
 };
 const thrower=nearest(own,ball),receiver=nearest(own.filter(p=>p!==thrower),target);
 if(!thrower||!receiver)return null;
 const assignments=rows.map(p=>{
   const dest=p===thrower?ball:p===receiver?target:p.from;
   return {id:p.id,side:p.side,from:{x:p.from.x,y:p.from.y},target:{x:dest.x,y:dest.y},
    readySeconds:start+capacityArrival(localCapacity(c,p.id),dist(p.from,dest))};
 });
 // Others hold their modeled out-of-play positions. Reject layouts with
 // close opponents rather than silently forcing their legal retreat.
 if(assignments.some(p=>p.side!==side&&dist(p.target,ball)<2))return fallback();
 const releaseSeconds=Math.max(...assignments.map(p=>p.readySeconds))+2;
 const flight=dist(ball,target)/10,arrivalSeconds=releaseSeconds+flight;
 if(arrivalSeconds>=end)return null;
 const clearance=assignments.filter(p=>p.id!==thrower.id&&p.id!==receiver.id).map(p=>({
  id:p.id,margin:segmentDistance(p.target,ball,target)-localCapacity(c,p.id).speed*flight-c.contactRadius}));
 if(clearance.some(p=>p.margin<=0))return fallback();
 return {terminal:{control:side,playerId:receiver.id,seconds:arrivalSeconds},
  space:{pos:id=>assignments.find(p=>p.id===id)?.target??null},
  geometry:{basis:"nominal_legal_short_throw_clear_receipt",boundary:b,restartSide:side,
   throwerId:thrower.id,receiverId:receiver.id,ball,target,releaseSeconds,arrivalSeconds,
   assignments,clearance,randomDraws:0}};
}

 // V32: only geometrically verified non-goal exits, not inferred shot misses.
export function resolveGoalLineRestart(c,xi,race,end){
 const b=race?.boundary;
 if(!validGoalLinePolicy(c)||race.result!=="out_of_play"||race.terminal?.control!=="loose"||
   (b?.basis!=="whole_ball_goal_line_clear_roll"&&!(c.fullMatchPolicy==="audited_half_prefix_v1"&&["whole_ball_goal_line_clear_shot","whole_ball_goal_line_clear_poke"].includes(b?.basis)))||b.seconds!==race.terminal.seconds||!race.space||
   !sides.includes(b.lastTouch?.side)||!sides.includes(b.defendingSide))return null;
 const line=b.crossing.y,defending=line===0?"for":"against";
 if((line!==0&&line!==c.length)||defending!==b.defendingSide)return null;
 const corner=b.lastTouch.side===defending,side=corner?(defending==="for"?"against":"for"):defending;
 const start=b.seconds,inward=line===0?1:-1,left=b.crossing.x<c.width/2;
 const flag={x:left?0:c.width,y:line};
 const ball=corner?{x:left?.5:c.width-.5,y:line+inward*.5}:{x:c.width/2+(left?-6:6),y:line+inward*5.5};
 const target={x:ball.x+(corner?(left?6:-6):0),y:ball.y+inward*(corner?0:8)};
 const rows=c.players.map(p=>({id:p.id,side:p.side,keeper:p.isKeeper===true,from:race.space.pos(p.id,start)}));
 if(rows.some(p=>!finite(p.from?.x)||!finite(p.from?.y)))return null;
 const own=rows.filter(p=>p.side===side&&(side==="against"||
   xi.some(x=>x.playerId===p.id&&x.matchFitKnown===true&&finite(x.matchScore))));
 const nearest=(ps,point)=>[...ps].sort((a,b)=>dist(a.from,point)-dist(b.from,point)||a.id.localeCompare(b.id))[0];
 if(!corner&&c.fullMatchPolicy==="audited_half_prefix_v1"&&race.adaptiveGoalKick===true){
   // V43: ordinary (non-quick) goal kick. Opponents have time to
   // withdraw from the penalty area. Search several legal ball positions
   // and actual receivers; arrival, clearance and setup time remain
   // constrained by individual capacities.
   const candidates=[];
   const inArea=q=>Math.abs(q.x-c.width/2)<=20.16&&Math.abs(q.y-line)<=16.5;
   const retreat=p=>{
     if(!inArea(p.from))return p.from;
     const opts=[{x:c.width/2-20.66,y:p.from.y},{x:c.width/2+20.66,y:p.from.y},
       {x:p.from.x,y:line+inward*17}].filter(q=>q.x>=0&&q.x<=c.width&&q.y>=0&&q.y<=c.length&&!inArea(q));
     return opts.sort((a,b)=>dist(p.from,a)-dist(p.from,b)||a.x-b.x)[0];
   };
   for(const offset of [left?-6:6,left?6:-6,0]){
     const spot={x:c.width/2+offset,y:line+inward*5.5};
     for(const dx of [0,-6,6,-12,12]){
       const dest={x:spot.x+dx,y:spot.y+inward*8};
       if(dest.x<1||dest.x>c.width-1)continue;
       for(const k of own.filter(p=>p.keeper)){
         for(const recv of own.filter(p=>p!==k&&!p.keeper)){
           const assignments=rows.map(p=>{
             const q=p===k?spot:p===recv?dest:p.side!==side?retreat(p):p.from;
             if(!q)return null;
             return {id:p.id,side:p.side,from:{...p.from},target:{...q},
               readySeconds:start+capacityArrival(localCapacity(c,p.id),dist(p.from,q))};
           });
           if(assignments.some(p=>!p)||assignments.some(p=>p.side!==side&&inArea(p.target)))continue;
           const releaseSeconds=Math.max(...assignments.map(p=>p.readySeconds))+2;
           const flight=dist(spot,dest)/12,arrivalSeconds=releaseSeconds+flight;
           if(arrivalSeconds>=end)continue;
           const clearance=assignments.filter(p=>p.id!==k.id&&p.id!==recv.id).map(p=>({
             id:p.id,margin:segmentDistance(p.target,spot,dest)-localCapacity(c,p.id).speed*flight-c.contactRadius}));
           if(clearance.some(p=>p.margin<=0))continue;
           candidates.push({k,recv,spot,dest,assignments,releaseSeconds,arrivalSeconds,clearance});
         }
       }
     }
   }
   candidates.sort((a,b)=>a.arrivalSeconds-b.arrivalSeconds||a.recv.id.localeCompare(b.recv.id)||a.spot.x-b.spot.x||a.dest.x-b.dest.x);
   const selected=candidates[0];
   if(selected){
     const {k,recv,spot,dest,assignments,releaseSeconds,arrivalSeconds,clearance}=selected;
     return {kind:"goal_kick",terminal:{control:side,playerId:recv.id,seconds:arrivalSeconds},
       space:{pos:id=>assignments.find(p=>p.id===id)?.target??null},
       geometry:{basis:"nominal_goal_line_short_restart",kind:"goal_kick",boundary:b,restartSide:side,
         kickerId:k.id,receiverId:recv.id,ball:spot,target:dest,releaseSeconds,arrivalSeconds,assignments,clearance,
         selection:{basis:"nominal_legal_goal_kick_options",feasibleCount:candidates.length,
           retreatedIds:assignments.filter(p=>p.side!==side&&dist(p.from,p.target)>0).map(p=>p.id)},randomDraws:0}};
   }
   return null;
 }
 // V73: optional ordinary corner. A nearby opponent may retreat
 // during actual setup time; every delivery must still have a clear
 // nominal ground receipt. Do not change the existing quick route.
 const adaptiveCorner=()=>{
   if(!corner||c.fullMatchPolicy!=="audited_half_prefix_v1"||c.cornerRestartPolicy!=="bounded_corner_retreat_v1")return null;
   const candidates=[],horizontal=left?1:-1,retreatRadius=10.25;
   const retreat=p=>{
     if(dist(p.from,flag)>=10.15)return p.from;
     return Array.from({length:25},(_,i)=>i*Math.PI/48).map(a=>({
       x:flag.x+horizontal*retreatRadius*Math.cos(a),y:flag.y+inward*retreatRadius*Math.sin(a)
     })).filter(q=>q.x>=0&&q.x<=c.width&&q.y>=0&&q.y<=c.length)
       .sort((a,b)=>dist(a,p.from)-dist(b,p.from)||a.x-b.x||a.y-b.y)[0];
   };
   for(const depth of [2,4,6,8])for(const width of [2,4,6,8]){
     const dest={x:ball.x+horizontal*width,y:ball.y+inward*depth};
     if(dest.x<=0||dest.x>=c.width||dest.y<=0||dest.y>=c.length)continue;
     const flight=dist(ball,dest)/12;
     for(const k of own.filter(p=>!p.keeper))for(const recv of own.filter(p=>p!==k&&!p.keeper)){
       const assignments=rows.map(p=>{
         const q=p===k?ball:p===recv?dest:p.side!==side?retreat(p):p.from;
         const cap=localCapacity(c,p.id);
         if(!q||!cap)return null;
         const readySeconds=start+capacityArrival(cap,dist(p.from,q));
         return {id:p.id,side:p.side,from:{...p.from},target:{...q},readySeconds};
       });
       if(assignments.some(p=>!p||!finite(p.readySeconds))||
         assignments.some(p=>p.side!==side&&(dist(p.target,flag)<10.15||dist(p.target,ball)<9.15)))continue;
       const releaseSeconds=Math.max(...assignments.map(p=>p.readySeconds))+2,arrivalSeconds=releaseSeconds+flight;
       if(arrivalSeconds>=end)continue;
       const clearance=assignments.filter(p=>p.id!==k.id&&p.id!==recv.id).map(p=>({
         id:p.id,margin:segmentDistance(p.target,ball,dest)-localCapacity(c,p.id).speed*flight-c.contactRadius}));
       if(clearance.some(p=>p.margin<=0))continue;
       candidates.push({k,recv,dest,assignments,releaseSeconds,arrivalSeconds,clearance});
     }
   }
   candidates.sort((a,b)=>a.arrivalSeconds-b.arrivalSeconds||a.k.id.localeCompare(b.k.id)||a.recv.id.localeCompare(b.recv.id)||a.dest.x-b.dest.x||a.dest.y-b.dest.y);
   const selected=candidates[0];if(!selected)return null;
   const {k,recv,dest,assignments,releaseSeconds,arrivalSeconds,clearance}=selected;
   return {kind:"corner_kick",terminal:{control:side,playerId:recv.id,seconds:arrivalSeconds},
     space:{pos:id=>assignments.find(p=>p.id===id)?.target??null},
     geometry:{basis:"nominal_goal_line_short_restart",kind:"corner_kick",boundary:b,restartSide:side,
       kickerId:k.id,receiverId:recv.id,ball,target:dest,releaseSeconds,arrivalSeconds,assignments,clearance,
       selection:{basis:"nominal_legal_corner_options",feasibleCount:candidates.length,
         retreatedIds:assignments.filter(p=>p.side!==side&&dist(p.from,p.target)>0).map(p=>p.id)},randomDraws:0}};
 };
 const kicker=nearest(own.filter(p=>!corner||!p.keeper),ball),receiver=nearest(own.filter(p=>p!==kicker&&!p.keeper),target);
 if(!kicker||!receiver)return null;
 const assignments=rows.map(p=>{
  const dest=p===kicker?ball:p===receiver?target:p.from;
  return {id:p.id,side:p.side,from:{x:p.from.x,y:p.from.y},target:{x:dest.x,y:dest.y},
   readySeconds:start+capacityArrival(localCapacity(c,p.id),dist(p.from,dest))};
 });
 const fallback=()=>corner?adaptiveCorner():c.fullMatchPolicy==="audited_half_prefix_v1"?resolveGoalLineRestart(c,xi,{...race,adaptiveGoalKick:true},end):null;
 const opponents=assignments.filter(p=>p.side!==side);
 // Corner clearance uses distance from flag minus the 1 m arc radius.
 // Goal-kick opponents remain outside the nominal 16.5 m penalty area.
 if(opponents.some(p=>corner?dist(p.target,flag)<10.15:
   Math.abs(p.target.x-c.width/2)<=20.16&&Math.abs(p.target.y-line)<=16.5))return fallback();
 const releaseSeconds=Math.max(...assignments.map(p=>p.readySeconds))+2;
 const flight=dist(ball,target)/12,arrivalSeconds=releaseSeconds+flight;
 if(arrivalSeconds>=end)return null;
 const clearance=assignments.filter(p=>p.id!==kicker.id&&p.id!==receiver.id).map(p=>({
  id:p.id,margin:segmentDistance(p.target,ball,target)-localCapacity(c,p.id).speed*flight-c.contactRadius}));
 if(clearance.some(p=>p.margin<=0))return fallback();
 const kind=corner?"corner_kick":"goal_kick";
 return {kind,terminal:{control:side,playerId:receiver.id,seconds:arrivalSeconds},
  space:{pos:id=>assignments.find(p=>p.id===id)?.target??null},
  geometry:{basis:"nominal_goal_line_short_restart",kind,boundary:b,restartSide:side,
   kickerId:kicker.id,receiverId:receiver.id,ball,target,releaseSeconds,arrivalSeconds,assignments,clearance,randomDraws:0}};
}
