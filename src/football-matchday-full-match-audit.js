import {resolveContinuousPlay} from "./football-matchday-local-space.js";
import {validFatiguePolicy,validateFatigueSummary,initialFatigue} from "./football-matchday-local-fatigue.js";
import {validGoalRestart} from "./football-matchday-local-restart.js";
// V36: first-half coverage audit. It must never convert an incomplete
// local simulation into a finished match or advance through unknown time.
const finite=Number.isFinite,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function auditFirstHalf(config,xi,initial,context={}){
 if(config?.fullMatchPolicy!=="audited_half_prefix_v1"||config.halftimeCarryover!==undefined||!validFatiguePolicy(config)||
  !Array.isArray(xi)||xi.length!==11||new Set(xi.map(p=>p.playerId)).size!==11||
  config.players.length!==22||new Set(config.players.map(p=>p.id)).size!==22||
  !["for","against"].every(side=>config.players.filter(p=>p.side===side).length===11&&
    config.players.filter(p=>p.side===side&&p.isKeeper===true).length===1)||
  !config.players.filter(p=>p.side==="for").every(p=>xi.some(x=>x.playerId===p.id&&x.matchFitKnown===true&&finite(x.matchScore)))||
  config.players.some(p=>!finite(p.x)||!finite(p.y)||p.x<0||p.x>config.width||p.y<0||p.y>config.length)||
  initial?.seconds!==0||!["for","against"].includes(initial.control))return null;
 const carrier=config.players.find(p=>p.id===initial.playerId&&p.side===initial.control);
 // Authored starting kickoff snapshot, not a fabricated opening sequence.
 const center={x:config.width/2,y:config.length/2};
 if(!carrier||dist(carrier,center)>1e-8||
   config.players.some(p=>p.id!==carrier.id&&((p.side==="for"?1:-1)*(p.y-center.y)>0||
    p.side!==carrier.side&&dist(p,center)<9.15)))return null;
 const result=resolveContinuousPlay(config,xi,initial,2700,{...context,actionBudget:context.actionBudget??120});
 if(!result)return null;
 return summarizeFirstHalf(config,initial,result);
}
function summarizePeriod(config,initial,result,start,end){
 if(initial?.seconds!==start||!Array.isArray(result?.actions)||!Array.isArray(result.shots)||
  !finite(result.terminal?.seconds)||result.terminal.seconds<start||result.terminal.seconds>end||
  !Array.isArray(result.terminalPositions)||result.terminalPositions.length!==config.players.length||
  !result.terminalPositions.every((p,i)=>p.id===config.players[i].id&&
    ((p.x===null&&p.y===null)||(finite(p.x)&&finite(p.y)&&p.x>=0&&p.x<=config.width&&p.y>=0&&p.y<=config.length)))||
  !validateFatigueSummary(result.fatigue,result.actions,start,result.terminal.seconds,config))return null;
 let prior=initial,ordinal=0;
 const score={for:0,against:0},xg={for:0,against:0};
 for(const a of result.actions){
  if(a.before?.seconds!==prior.seconds||a.before?.control!==prior.control||a.before?.playerId!==prior.playerId||
    !finite(a.after?.seconds)||a.after.seconds<prior.seconds||a.after.seconds>end)return null;
  if(a.kind==="goal_kick_setup"){
   const f=result.shots[a.sourceShotOrdinal-1],b=f?.evidence?.geometry?.exit;
   if(f?.status!=="missed"||result.actions[result.actions.indexOf(a)-1]?.localShotOrdinal!==a.sourceShotOrdinal||
     b?.basis!=="whole_ball_goal_line_clear_shot"||b.seconds!==a.before.seconds||
     JSON.stringify(a.geometry?.boundary)!==JSON.stringify(b)||a.result!=="period_end"||
     a.before.control!=="unknown"||a.after.control!=="unknown"||a.after.playerId!==null||
     a.after.seconds!==end||!(a.geometry.plannedReleaseSeconds>end)||!finite(a.geometry.plannedReleaseSeconds))return null;
  }
  if(a.kind==="goal_kick"&&a.sourceShotOrdinal!==undefined){
   const f=result.shots[a.sourceShotOrdinal-1],b=f?.evidence?.geometry?.exit;
   if(f?.status!=="missed"||result.actions[result.actions.indexOf(a)-1]?.localShotOrdinal!==a.sourceShotOrdinal||
    b?.basis!=="whole_ball_goal_line_clear_shot"||b.seconds!==a.before.seconds||
    a.before.control!=="unknown"||JSON.stringify(a.geometry?.boundary)!==JSON.stringify(b)||
    a.after.control!==b.defendingSide||a.after.playerId!==a.geometry.receiverId)return null;
  }
  if(a.kind==="finish"){
   const f=result.shots[ordinal],q=f?.evidence?.duelShot;ordinal++;
   if(!q||!["for","against"].includes(q.side)||q.side!==a.before.control||
    !finite(q.quality)||q.quality<0||q.quality>1||f.localShotOrdinal!==ordinal||
    a.localShotOrdinal!==ordinal||f.resolvedSeconds!==a.after.seconds||a.result!==q.outcome||
    q.scored!==(q.outcome==="goal"))return null;
   xg[q.side]+=q.quality;if(q.scored)score[q.side]++;
  }
  prior=a.after;
 }
 if(ordinal!==result.shots.length||prior.seconds!==result.terminal.seconds||
  prior.control!==result.terminal.control||prior.playerId!==result.terminal.playerId)return null;
 return {score,xg,shotCount:ordinal,result};
}
export function summarizeFirstHalf(config,initial,result){
 if(config?.halftimeCarryover!==undefined)return null;
 const period=summarizePeriod(config,initial,result,0,2700);
 if(!period)return null;
 const {score,xg,shotCount}=period,coveredSeconds=result.terminal.seconds;
 // Even a fully covered first half is not a 90-minute match.
 return {basis:"audited_first_half_prefix_not_authoritative_match",targetSeconds:5400,
  firstHalfTargetSeconds:2700,coveredSeconds,unmodeledSeconds:5400-coveredSeconds,
  firstHalfComplete:coveredSeconds===2700,fullMatchComplete:false,
  blocker:coveredSeconds===2700?"halftime_restart_not_modeled":result.stop,
  score,xg,shotCount,result};
}

