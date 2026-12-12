import { tirednessOf } from "./football-substitutions.js";
import { readOpponentFixtureIdentity } from "./football-opponent-identity.js";
import { buildMatchClockSchedule } from "./football-match-clock-schedule.js";
import { resolveActivePhaseResponsibilities } from "./football-matchday-phase-responsibilities.js";
import { resolveOpponentReactionWindows } from "./football-matchday-opponent-reaction.js";
import { resolveLeagueRetainedRestart } from "./football-matchday-retained-restart.js";
import { qualifyLinkRestDefence } from "./football-matchday-link-rest-defence.js";
import { createLeaguePassSequence, resolveLeaguePassSequence } from "./football-matchday-pass-sequence.js";
import { qualifyLeagueFirstFeed, applyLeagueFirstFeedGeometry, chooseLeagueAlternateFeed, chooseLeagueLinkMovement } from "./football-matchday-first-feed-geometry.js";
// Kampmotor v6: one pre-chance high-press/build-up possession per period.
// All numbers are explicit GAME-MODEL probabilities, not tracked match events.
// Only existing role fit, available positions, tactical axes and opponent style
// enter the calculation. A missing datum prevents a new v6 bonus/penalty.
const ROUTES = Object.freeze({
  third_man: {
    plans: ["patient_build_up", "central_possession_4231"],
    positions: [["GK"], ["CB"], ["DM", "CM"], ["AM", "CM", "ST"]],
    metrics: ["buildUpScore", "balanceScore"],
    actions: [
      "Keeper trekker til seg første pressledd",
      "Stopper skaper støttevinkel",
      "Sekser eller indreløper legger av",
      "Tredjemann angriper rommet bak presset"
    ],
    success: "Tredjemann spilles fri bak førstepresset."
  },
  switch_play: {
    plans: ["switching_play", "overlap_channels", "wide_overload_433"],
    positions: [["CB"], ["DM", "CM"], ["LB", "RB", "LW", "RW"]],
    metrics: ["buildUpScore", "widthScore"],
    actions: [
      "Første press trekkes mot ballside",
      "Midtbanestøtten sikrer pasningsvinkelen",
      "Spillet vendes mot ledig bredde",
      "Bred spiller fører angrepet forbi presset"
    ],
    success: "Vendingen flytter angrepet utenfor pressfellen."
  },
  direct_outlet: {
    plans: ["direct_second_balls", "direct_counter_442"],
    positions: [["GK", "CB"], ["ST"], ["DM", "CM"]],
    metrics: ["depthScore", "balanceScore"],
    actions: [
      "Ballfører vurderer presset",
      "Direktepasningen finner fremre oppspillspunkt",
      "Midtbanen angriper andreballen",
      "Laget etablerer angrep høyere i banen"
    ],
    success: "Direkte oppspill og andreball frigjør laget fra presset."
  }
});

const finite = (value) => typeof value === "number" && Number.isFinite(value);
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

function selectedRoute(session) {
  const id = session?.activePlanSnapshot?.id || session?.tacticSnapshot?.id || session?.selectedTacticId;
  if (id==="wide_fast_433" && session.matchClockVersion===2 &&
      session.autonomousPlanScenario?.decisionPlans?.some?.(p=>p?.id===id) &&
      session.opponent?.tacticalBehaviour?.pressCoordination==="collective") {
    return {...ROUTES.switch_play,name:"switch_play",positions:[["CB"],["DM","CM"],["LW","RW"]]};
  }
  return Object.entries(ROUTES).map(([name, route]) => ({ name, ...route }))
    .find((route) => route.plans.includes(id)) || null;
}

function pressingOpponent(opponent) {
  const traits = opponent?.styleTraits;
  // The named high-press archetype is an authored game scenario. For other
  // opponents, intensity AND a high line must be supplied explicitly.
  const archetype = opponent?.id === "high_press_opponent" ||
    (Array.isArray(opponent?.matchupStyles) && opponent.matchupStyles.includes("high_press"));
  const specificPress = finite(traits?.pressIntensity) && traits.pressIntensity >= 70 &&
    finite(traits?.highLine) && traits.highLine >= 62;
  if (!archetype && !specificPress) return null;
  const intensity = finite(traits?.pressIntensity) ? traits.pressIntensity : archetype ? 74 : null;
  return finite(intensity) ? intensity : null;
}

function supportedPlayers(lineup, groups) {
  const used = new Set();
  const picked = [];
  for (const positions of groups) {
    const options = lineup.filter((player) => !used.has(player.playerId)
      && player.matchFitKnown === true
      && finite(player.matchScore)
      && player.playerId
      && positions.includes(player.position));
    // No fictional individual pass, speed or duel attribute is manufactured:
    // role matchScore is the pre-existing evaluated fit for the selected XI.
    const best = options.sort((a, b) => b.matchScore - a.matchScore)[0];
    if (!best) return null;
    used.add(best.playerId);
    picked.push(best);
  }
  return picked;
}

// One stable roll per match and period: identical pre-period state must not
// change its press outcome merely because the player reopens/replays the UI.
// Comparisons of substitutions on the SAME match thus share the same scenario.
// Standalone legacy fixtures without an id can still inject a deterministic rng.
export function highPressPhaseRoll(session, periodIndex) {
  if (!session?.id) return Math.random();
  const key = String(session.id) + ":" + String(periodIndex);
  let hash = 2166136261;
  for (let index = 0; index < key.length; index += 1) {
    hash = Math.imul(hash ^ key.charCodeAt(index), 16777619);
  }
  // Naboperioder med ett siffer skiller seg bare i siste byte i FNV.
  // Bland bitene før oppspillstrekket. Behold gamle lagringer og dødballer.
  if (Number.isInteger(periodIndex) && session.matchClockVersion===2 &&
      session.autonomousPlanScenario?.returnVersion===1) {
    hash=Math.imul(hash^(hash>>>16),0x85ebca6b);
    hash=Math.imul(hash^(hash>>>13),0xc2b2ae35);
    hash^=hash>>>16;
  }
  return (hash >>> 0) / 4294967296;
}

// Count only completed, identifiable press phases from this match. This is
// collective simulated workload, not measured running distance or fitness.
// Legacy sessions count qualifying periods. An explicitly opted-in V2 clock
// instead weights the same evidence by elapsed minutes, not sample frequency.
export function opponentPressWorkload(session) {
  if (session?.causalOpponentPressWorkloadVersion !== 1 ||
      session.opponent?.tacticalBehaviour?.counterpressAfterLoss !== "ball_near_collective" ||
      session.opponent?.tacticalBehaviour?.pressCoordination !== "collective") return null;
  const timeline = Array.isArray(session.timeline) ? session.timeline : [];
  const seen = new Set();
  let highPress = 0, counterpress = 0;
  let qualifyingMinutes=0;
  const fineClock=session.matchClockVersion===2;
  const schedule=fineClock?buildMatchClockSchedule(session.events?.length,2):null;
  if (fineClock && (!schedule || timeline.length>schedule.length ||
      !timeline.every((period,i)=>period?.segment===i &&
        period.range?.from===schedule[i].range.from && period.range?.to===schedule[i].range.to))) return null;
  for (const period of timeline) {
    if (!Number.isInteger(period?.segment) || period.segment < 0 ||
        period.segment >= timeline.length || seen.has(period.segment) ||
        !finite(period.range?.to) || period.range.to < 1 || period.range.to > 90 ||
        !finite(period.expectedGoals?.for) || !finite(period.expectedGoals?.against)) continue;
    const phase = period.tacticalPhase;
    if (phase?.situation === "high_press_vs_build_up" &&
        ["breakthrough", "turnover", "retained"].includes(phase.status) &&
        phase.evidence?.coordination === "collective") {
      highPress++;
    } else if (phase?.situation === "our_press_vs_opponent_build_up" &&
        phase.evidence?.regainCounterpress?.mechanism === "ball_near_collective" &&
        ((phase.status === "regain" && phase.evidence.regainCounterpress.status === "released") ||
         (phase.status === "regain_lost" && phase.evidence.regainCounterpress.status === "regain_lost"))) {
      counterpress++;
    } else continue;
    seen.add(period.segment);
    if(fineClock) qualifyingMinutes+=schedule[period.segment].durationMinutes;
  }
  const adjustment = Math.min(0.08, fineClock ? 0.08*qualifyingMinutes/90 : (highPress + counterpress) * 0.02);
  if(fineClock) return {highPress,counterpress,qualifyingMinutes,adjustment,
    basis:"duration_weighted_simulated_collective_press_not_measured_fitness"};
  return { highPress, counterpress, adjustment,
    basis: "completed_simulated_collective_press_periods_not_measured_fitness" };
}

// Candidate quality is a gameplay heuristic using evaluated role fit, not
// observed receiving orientation or a measured open passing lane.
function buildUpProbability(players, metricValues, pressure, workload, coverPenalty) {
  const avgFit = players.reduce((sum, player) => sum + player.matchScore, 0) / players.length;
  const weakestFit = Math.min(...players.map(player => player.matchScore));
  const axis = Math.min(...metricValues);
  return clamp((workload?.adjustment || 0) + 0.48 + (avgFit - 65) * 0.004
    + (axis - 65) * 0.003 + (weakestFit - 60) * 0.0015
    - (pressure - 70) * 0.003 - coverPenalty, 0.12, 0.82);
}

// Football book: meeting_forward / build_up_patterns. Only when there is
// an actual linking striker AND two distinct, role-suitable layoff options.
// Never interpret missing cover as an available outlet. No extra RNG or xG.
// Explicit current-period reception windows qualify EXISTING alternatives.
// No new probability, tactical event or invented pass when all are closed.
// Counter a newly closed set of windows by testing only explicitly permitted
// release times, with the same XI, movements, cover model and execution gate.
// No extra possession, random draw or guaranteed pass.
function resolveOwnCounterTiming(session,forward,alternatives,preferred,baseline){
  const shape=session?.opponent?.tacticalBehaviour,c=shape?.ownOpponentReaction;
  const policy=c?.counterTimingPolicy,memory=baseline?.evidence?.opponentReaction?.tacticalMemory;
  if(session?.causalOwnCounterTimingVersion!==1||baseline?.selected||
    !memory||baseline.evidence.status!=="no_supported_option"||
    policy?.basis!=="authored_counter_timing_policy"||policy.evidence!=="supported"||
    !Array.isArray(policy.releaseCandidates)||policy.releaseCandidates.length<1||policy.releaseCandidates.length>4||
    new Set(policy.releaseCandidates).size!==policy.releaseCandidates.length||
    policy.releaseCandidates.some(t=>!finite(t)||t<0||t>20||t===c.releaseSeconds||
      Math.abs(t-c.releaseSeconds)>5))return null;
  const attempts=[];
  for(const releaseSeconds of policy.releaseCandidates){
    const trial=resolveSpaceChoiceBaseline({...session,
      opponent:{...session.opponent,tacticalBehaviour:{...shape,
        ownOpponentReaction:{...c,releaseSeconds}}}},forward,alternatives,preferred);
    // Require the same current adaptation, not a fallback to old geometry.
    if(trial?.evidence?.opponentReaction?.version!==4||
      trial.evidence.opponentReaction.tacticalMemory?.priorityLane!==memory.priorityLane)return null;
    attempts.push({releaseSeconds,trial});
  }
  const viable=attempts.filter(a=>a.trial.selected);
  // If the original objective was ball retention, preserve it where possible.
  const retaining=preferred.choice==="shield_and_recycle";
  const chosen=viable.sort((a,b)=>
    (retaining?Number(b.trial.selected.choice==="shield_and_recycle")-Number(a.trial.selected.choice==="shield_and_recycle"):0)||
    b.trial.selected.probability-a.trial.selected.probability||
    Math.abs(a.releaseSeconds-c.releaseSeconds)-Math.abs(b.releaseSeconds-c.releaseSeconds)||
    a.releaseSeconds-b.releaseSeconds)[0];
  const evidence={basis:"simulated_counter_timing_not_tracking",
    priorityLane:memory.priorityLane,baselineReleaseSeconds:c.releaseSeconds,
    baselineStatus:baseline.evidence.status,
    candidates:attempts.map(a=>({releaseSeconds:a.releaseSeconds,
      choice:a.trial.selected?.choice??null,probability:a.trial.selected?Math.round(a.trial.selected.probability*1000)/1000:null})),
    status:chosen?"changed":"no_supported_counter",
    selectedReleaseSeconds:chosen?.releaseSeconds??null,
    selectedChoice:chosen?.trial.selected?.choice??null,
    tempoChange:chosen?(chosen.releaseSeconds<c.releaseSeconds?"earlier":"later"):null,
    extraRandomDraws:0,scoring:"existing_execution_only"};
  const result=chosen?.trial??baseline;
  return {...result,evidence:{...result.evidence,ownCounterTiming:evidence}};
}

