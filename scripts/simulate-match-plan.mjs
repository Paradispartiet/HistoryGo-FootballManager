// Simulering: kampplaner som strategi, og bytte av plan midt i kampen.
//
// Kampplanen var én av fem, valgt før avspark og låst der. Nå er den 18 planer
// i seks familier, og den kan byttes underveis — med en pris. Denne vakta
// kjører den rene motoren og sjekker at prisen faktisk finnes, at den avhenger
// av hvor stort spranget er og hvor godt treneren forstår systemet, og at
// byttet ender opp i kampresultatet. Exit 1 ved brudd.

import assert from "node:assert/strict";
import { getTransitionReading, getRecoveryReading } from "../src/football-book-transitions-v2.js";
import { getOpponentResponseReading, getPressCounterReading, getScorelineReading, getCapacityReading, getLocalNumbersReading, MATCH_MANAGEMENT_V2_CHAPTERS } from "../src/football-book-match-management-v2.js";
import { TACTICAL_SEQUENCES, evaluateTacticalSequences } from "../src/football-tactical-sequences.js";
import { LIVE_EXCHANGE_RULES, behaviourForOpponentAdjustment } from "../src/football-live-tactical-exchange.js";
import { resolveTacticalPossession, summarizeTacticalPossessions } from "../src/football-matchday-tactical-possession.js";
import { getSecondBallReading } from "../src/football-book-second-ball-reading.js";
import { deriveTacticalChanceMoment, annotatePeriodTacticalChances } from "../src/football-tactical-match-moments.js";
import { readFileSync } from "node:fs";
import { getRestDefenceReading } from "../src/football-book-rest-defence-reading.js";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  GAME_STATES,
  MATCH_PLAN_VERSION,
  applyOpponentAdjustment,
  deriveOpponentAdjustment,
  scorePlanNow,
  calculateSwitchCost,
  createPlanChange,
  evaluatePlanForGameState,
  evaluatePlanVsOpponent,
  normalizeMatchPlan,
  planDistance,
  rankPlansForSituation,
  readGameState
} from "../src/football-match-plan.js";
import {
  advanceMatchClock,
  logMatchMoment,
  applyMatchPlanChange,
  applyOpponentAdaptation,
  createMatchdaySession,
  projectMatchPlanTacticalProfile,
  finalizeMatchdaySession,
  resolveMatchdayDecision,
  getMatchdayGameState
} from "../src/football-matchday-engine.js";
import { getHistoricalOpponentProfile, getHistoricalOpponentProfileIds } from "../src/football-historical-opponent-profiles.js";
import { buildOpponentTacticalOpportunities, buildOpponentTacticalSequences, createOpponentAnalysisWorkspace } from "../src/football-opponent-analysis.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(readFileSync(join(root, "data/football_tactics.json"), "utf8"));
const plans = data.tactics;
const byId = new Map(plans.map((p) => [p.id, p]));

const checks = [];
function check(label, run) {
  run();
  checks.push(label);
  console.log(`  ok   ${label}`);
}

console.log("Kampplan v1 — strategi og bytte underveis\n");

// A live response is explicit state, not an inferred property of a historical
// club. These assertions separate first pressure from collective coverage.
check("levende motspill: tredjemann, kollektiv dekning og restforsvar", () => {
  const fixture = {
    id: "synthetic_training_opponent",
    strength: 70, defensiveStructure: 55, pressResistance: 45,
    styleTraits: {
      pressIntensity: 76, defensiveCompactness: 88, highLine: 95,
      possessionControl: 75, transitionThreat: 55, shortBuildUp: 70
    }
  };
  const lineup = {
    buildUpScore: 90, balanceScore: 90, depthScore: 90,
    widthScore: 90, restDefenseScore: 90, pressScore: 90
  };
  const before = JSON.stringify(fixture);
  const isolated = { ...fixture, tacticalBehaviour: {
    pressDirection: "outside_in", pressCoordination: "individual",
    passingLaneCover: "none", blockSpacing: "stretched", restDefense: "exposed"
  } };
  const individual = evaluateTacticalSequences("patient_build_up", isolated, lineup)[0];
  assert.equal(individual.status, "advantage",
    "hard first pressure without collective lane cover must leave a third player free");
  assert.equal(individual.edgeDelta, 1);
  assert.equal(individual.liveExchange.steps.length, 4);
  const collective = applyOpponentAdjustment({
    ...fixture, defensiveStructure: 88,
    styleTraits: { ...fixture.styleTraits, defensiveCompactness: 92 }
  }, {
    id: "push_up", traitShift: { pressIntensity: 18, highLine: 0, defensiveCompactness: -12 }
  });
  assert.equal(collective.tacticalBehaviour.passingLaneCover, "central");
  assert.equal(collective.tacticalBehaviour.pressCoordination, "collective");
  const blocked = evaluateTacticalSequences("patient_build_up", collective, lineup)[0];
  assert.equal(blocked.status, "countered");
  assert.equal(blocked.edgeDelta, 0);
  assert.equal(blocked.liveExchange.steps[2].result, "blocked");
  assert.ok(blocked.liveExchange.failureConsequence.includes("balltap"));
  assert.deepEqual(evaluateTacticalSequences("patient_build_up", collective, lineup),
    evaluateTacticalSequences("patient_build_up", collective, lineup),
    "same behaviour and lineup must produce the same decision");
  const missingSupport = evaluateTacticalSequences("patient_build_up", collective,
    { ...lineup, buildUpScore: 10 })[0];
  assert.equal(missingSupport.status, "unsupported",
    "a tactical change cannot generate missing passing skills");

  // Compactness by itself is not equivalent to simultaneous lane coverage.
  const central = evaluateTacticalSequences("central_possession_4231", isolated, lineup)[0];
  assert.equal(central.status, "advantage");
  const centralClosed = evaluateTacticalSequences("central_possession_4231", collective, lineup)[0];
  assert.equal(centralClosed.status, "countered");
  assert.equal(centralClosed.edgeDelta, 0);

  const raisedOpponent = applyOpponentAdjustment(fixture, {
    id: "push_up", traitShift: { pressIntensity: 18, highLine: 0, defensiveCompactness: -12 }
  });
  const raised = evaluateTacticalSequences("direct_counter_442", raisedOpponent, lineup)[0];
  assert.equal(raisedOpponent.tacticalBehaviour.restDefense, "exposed");
  assert.equal(raised.status, "advantage",
    "exposed rest defence permits a forward release when the XI supports it");
  const deep = applyOpponentAdjustment({ ...fixture, defensiveStructure: 88 }, {
    id: "sit_back", traitShift: { highLine: -15, pressIntensity: -16 }
  });
  assert.equal(deep.tacticalBehaviour.restDefense, "secured");
  const insufficient = applyOpponentAdjustment({ ...fixture, defensiveStructure: 67 }, {
    id: "push_up", traitShift: { pressIntensity: 18, highLine: 0 }
  });
  assert.equal(insufficient.tacticalBehaviour.pressCoordination, "unknown",
    "pushing up is not proof of coordinated pressing");
  assert.equal(insufficient.tacticalBehaviour.passingLaneCover, "unknown");
  assert.equal(evaluateTacticalSequences("patient_build_up", insufficient, lineup)[0].liveExchange,
    null, "unobserved cover must not become a fabricated movement outcome");
  const shielded = evaluateTacticalSequences("direct_counter_442", deep, lineup)[0];
  assert.equal(shielded.status, "countered",
    "a covered rest defence must break the direct release");
  assert.equal(shielded.liveExchange.steps[1].result, "blocked");

  // Live opponent reaction reaches the very same match engine matchup.
  const actualMatch = evaluatePlanVsOpponent(byId.get("patient_build_up"),
    collective, { tacticalProfile: lineup });
  assert.equal(actualMatch.sequences[0].status, blocked.status);
  assert.ok(actualMatch.notes.some((text) => text.includes("Dynamisk motspill")));
  const workspace = buildOpponentTacticalSequences({
    opponent: collective, tactic: byId.get("patient_build_up"),
    teamFit: { completeCount: 11, totalSlots: 11, metrics: lineup },
    tactics: plans
  })[0];
  assert.equal(workspace.liveExchange.status, "countered");
  assert.equal(workspace.responsePlanId, "direct_second_balls");
  assert.equal(JSON.stringify(fixture), before,
    "live tactical analysis may never mutate a historical opponent profile");
});

// ---------------------------------------------------------------------------
check("faktiske managergrep lager én strukturert balltap-/gjenvinningskjede uten ny xG", () => {
  const gameDecision = resolveMatchdayDecision({
    event: { id: "opp_counter_threat", pressure: "high" },
    option: { id: "protect_rest", checks: [{ type: "metric", key: "restDefenseScore", min: 56 }],
      impact: { xgFor: 0.04, xgAgainst: -0.18, momentum: 1, clarity: 1 }, risk: 0 },
    tacticalProfile: { restDefenseScore: 78 }
  });
  assert.equal(gameDecision.tone, "positive");
  assert.equal(gameDecision.tacticalPossession?.kind, "defend_counter",
    "the real matchday resolver must attach the trace itself");
  assert.equal(gameDecision.tacticalPossession.existingXgEffect.for, gameDecision.effects.xgDeltaFor);
  assert.equal(gameDecision.tacticalPossession.existingXgEffect.against, gameDecision.effects.xgDeltaAgainst);
  const failedGameDecision = resolveMatchdayDecision({
    event: { id: "opp_counter_threat", pressure: "high" },
    option: { id: "keep_attacking", checks: [{ type: "metric", key: "restDefenseScore", min: 56 }],
      impact: { xgFor: 0.15, xgAgainst: -0.12, momentum: 1, clarity: 0 }, risk: 2 },
    tacticalProfile: { restDefenseScore: 30 }
  });
  assert.equal(failedGameDecision.tacticalPossession?.outcome, "broken");
  const neutralGameDecision = resolveMatchdayDecision({
    event: { id: "opp_counter_threat", pressure: "medium" },
    option: { id: "hold_plan", checks: [],
      impact: { xgFor: 0.05, xgAgainst: -0.02, momentum: 0, clarity: 0 }, risk: 0 }
  });
  assert.equal(neutralGameDecision.tacticalPossession, null);
  const option = { optionId: "protect_rest", tone: "positive",
    effects: { xgDeltaFor: 0.04, xgDeltaAgainst: -0.18 } };
  const event = { id: "opp_counter_threat", sequence: 2 };
  const before = JSON.stringify({ event, option });
  const stopped = resolveTacticalPossession({ event, decision: option });
  assert.equal(stopped.kind, "defend_counter");
  assert.equal(stopped.steps.length, 4);
  assert.equal(stopped.outcome, "successful");
  assert.equal(stopped.side, "for");
  assert.equal(stopped.existingXgEffect.against, -0.18);
  assert.equal(stopped.scoring, "existing_decision_only");
  assert.equal(JSON.stringify({ event, option }), before, "pure result, no modified input");
  assert.deepEqual(resolveTacticalPossession({ event, decision: option }), stopped);
  const failed = resolveTacticalPossession({
    event, decision: { ...option, optionId: "keep_attacking", tone: "negative",
      effects: { xgDeltaFor: -0.09, xgDeltaAgainst: 0.21 } }
  });
  assert.equal(failed.outcome, "broken");
  assert.equal(failed.side, "against");
  assert.equal(failed.chancePressure, "increased");
  assert.equal(failed.steps[2].result, "countered");
  assert.notEqual(failed.summary, stopped.summary);
  for (const eventId of ["opp_counter_threat", "opp_counter_second_wave", "modern_transition_threat", "rest_counter_test", "rest_counterpress_gap", "press_space_behind"]) {
    for (const tone of ["positive", "negative"]) {
      const chain = resolveTacticalPossession({ event: { id: eventId }, decision: { ...option, tone } });
      const before = JSON.stringify(chain);
      const reading = getRestDefenceReading(chain);
      assert.equal(reading.detail.id, "v2_rest_offensive_marking");
      assert.ok(reading.detail.source && reading.observation.includes(tone === "positive" ? "avverget" : "farligere"));
      assert.equal(JSON.stringify(chain), before);
    }
  }
  for (const chain of [null, {}, { ...stopped, eventId: "unknown" }, { ...stopped, kind: "second_ball" },
    { ...stopped, outcome: "neutral" }, { ...stopped, steps: [] },
    { ...stopped, scoring: "unknown" }, { ...stopped, side: "against" }]) {
    assert.equal(getRestDefenceReading(chain), null);
  }
  const exitPress = resolveTacticalPossession({
    event: { id: "opp_high_press", sequence: 1 },
    decision: { optionId: "calm_buildup", tone: "positive",
      effects: { xgDeltaFor: 0.1, xgDeltaAgainst: -0.03 } }
  });
  assert.equal(exitPress.kind, "escape_press");
  assert.ok(exitPress.steps[2].action.includes("forbi første pressledd"));
  const regain = resolveTacticalPossession({
    event: { id: "press_winback_high" },
    decision: { ...option, optionId: "press_higher" }
  });
  assert.equal(regain.kind, "press_for");
  assert.ok(regain.summary.includes("vinner ballen"));
  const secondBall = resolveTacticalPossession({
    event: { id: "pyramid_second_ball" },
    decision: { ...option }
  });
  assert.equal(secondBall.kind, "second_ball");
  assert.ok(secondBall.steps[2].action.includes("andreballen"));
  for (const eventId of ["opp_press_second_balls", "cat_second_ball_pressure", "pyramid_second_ball"]) {
    for (const tone of ["positive", "negative"]) {
      const chain = resolveTacticalPossession({ event: { id: eventId }, decision: { ...option, tone } });
      const before = JSON.stringify(chain);
      const reading = getSecondBallReading(chain);
      assert.equal(reading.detail.id, "v2_countermeasure_buildup");
      assert.ok(reading.detail.source && reading.observation.includes(tone === "positive" ? "sikret laget" : "motstanderen"));
      assert.equal(JSON.stringify(chain), before);
    }
  }
  for (const chain of [null, {}, exitPress, { ...secondBall, eventId: "opp_set_piece_second_ball" },
    { ...secondBall, outcome: "unknown" }, { ...secondBall, steps: [] },
    { ...secondBall, scoring: "unknown" }, { ...secondBall, side: "against" }]) {
    assert.equal(getSecondBallReading(chain), null);
  }
  assert.equal(resolveTacticalPossession({
    event, decision: { ...option, tone: "neutral" }
  }), null, "neutral outcome cannot imply a turnover");
  assert.equal(resolveTacticalPossession({
    event: { id: "wm_inside_forward_pockets" }, decision: option
  }), null, "other events do not fabricate possessions");
  assert.equal(resolveTacticalPossession({
    event, decision: { ...option, effects: { xgDeltaFor: 0.1 } }
  }), null, "incomplete impact evidence cannot generate an event");
  assert.equal(resolveTacticalPossession({ event, decision: null }), null);
  assert.equal(summarizeTacticalPossessions([
    { tacticalPossession: stopped }, { tacticalPossession: failed },
    { tacticalPossession: null }, { tacticalPossession: regain }
  ]).total, 3);
  assert.equal(summarizeTacticalPossessions([{ tacticalPossession: stopped }]).successful, 1);
  assert.deepEqual(summarizeTacticalPossessions([]), {
    total: 0, successful: 0, broken: 0, kinds: [], xgAlreadyCounted: true
  });

  const match = buildSession("central_possession_4231");
  const report = finalizeMatchdaySession({
    ...match, decisions: [{ optionId: option.optionId, eventId: event.id,
      tone: option.tone, effects: option.effects, tacticalPossession: stopped }]
  });
  assert.equal(report.tacticalPossessionSummary.total, 1);
  assert.equal(report.tacticalPossessionSummary.successful, 1);
  assert.equal(report.decisions[0].tacticalPossession.summary, stopped.summary);
  const controlReport = finalizeMatchdaySession({
    ...match, decisions: [{ optionId: option.optionId, eventId: event.id,
      tone: option.tone, effects: option.effects }]
  });
  assert.deepEqual(report.expectedGoals, controlReport.expectedGoals,
    "structured transition is accounted for by the original decision ONLY");
});