// V63: the engine uses attack-relative coordinates (for attacks +y).
// The second-half physical pitch is the 180-degree rotation of this
// frame. Repositioning at the interval is not counted as in-play distance.
// No substitutions or physiological recovery are invented.
export function prepareSecondHalf(config,xi,initial,firstResult){
 if(config?.fullMatchPolicy!=="audited_half_prefix_v1"||config.halftimeCarryover!==undefined||
  !validGoalRestart(config)||!validFatiguePolicy(config)||
  !Array.isArray(xi)||xi.length!==11||new Set(xi.map(p=>p.playerId)).size!==11||
  config.players.length!==22||new Set(config.players.map(p=>p.id)).size!==22||
  !["for","against"].every(s=>config.players.filter(p=>p.side===s).length===11&&
    config.players.filter(p=>p.side===s&&p.isKeeper===true).length===1)||
  !config.players.filter(p=>p.side==="for").every(p=>xi.some(q=>q.playerId===p.id&&q.matchFitKnown===true&&finite(q.matchScore)))||
  initial?.seconds!==0||!["for","against"].includes(initial.control))return null;
 const center={x:config.width/2,y:config.length/2},firstKicker=config.players.find(p=>p.id===initial.playerId&&p.side===initial.control);
 if(!firstKicker||dist(firstKicker,center)>1e-8||
  config.players.some(p=>!finite(p.x)||!finite(p.y)||p.x<0||p.x>config.width||p.y<0||p.y>config.length||
   p.id!==firstKicker.id&&((p.side==="for"?1:-1)*(p.y-center.y)>0||p.side!==initial.control&&dist(p,center)<9.15)))return null;
 const first=summarizeFirstHalf(config,initial,firstResult);
 if(!first?.firstHalfComplete||firstResult.stop!=="episode_end"||
  !firstResult.terminalPositions.every(p=>finite(p.x)&&finite(p.y)))return null;
 const side=initial.control==="for"?"against":"for",k=config.kickoff[side];
 const players=config.players.map(p=>({...p,...(p.id===k.kickerId?center:
  p.id===k.receiverId?p.kickoffReceivePosition:p.restartPosition)}));
 const secondConfig={...config,players,halftimeCarryover:JSON.parse(JSON.stringify(firstResult.fatigue))};
 if(!initialFatigue(secondConfig))return null;
 const secondInitial={control:side,playerId:k.kickerId,seconds:2700};
 const halftime={basis:"scheduled_halftime_restart_not_live_play",seconds:2700,
  firstTerminal:{...firstResult.terminal},secondInitial,
  physicalPitchRotationDegrees:180,clockAdvanceSeconds:0,intervalRecoveryModel:"none",
  assignments:players.map((p,i)=>({id:p.id,from:{x:firstResult.terminalPositions[i].x,y:firstResult.terminalPositions[i].y},
    to:{x:p.x,y:p.y},readiness:firstResult.fatigue.players[i].readiness}))};
 return {first,secondConfig,secondInitial,halftime};
}
export function auditSecondHalf(config,xi,initial,firstResult,context={}){
 const ready=prepareSecondHalf(config,xi,initial,firstResult);
 if(!ready)return null;
 const {first,secondConfig,secondInitial,halftime}=ready;
 const result=resolveContinuousPlay(secondConfig,xi,secondInitial,5400,
  {...context,period:1,actionBudget:context.actionBudget??120});
 const second=summarizePeriod(secondConfig,secondInitial,result,2700,5400);
 if(!second)return null;
 const coveredSeconds=result.terminal.seconds,complete=coveredSeconds===5400;
 const add=(a,b)=>({for:a.for+b.for,against:a.against+b.against});
 const journal=buildMatchJournal(config,first,second,halftime);
 if(!journal)return null;
 return {basis:"audited_two_half_prefix_not_authoritative_match",targetSeconds:5400,
  coveredSeconds,unmodeledSeconds:5400-coveredSeconds,firstHalfComplete:true,secondHalfComplete:complete,
  fullMatchComplete:complete,blocker:complete?null:result.stop,
  score:add(first.score,second.score),xg:add(first.xg,second.xg),
  shotCount:first.shotCount+second.shotCount,
  halftime,first,second:{...second,coveredSeconds:coveredSeconds-2700},
  fatigue:result.fatigue,journal};
}