// V2 counter-adaptation: adjust one actual receiver's authored movement,
// not the opposing defenders, destination, pass speed or release time.
// Evaluate only after the unchanged action and optional timing trial fail.
function resolveOwnCounterRuns(session,forward,alternatives,preferred,baseline){
  const shape=session?.opponent?.tacticalBehaviour,c=shape?.ownOpponentReaction;
  const policy=c?.counterRunPolicy,memory=baseline?.evidence?.opponentReaction?.tacticalMemory;
  if(session?.causalOwnCounterRunsVersion!==1||baseline?.selected||
    !memory||baseline.evidence.status!=="no_supported_option"||
    policy?.basis!=="authored_counter_run_policy"||policy.evidence!=="supported"||
    !Array.isArray(policy.candidates)||policy.candidates.length<1||policy.candidates.length>4)return null;
  const duties=resolveActivePhaseResponsibilities(session)?.phases.in_possession;
  const reserved=new Set(duties?[duties.depth_cover.playerId,duties.screen.playerId]:[]);
  const seen=new Set(),attempts=[];
  for(const change of policy.candidates){
    const original=c.movements.find(m=>m.choice===change?.choice);
    const candidate=alternatives.find(a=>a.choice===change?.choice);
    if(!original||!candidate||!["central_layoff","wide_layoff","turn_and_release"].includes(change.choice)||
      original.receiverId!==change.receiverId||candidate.receiver?.playerId!==change.receiverId||
      reserved.has(change.receiverId)||change.receiverId===forward.playerId||
      ![change.startSeconds,change.readySeconds].every(v=>finite(v)&&v>=0&&v<=20)||
      change.startSeconds>change.readySeconds||
      Math.abs(change.startSeconds-original.startSeconds)>3||
      Math.abs(change.readySeconds-original.readySeconds)>3||
      (change.startSeconds===original.startSeconds&&change.readySeconds===original.readySeconds))return null;
    const key=JSON.stringify([change.choice,change.receiverId,change.startSeconds,change.readySeconds]);
    if(seen.has(key))return null;
    seen.add(key);
    const movement={...original,startSeconds:change.startSeconds,readySeconds:change.readySeconds};
    const movements=c.movements.map(m=>m===original?movement:m);
    const trial=resolveSpaceChoiceBaseline({...session,
      opponent:{...session.opponent,tacticalBehaviour:{...shape,
        ownOpponentReaction:{...c,movements}}}},forward,alternatives,preferred);
    if(trial?.evidence?.opponentReaction?.version!==4||
      trial.evidence.opponentReaction.tacticalMemory?.priorityLane!==memory.priorityLane||
      trial.evidence.releaseSeconds!==c.releaseSeconds)return null;
    const cost=Math.abs(change.startSeconds-original.startSeconds)+Math.abs(change.readySeconds-original.readySeconds);
    attempts.push({change:{choice:change.choice,receiverId:change.receiverId,
      startSeconds:change.startSeconds,readySeconds:change.readySeconds,
      previousStartSeconds:original.startSeconds,previousReadySeconds:original.readySeconds},cost,trial});
  }
  const retaining=preferred.choice==="shield_and_recycle";
  const chosen=attempts.filter(a=>a.trial.selected).sort((a,b)=>
    (retaining?Number(b.trial.selected.choice==="shield_and_recycle")-Number(a.trial.selected.choice==="shield_and_recycle"):0)||
    b.trial.selected.probability-a.trial.selected.probability||a.cost-b.cost)[0];
  const evidence={basis:"simulated_counter_runs_not_tracking",priorityLane:memory.priorityLane,
    releaseSeconds:c.releaseSeconds,candidates:attempts.map(a=>({...a.change,
      selectedChoice:a.trial.selected?.choice??null,probability:a.trial.selected?Math.round(a.trial.selected.probability*1000)/1000:null})),
    status:chosen?"changed":"no_supported_counter",selectedMovement:chosen?.change??null,
    selectedChoice:chosen?.trial.selected?.choice??null,extraRandomDraws:0,scoring:"existing_execution_only"};
  const result=chosen?.trial??baseline;
  return {...result,evidence:{...result.evidence,
    ...(baseline.evidence.ownCounterTiming?{ownCounterTiming:baseline.evidence.ownCounterTiming}:{}),
    ownCounterRuns:evidence}};
}

// V3: bounded polyline movement to an alternate reception point.
// Path length determines readiness; endpoint determines the passing path.
// Opponent reaction still uses existing run-start semantics, not tracking.
function resolveOwnCounterPaths(session,forward,alternatives,preferred,baseline){
  const shape=session?.opponent?.tacticalBehaviour,c=shape?.ownOpponentReaction;
  const policy=c?.counterPathPolicy,g=c?.formationGeometry,memory=baseline?.evidence?.opponentReaction?.tacticalMemory;
  if(session?.causalOwnCounterPathsVersion!==1||baseline?.selected||
    !memory||baseline.evidence.status!=="no_supported_option"||
    policy?.basis!=="authored_counter_path_policy"||policy.evidence!=="supported"||
    !Array.isArray(policy.candidates)||policy.candidates.length<1||policy.candidates.length>4||
    !Array.isArray(policy.origins)||!Array.isArray(g?.targets))return null;
  const point=p=>finite(p?.x)&&finite(p?.y)&&p.x>=0&&p.x<=g.pitchWidth&&p.y>=0&&p.y<=g.pitchLength;
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  if(policy.origins.some(o=>!point(o)||typeof o.receiverId!=="string"||
    !finite(o.speedMetersPerSecond)||o.speedMetersPerSecond<1||o.speedMetersPerSecond>9)||
    new Set(policy.origins.map(o=>o.receiverId)).size!==policy.origins.length)return null;
  const duties=resolveActivePhaseResponsibilities(session)?.phases.in_possession;
  const reserved=new Set(duties?[duties.depth_cover.playerId,duties.screen.playerId]:[]);
  const seen=new Set(),attempts=[];
  for(const change of policy.candidates){
    const original=c.movements.find(m=>m.choice===change?.choice);
    const target=g.targets.find(t=>t.choice===change?.choice);
    const candidate=alternatives.find(a=>a.choice===change?.choice);
    const origin=policy.origins.find(o=>o.receiverId===change?.receiverId);
    if(!original||!target||!candidate||!origin||
      !["central_layoff","wide_layoff","turn_and_release"].includes(change.choice)||
      original.receiverId!==change.receiverId||target.receiverId!==change.receiverId||
      candidate.receiver?.playerId!==change.receiverId||reserved.has(change.receiverId)||
      change.receiverId===forward.playerId||
      !Array.isArray(change.waypoints)||change.waypoints.length<1||change.waypoints.length>3||
      !change.waypoints.every(point))return null;
    const points=[{x:origin.x,y:origin.y},...change.waypoints.map(p=>({x:p.x,y:p.y}))];
    const end=points.at(-1),displacement=dist(target,end);
    if(displacement<1||displacement>20||
      (change.choice==="wide_layoff"&&
        (candidate.receiver.position==="LW"?end.x>g.pitchWidth/5:end.x<g.pitchWidth*4/5))||
      (change.choice==="central_layoff"&&(end.x<g.pitchWidth/5||end.x>g.pitchWidth*4/5))||
      (change.choice==="turn_and_release"&&end.y<=g.carrier.y))return null;
    const lengths=points.slice(1).map((p,i)=>dist(points[i],p));
    const length=lengths.reduce((a,b)=>a+b,0);
    if(lengths.some(d=>d<0.5)||length>35)return null;
    const speed=dist(g.carrier,target)/original.flightSeconds;
    if(!finite(speed)||speed<5||speed>35)return null;
    const readySeconds=original.startSeconds+length/origin.speedMetersPerSecond;
    const flightSeconds=dist(g.carrier,end)/speed;
    if(readySeconds>20||flightSeconds<=0||flightSeconds>20)return null;
    const key=JSON.stringify([change.choice,change.receiverId,points]);
    if(seen.has(key))return null;
    seen.add(key);
    const movements=c.movements.map(m=>m===original?{...m,readySeconds,flightSeconds}:m);
    const targets=g.targets.map(t=>t===target?{...t,...end}:t);
    const trial=resolveSpaceChoiceBaseline({...session,
      opponent:{...session.opponent,tacticalBehaviour:{...shape,
        ownOpponentReaction:{...c,movements,formationGeometry:{...g,targets}}}}},forward,alternatives,preferred);
    if(trial?.evidence?.opponentReaction?.version!==4||
      trial.evidence.opponentReaction.tacticalMemory?.priorityLane!==memory.priorityLane||
      trial.evidence.releaseSeconds!==c.releaseSeconds)return null;
    attempts.push({path:{choice:change.choice,receiverId:change.receiverId,points,
      lengthMeters:length,previousTarget:{x:target.x,y:target.y},target:end,
      readySeconds,flightSeconds,ballSpeedMetersPerSecond:speed},trial});
  }
  // Count only a path that enables the moved player.
  const chosen=attempts.filter(a=>a.trial.selected?.choice===a.path.choice).sort((a,b)=>
    b.trial.selected.probability-a.trial.selected.probability||a.path.lengthMeters-b.path.lengthMeters)[0];
  const evidence={basis:"simulated_counter_paths_not_tracking",priorityLane:memory.priorityLane,
    releaseSeconds:c.releaseSeconds,candidates:attempts.map(a=>({...a.path,
      selectedChoice:a.trial.selected?.choice??null})),status:chosen?"changed":"no_supported_counter",
    selectedPath:chosen?.path??null,selectedChoice:chosen?.trial.selected?.choice??null,
    extraRandomDraws:0,scoring:"existing_execution_only"};
  const result=chosen?.trial??baseline;
  return {...result,evidence:{...result.evidence,
    ...(baseline.evidence.ownCounterTiming?{ownCounterTiming:baseline.evidence.ownCounterTiming}:{}),
    ...(baseline.evidence.ownCounterRuns?{ownCounterRuns:baseline.evidence.ownCounterRuns}:{}),ownCounterPaths:evidence}};
}

