// One abstract opposing cover unit, not a named or tracked footballer.
// The unit reacts to an explicitly timed movement, using authored response
// times. Generate candidate windows, never new opponent skills or xG.
const finite=v=>typeof v==="number"&&Number.isFinite(v);
const time=v=>finite(v)&&v>=0&&v<=20;
const LANES=["central","left_wide","right_wide","depth","support"];
function laneFor(a){
  if(a.choice==="central_layoff")return "central";
  if(a.choice==="turn_and_release")return "depth";
  if(a.choice==="shield_and_recycle")return "support";
  if(a.choice==="wide_layoff")return a.receiver?.position==="LW"?"left_wide":
    a.receiver?.position==="RW"?"right_wide":null;
  return null;
}
// V2: independently timed units and one-level replacement of a following
// unit. Anonymous scenario IDs are not historical players. A replacement
// must finish its movement to take over the vacated lane. No recursive or
// cyclic handoff, no extra score or random draw.
function collectiveCover(c,options){
  const units=c.coverUnits;
  if(!Array.isArray(units)||units.length<2||units.length>4||
    units.some(u=>typeof u?.unitId!=="string"||!u.unitId.trim()||
      !LANES.includes(u.initialLane)||!["hold","follow","handoff"].includes(u.policy)||
      !time(u.reactionSeconds)||!time(u.travelSeconds)||u.travelSeconds<=0)||
    new Set(units.map(u=>u.unitId)).size!==units.length)return null;
  const direct=new Map();
  for(const u of units.filter(u=>u.policy!=="handoff")){
    const trigger=u.policy==="follow"?options.find(o=>o.choice===u.triggerChoice):null;
    if(u.policy==="follow"&&(!trigger||trigger.lane===u.initialLane))return null;
    if(u.policy==="hold"&&(u.triggerChoice!=null||u.replacesUnitId!=null))return null;
    if(u.policy==="follow"&&u.replacesUnitId!=null)return null;
    const start=trigger?trigger.startSeconds+u.reactionSeconds:null;
    const end=start===null?null:start+u.travelSeconds;
    if(end!==null&&end>20)return null;
    direct.set(u.unitId,{unitId:u.unitId,policy:u.policy,initialLane:u.initialLane,
      targetLane:trigger?.lane??null,triggerChoice:trigger?.choice??null,
      responseStart:start,responseEnd:end,replacesUnitId:null});
  }
  const replacements=new Set();
  for(const u of units.filter(u=>u.policy==="handoff")){
    const from=direct.get(u.replacesUnitId);
    if(!from||from.policy!=="follow"||u.triggerChoice!=null||
      u.initialLane===from.initialLane||replacements.has(from.unitId))return null;
    const start=from.responseStart+u.reactionSeconds,end=start+u.travelSeconds;
    if(end>20)return null;
    replacements.add(from.unitId);
    direct.set(u.unitId,{unitId:u.unitId,policy:u.policy,initialLane:u.initialLane,
      targetLane:from.initialLane,triggerChoice:null,responseStart:start,responseEnd:end,
      replacesUnitId:from.unitId});
  }
  const resolvedUnits=units.map(u=>direct.get(u.unitId));
  const handoffs=resolvedUnits.filter(u=>u.policy==="handoff").map(u=>{
    const from=direct.get(u.replacesUnitId);
    return {fromUnitId:from.unitId,toUnitId:u.unitId,lane:from.initialLane,
      releaseSeconds:from.responseEnd,takeoverSeconds:u.responseEnd,
      gapSeconds:Math.max(0,u.responseEnd-from.responseEnd),
      status:u.responseEnd<=from.responseEnd?"continuous":"gap"};
  });
  const resolved=options.map(o=>{
    const stationaryCovered=c.staticCoveredLanes.includes(o.lane);
    const coverUnitIds=resolvedUnits.filter(u=>
      (o.lane===u.initialLane&&(u.responseEnd===null||c.releaseSeconds<u.responseEnd))||
      (o.lane===u.targetLane&&o.receptionSeconds>=(u.policy==="handoff"?u.responseEnd:u.responseStart))
    ).map(u=>u.unitId);
    return {...o,coverUnitIds,stationaryCovered,
      laneState:stationaryCovered||coverUnitIds.length?"covered":"open"};
  });
  return {resolved,units:resolvedUnits,handoffs};
}

