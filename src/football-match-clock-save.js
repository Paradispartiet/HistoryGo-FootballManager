import { buildMatchClockSchedule } from "./football-match-clock-schedule.js";

// Validate the complete manager-block snapshots persisted by the app.
// Simulation-only partial prefixes are intentionally not app save points.
// Do not infer a legacy clock from an invalid fine-clock session.
const pair=(v,integer=false)=>v&&["for","against"].every(k=>
  Number.isFinite(v[k])&&v[k]>=0&&(!integer||Number.isInteger(v[k])));
export function validateFineClockSave(session) {
  if(session?.matchClockVersion!==2||!Array.isArray(session.events)||
    !Array.isArray(session.timeline)||!Array.isArray(session.decisions)||
    !Array.isArray(session.minuteLog)||!pair(session.score,true)||
    !Number.isInteger(session.liveMinute))return false;
  const schedule=buildMatchClockSchedule(session.events.length,2);
  if(!schedule||session.events.some(e=>!e||typeof e.id!=="string"))return false;
  const phase=session.phase;
  const index=phase==="pre_match"?-1:["event_1","event_2","event_3","final_playback"].indexOf(phase);
  if(index===-1&&phase!=="pre_match")return false;
  const expectedCount=[0,4,9,14,18][index+1];
  if(session.timeline.length!==expectedCount||session.decisions.length!==Math.max(0,index))return false;
  const end=expectedCount?schedule[expectedCount-1].range.to:0;
  const start=index>0?[20,45,70][index-1]:0;
  if(session.liveMinute<start||session.liveMinute>end)return false;
  const score={for:0,against:0};
  const specialist=session.fineClockSpecialistsVersion===1;
  for(let i=0;i<expectedCount;i++){
    const p=session.timeline[i],planned=schedule[i];
    if(!p||p.segment!==i||p.range?.from!==planned.range.from||p.range?.to!==planned.range.to||
      p.clockBlock!==planned.block||p.endsManagerBlock!==planned.endsBlock||
      !pair(p.expectedGoals)||!pair(p.sampledShotXg)||
      !Number.isInteger(p.goalsFor)||p.goalsFor<0||!Number.isInteger(p.goalsAgainst)||p.goalsAgainst<0||
      !pair(p.scoreAfter,true))return false;
    if(p.xgBasis!==(specialist?"opportunity_budget_plus_dedicated_shot_xg":"open_play_opportunity_budget_not_sampled_shot_xg"))return false;
    if(specialist&&(!pair(p.nonDedicatedBudgetXg)||!pair(p.dedicatedShotXg)||
      ["for","against"].some(k=>Math.abs(p.expectedGoals[k]-p.nonDedicatedBudgetXg[k]-p.dedicatedShotXg[k])>1e-9)))return false;
    score.for+=p.goalsFor;score.against+=p.goalsAgainst;
    if(p.scoreAfter.for!==score.for||p.scoreAfter.against!==score.against)return false;
  }
  if(score.for!==session.score.for||score.against!==session.score.against)return false;
  const logScore={for:0,against:0};
  const shotXg=schedule.map(()=>({for:0,against:0}));
  let last=0;
  for(const entry of session.minuteLog){
    const minute=entry?.minute;
    if(!Number.isInteger(minute)||minute<last||minute>end||!pair(entry.scoreAfter,true))return false;
    last=minute;
    if(entry.type==="goal"||entry.type==="chance"){
      if(!["for","against"].includes(entry.side)||minute<1||!Number.isFinite(entry.quality)||entry.quality<0||entry.quality>1)return false;
      shotXg[Math.floor((minute-1)/5)][entry.side]+=entry.quality;
      if(entry.type==="goal")logScore[entry.side]++;
    }
    if(entry.scoreAfter.for!==logScore.for||entry.scoreAfter.against!==logScore.against)return false;
  }
  if(logScore.for!==score.for||logScore.against!==score.against)return false;
  return session.timeline.every((p,i)=>["for","against"].every(k=>Math.abs(p.sampledShotXg[k]-shotXg[i][k])<1e-9));
}
