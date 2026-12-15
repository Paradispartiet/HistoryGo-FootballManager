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
 return {basis:"audited_two_half_prefix_not_authoritative_match",targetSeconds:5400,
  coveredSeconds,unmodeledSeconds:5400-coveredSeconds,firstHalfComplete:true,secondHalfComplete:complete,
  fullMatchComplete:complete,blocker:complete?null:result.stop,
  score:add(first.score,second.score),xg:add(first.xg,second.xg),
  shotCount:first.shotCount+second.shotCount,
  halftime,first,second:{...second,coveredSeconds:coveredSeconds-2700},
  fatigue:result.fatigue};
}