check("18/18 kampplaner: nytt motspill bryter én sammenhengende handlingskjede", () => {
  const extendedIds = Object.keys(LIVE_EXCHANGE_RULES);
  assert.equal(extendedIds.length, 14, "all remaining tactical plans require an authored counter");
  const knownIds = new Set(TACTICAL_SEQUENCES.map((pattern) => pattern.tacticId));
  assert.equal(knownIds.size, 18);
  for (const tacticId of extendedIds) assert.ok(knownIds.has(tacticId), tacticId);

  for (const pattern of TACTICAL_SEQUENCES) {
    const rule = LIVE_EXCHANGE_RULES[pattern.tacticId];
    if (!rule) continue; // the first four patterns have dedicated checks
    const base = {
      styleTraits: {
        [pattern.opponentCondition.trait]: pattern.opponentCondition.min,
        [pattern.counterCondition.trait]: pattern.counterCondition.min - 1
      },
      [pattern.counterCondition.trait]: pattern.counterCondition.min - 1
    };
    const roster = {
      pressScore: 93, depthScore: 93, widthScore: 93,
      buildUpScore: 93, restDefenseScore: 93, balanceScore: 93
    };
    const win = evaluateTacticalSequences(pattern.tacticId, {
      ...base, tacticalBehaviour: { [rule.signal]: rule.freeValue }
    }, roster)[0];
    const lose = evaluateTacticalSequences(pattern.tacticId, {
      ...base, tacticalBehaviour: { [rule.signal]: rule.counterValue }
    }, roster)[0];
    assert.equal(win?.status, "advantage", pattern.tacticId);
    assert.equal(win?.edgeDelta, 1, pattern.tacticId + " no extra bonus");
    assert.equal(lose?.status, "countered", pattern.tacticId);
    assert.equal(lose?.edgeDelta, 0);
    assert.equal(win.liveExchange.steps.length, 4);
    assert.equal(lose.liveExchange.steps.length, 4);
    assert.equal(lose.liveExchange.steps[rule.breakAt].result, "blocked");
    assert.equal(lose.liveExchange.steps[rule.breakAt - 1].result, "available");
    assert.ok(lose.liveExchange.failureConsequence.length > 20);
    assert.ok(lose.liveExchange.managerObservation.length > 20);
    const integrated = evaluatePlanVsOpponent(byId.get(pattern.tacticId),
      { ...base, tacticalBehaviour: { [rule.signal]: rule.counterValue } },
      { tacticalProfile: roster });
    assert.equal(integrated.sequences[0].edgeDelta, 0, pattern.tacticId);
    assert.ok(integrated.notes.some((note) => note.includes("Dynamisk motspill")));
    const unknown = evaluateTacticalSequences(pattern.tacticId, {
      ...base, tacticalBehaviour: { [rule.signal]: "unknown" }
    }, roster)[0];
    const legacy = evaluateTacticalSequences(pattern.tacticId, base, roster)[0];
    assert.equal(unknown.status, legacy.status,
      "unknown movement must retain established v2 verdict, not invent facts");
    assert.equal(unknown.edgeDelta, legacy.edgeDelta);
    const unsuitedMetric = Object.keys(pattern.requires)[0];
    const unsuited = evaluateTacticalSequences(pattern.tacticId, {
      ...base, tacticalBehaviour: { [rule.signal]: rule.freeValue }
    }, { ...roster, [unsuitedMetric]: 15 })[0];
    assert.equal(unsuited.status, "unsupported",
      "a counter-model must never invent a player's ability");
  }

  const poor = {
    defensiveStructure: 53, pressResistance: 45,
    styleTraits: { defensiveCompactness: 50, highLine: 83,
      possessionControl: 42, transitionThreat: 48 }
  };
  const excellent = {
    defensiveStructure: 88, pressResistance: 86,
    styleTraits: { defensiveCompactness: 90, highLine: 76,
      possessionControl: 84, transitionThreat: 85 }
  };
  const scant = {
    styleTraits: { pressIntensity: 95, highLine: 91 }
  };
  for (const action of ["push_up", "sit_back"]) {
    const weak = behaviourForOpponentAdjustment(action, poor);
    const strong = behaviourForOpponentAdjustment(action, excellent);
    const unknown = behaviourForOpponentAdjustment(action, scant);
    assert.equal(weak.pressEscape, "isolated");
    assert.equal(strong.pressEscape, "supported");
    assert.equal(weak.secondBall, "loose");
    assert.equal(strong.secondBall, "covered");
    assert.equal(weak.counterOutlet, "isolated");
    assert.equal(strong.counterOutlet, "available");
    assert.equal(unknown.pressEscape, "unknown");
    assert.equal(unknown.wideShift, "unknown");
    assert.equal(unknown.counterOutlet, "unknown");
    assert.equal(unknown.secondBall, "unknown");
    assert.deepEqual(behaviourForOpponentAdjustment(action, excellent), strong,
      "opponent reaction must be pure and reproducible");
  }
});

check("kampens 18 planvalg bruker planens EGEN rollefit og samme profil som faktisk bytte", () => {
  const opponent = getHistoricalOpponentProfile("barcelona_2008_12_positional_play");
  const currentPlan = byId.get("patient_build_up");
  const highPressPlan = byId.get("counter_press_recovery");
  const sessionProfile = {
    pressScore: 40, widthScore: 64, depthScore: 68, balanceScore: 68,
    buildUpScore: 72, restDefenseScore: 65, relationshipScore: 73
  };
  const oldFit = { metrics: {
    pressScore: 45, widthScore: 64, depthScore: 68, balanceScore: 68,
    buildUpScore: 72, restDefenseScore: 65
  } };
  const newFit = { metrics: { ...oldFit.metrics, pressScore: 78, buildUpScore: 62 } };
  const projected = projectMatchPlanTacticalProfile(sessionProfile, oldFit, newFit);
  assert.equal(projected.pressScore, 73, "current match condition offset must survive");
  assert.equal(projected.buildUpScore, 62);
  assert.equal(sessionProfile.pressScore, 40, "projection must not mutate original session");
  assert.equal(oldFit.metrics.pressScore, 45, "team fit must remain read-only");
  assert.equal(projectMatchPlanTacticalProfile(sessionProfile, null, newFit), sessionProfile,
    "legacy/unknown team-fit must not create an invented rating");
  const allPreviews = Object.fromEntries(plans.map((plan) =>
    [plan.id, plan.id === highPressPlan.id ? projected : sessionProfile]));
  const ranked = rankPlansForSituation(plans, {
    currentPlan, gameState: "level", opponent, tacticalProfile: sessionProfile,
    tacticalProfilesByPlan: allPreviews
  });
  assert.equal(ranked.length, 18);
  const highEntry = ranked.find(({plan}) => plan.id === highPressPlan.id);
  const actuallySupported = evaluatePlanVsOpponent(highPressPlan, opponent,
    { tacticalProfile: projected });
  const oldIncorrect = evaluatePlanVsOpponent(highPressPlan, opponent,
    { tacticalProfile: sessionProfile });
  assert.equal(highEntry.matchupEdge, actuallySupported.edge);
  // In-match preview must match the ACTUAL pure engine switch, including
  // any sourced substitution corrections the engine applies to the active XI.
  const liveSession = createMatchdaySession({
    teamFit: {
      teamScore: 72, completeCount: 11, totalSlots: 11,
      metrics: { ...sessionProfile }, assignments: []
    },
    formation: { id: "modern_433", name: "4-3-3", slots: [] },
    tactic: currentPlan, opponent
  });
  const oldSessionJson = JSON.stringify(liveSession);
  const preview = applyMatchPlanChange(liveSession, highPressPlan, {
    currentTeamFit: oldFit, nextTeamFit: newFit, currentPlanData: currentPlan,
    players: [], roles: []
  });
  assert.equal(JSON.stringify(liveSession), oldSessionJson,
    "preview must NEVER mutate or consume the live session");
  const dryRank = rankPlansForSituation(plans, {
    currentPlan, gameState: "level", opponent,
    tacticalProfile: liveSession.teamFitSnapshot.tacticalProfile,
    tacticalProfilesByPlan: { [highPressPlan.id]: preview.teamFitSnapshot.tacticalProfile }
  });
  assert.equal(dryRank.find(({ plan }) => plan.id === highPressPlan.id).matchupEdge,
    preview.planMatchup.edge,
    "same proposed plan must have same tactical edge in list and real match engine");

  assert.equal(highEntry.sequenceStatus, actuallySupported.sequences?.[0]?.status || null);
  assert.ok(highEntry.matchupEdge > oldIncorrect.edge,
    "an old tactic's low press must not hide a new tactic's genuine press fit");

  const inverse = projectMatchPlanTacticalProfile(projected, newFit, oldFit);
  assert.deepEqual(inverse, sessionProfile,
    "switching back must not accumulate phantom benefits");
  const atLimit = projectMatchPlanTacticalProfile(
    { ...sessionProfile, pressScore: 97 }, oldFit, newFit);
  assert.equal(atLimit.pressScore, 100, "team signals must stay within 0..100");
});

check("alle 18 taktikker har betinget fire-trekks spill, motspill og svar", () => {
  assert.equal(TACTICAL_SEQUENCES.length, plans.length);
  for (const chain of TACTICAL_SEQUENCES) {
    const plan = byId.get(chain.tacticId);
    assert.ok(plan, `ukjent plan ${chain.tacticId}`);
    assert.equal(chain.moves.length, 4, `fire trekk i ${chain.tacticId}`);
    const opponent = { styleTraits: {
      [chain.opponentCondition.trait]: chain.opponentCondition.min,
      [chain.counterCondition.trait]: chain.counterCondition.min - 1
    } };
    // Defensive structure and press resistance may be top-level.
    opponent[chain.counterCondition.trait] = chain.counterCondition.min - 1;
    const ready = Object.fromEntries(Object.keys(chain.requires).map((key) => [key, 90]));
    const supporting = evaluateTacticalSequences(chain.tacticId, opponent, ready)[0];
    assert.equal(supporting?.status, "advantage", `${chain.tacticId}: viable interaction`);
    assert.equal(supporting.edgeDelta, 1, "four moves must grant just one bounded advantage");
    const missingKey = Object.keys(chain.requires)[0];
    const missing = evaluateTacticalSequences(chain.tacticId, opponent,
      { ...ready, [missingKey]: 25 })[0];
    assert.equal(missing?.status, "unsupported", `${chain.tacticId}: role deficiency`);
    assert.equal(missing.edgeDelta, 0);
    const counteredOpponent = { ...opponent, styleTraits: { ...opponent.styleTraits,
      [chain.counterCondition.trait]: chain.counterCondition.min },
      [chain.counterCondition.trait]: chain.counterCondition.min };
    const countered = evaluateTacticalSequences(chain.tacticId, counteredOpponent, ready)[0];
    assert.equal(countered?.status, "countered", `${chain.tacticId}: genuine opposition reply`);
    assert.equal(countered.edgeDelta, 0, `${chain.tacticId}: counter must neutralize pattern`);
    const unscouted = {
      styleTraits: { [chain.opponentCondition.trait]: chain.opponentCondition.min }
    };
    const unverified = evaluateTacticalSequences(chain.tacticId, unscouted, ready)[0];
    assert.equal(unverified?.status, "unknown_counter",
      `${chain.tacticId}: unscouted opponent counter cannot be treated as harmless`);
    assert.equal(unverified.edgeDelta, 0,
      `${chain.tacticId}: no bonus without a known opponent response`);
    const unscoutedIntegrated = evaluatePlanVsOpponent(plan, unscouted, { tacticalProfile: ready });
    assert.ok(unscoutedIntegrated.notes.some((note) => note.includes("motgrep er ikke undersøkt")),
      `${chain.tacticId}: unknown scouting must not be described as poor player quality`);
    assert.equal(unscoutedIntegrated.sequences[0]?.status, "unknown_counter");
    const integrated = evaluatePlanVsOpponent(plan, opponent, { tacticalProfile: ready });
    assert.equal(integrated.sequences?.[0]?.edgeDelta, 1);
    const integratedCounter = evaluatePlanVsOpponent(plan, counteredOpponent, { tacticalProfile: ready });
    assert.equal(integratedCounter.sequences?.[0]?.edgeDelta, 0);
    assert.ok(typeof countered.response === "string" && countered.response.length > 16);
  }
});


// Reproducibility and falsification, not a claim of external empirical validity.
// This covers EVERY authored plan × EVERY published historic learning opponent.
// The opponent trait scales and tactical thresholds are curator/engine values,
// NOT observed event-tracking estimates or empirically calibrated coefficients.
check("18 × alle historiske motstandere: full faktor- og motgrepsmatrise", () => {
  const opponentIds = getHistoricalOpponentProfileIds();
  assert.ok(opponentIds.length >= 10, "historical archetype test set unexpectedly shrank");
  const fullSupport = {
    pressScore: 95, balanceScore: 95, restDefenseScore: 95,
    buildUpScore: 95, depthScore: 95, widthScore: 95
  };
  const summary = [];
  for (const sequence of TACTICAL_SEQUENCES) {
    const statusCounts = {
      not_exposed: 0, unknown_counter: 0, countered: 0, advantage: 0
    };
    for (const opponentId of opponentIds) {
      const opponent = getHistoricalOpponentProfile(opponentId);
      assert.ok(opponent, opponentId);
      const before = JSON.stringify(opponent);
      const metricsBefore = JSON.stringify(fullSupport);
      const activation = evaluateTacticalSequences(sequence.tacticId, opponent, fullSupport);
      const current = activation[0] || null;
      if (!current) {
        statusCounts.not_exposed += 1;
      } else {
        assert.ok(["advantage", "countered", "unknown_counter"].includes(current.status),
          sequence.tacticId + " / " + opponentId + ": unexpected full-support status " + current.status);
        statusCounts[current.status] += 1;
        const expected = current.status === "advantage" ? 1 : 0;
        assert.equal(current.edgeDelta, expected);
        const integrated = evaluatePlanVsOpponent(byId.get(sequence.tacticId), opponent,
          { tacticalProfile: fullSupport });
        assert.equal(integrated.sequences.length, 1,
          "match engine must call the same one authoritative tactical sequence");
        assert.equal(integrated.sequences[0].edgeDelta, expected);
        assert.deepEqual(activation,
          evaluateTacticalSequences(sequence.tacticId, opponent, fullSupport),
          "same tactical input must always produce identical output");
      }
      assert.equal(JSON.stringify(opponent), before, "evaluation mutated historical opponent");
      assert.equal(JSON.stringify(fullSupport), metricsBefore, "evaluation mutated lineup metrics");
    }
    assert.equal(Object.values(statusCounts).reduce((a,b) => a+b, 0), opponentIds.length);
    summary.push({ name: sequence.tacticId, ...statusCounts });
  }
  assert.equal(summary.length, plans.length);
  assert.ok(summary.some(s => s.advantage > 0), "no tactical plan works against any modeled opponent");
  assert.ok(summary.some(s => s.countered > 0), "no modeled historical opponent can block a sequence");
  console.log("  18-plan validation matrix (historical STYLE ARCHETYPES, not observed matches):");
  summary.forEach(s => console.log(
    "  " + s.name.padEnd(29) +
    " exposed-but-countered=" + s.countered +
    " advantage=" + s.advantage +
    " unknown-counter=" + s.unknown_counter +
    " no-trigger=" + s.not_exposed
  ));
});

