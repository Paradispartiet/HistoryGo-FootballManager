import {witnessFullShapeOnside} from "./football-matchday-local-offside.js";
import {validFatiguePolicy,initialFatigue,fatigueStep,fatigueMeters,fatigueSnapshot,applyFatigue} from "./football-matchday-local-fatigue.js";
import {validPenaltyPolicy,prepareLocalPenalty} from "./football-matchday-local-penalty.js";
import {validFoulPolicy,resolveHoldingRestart} from "./football-matchday-local-foul.js";
import {validThrowPolicy,witnessTouchline,resolveShortThrow,validGoalLinePolicy,witnessGoalLine,resolveGoalLineRestart} from "./football-matchday-local-throw.js";
import {validContestContinuation,resolveContestedAccess,resolveContestPoke,resolveExclusivePokeReceipt,hasRepeatPressRecovery,repeatedPressSupport,recentDirectPokeReceipt,witnessedPressureReceipt,witnessedTeammateRecovery} from "./football-matchday-local-contest.js";
import {validGoalRestart,resolveGoalKickoff} from "./football-matchday-local-restart.js";
import {continuityLimits,continuityKey,continuousShotKey,continuousShotRoll,sealCheckpoint,readCheckpoint} from "./football-matchday-local-continuity.js";
import {validateLocalCapacity,localCapacity,capacityArrival,capacityDistance,capacityLinearDistance,capacityKnots,capacityPath} from "./football-matchday-local-capacity.js";
import {validTransitionPolicy,chooseLossResponse} from "./football-matchday-local-transition.js";
import {validLocalDuel,resolveLocalDefensiveDuel} from "./football-matchday-local-duel.js";
import {chooseLocalCarry,chooseClosingProtection,chooseClosingReceiptProtection,choosePressureEscapeCarry,executeLocalCarry} from "./football-matchday-local-carry.js";
import {allocateLocalOrganization} from "./football-matchday-local-organization.js";
import {chooseLocalShot,resolveLocalShot} from "./football-matchday-local-shot.js";
// Local, explicitly simulated movement in metres and seconds. One shared
// trajectory set per episode; no historical player coordinates or measured
// speeds. All paths are piecewise linear. No randomness or xG here.
const finite=Number.isFinite, positive=v=>finite(v)&&v>0;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const mix=(a,b,u)=>({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u});
const label=v=>typeof v==="string"&&v.length>0;
export function createLocalSpace(g,xi,start,end){
  if(g?.basis!=="authored_local_trajectories"||g.evidence!=="supported"||
    !finite(start)||!finite(end)||start<0||end<=start||
    !finite(g.width)||g.width<45||g.width>90||!finite(g.length)||g.length<90||g.length>120||
    !positive(g.contactRadius)||g.contactRadius>2||!positive(g.receiveRadius)||g.receiveRadius>2||
    !Array.isArray(g.players)||g.players.length<3||g.players.length>22)return null;
  const inside=p=>finite(p?.x)&&finite(p?.y)&&p.x>=0&&p.x<=g.width&&p.y>=0&&p.y<=g.length;
  const ids=new Set(), ownIds=new Set(xi.map(p=>p.playerId));
  for(const p of g.players){
    if(!label(p?.id)||ids.has(p.id)||!["for","against"].includes(p.side)||
      (p.side==="for"?!ownIds.has(p.id):ownIds.has(p.id))||
      !Array.isArray(p.path)||p.path.length<2||p.path.length>48||
      p.path[0].seconds!==start||p.path.at(-1).seconds!==end||
      p.path.some((k,i)=>!inside(k)||!finite(k.seconds)||(i>0&&
        (k.seconds<=p.path[i-1].seconds||distance(k,p.path[i-1])/(k.seconds-p.path[i-1].seconds)>13))))return null;
    ids.add(p.id);
  }
  const opponents=g.players.filter(p=>p.side==="against");
  if(!opponents.length||!g.players.some(p=>p.side==="for"))return null;
  const pos=(id,t)=>{
    const p=g.players.find(p=>p.id===id);
    if(!p||!finite(t)||t<start||t>end)return null;
    const i=p.path.findIndex(k=>k.seconds>=t);
    if(i===0)return {x:p.path[0].x,y:p.path[0].y};
    const a=p.path[i-1],b=p.path[i];
    return mix(a,b,(t-a.seconds)/(b.seconds-a.seconds));
  };
  // First contact of two linearly moving points with a radius. Solve the
  // quadratic on each interval, not frame sampling (which can miss a fast
  // ball crossing a defender between frames).
  function contact(id,from,to,ballAt,radius){
    const p=g.players.find(p=>p.id===id);
    if(!p||to<from)return null;
    const cuts=[from,...p.path.map(k=>k.seconds).filter(t=>t>from&&t<to),to];
    for(let i=1;i<cuts.length;i++){
      const a=cuts[i-1],b=cuts[i],d0=pos(id,a),d1=pos(id,b),b0=ballAt(a),b1=ballAt(b);
      const x=d0.x-b0.x,y=d0.y-b0.y,dx=d1.x-b1.x-x,dy=d1.y-b1.y-y;
      const C=x*x+y*y-radius*radius;
      if(C<=0)return a;
      const A=dx*dx+dy*dy,B=2*(x*dx+y*dy),D=B*B-4*A*C;
      if(A===0||D<0)continue;
      const u=(-B-Math.sqrt(D))/(2*A);
      if(u>=0&&u<=1)return a+(b-a)*u;
    }
    return null;
  }
  const firstContact=(from,to,ballAt,side="for",excluded=[],radius=g.contactRadius)=>{
    const defenders=side==="for"?opponents:g.players.filter(p=>p.side==="for");
    const hits=defenders.filter(p=>!excluded.includes(p.id)).map(p=>({id:p.id,seconds:contact(p.id,from,to,ballAt,radius)}))
      .filter(h=>h.seconds!==null).sort((a,b)=>a.seconds-b.seconds||a.id.localeCompare(b.id));
    if(!hits.length)return null;
    return {seconds:hits[0].seconds,unitIds:hits.filter(h=>Math.abs(h.seconds-hits[0].seconds)<1e-8).map(h=>h.id)};
  };
  // At observation time only the present snapshot is available. Future
  // motion is not silently disclosed to the ball carrier.
  function observe(carrierId,target,t,radius=g.contactRadius,ballOrigin=null){
    const side=g.players.find(p=>p.id===carrierId)?.side;
    if(!side)return null;
    const foot=pos(carrierId,t),a=ballOrigin??foot;
    if(!foot||!inside(a)||distance(foot,a)>g.receiveRadius+1e-8||!inside(target))return null;
    const dx=target.x-a.x,dy=target.y-a.y,len=dx*dx+dy*dy;
    if(len===0)return null;
    const blocked=g.players.filter(p=>p.side!==side).some(p=>{
      const d=pos(p.id,t),u=Math.max(0,Math.min(1,((d.x-a.x)*dx+(d.y-a.y)*dy)/len));
      return distance(d,mix(a,target,u))<=radius;
    });
    return blocked?"covered":"open";
  }
  function evaluatePass(carrierId,receiverId,target,release,arrival,radius=g.contactRadius,ballOrigin=null){
    const foot=pos(carrierId,release),a=ballOrigin??foot,receiver=pos(receiverId,arrival);
    if(!foot||!inside(a)||distance(foot,a)>g.receiveRadius+1e-8||!receiver||!inside(target)||arrival<=release||distance(a,target)/(arrival-release)>40||
      distance(a,target)===0)return null;
    const ballAt=t=>mix(a,target,(t-release)/(arrival-release));
    const side=g.players.find(p=>p.id===carrierId)?.side;
    if(!side||g.players.find(p=>p.id===receiverId)?.side!==side)return null;
    const hit=firstContact(release,arrival,ballAt,side,[],radius);
    return {basis:"simulated_swept_local_trajectories_not_tracking",start:a,target:{x:target.x,y:target.y},
      receiverAtArrival:receiver,receiverDistance:distance(receiver,target),receiverReady:distance(receiver,target)<=g.receiveRadius,
      firstContact:hit,contactPoint:hit?ballAt(hit.seconds):null,releaseSeconds:release,arrivalSeconds:arrival};
  }
  // Carrier movement may have multiple knots. Split at those knots too.
  function pressure(carrierId,from,to){
    const p=g.players.find(p=>p.id===carrierId);
    if(!p||from<start||to>end||to<from)return null;
    const cuts=[from,...p.path.map(k=>k.seconds).filter(t=>t>from&&t<to),to];
    for(let i=1;i<cuts.length;i++){
      const hit=firstContact(cuts[i-1],cuts[i],t=>pos(carrierId,t),p.side);
      if(hit)return hit.seconds;
    }
    return null;
  }
  const traceBall=(side,a,b,from,to,excluded=[],radius=g.contactRadius)=>firstContact(from,to,t=>mix(a,b,(t-from)/(to-from)),side,excluded,radius);
  return {pos,observe,evaluatePass,pressure,traceBall};
}

// V4: limited autonomous movement policy. The initial snapshot and common
// model constants are authored, not historical tracking or player ratings.
// Replan only when actual ball control changes; all participants react to
// the same observed carrier, never to a candidate future pass.
// V70: repeated, spatially static reciprocal passes are an observable
// trigger for a screen defender to close the ball, not a forced turnover.
export function reciprocalPressureCue(actions,state){
  if(!Array.isArray(actions)||!["for","against"].includes(state?.control))return null;
  const tail=actions.slice(-4);
  if(tail.length!==4)return null;
  const first=tail[0],last=tail[3],a=first.before?.playerId,b=first.after?.playerId;
  if(!a||!b||a===b||last.after?.playerId!==state.playerId||
    last.after?.seconds!==state.seconds)return null;
  const points=new Map();
  for(let i=0;i<tail.length;i++){
    const q=tail[i],from=q.before,to=q.after,p=q.ballPosition;
    if(q.kind!=="pass"||q.result!=="received"||from?.control!==state.control||to?.control!==state.control||
      from.playerId!==(i%2?b:a)||to.playerId!==(i%2?a:b)||
      !finite(from.seconds)||!finite(to.seconds)||to.seconds<=from.seconds||
      (i&&tail[i-1].after.seconds!==from.seconds)||!finite(p?.x)||!finite(p?.y))return null;
    if(points.has(to.playerId)&&distance(points.get(to.playerId),p)>.5)return null;
    if(!points.has(to.playerId))points.set(to.playerId,p);
  }
  if(state.seconds-first.before.seconds<3)return null;
  return {carrierId:state.playerId,side:state.control,passes:4,
    sinceSeconds:first.before.seconds,untilSeconds:state.seconds,players:[a,b].sort()};
}

