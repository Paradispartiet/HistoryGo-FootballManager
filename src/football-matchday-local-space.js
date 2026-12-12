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
  const firstContact=(from,to,ballAt)=>{
    const hits=opponents.map(p=>({id:p.id,seconds:contact(p.id,from,to,ballAt,g.contactRadius)}))
      .filter(h=>h.seconds!==null).sort((a,b)=>a.seconds-b.seconds||a.id.localeCompare(b.id));
    if(!hits.length)return null;
    return {seconds:hits[0].seconds,unitIds:hits.filter(h=>Math.abs(h.seconds-hits[0].seconds)<1e-8).map(h=>h.id)};
  };
  // At observation time only the present snapshot is available. Future
  // motion is not silently disclosed to the ball carrier.
  function observe(carrierId,target,t){
    const a=pos(carrierId,t);
    if(!a||!inside(target))return null;
    const dx=target.x-a.x,dy=target.y-a.y,len=dx*dx+dy*dy;
    if(len===0)return null;
    const blocked=opponents.some(p=>{
      const d=pos(p.id,t),u=Math.max(0,Math.min(1,((d.x-a.x)*dx+(d.y-a.y)*dy)/len));
      return distance(d,mix(a,target,u))<=g.contactRadius;
    });
    return blocked?"covered":"open";
  }
  function evaluatePass(carrierId,receiverId,target,release,arrival){
    const a=pos(carrierId,release),receiver=pos(receiverId,arrival);
    if(!a||!receiver||!inside(target)||arrival<=release||distance(a,target)/(arrival-release)>40||
      distance(a,target)===0)return null;
    const ballAt=t=>mix(a,target,(t-release)/(arrival-release));
    const hit=firstContact(release,arrival,ballAt);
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
      const hit=firstContact(cuts[i-1],cuts[i],t=>pos(carrierId,t));
      if(hit)return hit.seconds;
    }
    return null;
  }
  return {pos,observe,evaluatePass,pressure};
}

// V4: limited autonomous movement policy. The initial snapshot and common
// model constants are authored, not historical tracking or player ratings.
// Replan only when actual ball control changes; all participants react to
// the same observed carrier, never to a candidate future pass.
export function createReactiveLocalSpace(config,xi,start,end,carrierId,previous=null){
  const m=config?.model,players=config?.players;
  if(config?.basis!=="authored_local_initial_state"||config.evidence!=="supported"||
    !m||!finite(m.ownSpeed)||m.ownSpeed<=0||m.ownSpeed>13||
    !finite(m.defenderSpeed)||m.defenderSpeed<=0||m.defenderSpeed>13||
    !finite(m.reactionSeconds)||m.reactionSeconds<0||m.reactionSeconds>3||
    !finite(m.ballSpeed)||m.ballSpeed<5||m.ballSpeed>40||
    !Array.isArray(players)||players.length<3||players.length>22||
    players.some(p=>!p||!["support","depth","width","hold","screen","press"].includes(p.duty)||
      (p.side==="for"?!["support","depth","width","hold"].includes(p.duty):!["screen","press"].includes(p.duty))))return null;
  const inside=p=>finite(p?.x)&&finite(p?.y)&&p.x>=0&&p.x<=config.width&&p.y>=0&&p.y<=config.length;
  if(players.some(p=>!inside(p)))return null;
  const position=p=>previous?previous.pos(p.id,start):{x:p.x,y:p.y};
  const current=players.map(p=>({...p,at:position(p)}));
  if(current.some(p=>!p.at))return null;
  const carrier=current.find(p=>p.id===carrierId&&p.side==="for");
  if(!carrier)return null;
  const ball=carrier.at;
  const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
  const bound=p=>({x:clamp(p.x,0,config.width),y:clamp(p.y,0,config.length)});
  const sign=p=>p.x<config.width/2?-1:1;
  const pressers=current.filter(p=>p.side==="against"&&p.duty==="press")
    .sort((a,b)=>distance(a.at,ball)-distance(b.at,ball)||a.id.localeCompare(b.id));
  const presser=pressers[0]?.id;
  // One local presser, other defenders screen; supporting runners choose
  // width/depth relative to the current ball and retain their side.
  const targets=current.map(p=>{
    let target=p.at;
    if(p.id===carrierId)target=p.at;
    else if(p.side==="for"){
      if(p.duty==="support")target={x:ball.x+sign(p)*8,y:ball.y-6};
      else if(p.duty==="depth")target={x:p.x,y:Math.max(p.at.y,ball.y+12)};
      else if(p.duty==="width")target={x:sign(p)<0?5:config.width-5,y:ball.y+4};
    }else if(p.id===presser)target=ball;
    else target={x:p.x+clamp((ball.x-config.width/2)*.45,-9,9),
      y:p.y+clamp((ball.y-p.y)*.18,-5,5)};
    return {id:p.id,side:p.side,duty:p.duty,from:p.at,target:bound(target)};
  });
  const trajectories=targets.map(p=>{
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
  return {...space,targets,presser:presser??null,model:{...m},
    basis:"simulated_reactive_local_movement_not_tracking"};
}

// Generate a choice from actual active teammates, not a scripted receiver.
// Limit this pilot to passes where offside can be excluded from the local
// geometry alone (own half or not beyond the ball at release). No claim
// about the unseen second-last opponent in incomplete local snapshots.
export function chooseReactivePassWindow(space,config,xi,state,end){
  const at=state.seconds,decision=at+.25,release=at+.5;
  if(release>=end)return null;
  const carrier=space.pos(state.playerId,release);
  if(!carrier)return null;
  const candidates=[];
  for(const p of config.players.filter(p=>p.side==="for"&&p.id!==state.playerId)){
    const player=xi.find(x=>x.playerId===p.id);
    if(!player||player.matchFitKnown!==true||!finite(player.matchScore))continue;
    const r=space.pos(p.id,release);
    if(!r||r.y>config.length/2&&r.y>carrier.y)continue;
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
    const observed=space.observe(state.playerId,target,at);
    if(observed!=="open")continue;
    candidates.push({receiverId:p.id,target,releaseSeconds:release,flightSeconds:flight,
      offside:"clear",defenderContact:"unknown",progress:target.y-carrier.y,dist:distance(carrier,target)});
  }
  const forward=candidates.filter(p=>p.progress>1).sort((a,b)=>b.progress-a.progress||a.dist-b.dist||a.receiverId.localeCompare(b.receiverId))[0];
  const support=candidates.filter(p=>p.receiverId!==forward?.receiverId&&p.progress<=1)
    .sort((a,b)=>a.dist-b.dist||a.receiverId.localeCompare(b.receiverId))[0];
  // A single known option is sufficient. No manufactured second receiver.
  if(!forward&&!support)return null;
  const events=[["forward",forward],["support",support]].filter(([,p])=>p).map(([lane,p])=>({
    kind:"scan",actorId:state.playerId,recipientId:state.playerId,lane,state:"open",seconds:at}));
  return {kind:"pass",control:"for",carrierId:state.playerId,atSeconds:at,decisionSeconds:decision,
    orientation:"forward",forward:forward??null,support:support??null,information:{version:1,events}};
}