// V3: moving aggregate screening bands, NOT individual player positions.
// x is left-to-right, y increases toward the opponent goal. Continuous
// coverage inside each band is an explicit scenario assumption.
export function resolveOpponentFormationGeometry(c,options){
  const g=c.formationGeometry;
  if(g?.basis!=="authored_screening_bands"||g.evidence!=="supported"||
    g.coordinateFrame!=="own_goal_y0_left_x0"||
    !finite(g.pitchWidth)||g.pitchWidth<45||g.pitchWidth>90||
    !finite(g.pitchLength)||g.pitchLength<90||g.pitchLength>120||
    !time(g.shiftEndSeconds)||g.shiftEndSeconds<=0||
    !Array.isArray(g.lines)||g.lines.length!==2||
    !["midfield","defence"].every(id=>g.lines.some(l=>l?.id===id))||
    !Array.isArray(g.targets)||g.targets.length!==options.length||
    new Set(g.targets.map(t=>t?.choice)).size!==options.length)return null;
  const point=p=>finite(p?.x)&&p.x>=0&&p.x<=g.pitchWidth&&
    finite(p.y)&&p.y>=0&&p.y<=g.pitchLength;
  if(!point(g.carrier))return null;
  const band=b=>finite(b?.left)&&finite(b.right)&&finite(b.y)&&
    b.left>=0&&b.right<=g.pitchWidth&&b.left<b.right&&b.y>=0&&b.y<=g.pitchLength;
  if(g.lines.some(l=>!band(l.start)||!band(l.end)||!finite(l.halfDepth)||
    l.halfDepth<=0||l.halfDepth>5||
    [l.start,l.end].some(b=>b.y-l.halfDepth<0||b.y+l.halfDepth>g.pitchLength)))return null;
  const mid=g.lines.find(l=>l.id==="midfield"),def=g.lines.find(l=>l.id==="defence");
  if(["start","end"].some(k=>mid[k].y+mid.halfDepth>=def[k].y-def.halfDepth))return null;
  const at=(l,t)=>{
    const q=Math.min(1,Math.max(0,t/g.shiftEndSeconds));
    return Object.fromEntries(["left","right","y"].map(k=>[k,l.start[k]+(l.end[k]-l.start[k])*q]));
  };
  // Intersect four linear inequalities on a normalized time interval.
  // Splitting at shift completion keeps each interval exactly linear.
  const intersects=(a,b)=>{
    let lo=0,hi=1;
    for(let i=0;i<a.length;i++){
      if(a[i]<0&&b[i]<0)return false;
      if(a[i]<0)lo=Math.max(lo,-a[i]/(b[i]-a[i]));
      else if(b[i]<0)hi=Math.min(hi,a[i]/(a[i]-b[i]));
    }
    return lo<=hi;
  };
  const evaluated=[];
  for(const o of options){
    const target=g.targets.find(t=>t?.choice===o.choice);
    if(!target||target.receiverId!==o.receiverId||!point(target))return null;
    const start=o.receptionSeconds-o.flightSeconds,end=o.receptionSeconds;
    // A left/right wide target must actually be in its corresponding
    // outside fifth. Central/depth/support are not inferred from x alone.
    if((o.lane==="left_wide"&&target.x>g.pitchWidth/5)||
      (o.lane==="right_wide"&&target.x<g.pitchWidth*4/5))return null;
    const cuts=[start,...(g.shiftEndSeconds>start&&g.shiftEndSeconds<end?[g.shiftEndSeconds]:[]),end];
    const screeningLineIds=g.lines.filter(l=>{
      const values=t=>{
        const q=(t-start)/(end-start);
        const x=g.carrier.x+(target.x-g.carrier.x)*q,y=g.carrier.y+(target.y-g.carrier.y)*q;
        const b=at(l,t);
        return [x-b.left,b.right-x,y-b.y+l.halfDepth,b.y+l.halfDepth-y];
      };
      return cuts.slice(1).some((t,i)=>intersects(values(cuts[i]),values(t)));
    }).map(l=>l.id);
    evaluated.push({choice:o.choice,receiverId:o.receiverId,
      target:{x:target.x,y:target.y},screeningLineIds,screened:screeningLineIds.length>0});
  }
  const shape=t=>{
    const m=at(mid,t),d=at(def,t);
    return {seconds:t,midfieldWidth:m.right-m.left,defenceWidth:d.right-d.left,
      midfieldCentreX:(m.left+m.right)/2,defenceCentreX:(d.left+d.right)/2,
      lineGap:d.y-m.y,unscreenedInterlineGap:d.y-def.halfDepth-m.y-mid.halfDepth};
  };
  return {basis:"simulated_aggregate_screening_bands_not_tracking",
    shiftEndSeconds:g.shiftEndSeconds,start:shape(0),release:shape(c.releaseSeconds),
    end:shape(g.shiftEndSeconds),options:evaluated,extraRandomDraws:0};
}

