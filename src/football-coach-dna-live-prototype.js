// Coach AI 2.4: deterministic proposals at a fully revealed manager pause.
// Canonical engines own all effects. No RNG, save writes or clock advancement.
import { currentMatchMinute, getSessionEventIndex, applyMatchPlanChange,
  applyMatchdaySubstitution, resolveMatchdayDecision } from "./football-matchday-engine.js";
import { buildMatchClockSchedule, nextMatchClockBlock } from "./football-match-clock-schedule.js";
import { readGameState, evaluatePlanForGameState } from "./football-match-plan.js";
import { prepareOpponentAdvice } from "./football-manager-opponent-advisor.js";
import { liveLoadAdvice, applyMatchLoad, returnToPlayAdvice, isInjured } from "./football-player-condition.js";
import { availableSubstitutions, evaluateSubstitution } from "./football-substitutions.js";

export const COACH_LIVE_VERSION="coach-dna-live-prototype.v1";
const policy={
  "knutsen-glimt":{claims:["K02","K03","K04","K05"],
    metrics:["pressScore","buildUpScore","widthScore","restDefenseScore","depthScore"],
    plans:["positional_overloads","counter_press_recovery","wide_fast_433"]},
  "eggen-rbk-1990s":{claims:["E02","E03","E04","E05"],
    metrics:["depthScore","roleFitAverage","balanceScore","widthScore","buildUpScore"],
    plans:["wide_fast_433","positional_overloads","counter_press_recovery"]}
};
const text=x=>typeof x==="string"&&x.trim().length>0;
const score=x=>Number.isFinite(x)&&x>=0&&x<=100;
const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const stable=(a,b)=>a<b?-1:a>b?1:0;
const dims=["balanceScore","widthScore","depthScore","buildUpScore","pressScore","restDefenseScore"];
const toneRank={positive:2,neutral:1,negative:0};
const fitStatuses=new Set(["perfekt","god","brukbar"]);
const key=rows=>JSON.stringify([...rows].sort((a,b)=>stable(a[0],b[0])));
const uniqueIds=xs=>Array.isArray(xs)&&xs.every(text)&&new Set(xs).size===xs.length;

