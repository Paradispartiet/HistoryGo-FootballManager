import { activeIndividualMarking, namedMarkingScreenCompatible, explicitNamedMarkingHoldingScreen } from "./football-individual-marking.js";
import { currentScheduledMatchEvent } from "./football-match-clock-events.js";
import { resolveCornerDefence } from "./football-matchday-corner-defence.js";
// v8.0 first step: when no specialised v6 phase owns the period, resolve
// an already-authored four-action plan sequence BEFORE chance generation.
// Do not add a second motor, RNG, chance or static sequenceEdge modifier.
// This is a bounded deterministic gameplay hypothesis, NOT tracking data.
import { TACTICAL_SEQUENCES } from "./football-tactical-sequences.js";
import { tirednessOf } from "./football-substitutions.js";

const finite = x => typeof x === "number" && Number.isFinite(x);
const ATTACK = new Set(["in_possession", "transition_attack"]);
const DEFEND = new Set(["out_of_possession", "transition_defend"]);

function verifiedMatchLineup(lineup) {
  return Array.isArray(lineup) && lineup.length >= 10 && lineup.length <= 11 &&
    lineup.every(p => typeof p?.playerId === "string" && p.playerId &&
      typeof p.roleId === "string" && p.roleId &&
      p.matchFitKnown === true && finite(p.matchScore) &&
      p.matchScore >= 0 && p.matchScore <= 100) &&
    new Set(lineup.map(p => p.playerId)).size === lineup.length;
}

export function resolveAuthoredSequencePeriod(session) {
  if (session?.causalDirectionalSequenceVersion !== 1 ||
    !verifiedMatchLineup(session.lineupSnapshot)) return null;
  const planId = session.activePlanSnapshot?.id ||
    session.tacticSnapshot?.id || session.selectedTacticId;
  const canonical = TACTICAL_SEQUENCES.find(x => x.tacticId === planId);
  const sequence = session.planMatchup?.sequences?.find(x => x.id === planId);
  if (!canonical || !sequence || ![...ATTACK, ...DEFEND].includes(canonical.phase) ||
    !Array.isArray(canonical.moves) || canonical.moves.length !== 4 ||
    !Array.isArray(sequence.moves) ||
    JSON.stringify(sequence.moves) !== JSON.stringify(canonical.moves) ||
    sequence.phase !== canonical.phase || sequence.ready !== true ||
    !Array.isArray(sequence.missing) || sequence.missing.length ||
    !["advantage", "countered"].includes(sequence.status) ||
    !Object.entries(canonical.requires).every(([key, threshold]) =>
      finite(session.teamFitSnapshot?.tacticalProfile?.[key]) &&
      session.teamFitSnapshot.tacticalProfile[key] >= threshold))
    return null;

  // The plan evaluator has established a KNOWN counter-condition or a
  // documented live exchange. Unknown opponent response remains unresolved.
  const countered = sequence.status === "countered";
  const phase = canonical.phase;
  const offensive = ATTACK.has(phase);
  // Declared small game heuristics, not empirical xG coefficients:
  // a defensive success can prevent xG but NEVER manufacture our own shot.
  // A broken chain yields only conceded risk, not an automatic opponent goal.
  const xgDeltaFor = offensive && !countered ? 0.04 : 0;
  const xgDeltaAgainst = countered ? offensive ? 0.03 : 0.05 :
    offensive ? 0 : -0.04;
  const keyStep = countered ? 2 : 3;
  const steps = canonical.moves.map((action, index) => ({
    action, order: index + 1,
    result: countered
      ? index < keyStep ? "simulated_available" :
        index === keyStep ? "countered" : "not_reached"
      : "simulated_available"
  }));
  const supportedRoles = session.lineupSnapshot.map(p => ({
    playerId: p.playerId, roleId: p.roleId,
    position: p.position, matchScore: p.matchScore
  }));
  const requirements = Object.entries(canonical.requires)
    .map(([metric, minimum]) => ({
      metric, minimum,
      actual: session.teamFitSnapshot.tacticalProfile[metric]
    }));
  const side = xgDeltaFor > 0 ? "for" : xgDeltaAgainst > 0 ? "against" : null;
  return {
    version: 6,
    situation: "authored_four_step_sequence",
    planId, route: canonical.phase, status: countered ? "countered" : "advantage",
    side, xgDeltaFor, xgDeltaAgainst,
    cause: countered
      ? "Simulert taktisk kjede blir brutt av et kjent motgrep: " + canonical.counter + "."
      : "Simulert firetrinnskjede gjennomføres med kjent lag- og motstandergrunnlag.",
    steps,
    counterplay: {
      status: countered ? "simulated_counter" : "not_triggered",
      counter: canonical.counter,
      nextManagerResponse: canonical.response,
      nextPlanId: canonical.responsePlanId || null,
      // A suggested manager switch is NOT silently executed.
      automaticallyExecuted: false
    },
    evidence: {
      source: "existing_authored_tactical_sequence_and_verified_match_lineup",
      basis: "bounded_game_heuristic_not_observed",
      sequenceId: canonical.tacticId,
      sequencePhase: canonical.phase,
      opponentCondition: canonical.opponentCondition,
      counterCondition: canonical.counterCondition,
      sourceSequenceStatus: sequence.status,
      namedCounter: canonical.counter,
      requirements,
      supportingPlayers: supportedRoles,
      eventCount: 1,
      extraRandomDraws: 0
    }
  };
}

// Annotate ONE shot that was actually produced by the existing period motor.
// A successful defensive chain's prevented xG cannot be attached to a shot
// that never happened. The timeline stores that causal defensive evidence.
export function annotateAuthoredSequenceChances(chances, phase) {
  if (!Array.isArray(chances) || !phase?.side) return chances;
  const index = chances.findIndex(chance => chance.side === phase.side);
  if (index < 0) return chances;
  return chances.map((chance, i) => i === index ? {
    ...chance,
    tacticalMoment: {
      kind: phase.status === "advantage" ? "sequence_attack" : "sequence_counter",
      label: phase.status === "advantage" ? "Firetrinnsangrep" : "Brutt spillkjede",
      description: phase.cause, planId: phase.planId,
      status: phase.status, side: phase.side,
      keyAction: phase.steps.find(s => s.result === "countered")?.action ||
        phase.steps[phase.steps.length - 1].action,
      cause: phase.cause, steps: phase.steps,
      counterplay: phase.counterplay,
      observed: false, basis: "simulated_directional_sequence_v8",
      xgDelta: phase.side === "for" ? phase.xgDeltaFor : phase.xgDeltaAgainst
    }
  } : chance);
}

// Sourced opponent movement patterns, independent of a press-escape route.
// An explicitly selected defensive line and known defending unit are required.
// This is a simulated possession, not reconstructed tracking or opponent XI.
const BREAKTHROUGH_LINE_EXPOSURE = Object.freeze({
  low: -0.12, medium_low: -0.06, medium: 0, medium_high: 0.06, high: 0.12
});
const COORDINATED_RUNS = Object.freeze([
  "Midtspissen møter ballen og forsøker å trekke en stopper ut",
  "Gjennombruddsspissen starter motsatt bevegelse inn i bakrommet",
  "Indreløperen følger opp i rommet som åpnes",
  "Den offensive backen gir bredde og overlapp; flere løp truer boksen"
]);

// Reuse the substitution engine's freshness/minutes curve. Only actual played
// periods count towards the opponent's collective workload. This is a bounded
// gameplay model of repeated attempts, not measured opponent fitness.
function opponentRunFatigue(session, support, minute) {
  if (session.causalOpponentRunFatigueVersion !== 1 ||
      !finite(minute) || minute < 0 || minute > 90) return null;
  const verified = support.every(p => finite(p.startFreshness) &&
    p.startFreshness >= 0 && p.startFreshness <= 100 &&
    finite(p.onFrom) && p.onFrom >= 0 && p.onFrom <= minute);
  const tiredness = verified
    ? support.map(p => ({ playerId: p.playerId, minutes: minute - p.onFrom,
        startFreshness: p.startFreshness, tiredness: tirednessOf(p, minute) }))
    : [];
  const defendingFatigue = verified
    ? tiredness.reduce((sum, p) => sum + p.tiredness, 0) / tiredness.length * 0.12
    : 0;
  const previous = Array.isArray(session.timeline) ? session.timeline : [];
  let opponentRunLoad = 0;
  for (const period of previous) {
    const phase = period?.tacticalPhase;
    if (!finite(period?.range?.to) || period.range.to > minute ||
        phase?.situation !== "opponent_coordinated_runs" ||
        phase.evidence?.opponentPattern !== "coordinated_433_breakthrough") continue;
    if (phase.status === "breakthrough") opponentRunLoad += 0.02;
    else if (phase.status === "contained") opponentRunLoad += 0.01;
  }
  opponentRunLoad = Math.min(0.06, opponentRunLoad);
  return { minute, defendingEvidence: verified ? "known" : "unknown",
    defendingFatigue, opponentRunLoad, supportingPlayers: tiredness,
    basis: "simulated_repeat_workload_and_existing_match_tiredness" };
}

// A temporary movement of the defensive line during one existing run
// sequence. Explicit ball-pressure and threat cues, not tracking estimates.
export function resolveDynamicDefensiveLine(session,line,centreBacks,screen,support,baseRisk) {
  if(session?.causalDynamicDefensiveLineVersion!==1||
    !verifiedMatchLineup(session.lineupSnapshot)||!finite(baseRisk)||
    centreBacks.length!==2||screen.length!==1||support.length!==5||
    new Set(support.map(p=>p.playerId)).size!==5||
    support.some(p=>p.matchScore<65))return null;
  const cue=session.opponent?.tacticalBehaviour?.defensiveLineCue;
  if(cue?.basis!=="authored_scenario"||cue.pattern!=="coordinated_433_breakthrough"||
    !["open","closed"].includes(cue.ballPressure)||
    !["depth","between_lines"].includes(cue.primaryThreat))return null;
  const reads=p=>Array.isArray(p.sourcedDefensiveReactionSkills)&&
    p.sourcedDefensiveReactionSkills.some(s=>["positioning","anticipation","game_reading","defensive_reading"].includes(s));
  if(!centreBacks.every(p=>p.position==="CB"&&p.matchScore>=70&&reads(p))||
    screen[0].roleId!=="balancing_six"||screen[0].matchScore<70)return null;
  const score=session.score;
  if(!finite(score?.for)||!finite(score?.against)||score.for<0||score.against<0)return null;
  const levels=Object.keys(BREAKTHROUGH_LINE_EXPOSURE);
  const index=levels.indexOf(line);
  if(index<0)return null;
  // The depth term reuses the existing .06 step. An opposing between-lines
  // term explicitly prices the space yielded by dropping deeper. The weights
  // are provisional game policy for the two scenario cues, not match data.
  const depthWeight=cue.primaryThreat==="depth"?.8:.25;
  const options=[{choice:"hold",line,depthChange:0,betweenLinesChange:0,probability:Math.max(.12,Math.min(.82,baseRisk))}];
  for(const [choice,direction] of [["step_up",1],["drop",-1]]){
    if(!levels[index+direction])continue;
    if(choice==="step_up"&&(cue.ballPressure!=="closed"||cue.primaryThreat!=="between_lines"))continue;
    if(choice==="drop"&&(cue.ballPressure!=="open"||cue.primaryThreat!=="depth"))continue;
    const depthChange=BREAKTHROUGH_LINE_EXPOSURE[levels[index+direction]]-BREAKTHROUGH_LINE_EXPOSURE[line];
    const betweenLinesChange=-direction*.10;
    const probability=Math.max(.12,Math.min(.82,baseRisk+depthWeight*depthChange+(1-depthWeight)*betweenLinesChange));
    options.push({choice,line:levels[index+direction],depthChange,betweenLinesChange,probability});
  }
  const chosen=options.reduce((a,b)=>b.probability<a.probability-1e-9?b:a);
  const rounded=n=>Math.round(n*1000)/1000;
  return {choice:chosen.choice,configuredLine:line,effectiveLine:chosen.line,
    ballPressure:cue.ballPressure,primaryThreat:cue.primaryThreat,depthWeight,
    depthChange:rounded(chosen.depthChange),betweenLinesChange:rounded(chosen.betweenLinesChange),
    probability:chosen.probability,
    alternatives:options.map(o=>({...o,depthChange:rounded(o.depthChange),betweenLinesChange:rounded(o.betweenLinesChange),probability:rounded(o.probability)})),
    defenderIds:centreBacks.map(p=>p.playerId),screenId:screen[0].playerId,
    basis:"authored_ball_pressure_and_space_tradeoff_not_tracking"};
}

// Collective pattern only: no observed runner IDs, target flank or tracking.
export function resolveRunMarkingSystem(session, centreBacks, screen, left, right, baseRisk) {
  const system=session?.markingSystem, shape=session?.opponent?.tacticalBehaviour;
  if(session?.causalRunMarkingSystemVersion!==1||
    !["zonal","man_oriented","hybrid"].includes(system)||
    shape?.attackingRunPattern!=="coordinated_433_breakthrough"||
    ["defensiveLineCue","runnerHandoffCue","sideShiftCue","markingSystemCue"].some(k=>shape[k]!=null)||
    !verifiedMatchLineup(session.lineupSnapshot)||!finite(baseRisk)||
    centreBacks.length!==2||screen.length!==1||left.length!==1||right.length!==1)return null;
  const unit=[...centreBacks,...screen,...left,...right];
  const legacyScreen=screen[0].position==="DM"&&screen[0].roleId==="balancing_six";
  const assignment=activeIndividualMarking(session);
  // CM extension only for an explicit, valid named instruction. Without it
  // even a new 4-3-3 save must preserve the old generic phase and probability.
  const cmNamed=system==="man_oriented"&&namedMarkingScreenCompatible(session,screen[0])&&
    centreBacks.every(p=>p.sourcedDefensiveReactionSkills?.includes("marking"))&&
    centreBacks.some(p=>p.playerId===assignment?.marker.playerId)&&
    assignment?.target.position==="ST"&&assignment.target.slotId==="st"&&
    session.opponentIdentity?.formationId==="4-3-3";
  if(new Set(unit.map(p=>p.playerId)).size!==5||unit.some(p=>p.matchScore<55)||
    (!legacyScreen&&!cmNamed)||
    left[0].roleId!=="support_fullback"||right[0].roleId!=="support_fullback")return null;
  const mean=ps=>ps.reduce((sum,p)=>sum+p.matchScore,0)/ps.length;
  const baseline=Math.max(.12,Math.min(.82,baseRisk));
  // Reallocate the same five players. Only the imbalance between the two
  // responsibility units adds risk; do not count their general fit twice.
  const option=(choice,primary,cover)=>{
    const imbalance=Math.max(0,mean(unit)-Math.min(mean(primary),mean(cover)));
    const penalty=Math.min(.06,imbalance*.003);
    return {choice,primaryIds:primary.map(p=>p.playerId),coverIds:cover.map(p=>p.playerId),
      imbalance,penalty,probability:Math.min(.82,baseline+penalty)};
  };
  const zonal=option("hold_zones",[...centreBacks,...screen],[...left,...right]);
  const markers=centreBacks.filter(p=>p.sourcedDefensiveReactionSkills?.includes("marking"));
  const man=markers.length===2?option("track_runs",centreBacks,[...screen,...left,...right]):null;
  if(system==="man_oriented"&&!man)return null;
  const selected=system==="zonal"?zonal:system==="man_oriented"?man:
    man&&man.probability<zonal.probability?man:zonal;
  // Named responsibility pilot: the simulated central striker occupies the
  // documented linking-striker role in this pattern. No observed player run
  // or opponent skill is inferred. Repartition the SAME five defenders and
  // replace the existing imbalance term, not the underlying phase budget.
  const namedMarker=markers.find(p=>p.playerId===assignment?.marker.playerId);
  const namedTarget=assignment?.target;
  const named=(selected.choice==="track_runs"&&namedMarker&&
    namedTarget?.position==="ST"&&namedTarget.slotId==="st"&&
    session.opponentIdentity?.formationId==="4-3-3")
    ?option("track_named_linking_striker",[namedMarker],unit.filter(p=>p.playerId!==namedMarker.playerId)):null;
  const effective=named||selected;
  return {system,choice:selected.choice,probability:effective.probability,baseline,
    alternatives:{zonal,man_oriented:man},sourceBackedMarkerIds:markers.map(p=>p.playerId),
    ...(named?{individualMarking:{markerId:namedMarker.playerId,markerName:namedMarker.name,
      targetId:namedTarget.playerId,targetName:namedTarget.name,targetSlotId:namedTarget.slotId,
      coverIds:named.coverIds,collectiveProbability:selected.probability,
      probability:named.probability,imbalance:named.imbalance,penalty:named.penalty,
      basis:"simulated_linking_striker_responsibility_partition_not_tracking"}}:{}),
    targetFlank:null,basis:"documented_collective_pattern_authored_responsibility_model_not_tracking"};
}

