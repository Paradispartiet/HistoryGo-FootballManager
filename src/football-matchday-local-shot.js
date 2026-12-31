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
export function chooseLocalShot(space,config,state,end,distanceWeighted=false){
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
 const baseQuality=round(clamp(.04+.36*Math.min(1,angle/.8)+.13*(1-releaseDistance/m.shotRange)
   +.09*open.length/options.length-(nearest<2?.11:nearest<4?.05:0),.03,.65));
 // Optional uncalibrated distance prior. Preserve the same set of
 // geometrically legal shots and lower the execution prior for longer
 // rays. The normal decision can prefer a clear advance instead.
 const weight=distanceWeighted?1/(1+(releaseDistance/14)**2):1;
 const quality=distanceWeighted?round(clamp(baseQuality*weight,.03,.65)):baseQuality;
 return {basis:"simulated_ground_shot_geometry_not_calibrated",side,shooterId:state.playerId,
   ...(distanceWeighted?{distancePrior:{baseQuality,weight,basis:"provisional_distance_weighted_shot"}}:{}),
   keeperId:keepers[0].id,decisionSeconds:now,releaseSeconds:release,arrivalSeconds:arrival,
   origin:releasePoint,target,goalDistance:releaseDistance,angleRadians:angle,
   openRays:open.length,totalRays:options.length,options,nearestDefenderDistance:finite(nearest)?nearest:null,quality};
}
export function resolveLocalShot(space,config,candidate,{rng=Math.random,planId,eventId,period,shotHorizon}={}){
 if(!candidate||!planId)return null;
 const {side,shooterId,keeperId,releaseSeconds,arrivalSeconds,origin,target,quality}=candidate;
 // Trace the intended ground-shot ray. A detected block/save is an
 // explicit contact on this ray. If clear, a single provisional execution
 // draw distinguishes reaching the intended target from a miss; the
 // missed trajectory is not modeled. Never fabricate a save on a clear ray.
 const dynamic=config.keeperPolicy==="reactive_ground_keeper_v1";
 const outfieldHit=space.traceBall(side,origin,target,releaseSeconds,arrivalSeconds,dynamic?[keeperId]:[]);
 const reaction=dynamic?resolveKeeperReaction(space,config,candidate):null;
 // If outfield contact is simultaneous or earlier it owns the outcome.
 const keeperWins=reaction&&(!outfieldHit||reaction.seconds<outfieldHit.seconds-1e-8);
 let hit=keeperWins?{seconds:reaction.seconds,unitIds:[keeperId]}:outfieldHit;
 let keeperResponse=keeperWins?reaction:null,actual=candidate,exit=null;
 let outcome,randomDraws=0;
 if(hit){
   outcome=hit.unitIds.length===1&&hit.unitIds[0]===keeperId?"saved":"blocked";
 }else{
   const roll=rng();if(!finite(roll)||roll<0||roll>=1)return null;
   randomDraws=1;outcome=roll<quality?"goal":"missed";
   // V37: conditional nominal wide miss, only for the audited full-match
   // route. The same execution draw chooses the miss; no additional RNG.
   // Trace the actual ray again: a defender/keeper can intercept even a
   // misplaced shot. Entire ball must clear the line before a restart.
   if(outcome==="missed"&&config.fullMatchPolicy==="audited_half_prefix_v1"&&finite(shotHorizon)){
     const goalY=side==="for"?config.length:0,dir=side==="for"?1:-1;
     const depth=dir*(goalY-origin.y),wideX=config.width/2+(target.x<config.width/2?-5.5:5.5);
     if(depth>0){
       const beyond=.110001,wide={x:wideX+(wideX-origin.x)*beyond/depth,y:goalY+dir*beyond};
       const travel=distance(origin,wide)/config.model.shotSpeed,arrival=releaseSeconds+travel;
       if(wide.x>.11&&wide.x<config.width-.11&&arrival<shotHorizon){
         actual={...candidate,target:wide,arrivalSeconds:arrival,intendedTarget:target,execution:"nominal_wide_miss_ray"};
         const field=space.traceBall(side,origin,wide,releaseSeconds,arrival,dynamic?[keeperId]:[]);
         const reaction2=dynamic?resolveKeeperReaction(space,config,actual):null;
         const keeperFirst=reaction2&&(!field||reaction2.seconds<field.seconds-1e-8);
         hit=keeperFirst?{seconds:reaction2.seconds,unitIds:[keeperId]}:field;
         keeperResponse=keeperFirst?reaction2:null;
         if(hit)outcome=hit.unitIds.length===1&&hit.unitIds[0]===keeperId?"saved":"blocked";
         else exit={basis:"whole_ball_goal_line_clear_shot",lastTouch:{id:shooterId,side},
           defendingSide:side==="for"?"against":"for",crossing:{x:wideX,y:goalY},outside:wide,
           ballRadius:.11,seconds:arrival,centerSeconds:releaseSeconds+travel*depth/(depth+beyond)};
       }
     }
   }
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
     geometry:{...actual,firstContact:hit,...(keeperResponse?{keeperResponse}:{}),...(exit?{exit}:{})},eventCount:1,randomDraws},
   resolvedSeconds:hit?.seconds??actual.arrivalSeconds};
}


