import {localCapacity,capacityArrival} from "./football-matchday-local-capacity.js";
// V26: actual loss -> bounded collective response. Shared player geometry;
// no separate transition xG or possession roll. Nominal model parameters.
const finite=Number.isFinite;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function validTransitionPolicy(config){
 const m=config?.transition;
 return config?.transitionPolicy==="loss_reaction_v1"&&config.organizationPolicy==="complementary_targets_v1"&&m&&
  finite(m.windowSeconds)&&m.windowSeconds>=1&&m.windowSeconds<=5&&
  finite(m.pressSeconds)&&m.pressSeconds>=.3&&m.pressSeconds<=1.5&&m.pressSeconds<=m.windowSeconds&&
  finite(m.supportSeconds)&&m.supportSeconds>=m.pressSeconds&&m.supportSeconds<=m.windowSeconds&&
  finite(m.fallDepth)&&m.fallDepth>=4&&m.fallDepth<=12;
}
export function chooseLossResponse(config,current,carrier,xi,clock,loss){
 if(!validTransitionPolicy(config)||!loss||loss.winner!==carrier.side||
   !finite(loss.seconds)||clock<loss.seconds)return null;
 const m=config.transition,dir=carrier.side==="for"?1:-1,ball=carrier.at,remaining=m.windowSeconds-(clock-loss.seconds);
 if(remaining<=0)return null;
 const defenders=current.filter(p=>p.side!==carrier.side&&!p.isKeeper&&
   (p.side==="against"||xi.some(x=>x.playerId===p.id&&x.matchFitKnown===true&&finite(x.matchScore))));
 const speed=carrier.side==="for"?config.model.defenderSpeed:config.model.ownSpeed;
 const reaction=config.model.reactionSeconds;
 const reach=(p,q,r)=>{const c=localCapacity(config,p.id),d=Math.max(0,dist(p.at,q)-r);return c?capacityArrival(c,d):reaction+d/speed;};
 const pressers=defenders.filter(p=>p.defendDuty==="press").map(p=>({id:p.id,seconds:reach(p,ball,config.contactRadius)}))
   .sort((a,b)=>a.seconds-b.seconds||a.id.localeCompare(b.id));
 const first=pressers[0],pressureReady=first&&first.seconds<=Math.min(remaining,m.pressSeconds);
 const coverPoint={x:ball.x,y:clamp(ball.y+dir*config.organization.coverDepth,0,config.length)};
 const cover=defenders.filter(p=>p.id!==first?.id&&dir*(p.at.y-ball.y)>=0)
   .map(p=>({id:p.id,seconds:reach(p,coverPoint,config.organization.spacing/2)}))
   .sort((a,b)=>a.seconds-b.seconds||a.id.localeCompare(b.id))[0];
 const coverReady=cover&&cover.seconds<=Math.min(remaining,m.supportSeconds)&&dir*(coverPoint.y-ball.y)>=config.organization.spacing;
 const choice=pressureReady&&coverReady?"counterpress":pressureReady?"delay":"fall";
 return {basis:"simulated_confirmed_loss_reaction_not_tracking",choice,lossSeconds:loss.seconds,
   decisionSeconds:clock,winner:carrier.side,loser:carrier.side==="for"?"against":"for",
   remainingSeconds:remaining,pressId:choice==="fall"?null:first.id,coverId:coverReady?cover.id:null,
   pressureArrivalSeconds:first?.seconds??null,coverArrivalSeconds:cover?.seconds??null,coverPoint};
}