// V64: one chronological match journal, retaining the original local
// actions and local shot ordinals. Global references never overwrite
// the source evidence. The interval is a zero-clock administrative event.
export function buildMatchJournal(config,first,second,halftime){
 if(!first?.firstHalfComplete||first.coveredSeconds!==2700||
  halftime?.seconds!==2700||halftime.clockAdvanceSeconds!==0||
  halftime.physicalPitchRotationDegrees!==180||
  !Array.isArray(first.result?.actions)||!Array.isArray(second?.result?.actions)||
  !Array.isArray(first.result.shots)||!Array.isArray(second.result.shots)||
  !["for","against"].includes(halftime.secondInitial?.control)||
  halftime.secondInitial.seconds!==2700||
  JSON.stringify(halftime.firstTerminal)!==JSON.stringify(first.result.terminal))return null;
 const events=[],shots=[],score={for:0,against:0},xg={for:0,against:0};
 let lastSeconds=0;
 const same=(a,b)=>a?.seconds===b?.seconds&&a?.control===b?.control&&a?.playerId===b?.playerId;
 for(const [i,period] of [first,second].entries()){
  const half=i+1,source=period.result;
  if(i===1){
   events.push({id:"halftime",ordinal:events.length+1,kind:"halftime",half:0,seconds:2700,
    before:{...halftime.firstTerminal},after:{...halftime.secondInitial},score:{...score}});
  }
  let prior=i===0?source.actions[0]?.before:halftime.secondInitial,localShot=0;
  if(prior?.seconds!==i*2700)return null;
  for(const [j,a] of source.actions.entries()){
   if(!same(a.before,prior)||!finite(a.after?.seconds)||a.after.seconds<lastSeconds||a.after.seconds>half*2700)return null;
   const id="h"+half+":action:"+(j+1),entry={id,ordinal:events.length+1,half,kind:a.kind,
     startSeconds:a.before.seconds,seconds:a.after.seconds,actionIndex:j};
   if(a.kind==="finish"){
    localShot++;
    const f=source.shots[localShot-1],q=f?.evidence?.duelShot;
    if(f?.localShotOrdinal!==localShot||a.localShotOrdinal!==localShot||
      f.resolvedSeconds!==a.after.seconds||!["for","against"].includes(q?.side)||
      !finite(q.quality)||q.quality<0||q.quality>1||q.scored!==(q.outcome==="goal")||
      q.side!==a.before.control||q.outcome!==a.result)return null;
    const shotId="h"+half+":shot:"+localShot;
    xg[q.side]+=q.quality;
    if(q.scored)score[q.side]++;
    shots.push({id:shotId,ordinal:shots.length+1,half,localShotOrdinal:localShot,
      eventId:id,seconds:a.after.seconds,side:q.side,outcome:q.outcome,xg:q.quality,score:{...score}});
    entry.shotId=shotId;
   }
   if(a.sourceShotOrdinal!==undefined){
    const f=shots.find(s=>s.half===half&&s.localShotOrdinal===a.sourceShotOrdinal);
    if(!f||source.actions[j-1]?.localShotOrdinal!==a.sourceShotOrdinal||
      (a.kind==="restart"?f.outcome!=="goal":["goal_kick","goal_kick_setup"].includes(a.kind)?f.outcome!=="missed":true))return null;
    entry.sourceShotId=f.id;
   }
   events.push(entry);
   prior=a.after;lastSeconds=a.after.seconds;
  }
  if(!same(prior,source.terminal)||localShot!==source.shots.length)return null;
  if(i===0&&(lastSeconds!==2700||score.for!==first.score.for||score.against!==first.score.against))return null;
 }
 if(score.for!==first.score.for+second.score.for||score.against!==first.score.against+second.score.against||
   Math.abs(xg.for-first.xg.for-second.xg.for)>1e-8||Math.abs(xg.against-first.xg.against-second.xg.against)>1e-8)return null;
 return {basis:"ordered_two_half_match_journal",events,shots,score,xg,coveredSeconds:lastSeconds,
   physicalPitch:{width:config.width,length:config.length,firstHalfRotation:0,secondHalfRotation:180}};
}

 // V69: temporal coverage is not evidence of varied or realistic play.
 // Identify consecutive reciprocal passes to approximately fixed endpoints.
 // This is a diagnostic, not a rule that forbids legitimate recycling.