// Hold the ball until a following unit vacates its lane. The runner can
// accelerate from that instant, within the authored ball retention window.
function resolveOwnCounterTempo(session, forward, alternatives, preferred, baseline) {
  const shape = session.opponent?.tacticalBehaviour;
  const cue = shape?.ownOpponentReaction;
  const policy = cue?.counterTempoPolicy;
  const reaction = baseline.evidence.opponentReaction;
  if (session.causalOwnCounterTempoVersion !== 1 || baseline.selected ||
      !reaction?.tacticalMemory || baseline.evidence.pressure === "hard" ||
      shape.ownSpaceChoice != null || policy?.basis !== "authored_counter_tempo_policy" ||
      policy.evidence !== "supported" ||
      !finite(policy.maxHoldSeconds) || policy.maxHoldSeconds <= 0 || policy.maxHoldSeconds > 5 ||
      !finite(policy.burstMultiplier) || policy.burstMultiplier <= 1 || policy.burstMultiplier > 2) return null;

  const duties = resolveActivePhaseResponsibilities(session)?.phases.in_possession;
  const attempts = [];
  for (const unit of reaction.units) {
    if (unit.policy !== "follow" || unit.responseEnd <= cue.releaseSeconds ||
        unit.responseEnd - cue.releaseSeconds > policy.maxHoldSeconds) continue;
    const option = reaction.options.find(o => o.lane === unit.initialLane &&
      o.coverUnitIds.includes(unit.unitId) && o.choice !== "shield_and_recycle");
    if (!option || option.receiverId === duties?.depth_cover.playerId ||
        option.receiverId === duties?.screen.playerId) continue;

    const releaseSeconds = unit.responseEnd;
    const burstStart = Math.max(releaseSeconds, option.startSeconds);
    const readySeconds = burstStart + (option.readySeconds - burstStart) / policy.burstMultiplier;
    if (burstStart >= option.readySeconds || readySeconds + option.flightSeconds > option.deadlineSeconds) continue;

    const movements = cue.movements.map(m => m.choice === option.choice ? {...m, readySeconds} : m);
    const trial = resolveSpaceChoiceBaseline({...session,
      opponent:{...session.opponent, tacticalBehaviour:{...shape,
        ownOpponentReaction:{...cue, releaseSeconds, movements}}}}, forward, alternatives, preferred);
    if (trial?.evidence.opponentReaction?.tacticalMemory?.priorityLane !== reaction.tacticalMemory.priorityLane ||
        trial?.selected?.choice !== option.choice) continue;
    attempts.push({trial, switchSeconds:releaseSeconds, holdSeconds:releaseSeconds - cue.releaseSeconds,
      pressUnitId:unit.unitId, openedLane:unit.initialLane, previousReadySeconds:option.readySeconds, readySeconds});
  }

  const chosen = attempts.sort((a,b) => b.trial.selected.probability - a.trial.selected.probability ||
    a.switchSeconds - b.switchSeconds)[0];
  const result = chosen?.trial ?? baseline;
  const {trial, ...tempo} = chosen ?? {};
  return {...result, evidence:{...baseline.evidence, ...result.evidence, ownCounterTempo:{
    basis:"simulated_hold_and_accelerate", status:chosen ? "changed" : "no_supported_counter",
    baselineReleaseSeconds:cue.releaseSeconds, selectedChoice:result.selected?.choice ?? null,
    ...(chosen ? {...tempo, burstMultiplier:policy.burstMultiplier} : {}),
    extraRandomDraws:0
  }}};
}

// The winger holds the outside lane while a midfielder moves inside them.
function resolveCollectiveAttackShape(session, forward, alternatives, preferred, baseline) {
  const shape = session.opponent?.tacticalBehaviour;
  const cue = shape?.ownOpponentReaction;
  const policy = cue?.collectiveAttackShapePolicy;
  const geometry = cue?.formationGeometry;
  const reaction = baseline.evidence.opponentReaction;
  if (session.causalCollectiveAttackShapeVersion !== 1 || baseline.selected ||
      reaction?.tacticalMemory?.priorityLane !== "central" ||
      policy?.basis !== "authored_wide_and_half_space" || policy.evidence !== "supported") return null;

  const wide = alternatives.find(a => a.choice === "wide_layoff")?.receiver;
  const central = alternatives.find(a => a.choice === "central_layoff")?.receiver;
  const originalCentral = reaction.options.find(o => o.choice === "central_layoff");
  if (!wide || central?.position !== "CM" || !originalCentral?.formationScreened ||
      policy.winger?.receiverId !== wide.playerId || policy.midfielder?.receiverId !== central.playerId) return null;

  const duties = resolveActivePhaseResponsibilities(session)?.phases.in_possession;
  const reserved = new Set(duties ? [duties.depth_cover.playerId, duties.screen.playerId] : []);
  if (reserved.has(wide.playerId) || reserved.has(central.playerId)) return null;

  if (!reaction.units.some(unit => unit.policy === "follow" &&
      unit.initialLane === "central" && unit.triggerChoice === "wide_layoff")) return null;

  const {winger, midfielder} = policy;
  const onPitch = p => finite(p?.x) && p.x >= 0 && p.x <= geometry.pitchWidth &&
    finite(p?.y) && p.y >= 0 && p.y <= geometry.pitchLength;
  if (![winger.target, midfielder.origin, midfielder.target].every(onPitch) ||
      !finite(midfielder.speedMetersPerSecond) ||
      midfielder.speedMetersPerSecond < 1 || midfielder.speedMetersPerSecond > 9) return null;

  const fromTouchline = p => wide.position === "LW" ? p.x : geometry.pitchWidth - p.x;
  const fifth = geometry.pitchWidth / 5;
  if (fromTouchline(winger.target) >= fifth ||
      fromTouchline(midfielder.target) < fifth || fromTouchline(midfielder.target) >= 2 * fifth ||
      midfielder.target.y <= geometry.carrier.y) return null;

  const distance = (a,b) => Math.hypot(a.x - b.x, a.y - b.y);
  const runDistance = distance(midfielder.origin, midfielder.target);
  if (runDistance < 1 || runDistance > 35) return null;
  const changes = [
    {choice:"wide_layoff", target:winger.target, startSeconds:0, readySeconds:0},
    {choice:"central_layoff", target:midfielder.target, startSeconds:originalCentral.startSeconds,
      readySeconds:originalCentral.startSeconds + runDistance / midfielder.speedMetersPerSecond}
  ];
  const movements = cue.movements.map(m => {
    const change = changes.find(c => c.choice === m.choice);
    if (!change) return m;
    const previous = geometry.targets.find(t => t.choice === m.choice);
    const ballSpeed = distance(geometry.carrier, previous) / m.flightSeconds;
    return {...m, startSeconds:change.startSeconds, readySeconds:change.readySeconds,
      flightSeconds:distance(geometry.carrier, change.target) / ballSpeed};
  });
  const targets = geometry.targets.map(t => {
    const target = changes.find(c => c.choice === t.choice)?.target;
    return target ? {...t, x:target.x, y:target.y} : t;
  });
  const trial = resolveSpaceChoiceBaseline({...session, opponent:{...session.opponent,
    tacticalBehaviour:{...shape, ownOpponentReaction:{...cue, movements,
      formationGeometry:{...geometry, targets}}}}}, forward, alternatives, preferred);
  if (trial?.evidence.opponentReaction?.tacticalMemory?.priorityLane !== "central") return null;

  const changed = trial.selected?.choice === "central_layoff";
  const result = changed ? trial : baseline;
  return {...result, evidence:{...baseline.evidence, ...result.evidence, collectiveAttackShape:{
    status:changed ? "changed" : "no_supported_counter",
    wingerId:wide.playerId, midfielderId:central.playerId,
    flank:wide.position === "LW" ? "left" : "right",
    wideTarget:{x:winger.target.x, y:winger.target.y},
    halfSpaceTarget:{x:midfielder.target.x, y:midfielder.target.y},
    selectedChoice:changed ? trial.selected.choice : null,
    extraRandomDraws:0
  }}};
}

function resolveSpaceChoiceBaseline(session,forward,alternatives,preferred){
  const reaction=resolveOpponentReactionWindows(session,forward,alternatives);
  const cue=session?.opponent?.tacticalBehaviour?.ownSpaceChoice??reaction?.cue;
  const planId=session?.activePlanSnapshot?.id||session?.tacticSnapshot?.id||session?.selectedTacticId;
  const period=Array.isArray(session?.timeline)?session.timeline.length:0;
  if(session?.causalAutonomousSpaceChoiceVersion!==1||
    cue?.basis!=="authored_scenario"||cue.evidence!=="supported"||
    cue.planId!==planId||cue.period!==period||cue.carrierId!==forward?.playerId||
    !["forward","sideways","backwards"].includes(cue.orientation)||
    !["free","light","hard"].includes(cue.pressure)||
    !finite(cue.releaseSeconds)||cue.releaseSeconds<0||cue.releaseSeconds>20||
    !Array.isArray(alternatives)||alternatives.length<2||
    !Array.isArray(cue.windows)||cue.windows.length!==alternatives.length||
    new Set(cue.windows.map(w=>w?.choice)).size!==alternatives.length)return null;
  const considered=[];
  for(const a of alternatives){
    const w=cue.windows.find(w=>w?.choice===a.choice);
    if(!w||w.receiverId!==a.receiver?.playerId||
      !["open","covered"].includes(w.lane)||
      ![w.arrivalSeconds,w.deadlineSeconds].every(v=>finite(v)&&v>=0&&v<=20)||
      w.deadlineSeconds<=cue.releaseSeconds)return null;
    const support=a.choice==="shield_and_recycle";
    const timely=w.arrivalSeconds<=w.deadlineSeconds;
    const orientationOK=support||cue.orientation!=="backwards";
    const pressureOK=support||cue.pressure!=="hard";
    const available=w.lane==="open"&&timely&&orientationOK&&pressureOK;
    considered.push({choice:a.choice,receiverId:w.receiverId,lane:w.lane,
      arrivalSeconds:w.arrivalSeconds,deadlineSeconds:w.deadlineSeconds,
      probability:Math.round(a.probability*1000)/1000,available,
      reason:w.lane!=="open"?"covered_lane":!timely?"late_receiver":!orientationOK?"orientation":!pressureOK?"pressure":"available"});
  }
  const eligible=alternatives.filter(a=>considered.some(c=>c.choice===a.choice&&c.available));
  // Preserve the existing retention objective if its option remains viable;
  // otherwise compare the same pre-existing execution probabilities.
  const selected=eligible.includes(preferred)?preferred:
    eligible.slice().sort((a,b)=>b.probability-a.probability)[0]||null;
  return {selected,evidence:{basis:reaction?"generated_cover_reaction_windows_not_tracking":"authored_pre_pass_windows_not_tracking",
    ...(reaction?{opponentReaction:reaction.evidence}:{}),
    period,planId,carrierId:cue.carrierId,orientation:cue.orientation,pressure:cue.pressure,
    releaseSeconds:cue.releaseSeconds,considered,previousChoice:preferred.choice,
    selectedChoice:selected?.choice??null,
    status:selected?(selected===preferred?"kept":"changed"):"no_supported_option",
    extraRandomDraws:0,eventCount:1}};
}

export function resolveSpaceChoice(session,forward,alternatives,preferred){
  const baseline=resolveSpaceChoiceBaseline(session,forward,alternatives,preferred);
  if (!baseline) return null;
  const timed=resolveOwnCounterTiming(session,forward,alternatives,preferred,baseline)??baseline;
  const runs=resolveOwnCounterRuns(session,forward,alternatives,preferred,timed)??timed;
  const paths=resolveOwnCounterPaths(session,forward,alternatives,preferred,runs)??runs;
  const tempo=resolveOwnCounterTempo(session,forward,alternatives,preferred,paths)??paths;
  return resolveCollectiveAttackShape(session,forward,alternatives,preferred,tempo)??tempo;
}

// Strict opt-in gate: only validated generated V8 windows can deny an
// action. A missing, malformed or historical cue cannot zero its probability.
export function confirmedLeagueWindowClosure(session,evidence){
  if(session?.causalLeagueReactionPilotVersion!==8||
    evidence?.basis!=="generated_cover_reaction_windows_not_tracking"||
    evidence.status!=="no_supported_option"||evidence.selectedChoice!==null||
    evidence.opponentReaction?.scenarioOrigin?.version!==8||
    !Array.isArray(evidence.considered)||evidence.considered.length<2||
    !Array.isArray(evidence.opponentReaction.options)||
    evidence.opponentReaction.options.length!==evidence.considered.length)return false;
  return evidence.considered.every(o=>o.available===false&&
    (o.reason==="covered_lane"||o.reason==="late_receiver")&&
    evidence.opponentReaction.options.some(r=>r.choice===o.choice&&r.receiverId===o.receiverId&&
      (r.laneState==="covered"||r.receptionSeconds>r.deadlineSeconds)));
}