check("18 taktikker: grenseverdier, ufullstendige profiler og falsifiserende endringer", () => {
  const fullSupport = {
    pressScore: 95, balanceScore: 95, restDefenseScore: 95,
    buildUpScore: 95, depthScore: 95, widthScore: 95
  };
  for (const chain of TACTICAL_SEQUENCES) {
    const t = chain.opponentCondition.trait, k = chain.counterCondition.trait;
    assert.notEqual(t, k, "a vulnerability cannot also be its own countermeasure");
    const opponent = {
      id: "synthetic_"+chain.tacticId,
      styleTraits: { [t]: chain.opponentCondition.min, [k]: chain.counterCondition.min-1 },
      [k]: chain.counterCondition.min-1
    };
    const run = (enemy, metrics) =>
      evaluateTacticalSequences(chain.tacticId, enemy, metrics)[0] || null;
    assert.equal(run(opponent, fullSupport)?.status, "advantage");
    assert.equal(run(opponent, fullSupport)?.edgeDelta, 1);
    const dormant = {...opponent, styleTraits: {
      ...opponent.styleTraits, [t]: chain.opponentCondition.min-1
    }};
    assert.equal(run(dormant, fullSupport), null,
      chain.tacticId+": opportunity absent below trigger threshold");
    for (const [metric, minimum] of Object.entries(chain.requires)) {
      const failed = run(opponent, {...fullSupport, [metric]: minimum-1});
      assert.equal(failed?.status, "unsupported",
        chain.tacticId+": a single missing tactical role should break the chain ("+metric+")");
      assert.equal(failed?.edgeDelta, 0);
      assert.equal(run(opponent, {...fullSupport, [metric]: minimum})?.edgeDelta, 1,
        chain.tacticId+": threshold boundary should be inclusive");
      assert.equal(run(opponent, {...fullSupport, [metric]: Number.NaN})?.edgeDelta, 0);
    }
    const activeCounter = {...opponent, [k]: chain.counterCondition.min, styleTraits: {
      ...opponent.styleTraits, [k]: chain.counterCondition.min
    }};
    assert.equal(run(activeCounter, fullSupport)?.status, "countered");
    assert.equal(run(activeCounter, fullSupport)?.edgeDelta, 0);
    const unscouted = {...opponent, styleTraits:{[t]:chain.opponentCondition.min}};
    delete unscouted[k];
    assert.equal(run(unscouted, fullSupport)?.status, "unknown_counter");
    assert.equal(run(unscouted, fullSupport)?.edgeDelta, 0,
      chain.tacticId+": not observing a counter is NOT evidence that no counter exists");
    assert.deepEqual(evaluateTacticalSequences(chain.tacticId, null, fullSupport), [],
      chain.tacticId+": no invented exploit for unsourced generic opponent");
    assert.deepEqual(evaluateTacticalSequences(chain.tacticId, opponent, null), [],
      chain.tacticId+": no exploit without a real tactical snapshot");
  }
});

check("alle 18 taktiske spillkjeder forklares i analyseavdelingen uten oppdiktede fordeler", () => {
  assert.equal(TACTICAL_SEQUENCES.length, plans.length);
  for (const pattern of TACTICAL_SEQUENCES) {
    const tactic = byId.get(pattern.tacticId);
    const teamMetrics = Object.fromEntries(Object.entries(pattern.requires)
      .map(([key, value]) => [key, value + 5]));
    const teamFit = {
      completeCount: 11, totalSlots: 11, metrics: teamMetrics,
      sourcedSkillTendencies: {}, assignments: []
    };
    const counterMetric = pattern.counterCondition.trait;
    const styleTraits = {
      [pattern.opponentCondition.trait]: pattern.opponentCondition.min,
      [counterMetric]: pattern.counterCondition.min - 1
    };
    const opponent = {
      id: "fixture_" + pattern.tacticId, styleTraits,
      [counterMetric]: pattern.counterCondition.min - 1
    };
    const make = (enemy, squad = teamFit) =>
      buildOpponentTacticalSequences({ opponent: enemy, tactic, teamFit: squad })[0];
    const ready = make(opponent);
    assert.equal(ready.title, pattern.title);
    assert.deepEqual(ready.moves, pattern.moves);
    assert.equal(ready.moves.length, 4);
    assert.equal(ready.status, "advantage");
    assert.equal(ready.edgeDelta, 1);
    assert.equal(ready.checks.length, Object.keys(pattern.requires).length);
    assert.ok(ready.checks.every((x) => x.status === "ready"));
    assert.equal(ready.response, pattern.response);
    assert.equal(ready.counter, pattern.counter);
    assert.ok(byId.has(pattern.responsePlanId) && pattern.responsePlanId !== pattern.tacticId,
      "counter-response must name a real distinct selectable plan: " + pattern.tacticId);
    const explanation = buildOpponentTacticalSequences({
      opponent, tactic, teamFit: {
        ...teamFit,
        assignments: [{
          isComplete: true,
          player: { id: "role_A", name: "Rollespiller" },
          role: { id: "balancing_six", name: "Balanserende sekser" }
        }]
      },
      tactics: plans
    })[0];
    assert.equal(explanation.responsePlanId, pattern.responsePlanId);
    assert.equal(explanation.responsePlanName, byId.get(pattern.responsePlanId).name);
    const roleMetric = explanation.checks.find((entry) =>
      ["balanceScore","restDefenseScore"].includes(entry.metric));
    if (roleMetric) {
      assert.ok(roleMetric.supportingRoles.some((entry) =>
        entry.player === "Rollespiller" && entry.role === "Balanserende sekser"),
        "active role and player must be surfaced separately from source-claimed skills");
    }
    const countered = make({ ...opponent,
      styleTraits: { ...styleTraits, [counterMetric]: pattern.counterCondition.min },
      [counterMetric]: pattern.counterCondition.min });
    assert.equal(countered.status, "countered");
    assert.equal(countered.edgeDelta, 0);
    const weakMetric = Object.keys(pattern.requires)[0];
    const unsupported = make(opponent, { ...teamFit,
      metrics: { ...teamMetrics, [weakMetric]: pattern.requires[weakMetric] - 1 }
    });
    assert.equal(unsupported.status, "unsupported");
    assert.ok(unsupported.checks.some((check) => check.status === "gap"));
    const unknown = make({ ...opponent, styleTraits: { [pattern.opponentCondition.trait]: pattern.opponentCondition.min },
      [counterMetric]: undefined });
    assert.equal(unknown.status, "unknown_counter");
    assert.equal(unknown.edgeDelta, 0);
    const unscouted = make({ id: "unscouted" });
    assert.equal(unscouted.status, "unknown_opponent");
    const incomplete = make(opponent, { ...teamFit, completeCount: 9 });
    assert.equal(incomplete.status, "incomplete");
    const created = createOpponentAnalysisWorkspace({
      fixture: { fixtureId: "fixture_" + pattern.tacticId, opponent },
      tactic, formation: { name: "4-3-3" }, teamFit
    });
    assert.equal(created.tacticalSequences?.[0]?.status, "advantage");
  }
});


check("18 taktikker: skill ukjent motstander, ukjent lag, kjent svakhet og kjent motspill", () => {
  for (const pattern of TACTICAL_SEQUENCES) {
    const tactic = byId.get(pattern.tacticId);
    const trigger = pattern.opponentCondition;
    const counter = pattern.counterCondition;
    const metrics = Object.fromEntries(Object.entries(pattern.requires)
      .map(([metric, value]) => [metric, value + 5]));
    const teamFit = {
      completeCount: 11, totalSlots: 11, metrics,
      assignments: [], sourcedSkillTendencies: {}
    };
    const opponent = { id: "verified_" + pattern.tacticId,
      styleTraits: { [trigger.trait]: trigger.min, [counter.trait]: counter.min - 1 },
      [counter.trait]: counter.min - 1 };
    const read = (enemy, fit) => buildOpponentTacticalSequences({
      opponent: enemy, tactic, teamFit: fit, tactics: plans
    })[0];
    assert.equal(read(opponent, teamFit).status, "advantage",
      pattern.tacticId + ": full knowledge and correct roles");
    const missingTrigger = {
      ...opponent, styleTraits: { [counter.trait]: counter.min - 1 }
    };
    assert.equal(read(missingTrigger, teamFit).status, "unknown_opponent",
      pattern.tacticId + ": unscouted vulnerability must NOT mean no vulnerability");
    const knownSafe = { ...opponent, styleTraits: {
      ...opponent.styleTraits, [trigger.trait]: trigger.min - 1
    }};
    assert.equal(read(knownSafe, teamFit).status, "not_exposed",
      pattern.tacticId + ": observed safe opponent is a real negative");
    assert.equal(read(opponent, null).status, "unknown_team",
      pattern.tacticId + ": unknown lineup must NOT be diagnosed as weak");
    const absent = Object.keys(pattern.requires)[0];
    const partial = { ...teamFit, metrics: { ...metrics } };
    delete partial.metrics[absent];
    assert.equal(read(opponent, partial).status, "unknown_team",
      pattern.tacticId + ": missing metric is not a failed individual skill");
    assert.equal(evaluateTacticalSequences(tactic.id, opponent, partial.metrics)[0]?.status,
      "unknown_team", pattern.tacticId + ": raw engine and analysis agree on missing team data");
    assert.equal(evaluateTacticalSequences(tactic.id, opponent, partial.metrics)[0]?.edgeDelta, 0,
      pattern.tacticId + ": uncertainty can never generate a bonus");
    const actuallyWeak = { ...teamFit, metrics: { ...metrics,
      [absent]: pattern.requires[absent] - 1 }};
    assert.equal(read(opponent, actuallyWeak).status, "unsupported",
      pattern.tacticId + ": measured weakness must differ from missing measurement");
  }
});

check("18 taktikker: alternative motplaner krever kartlagt sårbarhet og kjent lagfit", () => {
  for (const pattern of TACTICAL_SEQUENCES) {
    const tactic = byId.get(pattern.tacticId);
    const responsePattern = TACTICAL_SEQUENCES.find(entry => entry.tacticId === pattern.responsePlanId);
    const counterValue = pattern.counterCondition.min;
    const opponent = { id: "verified_" + pattern.tacticId, styleTraits: {
      [pattern.opponentCondition.trait]: pattern.opponentCondition.min,
      [pattern.counterCondition.trait]: counterValue,
      [responsePattern.opponentCondition.trait]: responsePattern.opponentCondition.min
    }};
    const all = {pressScore:95,balanceScore:95,restDefenseScore:95,
      buildUpScore:95,depthScore:95,widthScore:95};
    const fit = { completeCount:11,totalSlots:11,metrics:all,
      assignments:[],sourcedSkillTendencies:{} };
    const check = (enemy, alternateFit) => buildOpponentTacticalSequences({
      opponent: enemy, tactic, teamFit: fit, responseTeamFit: alternateFit,
      tactics: plans
    })[0].responsePreview.status;
    const unknown = { ...opponent, styleTraits: { ...opponent.styleTraits } };
    delete unknown.styleTraits[responsePattern.opponentCondition.trait];
    if (responsePattern.opponentCondition.trait !== pattern.opponentCondition.trait
        && responsePattern.opponentCondition.trait !== pattern.counterCondition.trait) {
      assert.equal(check(unknown, fit), "unknown_opponent",
        pattern.tacticId + ": the proposed response trigger must be independently scouted");
    }
    const partial = { ...fit, metrics: { ...all } };
    delete partial.metrics[Object.keys(responsePattern.requires)[0]];
    assert.equal(check(opponent, partial), "unknown_team",
      pattern.tacticId + ": unknown alternative-plan fit is not a tactical weakness");
  }
});

check("motsvar får egne lagmetrikker etter taktikkbytte, ikke den gamle planens dekning", () => {
  const pattern = TACTICAL_SEQUENCES.find((entry) => entry.tacticId === "high_press_343");
  const oldPlan = byId.get(pattern.tacticId);
  const newPlan = byId.get(pattern.responsePlanId);
  const responsePattern = TACTICAL_SEQUENCES.find((entry) => entry.tacticId === newPlan.id);
  const values = {
    [pattern.opponentCondition.trait]: pattern.opponentCondition.min,
    [pattern.counterCondition.trait]: pattern.counterCondition.min,
    [responsePattern.opponentCondition.trait]: responsePattern.opponentCondition.min,
    [responsePattern.counterCondition.trait]: responsePattern.counterCondition.min - 1
  };
  const opponent = { id: "opponent", styleTraits: { ...values }, ...values };
  const ready = {
    pressScore: 95, balanceScore: 95, restDefenseScore: 95,
    buildUpScore: 95, depthScore: 95, widthScore: 95
  };
  const missingMetric = Object.keys(responsePattern.requires)[0];
  const oldTeamFit = {
    completeCount: 11, totalSlots: 11, metrics: { ...ready },
    assignments: [], sourcedSkillTendencies: {}
  };
  const newTeamFit = {
    ...oldTeamFit, metrics: { ...ready, [missingMetric]: 30 }
  };
  const inspect = (responseTeamFit) => buildOpponentTacticalSequences({
    opponent, tactic: oldPlan, teamFit: oldTeamFit,
    responseTeamFit, tactics: plans
  })[0].responsePreview;
  const oldPreview = inspect();
  const proposedPreview = inspect(newTeamFit);
  assert.equal(oldPreview.basis, "current_plan");
  assert.equal(oldPreview.requirements.find((r) => r.metric === missingMetric).value, 95);
  assert.equal(proposedPreview.basis, "proposed_plan");
  assert.equal(proposedPreview.requirements.find((r) => r.metric === missingMetric).value, 30);
  assert.equal(proposedPreview.status, "unsupported",
    "response must not be marked viable if recomputed proposed tactic loses a required role metric");
  assert.equal(oldPreview.status, "advantage");
  assert.equal(oldTeamFit.metrics[missingMetric], 95, "must not mutate the original team fit");
  assert.equal(newTeamFit.metrics[missingMetric], 30, "must not mutate proposed team fit");
  const workshop = createOpponentAnalysisWorkspace({
    fixture: { fixtureId: "match_1", opponent },
    tactic: oldPlan, teamFit: oldTeamFit, responseTeamFit: newTeamFit,
    tactics: plans
  });
  assert.equal(workshop.tacticalSequences[0].responsePreview.status, "unsupported");
  const corrected = inspect({ ...newTeamFit, metrics: { ...ready } });
  assert.equal(corrected.status, "advantage");
  assert.equal(corrected.basis, "proposed_plan");
});