// Fotballboka v2_collective_trigger: use only a completed, observed
// same-team pass. No inferred body orientation, weak touch or future pass.
// Distances are explicit nominal scenario thresholds, not empirical rates.
export function collectivePressCue(config,actions,state){
  if(config?.fullMatchPolicy!=="audited_half_prefix_v1"||!Array.isArray(actions)||
    !["for","against"].includes(state?.control)||!finite(state.seconds)||
    !finite(config.width)||config.width<=12||!finite(config.length)||config.length<=0||
    !finite(config.receiveRadius)||config.receiveRadius<=0)return null;
  const a=actions.at(-1),g=a?.geometry,from=a?.before,to=a?.after;
  const inside=p=>finite(p?.x)&&finite(p?.y)&&p.x>=0&&p.x<=config.width&&p.y>=0&&p.y<=config.length;
  if(a?.kind!=="pass"||a.result!=="received"||from?.control!==state.control||to?.control!==state.control||
    to.playerId!==state.playerId||from.playerId===to.playerId||to.seconds!==state.seconds||
    !finite(from.seconds)||from.seconds>=to.seconds||g?.basis!=="simulated_swept_local_trajectories_not_tracking"||
    !finite(g.releaseSeconds)||g.releaseSeconds<from.seconds||g.releaseSeconds>=to.seconds||g.arrivalSeconds!==to.seconds||
    g.receiverReady!==true||g.firstContact!==null||!inside(g.start)||!inside(g.target)||!inside(a.ballPosition)||
    !inside(g.receiverAtArrival)||distance(g.receiverAtArrival,g.target)>config.receiveRadius+1e-8||
    distance(a.ballPosition,g.target)>1e-8||!Array.isArray(config.players)||
    ![from.playerId,to.playerId].every(id=>config.players.some(p=>p.id===id&&p.side===state.control)))return null;
  const dir=state.control==="for"?1:-1;
  const backwards=-dir*(g.target.y-g.start.y),edge=p=>Math.min(p.x,config.width-p.x);
  const wide=edge(g.target)<=6&&edge(g.start)-edge(g.target)>=3&&Math.abs(g.target.x-g.start.x)>=4;
  const signals=[...(backwards>=3?["backward_receipt"]:[]),...(wide?["touchline_receipt"]:[])];
  if(!signals.length)return null;
  return {basis:"observed_completed_pass_press_signal_not_turnover",sourceDetailId:"v2_collective_trigger",
    side:state.control,carrierId:to.playerId,passerId:from.playerId,seconds:state.seconds,
    start:{...g.start},receipt:{...g.target},signals};
}

export function createReactiveLocalSpace(config,xi,start,end,carrierId,previous=null,loss=null,adaptation=null){
  const m=config?.model,players=config?.players,twoSided=config?.twoSided===true,
    coordinated=config?.organizationPolicy==="complementary_targets_v1";
  if(config?.basis!=="authored_local_initial_state"||config.evidence!=="supported"||
    !m||!finite(m.ownSpeed)||m.ownSpeed<=0||m.ownSpeed>13||
    !finite(m.defenderSpeed)||m.defenderSpeed<=0||m.defenderSpeed>13||
    !finite(m.reactionSeconds)||m.reactionSeconds<0||m.reactionSeconds>3||
    !finite(m.ballSpeed)||m.ballSpeed<5||m.ballSpeed>40||
    !Array.isArray(players)||players.length<3||players.length>22||
    players.some(p=>!p||!(twoSided?
      (coordinated?["support","depth","width","hold","rest"]:["support","depth","width","hold"]).includes(p.attackDuty)&&["screen","press"].includes(p.defendDuty):
      (p.side==="for"?["support","depth","width","hold"].includes(p.duty):["screen","press"].includes(p.duty)))))return null;
  const inside=p=>finite(p?.x)&&finite(p?.y)&&p.x>=0&&p.x<=config.width&&p.y>=0&&p.y<=config.length;
  if(players.some(p=>!inside(p)))return null;
  const position=p=>{const q=previous?previous.pos(p.id,start):p;return q?{x:q.x,y:q.y}:null;};
  const current=players.map(p=>({...p,at:position(p)}));
  if(current.some(p=>!p.at))return null;
  const carrier=current.find(p=>p.id===carrierId&&(twoSided||p.side==="for"));
  if(!carrier)return null;
  const ball=carrier.at,side=carrier.side,direction=side==="for"?1:-1;
  const duty=p=>twoSided?(p.side===side?p.attackDuty:p.defendDuty):p.duty;
  const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
  const bound=p=>({x:clamp(p.x,0,config.width),y:clamp(p.y,0,config.length)});
  const sign=p=>p.x<config.width/2?-1:1;
  const pressers=current.filter(p=>p.side!==side&&duty(p)==="press"&&!(config.shotPolicy==="ground_shot_v1"&&p.isKeeper===true))
    .sort((a,b)=>distance(a.at,ball)-distance(b.at,ball)||a.id.localeCompare(b.id));
  const transition=chooseLossResponse(config,current,carrier,xi,start,loss);
  const ordinaryPresser=transition?transition.pressId:pressers[0]?.id;
  const recycle=config.fullMatchPolicy==="audited_half_prefix_v1"&&config.recyclePressurePolicy==="static_reciprocal_press_v1"&&
    adaptation?.recyclePressure?.carrierId===carrierId&&adaptation.recyclePressure.side===side&&
    adaptation.recyclePressure.untilSeconds===start&&adaptation.recyclePressure.passes===4?adaptation.recyclePressure:null;
  const recyclePresser=!ordinaryPresser&&recycle?current.filter(p=>p.side!==side&&!p.isKeeper&&duty(p)==="screen"&&
    localCapacity(config,p.id)).sort((a,b)=>distance(a.at,ball)-distance(b.at,ball)||a.id.localeCompare(b.id))[0]?.id:null;
  const presser=ordinaryPresser??recyclePresser;
  // One local presser, other defenders screen; supporting runners choose
  // width/depth relative to the current ball and retain their side.
  // A completed receipt is only a cue at its actual endpoint. Replanning
  // later or from another carrier cannot reuse it.
  if(adaptation?.pressTriggerRequired===true){
    const cue=adaptation.collectivePressCue;
    if(!cue||cue.basis!=="observed_completed_pass_press_signal_not_turnover"||cue.carrierId!==carrierId||
      cue.side!==side||cue.seconds!==start||cue.sourceDetailId!=="v2_collective_trigger"||
      !inside(cue.receipt)||!inside(cue.start)||!Array.isArray(cue.signals)||!cue.signals.length||
      !cue.signals.every(x=>["backward_receipt","touchline_receipt"].includes(x))||
      !current.some(p=>p.id===cue.passerId&&p.id!==carrierId&&p.side===side)||
      distance(cue.receipt,ball)>config.receiveRadius+1e-8)
      adaptation={...adaptation,collectivePressCue:null};
  }
  const organization=coordinated?allocateLocalOrganization(config,current,carrierId,presser,transition,adaptation):null;
  if(coordinated&&!organization)return null;
  const targets=organization?.targets??current.map(p=>{
    let target=p.at;
    if(p.id===carrierId)target=p.at;
    else if(p.side===side){
      if(duty(p)==="support")target={x:ball.x+sign(p)*8,y:ball.y-direction*6};
      else if(duty(p)==="depth")target={x:p.x,y:direction===1?Math.max(p.at.y,ball.y+12):Math.min(p.at.y,ball.y-12)};
      else if(duty(p)==="width")target={x:sign(p)<0?5:config.width-5,y:ball.y+direction*4};
    }else if(config.shotPolicy==="ground_shot_v1"&&p.isKeeper===true)target=p.at;
    else if(p.id===presser)target=ball;
    else target={x:p.x+clamp((ball.x-config.width/2)*.45,-9,9),
      y:p.y+clamp((ball.y-p.y)*.18,-5,5)};
    return {id:p.id,side:p.side,duty:duty(p),from:p.at,target:bound(target)};
  });
  // V78: select a bounded support run using only the present geometry.
  let supportRun=null;
  if(coordinated&&["bounded_support_run_v1","bounded_hold_outlet_v1","bounded_full_shape_outlet_v1","bounded_replan_outlet_v1"].includes(config.passWindowPolicy)&&adaptation?.openPassWindow===true){
    const clear=q=>current.filter(p=>p.side!==side).every(p=>{
      const dx=q.x-ball.x,dy=q.y-ball.y,len=dx*dx+dy*dy;
      if(!len)return false;
      const u=clamp(((p.at.x-ball.x)*dx+(p.at.y-ball.y)*dy)/len,0,1);
      return distance(p.at,mix(ball,q,u))>config.contactRadius;
    });
    const candidates=[],holdOutlet=["bounded_hold_outlet_v1","bounded_full_shape_outlet_v1","bounded_replan_outlet_v1"].includes(config.passWindowPolicy);
    for(const p of current.filter(p=>p.side===side&&p.id!==carrierId&&!p.isKeeper&&
      (["support","width","depth"].includes(p.attackDuty)||(holdOutlet&&p.attackDuty==="hold")))){
      const cap=localCapacity(config,p.id);
      if(!cap)continue;
      for(const r of (holdOutlet?[4,8,12]:[4,8]))for(let i=0;i<12;i++){
        const target=bound({x:p.at.x+r*Math.cos(i*Math.PI/6),y:p.at.y+r*Math.sin(i*Math.PI/6)});
        const d=distance(p.at,target),arrival=capacityArrival(cap,d);
        if(d<2||!finite(arrival)||arrival>(holdOutlet?5:3)||!clear(target)||
          (holdOutlet&&p.attackDuty==="hold"&&direction*(ball.y-target.y)<1.5)||
          (direction*(target.y-config.length/2)>0&&direction*(target.y-ball.y)>0)||
          targets.some(q=>q.side===side&&q.id!==p.id&&distance(q.target,target)<organization.spacing-1e-8))continue;
        candidates.push({id:p.id,from:p.at,target,arrival,d,...(holdOutlet?{duty:p.attackDuty}:{})});
      }
    }
    candidates.sort((a,b)=>a.arrival-b.arrival||a.d-b.d||a.id.localeCompare(b.id)||a.target.x-b.target.x||a.target.y-b.target.y);
    if(candidates.length){
      supportRun=candidates[0];
      const runner=targets.find(p=>p.id===supportRun.id);
      runner.target=supportRun.target;runner.slot=holdOutlet&&supportRun.duty==="hold"?"hold_support_outlet":"alternate_pass_outlet";
    }
  }
  const trajectories=targets.map(p=>{
    const capacity=localCapacity(config,p.id);
    if(capacity)return {id:p.id,side:p.side,path:capacityPath(p.from,p.target,start,end,capacity)};
    const speed=p.side==="for"?m.ownSpeed:m.defenderSpeed;
    const react=Math.min(end,start+m.reactionSeconds),d=distance(p.from,p.target);
    const arrival=react+d/speed,stop=Math.min(end,arrival);
    const path=[{seconds:start,...p.from}];
    if(react>start)path.push({seconds:react,...p.from});
    if(stop>react)path.push({seconds:stop,...mix(p.from,p.target,Math.min(1,(stop-react)*speed/d))});
    if(path.at(-1).seconds<end)path.push({seconds:end,x:path.at(-1).x,y:path.at(-1).y});
    return {id:p.id,side:p.side,path};
  });
  const space=createLocalSpace({...config,basis:"authored_local_trajectories",players:trajectories},xi,start,end);
  if(!space)return null;
  return {...space,targets,presser:organization?.presserId??presser??null,model:{...m},
    side,...(supportRun?{supportRun}:{}),...(recyclePresser?{recyclePressure:{...recycle,presserId:recyclePresser}}:{}),...(config.capacityPolicy?{capacityBasis:"declared_effective_task_capacity_not_tracking"}:{}),...(transition?{transition}:{}),...(organization?{organization:{basis:organization.basis,carrierId:organization.carrierId,
      presserId:organization.presserId,coverId:organization.coverId,spacing:organization.spacing,
      unallocated:organization.unallocated,...(organization.relocated?{relocated:organization.relocated}:{}),...(organization.pressSupport?{pressSupport:organization.pressSupport}:{}),...(organization.boxScreen?{boxScreen:organization.boxScreen}:{}),...(organization.defenceTriangle?{defenceTriangle:organization.defenceTriangle}:{}),...(organization.compactPair?{compactPair:organization.compactPair}:{}),...(organization.pressReadiness?{pressReadiness:organization.pressReadiness}:{})}}:{}),basis:"simulated_reactive_local_movement_not_tracking"};
}