export function resolveMeetingForwardChoice(session, pressure, workload) {
  if (![1, 2, 3, 4].includes(session?.causalMeetingForwardDecisionVersion) ||
      selectedRoute(session)?.name !== "third_man" || !finite(pressure)) return null;
  const shape = session.opponent?.tacticalBehaviour;
  const laneCover = shape?.passingLaneCover;
  if (shape?.pressCoordination !== "collective" ||
      !["central", "wide"].includes(laneCover)) return null;
  const lineup = session.lineupSnapshot;
  if (!Array.isArray(lineup) || lineup.length !== 11 ||
      lineup.some(p => !p?.playerId || p.matchFitKnown !== true ||
        !finite(p.matchScore) || p.matchScore < 0 || p.matchScore > 100) ||
      new Set(lineup.map(p => p.playerId)).size !== 11) return null;
  const profile = session.teamFitSnapshot?.tacticalProfile;
  if (!["buildUpScore", "balanceScore", "widthScore", "restDefenseScore"]
      .every(key => finite(profile?.[key]) && profile[key] >= 0 && profile[key] <= 100)) return null;
  const best = (positions, roles) => lineup.filter(p =>
    positions.includes(p.position) && (!roles || roles.includes(p.roleId)))
    .sort((a,b) => b.matchScore-a.matchScore || String(a.playerId).localeCompare(String(b.playerId)))[0];
  const keeper = best(["GK"]), stopper = best(["CB"]);
  const forward = best(["ST"], ["linking_striker"]);
  const centralPositions=["DM","CM","AM"];
  const centralRoles=["balancing_six","holding_midfielder","deep_playmaker",
    "regista","box_to_box","classic_ten","free_creator","pressing_midfielder"];
  const widePositions=["LW","RW"],wideRoles=["wide_dribbler"];
  let central=best(centralPositions,centralRoles),wide=best(widePositions,wideRoles);
  if (!keeper || !stopper || !forward || !central || !wide) return null;
  // Fotballboka: meeting support and a third player's movement must be
  // coordinated with the defensive balance. A passer may remain in place;
  // an advancing receiver must not simultaneously own a reserved duty.
  // The chosen outlet becomes a candidate, not a mandatory pass through cover.
  const duties=resolveActivePhaseResponsibilities(session)?.phases.in_possession;
  const outlet=duties&&lineup.find(p=>p.playerId===duties.forward_outlet.playerId);
  const reserved=new Set(duties?[duties.depth_cover.playerId,duties.screen.playerId]:[]);
  const eligible=(p,positions,roles)=>p&&positions.includes(p.position)&&roles.includes(p.roleId)&&!reserved.has(p.playerId);
  const receiverFor=(positions,roles)=>eligible(outlet,positions,roles)?outlet:
    lineup.filter(p=>eligible(p,positions,roles)).sort((a,b)=>b.matchScore-a.matchScore||a.playerId.localeCompare(b.playerId))[0];
  const requestedCentral=eligible(outlet,centralPositions,centralRoles);
  const requestedWide=eligible(outlet,widePositions,wideRoles);
  const requestedTurn=session.causalMeetingForwardDecisionVersion>=2&&
    eligible(outlet,["ST"],["channel_runner","advanced_forward"]);
  const phaseCentral=receiverFor(centralPositions,centralRoles),phaseWide=receiverFor(widePositions,wideRoles);
  // Do not partially apply a plan that cannot supply both existing alternatives.
  const phaseResponsibility=(requestedCentral||requestedWide||requestedTurn)&&phaseCentral&&phaseWide?
    {basis:"authored_phase_duties_not_observed",phase:"in_possession",depthId:duties.depth_cover.playerId,
      screenId:duties.screen.playerId,outletId:outlet.playerId}:null;
  if(phaseResponsibility){central=phaseCentral;wide=phaseWide;}
  // Every candidate shares the same covered central reception. A documented
  // first touch AND a perception cue can mitigate a small portion of that
  // penalty, once per candidate, not grant an extra phase or xG. 0.03 is a
  // provisional game coefficient, not measured skill or body orientation.
  const cues = ["vision","game_reading","anticipation"].filter(k=>forward.sourcedReceivingSkills?.includes(k));
  const receiving = session.causalMeetingForwardDecisionVersion === 4 && laneCover === "central" &&
    forward.sourcedReceivingSkills?.includes("first_touch") && cues.length
    ? {skills:["first_touch",...cues],coverRelief:0.03,basis:"source_backed_receiving_cues_not_observed_orientation"} : null;
  const restart=resolveLeagueRetainedRestart(session,forward);
  const make = (choice, receiver, metricNames, penalty) => {
    penalty = Math.max(0,penalty-(receiving?.coverRelief||0));
    const players = restart?[...new Map([restart.player,forward,receiver].map(p=>[p.playerId,p])).values()]:[keeper, stopper, forward, receiver];
    const metricValues = metricNames.map(key => profile[key]);
    return {choice, receiver, players, metricNames, metricValues, penalty,
      probability: buildUpProbability(players, metricValues, pressure, workload, penalty)};
  };
  // Both alternatives start with a central feed. A lateral layoff can reduce
  // the *exit* exposure, but central coverage still penalizes the feed.
  // These are deliberately explicit provisional game constants, not statistics.
  const alternatives = [
    make("central_layoff", central, ["buildUpScore","balanceScore"], laneCover === "central" ? 0.20 : 0),
    make("wide_layoff", wide, ["buildUpScore","balanceScore","widthScore"], laneCover === "central" ? 0.10 : 0.20)
  ];
  // v2: a turn is a simulated alternative, not an observed receiving angle.
  // Only a documented creative striker, explicit high line and known collective
  // cover permit this candidate. A distinct depth runner must actually start.
  const depthRunner = phaseResponsibility?receiverFor(["ST"],["channel_runner","advanced_forward"]):best(["ST"], ["channel_runner", "advanced_forward"]);
  const highLine = session.opponent?.styleTraits?.highLine;
  const depth = profile.depthScore;
  if (session.causalMeetingForwardDecisionVersion >= 2 &&
      finite(highLine) && highLine >= 62 && highLine <= 100 &&
      finite(depth) && depth >= 0 && depth <= 100 &&
      depthRunner && depthRunner.playerId !== forward.playerId &&
      ["dribbling", "vision"].every(skill => forward.sourcedCreativeSkills?.includes(skill))) {
    // A turn adds execution risk even where the opponent covers wide.
    // Same existing route probability, no extra roll, no extra xG.
    alternatives.push(make("turn_and_release", depthRunner,
      ["buildUpScore", "depthScore"], laneCover === "central" ? 0.25 : 0.05));
  }
  let selected = alternatives.slice().sort((a,b) => b.probability-a.probability ||
    Number(b.choice === (laneCover === "central" ? "wide_layoff" : "central_layoff")) -
    Number(a.choice === (laneCover === "central" ? "wide_layoff" : "central_layoff")))[0];
  // Retention is a different objective, not a more profitable breakthrough.
  // Only in a patient plan, with a known non-losing score and a documented
  // shielding skill, accept slower progress when the attacking options are poor.
  const planId = session.activePlanSnapshot?.id || session.tacticSnapshot?.id || session.selectedTacticId;
  const support = best(["DM","CM"], ["balancing_six","holding_midfielder","deep_playmaker","regista","box_to_box"]);
  const score = session.score;
  if (session.causalMeetingForwardDecisionVersion >= 3 &&
      planId === "patient_build_up" && finite(score?.for) && finite(score?.against) &&
      score.for >= 0 && score.against >= 0 && score.for >= score.against &&
      forward.sourcedHoldUpSkills?.includes("hold_up_play") && support &&
      selected.probability <= 0.45) {
    const retain = make("shield_and_recycle", support, ["buildUpScore","balanceScore"],
      laneCover === "central" ? 0.10 : 0.03);
    // Compare success probabilities, not additive xG. The thresholds are
    // explicit game-policy heuristics, not measured football behaviour.
    if (retain.probability >= selected.probability + 0.05) {
      alternatives.push(retain);
      selected = retain;
    }
  }
  let spatialChoice=resolveSpaceChoice(session,forward,alternatives,selected);
  // V7: qualify an actual return outlet only after attack windows close.
  // Keep the existing retention execution and single phase; never grant xG.
  if([7,8].includes(session.causalLeagueReactionPilotVersion)&&session.causalMeetingForwardDecisionVersion>=3&&
    planId==="patient_build_up"&&spatialChoice?.evidence?.status==="no_supported_option"&&
    spatialChoice.evidence.opponentReaction?.scenarioOrigin?.version===session.causalLeagueReactionPilotVersion&&
    !alternatives.some(a=>a.choice==="shield_and_recycle")&&
    forward.sourcedHoldUpSkills?.includes("hold_up_play")){
    const returnSupport=receiverFor(["DM","CM"],["balancing_six","holding_midfielder","deep_playmaker","regista","box_to_box"]);
    if(returnSupport&&returnSupport.playerId!==forward.playerId){
      const recycle=make("shield_and_recycle",returnSupport,["buildUpScore","balanceScore"],0.10);
      const trial=resolveSpaceChoice(session,forward,[...alternatives,recycle],recycle);
      if(trial?.selected===recycle&&trial.evidence.opponentReaction?.scenarioOrigin?.version===session.causalLeagueReactionPilotVersion){
        alternatives.push(recycle);
        spatialChoice={...trial,evidence:{...trial.evidence,previousChoice:selected.choice,status:"changed",
          dynamicLeagueRecycle:{basis:"closed_attack_windows_return_outlet_not_tracking",
            receiverId:returnSupport.playerId,baseline:spatialChoice.evidence.considered,
            extraRandomDraws:0,scoring:"existing_retention_only"}}};
      }
    }
  }
  if(spatialChoice?.selected)selected=spatialChoice.selected;
  // V8: the generated local model has actually rejected every available
  // action, including a qualified return outlet if one was possible. Do
  // not confuse this with missing spatial evidence or unknown coverage.
  const denied=confirmedLeagueWindowClosure(session,spatialChoice?.evidence);
  if(denied)spatialChoice={...spatialChoice,evidence:{...spatialChoice.evidence,
    executionGate:{basis:"all_modelled_windows_unavailable",status:"blocked",
      attemptedChoice:selected.choice,attemptedReceiverId:selected.receiver.playerId,
      baselineProbability:Math.round(selected.probability*1000)/1000,
      executionProbability:0,extraRandomDraws:0}}};
  return {...selected, ...(denied?{probability:0}:{}), forward, ...(restart?{retainedRestart:{...restart.evidence,participantIds:selected.players.map(p=>p.playerId)}}:{}), ...(spatialChoice?{spatialChoice:spatialChoice.evidence}:{}), ...(phaseResponsibility?{phaseResponsibility:{...phaseResponsibility,
    requestedOutletAvailable:alternatives.some(a=>a.receiver.playerId===phaseResponsibility.outletId),
    selectedReceiverId:selected.receiver.playerId}}:{}), ...(receiving ? {receiving} : {}), version: receiving ? 4 : selected.choice === "shield_and_recycle" ? 3 : alternatives.length > 2 ? 2 : 1, alternatives: alternatives.map(a => ({
    choice: a.choice, receiverId: a.receiver.playerId, coverPenalty: a.penalty,
    probability: Math.round(a.probability*1000)/1000
  }))};
}