check("alle 18 foreslåtte motgrep har etterprøvbar foreløpig lagkontroll", () => {
  assert.equal(TACTICAL_SEQUENCES.length, plans.length);
  for (const pattern of TACTICAL_SEQUENCES) {
    const tactic = byId.get(pattern.tacticId);
    const alternative = byId.get(pattern.responsePlanId);
    const responsePattern = TACTICAL_SEQUENCES.find((item) =>
      item.tacticId === alternative.id);
    assert.ok(responsePattern, pattern.tacticId + ": missing alternative pattern");

    const required = Object.fromEntries(Object.entries(responsePattern.requires)
      .map(([metric, minimum]) => [metric, minimum + 5]));
    const allKnown = {
      [pattern.opponentCondition.trait]: pattern.opponentCondition.min,
      [pattern.counterCondition.trait]: pattern.counterCondition.min,
      [responsePattern.opponentCondition.trait]: responsePattern.opponentCondition.min,
      [responsePattern.counterCondition.trait]: responsePattern.counterCondition.min - 1
    };
    // If the same trait drives both plan triggers, the last written value may
    // change the original trigger; assessment remains cautious in that case.
    const enemy = {
      id: "test_" + pattern.tacticId,
      styleTraits: allKnown,
      [pattern.counterCondition.trait]: pattern.counterCondition.min,
      [responsePattern.counterCondition.trait]: responsePattern.counterCondition.min - 1
    };
    const team = {
      completeCount: 11, totalSlots: 11,
      metrics: required, assignments: [], sourcedSkillTendencies: {}
    };
    const get = (enemyValue, teamValue, catalog = plans) =>
      buildOpponentTacticalSequences({
        opponent: enemyValue, tactic, teamFit: teamValue, tactics: catalog
      })[0];
    const preview = get(enemy, team).responsePreview;
    assert.ok(preview, pattern.tacticId + ": no response assessment");
    assert.equal(preview.requirements.length,
      Object.keys(responsePattern.requires).length);
    assert.ok(preview.requirements.every((entry) => entry.status === "ready"));
    assert.ok(preview.explanation.length > 10);
    assert.equal(preview.risk, alternative.risks[0]);
    assert.ok(["advantage", "countered", "not_exposed", "unknown_counter"].includes(preview.status),
      pattern.tacticId + ": must state whether alternative has a real opening");

    const metric = Object.keys(responsePattern.requires)[0];
    const weakTeam = {
      ...team, metrics: { ...required, [metric]: responsePattern.requires[metric] - 1 }
    };
    const weakness = get(enemy, weakTeam).responsePreview;
    assert.equal(weakness.requirements.find(x => x.metric === metric).status, "gap");
    if (preview.status === "advantage" || preview.status === "countered") {
      assert.equal(weakness.status, "unsupported",
        pattern.tacticId + ": cannot recommend an unplayable alternative");
    }
    const unknownEnemy = get({ id: "no_scouting" }, team).responsePreview;
    assert.equal(unknownEnemy.status, "unknown_opponent");
    const incomplete = get(enemy, { ...team, completeCount: 8 }).responsePreview;
    assert.equal(incomplete.status, "incomplete");
    const missingCatalog = get(enemy, team, []).responsePreview;
    assert.equal(missingCatalog.status, "unavailable");
    // Producing advice alone changes neither xG nor saved state.
    const snapshot = JSON.stringify({ enemy, team, tactic });
    get(enemy, team);
    assert.equal(JSON.stringify({ enemy, team, tactic }), snapshot);
  }
});

check("rangering bruker reell taktisk rolledekning", () => {
  const p = byId.get("positional_overloads");
  const opponent = { defensiveStructure: 50, styleTraits: { defensiveCompactness: 68 } };
  const fits = rankPlansForSituation([p], {
    opponent, gameState: "level",
    tacticalProfile: { buildUpScore: 75, widthScore: 74 }
  })[0];
  const lacks = rankPlansForSituation([p], {
    opponent, gameState: "level",
    tacticalProfile: { buildUpScore: 30, widthScore: 25 }
  })[0];
  assert.equal(fits.sequenceStatus, "advantage");
  assert.equal(lacks.sequenceStatus, "unsupported");
  assert.ok(fits.matchupEdge > lacks.matchupEdge);
});

check("katalogen er utvidet og organisert i familier", () => {
  assert.equal(data.schema, "historygo-football-manager.tactics.v2");
  assert.ok(plans.length >= 15, `bare ${plans.length} kampplaner`);
  assert.ok(Array.isArray(data.families) && data.families.length >= 5);
  const familyIds = new Set(data.families.map((f) => f.id));
  plans.forEach((plan) => {
    assert.ok(familyIds.has(plan.family), `${plan.id} peker på ukjent familie ${plan.family}`);
  });
  // Hver familie må ha minst to planer, ellers er den ikke en familie.
  data.families.forEach((family) => {
    const count = plans.filter((p) => p.family === family.id).length;
    assert.ok(count >= 2, `${family.id} har bare ${count} plan(er)`);
  });
});

check("hver plan forklarer seg selv (intensjon, styrker, risiko)", () => {
  plans.forEach((plan) => {
    assert.ok(plan.intent && plan.intent.length > 15, `${plan.id} mangler intensjon`);
    assert.ok(plan.strengths?.length >= 2, `${plan.id} mangler styrker`);
    assert.ok(plan.risks?.length >= 2, `${plan.id} mangler risiko`);
    assert.ok(plan.gameStates?.length >= 1, `${plan.id} sier ikke når den passer`);
    plan.gameStates.forEach((state) => assert.ok(GAME_STATES.includes(state), `${plan.id}: ukjent ${state}`));
  });
});

check("ingen plan passer alle kampbilder alene", () => {
  // Én plan som «alltid passer» ville gjort valget meningsløst.
  const universal = plans.filter((plan) => plan.gameStates.length === GAME_STATES.length);
  assert.ok(universal.length <= 1, `for mange universalplaner: ${universal.map((p) => p.id).join(", ")}`);
  // Og hvert kampbilde må ha flere planer å velge mellom.
  GAME_STATES.forEach((state) => {
    const count = plans.filter((plan) => plan.gameStates.includes(state)).length;
    assert.ok(count >= 3, `bare ${count} planer for ${state}`);
  });
});

// ---------------------------------------------------------------------------
check("avstanden mellom planer speiler hvor stort spranget er", () => {
  const seeOut = byId.get("see_out_the_game");
  const allOut = byId.get("all_out_attack");
  const patient = byId.get("patient_build_up");
  assert.equal(planDistance(seeOut, seeOut), 0);
  // Lukk kampen -> Alt frem er det største spranget som finnes.
  const extreme = planDistance(seeOut, allOut);
  const mild = planDistance(patient, byId.get("central_possession_4231"));
  assert.ok(extreme > 60, `for kort avstand på ytterpunktene: ${extreme}`);
  assert.ok(mild < extreme, `${mild} skal være mindre enn ${extreme}`);
});

check("bytte koster taktisk klarhet — og et stort bytte koster mer", () => {
  const coach = { coachUnderstanding: 50, formationFamiliarity: 50 };
  const small = calculateSwitchCost({
    fromPlan: byId.get("patient_build_up"),
    toPlan: byId.get("central_possession_4231"),
    coachSnapshot: coach,
    eventsRemaining: 2
  });
  const big = calculateSwitchCost({
    fromPlan: byId.get("see_out_the_game"),
    toPlan: byId.get("all_out_attack"),
    coachSnapshot: coach,
    eventsRemaining: 2
  });
  assert.ok(small.clarityCost < 0, "et bytte må koste noe");
  assert.ok(big.clarityCost < small.clarityCost, "stort sprang må koste mer enn lite");
  assert.ok(big.riskCost > small.riskCost);
  // Samme plan koster ingenting.
  const none = calculateSwitchCost({
    fromPlan: byId.get("high_press_343"),
    toPlan: byId.get("high_press_343"),
    coachSnapshot: coach
  });
  assert.equal(none.clarityCost, 0);
  assert.equal(none.settled, true);
});

check("treneren som forstår systemet betaler mindre for omstillingen", () => {
  const args = { fromPlan: byId.get("see_out_the_game"), toPlan: byId.get("all_out_attack"), eventsRemaining: 2 };
  const clueless = calculateSwitchCost({ ...args, coachSnapshot: { coachUnderstanding: 10, formationFamiliarity: 10 } });
  const sharp = calculateSwitchCost({ ...args, coachSnapshot: { coachUnderstanding: 95, formationFamiliarity: 95 } });
  assert.ok(sharp.clarityCost > clueless.clarityCost,
    `god trener (${sharp.clarityCost}) må betale mindre enn dårlig (${clueless.clarityCost})`);
});

check("sent bytte koster mer enn tidlig bytte", () => {
  const args = {
    fromPlan: byId.get("central_possession_4231"),
    toPlan: byId.get("all_out_attack"),
    coachSnapshot: { coachUnderstanding: 50, formationFamiliarity: 50 }
  };
  const early = calculateSwitchCost({ ...args, eventsRemaining: 3 });
  const late = calculateSwitchCost({ ...args, eventsRemaining: 0 });
  assert.ok(late.clarityCost < early.clarityCost,
    `sent (${late.clarityCost}) må koste mer enn tidlig (${early.clarityCost})`);
});

// ---------------------------------------------------------------------------
check("kampbildet leses av grepene, ikke av en resultattavle", () => {
  const flat = readGameState({ decisions: [] });
  assert.equal(flat.state, "level");
  const good = readGameState({ decisions: [{ effects: { momentumDelta: 3 } }] });
  assert.equal(good.state, "leading");
  const bad = readGameState({ decisions: [{ effects: { momentumDelta: -3 } }] });
  assert.equal(bad.state, "behind");
});

check("18 planer har kildebelagt mekanisme, risiko og konkret motgrep", () => {
  assert.equal(TACTICAL_SEQUENCES.length, 18);
  const vague = TACTICAL_SEQUENCES.filter(entry =>
    entry.counterCondition.trait === "tacticalComplexity");
  assert.ok(TACTICAL_SEQUENCES.every(entry =>
    entry.opponentCondition.trait !== entry.counterCondition.trait),
    "a known opponent trigger must not simultaneously define its counter; retain unknown scouting status");
  assert.deepEqual(vague, [], "a generic tactical-complexity score cannot establish a specific counter");
  const sources = new Set();
  for (const entry of TACTICAL_SEQUENCES) {
    assert.ok(entry.mechanism.length >= 75);
    assert.ok(entry.counterLogic.length >= 75);
    assert.ok(entry.failureMode.length >= 75);
    assert.ok(entry.observation.length >= 75);
    entry.principleSourceIds.forEach(id => sources.add(id));
    const originalPlan = byId.get(entry.tacticId);
    assert.equal(originalPlan?.coachingFocus, entry.observation);
  }
  assert.ok(sources.size >= 7, "coverage must span different phases, not one generic coaching page");
  const scouting = buildOpponentTacticalSequences({
    opponent: getHistoricalOpponentProfile("barcelona_2008_12_positional_play"),
    tactic: byId.get("central_possession_4231"),
    teamFit: { completeCount: 11, totalSlots: 11,
      metrics: { pressScore: 70, balanceScore: 70, buildUpScore: 70, depthScore: 70 },
      sourcedSkillTendencies: {}, assignments: [] }, tactics: plans
  });
  assert.ok(scouting[0].principleSources.length >= 2,
    "manager should be able to inspect the coaching references behind tactical advice");
});

check("en plan for et annet kampbilde blir sagt ifra om", () => {
  const seeOut = evaluatePlanForGameState(byId.get("see_out_the_game"), "behind");
  assert.equal(seeOut.fits, false);
  assert.ok(seeOut.note.includes("Lukk kampen"));
  assert.ok(seeOut.momentumDelta < 0);
  const chase = evaluatePlanForGameState(byId.get("chase_the_equaliser"), "behind");
  assert.equal(chase.fits, true);
  assert.ok(chase.momentumDelta > 0);
});

check("planen vurderes mot motstanderens historiske stil", () => {
  // Barcelona 2008-12 bygger kort — press skal lønne seg mot dem.
  const possessionSide = getHistoricalOpponentProfile("barcelona_2008_12_positional_play");
  assert.ok(possessionSide, "fant ikke motstanderprofilen");
  const press = evaluatePlanVsOpponent(byId.get("counter_press_recovery"), possessionSide,
    { tacticalProfile: { pressScore: 80 } });
  assert.ok(press.edge > 0, "documented pressing support must exploit short build-up");
  assert.ok(press.notes.length > 0);

  // Leicester 2015-16 lever på omstilling — en høy linje mot dem er dyrt.
  const counterSide = getHistoricalOpponentProfile("leicester_2015_16_direct_transition");
  const highLine = evaluatePlanVsOpponent(byId.get("all_out_attack"), counterSide);
  assert.ok(highLine.edge <= 0, "høy linje mot kontringslag skal ikke belønnes");
});


// Same tactical plan and same opponent, but a different ACTUAL team snapshot:
// a tactical weakness cannot be exploited without matching player roles,
// sourced strengths, relationships and formation-fit metrics.
check("motstandersvakheter krever faktisk rolle-, egenskaps- og formasjonsdekning", () => {
  const possession = getHistoricalOpponentProfile("barcelona_2008_12_positional_play");
  const plan = byId.get("counter_press_recovery");
  const pressStrength = evaluatePlanVsOpponent(plan, possession,
    { tacticalProfile: { pressScore: 74, depthScore: 75, widthScore: 75 } });
  const pressWeakness = evaluatePlanVsOpponent(plan, possession,
    { tacticalProfile: { pressScore: 35, depthScore: 75, widthScore: 75 } });
  assert.ok(pressStrength.edge > pressWeakness.edge,
    "strong press in real tactical snapshot must exploit short buildup more");
  assert.ok(pressWeakness.notes.some(note => note.includes("pressroller")),
    "a failed exploit must identify missing tactical support, not blame player talent");
  assert.equal(evaluatePlanVsOpponent(plan, possession).edge,
    evaluatePlanVsOpponent(plan, possession, { tacticalProfile: {} }).edge,
    "legacy and empty profiles must both stay neutral when no player support is documented");
  assert.ok(evaluatePlanVsOpponent(plan, possession).notes.some(note => note.includes("ukjent")),
    "missing team metrics must be identified as unknown, not inadequate players");

  const highLine = getHistoricalOpponentProfile("milan_1988_90_sacchi");
  const fast = byId.get("all_out_attack");
  const depthReady = evaluatePlanVsOpponent(fast, highLine,
    { tacticalProfile: { depthScore: 72, widthScore: 75, pressScore: 75 } });
  const depthMissing = evaluatePlanVsOpponent(fast, highLine,
    { tacticalProfile: { depthScore: 33, widthScore: 75, pressScore: 75 } });
  assert.ok(depthReady.edge > depthMissing.edge,
    "high defensive line must only yield bonus if runner roles provide actual depth");
  assert.ok(depthMissing.notes.some(note => note.includes("dybdetrussel")));

  // Isolate wing overload before the opponent's separate high-quality
  // defensive counter: otherwise 'width beats compactness' is a false rule.
  const compact = {
    ...getHistoricalOpponentProfile("inter_1960s_catenaccio"),
    defensiveStructure: 74
  };
  const wide = { ...byId.get("all_out_attack"), width: "wide" };
  const stretched = evaluatePlanVsOpponent(wide, compact,
    { tacticalProfile: { depthScore: 75, widthScore: 74, pressScore: 75 } });
  const narrow = evaluatePlanVsOpponent(wide, compact,
    { tacticalProfile: { depthScore: 75, widthScore: 34, pressScore: 75 } });
  assert.ok(stretched.edge > narrow.edge,
    "formation and wide role supply must unlock compact-block exploit");
  assert.ok(narrow.notes.some(note => note.includes("bredderoller")));
});

check("ukjente lagmetrikker gir aldri press-, dybde- eller breddebonus", () => {
  const cases = [
    {
      id: "press_build_up", metric: "pressScore",
      plan: byId.get("counter_press_recovery"),
      opponent: { styleTraits: { shortBuildUp: 80, highLine: 50,
        defensiveCompactness: 40, transitionThreat: 40, pressIntensity: 45 } }
    },
    {
      id: "runs_behind", metric: "depthScore",
      plan: byId.get("all_out_attack"),
      opponent: { styleTraits: { shortBuildUp: 40, highLine: 80,
        defensiveCompactness: 40, transitionThreat: 40, pressIntensity: 45 } }
    },
    {
      id: "stretch_compact", metric: "widthScore",
      plan: { ...byId.get("all_out_attack"), width: "wide" },
      opponent: { styleTraits: { shortBuildUp: 40, highLine: 40,
        defensiveCompactness: 80, transitionThreat: 40, pressIntensity: 45 } }
    }
  ];
  for (const { id, metric, plan, opponent } of cases) {
    const evaluate = (profile) =>
      evaluatePlanVsOpponent(plan, opponent, { tacticalProfile: profile });
    const unknown = evaluate({});
    const missingProfile = evaluatePlanVsOpponent(plan, opponent);
    const gap = evaluate({ [metric]: 59 });
    const ready = evaluate({ [metric]: 60 });
    assert.equal(unknown.opportunities.find((entry) => entry.id === id)?.readiness,
      "unknown", id + ": missing metric must be unknown");
    assert.equal(unknown.edge, gap.edge,
      id + ": absence must not grant more edge than documented insufficient support");
    assert.equal(missingProfile.edge, gap.edge,
      id + ": legacy preview must not assume tactical player abilities");
    assert.equal(ready.edge, gap.edge + 1,
      id + ": exactly one supported opportunity must give one bounded edge");
    assert.ok(unknown.notes.some((note) => note.includes("ukjent")),
      id + ": analysis must not diagnose undocumented players as weak");
    for (const invalid of [undefined, null, NaN, Infinity, -Infinity, "99"]) {
      const result = evaluate({ [metric]: invalid });
      assert.equal(result.edge, gap.edge,
        id + ": invalid/non-numeric metric must never give free tactical advantage");
      assert.equal(result.opportunities.find((entry) => entry.id === id)?.readiness,
        "unknown", id + ": invalid metric must remain unknown");
    }
  }
});