export function resolveOpponentRunSequence(session, { rng = Math.random, minute } = {}) {
  if (session?.causalOpponentRunVersion !== 1 ||
      session.opponent?.tacticalBehaviour?.attackingRunPattern !== "coordinated_433_breakthrough" ||
      !verifiedMatchLineup(session.lineupSnapshot)) return null;
  const plan = session.activePlanSnapshot || session.tacticSnapshot;
  const line = plan?.defensiveLine;
  if (!plan?.id || !Object.prototype.hasOwnProperty.call(BREAKTHROUGH_LINE_EXPOSURE, line)) return null;
  const profile = session.teamFitSnapshot?.tacticalProfile;
  const metrics = [profile?.balanceScore, profile?.restDefenseScore];
  if (!metrics.every(v => finite(v) && v >= 0 && v <= 100)) return null;
  const lineup = session.lineupSnapshot;
  const best = (positions, count = 1) => lineup.filter(p => positions.includes(p.position))
    .sort((a, b) => b.matchScore - a.matchScore || a.playerId.localeCompare(b.playerId)).slice(0, count);
  const centreBacks = best(["CB"], 2), genericScreen = best(["DM", "CM"]);
  const left = best(["LB", "LWB"]), right = best(["RB", "RWB"]);
  const holding=explicitNamedMarkingHoldingScreen(session);
  // Bruk valgt rolle bare når hele den navngitte oppgaven kan gjennomføres.
  // Gaten er deterministisk; .5 er kun en nøytral inngang til valideringen.
  // Ingen ekstra trekning, og ordinær fase beholder sitt opprinnelige utvalg.
  const namedHolding=holding&&resolveRunMarkingSystem(session,centreBacks,[holding],left,right,.5)?.individualMarking;
  const screen=namedHolding?[holding]:genericScreen;
  // No target flank is documented: verify both sides or leave the phase unknown.
  if (centreBacks.length !== 2 || !screen.length || !left.length || !right.length) return null;
  const support = [...centreBacks, ...screen, ...left, ...right];
  const avg = support.reduce((sum, p) => sum + p.matchScore, 0) / support.length;
  const floor = Math.min(...support.map(p => p.matchScore));
  // Bounded game heuristic, not an empirical rate. One draw for the complete
  // combination, no individual opponent skill or additional formation penalty.
  const fatigue = opponentRunFatigue(session, support, minute);
  const baseRisk=0.50 + BREAKTHROUGH_LINE_EXPOSURE[line] +
    (fatigue?.defendingFatigue || 0) - (fatigue?.opponentRunLoad || 0) -
    (avg - 65) * 0.004 - (floor - 65) * 0.001 -
    (Math.min(...metrics) - 65) * 0.003;
  const dynamicLine=resolveDynamicDefensiveLine(session,line,centreBacks,screen,support,baseRisk);
  const runMarking=resolveRunMarkingSystem(session,centreBacks,screen,left,right,baseRisk);
  const probability=dynamicLine?.probability??runMarking?.probability??Math.max(.12,Math.min(.82,baseRisk));
  const draw = rng();
  if (!finite(draw)) return null;
  const breakthrough = Math.max(0, Math.min(0.999999999, draw)) < probability;
  return {
    version: 6, situation: "opponent_coordinated_runs",
    planId: plan.id, route: "coordinated_433_breakthrough",
    status: breakthrough ? "breakthrough" : "contained",
    side: breakthrough ? "against" : null,
    probability: Math.round(probability * 1000) / 1000,
    xgDeltaFor: 0, xgDeltaAgainst: breakthrough ? 0.06 : -0.03,
    cause: (runMarking?.individualMarking
      ? runMarking.individualMarking.markerName+" har oppgave mot "+runMarking.individualMarking.targetName+" i simulert spissrolle; de øvrige fire sikrer rom. "
      : runMarking? (runMarking.choice==="track_runs"? "Stopperne har løperansvar, mens sekseren og backene sikrer rom. ": "Stopperne og sekseren holder sentrale soner; backene sikrer hver sin side. "):"") + (dynamicLine?.choice==="step_up"
      ? "Ballfører er under press; forsvarslinjen støter samlet ett nivå for å komprimere mellomrommet. "
      : dynamicLine?.choice==="drop"
        ? "Ballfører kan spille fremover; forsvarslinjen faller av ett nivå for å beskytte bakrommet. "
        : "") + (breakthrough
      ? "Motstanderens motsatte bevegelser og støtte åpner et gjennombruddsvindu bak eller mellom forsvarsleddene."
      : "Stopperne holder dybden, midtbanen skjermer avlegget og backene sikrer løpsrommet."),
    steps: COORDINATED_RUNS.map((action, index) => ({
      action, order: index + 1,
      result: breakthrough || index === 0 ? "simulated_available" :
        index === 1 ? "countered" : "not_reached"
    })),
    counterplay: { status: breakthrough ? "not_triggered" : "simulated_counter",
      counter: "Hold stopperdybde, skjerm avlegget og følg indreløpet",
      nextManagerResponse: "Vurder lavere forsvarslinje og støtte fra sekseren; sikre begge kanter.",
      automaticallyExecuted: false },
    evidence: { basis: "sourced_opponent_pattern_bounded_game_heuristic_not_observed",
      opponentPattern: "coordinated_433_breakthrough", defensiveLine: line,
      lineExposure: BREAKTHROUGH_LINE_EXPOSURE[line],
      ...(dynamicLine?{dynamicLine}:{}),
      ...(runMarking?{runMarking}:{}),
      balanceScore: metrics[0], restDefenseScore: metrics[1], weakestCoverFit: floor,
      supportingPlayers: support.map(({playerId, roleId, position, matchScore}) =>
        ({playerId, roleId, position, matchScore})),
      ...(fatigue ? { fatigue } : {}),
      eventCount: 1, randomDraws: 1 }
  };
}

export function annotateOpponentRunChances(chances, phase) {
  const counterattack = phase?.situation === "opponent_switch_cross" && phase?.status === "counterattack" && phase?.side === "for";
  if (!Array.isArray(chances) || (phase?.side !== "against" && !counterattack)) return chances;
  const at = chances.findIndex(c => c.side === phase.side);
  if (at < 0) return chances;
  return chances.map((c, i) => i !== at ? c : {
    ...c, tacticalMoment: {
      kind: counterattack ? "cross_recovery_counterattack" : phase.situation === "opponent_switch_cross" ? "opponent_switch_cross" : "opponent_coordinated_runs",
      label: counterattack ? "Kontring etter brutt innlegg" : phase.situation === "opponent_switch_cross" ? "Spillvending og tidlig innlegg" : "Samordnet gjennombruddsløp",
      description: phase.cause, planId: phase.planId, status: counterattack ? "advantage" : "countered",
      side: phase.side, keyAction: counterattack ? phase.steps.at(-1).action : phase.steps[phase.situation === "opponent_switch_cross" ? 2 : 1].action, cause: phase.cause,
      steps: phase.steps, counterplay: phase.counterplay, observed: false,
      basis: "simulated_opponent_run_sequence", xgDelta: counterattack ? phase.xgDeltaFor : phase.xgDeltaAgainst
    }
  });
}

// A central switch to an early cross is distinct from a through-ball run.
// Resolve both linked gates with ONE roll; no invented target flank, opposing
// players, shot, or historical success rates. Only verified nominal defending
// roles and team metrics feed these bounded game heuristics.
// Controlling an early cross need not mean possession is retained. Resolve
// the potential counterattack inside the existing box-contained interval of
// the same draw. No extra opponent weakness, shot or tracking data inferred.
function crossRecoveryRelease(session, profile, backs, centre, lineup, roll, crossProbability, boxProbability) {
  if (session.causalOpponentCrossRecoveryVersion !== 1 ||
      session.opponent?.tacticalBehaviour?.crossRecoveryExposure !== "committed_box_runs") return null;
  const plan = session.activePlanSnapshot || session.tacticSnapshot;
  if (!["fast","direct_when_possible"].includes(plan?.tempo)) return null;
  const {buildUpScore,depthScore} = profile || {};
  if (![buildUpScore,depthScore].every(v=>finite(v)&&v>=0&&v<=100)) return null;
  // Require known complementary outlet roles. A clearance alone is not
  // evidence of a counterattack, and formation names alone are insufficient.
  const distributor = centre[0];
  if (!["balancing_six","deep_playmaker","box_to_box"].includes(distributor.roleId)) return null;
  const runner = lineup.filter(p => p.position === "ST" &&
      ["channel_runner","advanced_forward"].includes(p.roleId))
    .sort((a,b)=>b.matchScore-a.matchScore||a.playerId.localeCompare(b.playerId))[0];
  const first = backs[0];
  if (!runner || new Set([first.playerId,distributor.playerId,runner.playerId]).size!==3) return null;
  const support = [first,distributor,runner];
  const avg = support.reduce((sum,p)=>sum+p.matchScore,0)/support.length;
  const floor = Math.min(...support.map(p=>p.matchScore));
  const probability = Math.max(0.12,Math.min(0.82,
    0.45+(buildUpScore-65)*0.004+(depthScore-65)*0.004+(avg-65)*0.003+(floor-65)*0.001));
  const intervalStart = crossProbability*boxProbability;
  const intervalWidth = crossProbability*(1-boxProbability);
  const released = (roll-intervalStart)/intervalWidth < probability;
  return {
    status: released?"counterattack":"no_release",
    basis:"sourced_exposure_bounded_game_heuristic_not_observed",
    conditionalReleaseProbability:Math.round(probability*1000)/1000,
    unconditionalCounterProbability:Math.round(intervalWidth*probability*1000)/1000,
    eventCount:1,extraRandomDraws:0,
    support:support.map(({playerId,position,roleId,matchScore})=>({playerId,position,roleId,matchScore})),
    steps:[
      {action:"Stopperen bryter innlegget og forsøker kontrollert gjenvinning",result:released?"completed":"simulated_available"},
      {action:"Midtbanestøtten søker en tidlig fremoverpasning",result:released?"completed":"blocked"},
      {action:"Bakromsspissen angriper rommet bak de fremrykkede spillerne",result:released?"simulated_available":"not_reached"}
    ]
  };
}

// A switch demands two DIFFERENT tasks: close the delivery corridor and
// preserve far-post protection. Scenario timing is explicit, not inferred
// from a formation or an opponent's historic style.
// Five defensive representatives at three explicit scenario instants.
// x is measured from our left touchline. Mirror into the target-side frame.
// Width bands are game conventions, not measured player tracking.
export function resolveCollectiveShiftGeometry(session,cue,near,far,pivot,backs){
  const g=cue?.geometry;
  const shape=session?.opponent?.tacticalBehaviour;
  if(session?.causalCollectiveShiftGeometryVersion!==1||
    shape?.runnerHandoffCue!=null||shape?.markingSystemCue!=null||
    g?.basis!=="authored_scenario"||g.evidence!=="supported"||
    g.period!==(Array.isArray(session.timeline)?session.timeline.length:0)||
    g.coordinateFrame!=="defending_goal_y0_right_xmax"||
    !finite(g.pitchWidthMeters)||g.pitchWidthMeters<45||g.pitchWidthMeters>90||
    !finite(g.maxCentreGapMeters)||g.maxCentreGapMeters<=0||g.maxCentreGapMeters>g.pitchWidthMeters||
    !Array.isArray(backs)||backs.length!==2)return null;
  const ids=[near?.playerId,far?.playerId,pivot?.playerId,...backs.map(p=>p.playerId)];
  if(ids.some(id=>!id)||new Set(ids).size!==5||
    !["left","right"].includes(cue.targetFlank))return null;
  const w=g.pitchWidthMeters;
  const mirror=x=>cue.targetFlank==="left"?x:w-x;
  const frame=(f,seconds)=>{
    const xs=f?.xByPlayerId;
    if(f?.seconds!==seconds||!xs||typeof xs!=="object"||Array.isArray(xs)||
      Object.keys(xs).length!==5||!ids.every(id=>Object.prototype.hasOwnProperty.call(xs,id)&&
        finite(xs[id])&&xs[id]>=0&&xs[id]<=w))return null;
    const [n,farX,p,b1,b2]=ids.map(id=>mirror(xs[id]));
    const centralGap=Math.abs(b1-b2);
    const centralReady=[b1,b2].every(x=>x>=.2*w&&x<=.8*w)&&
      [b1,b2].some(x=>x>=.4*w&&x<=.6*w)&&centralGap<=g.maxCentreGapMeters;
    return {seconds,xByPlayerId:Object.fromEntries(ids.map(id=>[id,xs[id]])),
      nearReady:n<=.2*w,screenReady:p>=.2*w&&p<=.6*w,
      farReady:farX>=.6*w&&farX<=.8*w,centralReady,centralGapMeters:centralGap};
  };
  const start=frame(g.start,0),delivery=frame(g.delivery,cue.deliveryDeadlineSeconds),
    box=frame(g.box,cue.farPostDeadlineSeconds);
  if(!start||!delivery||!box)return null;
  // Equal deadlines imply the same physical instant.
  if(delivery.seconds===box.seconds&&ids.some(id=>delivery.xByPlayerId[id]!==box.xByPlayerId[id]))return null;
  const movement=ids.map(playerId=>({playerId,towardBallMeters:
    mirror(start.xByPlayerId[playerId])-mirror(delivery.xByPlayerId[playerId])}));
  return {basis:"authored_collective_width_geometry_not_tracking",period:g.period,
    pitchWidthMeters:w,maxCentreGapMeters:g.maxCentreGapMeters,
    targetFlank:cue.targetFlank,start,delivery,box,movement,
    deliveryCovered:delivery.nearReady&&delivery.screenReady&&delivery.centralReady,
    boxCovered:box.farReady&&box.centralReady,extraRandomDraws:0};
}