// A direct-plan aerial flick is a game-model candidate, not an observed
// aerial duel. Require a source-backed heading skill and distinct runners.
export function resolveDirectFlickChoice(session, pressure, workload, baselineProbability) {
  const plan = session?.activePlanSnapshot?.id || session?.tacticSnapshot?.id || session?.selectedTacticId;
  const shape = session?.opponent?.tacticalBehaviour;
  const line = session?.opponent?.styleTraits?.highLine;
  if (session?.causalDirectFlickVersion !== 1 || plan !== "direct_second_balls" ||
      shape?.pressCoordination !== "collective" ||
      !["central", "wide"].includes(shape.passingLaneCover) ||
      !finite(line) || line < 62 || line > 100 || !finite(pressure) ||
      !finite(baselineProbability)) return null;
  const lineup = session.lineupSnapshot;
  const profile = session.teamFitSnapshot?.tacticalProfile;
  if (!Array.isArray(lineup) || lineup.length !== 11 ||
      lineup.some(p => !p?.playerId || p.matchFitKnown !== true ||
        !finite(p.matchScore) || p.matchScore < 0 || p.matchScore > 100) ||
      new Set(lineup.map(p=>p.playerId)).size !== 11 ||
      !["depthScore","balanceScore","restDefenseScore"].every(k=>
        finite(profile?.[k]) && profile[k]>=0 && profile[k]<=100)) return null;
  const best = (positions, roles, predicate = () => true) => lineup.filter(p=>
    positions.includes(p.position) && (!roles || roles.includes(p.roleId)) && predicate(p))
    .sort((a,b)=>b.matchScore-a.matchScore || String(a.playerId).localeCompare(String(b.playerId)))[0];
  const passer = best(["GK","CB"]);
  const forward = best(["ST"],["linking_striker","target_striker"],
    p=>Array.isArray(p.sourcedAerialSkills) && p.sourcedAerialSkills.includes("heading"));
  const runner = best(["ST"],["channel_runner","advanced_forward"]);
  const support = best(["DM","CM"],["balancing_six","holding_midfielder","box_to_box","pressing_midfielder","deep_playmaker","regista"]);
  if (!passer || !forward || !runner || !support) return null;
  const players = [passer,forward,runner,support];
  const metricNames = ["depthScore","balanceScore"];
  const metricValues = metricNames.map(k=>profile[k]);
  // Extra timing demand, not empirical accuracy. Compare against the
  // existing direct outlet rather than awarding a heading bonus.
  const probability = buildUpProbability(players,metricValues,pressure,workload,0.02);
  if (probability <= baselineProbability) return null;
  return {players,metricNames,metricValues,probability,forward,runner,support,
    baselineProbability};
}

// A bounded opponent response to two completed, successful direct outlets
// in the same authored landing area. No learning from recommendations alone.
function secondBallOpponentResponse(session,policy) {
  const rule=policy.opponentAdaptation;
  if (rule?.basis!=="authored_second_ball_cover_response" || rule.evidence!=="supported" ||
      session.opponent?.tacticalBehaviour?.pressCoordination!=="collective" ||
      !finite(rule.advanceSeconds) || rule.advanceSeconds<=0 || rule.advanceSeconds>2) return null;
  const history=session.timeline;
  if (!Array.isArray(history) || history.length<2) return null;
  const observedSegments=[history.length-2,history.length-1];
  if (!observedSegments.every(index=>{
    const entry=history[index], phase=entry?.tacticalPhase, support=phase?.evidence?.secondBallSupport;
    return entry?.segment===index && phase?.situation==="high_press_vs_build_up" &&
      phase.planId==="direct_second_balls" && phase.route==="direct_outlet" &&
      phase.status==="breakthrough" && support?.basis==="simulated_second_ball_arrival_not_tracking" &&
      support.status==="supported" && typeof support.selectedSupportId==="string" &&
      Array.isArray(support.candidates) && support.candidates.some(c=>c?.playerId===support.selectedSupportId&&c.reason==="available") &&
      support.landing?.x===policy.landing.x && support.landing?.y===policy.landing.y;
  })) return null;
  const readySeconds=Math.max(0,policy.opponentReadySeconds-rule.advanceSeconds);
  if (readySeconds===policy.opponentReadySeconds) return null;
  return {basis:"simulated_repeated_direct_outlet_cover",observedSegments,
    previousReadySeconds:policy.opponentReadySeconds,readySeconds,
    advanceSeconds:policy.opponentReadySeconds-readySeconds};
}

// Authored game-scenario geometry in metres, not tracked positions or
// measured speed. The candidate changes the existing support group only.
export function resolveSecondBallSupport(session, players) {
  const policy = session?.opponent?.tacticalBehaviour?.ownSecondBallSupport;
  const plan = session?.activePlanSnapshot?.id || session?.tacticSnapshot?.id || session?.selectedTacticId;
  const inRange = (n,lo,hi) => finite(n) && n >= lo && n <= hi;
  const point = p => inRange(p?.x,0,105) && inRange(p?.y,0,68);
  if (plan !== "direct_second_balls" || policy?.basis !== "authored_second_ball_support" ||
      policy.evidence !== "supported" || !point(policy.landing) ||
      !inRange(policy.ballArrivalSeconds,0.1,15) ||
      !inRange(policy.opponentReadySeconds,0,15) ||
      !Array.isArray(players) || players.length !== 3 ||
      policy.passerId !== players[0].playerId || policy.forwardId !== players[1].playerId ||
      !Array.isArray(policy.candidates) || policy.candidates.length < 1 || policy.candidates.length > 4 ||
      new Set(policy.candidates.map(c=>c?.playerId)).size !== policy.candidates.length) return null;
  const lineup = session.lineupSnapshot;
  if (!Array.isArray(lineup) || lineup.length !== 11 ||
      lineup.some(p=>!p?.playerId) || new Set(lineup.map(p=>p.playerId)).size !== 11) return null;
  const duties = resolveActivePhaseResponsibilities(session);
  if (session.phaseResponsibilityPlan?.planId === plan && !duties) return null;
  const d = duties?.phases.in_possession;
  const reserved = new Set([players[0].playerId,players[1].playerId,
    ...(d?[d.depth_cover.playerId,d.screen.playerId]:[])]);
  const response=secondBallOpponentResponse(session,policy);
  const opponentReadySeconds=response?.readySeconds ?? policy.opponentReadySeconds;
  const candidates = [];
  for (const candidate of policy.candidates) {
    if (!point(candidate?.origin) || !inRange(candidate.speedMetersPerSecond,0.1,9) ||
        !inRange(candidate.reactionSeconds,0,5)) return null;
    const player = lineup.find(p=>p.playerId===candidate.playerId);
    if (!player || !["DM","CM"].includes(player.position) || player.matchFitKnown !== true ||
        !inRange(player.matchScore,0,100)) return null;
    const distance = Math.hypot(candidate.origin.x-policy.landing.x,candidate.origin.y-policy.landing.y);
    const ready = candidate.reactionSeconds+distance/candidate.speedMetersPerSecond;
    const arrival = Math.max(ready,policy.ballArrivalSeconds);
    const reservedDuty=reserved.has(player.playerId);
    const previouslyAvailable=!reservedDuty && arrival+0.2<=policy.opponentReadySeconds;
    const reason = reservedDuty ? "reserved_duty" :
      arrival+0.2 <= opponentReadySeconds ? "available" : "too_late";
    candidates.push({player,arrival,previouslyAvailable,observation:{playerId:player.playerId,
      distanceMeters:Math.round(distance*100)/100,readySeconds:Math.round(ready*100)/100,
      reason}});
  }
  const rank=(a,b)=>a.arrival-b.arrival || b.player.matchScore-a.player.matchScore ||
      a.player.playerId.localeCompare(b.player.playerId);
  const chosen = candidates.filter(c=>c.observation.reason==="available").sort(rank)[0];
  const previous = candidates.filter(c=>c.previouslyAvailable).sort(rank)[0];
  const closedByResponse=Boolean(response && previous && !chosen);
  return {player:chosen?.player || null,previousPlayer:response?previous?.player:null,
    closedByResponse,evidence:{
    basis:"simulated_second_ball_arrival_not_tracking",status:chosen?"supported":"no_supported_support",
    landing:{x:policy.landing.x,y:policy.landing.y},ballArrivalSeconds:policy.ballArrivalSeconds,
    opponentReadySeconds,baselineSupportId:players[2].playerId,
    ...(response?{opponentAdaptation:{...response,
      status:closedByResponse?"closed_window":previous?"window_remains":"no_initial_window",
      previousSupportId:previous?.player.playerId || null}}:{}),
    selectedSupportId:chosen?.player.playerId || null,
    candidates:candidates.map(c=>c.observation),extraRandomDraws:0}};
}

// Read-only pre-pass preview: no execution, random draw or xG calculation.
export function previewCentralBuildUpWindow(session) {
  const pressure=pressingOpponent(session?.opponent);
  if (pressure===null) return null;
  const meeting=resolveMeetingForwardChoice(session,pressure,opponentPressWorkload(session));
  const spatial=meeting?.spatialChoice;
  if (meeting?.choice!=="central_layoff" || spatial?.selectedChoice!=="central_layoff" ||
      spatial.planId!=="patient_build_up" || spatial.period!==session.timeline?.length ||
      !["kept","changed"].includes(spatial.status)) return null;
  const available=spatial.considered?.find(c=>c.choice==="central_layoff" &&
    c.receiverId===meeting.receiver.playerId && c.available===true && c.lane==="open");
  if (!available) return null;
  const duties=resolveActivePhaseResponsibilities(session);
  if (session.phaseResponsibilityPlan?.planId==="patient_build_up" && !duties) return null;
  const d=duties?.phases.in_possession;
  if (d && [d.depth_cover.playerId,d.screen.playerId].includes(meeting.receiver.playerId)) return null;
  return {basis:"validated_central_window_preview_not_execution",period:spatial.period,
    receiverId:meeting.receiver.playerId,choice:meeting.choice,probability:Math.round(meeting.probability*1000)/1000,
    extraRandomDraws:0};
}

// Bounded route-level game heuristic for the league pilot. No measured
// geometry, inferred ball recovery, or additional execution roll.
function resolveLeagueDirectResponse(session,players) {
  const policy=session.autonomousPlanScenario, opponent=session.opponent;
  const shape=opponent?.tacticalBehaviour;
  const history=session.timeline, changes=session.planChanges;
  if (policy?.basis!=="league_home_press_escape" || policy.directResponseVersion!==1 ||
      !["brann","rosenborg"].includes(opponent?.id) || opponent.isClubProfile!==true ||
      opponent.homeAway!=="home" || opponent.isPlayoff || !opponent.matchId ||
      !opponent.matchupStyles?.includes("high_press") ||
      shape?.pressCoordination!=="collective" || shape.passingLaneCover!=="central" ||
      shape.ownSecondBallSupport != null || !Array.isArray(history) || history.length<2 ||
      !Array.isArray(changes)) return null;
  const live=session.matchClockVersion===2 && policy.returnVersion===1;
  if (!live && changes.length>1) return null;
  const directFromKickoff=changes.length===0 && session.tacticSnapshot?.id==="direct_second_balls";
  const change=changes.at(-1), evaluation=change?.evaluation;
  // Manuelt planvalg er bindende for eget lag. Motstanderen kan likevel
  // lese to fullførte oppspill etter det faktiske byttet.
  // Den første evalueringen tilhører manageren. For nye kamper kan
  // motstanderen lese også en senere serie etter en svak start.
  const observedPlan=live && !directFromKickoff;
  if (observedPlan) {
    if (change?.toPlanId!=="direct_second_balls" ||
        (change.trigger && change.trigger.basis!=="repeated_league_build_up_losses") ||
        !Number.isInteger(change.atSegment) || change.atSegment<0 ||
        change.atSegment+2>history.length ||
        !changes.every((c,i)=>Number.isInteger(c?.atSegment) && c.atSegment>=0 &&
          (i===0 || (changes[i-1].atSegment<=c.atSegment && changes[i-1].toPlanId===c.fromPlanId)))) return null;
  }
  if (!observedPlan && !directFromKickoff && (change?.trigger?.basis!=="repeated_league_build_up_losses" ||
      change.fromPlanId!=="patient_build_up" || change.toPlanId!=="direct_second_balls" ||
      evaluation?.status!=="improvement_observed" ||
      !Array.isArray(evaluation.observations) || evaluation.observations.length!==2 ||
      !evaluation.observations.every(item=>item?.outcome==="breakthrough"))) return null;
  if (players.length!==3 || new Set(players.map(p=>p.playerId)).size!==3) return null;
  const segments=[history.length-2,history.length-1];
  const triggerSegments=change?.trigger?.observedSegments;
  if (!observedPlan && !directFromKickoff && (!Array.isArray(triggerSegments) || triggerSegments.length!==2 ||
      !Number.isInteger(triggerSegments[0]) || triggerSegments[0]<0 ||
      triggerSegments[1]!==triggerSegments[0]+1 ||
      !evaluation.observations.every((item,i)=>item.segment===triggerSegments[1]+1+i) ||
      segments[0]<=triggerSegments[1])) return null;
  const playerIds=players.map(p=>p.playerId);
  if (!segments.every(index=>{
    const period=history[index], phase=period?.tacticalPhase, evidence=phase?.evidence;
    return period?.segment===index && phase?.situation==="high_press_vs_build_up" &&
      phase.planId==="direct_second_balls" && phase.route==="direct_outlet" &&
      phase.status==="breakthrough" && evidence?.coordination==="collective" &&
      evidence.laneCover==="central" && !evidence.directFlick && !evidence.secondBallSupport &&
      Array.isArray(evidence.support) && evidence.support.length===3 &&
      evidence.support.every((player,i)=>player?.playerId===playerIds[i] &&
        (!live || (player.roleId===players[i].roleId && player.position===players[i].position)));
  })) return null;
  return {basis:"simulated_league_direct_route_anticipation",observedSegments:segments,
    playerIds,coverPenalty:0.08,extraRandomDraws:0};
}

