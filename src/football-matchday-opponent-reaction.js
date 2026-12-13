import { createLeagueOpponentReactionCue } from "./football-matchday-league-reaction-pilot.js";
import { recentLinkMovements } from "./football-matchday-first-feed-geometry.js";
import { resolveLeagueLinkMarking } from "./football-matchday-link-marking.js";
import { resolveActivePhaseResponsibilities } from "./football-matchday-phase-responsibilities.js";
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

// V4: a bounded tactical memory, based on two consecutive completed,
// successful, evidence-qualified passes in the SAME plan. Never learn
// from a guessed fallback, a retained ball, an attempted/failed pass or
// an advisory alone. Scenario policy is explicit, not learned statistics.
function adaptOpponentFormation(session,c,options,baseline){
  const policy=c.adaptationPolicy,g=c.formationGeometry;
  if(session.causalOpponentTacticalMemoryVersion!==1||
    policy?.basis!=="authored_adaptation_policy"||policy.evidence!=="supported"||
    !finite(policy.maxShiftMeters)||policy.maxShiftMeters<=0||policy.maxShiftMeters>15||
    !finite(policy.maxGapReductionMeters)||policy.maxGapReductionMeters<0||policy.maxGapReductionMeters>8||
    !baseline)return null;
  const timeline=session.timeline,period=Array.isArray(timeline)?timeline.length:0;
  if(period<2)return null;
  const observations=[];
  for(const index of [period-2,period-1]){
    const p=timeline[index],phase=p?.tacticalPhase,m=phase?.evidence?.meetingForward,s=m?.spatialChoice,r=s?.opponentReaction;
    if(p?.segment!==index||!finite(p.expectedGoals?.for)||!finite(p.expectedGoals?.against)||
      p.expectedGoals.for<0||p.expectedGoals.against<0||
      phase?.situation!=="high_press_vs_build_up"||phase.status!=="breakthrough"||phase.side!=="for"||
      phase.planId!==c.planId||phase.route!=="third_man"||s?.period!==index||s.planId!==c.planId||
      !["kept","changed"].includes(s.status)||s.selectedChoice!==m.choice||
      s.basis!=="generated_cover_reaction_windows_not_tracking"||
      !["simulated_abstract_cover_reaction_not_tracking","simulated_collective_cover_reaction_not_tracking"].includes(r?.basis)||
      r.period!==index||r.planId!==c.planId||r.carrierId!==m.forwardId||
      !Array.isArray(s.considered)||!Array.isArray(r.options)||
      !["central_layoff","wide_layoff","turn_and_release"].includes(m.choice))return null;
    const choice=s.considered.filter(o=>o.choice===m.choice&&o.receiverId===m.receiverId&&o.available===true&&o.lane==="open");
    const lanes=r.options.filter(o=>o.choice===m.choice&&o.receiverId===m.receiverId&&o.laneState==="open");
    if(choice.length!==1||lanes.length!==1||!LANES.includes(lanes[0].lane))return null;
    observations.push({segment:index,choice:m.choice,lane:lanes[0].lane,receiverId:m.receiverId});
  }
  const [first,last]=observations;
  if(first.choice!==last.choice||first.lane!==last.lane)return null;
  const option=options.find(o=>o.choice===last.choice&&o.lane===last.lane);
  const target=option&&g.targets.find(t=>t.choice===option.choice&&t.receiverId===option.receiverId);
  if(!target)return null;
  // Redirect both end bands toward the currently eligible reception target.
  // Keep widths, pitch bounds and initial geometry; move only future endpoints.
  // Bring defence toward midfield without overlapping screening bands.
  const mid=g.lines.find(l=>l.id==="midfield"),def=g.lines.find(l=>l.id==="defence");
  const gap=def.end.y-def.halfDepth-mid.end.y-mid.halfDepth;
  const reduction=Math.min(policy.maxGapReductionMeters,Math.max(0,gap-1));
  const shifts=[];
  const lines=g.lines.map(l=>{
    const centre=(l.end.left+l.end.right)/2;
    const dx=Math.max(-l.end.left,-policy.maxShiftMeters,
      Math.min(g.pitchWidth-l.end.right,policy.maxShiftMeters,target.x-centre));
    shifts.push({lineId:l.id,shiftMeters:dx,depthChangeMeters:l.id==="defence"?-reduction:0});
    return {...l,end:{left:l.end.left+dx,right:l.end.right+dx,
      y:l.end.y-(l.id==="defence"?reduction:0)}};
  });
  if(shifts.every(s=>s.shiftMeters===0&&s.depthChangeMeters===0))return null;
  const adjusted=resolveOpponentFormationGeometry({...c,formationGeometry:{...g,lines}},options);
  if(!adjusted)return null;
  return {geometry:adjusted,evidence:{basis:"completed_simulated_pass_memory_not_tracking",
    observedSegments:observations.map(o=>o.segment),observations,priorityLane:last.lane,
    priorityChoice:last.choice,targetReceiverId:option.receiverId,
    shifts,gapReductionMeters:reduction,baselineEnd:baseline.end,adjustedEnd:adjusted.end,
    extraRandomDraws:0,scoring:"existing_execution_only"}};
}