// Generate a choice from actual active teammates, not a scripted receiver.
// Limit this pilot to passes where offside can be excluded from the local
// geometry alone (own half or not beyond the ball at release). No claim
// about the unseen second-last opponent in incomplete local snapshots.
export function chooseReactivePassWindow(space,config,xi,state,end,quick=false,ballOrigin=null,allowFullShape=false,returnTo=null){
  const at=state.seconds,decision=at+(quick?.05:.25),release=at+(quick?.10:.5);
  if(release>=end)return null;
  const foot=space.pos(state.playerId,release),carrier=ballOrigin??foot;
  if(!foot||distance(foot,carrier)>config.receiveRadius+1e-8)return null;
  const candidates=[],side=state.control,direction=side==="for"?1:-1;
  if(side!=="for"&&!(config.twoSided===true&&side==="against"))return null;
  for(const p of config.players.filter(p=>p.side===side&&p.id!==state.playerId)){
    const player=xi.find(x=>x.playerId===p.id);
    if(side==="for"&&(!player||player.matchFitKnown!==true||!finite(player.matchScore)))continue;
    const r=space.pos(p.id,release);
    if(!r)continue;
    const beyondKnown=direction*(r.y-config.length/2)>0&&direction*(r.y-carrier.y)>0;
    const onsideWitness=beyondKnown&&allowFullShape===true&&["bounded_full_shape_outlet_v1","bounded_replan_outlet_v1"].includes(config.passWindowPolicy)&&!quick&&!ballOrigin?
      witnessFullShapeOnside(space,config,state,p.id,release,carrier):null;
    if(beyondKnown&&!onsideWitness)continue;
    // Lead the receiver along the already selected movement intention.
    // Repeated fixed-point refinement is bounded; receipt is independently
    // checked against the actual trajectory, never assumed.
    let flight=distance(carrier,r)/space.model.ballSpeed,target=r;
    for(let i=0;i<5;i++){
      if(release+flight>=end)break;
      target=space.pos(p.id,release+flight);
      flight=distance(carrier,target)/space.model.ballSpeed;
    }
    if(!finite(flight)||flight<.1||release+flight>end)continue;
    const observed=space.observe(state.playerId,target,at,quick?config.model.tackleRadius:undefined,ballOrigin);
    if(observed!=="open")continue;
    candidates.push({receiverId:p.id,target,releaseSeconds:release,flightSeconds:flight,
      offside:"clear",...(onsideWitness?{onsideWitness}:{}),defenderContact:"unknown",progress:direction*(target.y-carrier.y),dist:distance(carrier,target)});
  }
  // Prefer a third player only among already observed, legal windows.
  if(returnTo && candidates.some(p=>p.receiverId!==returnTo)){
    const index=candidates.findIndex(p=>p.receiverId===returnTo);
    if(index>=0)candidates.splice(index,1);
  }
  const forward=candidates.filter(p=>p.progress>1).sort((a,b)=>quick?a.dist-b.dist||a.receiverId.localeCompare(b.receiverId):b.progress-a.progress||a.dist-b.dist||a.receiverId.localeCompare(b.receiverId))[0];
  const support=candidates.filter(p=>p.receiverId!==forward?.receiverId&&p.progress<=1)
    .sort((a,b)=>a.dist-b.dist||a.receiverId.localeCompare(b.receiverId))[0];
  // A single known option is sufficient. No manufactured second receiver.
  if(!forward&&!support)return null;
  const events=[["forward",forward],["support",support]].filter(([,p])=>p).map(([lane,p])=>({
    kind:"scan",actorId:state.playerId,recipientId:state.playerId,lane,state:"open",seconds:at}));
  return {kind:"pass",control:side,carrierId:state.playerId,atSeconds:at,decisionSeconds:decision,
    orientation:"forward",forward:forward??null,support:support??null,information:{version:1,events}};
}


// V116: a retained shield proves access to the actual ball point, not a
// completed pass. The caller has exhausted ordinary exits. The existing
// quick release uses the tackle radius and the usual swept pass solver.
export function chooseShieldedQuickWindow(space,config,xi,state,end,latest){
  if(config?.shotSelectionPolicy!=="prefer_clear_advance_v1"||
    config.fullMatchPolicy!=="audited_half_prefix_v1"||!validLocalDuel(config)||
    !["for","against"].includes(state?.control)||!finite(state.seconds)||
    latest?.kind!=="defensive_duel"||latest.result!=="shielded_retained"||
    latest.after?.control!==state.control||latest.after?.playerId!==state.playerId||
    latest.after?.seconds!==state.seconds||
    latest.geometry?.basis!=="simulated_pressure_shield_ball_access_not_tracking"||
    latest.geometry.ballContact!==null||latest.geometry.plannedEndSeconds!==state.seconds||
    !finite(latest.geometry.point?.x)||!finite(latest.geometry.point?.y))return null;
  const origin=space.pos(state.playerId,state.seconds),release=state.seconds+.10;
  if(!origin||distance(latest.geometry.point,origin)>1e-8||release>=end||
    space.traceBall(state.control,origin,origin,state.seconds,release,[],config.model.tackleRadius))return null;
  return chooseReactivePassWindow(space,config,xi,state,end,true,origin);
}