// En kollektiv forskyvning binder pressleddet i to femminuttersperioder.
// Bruk faktisk registrert ruteforsvar og samme aktører. Ingen sporingsdata.
export function previewLeagueReturn(session) {
  const history=session.timeline, period=history.length;
  const last=history.at(-1), phase=last?.tacticalPhase;
  const response=phase?.evidence?.leagueDirectResponse;
  const lineup=session.lineupSnapshot;
  if (session.matchClockVersion!==2 || session.autonomousPlanScenario?.returnVersion!==1 ||
      period<5 || period>16 || last?.segment!==period-1 ||
      phase?.status!=="turnover" || phase.route!=="direct_outlet" ||
      phase.planId!=="direct_second_balls" || phase.situation!=="high_press_vs_build_up" ||
      response?.basis!=="simulated_league_direct_route_anticipation" ||
      !Array.isArray(lineup) || lineup.length!==11 || new Set(lineup.map(p=>p?.playerId)).size!==11 ||
      lineup.some(p=>!p?.playerId || !p.roleId || !finite(p.matchScore) || p.matchScore<0 || p.matchScore>100) ||
      session.opponent?.tacticalBehaviour?.ownSpaceChoice) return null;
  const direct=supportedPlayers(lineup,ROUTES.direct_outlet.positions);
  const verified=direct && resolveLeagueDirectResponse({...session,timeline:history.slice(0,-1)},direct);
  if (!verified || !verified.observedSegments.every((v,i)=>response.observedSegments?.[i]===v) ||
      !direct.every((p,i)=>response.playerIds?.[i]===p.playerId &&
        phase.evidence.support?.[i]?.playerId===p.playerId)) return null;
  const candidate={...session,activePlanSnapshot:session.tacticSnapshot};
  const duties=resolveActivePhaseResponsibilities(candidate)?.phases.in_possession;
  if (session.phaseResponsibilityPlan && !duties) return null;
  const players=supportedPlayers(lineup,ROUTES.third_man.positions);
  const profile=session.teamFitSnapshot?.tacticalProfile;
  const metrics=ROUTES.third_man.metrics.map(k=>profile?.[k]);
  const pressure=pressingOpponent(session.opponent);
  if (!players || !finite(pressure) || ![...metrics,profile?.restDefenseScore].every(v=>finite(v)&&v>=0&&v<=100) ||
      (duties && [duties.depth_cover,duties.screen].some(d=>d.playerId===players[3].playerId))) return null;
  const workload=opponentPressWorkload(session);
  const probability=buildUpProbability(players,metrics,pressure,workload,0);
  const alternative=buildUpProbability(direct,[profile.depthScore,profile.balanceScore],pressure,workload,verified.coverPenalty);
  if (!finite(alternative) || probability<=alternative) return null;
  return {basis:"simulated_third_man_vs_committed_outlet_cover",period,
    playerIds:players.map(p=>p.playerId),probability,alternative,extraRandomDraws:0};
}

function committedOutletCover(session,route,players) {
  const change=session.planChanges?.at(-1), preview=change?.trigger?.preview;
  const elapsed=session.timeline?.length-preview?.period;
  if (change?.trigger?.basis!=="league_controlled_return" || ![0,1].includes(elapsed) ||
      route.name!=="third_man" || session.activePlanSnapshot?.id!=="patient_build_up" ||
      session.opponent?.tacticalBehaviour?.passingLaneCover!=="central" ||
      session.opponent.tacticalBehaviour.pressCoordination!=="collective" ||
      !players.every((p,i)=>p.playerId===preview.playerIds?.[i])) return false;
  return true;
}

// To gjennombrudd på samme kant gir backen markeringsansvar og stopperen
// sikring. Flytt eksisterende dekning i ti minutter, uten ekstra trekk.
// Ett slikt grep per kamp. Avbryt hvis spillerne eller pressformen endres.
// Én vending med to forsøk før markøren kan flyttes. Kun tidligere
// perioder er synlige. Ved bytte av aktør eller pressbilde avbrytes serien.
function oppositeWing(session,route,players,metrics,pressure,workload,flank) {
  const history=session.timeline;
  if (session.autonomousPlanScenario?.wingVersion!==1 || session.matchClockVersion!==2 ||
      route.name!=="switch_play" || session.activePlanSnapshot?.id!=="wide_fast_433" ||
      session.managerPlanLock || session.managerPlanPreference || session.managerMarkingPreference ||
      session.individualMarking || !session.planChanges?.at(-1)?.trigger ||
      session.opponent.tacticalBehaviour?.passingLaneCover!=="central" ||
      session.opponent.tacticalBehaviour.pressCoordination!=="collective" ||
      !Array.isArray(history) || !players || players.length!==3 || history.length<3) return null;
  // Første balltap låser den opprinnelige backen til sin kant i de to forsøkene.
  const start=history.findIndex(p=>p.tacticalPhase?.evidence?.leagueFlankCover);
  const elapsed=history.length-start;
  if (start<2 || elapsed<1 || elapsed>3 || (elapsed===1 && !flank)) return null;
  const lost=history[start].tacticalPhase, cover=lost.evidence.leagueFlankCover;
  const target=players[2], side=target.position==="LW"?"RW":"LW";
  const other=supportedPlayers(session.lineupSnapshot,[[side]])?.[0];
  if (!other?.roleId || other.playerId===target.playerId || cover.targetId!==target.playerId ||
      cover.basis!=="simulated_flank_marking" || lost.status!=="turnover" ||
      lost.evidence.laneCover!=="wide" || session.planChanges.at(-1).atSegment>start-2) return null;
  const xi=readOpponentFixtureIdentity(session)?.lineup;
  const marker=xi?.find(p=>p.position===(side==="LW"?"RB":"LB"));
  if (!marker || !xi.some(p=>p.playerId===cover.markerId) || !xi.some(p=>p.playerId===cover.coverId)) return null;
  const next=[players[0],players[1],other];
  if (!history.slice(start-2).every((entry,i)=>{
    const p=entry.tacticalPhase,e=p?.evidence;
    return entry.segment===start-2+i && p?.route==="switch_play" && p.planId==="wide_fast_433" &&
      e?.pressIntensity===pressure && e.coordination==="collective" && e.support?.length===3 &&
      (i<2?p.status==="breakthrough" && e.laneCover==="central":i===2 ||
        e.wingSwitch?.fromSegment===start && e.wingSwitch.toId===other.playerId &&
        (elapsed===3?p.status==="breakthrough":["breakthrough","turnover"].includes(p.status))) &&
      (i<=2?players:next).every((a,j)=>a.roleId && e.support[j]?.playerId===a.playerId &&
        e.support[j].roleId===a.roleId && e.support[j].position===a.position);
  })) return null;
  const tracked=elapsed===3;
  const covered=buildUpProbability(players,metrics,pressure,workload,0.2);
  const projected=buildUpProbability(next,metrics,pressure,workload,tracked?0.2:0);
  if (!tracked && projected-covered<0.03) return null;
  return {players:next,tracked,evidence:{fromSegment:start,fromId:target.playerId,toId:other.playerId,
    attempt:elapsed,extraRandomDraws:0,...(tracked?{markerId:marker.playerId,coverId:cover.coverId,
      observedSegments:[start+1,start+2]}:{})}};
}

function leagueFlankCover(session,route) {
  const history=session.timeline, shape=session.opponent?.tacticalBehaviour;
  if (session.matchClockVersion!==2 || session.autonomousPlanScenario?.returnVersion!==1 ||
      !Array.isArray(history) || history.length<2 || !["third_man","switch_play"].includes(route.name) ||
      shape?.pressCoordination!=="collective" || shape.passingLaneCover!=="central" ||
      shape.ownSpaceChoice || shape.opponentReaction || session.opponent.isPlayoff) return null;
  const previous=history.find(p=>p?.tacticalPhase?.evidence?.leagueFlankCover);
  const start=previous?.segment??history.length;
  if (history.length-start>1) return null;
  const phases=history.slice(start-2,start).map(p=>p.tacticalPhase);
  const target=phases[0]?.evidence?.support?.at(-1);
  if (!["LW","RW","LB","RB"].includes(target?.position) ||
      !session.lineupSnapshot?.some(p=>p.playerId===target.playerId && p.position===target.position &&
        p.roleId===target.roleId && p.matchFitKnown===true) ||
      !phases.every((p,i)=>history[start-2+i].segment===start-2+i &&
        p?.situation==="high_press_vs_build_up" && p.status==="breakthrough" &&
        p.route===route.name && p.planId===(session.activePlanSnapshot||session.tacticSnapshot)?.id &&
        p.evidence?.coordination==="collective" && p.evidence.laneCover==="central" &&
        (p.route==="switch_play" || p.evidence.meetingForward?.choice==="wide_layoff") &&
        p.evidence.support?.at(-1)?.playerId===target.playerId)) return null;
  const xi=readOpponentFixtureIdentity(session)?.lineup;
  const marker=xi?.find(p=>p.position===(target.position.startsWith("L")?"RB":"LB"));
  const cover=xi?.find(p=>p.position==="CB");
  if (!marker || !cover) return null;
  return {basis:"simulated_flank_marking",observedSegments:[start-2,start-1],
    targetId:target.playerId,markerId:marker.playerId,coverId:cover.playerId,
    direction:"inside_out",extraRandomDraws:0};
}