export function reciprocalPassRuns(actions,{minPasses=4,radius=.5}={}){
 if(!Array.isArray(actions)||!Number.isInteger(minPasses)||minPasses<4||!finite(radius)||radius<0)return null;
 const runs=[];let run=null;
 const flush=()=>{if(run&&run.count>=minPasses)runs.push({players:run.players,side:run.side,
  startSeconds:run.startSeconds,endSeconds:run.endSeconds,passes:run.count,
  durationSeconds:run.endSeconds-run.startSeconds});run=null;};
 for(const a of actions){
  const from=a?.before,to=a?.after,p=a?.ballPosition;
  if(a?.kind!=="pass"||a.result!=="received"||!["for","against"].includes(from?.control)||
   from.control!==to?.control||typeof from.playerId!=="string"||typeof to.playerId!=="string"||
   from.playerId===to.playerId||!finite(from.seconds)||!finite(to.seconds)||to.seconds<=from.seconds||
   !finite(p?.x)||!finite(p?.y)){flush();continue;}
  const canExtend=run&&run.side===from.control&&run.lastFrom===to.playerId&&run.lastTo===from.playerId&&
   run.endSeconds===from.seconds&&(!run.points.has(to.playerId)||dist(run.points.get(to.playerId),p)<=radius);
  if(!canExtend){flush();run={players:[from.playerId,to.playerId].sort(),side:from.control,
   startSeconds:from.seconds,count:0,points:new Map()};}
  if(!run.points.has(to.playerId))run.points.set(to.playerId,{x:p.x,y:p.y});
  run.lastFrom=from.playerId;run.lastTo=to.playerId;run.endSeconds=to.seconds;run.count++;
 }
 flush();return runs;
}