export function resolveOpponentReactionWindows(session,forward,alternatives){
  const shape=session?.opponent?.tacticalBehaviour,c=shape?.ownOpponentReaction;
  const period=Array.isArray(session?.timeline)?session.timeline.length:0;
  const planId=session?.activePlanSnapshot?.id||session?.tacticSnapshot?.id||session?.selectedTacticId;
  const collective=session?.causalCollectiveOpponentCoverVersion===1&&c?.coverUnits!=null;
  if(session?.causalOpponentReactionWindowsVersion!==1||
    session.causalAutonomousSpaceChoiceVersion!==1||shape?.ownSpaceChoice!=null||
    shape?.pressCoordination!=="collective"||
    c?.basis!=="authored_scenario"||c.evidence!=="supported"||c.period!==period||
    c.planId!==planId||c.carrierId!==forward?.playerId||
    !["forward","sideways","backwards"].includes(c.orientation)||
    !["free","light","hard"].includes(c.pressure)||!time(c.releaseSeconds)||
    !Array.isArray(alternatives)||alternatives.length<2||
    !Array.isArray(c.movements)||c.movements.length!==alternatives.length||
    new Set(c.movements.map(m=>m?.choice)).size!==alternatives.length||
    !Array.isArray(c.staticCoveredLanes)||new Set(c.staticCoveredLanes).size!==c.staticCoveredLanes.length||
    c.staticCoveredLanes.some(l=>!LANES.includes(l))||
    (collective?c.coverUnit!=null:(!LANES.includes(c.coverUnit?.initialLane)||!["hold","follow"].includes(c.coverUnit?.policy)||
    !time(c.coverUnit.reactionSeconds)||!time(c.coverUnit.travelSeconds)||
    c.coverUnit.travelSeconds<=0)))return null;
  const options=[];
  for(const a of alternatives){
    const lane=laneFor(a),m=c.movements.find(m=>m?.choice===a.choice);
    if(!lane||!m||m.receiverId!==a.receiver?.playerId||
      ![m.startSeconds,m.readySeconds,m.flightSeconds,m.deadlineSeconds].every(time)||
      m.startSeconds>m.readySeconds||m.flightSeconds<=0||
      m.deadlineSeconds<=c.releaseSeconds)return null;
    const receptionSeconds=Math.max(c.releaseSeconds,m.readySeconds)+m.flightSeconds;
    if(receptionSeconds>20)return null;
    options.push({choice:a.choice,receiverId:m.receiverId,lane,startSeconds:m.startSeconds,
      readySeconds:m.readySeconds,flightSeconds:m.flightSeconds,deadlineSeconds:m.deadlineSeconds,receptionSeconds});
  }
  if(collective){
    const result=collectiveCover(c,options);
    if(!result)return null;
    const geometry=session.causalOpponentFormationGeometryVersion===1&&c.formationGeometry!=null
      ?resolveOpponentFormationGeometry(c,options):null;
    if(geometry)result.resolved=result.resolved.map(o=>{
      const g=geometry.options.find(v=>v.choice===o.choice);
      return {...o,screeningLineIds:g.screeningLineIds,formationScreened:g.screened,
        laneState:g.screened?"covered":o.laneState};
    });
    return {cue:{basis:"authored_scenario",evidence:"supported",period,planId,
      carrierId:c.carrierId,orientation:c.orientation,pressure:c.pressure,releaseSeconds:c.releaseSeconds,
      windows:result.resolved.map(o=>({choice:o.choice,receiverId:o.receiverId,lane:o.laneState,
        arrivalSeconds:o.receptionSeconds,deadlineSeconds:o.deadlineSeconds}))},
      evidence:{basis:"simulated_collective_cover_reaction_not_tracking",version:geometry?3:2,period,planId,
        ...(geometry?{formationGeometry:geometry}:{}),
        carrierId:c.carrierId,units:result.units,handoffs:result.handoffs,
        staticCoveredLanes:c.staticCoveredLanes.slice(),options:result.resolved,
        extraRandomDraws:0,scoring:"existing_execution_only"}};
  }
  const unit=c.coverUnit,trigger=options.find(o=>o.choice===unit.triggerChoice);
  if(!trigger||trigger.lane===unit.initialLane)return null;
  const responseStart=unit.policy==="follow"?trigger.startSeconds+unit.reactionSeconds:null;
  const responseEnd=responseStart===null?null:responseStart+unit.travelSeconds;
  if(responseEnd!==null&&responseEnd>20)return null;
  // During the transfer both lanes are conservatively treated as covered.
  // Only after completion can the original lane be released. A separate
  // stationary cover assignment prevents false opening of that lane.
  const resolved=options.map(o=>{
    const originCovered=o.lane===unit.initialLane&&
      (responseEnd===null||c.releaseSeconds<responseEnd);
    const destinationCovered=o.lane===trigger.lane&&responseStart!==null&&
      o.receptionSeconds>=responseStart;
    const stationaryCovered=c.staticCoveredLanes.includes(o.lane);
    const covered=originCovered||destinationCovered||stationaryCovered;
    return {...o,originCovered,destinationCovered,stationaryCovered,
      laneState:covered?"covered":"open"};
  });
  return {cue:{basis:"authored_scenario",evidence:"supported",period,planId,
    carrierId:c.carrierId,orientation:c.orientation,pressure:c.pressure,releaseSeconds:c.releaseSeconds,
    windows:resolved.map(o=>({choice:o.choice,receiverId:o.receiverId,lane:o.laneState,
      arrivalSeconds:o.receptionSeconds,deadlineSeconds:o.deadlineSeconds}))},
    evidence:{basis:"simulated_abstract_cover_reaction_not_tracking",period,planId,
      carrierId:c.carrierId,initialLane:unit.initialLane,targetLane:trigger.lane,
      policy:unit.policy,triggerChoice:trigger.choice,triggerReceiverId:trigger.receiverId,
      responseStart,responseEnd,staticCoveredLanes:c.staticCoveredLanes.slice(),options:resolved,
      extraRandomDraws:0,scoring:"existing_execution_only"}};
}