check("den samme matchup-forskjellen når kampmotorens xG", () => {
  const rival = getHistoricalOpponentProfile("barcelona_2008_12_positional_play");
  const start = (pressScore) => createMatchdaySession({
    teamFit: {
      teamScore: 72, completeCount: 11, totalSlots: 11,
      metrics: {
        balanceScore: 70, widthScore: 70, depthScore: 70,
        buildUpScore: 70, pressScore, restDefenseScore: 70
      },
      assignments: []
    },
    formation: { id: "modern_433", name: "Modern 4-3-3", slots: [] },
    tactic: byId.get("counter_press_recovery"),
    opponent: rival
  });
  const strong = start(72);
  const weak = start(32);
  assert.ok(strong.planMatchup.edge > weak.planMatchup.edge,
    "kickoff must evaluate actual role/formation-derived tactical profile");
  // Compare only the plan-specific advantage; raw press metrics also affect xG.
  const neutralMetrics = { ...weak.teamFitSnapshot.tacticalProfile,
    pressScore: strong.teamFitSnapshot.tacticalProfile.pressScore };
  const controlledWeak = {
    ...weak, teamFitSnapshot: { ...weak.teamFitSnapshot, tacticalProfile: neutralMetrics }
  };
  const strongXg = finalizeMatchdaySession(strong).expectedGoals;
  const unsupportedXg = finalizeMatchdaySession(controlledWeak).expectedGoals;
  assert.ok(strongXg.for > unsupportedXg.for,
    "source-supported exploit must flow into actual chance generation rather than UI copy");
  assert.ok(strongXg.against < unsupportedXg.against,
    "counterpress exploitation must also reduce opponent chances");
});

check("fire samvirkende trekk kan nøytraliseres av ett motgrep", () => {
  const originalOpponent = getHistoricalOpponentProfile("barcelona_2008_12_positional_play");
  const pressPlan = byId.get("counter_press_recovery");
  const ready = {
    pressScore: 74, balanceScore: 75, restDefenseScore: 70,
    depthScore: 69, widthScore: 66, buildUpScore: 67
  };
  const coordinated = evaluatePlanVsOpponent(pressPlan, originalOpponent,
    { tacticalProfile: ready });
  const chain = coordinated.combinations.find((entry) => entry.id === "coordinated_press_chain");
  assert.equal(chain.factors.length, 4, "press combination requires four separate tactical links");
  assert.ok(chain.factors.every((factor) => factor.status === "ready"));
  assert.equal(chain.status, "ready");
  assert.equal(chain.counter.status, "inactive");

  // One missing midfield balancing component removes the extra synergy,
  // but the separate first-line press can still work.
  const oneMissing = evaluatePlanVsOpponent(pressPlan, originalOpponent,
    { tacticalProfile: { ...ready, balanceScore: 39 } });
  assert.ok(coordinated.edge > oneMissing.edge,
    "four cooperating role units must beat the same press with one broken link");
  assert.equal(oneMissing.combinations[0].status, "partial");
  assert.equal(oneMissing.combinations[0].readyCount, 3);

  // One opponent trait is allowed to defeat the complete four-part mechanism.
  const oneCounter = { ...originalOpponent, pressResistance: 92 };
  const countered = evaluatePlanVsOpponent(pressPlan, oneCounter,
    { tacticalProfile: ready });
  assert.ok(countered.edge < oneMissing.edge,
    "single press-resistant escape must defeat even the complete four-part pressing chain");
  assert.equal(countered.combinations[0].status, "countered");
  assert.equal(countered.combinations[0].counter.status, "active");
  assert.ok(countered.notes.some((note) => note.includes("bryter den samlede fordelen")));

  // Missing source/context is UNKNOWN, not a made-up missing talent claim.
  const unknown = evaluatePlanVsOpponent(pressPlan, originalOpponent,
    { tacticalProfile: { pressScore: 74 } }).combinations[0];
  assert.equal(unknown.status, "unknown");
  assert.equal(unknown.readyCount, 1);
  const noScouting = evaluatePlanVsOpponent(pressPlan,
    { styleTraits: { shortBuildUp: 80 } }, { tacticalProfile: ready });
  const noScoutingCombo = noScouting.combinations.find((x) => x.id === "coordinated_press_chain");
  assert.equal(noScoutingCombo.status, "unknown_counter");
  assert.ok(noScouting.notes.some((note) => note.includes("ikke undersøkt")));
  const scouted = evaluatePlanVsOpponent(pressPlan,
    { styleTraits: { shortBuildUp: 80, pressIntensity: 30 }, pressResistance: 30 },
    { tacticalProfile: ready });
  assert.ok(scouted.edge > noScouting.edge, "undocumented opponent counter cannot yield synergy");


  // The same composition and single counter alter match chances, not merely text.
  const session = (opponent) => createMatchdaySession({
    teamFit: {
      teamScore: 72, completeCount: 11, totalSlots: 11,
      metrics: { ...ready, relationshipScore: 70 }, assignments: []
    },
    formation: { id: "modern_433", name: "Modern 4-3-3", slots: [] },
    tactic: pressPlan, opponent
  });
  const live = session(originalOpponent);
  const blocked = session(oneCounter);
  assert.ok(live.planMatchup.edge > blocked.planMatchup.edge);
  const liveExpected = finalizeMatchdaySession(live).expectedGoals;
  const blockedExpected = finalizeMatchdaySession(blocked).expectedGoals;
  assert.ok(liveExpected.for > blockedExpected.for,
    "four-part attack that survives the counter must generate more expected goals");
  assert.ok(liveExpected.against < blockedExpected.against,
    "blocked pressing chain must also expose more opposition chances");
  const analysis = buildOpponentTacticalOpportunities({
    opponent: oneCounter, tactic: pressPlan,
    teamFit: {
      completeCount: 11, totalSlots: 11, metrics: ready,
      assignments: [], sourcedSkillTendencies: {}
    }
  });
  assert.equal(analysis.find((entry) => entry.id === "press_build_up").readiness, "countered");
  assert.equal(analysis.find((entry) => entry.id === "press_build_up").combinations[0].factors.length, 4);
});

check("analyseavdelingen kobler motstandersvakhet til faktiske roller og kildebelegg", () => {
  const opponent = getHistoricalOpponentProfile("barcelona_2008_12_positional_play");
  const tactic = byId.get("counter_press_recovery");
  const ready = {
    completeCount: 11, totalSlots: 11,
    metrics: { pressScore: 74, depthScore: 68, widthScore: 62 },
    sourcedSkillTendencies: {
      pressScore: { bonus: 4, players: ["Kildebelagt press-spiller"] }
    },
    assignments: [{
      isComplete: true,
      player: { id: "press_1", name: "Kildebelagt press-spiller" },
      role: { id: "pressing_forward", name: "Pressende spiss" }
    }]
  };
  const supported = buildOpponentTacticalOpportunities({ opponent, tactic, teamFit: ready });
  const press = supported.find((entry) => entry.id === "press_build_up");
  assert.ok(press, "Barcelona style must expose short-build-up press");
  assert.equal(press.readiness, "ready");
  assert.equal(press.metricValue, 74);
  assert.deepEqual(press.documentedPlayers, ["Kildebelagt press-spiller"]);
  assert.deepEqual(press.supportingRoles.map(entry => entry.role), ["Pressende spiss"]);

  const noCoverage = buildOpponentTacticalOpportunities({
    opponent, tactic,
    teamFit: {
      ...ready,
      metrics: { ...ready.metrics, pressScore: 30 },
      sourcedSkillTendencies: {},
      assignments: []
    }
  }).find((entry) => entry.id === "press_build_up");
  assert.equal(noCoverage.readiness, "gap");
  assert.deepEqual(noCoverage.documentedPlayers, []);
  assert.deepEqual(noCoverage.supportingRoles, []);

  assert.deepEqual(buildOpponentTacticalOpportunities({
    opponent: { id: "generic", name: "Ukjent" }, tactic, teamFit: ready
  }), [], "generic club must not receive invented opponent vulnerabilities");

  const incomplete = buildOpponentTacticalOpportunities({
    opponent, tactic, teamFit: { ...ready, completeCount: 8 }
  }).find((entry) => entry.id === "press_build_up");
  assert.equal(incomplete.readiness, "incomplete");

  const workshop = createOpponentAnalysisWorkspace({
    fixture: { fixtureId: "round_1", opponent },
    formation: { name: "4-3-3" }, tactic, teamFit: ready
  });
  assert.equal(workshop.tacticalOpportunities[0].id, "press_build_up");
  assert.equal(workshop.tacticalOpportunities[0].readiness, "ready");
  assert.equal(workshop.ownPlan.formation, "4-3-3");
});

check("planlista sorteres etter hva som passer situasjonen", () => {
  const ranked = rankPlansForSituation(plans, {
    currentPlan: byId.get("central_possession_4231"),
    gameState: "behind",
    opponent: getHistoricalOpponentProfile("inter_1960s_catenaccio")
  });
  assert.equal(ranked.length, plans.length);
  assert.equal(ranked[0].isCurrent, true, "gjeldende plan skal stå først");
  const rest = ranked.slice(1);
  const firstMismatch = rest.findIndex((entry) => !entry.fitsGameState);
  if (firstMismatch >= 0) {
    rest.slice(firstMismatch).forEach((entry) => {
      assert.equal(entry.fitsGameState, false, "planer som passer bildet må stå før dem som ikke gjør det");
    });
  }
});

// ---------------------------------------------------------------------------
// Hele veien gjennom en kamp.
function buildSession(planId) {
  return createMatchdaySession({
    // Merk nøklene: motoren leser `*Score` (balanceScore, widthScore, ...).
    // Med `balance`/`width` ble hele metrikkbildet 0 og xG klemt i bunn.
    teamFit: {
      teamScore: 72,
      completeCount: 11,
      totalSlots: 11,
      metrics: {
        balanceScore: 70, widthScore: 68, depthScore: 66,
        buildUpScore: 71, pressScore: 69, restDefenseScore: 67
      },
      assignments: []
    },
    formation: { id: "modern_433", name: "Modern 4-3-3", slots: [] },
    tactic: byId.get(planId),
    opponent: getHistoricalOpponentProfile("milan_1988_90_sacchi"),
    coachContext: { coachUnderstanding: 60, formationFamiliarity: 55, tacticalLearningSpeed: 50, roleFitClarity: 55 }
  });
}

check("en ny sesjon starter med planen du valgte, og uten bytter", () => {
  const session = buildSession("central_possession_4231");
  assert.equal(session.selectedTacticId, "central_possession_4231");
  assert.deepEqual(session.planChanges, []);
  assert.equal(getMatchdayGameState(session).state, "level");
});

check("planbytte registreres på sesjonen uten å mutere den gamle", () => {
  const before = buildSession("central_possession_4231");
  const snapshot = JSON.stringify(before);
  const after = applyMatchPlanChange(before, byId.get("chase_the_equaliser"));
  assert.equal(JSON.stringify(before), snapshot, "motoren skal ikke mutere sesjonen den fikk");
  assert.equal(after.planChanges.length, 1);
  assert.equal(after.selectedTacticId, "chase_the_equaliser");
  assert.equal(after.activePlanSnapshot.id, "chase_the_equaliser");
  const change = after.planChanges[0];
  assert.equal(change.fromPlanId, "central_possession_4231");
  assert.equal(change.toPlanId, "chase_the_equaliser");
  assert.ok(change.distance > 0);
  assert.ok(change.feedback.length > 10, "byttet må forklare seg");
  assert.ok(change.effects.tacticalClarityDelta < 0, "omstillingen må koste klarhet");
});

check("bytte til samme plan gjør ingenting", () => {
  const session = buildSession("high_press_343");
  const same = applyMatchPlanChange(session, byId.get("high_press_343"));
  assert.equal(same, session);
  assert.equal(same.planChanges.length, 0);
});

check("planbytte regner om seks taktiske lagdimensjoner før neste kampperiode", () => {
  const original = buildSession("patient_build_up");
  assert.deepEqual(original.tacticSnapshot.gameStates,
    byId.get("patient_build_up").gameStates,
    "kickoff must persist the tactic's intended match states");
  const previous = structuredClone(original.teamFitSnapshot.tacticalProfile);
  const currentTeamFit = { metrics: {
    balanceScore: 68, widthScore: 68, depthScore: 62,
    buildUpScore: 77, pressScore: 55, restDefenseScore: 72
  } };
  const nextTeamFit = { metrics: {
    balanceScore: 60, widthScore: 80, depthScore: 76,
    buildUpScore: 60, pressScore: 86, restDefenseScore: 58
  } };
  const nextPlan = byId.get("counter_press_recovery");
  const switched = applyMatchPlanChange(original, nextPlan, {
    currentTeamFit, nextTeamFit
  });
  const expected = { ...previous };
  Object.keys(currentTeamFit.metrics).forEach((key) => {
    expected[key] = Math.max(0, Math.min(100,
      previous[key] + nextTeamFit.metrics[key] - currentTeamFit.metrics[key]));
  });
  assert.deepEqual(switched.teamFitSnapshot.tacticalProfile, expected);
  assert.deepEqual(original.teamFitSnapshot.tacticalProfile, previous,
    "tactic change must not mutate a previously played period or save");
  assert.equal(switched.planMatchup.edge,
    evaluatePlanVsOpponent(nextPlan, switched.opponent, {
      tacticalProfile: expected
    }).edge);
  const beforeScore = scorePlanNow(byId.get("patient_build_up"), {
    gameState: "level", opponent: original.opponent, tacticalProfile: previous
  });
  const afterScore = scorePlanNow(nextPlan, {
    gameState: "level", opponent: original.opponent, tacticalProfile: expected
  });
  const improvement = Math.round((afterScore - beforeScore)) / 100;
  assert.equal(switched.planChanges[0].improvement, improvement,
    "switch improvement must use old plan+old role fit vs new plan+new role fit");

  assert.deepEqual(switched.activePlanSnapshot.gameStates, nextPlan.gameStates,
    "follow-up plan change must keep full game-state information");
  // Historic saves may lack gameStates. The app supplies the current canonical
  // plan so the first switch after restore cannot gain 0.9 fake improvement.
  const oldSave = {
    ...original,
    tacticSnapshot: { ...original.tacticSnapshot, gameStates: undefined }
  };
  const resumed = applyMatchPlanChange(oldSave, nextPlan, {
    currentTeamFit, nextTeamFit,
    currentPlanData: byId.get("patient_build_up")
  });
  assert.equal(resumed.planChanges[0].improvement,
    switched.planChanges[0].improvement,
    "restored old sessions must not receive a free tactical improvement");

  // Existing stored matches or direct engine consumers without new inputs
  // keep the legacy snapshot rather than hallucinating missing role scores.
  const legacy = applyMatchPlanChange(original, nextPlan);
  assert.deepEqual(legacy.teamFitSnapshot.tacticalProfile, previous);

  // A second tactical change is relative to the current on-field profile,
  // so flipping back does not stack a bogus permanent tactical bonus.
  const restored = applyMatchPlanChange(switched, byId.get("patient_build_up"), {
    currentTeamFit: nextTeamFit, nextTeamFit: currentTeamFit
  });
  assert.deepEqual(restored.teamFitSnapshot.tacticalProfile, previous);

  const played = advanceMatchClock(original);
  const revised = applyMatchPlanChange(played, nextPlan, {
    currentTeamFit, nextTeamFit
  });
  assert.deepEqual(revised.timeline, played.timeline,
    "tactic switch may not rewrite historical match periods");
});