export function resolveCollectiveSideShift(session,left,right,centre,backs,crossProbability,boxProbability) {
  if(session?.causalCollectiveSideShiftVersion!==1||
    !verifiedMatchLineup(session.lineupSnapshot)||
    left.length!==1||right.length!==1||centre.length!==1||backs.length!==2||
    !finite(crossProbability)||!finite(boxProbability))return null;
  const cue=session.opponent?.tacticalBehaviour?.sideShiftCue;
  if(cue?.basis!=="authored_scenario"||cue.pattern!=="central_switch_early_cross"||
    cue.coordinateFrame!=="defending_goal_y0_right_xmax"||
    !["left","right"].includes(cue.targetFlank)||cue.farPostRunner!==true||
    !finite(cue.deliveryDeadlineSeconds)||cue.deliveryDeadlineSeconds<=0||
    !finite(cue.farPostDeadlineSeconds)||cue.farPostDeadlineSeconds<cue.deliveryDeadlineSeconds||
    cue.farPostDeadlineSeconds>20)return null;
  const near=cue.targetFlank==="left"?left[0]:right[0];
  const far=cue.targetFlank==="left"?right[0]:left[0];
  const pivot=centre[0],unit=[near,far,pivot,...backs];
  if(new Set(unit.map(p=>p.playerId)).size!==5||
    near.roleId!=="support_fullback"||far.roleId!=="support_fullback"||
    pivot.roleId!=="balancing_six"||unit.some(p=>p.matchScore<65)||
    cue.nearDefenderId!==near.playerId||cue.farDefenderId!==far.playerId||
    cue.screenId!==pivot.playerId)return null;
  const times=cue.arrivalSecondsByPlayerId;
  if(!times||typeof times!=="object"||Array.isArray(times)||
    Object.keys(times).length!==3||![near,pivot,far].every(p=>
      Object.prototype.hasOwnProperty.call(times,p.playerId)&&
      finite(times[p.playerId])&&times[p.playerId]>=0&&times[p.playerId]<=20))return null;
  const geometry=resolveCollectiveShiftGeometry(session,cue,near,far,pivot,backs);
  const nearReady=times[near.playerId]<=cue.deliveryDeadlineSeconds&&(!geometry||geometry.delivery.nearReady);
  const screenReady=times[pivot.playerId]<=cue.deliveryDeadlineSeconds&&(!geometry||geometry.delivery.screenReady);
  const farReady=times[far.playerId]<=cue.farPostDeadlineSeconds&&(!geometry||geometry.box.farReady);
  const coordinated=nearReady&&screenReady&&(!geometry||geometry.delivery.centralReady);
  const boxCovered=farReady&&(!geometry||geometry.box.centralReady);
  const clamp=p=>Math.max(.12,Math.min(.82,p));
  // Credit an explicitly timed joint closure once, only at the delivery
  // gate. Late cover at the far post changes ONLY conditional box exposure.
  // These are bounded game adjustments, not measured crossing frequencies.
  const cross=clamp(crossProbability+(coordinated?-.06:.06));
  const box=clamp(boxProbability+(boxCovered?0:.10));
  return {basis:"authored_side_shift_timing_not_observed",targetFlank:cue.targetFlank,
    nearDefenderId:near.playerId,farDefenderId:far.playerId,screenId:pivot.playerId,
    deliveryDeadlineSeconds:cue.deliveryDeadlineSeconds,farPostDeadlineSeconds:cue.farPostDeadlineSeconds,
    arrivalSecondsByPlayerId:{...times},nearReady,screenReady,farReady,
    deliveryStatus:coordinated?"coordinated":"late",
    farPostStatus:farReady?"covered":"late",
    ...(geometry?{geometry,boxCovered}:{}),
    crossProbability:cross,boxProbability:box};
}

// An explicit runner handoff is distinct from arriving in the far-post zone.
// Only evaluate it when both underlying side-shift tasks are evidenced.
// No assumption about which opponent is present or where a nominal role stands.
export function resolveDefensiveRunnerHandoff(session,sideShift,backs,boxProbability) {
  if(session?.causalDefensiveRunnerHandoffVersion!==1||!sideShift||
    !sideShift.farReady||!finite(boxProbability)||backs.length!==2)return null;
  const cue=session.opponent?.tacticalBehaviour?.runnerHandoffCue;
  if(cue?.basis!=="authored_scenario"||cue.pattern!=="central_switch_early_cross"||
    cue.targetFlank!==sideShift.targetFlank||cue.fromZone!=="central_box"||
    cue.toZone!=="far_post"||typeof cue.scenarioRunnerId!=="string"||
    !cue.scenarioRunnerId.trim()||cue.toDefenderId!==sideShift.farDefenderId||
    cue.fromDefenderId===cue.toDefenderId||
    !finite(cue.releaseSeconds)||!finite(cue.takeoverSeconds)||
    cue.releaseSeconds<sideShift.deliveryDeadlineSeconds||
    cue.releaseSeconds>sideShift.farPostDeadlineSeconds||
    cue.takeoverSeconds<sideShift.arrivalSecondsByPlayerId[cue.toDefenderId]||
    cue.takeoverSeconds>20||typeof cue.receiverAcknowledged!=="boolean")return null;
  const from=backs.find(p=>p.playerId===cue.fromDefenderId);
  const to=session.lineupSnapshot.find(p=>p.playerId===cue.toDefenderId);
  const reads=p=>Array.isArray(p?.sourcedDefensiveReactionSkills)&&
    p.sourcedDefensiveReactionSkills.some(s=>["marking","positioning","anticipation","game_reading","defensive_reading"].includes(s));
  if(!from||!to||from.matchScore<70||to.matchScore<70||!reads(from)||!reads(to))return null;
  const gap=Math.max(0,cue.takeoverSeconds-cue.releaseSeconds);
  const covered=cue.receiverAcknowledged&&gap===0;
  // A failed handoff exposes the SAME far-post finishing gate. Do not
  // stack with a late arrival: that failure was already priced by sideShift.
  const p=Math.max(.12,Math.min(.82,boxProbability+(covered?0:.10)));
  return {basis:"authored_runner_handoff_not_observed",scenarioRunnerId:cue.scenarioRunnerId,
    fromDefenderId:from.playerId,toDefenderId:to.playerId,fromZone:cue.fromZone,toZone:cue.toZone,
    releaseSeconds:cue.releaseSeconds,takeoverSeconds:cue.takeoverSeconds,
    gapSeconds:Math.round(gap*1000)/1000,receiverAcknowledged:cue.receiverAcknowledged,
    status:covered?"continuous":"uncovered",boxProbability:p};
}

// An explicitly selected marking system changes responsibility, not a
// universal defending bonus. Compare the same two runners and one existing
// box gate. The alternative timing is scenario input, not inferred tracking.
export function resolveDefensiveMarkingSystem(session,sideShift,handoff,backs,centre,baseBoxProbability) {
  const system=session?.markingSystem;
  if(session?.causalDefensiveMarkingSystemVersion!==1||
    !["zonal","man_oriented","hybrid"].includes(system)||!sideShift?.farReady||
    !handoff||!finite(baseBoxProbability)||backs.length!==2||centre.length!==1)return null;
  const cue=session.opponent?.tacticalBehaviour?.markingSystemCue;
  if(cue?.basis!=="authored_scenario"||cue.pattern!=="central_switch_early_cross"||
    cue.targetFlank!==sideShift.targetFlank||cue.scenarioRunnerId!==handoff.scenarioRunnerId||
    typeof cue.secondScenarioRunnerId!=="string"||!cue.secondScenarioRunnerId.trim()||
    cue.secondScenarioRunnerId===cue.scenarioRunnerId||
    cue.followDefenderId!==handoff.fromDefenderId||
    cue.replacementDefenderId!==centre[0].playerId||
    cue.replacementDefenderId===cue.followDefenderId||
    !finite(cue.followArrivalSeconds)||cue.followArrivalSeconds<0||cue.followArrivalSeconds>20||
    !finite(cue.replacementArrivalSeconds)||cue.replacementArrivalSeconds<0||cue.replacementArrivalSeconds>20||
    !finite(cue.secondRunnerDeadlineSeconds)||cue.secondRunnerDeadlineSeconds<sideShift.deliveryDeadlineSeconds||
    cue.secondRunnerDeadlineSeconds>sideShift.farPostDeadlineSeconds||
    typeof cue.centralZoneCoveredIfHold!=="boolean")return null;
  const follower=backs.find(p=>p.playerId===cue.followDefenderId);
  const replacement=centre[0];
  const skill=(p,keys)=>Array.isArray(p?.sourcedDefensiveReactionSkills)&&p.sourcedDefensiveReactionSkills.some(s=>keys.includes(s));
  if(!follower||follower.matchScore<70||replacement.matchScore<70||
    replacement.roleId!=="balancing_six"||
    !skill(follower,["marking","positioning"])||
    !skill(replacement,["positioning","anticipation","defensive_reading","game_reading"]))return null;
  const followReady=cue.followArrivalSeconds<=sideShift.farPostDeadlineSeconds;
  const replacementReady=sideShift.screenReady&&cue.replacementArrivalSeconds<=cue.secondRunnerDeadlineSeconds;
  const zonal={choice:"handoff",runnerCovered:handoff.status==="continuous",
    centralCovered:cue.centralZoneCoveredIfHold};
  const man={choice:"follow",runnerCovered:followReady,centralCovered:replacementReady};
  // A secure handoff alone does not establish central cover. Hybrid
  // retains zones if BOTH responsibilities are covered; otherwise follow
  // only when the runner AND the replacement can be covered. If neither
  // option protects both, keep zones (no speculative rescue).
  const hybrid=zonal.runnerCovered&&zonal.centralCovered?zonal:
    man.runnerCovered&&man.centralCovered?man:zonal;
  const chosen=system==="zonal"?zonal:system==="man_oriented"?man:hybrid;
  // Two missing responsibilities are alternative openings of the SAME box
  // gate. Never stack on the previous handoff or late far-post penalty.
  const exposed=!chosen.runnerCovered||!chosen.centralCovered;
  return {system,choice:chosen.choice,runnerCovered:chosen.runnerCovered,
    centralCovered:chosen.centralCovered,followDefenderId:follower.playerId,
    replacementDefenderId:replacement.playerId,scenarioRunnerId:cue.scenarioRunnerId,
    secondScenarioRunnerId:cue.secondScenarioRunnerId,
    alternatives:{zonal,man_oriented:man,hybrid},
    boxProbability:Math.max(.12,Math.min(.82,baseBoxProbability+(exposed?.10:0))),
    basis:"authored_two_runner_responsibility_tradeoff_not_observed"};
}

// Ordinary league fallback: compare responsibility units against the
// documented switch/cross pattern without inventing individual runner cues.
// With no confirmed target flank, both backs must be considered.
export function resolveLeagueMarkingSystem(session,left,right,centre,backs,profile,baseBoxProbability) {
  const system=session?.markingSystem,shape=session.opponent?.tacticalBehaviour;
  if(session?.causalLeagueMarkingSystemVersion!==1||
    !["zonal","man_oriented","hybrid"].includes(system)||
    shape?.attackingRunPattern!=="central_switch_early_cross"||
    ["sideShiftCue","runnerHandoffCue","markingSystemCue"].some(k=>shape[k]!=null)||
    !verifiedMatchLineup(session.lineupSnapshot)||left.length!==1||right.length!==1||
    centre.length!==1||backs.length!==2||!finite(baseBoxProbability))return null;
  const unit=[...backs,...centre,...left,...right];
  if(new Set(unit.map(p=>p.playerId)).size!==5||
    unit.some(p=>p.matchScore<55)||
    left[0].roleId!=="support_fullback"||right[0].roleId!=="support_fullback"||
    centre[0].roleId!=="balancing_six")return null;
  const boxRisk=ps=>{
    const fits=ps.map(p=>p.matchScore);
    const avg=fits.reduce((a,b)=>a+b,0)/fits.length;
    return Math.max(.12,Math.min(.82,.52-(profile.restDefenseScore-65)*.004-
      (profile.balanceScore-65)*.002-(avg-65)*.003-(Math.min(...fits)-65)*.002));
  };
  const zonal={choice:"zone_cover",playerIds:unit.map(p=>p.playerId),probability:boxRisk(unit)};
  // Source-backed marking, not just a centre-back role, is required to
  // offer individual tracking. The screen and both flanks still cover space.
  const markers=backs.filter(p=>Array.isArray(p.sourcedDefensiveReactionSkills)&&
    p.sourcedDefensiveReactionSkills.includes("marking"));
  const man=markers.length===2?{choice:"track_box_runs",playerIds:backs.map(p=>p.playerId),
    supportingSpaceIds:[...centre,...left,...right].map(p=>p.playerId),
    probability:Math.max(.12,Math.min(.82,Math.max(boxRisk(backs),boxRisk([...centre,...left,...right]))))}:null;
  if(system==="man_oriented"&&!man)return null;
  const selected=system==="zonal"?zonal:system==="man_oriented"?man:
    man&&man.probability<zonal.probability?man:zonal;
  // Replace only the existing box gate; limit the scope of a provisional
  // role-based model. No assumed marking distances, individual opponents,
  // pass destination or bonus for choosing a specific label.
  const probability=Math.max(.12,Math.min(.82,Math.max(baseBoxProbability-.08,
    Math.min(baseBoxProbability+.08,selected.probability))));
  return {system,choice:selected.choice,boxProbability:probability,
    baselineBoxProbability:baseBoxProbability,alternatives:{zonal,man_oriented:man},
    sourceBackedMarkerIds:markers.map(p=>p.playerId),targetFlank:null,
    basis:"documented_collective_pattern_verified_roles_not_observed"};
}