export function planCoachLiveMatch(profileId,input={}) {
  if(!Object.hasOwn(policy,profileId))throw new RangeError("Unknown coach profile");
  const {saveId,fixtureId,revision,session,sessionId,paused,tactics,allowedPlanIds,
    allowedOptionIds,lockedPlayerIds,allowedSubstituteIds,conditions,loadIntensity,maxIntensity,evaluatePlan,players,roles}=input;
  if(!text(saveId)||!text(fixtureId)||!text(sessionId)||!int(revision,0,Number.MAX_SAFE_INTEGER))
    throw new TypeError("Missing save, fixture, session or revision");
  const base={version:COACH_LIVE_VERSION,profileId,saveId,fixtureId,sessionId,revision,execution:false};
  const stop=(status,reason,extra={})=>({...base,status,reason,proposal:null,...extra});
  if(paused!==true||session?.id!==sessionId||(session.opponent?.fixtureId??session.opponent?.matchId)!==fixtureId||
    (session.opponent?.fixtureId&&session.opponent?.matchId&&session.opponent.fixtureId!==session.opponent.matchId)||
    session.matchClockVersion!==2||session.abandonment||session.pendingMatchInjury||session.emergencyVacancy||
    !Array.isArray(session.timeline)||!Array.isArray(session.events)||session.events.length!==3||
    !Array.isArray(session.planChanges)||!Array.isArray(session.substitutions)||!Array.isArray(session.decisions))
    return stop("manual-review","Krever aktiv, pauset V2-kamp uten uavklart skade eller kampavbrudd.");
  const schedule=buildMatchClockSchedule(3,2), index=getSessionEventIndex(session);
  const played=session.timeline.length, last=session.timeline.at(-1);
  // A whole revealed manager block, not an unseen calculated period. Reject
  // malformed prefixes and previously answered manager events.
  if(index===null||session.decisions.length!==index||!schedule[played-1]?.endsBlock||
    schedule[played-1]?.managerEventIndex!==index||!nextMatchClockBlock(schedule,session.timeline)||
    session.liveMinute!==currentMatchMinute(session)||session.liveMinute!==last?.range?.to||
    !int(session.liveMinute,1,89))
    return stop("await-reveal","Vent til neste fullstendig viste managerpause.");
  const minute=session.liveMinute, event=session.events[index], game=readGameState(session);
  if(!int(session.score?.for,0,100)||!int(session.score?.against,0,100)||
    session.score.for!==last.scoreAfter?.for||session.score.against!==last.scoreAfter?.against||
    !text(event?.id)||!uniqueIds(event.options?.map(o=>o?.id))||
    !uniqueIds(allowedOptionIds)||allowedOptionIds.some(id=>!event.options.some(o=>o.id===id)))
    return stop("insufficient-evidence","Ugyldig stilling eller hendelsesvalg.");
  const recent=session.timeline.slice(-2);
  const activePlan=session.selectedTacticId;
  const repeatedLoss=recent.length===2&&recent.every(r=>r.tacticalPhase?.situation==="high_press_vs_build_up"&&
    r.tacticalPhase.planId===activePlan&&r.tacticalPhase.status==="turnover");
  const report={minute,eventId:event.id,eventTitle:event.title,gameState:game.state,score:{...game.score},
    playedSegments:played,lastPhase:last.tacticalPhase?.situation??null,lastPhaseStatus:last.tacticalPhase?.status??null,
    opponentId:session.opponent.id,opponentAdjustmentId:session.opponent.adjustmentId??null,
    observedRepeatedBuildUpLoss:repeatedLoss, recentPeriods:recent.map(r=>({segment:r.segment,
      range:r.range,goalsFor:r.goalsFor,goalsAgainst:r.goalsAgainst,chances:r.chances,
      situation:r.tacticalPhase?.situation??null,status:r.tacticalPhase?.status??null})),
    claimIds:[...policy[profileId].claims]};
  const rows=session.lineupSnapshot, tp=session.teamFitSnapshot?.tacticalProfile;
  if(!Array.isArray(rows)||rows.length!==11||!uniqueIds(rows.map(r=>r.playerId))||
    !uniqueIds(rows.map(r=>r.slotId))||rows.some(r=>!text(r.roleId)||!text(r.position)||!int(r.onFrom,0,minute))||
    !dims.every(k=>score(tp?.[k]))||!score(tp?.roleFitAverage)||!score(maxIntensity)||
    !Number.isFinite(loadIntensity)||loadIntensity<0.6||loadIntensity>1.6||
    !uniqueIds(lockedPlayerIds)||!uniqueIds(allowedSubstituteIds)||!Array.isArray(conditions)||
    !uniqueIds(conditions.map(c=>c?.playerId)))
    return stop("insufficient-evidence","Mangler gyldig lag-, belastnings- eller handlingsgrunnlag.",{report});
  const byId=new Map(conditions.map(c=>[c.playerId,c]));
  const validCondition=c=>c&&score(c.load)&&int(c.returnWeeks,0,10000)&&
    (c.injury===null||int(c.injury?.weeksOut,1,10000));
  if(rows.some(r=>!validCondition(byId.get(r.playerId))||isInjured(byId.get(r.playerId))))
    return stop("manual-review","Ukjent fysisk status eller skadd spiller på banen.",{report});
  const load=liveLoadAdvice(conditions,{lineup:rows,minute,intensity:loadIntensity});
  // A delegated manager cannot wait until a return limit has already expired:
  // the next available decision may be 20–25 minutes away. The canonical
  // schedule and condition engine own both quantities.
  const nextPause=nextMatchClockBlock(schedule,session.timeline).at(-1).range.to;
  const untilPause=nextPause-minute;
  const urgent=load.filter(r=>r.loadAtFullTime>95||
    (r.returnAdvice&&r.returnAdvice.remainingMinutes<untilPause));
  const blockedLoad=urgent.length>0;
  const bench=availableSubstitutions(session), changes=[];
  // This adapter permits only one substitution per revealed pause. If two
  // returning players need immediate removal, do not delegate past the pause.
  if(urgent.length>1)return stop("manual-review","Flere spillere krever samtidig belastningsvern. Du overtar.",{report,load});
  const locked=new Set(lockedPlayerIds);
  if(bench.remaining>0&&!session.substitutions.some(s=>s.minute===minute)) {
    for(const out of rows) {
      if(locked.has(out.playerId))continue;
      const warning=load.find(r=>r.playerId===out.playerId);
      const isUrgent=urgent.some(r=>r.playerId===out.playerId);
      for(const incoming of bench.bench) {
        if(!allowedSubstituteIds.includes(incoming.playerId)||locked.has(incoming.playerId))continue;
        const c=byId.get(incoming.playerId);
        if(!validCondition(c)||isInjured(c)||returnToPlayAdvice(c,{intensity:loadIntensity}).recommendedMinutes<90-minute)continue;
        const loadAfter=applyMatchLoad([c],{played:[{playerId:c.playerId,minutes:90-minute}],intensity:loadIntensity})[0]?.load;
        if(!score(loadAfter)||loadAfter>95)continue;
        const slotFit=incoming.fitBySlot?.[out.slotId];
        if(!score(slotFit?.positionFit)||slotFit.positionFit<60||!score(slotFit?.roleFit))continue;
        const sub=evaluateSubstitution({session,outPlayerId:out.playerId,inPlayerId:incoming.playerId,minute,gameState:game.state});
        if(!sub||sub.misusePenalty!==0||sub.matchScoreAfter<55||!Number.isFinite(sub.improvement)||
          (!isUrgent&&(sub.tiredness<0.5||sub.improvement<0.15)))continue;
        changes.push({kind:"substitution",outPlayerId:out.playerId,inPlayerId:incoming.playerId,urgent:isUrgent,
          loadWarning:warning??null,incomingProjectedLoad:loadAfter,assessment:sub});
      }
    }
  }
  changes.sort((a,b)=>Number(b.urgent)-Number(a.urgent)||
    (b.loadWarning?.loadAtFullTime??0)-(a.loadWarning?.loadAtFullTime??0)||
    b.assessment.improvement-a.assessment.improvement||stable(a.outPlayerId,b.outPlayerId)||stable(a.inPlayerId,b.inPlayerId));
  if(blockedLoad&&!changes.some(x=>x.urgent))
    return stop("manual-review","Belastningsgrense nådd; ingen verifisert lovlig erstatning.",{report,load});
  const p=policy[profileId], planChoices=[];
  // No second autonomous plan controller when the engine already owns one.
  // Evaluate the currently ACTIVE lineup, including earlier substitutes.
  if(uniqueIds(tactics?.map(t=>t.id))&&uniqueIds(allowedPlanIds)&&
    allowedPlanIds.every(id=>tactics.some(t=>t.id===id))&&typeof evaluatePlan==="function"&&
    Array.isArray(players)&&uniqueIds(players.map(p=>p?.id))&&Array.isArray(roles)&&uniqueIds(roles.map(r=>r?.id))&&
    rows.every(r=>players.some(p=>p.id===r.playerId)&&roles.some(role=>role.id===r.roleId))&&
    bench.bench.every(r=>players.some(p=>p.id===r.playerId))&&!session.autonomousPlanScenario&&!input.lockPlan&&
    !session.planChanges.some(c=>c.atSegment===played)&&!blockedLoad) {
    const current=tactics.find(t=>t.id===session.selectedTacticId);
    const stored=session.activePlanSnapshot||session.tacticSnapshot;
    const validPlan=t=>t?.formation===session.selectedFormationId&&score(t.intensity)&&
      prepareOpponentAdvice({fixture:{fixtureId,isCurrent:true,homeAway:session.opponent.homeAway,opponent:session.opponent},plan:t});
    const lineupKey=key(rows.map(r=>[r.slotId,r.playerId,r.roleId,r.position]));
    const getFit=t=>{
      try{
        const f=evaluatePlan(t);
        if(f?.completeCount!==11||f.totalSlots!==11||f.duplicatePlayers?.length!==0||!score(f.teamScore)||
          !dims.every(k=>score(f.metrics?.[k]))||!Array.isArray(f.assignments)||f.assignments.length!==11||
          f.assignments.some(a=>!a?.isComplete||!fitStatuses.has(a.fit?.status)||
            !Array.isArray(a.role?.validPositions)||!a.role.validPositions.includes(a.slot?.position))||
          key(f.assignments.map(a=>[a.slot.slotId,a.player.id,a.role.id,a.slot.position]))!==lineupKey)return null;
        return f;
      }catch{return null;}
    };
    if(current&&stored?.id===current.id&&validPlan(current)&&
      ["pressing","tempo","width","buildUp","defensiveLine"].every(k=>stored[k]===current[k])) {
      const currentFit=getFit(current);
      if(currentFit)for(const tactic of tactics) {
        if(tactic.id===current.id||!allowedPlanIds.includes(tactic.id)||!validPlan(tactic)||
          tactic.intensity>maxIntensity||!evaluatePlanForGameState(tactic,game.state)?.fits)continue;
        const nextFit=getFit(tactic);
        if(!nextFit||nextFit.teamScore<currentFit.teamScore-4)continue;
        const preview=applyMatchPlanChange(session,tactic,{currentPlanData:current,currentTeamFit:currentFit,nextTeamFit:nextFit,players,roles});
        const change=preview.planChanges?.at(-1);
        if(preview===session||!change||change.toPlanId!==tactic.id||change.improvement<=0.15||
          change.effects.momentumDelta+change.effects.tacticalClarityDelta<0||
          change.effects.xgDeltaFor-change.effects.xgDeltaAgainst<=0)continue;
        planChoices.push({kind:"plan",planId:tactic.id,teamScore:nextFit.teamScore,assessment:change});
      }
    }
  }
  const preference=id=>{const i=p.plans.indexOf(id);return i<0?p.plans.length:i;};
  planChoices.sort((a,b)=>b.assessment.improvement-a.assessment.improvement||
    a.assessment.effects.riskDelta-b.assessment.effects.riskDelta||
    preference(a.planId)-preference(b.planId)||stable(a.planId,b.planId));
  const events=[];
  for(const option of event.options) {
    if(!allowedOptionIds.includes(option.id)||!Array.isArray(option.checks)||!score(option.risk))continue;
    // Unknown requirement is not an automatically passed requirement.
    const sources={metric:tp,effect:session.matchEngineEffects,coach:session.coachSnapshot};
    if(option.checks.some(c=>!Number.isFinite(sources[c.type]?.[c.key])))continue;
    const assessment=resolveMatchdayDecision({event,option,tacticalProfile:tp,
      matchEngineEffects:session.matchEngineEffects,coachSnapshot:session.coachSnapshot,trainingFocus:session.trainingFocus});
    if(!assessment||!Object.hasOwn(toneRank,assessment.tone)||assessment.tone==="negative")continue;
    events.push({kind:"event",eventId:event.id,optionId:option.id,label:option.label,assessment});
  }
  events.sort((a,b)=>{
    const A=a.assessment,B=b.assessment;
    const quality=toneRank[B.tone]-toneRank[A.tone];if(quality)return quality;
    // Protect narrow leads late, otherwise favour the specialist's verified
    // metric coverage; urgency is derived from the actual revealed score.
    if(game.state==="leading"&&minute>=45) {
      const safety=A.effects.xgDeltaAgainst-B.effects.xgDeltaAgainst||A.effects.riskDelta-B.effects.riskDelta;
      if(safety)return safety;
    }
    const priorities=repeatedLoss?[...new Set(["buildUpScore","balanceScore",...p.metrics])]:p.metrics;
    for(const m of priorities){const d=Number(B.metKeys.includes(m))-Number(A.metKeys.includes(m));if(d)return d;}
    return (game.state==="behind"?B.effects.xgDeltaFor-A.effects.xgDeltaFor:0)||
      A.effects.riskDelta-B.effects.riskDelta||stable(a.optionId,b.optionId);
  });
  const proposal=changes.find(x=>x.urgent)||planChoices[0]||changes[0]||events[0]||null;
  return {...base,status:proposal?"proposal":"manual-review",reason:proposal?null:"Ingen forsvarlig, verifisert handling.",
    report,load,proposal,alternatives:{substitutions:changes,plans:planChoices,events},
    limitations:"Forslag på vist pause; trenerpreferanser er forfatterhypoteser. Ingen kamp, endring eller save er utført. Adapteren må kontrollere samme revisjon og anvende den eksisterende handlingen."};
}

// Revalidate after ANY manual action, pause change, new revision or game tick.
// The future app adapter must use its authoritative context and apply exactly
// one returned command via its existing handler. No state is written here.
export function validateCoachLiveProposal(profileId,input,previous) {
  const fresh=planCoachLiveMatch(profileId,input);
  if(fresh.status!=="proposal"||previous?.status!=="proposal"||
    ["version","profileId","saveId","fixtureId","sessionId","revision"].some(k=>previous[k]!==fresh[k])||
    JSON.stringify(previous.report)!==JSON.stringify(fresh.report)||
    JSON.stringify(previous.proposal)!==JSON.stringify(fresh.proposal))
    return {status:"stale-or-blocked",execution:false,command:null};
  const p=fresh.proposal;
  const command=p.kind==="event"?{kind:"event",eventId:p.eventId,optionId:p.optionId}:
    p.kind==="plan"?{kind:"plan",planId:p.planId}:
    {kind:"substitution",outPlayerId:p.outPlayerId,inPlayerId:p.inPlayerId};
  return {status:"validated",execution:false,saveId:fresh.saveId,fixtureId:fresh.fixtureId,
    sessionId:fresh.sessionId,revision:fresh.revision,minute:fresh.report.minute,command};
}
