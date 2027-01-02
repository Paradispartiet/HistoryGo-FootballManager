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

// V40: nominal toe-poke out of a two-player stationary contest. A unique
// centered player may touch, not claim possession. The opponent is at
// tackle reach, and the ball moves strictly away from that opponent.
// From-rest reaction/acceleration are the existing contest assumptions.
// Reject other actors who could intercept the ray; no arbitrary tie break.
// V52: propagate the same bounded release choice to an immediately
// re-challenged, independently recovered ball, not only V49 receipts.
export function hasRepeatPressRecovery(actions,carrier,seconds){
 if(!carrier||!finite(seconds)||!Array.isArray(actions))return false;
 const recent=actions.slice(-5);
 for(let i=recent.length-1;i>=0;i--){
   const a=recent[i];
   if(a.kind!=="loose_ball")continue;
   const elapsed=seconds-a.after?.seconds;
   return a.after?.playerId===carrier&&["for","against"].includes(a.after.control)&&
     finite(elapsed)&&elapsed>=0&&elapsed<=2&&
     (a.contestResolution?.basis==="nominal_exclusive_poke_receipt"||
       a.result==="controlled_recovery"&&!!a.contestPoke?.repeatEscape)&&
     recent.slice(i+1).every(q=>["carry","defensive_duel"].includes(q.kind));
 }
 return false;
}
// V58: remember a narrowly won straight release only until the next
// immediate challenge of the same carrier. This is contextual eligibility,
// not a claim that the subsequent touch will be won.
export function recentDirectPokeReceipt(actions,carrier,seconds,contestSeconds){
 if(!Array.isArray(actions)||!carrier||!finite(seconds)||!finite(contestSeconds)||contestSeconds<=0)return null;
 const recent=actions.slice(-5);
 for(let i=recent.length-1;i>=0;i--){
   const a=recent[i];if(a.kind!=="loose_ball")continue;
   const p=a.contestPoke,age=seconds-a.after?.seconds;
   if(a.result!=="controlled_recovery"||a.after?.playerId!==carrier||
     !["for","against"].includes(a.after?.control)||!finite(age)||age<0||age>2||
     !p||p.actorId!==carrier||!p.rivalId||p.directionChoice||p.dualPressure||
     !recent.slice(i+1).every(q=>["carry","defensive_duel"].includes(q.kind))||
     !Array.isArray(a.candidates))return null;
   const own=a.candidates.find(q=>q.id===carrier&&q.side===a.after.control)?.time;
   const opp=Math.min(...a.candidates.filter(q=>q.side!==a.after.control&&finite(q.time)).map(q=>q.time));
   const lead=opp-own;
   if(!finite(lead)||lead<=contestSeconds||lead>2*contestSeconds)return null;
   // V60: a qualified straight adaptive touch can continue an already
   // verified direct-rechallenge episode. Do not widen eligibility to
   // arbitrary earlier repeat escapes or cross a change of possession.
   if(p.repeatEscape){
     let prior=null;
     // V61: only look behind this recovery, never across a different
     // football action or a different recorded contest opponent.
     for(let j=actions.length-recent.length+i-1;j>=0;j--){
       const prev=actions[j],elapsed=seconds-prev.after?.seconds;
       if(!finite(elapsed)||elapsed<0||elapsed>8||prev.after.seconds>a.after.seconds)break;
       if(!["loose_ball","carry","defensive_duel"].includes(prev.kind))break;
       if(["for","against"].includes(prev.after.control)&&
         (prev.after.control!==a.after.control||prev.after.playerId!==carrier))break;
       if(prev.kind==="loose_ball"&&prev.contestPoke?.rivalId&&prev.contestPoke.rivalId!==p.rivalId)break;
       const proof=prev.contestResolution,ctx=proof?.directRechallenge;
       if(prev.kind==="loose_ball"&&prev.result==="controlled_after_contest"&&
         prev.after.playerId===carrier&&prev.after.control===a.after.control&&
         proof?.basis==="nominal_exclusive_poke_receipt"&&ctx?.carrierId===carrier&&
         ctx.rivalId===p.rivalId&&prev.contestPoke?.rivalId===p.rivalId&&
         proof.winnerId===carrier&&proof.winnerSide===a.after.control&&
         proof.endSeconds===prev.after.seconds&&Array.isArray(proof.clearance)&&
         proof.clearance.length>0&&proof.clearance.every(q=>finite(q.margin)&&q.margin>1e-8)){
         prior=prev;break;
       }
     }
     if(!prior)return null;
     return {carrierId:carrier,rivalId:p.rivalId,priorLead:lead,episodeReceiptSeconds:prior.after.seconds};
   }
   return {carrierId:carrier,rivalId:p.rivalId,priorLead:lead};
 }
 return null;
}
// V59: the independently witnessed reception point remains available
// for the immediate prepared pass after a direct rechallenge as well.
// Never reconstruct an older ball location or assume possession.
// V66: a straight release involving a near teammate may enable a
// prepared pass only after the independent race has actually recovered
// the ball. The current receipt point, not an earlier foot position,
// is used; the ordinary pass solver still decides contact and outcome.
export function witnessedTeammateRecovery(action,state,c){
 if(c?.fullMatchPolicy!=="audited_half_prefix_v1"||!validContestContinuation(c)||
   !["for","against"].includes(state?.control)||!finite(state.seconds)||
   action?.kind!=="loose_ball"||action.result!=="controlled_recovery"||
   action.after?.playerId!==state.playerId||action.after.control!==state.control||action.after.seconds!==state.seconds)return null;
 const p=action.contestPoke,ball=action.ballPosition,threshold=c.model.contestSeconds;
 const actor=c.players.find(q=>q.id===state.playerId&&q.side===state.control),
   rival=c.players.find(q=>q.id===p?.rivalId&&q.side!==state.control);
 if(!actor||!rival||p.actorId!==actor.id||p.basis!=="nominal_contested_toe_poke_not_tracking"||
   p.directionChoice||p.dualPressure||p.boundary||p.randomDraws!==0||
   !finite(p.endSeconds)||!finite(p.startSeconds)||p.endSeconds<=p.startSeconds||
   state.seconds<=p.endSeconds||state.seconds-p.endSeconds>2||
   !finite(ball?.x)||!finite(ball?.y)||!finite(p.target?.x)||!finite(p.target?.y)||dist(ball,p.target)>1e-8||
   !finite(threshold)||threshold<=0||!Array.isArray(p.clearance)||!Array.isArray(action.candidates))return null;
 const others=c.players.filter(q=>q.id!==actor.id&&q.id!==rival.id);
 if(p.clearance.length!==others.length||new Set(p.clearance.map(q=>q.id)).size!==others.length||
   !others.every(q=>p.clearance.some(r=>r.id===q.id&&finite(r.margin)&&r.margin>1e-8)))return null;
 const witness=p.clearance.filter(q=>q.basis==="nominal_teammate_release_reach_envelope");
 if(!witness.length||witness.some(q=>!others.some(r=>r.id===q.id&&r.side===actor.side)||
   !finite(q.earlyMargin)||q.earlyMargin<=1e-8||!finite(q.reactionMargin)||q.reactionMargin<=1e-8))return null;
 const candidates=action.candidates;
 if(new Set(candidates.map(q=>q.id)).size!==candidates.length||
   candidates.some(q=>!finite(q.time)||q.time<0||!c.players.some(r=>r.id===q.id&&r.side===q.side)))return null;
 const own=candidates.find(q=>q.id===actor.id),opp=Math.min(...candidates.filter(q=>q.side!==actor.side).map(q=>q.time));
 if(!own||!finite(opp)||opp-own.time<=threshold||
   candidates.some(q=>q.id!==actor.id&&q.time<=own.time)||
   Math.abs(state.seconds-p.endSeconds-own.time)>1e-8||
   !finite(own.target?.x)||!finite(own.target?.y)||dist(own.target,ball)>1e-8)return null;
 return {x:ball.x,y:ball.y};
}
export function witnessedPressureReceipt(action,state,adaptation,config=null){
 if(action?.kind!=="loose_ball"||!state?.playerId||!finite(state.seconds)||
   action.after?.playerId!==state.playerId||action.after?.control!==state.control||
   !["for","against"].includes(state.control)||action.after.seconds!==state.seconds)return null;
 const multi=adaptation?.rivalIds&&action.result==="controlled_recovery"&&action.contestPoke?.repeatEscape;
 const proof=action.contestResolution,context=proof?.directRechallenge;
 const direct=action.result==="controlled_after_contest"&&proof?.basis==="nominal_exclusive_poke_receipt"&&
   context?.carrierId===state.playerId&&proof.winnerId===state.playerId&&proof.winnerSide===state.control&&
   proof.endSeconds===state.seconds&&context.rivalId===action.contestPoke?.rivalId&&
   Array.isArray(proof.clearance)&&proof.clearance.length>0&&proof.clearance.every(q=>finite(q.margin)&&q.margin>1e-8);
 const ball=multi?action.ballPosition:direct?proof.ballPosition:witnessedTeammateRecovery(action,state,config);
 if(!finite(ball?.x)||!finite(ball?.y))return null;
 return {x:ball.x,y:ball.y};
}
// V53: a second opponent may start inside the reception radius but
// outside tackle reach. Before reaction, require a clear tackle path;
// after reaction, require reception-radius clearance against the entire
// from-rest reach envelope. Interval minima, not frame-point sampling.
export function secondaryPressClearance(ball,u,speed,flight,q,tackleRadius,receiveRadius){
 if(!finite(flight)||flight<=0||!finite(q?.cap?.reaction)||q.cap.reaction<=0||
   !finite(q.from?.x)||!finite(q.from?.y)||!finite(speed)||speed<=0||
   !finite(u?.x)||!finite(u?.y)||Math.abs(Math.hypot(u.x,u.y)-1)>1e-8)return null;
 const at=t=>({x:ball.x+u.x*speed*t,y:ball.y+u.y*speed*t});
 const projected=((q.from.x-ball.x)*u.x+(q.from.y-ball.y)*u.y)/speed;
 const minimum=(lo,hi)=>dist(q.from,at(Math.max(lo,Math.min(hi,projected))));
 const react=Math.min(flight,q.cap.reaction);
 const early=minimum(0,react)-tackleRadius;
 if(!(early>1e-8))return null;
 let late=dist(q.from,at(react))-receiveRadius;
 if(!(late>1e-8))return null;
 for(let a=react;a<flight;){
   const b=Math.min(flight,a+.01);
   if(b<=a)return null;
   late=Math.min(late,minimum(a,b)-capacityDistance(q.cap,b)-receiveRadius);
   if(!(late>1e-8))return null;
   a=b;
 }
 return {id:q.id,margin:Math.min(early,late),earlyMargin:early,reactionMargin:late,
   reactionSeconds:q.cap.reaction,basis:"nominal_secondary_press_reach_envelope"};
}
// V54: refine only a failed coarse secondary-pressure search, without
// changing any already qualified coarse release or the independent race.
// V55: recognise a repeated press episode even when the nearest
// opponent changes. Use only completed recoveries on the current side
// and keep the old single-rival contract for ordinary duels.
export function repeatedPressSupport(actions,state){
 if(!Array.isArray(actions)||!state?.playerId||!finite(state.seconds))return null;
 const latest=actions.at(-1);
 if(!latest?.contestPoke||latest.after?.playerId!==state.playerId||
   latest.after.control!==state.control)return null;
 const rival=latest.contestPoke.rivalId;
 if(!rival)return null;
 const recent=[];
 for(let i=actions.length-1;i>=0;i--){
   const a=actions[i],age=state.seconds-a.after?.seconds;
   if(!finite(age)||age<0||age>8)break;
   if(["for","against"].includes(a.after.control)&&a.after.control!==state.control)break;
   if(a.contestPoke?.actorId===state.playerId&&a.after.playerId===state.playerId&&a.after.control===state.control)recent.push(a);
 }
 const same=recent.filter(a=>a.contestPoke.rivalId===rival);
 const rivals=[...new Set(recent.flatMap(a=>[a.contestPoke.rivalId,
   ...(a.contestPoke.clearance??[]).filter(p=>p.basis==="nominal_secondary_press_reach_envelope").map(p=>p.id)]).filter(Boolean))];
 if(recent.length>=2&&rivals.length>=2&&recent.some(a=>a.contestPoke.repeatEscape&&
   a.contestPoke.clearance?.some(p=>p.basis==="nominal_secondary_press_reach_envelope")))
   return {carrierId:state.playerId,rivalId:rival,rivalIds:rivals,count:recent.length};
 return same.length>=2?{carrierId:state.playerId,rivalId:rival,count:same.length}:null;
}
export function repeatPressGrid(refine=false){
 const angles=refine?[-37.5,-22.5,-7.5,7.5,22.5,37.5]:[-45,-30,-15,0,15,30,45];
 return [.15,.25,.35,.45,.55].flatMap(duration=>angles.map(degrees=>({duration,degrees})));
}
// V57: nominal simultaneous two-presser release. Unique centered
// actor may touch, but both rivals must be separating throughout flight.
// Their initial tackle proximity is NOT evidence of exclusive control.
function resolveDoublePressPoke(c,xi,rows,actor,near,ball,start,end,allowRelinquishment=false,third=null){
 const speed=6;
 if((near.length!==2&&!(third&&near.length===3&&near.includes(third)))||actor.cap.speed>=speed||near.some(q=>q.side===actor.side||q.d<=.05))return null;
 const rad=near.map(q=>({q,x:(ball.x-q.from.x)/q.d,y:(ball.y-q.from.y)/q.d}));
 const sum={x:rad.reduce((v,r)=>v+r.x,0),y:rad.reduce((v,r)=>v+r.y,0)};
 if(Math.hypot(sum.x,sum.y)<1e-8)return null;
 const base=Math.atan2(sum.y,sum.x),options=[],relinquishments=[];
 for(const duration of [.15,.25,.35,.45,.55])for(let degrees=-60;degrees<=60;degrees+=7.5){
   if(start+duration>=end)continue;
   const angle=base+degrees*Math.PI/180,u={x:Math.cos(angle),y:Math.sin(angle)};
   const at=t=>({x:ball.x+speed*t*u.x,y:ball.y+speed*t*u.y});
   const target=at(duration);
   if(target.x<=.11||target.x>=c.width-.11||target.y<=.11||target.y>=c.length-.11)continue;
   const close=rad.map(({q,x,y})=>{
     const radialSpeed=speed*(x*u.x+y*u.y);
     const maxRunningSpeed=Math.min(q.cap.speed,q.cap.acceleration*Math.max(0,duration-q.cap.reaction));
     const deadline=Math.min(duration,q.cap.reaction);
     const margin=dist(q.from,at(deadline))-capacityDistance(q.cap,deadline)-c.receiveRadius;
     return {id:q.id,margin,radialSpeed,maxRunningSpeed,deadline,
       basis:near.length===3?"nominal_triple_tackle_separation":"nominal_dual_tackle_separation"};
   });
   // Positive radial derivative and increasing distance minus reachable
   // radius prove no re-entry after the reaction/endpoint deadline.
   if(close.some(q=>q.radialSpeed<=q.maxRunningSpeed+1e-8||q.margin<=1e-8))continue;
   const clearance=rows.filter(q=>q!==actor&&!near.includes(q)).map(q=>{
     const along=Math.max(0,Math.min(speed*duration,(q.from.x-ball.x)*u.x+(q.from.y-ball.y)*u.y));
     const margin=dist(q.from,{x:ball.x+along*u.x,y:ball.y+along*u.y})-capacityDistance(q.cap,duration)-c.receiveRadius;
     // V113: a third challenger starts outside tackle reach, but inside
     // reception reach. A whole-flight reach envelope is required;
     // positive separation of the two tacklers does not clear this actor.
     if(q===third&&margin<=1e-8)
       return secondaryPressClearance(ball,u,speed,duration,q,c.model.tackleRadius,c.receiveRadius)??{id:q.id,margin};
     return {id:q.id,margin};
   });
   if(clearance.some(q=>q.margin<=1e-8))continue;
   const positions=rows.map(q=>{
     const d=dist(q.from,target),f=d?Math.min(1,capacityDistance(q.cap,duration)/d):0;
     return {id:q.id,x:q.from.x+(target.x-q.from.x)*f,y:q.from.y+(target.y-q.from.y)*f};
   });
   const access=rows.filter(q=>q.side==="against"||xi.some(x=>x.playerId===q.id&&x.matchFitKnown===true&&finite(x.matchScore))).map(q=>({
     side:q.side,time:capacityArrival(q.cap,Math.max(0,dist(positions.find(p=>p.id===q.id),target)-c.receiveRadius))
   }));
   const own=Math.min(...access.filter(q=>q.side===actor.side).map(q=>q.time));
   const opp=Math.min(...access.filter(q=>q.side!==actor.side).map(q=>q.time));
   if(!finite(own)||!finite(opp)||start+duration+Math.min(own,opp)>=end)continue;
   const candidate={duration,degrees,target,positions,clearance:[...close,...clearance],own,opp,lead:opp-own};
   if(opp-own>c.model.contestSeconds+1e-8)options.push(candidate);
   // V111: a pressured player may clear safely without retaining the ball.
   // Only after the observed stationary approach; no predicted possession.
   else if(allowRelinquishment&&own-opp>c.model.contestSeconds+1e-8)relinquishments.push(candidate);
 }
 // A crowded release should create distance, not repeatedly select a
 // minimal touch with slightly better predicted access.
 options.sort((a,b)=>(third?b.duration-a.duration:0)||b.lead-a.lead||a.duration-b.duration||a.target.x-b.target.x||a.target.y-b.target.y);
 // Prefer the existing own-access options. If none, select the smallest
 // qualified disadvantage, then shorter flight and stable coordinates.
 relinquishments.sort((a,b)=>b.lead-a.lead||a.duration-b.duration||a.target.x-b.target.x||a.target.y-b.target.y);
 const p=options[0]??relinquishments[0];if(!p)return null;
 const relinquished=!options.length;
 return {terminal:{control:"loose",playerId:null,seconds:start+p.duration},ballPosition:p.target,
  space:{pos:id=>p.positions.find(q=>q.id===id)??null},
  evidence:{basis:"nominal_contested_toe_poke_not_tracking",actorId:actor.id,rivalId:near[0].id,
   startSeconds:start,endSeconds:start+p.duration,origin:ball,target:p.target,speed,
   clearance:p.clearance,positions:p.positions,randomDraws:0,
   ...(near.length===2?{dualPressure:{basis:"nominal_dual_tackle_separation",rivalIds:near.map(q=>q.id),angleDegrees:p.degrees}}:{}),
   ...(third?{observedThirdPressure:{basis:near.length===3?"nominal_triple_tackle_clearance":"nominal_dual_tackle_and_third_reach_clearance",thirdId:third.id,
     tackleIds:near.map(q=>q.id),angleDegrees:p.degrees,
     thirdDistance:third.d,tackleRadius:c.model.tackleRadius,receptionRadius:c.receiveRadius,
     candidateGridSize:85,candidates:relinquished?relinquishments.length:options.length,
     ownArrival:p.own,opponentArrival:p.opp,lead:p.lead,threshold:c.model.contestSeconds}}:
     relinquished?{observedDualRelinquishment:{basis:"nominal_dual_pressure_clearance_without_retention",candidateGridSize:85,
     candidates:relinquishments.length,ownArrival:p.own,opponentArrival:p.opp,opponentLead:-p.lead,threshold:c.model.contestSeconds}}:
     {repeatEscape:{basis:"nominal_repeated_press_access_choice",candidateGridSize:85,candidates:options.length,
     ownArrival:p.own,opponentArrival:p.opp,lead:p.lead,threshold:c.model.contestSeconds}})}};
}
// V110: two tacklers can force a unique centered player to clear a
// whole ball across one reachable line, not just near a corner. The
// existing ray proof, time bound, and goal-opening exclusion still apply.
function resolveDualBoundaryPoke(c,rows,actor,near,ball,start,end,receptionGap=false){
 const speed=6;
 if(c.shotSelectionPolicy!=="prefer_clear_advance_v1"||
   ball.x<0||ball.x>c.width||ball.y<0||ball.y>c.length||
   (receptionGap?Math.min(ball.x,c.width-ball.x,ball.y,c.length-ball.y)+.11>=speed*.55:
     Math.min(ball.x,c.width-ball.x)>1||Math.min(ball.y,c.length-ball.y)>1)||
   near.length!==2||actor.cap.speed>=speed||near.some(q=>q.side===actor.side||q.d<=.05))return null;
 const options=[];
 for(let i=0;i<72;i++){
   const u={x:Math.cos(i*Math.PI/36),y:Math.sin(i*Math.PI/36)};
   const hits=[["x",0,u.x],["x",c.width,u.x],["y",0,u.y],["y",c.length,u.y]]
     .filter(([axis,line,v])=>line===0?v<0:v>0)
     .map(([axis,line,v])=>({axis,line,v,center:(line-ball[axis])/v}))
     .filter(h=>h.center>=0).sort((a,b)=>a.center-b.center);
   const h=hits[0];if(!h)continue;
   const length=h.center+.110001/Math.abs(h.v),duration=length/speed;
   if(duration>.55||start+duration>=end||hits[1]?.center<=length)continue;
   const at=t=>({x:ball.x+speed*t*u.x,y:ball.y+speed*t*u.y});
   const crossing=at(h.center/speed);crossing[h.axis]=h.line;
   const target=at(duration),other=h.axis==="y"?"x":"y",limit=other==="x"?c.width:c.length;
   if(Math.min(ball[other],target[other])<0||Math.max(ball[other],target[other])>limit||
      (h.axis==="y"&&Math.min(crossing.x,target.x)<=c.width/2+3.9&&Math.max(crossing.x,target.x)>=c.width/2-3.9))continue;
   const close=near.map(q=>{
     const radialSpeed=speed*((ball.x-q.from.x)*u.x+(ball.y-q.from.y)*u.y)/q.d;
     const maxRunningSpeed=Math.min(q.cap.speed,q.cap.acceleration*Math.max(0,duration-q.cap.reaction));
     const deadline=Math.min(duration,q.cap.reaction);
     const margin=dist(q.from,at(deadline))-capacityDistance(q.cap,deadline)-c.receiveRadius;
     return {id:q.id,margin,radialSpeed,maxRunningSpeed,deadline,basis:"nominal_dual_tackle_separation"};
   });
   if(close.some(q=>q.radialSpeed<=q.maxRunningSpeed+1e-8||q.margin<=1e-8))continue;
   const clearance=rows.filter(q=>q!==actor&&!near.includes(q)).map(q=>{
     const along=Math.max(0,Math.min(length,(q.from.x-ball.x)*u.x+(q.from.y-ball.y)*u.y));
     return {id:q.id,margin:dist(q.from,{x:ball.x+along*u.x,y:ball.y+along*u.y})-capacityDistance(q.cap,duration)-c.receiveRadius};
   });
   if(clearance.some(q=>q.margin<=1e-8))continue;
   const positions=rows.map(q=>{
     const d=dist(q.from,crossing),f=d?Math.min(1,capacityDistance(q.cap,duration)/d):0;
     return {id:q.id,x:q.from.x+(crossing.x-q.from.x)*f,y:q.from.y+(crossing.y-q.from.y)*f};
   });
   const boundary={basis:h.axis==="y"?"whole_ball_goal_line_clear_poke":"whole_ball_touchline_clear_poke",
     ...(h.axis==="y"?{defendingSide:h.line===0?"for":"against"}:{}),
     lastTouch:{id:actor.id,side:actor.side},crossing,outside:target,ballRadius:.11,
     seconds:start+duration,centerSeconds:start+h.center/speed,
     adjacentLineWitness:{axis:other,minimum:Math.min(ball[other],target[other]),maximum:Math.max(ball[other],target[other]),limit}};
   options.push({duration,target,positions,boundary,clearance:[...close,...clearance],separation:Math.min(...close.map(q=>q.radialSpeed-q.maxRunningSpeed))});
 }
 options.sort((a,b)=>b.separation-a.separation||a.duration-b.duration||a.target.x-b.target.x||a.target.y-b.target.y);
 const p=options[0];if(!p)return null;
 return {terminal:{control:"loose",playerId:null,seconds:start+p.duration},ballPosition:p.boundary.crossing,boundary:p.boundary,
   space:{pos:id=>p.positions.find(q=>q.id===id)??null},
   evidence:{basis:"nominal_contested_toe_poke_not_tracking",actorId:actor.id,rivalId:near[0].id,origin:ball,target:p.target,
     startSeconds:start,endSeconds:start+p.duration,speed,clearance:p.clearance,positions:p.positions,boundary:p.boundary,
     dualBoundaryRelease:{rivalIds:near.map(q=>q.id),...(receptionGap?{receptionGap:true,
       contacts:near.map(q=>({id:q.id,distance:q.d})),tackleRadius:c.model.tackleRadius,receptionRadius:c.receiveRadius}: {})},randomDraws:0}};
}
// Opposed approaches can leave a narrow corridor between two rivals.
// A stronger ground clearance is possible only from the unique center
// and with positive separation until the independent recovery race.
function resolveOpposedClearance(c,rows,actor,rivals,ball,start,end,collective=false,xi=[]){
 const speed=c.model.ballSpeed;
 if(!finite(speed)||speed<=6||speed>40||ball.x<0||ball.x>c.width||ball.y<0||ball.y>c.length||
   (collective?rivals.length<4:rivals.length!==2)||actor.cap.speed>=speed||
   rivals.some(q=>q.side===actor.side||q.d<=.05||q.d>c.receiveRadius+1e-8))return null;
 const radial=rivals.map(q=>({q,x:(ball.x-q.from.x)/q.d,y:(ball.y-q.from.y)/q.d}));
 if(!collective&&radial[0].x*radial[1].x+radial[0].y*radial[1].y>=-.7)return null;
 const sx=radial[0].x+radial[1].x,sy=radial[0].y+radial[1].y;
 if(!collective&&Math.hypot(sx,sy)<1e-8)return null;
 const base=Math.atan2(sy,sx),options=[];
 const angles=collective?Array.from({length:72},(_,i)=>i*5):Array.from({length:25},(_,i)=>-30+i*2.5);
 for(const duration of [.25,.5,.75,1])for(const degrees of angles){
   if(start+duration>=end)continue;
   const angle=base+degrees*Math.PI/180,u={x:Math.cos(angle),y:Math.sin(angle)};
   const length=speed*duration,at=t=>({x:ball.x+speed*t*u.x,y:ball.y+speed*t*u.y});
   const target=at(duration);
   if(target.x<=.11||target.x>=c.width-.11||target.y<=.11||target.y>=c.length-.11)continue;
   const close=radial.map(({q,x,y})=>{
     const projection=x*u.x+y*u.y,t=q.cap.reaction,point=at(t);
     const dx=point.x-q.from.x,dy=point.y-q.from.y,d=Math.hypot(dx,dy);
     const rate=speed*(dx*u.x+dy*u.y)/d;
     return {id:q.id,projection,reactionSeconds:t,rate,speedCap:q.cap.speed,margin:d-c.receiveRadius,
       basis:collective?"nominal_collective_clearance_reaction_envelope":"nominal_opposed_clearance_reaction_envelope"};
   });
   // Distance to each rival increases from release until reaction;
   // convexity gives a lower bound on its derivative thereafter.
   if(close.some(q=>q.projection<=0||q.reactionSeconds<=0||q.reactionSeconds>duration||
     q.margin<=1e-8||q.rate<=q.speedCap+1e-8))continue;
   const clearance=rows.filter(q=>q!==actor&&!rivals.includes(q)).map(q=>{
     const along=Math.max(0,Math.min(length,(q.from.x-ball.x)*u.x+(q.from.y-ball.y)*u.y));
     return {id:q.id,margin:dist(q.from,{x:ball.x+along*u.x,y:ball.y+along*u.y})-capacityDistance(q.cap,duration)-c.receiveRadius};
   });
   if(clearance.some(q=>q.margin<=1e-8))continue;
   const positions=rows.map(q=>{
     const d=dist(q.from,target),f=d?Math.min(1,capacityDistance(q.cap,duration)/d):0;
     return {id:q.id,x:q.from.x+(target.x-q.from.x)*f,y:q.from.y+(target.y-q.from.y)*f};
   });
   let access=null;
   if(collective){
     const arrivals=rows.filter(q=>q.side==="against"||xi.some(x=>x.playerId===q.id&&x.matchFitKnown===true&&finite(x.matchScore))).map(q=>({
       side:q.side,time:capacityArrival(q.cap,Math.max(0,dist(positions.find(p=>p.id===q.id),target)-c.receiveRadius))
     }));
     const own=Math.min(...arrivals.filter(q=>q.side===actor.side).map(q=>q.time));
     const opp=Math.min(...arrivals.filter(q=>q.side!==actor.side).map(q=>q.time));
     if(!finite(own)||!finite(opp)||start+duration+Math.min(own,opp)>=end||Math.abs(opp-own)<=c.model.contestSeconds+1e-8)continue;
     access={own,opp,lead:opp-own};
   }
   options.push({duration,target,positions,clearance:[...close,...clearance],access});
 }
 const margin=p=>Math.min(...p.clearance.map(q=>q.margin));
 options.sort((a,b)=>(collective?Number(b.access.lead>0)-Number(a.access.lead>0):0)||b.duration-a.duration||margin(b)-margin(a)||a.target.x-b.target.x||a.target.y-b.target.y);
 const p=options[0];if(!p)return null;
 return {terminal:{control:"loose",playerId:null,seconds:start+p.duration},ballPosition:p.target,
   space:{pos:id=>p.positions.find(q=>q.id===id)??null},
   evidence:{basis:"nominal_contested_toe_poke_not_tracking",actorId:actor.id,rivalId:rivals[0].id,
     origin:ball,target:p.target,startSeconds:start,endSeconds:start+p.duration,speed,clearance:p.clearance,positions:p.positions,
     ...(collective?{observedCollectivePressure:{basis:"nominal_all_challenger_ground_clearance",
       rivalIds:rivals.map(q=>q.id),approaches:rivals.map(q=>({id:q.id,from:q.from,distance:q.d})),
       tackleRadius:c.model.tackleRadius,receptionRadius:c.receiveRadius,candidateGridSize:288,candidates:options.length,ownArrival:p.access.own,opponentArrival:p.access.opp,lead:p.access.lead,threshold:c.model.contestSeconds}}:
       {opposedGroundClearance:{rivalIds:rivals.map(q=>q.id),approaches:rivals.map(q=>({id:q.id,from:q.from,distance:q.d}))}}),randomDraws:0}};
}
export function resolveContestPoke(c,xi,race,end,repeatEscape=false,directReceipt=null,stationary=false,previous=null,approached=false){
 if(c.fullMatchPolicy!=="audited_half_prefix_v1"||!validContestContinuation(c)||
  race?.result!=="contested_recovery"||!race.contestId||!race.space)return null;
 const ball=race.ballPosition,start=race.terminal.seconds,speed=6;
 if(!finite(ball?.x)||!finite(ball?.y)||start+(repeatEscape?.15:.25)>=end)return null;
 const rows=c.players.map(p=>{const from=race.space.pos(p.id,start),cap=localCapacity(c,p.id);
  return from&&cap?{id:p.id,side:p.side,from,cap,d:dist(from,ball)}:null;});
 if(rows.some(p=>!p))return null;
 const centered=rows.filter(p=>p.d<=.05);
 // V76: a stationary ball may be approached from the actual attained
 // reception positions. No possession at the first center arrival.
 // Only a uniquely reached center can use the existing contested touch.
 if(!centered.length&&stationary===true&&["stationary_contest_approach_v1","bounded_contest_chain_v1","observed_dual_contest_v1"].includes(c.contestEscapePolicy)){
   const arrivals=rows.map(q=>({...q,time:capacityArrival(q.cap,q.d)})).sort((a,b)=>a.time-b.time);
   const first=arrivals[0],second=arrivals[1];
   // A faster opponent can reach the center first even when the slower
   // challenger is the one already within reception reach. Preserve the
   // one-second approach limit, opposing sides and unique arrival test.
   const opposingReach=first&&second&&c.shotSelectionPolicy==="prefer_clear_advance_v1"&&
     second.side!==first.side&&second.d<=c.receiveRadius+1e-8;
   if(!first||!second||!finite(first.time)||first.time<=0||first.time>1||
     second.time-first.time<=1e-8||(first.d>c.receiveRadius+1e-8&&!opposingReach)||
     start+first.time>=end||!rows.some(q=>q.side!==first.side&&q.d<=c.receiveRadius+capacityDistance(q.cap,first.time)))return null;
   // A late challenger can brake at tackling distance instead of running
   // through the first player's feet. Never break an equal arrival.
   const brake=c.shotSelectionPolicy==="prefer_clear_advance_v1"&&second.side!==first.side&&
     second.d>c.model.tackleRadius&&second.d-capacityDistance(second.cap,first.time)<=.05;
   const positions=rows.map(q=>{
     const travel=brake&&q.id===second.id?q.d-c.model.tackleRadius:capacityDistance(q.cap,first.time),f=q.d===0?0:Math.min(1,travel/q.d);
     return {id:q.id,x:q.from.x+(ball.x-q.from.x)*f,y:q.from.y+(ball.y-q.from.y)*f};
   });
   const at=id=>positions.find(q=>q.id===id)??null;
   if(dist(at(first.id),ball)>1e-8||positions.filter(q=>dist(q,ball)<=.05).length!==1)return null;
   // An earlier center arrival is not exclusive access. Keep the loose
   // state and require the existing swept clearance and independent race.
   const advanced={...race,terminal:{control:"loose",playerId:null,seconds:start+first.time},space:{pos:at}};
   const poke=resolveContestPoke(c,xi,advanced,end,false,null,false,previous,true);
   if(!poke)return null;
   return {...poke,evidence:{...poke.evidence,contestApproach:{
     basis:"nominal_stationary_contest_center_approach",startSeconds:start,endSeconds:advanced.terminal.seconds,
     ...(brake?{brakingRivalId:second.id,standOff:c.model.tackleRadius}:{}),actorId:first.id,ball:{...ball},arrivals:arrivals.map(q=>({id:q.id,side:q.side,time:q.time,from:q.from,
       travelBudget:capacityDistance(q.cap,first.time)})),positions,randomDraws:0}}};
 }
 if(centered.length!==1)return null;
 const actor=centered[0],near=rows.filter(p=>p!==actor&&p.d<=c.model.tackleRadius+1e-8);
 if(actor.side==="for"&&!xi.some(x=>x.playerId===actor.id&&x.matchFitKnown===true&&finite(x.matchScore)))return null;
 // V114: a larger observed cluster is one physical clearance problem,
 // not a separate exception for each additional challenger. All nearby
 // actors must be opponents and at least two are in actual tackle reach.
 // Use the established nominal ground-ball speed and bounded ray proof.
 if(!repeatEscape&&(stationary||approached)&&c.contestEscapePolicy==="observed_dual_contest_v1"&&
   c.shotSelectionPolicy==="prefer_clear_advance_v1"&&near.length>=2){
   const cluster=rows.filter(q=>q!==actor&&q.d<=c.receiveRadius+1e-8);
   if(cluster.length>=4&&cluster.every(q=>q.side!==actor.side)){
     const clearance=resolveOpposedClearance(c,rows,actor,cluster,ball,start,end,true,xi);
     if(clearance)return clearance;
   }
 }
 if(!repeatEscape&&(stationary||approached)&&c.contestEscapePolicy==="observed_dual_contest_v1"&&
   c.shotSelectionPolicy==="prefer_clear_advance_v1"&&near.length===3&&
   near.every(q=>q.side!==actor.side)&&rows.filter(q=>q!==actor&&!near.includes(q)&&q.d<=c.receiveRadius).length===0){
   const third=[...near].sort((a,b)=>b.d-a.d||a.id.localeCompare(b.id))[0];
   return resolveDoublePressPoke(c,xi,rows,actor,near,ball,start,end,true,third);
 }
 if(repeatEscape&&near.length===2)return resolveDoublePressPoke(c,xi,rows,actor,near,ball,start,end);
 // V80: two actual opponents in tackle reach may justify the same
 // physically bounded release on the first contact. This is NOT a
 // repeated recovery; keep that evidence distinct for later decisions.
 if(c.contestEscapePolicy==="observed_dual_contest_v1"&&near.length===2){
   const touch=resolveDoublePressPoke(c,xi,rows,actor,near,ball,start,end);
   if(!touch){
     const boundary=resolveDualBoundaryPoke(c,rows,actor,near,ball,start,end);
     if(boundary)return boundary;
     if(approached&&c.shotSelectionPolicy==="prefer_clear_advance_v1"){
       const relinquished=resolveDoublePressPoke(c,xi,rows,actor,near,ball,start,end,true);
       if(relinquished)return relinquished;
     }
     // V113 is a last resort for a stationary, uniquely centered touch.
     // Exactly one additional opponent in the existing reception circle
     // is eligible for the time-dependent clearance proof.
     if((stationary||approached)&&c.shotSelectionPolicy==="prefer_clear_advance_v1"){
       const secondary=rows.filter(q=>q!==actor&&!near.includes(q)&&q.d<=c.receiveRadius);
       if(secondary.length===1&&secondary[0].side!==actor.side&&secondary[0].d>c.model.tackleRadius)
         return resolveDoublePressPoke(c,xi,rows,actor,near,ball,start,end,true,secondary[0]);
     }
     return null;
   }
   const {repeatEscape:selection,...proof}=touch.evidence;
   return {...touch,evidence:{...proof,observedDualPressure:{
     ...selection,basis:"nominal_observed_dual_pressure_access_choice",rivalIds:near.map(q=>q.id)}}};
 }
 // V110: two opponents may straddle the tackle threshold without
 // granting exclusive control to the centered player. Only a proven
 // whole-ball release is allowed in this gap; no in-field receipt.
 const receptionGapBoundary=()=>{
   if(repeatEscape||c.contestEscapePolicy!=="observed_dual_contest_v1"||near.length>1)return null;
   const reachable=rows.filter(q=>q!==actor&&q.d<=c.receiveRadius);
   return reachable.length===2&&reachable.every(q=>q.side!==actor.side)?
     resolveDualBoundaryPoke(c,rows,actor,reachable,ball,start,end,true):null;
 };
 if(near.length===0)return receptionGapBoundary();
 if(near.length!==1||near[0].side===actor.side||near[0].d<=.05)return null;
 const rival=near[0],away={x:(ball.x-rival.from.x)/rival.d,y:(ball.y-rival.from.y)/rival.d};
 // V65: a recent narrowly won straight touch can be challenged while
 // a teammate is already inside reception (but outside tackle) reach.
 // Only the exact same carrier/rival episode qualifies; the teammate
 // remains a physical obstacle and must clear the entire release ray.
 const witnessedTeamContact=directReceipt?.carrierId===actor.id&&directReceipt.rivalId===rival.id&&
   finite(directReceipt.priorLead)&&directReceipt.priorLead>c.model.contestSeconds&&
   directReceipt.priorLead<=2*c.model.contestSeconds;
 // V75: a secondary presser just outside the reception circle can
 // still reach it during the longest candidate flight. Use the actual
 // acceleration/reaction budget, not a fixed tolerance or free control.
 const reachAware=["reachable_secondary_press_v1","stationary_contest_approach_v1","bounded_contest_chain_v1","observed_dual_contest_v1"].includes(c.contestEscapePolicy);
 const observedSecondary=p=>p.d>c.model.tackleRadius&&
   (p.d<=c.receiveRadius||(reachAware&&p.d<=c.receiveRadius+capacityDistance(p.cap,.55)));
 const secondaryCandidates=rows.filter(p=>p!==actor&&p!==rival&&p.side!==actor.side&&observedSecondary(p));
 const firstContest=(reachAware||c.contestEscapePolicy==="observed_secondary_press_v1")&&!repeatEscape&&secondaryCandidates.length>0;
 let expandedFirst=false,blockedDirect=false,teamEnvelope=false;
 function attempt(angle,duration=.25,lateral=false){
 let flight=duration,length=flight*speed,boundary=null;
 if(start+flight>=end)return null;
 const u={x:away.x*Math.cos(angle)-away.y*Math.sin(angle),y:away.x*Math.sin(angle)+away.y*Math.cos(angle)};
 // The radial separation rate is at least speed*cos(angle) along
 // the ray. It must exceed the rival's full speed cap even during a
 // rotated release. No contact immunity or assumed dribble success.
 // A defender on the goal line can clear across the face of goal.
 // Until reaction the rival is stationary. Distance to a straight ray
 // is convex, so its slope at reaction bounds every later slope below.
 let lineClearance=null;
 if(lateral){
   const reaction=rival.cap.reaction,projection=away.x*u.x+away.y*u.y;
   if(!(reaction>0&&reaction<flight&&projection>0&&rival.d>=c.model.tackleRadius-1e-8))return null;
   const dx=ball.x-rival.from.x+speed*reaction*u.x,dy=ball.y-rival.from.y+speed*reaction*u.y;
   const rate=speed*(dx*u.x+dy*u.y)/Math.hypot(dx,dy);
   if(!(rate>rival.cap.speed))return null;
   lineClearance={reaction,projection,rate,rivalSpeedCap:rival.cap.speed,rivalDistance:rival.d};
 }else if(speed*Math.cos(angle)<=rival.cap.speed)return null;
 const intended={x:ball.x+u.x*length,y:ball.y+u.y*length};
 let target=intended;
 if(target.x<=.11||target.x>=c.width-.11||target.y<=.11||target.y>=c.length-.11){
   // V44: the ball can be on a line and still in play. Only a complete
   // crossing with unique last touch permits a restart. Exclude corners
   // and the goal opening: these are not modeled as short-poke goals.
   const hits=[["x",0,u.x],["x",c.width,u.x],["y",0,u.y],["y",c.length,u.y]]
     .filter(([axis,line,v])=>line===0?v<0:v>0)
     .map(([axis,line,v])=>({axis,line,v,center:(line-ball[axis])/v}))
     .filter(h=>h.center>=-1e-9&&h.center<=length)
     .sort((a,b)=>a.center-b.center);
   const h=hits[0];
   if(!h)return null;
   const full=Math.max(0,h.center)+.110001/Math.abs(h.v);
   if(full>length||hits[1]?.center<=full)return null;
   length=full;flight=length/speed;
   const crossing={x:ball.x+u.x*Math.max(0,h.center),y:ball.y+u.y*Math.max(0,h.center)};
   crossing[h.axis]=h.line;
   target={x:ball.x+u.x*length,y:ball.y+u.y*length};
   const other=h.axis==="y"?"x":"y",limit=h.axis==="y"?c.width:c.length;
   // V46: near a corner, proximity to the adjacent line alone does not
   // mean the ball has crossed it. Accept only a monotone segment whose
   // center stays within the other axis throughout the entire flight.
   // A second center crossing remains rejected by the hits check above.
   const nearCorner=Math.min(crossing[other],target[other])<=.11||Math.max(crossing[other],target[other])>=limit-.11;
   if(nearCorner&&(Math.min(ball[other],target[other])<0||Math.max(ball[other],target[other])>limit))return null;
   if(h.axis==="y"&&Math.min(crossing.x,target.x)<=c.width/2+3.9&&Math.max(crossing.x,target.x)>=c.width/2-3.9)return null;
   boundary={basis:h.axis==="y"?"whole_ball_goal_line_clear_poke":"whole_ball_touchline_clear_poke",
    ...(h.axis==="y"?{defendingSide:h.line===0?"for":"against"}:{}),
    lastTouch:{id:actor.id,side:actor.side},crossing,outside:target,ballRadius:.11,
    seconds:start+flight,centerSeconds:start+Math.max(0,h.center)/speed,...(nearCorner?{adjacentLineWitness:{axis:other,minimum:Math.min(ball[other],target[other]),maximum:Math.max(ball[other],target[other]),limit}}:{})};
 }
 // During the short release, rival distance grows faster than its maximum
 // possible travel from rest. The centered actor cannot catch its own poke.
 if(Math.max(actor.cap.speed,rival.cap.speed)>=speed)return null;
 const segmentDistance=p=>{const t=Math.max(0,Math.min(length,(p.x-ball.x)*u.x+(p.y-ball.y)*u.y));
  return dist(p,{x:ball.x+u.x*t,y:ball.y+u.y*t});};
 const clearance=rows.filter(p=>p!==actor&&p!==rival).map(p=>{
  const margin=segmentDistance(p.from)-capacityDistance(p.cap,flight)-c.receiveRadius;
  // A secondary press witness must prove the complete ray. V75 widens
  // only first-contest eligibility, leaving repeat and default rules intact.
  if(margin<=0&&!boundary&&p.side!==actor.side&&
     ((repeatEscape&&p.d>c.model.tackleRadius&&p.d<=c.receiveRadius)||(expandedFirst&&observedSecondary(p)))){
    const witness=secondaryPressClearance(ball,u,speed,flight,p,c.model.tackleRadius,c.receiveRadius);
    if(witness)return witness;
  }
  if(margin<=0&&witnessedTeamContact&&!boundary&&angle===0&&p.side===actor.side&&
     p.d>c.model.tackleRadius&&p.d<=c.receiveRadius){
    const witness=secondaryPressClearance(ball,u,speed,flight,p,c.model.tackleRadius,c.receiveRadius);
    if(witness)return {...witness,basis:"nominal_teammate_release_reach_envelope"};
  }
  if(teamEnvelope&&margin<=0&&!boundary&&p.side===actor.side&&observedSecondary(p)){
    const witness=secondaryPressClearance(ball,u,speed,flight,p,c.model.tackleRadius,c.receiveRadius);
    if(witness)return {...witness,basis:"nominal_observed_teammate_reach_envelope"};
  }
  return {id:p.id,margin};
 });
 if(clearance.some(p=>p.margin<=0)){if(angle===0&&duration===.25)blockedDirect=true;return null;}
 // Players chase the moving ball toward its known endpoint in this
 // explicitly nominal short interval; no one is assigned possession.
 const chase=boundary?boundary.crossing:target;
 const positions=rows.map(p=>{const d=dist(p.from,chase),f=d?Math.min(1,capacityDistance(p.cap,flight)/d):0;
  return {id:p.id,x:p.from.x+(chase.x-p.from.x)*f,y:p.from.y+(chase.y-p.from.y)*f};});
 return {terminal:{control:"loose",playerId:null,seconds:start+flight},ballPosition:boundary?.crossing??target,...(boundary?{boundary}:{}),
  space:{pos:id=>positions.find(p=>p.id===id)??null},
  evidence:{basis:"nominal_contested_toe_poke_not_tracking",actorId:actor.id,rivalId:rival.id,startSeconds:start,
   endSeconds:start+flight,origin:ball,target,speed,clearance,positions,...(boundary?{boundary}:{}),
   ...(lineClearance?{lineClearance}:angle!==0?{directionChoice:{basis:"nominal_clear_angled_contest_release",angleDegrees:angle*180/Math.PI,
     radialSeparationSpeed:speed*Math.cos(angle),rivalSpeedCap:rival.cap.speed,directBlocked:blockedDirect}}:{}),randomDraws:0}};
 }
 const direct=attempt(0);
 // V50: after an immediate re-challenge following an exclusive receipt,
 // evaluate safe release directions and lengths against observed access.
 // The selected path still has to pass the independent recovery solver.
 if(repeatEscape){
   const optionsFor=grid=>grid.map(({duration,degrees})=>duration===.25&&degrees===0?
     direct:attempt(degrees*Math.PI/180,duration)).filter(p=>p&&!p.boundary);
   const evaluate=choices=>choices.map(p=>{
     const target=p.ballPosition;
     const access=rows.filter(q=>q.side==="against"||xi.some(x=>x.playerId===q.id&&x.matchFitKnown===true&&finite(x.matchScore))).map(q=>{
       const at=p.space.pos(q.id);
       return {id:q.id,side:q.side,time:Math.max(q.cap.reaction,capacityArrival(q.cap,Math.max(0,dist(at,target)-c.receiveRadius)))};
     });
     const own=Math.min(...access.filter(q=>q.side===actor.side).map(q=>q.time));
     const opp=Math.min(...access.filter(q=>q.side!==actor.side).map(q=>q.time));
     return {p,own,opp,lead:opp-own};
   }).filter(q=>finite(q.own)&&finite(q.opp)&&q.p.terminal.seconds+q.own<end&&q.lead>c.model.contestSeconds+1e-8);
   let choices=optionsFor(repeatPressGrid()),evaluated=evaluate(choices),candidateGridSize=35;
   if(!evaluated.length&&rows.some(p=>p!==actor&&p!==rival&&p.side!==actor.side&&
       p.d>c.model.tackleRadius&&p.d<=c.receiveRadius)){
     const refined=optionsFor(repeatPressGrid(true));
     choices=[...choices,...refined];
     evaluated=evaluate(refined);
     candidateGridSize=65;
   }
   evaluated.sort((a,b)=>b.lead-a.lead||a.p.terminal.seconds-b.p.terminal.seconds||
     a.p.ballPosition.x-b.p.ballPosition.x||a.p.ballPosition.y-b.p.ballPosition.y);
   if(evaluated.length){
     const {p,own,opp,lead}=evaluated[0];
     return {...p,evidence:{...p.evidence,repeatEscape:{basis:"nominal_repeated_press_access_choice",
       candidateGridSize,clearCandidates:choices.length,candidates:evaluated.length,ownArrival:own,opponentArrival:opp,lead,threshold:c.model.contestSeconds}}};
   }
 }
 // V82: compare physically clear releases before committing when
 // the ordinary first touch would leave both sides in near-equal reach.
 // The access estimate is a planning cue only; the next independent
 // race, not the estimate, determines whether anyone obtains control.
 if(c.contestSelectionPolicy==="bounded_first_release_choice_v1"&&!repeatEscape&&
   c.contestEscapePolicy==="observed_dual_contest_v1"){
   const progress=p=>(actor.side==="for"?1:-1)*(p.evidence.target.y-ball.y);
   const margin=p=>Math.min(...p.evidence.clearance.map(q=>q.margin));
   const ordinary=direct??(blockedDirect?[-Math.PI/4,Math.PI/4].map(angle=>attempt(angle,.25)).filter(Boolean)
     .sort((a,b)=>progress(b)-progress(a)||margin(b)-margin(a)||a.evidence.target.x-b.evidence.target.x)[0]:null);
   const assess=p=>{
     if(!p||p.boundary)return null;
     const access=rows.filter(q=>q.side==="against"||xi.some(x=>x.playerId===q.id&&x.matchFitKnown===true&&finite(x.matchScore))).map(q=>({
       side:q.side,time:capacityArrival(q.cap,Math.max(0,dist(p.space.pos(q.id),p.ballPosition)-c.receiveRadius))}));
     const own=Math.min(...access.filter(q=>q.side===actor.side).map(q=>q.time));
     const opp=Math.min(...access.filter(q=>q.side!==actor.side).map(q=>q.time));
     return finite(own)&&finite(opp)?{p,own,opp,lead:opp-own}:null;
   };
   const base=assess(ordinary);
   if(base&&Math.abs(base.lead)<=c.model.contestSeconds+1e-8){
     const grid=[...repeatPressGrid(),...repeatPressGrid(true)];
     const choices=grid.map(({duration,degrees})=>assess(attempt(degrees*Math.PI/180,duration)))
       .filter(q=>q&&q.lead>c.model.contestSeconds+1e-8&&q.p.terminal.seconds+q.own<end);
     choices.sort((a,b)=>b.lead-a.lead||a.p.terminal.seconds-b.p.terminal.seconds||
       a.p.ballPosition.x-b.p.ballPosition.x||a.p.ballPosition.y-b.p.ballPosition.y);
     if(choices.length){
       const best=choices[0];
       return {...best.p,evidence:{...best.p.evidence,firstReleaseChoice:{
         basis:"nominal_first_contest_release_access_comparison",candidateGridSize:grid.length,
         qualified:choices.length,ordinaryLead:base.lead,ownArrival:best.own,opponentArrival:best.opp,
         lead:best.lead,threshold:c.model.contestSeconds}}};
     }
   }
 }
 // V84: near a touchline the standard 1.5 m ray may end in the
 // narrow strip where the ball is neither a certified in-play endpoint
 // nor fully out. Try bounded alternative release angles/durations.
 // Never award a restart unless the existing whole-ball crossing and
 // all-player clearance witnesses both succeed.
 if(["bounded_touchline_release_v1","bounded_touchline_continuation_v1"].includes(c.touchlineContestPolicy)&&!direct&&
   Math.min(ball.x,c.width-ball.x)<=1&&
   ![-Math.PI/4,Math.PI/4].some(angle=>blockedDirect&&attempt(angle,.25))){
   const grid=[...repeatPressGrid(),...repeatPressGrid(true)];
   const choices=grid.map(({duration,degrees})=>attempt(degrees*Math.PI/180,duration))
     .filter(p=>p?.boundary?.basis==="whole_ball_touchline_clear_poke");
   choices.sort((a,b)=>a.terminal.seconds-b.terminal.seconds||
     Math.abs(a.evidence.directionChoice?.angleDegrees??0)-Math.abs(b.evidence.directionChoice?.angleDegrees??0)||
     a.ballPosition.y-b.ballPosition.y);
   if(choices.length){
     const best=choices[0];
     return {...best,evidence:{...best.evidence,touchlineRelease:{
       basis:"nominal_bounded_clear_touchline_release",candidateGridSize:grid.length,
       qualified:choices.length,distanceToLine:Math.min(ball.x,c.width-ball.x)}}};
   }
    // V85: if no certified throw-in exists, permit only a clear in-play
    // release with a measurable access advantage before the independent race.
    if(c.touchlineContestPolicy==="bounded_touchline_continuation_v1"){
      const options=grid.map(({duration,degrees})=>attempt(degrees*Math.PI/180,duration))
        .filter(p=>p&&!p.boundary).map(p=>{
          const access=rows.filter(q=>q.side==="against"||xi.some(x=>x.playerId===q.id&&x.matchFitKnown===true&&finite(x.matchScore))).map(q=>({
            side:q.side,time:capacityArrival(q.cap,Math.max(0,dist(p.space.pos(q.id),p.ballPosition)-c.receiveRadius))}));
          const own=Math.min(...access.filter(q=>q.side===actor.side).map(q=>q.time));
          const opp=Math.min(...access.filter(q=>q.side!==actor.side).map(q=>q.time));
          return {p,own,opp,lead:opp-own};
        }).filter(q=>finite(q.own)&&finite(q.opp)&&q.lead>c.model.contestSeconds+1e-8&&q.p.terminal.seconds+q.own<end);
      options.sort((a,b)=>b.lead-a.lead||a.p.terminal.seconds-b.p.terminal.seconds||
        a.p.ballPosition.x-b.p.ballPosition.x||a.p.ballPosition.y-b.p.ballPosition.y);
      if(options.length){
        const best=options[0];
        return {...best.p,evidence:{...best.p.evidence,touchlineContinuation:{
          basis:"nominal_clear_touchline_in_play_access_choice",candidateGridSize:grid.length,
          qualified:options.length,ownArrival:best.own,opponentArrival:best.opp,lead:best.lead,
          threshold:c.model.contestSeconds,distanceToLine:Math.min(ball.x,c.width-ball.x)}}};
      }
    }
 }
 // V91: a short straight touch may stop astride the goal line.
 // Only extend along the same ray, with a fresh swept clearance test.
 const lineDistance=away.y>0?c.length-ball.y:ball.y;
 if(!direct&&!blockedDirect&&c.passWindowPolicy==="bounded_replan_outlet_v1"&&
   Math.abs(lineDistance-speed*.25*Math.abs(away.y))<=.11){
   const extended=attempt(0,.35);
   if(extended?.boundary?.basis==="whole_ball_goal_line_clear_poke"){
     return {...extended,evidence:{...extended.evidence,goalLineRelease:{
       basis:"verified_straight_goal_line_extension",lineDistance,initialDuration:.25,maxDuration:.35}}};
   }
 }
 // V115: the corresponding short straight touch may finish in the
 // touchline strip. Extend only that ray, preserving the full crossing
 // and every actor's clearance witness (no wider reach).
 const touchlineDistance=away.x>0?c.width-ball.x:ball.x;
 if(!direct&&!blockedDirect&&c.shotSelectionPolicy==="prefer_clear_advance_v1"&&
   c.touchlineContestPolicy==="bounded_touchline_continuation_v1"&&
   Math.abs(touchlineDistance-speed*.25*Math.abs(away.x))<=.11){
   const extended=attempt(0,.35);
   if(extended?.boundary?.basis==="whole_ball_touchline_clear_poke")
     return {...extended,evidence:{...extended.evidence,touchlineRelease:{
       basis:"verified_straight_touchline_extension",distanceToLine:touchlineDistance,initialDuration:.25,maxDuration:.35}}};
 }
 // V94: after two successive touches against the same rival, try
 // pushing the ball ahead for a footrace. Keep the full swept check
 // and the original chain deadline. The next race decides possession.
 if(c.shotSelectionPolicy==="prefer_clear_advance_v1"&&stationary===false&&
   previous?.actorId===actor.id&&previous.rivalId===rival.id&&direct&&!direct.boundary){
   const push=attempt(0,1);
   if(push&&!push.boundary)return {...push,evidence:{...push.evidence,
     repeatedContestPush:{priorEndSeconds:previous.endSeconds,distance:speed}}};
 }
 // At a corner, the direct ray may cross both lines. Only accept
 // a rotated release with a single, independently witnessed crossing.
 if(!direct&&!blockedDirect&&c.shotSelectionPolicy==="prefer_clear_advance_v1"&&
    Math.min(ball.x,c.width-ball.x)<=.11&&Math.min(ball.y,c.length-ball.y)<=.11){
   for(const degrees of [15,-15,30,-30,45,-45]){
     const exit=attempt(degrees*Math.PI/180);
     if(exit?.boundary?.adjacentLineWitness)return {...exit,evidence:{...exit.evidence,cornerExit:true}};
   }
 }
 if(!direct&&!blockedDirect&&c.shotSelectionPolicy==="prefer_clear_advance_v1"&&
    Math.abs(ball.x-c.width/2)<3.66&&(actor.side==="for"?ball.y:c.length-ball.y)<=.11){
   for(const sign of [1,-1]){
     const angle=Math.atan2(actor.side==="for"?.02:-.02,sign)-Math.atan2(away.y,away.x);
     const release=attempt(angle,1,true);
     if(release&&!release.boundary)return release;
   }
 }
 if(!direct&&!blockedDirect&&c.shotSelectionPolicy==="prefer_clear_advance_v1"&&Math.min(ball.y,c.length-ball.y)<=.11){
   for(const angle of [Math.PI/4,-Math.PI/4]){
     const inward=attempt(angle);
     if(inward&&!inward.boundary)return {...inward,evidence:{...inward.evidence,inwardRelease:true}};
   }
 }
 if(!direct&&!blockedDirect&&c.shotSelectionPolicy==="prefer_clear_advance_v1"&&
   Math.min(ball.y,c.length-ball.y)<=.5&&secondaryCandidates.length===1){
   const clear=resolveOpposedClearance(c,rows,actor,[rival,secondaryCandidates[0]],ball,start,end);
   if(clear)return clear;
 }
 if(direct||!blockedDirect)return direct??receptionGapBoundary();
 // Only a blocked direct ray triggers alternatives. Both rays move
 // away from the tackler; compare clear routes by progress, clearance,
 // then coordinates. Unknown/blocked rays remain unmodeled.
 const options=[-Math.PI/4,Math.PI/4].map(angle=>attempt(angle,.25)).filter(Boolean);
 const progress=p=>(actor.side==="for"?1:-1)*(p.evidence.target.y-ball.y);
 const margin=p=>Math.min(...p.evidence.clearance.map(q=>q.margin));
 options.sort((a,b)=>progress(b)-progress(a)||margin(b)-margin(a)||a.evidence.target.x-b.evidence.target.x);
 if(options.length)return options[0];
 // A nearby teammate may be clear by the time their reaction permits
 // reception. Prove the complete time-dependent reach envelope before
 // allowing a release; the independent race still decides control.
 if(c.shotSelectionPolicy==="prefer_clear_advance_v1"&&rows.some(p=>p!==actor&&p.side===actor.side&&observedSecondary(p))){
   teamEnvelope=true;
   const clear=[...repeatPressGrid(),...repeatPressGrid(true)].map(({duration,degrees})=>attempt(degrees*Math.PI/180,duration))
     .filter(p=>p&&!p.boundary&&p.evidence.clearance.some(q=>q.basis==="nominal_observed_teammate_reach_envelope"));
   teamEnvelope=false;
   clear.sort((a,b)=>progress(b)-progress(a)||margin(b)-margin(a)||a.evidence.target.x-b.evidence.target.x);
   if(clear.length)return {...clear[0],evidence:{...clear[0].evidence,observedTeammateRelease:true}};
 }
 if(!firstContest)return null;
 // V74: the second presser is already observable at the first contest.
 // Reuse the time-dependent clearance witness, not fictitious earlier
 // recoveries. All other players retain their existing physical envelope.
 expandedFirst=true;
 const grid=[...repeatPressGrid(),...repeatPressGrid(true)];
 const candidates=grid.map(({duration,degrees})=>attempt(degrees*Math.PI/180,duration))
   .filter(p=>p&&!p.boundary&&p.evidence.clearance.some(q=>q.basis==="nominal_secondary_press_reach_envelope"))
   .map(p=>{
     const target=p.ballPosition;
     const access=rows.filter(q=>q.side==="against"||xi.some(x=>x.playerId===q.id&&x.matchFitKnown===true&&finite(x.matchScore))).map(q=>{
       const at=p.space.pos(q.id);
       return {side:q.side,time:Math.max(q.cap.reaction,capacityArrival(q.cap,Math.max(0,dist(at,target)-c.receiveRadius)))};
     });
     const own=Math.min(...access.filter(q=>q.side===actor.side).map(q=>q.time));
     const opp=Math.min(...access.filter(q=>q.side!==actor.side).map(q=>q.time));
     return {p,own,opp,lead:Math.abs(opp-own)};
   }).filter(q=>finite(q.own)&&finite(q.opp)&&q.p.terminal.seconds+Math.min(q.own,q.opp)<end&&q.lead>c.model.contestSeconds+1e-8);
 candidates.sort((a,b)=>b.lead-a.lead||a.p.terminal.seconds-b.p.terminal.seconds||
   a.p.ballPosition.x-b.p.ballPosition.x||a.p.ballPosition.y-b.p.ballPosition.y);
 const best=candidates[0];
 if(!best)return receptionGapBoundary();
 return {...best.p,evidence:{...best.p.evidence,firstContestEscape:{
   basis:"nominal_observed_secondary_press_access_choice",candidateGridSize:grid.length,
   candidates:candidates.length,secondaryIds:secondaryCandidates.map(q=>q.id),
   ...(reachAware?{reachAware:true,secondaryReach:secondaryCandidates.map(q=>({id:q.id,distance:q.d,
     receptionRadius:c.receiveRadius,maximumTravel:capacityDistance(q.cap,.55)}))}:{}),
   ownArrival:best.own,opponentArrival:best.opp,lead:best.lead,threshold:c.model.contestSeconds}}};
}

 // V49: after an independently witnessed poke, inspect the attained
 // stationary-ball positions rather than awarding the predicted winner.
 // A unique actor already inside the standard reception radius may
 // settle for 20 ms only if all other actors lack even speed-cap access
 // to that radius throughout the interval. This is the existing
 // controlled-foot proxy, not a measured first-touch technique.