export function resolveOpponentSwitchCrossSequence(session, { rng = Math.random } = {}) {
  if (session?.causalOpponentSwitchCrossVersion !== 1 ||
      session.opponent?.tacticalBehaviour?.attackingRunPattern !== "central_switch_early_cross" ||
      !verifiedMatchLineup(session.lineupSnapshot)) return null;
  const planId = session.activePlanSnapshot?.id || session.tacticSnapshot?.id || session.selectedTacticId;
  if (!planId) return null;
  const profile = session.teamFitSnapshot?.tacticalProfile;
  const { widthScore, balanceScore, restDefenseScore } = profile || {};
  if (![widthScore, balanceScore, restDefenseScore].every(v => finite(v) && v >= 0 && v <= 100)) return null;
  const lineup = session.lineupSnapshot;
  const best = (positions, count = 1) => lineup.filter(p => positions.includes(p.position))
    .sort((a,b) => b.matchScore - a.matchScore || a.playerId.localeCompare(b.playerId)).slice(0,count);
  const left = best(["LB","LWB"]), right = best(["RB","RWB"]);
  const centre = best(["DM","CM"]), backs = best(["CB"],2);
  if (!left.length || !right.length || !centre.length || backs.length !== 2) return null;
  const wideUnit = [...left,...right,...centre], boxUnit = [...backs,...centre];
  const average = ps => ps.reduce((n,p)=>n+p.matchScore,0)/ps.length;
  const floor = ps => Math.min(...ps.map(p=>p.matchScore));
  const clamp = v => Math.max(0.12,Math.min(0.82,v));
  let crossProbability = clamp(0.54 - (widthScore-65)*0.004 -
    (balanceScore-65)*0.002 - (average(wideUnit)-65)*0.003 - (floor(wideUnit)-65)*0.002);
  let boxProbability = clamp(0.52 - (restDefenseScore-65)*0.004 -
    (balanceScore-65)*0.002 - (average(boxUnit)-65)*0.003 - (floor(boxUnit)-65)*0.002);
  const sideShift=resolveCollectiveSideShift(session,left,right,centre,backs,crossProbability,boxProbability);
  if(sideShift){crossProbability=sideShift.crossProbability;boxProbability=sideShift.boxProbability;}
  const runnerHandoff=resolveDefensiveRunnerHandoff(session,sideShift,backs,boxProbability);
  const marking=resolveDefensiveMarkingSystem(session,sideShift,runnerHandoff,backs,centre,boxProbability);
  if(marking)boxProbability=marking.boxProbability;
  else if(runnerHandoff)boxProbability=runnerHandoff.boxProbability;
  const leagueMarking=resolveLeagueMarkingSystem(session,left,right,centre,backs,profile,boxProbability);
  if(leagueMarking)boxProbability=leagueMarking.boxProbability;
  const draw = rng();
  if (!finite(draw)) return null;
  const roll = Math.max(0,Math.min(0.999999999,draw));
  const crossAvailable = roll < crossProbability;
  const chanceWindow = crossAvailable && roll < crossProbability*boxProbability;
  const recovery = crossAvailable && !chanceWindow
    ? crossRecoveryRelease(session,profile,backs,centre,lineup,roll,crossProbability,boxProbability) : null;
  const counterattack = recovery?.status === "counterattack";
  const status = !crossAvailable ? "wide_contained" : chanceWindow ? "breakthrough" : counterattack ? "counterattack" : "box_contained";
  const actions = [
    "Sentralt vendingsledd søker ledig bredde",
    "Kantspilleren forsøker å komme fri før innlegget",
    "Tidlig innlegg søker samtidige løp inn i boksen",
    "Stopperne og midtbanedekningen møter løpene ved avslutningsrommet"
  ];
  const support = [...new Map([...wideUnit,...boxUnit].map(p=>[p.playerId,p])).values()];
  return {
    version:6, situation:"opponent_switch_cross",
    planId, route:"central_switch_early_cross", status,
    side:chanceWindow?"against":counterattack?"for":null,
    probability:Math.round(crossProbability*boxProbability*1000)/1000,
    xgDeltaFor:counterattack?0.06:0, xgDeltaAgainst:chanceWindow?0.07:status==="wide_contained"?-0.03:-0.02,
    cause:(leagueMarking&&crossAvailable?
      (leagueMarking.choice==="track_box_runs"?"Kildebelagte markeringsspillere følger boksløpene, med separat romsikring. ":"Soneforsvaret fordeler boksdekningen mellom stoppere, sekser og begge backer. "):"")+(marking&&crossAvailable?
      (marking.choice==="follow"?"Stopperen følger løperen over i neste sone. ":"Løperen overlates til neste soneforsvarer. ")+
      (marking.runnerCovered?"Løperen er dekket. ":"Løperen blir fri. ")+
      (marking.centralCovered?"Sentralt rom er sikret. ":"Sentralt rom blir ubeskyttet. "):"")+(runnerHandoff&&crossAvailable&&!marking?(runnerHandoff.status==="continuous"?"Stopper og motsatt back overleverer løperen uten å slippe dekningen. ":"Overleveringen av løperen brytes, selv om motsatt back er i sikringsrommet. "):"")+(sideShift?(sideShift.deliveryStatus==="coordinated"?"Ballnær back og sekser forskyver i tide. ":sideShift.geometry?"Ballnær forskyvning eller sentral romdekning er utilstrekkelig. ":"Ballnær forskyvning kommer for sent. ") + (crossAvailable&&!sideShift.farReady?"Motsatt back rekker ikke å sikre bakre stolpe. ":"")+(sideShift.geometry&&!sideShift.geometry.delivery.centralReady?"Stopperparet etterlater sentralt rom ved innleggstidspunktet. ":"")+(crossAvailable&&sideShift.geometry&&!sideShift.geometry.box.centralReady?"Stopperparet dekker ikke sentralt avslutningsrom i tide. ":""):"")+(counterattack?"Innlegget brytes, og kontrollert gjenvinning frigjør en fremoverpasning til bakromsspissen før motstanderen organiserer seg.":status==="wide_contained"
      ?"Kantforsvaret stenger innleggsvinduet etter spillvendingen."
      :status==="box_contained"
        ?"Innlegget kommer frem til boksen, men stopperne og midtbanestøtten kontrollerer avslutningsrommet."
        :"Spillvendingen frigjør kanten, og samtidige boksløp åpner et avslutningsvindu."),
    steps:[...actions.map((action,index)=>({action,order:index+1,
      result:status==="wide_contained"?(index===0?"simulated_available":index===1?"countered":"not_reached"):
        ["box_contained","counterattack"].includes(status)?(index===3?"countered":"simulated_available"):"simulated_available"})),
      ...(recovery?.steps || []).map((step,i)=>({...step,order:actions.length+i+1}))],
    counterplay:{status:chanceWindow?"not_triggered":"simulated_counter",
      counter:"Sikre begge kanter og behold stopper- og midtbanedekning i boksen",
      nextManagerResponse:"Forskyv mot kanten tidlig, men la stopperne og sekseren sikre innløpene.",
      automaticallyExecuted:false},
    evidence:{basis:"sourced_opponent_pattern_bounded_game_heuristic_not_observed",
      opponentPattern:"central_switch_early_cross",targetFlank:sideShift?.targetFlank??null,
      ...(sideShift?{collectiveSideShift:sideShift}:{}),
      ...(runnerHandoff&&crossAvailable?{runnerHandoff}:{}),
      ...(marking&&crossAvailable?{markingSystem:marking}:{}),
      ...(leagueMarking?{leagueMarkingSystem:leagueMarking}:{}),
      crossProbability:Math.round(crossProbability*1000)/1000,
      conditionalBoxProbability:Math.round(boxProbability*1000)/1000,
      widthScore,balanceScore,restDefenseScore,
      wideSupport:wideUnit.map(p=>p.playerId),boxSupport:boxUnit.map(p=>p.playerId),
      supportingPlayers:support.map(({playerId,position,roleId,matchScore})=>({playerId,position,roleId,matchScore})),
      ...(recovery?{crossRecovery:recovery}:{}),
      eventCount:1,randomDraws:1}
  };
}

// Bengtsson-era zonal defending: pressure, cover and collective shifting.
// This is an attacking possession against a sourced defensive pattern, not
// a claim about press height, a permanently covered lane or observed positions.
const ZONAL_WIDTH_PLANS = new Set(["wide_fast_433","positional_overloads","crossing_box_presence","overlap_channels"]);
// Fotballboka: switch from congested to free space. Neither a nominal
// formation nor a generic zonal style proves a free opposite flank.
// A backward pass is a signal only when the agreement, actors and
// response times are explicitly authored. Do not infer recognition from fit.
function resolveSwitchSignal(cue,origin,pivot,target,runner){
  const s=cue.signalPass;
  if(s?.kind!=="backward_pass"||s.agreedResponse!=="switch_play"||
    s.passerId!==origin.playerId||s.supportId!==pivot.playerId||
    s.wideReceiverId!==target.playerId||s.runnerId!==runner.playerId||
    typeof s.wideAcknowledged!=="boolean"||typeof s.runnerAcknowledged!=="boolean"||
    ![s.completedSeconds,s.wideStartSeconds,s.runnerStartSeconds].every(v=>finite(v)&&v>=0&&v<=20)||
    s.completedSeconds>=cue.receiptSeconds)return null;
  // Both movements must be initiated on or after the signal and before the
  // new reception. Earlier movement is not evidence of a response to it.
  const timely=t=>t>=s.completedSeconds&&t<cue.receiptSeconds;
  const wideReady=s.wideAcknowledged&&timely(s.wideStartSeconds);
  const runnerReady=s.runnerAcknowledged&&timely(s.runnerStartSeconds);
  return {basis:"authored_signal_and_response_not_observed",kind:s.kind,
    agreedResponse:s.agreedResponse,passerId:s.passerId,supportId:s.supportId,
    wideReceiverId:s.wideReceiverId,runnerId:s.runnerId,
    completedSeconds:s.completedSeconds,wideStartSeconds:s.wideStartSeconds,
    runnerStartSeconds:s.runnerStartSeconds,wideAcknowledged:s.wideAcknowledged,
    runnerAcknowledged:s.runnerAcknowledged,wideReady,runnerReady,
    coordinated:wideReady&&runnerReady};
}
function resolveTimedSwitch(session,planId,pivot,left,right,runner){
  const cue=session.opponent?.tacticalBehaviour?.ownTimedSwitch;
  if(cue?.basis!=="authored_scenario"||cue.evidence!=="supported"||
    cue.planId!==planId||!Number.isInteger(cue.period)||cue.period<0||
    cue.period!==(Array.isArray(session.timeline)?session.timeline.length:0)||
    !["left","right"].includes(cue.fromFlank)||
    cue.targetFlank!==(cue.fromFlank==="left"?"right":"left")||
    !["open","covered"].includes(cue.residualCover)||
    ![cue.receiptSeconds,cue.coverArrivalSeconds].every(v=>finite(v)&&v>=0&&v<=20)||
    cue.receiptSeconds===0)return null;
  const origin=cue.fromFlank==="left"?left:right;
  const target=cue.targetFlank==="left"?left:right;
  if(cue.originId!==origin.playerId||cue.receiverId!==target.playerId||
    cue.pivotId!==pivot.playerId||cue.runnerId!==runner.playerId||
    new Set([origin,pivot,target,runner].map(p=>p.playerId)).size!==4)return null;
  const windowOpen=cue.receiptSeconds<cue.coverArrivalSeconds&&cue.residualCover==="open";
  const signal=resolveSwitchSignal(cue,origin,pivot,target,runner);
  const usableWindow=windowOpen&&(!signal||signal.coordinated);
  // Only the existing conditional penetration gate changes. The small
  // coefficient is a provisional gameplay heuristic, not observed timing.
  return {basis:"authored_switch_timing_not_tracking",period:cue.period,
    fromFlank:cue.fromFlank,targetFlank:cue.targetFlank,originId:origin.playerId,
    pivotId:pivot.playerId,receiverId:target.playerId,runnerId:runner.playerId,
    receiptSeconds:cue.receiptSeconds,coverArrivalSeconds:cue.coverArrivalSeconds,
    residualCover:cue.residualCover,windowOpen,...(signal?{signal,usableWindow}:{}),
    penetrationAdjustment:usableWindow?0.08:-0.08,
    extraRandomDraws:0};
}
export function resolveOpponentZonalShift(session,{rng=Math.random}={}) {
  if(session?.causalOpponentZonalShiftVersion!==1 ||
      session.opponent?.tacticalBehaviour?.defensivePattern!=="zonal_pressure_cover_shift" ||
      session.opponent?.tacticalBehaviour?.pressCoordination!=="collective" ||
      !verifiedMatchLineup(session.lineupSnapshot)) return null;
  const planId=session.activePlanSnapshot?.id || session.tacticSnapshot?.id || session.selectedTacticId;
  if(!ZONAL_WIDTH_PLANS.has(planId)) return null;
  const {buildUpScore,widthScore,depthScore,balanceScore}=session.teamFitSnapshot?.tacticalProfile||{};
  if(![buildUpScore,widthScore,depthScore,balanceScore].every(v=>finite(v)&&v>=0&&v<=100))return null;
  const best=positions=>session.lineupSnapshot.filter(p=>positions.includes(p.position))
    .sort((a,b)=>b.matchScore-a.matchScore||a.playerId.localeCompare(b.playerId))[0];
  const pivot=best(["DM","CM"]),left=best(["LW","LM","LB","LWB"]),right=best(["RW","RM","RB","RWB"]),runner=best(["ST","AM"]);
  if(!pivot||!left||!right||!runner)return null;
  const timedSwitch=resolveTimedSwitch(session,planId,pivot,left,right,runner);
  const circulation=[pivot,left,right],penetration=[left,right,runner];
  const avg=ps=>ps.reduce((sum,p)=>sum+p.matchScore,0)/ps.length;
  const floor=ps=>Math.min(...ps.map(p=>p.matchScore));
  const clamp=v=>Math.max(0.12,Math.min(0.88,v));
  // Two linked gates on one draw. The first prices our ability to move the
  // ball around pressure; the second prices timing against the shifting cover.
  const circulationProbability=clamp(0.58+(buildUpScore-65)*0.004+
    (balanceScore-65)*0.002+(avg(circulation)-65)*0.003+(floor(circulation)-65)*0.001);
  const penetrationProbability=clamp(0.48+(widthScore-65)*0.004+
    (depthScore-65)*0.004+(avg(penetration)-65)*0.003+(floor(penetration)-65)*0.001+
    (timedSwitch?.penetrationAdjustment||0));
  const draw=rng();
  if(!finite(draw))return null;
  const roll=Math.max(0,Math.min(0.999999999,draw));
  const circulated=roll<circulationProbability;
  const advantage=circulated&&roll<circulationProbability*penetrationProbability;
  const stop=advantage?null:circulated?"shift_cover":"ball_pressure";
  const actions=[
    "Motstanderens nærmeste spiller presser ballføreren",
    "Vi forsøker å frigjøre støttepasning via midtbanen og bredden",
    "Motstanderens øvrige ledd sikrer og sideforskyver samlet",
    "Vi forsøker å utnytte et nytt rom med et timet løp"
  ];
  return {
    version:6,situation:"opponent_zonal_shift",planId,route:"zonal_pressure_cover_shift",
    status:advantage?"advantage":"countered",side:advantage?"for":null,
    probability:Math.round(circulationProbability*penetrationProbability*1000)/1000,
    xgDeltaFor:advantage?0.06:-0.03,xgDeltaAgainst:0,
    cause:advantage?(timedSwitch?(timedSwitch.signal&&!timedSwitch.signal.coordinated?"Angrepet lykkes til tross for manglende koordinering etter signalpasningen.":timedSwitch.windowOpen?"Vendingen når motsatt flanke før dekningen i scenarioet; angrepet utnytter vinduet.":"Angrepet lykkes til tross for dekningen på motsatt flanke."):"Ballflytting og timet løp åpner et angrepsrom før soneforsvaret rekker å forskyve seg.")
      :stop==="ball_pressure"?"Ballførerpress og sikring hindrer den første støttepasningen."
      :timedSwitch?.signal&&!timedSwitch.signal.coordinated?"Ballflyttingen lykkes, men den avtalte bevegelsen etter signalpasningen er ikke koordinert.":"Ballflyttingen lykkes, men kollektiv sideforskyvning og sikring stenger neste angrepsrom.",
    steps:actions.map((action,index)=>({action,order:index+1,result:
      advantage?"simulated_available":stop==="ball_pressure"?(index===0?"simulated_available":index===1?"countered":"not_reached"):
      index===3?"countered":"simulated_available"})),
    counterplay:{status:advantage?"not_triggered":"simulated_counter",
      counter:"Press på ballfører, sikring og kollektiv sideforskyvning",
      nextManagerResponse:"Bruk støttepasningen, flytt ballen i bredden og time løpet før neste forskyvning.",
      automaticallyExecuted:false},
    evidence:{basis:"sourced_zonal_pattern_bounded_game_heuristic_not_observed",opponentPattern:"zonal_pressure_cover_shift",
      targetFlank:timedSwitch?.targetFlank??null,...(timedSwitch?{timedSwitch}:{}),stop,buildUpScore,widthScore,depthScore,balanceScore,
      circulationProbability:Math.round(circulationProbability*1000)/1000,
      conditionalPenetrationProbability:Math.round(penetrationProbability*1000)/1000,
      circulationSupport:circulation.map(p=>p.playerId),penetrationSupport:penetration.map(p=>p.playerId),
      supportingPlayers:[pivot,left,right,runner].map(({playerId,roleId,position,matchScore})=>({playerId,roleId,position,matchScore})),
      eventCount:1,randomDraws:1}
  };
}
export function annotateOpponentZonalShiftChances(chances,phase){
  if(!Array.isArray(chances)||phase?.situation!=="opponent_zonal_shift"||phase.status!=="advantage")return chances;
  const index=chances.findIndex(c=>c.side==="for");
  if(index<0)return chances;
  const annotated=annotateAuthoredSequenceChances(chances,phase);
  return annotated.map((c,i)=>i===index
    ? {...c,tacticalMoment:{...c.tacticalMoment,kind:"zonal_shift_beaten",label:"Soneforsvar spilt av",basis:"simulated_zonal_shift"}}
    :c);
}

