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
  const localLogs=schedule.map(()=>[]);
  let last=0;
  for(const entry of session.minuteLog){
    const minute=entry?.minute;
    if(!Number.isInteger(minute)||minute<last||minute>end||!pair(entry.scoreAfter,true))return false;
    last=minute;
    if(entry.type==="goal"||entry.type==="chance"){
      if(!["for","against"].includes(entry.side)||minute<1||!Number.isFinite(entry.quality)||entry.quality<0||entry.quality>1)return false;
      const segment=Math.floor((minute-1)/5);
      shotXg[segment][entry.side]+=entry.quality;
      if(entry.localShotOrdinal!==undefined)localLogs[segment].push(entry);
      if(entry.type==="goal")logScore[entry.side]++;
    }
    if(entry.scoreAfter.for!==logScore.for||entry.scoreAfter.against!==logScore.against)return false;
  }
  if(logScore.for!==score.for||logScore.against!==score.against)return false;
  return session.timeline.every((p,i)=>{
    if(!["for","against"].every(k=>Math.abs(p.sampledShotXg[k]-shotXg[i][k])<1e-9))return false;
    const ep=p.tacticalPhase?.evidence?.localBallEpisode,rows=localLogs[i];
    if(![10,11,12,13,14,15].includes(ep?.policyVersion))return rows.length===0;
    if(!specialist||!Array.isArray(ep.shots)||ep.shots.length>4||rows.length!==ep.shots.length||
      !Array.isArray(ep.actions)||ep.actions.filter(a=>a.kind==="finish").length!==rows.length)return false;
    if(ep.policyVersion===15&&(!ep.continuity||ep.continuity.checkpoint!==null||
      !Number.isInteger(ep.continuity.steps)||ep.continuity.steps<1||ep.continuity.steps>120||
      ep.continuity.coveredSeconds!==ep.terminal.seconds-ep.initial.seconds))return false;
    const source=p.tacticalPhase?.evidence?.penaltyShot||p.tacticalPhase?.evidence?.duelShot;
    const total={for:0,against:0};
    if(source){if(!["for","against"].includes(source.side)||!Number.isFinite(source.quality))return false;
      total[source.side]+=source.quality;}
    let prior=ep.initial?.seconds,draws=0;
    if(!Number.isFinite(prior))return false;
    const actions=ep.actions.filter(a=>a.kind==="finish");
    for(let j=0;j<rows.length;j++){
      const f=ep.shots[j],q=f?.evidence?.duelShot,row=rows[j],a=actions[j],release=f?.evidence?.geometry?.releaseSeconds,finish=f?.resolvedSeconds;
      if(!q||!["for","against"].includes(q.side)||!Number.isFinite(q.quality)||q.quality<0||q.quality>1||
        f.localShotOrdinal!==j+1||a.localShotOrdinal!==j+1||row.localShotOrdinal!==j+1||row.duelShot!==true||
        row.minute!==p.range.to||!Number.isFinite(release)||!Number.isFinite(finish)||release<=prior||finish<release||
        finish>ep.terminal?.seconds||row.localShotSeconds!==release||row.localResolvedSeconds!==finish||
        row.side!==q.side||row.quality!==q.quality||(row.type==="goal")!==q.scored||
        a.before?.control!==q.side||a.after?.seconds!==finish||a.result!==q.outcome||
        ![0,1].includes(f.evidence.randomDraws))return false;
      prior=finish;total[q.side]+=q.quality;draws+=f.evidence.randomDraws;
    }
    return draws===ep.randomDraws&&["for","against"].every(k=>Math.abs(total[k]-p.dedicatedShotXg[k])<1e-9);
  });
}


// Validate the terminal overlay separately from the normal clock snapshot.
// No official result is accepted until competition adjudication exists.
export function validateAbandonedMatchSave(session) {
  const a=session?.abandonment;
  if(!a||a.reason!=="below_minimum_players"||a.adjudication!=="pending"||
      a.playersRemaining!==6||typeof a.playerId!=="string"||!a.playerId||
      !Number.isInteger(a.minute)||a.minute<=0||a.minute>=90||
      a.minute!==session.liveMinute||session.pendingMatchInjury||
      !/^event_[1-9][0-9]*$/.test(session.phase||"")||
      !Array.isArray(session.events)||Number(session.phase.slice(6))>session.events.length||
      typeof session.id!=="string"||!session.id||
      !Array.isArray(session.timeline)||!session.timeline.length||
      session.timeline.at(-1)?.range?.to!==a.minute||
      !pair(session.score,true)||!Array.isArray(session.lineupSnapshot)||
      session.lineupSnapshot.length!==6||!Array.isArray(session.playedPlayers)||
      !Array.isArray(session.injuryWithdrawals)||!Array.isArray(session.minuteLog))return false;
  if(session.matchClockVersion===2&&!validateFineClockSave(session))return false;
  const lineup=session.lineupSnapshot;
  const ids=lineup.map(p=>p?.playerId);
  if(ids.some(id=>typeof id!=="string"||!id||id===a.playerId)||new Set(ids).size!==6)return false;
  const played=session.playedPlayers;
  const playedIds=played.map(p=>p?.playerId);
  if(new Set(playedIds).size!==played.length||played.some(p=>
    typeof p?.playerId!=="string"||!p.playerId||
    !Number.isInteger(p.from)||!Number.isInteger(p.to)||
    p.from<0||p.from>=p.to||p.to>a.minute))return false;
  if([...ids,a.playerId].some(id=>!played.some(p=>p.playerId===id&&p.to===a.minute)))return false;
  const withdrawals=session.injuryWithdrawals.filter(e=>e?.playerId===a.playerId);
  if(withdrawals.length!==1||withdrawals[0].minute!==a.minute||
      !Number.isInteger(withdrawals[0].injury?.weeksOut)||withdrawals[0].injury.weeksOut<1||
      withdrawals[0].replacementId)return false;
  if(session.injuryWithdrawals.some(e=>!Number.isInteger(e?.minute)||e.minute<=0||e.minute>a.minute))return false;
  if(session.minuteLog.some(e=>!Number.isInteger(e?.minute)||e.minute<0||e.minute>a.minute))return false;
  const last=session.minuteLog.at(-1);
  return last?.type==="injury"&&last.minute===a.minute&&
    last.scoreAfter?.for===session.score.for&&last.scoreAfter?.against===session.score.against;
}
