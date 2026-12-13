// Fotballboka V7: one explicit ground-shot decision from shared geometry.
// Model priors, not empirical xG, player ratings or reconstructed tracking.
// No shot if the goalkeeper is absent, ball control is absent, or the
// actual observed goal opening is too narrow. Both sides use the same rules.
const finite=Number.isFinite;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const round=v=>Math.round(v*100)/100;
function lineDistance(p,a,b){
 const dx=b.x-a.x,dy=b.y-a.y,den=dx*dx+dy*dy;
 const u=den===0?0:clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/den,0,1);
 return distance(p,{x:a.x+u*dx,y:a.y+u*dy});
}
export function chooseLocalShot(space,config,state,end){
 if(config?.shotPolicy!=="ground_shot_v1"||!["for","against"].includes(state?.control))return null;
 const m=config.model,side=state.control,other=side==="for"?"against":"for";
 if(!finite(m.shotSpeed)||m.shotSpeed<10||m.shotSpeed>40||
   !finite(m.shotRange)||m.shotRange<8||m.shotRange>25||
   !finite(m.keeperReach)||m.keeperReach<.3||m.keeperReach>2)return null;
 const keepers=config.players.filter(p=>p.side===other&&p.isKeeper===true);
 if(keepers.length!==1)return null;
 const carrier=config.players.find(p=>p.id===state.playerId&&p.side===side);
 if(!carrier||carrier.isKeeper===true)return null;
 const now=state.seconds,release=now+.5,origin=space.pos(state.playerId,now);
 if(!origin||release>=end)return null;
 const center={x:config.width/2,y:side==="for"?config.length:0};
 const keeper=space.pos(keepers[0].id,now);
 const goalDistance=distance(origin,center),depth=Math.abs(center.y-origin.y);
 if(!keeper||depth<=0||goalDistance>m.shotRange||Math.abs(keeper.y-center.y)>16)return null;
 const left={x:center.x-3.66,y:center.y},right={x:center.x+3.66,y:center.y};
 const a={x:left.x-origin.x,y:left.y-origin.y},b={x:right.x-origin.x,y:right.y-origin.y};
 const angle=Math.atan2(Math.abs(a.x*b.y-a.y*b.x),a.x*b.x+a.y*b.y);
 if(angle<.12)return null;
 // Seven ground-shot sample rays across the goal mouth. At decision time
 // use current positions only; future defending movement is not a cue.
 const defenders=config.players.filter(p=>p.side===other&&!p.isKeeper);
 const targets=Array.from({length:7},(_,i)=>({x:center.x-3.1+i*6.2/6,y:center.y}));
 const options=targets.map(target=>{
   const blocked=defenders.some(p=>lineDistance(space.pos(p.id,now),origin,target)<=config.contactRadius);
   const keeperGap=lineDistance(keeper,origin,target);
   return {target,blocked,keeperGap,open:!blocked&&keeperGap>m.keeperReach};
 });
 const open=options.filter(o=>o.open).sort((a,b)=>b.keeperGap-a.keeperGap||
   Math.abs(a.target.x-center.x)-Math.abs(b.target.x-center.x)||a.target.x-b.target.x);
 if(!open.length)return null;
 const pressure=space.pressure(state.playerId,now,end)??end;
 if(release>=pressure)return null;
 const releasePoint=space.pos(state.playerId,release);
 const target=open[0].target,flight=distance(releasePoint,target)/m.shotSpeed,arrival=release+flight;
 if(arrival>end)return null;
 // Pre-outcome quality: provisional monotonic model, not calibrated xG.
 // The shot must have been chosen from a real observed opening first.
 const releaseDistance=distance(releasePoint,center);
 const nearest=defenders.length?Math.min(...defenders.map(p=>distance(space.pos(p.id,release),releasePoint))):Infinity;
 const quality=round(clamp(.04+.36*Math.min(1,angle/.8)+.13*(1-releaseDistance/m.shotRange)
   +.09*open.length/options.length-(nearest<2?.11:nearest<4?.05:0),.03,.65));
 return {basis:"simulated_ground_shot_geometry_not_calibrated",side,shooterId:state.playerId,
   keeperId:keepers[0].id,decisionSeconds:now,releaseSeconds:release,arrivalSeconds:arrival,
   origin:releasePoint,target,goalDistance:releaseDistance,angleRadians:angle,
   openRays:open.length,totalRays:options.length,options,nearestDefenderDistance:finite(nearest)?nearest:null,quality};
}
export function resolveLocalShot(space,config,candidate,{rng=Math.random,planId,eventId,period}={}){
 if(!candidate||!planId)return null;
 const {side,shooterId,keeperId,releaseSeconds,arrivalSeconds,origin,target,quality}=candidate;
 // Trace the intended ground-shot ray. A detected block/save is an
 // explicit contact on this ray. If clear, a single provisional execution
 // draw distinguishes reaching the intended target from a miss; the
 // missed trajectory is not modeled. Never fabricate a save on a clear ray.
 const hit=space.traceBall(side,origin,target,releaseSeconds,arrivalSeconds);
 let outcome,randomDraws=0;
 if(hit){
   outcome=hit.unitIds.length===1&&hit.unitIds[0]===keeperId?"saved":"blocked";
 }else{
   const roll=rng();if(!finite(roll)||roll<0||roll>=1)return null;
   randomDraws=1;outcome=roll<quality?"goal":"missed";
 }
 const duelShot={side,quality,scored:outcome==="goal",outcome,
   shooterPlayerId:side==="for"?shooterId:null};
 const cause=outcome==="blocked"?"Forsvareren blokkerer avslutningen.":outcome==="saved"?
   "Keeper redder avslutningen.":outcome==="goal"?"Avslutningen går i mål.":"Avslutningen går utenfor.";
 return {version:6,situation:"finishing_duel",planId,route:"local_ground_shot",status:outcome,side,
   probability:quality,xgDeltaFor:side==="for"?quality:0,xgDeltaAgainst:side==="against"?quality:0,
   cause,steps:[{order:1,action:"Vurder ballkontroll, synlig målrom og press",result:"completed"},
     {order:2,action:"Velg avslutning mot åpent målrom",result:"shot"},{order:3,action:cause,result:outcome}],
   evidence:{basis:"simulated_local_shot_game_prior_not_observed",eventId,period,side,duelShot,
     geometry:{...candidate,firstContact:hit},eventCount:1,randomDraws},
   resolvedSeconds:hit?.seconds??arrivalSeconds};
}