// Bengtsson-era rehearsed longer passing and coordinated movement. The
// particular reception and support gates are a generic game hypothesis,
// not a documented target player, flank, pass length or press escape.
export function resolveOpponentRehearsedOutlet(session,{rng=Math.random}={}){
  if(session?.causalOpponentRehearsedOutletVersion!==1 ||
      session.opponent?.tacticalBehaviour?.attackingRunPattern!=="rehearsed_longer_pass_support" ||
      !verifiedMatchLineup(session.lineupSnapshot))return null;
  const plan=session.activePlanSnapshot||session.tacticSnapshot;
  const line=plan?.defensiveLine;
  if(!plan?.id||!Object.prototype.hasOwnProperty.call(BREAKTHROUGH_LINE_EXPOSURE,line))return null;
  const {balanceScore,restDefenseScore}=session.teamFitSnapshot?.tacticalProfile||{};
  if(![balanceScore,restDefenseScore].every(v=>finite(v)&&v>=0&&v<=100))return null;
  const best=(positions,count=1)=>session.lineupSnapshot.filter(p=>positions.includes(p.position))
    .sort((a,b)=>b.matchScore-a.matchScore||a.playerId.localeCompare(b.playerId)).slice(0,count);
  const backs=best(["CB"],2),centre=best(["DM","CM"]),left=best(["LB","LWB"]),right=best(["RB","RWB"]);
  if(backs.length!==2||!centre.length||!left.length||!right.length)return null;
  const receivingCover=backs,followingCover=[...centre,...left,...right];
  const avg=ps=>ps.reduce((sum,p)=>sum+p.matchScore,0)/ps.length;
  const floor=ps=>Math.min(...ps.map(p=>p.matchScore));
  const clamp=v=>Math.max(0.12,Math.min(0.82,v));
  const reception=clamp(0.54+BREAKTHROUGH_LINE_EXPOSURE[line]/2-
    (avg(receivingCover)-65)*0.004-(floor(receivingCover)-65)*0.001-(balanceScore-65)*0.002);
  const continuation=clamp(0.50-(avg(followingCover)-65)*0.003-
    (floor(followingCover)-65)*0.001-(restDefenseScore-65)*0.004);
  const draw=rng();
  if(!finite(draw))return null;
  const roll=Math.max(0,Math.min(0.999999999,draw));
  const received=roll<reception,breakthrough=received&&roll<reception*continuation;
  const status=breakthrough?"breakthrough":received?"support_contained":"reception_contained";
  const actions=["Motstanderen søker et innøvd lengre oppspill",
    "Fremre mottaker forsøker å kontrollere ballen mot stopperleddet",
    "Støttespillere forsøker å følge opp i timede bevegelser",
    "Vår midtbane og sidesikring forsøker å stenge videre angrep"];
  return {version:6,situation:"opponent_rehearsed_outlet",planId:plan.id,
    route:"rehearsed_longer_pass_support",status,side:breakthrough?"against":null,
    probability:Math.round(reception*continuation*1000)/1000,xgDeltaFor:0,
    xgDeltaAgainst:breakthrough?0.06:-0.03,
    cause:breakthrough?"Det lengre oppspillet kontrolleres, og støtteløpene åpner et videre angrepsrom.":
      received?"Mottakeren kontrollerer oppspillet, men vår sikring stanser den neste bevegelsen.":
      "Stopperleddet kontrollerer mottaksrommet og hindrer at oppspillet blir et angrep.",
    steps:actions.map((action,index)=>({action,order:index+1,result:breakthrough?"simulated_available":
      !received?(index===0?"simulated_available":index===1?"countered":"not_reached"):
      index===3?"countered":"simulated_available"})),
    counterplay:{status:breakthrough?"not_triggered":"simulated_counter",
      counter:"Hold stopperdybden og steng støttespillernes videre pasning",
      nextManagerResponse:"Sikre mottaksrommet med stopperne; behold midtbanestøtte og dekning på begge sider.",
      automaticallyExecuted:false},
    evidence:{basis:"sourced_general_principle_generic_game_hypothesis_not_observed",
      opponentPattern:"rehearsed_longer_pass_support",targetFlank:null,defensiveLine:line,
      receptionProbability:Math.round(reception*1000)/1000,
      conditionalContinuationProbability:Math.round(continuation*1000)/1000,
      receivingCover:receivingCover.map(p=>p.playerId),followingCover:followingCover.map(p=>p.playerId),
      supportingPlayers:[...receivingCover,...followingCover].map(({playerId,position,roleId,matchScore})=>({playerId,position,roleId,matchScore})),
      eventCount:1,randomDraws:1}};
}
export function annotateOpponentRehearsedOutletChances(chances,phase){
  if(!Array.isArray(chances)||phase?.situation!=="opponent_rehearsed_outlet"||phase.side!=="against")return chances;
  const i=chances.findIndex(c=>c.side==="against");
  if(i<0)return chances;
  const annotated=annotateOpponentRunChances(chances,phase);
  return annotated.map((c,index)=>index===i?{...c,tacticalMoment:{...c.tacticalMoment,
    kind:"opponent_rehearsed_outlet",label:"Innøvd lengre oppspill",
    basis:"simulated_rehearsed_outlet",keyAction:phase.steps[2].action}}:c);
}

// LSK's direct-play tradition: first contact and control of the loose ball
// are distinct. The four outcomes are gameplay hypotheses, not tracking data.
// This represents an anonymous opponent in a historical-style simulation.
// No opponent XI, player rating, measured dribble success or named player.
function resolveAnonymousCreativeAttack({plan,backs,screen,balanceScore,restDefenseScore,roll,creativeWeight}){
  const clamp=v=>Math.max(0.12,Math.min(0.82,v));
  const rounded=v=>Math.round(v*1000)/1000;
  const avg=ps=>ps.reduce((sum,p)=>sum+p.matchScore,0)/ps.length;
  const presser=screen.slice().sort((a,b)=>Number(b.roleId==="pressing_midfielder")-Number(a.roleId==="pressing_midfielder")||b.matchScore-a.matchScore||a.playerId.localeCompare(b.playerId))[0];
  const cover=screen.find(p=>p.playerId!==presser.playerId&&["balancing_six","holding_midfielder"].includes(p.roleId));
  const coveringUnit=cover?[...backs,cover]:backs;
  // First engagement and remaining central cover are separate. A second
  // dedicated screen can protect the passing lane without double-counting
  // the first presser. Match fit is a bounded proxy, not a tackling rating.
  const dribble=clamp(0.55-(presser.matchScore-65)*0.005-(balanceScore-65)*0.002);
  const release=clamp(0.53-(avg(coveringUnit)-65)*0.004-(restDefenseScore-65)*0.003-(cover?0.08:0));
  const passed=roll<dribble,success=passed&&roll<dribble*release;
  const status=success?"creative_breakthrough":passed?"release_contained":"dribble_contained";
  const cause=success?"En kreativ motspiller passerer første forsvarer og finner rom for videre spill.":
    passed?"Første forsvarer passeres, men gjenværende sentral sikring stenger videre pasning.":
    "Vår første forsvarer stanser den individuelle utfordringen.";
  const actions=["En motspiller søker ballen mellom leddene","Første forsvarer utfordres individuelt",
    "Gjenværende sikring forsøker å stenge neste pasningsrom","Motstanderen forsøker å spille videre"];
  return {version:6,situation:"opponent_creative_attack",planId:plan.id,route:"historical_individual_creativity",
    status,side:success?"against":null,probability:rounded(dribble*release),
    xgDeltaFor:0,xgDeltaAgainst:success?0.07:-0.03,cause,
    steps:actions.map((action,i)=>({action,order:i+1,result:i===0||success||(passed&&i===1)?"simulated_available":
      !passed&&i>1?"not_reached":i===3?"not_reached":"countered"})),
    counterplay:{status:success?"not_triggered":"simulated_counter",
      counter:"Press med én spiller og behold sentral sikring bak ham",
      nextManagerResponse:"Bruk en egen balanserende sekser ved siden av den første presspilleren; unngå at begge går i samme duell.",
      automaticallyExecuted:false},
    evidence:{basis:"sourced_historical_creativity_anonymous_game_hypothesis_not_observed",
      selectedPattern:"historical_individual_creativity",creativeAlternativeWeight:creativeWeight,
      opponentPlayerId:null,targetFlank:null,dribbleProbability:rounded(dribble),
      conditionalReleaseProbability:rounded(release),firstDefenderId:presser.playerId,
      dedicatedCoverId:cover?.playerId||null,coveringPlayers:coveringUnit.map(p=>p.playerId),
      supportingPlayers:[presser,...coveringUnit].map(({playerId,roleId,position,matchScore})=>({playerId,roleId,position,matchScore})),
      eventCount:1,randomDraws:1}};
}
export function annotateOpponentCreativeAttackChances(chances,phase){
  if(!Array.isArray(chances)||phase?.situation!=="opponent_creative_attack"||phase.side!=="against")return chances;
  const i=chances.findIndex(c=>c.side==="against");
  if(i<0)return chances;
  return annotateOpponentRunChances(chances,phase).map((c,index)=>index===i?
    {...c,tacticalMoment:{...c.tacticalMoment,kind:"opponent_creative_attack",
      label:"Individuelt gjennombrudd imot",basis:"simulated_anonymous_creativity",keyAction:phase.steps[1].action}}:c);
}

// Marking reallocates responsibility for loose-ball recovery, not aerial skill.
// The first duel and the existing creative alternative stay unchanged.
function resolveSecondBallMarking(session,backs,screen,baseWon,baseLost){
  const system=session.markingSystem;
  if(session.causalSecondBallMarkingVersion!==1||
    !["zonal","man_oriented","hybrid"].includes(system)||
    backs.length!==2||screen.length!==2||
    !screen.some(p=>p.position==="DM"&&p.roleId==="balancing_six")||
    new Set([...backs,...screen].map(p=>p.playerId)).size!==4||
    [...backs,...screen].some(p=>p.matchScore<55))return null;
  const mean=ps=>ps.reduce((sum,p)=>sum+p.matchScore,0)/ps.length;
  const clamp=v=>Math.max(.12,Math.min(.82,v));
  // Provisional mismatch costs: shared zone recovery versus two midfielders
  // left responsible for loose-ball space while the CBs track opponents.
  const zoneCost=Math.min(.06,(mean(screen)-Math.min(...screen.map(p=>p.matchScore)))*.0015);
  const manCost=Math.min(.06,Math.max(0,mean([...backs,...screen])-mean(screen))*.003);
  const markers=backs.filter(p=>Array.isArray(p.sourcedDefensiveReactionSkills)&&p.sourcedDefensiveReactionSkills.includes("marking"));
  const make=(choice,cost,ids)=>({choice,cost,afterWon:clamp(baseWon+cost),afterLost:clamp(baseLost+cost),recoveryIds:ids});
  const zonal=make("shared_second_ball_zones",zoneCost,screen.map(p=>p.playerId));
  const man=markers.length===2?make("track_targets_screen_recovery",manCost,screen.map(p=>p.playerId)):null;
  if(system==="man_oriented"&&!man)return null;
  const selected=system==="zonal"?zonal:system==="man_oriented"?man:
    man&&man.cost<zonal.cost?man:zonal;
  return {system,...selected,baselineAfterWon:baseWon,baselineAfterLost:baseLost,
    sourceBackedMarkerIds:markers.map(p=>p.playerId),
    alternatives:{zonal,man_oriented:man},basis:"authored_loose_ball_responsibility_not_observed"};
}

export function resolveOpponentDirectSecondBall(session,{rng=Math.random}={}){
  if(session?.causalOpponentDirectSecondBallVersion!==1 ||
      session.opponent?.tacticalBehaviour?.attackingRunPattern!=="direct_duel_second_ball" ||
      !verifiedMatchLineup(session.lineupSnapshot))return null;
  const plan=session.activePlanSnapshot||session.tacticSnapshot;
  if(!plan?.id)return null;
  const {balanceScore,restDefenseScore}=session.teamFitSnapshot?.tacticalProfile||{};
  if(![balanceScore,restDefenseScore].every(v=>finite(v)&&v>=0&&v<=100))return null;
  const best=(positions,count)=>session.lineupSnapshot.filter(p=>positions.includes(p.position))
    .sort((a,b)=>b.matchScore-a.matchScore||a.playerId.localeCompare(b.playerId)).slice(0,count);
  const backs=best(["CB"],2),screen=best(["DM","CM"],2);
  if(backs.length!==2||!screen.length)return null;
  const avg=ps=>ps.reduce((sum,p)=>sum+p.matchScore,0)/ps.length;
  const floor=ps=>Math.min(...ps.map(p=>p.matchScore));
  const clamp=v=>Math.max(0.12,Math.min(0.82,v));
  // Positional match fit is a proxy, not a measured aerial-duel attribute.
  const first=clamp(0.54-(avg(backs)-65)*0.004-(floor(backs)-65)*0.001-(balanceScore-65)*0.002);
  const cover=(avg(screen)-65)*0.003+(floor(screen)-65)*0.001+(restDefenseScore-65)*0.004;
  const baseWon=clamp(0.62-cover),baseLost=clamp(0.38-cover);
  const marking=resolveSecondBallMarking(session,backs,screen,baseWon,baseLost);
  const afterWon=marking?.afterWon??baseWon,afterLost=marking?.afterLost??baseLost;
  const draw=rng();
  if(!finite(draw))return null;
  const rawRoll=Math.max(0,Math.min(0.999999999,draw));
  const creativeEnabled=session.causalOpponentCreativeAlternativeVersion===1 &&
    session.opponent.tacticalBehaviour.creativePattern==="historical_individual_creativity";
  // One uniform draw selects the alternative AND resolves its conditional gates.
  // The 25% weight is an explicit gameplay choice, not observed LSK frequency.
  const creativeWeight=creativeEnabled?0.25:0;
  if(creativeEnabled&&rawRoll<creativeWeight){
    return resolveAnonymousCreativeAttack({plan,backs,screen,balanceScore,restDefenseScore,
      roll:rawRoll/creativeWeight,creativeWeight});
  }
  const roll=(rawRoll-creativeWeight)/(1-creativeWeight);
  const firstWon=roll<first;
  const secondWon=firstWon?roll<first*afterWon:roll<first+(1-first)*afterLost;
  const status=firstWon?(secondWon?"duel_and_second_ball":"second_ball_contained"):
    (secondWon?"second_ball_recovered":"both_contained");
  const cause={
    duel_and_second_ball:"Motstanderen vinner første duell og sikrer nedfallet til videre angrep.",
    second_ball_contained:"Motstanderen vinner første duell, men vår midtbane tar kontroll på andreballen.",
    second_ball_recovered:"Våre stoppere vinner første duell, men motstanderen samler den løse ballen.",
    both_contained:"Våre stoppere og midtbane vinner både første duell og andreballen."
  }[status];
  const actions=["Motstanderen spiller direkte framover","Første duell avgjøres",
    "Lagene konkurrerer om andreballen","Nedfallet sikres eller brukes til videre angrep"];
  const rounded=v=>Math.round(v*1000)/1000;
  return {version:6,situation:"opponent_direct_second_ball",planId:plan.id,
    route:"direct_duel_second_ball",status,side:secondWon?"against":null,
    probability:rounded(first*afterWon+(1-first)*afterLost),xgDeltaFor:0,
    xgDeltaAgainst:secondWon?(firstWon?0.07:0.04):-0.03,
    cause:(marking?(marking.choice==="track_targets_screen_recovery"?"Stopperne har løperansvar; midtbanen sikrer nedfallet. ":"Midtbanen fordeler andreballrommet i soner. "):"")+cause,
    steps:actions.map((action,index)=>({action,order:index+1,result:index===0?"simulated_available":
      index===1?(firstWon?"simulated_available":"countered"):
      index===2?(secondWon?"simulated_available":"countered"):
      secondWon?"simulated_available":"not_reached"})),
    counterplay:{status:secondWon?"not_triggered":"simulated_counter",
      counter:"Vinn første duell og behold sentral sikring rundt nedfallet",
      nextManagerResponse:"Sikre både stopperduellen og andreballrommet med sentral midtbanestøtte.",
      automaticallyExecuted:false},
    evidence:{basis:"sourced_direct_play_generic_second_ball_hypothesis_not_observed",
      opponentPattern:"direct_duel_second_ball",targetFlank:null,
      firstDuelProbability:rounded(first),secondBallAfterWonDuelProbability:rounded(afterWon),
      secondBallAfterLostDuelProbability:rounded(afterLost),firstDuelWonByOpponent:firstWon,
      secondBallWonByOpponent:secondWon,duelCover:backs.map(p=>p.playerId),
      secondBallCover:screen.map(p=>p.playerId),...(marking?{secondBallMarking:marking}:{}),
      supportingPlayers:[...backs,...screen].map(({playerId,position,roleId,matchScore})=>({playerId,position,roleId,matchScore})),
      ...(creativeEnabled?{creativeAlternativeWeight:creativeWeight,selectedPattern:"direct_duel_second_ball"}:{}),
      eventCount:1,randomDraws:1}};
}
export function annotateOpponentDirectSecondBallChances(chances,phase){
  if(!Array.isArray(chances)||phase?.situation!=="opponent_direct_second_ball"||phase.side!=="against")return chances;
  const i=chances.findIndex(c=>c.side==="against");
  if(i<0)return chances;
  return annotateOpponentRunChances(chances,phase).map((c,index)=>index===i?
    {...c,tacticalMoment:{...c.tacticalMoment,kind:"opponent_direct_second_ball",
      label:"Direkte spill og andreball",basis:"simulated_direct_second_ball",keyAction:phase.steps[2].action}}:c);
}