check("flere bytter i samme kamp stables", () => {
  let session = buildSession("central_possession_4231");
  session = applyMatchPlanChange(session, byId.get("high_press_343"));
  session = applyMatchPlanChange(session, byId.get("see_out_the_game"));
  assert.equal(session.planChanges.length, 2);
  assert.equal(session.planChanges[0].toPlanId, "high_press_343");
  assert.equal(session.planChanges[1].fromPlanId, "high_press_343");
  assert.equal(session.planChanges[1].toPlanId, "see_out_the_game");
});

check("byttet havner i kampresultatet og i rapporten", () => {
  const plain = finalizeMatchdaySession(buildSession("central_possession_4231"));
  const switched = finalizeMatchdaySession(
    applyMatchPlanChange(buildSession("central_possession_4231"), byId.get("all_out_attack"))
  );
  assert.equal(plain.planChanges.length, 0);
  assert.equal(switched.planChanges.length, 1);
  assert.equal(switched.activePlanSnapshot.id, "all_out_attack");
  // Omstillingen må faktisk endre regnestykket, ikke bare stå i loggen.
  assert.notDeepEqual(plain.decisionTotals, switched.decisionTotals);
  assert.ok(switched.decisionTotals.tacticalClarityDelta < 0);
});

check("en ferdigspilt kamp tar ikke imot flere planbytter", () => {
  const session = { ...buildSession("high_press_343"), phase: "resolved" };
  const after = applyMatchPlanChange(session, byId.get("see_out_the_game"));
  assert.equal(after, session);
});

check("motoren er deterministisk", () => {
  const a = applyMatchPlanChange(buildSession("central_possession_4231"), byId.get("all_out_attack"));
  const b = applyMatchPlanChange(buildSession("central_possession_4231"), byId.get("all_out_attack"));
  assert.equal(JSON.stringify(a.planChanges), JSON.stringify(b.planChanges));
});

check("planene normaliseres trygt", () => {
  assert.equal(normalizeMatchPlan(null), null);
  const safe = normalizeMatchPlan({ id: "x" });
  assert.equal(safe.intensity, 60);
  assert.deepEqual(safe.gameStates, []);
  assert.ok(MATCH_PLAN_VERSION.startsWith("historygo-football-manager."));
});


// ---------------------------------------------------------------------------
// Tre spørsmål som avdekket ekte hull: står planen i forhold til motstanderen,
// svarer motstanderen, og lønner det seg å rette opp et dårlig kampbilde?
// ---------------------------------------------------------------------------
check("planen du VELGER teller mot motstanderen fra avspark", () => {
  // Før: matchupen mot motstanderen slo bare inn hvis du tilfeldigvis byttet
  // plan underveis. Lot du planen stå, var valget gratis.
  const shortBuildUpSide = getHistoricalOpponentProfile("barcelona_2008_12_positional_play");
  const build = (planId) => createMatchdaySession({
    teamFit: {
      teamScore: 72, completeCount: 11, totalSlots: 11,
      metrics: { balanceScore: 70, widthScore: 68, depthScore: 66, buildUpScore: 71, pressScore: 69, restDefenseScore: 67 },
      assignments: []
    },
    formation: { id: "modern_433", name: "Modern 4-3-3", slots: [] },
    tactic: byId.get(planId),
    opponent: shortBuildUpSide,
    coachContext: { coachUnderstanding: 60, formationFamiliarity: 55 }
  });

  const pressing = build("counter_press_recovery");
  assert.equal(pressing.tacticSnapshot.defensiveLine,
    byId.get("counter_press_recovery").defensiveLine,
    "defensive line must survive saved tactic snapshot and opponent adaptation");
  assert.ok(pressing.planMatchup, "sesjonen må bære planens matchup");
  assert.ok(pressing.planMatchup.edge > 0, "press mot kort oppbygging må være gunstig");

  const pressResult = finalizeMatchdaySession(pressing);
  const patientResult = finalizeMatchdaySession(build("patient_build_up"));
  assert.notDeepEqual(pressResult.expectedGoals, patientResult.expectedGoals,
    "planvalget må gi utslag i xG uten at man bytter");
  assert.ok(pressResult.expectedGoals.for > patientResult.expectedGoals.for,
    "planen som treffer motstanderen må gi mer trussel");
  assert.ok(pressResult.expectedGoals.against < patientResult.expectedGoals.against);
});

check("motstanderen svarer på kampbildet", () => {
  assert.equal(deriveOpponentAdjustment("level"), null, "et jevnt bilde gir ingen grunn til å justere");
  const pushUp = deriveOpponentAdjustment("leading");
  assert.equal(pushUp.id, "push_up", "styrer du bildet, må de ta sjansen");
  const sitBack = deriveOpponentAdjustment("behind");
  assert.equal(sitBack.id, "sit_back", "leder de, sikrer de det de har");
  // Samme justering skjer bare én gang.
  assert.equal(deriveOpponentAdjustment("leading", { alreadyAdjusted: ["push_up"] }), null);
});

check("justeringen endrer motstanderen uten å mutere profilen", () => {
  const base = getHistoricalOpponentProfile("inter_1960s_catenaccio");
  const before = JSON.stringify(base);
  const shifted = applyOpponentAdjustment(base, deriveOpponentAdjustment("leading"));
  assert.equal(JSON.stringify(base), before, "motstanderprofilen skal ikke muteres");
  assert.ok(shifted.styleTraits.pressIntensity > base.styleTraits.pressIntensity);
  assert.ok(shifted.styleTraits.highLine > base.styleTraits.highLine);
  assert.equal(shifted.adjustmentId, "push_up");
});

check("planen din måles på nytt når motstanderen har justert seg", () => {
  const session = buildSession("patient_build_up");
  // Kampen glipper for dem: momentum i din favør.
  const leading = { ...session, decisions: [{ effects: { momentumDelta: 3 } }] };
  const adapted = applyOpponentAdaptation(leading);
  assert.notEqual(adapted, leading, "bildet gir grunn til justering");
  assert.equal(adapted.opponentAdjustments.length, 1);
  assert.ok(adapted.opponentAdjustments[0].note.length > 20, "justeringen må forklares");
  // Høyere press skaper både en fare og et rom bak presset. Kvaliteten i
  // vår faktiske oppbygging og støtteroller, ikke en universell minusregel,
  // avgjør om tredjemann kan spille forbi det nye presset.
  const expected = evaluatePlanVsOpponent(
    byId.get("patient_build_up"), adapted.opponent,
    { tacticalProfile: adapted.teamFitSnapshot.tacticalProfile }
  );
  assert.deepEqual(adapted.planMatchup, expected,
    "motstanderjusteringen må beregnes fra de nye stiltrekkene og dagens lagfit");
  const exposed = { ...adapted.teamFitSnapshot.tacticalProfile, buildUpScore: 30 };
  const noEscape = evaluatePlanVsOpponent(
    byId.get("patient_build_up"), adapted.opponent, { tacticalProfile: exposed }
  );
  assert.ok(noEscape.edge <= adapted.planMatchup.edge,
    "et lag som mangler oppbyggingsstøtte skal ikke hente samme gevinst fra høyere press");
  // Og den skjer bare én gang per type.
  assert.equal(applyOpponentAdaptation(adapted), adapted);
});

check("å rette opp et dårlig kampbilde lønner seg", () => {
  const opponent = getHistoricalOpponentProfile("leicester_2015_16_direct_transition");
  const struggling = {
    decisions: [{ effects: { momentumDelta: -4, riskDelta: 2 } }],
    coachSnapshot: { coachUnderstanding: 60, formationFamiliarity: 55 },
    opponent,
    events: [1, 2, 3]
  };
  const rescue = createPlanChange({
    fromPlan: byId.get("patient_build_up"),
    toPlan: byId.get("chase_the_equaliser"),
    session: struggling, opponent, eventsRemaining: 2
  });
  const wrong = createPlanChange({
    fromPlan: byId.get("patient_build_up"),
    toPlan: byId.get("see_out_the_game"),
    session: struggling, opponent, eventsRemaining: 2
  });

  assert.ok(rescue.improvement > 0, "riktig grep må registreres som en forbedring");
  assert.equal(rescue.tone, "positive");
  const rescueNet = rescue.effects.momentumDelta + rescue.effects.tacticalClarityDelta;
  const wrongNet = wrong.effects.momentumDelta + wrong.effects.tacticalClarityDelta;
  assert.ok(rescueNet > 0, `redningen må lønne seg netto (fikk ${rescueNet})`);
  assert.ok(rescueNet > wrongNet, "riktig grep må slå feil grep");
  assert.ok(rescue.rescueBonus > 0, "dyp trøbbel skal gi en redningsbonus");
});

check("samme grep er verdt mer når kampen glipper enn når alt flyter", () => {
  const opponent = getHistoricalOpponentProfile("leicester_2015_16_direct_transition");
  const make = (momentum) => createPlanChange({
    fromPlan: byId.get("patient_build_up"),
    toPlan: byId.get("chase_the_equaliser"),
    session: {
      decisions: [{ effects: { momentumDelta: momentum } }],
      coachSnapshot: { coachUnderstanding: 60, formationFamiliarity: 55 },
      opponent, events: [1, 2, 3]
    },
    opponent, eventsRemaining: 2
  });
  const deepTrouble = make(-5);
  const mildTrouble = make(-2);
  assert.ok(deepTrouble.rescueBonus > mildTrouble.rescueBonus,
    "jo dypere trøbbel, jo mer er den riktige lesningen verdt");
});

check("å bytte bort en plan som passet bedre straffes", () => {
  const opponent = getHistoricalOpponentProfile("milan_1988_90_sacchi");
  const downgrade = createPlanChange({
    fromPlan: byId.get("chase_the_equaliser"),
    toPlan: byId.get("see_out_the_game"),
    session: {
      decisions: [{ effects: { momentumDelta: -4 } }],
      coachSnapshot: { coachUnderstanding: 60, formationFamiliarity: 55 },
      opponent, events: [1, 2, 3]
    },
    opponent, eventsRemaining: 1
  });
  assert.ok(downgrade.improvement < 0, "å forlate en plan som passet må telle negativt");
  assert.equal(downgrade.tone, "negative");
  assert.ok(downgrade.feedback.includes("bytter bort"));
});

check("scorePlanNow rangerer planer i en gitt situasjon", () => {
  const opponent = getHistoricalOpponentProfile("leicester_2015_16_direct_transition");
  const chasing = scorePlanNow(byId.get("chase_the_equaliser"), { gameState: "behind", opponent });
  const closing = scorePlanNow(byId.get("see_out_the_game"), { gameState: "behind", opponent });
  assert.ok(chasing > closing, "å jage utligning må slå å lukke kampen når du er under");
});

check("motstanderens justeringer havner i sluttrapporten", () => {
  let session = buildSession("high_press_343");
  session = { ...session, decisions: [{ effects: { momentumDelta: 3 } }] };
  session = applyOpponentAdaptation(session);
  const report = finalizeMatchdaySession(session);
  assert.equal(report.opponentAdjustments.length, 1);
  assert.ok(report.opponentAdjustments[0].label.length > 3);
});


// ---------------------------------------------------------------------------
// Kampklokka: ekte løpende stilling gjennom kampen.
// ---------------------------------------------------------------------------
function playFullMatch(planId, { opponent } = {}) {
  let session = buildSession(planId);
  if (opponent) session = { ...session, opponent };
  const total = session.events.length + 1;
  session = advanceMatchClock(session);           // avspark -> hendelse 1
  for (let i = 0; i < session.events.length; i += 1) {
    session = { ...session, phase: `event_${i + 1}` };
    session = advanceMatchClock(session);
  }
  return { session, total };
}

check("kampen spilles periode for periode, med stilling underveis", () => {
  const before = buildSession("central_possession_4231");
  assert.deepEqual(before.score, { for: 0, against: 0 }, "0-0 før avspark");
  assert.deepEqual(before.timeline, []);

  const first = advanceMatchClock(before);
  assert.notEqual(first, before, "avspark må spille første periode");
  assert.equal(first.timeline.length, 1);
  assert.ok(first.timeline[0].minute > 0 && first.timeline[0].minute < 90);
  assert.ok(first.timeline[0].note.length > 5, "perioden må forklare seg");
  assert.deepEqual(first.score, {
    for: first.timeline[0].goalsFor,
    against: first.timeline[0].goalsAgainst
  });
  // Motoren muterer ikke sesjonen den fikk.
  assert.deepEqual(before.timeline, []);
});

check("klokka stopper ved full tid", () => {
  const { session, total } = playFullMatch("central_possession_4231");
  assert.equal(session.timeline.length, total, `forventet ${total} perioder`);
  assert.equal(advanceMatchClock(session), session, "ingen perioder igjen");
});

check("stillingen er summen av periodene", () => {
  const { session } = playFullMatch("high_press_343");
  const sumFor = session.timeline.reduce((n, e) => n + e.goalsFor, 0);
  const sumAgainst = session.timeline.reduce((n, e) => n + e.goalsAgainst, 0);
  assert.deepEqual(session.score, { for: sumFor, against: sumAgainst });
  // Hver tidslinjepost bærer stillingen slik den var da.
  let running = { for: 0, against: 0 };
  session.timeline.forEach((entry) => {
    running = { for: running.for + entry.goalsFor, against: running.against + entry.goalsAgainst };
    assert.deepEqual(entry.scoreAfter, running, `stillingen i ${entry.minute}' stemmer ikke`);
  });
});

check("sluttresultatet ER stillingen du så underveis", () => {
  // Å rulle et nytt sluttresultat oppå ville gjort den løpende stillingen til
  // en løgn: manageren så 2-1 og fikk 0-3 i rapporten.
  const { session } = playFullMatch("central_possession_4231");
  const report = finalizeMatchdaySession(session);
  assert.deepEqual(report.score, session.score);
  assert.equal(report.timeline.length, session.timeline.length);
  const expected = report.score.for > report.score.against
    ? "win" : report.score.for < report.score.against ? "loss" : "draw";
  assert.equal(report.outcome, expected);
});

check("en kamp uten klokke får fortsatt et resultat (bakoverkompatibelt)", () => {
  const report = finalizeMatchdaySession(buildSession("high_press_343"));
  assert.ok(Number.isFinite(report.score.for) && Number.isFinite(report.score.against));
  assert.deepEqual(report.timeline, []);
});

check("«du ligger under» betyr at du faktisk ligger under", () => {
  const base = buildSession("central_possession_4231");
  const behind = { ...base, timeline: [{ minute: 18 }], score: { for: 0, against: 1 } };
  assert.equal(readGameState(behind).state, "behind");
  assert.equal(readGameState(behind).scoreKnown, true);
  assert.deepEqual(readGameState(behind).score, { for: 0, against: 1 });

  const leading = { ...base, timeline: [{ minute: 18 }], score: { for: 2, against: 1 } };
  assert.equal(readGameState(leading).state, "leading");

  // Står det likt, er det spillet som forteller hvor kampen bærer.
  const levelButSinking = {
    ...base, timeline: [{ minute: 18 }], score: { for: 1, against: 1 },
    decisions: [{ effects: { momentumDelta: -3 } }]
  };
  assert.equal(readGameState(levelButSinking).state, "level",
    "a 1-1 score may feel difficult but is not a goal deficit");
  assert.equal(readGameState(levelButSinking).label, "Jevnt – de har taket");
});