// V4 league-only: after documented repeated wide exits have been closed,
// evaluate a short, pre-positioned wide support angle and a late half-metre
// checking movement. This is an authored counterfactual, not a player-speed
// estimate or observed positioning. The same collective cover and continuous
// screening checks must both approve it. No new pass candidate or RNG.
function leagueShortSupport(c,options,baseline,generated){
  if(![4,6,7,8].includes(generated?.origin.version)||!generated.origin.memory||generated.origin.shortAnticipated||!c.formationGeometry||
    c.orientation==="backwards"||c.pressure==="hard"||
    baseline.resolved.some(o=>o.laneState==="open"&&o.receptionSeconds<=o.deadlineSeconds))return null;
  const g=c.formationGeometry,wide=options.find(o=>o.choice==="wide_layoff");
  if(!wide||!["left_wide","right_wide"].includes(wide.lane))return null;
  const x=wide.lane==="left_wide"?g.pitchWidth/5-.2:g.pitchWidth*4/5+.2;
  const target={x,y:g.carrier.y+3},origin={x:x+(wide.lane==="left_wide"?-.5:.5),y:target.y};
  const startSeconds=c.releaseSeconds,readySeconds=startSeconds+.1;
  const assumedBallSpeed=26;
  const flightSeconds=Math.hypot(target.x-g.carrier.x,target.y-g.carrier.y)/assumedBallSpeed;
  const receptionSeconds=readySeconds+flightSeconds;
  if(receptionSeconds>wide.deadlineSeconds||receptionSeconds>20)return null;
  const trialOptions=options.map(o=>o===wide?{...o,startSeconds,readySeconds,flightSeconds,receptionSeconds}:o);
  const trialCue={...c,formationGeometry:{...g,targets:g.targets.map(t=>t.choice===wide.choice?{...t,...target}:t)}};
  const trial=collectiveCover(trialCue,trialOptions);
  const geometry=trial&&resolveOpponentFormationGeometry(trialCue,trialOptions);
  if(!geometry)return null;
  trial.resolved=trial.resolved.map(o=>{
    const v=geometry.options.find(g=>g.choice===o.choice);
    return {...o,screeningLineIds:v.screeningLineIds,formationScreened:v.screened,
      laneState:v.screened?"covered":o.laneState};
  });
  const candidate=trial.resolved.find(o=>o.choice===wide.choice);
  if(candidate.laneState!=="open"||candidate.receptionSeconds>candidate.deadlineSeconds||
    trial.resolved.some(o=>o.choice!==wide.choice&&o.laneState==="open"&&o.receptionSeconds<=o.deadlineSeconds))return null;
  return {result:trial,geometry,evidence:{basis:"authored_short_support_counterfactual_not_tracking",
    action:"short_wide_support_and_late_check",receiverId:wide.receiverId,
    origin,target,assumedBallSpeedMetersPerSecond:assumedBallSpeed,
    assumedMovementMetersPerSecond:5,startSeconds,readySeconds,flightSeconds,receptionSeconds,
    baselineOptions:baseline.resolved,extraRandomDraws:0,scoring:"existing_execution_only"}};
}

