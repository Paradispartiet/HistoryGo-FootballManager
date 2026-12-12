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