// V9: the keeper observes the RELEASE, not a future target before the
// shooter acts. A bounded ground-shot model with delayed movement, reach
// and legal handling area. Earliest reach is solved along the moving ray.
export function resolveKeeperReaction(space,config,candidate){
 const m=config.model;
 if(config.keeperPolicy!=="reactive_ground_keeper_v1"||
   !finite(m.keeperReactionSeconds)||m.keeperReactionSeconds<.05||m.keeperReactionSeconds>1||
   !finite(m.keeperMoveSpeed)||m.keeperMoveSpeed<1||m.keeperMoveSpeed>10||
   !finite(m.keeperCatchSpeed)||m.keeperCatchSpeed<10||m.keeperCatchSpeed>35)return null;
 const {keeperId,side,origin,target,releaseSeconds,arrivalSeconds}=candidate;
 const start=space.pos(keeperId,releaseSeconds),duration=arrivalSeconds-releaseSeconds;
 if(!start||duration<=0)return null;
 const v={x:(target.x-origin.x)/duration,y:(target.y-origin.y)/duration};
 const ball=t=>({x:origin.x+v.x*t,y:origin.y+v.y*t});
 const goalY=side==="for"?config.length:0;
 const legal=p=>Math.abs(p.y-goalY)<=16.5&&Math.abs(p.x-config.width/2)<=20.16;
 // Limit the search to the portion of the ray inside the penalty area.
 let lo=0,hi=duration;
 for(const [p,w,min,max] of [[origin.x,v.x,config.width/2-20.16,config.width/2+20.16],
   [origin.y,v.y,Math.max(0,goalY-16.5),Math.min(config.length,goalY+16.5)]]){
   if(Math.abs(w)<1e-12){if(p<min||p>max)return null;continue;}
   const a=(min-p)/w,b=(max-p)/w;
   lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
 }
 if(hi<lo||!legal(start))return null;
 const cuts=[lo,...(m.keeperReactionSeconds>lo&&m.keeperReactionSeconds<hi?[m.keeperReactionSeconds]:[]),hi];
 let reach=null;
 for(let i=1;i<cuts.length;i++){
   const a=cuts[i-1],b=cuts[i],p=ball(a),dx=p.x-start.x,dy=p.y-start.y;
   const radius=m.keeperReach+m.keeperMoveSpeed*Math.max(0,a-m.keeperReactionSeconds);
   const dr=a>=m.keeperReactionSeconds?m.keeperMoveSpeed:0;
   const A=v.x*v.x+v.y*v.y-dr*dr,B=2*(dx*v.x+dy*v.y-radius*dr),C=dx*dx+dy*dy-radius*radius;
   if(C<=1e-9){reach=a;break;}
   let roots=[];
   if(Math.abs(A)<1e-10){if(B<0)roots=[-C/B];}
   else{const D=B*B-4*A*C;if(D>=0)roots=[(-B-Math.sqrt(D))/(2*A),(-B+Math.sqrt(D))/(2*A)];}
   const u=roots.sort((x,y)=>x-y).find(x=>x>=0&&x<=b-a+1e-9);
   if(u!==undefined){reach=Math.min(b,a+u);break;}
 }
 if(reach===null||reach>=duration-1e-8)return null;
 const point=ball(reach),d=distance(start,point),travel=Math.min(d,m.keeperMoveSpeed*Math.max(0,reach-m.keeperReactionSeconds));
 const keeperPosition=d===0?start:{x:start.x+(point.x-start.x)*travel/d,y:start.y+(point.y-start.y)*travel/d};
 if(!legal(point)||!legal(keeperPosition))return null;
 const seconds=releaseSeconds+reach;
 const contested=config.players.some(p=>p.side===side&&distance(space.pos(p.id,seconds),point)<=m.contestRadius);
 const held=m.shotSpeed<=m.keeperCatchSpeed&&!contested;
 return {basis:"simulated_delayed_ground_keeper_reach_not_tracking",keeperId,seconds,point,keeperPosition,
   start,travel,flightSeconds:reach,reactionSeconds:m.keeperReactionSeconds,contested,
   technique:held?"held":"parried",control:held?"controlled":"loose"};
}
