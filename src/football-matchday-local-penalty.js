import {localCapacity,capacityArrival} from "./football-matchday-local-capacity.js";
import {validFoulPolicy} from "./football-matchday-local-foul.js";
// V34: law-14 nominal ground penalty. No run-up biomechanics or encroachment
// offense. A single existing shot ledger owns the outcome; the provisional
// quality is a game prior, not a calibrated penalty conversion rate.
const finite=Number.isFinite,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const inside=(c,p)=>finite(p?.x)&&finite(p?.y)&&p.x>=0&&p.x<=c.width&&p.y>=0&&p.y<=c.length;
export function validPenaltyPolicy(c){
 return c?.penaltyPolicy==="law14_ground_penalty_v1"&&validFoulPolicy(c)&&
 finite(c.model?.shotSpeed)&&c.model.shotSpeed>=10&&c.model.shotSpeed<=40;
}
export function prepareLocalPenalty(c,xi,space,state,foul,end){
 if(!validPenaltyPolicy(c)||state?.control!=="unknown"||foul?.kind!=="penalty_awarded"||
 state.seconds!==foul.seconds||!inside(c,foul.point)||!["for","against"].includes(foul.awardedSide)||
 foul.offenderSide===foul.awardedSide)return null;
 const side=foul.awardedSide,other=side==="for"?"against":"for",dir=side==="for"?1:-1,
 goalY=side==="for"?c.length:0,ball={x:c.width/2,y:goalY-dir*11};
 if(Math.abs(foul.point.x-ball.x)>20.16||Math.abs(foul.point.y-goalY)>16.5)return null;
 const kicker=c.players.find(p=>p.id===foul.victimId&&p.side===side&&!p.isKeeper);
 const keepers=c.players.filter(p=>p.side===other&&p.isKeeper);
 if(!kicker||keepers.length!==1||side==="for"&&!xi.some(p=>p.playerId===kicker.id&&p.matchFitKnown===true&&finite(p.matchScore)))return null;
 const keeper=keepers[0],start=state.seconds;
 const assignments=c.players.map(p=>{
  const from=space.pos(p.id,start);
  if(!inside(c,from))return null;
  let target={x:from.x,y:from.y};
  if(p===kicker)target=ball;
  else if(p===keeper)target={x:ball.x,y:goalY};
  else if(dir*(target.y-ball.y)>=0||dist(target,ball)<9.15||
    Math.abs(target.x-ball.x)<=20.16&&Math.abs(target.y-goalY)<=16.5){
    // Retreat behind the mark, outside the penalty area and arc.
    target={x:target.x,y:ball.y-dir*9.3};
  }
  if(!inside(c,target))return null;
  return {id:p.id,side:p.side,from:{x:from.x,y:from.y},target:{x:target.x,y:target.y},
   readySeconds:start+capacityArrival(localCapacity(c,p.id),dist(from,target))};
 });
 if(assignments.some(p=>!p))return null;
 const others=assignments.filter(p=>p.id!==kicker.id&&p.id!==keeper.id);
 if(others.some(p=>dir*(p.target.y-ball.y)>=0||dist(p.target,ball)<9.15||
   Math.abs(p.target.x-ball.x)<=20.16&&Math.abs(p.target.y-goalY)<=16.5))return null;
 const readySeconds=Math.max(...assignments.map(p=>p.readySeconds))+3;
 const releaseSeconds=readySeconds+.5,target={x:ball.x-2.8,y:goalY};
 const flight=dist(ball,target)/c.model.shotSpeed,arrivalSeconds=releaseSeconds+flight;
 if(arrivalSeconds>=end)return null;
 // Other players start behind the mark; prove they cannot reach the ray
 // before arrival, even at maximum speed. Their positions are held for
 // the short flight in this nominal slice; the keeper reacts to release.
 const clearance=others.map(p=>({id:p.id,margin:dir*(ball.y-p.target.y)-localCapacity(c,p.id).speed*flight-c.contactRadius}));
 if(clearance.some(p=>p.margin<=0))return null;
 const geometry={basis:"nominal_law14_penalty_setup",award:foul,side,kickerId:kicker.id,keeperId:keeper.id,
  ball,readySeconds,releaseSeconds,assignments,clearance,randomDraws:0};
 return {terminal:{control:side,playerId:kicker.id,seconds:readySeconds},geometry,
  space:{pos:id=>assignments.find(p=>p.id===id)?.target??null,traceBall:()=>null},
  shot:{basis:"nominal_law14_ground_penalty_not_calibrated",side,shooterId:kicker.id,keeperId:keeper.id,
   decisionSeconds:readySeconds,releaseSeconds,arrivalSeconds,origin:ball,target,quality:.75,
   penaltyAward:foul}};
}