check("etiketten lyver aldri mot resultattavla", () => {
  // «Du leder 1–1» sto en gang rett ved siden av stillingen 1–1. Går spillet
  // din vei uten at tavla viser det, må etiketten si nettopp det.
  const t = [{ minute: 18 }];
  const levelButOnTop = readGameState({
    timeline: t, score: { for: 1, against: 1 }, decisions: [{ effects: { momentumDelta: 3 } }]
  });
  assert.equal(levelButOnTop.state, "level");
  assert.ok(levelButOnTop.label.startsWith("Jevnt"), `fikk «${levelButOnTop.label}» ved 1-1`);
  assert.ok(!levelButOnTop.label.includes("Du leder"));
  assert.equal(levelButOnTop.label, "Jevnt – du har taket");

  const actuallyLeading = readGameState({ timeline: t, score: { for: 2, against: 1 }, decisions: [] });
  assert.equal(actuallyLeading.label, "Du leder");
  const actuallyBehind = readGameState({ timeline: t, score: { for: 0, against: 2 }, decisions: [] });
  assert.equal(actuallyBehind.label, "Du ligger under");
});

check("planvalget følger den ekte stillingen", () => {
  // Ligger du under, skal «Jag utligningen» passe og «Lukk kampen» ikke.
  const base = buildSession("central_possession_4231");
  const behind = { ...base, timeline: [{ minute: 18 }], score: { for: 0, against: 2 } };
  const state = readGameState(behind).state;
  assert.equal(state, "behind");
  assert.equal(evaluatePlanForGameState(byId.get("chase_the_equaliser"), state).fits, true);
  assert.equal(evaluatePlanForGameState(byId.get("see_out_the_game"), state).fits, false);
  for (const score of [{ for: 1, against: 1 }, { for: 2, against: 1 }]) {
    const tiedOrLeading = { ...behind, score,
      decisions: [{ effects: { momentumDelta: -4 } }] };
    const actualState = readGameState(tiedOrLeading).state;
    assert.notEqual(actualState, "behind", "negative momentum is not a deficit");
    assert.equal(evaluatePlanForGameState(byId.get("chase_the_equaliser"), actualState).fits, false);
    assert.ok(scorePlanNow(byId.get("chase_the_equaliser"), {
      gameState: actualState, opponent: behind.opponent
    }) < scorePlanNow(byId.get("chase_the_equaliser"), {
      gameState: "behind", opponent: behind.opponent
    }), "chasing a non-existent deficit cannot receive the score-state reward");
  }
});

check("motstanderen svarer på den ekte stillingen", () => {
  const base = buildSession("high_press_343");
  // Du leder 2-0: de må ta sjansen.
  const leading = { ...base, timeline: [{ minute: 18 }], score: { for: 2, against: 0 } };
  const adapted = applyOpponentAdaptation(leading);
  assert.equal(adapted.opponentAdjustments[0].id, "push_up");
  // Du ligger under 0-2: de sikrer det de har.
  const behind = { ...base, timeline: [{ minute: 18 }], score: { for: 0, against: 2 } };
  assert.equal(applyOpponentAdaptation(behind).opponentAdjustments[0].id, "sit_back");
});

check("tidlige grep teller i flere perioder enn sene", () => {
  // Et grep som løfter xG tidlig får virke gjennom resten av kampen; det samme
  // grepet i siste periode rekker bare å påvirke sluttminuttene.
  const boost = { effects: { xgDeltaFor: 1.2, momentumDelta: 2 } };
  let early = buildSession("central_possession_4231");
  early = { ...early, decisions: [boost] };
  const earlySegments = [];
  for (let i = 0; i <= early.events.length; i += 1) {
    early = advanceMatchClock(early);
    earlySegments.push(early.timeline[early.timeline.length - 1].expectedGoals.for);
  }
  let late = buildSession("central_possession_4231");
  const lateSegments = [];
  for (let i = 0; i <= late.events.length; i += 1) {
    if (i === late.events.length) late = { ...late, decisions: [boost] };
    late = advanceMatchClock(late);
    lateSegments.push(late.timeline[late.timeline.length - 1].expectedGoals.for);
  }
  const earlyTotal = earlySegments.reduce((a, b) => a + b, 0);
  const lateTotal = lateSegments.reduce((a, b) => a + b, 0);
  assert.ok(earlyTotal > lateTotal,
    `tidlig grep (${earlyTotal.toFixed(2)}) må gi mer enn sent (${lateTotal.toFixed(2)})`);
});


// ---------------------------------------------------------------------------
// Minutt for minutt.
// ---------------------------------------------------------------------------
check("kampen logges minutt for minutt, ikke bare i perioder", () => {
  const { session } = playFullMatch("central_possession_4231");
  assert.ok(Array.isArray(session.minuteLog), "sesjonen må ha en minuttlogg");
  assert.ok(session.minuteLog.length >= session.timeline.length,
    "minuttloggen må være finere enn periodelista");
  session.minuteLog.forEach((entry) => {
    assert.ok(entry.minute >= 1 && entry.minute <= 90, `minutt utenfor kampen: ${entry.minute}`);
    assert.ok(["goal", "chance", "decision", "plan", "opponent", "manager"].includes(entry.type),
      `ukjent type ${entry.type}`);
    assert.ok(entry.scoreAfter && Number.isFinite(entry.scoreAfter.for));
  });
});

check("målene faller ut av sjansene, ikke ved siden av dem", () => {
  // Før ble målene rullet direkte fra xG og sjansene fantes ikke. Nå må hvert
  // mål i loggen svare til en sjanse som gikk inn.
  const { session } = playFullMatch("high_press_343");
  const goalsFor = session.minuteLog.filter((e) => e.type === "goal" && e.side === "for").length;
  const goalsAgainst = session.minuteLog.filter((e) => e.type === "goal" && e.side === "against").length;
  assert.equal(goalsFor, session.score.for, "mål i loggen må stemme med stillingen");
  assert.equal(goalsAgainst, session.score.against);
});

check("stillingen i loggen er riktig ved hvert mål", () => {
  const { session } = playFullMatch("wide_fast_433");
  let running = { for: 0, against: 0 };
  [...session.minuteLog].sort((a, b) => a.minute - b.minute).forEach((entry) => {
    if (entry.type === "goal") {
      if (entry.side === "for") running.for += 1; else running.against += 1;
      assert.deepEqual(entry.scoreAfter, running, `feil stilling i ${entry.minute}'`);
    }
  });
  assert.deepEqual(session.score, running);
});

check("minuttene går framover gjennom kampen", () => {
  const { session } = playFullMatch("central_possession_4231");
  const minutes = session.minuteLog.map((e) => e.minute);
  const sorted = [...minutes].sort((a, b) => a - b);
  assert.deepEqual(minutes, sorted, "loggen må være kronologisk");
  // Kampen skal dekke mer enn bare de siste minuttene.
  if (minutes.length > 1) {
    assert.ok(minutes[minutes.length - 1] - minutes[0] > 20,
      `kampen dekker bare ${minutes[0]}'-${minutes[minutes.length - 1]}'`);
  }
});

check("en sjanse som ikke går inn blir forklart", () => {
  const { session } = playFullMatch("wide_fast_433");
  session.minuteLog.filter((e) => e.type === "chance").forEach((entry) => {
    assert.ok(entry.detail && entry.detail.length > 3, `sjanse uten forklaring i ${entry.minute}'`);
    assert.notEqual(entry.detail, "MÅL");
  });
});

check("managergrep og motstanderens svar står i samme spor", () => {
  let session = buildSession("central_possession_4231");
  session = advanceMatchClock(session);
  session = logMatchMoment(session, { type: "decision", side: "for", detail: "Ditt grep: Press høyere" });
  const withMove = session.minuteLog.filter((e) => e.type === "decision");
  assert.equal(withMove.length, 1);
  assert.ok(withMove[0].detail.includes("Press høyere"));
  assert.ok(withMove[0].minute >= 1 && withMove[0].minute <= 90);

  // En faktisk ledelse etter avspark, ikke bare positivt momentum ved 0-0,
  // utløser motstanderens justering og en egen hendelse i minuttloggen.
  const leading = { ...session, score: { for: 2, against: 1 },
    decisions: [{ effects: { momentumDelta: 3 } }] };
  const adapted = applyOpponentAdaptation(leading);
  const oppEntries = adapted.minuteLog.filter((e) => e.type === "opponent");
  assert.equal(oppEntries.length, 1);
  assert.ok(oppEntries[0].detail.length > 3);
});

check("flere hendelser rundt samme pause klumper seg ikke på ett minutt", () => {
  // Grep, planbytte og motstanderens svar skjer i samme pause. Uten forskyvning
  // sto alle tre på 45' og rekkefølgen ble uleselig.
  let session = buildSession("central_possession_4231");
  session = advanceMatchClock(session);
  // An actual lead, not merely positive momentum at 1-1, justifies the
  // opponent's "push up" reaction in this deliberately constructed scenario.
  session = { ...session, score: { for: 2, against: 1 },
    decisions: [{ effects: { momentumDelta: 3 } }] };
  session = applyOpponentAdaptation(session);
  session = applyMatchPlanChange(session, byId.get("all_out_attack"));
  session = logMatchMoment(session, { type: "decision", side: "for", detail: "Ditt grep: Press høyere" });

  const moments = session.minuteLog.filter((e) => ["decision", "plan", "opponent"].includes(e.type));
  assert.equal(moments.length, 3);
  const minutes = moments.map((e) => e.minute);
  assert.equal(new Set(minutes).size, minutes.length, `klumpet: ${minutes.join(", ")}`);
  assert.deepEqual(minutes, [...minutes].sort((a, b) => a - b), "rekkefølgen må være kronologisk");
  minutes.forEach((m) => assert.ok(m >= 1 && m <= 90));
});

check("en bom blir forklart på flere måter", () => {
  // Én variant om og om igjen leser som en bug. Over mange kamper må
  // forklaringene variere.
  const seen = new Set();
  for (let i = 0; i < 30; i += 1) {
    const { session } = playFullMatch("wide_fast_433");
    session.minuteLog.filter((e) => e.type === "chance").forEach((e) => seen.add(e.detail));
  }
  assert.ok(seen.size >= 3, `bare ${seen.size} ulike forklaringer: ${[...seen].join(", ")}`);
});

check("planbytte står i minuttloggen", () => {
  let session = buildSession("central_possession_4231");
  session = advanceMatchClock(session);
  session = applyMatchPlanChange(session, byId.get("all_out_attack"));
  const planEntries = session.minuteLog.filter((e) => e.type === "plan");
  assert.equal(planEntries.length, 1);
  assert.ok(planEntries[0].detail.includes("Alt frem"));
});

check("sesjonen bærer det avspillingen trenger", () => {
  // UI-et avdekker kampen minutt for minutt. Da må motoren fortelle hvor
  // perioden slutter, og hvor langt manageren har sett.
  const session = buildSession("central_possession_4231");
  assert.equal(session.liveMinute, 0, "kampen starter usett");
  const played = advanceMatchClock(session);
  const last = played.timeline[played.timeline.length - 1];
  assert.ok(last.range && Number.isFinite(last.range.from) && Number.isFinite(last.range.to),
    "perioden må oppgi sitt minuttspenn");
  assert.ok(last.range.to > last.range.from);
  assert.ok(last.range.to <= 90);
  // Alle minuttene i perioden ligger innenfor spennet.
  played.minuteLog.forEach((entry) => {
    assert.ok(entry.minute >= last.range.from && entry.minute <= last.range.to,
      `${entry.minute}' utenfor ${last.range.from}-${last.range.to}`);
  });
});

check("periodene dekker hele kampen uten hull", () => {
  const { session } = playFullMatch("high_press_343");
  const ranges = session.timeline.map((t) => t.range);
  assert.equal(ranges[0].from, 1, "kampen må starte i 1. minutt");
  assert.equal(ranges[ranges.length - 1].to, 90, "kampen må gå til 90.");
  for (let i = 1; i < ranges.length; i += 1) {
    assert.equal(ranges[i].from, ranges[i - 1].to + 1,
      `hull mellom ${ranges[i - 1].to}' og ${ranges[i].from}'`);
  }
});

check("minuttloggen følger med i sluttrapporten", () => {
  const { session } = playFullMatch("high_press_343");
  const report = finalizeMatchdaySession(session);
  assert.equal(report.minuteLog.length, session.minuteLog.length);
  const reportGoals = report.minuteLog.filter((e) => e.type === "goal").length;
  assert.equal(reportGoals, report.score.for + report.score.against);
});

check("taktiske kampmomenter: 18 planer med gjenvinning, brutt press og kontring", () => {
  for (const pattern of TACTICAL_SEQUENCES) {
    const steps = pattern.moves.map((action) => ({ action, result: "available" }));
    const ready = {
      id: pattern.tacticId, title: pattern.title, phase: pattern.phase,
      ready: true, status: "advantage",
      liveExchange: { status: "advantage", cause: "Mulig ledig rom", steps }
    };
    const controlled = {
      ...ready, status: "countered",
      liveExchange: {
        status: "countered", cause: "Motsatt lag dekker neste ledd",
        steps: steps.map((step, index) => ({
          ...step, result: index >= 2 ? "blocked" : "available"
        })),
        failureConsequence: "Nytt angrep imot"
      }
    };
    const session = (entry) => ({
      selectedTacticId: pattern.tacticId,
      activePlanSnapshot: { id: pattern.tacticId },
      planMatchup: { sequences: [entry] }
    });
    const positive = deriveTacticalChanceMoment(session(ready), { side: "for" });
    const negative = deriveTacticalChanceMoment(session(controlled), { side: "against" });
    assert.ok(positive, pattern.tacticId + " missing recovery/breakthrough story");
    assert.ok(negative, pattern.tacticId + " missing turnover/press break story");
    assert.equal(positive.steps.length, 4);
    assert.equal(negative.steps.filter((step) => step.outcome === "blocked").length, 2);
    assert.equal(negative.keyAction, pattern.moves[2]);
    assert.equal(positive.xgDelta, 0);
    assert.equal(negative.xgDelta, 0);
    assert.equal(positive.observed, false);
    assert.equal(negative.observed, false);
    assert.equal(deriveTacticalChanceMoment(session(ready), { side: "against" }), null);
    assert.equal(deriveTacticalChanceMoment(session(controlled), { side: "for" }), null);
    assert.equal(deriveTacticalChanceMoment(session({ ...ready, ready: false }), { side: "for" }), null);
    assert.equal(deriveTacticalChanceMoment(session({ ...ready, liveExchange: null }), { side: "for" }), null);
    const candidates = [
      { side: "against", quality: 0.1, scored: false },
      { side: "for", quality: 0.2, scored: true },
      { side: "for", quality: 0.3, scored: false }
    ];
    const snapshot = JSON.stringify(candidates);
    const attached = annotatePeriodTacticalChances(session(ready), candidates);
    assert.equal(attached.filter((chance) => chance.tacticalMoment).length, 1);
    assert.deepEqual(attached.map((chance) => chance.quality), candidates.map((chance) => chance.quality));
    assert.deepEqual(attached.map((chance) => chance.scored), candidates.map((chance) => chance.scored));
    assert.equal(JSON.stringify(candidates), snapshot, "chance array remains immutable");
    assert.deepEqual(annotatePeriodTacticalChances(session(ready), candidates), attached);
  }
});