// Only the existing scripted set-piece event can trigger this phase.
// Away scenario explicitly starts after a clearance; never replay its first duel.
export function resolveOpponentSetPiece(session,{rng=Math.random}={}){
  const pattern=session?.opponent?.tacticalBehaviour?.setPiecePattern;
  if(session?.causalOpponentSetPieceVersion!==1 ||
      !["historical_delivery_box_duel","historical_set_piece_focus"].includes(pattern) ||
      !verifiedMatchLineup(session.lineupSnapshot))return null;
  const scheduled=currentScheduledMatchEvent(session);
  if(!scheduled)return null;
  const segment=scheduled.authoredPeriod;
  const eventId=scheduled.event?.id;
  if(!["opp_set_piece_threat","opp_set_piece_second_ball"].includes(eventId))return null;
  const afterClearance=eventId==="opp_set_piece_second_ball";
  const planId=session.activePlanSnapshot?.id||session.tacticSnapshot?.id||session.selectedTacticId;
  if(!planId)return null;
  const {balanceScore,restDefenseScore}=session.teamFitSnapshot?.tacticalProfile||{};
  if(![balanceScore,restDefenseScore].every(v=>finite(v)&&v>=0&&v<=100))return null;
  const best=(positions,count)=>session.lineupSnapshot.filter(p=>positions.includes(p.position))
    .sort((a,b)=>b.matchScore-a.matchScore||a.playerId.localeCompare(b.playerId)).slice(0,count);
  const backs=best(["CB"],2),keeper=best(["GK"],1),screen=best(["DM","CM"],2);
  if(backs.length!==2||keeper.length!==1||!screen.length)return null;
  const avg=ps=>ps.reduce((sum,p)=>sum+p.matchScore,0)/ps.length;
  const clamp=v=>Math.max(0.12,Math.min(0.82,v));
  const baseDelivery=clamp(0.52-(avg(backs)-65)*0.004-(keeper[0].matchScore-65)*0.002-(balanceScore-65)*0.002);
  const baseRecovery=clamp(0.44-(avg(screen)-65)*0.004-(restDefenseScore-65)*0.004);
  const corner=resolveCornerDefence(session,{eventId,segment,backs,keeper,screen,delivery:baseDelivery,recovery:baseRecovery});
  const delivery=corner?.delivery??baseDelivery,recovery=corner?.recovery??baseRecovery;
  const draw=rng();
  if(!finite(draw))return null;
  const roll=Math.max(0,Math.min(0.999999999,draw));
  const first=!afterClearance&&roll<delivery;
  const second=!first&&(afterClearance?roll<recovery:roll<delivery+(1-delivery)*recovery);
  const status=first?"first_contact_threat":second?"second_ball_threat":"contained";
  const cause=corner?.blockedBeforeDelivery?"Den korte corneren stanses før innlegget; ingen bokskontakt eller andreballfase oppstår.":first?"Motstanderen når først fram til dødballen i boksen.":
    second?"Motstanderen tar nedfallet etter klareringen og opprettholder angrepet.":
    "Vårt forsvar sikrer klareringen og nedfallsrommet.";
  const actions=corner?.blockedBeforeDelivery?["Motstanderen tar kort corner","Forsvaret stanser kombinasjonen før levering"]:afterClearance?["Dødballen er allerede klarert","Lagene konkurrerer om nedfallet","Nedfallet kontrolleres eller avverges"]:
    ["Motstanderen slår en dødball mot boksen","Første kontakt avgjøres","Ved klarering konkurrerer lagene om nedfallet","Angrepet fortsetter eller avverges"];
  const results=corner?.blockedBeforeDelivery?["simulated_available","countered"]:afterClearance?["simulated_available",second?"simulated_available":"countered",second?"simulated_available":"not_reached"]:
    ["simulated_available",first?"simulated_available":"countered",first?"not_reached":second?"simulated_available":"countered",(first||second)?"simulated_available":"not_reached"];
  const rounded=v=>Math.round(v*1000)/1000;
  return {version:6,situation:"opponent_set_piece",planId,route:pattern,status,
    side:first||second?"against":null,probability:rounded(afterClearance?recovery:delivery+(1-delivery)*recovery),
    xgDeltaFor:0,xgDeltaAgainst:first?0.08:second?0.04:-0.03,cause,
    steps:actions.map((action,index)=>({action,order:index+1,result:results[index]})),
    counterplay:{status:first||second?"not_triggered":"simulated_counter",
      counter:"Beskytt boksen og nedfallsrommet",nextManagerResponse:"Behold stopperdekning og sentral sikring etter klarering.",
      automaticallyExecuted:false},
    evidence:{basis:"sourced_set_piece_tradition_scripted_scenario_not_observed",opponentPattern:pattern,eventId,afterClearance,
      firstContactProbability:afterClearance?null:rounded(delivery),conditionalRecoveryProbability:rounded(recovery),
      ...(corner?{cornerDefence:corner}:{}),
      targetFlank:null,boxCover:[...backs,...keeper].map(p=>p.playerId),secondBallCover:screen.map(p=>p.playerId),
      supportingPlayers:[...backs,...keeper,...screen].map(({playerId,position,roleId,matchScore})=>({playerId,position,roleId,matchScore})),
      eventCount:1,randomDraws:1}};
}
export function annotateOpponentSetPieceChances(chances,phase){
  if(!Array.isArray(chances)||phase?.situation!=="opponent_set_piece"||phase.side!=="against")return chances;
  const i=chances.findIndex(c=>c.side==="against");
  if(i<0)return chances;
  return annotateOpponentRunChances(chances,phase).map((c,index)=>index===i?
    {...c,tacticalMoment:{...c.tacticalMoment,kind:"opponent_set_piece",label:"Dødball og nedfall",
      basis:"simulated_set_piece_scenario",keyAction:phase.steps[1].action}}:c);
}

// Generic short-pass alternative to Viking's overlap, not a documented
// historical sequence or named opponent XI. Separate first press and cover.
function vikingShortCombinationUnits(lineup,backs,balanceScore,restDefenseScore){
  const mids=lineup.filter(p=>["DM","CM"].includes(p.position));
  const order=(a,b)=>b.matchScore-a.matchScore||a.playerId.localeCompare(b.playerId);
  const first=mids.slice().sort((a,b)=>Number(b.roleId==="pressing_midfielder")-Number(a.roleId==="pressing_midfielder")||order(a,b))[0];
  if(!first)return null;
  const cover=mids.filter(p=>p.playerId!==first.playerId)
    .sort((a,b)=>Number(["balancing_six","holding_midfielder"].includes(b.roleId))-Number(["balancing_six","holding_midfielder"].includes(a.roleId))||order(a,b))[0];
  if(!cover)return null;
  const dedicated=["balancing_six","holding_midfielder"].includes(cover.roleId);
  const clamp=v=>Math.max(0.12,Math.min(0.82,v));
  const centre=[cover,...backs],centreFit=centre.reduce((sum,p)=>sum+p.matchScore,0)/centre.length;
  const firstGate=clamp(0.57-(first.matchScore-65)*0.005-(balanceScore-65)*0.003);
  const nextGate=clamp(0.54-(centreFit-65)*0.004-(restDefenseScore-65)*0.004-(dedicated?0.07:0));
  return {first,cover,centre,dedicated,firstGate,nextGate};
}
function resolveVikingShortCombination(planId,units,roll,weight){
  const {first,cover,centre,dedicated,firstGate,nextGate}=units;
  const passed=roll<firstGate,success=passed&&roll<firstGate*nextGate;
  const status=success?"combination_breakthrough":passed?"third_man_contained":"support_pass_contained";
  const rounded=v=>Math.round(v*1000)/1000;
  const actions=["En motspiller møter ballen og tilbyr kort pasning","Første pressledd utfordres av støttepasningen",
    "En tredje spiller søker rommet bak pressleddet","Den gjenværende sikringen prøver å stenge gjennomspillet"];
  return {version:6,situation:"opponent_short_combination",planId,route:"rehearsed_short_pass_support",status,
    side:success?"against":null,probability:rounded(firstGate*nextGate),xgDeltaFor:0,
    xgDeltaAgainst:success?0.07:passed?-0.02:-0.03,
    cause:success?"Støttepasningen flytter første pressledd, og en tredje motspiller finner rom bak det.":
      passed?"Første pressledd passeres, men den gjenværende midtbanen og stopperne stenger gjennomspillet.":
      "Første presspiller stanser støttepasningen før kombinasjonen utvikles.",
    steps:actions.map((action,i)=>({action,order:i+1,result:i===0||success||(passed&&i<3)?"simulated_available":
      !passed&&i>1?"not_reached":"countered"})),
    counterplay:{status:success?"not_triggered":"simulated_counter",
      counter:"Fordel press og sikring mellom to sentrale spillere",
      nextManagerResponse:"La én midtbanespiller presse støttepasningen, mens en annen skjermer rommet bak.",
      automaticallyExecuted:false},
    evidence:{basis:"sourced_short_pass_principle_generic_game_hypothesis_not_observed",
      opponentPattern:"rehearsed_short_pass_support",opponentPlayerId:null,targetFlank:null,
      shortCombinationWeight:weight,selectedPattern:"rehearsed_short_pass_support",
      supportPassProbability:rounded(firstGate),conditionalThirdManProbability:rounded(nextGate),
      firstPresserId:first.playerId,centralCoverId:cover.playerId,dedicatedCover:dedicated,
      coveringPlayers:centre.map(p=>p.playerId),
      supportingPlayers:[first,...centre].map(({playerId,position,roleId,matchScore})=>({playerId,position,roleId,matchScore})),
      eventCount:1,randomDraws:1}};
}

// Schou-era offensive fullbacks: a sourced general principle, not an observed
// flank, exact combination, opponent XI or measured historical probability.
// Overlap: the wide gate remains independent of the box responsibility.
function resolveOverlapMarking(session,backs,screen,wide,finish){
  const system=session.markingSystem;
  if(session.causalOverlapMarkingVersion!==1||
    !["zonal","man_oriented","hybrid"].includes(system)||
    backs.length!==2||screen.length!==1||wide.length<2||
    screen[0].position!=="DM"||screen[0].roleId!=="balancing_six"||
    new Set([...backs,...screen,...wide].map(p=>p.playerId)).size!==3+wide.length||
    [...backs,...screen,...wide].some(p=>p.matchScore<55))return null;
  const mean=ps=>ps.reduce((sum,p)=>sum+p.matchScore,0)/ps.length;
  const clamp=v=>Math.max(.12,Math.min(.82,v));
  const box=[...backs,...screen];
  // Same underlying fit; a bounded cost for uneven responsibility units.
  // Shared zones provisionally halve individual mismatch cost. Tracking prices
  // the weaker of the two distinct runner/space-cover units instead.
  const zoneCost=Math.min(.06,Math.max(0,mean(box)-Math.min(...box.map(p=>p.matchScore)))*.0015);
  const markerIds=backs.filter(p=>Array.isArray(p.sourcedDefensiveReactionSkills)&&p.sourcedDefensiveReactionSkills.includes("marking")).map(p=>p.playerId);
  const manCost=Math.min(.06,Math.max(0,mean(box)-Math.min(mean(backs),mean(screen)))*.003);
  const zonal={choice:"box_zones",probability:clamp(finish+zoneCost),coverIds:box.map(p=>p.playerId)};
  const man=markerIds.length===2?{choice:"box_runner_tracking",probability:clamp(finish+manCost),markerIds,coverIds:screen.map(p=>p.playerId)}:null;
  if(system==="man_oriented"&&!man)return null;
  const selected=system==="zonal"?zonal:system==="man_oriented"?man:
    man&&man.probability<zonal.probability?man:zonal;
  return {system,choice:selected.choice,probability:selected.probability,baseline:finish,
    alternatives:{zonal,man_oriented:man},sourceBackedMarkerIds:markerIds,
    wideSupportIds:wide.map(p=>p.playerId),basis:"authored_box_responsibility_not_observed"};
}