// Aggregate the audited action stream, separating the two halves. Count
// actions by completion time and never describe unmodeled time as play.
export function auditMatchDynamics(match){
 const covered=match?.coveredSeconds;
 if(!finite(covered)||covered<0||covered>5400)return null;
 // V71: also measure a verified first-half prefix, without inventing a
 // second half or treating an early blocker as improved match dynamics.
 const firstOnly=match.basis==="audited_first_half_prefix_not_authoritative_match";
 const first=firstOnly?match.result:match?.first?.result,second=firstOnly?null:match?.second?.result;
 if(!Array.isArray(first?.actions)||!Array.isArray(first?.shots))return null;
 let shots;
 if(firstOnly){
  if(covered>2700||first.terminal?.seconds!==covered||match.fullMatchComplete!==false||
   match.firstHalfComplete!==(covered===2700)||match.shotCount!==first.shots.length)return null;
  shots=first.shots.map(s=>({seconds:s.resolvedSeconds}));
 }else{
  if(covered<2700||!Array.isArray(second?.actions)||!Array.isArray(match.journal?.shots)||
   match.journal.coveredSeconds!==covered||first.terminal?.seconds!==2700||
   second.terminal?.seconds!==covered)return null;
  shots=match.journal.shots;
 }
 const actions=[...first.actions,...(second?.actions??[])],runs=[
  ...reciprocalPassRuns(first.actions).map(r=>({...r,half:1})),
  ...reciprocalPassRuns(second?.actions??[]).map(r=>({...r,half:2}))];
 const bins=Array.from({length:6},(_,i)=>({startSeconds:i*900,endSeconds:(i+1)*900,
  coveredSeconds:Math.max(0,Math.min(900,covered-i*900)),actions:0,shots:0,kinds:{}}));
 const at=t=>bins[Math.max(0,Math.min(5,Math.ceil(t/900)-1))];
 for(const a of actions){if(!finite(a.after?.seconds)||a.after.seconds<0||a.after.seconds>covered)return null;
  const b=at(a.after.seconds);b.actions++;b.kinds[a.kind]=(b.kinds[a.kind]??0)+1;}
 let lastShot=null;
 for(const shot of shots){if(!finite(shot.seconds)||shot.seconds<0||shot.seconds>covered)return null;
  at(shot.seconds).shots++;lastShot=Math.max(lastShot??0,shot.seconds);}
 const longest=runs.reduce((best,r)=>!best||r.durationSeconds>best.durationSeconds?r:best,null);
 return {basis:"audited_play_variation_diagnostic",coveredSeconds:covered,actions:actions.length,
  shots:shots.length,bins,lastShotSeconds:lastShot,
  secondsSinceLastShot:lastShot===null?covered:covered-lastShot,
  reciprocalRuns:runs.length,reciprocalPasses:runs.reduce((n,r)=>n+r.passes,0),
  reciprocalSeconds:runs.reduce((n,r)=>n+r.durationSeconds,0),longestReciprocalRun:longest};
}