// V5: both sides share the same contact solver and direction-aware pass
// choice. Contact alone never awards possession. This deliberately simple
// ground-ball control rule is a declared simulation convention, not a
// measured individual first-touch attribute.
export function resolveReactiveExchange(config,xi,initial,end,context={}){
  const m=config?.model;
  if(config?.twoSided!==true||!m||!finite(m.controlBallSpeed)||m.controlBallSpeed<5||m.controlBallSpeed>25||
    !finite(m.contestRadius)||m.contestRadius<=0||m.contestRadius>3||
    !["for","against"].includes(initial?.control)||
    (config.duelPolicy!==undefined&&!validLocalDuel(config))||
    (config.transitionPolicy!==undefined&&!validTransitionPolicy(config))||
    (config.capacityPolicy!==undefined&&!validateLocalCapacity(config))||
    (config.restartPolicy!==undefined&&!validGoalRestart(config))||
    (config.contestPolicy!==undefined&&!validContestContinuation(config))||
    (config.throwPolicy!==undefined&&!validThrowPolicy(config))||
    (config.goalLinePolicy!==undefined&&!validGoalLinePolicy(config))||
    (config.foulPolicy!==undefined&&!validFoulPolicy(config))||
    (config.penaltyPolicy!==undefined&&!validPenaltyPolicy(config))||
    (config.shotSelectionPolicy!==undefined&&(config.shotSelectionPolicy!=="prefer_clear_advance_v1"||
      config.passWindowPolicy!=="bounded_replan_outlet_v1"||config.carryPolicy!=="controlled_ground_carry_v1"||
      config.shotPolicy!=="ground_shot_v1"))||
    (config.fatiguePolicy!==undefined&&!validFatiguePolicy(config))||
    (config.contestEscapePolicy!==undefined&&(!["observed_secondary_press_v1","reachable_secondary_press_v1","stationary_contest_approach_v1","bounded_contest_chain_v1","observed_dual_contest_v1"].includes(config.contestEscapePolicy)||
      config.fullMatchPolicy!=="audited_half_prefix_v1"||!validContestContinuation(config)))||
    (config.cornerRestartPolicy!==undefined&&(config.cornerRestartPolicy!=="bounded_corner_retreat_v1"||
      config.fullMatchPolicy!=="audited_half_prefix_v1"||!validGoalLinePolicy(config)))||
    (config.escapeCarryPolicy!==undefined&&(config.escapeCarryPolicy!=="lateral_retreat_v1"||
      config.fullMatchPolicy!=="audited_half_prefix_v1"||config.carryPolicy!=="controlled_ground_carry_v1"))||
    (config.touchlineContestPolicy!==undefined&&(!["bounded_touchline_release_v1","bounded_touchline_continuation_v1"].includes(config.touchlineContestPolicy)||config.contestSelectionPolicy!=="bounded_first_release_choice_v1"||config.fullMatchPolicy!=="audited_half_prefix_v1"||!validContestContinuation(config)))||
    (config.contestSelectionPolicy!==undefined&&(config.contestSelectionPolicy!=="bounded_first_release_choice_v1"||config.contestEscapePolicy!=="observed_dual_contest_v1"||config.fullMatchPolicy!=="audited_half_prefix_v1"||!validContestContinuation(config)))||
    (config.keeperRecoveryPolicy!==undefined&&(config.keeperRecoveryPolicy!=="bounded_goalward_recovery_v1"||config.keeperOutletPolicy!=="bounded_keeper_ground_outlet_v1"||config.fullMatchPolicy!=="audited_half_prefix_v1"||config.organizationPolicy!=="complementary_targets_v1"))||
    (config.keeperOutletPolicy!==undefined&&(config.keeperOutletPolicy!=="bounded_keeper_ground_outlet_v1"||config.fullMatchPolicy!=="audited_half_prefix_v1"||config.carryPolicy!=="controlled_ground_carry_v1"||!config.capacityPolicy))||
    (config.passWindowPolicy!==undefined&&(!["bounded_support_run_v1","bounded_hold_outlet_v1","bounded_full_shape_outlet_v1","bounded_replan_outlet_v1"].includes(config.passWindowPolicy)||config.fullMatchPolicy!=="audited_half_prefix_v1"||config.organizationPolicy!=="complementary_targets_v1"||!config.capacityPolicy))||
    (config.recyclePressurePolicy!==undefined&&(config.recyclePressurePolicy!=="static_reciprocal_press_v1"||
      config.fullMatchPolicy!=="audited_half_prefix_v1"||config.organizationPolicy!=="complementary_targets_v1"))||
    (config.fullMatchPolicy!==undefined&&(config.fullMatchPolicy!=="audited_half_prefix_v1"||!validFatiguePolicy(config))))return null;
  const resumable=config.continuationPolicy==="resumable_live_play_v1";
  const key=resumable?continuityKey(config,xi,initial,end,context):null;
  if((resumable&&!key)||(!resumable&&context.checkpoint))return null;
  const drawKey=resumable?continuousShotKey(config,xi,initial,end,context):null;
  if(resumable&&!drawKey)return null;
  const limits=continuityLimits(config);
  const budget=resumable?(context.actionBudget??12):12;
  if(!Number.isInteger(budget)||budget<1||budget>120)return null;
  const saved=context.checkpoint?readCheckpoint(key,context.checkpoint,config,initial,end):null;
  if(context.checkpoint&&!saved)return null;
  const baseConfig=config;
  let fatigue=saved?.fatigue??initialFatigue(config);
  // V64: never silently turn off workload when a half-time seed is invalid.
  if(config.fatiguePolicy!==undefined&&!fatigue)return null;
  if(fatigue)config=applyFatigue(baseConfig,fatigue);
  let state=saved?.state??{...initial};
  const previousSnapshot=saved?{pos:id=>{const p=saved.positions.find(p=>p.id===id);return p?{x:p.x,y:p.y}:null;}}:null;
  let loss=saved?.loss??null,lastControlledSide=saved?.lastControlledSide??initial.control;
  const actions=saved?.actions??[],shots=saved?.shots??[];
  // Derive short-term memory solely from completed actions; checkpoint
  // replay needs no extra random state or hidden tactical knowledge.
  function repeatedPressure(){
    if(config.fullMatchPolicy!=="audited_half_prefix_v1")return null;
    const support=repeatedPressSupport(actions,state);
    const recycle=config.recyclePressurePolicy==="static_reciprocal_press_v1"?reciprocalPressureCue(actions,state):null;
    const keeperShapeRecovery=context.keeperShapeRecovery===true&&config.keeperRecoveryPolicy==="bounded_goalward_recovery_v1";
    const boxScreenRecovery=keeperShapeRecovery&&context.boxScreenRecovery===true;
    const defenceTriangle=keeperShapeRecovery&&context.defenceTriangle===true;
    const pressTriggerRequired=defenceTriangle&&context.collectivePressTriggers===true;
    const cue=pressTriggerRequired?collectivePressCue(config,actions,state):null;
    return keeperShapeRecovery?{...support,...(recycle?{recyclePressure:recycle}:{}),keeperShapeRecovery,...(boxScreenRecovery?{boxScreenRecovery}:{}),...(defenceTriangle?{defenceTriangle}:{}),...(pressTriggerRequired?{pressTriggerRequired,collectivePressCue:cue,...(context.pressShapeAudit===true?{pressShapeAudit:true}:{}),...(context.pressShapeAudit===true&&actions.at(-1)?.kind==="pass"&&actions.at(-1)?.result==="received"&&actions.at(-1)?.after?.seconds===state.seconds&&actions.at(-1)?.after?.playerId===state.playerId&&actions.at(-1)?.geometry?.receiverReady===true&&actions.at(-1)?.geometry?.firstContact===null?{preCuePreparationAudit:true}:{})}:{})}:recycle?{...support,recyclePressure:recycle}:support;
  }
  let space=createReactiveLocalSpace(config,xi,state.seconds,end,state.playerId,previousSnapshot,loss,repeatedPressure());
  if(!space)return null;
  const multi=config.shotLedgerPolicy==="ordered_local_shots_v1";
  let stop="action_limit",finish=saved?.finish??null,steps=saved?.steps??0;
  const transitions=saved?.transitions??[];
  let loadPositions=fatigue?fatigueSnapshot(config,space,state.seconds):null;
  function pushAction(action,nextSpace){
    if(fatigue){
      const dt=action.after.seconds-action.before.seconds;
      const positions=fatigueSnapshot(config,nextSpace,action.after.seconds);
      action.fatigueMeters=fatigueMeters(config,loadPositions,positions,dt);
      fatigue=fatigueStep(fatigue,action.fatigueMeters,dt);
      loadPositions=positions;
    }
    actions.push(action);
  }
  function replan(){
    if(fatigue)config=applyFatigue(baseConfig,fatigue);
    if(["for","against"].includes(state.control)&&state.control!==lastControlledSide){
      loss={seconds:state.seconds,winner:state.control};lastControlledSide=state.control;
    }
    const next=createReactiveLocalSpace(config,xi,state.seconds,end,state.playerId,space,loss,repeatedPressure());
    if(next?.transition)transitions.push(next.transition);
    return next;
  }
  function processShot(shot){
      const ordinal=shots.length+1;
      if(ordinal>limits.shots){stop="local_shot_limit";return false;}
      const resolved=resolveLocalShot(space,config,shot,{...context,shotHorizon:end,
        ...(multi?{rng:()=>resumable?continuousShotRoll(drawKey,ordinal,context.mixedShotRolls===true):(context.rng??Math.random)(ordinal)}:{})});
      if(!resolved){stop="invalid_shot";return false;}
      finish=resolved;
      if(multi)shots.push({...finish,localShotOrdinal:ordinal});
      const before={...state};
      const response=finish.evidence.geometry.keeperResponse;
      const defending=before.control==="for"?"against":"for";
      const block=multi&&finish.status==="blocked"&&finish.evidence.geometry.firstContact;
      state=response?{control:response.control==="controlled"?defending:"loose",
        playerId:response.control==="controlled"?response.keeperId:null,seconds:finish.resolvedSeconds}:
        {control:block?"loose":"unknown",playerId:null,seconds:finish.resolvedSeconds};
      pushAction({kind:"finish",before,after:{...state},result:finish.status,geometry:finish.evidence.geometry,
        ...(multi?{localShotOrdinal:ordinal}:{}),
        movement:{basis:space.basis,side:space.side,presser:space.presser,targets:space.targets,...(space.organization?{organization:space.organization}:{}),...(space.transition?{transition:space.transition}:{}),...(space.recyclePressure?{recyclePressure:space.recyclePressure}:{})}},response?{pos:(id,t)=>id===response.keeperId?response.keeperPosition:space.pos(id,t)}:space);
      if(!response&&!block){
        if(finish.status==="goal"&&validGoalRestart(config)){
          const restarted=resolveGoalKickoff(config,space,state,finish,end);
          if(!restarted){stop="goal_restart_unavailable";return false;}
          const beforeKick={...state};
          state=restarted.terminal;space=restarted.space;
          pushAction({kind:"restart",before:beforeKick,after:{...state},result:"kickoff_received",
            sourceShotOrdinal:ordinal,geometry:restarted.geometry},space);
          loss=null;lastControlledSide=state.control;
          const next=replan();
          if(!next){stop="invalid_reactive_state";return false;}
          space=next;return true;
        }
        if(finish.status==="missed"&&finish.evidence.geometry.exit){
          const boundary=finish.evidence.geometry.exit;
          const race={result:"out_of_play",terminal:{...state,control:"loose"},boundary,space};
          const restarted=resolveGoalLineRestart(config,xi,race,end);
          if(!restarted&&config.shotSelectionPolicy==="prefer_clear_advance_v1"&&state.seconds<end){
            // Only record the portion of a legal setup before the whistle.
            // Require a verified future release, never infer a reception.
            const plan=resolveGoalLineRestart(config,xi,race,Infinity);
            if(plan?.kind==="goal_kick"&&plan.geometry.releaseSeconds>end){
              const dead={...state},dt=end-state.seconds;
              const positions=plan.geometry.assignments.map(({id,from,target})=>{
                const d=distance(from,target),f=d?Math.min(1,capacityDistance(localCapacity(config,id),dt)/d):0;
                return {id,x:from.x+(target.x-from.x)*f,y:from.y+(target.y-from.y)*f};
              });
              state={...dead,seconds:end};
              pushAction({kind:"goal_kick_setup",before:dead,after:{...state},result:"period_end",
                sourceShotOrdinal:ordinal,geometry:{boundary,positions,plannedReleaseSeconds:plan.geometry.releaseSeconds,
                  assignments:plan.geometry.assignments,randomDraws:0}}, {pos:id=>positions.find(p=>p.id===id)});
              stop="episode_end";return false;
            }
          }
          if(!restarted){stop="goal_kick_awarded";return false;}
          const dead={...state};state=restarted.terminal;space=restarted.space;
          pushAction({kind:"goal_kick",before:dead,after:{...state},result:"kick_received",
            sourceShotOrdinal:ordinal,geometry:restarted.geometry},space);
          loss=null;lastControlledSide=state.control;
          const next=replan();
          if(!next){stop="invalid_reactive_state";return false;}
          space=next;return true;
        }
        stop="shot";return false;
      }
      // Override only the keeper at the actual contact instant; all
      // other actors retain the positions reached on the same clock.
      const prior=space,contactSeconds=state.seconds;
      if(response)space={pos:(id,t)=>id===response.keeperId&&t===contactSeconds?
        response.keeperPosition:prior.pos(id,t)};
      const actual=finish.evidence.geometry;
      const u=(contactSeconds-actual.releaseSeconds)/(actual.arrivalSeconds-actual.releaseSeconds);
      const contactPoint=response?.point??mix(actual.origin,actual.target,u);
      if(state.control==="loose"){
        const looseBefore={...state};
        const race=resolveLooseBallRace(config,xi,space,state,contactPoint,{x:0,y:0},end);
        if(!race){stop="unresolved_keeper_rebound";return false;}
        state=race.terminal;
        pushAction({kind:"loose_ball",before:looseBefore,after:{...state},result:race.result,
          ballPosition:race.ballPosition,candidates:race.candidates,contestId:race.contestId??null,...(race.contestResolution?{contestResolution:race.contestResolution}:{}),...(race.contestPoke?{contestPoke:race.contestPoke,priorContest:race.priorContest}:{}),...(race.boundary?{boundary:race.boundary}:{}),source:response?"keeper_parry":"shot_block"},race.space);
        if(state.control==="loose"){
          const restarted=race.boundary?(resolveShortThrow(config,xi,race,end)??resolveGoalLineRestart(config,xi,race,end)):null;
          if(!restarted){stop=race.result;return false;}
          const dead={...state};state=restarted.terminal;space=restarted.space;
          pushAction({kind:restarted.kind??"throw_in",before:dead,after:{...state},result:restarted.kind?"kick_received":"throw_received",geometry:restarted.geometry},space);
          loss=null;lastControlledSide=state.control;
        }else space=race.space;
      }
      if(state.seconds>=end){stop="episode_end";return false;}
      const next=replan();
      if(!next){stop="invalid_reactive_state";return false;}
      space=next;
      // V10 can choose another shot only after a new controlled receipt.
      // Earlier versions retain their single-shot contract.
      return true;
  }
  for(let i=0;i<budget&&(!resumable||steps<limits.steps);i++){
    steps++;
    if(state.seconds>=end){stop="episode_end";break;}
    // V7: shot selection precedes the pass fallback. Only a supported
    // local opening creates a shot; the existing ledger owns its xG.
    const shot=finish&&!multi?null:chooseLocalShot(space,config,state,end,context.distanceWeightedShots===true);
    // V92: compare before resolving the shot or drawing its outcome.
    // A visible lane is a proposal only. Moving opponents can still tackle.
    const advance=shot&&config.shotSelectionPolicy==="prefer_clear_advance_v1"&&shot.quality<.20
      ?chooseLocalCarry(space,config,xi,state,end,null):null;
    if(shot&&!advance){if(!processShot(shot))break;continue;}
    const adaptation=repeatedPressure(),origin=space.pos(state.playerId,state.seconds);
    const latest=actions.at(-1),quickRelease=state.seconds+.10;
    // V56: an independently recovered ball may be within reach but not
    // at the player's centre. Preserve that witnessed point for a
    // prepared pass only; no immunity to an actual tackle.
    const receipt=config.fullMatchPolicy==="audited_half_prefix_v1"?
      witnessedPressureReceipt(latest,state,adaptation,config):null;
    const receiptOrigin=receipt&&origin&&finite(receipt.x)&&finite(receipt.y)&&distance(origin,receipt)<=config.receiveRadius+1e-8?receipt:null;
    // Ten round trips leave short tactical exchanges untouched.
    const returnTo=config.passWindowPolicy==="bounded_replan_outlet_v1" &&
      reciprocalPressureCue(actions,state) && actions.length>=20 &&
      actions.slice(-20).every((p,i)=>p.kind==="pass"&&p.result==="received"&&
        p.before.playerId===(i%2?latest.before.playerId:state.playerId)&&
        p.after.playerId===(i%2?state.playerId:latest.before.playerId))
      ?latest.before.playerId:null;
    const firstTouchWindow=receiptOrigin&&quickRelease<end&&
      !space.traceBall(state.control,receiptOrigin,receiptOrigin,state.seconds,quickRelease,[],config.model.tackleRadius)?
      chooseReactivePassWindow(space,config,xi,state,end,true,receiptOrigin,false,returnTo):null;
    const quickWindow=firstTouchWindow??(adaptation&&(adaptation.carrierId||adaptation.recyclePressure)&&origin?chooseReactivePassWindow(space,config,xi,state,end,true,null,false,returnTo):null);
    const teammateReceipt=firstTouchWindow?witnessedTeammateRecovery(latest,state,config):null;
    const quickOrigin=firstTouchWindow?receiptOrigin:origin;
    let quick=!!(quickWindow&&quickRelease<end&&!space.traceBall(state.control,quickOrigin,quickOrigin,state.seconds,quickRelease,[],config.model.tackleRadius));
    let a=quick?quickWindow:chooseReactivePassWindow(space,config,xi,state,end,false,null,false,returnTo),openedWindow=null,shieldRelease=false;
    const keeperOutlet=config.keeperOutletPolicy==="bounded_keeper_ground_outlet_v1"&&
      config.players.some(p=>p.id===state.playerId&&p.isKeeper)&&(!a||!!reciprocalPressureCue(actions,state));
    // A keeper can advance with the ball at the feet, just like an
    // outfield player. A protected or successful carry is not presumed.
    let carry=advance?{...advance,deferredShotQuality:shot.quality}:keeperOutlet?chooseLocalCarry(space,config,xi,state,end,null,true):
      quick?null:chooseLocalCarry(space,config,xi,state,end,a);
    if(carry&&keeperOutlet)carry={...carry,keeperOutlet:true};
    if(!quick&&!carry&&config.fullMatchPolicy==="audited_half_prefix_v1"&&validLocalDuel(config)){
      const pressure=space.pressure(state.playerId,state.seconds,end);
      const release=state.seconds+.5,hasRelease=a&&[a.forward,a.support].some(p=>p&&p.releaseSeconds<(pressure??end));
      // No available pass before a witnessed pressure event: preserve
      // the ball at the current point until that event. Same shield and
      // contact solver as a moving carry; no assumed successful release.
      // V95: after a retained shield, resolve an observed follow-up
      // challenge even if the period ends before a normal release.
      const followUp=config.shotSelectionPolicy==="prefer_clear_advance_v1"&&!a&&
        latest?.kind==="defensive_duel"&&latest.result==="shielded_retained"&&
        latest.after.playerId===state.playerId&&latest.after.seconds===state.seconds&&
        pressure!==null&&pressure<end&&pressure-state.seconds<=.75;
      if(!hasRelease&&pressure!==null&&((pressure<release&&release<end)||followUp)){
        const until=followUp?Math.min(end,Math.max(release,pressure+.25)):release;
        const origin=space.pos(state.playerId,state.seconds);
        carry={basis:"simulated_stationary_ball_protection",side:state.control,carrierId:state.playerId,
          startSeconds:state.seconds,releaseSeconds:state.seconds+Math.min(.25,(until-state.seconds)/2),arrivalSeconds:until,
          origin,target:origin,progress:0,observedClearance:0};
      }
    }
    // A keeper with a witnessed ground receipt may protect the ball
    // until the whistle. After a shield, allow a bounded escape on foot.
    // Only the separate mixed-shot trial enables these fallback choices.
    const keeperFallback=context.mixedShotRolls===true&&keeperOutlet;
    const retainedGroundBall=(latest?.kind==="carry"&&latest.result==="carry_retained")||
      (latest?.kind==="pass"&&latest.result==="received"&&origin&&latest.ballPosition&&distance(origin,latest.ballPosition)<=1e-8);
    if(!quick&&!a&&!carry)carry=chooseClosingProtection(space,config,xi,state,end,keeperFallback&&retainedGroundBall);
    if(!quick&&!a&&!carry)carry=chooseClosingReceiptProtection(space,config,xi,state,end,latest);
    if(!quick&&!a&&!carry)carry=choosePressureEscapeCarry(space,config,xi,state,end,
      keeperFallback&&latest?.kind==="defensive_duel"&&latest.result==="shielded_retained");
    if(carry){
      const before={...state},move=executeLocalCarry(space,config,carry);
      const duel=move.contact&&validLocalDuel(config)?resolveLocalDefensiveDuel(space,config,move,before,end):null;
      state=duel?{...before,seconds:move.terminal.seconds}:move.terminal;
      pushAction({kind:"carry",before,after:{...state},result:duel?"carry_under_pressure":move.result,
        geometry:{...carry,actualPoint:move.point,firstContact:move.contact},
        movement:{basis:space.basis,side:space.side,presser:space.presser,targets:space.targets,...(space.organization?{organization:space.organization}:{}),...(space.transition?{transition:space.transition}:{}),...(space.recyclePressure?{recyclePressure:space.recyclePressure}:{})}},move.space);
      space=move.space;
      let loosePoint=move.point;
      if(duel){
        const duelBefore={...state},{space:duelSpace,terminal,result,...geometry}=duel;
        state=terminal;space=duelSpace;loosePoint=duel.point;
        pushAction({kind:"defensive_duel",before:duelBefore,after:{...state},result,geometry},space);
        if(duel.foul){
          if(duel.foul.kind==="penalty_awarded"){
            const penalty=shots.length<limits.shots?prepareLocalPenalty(config,xi,space,state,duel.foul,end):null;
            if(!penalty){stop="penalty_awarded";break;}
            const dead={...state};state=penalty.terminal;space=penalty.space;
            pushAction({kind:"penalty_setup",before:dead,after:{...state},result:"penalty_ready",geometry:penalty.geometry},space);
            loss=null;lastControlledSide=state.control;
            if(!processShot(penalty.shot))break;
            continue;
          }
          const free=resolveHoldingRestart(config,xi,space,state,duel.foul,end);
          if(!free){stop="free_kick_awarded";break;}
          const dead={...state};state=free.terminal;space=free.space;
          pushAction({kind:"free_kick",before:dead,after:{...state},result:"kick_received",geometry:free.geometry},space);
          loss=null;lastControlledSide=state.control;
        }
      }
      if(state.control==="loose"){
        const repeatEscape=config.fullMatchPolicy==="audited_half_prefix_v1"&&
          hasRepeatPressRecovery(actions,before.playerId,state.seconds);
        const directReceipt=config.fullMatchPolicy==="audited_half_prefix_v1"?
          recentDirectPokeReceipt(actions,before.playerId,state.seconds,config.model.contestSeconds):null;
        const looseBefore={...state},race=resolveLooseBallRace(config,xi,space,state,loosePoint,{x:0,y:0},end,
          repeatEscape||directReceipt?{repeatEscape:!!repeatEscape,directReceipt}:null);
        if(!race){stop="unresolved_carry_contact";break;}
        state=race.terminal;
        pushAction({kind:"loose_ball",before:looseBefore,after:{...state},result:race.result,
          ballPosition:race.ballPosition,candidates:race.candidates,contestId:race.contestId??null,...(race.contestResolution?{contestResolution:race.contestResolution}:{}),...(race.contestPoke?{contestPoke:race.contestPoke,priorContest:race.priorContest}:{}),...(race.boundary?{boundary:race.boundary}:{}),source:duel?"defensive_duel":"carry_challenge"},race.space);
        if(state.control==="loose"){
          const restarted=race.boundary?(resolveShortThrow(config,xi,race,end)??resolveGoalLineRestart(config,xi,race,end)):null;
          if(!restarted){stop=race.result;break;}
          const dead={...state};state=restarted.terminal;space=restarted.space;
          pushAction({kind:restarted.kind??"throw_in",before:dead,after:{...state},result:restarted.kind?"kick_received":"throw_received",geometry:restarted.geometry},space);
          loss=null;lastControlledSide=state.control;
        }else space=race.space;
      }
      if(state.seconds>=end){stop="episode_end";break;}
      const next=replan();
      if(!next){stop="invalid_reactive_state";break;}
      space=next;continue;
    }
    if(!a&&["bounded_support_run_v1","bounded_hold_outlet_v1","bounded_full_shape_outlet_v1","bounded_replan_outlet_v1"].includes(config.passWindowPolicy)){
      // Choose one movement plan from the current snapshot. No rollback
      // to another plan after observing future player positions.
      const start=state.seconds;
      const alternate=createReactiveLocalSpace(config,xi,start,end,state.playerId,space,loss,{...adaptation,openPassWindow:true});
      const candidate=alternate?.supportRun?alternate:space;
      let lastSafeScan=null;
      for(const delay of (["bounded_hold_outlet_v1","bounded_full_shape_outlet_v1","bounded_replan_outlet_v1"].includes(config.passWindowPolicy)?[.5,1,1.5,2,2.5,3,3.5,4,4.5,5]:[.5,1,1.5,2,2.5,3])){
        const scan=start+delay;
        if(scan+.5>=end||candidate.pressure(state.playerId,start,scan+.5)!==null)break;
        lastSafeScan=scan;
        const window=chooseReactivePassWindow(candidate,config,xi,{...state,seconds:scan},end)??
          (["bounded_full_shape_outlet_v1","bounded_replan_outlet_v1"].includes(config.passWindowPolicy)?chooseReactivePassWindow(candidate,config,xi,{...state,seconds:scan},end,false,null,true):null);
        if(!window)continue;
        a=window;space=candidate;
        openedWindow={basis:"nominal_delayed_scan_after_support_motion",startSeconds:start,scanSeconds:scan,
          delaySeconds:delay,runner:candidate.supportRun??null,initiallyClosed:true,carrierId:state.playerId};
        break;
      }
      // V93: a completed pass also establishes stationary control only
      // when its witnessed endpoint coincides with the current carrier.
      const exactReceipt=config.shotSelectionPolicy==="prefer_clear_advance_v1"&&
        latest?.kind==="pass"&&latest.result==="received"&&latest.after.control===state.control&&
        latest.ballPosition&&origin&&distance(latest.ballPosition,origin)<=1e-8;
      // A failed half-second scan after established control may leave
      // a verified closing window. Audit both intervals on the same paths.
      if(!a&&config.passWindowPolicy==="bounded_replan_outlet_v1"&&
        ((latest?.kind==="carry"&&latest.result==="carry_retained")||exactReceipt)&&
        latest.after.playerId===state.playerId&&latest.after.seconds===start&&
        lastSafeScan===start+.5&&alternate?.supportRun&&end-start>1&&end-start<=1.5){
        const runner=alternate.supportRun,at=candidate.pos(runner.id,end);
        const moved=at&&distance(runner.from,at);
        const closing=chooseClosingProtection(candidate,config,xi,{...state,seconds:lastSafeScan},end);
        const finalPoint=candidate.pos(state.playerId,end);
        if(closing&&origin&&finalPoint&&moved>0&&moved<=runner.d+1e-8&&
          distance(origin,closing.origin)<=1e-8&&distance(origin,finalPoint)<=1e-8&&
          candidate.pressure(state.playerId,start,end)===null&&
          candidate.traceBall(state.control,origin,origin,start,end)===null){
          const protection={...closing,startSeconds:start,origin,
            basis:"simulated_verified_scan_and_protection"};
          const move=executeLocalCarry(candidate,config,protection);
          if(move&&move.contact===null&&move.terminal.seconds===end&&move.terminal.playerId===state.playerId){
            const before={...state};
            state=move.terminal;space=move.space;
            pushAction({kind:"carry",before,after:{...state},result:"carry_retained",
              geometry:{...protection,actualPoint:move.point,firstContact:move.contact,scanSeconds:lastSafeScan,runner:{...runner,actualPoint:at,moved}}},space);
            stop="episode_end";break;
          }
        }
      }
      // V88: commit the physically observed support run before a single
      // rescan. Never rewind to the original snapshot or fill time with
      // repeated stationary actions for the same ball holder.
      if(!a&&config.passWindowPolicy==="bounded_replan_outlet_v1"&&alternate?.supportRun&&lastSafeScan!==null&&
        lastSafeScan-start>=1&&lastSafeScan<end&&
        !actions.slice(actions.findLastIndex(q=>q.before.playerId!==state.playerId||q.after.playerId!==state.playerId)+1)
          .some(q=>q.geometry?.basis==="simulated_verified_support_replan")){
        const runner=alternate.supportRun,origin=candidate.pos(state.playerId,start),at=candidate.pos(runner.id,lastSafeScan);
        const moved=at&&distance(runner.from,at);
        const carrierEnd=candidate.pos(state.playerId,lastSafeScan);
        const observedClearance=origin?Math.min(...config.players.filter(p=>p.side!==state.control).map(p=>distance(origin,candidate.pos(p.id,start)))):0;
        if(origin&&carrierEnd&&distance(origin,carrierEnd)<=1e-8&&moved>=2&&
          observedClearance>config.contactRadius&&candidate.pressure(state.playerId,start,lastSafeScan)===null&&
          candidate.traceBall(state.control,origin,origin,start,lastSafeScan)===null){
          const before={...state};state={...state,seconds:lastSafeScan};space=candidate;
          pushAction({kind:"carry",before,after:{...state},result:"carry_retained",
            geometry:{basis:"simulated_verified_support_replan",carrierId:state.playerId,side:state.control,
              startSeconds:start,releaseSeconds:start+.25,arrivalSeconds:lastSafeScan,origin,target:origin,actualPoint:origin,
              firstContact:null,progress:0,observedClearance,runner:{...runner,actualPoint:at,moved}}},
            candidate);
          const next=replan();if(!next){stop="invalid_reactive_state";break;}space=next;continue;
        }
      }
    }
    if(!a){
      const window=chooseShieldedQuickWindow(space,config,xi,state,end,latest);
      if(window){a=window;quick=true;shieldRelease=true;}
    }
    if(!a){stop="no_known_pass_window";break;}
    const pressure=quick?(space.traceBall(state.control,quickOrigin,quickOrigin,state.seconds,end,[],config.model.tackleRadius)?.seconds??end):(space.pressure(state.playerId,state.seconds,end)??end);
    const chosen=[a.forward,a.support].find(p=>p&&p.releaseSeconds<pressure);
    if(!chosen){stop="pressure_before_release";break;}
    const arrival=chosen.releaseSeconds+chosen.flightSeconds;
    const geometry=space.evaluatePass(state.playerId,chosen.receiverId,chosen.target,chosen.releaseSeconds,arrival,quick?config.model.tackleRadius:undefined,quick&&firstTouchWindow?receiptOrigin:null);
    if(!geometry){stop="invalid_ball_path";break;}
    const hit=geometry.firstContact,before={...state},side=state.control,other=side==="for"?"against":"for";
    let result,ballPosition;
    if(hit&&hit.seconds<arrival-1e-8){
      ballPosition=geometry.contactPoint;
      const controller=hit.unitIds.length===1?hit.unitIds[0]:null;
      const contested=config.players.some(p=>p.side===side&&
        distance(space.pos(p.id,hit.seconds),ballPosition)<=m.contestRadius);
      const controlled=controller&&!contested&&space.model.ballSpeed<=m.controlBallSpeed;
      state={control:controlled?other:"loose",playerId:controlled?controller:null,seconds:hit.seconds};
      result=controlled?"intercepted_controlled":"deflected_or_contested";
    }else if(!hit&&geometry.receiverReady){
      state={control:side,playerId:chosen.receiverId,seconds:arrival};result="received";ballPosition=geometry.target;
    }else{
      state={control:"loose",playerId:null,seconds:arrival};result="unresolved_receipt";ballPosition=geometry.target;
    }
    pushAction({kind:"pass",route:chosen===a.forward?"forward":"support",before,after:{...state},
      result,ballPosition,geometry,pressureSeconds:pressure,...(chosen.onsideWitness?{onsideWitness:chosen.onsideWitness}:{}),...(openedWindow?{openedWindow}:{}),...(quick?{pressureAdaptation:{...adaptation,...(firstTouchWindow&&latest.contestResolution?.directRechallenge?{directRechallenge:{...latest.contestResolution.directRechallenge}}:{}),basis:shieldRelease?"nominal_witnessed_shield_quick_release":firstTouchWindow?"nominal_witnessed_receipt_quick_release":"nominal_prepared_quick_release",contactRadius:config.model.tackleRadius,...(firstTouchWindow?{receiptOrigin:{...receiptOrigin},carrierOrigin:{...origin},...(teammateReceipt?{teammateRelease:{actorId:latest.contestPoke.actorId,rivalId:latest.contestPoke.rivalId,releaseEndSeconds:latest.contestPoke.endSeconds,receiptSeconds:before.seconds,witnessIds:latest.contestPoke.clearance.filter(q=>q.basis==="nominal_teammate_release_reach_envelope").map(q=>q.id)}}:{})}:{})}}:{}),
      movement:{basis:space.basis,side:space.side,presser:space.presser,targets:space.targets,...(space.organization?{organization:space.organization}:{}),...(space.transition?{transition:space.transition}:{}),...(space.recyclePressure?{recyclePressure:space.recyclePressure}:{})}},space);
    if(state.control==="loose"){
      if(config.looseBallPolicy!=="bounded_ground_roll_v1"){stop="unresolved_ball_contact";break;}
      const looseBefore={...state},velocity=hit?{x:0,y:0}:{x:geometry.target.x-geometry.start.x,y:geometry.target.y-geometry.start.y};
      const lastTouch=!hit&&result==="unresolved_receipt"?{id:before.playerId,side}:null;
      const race=resolveLooseBallRace(config,xi,space,state,ballPosition,velocity,end,lastTouch);
      if(!race){stop="unresolved_ball_contact";break;}
      state=race.terminal;
      pushAction({kind:"loose_ball",before:looseBefore,after:{...state},result:race.result,
        ballPosition:race.ballPosition,candidates:race.candidates,contestId:race.contestId??null,...(race.contestResolution?{contestResolution:race.contestResolution}:{}),...(race.contestPoke?{contestPoke:race.contestPoke,priorContest:race.priorContest}:{}),...(race.boundary?{boundary:race.boundary}:{})},race.space);
      if(state.control==="loose"){
        const thrown=race.boundary?(resolveShortThrow(config,xi,race,end)??resolveGoalLineRestart(config,xi,race,end)):null;
        if(!thrown){stop=race.result;break;}
        const beforeThrow={...state};state=thrown.terminal;space=thrown.space;
        pushAction({kind:thrown.kind??"throw_in",before:beforeThrow,after:{...state},result:thrown.kind?"kick_received":"throw_received",geometry:thrown.geometry},space);
        loss=null;lastControlledSide=state.control;
      }else space=race.space;
    }
    if(state.seconds>=end){stop="episode_end";break;}
    const next=replan();
    if(!next){stop="invalid_reactive_state";break;}
    space=next;
  }
  let checkpoint=null;
  if(resumable&&stop==="action_limit"&&steps<limits.steps&&state.seconds<end&&["for","against"].includes(state.control)){
    const positions=config.players.map(p=>({id:p.id,...space.pos(p.id,state.seconds)}));
    checkpoint=sealCheckpoint(key,{steps,state,positions,lastControlledSide,loss,actions,shots,finish,transitions,...(fatigue?{fatigue}:{})});
    stop="checkpoint";
  }else if(resumable&&stop==="action_limit"&&steps>=limits.steps)stop="continuity_step_limit";
  return {actions,terminal:state,stop,...(finish?{finish}:{}) ,...(multi?{shots}:{}),...(validTransitionPolicy(config)?{transitions}:{}),
    ...(fatigue?{fatigue}:{}),...(config.fullMatchPolicy?{terminalPositions:loadPositions}:{}),...(resumable?{continuity:{steps,coveredSeconds:state.seconds-initial.seconds,checkpoint}}:{})};
}
// Consume only verified controlled-play checkpoints. A goal, miss or
// unresolved ball is not a new kickoff.
export function resolveContinuousPlay(config,xi,initial,end,context={}){
 if(config?.continuationPolicy!=="resumable_live_play_v1")return null;
 let result=resolveReactiveExchange(config,xi,initial,end,context);
 const limit=continuityLimits(config).steps;
 for(let i=0;i<limit&&result?.continuity?.checkpoint;i++){
   result=resolveReactiveExchange(config,xi,initial,end,{...context,checkpoint:result.continuity.checkpoint});
 }
 return result;
}