export function resolveOpponentFullbackOverlap(session,{rng=Math.random}={}){
  if(session?.causalOpponentFullbackOverlapVersion!==1||
      session.opponent?.tacticalBehaviour?.attackingRunPattern!=="rehearsed_fullback_overlap"||
      !verifiedMatchLineup(session.lineupSnapshot))return null;
  const planId=session.activePlanSnapshot?.id||session.tacticSnapshot?.id||session.selectedTacticId;
  if(!planId)return null;
  const {balanceScore,restDefenseScore}=session.teamFitSnapshot?.tacticalProfile||{};
  if(![balanceScore,restDefenseScore].every(v=>finite(v)&&v>=0&&v<=100))return null;
  const best=(positions,count=1)=>session.lineupSnapshot.filter(p=>positions.includes(p.position))
    .sort((a,b)=>b.matchScore-a.matchScore||a.playerId.localeCompare(b.playerId)).slice(0,count);
  const left=best(["LB","LWB"]),right=best(["RB","RWB"]);
  const leftSupport=best(["LW","LM"]),rightSupport=best(["RW","RM"]);
  const backs=best(["CB"],2),screen=best(["DM","CM"]);
  if(!left.length||!right.length||!leftSupport.length||!rightSupport.length||backs.length!==2||!screen.length)return null;
  const clamp=v=>Math.max(0.12,Math.min(0.82,v));
  const rounded=v=>Math.round(v*1000)/1000;
  const cover=(back,support)=>0.6*back.matchScore+0.4*support.matchScore;
  const leftCover=cover(left[0],leftSupport[0]),rightCover=cover(right[0],rightSupport[0]);
  // Weakest side is a game-model vulnerability, not observed scouting or an
  // inferred historical flank. Equal sides remain anonymous.
  const flank=leftCover+2<rightCover?"left":rightCover+2<leftCover?"right":null;
  const wideCover=flank==="left"?leftCover:flank==="right"?rightCover:(leftCover+rightCover)/2;
  const wide=flank==="left"?[...left,...leftSupport]:flank==="right"?[...right,...rightSupport]:[...left,...leftSupport,...right,...rightSupport];
  const box=[...backs,...screen];
  const boxFit=box.reduce((sum,p)=>sum+p.matchScore,0)/box.length;
  const overlap=clamp(0.58-(wideCover-65)*0.006-(balanceScore-65)*0.002);
  const baseFinish=clamp(0.51-(boxFit-65)*0.004-(restDefenseScore-65)*0.004);
  const marking=resolveOverlapMarking(session,backs,screen,wide,baseFinish);
  const finish=marking?.probability??baseFinish;
  const draw=rng();if(!finite(draw))return null;
  const rawRoll=Math.max(0,Math.min(0.999999999,draw));
  const shortUnits=session.causalOpponentShortCombinationVersion===1&&
    session.opponent.tacticalBehaviour.shortCombinationPattern==="rehearsed_short_pass_support"
    ?vikingShortCombinationUnits(session.lineupSnapshot,backs,balanceScore,restDefenseScore):null;
  // Only when both alternatives have verified defending units. One draw
  // chooses the route and its outcome; 40% is a gameplay assumption.
  const preference=session.causalOpponentAttackAdaptationVersion===1?session.opponentAttackRoutePreference:null;
  const shortWeight=shortUnits?(preference==="short_combination"?0.7:preference==="fullback_overlap"?0.15:0.4):0;
  if(shortUnits&&rawRoll<shortWeight)return resolveVikingShortCombination(planId,shortUnits,rawRoll/shortWeight,shortWeight);
  const roll=(rawRoll-shortWeight)/(1-shortWeight);
  const available=roll<overlap,success=available&&roll<overlap*finish;
  const status=success?"overlap_breakthrough":available?"box_contained":"overlap_contained";
  const actions=["Kantspilleren binder første forsvarer","Backen forsøker å overlappe på utsiden",
    "Overlappingen søker et innleggsvindu","Stopperne og sentral sikring konkurrerer om avslutningsrommet"];
  return {version:6,situation:"opponent_fullback_overlap",planId,route:"rehearsed_fullback_overlap",
    status,side:success?"against":null,probability:rounded(overlap*finish),
    xgDeltaFor:0,xgDeltaAgainst:success?0.07:available?-0.02:-0.03,
    cause:(marking&&available?(marking.choice==="box_runner_tracking"?"Stopperne følger boksløp med sekseren i romsikring. ":"Stopperne og sekseren deler boksens soner. "):"")+(success?"Kant og overlappende back skaper innleggsrom, og motstanderen finner et avslutningsvindu.":
      available?"Overlappingen kommer frem, men stopperne og sentral sikring kontrollerer boksen.":
      "Kantstøtten og backen fordeler dekningen og stanser overlappingen."),
    steps:actions.map((action,i)=>({action,order:i+1,result:i===0||success||(available&&i<3)?"simulated_available":
      !available&&i>1?"not_reached":"countered"})),
    counterplay:{status:success?"not_triggered":"simulated_counter",
      counter:"Fordel kantdekning og behold sentral sikring",
      nextManagerResponse:"La kantstøtten følge overlappende back, og behold stoppere og sentral sikring i boksen.",
      automaticallyExecuted:false},
    evidence:{basis:"sourced_overlap_principle_generic_game_hypothesis_not_observed",opponentPattern:"rehearsed_fullback_overlap",
      opponentPlayerId:null,targetFlank:flank,flankSelectionBasis:"simulated_weakest_verified_wide_unit",
      leftCover:rounded(leftCover),rightCover:rounded(rightCover),overlapProbability:rounded(overlap),
      conditionalBoxProbability:rounded(finish),...(marking?{overlapMarking:marking}:{}),wideSupport:wide.map(p=>p.playerId),boxSupport:box.map(p=>p.playerId),
      supportingPlayers:[...wide,...box].map(({playerId,position,roleId,matchScore})=>({playerId,position,roleId,matchScore})),
      ...(shortUnits?{shortCombinationWeight:shortWeight,selectedPattern:"rehearsed_fullback_overlap"}:{}),
      eventCount:1,randomDraws:1}};
}
export function annotateOpponentFullbackOverlapChances(chances,phase){
  if(!Array.isArray(chances)||phase?.situation!=="opponent_fullback_overlap"||phase.side!=="against")return chances;
  const i=chances.findIndex(c=>c.side==="against");if(i<0)return chances;
  return annotateOpponentRunChances(chances,phase).map((c,index)=>index===i?
    {...c,tacticalMoment:{...c.tacticalMoment,kind:"opponent_fullback_overlap",label:"Offensiv backoverlapping",
      basis:"simulated_fullback_overlap",keyAction:phase.steps[1].action}}:c);
}

export function annotateOpponentShortCombinationChances(chances,phase){
  if(!Array.isArray(chances)||phase?.situation!=="opponent_short_combination"||phase.side!=="against")return chances;
  const i=chances.findIndex(c=>c.side==="against");if(i<0)return chances;
  return annotateOpponentRunChances(chances,phase).map((c,index)=>index===i?
    {...c,tacticalMoment:{...c.tacticalMoment,kind:"opponent_short_combination",label:"Kortpasningskombinasjon",
      basis:"simulated_rehearsed_short_pass",keyAction:phase.steps[2].action}}:c);
}

// Stabæk 2008: simultaneous room threats. The conditional sequence is a
// gameplay interpretation of documented roles, not a historical fixed move.
// One draw, no named opponent XI or extra shot. Distinct defending players
// contest creation, depth and the late arrival.
// Keep the creative opening and pass-release gates unchanged. Marking only
// trades depth protection against the separate late runner's room.
function resolveThreeSpaceMarking(session,backs,first,cover,wideUnit,baseDepth,baseLate,displacement,dribbleEnabled){
  const system=session.markingSystem;
  if(session.causalThreeSpaceMarkingVersion!==1||
    !["zonal","man_oriented","hybrid"].includes(system)||
    backs.length!==2||wideUnit.length!==4||
    !["balancing_six","holding_midfielder"].includes(cover.roleId)||
    new Set([...backs,first,cover,...wideUnit].map(p=>p.playerId)).size!==8||
    [...backs,first,cover,...wideUnit].some(p=>p.matchScore<55))return null;
  const clamp=v=>Math.max(.12,Math.min(.82,v));
  const markers=backs.filter(p=>Array.isArray(p.sourcedDefensiveReactionSkills)&&p.sourcedDefensiveReactionSkills.includes("marking"));
  const weakest=Math.min(...backs.map(p=>p.matchScore));
  const make=(choice,depth,late)=>{
    const displacedLate=dribbleEnabled?clamp(late+.12):late;
    return {choice,depth,late,displacedLate,risk:depth+(1-depth)*((1-displacement)*late+displacement*displacedLate)};
  };
  // Provisional policy: tracking reduces the first run's modeled window,
  // but a separate midfielder must then contain the late arrival.
  const zonal=make("hold_depth_and_late_zone",baseDepth,baseLate);
  const man=markers.length===2?make("track_depth_runner_screen_late",
    clamp(baseDepth-Math.min(.06,.02+Math.max(0,weakest-65)*.0015)),
    clamp(baseLate+Math.min(.06,.012+Math.max(0,80-cover.matchScore)*.002))):null;
  if(system==="man_oriented"&&!man)return null;
  const selected=system==="zonal"?zonal:system==="man_oriented"?man:
    man&&man.risk<zonal.risk?man:zonal;
  return {system,...selected,alternatives:{zonal,man_oriented:man},
    sourceBackedMarkerIds:markers.map(p=>p.playerId),lateCoverId:cover.playerId,
    opponentPlayerId:null,basis:"authored_depth_late_run_tradeoff_not_tracking"};
}

export function resolveOpponentThreeSpaceCombination(session,{rng=Math.random}={}){
  if(session?.causalOpponentThreeSpaceVersion!==1||
      session.opponent?.tacticalBehaviour?.attackingRunPattern!=="three_space_combination"||
      !verifiedMatchLineup(session.lineupSnapshot))return null;
  const plan=session.activePlanSnapshot||session.tacticSnapshot;
  const line=plan?.defensiveLine;
  if(!plan?.id||!Object.prototype.hasOwnProperty.call(BREAKTHROUGH_LINE_EXPOSURE,line))return null;
  const {balanceScore,restDefenseScore}=session.teamFitSnapshot?.tacticalProfile||{};
  if(![balanceScore,restDefenseScore].every(v=>finite(v)&&v>=0&&v<=100))return null;
  const best=(positions,count=1)=>session.lineupSnapshot.filter(p=>positions.includes(p.position))
    .sort((a,b)=>b.matchScore-a.matchScore||a.playerId.localeCompare(b.playerId)).slice(0,count);
  const left=best(["LB","LWB"]),right=best(["RB","RWB"]),lw=best(["LW","LM"]),rw=best(["RW","RM"]),backs=best(["CB"],2);
  const mids=best(["DM","CM"],2);
  if(!left.length||!right.length||!lw.length||!rw.length||backs.length!==2||mids.length!==2)return null;
  const first=mids.slice().sort((a,b)=>Number(b.roleId==="pressing_midfielder")-Number(a.roleId==="pressing_midfielder")||b.matchScore-a.matchScore||a.playerId.localeCompare(b.playerId))[0];
  const cover=mids.find(p=>p.playerId!==first.playerId);
  const dedicated=["balancing_six","holding_midfielder"].includes(cover.roleId);
  const avg=ps=>ps.reduce((sum,p)=>sum+p.matchScore,0)/ps.length;
  const clamp=v=>Math.max(0.12,Math.min(0.82,v));
  const round=v=>Math.round(v*1000)/1000;
  const leftFit=avg([...left,...lw]),rightFit=avg([...right,...rw]);
  const sideFit=Math.min(leftFit,rightFit);
  const sideGate=clamp(0.58-(sideFit-65)*0.005-(balanceScore-65)*0.002);
  const middleGate=clamp(0.58-(first.matchScore-65)*0.005-(balanceScore-65)*0.002);
  const sourceSpace=sideGate>middleGate+0.01?"wide":middleGate>sideGate+0.01?"between_lines":null;
  const flank=sourceSpace==="wide"?(leftFit+2<rightFit?"left":rightFit+2<leftFit?"right":null):null;
  // The strongest available opening is the gate, never the sum of two
  // threats. A tied evaluation does not fabricate a specific opening.
  const create=Math.max(sideGate,middleGate);
  const baseDepth=clamp(0.52-(avg(backs)-65)*0.005+BREAKTHROUGH_LINE_EXPOSURE[line]-(restDefenseScore-65)*0.002);
  const baseLate=clamp(0.48-(cover.matchScore-65)*0.006-(restDefenseScore-65)*0.004-(dedicated?0.07:0));
  const draw=rng();if(!finite(draw))return null;
  const roll=Math.max(0,Math.min(0.999999999,draw));
  const opened=roll<create;
  // Within the existing wide-opening interval, a second partition models
  // central cover being drawn out by a dribble. No extra draw, shot or
  // assumed opposing player. A dedicated screen resists leaving its zone.
  const dribbleEnabled=session.causalOpponentDribbleDisplacementVersion===1&&
    session.opponent.tacticalBehaviour.wideCreationPattern==="dribble_draw_cover"&&
    sourceSpace==="wide"&&flank!==null;
  const displacement=dribbleEnabled?clamp(0.50-(cover.matchScore-65)*0.005-
    (balanceScore-65)*0.003-(dedicated?0.15:0)):0;
  const pulled=dribbleEnabled&&opened&&roll<create*displacement;
  const marking=resolveThreeSpaceMarking(session,backs,first,cover,[...left,...right,...lw,...rw],baseDepth,baseLate,displacement,dribbleEnabled);
  const depth=marking?.depth??baseDepth,late=marking?.late??baseLate;
  const displacedLate=marking?.displacedLate??(dribbleEnabled?clamp(late+0.12):late);
  // Rescale only after the first gate. Conditional depth is unchanged;
  // only the late-run window expands if central cover leaves its zone.
  const localRoll=opened?(pulled?roll/(create*displacement):
    (roll/create-displacement)/(1-displacement)):0;
  const activeLate=pulled?displacedLate:late;
  // A central support striker may receive but still be denied the next
  // pass by renewed pressure. If the pass is intercepted, no downstream
  // run is credited. Keep wide displacement and central release exclusive.
  const pairingEnabled=session.causalOpponentSupportStrikerVersion===1&&
    session.opponent.tacticalBehaviour.centralCreationPattern==="support_striker_through_ball"&&
    sourceSpace==="between_lines";
  const release=pairingEnabled?clamp(0.68-(first.matchScore-65)*0.004-
    (balanceScore-65)*0.002-(first.roleId==="pressing_midfielder"?0.06:0)):1;
  const released=opened&&localRoll<release;
  const runRoll=released?localRoll/release:0;
  const depthWon=released&&runRoll<depth;
  const lateWon=released&&!depthWon&&runRoll<depth+(1-depth)*activeLate;
  const success=depthWon||lateWon;
  const totalProbability=create*release*(depth+(1-depth)*((1-displacement)*late+displacement*displacedLate));
  const status=depthWon?"depth_breakthrough":lateWon?"late_runner_breakthrough":
    released?"both_runs_contained":opened?"through_ball_contained":"creation_contained";
  const actions=["Kreative motspillere søker siderom og mellomrom",pairingEnabled?
    "Støttespissen søker mottak i mellomrommet":dribbleEnabled?
    (pulled?"Driblingen trekker den sentrale sikringen mot kanten":"Dribleren utfordrer kanten mens sentral sikring holder sonen"):"Første mottak forsøker å åpne pasningsvinduet",
    ...(pairingEnabled?["Støttespissen forsøker gjennomspillet under fornyet press"]:[]),
    "Spissen søker et timet gjennombrudd bak stopperne","Et separat midtbaneløp utfordrer sikringen hvis første pasning avverges"];
  const results=["simulated_available",opened?"simulated_available":"countered",
    ...(pairingEnabled?[!opened?"not_reached":released?"simulated_available":"countered"]:[]),
    !released?"not_reached":depthWon?"simulated_available":"countered",
    !released||depthWon?"not_reached":lateWon?"simulated_available":"countered"];
  return {version:6,situation:"opponent_three_space_combination",planId:plan.id,route:"three_space_combination",status,
    side:success?"against":null,probability:round(totalProbability),xgDeltaFor:0,
    xgDeltaAgainst:depthWon?0.07:lateWon?0.05:released?-0.02:-0.03,
    cause:(marking?(marking.choice==="track_depth_runner_screen_late"?"Stopperne følger bakromsløpet; sekseren sikrer det sene løpet. ":"Stopperne holder dybden og sekseren beskytter mellomrommet. "):"")+(depthWon?(pairingEnabled?"Støttespissen finner gjennomspillet til spissmakkerens timede bakromsløp.":"Kreativ mottaker åpner et pasningsvindu og et timet løp truer bakrommet."):
      lateWon?(pulled?"Driblingen trekker sikringen ut, og et sent midtbaneløp utnytter rommet som åpnes.":"Stopperne stenger første bakromsløp, men et sent midtbaneløp utnytter rommet foran dem."):
      released?"Stopperne stenger bakrommet og en separat midtbanespiller følger det sene løpet.":
      opened?"Støttespissen mottar ballen, men fornyet press avverger gjennomspillet.":
      "Kant- og sentraldekningen stenger det første kreative mottaket."),
    steps:actions.map((action,i)=>({action,order:i+1,result:results[i]})),
    counterplay:{status:success?"not_triggered":"simulated_counter",
      counter:"Behold tre adskilte sikringsoppgaver",
      nextManagerResponse:"Press mottakeren uten å trekke stopperne ut, og behold en egen midtbanespiller til det sene løpet.",
      automaticallyExecuted:false},
    evidence:{basis:"sourced_simultaneous_space_threats_generic_game_hypothesis_not_observed",
      opponentPattern:"three_space_combination",opponentPlayerId:null,sourceSpace,targetFlank:flank,
      sideOpeningProbability:round(sideGate),betweenLinesOpeningProbability:round(middleGate),creationProbability:round(create),
      conditionalDepthProbability:round(depth),conditionalLateRunnerProbability:round(late),
      ...(marking?{threeSpaceMarking:marking}:{}),
      ...(dribbleEnabled?{wideCreationPattern:"dribble_draw_cover",conditionalDisplacementProbability:round(displacement),
        conditionalLateRunnerIfDisplaced:round(displacedLate),centralCoverDisplaced:pulled,
        displacedCoverId:pulled?cover.playerId:null}:{}),
      ...(pairingEnabled?{centralCreationPattern:"support_striker_through_ball",conditionalReleaseProbability:round(release),
        supportStrikerReceived:opened,throughBallReleased:released,renewedPresserId:first.playerId}:{}),
      firstPresserId:first.playerId,lateRunnerCoverId:cover.playerId,dedicatedCover:dedicated,depthCover:backs.map(p=>p.playerId),
      supportingPlayers:[...left,...right,...lw,...rw,first,cover,...backs].map(({playerId,position,roleId,matchScore})=>({playerId,position,roleId,matchScore})),
      eventCount:1,randomDraws:1}};
}
export function annotateOpponentThreeSpaceChances(chances,phase){
  if(!Array.isArray(chances)||phase?.situation!=="opponent_three_space_combination"||phase.side!=="against")return chances;
  const i=chances.findIndex(c=>c.side==="against");if(i<0)return chances;
  return annotateOpponentRunChances(chances,phase).map((c,index)=>index===i?
    {...c,tacticalMoment:{...c.tacticalMoment,kind:"opponent_three_space_combination",label:"Gjennombrudd i tre rom",
      basis:"simulated_three_space_combination",keyAction:phase.steps[phase.status==="late_runner_breakthrough"?phase.steps.length-1:phase.steps.length-2].action}}:c);
}

