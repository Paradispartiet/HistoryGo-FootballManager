import {validateFatigueSummary} from "./football-matchday-local-fatigue.js";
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
    if(![10,11,12,13,14,15,16,17,18,19,20,21,22].includes(ep?.policyVersion))return rows.length===0;
    if(!specialist||!Array.isArray(ep.shots)||ep.shots.length>4||rows.length!==ep.shots.length||
      !Array.isArray(ep.actions)||ep.actions.filter(a=>a.kind==="finish").length!==rows.length)return false;
    if(ep.policyVersion>=15&&(!ep.continuity||ep.continuity.checkpoint!==null||
      !Number.isInteger(ep.continuity.steps)||ep.continuity.steps<1||ep.continuity.steps>120||
      ep.continuity.coveredSeconds!==ep.terminal.seconds-ep.initial.seconds))return false;
    if(ep.policyVersion>=16){
      const used=new Set();
      for(const a of ep.actions.filter(a=>a.kind==="restart")){
        const f=ep.shots[a.sourceShotOrdinal-1],z=a.geometry;
        if(!f||f.status!=="goal"||used.has(a.sourceShotOrdinal)||a.before?.control!=="unknown"||
          a.before.seconds!==f.resolvedSeconds||z?.goalSeconds!==f.resolvedSeconds||
          z.scoringSide!==f.side||z.restartSide===f.side||a.after?.control!==z.restartSide||
          z.receiverId!==a.after.playerId||z.releaseSeconds<=z.goalSeconds||
          z.arrivalSeconds<=z.releaseSeconds||z.arrivalSeconds!==a.after.seconds||
          z.randomDraws!==0||!Array.isArray(z.clearance)||z.clearance.some(q=>!(q.margin>0)))return false;
        const idx=ep.actions.indexOf(a);
        if(ep.actions[idx-1]?.kind!=="finish"||ep.actions[idx-1].localShotOrdinal!==a.sourceShotOrdinal)return false;
        used.add(a.sourceShotOrdinal);
      }
    }
    if(ep.policyVersion>=17){
      for(const a of ep.actions){
        if(a.result!=="controlled_after_contest"){if(a.contestResolution)return false;continue;}
        const z=a.contestResolution;
        if(a.kind!=="loose_ball"||a.before?.control!=="loose"||!a.contestId||
          z?.basis!=="nominal_stationary_contested_ground_access"||z.randomDraws!==0||
          !Number.isFinite(z.startSeconds)||z.startSeconds<a.before.seconds||z.endSeconds!==a.after.seconds||
          z.endSeconds<=z.startSeconds||z.endSeconds-z.startSeconds>1+1e-8||
          z.winnerId!==a.after.playerId||z.winnerSide!==a.after.control||
          !["for","against"].includes(z.winnerSide)||!Array.isArray(z.candidates)||!Array.isArray(z.positions)||
          z.candidates.length!==z.positions.length||new Set(z.candidates.map(q=>q.id)).size!==z.candidates.length||
          !z.candidates.some(q=>q.id===z.winnerId&&q.side===z.winnerSide&&q.eligible&&
            Math.abs(q.centerSeconds+z.settleSeconds-(z.endSeconds-z.startSeconds))<1e-8)||
          z.candidates.some(q=>q.id!==z.winnerId&&!(q.accessSeconds>z.endSeconds-z.startSeconds)))return false;
      }
    }
    if(ep.policyVersion>=18){
      for(let i=0;i<ep.actions.length;i++){
        const a=ep.actions[i];
        if(a.kind!=="throw_in")continue;
        const prior=ep.actions[i-1],pass=ep.actions[i-2],z=a.geometry,b=prior?.boundary;
        if(prior?.kind!=="loose_ball"||prior.result!=="out_of_play"||pass?.kind!=="pass"||
          pass.result!=="unresolved_receipt"||pass.geometry?.firstContact||
          b?.basis!=="whole_ball_touchline_clear_roll"||b.lastTouch?.id!==pass.before.playerId||
          b.lastTouch.side!==pass.before.control||b.seconds!==prior.after.seconds||
          z?.basis!=="nominal_legal_short_throw_clear_receipt"||JSON.stringify(z.boundary)!==JSON.stringify(b)||
          a.before.control!=="loose"||a.before.seconds!==b.seconds||
          !["for","against"].includes(z.restartSide)||z.restartSide===b.lastTouch.side||
          a.after.control!==z.restartSide||a.after.playerId!==z.receiverId||z.throwerId===z.receiverId||
          !(z.releaseSeconds>b.seconds&&z.arrivalSeconds>z.releaseSeconds)||z.arrivalSeconds!==a.after.seconds||
          z.randomDraws!==0||!Array.isArray(b.margins)||!b.margins.length||b.margins.some(q=>!(q.margin>0))||
          !Array.isArray(z.clearance)||z.clearance.some(q=>!(q.margin>0)))return false;
      }
    }
    if(ep.policyVersion>=19){
      for(let i=0;i<ep.actions.length;i++){
        const a=ep.actions[i];
        if(!["goal_kick","corner_kick"].includes(a.kind))continue;
        const prior=ep.actions[i-1],pass=ep.actions[i-2],z=a.geometry,b=prior?.boundary;
        if(prior?.kind!=="loose_ball"||prior.result!=="out_of_play"||pass?.kind!=="pass"||
          pass.result!=="unresolved_receipt"||pass.geometry?.firstContact||
          b?.basis!=="whole_ball_goal_line_clear_roll"||b.lastTouch?.id!==pass.before.playerId||
          b.lastTouch.side!==pass.before.control||b.seconds!==prior.after.seconds||
          !["for","against"].includes(b.defendingSide)||
          a.kind!==(b.defendingSide===b.lastTouch.side?"corner_kick":"goal_kick")||
          z?.basis!=="nominal_goal_line_short_restart"||z.kind!==a.kind||JSON.stringify(z.boundary)!==JSON.stringify(b)||
          a.before.control!=="loose"||a.before.seconds!==b.seconds||
          !["for","against"].includes(z.restartSide)||z.restartSide===b.lastTouch.side||
          a.after.control!==z.restartSide||a.after.playerId!==z.receiverId||z.kickerId===z.receiverId||
          !(z.releaseSeconds>b.seconds&&z.arrivalSeconds>z.releaseSeconds)||z.arrivalSeconds!==a.after.seconds||
          z.randomDraws!==0||!Array.isArray(b.margins)||!b.margins.length||b.margins.some(q=>!(q.margin>0))||
          !Array.isArray(z.clearance)||z.clearance.some(q=>!(q.margin>0)))return false;
      }
    }
    if(ep.policyVersion>=20){
      for(let i=0;i<ep.actions.length;i++){
        const a=ep.actions[i],f=a.geometry?.foul;
        if(a.result==="holding_foul"){
          if(a.kind!=="defensive_duel"||f?.basis!=="simulated_explicit_holding_contact"||
            !["direct_free_kick","penalty_awarded"].includes(f.kind)||
            f.victimId!==a.before.playerId||f.awardedSide!==a.before.control||
            !["for","against"].includes(f.offenderSide)||f.offenderSide===f.awardedSide||
            f.holdContact?.unitIds?.length!==1||f.holdContact.unitIds[0]!==f.offenderId||
            f.holdContact.seconds!==f.seconds||f.seconds!==a.after.seconds||f.seconds<a.before.seconds||
            a.after.control!=="unknown"||a.after.playerId!==null||f.ballContactBeforeHold!==false||f.randomDraws!==0)return false;
          const next=ep.actions[i+1];
          if(f.kind==="penalty_awarded"?(next?(ep.policyVersion<21||next.kind!=="penalty_setup"):ep.stop!=="penalty_awarded"):
            (next?next.kind!=="free_kick":ep.stop!=="free_kick_awarded"))return false;
        }else if(a.kind==="free_kick"){
          const p=ep.actions[i-1],z=a.geometry;
          if(p?.result!=="holding_foul"||p.geometry?.foul?.kind!=="direct_free_kick"||
            JSON.stringify(z?.foul)!==JSON.stringify(p.geometry.foul)||
            z.basis!=="nominal_direct_free_kick_short_receipt"||a.before.control!=="unknown"||
            a.before.seconds!==f?.seconds||a.after.control!==f.awardedSide||a.after.playerId!==z.receiverId||
            !(z.releaseSeconds>f.seconds&&z.arrivalSeconds>z.releaseSeconds)||z.arrivalSeconds!==a.after.seconds||
            z.kickerId!==f.victimId||z.kickerId===z.receiverId||z.randomDraws!==0||
            !Array.isArray(z.clearance)||z.clearance.some(q=>!(q.margin>0)))return false;
        }else if(a.kind==="penalty_setup"){
          const prior=ep.actions[i-1],next=ep.actions[i+1],z=a.geometry,b=prior?.geometry?.foul;
          if(ep.policyVersion<21||prior?.result!=="holding_foul"||b?.kind!=="penalty_awarded"||
            z?.basis!=="nominal_law14_penalty_setup"||JSON.stringify(z.award)!==JSON.stringify(b)||
            a.before.control!=="unknown"||a.before.seconds!==b.seconds||a.after.control!==b.awardedSide||
            z.side!==b.awardedSide||z.kickerId!==b.victimId||a.after.playerId!==z.kickerId||
            z.readySeconds!==a.after.seconds||!(z.releaseSeconds>z.readySeconds&&z.readySeconds>b.seconds)||
            z.randomDraws!==0||!Array.isArray(z.assignments)||z.assignments.some(p=>p.readySeconds>z.readySeconds)||
            !Array.isArray(z.clearance)||z.clearance.some(p=>!(p.margin>0))||
            next?.kind!=="finish"||next.before.playerId!==z.kickerId||next.before.seconds!==z.readySeconds||
            next.geometry?.basis!=="nominal_law14_ground_penalty_not_calibrated"||
            JSON.stringify(next.geometry.penaltyAward)!==JSON.stringify(b)||
            next.geometry.releaseSeconds!==z.releaseSeconds||next.geometry.quality!==.75)return false;
        }else if(a.kind==="finish"&&a.geometry?.penaltyAward){
          if(ep.policyVersion<21||ep.actions[i-1]?.kind!=="penalty_setup")return false;
        }else if(f)return false;
      }
    }
    if(ep.policyVersion===22&&!validateFatigueSummary(ep.fatigue,ep.actions,ep.initial?.seconds,ep.terminal?.seconds))return false;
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