check("kampsjansen får taktisk øyeblikk uten nytt kast, xG, mål eller ny sjanse", () => {
  const baseline = buildSession("patient_build_up");
  const pattern = TACTICAL_SEQUENCES.find((item) => item.tacticId === "patient_build_up");
  const originalTraits = baseline.opponent.styleTraits || {};
  const traits = {
    ...originalTraits,
    [pattern.opponentCondition.trait]: Math.max(90, pattern.opponentCondition.min)
  };
  const opponent = { ...baseline.opponent, styleTraits: traits, tacticalBehaviour: {
    pressCoordination: "individual", passingLaneCover: "none", blockSpacing: "stretched"
  } };
  const profile = {
    balanceScore: 92, buildUpScore: 92, depthScore: 92,
    pressScore: 92, widthScore: 92, restDefenseScore: 92
  };
  const entry = evaluateTacticalSequences(pattern.tacticId, opponent, profile)[0];
  assert.equal(entry?.status, "advantage");
  assert.equal(entry.phase, "in_possession");
  const session = {
    ...baseline, opponent, planMatchup: {
      ...baseline.planMatchup, sequences: [entry]
    }, teamFitSnapshot: {
      ...baseline.teamFitSnapshot, tacticalProfile: profile
    }
  };
  const legacy = {
    ...session, planMatchup: {
      ...session.planMatchup, sequences: [{ ...entry, liveExchange: null }]
    }
  };
  const originalRandom = Math.random;
  const run = (input) => {
    let calls = 0;
    Math.random = () => { calls++; return 0.18; };
    try { return { session: advanceMatchClock(input), calls }; }
    finally { Math.random = originalRandom; }
  };
  const before = JSON.stringify(session);
  const a = run(session);
  const b = run(legacy);
  assert.equal(a.calls, b.calls, "narrative annotation never consumes a random roll");
  assert.deepEqual(a.session.score, b.session.score);
  assert.deepEqual(a.session.goalCredits, b.session.goalCredits);
  assert.deepEqual(a.session.timeline, b.session.timeline);
  assert.equal(a.session.minuteLog.length, b.session.minuteLog.length);
  const annotations = a.session.minuteLog.filter((item) => item.tacticalMoment);
  assert.equal(annotations.length, 1, "one observed chance, not a new chance");
  assert.ok(["goal", "chance"].includes(annotations[0].type));
  assert.equal(annotations[0].side, "for");
  assert.equal(annotations[0].tacticalMoment.kind, "breakthrough");
  assert.equal(annotations[0].tacticalMoment.xgDelta, 0);
  assert.deepEqual(a.session.minuteLog.map((event) => event.quality),
    b.session.minuteLog.map((event) => event.quality));
  assert.equal(JSON.stringify(session), before, "original session must not mutate");
  const report = finalizeMatchdaySession(a.session);
  assert.equal(report.minuteLog.filter((item) => item.tacticalMoment).length, 1,
    "tactical explanation must persist into the fulltime report");
});

check("kampplanens xG: ingen ny effekt, bare etterprøvbar periodeattribusjon", () => {
  const original = buildSession("patient_build_up");
  const fixed = (edge) => ({
    ...original,
    planMatchup: { ...original.planMatchup, edge }
  });
  const roll = Math.random;
  const run = (session) => {
    let calls = 0;
    Math.random = () => { calls++; return 0.45; };
    try { return { next: advanceMatchClock(session), calls }; }
    finally { Math.random = roll; }
  };
  const noEdge = run(fixed(0));
  const withEdge = run(fixed(2));
  const old = noEdge.next.timeline[0];
  const live = withEdge.next.timeline[0];
  const round = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

  assert.equal(live.tacticalXg.edge, 2);
  assert.equal(live.tacticalXg.basis, "existing_plan_matchup");
  assert.equal(live.tacticalXg.planId, "patient_build_up");
  assert.equal(live.tacticalXg.addedFor,
    round(live.expectedGoals.for - old.expectedGoals.for));
  assert.equal(live.tacticalXg.preventedAgainst,
    round(old.expectedGoals.against - live.expectedGoals.against));
  assert.ok(live.tacticalXg.addedFor > 0);
  assert.ok(live.tacticalXg.preventedAgainst > 0);
  assert.deepEqual(original.timeline, [], "reading an impact cannot mutate prior match");
  assert.deepEqual(noEdge.next.score, { for: old.goalsFor, against: old.goalsAgainst });
  assert.deepEqual(withEdge.next.score, { for: live.goalsFor, against: live.goalsAgainst });

  const capped = run(fixed(500)).next.timeline[0];
  assert.ok(capped.tacticalXg.addedFor <= 3,
    "attribution is bounded by actual capped period xG, not raw edge");
  assert.ok(capped.tacticalXg.preventedAgainst <= 3);
  const unknown = run({ ...original, planMatchup: null }).next.timeline[0];
  assert.equal(unknown.tacticalXg, undefined,
    "no matchup data => do not invent a quantified contribution");

  const alreadyPlayed = withEdge.next;
  const other = applyMatchPlanChange(alreadyPlayed, byId.get("all_out_attack"));
  assert.deepEqual(other.timeline[0].tacticalXg, live.tacticalXg,
    "changing strategy cannot rewrite the previous period");
  const continued = advanceMatchClock(other);
  assert.deepEqual(continued.timeline[0].tacticalXg, live.tacticalXg);
  const report = finalizeMatchdaySession(continued);
  assert.deepEqual(report.timeline[0].tacticalXg, live.tacticalXg,
    "a completed match preserves xG provenance for later review");
});

check("Fotballboka: dokumenterte motstandersvar gir kun relevant lesestoff", () => {
  const entries = MATCH_MANAGEMENT_V2_CHAPTERS.find(chapter => chapter.id === "v2_match_countermeasures").sourceDetails;
  const leading = deriveOpponentAdjustment("leading");
  const behind = deriveOpponentAdjustment("behind");
  const varied = Object.freeze({ id: "vary_attack_route", routePreference: "short_combination" });
  for (const [adjustment, detailId] of [
    [leading, "v2_countermeasure_buildup"],
    [behind, "v2_countermeasure_low_block"],
    [varied, "v2_countermeasure_opponent"]
  ]) {
    const before = JSON.stringify(adjustment);
    const reading = getOpponentResponseReading(adjustment);
    assert.equal(reading, entries.find(entry => entry.id === detailId));
    assert.ok(reading.title && reading.text && reading.source);
    assert.equal(JSON.stringify(adjustment), before);
  }
  assert.equal(getOpponentResponseReading(deriveOpponentAdjustment("level")), null);
  assert.equal(getOpponentResponseReading({ id: "unknown" }), null);
  assert.equal(getOpponentResponseReading({ id: "toString" }), null);
  assert.equal(getOpponentResponseReading(null), null);
});

check("Fotballboka: stillingen, ikke momentum, bestemmer relevant lesestoff", () => {
  const details = MATCH_MANAGEMENT_V2_CHAPTERS.find(chapter => chapter.id === "v2_scoreline_risk").sourceDetails;
  for (const [home, away, state, detailId] of [
    [2, 1, "behind", "v2_protect_lead"],
    [1, 2, "leading", "v2_chase_goal"],
    [0, 0, "leading", "v2_draw_objective"],
    [3, 3, "behind", "v2_draw_objective"]
  ]) {
    const game = { scoreKnown: true, score: { for: home, against: away }, state };
    const before = JSON.stringify(game);
    assert.equal(getScorelineReading(game), details.find(detail => detail.id === detailId));
    assert.equal(JSON.stringify(game), before);
  }
  for (const game of [
    null, {}, { scoreKnown: false, score: { for: 1, against: 0 } },
    { scoreKnown: true, score: { for: -1, against: 0 } },
    { scoreKnown: true, score: { for: "1", against: 0 } },
    { scoreKnown: true, score: { for: 0.5, against: 0 } }
  ]) assert.equal(getScorelineReading(game), null);
});

check("Fotballboka: tempo og kapasitet krever synlig, registrert belastning", () => {
  const fatigue = { minute: 45, basis: "simulated_repeat_workload_and_existing_match_tiredness",
    defendingEvidence: "known", defendingFatigue: 0.04, opponentRunLoad: 0,
    supportingPlayers: [{ playerId: "p1", tiredness: 0.3 }] };
  const period = { range: { from: 46, to: 60 }, tacticalPhase: {
    situation: "opponent_coordinated_runs", evidence: { fatigue }
  }};
  const withFatigue = overrides => ({ ...period, tacticalPhase: {
    ...period.tacticalPhase, evidence: { fatigue: { ...fatigue, ...overrides } }
  }});
  const before = JSON.stringify(period);
  assert.equal(getCapacityReading(period, 59), null);
  assert.equal(getCapacityReading(period, 60).reading.id, "v2_tempo_fatigue");
  assert.equal(getCapacityReading(period, 60).ownLoad, true);
  assert.equal(getCapacityReading(period, 60).opponentLoad, false);
  assert.equal(getCapacityReading(withFatigue({ defendingEvidence: "unknown" }), 60), null);
  assert.equal(getCapacityReading(withFatigue({ defendingFatigue: 0 }), 60), null);
  assert.equal(getCapacityReading(withFatigue({ supportingPlayers: [] }), 60), null);
  const opponent = getCapacityReading(withFatigue({ defendingEvidence: "unknown", opponentRunLoad: 0.02 }), 60);
  assert.equal(opponent.ownLoad, false);
  assert.equal(opponent.opponentLoad, true);
  assert.equal(getCapacityReading(withFatigue({ basis: "unknown" }), 60), null);
  assert.equal(getCapacityReading(withFatigue({ minute: 61 }), 60), null);
  assert.equal(getCapacityReading(null, 60), null);
  assert.equal(getCapacityReading(period, NaN), null);
  assert.equal(JSON.stringify(period), before);
});

check("Fotballboka: lokalt overtall og undertall krever validert, synlig romgrunnlag", () => {
  const scenario = (attackers, defenders, overrides = {}) => ({
    segment: 1, range: { from: 23, to: 45 }, spaceEvaluation: {
      version: 1, basis: "validated_current_scenario_advice_not_tracking", segment: 1,
      corridors: [{ id: "left_wide", state: attackers > defenders ? "attack_candidate" : "contested",
        scenarioAttackers: attackers, scenarioDefenders: defenders,
        numericalState: attackers > defenders ? "overload" : attackers < defenders ? "underload" : "balanced",
        deadlineSeconds: 3, ...overrides }]
    }
  });
  const over = scenario(3, 2);
  const before = JSON.stringify(over);
  assert.equal(getLocalNumbersReading(over, 44), null);
  assert.equal(getLocalNumbersReading(over, 45).reading.id, "v2_man_advantage");
  assert.equal(getLocalNumbersReading(over, 45).balance, "overload");
  assert.equal(getLocalNumbersReading(scenario(2, 3), 45).balance, "underload");
  assert.equal(getLocalNumbersReading(scenario(2, 2), 45).balance, "balanced");
  assert.equal(getLocalNumbersReading(scenario(3, 2, { state: "covered" }), 45).state, "covered");
  assert.equal(getLocalNumbersReading(scenario(3, 2, { state: "unknown" }), 45), null);
  assert.equal(getLocalNumbersReading(scenario(2, 3, { state: "attack_candidate" }), 45), null);
  assert.equal(getLocalNumbersReading(scenario(3, 2, { numericalState: "underload" }), 45), null);
  assert.equal(getLocalNumbersReading(scenario(3, 2, { deadlineSeconds: 0 }), 45), null);
  assert.equal(getLocalNumbersReading({ ...over, segment: 2 }, 45), null);
  assert.equal(getLocalNumbersReading(null, 45), null);
  assert.equal(JSON.stringify(over), before);
});

check("Fotballboka: overgangsfaser krever ferdigspilt periode og faktisk motorutfall", () => {
  const period = tacticalPhase => ({ segment: 1, range: { from: 23, to: 45 }, tacticalPhase });
  const loss = outcome => period({ situation: "high_press_vs_build_up", status: "turnover",
    transition: { situation: "turnover_to_defensive_transition", trigger: "high_press_vs_build_up",
      status: outcome, outcome, steps: [{ result: "completed" }] } });
  const regain = (decision, result) => period({ situation: "our_press_vs_opponent_build_up", status: "regain",
    route: "high_press", evidence: { ownRegainTransition: {
      basis: "authored_scenario_simulated_regain_not_observed", period: 1, route: "high_press",
      eventCount: 1, decision, step: { result } } } });
  const forward = regain("counterattack", "simulated_available");
  const before = JSON.stringify(forward);
  assert.equal(getTransitionReading(forward, 44), null);
  assert.equal(getTransitionReading(forward, 45).reading.id, "v2_transition_window");
  assert.equal(getTransitionReading(regain("retain", "retained"), 45).reading.id, "v2_transition_abort");
  assert.equal(getTransitionReading(regain("counterattack", "retained"), 45), null);
  assert.equal(getTransitionReading({ ...forward, segment: 2 }, 45), null);
  assert.equal(getTransitionReading(loss("contained"), 45).reading.id, "v2_recovery_runs");
  assert.equal(getTransitionReading(loss("counterattack"), 45).reading.id, "v2_counterpress_abort");
  assert.equal(getTransitionReading(loss("regained"), 45), null);
  assert.equal(getTransitionReading(period({ situation: "our_press_vs_opponent_build_up", status: "regain_lost",
    evidence: { regainCounterpress: { status: "regain_lost" } } }), 45).reading.id, "v2_double_transition");
  assert.equal(getTransitionReading(period({ situation: "our_press_vs_opponent_build_up", status: "regain" }), 45), null);
  assert.equal(getTransitionReading(null, 45), null);
  assert.equal(JSON.stringify(forward), before);
});

check("Fotballboka: gjenvinning krever registrert ballvinning uten nytt tap", () => {
  const period = tacticalPhase => ({ segment: 1, range: { from: 23, to: 45 }, tacticalPhase });
  const own = period({ situation: "our_press_vs_opponent_build_up", status: "regain",
    steps: [{ result: "completed" }], evidence: {} });
  const loss = period({ situation: "high_press_vs_build_up", status: "turnover",
    transition: { situation: "turnover_to_defensive_transition", trigger: "high_press_vs_build_up",
      status: "regained", outcome: "regained", steps: [{ result: "regained" }] } });
  const before = JSON.stringify(own);
  assert.equal(getRecoveryReading(own, 44), null);
  assert.equal(getRecoveryReading(own, 45).reading.id, "v2_regain_control");
  assert.equal(getRecoveryReading(loss, 45).reading.id, "v2_counterpress_roles");
  assert.equal(getRecoveryReading(period({ ...own.tacticalPhase, status: "regain_lost" }), 45), null);
  assert.equal(getRecoveryReading(period({ ...own.tacticalPhase, steps: [{ result: "failed" }] }), 45), null);
  assert.equal(getRecoveryReading(period({ ...own.tacticalPhase, evidence: { ownRegainTransition: {} } }), 45), null);
  assert.equal(getRecoveryReading(period({ ...loss.tacticalPhase, transition: { ...loss.tacticalPhase.transition, outcome: "counterattack" } }), 45), null);
  assert.equal(getRecoveryReading(null, 45), null);
  assert.equal(JSON.stringify(own), before);
});

check("Fotballboka: pressmotgrep krever registrert utvei og tilgjengelig valg", () => {
  const entry = MATCH_MANAGEMENT_V2_CHAPTERS.find(c => c.id === "v2_match_countermeasures").sourceDetails.find(d => d.id === "v2_countermeasure_press");
  for (const route of ["third_man", "switch_play", "direct"]) {
    const options = Object.freeze({ sourceSegment: 1, observedRoute: route, routes: Object.freeze([route]) });
    const before = JSON.stringify(options);
    assert.equal(getPressCounterReading(options), entry);
    assert.ok(entry.title && entry.text && entry.source);
    assert.equal(JSON.stringify(options), before);
  }
  for (const options of [null, {}, { sourceSegment: 1, observedRoute: "unknown", routes: ["direct"] }, { sourceSegment: 1, observedRoute: "direct", routes: [] }, { sourceSegment: 1, observedRoute: "direct", routes: ["unknown"] }, { observedRoute: "direct", routes: ["direct"] }]) {
    assert.equal(getPressCounterReading(options), null);
  }
});

console.log(`\nAlle ${checks.length} kampplansjekker besto (${plans.length} planer).`);