// Høgmo 2011: selective transition after a modeled regain opportunity.
// A strong rest defence discourages a forced forward pass. No extra
// possession event, extra RNG or inferred opposing players.
export function resolveOpponentSelectiveTransition(session,{rng=Math.random}={}){
  if(session?.causalOpponentSelectiveTransitionVersion!==1||
      session.opponent?.tacticalBehaviour?.transitionPattern!=="selective_break_or_retain"||
      !verifiedMatchLineup(session.lineupSnapshot))return null;
  const plan=session.activePlanSnapshot||session.tacticSnapshot;
  const line=plan?.defensiveLine;
  if(!plan?.id||!Object.prototype.hasOwnProperty.call(BREAKTHROUGH_LINE_EXPOSURE,line))return null;
  const {buildUpScore,balanceScore,restDefenseScore}=session.teamFitSnapshot?.tacticalProfile||{};
  if(![buildUpScore,balanceScore,restDefenseScore].every(v=>finite(v)&&v>=0&&v<=100))return null;
  const best=(positions,count=1)=>session.lineupSnapshot.filter(p=>positions.includes(p.position))
    .sort((a,b)=>b.matchScore-a.matchScore||a.playerId.localeCompare(b.playerId)).slice(0,count);
  const backs=best(["CB"],2),mids=best(["DM","CM"],2);
  if(backs.length!==2||mids.length!==2)return null;
  const avg=ps=>ps.reduce((sum,p)=>sum+p.matchScore,0)/ps.length;
  const clamp=v=>Math.max(0.12,Math.min(0.82,v));
  const round=v=>Math.round(v*1000)/1000;
  const dedicated=mids.some(p=>["balancing_six","holding_midfielder"].includes(p.roleId));
  const regain=clamp(0.48-(buildUpScore-65)*0.005-(balanceScore-65)*0.003);
  const window=clamp(0.52+BREAKTHROUGH_LINE_EXPOSURE[line]-(restDefenseScore-65)*0.005-
    (avg([...backs,...mids])-65)*0.004-(dedicated?0.06:0));
  const attempt=window>=0.45;
  const draw=rng();if(!finite(draw))return null;
  const roll=Math.max(0,Math.min(0.999999999,draw)),won=roll<regain;
  const through=won&&attempt&&roll<regain*window;
  const status=!won?"possession_protected":!attempt?"retained":through?"breakthrough":"transition_contained";
  const actions=["Tromsø søker en gjenvinningsmulighet mot vårt oppspill",
    "Ved gjenvinning vurderer motstanderen rommet bak ballen",
    !attempt?"Gjennombruddsvinduet er lite; behold ballen og balansen":"Motstanderen forsøker en tidlig fremoverpasning",
    "Vårt restforsvar kontrollerer eller mister gjennombruddsrommet"];
  const results=["simulated_available",won?"simulated_available":"countered",
    !won?"not_reached":!attempt?"retained":through?"simulated_available":"countered",
    !won||!attempt?"not_reached":through?"simulated_available":"countered"];
  return {version:6,situation:"opponent_selective_transition",planId:plan.id,route:"selective_break_or_retain",status,
    side:through?"against":null,probability:round(attempt?regain*window:0),
    xgDeltaFor:0,xgDeltaAgainst:through?0.07:status==="transition_contained"?-0.02:0,
    cause:!won?"Vår oppbygging og balanse hindrer gjenvinning.":!attempt?
      "Tromsø vinner ballen, men velger kontroll fremfor et tvunget gjennombrudd.":
      through?"Et åpent gjennombruddsvindu etter gjenvinning utnyttes raskt.":
      "Tromsø forsøker gjennombrudd, men vårt restforsvar stanser det.",
    steps:actions.map((action,i)=>({action,order:i+1,result:results[i]})),
    counterplay:{status:through?"not_triggered":"simulated_counter",counter:"Beskytt oppspill og restforsvar",
      nextManagerResponse:"Behold støtte rundt ballfører, to stoppere og en skjermende midtbanespiller.",automaticallyExecuted:false},
    evidence:{basis:"sourced_selective_transition_generic_game_hypothesis_not_observed",
      opponentPattern:"selective_break_or_retain",opponentPlayerId:null,targetFlank:null,
      regainProbability:round(regain),conditionalBreakthroughProbability:round(window),attemptThreshold:0.45,
      regainSimulated:won,routeDecision:won?(attempt?"breakthrough":"retain"):null,
      dedicatedCover:dedicated,restCover:[...backs,...mids].map(p=>p.playerId),
      supportingPlayers:[...backs,...mids].map(({playerId,position,roleId,matchScore})=>({playerId,position,roleId,matchScore})),
      eventCount:1,randomDraws:1}};
}
export function annotateOpponentSelectiveTransitionChances(chances,phase){
  if(!Array.isArray(chances)||phase?.situation!=="opponent_selective_transition"||phase.side!=="against")return chances;
  return annotateOpponentRunChances(chances,phase).map((c,i)=>i===chances.findIndex(x=>x.side==="against")?
    {...c,tacticalMoment:{...c.tacticalMoment,kind:"opponent_selective_transition",label:"Gjennombrudd etter gjenvinning",
      basis:"simulated_selective_transition",keyAction:phase.steps[2].action}}:c);
}

// Helstrup 2023: high wingbacks pin the outside defenders while a false
// nine and other receivers occupy between-lines space. One simulated
// attack, not observed tracking, opponent players or a measured sequence.
// False nine: following into midfield can close the receiving space but
// exposes depth. Compare the same entry/depth gates, not extra events.
function resolveWingbackPinMarking(session,backs,mids,wideUnit,central,wide,depth){
  const system=session.markingSystem;
  if(session.causalWingbackPinMarkingVersion!==1||
    !["zonal","man_oriented","hybrid"].includes(system)||
    backs.length!==2||mids.length!==2||wideUnit.length!==4||
    !mids.some(p=>p.position==="DM"&&["balancing_six","holding_midfielder"].includes(p.roleId))||
    new Set([...backs,...mids,...wideUnit].map(p=>p.playerId)).size!==8||
    [...backs,...mids,...wideUnit].some(p=>p.matchScore<55))return null;
  const clamp=v=>Math.max(.12,Math.min(.82,v));
  const markers=backs.filter(p=>Array.isArray(p.sourcedDefensiveReactionSkills)&&p.sourcedDefensiveReactionSkills.includes("marking"));
  // Explicit provisional trade-off, not observed spatial data. With two
  // documented markers either CB may take responsibility; the weakest
  // remaining CB fit bounds the exposure. No target identity is inferred.
  const weakest=Math.min(...backs.map(p=>p.matchScore));
  const make=(choice,c,d)=>({choice,central:c,depth:d,entry:Math.max(c,wide),risk:Math.max(c,wide)*d});
  const zonal=make("screen_and_hold_depth",central,depth);
  const man=markers.length===2?make("follow_receiver_cover_depth",
    clamp(central-Math.min(.06,.03+Math.max(0,weakest-65)*.001)),
    clamp(depth+Math.min(.06,.012+Math.max(0,75-weakest)*.002))):null;
  if(system==="man_oriented"&&!man)return null;
  const selected=system==="zonal"?zonal:system==="man_oriented"?man:
    man&&man.risk<zonal.risk?man:zonal;
  return {system,...selected,alternatives:{zonal,man_oriented:man},
    sourceBackedMarkerIds:markers.map(p=>p.playerId),screenIds:mids.map(p=>p.playerId),
    opponentPlayerId:null,basis:"authored_receiving_space_depth_tradeoff_not_tracking"};
}

export function resolveOpponentWingbackPin(session,{rng=Math.random}={}){
  if(session?.causalOpponentWingbackPinVersion!==1||
    session.opponent?.tacticalBehaviour?.attackingRunPattern!=="wingback_pin_false_nine"||
    !verifiedMatchLineup(session.lineupSnapshot))return null;
  const plan=session.activePlanSnapshot||session.tacticSnapshot;
  const line=plan?.defensiveLine;
  if(!plan?.id||!Object.prototype.hasOwnProperty.call(BREAKTHROUGH_LINE_EXPOSURE,line))return null;
  const {balanceScore,restDefenseScore}=session.teamFitSnapshot?.tacticalProfile||{};
  if(![balanceScore,restDefenseScore].every(v=>finite(v)&&v>=0&&v<=100))return null;
  const best=(positions,count=1)=>session.lineupSnapshot.filter(p=>positions.includes(p.position))
    .sort((a,b)=>b.matchScore-a.matchScore||a.playerId.localeCompare(b.playerId)).slice(0,count);
  const left=best(["LB","LWB"]),right=best(["RB","RWB"]),lw=best(["LW","LM"]),rw=best(["RW","RM"]);
  const mids=best(["DM","CM"],2),backs=best(["CB"],2);
  if(!left.length||!right.length||!lw.length||!rw.length||mids.length!==2||backs.length!==2)return null;
  const avg=ps=>ps.reduce((n,p)=>n+p.matchScore,0)/ps.length;
  const clamp=v=>Math.max(0.12,Math.min(0.82,v));
  const round=v=>Math.round(v*1000)/1000;
  // Separate wide support from screening and depth. Weak wide support
  // increases the modeled burden on the central screen, not a free bonus
  // for each wingback or a fabricated defender relocation.
  const leftFit=avg([...left,...lw]),rightFit=avg([...right,...rw]);
  const wideFit=Math.min(leftFit,rightFit);
  const pinPressure=clamp(0.55-(wideFit-65)*0.005-(balanceScore-65)*0.002);
  const dedicated=mids.some(p=>["balancing_six","holding_midfielder"].includes(p.roleId));
  const centralBase=clamp(0.54-(avg(mids)-65)*0.005-(balanceScore-65)*0.003-(dedicated?0.06:0));
  const baseCentral=clamp(centralBase+Math.max(0,pinPressure-0.40)*0.30);
  const wide=clamp(0.52-(wideFit-65)*0.005-(balanceScore-65)*0.002);
  const baseDepth=clamp(0.51-(avg(backs)-65)*0.005-(restDefenseScore-65)*0.003+
    BREAKTHROUGH_LINE_EXPOSURE[line]);
  const marking=resolveWingbackPinMarking(session,backs,mids,[...left,...right,...lw,...rw],baseCentral,wide,baseDepth);
  const central=marking?.central??baseCentral,depth=marking?.depth??baseDepth;
  const route=central>wide+0.02?"between_lines":wide>central+0.02?"wide":null;
  const flank=route==="wide"?(leftFit+2<rightFit?"left":rightFit+2<leftFit?"right":null):null;
  const entry=Math.max(central,wide);
  const draw=rng();if(!finite(draw))return null;
  const roll=Math.max(0,Math.min(0.999999999,draw));
  const entered=roll<entry,success=entered&&roll<entry*depth;
  const status=success?"breakthrough":entered?"depth_contained":"entry_contained";
  const actions=["Høye vingbacker binder breddeforsvaret",
    route==="between_lines"?"En møtende spiss søker mottak mellom leddene":
      route==="wide"?"Motstanderen søker progresjon via vingbacken":"Motstanderen søker et tilgjengelig mottak sentralt eller bredt",
    "En medspiller truer rommet bak forsvarsleddet fra en lavere posisjon",
    "Stopperne forsøker å holde dybden og avverge gjennomspillet"];
  const results=["simulated_available",entered?"simulated_available":"countered",
    !entered?"not_reached":"simulated_available",!entered?"not_reached":success?"simulated_available":"countered"];
  return {version:6,situation:"opponent_wingback_pin",planId:plan.id,route:"wingback_pin_false_nine",status,
    side:success?"against":null,probability:round(entry*depth),xgDeltaFor:0,xgDeltaAgainst:success?0.07:entered?-0.02:-0.03,
    cause:(marking?(marking.choice==="follow_receiver_cover_depth"?"Løperansvar kan stenge mottaket, men krever ekstra dybdesikring. ":"Midtbanen skjermer mellomrommet mens stopperne holder dybden. "):"")+(success?"Bredde og bevegelser mellom leddene åpner et mottak; neste løp truer bakrommet.":
      entered?"Motstanderen finner mottaket, men stopperne bevarer dybden og avverger gjennomspillet.":
      "Kantstøtte og sentral skjerming nekter motstanderen et fremoverrettet mottak."),
    steps:actions.map((action,i)=>({action,order:i+1,result:results[i]})),
    counterplay:{status:success?"not_triggered":"simulated_counter",counter:"Fordel bredde, mellomrom og dybde",
      nextManagerResponse:"La kantstøtten hjelpe backen, skjerm møtende spiss med midtbanen og behold stoppernes dybde.",automaticallyExecuted:false},
    evidence:{basis:"sourced_wingback_pin_generic_game_hypothesis_not_observed",opponentPattern:"wingback_pin_false_nine",
      opponentPlayerId:null,sourceSpace:route,targetFlank:flank,pinPressure:round(pinPressure),
      centralEntryWithoutPin:round(centralBase),centralEntryProbability:round(central),wideEntryProbability:round(wide),
      entryProbability:round(entry),conditionalDepthProbability:round(depth),dedicatedCover:dedicated,
      ...(marking?{wingbackPinMarking:marking}:{}),
      wideCover:[...left,...right,...lw,...rw].map(p=>p.playerId),centralCover:mids.map(p=>p.playerId),
      depthCover:backs.map(p=>p.playerId),supportingPlayers:[...left,...right,...lw,...rw,...mids,...backs]
        .map(({playerId,position,roleId,matchScore})=>({playerId,position,roleId,matchScore})),eventCount:1,randomDraws:1}};
}
export function annotateOpponentWingbackPinChances(chances,phase){
  if(!Array.isArray(chances)||phase?.situation!=="opponent_wingback_pin"||phase.side!=="against")return chances;
  const at=chances.findIndex(c=>c.side==="against");
  return annotateOpponentRunChances(chances,phase).map((c,i)=>i===at?
    {...c,tacticalMoment:{...c.tacticalMoment,kind:"opponent_wingback_pin",label:"Vingbackbredde og mellomrom",
      basis:"simulated_wingback_pin",keyAction:phase.steps[2].action}}:c);
}