// V99: describe the audited play interval, including partial trial runs.
// Player roles come from the supplied configuration, never player IDs.
export function auditTacticalVariation(config,match){
 const quality=auditMatchDynamics(match);
 if(!quality||!finite(config?.length)||config.length<=0||!Array.isArray(config.players))return null;
 const players=new Map(config.players.map(p=>[p.id,p]));
 if(players.size!==config.players.length)return null;
 const firstOnly=match.basis==="audited_first_half_prefix_not_authoritative_match";
 const periods=firstOnly?[match.result]:[match.first.result,match.second.result];
 const sides=Object.fromEntries(["for","against"].map(side=>[side,{
   completedPasses:0,keeperReceipts:0,advancedKeeperReceipts:0,shots:0,
   keeperRecoveryObservations:0,maximumObservedKeeperDepth:null,longestWithinHalfShotGapSeconds:0
 }]));
 for(const period of periods){
   const last={for:period.actions[0]?.before.seconds??0,against:period.actions[0]?.before.seconds??0};
   for(const a of period.actions){
     const side=a.before?.control;
     if(a.kind==="pass"&&a.result==="received"){
       const receiver=players.get(a.after?.playerId),row=sides[side];
       if(!row||!receiver||receiver.side!==side||!finite(a.ballPosition?.y))return null;
       row.completedPasses++;
       if(receiver.isKeeper){
         row.keeperReceipts++;
         const depth=side==="for"?a.ballPosition.y:config.length-a.ballPosition.y;
         if(depth>16.5)row.advancedKeeperReceipts++;
       }
     }
     if(a.kind==="finish"){
       const row=sides[side];if(!row)return null;
       row.shots++;
       row.longestWithinHalfShotGapSeconds=Math.max(row.longestWithinHalfShotGapSeconds,a.after.seconds-last[side]);
       last[side]=a.after.seconds;
     }
     for(const target of a.movement?.targets??[]){
       const player=players.get(target.id);
       if(!player?.isKeeper||!finite(target.from?.y))continue;
       const row=sides[player.side];if(!row)return null;
       const depth=player.side==="for"?target.from.y:config.length-target.from.y;
       row.maximumObservedKeeperDepth=Math.max(row.maximumObservedKeeperDepth??0,depth);
       if(target.slot==="keeper_shape_recovery")row.keeperRecoveryObservations++;
     }
   }
   for(const side of ["for","against"]){
     sides[side].longestWithinHalfShotGapSeconds=Math.max(sides[side].longestWithinHalfShotGapSeconds,period.terminal.seconds-last[side]);
   }
 }
 for(const row of Object.values(sides)){
   row.keeperReceiptShare=row.completedPasses?row.keeperReceipts/row.completedPasses:null;
 }
 return {basis:"audited_tactical_variation_diagnostic",coveredSeconds:quality.coveredSeconds,
   complete:match.fullMatchComplete===true,sides};
}