// Etter et faktisk balltap mot ruteforsvaret kan den andre indreløperen
// overta støtten. Modellen bruker plasser i formasjonen, ikke målte løp.
// To forsøk og én mulig reaksjon, høyst én slik serie i kampen.
function rotateSecondBallSupport(session,players,metrics,pressure,workload) {
  const history=session.timeline, policy=session.autonomousPlanScenario;
  if (session.matchClockVersion!==2 || policy?.rotationVersion!==1 ||
      !Array.isArray(history) || history.length<3 || !Array.isArray(session.planChanges) ||
      session.opponent?.tacticalBehaviour?.ownSecondBallSupport) return null;
  const first=history.findIndex(p=>p?.tacticalPhase?.evidence?.supportRotation);
  const start=first<0?history.length:first, elapsed=history.length-start;
  if (elapsed>2 || (session.planChanges.at(-1)?.atSegment??0)>=start) return null;
  const loss=history[start-1], phase=loss?.tacticalPhase, reaction=phase?.evidence?.leagueDirectResponse;
  if (loss?.segment!==start-1 || phase?.status!=="turnover" || phase.planId!=="direct_second_balls" ||
      phase.route!=="direct_outlet" || phase.situation!=="high_press_vs_build_up" ||
      reaction?.basis!=="simulated_league_direct_route_anticipation" ||
      !players.every((p,i)=>p.playerId===reaction.playerIds?.[i] &&
        p.playerId===phase.evidence.support?.[i]?.playerId && p.roleId===phase.evidence.support[i].roleId)) return null;
  const verified=resolveLeagueDirectResponse({...session,timeline:history.slice(0,start-1)},players);
  if (!verified || !verified.observedSegments.every((v,i)=>reaction.observedSegments?.[i]===v)) return null;

  // Etter et vellykket brudd holder motstanderen den samme ruten
  // stengt én periode til dersom samme trio fortsetter. Et brudd fra
  // denne ekstraperioden kan aldri forlenge dekningen på egen hånd.
  const held=elapsed===0 ? {heldCover:{...verified,
    basis:"simulated_league_direct_cover_held",confirmedAt:start-1}} : null;
  const slots=session.selectedFormationId==="modern_433"?["cm1","cm3"]:
    session.selectedFormationId==="4-3-3"?["lcm","rcm"]:[];
  const lineup=session.lineupSnapshot, original=players[2];
  if (!slots.includes(original.slotId) || lineup.length!==11 ||
      new Set(lineup.map(p=>p.playerId)).size!==11 || new Set(lineup.map(p=>p.slotId)).size!==11) return null;
  const other=lineup.find(p=>p.slotId===slots[1-slots.indexOf(original.slotId)]);
  const duties=resolveActivePhaseResponsibilities(session)?.phases.in_possession;
  if (!other || !other.playerId || other.position!=="CM" || other.matchFitKnown!==true ||
      !["box_to_box","pressing_midfielder"].includes(other.roleId) ||
      !finite(other.matchScore) || other.matchScore<0 || other.matchScore>100 ||
      (session.phaseResponsibilityPlan?.planId===phase.planId && !duties) ||
      (duties && [duties.depth_cover,duties.screen].some(d=>d.playerId===other.playerId)) ||
      tirednessOf(other,history.length*5)>tirednessOf(original,history.length*5)) return held;
  const alternative=[players[0],players[1],other];
  const covered=buildUpProbability(players,metrics,pressure,workload,verified.coverPenalty);
  const projected=buildUpProbability(alternative,metrics,pressure,workload,0);
  if (projected<=covered) return held;
  for(let i=start;i<history.length;i++){
    const p=history[i]?.tacticalPhase, prior=p?.evidence?.supportRotation;
    if (history[i]?.segment!==i || prior?.start!==start || prior.supportId!==other.playerId ||
        p.planId!==phase.planId || p.route!==phase.route || p.status!=="breakthrough" ||
        !alternative.every((actor,j)=>actor.playerId===p.evidence.support?.[j]?.playerId &&
          actor.roleId===p.evidence.support[j].roleId)) return null;
  }
  return {players:alternative,evidence:{basis:"simulated_opposite_midfielder",start,
    observedLoss:start-1,previousId:original.playerId,supportId:other.playerId,supportName:other.name||"Indreløperen",
    fromSlot:original.slotId,toSlot:other.slotId,covered,projected,extraRandomDraws:0}};
}