// V6: after two executed short-wide exits, try an early wide decoy.
 // Recompute both collective cover and continuous screening. All speeds,
 // shifts and response times are provisional model assumptions.
function leagueDecoy(c,options,baseline,generated,alternatives,session){
  if(![6,7,8].includes(generated?.origin.version)||!generated.origin.shortAnticipated||
    !c.formationGeometry||c.orientation==="backwards"||c.pressure==="hard"||
    baseline.resolved.some(o=>o.laneState==="open"&&o.receptionSeconds<=o.deadlineSeconds))return null;
  const central=options.find(o=>o.choice==="central_layoff"),wide=options.find(o=>o.choice==="wide_layoff");
  const receiver=alternatives.find(a=>a.choice==="central_layoff")?.receiver;
  const duties=resolveActivePhaseResponsibilities(session)?.phases.in_possession;
  const reserved=new Set(duties?[duties.depth_cover.playerId,duties.screen.playerId]:[]);
  if(!central||!wide||!["CM","AM"].includes(receiver?.position)||
    !["box_to_box","classic_ten","free_creator","pressing_midfielder"].includes(receiver.roleId)||
    reserved.has(central.receiverId)||reserved.has(wide.receiverId))return null;
  const g=c.formationGeometry,sign=wide.lane==="left_wide"?-1:1;
  const startSeconds=.5,readySeconds=2;
  const trialOptions=options.map(o=>o===wide?{...o,startSeconds,readySeconds}:o);
  const lines=g.lines.map(l=>{
    const centre=(l.end.left+l.end.right)/2,width=l.end.right-l.end.left;
    const next=g.pitchWidth/2+sign*(l.id==="midfield"?12:10),dx=next-centre;
    if(Math.abs(dx)>6||next-width/2<0||next+width/2>g.pitchWidth)return l;
    return {...l,end:{...l.end,left:l.end.left+dx,right:l.end.right+dx}};
  });
  const trialCue={...c,formationGeometry:{...g,lines},coverUnits:c.coverUnits.map(u=>
    u.initialLane==="central"?{...u,policy:"follow",triggerChoice:"wide_layoff",reactionSeconds:.25}:u)};
  const trial=collectiveCover(trialCue,trialOptions);
  const geometry=trial&&resolveOpponentFormationGeometry(trialCue,trialOptions);
  if(!geometry)return null;
  trial.resolved=trial.resolved.map(o=>{
    const v=geometry.options.find(x=>x.choice===o.choice);
    return {...o,screeningLineIds:v.screeningLineIds,formationScreened:v.screened,
      laneState:v.screened?"covered":o.laneState};
  });
  const chosen=trial.resolved.find(o=>o.choice==="central_layoff");
  if(chosen.laneState!=="open"||chosen.receptionSeconds>chosen.deadlineSeconds||
    trial.resolved.some(o=>o.choice!==chosen.choice&&o.laneState==="open"&&o.receptionSeconds<=o.deadlineSeconds))return null;
  return {result:trial,geometry,evidence:{basis:"authored_wide_decoy_counterfactual_not_tracking",
    action:"wide_decoy_and_central_release",receiverId:central.receiverId,decoyId:wide.receiverId,
    decoyStartSeconds:startSeconds,decoyReadySeconds:readySeconds,
    centralScreenResponse:trial.units.find(u=>u.initialLane==="central"),
    baselineOptions:baseline.resolved,extraRandomDraws:0,scoring:"existing_execution_only"}};
}

