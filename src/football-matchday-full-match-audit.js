import {resolveContinuousPlay} from "./football-matchday-local-space.js";
import {validFatiguePolicy,validateFatigueSummary} from "./football-matchday-local-fatigue.js";
// V36: first-half coverage audit. It must never convert an incomplete
// local simulation into a finished match or advance through unknown time.
const finite=Number.isFinite,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function auditFirstHalf(config,xi,initial,context={}){
 if(config?.fullMatchPolicy!=="audited_half_prefix_v1"||!validFatiguePolicy(config)||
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
export function summarizeFirstHalf(config,initial,result){
 if(initial?.seconds!==0||!Array.isArray(result?.actions)||!Array.isArray(result.shots)||
  !finite(result.terminal?.seconds)||result.terminal.seconds<0||result.terminal.seconds>2700||
  !Array.isArray(result.terminalPositions)||result.terminalPositions.length!==config.players.length||
  !result.terminalPositions.every((p,i)=>p.id===config.players[i].id&&
    ((p.x===null&&p.y===null)||(finite(p.x)&&finite(p.y)&&p.x>=0&&p.x<=config.width&&p.y>=0&&p.y<=config.length)))||
  !validateFatigueSummary(result.fatigue,result.actions,0,result.terminal.seconds,config))return null;
 let prior=initial,ordinal=0;
 const score={for:0,against:0},xg={for:0,against:0};
 for(const a of result.actions){
  if(a.before?.seconds!==prior.seconds||a.before?.control!==prior.control||a.before?.playerId!==prior.playerId||
    !finite(a.after?.seconds)||a.after.seconds<prior.seconds||a.after.seconds>2700)return null;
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
 const coveredSeconds=result.terminal.seconds;
 // Even a fully covered first half is not a 90-minute match.
 return {basis:"audited_first_half_prefix_not_authoritative_match",targetSeconds:5400,
  firstHalfTargetSeconds:2700,coveredSeconds,unmodeledSeconds:5400-coveredSeconds,
  firstHalfComplete:coveredSeconds===2700,fullMatchComplete:false,
  blocker:coveredSeconds===2700?"halftime_restart_not_modeled":result.stop,
  score,xg,shotCount:ordinal,result};
}