// V6: explicit residual ground-roll hypothesis after an unsuccessful
// receipt/contact. Not reconstructed deflection direction or real tracking.
// A blocked ball is deadened; a missed reception rolls briefly forward.
// Every competitor starts at the actual prior trajectory position.
export function resolveLooseBallRace(config,xi,previous,initial,point,velocity,end,lastTouch=null){
  const m=config?.model;
  if(config?.looseBallPolicy!=="bounded_ground_roll_v1"||!m||
    !finite(m.residualBallSpeed)||m.residualBallSpeed<0||m.residualBallSpeed>m.controlBallSpeed||
    !finite(m.rollSeconds)||m.rollSeconds<0||m.rollSeconds>3||
    !finite(m.contestSeconds)||m.contestSeconds<0||m.contestSeconds>1||
    initial?.control!=="loose"||!finite(initial.seconds)||end<=initial.seconds||
    !finite(point?.x)||!finite(point?.y)||!finite(velocity?.x)||!finite(velocity?.y))return null;
  const witness=lastTouch&&!lastTouch.disableContestPoke?(witnessTouchline(config,xi,previous,initial,point,velocity,end,lastTouch)??witnessGoalLine(config,xi,previous,initial,point,velocity,end,lastTouch)):null;
  if(witness)return witness;
  const start=initial.seconds,dt=end-start;
  const norm=Math.hypot(velocity.x,velocity.y);
  const v=norm>0?{x:velocity.x/norm*m.residualBallSpeed,y:velocity.y/norm*m.residualBallSpeed}:{x:0,y:0};
  // Stop at the boundary rather than invent a restart. No pickup from
  // outside the pitch; a ball crossing the line ends this local episode.
  const edge=(p,w,max)=>w>0?(max-p)/w:w<0?-p/w:Infinity;
  const edgeTime=Math.min(edge(point.x,v.x,config.width),edge(point.y,v.y,config.length));
  const out=edgeTime<Math.min(m.rollSeconds,dt);
  const roll=Math.max(0,Math.min(m.rollSeconds,dt,edgeTime));
  const horizon=out?roll:dt;
  const at=t=>({x:point.x+v.x*Math.min(t,roll),y:point.y+v.y*Math.min(t,roll)});
  const reaction=Math.max(.05,m.reactionSeconds);
  // Exact first reach of a moving point by a runner whose travel radius
  // expands after reaction: solve quadratic inequality per linear segment.
  function earliest(p,speed,capacity){
    const radius=config.receiveRadius,react=capacity?.reaction??reaction;
    const cuts=capacity?[...capacityKnots(capacity,horizon),roll].filter(t=>t>=react&&t<=horizon).sort((a,b)=>a-b):
      [0,...[reaction,roll].filter(x=>x>0&&x<horizon).sort((a,b)=>a-b),horizon];
    for(let i=1;i<cuts.length;i++){
      const a=cuts[i-1],b=cuts[i];if(b<=a)continue;
      const q=at(a),w=a<roll?v:{x:0,y:0};
      const travel=t=>capacity?capacityLinearDistance(capacity,t):speed*Math.max(0,t-react);
      const r=radius+travel(a),dr=(travel(b)-travel(a))/(b-a);
      const dx=q.x-p.x,dy=q.y-p.y,A=w.x*w.x+w.y*w.y-dr*dr,
        B=2*(dx*w.x+dy*w.y-r*dr),C=dx*dx+dy*dy-r*r;
      if(C<=1e-10)return a;
      let roots=[];
      if(Math.abs(A)<1e-10){if(B<0)roots=[-C/B];}
      else{const D=B*B-4*A*C;if(D>=0)roots=[(-B-Math.sqrt(D))/(2*A),(-B+Math.sqrt(D))/(2*A)];}
      for(const u of roots.sort((x,y)=>x-y))if(u>=0&&u<=b-a+1e-9)return Math.min(b,a+u);
    }
    return null;
  }
  const candidates=[];
  for(const p of config.players){
    const from=previous.pos(p.id,start);
    if(!from)return null;
    if(p.side==="for"&&!xi.some(x=>x.playerId===p.id&&x.matchFitKnown===true&&finite(x.matchScore)))continue;
    const capacity=localCapacity(config,p.id),speed=p.side==="for"?m.ownSpeed:m.defenderSpeed;
    // For V27 the analytic solver uses linear radius growth between
    // acceleration knots; verify against the same physical reach budget.
    // V38: a stationary ball has an exact from-rest arrival solution.
    // The piecewise linear radius overestimates true acceleration travel
    // between knots; do not award receipt before the actual path reaches.
    const exactStationary=config.fullMatchPolicy==="audited_half_prefix_v1"&&capacity&&Math.hypot(v.x,v.y)===0;
    const reach=exactStationary?capacityArrival(capacity,Math.max(0,distance(from,point)-config.receiveRadius)):earliest(from,speed,capacity);
    const time=reach===null?null:Math.max(capacity?.reaction??reaction,reach);
    const travel=capacity?(exactStationary?capacityDistance(capacity,time??0):capacityLinearDistance(capacity,time??0)):speed*Math.max(0,(time??0)-reaction);
    if(time!==null&&time<=horizon&&Math.hypot(at(time).x-from.x,at(time).y-from.y)<=
      config.receiveRadius+travel+1e-8)candidates.push({id:p.id,side:p.side,from,time,target:at(time)});
  }
  candidates.sort((a,b)=>a.time-b.time||a.id.localeCompare(b.id));
  const winner=candidates[0];
  if(!winner||out&&winner.time>=horizon-1e-8)return {result:out?"out_of_play":"unresolved_loose_ball",
    terminal:{control:"loose",playerId:null,seconds:start+horizon},ballPosition:at(horizon),candidates};
  const contest=candidates.find(p=>p.side!==winner.side&&p.time-winner.time<=m.contestSeconds);
  const elapsed=winner.time,finish=start+elapsed,ballPosition=at(elapsed);
  const paths=config.players.map(p=>{
    const from=previous.pos(p.id,start),candidate=candidates.find(x=>x.id===p.id);
    const target=candidate?.target??ballPosition,speed=p.side==="for"?m.ownSpeed:m.defenderSpeed;
    const capacity=localCapacity(config,p.id);
    if(capacity)return {id:p.id,side:p.side,path:capacityPath(from,target,start,finish,capacity)};
    const d=distance(from,target),travel=Math.max(0,elapsed-reaction),fraction=d===0?0:Math.min(1,travel*speed/d);
    const to=mix(from,target,fraction),path=[{seconds:start,...from}];
    if(reaction<elapsed)path.push({seconds:start+reaction,...from});
    path.push({seconds:finish,...to});
    return {id:p.id,side:p.side,path};
  });
  const raceSpace=createLocalSpace({...config,basis:"authored_local_trajectories",players:paths},xi,start,finish);
  if(!raceSpace)return null;
  const controlled=!contest&&distance(raceSpace.pos(winner.id,finish),ballPosition)<=config.receiveRadius+1e-8;
  const race={result:controlled?"controlled_recovery":"contested_recovery",
    terminal:{control:controlled?winner.side:"loose",playerId:controlled?winner.id:null,seconds:finish},
    ballPosition,candidates,contestId:contest?.id??null,space:raceSpace};
  const resumed=resolveContestedAccess(config,xi,race,end);
  if(resumed)return {...race,result:"controlled_after_contest",terminal:resumed.terminal,space:resumed.space,contestResolution:resumed.evidence};
  // Only one extra poke per race; a new simultaneous contact remains
  // unresolved rather than recursing indefinitely or forcing ownership.
  const poke=lastTouch?.disableContestPoke?null:resolveContestPoke(config,xi,race,end,lastTouch?.repeatEscape===true,lastTouch?.directReceipt??null,
    Math.hypot(v.x,v.y)===0||elapsed>=roll);
  if(!poke)return race;
  if(poke.boundary)return {result:"out_of_play",terminal:poke.terminal,space:poke.space,ballPosition:poke.ballPosition,candidates:[],boundary:poke.boundary,contestPoke:poke.evidence,priorContest:{seconds:race.terminal.seconds,ballPosition:race.ballPosition,contestId:race.contestId}};
  const next=resolveLooseBallRace(config,xi,poke.space,poke.terminal,poke.ballPosition,{x:0,y:0},end,{disableContestPoke:true});
  if(!next)return race;
  // Restrict the additional receipt rule to the angled escape that
  // has already been independently witnessed and reached its endpoint.
  const repeatDirect=lastTouch?.directReceipt&&lastTouch.directReceipt.carrierId===poke.evidence.actorId&&
    lastTouch.directReceipt.rivalId===poke.evidence.rivalId&&!poke.evidence.directionChoice&&!poke.evidence.dualPressure;
  const receipt=poke.evidence.directionChoice||repeatDirect||poke.evidence.firstContestEscape?resolveExclusivePokeReceipt(config,xi,next,end):null;
  if(receipt&&repeatDirect)receipt.evidence={...receipt.evidence,directRechallenge:{...lastTouch.directReceipt}};
  const priorContest={seconds:race.terminal.seconds,ballPosition:race.ballPosition,contestId:race.contestId};
  let attained={...next,...(receipt?{result:"controlled_after_contest",terminal:receipt.terminal,space:receipt.space,contestResolution:receipt.evidence}:{}),
    contestPoke:poke.evidence,priorContest};
  // V77: actual successive loose contacts, not a fabricated history of
  // controlled recoveries. A bounded loop calls only a single-race
  // solver with poke disabled, retaining each independently witnessed step.
  if(!["bounded_contest_chain_v1","observed_dual_contest_v1"].includes(config.contestEscapePolicy)||lastTouch?.disableContestPoke||
    attained.result!=="contested_recovery"||!attained.space)return attained;
  const deadline=Math.min(end,race.terminal.seconds+8);
  const journal=[{prior:priorContest,poke:poke.evidence,terminal:attained.terminal,
    ballPosition:attained.ballPosition,contestId:attained.contestId,candidates:attained.candidates}];
  for(let i=1;i<4&&attained.result==="contested_recovery"&&attained.terminal.control==="loose"&&attained.space;i++){
    const prior={seconds:attained.terminal.seconds,ballPosition:attained.ballPosition,contestId:attained.contestId};
    const previous=journal.at(-1).poke;
    const repeated=config.shotSelectionPolicy==="prefer_clear_advance_v1"&&journal.length>=2&&
      journal.every(q=>q.poke.actorId===previous.actorId&&q.poke.rivalId===previous.rivalId);
    const touch=resolveContestPoke(config,xi,attained,deadline,false,null,true,repeated?previous:null);
    if(!touch||touch.terminal.seconds<=prior.seconds||touch.terminal.seconds>=deadline||
      !touch.evidence.clearance.every(q=>finite(q.margin)&&q.margin>0))break;
    // Reject a return to any earlier stationary point within this chain.
    const visited=[priorContest.ballPosition,...journal.map(q=>q.ballPosition)];
    if(!touch.boundary&&visited.some(q=>distance(q,touch.ballPosition)<=.05))break;
    const recovered=touch.boundary?{result:"out_of_play",terminal:touch.terminal,space:touch.space,
      ballPosition:touch.ballPosition,candidates:[],boundary:touch.boundary}:
      resolveLooseBallRace(config,xi,touch.space,touch.terminal,touch.ballPosition,{x:0,y:0},deadline,{disableContestPoke:true});
    if(!recovered?.space||recovered.terminal.seconds<touch.terminal.seconds||
      recovered.terminal.seconds>deadline||!["controlled_recovery","controlled_after_contest","contested_recovery","out_of_play"].includes(recovered.result))break;
    const exclusive=touch.evidence.directionChoice||touch.evidence.firstContestEscape?
      resolveExclusivePokeReceipt(config,xi,recovered,deadline):null;
    attained={...recovered,...(exclusive?{result:"controlled_after_contest",terminal:exclusive.terminal,space:exclusive.space,contestResolution:exclusive.evidence}:{}),
      contestPoke:touch.evidence,priorContest:prior};
    journal.push({prior,poke:touch.evidence,terminal:attained.terminal,ballPosition:attained.ballPosition,
      contestId:attained.contestId,candidates:attained.candidates,contestResolution:attained.contestResolution});
  }
  if(journal.length>1)attained.contestPoke={...attained.contestPoke,contestChain:{
    basis:"nominal_bounded_stationary_contest_chain",maxContacts:4,maxSeconds:8,contacts:journal}};
  return attained;
}