export function previewHighPressBuildUp(session) {
  return highPressBuildUp(session,null,true);
}
export function resolveHighPressBuildUp(session, { rng = Math.random } = {}) {
  return highPressBuildUp(session,rng,false);
}
function highPressBuildUp(session,rng,preview) {
  if (!session || typeof session !== "object") return null;
  const route = selectedRoute(session);
  const pressure = pressingOpponent(session.opponent);
  if (!route || pressure === null) return null;
  let players = supportedPlayers(
    Array.isArray(session.lineupSnapshot) ? session.lineupSnapshot : [], route.positions
  );
  const flank=leagueFlankCover(session,route);
  const profile = session.teamFitSnapshot?.tacticalProfile;
  const workload = opponentPressWorkload(session);
  const wing=oppositeWing(session,route,players,route.metrics.map(key=>profile?.[key]),pressure,workload,flank);
  if (wing) players=wing.players;
  if (wing?wing.tracked:flank) {
    const tacticalBehaviour={...session.opponent.tacticalBehaviour,passingLaneCover:"wide",pressDirection:flank?.direction||"inside_out"};
    session={...session,opponent:{...session.opponent,tacticalBehaviour}};
  }
  const restDefense = profile?.restDefenseScore;
  let metricNames = route.metrics.slice();
  let metricValues = metricNames.map((metric) => profile?.[metric]);
  if (!players || !finite(restDefense) || !metricValues.every(finite)) return null;

  // Confirmed shape/cover is allowed to counter a route, but unknown cover
  // does NOT mean an open lane. It contributes a neutral adjustment.
  const shape = session.opponent?.tacticalBehaviour;
  const committed = committedOutletCover(session,route,players);
  const coveredLane = !committed && shape?.pressCoordination === "collective" &&
    ((route.name === "third_man" && shape.passingLaneCover === "central") ||
     (route.name === "switch_play" && shape.passingLaneCover === "wide"));
  let meeting = committed ? null : resolveMeetingForwardChoice(session, pressure, workload);
  if (meeting) {
    players = meeting.players;
    metricNames = meeting.metricNames;
    metricValues = meeting.metricValues;
  }
  const baselineProbability = meeting?.probability ??
    buildUpProbability(players, metricValues, pressure, workload, coveredLane ? 0.2 : 0);
  const flick = route.name === "direct_outlet" ?
    resolveDirectFlickChoice(session, pressure, workload, baselineProbability) : null;
  if (flick) {
    players = flick.players;
    metricNames = flick.metricNames;
    metricValues = flick.metricValues;
  }
  const secondBallSupport = !flick && !meeting && route.name === "direct_outlet"
    ? resolveSecondBallSupport(session,players) : null;
  const previousSupportProbability=secondBallSupport?.previousPlayer
    ? buildUpProbability([players[0],players[1],secondBallSupport.previousPlayer],metricValues,pressure,workload,0)
    : baselineProbability;
  if (secondBallSupport?.player) players = [players[0],players[1],secondBallSupport.player];
  // Only a newly closed, previously validated window gets the existing
  // covered-route penalty. One execution draw, no extra chance or xG bonus.
  const supportProbability=secondBallSupport?.player
    ? buildUpProbability(players,metricValues,pressure,workload,0) : baselineProbability;
  const supportDecision=!flick && !meeting && !secondBallSupport && route.name==="direct_outlet" &&
    (session.activePlanSnapshot||session.tacticSnapshot)?.id==="direct_second_balls"
    ? rotateSecondBallSupport(session,players,metricValues,pressure,workload) : null;
  const rotation=supportDecision?.players?supportDecision:null;
  if (rotation) players=rotation.players;
  const leagueDirectResponse = !flick && !meeting && !secondBallSupport && route.name==="direct_outlet" &&
    (session.activePlanSnapshot?.id || session.tacticSnapshot?.id || session.selectedTacticId)==="direct_second_balls"
    ? supportDecision?.heldCover ?? resolveLeagueDirectResponse(session,players) : null;
  let probability = flick?.probability ?? (secondBallSupport?.closedByResponse
    ? Math.min(previousSupportProbability,buildUpProbability(players,metricValues,pressure,workload,0.2))
    : secondBallSupport?.previousPlayer ? Math.min(previousSupportProbability,supportProbability)
    : leagueDirectResponse ? buildUpProbability(players,metricValues,pressure,workload,leagueDirectResponse.coverPenalty)
    : rotation?.evidence.projected ?? supportProbability);
  const feedActors=meeting?.players.filter(p=>p.playerId!==meeting.receiver.playerId||p.playerId===meeting.retainedRestart?.returnReceiverId||p.playerId===meeting.forward.playerId);
  let sequence=meeting&&feedActors?.length>=2?createLeaguePassSequence(session,meeting,probability,
    buildUpProbability(feedActors,metricValues,pressure,workload,meeting.penalty)):null;
  let firstFeed=qualifyLeagueFirstFeed(session,meeting,sequence);
  const alternateFeed=chooseLeagueAlternateFeed(session,meeting,sequence,firstFeed,candidate=>{
    const p=buildUpProbability(candidate.players,metricValues,pressure,workload,candidate.penalty);
    const feed=candidate.players.filter(a=>a.playerId!==candidate.receiver.playerId);
    const revised={...candidate,probability:p};
    return {meeting:revised,sequence:createLeaguePassSequence(session,revised,p,
      buildUpProbability(feed,metricValues,pressure,workload,candidate.penalty))};
  });
  const movedLink=chooseLeagueLinkMovement(session,meeting,sequence,firstFeed,trial=>{
    const revised=resolveMeetingForwardChoice(trial,pressure,workload);
    if(!revised||!revised.probability)return null;
    const feed=revised.players.filter(a=>a.playerId!==revised.receiver.playerId);
    return {meeting:revised,sequence:createLeaguePassSequence(trial,revised,revised.probability,
      buildUpProbability(feed,revised.metricValues,pressure,workload,revised.penalty))};
  });
  // V15: the original movement was rejected after the learned reaction.
  // Compare an explicit coordinated alternative using the actual opposite CB.
  let linkCounter=null;
  if(session.causalLeagueLinkCounterVersion===1&&firstFeed?.linkMovementReaction&&!movedLink&&alternateFeed){
    const trial={...session,leagueLinkCounterTrial:{basis:"link_counter_trial",period:session.timeline.length,
      profileId:session.opponent.id,linkId:sequence.linkId,originalPasserId:sequence.fromId,
      alternatePasserId:alternateFeed.sequence.fromId}};
    const revised=resolveMeetingForwardChoice(trial,pressure,workload);
    const evidence=revised?.spatialChoice?.opponentReaction?.ownLeagueCounter;
    const passer=alternateFeed.meeting.players.find(p=>p.playerId===alternateFeed.sequence.fromId);
    if(revised?.choice==="central_layoff"&&evidence?.action==="wide_decoy_opposite_halfspace"&&passer&&
      !revised.retainedRestart&&!revised.spatialChoice.executionGate){
      const actors=revised.players.map(p=>p.position==="CB"?passer:p);
      const p=buildUpProbability(actors,revised.metricValues,pressure,workload,revised.penalty);
      const candidate={...revised,players:actors,probability:p};
      const feed=actors.filter(a=>a.playerId!==revised.receiver.playerId);
      const chain=createLeaguePassSequence(trial,candidate,p,buildUpProbability(feed,revised.metricValues,pressure,workload,revised.penalty));
      const geometry=qualifyLeagueFirstFeed(trial,candidate,chain);
      const needsRest=session.causalLeagueLinkRestDefenceVersion===1&&!!evidence.markingHandoff?.backMovement;
      const rest=needsRest?qualifyLinkRestDefence(trial,chain,geometry,evidence.markingHandoff):null;
      if(geometry?.counterReaction&&!geometry.screened&&chain.sequenceProbability>alternateFeed.sequence.sequenceProbability&&(!needsRest||rest))
        linkCounter={meeting:candidate,sequence:chain,geometry,evidence:{...evidence,...(rest?{restDefence:rest}:{}),
          previousGeometry:firstFeed,selectedGeometry:geometry,baselineProbability:alternateFeed.sequence.sequenceProbability,
          selectedProbability:chain.sequenceProbability,additionalPasses:0,secondPassRequalified:true}};
    }
  }
  const useMovement=!!movedLink&&(!alternateFeed||
    movedLink.sequence.sequenceProbability>alternateFeed.sequence.sequenceProbability);
  if(linkCounter){
    meeting=linkCounter.meeting;players=meeting.players;metricNames=meeting.metricNames;metricValues=meeting.metricValues;
    sequence={...linkCounter.sequence,linkCounter:linkCounter.evidence};firstFeed=linkCounter.geometry;
  }else if(useMovement){
    meeting=movedLink.meeting;players=meeting.players;metricNames=meeting.metricNames;metricValues=meeting.metricValues;
    sequence={...movedLink.sequence,linkMovement:movedLink.evidence};firstFeed=movedLink.geometry;
  }else if(alternateFeed){
    meeting=alternateFeed.meeting;players=meeting.players;
    sequence={...alternateFeed.sequence,alternateFeed:alternateFeed.evidence};firstFeed=alternateFeed.geometry;
  }
  if(firstFeed){sequence=applyLeagueFirstFeedGeometry(sequence,firstFeed);probability=sequence.sequenceProbability;}
  if (preview) {
    if (!finite(probability) || players.some(p=>!p.roleId || p.matchScore<0 || p.matchScore>100)) return null;
    return {route:route.name,choice:meeting?.spatialChoice?.executionGate||firstFeed?.screened?null:meeting?.choice||null,probability:Math.round(probability*1000)/1000,
      pressure,cover:committed?"direct_outlet":shape?.passingLaneCover||"unknown",
      playerIds:players.map(p=>p.playerId),...(sequence?{passSequence:sequence}:{}),extraRandomDraws:0};
  }
  const reshaped = meeting?.spatialChoice?.collectiveAttackShape?.status === "changed";
  const actions = flick ? [
    "Ballfører vurderer direkte oppspill under press",
    "Ballfører forsøker et løftet oppspill mot hodesterk spiss",
    "Spissen forsøker å stusse ballen mot bakromsløperen",
    "Bakromsløperen forsøker å kontrollere ballen med midtbanestøtte"
  ] : meeting ? [
    meeting.retainedRestart?"Returstøtten starter et nytt oppspillsforsøk":"Keeper trekker til seg første pressledd",
    meeting.retainedRestart?"Midtbanespilleren forsøker oppspill på møtende spiss":linkCounter?"Motsatt stopper forsøker oppspill mens kanten trekker presset":useMovement?"Spissen søker ut av presskyggen før stopperens oppspill":alternateFeed?"Motsatt stopper forsøker oppspill gjennom åpent første pasningsrom":"Stopper forsøker oppspill på møtende spiss",
    meeting.choice === "shield_and_recycle" ? "Spissen forsøker å skjerme ballen mens midtbanen tilbyr støtte" :
    meeting.choice === "turn_and_release" ? "Spissen forsøker å vende med ballen" :
      meeting.choice === "wide_layoff" ? "Spissen forsøker avlegg ut mot bred kant" :
        linkCounter ? "Spissen forsøker avlegg til indreløperen i motsatt halvkorridor" : reshaped ? "Vingen holder bredden, og spissen forsøker å finne indreløperen i halvkorridoren" :
          "Spissen forsøker avlegg til sentral støtte",
    meeting.choice === "shield_and_recycle" ? "Spissen forsøker å spille tilbake til støtte og beholde ballen" :
    meeting.choice === "turn_and_release" ? "Spissen forsøker å frigjøre bakromsspissen" :
      "Mottakeren forsøker å spille laget forbi presset"
  ] : wing ? [route.actions[0],route.actions[1],"Spillet vendes til motsatt ving",
    wing.tracked?"Motsatt back følger vingen etter to gjennombrudd":route.actions[3]] : rotation ? [route.actions[0],route.actions[1],
    "Motsatt indreløper går fram for å støtte spissen",route.actions[3]] : route.actions;
  const rawRoll = Number(rng());
  // An invalid RNG must not create certainty or a phantom success.
  if (!finite(rawRoll)) return null;
  const succeeded = clamp(rawRoll, 0, 0.999999999) < probability;
  const retaining = meeting?.choice === "shield_and_recycle";
  const retained = succeeded && retaining;
  const attacking = succeeded && !retaining;
  const failureStep = flick || retaining || meeting?.choice === "turn_and_release" ? 2 :
    coveredLane ? route.name === "third_man" ? 2 : 1 : actions.length - 1;
  const passSequence=resolveLeaguePassSequence(sequence,rawRoll);
  const gateBlocked=meeting?.spatialChoice?.executionGate?.status==="blocked";
  const steps = actions.map((action, i) => ({
    action:gateBlocked&&i===2?"Alle modellerte pasningsvinduer er stengt eller for sene":gateBlocked&&i===3?"Ingen kvalifisert utvei fra presset":action,
    result: passSequence?.failedLeg===1?(i<1?"available":i===1?"blocked":"not_attempted"):
      passSequence?.failedLeg===2?(i<2?"available":i===2?"blocked":"not_attempted"):
      succeeded || i < (gateBlocked?2:failureStep) ? "available" : "blocked"
  }));
  const xgDeltaFor = attacking ? route.name === "third_man" ? 0.12 : 0.09 : 0;
  const xgDeltaAgainst = retained ? 0 : succeeded ? -0.02
    : restDefense >= 66 ? 0.04 : restDefense < 50 ? 0.12 : 0.08;

  return {
    version: 6,
    situation: "high_press_vs_build_up",
    planId: session?.activePlanSnapshot?.id || session?.selectedTacticId || session?.tacticSnapshot?.id,
    route: route.name,
    status: retained ? "retained" : succeeded ? "breakthrough" : "turnover",
    side: retained ? null : attacking ? "for" : "against",
    probability: Math.round(probability * 1000) / 1000,
    cause: firstFeed?.screened ? "Første modellerte pressledd stenger oppspillet til spissen; avlegget forsøkes ikke." : gateBlocked ? "Ingen modellert pasningsutvei kvalifiserer. Oppspillet brytes i denne simulerte fasen." : retained ? "Spissen skjermer ballen til støtte er tilgjengelig og spiller tilbake. Laget beholder ballen uten gjennombrudd." : succeeded ? flick ? "Spissen stusser oppspillet videre til bakromsløperen." : meeting
      ? reshaped ? "Vingen holder bredden, og indreløperen mottar avlegget i halvkorridoren."
        : meeting.choice === "turn_and_release" ? "Møtende spiss vender med ballen og frigjør bakromsspissen."
        : meeting.choice === "wide_layoff" ? "Møtende spiss legger av mot bredde; laget spiller seg forbi presset." : "Møtende spiss legger av til sentral støtte; laget spiller seg forbi presset."
      : wing ? "Vendingen til motsatt ving bryter presset." : leagueDirectResponse ? "Laget spiller seg forbi presset tross simulert motstandertilpasning til samme oppspillsrute." : route.success
      : flick ? "Det direkte oppspillet med stuss lykkes ikke; ballen tapes." : meeting ? retaining ? "Spissen mister ballen under skjerming." : meeting.choice === "turn_and_release"
        ? "Oppspill og vendingsforsøk lykkes ikke mot presset; ballen tapes."
        : "Oppspill og valgt avlegg lykkes ikke mot presset; ballen tapes."
      : secondBallSupport?.closedByResponse
        ? "Motstanderen kommer tidligere inn i nedfallsrommet, og det direkte oppspillet brytes."
      : leagueDirectResponse ? "Motstanderens simulerte tilpasning gjør den gjentatte oppspillsruten vanskeligere; ballen tapes."
      : wing ? wing.tracked ? "Motsatt back følger vingen og bryter vendingen." : "Laget mister ballen på vei til motsatt ving."
      : coveredLane
        ? "Samordnet press og dokumentert pasningsdekning bryter kjeden."
        : "Utførelsen lykkes ikke mot presset; ballen tapes før neste angrep.",
    steps,
    // Period deltas, not multipliers and not independent per-action bonuses.
    xgDeltaFor,
    xgDeltaAgainst,
    evidence: {
      pressIntensity: pressure,
      laneCover: committed ? "direct_outlet" : shape?.passingLaneCover || "unknown",
      coordination: shape?.pressCoordination || "unknown",
      ...(workload ? { opponentPressWorkload: workload } : {}),
      support: players.map((player) => ({
        playerId: player.playerId, position: player.position, roleId: player.roleId,
        matchScore: player.matchScore
      })),
      metricNames,
      ...(flick ? {directFlick: {
        version: 1, forwardId: flick.forward.playerId, runnerId: flick.runner.playerId,
        supportId: flick.support.playerId, skill: "heading",
        baselineProbability: Math.round(flick.baselineProbability*1000)/1000,
        probability: Math.round(flick.probability*1000)/1000,
        basis: "simulated_direct_plan_and_sourced_heading_not_observed"
      }} : {}),
      ...(secondBallSupport?{secondBallSupport:secondBallSupport.evidence}:{}),
      ...(flank && !wing?{leagueFlankCover:flank}:{}),
      ...(wing?{wingSwitch:wing.evidence}:{}),
      ...(rotation?{supportRotation:rotation.evidence}:{}),
      ...(leagueDirectResponse?{leagueDirectResponse}:{}),
      ...(meeting?.phaseResponsibility?{phaseResponsibility:meeting.phaseResponsibility}:{}),
      ...(meeting ? {meetingForward: {
        version: meeting.version,
        choice: meeting.choice,
        forwardId: meeting.forward.playerId,
        receiverId: meeting.receiver.playerId,
        alternatives: meeting.alternatives,
        ...(meeting.spatialChoice?{spatialChoice:meeting.spatialChoice}:{}),
        ...(meeting.retainedRestart?{retainedRestart:meeting.retainedRestart}:{}),
        ...(passSequence?{passSequence}:{}),
        ...(meeting.receiving ? {receiving:meeting.receiving} : {}),
        basis: "simulated_role_fit_and_documented_collective_cover_not_tracking"
      }} : {}),
      metricValues,
      restDefenseScore: restDefense
    }
  };
}

// The chance is generated ONLY AFTER the phase affected its expected goals.
// Connect at most one matching real chance to the causal chain; never add a
// second chance or a separate scoring event.
export function annotateHighPressBuildUpChances(chances, phase) {
  if (!Array.isArray(chances) || !phase || phase.status === "retained" || !phase.side) return chances;
  // A recovered or contained transition did NOT create a counterattack
  // chance. Record it on the period only, never mislabel another shot.
  const transition = phase.transition;
  if (transition && transition.outcome !== "counterattack") return chances;
  const selected = chances.findIndex((chance) => chance.side === phase.side);
  if (selected < 0) return chances;
  const counter = transition?.outcome === "counterattack";
  const steps = counter ? [...phase.steps, ...transition.steps] : phase.steps;
  const cause = counter ? transition.cause : phase.cause;
  return chances.map((chance, index) => index !== selected ? chance : {
    ...chance,
    tacticalMoment: {
      kind: counter ? "counterattack" : phase.status,
      label: counter ? "Kontring etter balltap"
        : phase.status === "breakthrough" ? "Presset spilt av" : "Balltap under høyt press",
      description: cause,
      planId: phase.planId,
      planTitle: "Høyt press mot oppbygging",
      status: phase.status === "breakthrough" ? "advantage" : "countered",
      side: phase.side,
      keyAction: counter ? transition.steps.at(-1).action
        : steps.find((step) => step.result === "blocked")?.action ||
          steps[steps.length - 1]?.action,
      cause, steps,
      observed: false,
      basis: "simulated_before_chances_v6",
      xgDelta: phase.side === "for" ? phase.xgDeltaFor : phase.xgDeltaAgainst
    }
  });
}