// V103: separate open play from penalties and distinguish the nominal
// shot prior from execution draws that actually occur after interception
// checks. These are simulated observations, not empirical xG estimates.
export function auditShotQuality(config,match){
 const q=auditMatchDynamics(match);
 if(!q||!finite(config?.width)||config.width<=0||!finite(config?.length)||config.length<=0)return null;
 const firstOnly=match.basis==="audited_first_half_prefix_not_authoritative_match";
 const periods=firstOnly?[match.result]:[match.first.result,match.second.result];
 const blank=()=>({shots:0,goals:0,saved:0,blocked:0,missed:0,executionDraws:0,initialRayContacts:0,missRayContacts:0,nominalPriorSum:0,drawPriorSum:0,
   distanceSum:0,openRayShareSum:0,openRaySamples:0,nearestDefenderSum:0,defenderSamples:0,unpressuredShots:0});
 const rows=()=>({all:blank(),openPlay:blank(),penalty:blank(),distance:{
   under8:blank(),from8to14:blank(),from14to20:blank(),atLeast20:blank()
 }});
 const sides={for:rows(),against:rows()};
 let count=0;
 for(const p of periods){
   if(!Array.isArray(p.shots))return null;
   const finishes=p.actions.filter(a=>a.kind==="finish");
   if(finishes.length!==p.shots.length)return null;
   for(const [i,f] of p.shots.entries()){
     const d=f.evidence?.duelShot,g=f.evidence?.geometry,a=finishes[i],draw=f.evidence?.randomDraws;
     const row=sides[d?.side],outcome=d?.outcome;
     if(!row||!["goal","saved","blocked","missed"].includes(outcome)||!finite(d.quality)||d.quality<0||d.quality>1||
       f.localShotOrdinal!==i+1||a.localShotOrdinal!==i+1||a.before.control!==d.side||
       a.result!==outcome||f.status!==outcome||d.scored!==(outcome==="goal")||f.resolvedSeconds!==a.after.seconds||
       ![0,1].includes(draw)||(outcome==="goal"||outcome==="missed")&&draw!==1||
       !finite(g?.origin?.x)||!finite(g?.origin?.y)||g.origin.x<0||g.origin.x>config.width||
       g.origin.y<0||g.origin.y>config.length)return null;
     const distance=dist(g.origin,{x:config.width/2,y:d.side==="for"?config.length:0});
     const penalty=g.basis==="nominal_law14_ground_penalty_not_calibrated";
     if(penalty){
       if(g.penaltyAward?.kind!=="penalty_awarded"||Math.abs(distance-11)>1e-8)return null;
     }else if(g.basis!=="simulated_ground_shot_geometry_not_calibrated"||
       !finite(g.goalDistance)||Math.abs(g.goalDistance-distance)>1e-8||
       !Number.isInteger(g.openRays)||!Number.isInteger(g.totalRays)||g.totalRays<1||g.openRays<1||g.openRays>g.totalRays||
       !(g.nearestDefenderDistance===null||finite(g.nearestDefenderDistance)&&g.nearestDefenderDistance>=0))return null;
     const contact=outcome==="saved"||outcome==="blocked";
     if(contact!==Boolean(g.firstContact)||contact&&draw===1&&g.execution!=="nominal_wide_miss_ray")return null;
     const bucket=distance<8?"under8":distance<14?"from8to14":distance<20?"from14to20":"atLeast20";
     for(const r of [row.all,penalty?row.penalty:row.openPlay,...(penalty?[]:[row.distance[bucket]])]){
       r.shots++;r[outcome==="goal"?"goals":outcome]++;r.nominalPriorSum+=d.quality;
       r.distanceSum+=distance;
       if(draw===1){r.executionDraws++;r.drawPriorSum+=d.quality;if(contact)r.missRayContacts++;}
       else r.initialRayContacts++;
       if(!penalty){
         r.openRaySamples++;r.openRayShareSum+=g.openRays/g.totalRays;
         if(g.nearestDefenderDistance!==null){
           r.defenderSamples++;r.nearestDefenderSum+=g.nearestDefenderDistance;
           if(g.nearestDefenderDistance>=4)r.unpressuredShots++;
         }
       }
     }
     count++;
   }
 }
 if(count!==q.shots||count!==match.shotCount||
   !["for","against"].every(side=>sides[side].all.goals===match.score?.[side]))return null;
 for(const side of Object.values(sides))for(const row of [side.all,side.openPlay,side.penalty,...Object.values(side.distance)]){
   row.conversion=row.shots?row.goals/row.shots:null;
   row.drawConversion=row.executionDraws?row.goals/row.executionDraws:null;
   row.meanDrawPrior=row.executionDraws?row.drawPriorSum/row.executionDraws:null;
   row.meanDistance=row.shots?row.distanceSum/row.shots:null;
   row.meanOpenRayShare=row.openRaySamples?row.openRayShareSum/row.openRaySamples:null;
   row.meanNearestDefenderDistance=row.defenderSamples?row.nearestDefenderSum/row.defenderSamples:null;
 }
 return {basis:"audited_shot_execution_diagnostic_not_calibrated",coveredSeconds:q.coveredSeconds,
   complete:match.fullMatchComplete===true,sides};
}