export function resolveExclusivePokeReceipt(c,xi,race,end){
 if(c.fullMatchPolicy!=="audited_half_prefix_v1"||!validContestContinuation(c)||
   race?.result!=="contested_recovery"||!race.contestId||race.terminal?.control!=="loose"||!race.space)return null;
 const ball=race.ballPosition,start=race.terminal.seconds,settle=.02;
 if(!finite(start)||!finite(end)||!finite(ball?.x)||!finite(ball?.y)||
   ball.x<=.11||ball.x>=c.width-.11||ball.y<=.11||ball.y>=c.length-.11||start+settle>=end)return null;
 const rows=c.players.map(p=>{
  const from=race.space.pos(p.id,start),cap=localCapacity(c,p.id);
  return from&&cap&&finite(from.x)&&finite(from.y)?{id:p.id,side:p.side,from:{x:from.x,y:from.y},cap,d:dist(from,ball)}:null;
 });
 if(rows.some(p=>!p))return null;
 const reached=rows.filter(p=>p.d<=c.receiveRadius+1e-8);
 if(reached.length!==1)return null;
 const winner=reached[0];
 if(winner.side==="for"&&!xi.some(x=>x.playerId===winner.id&&x.matchFitKnown===true&&finite(x.matchScore)))return null;
 const clearance=rows.filter(p=>p!==winner).map(p=>({id:p.id,distance:p.d,speedCap:p.cap.speed,
  margin:p.d-p.cap.speed*settle-c.receiveRadius}));
 if(clearance.some(p=>p.margin<=1e-8))return null;
 // Hold the attained positions during this nominal reception interval.
 // The existing receipt radius is the controlled-foot abstraction.
 const positions=rows.map(p=>({id:p.id,...p.from}));
 const seconds=start+settle;
 return {terminal:{control:winner.side,playerId:winner.id,seconds},
  space:{pos:id=>positions.find(p=>p.id===id)??null},
  evidence:{basis:"nominal_exclusive_poke_receipt",startSeconds:start,endSeconds:seconds,
   winnerId:winner.id,winnerSide:winner.side,ballPosition:{...ball},settleSeconds:settle,
   receiveRadius:c.receiveRadius,receiverDistance:winner.d,clearance,positions,randomDraws:0}};
}