// V15: a locally timed conditional counter, not a guaranteed response.
// Only an actual opposite-side CM and same-side wide player qualify.
// The model assumes a central cover unit follows the early wide decoy;
// the trial must still pass both collective and continuous geometric gates.
function leagueLinkCounter(c,options,baseline,generated,alternatives,session,forward){
  const q=session.leagueLinkCounterTrial,xi=session.lineupSnapshot;
  if(session.causalLeagueLinkCounterVersion!==1||generated?.origin.version!==8||
    q?.basis!=="link_counter_trial"||q.period!==session.timeline.length||
    q.profileId!==session.opponent.id||q.linkId!==forward.playerId||!c.formationGeometry||
    c.orientation==="backwards"||c.pressure==="hard"||!Array.isArray(xi))return null;
  const original=xi.find(p=>p.playerId===q.originalPasserId),alternate=xi.find(p=>p.playerId===q.alternatePasserId);
  if(original?.position!=="CB"||alternate?.position!=="CB"||
    !["cb1","cb2"].includes(original.slotId)||alternate.slotId!==(original.slotId==="cb1"?"cb2":"cb1"))return null;
  const reaction=recentLinkMovements(session,original,forward,generated.origin.wideLane);
  if(!reaction)return null;
  const sign=Math.sign(reaction.shiftMeters),side=sign<0?"left_wide":"right_wide";
  const central=options.find(o=>o.choice==="central_layoff"),wide=options.find(o=>o.choice==="wide_layoff");
  const cm=alternatives.find(a=>a.choice==="central_layoff")?.receiver;
  const winger=alternatives.find(a=>a.choice==="wide_layoff")?.receiver;
  const duties=resolveActivePhaseResponsibilities(session)?.phases.in_possession;
  const reserved=new Set(duties?[duties.depth_cover.playerId,duties.screen.playerId]:[]);
  if(!central||!wide||wide.lane!==side||cm?.position!=="CM"||
    cm.slotId!==(sign<0?"cm3":"cm1")||!["box_to_box","pressing_midfielder","free_creator"].includes(cm.roleId)||
    winger?.slotId!==(sign<0?"lw1":"rw1")||winger.roleId!=="wide_dribbler"||
    reserved.has(cm.playerId)||reserved.has(winger.playerId)||
    baseline.resolved.find(v=>v.choice===central.choice)?.laneState!=="covered")return null;
  const g=c.formationGeometry,centreX=33-sign*12;
  // A nominal 8m checking run beyond the far halfspace, not a measured run.
  const origin={x:centreX,y:43},target={x:centreX,y:51};
  const startSeconds=.4,readySeconds=2,flightSeconds=Math.max(.2,Math.hypot(target.x-g.carrier.x,target.y-g.carrier.y)/26);
  const trialOptions=options.map(v=>v===central?{...v,startSeconds,readySeconds,flightSeconds,
    receptionSeconds:Math.max(c.releaseSeconds,readySeconds)+flightSeconds}:
    v===wide?{...v,startSeconds:.5,readySeconds:2,receptionSeconds:Math.max(c.releaseSeconds,2)+v.flightSeconds}:v);
  const lines=g.lines.map(l=>{
    const cx=(l.end.left+l.end.right)/2,w=l.end.right-l.end.left;
    const desired=33+sign*(l.id==="midfield"?12:6);
    const next=Math.max(w/2,Math.min(g.pitchWidth-w/2,cx+Math.max(-10,Math.min(10,desired-cx))));
    return {...l,end:{...l.end,left:next-w/2,right:next+w/2}};
  });
  const trialCue={...c,formationGeometry:{...g,lines,targets:g.targets.map(t=>
    t.choice===central.choice?{...t,...target}:t)},coverUnits:c.coverUnits.map(u=>
    u.initialLane==="central"?{...u,policy:"follow",triggerChoice:wide.choice,reactionSeconds:.25}:u)};
  const trial=collectiveCover(trialCue,trialOptions),geometry=trial&&resolveOpponentFormationGeometry(trialCue,trialOptions);
  if(!geometry)return null;
  trial.resolved=trial.resolved.map(v=>{
    const p=geometry.options.find(x=>x.choice===v.choice);
    return {...v,screeningLineIds:p.screeningLineIds,formationScreened:p.screened,laneState:p.screened?"covered":v.laneState};
  });
  const selected=trial.resolved.find(v=>v.choice===central.choice);
  if(selected.laneState!=="open"||selected.receptionSeconds>selected.deadlineSeconds||
    trial.resolved.some(v=>v.choice!==central.choice&&v.laneState==="open"&&v.receptionSeconds<=v.deadlineSeconds))return null;
  // V16 must not assume the original V15 defender follows automatically.
  // Require the explicit local marking contract and reject a closed window.
  const marking=session.causalLeagueLinkMarkingVersion===1?resolveLeagueLinkMarking(session,{
    linkId:forward.playerId,receiverId:cm.playerId,decoyId:winger.playerId,side,
    releaseSeconds:c.releaseSeconds,receptionSeconds:selected.receptionSeconds}):null;
  if(session.causalLeagueLinkMarkingVersion===1&&(!marking||marking.centralCovered))return null;
  return {result:trial,geometry,evidence:{basis:"conditional_local_wide_decoy_halfspace_not_tracking",
    ...(marking?{markingHandoff:marking}:{}),
    action:"wide_decoy_opposite_halfspace",originalPasserId:original.playerId,alternatePasserId:alternate.playerId,
    receiverId:cm.playerId,decoyId:winger.playerId,origin,target,startSeconds,readySeconds,flightSeconds,
    receptionSeconds:selected.receptionSeconds,assumedMovementMetersPerSecond:5,
    decoyStartSeconds:.5,decoyReadySeconds:2,assumedOpponentFollow:true,
    baselineOptions:baseline.resolved,extraRandomDraws:0,scoring:"existing_execution_only"}};
}
export function resolveOpponentReactionWindows(session,forward,alternatives){
  const shape=session?.opponent?.tacticalBehaviour;
  const generated=shape?.ownOpponentReaction==null&&shape?.ownSpaceChoice==null
    ?createLeagueOpponentReactionCue(session,forward,alternatives):null;
  const c=shape?.ownOpponentReaction??generated?.cue;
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
    let result=collectiveCover(c,options);
    if(!result)return null;
    const baselineGeometry=session.causalOpponentFormationGeometryVersion===1&&c.formationGeometry!=null
      ?resolveOpponentFormationGeometry(c,options):null;
    const adaptation=adaptOpponentFormation(session,c,options,baselineGeometry);
    let geometry=adaptation?.geometry??baselineGeometry;
    if(geometry)result.resolved=result.resolved.map(o=>{
      const g=geometry.options.find(v=>v.choice===o.choice);
      return {...o,screeningLineIds:g.screeningLineIds,formationScreened:g.screened,
        laneState:g.screened?"covered":o.laneState};
    });
    const counter=geometry&&!adaptation?(leagueLinkCounter(c,options,result,generated,alternatives,session,forward)??leagueDecoy(c,options,result,generated,alternatives,session)??
      leagueShortSupport(c,options,result,generated)):null;
    if(counter){result=counter.result;geometry=counter.geometry;}
    return {cue:{basis:"authored_scenario",evidence:"supported",period,planId,
      carrierId:c.carrierId,orientation:c.orientation,pressure:c.pressure,releaseSeconds:c.releaseSeconds,
      windows:result.resolved.map(o=>({choice:o.choice,receiverId:o.receiverId,lane:o.laneState,
        arrivalSeconds:o.receptionSeconds,deadlineSeconds:o.deadlineSeconds}))},
      evidence:{basis:"simulated_collective_cover_reaction_not_tracking",version:adaptation?4:geometry?3:2,period,planId,
        ...(generated?{scenarioOrigin:generated.origin}:{}),
        ...(adaptation?{tacticalMemory:adaptation.evidence}:{}),
        ...(counter?{ownLeagueCounter:counter.evidence}:{}),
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
