import { resolveTaskArrival } from "../src/football-matchday-local-counter.js";
import { validFinishingDuel, resolveFinishingDuel, createDuelChance } from "../src/football-matchday-finishing-duel.js";
import { resolvePenaltyRule, validPenaltyScenario, resolvePenaltyPhase, createPenaltyChance } from "../src/football-matchday-penalty.js";
import { validOwnFreeKickScenario, resolveOwnFreeKick, annotateOwnFreeKickChances } from "../src/football-matchday-own-free-kick.js";
import { resolveRestartRule, validRestartScenario, resolveRestartPhase } from "../src/football-matchday-restart-rules.js";
import { resolveOwnCorner, annotateOwnCornerChances, validOwnCornerScenario } from "../src/football-matchday-own-corner.js";
import { resolveMatchdayDecision as resolveCornerPlanAcknowledgement } from "../src/football-matchday-engine.js";
import { resolveSourcedCreativeBreakthrough, resolveCompactBlockAttack, annotateCompactBlockChances, resolveDoubleMidfieldScreen } from "../src/football-matchday-compact-block-v6.js";
// Deterministic causal pressing: high press, mid-block trap, counterpress and escapes.
import assert from "node:assert/strict";
import { resolveOpponentRunSequence, resolveOpponentSwitchCrossSequence, annotateOpponentRunChances, resolveOpponentZonalShift, annotateOpponentZonalShiftChances, resolveOpponentRehearsedOutlet, annotateOpponentRehearsedOutletChances, resolveOpponentDirectSecondBall, annotateOpponentDirectSecondBallChances, resolveOpponentSetPiece, annotateOpponentSetPieceChances, annotateOpponentCreativeAttackChances, resolveOpponentFullbackOverlap, annotateOpponentFullbackOverlapChances, annotateOpponentShortCombinationChances, resolveOpponentThreeSpaceCombination, annotateOpponentThreeSpaceChances, resolveOpponentSelectiveTransition, annotateOpponentSelectiveTransitionChances, resolveOpponentWingbackPin, annotateOpponentWingbackPinChances } from "../src/football-matchday-sequence-v8.js";
import { readFileSync } from "node:fs";
import { resolveOwnPressAgainstOpponent, annotateOwnPressChances }
  from "../src/football-matchday-own-press-v6.js";
import { advanceMatchClock, finalizeMatchdaySession, generateMatchdayEvents, applyOpponentAdaptation, applyMatchMarkingSystem }
  from "../src/football-matchday-engine.js";
import { highPressPhaseRoll, resolveHighPressBuildUp, opponentPressWorkload }
  from "../src/football-matchday-high-press-v6.js";
import { sourcedDefensiveReactionSkillsForPlayer, sourcedCreativeSkillsForPlayer, createLineupSnapshot }
  from "../src/football-player-stats.js";

const lineup = ["GK", "CB", "DM", "CM", "AM", "ST", "LW", "RW", "LB", "RB"].map((position, i) => ({
  playerId: "press-" + i, position, roleId: "role_" + position,
  matchScore: 75, matchFitKnown: true
}));
const opponent = {
  id: "possession_opponent", strength: 72, defensiveStructure: 69,
  pressResistance: 72, transitionThreat: 78,
  styleTraits: { shortBuildUp: 82, possessionControl: 80, transitionThreat: 78,
    highLine: 67, defensiveCompactness: 54, pressIntensity: 55 }
};
function session(plan = "high_press_343", changes = {}) {
  return {
    id: "press-testing-1",
    version: 2, causalPressingVersion: 1, causalCompactBlockVersion: 1,
    causalTransitionsVersion: 1,
    selectedTacticId: plan, tacticSnapshot: { id: plan },
    opponent, lineupSnapshot: lineup,
    teamFitSnapshot: { historicalScore: 70, tacticalProfile: {
      pressScore: 78, balanceScore: 74, restDefenseScore: 71,
      buildUpScore: 69, depthScore: 71, widthScore: 69,
      relationshipScore: 72, teamScore: 75
    }},
    strengthSnapshot: { finalStrength: 74, modifiers: { missing: 0 } },
    planMatchup: { edge: 1.5 },
    events: [], timeline: [], minuteLog: [], score: { for: 0, against: 0 },
    decisions: [], substitutions: [], planChanges: [],
    ...changes
  };
}
const resolve = (s, p, c) => resolveOwnPressAgainstOpponent(s, {
  pressureRoll: () => p, protectionRoll: () => c
});

const routes = { high_press_343: "front_press",
  midfield_press_trap: "midfield_trap", counter_press_recovery: "recovery_press" };
for (const [plan, route] of Object.entries(routes)) {
  const phase = resolve(session(plan), 0, 0);
  assert.equal(phase.situation, "our_press_vs_opponent_build_up");
  assert.equal(phase.route, route);
  assert.equal(phase.status, "regain");
  assert.equal(phase.side, "for");
  assert.equal(phase.steps.length, 4);
  assert.equal(phase.evidence.support.length, plan === "counter_press_recovery" ? 3 : 4);
  assert.ok(phase.xgDeltaFor > 0);
  assert.equal(phase.xgDeltaAgainst, -0.01);
}
// Viking's scoped direct outlet is a documented high-press response, not
// evidence that the club generally builds short.
const leagueProfiles = JSON.parse(readFileSync(new URL("../data/football_league_club_profiles.json", import.meta.url), "utf8")).profiles;
const viking = leagueProfiles.find(p => p.clubId === "viking");
assert.equal(viking.styleTraits.shortBuildUp, 56);
assert.equal(viking.tacticalBehaviourEvidence?.era, "2023");
assert.equal(viking.tacticalBehaviourEvidence?.eraByPattern?.highPressEscapeRoute,"2023");
assert.equal(viking.tacticalBehaviourEvidence?.eraByPattern?.attackingRunPattern,"1971–1975");
assert.equal(viking.tacticalBehaviourEvidence?.eraByPattern?.shortCombinationPattern,"1971–1975");
const vikingOpponent = { ...viking, id: viking.clubId, strength: 72 };
const { tacticalBehaviour: _vikingEscape, ...unknownViking } = vikingOpponent;
const vikingSession = session("high_press_343", { opponent: vikingOpponent });
assert.equal(resolve(session("high_press_343", { opponent: unknownViking }), 0.99, 0.99), null);
const vikingEscaped = resolve(vikingSession, 0.99, 0.99);
assert.equal(vikingEscaped.status, "escaped");
assert.equal(vikingEscaped.probability, 0.477);
assert.equal(vikingEscaped.containmentProbability, 0.57);
assert.equal(vikingEscaped.evidence.opponentTriggerBasis, "documented_direct_high_press_escape");
assert.equal(vikingEscaped.counterplay.pathwayId, "direct");
assert.equal(vikingEscaped.xgDeltaAgainst, 0.06);
const vikingContained = resolve(vikingSession, 0.99, 0);
assert.equal(vikingContained.status, "contained");
assert.equal(vikingContained.xgDeltaAgainst, 0.02);
const vikingRegain = resolve(vikingSession, 0, 0.99);
assert.equal(vikingRegain.status, "regain");
assert.equal(vikingRegain.xgDeltaFor, 0.11);
assert.equal(resolve({ ...vikingSession, causalPressingVersion: undefined }, 0, 0), null);
assert.equal(resolve(session("high_press_343", {
  opponent: { ...vikingOpponent, tacticalBehaviour: { ...vikingOpponent.tacticalBehaviour, pressEscape: "isolated" } }
}), 0.99, 0.99), null);
for (const plan of ["midfield_press_trap", "counter_press_recovery"]) {
  // Eligible control fixture: the scoped field must not leak into other phases.
  const traits = { ...vikingOpponent.styleTraits, possessionControl: 75, transitionThreat: 75 };
  const known = resolve(session(plan, { opponent: { ...vikingOpponent, styleTraits: traits } }), 0.99, 0.99);
  const unknown = resolve(session(plan, { opponent: { ...unknownViking, styleTraits: traits } }), 0.99, 0.99);
  assert.ok(known && unknown);
  assert.deepEqual(known, unknown);
}
assert.equal(resolve(session("high_press_343", {
  opponent: { ...vikingOpponent, styleTraits: { ...vikingOpponent.styleTraits, shortBuildUp: undefined } }
}), 0, 0), null, "the scoped route cannot fabricate a missing metric");

const base = resolve(session(), 0.4, 0.4);
const counter = resolve(session("high_press_343", {
  opponent: { ...opponent, tacticalBehaviour: { pressEscapeRoute: "third_man" } }
}), 0.4, 0.4);
assert.ok(counter.probability < base.probability, "known third-man escape defeats some pressing");
assert.equal(counter.evidence.opponentEscapeRoute, "third_man");
// Different known offensive exits must resolve to different *causal* sequences,
// not one generic press-bypass explanation. No extra xG is awarded per step.
const knownExit = route => session("midfield_press_trap", {
  opponent: { ...opponent, tacticalBehaviour: { pressEscapeRoute: route } }
});
const three = resolve(knownExit("third_man"), 0.99, 0.99);
const switchExit = resolve(knownExit("switch_play"), 0.99, 0.99);
const directExit = resolve(knownExit("direct"), 0.99, 0.99);
for (const [phase, pathway, channel] of [
  [three, "third_man", "central_between_lines"],
  [switchExit, "switch_play", "far_side_wide"],
  [directExit, "direct", "depth_behind_press"]
]) {
  assert.equal(phase.status, "escaped");
  assert.equal(phase.counterplay?.pathwayId, pathway);
  assert.equal(phase.evidence.resolvedEscapePathway, pathway);
  assert.equal(phase.counterplay?.exposedChannel, channel);
  assert.equal(phase.counterplay?.actions.length, 4);
  assert.ok(phase.counterplay.actions.every(action => action.result === "completed"));
  assert.equal(phase.counterplay.basis, "simulated_tactical_hypothesis_v6");
  assert.equal(phase.xgDeltaAgainst, 0.06, "one terminal concession, not four");
}
assert.notDeepEqual(three.counterplay.actions, switchExit.counterplay.actions);
assert.notEqual(three.cause, switchExit.cause);
assert.notEqual(switchExit.cause, directExit.cause);
const thirdPrevented = resolve(knownExit("third_man"), 0, 0);
assert.equal(thirdPrevented.counterplay.status, "prevented");
assert.deepEqual(thirdPrevented.counterplay.actions.map(a => a.result),
  ["interrupted", "not_reached", "not_reached", "not_reached"]);
const switchContained = resolve(knownExit("switch_play"), 0.99, 0);
assert.equal(switchContained.counterplay.status, "contained_by_rest_defence");
assert.equal(switchContained.counterplay.actions[3].result, "contained");
assert.equal(switchContained.side, null);
const observedUnknownPath = resolve(session("midfield_press_trap", {
  opponent: { ...opponent, tacticalBehaviour: { pressEscape: "supported" } }
}), 0.99, 0.99);
assert.ok(observedUnknownPath.probability < resolve(session("midfield_press_trap"), 0.99, 0.99).probability);
assert.equal(observedUnknownPath.counterplay, null,
  "generic supported outlet must not invent a named four-pass route");
const isolationOverride = resolve(session("midfield_press_trap", {
  opponent: { ...opponent, tacticalBehaviour: {
    pressEscape: "isolated", pressEscapeRoute: "third_man"
  } }
}), 0.99, 0.99);
assert.equal(isolationOverride.counterplay, null);
assert.equal(isolationOverride.evidence.resolvedEscapePathway, "unknown");
const highFullbacksSwitch = resolve(session("midfield_press_trap", {
  opponent: knownExit("switch_play").opponent,
  lineupSnapshot: lineup.map(player => ["LB", "RB"].includes(player.position)
    ? { ...player, roleId: "overlapping_fullback" } : player)
}), 0.99, 0.99);
assert.equal(highFullbacksSwitch.counterplay.advancedFullbacks.length, 2);
assert.equal(switchExit.counterplay.advancedFullbacks.length, 0);
assert.equal(highFullbacksSwitch.containmentProbability,
  switchExit.containmentProbability,
  "advanced fullback evidence is not a second hidden defensive penalty");
const annotatedSwitch = annotateOwnPressChances([
  { side: "against", quality: 0.1 }
], switchExit);
assert.equal(annotatedSwitch[0].tacticalMoment.counterplay.pathwayId, "switch_play");
assert.equal(annotatedSwitch[0].tacticalMoment.counterplay.pathwayId, "switch_play");

// A full XI, with existing role vocabulary, supplies distinct COVERAGE
// requirements for each opponent exit. Coverage is role evidence, not an
// invented deterministic success or another hidden modifier to probabilities.
const eleven = lineup.concat([{
  playerId: "press-second-cb", position: "CB",
  roleId: "ball_playing_centre_back", matchScore: 75, matchFitKnown: true
}]).map(player => ({
  ...player,
  roleId: player.position === "DM" ? "balancing_six" :
    player.position === "CM" ? "pressing_midfielder" :
    ["LB", "RB"].includes(player.position) ? "support_fullback" :
    player.position === "CB" ? "ball_playing_centre_back" : player.roleId
}));
const replyRun = (route, currentLineup = eleven) =>
  resolve(session("midfield_press_trap", {
    opponent: knownExit(route).opponent,
    lineupSnapshot: currentLineup
  }), 0.99, 0.99);
const centralCover = replyRun("third_man");
const flankCover = replyRun("switch_play");
const depthCover = replyRun("direct");
assert.deepEqual([
  centralCover.counterplay.defensiveReply.id,
  flankCover.counterplay.defensiveReply.id,
  depthCover.counterplay.defensiveReply.id
], [
  "screen_layoff_and_track_third_runner",
  "recover_far_side_and_hold_width",
  "hold_depth_and_compete_for_second_ball"
]);
for (const phase of [centralCover, flankCover, depthCover]) {
  assert.equal(phase.counterplay.defensiveReply.roleReadiness, "supported_by_roles");
  assert.equal(phase.counterplay.defensiveReply.simulatedResult, "could_not_stop_attack");
  assert.equal(phase.counterplay.defensiveReply.actions.length, 4);
  assert.equal(phase.counterplay.defensiveReply.actions[3].result, "breached");
  assert.equal(phase.counterplay.defensiveReply.probabilityAdjustment, 0);
  assert.ok(phase.routeCoverAdjustment > 0 && phase.routeCoverAdjustment <= 0.03,
    "known role-fitting defensive coordination should influence containment");
  assert.equal(phase.counterplay.defensiveReply.containmentAdjustment,
    phase.routeCoverAdjustment);
  assert.equal(phase.counterplay.defensiveReply.weakestCoverFit, 75);
  assert.equal(phase.counterplay.defensiveReply.coverTimingExplanation.kind,
    "unknown", "no authored timing must not imply a defensive error");
  assert.equal(phase.evidence.routeCoverFitFloor, 75);
  assert.equal(phase.xgDeltaAgainst, 0.06);
}
assert.notDeepEqual(centralCover.counterplay.defensiveReply.actions,
  flankCover.counterplay.defensiveReply.actions);
const swapRole = (position, roleId) => eleven.map(player =>
  player.position === position ? { ...player, roleId } : player);
const withoutPressMid = replyRun("third_man", swapRole("CM", "deep_playmaker"));
assert.equal(withoutPressMid.counterplay.defensiveReply.roleReadiness,
  "not_supported_by_checked_roles");
assert.equal(replyRun("switch_play", swapRole("CM", "deep_playmaker"))
  .counterplay.defensiveReply.roleReadiness, "supported_by_roles",
  "changing central cover must not disable an unrelated far-side reply");
const withHighLeftBack = replyRun("switch_play", swapRole("LB", "overlapping_fullback"));
assert.equal(withHighLeftBack.counterplay.defensiveReply.roleReadiness,
  "not_supported_by_checked_roles");
assert.equal(replyRun("third_man", swapRole("LB", "overlapping_fullback"))
  .counterplay.defensiveReply.roleReadiness, "supported_by_roles",
  "advanced back changes the flank defence but not central role coverage");
// A supported far-side SWITCH can name its actual destination in the
// defending team's left/right frame. One high back must not erase sound cover
// on the other flank; without destination evidence, remain conservative.
const asymmetricBacks = swapRole("LB", "overlapping_fullback");
const targetedSwitch = (targetFlank, lineupToUse = asymmetricBacks, draw = 0.99,
  pressEscape = undefined) => resolve(session("midfield_press_trap", {
  opponent: { ...opponent, tacticalBehaviour: {
    pressEscapeRoute: "switch_play", pressEscapeTargetFlank: targetFlank,
    ...(pressEscape ? { pressEscape } : {})
  } },
  lineupSnapshot: lineupToUse
}), 0.99, draw);
const unsightedSwitch = targetedSwitch(undefined);
const rightSideSwitch = targetedSwitch("right");
const leftSideSwitch = targetedSwitch("left");
const badSideSwitch = targetedSwitch("centre");
assert.equal(unsightedSwitch.routeCoverAdjustment, 0);
assert.equal(badSideSwitch.routeCoverAdjustment, 0,
  "unrecognised flank name cannot become invented spatial information");
assert.equal(rightSideSwitch.counterplay.documentedTargetFlank, "right");
assert.equal(rightSideSwitch.counterplay.defensiveReply.evidence.documentedTargetFlank,
  "right");
assert.equal(rightSideSwitch.counterplay.defensiveReply.roleReadiness,
  "supported_by_roles", "supported RIGHT back can protect named right flank");
assert.ok(rightSideSwitch.routeCoverAdjustment > 0);
assert.equal(rightSideSwitch.counterplay.defensiveReply.evidence
  .supportingPlayerIds.length, 1,
  "targeted switch must not include irrelevant opposite-side back in fit floor");
assert.equal(leftSideSwitch.routeCoverAdjustment, 0,
  "advanced left back cannot claim left-side containment");
assert.equal(leftSideSwitch.counterplay.defensiveReply.roleReadiness,
  "not_supported_by_checked_roles");
assert.equal(leftSideSwitch.counterplay.documentedTargetFlank, "left");
assert.equal(rightSideSwitch.probability, leftSideSwitch.probability,
  "changing destination of switch never changes initial press");
assert.equal(rightSideSwitch.xgDeltaAgainst, leftSideSwitch.xgDeltaAgainst,
  "side-aware cover must not pay additional expected goals");
assert.ok(rightSideSwitch.containmentProbability >
  leftSideSwitch.containmentProbability);
const flankMidpoint = (rightSideSwitch.containmentProbability +
  leftSideSwitch.containmentProbability) / 2;
const protectedRight = targetedSwitch("right", asymmetricBacks, flankMidpoint);
const exposedLeft = targetedSwitch("left", asymmetricBacks, flankMidpoint);
assert.equal(protectedRight.status, "contained");
assert.equal(exposedLeft.status, "escaped");
assert.equal(protectedRight.xgDeltaAgainst, 0.02);
assert.equal(exposedLeft.xgDeltaAgainst, 0.06);
assert.equal(targetedSwitch("right", asymmetricBacks, 0.99, "isolated")
  .routeCoverAdjustment, 0,
  "explicitly observed isolation must suppress an older labelled exit");

const withoutHoldingSix = replyRun("direct", swapRole("DM", "deep_playmaker"));
assert.equal(withoutHoldingSix.counterplay.defensiveReply.roleReadiness,
  "not_supported_by_checked_roles");
// Only the RELEVANT defensive pairing changes stage-two containment.
// The first pressing chance and terminal xG size stay untouched.
for (const [altered, normal] of [
  [withoutPressMid, centralCover],
  [withHighLeftBack, flankCover],
  [withoutHoldingSix, depthCover]
]) {
  assert.equal(altered.probability, normal.probability,
    "route-specific defensive roles must not rewrite initial press outcome");
  assert.equal(altered.routeCoverAdjustment, 0,
    "a missing complementary role cannot claim specialist cover");
  assert.ok(normal.routeCoverAdjustment > 0);
  assert.ok(altered.containmentProbability < normal.containmentProbability,
    "missing route-specific cover must matter to downstream containment");
  assert.equal(altered.xgDeltaAgainst, normal.xgDeltaAgainst,
    "one terminal xG event; route readiness must not pay xG again");
}
assert.equal(replyRun("switch_play", swapRole("CM", "deep_playmaker"))
  .containmentProbability, flankCover.containmentProbability,
  "removing a central runner should not weaken unchanged far-side cover");
assert.equal(replyRun("third_man", swapRole("LB", "overlapping_fullback"))
  .containmentProbability, centralCover.containmentProbability,
  "moving a back high cannot erase verified central-cover pairing");
assert.equal(replyRun("direct", swapRole("CM", "deep_playmaker"))
  .containmentProbability, depthCover.containmentProbability,
  "uninvolved CM role must not influence depth-control synergy");
// Same pressure roll yields a broken press in both versions; on the exact same
// protection draw a complementary role changes the terminal phase from
// conceded chance to contained. That is causal gameplay, not a new label.
const midpoint = (centralCover.containmentProbability +
  withoutPressMid.containmentProbability) / 2;
const protectionDraw = currentLineup => resolve(session("midfield_press_trap", {
  opponent: knownExit("third_man").opponent, lineupSnapshot: currentLineup
}), 0.99, midpoint);
const defended = protectionDraw(eleven);
const undeterred = protectionDraw(swapRole("CM", "deep_playmaker"));
assert.equal(defended.status, "contained");
assert.equal(undeterred.status, "escaped");
assert.equal(defended.xgDeltaAgainst, 0.02);
assert.equal(undeterred.xgDeltaAgainst, 0.06);
assert.equal(defended.counterplay.defensiveReply.simulatedResult, "stopped_attack");
assert.equal(undeterred.counterplay.defensiveReply.simulatedResult,
  "could_not_stop_attack");
const unknownCover = replyRun("switch_play", eleven.map(player =>
  ({ ...player, matchFitKnown: false })));
assert.equal(unknownCover, null,
  "unknown role fit cannot enter a causal pressing phase");
const unnamedRoles = replyRun("switch_play", eleven.map(player =>
  ({ ...player, roleId: "unverified_role" })));
assert.equal(unnamedRoles.counterplay.defensiveReply.roleReadiness, "unknown",
  "unverified role vocabulary must not imply specific defensive weakness");
assert.equal(unnamedRoles.routeCoverAdjustment, 0);
assert.equal(observedUnknownPath.routeCoverAdjustment, 0,
  "generic supported escape cannot invent specialist cover");
assert.equal(isolationOverride.routeCoverAdjustment, 0,
  "explicit observed isolation overrides old labelled offensive exit");
const weakerSpecialists = replyRun("third_man", eleven.map(player =>
  ["DM", "CM"].includes(player.position) ? { ...player, matchScore: 63 } : player));
assert.ok(weakerSpecialists.routeCoverAdjustment < centralCover.routeCoverAdjustment,
  "specialist cover must reflect actual role-match fit, not role labels alone");
assert.ok(weakerSpecialists.routeCoverAdjustment > 0);
assert.equal(replyRun("third_man").counterplay.defensiveReply.evidence
  .supportingPlayerIds.length, 2);

// Optional explicit response times do NOT create fictitious movement.
// Only the complementing specialists in the SAME XI may earn the existing
// route-cover term when every defender arrives before the outlet window.
const centralIds = centralCover.counterplay.defensiveReply.evidence.supportingPlayerIds;
const arrivalById = Object.fromEntries(centralIds.map(id => [id, 2.5]));
const authoredWindow = (attackWindowSeconds, defenderArrivalSecondsByPlayerId = arrivalById,
  route = "third_man", basis = "authored_scenario") => ({
  basis, route, attackWindowSeconds, defenderArrivalSecondsByPlayerId
});
const timedThird = (timing, draw = 0.99, currentLineup = eleven) => resolve(
  session("midfield_press_trap", {
    lineupSnapshot: currentLineup,
    opponent: { ...opponent, tacticalBehaviour: {
      pressEscapeRoute: "third_man",
      ...(timing === undefined ? {} : { pressEscapeTiming: timing })
    }}
  }), 0.99, draw);
const onTime = timedThird(authoredWindow(3.0));
const late = timedThird(authoredWindow(2.0));
const noWindow = timedThird();
assert.equal(onTime.evidence.routeCoverTiming.status, "in_time");
assert.equal(onTime.evidence.routeCoverTiming.basis, "authored_scenario");
assert.equal(onTime.evidence.routeCoverTiming.marginSeconds, 0.5);
assert.equal(late.evidence.routeCoverTiming.status, "late");
assert.equal(late.evidence.routeCoverTiming.marginSeconds, -0.5);
assert.equal(late.routeCoverAdjustment, 0,
  "late support cannot claim specialist coordination");
assert.equal(onTime.routeCoverAdjustment, noWindow.routeCoverAdjustment,
  "timely support retains existing role-fit bonus, never a new bonus");
assert.equal(noWindow.evidence.routeCoverTiming.status, "not_provided");
assert.equal(onTime.probability, late.probability,
  "timing of second phase cannot affect the initial press");
assert.ok(Math.abs(late.containmentProbability -
  (noWindow.containmentProbability - noWindow.routeCoverAdjustment)) < 0.0011,
  "timing only gates the existing route-specific coordination contribution");
const timeMidpoint = (onTime.containmentProbability + late.containmentProbability) / 2;
const onTimeStop = timedThird(authoredWindow(3.0), timeMidpoint);
const lateEscape = timedThird(authoredWindow(2.0), timeMidpoint);
assert.equal(onTimeStop.status, "contained");
assert.equal(lateEscape.status, "escaped");
assert.equal(onTimeStop.xgDeltaAgainst, 0.02);
assert.equal(lateEscape.xgDeltaAgainst, 0.06);
assert.equal(onTimeStop.counterplay.defensiveReply.coverTiming.status, "in_time");
assert.equal(lateEscape.counterplay.defensiveReply.coverTiming.status, "late");
for (const invalidTiming of [
  authoredWindow(0), authoredWindow(99),
  authoredWindow(2, Object.fromEntries([[centralIds[0], 1]])),
  authoredWindow(2, { ...arrivalById, [centralIds[1]]: -1 }),
  authoredWindow(2, arrivalById, "switch_play"),
  authoredWindow(2, arrivalById, "third_man", "claimed_observation"),
  { route: "third_man", basis: "authored_scenario",
    attackWindowSeconds: 2, defenderArrivalSecondsByPlayerId: [] }
]) {
  const result = timedThird(invalidTiming);
  assert.equal(result.evidence.routeCoverTiming.status, "invalid_or_incomplete");
  assert.equal(result.routeCoverAdjustment, noWindow.routeCoverAdjustment,
    "invalid / stale / unsupported timing must not make up fast or slow recovery");
}
assert.equal(timedThird(authoredWindow(2), 0.99,
  swapRole("CM", "deep_playmaker")).routeCoverAdjustment, 0,
  "timing cannot rescue a missing complementary specialist role");

 
// Match-situation timeline: four explicit offensive actions against the
// defenders' own trigger recognition and recovery movement. This feeds the
// SAME stage-two gate, not a newly minted movement probability or xG event.
const sequenceResponse = Object.fromEntries(centralIds.map(id => [id, {
  recognitionDelaySeconds: 0.4, coverMoveSeconds: 2.1
}]));
const authoredSequence = (finalPassSeconds, defenders = sequenceResponse,
  route = "third_man") => ({
  basis: "authored_action_sequence", route,
  actions: [
    { id: "receive", durationSeconds: 0.7 },
    { id: "layoff", durationSeconds: 0.5 },
    { id: "third_runner", durationSeconds: 0.7 },
    { id: "through_pass", durationSeconds: finalPassSeconds }
  ],
  defenderResponsesByPlayerId: defenders
});
const sequenceTrial = (timeline, draw = 0.99, withLegacy = undefined,
  activeEleven = eleven) => resolve(
  session("midfield_press_trap", {
    lineupSnapshot: activeEleven,
    opponent: { ...opponent, tacticalBehaviour: {
      pressEscapeRoute: "third_man",
      pressEscapeActionSequence: timeline,
      ...(withLegacy === undefined ? {} : { pressEscapeTiming: withLegacy })
    } }
  }), 0.99, draw);
const sequenceTimely = sequenceTrial(authoredSequence(1.2));
const sequenceLate = sequenceTrial(authoredSequence(0.2));
assert.equal(sequenceTimely.evidence.routeCoverTiming.status, "in_time");
assert.equal(sequenceLate.evidence.routeCoverTiming.status, "late");
assert.equal(sequenceTimely.evidence.routeCoverTiming.basis, "authored_action_sequence");
assert.equal(sequenceTimely.evidence.routeCoverTiming.attackWindowSeconds, 3.1);
assert.equal(sequenceLate.evidence.routeCoverTiming.marginSeconds, -0.4);
assert.equal(sequenceTimely.routeCoverAdjustment, noWindow.routeCoverAdjustment);
assert.equal(sequenceLate.routeCoverAdjustment, 0);
assert.equal(sequenceTimely.probability, sequenceLate.probability);
assert.equal(sequenceTimely.xgDeltaAgainst, sequenceLate.xgDeltaAgainst);
const sequenceCutoff = (sequenceTimely.containmentProbability +
  sequenceLate.containmentProbability) / 2;
assert.equal(sequenceTrial(authoredSequence(1.2), sequenceCutoff).status, "contained");
assert.equal(sequenceTrial(authoredSequence(0.2), sequenceCutoff).status, "escaped");
assert.equal(sequenceTrial(authoredSequence(1.2), sequenceCutoff).xgDeltaAgainst, 0.02);
assert.equal(sequenceTrial(authoredSequence(0.2), sequenceCutoff).xgDeltaAgainst, 0.06);
// Same four actions, player strengths and RNG; only the observed action
// that triggers defender recognition changes the recovery outcome.
const onFirstCue = Object.fromEntries(centralIds.map(id => [id, {
  ...sequenceResponse[id], triggerActionId: "receive"
}]));
const onLayoffCue = Object.fromEntries(centralIds.map(id => [id, {
  ...sequenceResponse[id], triggerActionId: "layoff"
}]));
const firstCue = sequenceTrial(authoredSequence(1.2, onFirstCue));
const delayedCue = sequenceTrial(authoredSequence(1.2, onLayoffCue));
assert.equal(firstCue.evidence.routeCoverTiming.status, "in_time");
assert.equal(delayedCue.evidence.routeCoverTiming.status, "late");
assert.equal(delayedCue.evidence.routeCoverTiming.latestRecoverySeconds, 3.2);
assert.equal(delayedCue.evidence.routeCoverTiming.marginSeconds, -0.1);
assert.equal(delayedCue.probability, firstCue.probability);
assert.equal(delayedCue.routeCoverAdjustment, 0);
const mixedCue = {
  ...onFirstCue, [centralIds[1]]: onLayoffCue[centralIds[1]]
};
assert.equal(sequenceTrial(authoredSequence(1.2, mixedCue))
  .evidence.routeCoverTiming.status, "late",
  "one required covering player recognising late loses the coordination term");
// The scenario supplies BOTH cue alternatives. Only genuinely sourced
// anticipation (never high generic match fit) authorises the early one.
const adaptiveResponse = { ...onFirstCue, [centralIds[0]]: {
  recognitionDelaySeconds: 0.4, coverMoveSeconds: 2.1,
  sourcedCue: {
    skill: "anticipation", earlyActionId: "receive", defaultActionId: "layoff"
  }
} };
const xiNoProof = eleven.map(player => ({
  ...player, sourcedRecoverySkills: []
}));
const xiWithProof = xiNoProof.map(player =>
  player.playerId === centralIds[0]
    ? { ...player, sourcedRecoverySkills: ["anticipation"] } : player);
const adaptiveWithoutProof = sequenceTrial(
  authoredSequence(1.2, adaptiveResponse), 0.99, undefined, xiNoProof);
const adaptiveWithProof = sequenceTrial(
  authoredSequence(1.2, adaptiveResponse), 0.99, undefined, xiWithProof);
assert.equal(adaptiveWithoutProof.evidence.routeCoverTiming.status, "late");
assert.equal(adaptiveWithProof.evidence.routeCoverTiming.status, "in_time");
assert.equal(adaptiveWithoutProof.probability, adaptiveWithProof.probability);
assert.equal(adaptiveWithoutProof.evidence.routeCoverFitFloor,
  adaptiveWithProof.evidence.routeCoverFitFloor);
assert.ok(adaptiveWithProof.containmentProbability >
  adaptiveWithoutProof.containmentProbability);
for (const bad of [
  authoredSequence(0),
  authoredSequence(25),
  authoredSequence(0.2, {}),
  authoredSequence(0.2, { ...sequenceResponse,
    [centralIds[0]]: { recognitionDelaySeconds: -1, coverMoveSeconds: 2 } }),
  authoredSequence(0.2, { ...sequenceResponse,
    [centralIds[0]]: { ...sequenceResponse[centralIds[0]],
      triggerActionId: "no_actual_action" } }),
  authoredSequence(0.2, { ...sequenceResponse,
    [centralIds[0]]: { ...sequenceResponse[centralIds[0]],
      triggerActionId: null } }),
  authoredSequence(0.2, sequenceResponse, "switch_play"),
  authoredSequence(0.2, { ...adaptiveResponse, [centralIds[0]]: {
    ...adaptiveResponse[centralIds[0]], triggerActionId: "receive"
  } }),
  authoredSequence(0.2, { ...adaptiveResponse, [centralIds[0]]: {
    ...adaptiveResponse[centralIds[0]],
    sourcedCue: { skill: "imaginary", earlyActionId: "receive", defaultActionId: "layoff" }
  } }),
  { ...authoredSequence(0.2), actions: [{ id: "layoff", durationSeconds: 2 }] },
  { ...authoredSequence(0.2), basis: "tracking_observation" }
]) {
  const result = sequenceTrial(bad);
  assert.equal(result.evidence.routeCoverTiming.status, "invalid_or_incomplete");
  assert.equal(result.routeCoverAdjustment, noWindow.routeCoverAdjustment,
    "unverified action timings must never supply a fictitious recovery outcome");
}
assert.equal(sequenceTrial(authoredSequence(0.2), 0.99, authoredWindow(3.0))
  .evidence.routeCoverTiming.basis, "authored_scenario",
  "legacy explicit window wins if both formats are present");

 

// The six and the covering runner can have DIFFERENT intervention deadlines.
// The six may have to close the third-runner lane BEFORE the final pass,
// while the other player still has until the end of the full escape.
const timedByAction = deadlineAction => authoredSequence(1.2, {
  ...sequenceResponse,
  [centralIds[0]]: {
    recognitionDelaySeconds: 0.4, coverMoveSeconds: 1,
    triggerActionId: "receive",
    mustCoverByActionId: deadlineAction
  }
});
const readyForFinalPass = sequenceTrial(timedByAction("through_pass"));
const tooLateForThirdRunner = sequenceTrial(timedByAction("third_runner"));
assert.equal(readyForFinalPass.evidence.routeCoverTiming.status, "in_time");
assert.equal(tooLateForThirdRunner.evidence.routeCoverTiming.status, "late");
assert.equal(readyForFinalPass.evidence.routeCoverTiming.deadlineModel,
  "per_defender_action_start");
assert.equal(readyForFinalPass.evidence.routeCoverTiming.criticalDefenderId,
  centralIds[0]);
assert.equal(readyForFinalPass.evidence.routeCoverTiming.criticalDeadlineSeconds, 1.9);
assert.equal(readyForFinalPass.evidence.routeCoverTiming.marginSeconds, 0.5);
assert.equal(tooLateForThirdRunner.evidence.routeCoverTiming.criticalDeadlineSeconds, 1.2);
assert.equal(tooLateForThirdRunner.evidence.routeCoverTiming.marginSeconds, -0.2);
assert.equal(readyForFinalPass.evidence.routeCoverTiming.attackWindowSeconds, 3.1);
assert.equal(readyForFinalPass.probability, tooLateForThirdRunner.probability);
assert.ok(readyForFinalPass.containmentProbability >
  tooLateForThirdRunner.containmentProbability);
const deadlineDraw = (readyForFinalPass.containmentProbability +
  tooLateForThirdRunner.containmentProbability) / 2;
assert.equal(sequenceTrial(timedByAction("through_pass"), deadlineDraw)
  .status, "contained");
assert.equal(sequenceTrial(timedByAction("third_runner"), deadlineDraw)
  .status, "escaped");
assert.equal(sequenceTrial(timedByAction("through_pass"), deadlineDraw)
  .xgDeltaAgainst, 0.02);
assert.equal(sequenceTrial(timedByAction("third_runner"), deadlineDraw)
  .xgDeltaAgainst, 0.06);
for (const malformed of [null, "", "missing_action", 5]) {
  const invalid = sequenceTrial(timedByAction(malformed));
  assert.equal(invalid.evidence.routeCoverTiming.status, "invalid_or_incomplete");
  assert.equal(invalid.routeCoverAdjustment, noWindow.routeCoverAdjustment);
}

// Authored geometry: same XI and action clock, but a defender starts too far
// from the cover corridor in one scenario. Travel time is calculated from
// documented SCENARIO metres/speed, NEVER from matchScore or invented pace.
const pitchDimensionsMeters = { widthMeters: 68, lengthMeters: 105 };
const scenarioGeometryResponses = Object.fromEntries(centralIds.map(id => [id, {
  recognitionDelaySeconds: 0.4, triggerActionId: "receive",
  coverMovement: {
    basis: "authored_pitch_geometry",
    startMeters: { x: 20, y: 50 },
    coverMeters: { x: 26, y: 50 },
    averageSpeedMetersPerSecond: 4
  }
}]));
const geometricTimeline = responses => ({
  ...authoredSequence(1.2, responses), pitchDimensionsMeters
});
const nearbyCover = sequenceTrial(geometricTimeline(scenarioGeometryResponses));
const farCoverResponses = {
  ...scenarioGeometryResponses,
  [centralIds[1]]: {
    ...scenarioGeometryResponses[centralIds[1]],
    coverMovement: {
      ...scenarioGeometryResponses[centralIds[1]].coverMovement,
      coverMeters: { x: 34, y: 50 }
    }
  }
};
const distantCover = sequenceTrial(geometricTimeline(farCoverResponses));
assert.equal(nearbyCover.evidence.routeCoverTiming.status, "in_time");
assert.equal(distantCover.evidence.routeCoverTiming.status, "late");
assert.equal(nearbyCover.evidence.routeCoverTiming.movementModel,
  "authored_pitch_geometry");
assert.equal(nearbyCover.evidence.routeCoverTiming.latestRecoverySeconds, 1.9);
assert.equal(distantCover.evidence.routeCoverTiming.latestRecoverySeconds, 3.9);
assert.equal(nearbyCover.evidence.routeCoverTiming.attackWindowSeconds, 3.1);
assert.equal(nearbyCover.probability, distantCover.probability);
assert.equal(distantCover.routeCoverAdjustment, 0);
assert.equal(nearbyCover.routeCoverAdjustment, noWindow.routeCoverAdjustment);
const geometryMidpoint = (nearbyCover.containmentProbability +
  distantCover.containmentProbability) / 2;
assert.equal(sequenceTrial(geometricTimeline(scenarioGeometryResponses),
  geometryMidpoint).status, "contained");
assert.equal(sequenceTrial(geometricTimeline(farCoverResponses),
  geometryMidpoint).status, "escaped");
assert.equal(sequenceTrial(geometricTimeline(scenarioGeometryResponses),
  geometryMidpoint).xgDeltaAgainst, 0.02);
assert.equal(sequenceTrial(geometricTimeline(farCoverResponses),
  geometryMidpoint).xgDeltaAgainst, 0.06);
// A sourced cue works with geometry too, without creating a new speed bonus.
const geometryCueResponses = { ...farCoverResponses, [centralIds[1]]: {
  ...farCoverResponses[centralIds[1]],
  coverMovement: {
    ...farCoverResponses[centralIds[1]].coverMovement,
    coverMeters: { x: 30, y: 50 }
  },
  sourcedCue: {
    skill: "anticipation", earlyActionId: "receive",
    defaultActionId: "layoff"
  },
  triggerActionId: undefined
} };
delete geometryCueResponses[centralIds[1]].triggerActionId;
const geomUnproven = sequenceTrial(geometricTimeline(geometryCueResponses),
  0.99, undefined, xiNoProof);
const geomProven = sequenceTrial(geometricTimeline(geometryCueResponses),
  0.99, undefined, xiNoProof.map(player => player.playerId === centralIds[1]
    ? { ...player, sourcedRecoverySkills: ["anticipation"] } : player));
assert.equal(geomUnproven.evidence.routeCoverTiming.status, "late");
assert.equal(geomProven.evidence.routeCoverTiming.status, "in_time");
assert.equal(geomUnproven.probability, geomProven.probability);
for (const badGeometry of [
  { ...geometricTimeline(scenarioGeometryResponses), pitchDimensionsMeters: null },
  { ...geometricTimeline(scenarioGeometryResponses),
    pitchDimensionsMeters: { widthMeters: 20, lengthMeters: 105 } },
  geometricTimeline({ ...scenarioGeometryResponses, [centralIds[0]]: {
    ...scenarioGeometryResponses[centralIds[0]], coverMoveSeconds: 1
  } }),
  geometricTimeline({ ...scenarioGeometryResponses, [centralIds[0]]: {
    ...scenarioGeometryResponses[centralIds[0]], coverMovement: {
      ...scenarioGeometryResponses[centralIds[0]].coverMovement,
      coverMeters: { x: 70, y: 50 }
    }
  } }),
  geometricTimeline({ ...scenarioGeometryResponses, [centralIds[0]]: {
    ...scenarioGeometryResponses[centralIds[0]], coverMovement: {
      ...scenarioGeometryResponses[centralIds[0]].coverMovement,
      averageSpeedMetersPerSecond: 0
    }
  } }),
  geometricTimeline({ ...scenarioGeometryResponses, [centralIds[0]]: {
    ...scenarioGeometryResponses[centralIds[0]], coverMovement: {
      ...scenarioGeometryResponses[centralIds[0]].coverMovement,
      averageSpeedMetersPerSecond: 11
    }
  } }),
  geometricTimeline({ ...scenarioGeometryResponses, [centralIds[0]]: {
    ...scenarioGeometryResponses[centralIds[0]], coverMovement: {
      ...scenarioGeometryResponses[centralIds[0]].coverMovement,
      startMeters: { x: Number.NaN, y: 50 }
    }
  } })
]) {
  const result = sequenceTrial(badGeometry);
  assert.equal(result.evidence.routeCoverTiming.status, "invalid_or_incomplete");
  assert.equal(result.routeCoverAdjustment, noWindow.routeCoverAdjustment);
}


// Three distinct, explicit defending corridors: central third-man lane,
// named far-side channel after a switch, and depth toward our own goal line.
// All scenarios use the SAME XI and preserve first-phase press probability.
// Time values are authored test inputs, not real historical tracking data.
const spatialActions = {
  third_man: ["receive", "layoff", "third_runner", "through_pass"],
  switch_play: ["receive", "release", "switch_pass", "wide_attack"],
  direct: ["receive", "direct_ball", "first_touch", "support_run"]
};
const spatialChannels = {
  third_man: "central_between_lines",
  switch_play: "far_side_wide",
  direct: "depth_behind_press"
};
const spatialCases = [
  { route: "third_man", side: null,
    start: { x: 30, y: 55 }, cover: { x: 34, y: 55 },
    lateStart: { x: 18, y: 55 }, wrong: { x: 60, y: 55 },
    expectedRoles: 2 },
  { route: "switch_play", side: "right",
    start: { x: 50, y: 55 }, cover: { x: 60, y: 55 },
    lateStart: { x: 25, y: 55 }, wrong: { x: 8, y: 55 },
    expectedRoles: 1 },
  { route: "switch_play", side: "left",
    start: { x: 18, y: 55 }, cover: { x: 8, y: 55 },
    lateStart: { x: 43, y: 55 }, wrong: { x: 60, y: 55 },
    expectedRoles: 1 },
  { route: "direct", side: null,
    start: { x: 34, y: 38 }, cover: { x: 34, y: 32 },
    lateStart: { x: 34, y: 60 }, wrong: { x: 34, y: 80 },
    expectedRoles: 3 }
];
const routeSpatialPhase = (spec, options = {}) => {
  const targetFlank = options.side === undefined ? spec.side : options.side;
  const scouting = { pressEscapeRoute: spec.route };
  if (targetFlank !== null) scouting.pressEscapeTargetFlank = targetFlank;
  const supported = resolve(session("midfield_press_trap", {
    lineupSnapshot: eleven,
    opponent: { ...opponent, tacticalBehaviour: scouting }
  }), 0.99, 0.99);
  const ids = supported.counterplay.defensiveReply.evidence.supportingPlayerIds;
  assert.equal(ids.length, targetFlank === null && spec.route === "switch_play"
    ? 2 : spec.expectedRoles, spec.route + " role contract");
  const lateId = ids[ids.length - 1];
  const responses = Object.fromEntries(ids.map(id => [id, {
    recognitionDelaySeconds: 0.3, triggerActionId: "receive",
    ...(options.mustCoverByActionId !== undefined
      ? { mustCoverByActionId: options.mustCoverByActionId } : {}),
    coverMovement: {
      basis: "authored_pitch_geometry", startMeters:
        id === lateId && options.late ? spec.lateStart : spec.start,
      coverMeters: id === lateId && options.wrong ? spec.wrong : spec.cover,
      averageSpeedMetersPerSecond: 4
    }
  }]));
  if (options.noGeometry) {
    responses[lateId] = { recognitionDelaySeconds: 0.3,
      coverMoveSeconds: 1 };
  }
  const timeline = {
    basis: "authored_action_sequence", route: spec.route,
    actions: spatialActions[spec.route].map(id => ({
      id, durationSeconds: spec.route === "direct" ? 0.65 : 1
    })),
    pitchDimensionsMeters: { widthMeters: 68, lengthMeters: 105 },
    spatialLane: {
      basis: "authored_route_lane",
      route: options.wrongRoute ? "wrong_route" : spec.route,
      channel: options.wrongChannel ? "wrong_channel" : spatialChannels[spec.route],
      coordinateFrame: "defending_goal_y0_right_xmax",
      ...(spec.route === "switch_play" ? {
        targetFlank: options.laneFlank ?? spec.side
      } : {})
    },
    defenderResponsesByPlayerId: responses
  };
  if (options.noLane) delete timeline.spatialLane;
  if (options.noFrame) delete timeline.spatialLane.coordinateFrame;
  scouting.pressEscapeActionSequence = timeline;
  return resolve(session("midfield_press_trap", {
    lineupSnapshot: eleven,
    opponent: { ...opponent, tacticalBehaviour: scouting }
  }), 0.99, options.draw ?? 0.99);
};
for (const spec of spatialCases) {
  const timely = routeSpatialPhase(spec);
  const distant = routeSpatialPhase(spec, { late: true });
  assert.equal(timely.evidence.routeCoverTiming.status, "in_time", spec.route);
  assert.equal(distant.evidence.routeCoverTiming.status, "late", spec.route);
  assert.equal(timely.evidence.routeCoverTiming.spatialLane,
    spatialChannels[spec.route]);
  assert.equal(timely.evidence.routeCoverTiming.movementModel,
    "authored_pitch_geometry");
  assert.equal(timely.probability, distant.probability);
  assert.equal(timely.xgDeltaAgainst, distant.xgDeltaAgainst);
  assert.ok(timely.routeCoverAdjustment > 0);
  assert.equal(distant.routeCoverAdjustment, 0);
  const cutoff = (timely.containmentProbability +
    distant.containmentProbability) / 2;
  assert.equal(routeSpatialPhase(spec, { draw: cutoff }).status, "contained");
  assert.equal(routeSpatialPhase(spec, { late: true, draw: cutoff }).status,
    "escaped");
  const wrongLane = routeSpatialPhase(spec, { wrong: true });
  assert.equal(wrongLane.evidence.routeCoverTiming.status, "wrong_corridor");
  assert.equal(wrongLane.counterplay.defensiveReply
    .coverTimingExplanation.kind, "wrong_corridor");
  assert.equal(wrongLane.routeCoverAdjustment, 0,
    "a VALID authored defender moving to the wrong lane loses specialist cover");
  assert.equal(wrongLane.probability, timely.probability);
  for (const invalidOpts of [
    { wrongChannel: true }, { wrongRoute: true },
    { noFrame: true }, { noGeometry: true }
  ]) {
    const invalid = routeSpatialPhase(spec, invalidOpts);
    assert.equal(invalid.evidence.routeCoverTiming.status,
      "invalid_or_incomplete", spec.route + " " + JSON.stringify(invalidOpts));
    assert.equal(invalid.counterplay.defensiveReply
      .coverTimingExplanation.kind, "unknown");
    assert.ok(invalid.routeCoverAdjustment > 0,
      "invalid scenario does not fabricate a late recovery penalty");
  }
  // Route-specific deadline: a runner, far-side back or CB can reach the
  // FINAL corridor but miss the earlier pass that opens it.
  const deadlines = spec.route === "third_man"
    ? ["layoff", "third_runner"] :
      spec.route === "switch_play" ? ["switch_pass", "wide_attack"] :
        ["first_touch", "support_run"];
  const missedIntervention = routeSpatialPhase(spec, {
    mustCoverByActionId: deadlines[0]
  });
  const reachedIntervention = routeSpatialPhase(spec, {
    mustCoverByActionId: deadlines[1]
  });
  assert.equal(missedIntervention.evidence.routeCoverTiming.status, "late",
    spec.route + " early defensive intervention");
  assert.equal(reachedIntervention.evidence.routeCoverTiming.status, "in_time",
    spec.route + " late defensive intervention");
  assert.equal(missedIntervention.routeCoverAdjustment, 0);
  assert.equal(reachedIntervention.routeCoverAdjustment, timely.routeCoverAdjustment);
  assert.equal(missedIntervention.probability, reachedIntervention.probability);
  assert.equal(missedIntervention.xgDeltaAgainst, reachedIntervention.xgDeltaAgainst);
  const wrongAction = routeSpatialPhase(spec, {
    mustCoverByActionId: "action_not_on_this_route"
  });
  assert.equal(wrongAction.evidence.routeCoverTiming.status,
    "invalid_or_incomplete");
  assert.ok(wrongAction.routeCoverAdjustment > 0);
  const legacyCompatible = routeSpatialPhase(spec, { noLane: true });
  assert.equal(legacyCompatible.evidence.routeCoverTiming.status, "in_time");
  assert.equal(legacyCompatible.evidence.routeCoverTiming.spatialLane, null);
  if (spec.route === "switch_play") {
    assert.equal(routeSpatialPhase(spec, { laneFlank:
      spec.side === "left" ? "right" : "left" })
      .evidence.routeCoverTiming.status, "invalid_or_incomplete");
    // A spatially labelled wide lane cannot claim the correct specialist
    // when the attack destination is missing from the scouting source.
    const noScoutedSide = routeSpatialPhase(spec, { side: null });
    assert.equal(noScoutedSide.evidence.routeCoverTiming.status,
      "invalid_or_incomplete");
  }
}
// Defensive reactions are one LINKED chain, not three independent cover
// bonuses. A late first screen cannot be rescued by a timely FINAL position.
const defensiveTaskRoutes = {
  third_man: {
    actions: ["receive", "layoff", "third_runner", "through_pass"],
    tasks: ["screen_layoff", "follow_third_runner", "drop_for_through_pass"]
  },
  switch_play: {
    actions: ["receive", "release", "switch_pass", "wide_attack"],
    tasks: ["delay_release", "shift_to_far_side", "hold_wide_channel"]
  },
  direct: {
    actions: ["receive", "direct_ball", "first_touch", "support_run"],
    tasks: ["drop_behind_press", "challenge_first_touch", "protect_support_run"]
  }
};
const linkedDefensiveReply = (route, side = null, lateFirst = false,
  draw = 0.99, edit = null, handoffOptions = null) => {
  const config = defensiveTaskRoutes[route];
  const basePhase = route === "switch_play" && side
    ? targetedSwitch(side, eleven) : replyRun(route);
  const ids = basePhase.counterplay.defensiveReply.evidence.supportingPlayerIds;
  assert.ok(ids.length, route + " has known specialists");
  const stages = config.tasks.map((taskId, i) => ({
    taskId,
    triggerActionId: config.actions[i],
    recognitionDelaySeconds: 0.1,
    coverMoveSeconds: i === 0 ? (lateFirst ? 0.66 : 0.4) :
      i === 1 ? 0.2 : 0.3
  }));
  if (edit) edit(stages);
  const responders = Object.fromEntries(ids.map((id, i) => [id, i === 0 ?
    { defensiveActionChain: stages } :
    { recognitionDelaySeconds: 0.1,
      coverMoveSeconds: handoffOptions?.receiverMoveSeconds ?? 1.9 }]));
  const coverHandoff = handoffOptions ? {
    fromDefenderId: ids[0], toDefenderId: ids[1],
    releaseTaskId: config.tasks[1],
    coveredChannel: {
      third_man: "central_between_lines",
      switch_play: "far_side_wide", direct: "depth_behind_press"
    }[route],
    ...(side ? { targetFlank: side } : {})
  } : null;
  if (handoffOptions?.editHandoff) handoffOptions.editHandoff(coverHandoff);
  const timeline = {
    basis: "authored_action_sequence", route,
    actions: config.actions.map((id, i) => ({
      id, durationSeconds: [0.7, 0.5, 0.7, 1.2][i]
    })),
    defenderResponsesByPlayerId: responders,
    ...(coverHandoff ? { defenderCoverHandoff: coverHandoff } : {})
  };
  return resolve(session("midfield_press_trap", {
    lineupSnapshot: eleven,
    opponent: { ...opponent, tacticalBehaviour: {
      pressEscapeRoute: route,
      ...(side ? { pressEscapeTargetFlank: side } : {}),
      pressEscapeActionSequence: timeline
    } }
  }), 0.99, draw);
};
for (const [route, side] of [
  ["third_man", null], ["switch_play", null],
  ["switch_play", "left"], ["switch_play", "right"], ["direct", null]
]) {
  const timely = linkedDefensiveReply(route, side);
  const lateEarlyScreen = linkedDefensiveReply(route, side, true);
  const good = timely.evidence.routeCoverTiming;
  const late = lateEarlyScreen.evidence.routeCoverTiming;
  assert.equal(good.status, "in_time", route + " " + side);
  assert.equal(late.status, "late", route + " " + side);
  assert.equal(timely.counterplay.defensiveReply.coverTimingExplanation.kind,
    "in_time");
  assert.equal(lateEarlyScreen.counterplay.defensiveReply.coverTimingExplanation.kind,
    "late_task");
  assert.ok(lateEarlyScreen.counterplay.defensiveReply
    .coverTimingExplanation.description.length > 20);
  assert.equal(annotateOwnPressChances([
    { side: "against", quality: 0.1 }
  ], lateEarlyScreen)[0].tacticalMoment.counterplay
    .defensiveReply.coverTimingExplanation.kind, "late_task",
    "the replay chance must retain the same explanation");
  assert.equal(good.defensiveSequenceModel, "sequential_defender_tasks");
  assert.equal(good.defensiveTransitions.length, 3);
  assert.equal(late.defensiveTransitions[0].status, "late");
  assert.equal(late.defensiveTransitions[1].status, "in_time");
  assert.equal(late.defensiveTransitions[2].status, "in_time");
  assert.equal(late.criticalTaskId, defensiveTaskRoutes[route].tasks[0]);
  assert.equal(late.defensiveTransitions[2].completionSeconds,
    good.defensiveTransitions[2].completionSeconds,
    "same last arrival does NOT erase missed first transition");
  assert.equal(timely.probability, lateEarlyScreen.probability);
  assert.equal(timely.routeCoverAdjustment > 0, true);
  assert.equal(lateEarlyScreen.routeCoverAdjustment, 0);
  assert.equal(timely.xgDeltaAgainst, lateEarlyScreen.xgDeltaAgainst);
  const cutoff = (timely.containmentProbability +
    lateEarlyScreen.containmentProbability) / 2;
  assert.equal(linkedDefensiveReply(route, side, false, cutoff).status,
    "contained");
  assert.equal(linkedDefensiveReply(route, side, true, cutoff).status,
    "escaped");
  assert.equal(linkedDefensiveReply(route, side, false, cutoff).xgDeltaAgainst,
    0.02);
  assert.equal(linkedDefensiveReply(route, side, true, cutoff).xgDeltaAgainst,
    0.06);
  for (const badEdit of [
    stages => { stages[0].taskId = "task_from_another_route"; },
    stages => { stages[1].taskId = stages[0].taskId; },
    stages => { stages[1].triggerActionId = "missing_cue"; },
    stages => { stages[1].coverMoveSeconds = -1; },
    stages => { stages[1].coverMovement = { basis: "authored_pitch_geometry" }; }
  ]) {
    const bad = linkedDefensiveReply(route, side, false, 0.99, badEdit);
    assert.equal(bad.evidence.routeCoverTiming.status,
      "invalid_or_incomplete", route + " " + side + " invalid chain");
    assert.equal(bad.routeCoverAdjustment, timely.routeCoverAdjustment,
      "invalid chain stays neutral, never fabricates a defensive failure");
  }
}
// A player leaving to track the runner cannot leave his former corridor
// unattended. The receiver must be set BEFORE the source starts its next
// move. Both original individual covers are otherwise on time.
for (const route of ["third_man", "direct"]) {
  const onTime = linkedDefensiveReply(route, null, false, 0.99, null,
    { receiverMoveSeconds: 0.6 });
  const tooLate = linkedDefensiveReply(route, null, false, 0.99, null,
    { receiverMoveSeconds: 1.0 });
  const a = onTime.evidence.routeCoverTiming;
  const b = tooLate.evidence.routeCoverTiming;
  assert.equal(a.status, "in_time", route + " timely handoff");
  assert.equal(b.status, "late", route + " missing handoff");
  assert.equal(a.coverHandoff.status, "in_time");
  assert.equal(b.coverHandoff.status, "late");
  assert.equal(onTime.counterplay.defensiveReply.coverTimingExplanation.kind,
    "in_time");
  assert.equal(tooLate.counterplay.defensiveReply.coverTimingExplanation.kind,
    "late_handoff");
  assert.match(tooLate.counterplay.defensiveReply
    .coverTimingExplanation.description, /Avløseren/);
  assert.equal(a.coverHandoff.releaseSeconds, 0.8);
  assert.equal(a.coverHandoff.takeoverSeconds, 0.7);
  assert.equal(b.coverHandoff.takeoverSeconds, 1.1);
  assert.equal(b.coverHandoff.marginSeconds, -0.3);
  assert.equal(b.criticalDefenderId, b.coverHandoff.toDefenderId);
  assert.equal(b.criticalHandoff.releaseTaskId,
    defensiveTaskRoutes[route].tasks[1]);
  assert.equal(b.defensiveTransitions.every(step =>
    step.status === "in_time"), true,
    "all individual tasks succeed; only the missing transfer fails");
  assert.equal(onTime.probability, tooLate.probability);
  assert.ok(onTime.routeCoverAdjustment > 0);
  assert.equal(tooLate.routeCoverAdjustment, 0);
  assert.equal(onTime.xgDeltaAgainst, tooLate.xgDeltaAgainst);
  const threshold = (onTime.containmentProbability +
    tooLate.containmentProbability) / 2;
  assert.equal(linkedDefensiveReply(route, null, false, threshold, null,
    { receiverMoveSeconds: 0.6 }).status, "contained");
  assert.equal(linkedDefensiveReply(route, null, false, threshold, null,
    { receiverMoveSeconds: 1.0 }).status, "escaped");
  const noTransfer = linkedDefensiveReply(route);
  assert.equal(noTransfer.evidence.routeCoverTiming.coverHandoff, undefined,
    "old action chains must keep existing behaviour");
  for (const editHandoff of [
    h => { h.fromDefenderId = h.toDefenderId; },
    h => { h.toDefenderId = "unregistered-defender"; },
    h => { h.releaseTaskId = "missing-task"; },
    h => { h.releaseTaskId = defensiveTaskRoutes[route].tasks[0]; },
    h => { h.coveredChannel = "wrong_corridor"; },
    h => { h.targetFlank = "unknown"; }
  ]) {
    const bad = linkedDefensiveReply(route, null, false, 0.99, null,
      { receiverMoveSeconds: 0.6, editHandoff });
    assert.equal(bad.evidence.routeCoverTiming.status,
      "invalid_or_incomplete", route + " invalid handoff");
    assert.equal(bad.routeCoverAdjustment, noTransfer.routeCoverAdjustment,
      "untrusted handoffs are neutral, not asserted tactical failures");
  }
}
// Without a named target flank a switch-play handoff may not assert\n// that two opposite-side backs share one specific defensive corridor.\nconst unscoutedSwitchHandoff = linkedDefensiveReply("switch_play", null,\n  false, 0.99, null, { receiverMoveSeconds: 0.6 });\nassert.equal(unscoutedSwitchHandoff.evidence.routeCoverTiming.status,\n  "invalid_or_incomplete");\nassert.ok(unscoutedSwitchHandoff.routeCoverAdjustment > 0);\n// When the far-side back is the ONLY known relevant covering specialist,
// do not invent another fullback to create a handoff on either flank.
for (const side of ["left", "right"]) {
  const invalid = linkedDefensiveReply("switch_play", side, false, 0.99,
    null, { receiverMoveSeconds: 0.6 });
  assert.equal(invalid.evidence.routeCoverTiming.status,
    "invalid_or_incomplete");
  assert.ok(invalid.routeCoverAdjustment > 0);
}
// v7 counterfactual: same roles, formation, opposition, attack tempo and
// random draw, but ONE defensive slot has a DIFFERENT sourced player.
// Named authored inputs are remapped to the new player ID; we do not
// pretend to know a real player's tracking or sprint time.
const reactionStrongRecord = {
  strengths: ["pace", "positioning", "game_reading", "tackling"],
  attributes: { provenance: {
    pace: "belagt", positioning: "belagt",
    game_reading: "belagt", tackling: "belagt"
  } }
};
const reactionUnprovedRecord = {
  ...reactionStrongRecord,
  attributes: { provenance: { pace: "udokumentert", game_reading: "belagt" } }
};
const sourcedSkillEvidence = sourcedDefensiveReactionSkillsForPlayer;
assert.deepEqual(sourcedSkillEvidence(reactionStrongRecord),
  ["game_reading", "pace", "positioning", "tackling"]);
assert.deepEqual(sourcedSkillEvidence(reactionUnprovedRecord),
  ["game_reading"]);
// The matchday snapshot must carry sourced skills, never raw unproved claims.
const v7Snapshot = createLineupSnapshot({ assignments: [{
  player: { id: "sourced-defender", name: "Kontrollstopper", ...reactionStrongRecord },
  slot: { slotId: "cb1", position: "CB" },
  role: { id: "ball_playing_centre_back", name: "Stopper" },
  fit: { matchScore: 75 }
}] });
assert.deepEqual(v7Snapshot[0].sourcedDefensiveReactionSkills,
  sourcedSkillEvidence(reactionStrongRecord));
const v7DefenderId = centralIds[0];
const v7SecondId = centralIds[1];
const v7Fixture = (playerId, traits) => eleven.map(player =>
  player.playerId === v7DefenderId
    ? { ...player, playerId, sourcedDefensiveReactionSkills: traits } : player);
const v7Sequence = playerId => authoredSequence(0.2, {
  [playerId]: { recognitionDelaySeconds: 0.4, coverMoveSeconds: 1.75 },
  [v7SecondId]: { recognitionDelaySeconds: 0.4, coverMoveSeconds: 1.2 }
});
const v7Trial = (playerId, traits, draw = 0.99) =>
  sequenceTrial(v7Sequence(playerId), draw, undefined,
    v7Fixture(playerId, traits));
const v7Plain = v7Trial("ordinary-defender", []);
const v7Sourced = v7Trial("sourced-defender", sourcedSkillEvidence(reactionStrongRecord));
assert.equal(v7Plain.evidence.routeCoverTiming.status, "late");
assert.equal(v7Sourced.evidence.routeCoverTiming.status, "in_time");
assert.equal(v7Plain.evidence.routeCoverTiming.marginSeconds < 0, true);
assert.equal(v7Sourced.evidence.routeCoverTiming.marginSeconds > 0, true);
assert.equal(v7Plain.probability, v7Sourced.probability,
  "player effects do not buy another first-press probability");
assert.ok(v7Plain.routeCoverAdjustment === 0 && v7Sourced.routeCoverAdjustment > 0,
  "individual timing gates the ONE existing route-specific containment term");
assert.deepEqual(v7Plain.evidence.routeCoverTiming.defenderSkillTiming, undefined,
  "missing evidence is neutral");
assert.deepEqual(v7Sourced.evidence.routeCoverTiming.defenderSkillTiming[0].skills,
  ["game_reading", "pace", "positioning"]);
assert.ok(v7Sourced.evidence.routeCoverTiming.defenderSkillTiming[0].secondsSaved <= 0.25);
assert.match(v7Sourced.counterplay.defensiveReply.coverTimingExplanation.description,
  /Kildebelagte spilleregenskaper/);
assert.equal(sourcedSkillEvidence(reactionUnprovedRecord).includes("pace"), false);
const v7NotSourced = v7Trial("unproven-defender", []);
assert.equal(v7NotSourced.evidence.routeCoverTiming.status, v7Plain.evidence.routeCoverTiming.status);
const v7Midpoint = (v7Plain.containmentProbability + v7Sourced.containmentProbability) / 2;
assert.equal(v7Trial("ordinary-defender", [], v7Midpoint).status, "escaped");
assert.equal(v7Trial("sourced-defender", sourcedSkillEvidence(reactionStrongRecord),
  v7Midpoint).status, "contained");
assert.equal(v7Plain.xgDeltaAgainst, v7Sourced.xgDeltaAgainst,
  "identical chance roll still yields the old single terminal outcome, not stacked xG");
const v7WithNoTimeline = timedThird(undefined, 0.99,
  v7Fixture("sourced-defender", sourcedSkillEvidence(reactionStrongRecord)));
assert.equal(v7WithNoTimeline.evidence.routeCoverTiming.status, "not_provided");
assert.equal(v7WithNoTimeline.routeCoverAdjustment, noWindow.routeCoverAdjustment,
  "player speed is not inferred without an authored movement scenario");
console.log("OK: v7 one-player counterfactual, neutral provenance, single cover gate.");

console.log("OK: two-defender handoffs gate one existing cover term.");

console.log("OK: linked defensive tasks for all routes and both flanks.");

console.log("OK: four route/flank geometries require aligned tactical lanes.");

const resistant = resolve(session("high_press_343", {
  opponent: { ...opponent, pressResistance: 90 }
}), 0.4, 0.4);
assert.ok(resistant.probability < base.probability, "opponent press resistance matters");
const weakPlayers = resolve(session("high_press_343", {
  lineupSnapshot: lineup.map(p =>
    ["ST","LW","RW","DM","CM","CB"].includes(p.position)
      ? { ...p, matchScore: 44 } : p)
}), 0.4, 0.4);
assert.ok(base.probability > weakPlayers.probability,
  "same formation but worse collective role compatibility");
const regained = resolve(session(), 0, 0);
const contained = resolve(session(), 0.99, 0);
const escaped = resolve(session(), 0.99, 0.99);
assert.deepEqual([regained.status, contained.status, escaped.status],
  ["regain", "contained", "escaped"]);
assert.deepEqual([regained.xgDeltaAgainst, contained.xgDeltaAgainst, escaped.xgDeltaAgainst],
  [-0.01, 0.02, 0.06]);
assert.deepEqual([regained.side, contained.side, escaped.side], ["for", null, "against"]);
assert.ok(escaped.steps.some(s => s.result === "exposed"));
const exposed = resolve(session("high_press_343", {
  teamFitSnapshot: { ...session().teamFitSnapshot,
    tacticalProfile: {
      ...session().teamFitSnapshot.tacticalProfile, restDefenseScore: 42
    }}
}), 0.99, 0.99);
assert.equal(exposed.xgDeltaAgainst, 0.12);
assert.equal(resolve(session("high_press_343", {
  opponent: { ...opponent, styleTraits: { ...opponent.styleTraits, shortBuildUp: undefined } }
}), 0), null, "unknown build-up cannot trigger high press");
assert.equal(resolve(session("midfield_press_trap", {
  opponent: { ...opponent, styleTraits: { ...opponent.styleTraits, possessionControl: 40 } }
}), 0), null);
assert.equal(resolve(session("counter_press_recovery", {
  opponent: { ...opponent, transitionThreat: undefined,
    styleTraits: { ...opponent.styleTraits, transitionThreat: undefined } }
}), 0), null);
assert.equal(resolve(session("high_press_343", {
  opponent: { ...opponent, pressResistance: undefined }
}), 0), null);
assert.equal(resolve(session("high_press_343", {
  lineupSnapshot: lineup.map(p => p.position === "ST"
    ? { ...p, matchFitKnown: false } : p)
}), 0), null, "undocumented fit cannot masquerade as high press striker");
assert.equal(resolve(session("high_press_343", { causalPressingVersion: undefined }), 0), null);
assert.equal(resolve(session("wide_fast_433"), 0), null);
const shots = [{ side: "against", quality: 0.12 }, { side: "for", quality: 0.08 }];
assert.equal(annotateOwnPressChances(shots, contained), shots,
  "contained opponent escape must not claim a distinct shot");
assert.equal(annotateOwnPressChances(shots, escaped).filter(s => s.tacticalMoment).length, 1);
assert.equal(annotateOwnPressChances(shots, regained)[1].tacticalMoment.kind, "press_regain");
assert.equal(annotateOwnPressChances([], regained).length, 0, "no synthetic shots");

function seedFor(outcome) {
  for (let i = 0; i < 3000; i += 1) {
    const seed = session("high_press_343", { id: "press-match-" + i });
    const phase = resolve(seed,
      highPressPhaseRoll(seed, "0:own-pressure"),
      highPressPhaseRoll(seed, "0:press-protection"));
    if (phase?.status === outcome) return seed;
  }
  throw new Error("No deterministic press scenario " + outcome);
}
const oldRandom = Math.random;
try {
  Math.random = () => 0.99;
  for (const outcome of ["regain","contained","escaped"]) {
    const seed = seedFor(outcome);
    const played = advanceMatchClock(seed);
    const period = played.timeline[0];
    assert.equal(period.tacticalPhase.situation, "our_press_vs_opponent_build_up");
    assert.equal(period.tacticalPhase.status, outcome);
    assert.equal(period.tacticalXg, undefined, "no double payment of static edge");
    const diff = key => Math.round((period.expectedGoals[key] -
      period.baselineExpectedGoals[key]) * 100) / 100;
    assert.equal(diff("for"), period.tacticalPhase.xgDeltaFor);
    assert.equal(diff("against"), period.tacticalPhase.xgDeltaAgainst);
    assert.equal(played.minuteLog.length, period.chances);
    assert.equal(played.minuteLog.filter(m => m.tacticalMoment).length <= 1, true);
    assert.equal(advanceMatchClock(played), played);
    assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(seed))).timeline[0].tacticalPhase,
      period.tacticalPhase);
    const final = finalizeMatchdaySession(played);
    assert.equal(final.expectedGoals.for, period.expectedGoals.for);
    assert.equal(final.expectedGoals.against, period.expectedGoals.against);
  }
  const legacy = advanceMatchClock(session("high_press_343", {
    causalPressingVersion: undefined
  }));
  assert.equal(legacy.timeline[0].tacticalPhase, undefined);
} finally {
  Math.random = oldRandom;
}
// Real league profile: two sourced Glimt outlets, simulated route selection.
const glimtProfile = JSON.parse(readFileSync(new URL("../data/football_league_club_profiles.json", import.meta.url), "utf8")).profiles.find(p => p.clubId === "bodo_glimt");
assert.deepEqual(glimtProfile.tacticalBehaviour.pressEscapeCandidateRoutes, ["third_man", "switch_play"]);
const glimtOpponent = { ...glimtProfile, id: glimtProfile.clubId, strength: 72 };
const { tacticalBehaviour: _glimtOutlets, ...unknownGlimt } = glimtOpponent;
const glimtLineup = ["GK","CB","CB","DM","CM","AM","ST","LW","RW","LB","RB"].map((position,i) => ({
  position, playerId: "glimt-test-" + i, matchScore: 75, matchFitKnown: true,
  roleId: ({DM:"balancing_six",CM:"pressing_midfielder",CB:"ball_playing_centre_back",LB:"support_fullback",RB:"support_fullback"})[position] || "role_" + position
}));
const glimtWeakWide = glimtLineup.map(p => p.position === "LB" ? { ...p, roleId:"overlapping_fullback" } : p);
const glimtWeakCenter = glimtLineup.map(p => p.position === "CM" ? { ...p, roleId:"deep_playmaker" } : p.position === "LB" ? { ...p, matchScore:70 } : p);
const glimtRun = (lineupSnapshot, changes = {}, pressure = 0.99, protection = 0.99) =>
  resolve(session("high_press_343", {
    opponent: glimtOpponent, lineupSnapshot, causalOpponentRouteAdaptationVersion: 1,
    causalOpponentSequenceVersion: 1, ...changes
  }), pressure, protection);
const glimtWide = glimtRun(glimtWeakWide);
const glimtCenter = glimtRun(glimtWeakCenter);
assert.equal(glimtWide.counterplay.pathwayId, "switch_play");
assert.equal(glimtWide.evidence.opponentRouteAdaptation.candidates.find(p => p.route === "switch_play").targetFlank, "left");
assert.equal(glimtCenter.counterplay.pathwayId, "third_man");
assert.equal(glimtWide.probability, 0.405);
assert.equal(glimtCenter.probability, glimtWide.probability);
assert.equal(glimtWide.xgDeltaAgainst, 0.06);
assert.equal(glimtCenter.xgDeltaAgainst, 0.06);
assert.equal(glimtRun(glimtLineup).evidence.opponentRouteAdaptation.status, "insufficient_or_conflicting_evidence");
assert.equal(glimtRun(glimtLineup).counterplay, null);
assert.equal(glimtRun(glimtWeakWide, {opponent:unknownGlimt}).probability, 0.555);
assert.equal(glimtRun(glimtWeakWide, {causalOpponentRouteAdaptationVersion:undefined}).counterplay, null);
assert.equal(glimtRun(glimtWeakWide, {}, 0, 0.99).xgDeltaFor, 0.11);
assert.equal(glimtRun(glimtWeakWide, {}, 0.99, 0).xgDeltaAgainst, 0.02);

// Molde 2022: switching to the far-side wingback against concentrated press.
const moldeProfile = leagueProfiles.find(p => p.clubId === "molde");
assert.equal(moldeProfile.tacticalBehaviour.pressEscapeRoute, "switch_play");
assert.equal(moldeProfile.tacticalBehaviourEvidence.era, "2022");
const moldeOpponent = { ...moldeProfile, id: moldeProfile.clubId, strength: 72 };
const { tacticalBehaviour: _moldeEscape, ...unknownMolde } = moldeOpponent;
const moldeRun = (opponent, plan = "high_press_343", pressure = 0.99, protection = 0.99) =>
  resolve(session(plan, { opponent, lineupSnapshot: glimtLineup }), pressure, protection);
const moldeEscaped = moldeRun(moldeOpponent);
assert.equal(moldeEscaped.status, "escaped");
assert.equal(moldeEscaped.counterplay.pathwayId, "switch_play");
assert.equal(moldeEscaped.counterplay.documentedTargetFlank, null);
assert.equal(moldeEscaped.probability, 0.437);
assert.equal(moldeRun(unknownMolde).probability, 0.587);
assert.equal(moldeEscaped.containmentProbability, 0.593);
assert.equal(moldeEscaped.xgDeltaAgainst, 0.06);
assert.equal(moldeRun(moldeOpponent, "high_press_343", 0.99, 0).status, "contained");
assert.equal(moldeRun(moldeOpponent, "high_press_343", 0.99, 0).xgDeltaAgainst, 0.02);
assert.equal(moldeRun(moldeOpponent, "high_press_343", 0, 0.99).xgDeltaFor, 0.11);
assert.equal(moldeRun(moldeOpponent, "midfield_press_trap").counterplay.pathwayId, "switch_play");
assert.equal(moldeRun(moldeOpponent, "counter_press_recovery"), null);

// Eggen's attacking 4-3-3 remains the league identity. The direct Milan
// outlet is contextual evidence, not an automatic league escape route.
const rbkProfile = leagueProfiles.find(p => p.clubId === "rosenborg");
assert.ok(rbkProfile.style.includes("4-3-3"));
assert.ok(rbkProfile.attackingStyle.includes("løp i bakrom"));
assert.ok(rbkProfile.attackingStyle.includes("tredjebevegelser"));
assert.equal(rbkProfile.tacticalBehaviour.pressCoordination, "collective");
assert.equal(rbkProfile.tacticalBehaviour.passingLaneCover, "central");
assert.equal(rbkProfile.tacticalBehaviour.highPressEscapeRoute, undefined);
assert.equal(rbkProfile.tacticalBehaviour.pressEscapeRoute, undefined);
const rbkOpponent = { ...rbkProfile, id: rbkProfile.clubId, strength: 72 };
const rbkRun = (opponent, plan = "high_press_343", pressure = 0.99, protection = 0.99) =>
  resolve(session(plan, { opponent, lineupSnapshot: glimtLineup }), pressure, protection);
const rbkDefault = rbkRun(rbkOpponent);
assert.equal(rbkDefault.probability, 0.603);
assert.equal(rbkDefault.counterplay, null);
// A deliberately authored Milan-like situation can still use the direct route.
const milanScenario = { ...rbkOpponent, tacticalBehaviour: { ...rbkOpponent.tacticalBehaviour, highPressEscapeRoute: "direct" } };
const rbkEscaped = rbkRun(milanScenario);
assert.equal(rbkEscaped.counterplay.pathwayId, "direct");
assert.equal(rbkEscaped.probability, 0.453);
assert.equal(rbkEscaped.containmentProbability, 0.609);
assert.equal(rbkEscaped.xgDeltaAgainst, 0.06);
assert.deepEqual(rbkRun(milanScenario, "midfield_press_trap"), rbkRun(rbkOpponent, "midfield_press_trap"));

// Sourced opponent runs: a single causal period, not an automatic press escape.
const runFixture = session("wide_fast_433", {
  causalOpponentRunVersion: 1,
  opponent: rbkOpponent, lineupSnapshot: glimtLineup,
  tacticSnapshot: {id:"wide_fast_433",defensiveLine:"high"},
  planMatchup:{edge:1.5}
});
const runSequence = (changes = {}, draw = 0.43) =>
  resolveOpponentRunSequence({...runFixture,...changes},{rng:()=>draw});
const highRun = runSequence();
const lowRun = runSequence({activePlanSnapshot:{id:"wide_fast_433",defensiveLine:"low"}});
assert.equal(highRun.status,"breakthrough");
assert.equal(lowRun.status,"contained");
assert.equal(highRun.probability,0.552);
assert.equal(lowRun.probability,0.312);
assert.equal(highRun.xgDeltaAgainst,0.06);
assert.equal(lowRun.xgDeltaAgainst,-0.03);
assert.equal(highRun.evidence.eventCount,1);
assert.equal(highRun.evidence.randomDraws,1);
assert.equal(highRun.steps.length,4);
assert.equal(new Set(highRun.evidence.supportingPlayers.map(p=>p.playerId)).size,5);
assert.equal(runSequence({causalOpponentRunVersion:undefined}),null);
assert.equal(runSequence({opponent:{...rbkOpponent,tacticalBehaviour:{}}}),null);
assert.equal(runSequence({tacticSnapshot:{id:"wide_fast_433"}}),null);
assert.equal(runSequence({lineupSnapshot:glimtLineup.map(p=>p.position==="LB"?{...p,matchFitKnown:false}:p)}),null);
assert.ok(runSequence({lineupSnapshot:glimtLineup.map(p=>p.position==="CB"?{...p,matchScore:55}:p)}).probability>highRun.probability);
assert.equal(annotateOpponentRunChances([],highRun).length,0);
const runChances=[{side:"against"},{side:"against"},{side:"for"}];
assert.equal(annotateOpponentRunChances(runChances,highRun).filter(c=>c.tacticalMoment).length,1);
assert.equal(annotateOpponentRunChances(runChances,lowRun),runChances);
let runSeed;
for(let i=0;i<3000;i++){
  const s={...runFixture,id:"eggen-runs-"+i};
  const draw=highPressPhaseRoll(s,"0:opponent-runs");
  if(draw>=lowRun.probability&&draw<highRun.probability){runSeed=s;break;}
}
assert.ok(runSeed,"same deterministic roll separates high and low line");
const runRandom=Math.random;
try{
  Math.random=()=>0.99;
  for(const [s,status] of [[runSeed,"breakthrough"],[{...runSeed,activePlanSnapshot:{id:"wide_fast_433",defensiveLine:"low"}},"contained"]]){
    const played=advanceMatchClock(s),period=played.timeline[0];
    assert.equal(period.tacticalPhase.situation,"opponent_coordinated_runs");
    assert.equal(period.tacticalPhase.status,status);
    assert.equal(period.tacticalXg,undefined,"no duplicate plan-edge contribution");
    for(const side of ["for","against"]){
      assert.equal(Math.round((period.expectedGoals[side]-period.baselineExpectedGoals[side])*100)/100,
        period.tacticalPhase[side==="for"?"xgDeltaFor":"xgDeltaAgainst"]);
    }
    assert.equal(played.minuteLog.length,period.chances);
    assert.ok(played.minuteLog.filter(c=>c.tacticalMoment).length<=1);
    assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(s))).timeline[0].tacticalPhase,period.tacticalPhase);
  }
  assert.equal(advanceMatchClock({...runSeed,causalOpponentRunVersion:undefined}).timeline[0].tacticalPhase,undefined);
  const specialised=advanceMatchClock({...runSeed,selectedTacticId:"high_press_343",tacticSnapshot:{id:"high_press_343",defensiveLine:"high"}});
  assert.equal(specialised.timeline[0].tacticalPhase.situation,"our_press_vs_opponent_build_up","specialist phase retains priority");
}finally{Math.random=runRandom;}


// Rosenborg: compare the same five defenders with different responsibility
// units. Synthetic skill/fit fixtures, not historical player observations.
const runMarkingXI=(cb,dm,fb,marked=true)=>glimtLineup.map(p=>({...p,
  matchScore:p.position==="CB"?cb:p.position==="DM"?dm:["LB","RB"].includes(p.position)?fb:p.position==="CM"?55:p.matchScore,
  sourcedDefensiveReactionSkills:p.position==="CB"&&marked?["marking"]:[]}));
const markedRuns=(system,xi,extra={},roll=.43)=>runSequence({
  causalRunMarkingSystemVersion:1,markingSystem:system,lineupSnapshot:xi,...extra},roll);
for(const [xi,preferred] of [[runMarkingXI(90,60,80),"hold_zones"],[runMarkingXI(75,95,55),"track_runs"]]){
  const z=markedRuns("zonal",xi),m=markedRuns("man_oriented",xi),h=markedRuns("hybrid",xi);
  assert.equal(z.evidence.runMarking.choice,"hold_zones");
  assert.equal(m.evidence.runMarking.choice,"track_runs");
  assert.equal(h.evidence.runMarking.choice,preferred);
  assert.equal(h.probability,Math.min(z.probability,m.probability));
  for(const p of [z,m,h]){
    assert.equal(p.evidence.randomDraws,1);
    assert.equal(p.evidence.eventCount,1);
    assert.equal(p.evidence.runMarking.targetFlank,null);
    assert.ok(p.evidence.runMarking.probability-p.evidence.runMarking.baseline<=.06000001);
  }
}
const noRunMarkers=runMarkingXI(75,95,55,false);
assert.deepEqual(markedRuns("man_oriented",noRunMarkers),markedRuns(null,noRunMarkers));
assert.equal(markedRuns("hybrid",noRunMarkers).evidence.runMarking.choice,"hold_zones");
assert.deepEqual(markedRuns("zonal",noRunMarkers,{causalRunMarkingSystemVersion:undefined}),markedRuns(null,noRunMarkers));
const runCueOpponent={...rbkOpponent,tacticalBehaviour:{...rbkOpponent.tacticalBehaviour,defensiveLineCue:{basis:"authored_scenario"}}};
assert.deepEqual(markedRuns("zonal",noRunMarkers,{opponent:runCueOpponent}),markedRuns(null,noRunMarkers,{opponent:runCueOpponent}));
let markingRunDraws=0;
const runMarkingClockFixture={...runFixture,causalRunMarkingSystemVersion:1,markingSystem:"hybrid",lineupSnapshot:runMarkingXI(75,95,55)};
resolveOpponentRunSequence(runMarkingClockFixture,{rng:()=>{markingRunDraws++;return .4;}});
assert.equal(markingRunDraws,1);
const markingRunPeriod=advanceMatchClock(runMarkingClockFixture).timeline[0];
assert.equal(markingRunPeriod.tacticalPhase.evidence.runMarking.choice,"track_runs");
assert.equal(markingRunPeriod.tacticalXg,undefined);
for(const side of ["for","against"])assert.equal(Math.round((markingRunPeriod.expectedGoals[side]-markingRunPeriod.baselineExpectedGoals[side])*100)/100,
  markingRunPeriod.tacticalPhase[side==="for"?"xgDeltaFor":"xgDeltaAgainst"]);

// Late-match fatigue: use the same tiredness curve as substitutions.
const fatigueLineup = glimtLineup.map(p => ({...p,startFreshness:100,onFrom:0}));
const fatigueFixture = {...runFixture,causalOpponentRunFatigueVersion:1,lineupSnapshot:fatigueLineup,timeline:[]};
const fatigueRun = (minute,changes={}) => resolveOpponentRunSequence({...fatigueFixture,...changes},{minute,rng:()=>0.6});
const runPeriod = (status,to) => ({range:{to},tacticalPhase:{situation:"opponent_coordinated_runs",status,evidence:{opponentPattern:"coordinated_433_breakthrough"}}});
assert.equal(fatigueRun(0).probability,0.552);
assert.equal(fatigueRun(68).probability,0.597);
const tiredRun = fatigueRun(68,{lineupSnapshot:fatigueLineup.map(p=>({...p,startFreshness:40}))});
assert.equal(tiredRun.probability,0.669);
assert.equal(tiredRun.status,"breakthrough");
const repeatRun = fatigueRun(68,{timeline:[runPeriod("breakthrough",23),runPeriod("contained",45)]});
assert.equal(repeatRun.probability,0.567);
assert.equal(repeatRun.status,"contained");
assert.equal(repeatRun.evidence.fatigue.opponentRunLoad,0.03);
const freshSubs = fatigueRun(68,{lineupSnapshot:fatigueLineup.map(p=>p.position==="CB"?{...p,playerId:p.playerId+"-sub",onFrom:65}:p)});
assert.equal(freshSubs.probability,0.579);
assert.equal(fatigueRun(68,{lineupSnapshot:fatigueLineup.map(p=>({...p,startFreshness:undefined}))}).probability,0.552);
assert.equal(fatigueRun(68,{causalOpponentRunFatigueVersion:undefined}).probability,0.552);
assert.equal(fatigueRun(68,{timeline:[runPeriod("breakthrough",90)]}).probability,0.597);
assert.equal(fatigueRun(90,{timeline:Array.from({length:8},(_,i)=>runPeriod("breakthrough",10+i*10))}).evidence.fatigue.opponentRunLoad,0.06);
assert.equal(tiredRun.xgDeltaAgainst,0.06);
assert.equal(repeatRun.xgDeltaAgainst,-0.03);
assert.equal(tiredRun.evidence.randomDraws,1);
// Real clock integration: the first played period starts at zero; the
// subsequent period uses its real start and only completed timeline entries.
let fatigueClock={...fatigueFixture,id:"eggen-fatigue-clock",events:[{},{},{}]};
const savedRandom=Math.random;
try{
  Math.random=()=>0.99;
  for(let i=0;i<4;i++){
    fatigueClock=advanceMatchClock(fatigueClock);
    const period=fatigueClock.timeline[i];
    assert.equal(period.tacticalPhase.situation,"opponent_coordinated_runs");
    assert.equal(period.tacticalPhase.evidence.fatigue.minute,period.range.from-1);
    assert.equal(period.tacticalPhase.evidence.eventCount,1);
    assert.equal(period.tacticalXg,undefined);
    assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,
      period.tacticalPhase.xgDeltaAgainst);
  }
}finally{Math.random=savedRandom;}

// Brann's ball-near counterpress is a continuation of the SAME recovery.
const brannProfile = leagueProfiles.find(p=>p.clubId==="brann");
const brannOpponent = {...brannProfile,id:brannProfile.clubId,strength:72};
const brannSession = session("counter_press_recovery",{
  opponent:brannOpponent,causalRegainCounterpressVersion:1
});
const brannRetained=resolve(brannSession,0.3,0.99);
const brannLost=resolve(brannSession,0.6,0.99);
assert.equal(brannRetained.status,"regain");
assert.equal(brannRetained.probability,0.659);
assert.equal(brannRetained.evidence.regainCounterpress.conditionalReleaseProbability,0.693);
assert.equal(brannRetained.evidence.regainCounterpress.retainedRegainProbability,0.457);
assert.equal(brannRetained.xgDeltaFor,0.08);
assert.equal(brannLost.status,"regain_lost");
assert.equal(brannLost.side,null);
assert.equal(brannLost.xgDeltaFor,0);
assert.equal(brannLost.xgDeltaAgainst,0);
assert.equal(brannLost.evidence.regainCounterpress.extraRandomDraws,0);
assert.equal(brannLost.evidence.regainCounterpress.eventCount,1);
assert.equal(resolve(brannSession,0.99,0.99).status,"escaped");
assert.equal(resolve({...brannSession,causalRegainCounterpressVersion:undefined},0.6,0.99).status,"regain");
assert.equal(resolve({...brannSession,opponent:{...brannOpponent,tacticalBehaviour:{}}},0.6,0.99).status,"regain");
assert.equal(resolve({...brannSession,teamFitSnapshot:{tacticalProfile:{...brannSession.teamFitSnapshot.tacticalProfile,buildUpScore:undefined}}},0.6,0.99).status,"regain");
const brannChances=[{side:"for",quality:0.08},{side:"against",quality:0.07}];
assert.equal(annotateOwnPressChances(brannChances,brannLost),brannChances);
assert.equal(annotateOwnPressChances([],brannRetained).length,0);
let brannSeed;
for(let i=0;i<3000;i++){
  const candidate={...brannSession,id:"brann-regain-counterpress-"+i};
  if(resolve(candidate,highPressPhaseRoll(candidate,"0:own-pressure"),0.99)?.status==="regain_lost"){brannSeed=candidate;break;}
}
assert.ok(brannSeed);
const brannRandom=Math.random;
try{
  Math.random=()=>0.99;
  const played=advanceMatchClock(brannSeed),period=played.timeline[0];
  assert.equal(period.tacticalPhase.status,"regain_lost");
  assert.equal(period.tacticalPhase.xgDeltaFor,0);
  assert.equal(period.tacticalPhase.xgDeltaAgainst,0);
  assert.equal(period.tacticalXg,undefined);
  assert.equal(played.minuteLog.length,period.chances);
  assert.equal(played.minuteLog.filter(c=>c.tacticalMoment).length,0);
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(brannSeed))).timeline[0].tacticalPhase,period.tacticalPhase);
}finally{Math.random=brannRandom;}

// Collective workload: count only completed press actions.
const workloadFixture={...brannSession,causalOpponentPressWorkloadVersion:1};
const workloadPeriod=(segment,tacticalPhase)=>({segment,range:{to:(segment+1)*15},expectedGoals:{for:0.2,against:0.2},tacticalPhase});
const workloadFirst=resolve(workloadFixture,0.47,0.99);
const workloadBuild=s=>resolveHighPressBuildUp({...s,selectedTacticId:"patient_build_up",tacticSnapshot:{id:"patient_build_up"}},{rng:()=>0.35});
const workloadHigh=workloadBuild(workloadFixture);
const workloadHistory=[workloadPeriod(0,workloadFirst),workloadPeriod(1,workloadHigh),workloadPeriod(2,workloadFirst)];
const workloadLater=resolve({...workloadFixture,timeline:workloadHistory},0.47,0.99);
const workloadLaterHigh=workloadBuild({...workloadFixture,timeline:workloadHistory});
assert.equal(workloadFirst.status,"regain_lost");
assert.equal(workloadLater.status,"regain");
assert.equal(workloadLater.xgDeltaFor,0.08);
assert.equal(workloadLater.evidence.regainCounterpress.conditionalReleaseProbability,0.753);
assert.equal(workloadLater.evidence.regainCounterpress.retainedRegainProbability,0.496);
assert.equal(workloadLater.evidence.regainCounterpress.opponentPressWorkload.adjustment,0.06);
assert.equal(workloadHigh.status,"turnover");
assert.equal(workloadLaterHigh.status,"breakthrough");
assert.ok(Math.abs(workloadLaterHigh.probability-workloadHigh.probability-0.06)<=0.0011);
assert.equal(resolve({...workloadFixture,timeline:workloadHistory,causalOpponentPressWorkloadVersion:undefined},0.47,0.99).status,"regain_lost");
assert.equal(opponentPressWorkload({...workloadFixture,timeline:[workloadPeriod(0,workloadFirst),workloadPeriod(0,workloadFirst)]}).adjustment,0.02);
assert.equal(opponentPressWorkload({...workloadFixture,timeline:[workloadPeriod(0,{situation:"game_control_and_release",status:"controlled"})]}).adjustment,0);
assert.equal(opponentPressWorkload({...workloadFixture,timeline:Array.from({length:6},(_,i)=>workloadPeriod(i,workloadFirst))}).adjustment,0.08);
assert.equal(opponentPressWorkload({...workloadFixture,opponent:{...brannOpponent,tacticalBehaviour:{}}}),null);
let workloadClock={...workloadFixture,id:"brann-workload-clock",events:[{},{},{}]};
const workloadRandom=Math.random;
try{
  Math.random=()=>0.99;
  for(let i=0;i<4;i++){
    const prior=opponentPressWorkload(workloadClock);
    workloadClock=advanceMatchClock(workloadClock);
    const period=workloadClock.timeline[i];
    const continuation=period.tacticalPhase?.evidence?.regainCounterpress;
    if(continuation) assert.deepEqual(continuation.opponentPressWorkload,prior);
    assert.equal(period.tacticalXg,undefined);
    assert.equal(Math.round((period.expectedGoals.for-period.baselineExpectedGoals.for)*100)/100,period.tacticalPhase.xgDeltaFor);
  }
}finally{Math.random=workloadRandom;}

// Godset's switch-to-cross attack: distinct wide and box gates, one roll.
const godsetOpponent = {...leagueProfiles.find(p=>p.clubId==="stromsgodset"),id:"stromsgodset",strength:72};
const godsetFixture = session("wide_fast_433",{
  causalOpponentSwitchCrossVersion:1,opponent:godsetOpponent,
  lineupSnapshot:glimtLineup,tacticSnapshot:{id:"wide_fast_433",defensiveLine:"medium"}
});
const godsetCross = (draw,changes={})=>resolveOpponentSwitchCrossSequence({...godsetFixture,...changes},{rng:()=>draw});
const godsetChance=godsetCross(0.1),godsetBox=godsetCross(0.3),godsetWide=godsetCross(0.6);
assert.equal(godsetChance.status,"breakthrough");
assert.equal(godsetBox.status,"box_contained");
assert.equal(godsetWide.status,"wide_contained");
assert.equal(godsetChance.probability,0.195);
assert.equal(godsetChance.evidence.crossProbability,0.456);
assert.equal(godsetChance.evidence.conditionalBoxProbability,0.428);
assert.equal(godsetChance.xgDeltaAgainst,0.07);
assert.equal(godsetBox.xgDeltaAgainst,-0.02);
assert.equal(godsetWide.xgDeltaAgainst,-0.03);
assert.equal(godsetChance.evidence.eventCount,1);
assert.equal(godsetChance.evidence.randomDraws,1);
assert.equal(godsetChance.evidence.targetFlank,null);
const godsetWeakWide=godsetCross(0.1,{lineupSnapshot:glimtLineup.map(p=>["LB","RB"].includes(p.position)?{...p,matchScore:55}:p)});
const godsetWeakBox=godsetCross(0.1,{lineupSnapshot:glimtLineup.map(p=>p.position==="CB"?{...p,matchScore:55}:p)});
assert.equal(godsetWeakWide.evidence.crossProbability,0.536);
assert.equal(godsetWeakWide.evidence.conditionalBoxProbability,0.428);
assert.equal(godsetWeakBox.evidence.crossProbability,0.456);
assert.equal(godsetWeakBox.evidence.conditionalBoxProbability,0.508);
assert.equal(godsetCross(0.1,{causalOpponentSwitchCrossVersion:undefined}),null);
assert.equal(godsetCross(0.1,{lineupSnapshot:glimtLineup.filter(p=>p.position!=="LB")}),null);
assert.equal(godsetCross(0.1,{opponent:{...godsetOpponent,tacticalBehaviour:{}}}),null);
assert.equal(godsetCross(NaN),null);
assert.equal(annotateOpponentRunChances([{side:"against"},{side:"against"}],godsetChance).filter(c=>c.tacticalMoment).length,1);
assert.equal(annotateOpponentRunChances([{side:"against"}],godsetBox)[0].tacticalMoment,undefined);
assert.equal(annotateOpponentRunChances([],godsetChance).length,0);
let godsetSeed;
for(let i=0;i<3000;i++){
  const s={...godsetFixture,id:"godset-cross-"+i};
  if(godsetCross(highPressPhaseRoll(s,"0:opponent-switch-cross")).status==="breakthrough"){godsetSeed=s;break;}
}
assert.ok(godsetSeed);
const godsetRandom=Math.random;
try{
  Math.random=()=>0.99;
  const played=advanceMatchClock(godsetSeed),period=played.timeline[0];
  assert.equal(period.tacticalPhase.situation,"opponent_switch_cross");
  assert.equal(period.tacticalPhase.status,"breakthrough");
  assert.equal(period.tacticalXg,undefined);
  assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,period.tacticalPhase.xgDeltaAgainst);
  assert.equal(played.minuteLog.length,period.chances);
  assert.ok(played.minuteLog.filter(c=>c.tacticalMoment).length<=1);
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(godsetSeed))).timeline[0].tacticalPhase,period.tacticalPhase);
  assert.equal(advanceMatchClock({...godsetSeed,causalOpponentSwitchCrossVersion:undefined}).timeline[0].tacticalPhase,undefined);
}finally{Math.random=godsetRandom;}

// A contained cross can release a counter only with actual supporting roles.
const crossRecoveryLineup=glimtLineup.map(p=>p.position==="ST"?{...p,roleId:"channel_runner"}:p);
const crossRecoveryFixture={...godsetFixture,causalOpponentCrossRecoveryVersion:1,
  lineupSnapshot:crossRecoveryLineup,tacticSnapshot:{id:"wide_fast_433",defensiveLine:"medium",tempo:"fast"}};
const crossRelease=(draw,changes={})=>resolveOpponentSwitchCrossSequence({...crossRecoveryFixture,...changes},{rng:()=>draw});
const crossReleased=crossRelease(0.3),crossHeld=crossRelease(0.4);
assert.equal(crossReleased.status,"counterattack");
assert.equal(crossReleased.side,"for");
assert.equal(crossReleased.probability,0.195);
assert.equal(crossReleased.xgDeltaFor,0.06);
assert.equal(crossReleased.xgDeltaAgainst,-0.02);
assert.equal(crossReleased.evidence.crossRecovery.conditionalReleaseProbability,0.53);
assert.equal(crossReleased.evidence.crossRecovery.unconditionalCounterProbability,0.138);
assert.equal(crossReleased.evidence.crossRecovery.extraRandomDraws,0);
assert.equal(crossReleased.evidence.eventCount,1);
assert.equal(crossReleased.evidence.randomDraws,1);
assert.equal(crossRelease(0.1).status,"breakthrough");
assert.equal(crossRelease(0.1).evidence.crossRecovery,undefined);
assert.equal(crossRelease(0.6).status,"wide_contained");
assert.equal(crossRelease(0.6).evidence.crossRecovery,undefined);
assert.equal(crossHeld.status,"box_contained");
assert.equal(crossHeld.xgDeltaFor,0);
assert.equal(crossRelease(0.3,{causalOpponentCrossRecoveryVersion:undefined}).status,"box_contained");
assert.equal(crossRelease(0.3,{tacticSnapshot:{...crossRecoveryFixture.tacticSnapshot,tempo:"controlled"}}).status,"box_contained");
assert.equal(crossRelease(0.3,{opponent:{...godsetOpponent,tacticalBehaviour:{...godsetOpponent.tacticalBehaviour,crossRecoveryExposure:undefined}}}).status,"box_contained");
assert.equal(crossRelease(0.3,{lineupSnapshot:crossRecoveryLineup.map(p=>p.position==="ST"?{...p,roleId:"box_striker"}:p)}).status,"box_contained");
assert.equal(crossRelease(0.3,{lineupSnapshot:crossRecoveryLineup.map(p=>p.position==="ST"?{...p,matchScore:55}:p)}).evidence.crossRecovery.conditionalReleaseProbability,0.49);
const crossAnnotated=annotateOpponentRunChances([{side:"against"},{side:"for"},{side:"for"}],crossReleased);
assert.equal(crossAnnotated.filter(c=>c.tacticalMoment).length,1);
assert.equal(crossAnnotated[1].tacticalMoment.kind,"cross_recovery_counterattack");
assert.equal(crossAnnotated[1].tacticalMoment.xgDelta,0.06);
assert.equal(annotateOpponentRunChances([],crossReleased).length,0);
let crossRecoverySeed;
for(let i=0;i<3000;i++){
  const s={...crossRecoveryFixture,id:"godset-cross-recovery-"+i};
  if(crossRelease(highPressPhaseRoll(s,"0:opponent-switch-cross")).status==="counterattack"){crossRecoverySeed=s;break;}
}
assert.ok(crossRecoverySeed);
const crossRecoveryRandom=Math.random;
try{
  Math.random=()=>0.99;
  const played=advanceMatchClock(crossRecoverySeed),period=played.timeline[0];
  assert.equal(period.tacticalPhase.status,"counterattack");
  assert.equal(period.tacticalPhase.situation,"opponent_switch_cross");
  assert.equal(period.tacticalXg,undefined);
  for(const side of ["for","against"]){
    assert.equal(Math.round((period.expectedGoals[side]-period.baselineExpectedGoals[side])*100)/100,period.tacticalPhase[side==="for"?"xgDeltaFor":"xgDeltaAgainst"]);
  }
  assert.equal(played.minuteLog.length,period.chances);
  assert.ok(played.minuteLog.filter(c=>c.tacticalMoment).length<=1);
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(crossRecoverySeed))).timeline[0].tacticalPhase,period.tacticalPhase);
  assert.equal(advanceMatchClock({...crossRecoverySeed,causalOpponentCrossRecoveryVersion:undefined}).timeline[0].tacticalPhase.status,"box_contained");
}finally{Math.random=crossRecoveryRandom;}

// Bengtsson's zonal pressure, cover and shifting: one linked possession.
const vifOpponent={...leagueProfiles.find(p=>p.clubId==="valerenga"),id:"valerenga",strength:72};
const vifFixture=session("wide_fast_433",{causalOpponentZonalShiftVersion:1,opponent:vifOpponent,lineupSnapshot:glimtLineup,tacticSnapshot:{id:"wide_fast_433"}});
const vifRun=(draw,changes={})=>resolveOpponentZonalShift({...vifFixture,...changes},{rng:()=>draw});
const vifSuccess=vifRun(0.2),vifShift=vifRun(0.5),vifPressure=vifRun(0.8);
assert.equal(vifSuccess.status,"advantage");
assert.equal(vifSuccess.probability,0.366);
assert.equal(vifSuccess.evidence.circulationProbability,0.654);
assert.equal(vifSuccess.evidence.conditionalPenetrationProbability,0.56);
assert.equal(vifShift.evidence.stop,"shift_cover");
assert.equal(vifPressure.evidence.stop,"ball_pressure");
assert.equal(vifSuccess.xgDeltaFor,0.06);
assert.equal(vifShift.xgDeltaFor,-0.03);
assert.equal(vifPressure.xgDeltaFor,-0.03);
assert.ok([vifSuccess,vifShift,vifPressure].every(p=>p.xgDeltaAgainst===0));
assert.equal(vifShift.side,null);
assert.equal(vifPressure.side,null);
assert.equal(vifSuccess.evidence.eventCount,1);
assert.equal(vifSuccess.evidence.randomDraws,1);
assert.equal(vifSuccess.evidence.targetFlank,null);
const vifWeak=vifRun(0.2,{lineupSnapshot:glimtLineup.map(p=>["LW","RW","LB","RB"].includes(p.position)?{...p,matchScore:55}:p)});
assert.equal(vifWeak.probability,0.297);
const vifShallow=vifRun(0.2,{teamFitSnapshot:{tacticalProfile:{...vifFixture.teamFitSnapshot.tacticalProfile,depthScore:51}}});
assert.equal(vifShallow.evidence.circulationProbability,0.654);
assert.equal(vifShallow.evidence.conditionalPenetrationProbability,0.48);
assert.equal(vifRun(0.2,{causalOpponentZonalShiftVersion:undefined}),null);
assert.equal(vifRun(0.2,{opponent:{...vifOpponent,tacticalBehaviour:{pressCoordination:"collective"}}}),null);
assert.equal(vifRun(0.2,{lineupSnapshot:glimtLineup.filter(p=>!["LB","LW"].includes(p.position))}),null);
assert.equal(vifRun(0.2,{tacticSnapshot:{id:"high_press_343"}}),null);
assert.equal(vifRun(NaN),null);
const vifChances=[{side:"against"},{side:"for"},{side:"for"}];
const vifAnnotated=annotateOpponentZonalShiftChances(vifChances,vifSuccess);
assert.equal(vifAnnotated.filter(c=>c.tacticalMoment).length,1);
assert.equal(vifAnnotated[1].tacticalMoment.kind,"zonal_shift_beaten");
assert.equal(annotateOpponentZonalShiftChances(vifChances,vifShift),vifChances);
assert.equal(annotateOpponentZonalShiftChances([],vifSuccess).length,0);
let vifSeed;
for(let i=0;i<3000;i++){
  const s={...vifFixture,id:"vif-zonal-shift-"+i};
  if(vifRun(highPressPhaseRoll(s,"0:opponent-zonal-shift")).status==="advantage"){vifSeed=s;break;}
}
assert.ok(vifSeed);
const vifRandom=Math.random;
try{
  Math.random=()=>0.99;
  const played=advanceMatchClock(vifSeed),period=played.timeline[0];
  assert.equal(period.tacticalPhase.situation,"opponent_zonal_shift");
  assert.equal(period.tacticalPhase.status,"advantage");
  assert.equal(period.tacticalXg,undefined);
  assert.equal(Math.round((period.expectedGoals.for-period.baselineExpectedGoals.for)*100)/100,period.tacticalPhase.xgDeltaFor);
  assert.equal(played.minuteLog.length,period.chances);
  assert.ok(played.minuteLog.filter(c=>c.tacticalMoment).length<=1);
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(vifSeed))).timeline[0].tacticalPhase,period.tacticalPhase);
  assert.equal(advanceMatchClock({...vifSeed,causalOpponentZonalShiftVersion:undefined}).timeline[0].tacticalPhase,undefined);
}finally{Math.random=vifRandom;}

// Switch timing: identical XI and two existing gates, one draw.
const switchActors=vifSuccess.evidence.supportingPlayers;
const [switchPivot,switchLeft,switchRight,switchRunner]=switchActors.map(p=>p.playerId);
const switchCue={basis:"authored_scenario",evidence:"supported",planId:"wide_fast_433",period:0,
  fromFlank:"left",targetFlank:"right",originId:switchLeft,pivotId:switchPivot,
  receiverId:switchRight,runnerId:switchRunner,receiptSeconds:3,coverArrivalSeconds:4,residualCover:"open"};
const switchFixture=patch=>({...vifFixture,opponent:{...vifOpponent,tacticalBehaviour:{
  ...vifOpponent.tacticalBehaviour,ownTimedSwitch:{...switchCue,...patch}}}});
const switchRun=(patch={},draw=.01)=>resolveOpponentZonalShift(switchFixture(patch),{rng:()=>draw});
const quickSwitch=switchRun(),slowSwitch=switchRun({receiptSeconds:4});
assert.equal(quickSwitch.evidence.targetFlank,"right");
assert.equal(quickSwitch.evidence.timedSwitch.windowOpen,true);
assert.equal(slowSwitch.evidence.timedSwitch.windowOpen,false);
assert.equal(quickSwitch.evidence.circulationProbability,vifSuccess.evidence.circulationProbability);
assert.equal(slowSwitch.evidence.circulationProbability,vifSuccess.evidence.circulationProbability);
assert.ok(quickSwitch.probability>vifSuccess.probability);
assert.ok(slowSwitch.probability<vifSuccess.probability);
assert.equal(quickSwitch.xgDeltaFor,slowSwitch.xgDeltaFor);
assert.equal(quickSwitch.xgDeltaAgainst,slowSwitch.xgDeltaAgainst);
const switchMid=(quickSwitch.probability+slowSwitch.probability)/2;
assert.equal(switchRun({},switchMid).status,"advantage");
assert.equal(switchRun({receiptSeconds:4},switchMid).status,"countered");
assert.equal(switchRun({residualCover:"covered"}).probability,slowSwitch.probability);
const mirrorSwitch=switchRun({fromFlank:"right",targetFlank:"left",originId:switchRight,receiverId:switchLeft});
assert.equal(mirrorSwitch.evidence.targetFlank,"left");
assert.equal(mirrorSwitch.probability,quickSwitch.probability);
assert.equal(switchRun({},.99).evidence.stop,"ball_pressure");
for(const patch of [{period:1},{planId:"other"},{targetFlank:"left"},{receiverId:switchLeft},
  {originId:switchRunner},{runnerId:switchPivot},{receiptSeconds:0},{coverArrivalSeconds:NaN},
  {residualCover:"unknown"},{evidence:"unknown"}]){
  assert.deepEqual(switchRun(patch),vifRun(.01));
}
let switchDraws=0;
assert.deepEqual(resolveOpponentZonalShift(switchFixture({}),{rng:()=>{switchDraws++;return .01;}}),quickSwitch);
assert.equal(switchDraws,1);
assert.deepEqual(resolveOpponentZonalShift(JSON.parse(JSON.stringify(switchFixture({}))),{rng:()=>.01}),quickSwitch);
const switchedPeriod=advanceMatchClock({...switchFixture({}),id:vifSeed.id}).timeline[0];
assert.equal(switchedPeriod.tacticalPhase.situation,"opponent_zonal_shift");
assert.equal(switchedPeriod.tacticalPhase.evidence.timedSwitch.receiverId,switchRight);
assert.equal(switchedPeriod.tacticalXg,undefined);
console.log("OK: opposite-flank switch, cover deadline, residual cover, single gate and clock");

// Agreed backward-pass signal: no extra gate or automatic bonus.
const signalCue={kind:"backward_pass",agreedResponse:"switch_play",
  passerId:switchLeft,supportId:switchPivot,wideReceiverId:switchRight,runnerId:switchRunner,
  completedSeconds:1,wideStartSeconds:1,runnerStartSeconds:2,
  wideAcknowledged:true,runnerAcknowledged:true};
const signalRun=(patch={},timing={},draw=.01)=>switchRun({...timing,signalPass:{...signalCue,...patch}},draw);
const signalled=signalRun(),unheard=signalRun({runnerAcknowledged:false}),
  premature=signalRun({wideStartSeconds:.5}),lateSignal=signalRun({runnerStartSeconds:3});
assert.equal(signalled.evidence.timedSwitch.signal.coordinated,true);
assert.equal(signalled.evidence.timedSwitch.usableWindow,true);
assert.equal(signalled.probability,quickSwitch.probability,"no signal bonus on top of an open switch");
for(const phase of [unheard,premature,lateSignal]){
  assert.equal(phase.evidence.timedSwitch.windowOpen,true);
  assert.equal(phase.evidence.timedSwitch.usableWindow,false);
  assert.equal(phase.evidence.timedSwitch.signal.coordinated,false);
  assert.equal(phase.probability,slowSwitch.probability);
  assert.equal(phase.evidence.circulationProbability,quickSwitch.evidence.circulationProbability);
  assert.equal(phase.xgDeltaFor,signalled.xgDeltaFor);
}
assert.equal(signalRun({}, {residualCover:"covered"}).evidence.timedSwitch.usableWindow,false);
assert.equal(signalRun({}, {receiptSeconds:4,coverArrivalSeconds:4}).probability,slowSwitch.probability);
assert.equal(signalRun({}, {},switchMid).status,"advantage");
assert.equal(signalRun({wideAcknowledged:false},{},switchMid).status,"countered");
assert.equal(signalRun({}, {},.99).evidence.stop,"ball_pressure");
for(const patch of [{kind:"forward_pass"},{agreedResponse:"unknown"},{passerId:switchRight},
  {supportId:switchRunner},{wideReceiverId:switchLeft},{runnerId:switchPivot},
  {completedSeconds:3},{wideAcknowledged:undefined},{runnerStartSeconds:NaN}]){
  assert.deepEqual(signalRun(patch),quickSwitch,"unverified signal cannot modify the timed switch");
}
let signalDraws=0;
assert.deepEqual(resolveOpponentZonalShift(switchFixture({signalPass:signalCue}),
  {rng:()=>{signalDraws++;return .01;}}),signalled);
assert.equal(signalDraws,1);
assert.deepEqual(resolveOpponentZonalShift(JSON.parse(JSON.stringify(switchFixture({signalPass:signalCue}))),
  {rng:()=>.01}),signalled);
const signalPeriod=advanceMatchClock({...switchFixture({signalPass:signalCue}),id:vifSeed.id}).timeline[0];
assert.equal(signalPeriod.tacticalPhase.evidence.timedSwitch.signal.coordinated,true);
assert.equal(signalPeriod.tacticalXg,undefined);
console.log("OK: agreed backward-pass signal, acknowledged timed movement, no stacked bonus");

// Bengtsson's longer-pass principle: reception and support are linked.
const vifOutletFixture=session("midfield_press_trap",{causalOpponentRehearsedOutletVersion:1,
  opponent:vifOpponent,lineupSnapshot:glimtLineup,tacticSnapshot:{id:"midfield_press_trap",defensiveLine:"medium"}});
const vifOutlet=(draw,changes={})=>resolveOpponentRehearsedOutlet({...vifOutletFixture,...changes},{rng:()=>draw});
const outletSuccess=vifOutlet(0.1),outletSupport=vifOutlet(0.3),outletReception=vifOutlet(0.6);
assert.equal(outletSuccess.status,"breakthrough");
assert.equal(outletSupport.status,"support_contained");
assert.equal(outletReception.status,"reception_contained");
assert.equal(outletSuccess.probability,0.206);
assert.equal(outletSuccess.evidence.receptionProbability,0.472);
assert.equal(outletSuccess.evidence.conditionalContinuationProbability,0.436);
assert.equal(outletSuccess.xgDeltaAgainst,0.06);
assert.equal(outletSupport.xgDeltaAgainst,-0.03);
assert.equal(outletReception.xgDeltaAgainst,-0.03);
assert.equal(outletSuccess.evidence.targetFlank,null);
assert.equal(outletSuccess.evidence.randomDraws,1);
assert.equal(vifOutlet(0.1,{tacticSnapshot:{id:"high_press_343",defensiveLine:"high"}}).probability,0.232);
assert.equal(vifOutlet(0.1,{tacticSnapshot:{id:"low_block_transition_541",defensiveLine:"low"}}).probability,0.18);
const outletWeakCB=vifOutlet(0.1,{lineupSnapshot:glimtLineup.map(p=>p.position==="CB"?{...p,matchScore:55}:p)});
const outletWeakSupport=vifOutlet(0.1,{lineupSnapshot:glimtLineup.map(p=>["DM","CM","LB","RB"].includes(p.position)?{...p,matchScore:55}:p)});
assert.equal(outletWeakCB.evidence.receptionProbability,0.572);
assert.equal(outletWeakCB.evidence.conditionalContinuationProbability,0.436);
assert.equal(outletWeakSupport.evidence.receptionProbability,0.472);
assert.equal(outletWeakSupport.evidence.conditionalContinuationProbability,0.516);
assert.equal(vifOutlet(0.1,{causalOpponentRehearsedOutletVersion:undefined}),null);
assert.equal(vifOutlet(0.1,{opponent:{...vifOpponent,tacticalBehaviour:{}}}),null);
assert.equal(vifOutlet(0.1,{lineupSnapshot:glimtLineup.filter(p=>p.position!=="LB")}),null);
assert.equal(vifOutlet(0.1,{tacticSnapshot:{id:"midfield_press_trap"}}),null);
assert.equal(vifOutlet(NaN),null);
const outletChances=[{side:"for"},{side:"against"},{side:"against"}];
const outletAnnotated=annotateOpponentRehearsedOutletChances(outletChances,outletSuccess);
assert.equal(outletAnnotated.filter(c=>c.tacticalMoment).length,1);
assert.equal(outletAnnotated[1].tacticalMoment.kind,"opponent_rehearsed_outlet");
assert.equal(annotateOpponentRehearsedOutletChances(outletChances,outletSupport),outletChances);
assert.equal(annotateOpponentRehearsedOutletChances([],outletSuccess).length,0);
let outletSeed;
for(let i=0;i<3000;i++){
  const s={...vifOutletFixture,id:"vif-outlet-"+i};
  if(vifOutlet(highPressPhaseRoll(s,"0:opponent-rehearsed-outlet")).status==="breakthrough"){outletSeed=s;break;}
}
assert.ok(outletSeed);
const outletRandom=Math.random;
try{
  Math.random=()=>0.99;
  const played=advanceMatchClock(outletSeed),period=played.timeline[0];
  assert.equal(period.tacticalPhase.situation,"opponent_rehearsed_outlet");
  assert.equal(period.tacticalPhase.status,"breakthrough");
  assert.equal(period.tacticalXg,undefined);
  assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,period.tacticalPhase.xgDeltaAgainst);
  assert.equal(played.minuteLog.length,period.chances);
  assert.ok(played.minuteLog.filter(c=>c.tacticalMoment).length<=1);
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(outletSeed))).timeline[0].tacticalPhase,period.tacticalPhase);
  assert.equal(advanceMatchClock({...outletSeed,causalOpponentRehearsedOutletVersion:undefined}).timeline[0].tacticalPhase,undefined);
  const zonal=advanceMatchClock({...outletSeed,causalOpponentZonalShiftVersion:1,selectedTacticId:"wide_fast_433",tacticSnapshot:{id:"wide_fast_433",defensiveLine:"medium"}});
  assert.equal(zonal.timeline[0].tacticalPhase.situation,"opponent_zonal_shift");
}finally{Math.random=outletRandom;}

// LSK: a clearance is not the same as control of the loose ball.
const lskProfile=leagueProfiles.find(p=>p.clubId==="lillestrom");
assert.equal(lskProfile.tacticalBehaviour.attackingRunPattern,"direct_duel_second_ball");
assert.equal(lskProfile.tacticalBehaviour.pressEscapeRoute,undefined);
const lskFixture=session("midfield_press_trap",{causalOpponentDirectSecondBallVersion:1,
  opponent:{...lskProfile,id:"lillestrom",strength:72},lineupSnapshot:glimtLineup,
  tacticSnapshot:{id:"midfield_press_trap",defensiveLine:"medium"}});
const lskRun=(draw,changes={})=>resolveOpponentDirectSecondBall({...lskFixture,...changes},{rng:()=>draw});
const lskBoth=lskRun(0.1),lskFirst=lskRun(0.3),lskSecond=lskRun(0.55),lskNeither=lskRun(0.8);
assert.deepEqual([lskBoth,lskFirst,lskSecond,lskNeither].map(p=>p.status),
  ["duel_and_second_ball","second_ball_contained","second_ball_recovered","both_contained"]);
assert.deepEqual([lskBoth,lskFirst,lskSecond,lskNeither].map(p=>p.xgDeltaAgainst),[0.07,-0.03,0.04,-0.03]);
assert.equal(lskBoth.evidence.firstDuelProbability,0.472);
assert.equal(lskBoth.evidence.secondBallAfterWonDuelProbability,0.556);
assert.equal(lskBoth.evidence.secondBallAfterLostDuelProbability,0.316);
assert.equal(lskBoth.probability,0.429);
assert.equal(lskSecond.evidence.firstDuelWonByOpponent,false);
assert.equal(lskSecond.evidence.secondBallWonByOpponent,true);
const lskWeakBacks=lskRun(0.1,{lineupSnapshot:glimtLineup.map(p=>p.position==="CB"?{...p,matchScore:55}:p)});
const lskWeakScreen=lskRun(0.1,{lineupSnapshot:glimtLineup.map(p=>["DM","CM"].includes(p.position)?{...p,matchScore:55}:p)});
assert.ok(lskWeakBacks.evidence.firstDuelProbability>lskBoth.evidence.firstDuelProbability);
assert.equal(lskWeakBacks.evidence.secondBallAfterLostDuelProbability,lskBoth.evidence.secondBallAfterLostDuelProbability);
assert.equal(lskWeakScreen.evidence.firstDuelProbability,lskBoth.evidence.firstDuelProbability);
assert.ok(lskWeakScreen.evidence.secondBallAfterLostDuelProbability>lskBoth.evidence.secondBallAfterLostDuelProbability);
assert.equal(lskRun(0.1,{causalOpponentDirectSecondBallVersion:undefined}),null);
assert.equal(lskRun(0.1,{opponent:{...lskFixture.opponent,tacticalBehaviour:{}}}),null);
assert.equal(lskRun(0.1,{lineupSnapshot:glimtLineup.filter(p=>p.position!=="DM"&&p.position!=="CM")}),null);
assert.equal(lskRun(NaN),null);
let lskDraws=0;
resolveOpponentDirectSecondBall(lskFixture,{rng:()=>{lskDraws++;return 0.55;}});
assert.equal(lskDraws,1);
const lskChances=[{side:"for"},{side:"against"},{side:"against"}];
assert.equal(annotateOpponentDirectSecondBallChances(lskChances,lskSecond).filter(c=>c.tacticalMoment).length,1);
assert.equal(annotateOpponentDirectSecondBallChances(lskChances,lskSecond)[1].tacticalMoment.kind,"opponent_direct_second_ball");
assert.equal(annotateOpponentDirectSecondBallChances(lskChances,lskFirst),lskChances);
assert.deepEqual(annotateOpponentDirectSecondBallChances([],lskBoth),[]);
let lskSeed;
for(let i=0;i<3000;i++){
  const s={...lskFixture,id:"lsk-direct-"+i};
  if(lskRun(highPressPhaseRoll(s,"0:opponent-direct-second-ball")).status==="second_ball_recovered"){lskSeed=s;break;}
}
assert.ok(lskSeed);
const lskRandom=Math.random;
try{
  Math.random=()=>0.99;
  const played=advanceMatchClock(lskSeed),period=played.timeline[0];
  assert.equal(period.tacticalPhase.situation,"opponent_direct_second_ball");
  assert.equal(period.tacticalPhase.status,"second_ball_recovered");
  assert.equal(period.tacticalXg,undefined);
  assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,period.tacticalPhase.xgDeltaAgainst);
  assert.equal(played.minuteLog.length,period.chances);
  assert.ok(played.minuteLog.filter(c=>c.tacticalMoment).length<=1);
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(lskSeed))).timeline[0].tacticalPhase,period.tacticalPhase);
  assert.equal(advanceMatchClock({...lskSeed,causalOpponentDirectSecondBallVersion:undefined}).timeline[0].tacticalPhase,undefined);
}finally{Math.random=lskRandom;}


// LSK marking: two distinct conditional second-ball gates, no aerial bonus.
const lskMarkXI=(cb,dm,cm,marked=true)=>glimtLineup.map(p=>({...p,
  matchScore:p.position==="CB"?cb:p.position==="DM"?dm:p.position==="CM"?cm:p.matchScore,
  sourcedDefensiveReactionSkills:p.position==="CB"&&marked?["marking"]:[]}));
const lskMarked=(system,xi,extra={},draw=.55)=>lskRun(draw,{
  causalSecondBallMarkingVersion:1,markingSystem:system,lineupSnapshot:xi,...extra});
for(const [xi,choice] of [[lskMarkXI(75,95,55),"track_targets_screen_recovery"],[lskMarkXI(95,55,55),"shared_second_ball_zones"]]){
  const z=lskMarked("zonal",xi),m=lskMarked("man_oriented",xi),h=lskMarked("hybrid",xi),n=lskMarked(null,xi);
  assert.equal(h.evidence.secondBallMarking.choice,choice);
  assert.equal(h.probability,Math.min(z.probability,m.probability));
  for(const p of [z,m,h]){
    assert.equal(p.evidence.firstDuelProbability,n.evidence.firstDuelProbability);
    assert.equal(p.evidence.randomDraws,1);
    assert.equal(p.evidence.eventCount,1);
    assert.ok(p.evidence.secondBallMarking.cost<=.06);
  }
}
const lskUnmarked=lskMarkXI(75,95,55,false);
assert.deepEqual(lskMarked("man_oriented",lskUnmarked),lskMarked(null,lskUnmarked));
assert.equal(lskMarked("hybrid",lskUnmarked).evidence.secondBallMarking.choice,"shared_second_ball_zones");
assert.deepEqual(lskMarked("zonal",lskUnmarked,{causalSecondBallMarkingVersion:undefined}),lskMarked(null,lskUnmarked));
const lskMarkClock=advanceMatchClock({...lskSeed,causalSecondBallMarkingVersion:1,markingSystem:"hybrid",lineupSnapshot:lskMarkXI(75,95,55)}).timeline[0];
assert.equal(lskMarkClock.tacticalPhase.evidence.secondBallMarking.choice,"track_targets_screen_recovery");
assert.equal(lskMarkClock.tacticalXg,undefined);
assert.equal(Math.round((lskMarkClock.expectedGoals.against-lskMarkClock.baselineExpectedGoals.against)*100)/100,lskMarkClock.tacticalPhase.xgDeltaAgainst);
assert.deepEqual(lskMarked("hybrid",lskMarkXI(75,95,55),{causalOpponentCreativeAlternativeVersion:1},.01),
  lskMarked(null,lskMarkXI(75,95,55),{causalOpponentCreativeAlternativeVersion:1},.01));

// Only the existing scheduled dead-ball situation replaces the open-play phase.
const lskDeadFixture={...lskFixture,causalOpponentSetPieceVersion:1,events:[{id:"opp_set_piece_threat"}]};
const lskDead=(draw,changes={})=>resolveOpponentSetPiece({...lskDeadFixture,...changes},{rng:()=>draw});
const lskDeadFirst=lskDead(0.1),lskDeadSecond=lskDead(0.6),lskDeadStop=lskDead(0.95);
assert.deepEqual([lskDeadFirst,lskDeadSecond,lskDeadStop].map(p=>p.status),
  ["first_contact_threat","second_ball_threat","contained"]);
assert.deepEqual([lskDeadFirst,lskDeadSecond,lskDeadStop].map(p=>p.xgDeltaAgainst),[0.08,0.04,-0.03]);
const lskAwayDead=lskDead(0.1,{events:[{id:"opp_set_piece_second_ball"}]});
assert.equal(lskAwayDead.status,"second_ball_threat");
assert.equal(lskAwayDead.evidence.firstContactProbability,null);
assert.equal(lskAwayDead.evidence.afterClearance,true);
assert.equal(lskDead(0.1,{events:[]}),null);
assert.equal(lskDead(0.1,{timeline:[{}]}),null);
assert.equal(lskDead(0.1,{causalOpponentSetPieceVersion:undefined}),null);
assert.equal(lskDead(0.1,{opponent:{...lskFixture.opponent,tacticalBehaviour:{}}}),null);
assert.equal(lskDead(0.1,{lineupSnapshot:glimtLineup.filter(p=>p.position!=="GK")}),null);
assert.equal(lskDead(NaN),null);
const weakDeadBacks=lskDead(0.1,{lineupSnapshot:glimtLineup.map(p=>p.position==="CB"?{...p,matchScore:55}:p)});
const weakDeadScreen=lskDead(0.1,{lineupSnapshot:glimtLineup.map(p=>["DM","CM"].includes(p.position)?{...p,matchScore:55}:p)});
assert.ok(weakDeadBacks.evidence.firstContactProbability>lskDeadFirst.evidence.firstContactProbability);
assert.equal(weakDeadBacks.evidence.conditionalRecoveryProbability,lskDeadFirst.evidence.conditionalRecoveryProbability);
assert.equal(weakDeadScreen.evidence.firstContactProbability,lskDeadFirst.evidence.firstContactProbability);
assert.ok(weakDeadScreen.evidence.conditionalRecoveryProbability>lskDeadFirst.evidence.conditionalRecoveryProbability);
assert.equal(annotateOpponentSetPieceChances(lskChances,lskDeadFirst).filter(c=>c.tacticalMoment).length,1);
assert.equal(annotateOpponentSetPieceChances(lskChances,lskDeadStop),lskChances);
const deadRandom=Math.random;
try{
  Math.random=()=>0.99;
  const played=advanceMatchClock(lskDeadFixture),period=played.timeline[0];
  assert.equal(period.tacticalPhase.situation,"opponent_set_piece");
  assert.equal(period.tacticalXg,undefined);
  assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,period.tacticalPhase.xgDeltaAgainst);
  assert.equal(played.minuteLog.length,period.chances);
  assert.ok(played.minuteLog.filter(c=>c.tacticalMoment).length<=1);
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(lskDeadFixture))).timeline[0].tacticalPhase,period.tacticalPhase);
  assert.notEqual(advanceMatchClock(played).timeline[1].tacticalPhase?.situation,"opponent_set_piece");
  assert.equal(advanceMatchClock({...lskDeadFixture,causalOpponentSetPieceVersion:undefined}).timeline[0].tacticalPhase.situation,"opponent_direct_second_ball");
}finally{Math.random=deadRandom;}

// Directly sourced dribbling + vision in a suitable current role unlock a
// conditional creative route, not an automatic goal or universal club buff.
const creativeXI=glimtLineup.map(p=>p.position==="AM"?{...p,roleId:"free_creator",name:"Kreatør",sourcedCreativeSkills:["dribbling","vision"]}:p);
const creativeFixture=session("central_possession_4231",{causalSourcedCreativeBreakthroughVersion:1,
  lineupSnapshot:creativeXI,tacticSnapshot:{id:"central_possession_4231"},
  opponent:{...lskFixture.opponent,styleTraits:{defensiveCompactness:78,highLine:45}}});
const creativeBlock={compactness:78,line:45};
const creativeRun=(draw,changes={})=>resolveSourcedCreativeBreakthrough({...creativeFixture,...changes},creativeBlock,{rng:()=>draw});
const creativeGood=creativeRun(0.1),creativeStop=creativeRun(0.4),creativeBlocked=creativeRun(0.8);
assert.deepEqual([creativeGood.status,creativeStop.status,creativeBlocked.status],["breakthrough","release_contained","dribble_contained"]);
assert.equal(creativeGood.xgDeltaFor,0.09);
assert.equal(creativeStop.xgDeltaFor,0);
assert.equal(creativeGood.evidence.creatorId,creativeXI.find(p=>p.position==="AM").playerId);
assert.notEqual(creativeGood.evidence.receiverId,creativeGood.evidence.creatorId);
assert.equal(creativeGood.evidence.randomDraws,1);
assert.equal(creativeRun(0.1,{causalSourcedCreativeBreakthroughVersion:undefined}),null);
assert.equal(creativeRun(0.1,{lineupSnapshot:creativeXI.map(p=>({...p,sourcedCreativeSkills:[]}))}),null);
assert.equal(creativeRun(0.1,{lineupSnapshot:creativeXI.map(p=>p.position==="AM"?{...p,sourcedCreativeSkills:["vision"]}:p)}),null);
assert.equal(creativeRun(0.1,{lineupSnapshot:creativeXI.map(p=>p.position==="AM"?{...p,roleId:"pressing_midfielder"}:p)}),null);
assert.equal(creativeRun(NaN),null);
assert.deepEqual(sourcedCreativeSkillsForPlayer({strengths:["vision","dribbling"],attributes:{provenance:{vision:"belagt",dribbling:"utledet"}}}),["vision"]);
assert.equal(resolveCompactBlockAttack(creativeFixture,{rng:()=>0.1}).route,"sourced_creative_breakthrough");
assert.equal(resolveCompactBlockAttack({...creativeFixture,causalSourcedCreativeBreakthroughVersion:undefined},{rng:()=>0.1}).route,"wall_pass");
const creativeMoment=annotateCompactBlockChances([{side:"for"},{side:"for"}],creativeGood);
assert.equal(creativeMoment.filter(c=>c.tacticalMoment).length,1);
assert.equal(creativeMoment[0].tacticalMoment.creatorId,creativeGood.evidence.creatorId);
let creativeSeed;
for(let i=0;i<3000;i++){
  const s={...creativeFixture,id:"creator-"+i};
  if(creativeRun(highPressPhaseRoll(s,"0:compact-block")).status==="breakthrough"){creativeSeed=s;break;}
}
assert.ok(creativeSeed);
const creativeRandom=Math.random;
try{
  Math.random=()=>0.99;
  const played=advanceMatchClock(creativeSeed),period=played.timeline[0];
  assert.equal(period.tacticalPhase.route,"sourced_creative_breakthrough");
  assert.equal(period.tacticalXg,undefined);
  assert.equal(Math.round((period.expectedGoals.for-period.baselineExpectedGoals.for)*100)/100,period.tacticalPhase.xgDeltaFor);
  assert.equal(played.minuteLog.length,period.chances);
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(creativeSeed))).timeline[0].tacticalPhase,period.tacticalPhase);
}finally{Math.random=creativeRandom;}


// Anonymous historical-style opponent creativity shares the direct-play draw.
const lskCreativeFixture={...lskFixture,causalOpponentCreativeAlternativeVersion:1};
const lskCreative=(roll,changes={})=>resolveOpponentDirectSecondBall({...lskCreativeFixture,...changes},{rng:()=>roll});
const lskCreativeSuccess=lskCreative(0.01),lskCreativeRelease=lskCreative(0.1),lskCreativeStop=lskCreative(0.2);
assert.deepEqual([lskCreativeSuccess.status,lskCreativeRelease.status,lskCreativeStop.status],
  ["creative_breakthrough","release_contained","dribble_contained"]);
assert.deepEqual([lskCreativeSuccess.xgDeltaAgainst,lskCreativeRelease.xgDeltaAgainst,lskCreativeStop.xgDeltaAgainst],[0.07,-0.03,-0.03]);
assert.equal(lskCreativeSuccess.evidence.opponentPlayerId,null);
assert.equal(lskCreativeSuccess.evidence.creativeAlternativeWeight,0.25);
assert.equal(lskCreativeSuccess.evidence.randomDraws,1);
assert.equal(lskCreative(0.25).situation,"opponent_direct_second_ball");
assert.equal(lskCreative(0.01,{causalOpponentCreativeAlternativeVersion:undefined}).situation,"opponent_direct_second_ball");
assert.equal(lskCreative(0.01,{opponent:{...lskFixture.opponent,tacticalBehaviour:{attackingRunPattern:"direct_duel_second_ball"}}}).situation,"opponent_direct_second_ball");
let actualCreativeDraws=0;
resolveOpponentDirectSecondBall(lskCreativeFixture,{rng:()=>{actualCreativeDraws++;return 0.01;}});
assert.equal(actualCreativeDraws,1);
const lskCreativeNoCover=lskCreative(0.01,{lineupSnapshot:glimtLineup.map(p=>["CM","DM"].includes(p.position)?{...p,roleId:"pressing_midfielder"}:p)});
assert.ok(lskCreativeSuccess.evidence.dedicatedCoverId);
assert.equal(lskCreativeNoCover.evidence.dedicatedCoverId,null);
assert.equal(lskCreativeSuccess.evidence.dribbleProbability,lskCreativeNoCover.evidence.dribbleProbability);
assert.ok(lskCreativeSuccess.evidence.conditionalReleaseProbability<lskCreativeNoCover.evidence.conditionalReleaseProbability);
const lskCreativeWeakPress=lskCreative(0.01,{lineupSnapshot:glimtLineup.map(p=>["CM","DM"].includes(p.position)?{...p,matchScore:55}:p)});
assert.ok(lskCreativeWeakPress.evidence.dribbleProbability>lskCreativeSuccess.evidence.dribbleProbability);
assert.equal(annotateOpponentCreativeAttackChances(lskChances,lskCreativeSuccess).filter(c=>c.tacticalMoment).length,1);
assert.equal(annotateOpponentCreativeAttackChances(lskChances,lskCreativeStop),lskChances);
let lskCreativeSeed;
for(let i=0;i<3000;i++){
  const s={...lskCreativeFixture,id:"lsk-creative-"+i};
  if(lskCreative(highPressPhaseRoll(s,"0:opponent-direct-second-ball")).status==="creative_breakthrough"){lskCreativeSeed=s;break;}
}
assert.ok(lskCreativeSeed);
const lskCreativeRandom=Math.random;
try{
  Math.random=()=>0.99;
  const played=advanceMatchClock(lskCreativeSeed),period=played.timeline[0];
  assert.equal(period.tacticalPhase.situation,"opponent_creative_attack");
  assert.equal(period.tacticalXg,undefined);
  assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,period.tacticalPhase.xgDeltaAgainst);
  assert.equal(played.minuteLog.length,period.chances);
  assert.ok(played.minuteLog.filter(c=>c.tacticalMoment).length<=1);
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(lskCreativeSeed))).timeline[0].tacticalPhase,period.tacticalPhase);
  assert.equal(advanceMatchClock({...lskCreativeSeed,causalOpponentSetPieceVersion:1,events:[{id:"opp_set_piece_threat"}]}).timeline[0].tacticalPhase.situation,"opponent_set_piece");
}finally{Math.random=lskCreativeRandom;}

// Viking: equal flank cover stays anonymous; wide and central gates are separate.
const vikingProfile=JSON.parse(readFileSync(new URL("../data/football_league_club_profiles.json",import.meta.url),"utf8")).profiles.find(p=>p.clubId==="viking");
const vikingOverlapFixture=session("midfield_press_trap",{causalOpponentFullbackOverlapVersion:1,
  opponent:{...vikingProfile,id:"viking",strength:72},lineupSnapshot:glimtLineup,
  tacticSnapshot:{id:"midfield_press_trap",defensiveLine:"medium"}});
const vikingOverlap=(roll,changes={})=>resolveOpponentFullbackOverlap({...vikingOverlapFixture,...changes},{rng:()=>roll});
const vikingSuccess=vikingOverlap(0.1),vikingBox=vikingOverlap(0.3),vikingWide=vikingOverlap(0.9);
assert.deepEqual([vikingSuccess.status,vikingBox.status,vikingWide.status],["overlap_breakthrough","box_contained","overlap_contained"]);
assert.deepEqual([vikingSuccess.xgDeltaAgainst,vikingBox.xgDeltaAgainst,vikingWide.xgDeltaAgainst],[0.07,-0.02,-0.03]);
assert.equal(vikingSuccess.evidence.targetFlank,null);
assert.equal(vikingSuccess.evidence.opponentPlayerId,null);
const vikingLeft=vikingOverlap(0.1,{lineupSnapshot:glimtLineup.map(p=>p.position==="LW"?{...p,matchScore:55}:p)});
assert.equal(vikingLeft.evidence.targetFlank,"left");
assert.ok(vikingLeft.evidence.overlapProbability>vikingSuccess.evidence.overlapProbability);
assert.equal(vikingLeft.evidence.conditionalBoxProbability,vikingSuccess.evidence.conditionalBoxProbability);
const vikingWeakBox=vikingOverlap(0.1,{lineupSnapshot:glimtLineup.map(p=>p.position==="CB"?{...p,matchScore:55}:p)});
assert.equal(vikingWeakBox.evidence.overlapProbability,vikingSuccess.evidence.overlapProbability);
assert.ok(vikingWeakBox.evidence.conditionalBoxProbability>vikingSuccess.evidence.conditionalBoxProbability);
assert.equal(vikingOverlap(0.1,{lineupSnapshot:glimtLineup.filter(p=>p.position!=="LW")}),null);
assert.equal(vikingOverlap(0.1,{causalOpponentFullbackOverlapVersion:undefined}),null);
assert.equal(vikingOverlap(0.1,{opponent:{...vikingOverlapFixture.opponent,tacticalBehaviour:{}}}),null);
assert.equal(vikingOverlap(NaN),null);
let vikingDraws=0;resolveOpponentFullbackOverlap(vikingOverlapFixture,{rng:()=>{vikingDraws++;return 0.1;}});
assert.equal(vikingDraws,1);
assert.equal(annotateOpponentFullbackOverlapChances(lskChances,vikingSuccess).filter(c=>c.tacticalMoment).length,1);
assert.equal(annotateOpponentFullbackOverlapChances(lskChances,vikingWide),lskChances);
let vikingOverlapSeed;
for(let i=0;i<3000;i++){
  const s={...vikingOverlapFixture,id:"viking-overlap-"+i};
  if(vikingOverlap(highPressPhaseRoll(s,"0:opponent-fullback-overlap")).status==="overlap_breakthrough"){vikingOverlapSeed=s;break;}
}
assert.ok(vikingOverlapSeed);
const vikingOverlapRandom=Math.random;
try{
  Math.random=()=>0.99;
  const played=advanceMatchClock(vikingOverlapSeed),period=played.timeline[0];
  assert.equal(period.tacticalPhase.situation,"opponent_fullback_overlap");
  assert.equal(period.tacticalXg,undefined);
  assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,period.tacticalPhase.xgDeltaAgainst);
  assert.equal(played.minuteLog.length,period.chances);
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(vikingOverlapSeed))).timeline[0].tacticalPhase,period.tacticalPhase);
}finally{Math.random=vikingOverlapRandom;}


// Marking changes only the conditional box gate, never route or wide gate.
const vikingMarkedXI=glimtLineup.map(p=>p.position==="CB"?{...p,matchScore:p.playerId==="glimt-test-1"?55:95,sourcedDefensiveReactionSkills:["marking"]}:p);
const vikingMarked=(system,changes={},roll=.1)=>vikingOverlap(roll,{causalOverlapMarkingVersion:1,markingSystem:system,lineupSnapshot:vikingMarkedXI,...changes});
const vz=vikingMarked("zonal"),vm=vikingMarked("man_oriented"),vh=vikingMarked("hybrid"),vn=vikingMarked(null);
assert.equal(vz.evidence.overlapMarking.choice,"box_zones");
assert.equal(vm.evidence.overlapMarking.choice,"box_runner_tracking");
assert.equal(vh.evidence.overlapMarking.choice,"box_runner_tracking");
for(const p of [vz,vm,vh]){
  assert.equal(p.evidence.overlapProbability,vn.evidence.overlapProbability);
  assert.equal(p.evidence.randomDraws,1);
  assert.equal(p.evidence.targetFlank,vn.evidence.targetFlank);
  assert.ok(p.evidence.overlapMarking.probability-p.evidence.overlapMarking.baseline<=.06000001);
}
assert.ok(vm.probability<vz.probability);
const vikingWeakScreenXI=vikingMarkedXI.map(p=>p.position==='CB'?{...p,matchScore:95}:p.position==='DM'?{...p,matchScore:55}:p.position==='CM'?{...p,matchScore:55}:p);
assert.equal(vikingMarked('hybrid',{lineupSnapshot:vikingWeakScreenXI}).evidence.overlapMarking.choice,'box_zones');
const vikingNoMarkers=vikingMarkedXI.map(p=>({...p,sourcedDefensiveReactionSkills:[]}));
assert.deepEqual(vikingMarked("man_oriented",{lineupSnapshot:vikingNoMarkers}),vikingMarked(null,{lineupSnapshot:vikingNoMarkers}));
assert.equal(vikingMarked("hybrid",{lineupSnapshot:vikingNoMarkers}).evidence.overlapMarking.choice,"box_zones");
assert.deepEqual(vikingMarked("zonal",{causalOverlapMarkingVersion:undefined}),vn);
assert.deepEqual(vikingMarked("hybrid",{causalOpponentShortCombinationVersion:1},.02),
  vikingMarked(null,{causalOpponentShortCombinationVersion:1},.02));
const vikingMarkedPeriod=advanceMatchClock({...vikingOverlapSeed,causalOverlapMarkingVersion:1,markingSystem:"hybrid",lineupSnapshot:vikingMarkedXI}).timeline[0];
assert.equal(vikingMarkedPeriod.tacticalPhase.evidence.overlapMarking.choice,"box_runner_tracking");
assert.equal(vikingMarkedPeriod.tacticalXg,undefined);
assert.equal(Math.round((vikingMarkedPeriod.expectedGoals.against-vikingMarkedPeriod.baselineExpectedGoals.against)*100)/100,vikingMarkedPeriod.tacticalPhase.xgDeltaAgainst);

// Viking short-pass alternative uses the same period draw as overlap.
const vikingShortFixture={...vikingOverlapFixture,causalOpponentShortCombinationVersion:1};
const vikingShort=(draw,changes={})=>resolveOpponentFullbackOverlap({...vikingShortFixture,...changes},{rng:()=>draw});
const shortWin=vikingShort(0.02),shortRelease=vikingShort(0.14),shortStop=vikingShort(0.36);
assert.deepEqual([shortWin.status,shortRelease.status,shortStop.status],
  ["combination_breakthrough","third_man_contained","support_pass_contained"]);
assert.deepEqual([shortWin.xgDeltaAgainst,shortRelease.xgDeltaAgainst,shortStop.xgDeltaAgainst],[0.07,-0.02,-0.03]);
assert.equal(shortWin.evidence.opponentPlayerId,null);
assert.equal(shortWin.evidence.shortCombinationWeight,0.4);
assert.notEqual(shortWin.evidence.firstPresserId,shortWin.evidence.centralCoverId);
assert.equal(shortWin.evidence.dedicatedCover,true);
assert.equal(vikingShort(0.4).situation,"opponent_fullback_overlap");
assert.equal(vikingShort(0.02,{causalOpponentShortCombinationVersion:undefined}).situation,"opponent_fullback_overlap");
assert.equal(vikingShort(0.02,{opponent:{...vikingShortFixture.opponent,tacticalBehaviour:{attackingRunPattern:"rehearsed_fullback_overlap"}}}).situation,"opponent_fullback_overlap");
assert.equal(vikingShort(0.02,{lineupSnapshot:glimtLineup.filter(p=>p.position!=="DM")}).situation,"opponent_fullback_overlap");
let shortDraws=0;resolveOpponentFullbackOverlap(vikingShortFixture,{rng:()=>{shortDraws++;return 0.02;}});
assert.equal(shortDraws,1);
const weakFirst=vikingShort(0.02,{lineupSnapshot:glimtLineup.map(p=>p.position==="CM"?{...p,matchScore:55}:p)});
assert.ok(weakFirst.evidence.supportPassProbability>shortWin.evidence.supportPassProbability);
assert.equal(weakFirst.evidence.conditionalThirdManProbability,shortWin.evidence.conditionalThirdManProbability);
const weakScreen=vikingShort(0.02,{lineupSnapshot:glimtLineup.map(p=>p.position==="DM"?{...p,roleId:"deep_playmaker"}:p)});
assert.equal(weakScreen.evidence.supportPassProbability,shortWin.evidence.supportPassProbability);
assert.ok(weakScreen.evidence.conditionalThirdManProbability>shortWin.evidence.conditionalThirdManProbability);
assert.equal(annotateOpponentShortCombinationChances(lskChances,shortWin).filter(c=>c.tacticalMoment).length,1);
assert.equal(annotateOpponentShortCombinationChances(lskChances,shortStop),lskChances);
let vikingShortSeed;
for(let i=0;i<3000;i++){
  const s={...vikingShortFixture,id:"viking-short-"+i};
  if(vikingShort(highPressPhaseRoll(s,"0:opponent-fullback-overlap")).status==="combination_breakthrough"){vikingShortSeed=s;break;}
}
assert.ok(vikingShortSeed);
const vikingShortRandom=Math.random;
try{
  Math.random=()=>0.99;
  const played=advanceMatchClock(vikingShortSeed),period=played.timeline[0];
  assert.equal(period.tacticalPhase.situation,"opponent_short_combination");
  assert.equal(period.tacticalXg,undefined);
  assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,period.tacticalPhase.xgDeltaAgainst);
  assert.equal(played.minuteLog.length,period.chances);
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(vikingShortSeed))).timeline[0].tacticalPhase,period.tacticalPhase);
}finally{Math.random=vikingShortRandom;}

// Knapp's dead-ball focus uses the existing event slot and resolver.
const knappHome=[],knappAway=[];
for(let n=0;n<100;n++){
  for(const homeAway of ["home","away"]){
    const opp={...vikingProfile,id:"viking",homeAway,matchId:"viking-"+n+"-"+homeAway};
    const generated=generateMatchdayEvents({opponent:opp,tacticalProfile:vikingShortFixture.teamFitSnapshot.tacticalProfile});
    assert.equal(generated.length,3);
    assert.equal(new Set(generated.map(e=>e.id)).size,3);
    assert.deepEqual(generateMatchdayEvents({opponent:opp,tacticalProfile:vikingShortFixture.teamFitSnapshot.tacticalProfile}),generated);
    (homeAway==="home"?knappHome:knappAway).push({opp,generated});
  }
}
const knappHomeDead=knappHome.find(x=>x.generated[1].id==="opp_set_piece_threat");
const knappAwayDead=knappAway.find(x=>x.generated[1].id==="opp_set_piece_second_ball");
assert.ok(knappHomeDead&&knappAwayDead);
assert.ok(knappHome.some(x=>x.generated[1].id!=="opp_set_piece_threat"));
assert.ok(knappAway.some(x=>x.generated[1].id!=="opp_set_piece_second_ball"));
assert.equal(knappHomeDead.generated[1].title,"Dødball mot boksen");
assert.equal(vikingProfile.tacticalBehaviourEvidence.eraByPattern.setPiecePattern,"1978–1981");
const knappFixture={...vikingShortFixture,causalOpponentSetPieceVersion:1,events:[knappHomeDead.generated[1]]};
const knappFirst=resolveOpponentSetPiece(knappFixture,{rng:()=>0.1});
assert.equal(knappFirst.route,"historical_set_piece_focus");
assert.equal(knappFirst.evidence.opponentPattern,"historical_set_piece_focus");
assert.equal(knappFirst.status,"first_contact_threat");
assert.equal(knappFirst.xgDeltaAgainst,lskDeadFirst.xgDeltaAgainst);
assert.equal(resolveOpponentSetPiece({...knappFixture,events:[]},{rng:()=>0.1}),null);
assert.equal(resolveOpponentSetPiece({...knappFixture,causalOpponentSetPieceVersion:undefined},{rng:()=>0.1}),null);
const knappSecond=resolveOpponentSetPiece({...knappFixture,events:[knappAwayDead.generated[1]]},{rng:()=>0.1});
assert.equal(knappSecond.status,"second_ball_threat");
assert.equal(knappSecond.evidence.firstContactProbability,null);
const knappOriginalRandom=Math.random;
try{
  Math.random=()=>0.99;
  const played=advanceMatchClock(knappFixture),period=played.timeline[0];
  assert.equal(period.tacticalPhase.situation,"opponent_set_piece");
  assert.equal(period.tacticalPhase.route,"historical_set_piece_focus");
  assert.equal(period.tacticalXg,undefined);
  assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,period.tacticalPhase.xgDeltaAgainst);
  assert.equal(played.minuteLog.length,period.chances);
  assert.notEqual(advanceMatchClock(played).timeline[1].tacticalPhase?.situation,"opponent_set_piece");
}finally{Math.random=knappOriginalRandom;}

// Live route adaptation: two consecutive failures, remaining time, one
// tactical reaction, no additional xG or fabricated player repositioning.
const flexibleFixture={...vikingShortFixture,causalOpponentAttackAdaptationVersion:1,
  events:knappHomeDead.generated,phase:"event_2",score:{for:0,against:0},
  timeline:[{tacticalPhase:vikingWide},{tacticalPhase:vikingBox}],opponentAdjustments:[]};
const flexibleBefore=JSON.stringify(flexibleFixture);
const varied=applyOpponentAdaptation(flexibleFixture);
assert.equal(JSON.stringify(flexibleFixture),flexibleBefore);
assert.equal(varied.opponentAttackRoutePreference,"short_combination");
assert.equal(varied.opponentAdjustments.at(-1).id,"vary_attack_route");
assert.equal(varied.opponentAdjustments.at(-1).observedPeriods,2);
assert.equal(varied.timeline,flexibleFixture.timeline);
assert.equal(varied.opponent,flexibleFixture.opponent);
assert.equal(varied.planMatchup,flexibleFixture.planMatchup);
assert.equal(applyOpponentAdaptation(varied),varied);
assert.equal(resolveOpponentFullbackOverlap(varied,{rng:()=>0.5}).route,"rehearsed_short_pass_support");
assert.equal(resolveOpponentFullbackOverlap(flexibleFixture,{rng:()=>0.5}).route,"rehearsed_fullback_overlap");
const variedWide=applyOpponentAdaptation({...flexibleFixture,timeline:[{tacticalPhase:shortStop},{tacticalPhase:shortRelease}]});
assert.equal(variedWide.opponentAttackRoutePreference,"fullback_overlap");
assert.equal(resolveOpponentFullbackOverlap(variedWide,{rng:()=>0.2}).route,"rehearsed_fullback_overlap");
for(const invalid of [
  {...flexibleFixture,causalOpponentAttackAdaptationVersion:undefined},
  {...flexibleFixture,timeline:[{tacticalPhase:vikingWide}]},
  {...flexibleFixture,timeline:[{tacticalPhase:vikingWide},{tacticalPhase:shortStop}]},
  {...flexibleFixture,timeline:[{tacticalPhase:vikingWide},{tacticalPhase:vikingSuccess}]},
  {...flexibleFixture,events:[]},
  {...flexibleFixture,opponent:{...flexibleFixture.opponent,tacticalBehaviour:{attackingRunPattern:"rehearsed_fullback_overlap"}}}
])assert.equal(applyOpponentAdaptation(invalid),invalid);
const scoreAdjusted=applyOpponentAdaptation({...flexibleFixture,score:{for:1,against:0}});
assert.equal(scoreAdjusted.opponentAdjustments.at(-1).id,"push_up");
assert.equal(scoreAdjusted.opponent.tacticalBehaviour.attackingRunPattern,"rehearsed_fullback_overlap");
assert.equal(scoreAdjusted.opponent.tacticalBehaviour.shortCombinationPattern,"rehearsed_short_pass_support");
assert.equal(scoreAdjusted.opponent.tacticalBehaviour.setPiecePattern,"historical_set_piece_focus");
assert.equal(scoreAdjusted.opponentAttackRoutePreference,undefined);
assert.ok(resolveOpponentFullbackOverlap(scoreAdjusted,{rng:()=>0.1}));
assert.deepEqual(resolveOpponentFullbackOverlap(JSON.parse(JSON.stringify(varied)),{rng:()=>0.5}),
  resolveOpponentFullbackOverlap(varied,{rng:()=>0.5}));

// Stabæk: one creative opening, depth, then conditional late-run window.
const stabakProfile=leagueProfiles.find(p=>p.clubId==="stabak");
const stabakFixture=session("wide_fast_433",{causalOpponentThreeSpaceVersion:1,
  opponent:{...stabakProfile,id:"stabak",strength:72},lineupSnapshot:glimtLineup,
  tacticSnapshot:{id:"wide_fast_433",defensiveLine:"medium"}});
const stabakRun=(roll,changes={})=>resolveOpponentThreeSpaceCombination({...stabakFixture,...changes},{rng:()=>roll});
const stabakDepth=stabakRun(0.1),stabakLate=stabakRun(0.28),stabakBoth=stabakRun(0.4),stabakStop=stabakRun(0.9);
assert.deepEqual([stabakDepth,stabakLate,stabakBoth,stabakStop].map(p=>p.status),
  ["depth_breakthrough","late_runner_breakthrough","both_runs_contained","creation_contained"]);
assert.deepEqual([stabakDepth,stabakLate,stabakBoth,stabakStop].map(p=>p.xgDeltaAgainst),[0.07,0.05,-0.02,-0.03]);
assert.equal(stabakDepth.evidence.opponentPlayerId,null);
assert.equal(stabakDepth.evidence.sourceSpace,null);
assert.notEqual(stabakDepth.evidence.firstPresserId,stabakDepth.evidence.lateRunnerCoverId);
const stabakWide=stabakRun(0.1,{lineupSnapshot:glimtLineup.map(p=>p.position==="LW"?{...p,matchScore:55}:p)});
assert.equal(stabakWide.evidence.sourceSpace,"wide");assert.equal(stabakWide.evidence.targetFlank,"left");
const stabakMiddle=stabakRun(0.1,{lineupSnapshot:glimtLineup.map(p=>p.position==="CM"?{...p,matchScore:55}:p)});
assert.equal(stabakMiddle.evidence.sourceSpace,"between_lines");
assert.equal(stabakMiddle.evidence.targetFlank,null);
const stabakHigh=stabakRun(0.1,{tacticSnapshot:{id:"wide_fast_433",defensiveLine:"high"}});
assert.ok(stabakHigh.evidence.conditionalDepthProbability>stabakDepth.evidence.conditionalDepthProbability);
assert.equal(stabakHigh.evidence.conditionalLateRunnerProbability,stabakDepth.evidence.conditionalLateRunnerProbability);
const stabakWeakCover=stabakRun(0.1,{lineupSnapshot:glimtLineup.map(p=>p.position==="DM"?{...p,roleId:"deep_playmaker"}:p)});
assert.ok(stabakWeakCover.evidence.conditionalLateRunnerProbability>stabakDepth.evidence.conditionalLateRunnerProbability);
assert.equal(stabakWeakCover.evidence.conditionalDepthProbability,stabakDepth.evidence.conditionalDepthProbability);
assert.equal(stabakRun(0.1,{causalOpponentThreeSpaceVersion:undefined}),null);
assert.equal(stabakRun(0.1,{lineupSnapshot:glimtLineup.filter(p=>p.position!=="DM")}),null);
assert.equal(stabakRun(0.1,{tacticSnapshot:{id:"wide_fast_433"}}),null);
assert.equal(stabakRun(NaN),null);
let stabakDraws=0;resolveOpponentThreeSpaceCombination(stabakFixture,{rng:()=>{stabakDraws++;return 0.1;}});
assert.equal(stabakDraws,1);
assert.equal(annotateOpponentThreeSpaceChances(lskChances,stabakLate).filter(c=>c.tacticalMoment).length,1);
assert.equal(annotateOpponentThreeSpaceChances(lskChances,stabakStop),lskChances);
let stabakSeed;
for(let i=0;i<3000;i++){
  const s={...stabakFixture,id:"stabak-three-"+i};
  if(stabakRun(highPressPhaseRoll(s,"0:opponent-three-space")).status==="depth_breakthrough"){stabakSeed=s;break;}
}
assert.ok(stabakSeed);
const stabakRandom=Math.random;
try{
  Math.random=()=>0.99;
  const played=advanceMatchClock(stabakSeed),period=played.timeline[0];
  assert.equal(period.tacticalPhase.situation,"opponent_three_space_combination");
  assert.equal(period.tacticalXg,undefined);
  assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,period.tacticalPhase.xgDeltaAgainst);
  assert.equal(played.minuteLog.length,period.chances);
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(stabakSeed))).timeline[0].tacticalPhase,period.tacticalPhase);
}finally{Math.random=stabakRandom;}

// A wide dribble can displace central cover without extra shots or draws.
const stabakDribbleFixture={...stabakFixture,causalOpponentDribbleDisplacementVersion:1,
  lineupSnapshot:glimtLineup.map(p=>p.position==="LW"?{...p,matchScore:55}:p)};
const stabakDribble=(roll,changes={})=>resolveOpponentThreeSpaceCombination({...stabakDribbleFixture,...changes},{rng:()=>roll});
const dribblePull=stabakDribble(0.02);
assert.equal(dribblePull.evidence.centralCoverDisplaced,true);
assert.equal(dribblePull.evidence.displacedCoverId,dribblePull.evidence.lateRunnerCoverId);
assert.equal(dribblePull.evidence.targetFlank,"left");
assert.ok(dribblePull.evidence.conditionalLateRunnerIfDisplaced>dribblePull.evidence.conditionalLateRunnerProbability);
assert.equal(dribblePull.evidence.conditionalDepthProbability,stabakWide.evidence.conditionalDepthProbability);
const dribbleUndedicated=stabakDribble(0.02,{lineupSnapshot:stabakDribbleFixture.lineupSnapshot.map(p=>p.position==="DM"?{...p,roleId:"deep_playmaker"}:p)});
assert.ok(dribbleUndedicated.evidence.conditionalDisplacementProbability>dribblePull.evidence.conditionalDisplacementProbability);
const dribbleHeld=stabakDribble(0.35);
assert.equal(dribbleHeld.evidence.centralCoverDisplaced,false);
assert.equal(dribbleHeld.evidence.displacedCoverId,null);
const dribbleContained=stabakDribble(0.99);
assert.equal(dribbleContained.status,"creation_contained");
assert.equal(dribbleContained.evidence.centralCoverDisplaced,false);
assert.equal(stabakDribble(0.02,{lineupSnapshot:glimtLineup}).evidence.wideCreationPattern,undefined);
assert.deepEqual(stabakDribble(0.1,{causalOpponentDribbleDisplacementVersion:undefined}),stabakWide);
let stabakDribbleDraws=0;
resolveOpponentThreeSpaceCombination(stabakDribbleFixture,{rng:()=>{stabakDribbleDraws++;return 0.02;}});
assert.equal(stabakDribbleDraws,1);
let displacedLateSeen=false;
for(let n=0;n<1000;n++){
  const phase=stabakDribble(n/1000);
  if(phase.status==="late_runner_breakthrough"&&phase.evidence.centralCoverDisplaced){
    displacedLateSeen=true;assert.equal(phase.xgDeltaAgainst,0.05);
    assert.equal(annotateOpponentThreeSpaceChances(lskChances,phase).filter(c=>c.tacticalMoment).length,1);
  }
}
assert.ok(displacedLateSeen);
assert.deepEqual(resolveOpponentThreeSpaceCombination(JSON.parse(JSON.stringify(stabakDribbleFixture)),{rng:()=>0.02}),dribblePull);

// Separate the support striker's reception from the through-ball release.
const stabakPairFixture={...stabakFixture,causalOpponentSupportStrikerVersion:1,
  causalOpponentDribbleDisplacementVersion:1,
  lineupSnapshot:glimtLineup.map(p=>p.position==="CM"?{...p,matchScore:55}:p)};
const stabakPair=(roll,changes={})=>resolveOpponentThreeSpaceCombination({...stabakPairFixture,...changes},{rng:()=>roll});
const pairDepth=stabakPair(0.1),pairLate=stabakPair(0.22),pairBoth=stabakPair(0.3),
  pairBlocked=stabakPair(0.5),pairNoReceive=stabakPair(0.9);
assert.deepEqual([pairDepth,pairLate,pairBoth,pairBlocked,pairNoReceive].map(p=>p.status),
  ["depth_breakthrough","late_runner_breakthrough","both_runs_contained","through_ball_contained","creation_contained"]);
assert.equal(pairDepth.evidence.centralCreationPattern,"support_striker_through_ball");
assert.equal(pairDepth.evidence.opponentPlayerId,null);
assert.equal(pairBlocked.evidence.supportStrikerReceived,true);
assert.equal(pairBlocked.evidence.throughBallReleased,false);
assert.equal(pairBlocked.xgDeltaAgainst,-0.03);
assert.deepEqual(pairBlocked.steps.slice(2).map(p=>p.result),["countered","not_reached","not_reached"]);
assert.equal(pairNoReceive.evidence.supportStrikerReceived,false);
assert.equal(pairDepth.evidence.conditionalDepthProbability,stabakMiddle.evidence.conditionalDepthProbability);
assert.equal(pairDepth.evidence.conditionalLateRunnerProbability,stabakMiddle.evidence.conditionalLateRunnerProbability);
assert.ok(pairDepth.probability<stabakMiddle.probability);
const pairLessPress=stabakPair(0.1,{teamFitSnapshot:{...stabakPairFixture.teamFitSnapshot,tacticalProfile:{...stabakPairFixture.teamFitSnapshot.tacticalProfile,balanceScore:50}}});
assert.ok(pairLessPress.evidence.conditionalReleaseProbability>pairDepth.evidence.conditionalReleaseProbability);
assert.equal(stabakPair(0.1,{lineupSnapshot:glimtLineup}).evidence.centralCreationPattern,undefined);
assert.equal(stabakPair(0.1,{lineupSnapshot:stabakDribbleFixture.lineupSnapshot}).evidence.centralCreationPattern,undefined);
assert.deepEqual(stabakPair(0.1,{causalOpponentSupportStrikerVersion:undefined}),stabakMiddle);
let pairDraws=0;resolveOpponentThreeSpaceCombination(stabakPairFixture,{rng:()=>{pairDraws++;return 0.1;}});
assert.equal(pairDraws,1);
const pairLateChances=annotateOpponentThreeSpaceChances(lskChances,pairLate);
assert.equal(pairLateChances.filter(c=>c.tacticalMoment).length,1);
assert.equal(pairLateChances.find(c=>c.tacticalMoment).tacticalMoment.keyAction,pairLate.steps.at(-1).action);
assert.equal(annotateOpponentThreeSpaceChances(lskChances,pairBlocked),lskChances);
assert.deepEqual(resolveOpponentThreeSpaceCombination(JSON.parse(JSON.stringify(stabakPairFixture)),{rng:()=>0.22}),pairLate);


// Stabæk: compare protection of depth and the separate late runner.
const stabakMarkXI=(cb,dm,marked=true)=>glimtLineup.map(p=>({...p,
  matchScore:p.position==="CB"?cb:p.position==="DM"?dm:p.matchScore,
  sourcedDefensiveReactionSkills:p.position==="CB"&&marked?["marking"]:[]}));
const stabakMarked=(system,xi,extra={},roll=.1)=>stabakRun(roll,{
  causalThreeSpaceMarkingVersion:1,markingSystem:system,lineupSnapshot:xi,...extra});
for(const [xi,choice] of [[stabakMarkXI(90,85),"track_depth_runner_screen_late"],[stabakMarkXI(55,55),"hold_depth_and_late_zone"]]){
  const z=stabakMarked("zonal",xi),m=stabakMarked("man_oriented",xi),h=stabakMarked("hybrid",xi),n=stabakMarked(null,xi);
  assert.equal(h.evidence.threeSpaceMarking.choice,choice);
  assert.equal(h.probability,Math.min(z.probability,m.probability));
  assert.equal(z.probability,n.probability);
  assert.ok(m.evidence.conditionalDepthProbability<z.evidence.conditionalDepthProbability);
  assert.ok(m.evidence.conditionalLateRunnerProbability>z.evidence.conditionalLateRunnerProbability);
  for(const p of [z,m,h]){
    assert.equal(p.evidence.creationProbability,n.evidence.creationProbability);
    assert.equal(p.evidence.randomDraws,1);
    assert.equal(p.evidence.eventCount,1);
  }
}
const stabakUnmarked=stabakMarkXI(90,85,false);
assert.deepEqual(stabakMarked("man_oriented",stabakUnmarked),stabakMarked(null,stabakUnmarked));
assert.equal(stabakMarked("hybrid",stabakUnmarked).evidence.threeSpaceMarking.choice,"hold_depth_and_late_zone");
assert.deepEqual(stabakMarked("zonal",stabakUnmarked,{causalThreeSpaceMarkingVersion:undefined}),stabakMarked(null,stabakUnmarked));
const markedDribbleXI=stabakMarkXI(90,85).map(p=>p.position==="LW"?{...p,matchScore:55}:p);
const markedDribble=stabakMarked("man_oriented",markedDribbleXI,{causalOpponentDribbleDisplacementVersion:1},.02);
const baseDribble=stabakMarked(null,markedDribbleXI,{causalOpponentDribbleDisplacementVersion:1},.02);
assert.equal(markedDribble.evidence.conditionalDisplacementProbability,baseDribble.evidence.conditionalDisplacementProbability);
assert.ok(markedDribble.evidence.conditionalLateRunnerIfDisplaced>markedDribble.evidence.conditionalLateRunnerProbability);
const markedPairXI=stabakMarkXI(90,85).map(p=>p.position==="CM"?{...p,matchScore:55}:p);
const markedPair=stabakMarked("man_oriented",markedPairXI,{causalOpponentSupportStrikerVersion:1});
assert.equal(markedPair.evidence.conditionalReleaseProbability,stabakMarked(null,markedPairXI,{causalOpponentSupportStrikerVersion:1}).evidence.conditionalReleaseProbability);
const stabakMarkClock=advanceMatchClock({...stabakSeed,causalThreeSpaceMarkingVersion:1,markingSystem:"hybrid",lineupSnapshot:stabakMarkXI(90,85)}).timeline[0];
assert.equal(stabakMarkClock.tacticalPhase.evidence.threeSpaceMarking.choice,"track_depth_runner_screen_late");
assert.equal(stabakMarkClock.tacticalXg,undefined);
assert.equal(Math.round((stabakMarkClock.expectedGoals.against-stabakMarkClock.baselineExpectedGoals.against)*100)/100,stabakMarkClock.tacticalPhase.xgDeltaAgainst);

// Høgmo: a good rest defence prevents a forced transition, not every
// regain is a shot and the selection remains deterministic.
const tilProfile=leagueProfiles.find(p=>p.clubId==="tromso");
const tilFixture=session("wide_fast_433",{causalOpponentSelectiveTransitionVersion:1,
  opponent:{...tilProfile,id:"tromso",strength:72},lineupSnapshot:glimtLineup,
  tacticSnapshot:{id:"wide_fast_433",defensiveLine:"medium"}});
const tilRun=(roll,changes={})=>resolveOpponentSelectiveTransition({...tilFixture,...changes},{rng:()=>roll});
const tilRetain=tilRun(0.1),tilProtect=tilRun(0.95);
assert.equal(tilRetain.status,"retained");
assert.equal(tilRetain.xgDeltaAgainst,0);
assert.equal(tilProtect.status,"possession_protected");
const tilHigh={tacticSnapshot:{id:"wide_fast_433",defensiveLine:"high"}};
const tilBreak=tilRun(0.1,tilHigh),tilContained=tilRun(0.35,tilHigh);
assert.equal(tilBreak.status,"breakthrough");
assert.equal(tilBreak.xgDeltaAgainst,0.07);
assert.equal(tilContained.status,"transition_contained");
assert.equal(tilBreak.evidence.regainProbability,tilRetain.evidence.regainProbability);
assert.ok(tilBreak.evidence.conditionalBreakthroughProbability>tilRetain.evidence.conditionalBreakthroughProbability);
const tilWeakBuild=tilRun(0.1,{teamFitSnapshot:{...tilFixture.teamFitSnapshot,tacticalProfile:{...tilFixture.teamFitSnapshot.tacticalProfile,buildUpScore:40}}});
assert.ok(tilWeakBuild.evidence.regainProbability>tilRetain.evidence.regainProbability);
assert.equal(tilWeakBuild.evidence.conditionalBreakthroughProbability,tilRetain.evidence.conditionalBreakthroughProbability);
assert.equal(tilRun(0.1,{causalOpponentSelectiveTransitionVersion:undefined}),null);
assert.equal(tilRun(0.1,{lineupSnapshot:glimtLineup.filter(p=>p.position!=="DM")}),null);
assert.equal(tilRun(NaN),null);
assert.equal(annotateOpponentSelectiveTransitionChances(lskChances,tilBreak).filter(c=>c.tacticalMoment).length,1);
assert.equal(annotateOpponentSelectiveTransitionChances(lskChances,tilRetain),lskChances);
let tilSeed;
for(let i=0;i<3000;i++){
  const s={...tilFixture,...tilHigh,id:"til-transition-"+i};
  if(resolveOpponentSelectiveTransition(s,{rng:()=>highPressPhaseRoll(s,"0:opponent-selective-transition")}).status==="breakthrough"){tilSeed=s;break;}
}
assert.ok(tilSeed);
const tilRandom=Math.random;
try{
  Math.random=()=>0.99;
  const played=advanceMatchClock(tilSeed),period=played.timeline[0];
  assert.equal(period.tacticalPhase.situation,"opponent_selective_transition");
  assert.equal(period.tacticalXg,undefined);
  assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,period.tacticalPhase.xgDeltaAgainst);
  assert.equal(played.minuteLog.length,period.chances);
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(tilSeed))).timeline[0].tacticalPhase,period.tacticalPhase);
}finally{Math.random=tilRandom;}

// Tromsø's midfield screen is not a low-block prerequisite. The attack
// phase separates first and second support, and shares one xG ledger.
const tilScreen={...tilFixture,causalDoubleMidfieldScreenVersion:1,
  selectedTacticId:"central_possession_4231",tacticSnapshot:{id:"central_possession_4231",defensiveLine:"medium"}};
const screenRun=(roll,changes={})=>resolveDoubleMidfieldScreen({...tilScreen,...changes},{rng:()=>roll});
const screenWin=screenRun(0.1),screenSecond=screenRun(0.35),screenFirst=screenRun(0.9);
assert.deepEqual([screenWin.status,screenSecond.status,screenFirst.status],["breakthrough","second_screen_contained","first_screen_contained"]);
assert.equal(screenWin.xgDeltaFor,0.09);
assert.equal(screenWin.xgDeltaAgainst,0);
assert.equal(screenWin.evidence.opponentPlayerId,null);
assert.equal(new Set([...screenWin.evidence.firstSupport,...screenWin.evidence.secondSupport]).size,3);
const screenWide=screenRun(0.1,{tacticSnapshot:{id:"wide_fast_433",defensiveLine:"medium"}});
assert.equal(screenWide.route,"double_screen_wide_bypass");
assert.ok(screenWide.evidence.entryProbability>screenWin.evidence.entryProbability);
assert.equal(screenWide.evidence.targetFlank,null);
const screenWeakPivot=screenRun(0.1,{lineupSnapshot:glimtLineup.map(p=>["DM","CM"].includes(p.position)?{...p,matchScore:55}:p)});
assert.ok(screenWeakPivot.evidence.entryProbability<screenWin.evidence.entryProbability);
const screenWeakRunner=screenRun(0.1,{lineupSnapshot:glimtLineup.map(p=>p.position==="AM"?{...p,matchScore:55}:p)});
assert.equal(screenWeakRunner.evidence.entryProbability,screenWin.evidence.entryProbability);
assert.ok(screenWeakRunner.evidence.conditionalFinishProbability<=screenWin.evidence.conditionalFinishProbability);
assert.equal(screenRun(0.1,{causalDoubleMidfieldScreenVersion:undefined}),null);
assert.equal(screenRun(0.1,{opponent:{...tilScreen.opponent,tacticalBehaviour:{}}}),null);
assert.equal(screenRun(NaN),null);
assert.equal(resolveCompactBlockAttack(tilScreen,{rng:()=>0.1}).route,"double_screen_central_combination");
let tilScreenDraws=0;resolveCompactBlockAttack(tilScreen,{rng:()=>{tilScreenDraws++;return 0.1;}});
assert.equal(tilScreenDraws,1);
assert.equal(annotateCompactBlockChances(lskChances,screenWin).filter(c=>c.tacticalMoment).length,1);
const weakRest=screenRun(0.9,{teamFitSnapshot:{...tilScreen.teamFitSnapshot,tacticalProfile:{...tilScreen.teamFitSnapshot.tacticalProfile,restDefenseScore:40}}});
assert.equal(weakRest.xgDeltaAgainst,0.03);
const tilScreenRandom=Math.random;
try{
  Math.random=()=>0.99;
  const played=advanceMatchClock(tilScreen),period=played.timeline[0];
  assert.equal(period.tacticalPhase.route,"double_screen_central_combination");
  assert.equal(period.tacticalXg,undefined);
  assert.equal(Math.round((period.expectedGoals.for-period.baselineExpectedGoals.for)*100)/100,period.tacticalPhase.xgDeltaFor);
  assert.equal(played.minuteLog.length,period.chances);
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(tilScreen))).timeline[0].tacticalPhase,period.tacticalPhase);
}finally{Math.random=tilScreenRandom;}

// Helstrup's fourth build-up player: existing press motor and two
// alternative outlets, not a second phase or extra shot.
const tilKeeperFixture=session("high_press_343",{opponent:{...tilProfile,id:"tromso",strength:72},
  lineupSnapshot:glimtLineup,causalOpponentKeeperBuildUpVersion:1});
const keeperRun=(changes={},pressure=0.99,protection=0.99)=>resolve({...tilKeeperFixture,...changes},pressure,protection);
const keeperBase=keeperRun();
assert.equal(keeperBase.evidence.keeperBuildUp.buildUpSlots,4);
assert.equal(keeperBase.evidence.keeperBuildUp.nominalForwardPressRoles,4);
assert.equal(keeperBase.evidence.keeperBuildUp.opponentPlayerId,null);
assert.deepEqual(keeperBase.evidence.keeperBuildUp.availableOutlets,["third_man","direct"]);
assert.equal(keeperBase.evidence.keeperBuildUp.selectedOutlet,null);
const keeperWeakCentral=keeperRun({lineupSnapshot:glimtLineup.map(p=>p.position==="CM"?{...p,roleId:"deep_playmaker"}:p)});
assert.equal(keeperWeakCentral.evidence.keeperBuildUp.selectedOutlet,"third_man");
assert.equal(keeperWeakCentral.counterplay.pathwayId,"third_man");
const keeperWeakDepth=keeperRun({lineupSnapshot:glimtLineup.map(p=>p.position==="CB"?{...p,matchScore:55}:p)});
assert.equal(keeperWeakDepth.evidence.keeperBuildUp.selectedOutlet,"direct");
assert.equal(keeperWeakDepth.counterplay.pathwayId,"direct");
const keeperThree=keeperRun({lineupSnapshot:glimtLineup.map(p=>p.position==="AM"?{...p,position:"CM"}:p)});
assert.ok(keeperThree.evidence.keeperBuildUp.pressPenalty>keeperBase.evidence.keeperBuildUp.pressPenalty);
assert.ok(keeperThree.probability<keeperBase.probability);
assert.equal(keeperRun({},0,0.99).status,"regain");
assert.equal(keeperRun({},0.99,0).status,"contained");
assert.equal(keeperBase.status,"escaped");
assert.equal(keeperRun({causalOpponentKeeperBuildUpVersion:undefined}).evidence.keeperBuildUp,undefined);
assert.equal(keeperRun({tacticSnapshot:{id:"midfield_press_trap"}}).evidence.keeperBuildUp,undefined);
const keeperExplicit=keeperRun({opponent:{...tilKeeperFixture.opponent,tacticalBehaviour:{keeperBuildUpPattern:"keeper_back_four",pressEscape:"isolated"}}});
assert.equal(keeperExplicit.evidence.keeperBuildUp,undefined);
assert.equal(keeperExplicit.evidence.opponentEscapeEvidence,"isolated");
const keeperUnknown=keeperRun({lineupSnapshot:glimtLineup.map(p=>p.position==="AM"?{...p,matchFitKnown:false}:p)});
assert.equal(keeperUnknown.evidence.keeperBuildUp,undefined);
let keeperPressureDraws=0,keeperProtectionDraws=0;
resolveOwnPressAgainstOpponent(tilKeeperFixture,{pressureRoll:()=>{keeperPressureDraws++;return 0.99;},
  protectionRoll:()=>{keeperProtectionDraws++;return 0.99;}});
assert.deepEqual([keeperPressureDraws,keeperProtectionDraws],[1,1]);
assert.deepEqual(resolve(JSON.parse(JSON.stringify(tilKeeperFixture)),0.99,0.99),keeperBase);
const keeperRandom=Math.random;
try{
  Math.random=()=>0.99;
  const played=advanceMatchClock(tilKeeperFixture),period=played.timeline[0];
  assert.equal(period.tacticalPhase.situation,"our_press_vs_opponent_build_up");
  assert.equal(period.tacticalPhase.evidence.keeperBuildUp.buildUpSlots,4);
  assert.equal(period.tacticalXg,undefined);
  assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,period.tacticalPhase.xgDeltaAgainst);
  assert.equal(played.minuteLog.length,period.chances);
}finally{Math.random=keeperRandom;}

// Modern Tromsø: separate wingback cover, midfield screen and depth.
const pinFixture={...tilFixture,causalOpponentWingbackPinVersion:1};
const pinRun=(roll,changes={})=>resolveOpponentWingbackPin({...pinFixture,...changes},{rng:()=>roll});
const pinWin=pinRun(0.1),pinDepth=pinRun(0.35),pinStop=pinRun(0.9);
assert.deepEqual([pinWin.status,pinDepth.status,pinStop.status],["breakthrough","depth_contained","entry_contained"]);
assert.deepEqual([pinWin.xgDeltaAgainst,pinDepth.xgDeltaAgainst,pinStop.xgDeltaAgainst],[0.07,-0.02,-0.03]);
assert.equal(pinWin.evidence.opponentPlayerId,null);
assert.equal(new Set([...pinWin.evidence.wideCover,...pinWin.evidence.centralCover,...pinWin.evidence.depthCover]).size,8);
const pinWeakWide=pinRun(0.1,{lineupSnapshot:glimtLineup.map(p=>p.position==="LW"?{...p,matchScore:45}:p)});
assert.ok(pinWeakWide.evidence.pinPressure>pinWin.evidence.pinPressure);
assert.ok(pinWeakWide.evidence.centralEntryProbability>pinWin.evidence.centralEntryProbability);
assert.equal(pinWeakWide.evidence.conditionalDepthProbability,pinWin.evidence.conditionalDepthProbability);
const pinWeakMiddle=pinRun(0.1,{lineupSnapshot:glimtLineup.map(p=>["CM","DM"].includes(p.position)?{...p,matchScore:50}:p)});
assert.equal(pinWeakMiddle.evidence.sourceSpace,"between_lines");
assert.equal(pinWeakMiddle.evidence.targetFlank,null);
const pinHigh=pinRun(0.1,tilHigh);
assert.ok(pinHigh.evidence.conditionalDepthProbability>pinWin.evidence.conditionalDepthProbability);
assert.equal(pinHigh.evidence.entryProbability,pinWin.evidence.entryProbability);
assert.equal(pinRun(0.1,{causalOpponentWingbackPinVersion:undefined}),null);
assert.equal(pinRun(0.1,{lineupSnapshot:glimtLineup.filter(p=>p.position==="LW"?false:true)}),null);
assert.equal(pinRun(NaN),null);
let pinDraws=0;resolveOpponentWingbackPin(pinFixture,{rng:()=>{pinDraws++;return 0.1;}});
assert.equal(pinDraws,1);
assert.equal(annotateOpponentWingbackPinChances(lskChances,pinWin).filter(c=>c.tacticalMoment).length,1);
assert.equal(annotateOpponentWingbackPinChances(lskChances,pinStop),lskChances);
const pinClock={...pinFixture,events:[{id:"test_1"},{id:"test_2"},{id:"test_3"}]};
const pinRandom=Math.random;
try{
  Math.random=()=>0.99;
  const played=advanceMatchClock(pinClock),period=played.timeline[0];
  assert.equal(period.tacticalPhase.situation,"opponent_wingback_pin");
  assert.equal(period.tacticalXg,undefined);
  assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,period.tacticalPhase.xgDeltaAgainst);
  assert.equal(played.minuteLog.length,period.chances);
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(pinClock))).timeline[0].tacticalPhase,period.tacticalPhase);
  const next=advanceMatchClock(played).timeline[1];
  assert.equal(next.tacticalPhase.situation,"opponent_selective_transition");
}finally{Math.random=pinRandom;}


// Tromsø: man-follow can deny central reception at the cost of depth;
// wide entry is unchanged. Hybrid is neither an automatic bonus nor a label.
const pinMarkXI=(cb,mid,marked=true)=>glimtLineup.map(p=>({...p,
  matchScore:p.position==="CB"?cb:["DM","CM"].includes(p.position)?mid:p.matchScore,
  sourcedDefensiveReactionSkills:p.position==="CB"&&marked?["marking"]:[]}));
const pinMarked=(system,xi,extra={},roll=.1)=>pinRun(roll,{
  causalWingbackPinMarkingVersion:1,markingSystem:system,lineupSnapshot:xi,...extra});
for(const [xi,choice] of [[pinMarkXI(90,55),"follow_receiver_cover_depth"],[pinMarkXI(75,95),"screen_and_hold_depth"]]){
  const z=pinMarked("zonal",xi),m=pinMarked("man_oriented",xi),h=pinMarked("hybrid",xi),n=pinMarked(null,xi);
  assert.equal(h.evidence.wingbackPinMarking.choice,choice);
  assert.equal(h.probability,Math.min(z.probability,m.probability));
  assert.equal(z.probability,n.probability);
  assert.ok(m.evidence.centralEntryProbability<z.evidence.centralEntryProbability);
  assert.ok(m.evidence.conditionalDepthProbability>z.evidence.conditionalDepthProbability);
  for(const p of [z,m,h]){
    assert.equal(p.evidence.wideEntryProbability,n.evidence.wideEntryProbability);
    assert.equal(p.evidence.pinPressure,n.evidence.pinPressure);
    assert.equal(p.evidence.randomDraws,1);
    assert.equal(p.evidence.eventCount,1);
  }
}
const pinUnmarked=pinMarkXI(90,55,false);
assert.deepEqual(pinMarked("man_oriented",pinUnmarked),pinMarked(null,pinUnmarked));
assert.equal(pinMarked("hybrid",pinUnmarked).evidence.wingbackPinMarking.choice,"screen_and_hold_depth");
assert.deepEqual(pinMarked("zonal",pinUnmarked,{causalWingbackPinMarkingVersion:undefined}),pinMarked(null,pinUnmarked));
const pinMarkClock=advanceMatchClock({...pinClock,causalWingbackPinMarkingVersion:1,markingSystem:"hybrid",lineupSnapshot:pinMarkXI(90,55)}).timeline[0];
assert.equal(pinMarkClock.tacticalPhase.evidence.wingbackPinMarking.choice,"follow_receiver_cover_depth");
assert.equal(pinMarkClock.tacticalXg,undefined);
assert.equal(Math.round((pinMarkClock.expectedGoals.against-pinMarkClock.baselineExpectedGoals.against)*100)/100,pinMarkClock.tacticalPhase.xgDeltaAgainst);

console.log("OK: v6 own press, midblock, counterpress, known escape, non-stacked xG");


// First defender: deliberate delay trades immediate regains for protection.
// Use an authored third-man exit, not an inferred opponent pattern.
const delayXI=eleven.map(p=>p.position==="ST"?{...p,roleId:"pressing_forward",matchScore:80}:
  p.position==="DM"?{...p,matchScore:55}:p);
const delaySession=session("midfield_press_trap",{lineupSnapshot:delayXI,
  opponent:knownExit("third_man").opponent,causalFirstDefenderDecisionVersion:1});
const immediateSession={...delaySession,causalFirstDefenderDecisionVersion:undefined};
const delayed=resolve(delaySession,.99,.99);
const immediate=resolve(immediateSession,.99,.99);
assert.equal(delayed.evidence.firstDefender.choice,"delay");
assert.equal(delayed.evidence.firstDefender.firstDefenderId,delayXI.find(p=>p.position==="ST").playerId);
assert.equal(delayed.evidence.firstDefender.supportingPlayerIds.length,2);
assert.ok(delayed.probability<immediate.probability);
assert.ok(delayed.containmentProbability>immediate.containmentProbability);
assert.ok(delayed.evidence.firstDefender.delay.escapeProbability<delayed.evidence.firstDefender.immediatePress.escapeProbability);
assert.equal(delayed.xgDeltaAgainst,immediate.xgDeltaAgainst);
assert.match(delayed.cause,/forsinkelse/);
const protectionMid=(delayed.containmentProbability+immediate.containmentProbability)/2;
assert.equal(resolve(delaySession,.99,protectionMid).status,"contained");
assert.equal(resolve(immediateSession,.99,protectionMid).status,"escaped");
const pressureMid=(delayed.probability+immediate.probability)/2;
assert.equal(resolve(immediateSession,pressureMid,0).status,"regain");
assert.equal(resolve(delaySession,pressureMid,0).status,"contained");
let delayPressDraws=0,delayCoverDraws=0;
const delayedRegain=resolveOwnPressAgainstOpponent(delaySession,{pressureRoll:()=>{delayPressDraws++;return 0;},
  protectionRoll:()=>{delayCoverDraws++;return .99;}});
assert.equal(delayedRegain.status,"regain");
assert.equal(delayPressDraws,1);
assert.equal(delayCoverDraws,0);
const delayedContained=resolveOwnPressAgainstOpponent(delaySession,{pressureRoll:()=>{delayPressDraws++;return .99;},
  protectionRoll:()=>{delayCoverDraws++;return 0;}});
assert.equal(delayedContained.status,"contained");
assert.equal(delayPressDraws,2);
assert.equal(delayCoverDraws,1);
assert.equal(delayedContained.side,null);
assert.equal(delayedContained.xgDeltaFor,0);
assert.equal(delayedContained.xgDeltaAgainst,.02);
for(const variant of [
  {...delaySession,score:{for:0,against:1}},
  {...delaySession,score:undefined},
  {...delaySession,opponent},
  {...delaySession,lineupSnapshot:delayXI.map(p=>p.position==="DM"?{...p,matchScore:75}:p)},
  {...delaySession,lineupSnapshot:delayXI.map(p=>p.position==="DM"?{...p,matchScore:20}:p)},
  {...delaySession,lineupSnapshot:delayXI.map(p=>p.position==="ST"?{...p,roleId:"linking_striker"}:p)},
  {...delaySession,lineupSnapshot:delayXI.map(p=>p.position==="DM"?{...p,roleId:"deep_playmaker"}:p)},
  {...delaySession,lineupSnapshot:delayXI.map(p=>p.position==="DM"?{...p,matchFitKnown:false}:p)},
  {...delaySession,opponent:{...delaySession.opponent,tacticalBehaviour:{pressEscapeRoute:"third_man",pressEscapeTiming:{}}}}
]){
  assert.deepEqual(resolve(variant,.99,.55),resolve({...variant,causalFirstDefenderDecisionVersion:undefined},.99,.55));
}
console.log("OK: first-defender delay trades regain for containment, legacy fallback and existing terminal xG");


// League activation: use actual authored club profiles and valid 4-3-3 slots.
// Player identities and role fits remain synthetic, not historical evidence.
const fdFormations=JSON.parse(readFileSync(new URL("../data/football_formations.json",import.meta.url),"utf8")).formations;
const fdRoles=JSON.parse(readFileSync(new URL("../data/football_roles.json",import.meta.url),"utf8")).roles;
const fdFormation=fdFormations.find(x=>x.id==="4-3-3");
const fdRoleMap={GK:"line_keeper",CB:"ball_playing_centre_back",DM:"balancing_six",
  CM:"pressing_midfielder",ST:"pressing_forward",LW:"wide_dribbler",RW:"inverted_winger",
  LB:"support_fullback",RB:"support_fullback"};
function fdLeagueXI(fits={}){
  return fdFormation.slots.map(slot=>{
    const roleId=fdRoleMap[slot.position];
    assert.ok(fdRoles.some(r=>r.id===roleId && r.validPositions.includes(slot.position)));
    return {slotId:slot.slotId,playerId:"fd-fixture-"+slot.slotId,position:slot.position,
      roleId,matchFitKnown:true,matchScore:fits[slot.slotId]??80};
  });
}
const fdMolde=leagueProfiles.find(p=>p.clubId==="molde");
const fdGlimt=leagueProfiles.find(p=>p.clubId==="bodo_glimt");
assert.equal(fdMolde.tacticalBehaviour.pressEscapeRoute,"switch_play");
assert.deepEqual(fdGlimt.tacticalBehaviour.pressEscapeCandidateRoutes,["third_man","switch_play"]);
const fdLeagueCases=[
  {club:fdMolde,route:"switch_play",fits:{lb:55,rb:80}},
  {club:fdGlimt,route:"third_man",fits:{dm:55,lb:84,rb:75}}
];
for(const {club,route,fits} of fdLeagueCases){
  const s=session("midfield_press_trap",{selectedFormationId:fdFormation.id,
    opponent:{...club,id:club.clubId,strength:72},lineupSnapshot:fdLeagueXI(fits),
    causalOpponentRouteAdaptationVersion:1,causalOpponentSequenceVersion:1,
    causalFirstDefenderDecisionVersion:1});
  const old={...s,causalFirstDefenderDecisionVersion:undefined};
  const actual=resolve(s,.99,.99),base=resolve(old,.99,.99);
  assert.equal(actual.counterplay.pathwayId,route);
  assert.equal(actual.evidence.firstDefender.choice,"delay");
  assert.equal(actual.evidence.firstDefender.firstDefenderId,"fd-fixture-st");
  assert.ok(actual.evidence.firstDefender.delay.escapeProbability<actual.evidence.firstDefender.immediatePress.escapeProbability);
  assert.equal(actual.xgDeltaAgainst,base.xgDeltaAgainst);
  const coverDraw=(actual.containmentProbability+base.containmentProbability)/2;
  assert.equal(resolve(s,.99,coverDraw).status,"contained");
  assert.equal(resolve(old,.99,coverDraw).status,"escaped");
  const behind={...s,score:{for:0,against:1}};
  assert.deepEqual(resolve(behind,.99,.99),resolve({...behind,causalFirstDefenderDecisionVersion:undefined},.99,.99));
  const played=advanceMatchClock(s).timeline[0];
  assert.equal(played.tacticalPhase.evidence.firstDefender.choice,"delay");
  assert.equal(played.tacticalXg,undefined);
  assert.equal(Math.round((played.expectedGoals.against-played.baselineExpectedGoals.against)*100)/100,played.tacticalPhase.xgDeltaAgainst);
  console.log("OK: first-defender league profile "+club.clubId+" / "+route+" / 4-3-3");
}


// Steering: do not equate the opponent's preferred outlet with our desired
// pressing direction. Both alternative corridors must be verified, and an
// actual documented defensive skill must support the pressing forward.
const fdSteeringXI=fdLeagueXI({dm:65,lb:90,rb:85,st:95}).map(p=>
  p.position==="ST"?{...p,sourcedDefensiveReactionSkills:["positioning"]}:p);
const fdSteeringSession=session("midfield_press_trap",{
  opponent:{...fdGlimt,id:fdGlimt.clubId,strength:72},lineupSnapshot:fdSteeringXI,
  causalOpponentRouteAdaptationVersion:1,causalOpponentSequenceVersion:1,
  causalFirstDefenderDecisionVersion:1,causalFirstDefenderSteeringVersion:1});
const fdNoSteering={...fdSteeringSession,causalFirstDefenderSteeringVersion:undefined};
const fdSteerBase=resolve(fdNoSteering,.99,.99);
const fdSteerFailure=resolve(fdSteeringSession,.99,.99);
const fdSteerInfo=fdSteerFailure.evidence.firstDefenderSteering;
assert.equal(fdSteerBase.counterplay.pathwayId,"third_man");
assert.equal(fdSteerInfo.targetRoute,"switch_play");
assert.equal(fdSteerInfo.originalRoute,"third_man");
assert.equal(fdSteerInfo.result,"opponent_keeps_outlet");
assert.equal(fdSteerFailure.counterplay.pathwayId,"third_man");
assert.ok(fdSteerInfo.steeringEscapeProbability<fdSteerInfo.immediateEscapeProbability);
const fdSteerDraw=fdSteerInfo.regainProbability+(1-fdSteerInfo.regainProbability)*.1;
let fdSteerPressDraws=0,fdSteerProtectionDraws=0;
const fdSteerSuccess=resolveOwnPressAgainstOpponent(fdSteeringSession,{
  pressureRoll:()=>{fdSteerPressDraws++;return fdSteerDraw;},
  protectionRoll:()=>{fdSteerProtectionDraws++;return .99;}});
assert.equal(fdSteerSuccess.evidence.firstDefenderSteering.result,"redirected");
assert.equal(fdSteerSuccess.counterplay.pathwayId,"switch_play");
assert.equal(fdSteerSuccess.evidence.opponentRouteAdaptation.selectedRoute,"switch_play");
assert.equal(fdSteerSuccess.counterplay.simulatedTargetFlank,"right");
assert.equal(fdSteerPressDraws,1);
assert.equal(fdSteerProtectionDraws,1);
assert.ok(fdSteerSuccess.containmentProbability>fdSteerFailure.containmentProbability);
assert.equal(fdSteerSuccess.xgDeltaFor,0);
assert.equal(fdSteerSuccess.xgDeltaAgainst,fdSteerFailure.xgDeltaAgainst);
const fdSteerCoverDraw=(fdSteerSuccess.containmentProbability+fdSteerFailure.containmentProbability)/2;
assert.equal(resolve(fdSteeringSession,fdSteerDraw,fdSteerCoverDraw).status,"contained");
assert.equal(resolve(fdSteeringSession,.99,fdSteerCoverDraw).status,"escaped");
const fdSteerRegain=resolve(fdSteeringSession,0,.99);
assert.equal(fdSteerRegain.evidence.firstDefenderSteering.result,"regain_before_outlet");
assert.equal(fdSteerRegain.status,"regain");
for(const variant of [
  {...fdSteeringSession,lineupSnapshot:fdSteeringXI.map(p=>p.position==="ST"?{...p,sourcedDefensiveReactionSkills:[]}:p)},
  {...fdSteeringSession,lineupSnapshot:fdSteeringXI.map(p=>p.position==="DM"?{...p,matchScore:85}:p)},
  {...fdSteeringSession,managerPressCounter:{route:"third_man"}},
  {...fdSteeringSession,opponent:{...fdMolde,id:"molde",strength:72}},
  {...fdSteeringSession,lineupSnapshot:fdSteeringXI.map(p=>p.position==="RB"?{...p,roleId:"overlapping_fullback"}:p)}
]){
  assert.deepEqual(resolve(variant,.99,.99),resolve({...variant,causalFirstDefenderSteeringVersion:undefined},.99,.99));
}
console.log("OK: first-defender steering uses known alternative corridors, one press roll, one protection roll and existing terminal xG");


// Explicit scenario geometry at the end of a third-man sequence. The two
// covering defenders use the very same destinations as the travel calculation.
const triangleXI=eleven.map(p=>p.position==="ST"?{...p,roleId:"pressing_forward"}:p);
const triangleFirst=triangleXI.find(p=>p.position==="ST").playerId;
const triangleSecond=centralIds[0],triangleThird=centralIds[1];
const triangleResponses=(second,third)=>Object.fromEntries(
  [[triangleSecond,second],[triangleThird,third]].map(([id,p])=>[id,{
    recognitionDelaySeconds:.2,triggerActionId:"receive",coverMovement:{
      basis:"authored_pitch_geometry",startMeters:{x:p.x,y:p.y+1},
      coverMeters:p,averageSpeedMetersPerSecond:4}
  }]));
const triangleContract={basis:"authored_defensive_triangle",coordinateFrame:"defending_goal_y0_right_xmax",
  checkpoint:"end_of_sequence",firstDefenderId:triangleFirst,secondDefenderId:triangleSecond,
  thirdDefenderId:triangleThird,ballMeters:{x:34,y:57},firstDefenderMeters:{x:34,y:55},
  scenarioLimits:{maxPressDistanceMeters:3,minSupportDistanceMeters:4,maxSupportDistanceMeters:9,
    minSupportAngleDegrees:40,maxSupportAngleDegrees:100}};
const triangleTimeline=(second,third,contract=triangleContract)=>({
  ...geometricTimeline(triangleResponses(second,third)),defensiveTriangle:contract});
const triangleTrial=(sequence,draw=.99,enabled=true)=>resolve(session("midfield_press_trap",{
  lineupSnapshot:triangleXI,causalDefensiveTriangleVersion:enabled?1:undefined,
  opponent:{...opponent,tacticalBehaviour:{pressEscapeRoute:"third_man",pressEscapeActionSequence:sequence}}
}),.99,draw);
const triangleGood=triangleTimeline({x:30,y:50},{x:38,y:50});
const triangleSameSide=triangleTimeline({x:30,y:50},{x:31,y:50});
const triangleAligned=triangleTrial(triangleGood);
const triangleMisaligned=triangleTrial(triangleSameSide);
assert.equal(triangleAligned.evidence.routeCoverTiming.status,"in_time");
assert.equal(triangleMisaligned.evidence.routeCoverTiming.status,"in_time");
assert.equal(triangleAligned.evidence.defensiveTriangle.status,"aligned");
assert.equal(triangleMisaligned.evidence.defensiveTriangle.status,"misaligned");
assert.equal(triangleMisaligned.evidence.defensiveTriangle.separateSides,false);
assert.equal(triangleAligned.routeCoverAdjustment,noWindow.routeCoverAdjustment);
assert.equal(triangleMisaligned.routeCoverAdjustment,0);
assert.equal(triangleAligned.probability,triangleMisaligned.probability);
assert.equal(triangleAligned.xgDeltaAgainst,triangleMisaligned.xgDeltaAgainst);
assert.equal(triangleAligned.counterplay.defensiveReply.defensiveTriangle.status,"aligned");
assert.match(triangleMisaligned.cause,/forsvarstriangelet/);
const triangleRoll=(triangleAligned.containmentProbability+triangleMisaligned.containmentProbability)/2;
assert.equal(triangleTrial(triangleGood,triangleRoll).status,"contained");
assert.equal(triangleTrial(triangleSameSide,triangleRoll).status,"escaped");
for(const variant of [
  triangleTimeline({x:30,y:50},{x:38,y:50},{...triangleContract,secondDefenderId:triangleFirst}),
  triangleTimeline({x:30,y:50},{x:38,y:50},{...triangleContract,ballMeters:{x:100,y:57}}),
  triangleTimeline({x:30,y:50},{x:38,y:50},{...triangleContract,scenarioLimits:{}}),
  triangleTimeline({x:30,y:50},{x:38,y:50},{...triangleContract,checkpoint:"unknown"})
]){
  const result=triangleTrial(variant);
  assert.equal(result.evidence.defensiveTriangle.status,"invalid_or_incomplete");
  assert.equal(result.routeCoverAdjustment,noWindow.routeCoverAdjustment);
}
assert.equal(triangleTrial(triangleSameSide,.99,false).evidence.defensiveTriangle,undefined);
assert.equal(triangleTrial(triangleSameSide,.99,false).routeCoverAdjustment,noWindow.routeCoverAdjustment);
assert.equal(triangleTrial({...triangleGood,defensiveTriangle:undefined}).evidence.defensiveTriangle,undefined);
const triangleTooWide=triangleTrial(triangleTimeline({x:25,y:50},{x:43,y:50}));
assert.equal(triangleTooWide.evidence.defensiveTriangle.distanceOk,false);
assert.equal(triangleTooWide.routeCoverAdjustment,0);
const triangleTooFlat=triangleTrial(triangleTimeline({x:30,y:54},{x:38,y:54}));
assert.equal(triangleTooFlat.evidence.defensiveTriangle.angleOk,false);
assert.equal(triangleTooFlat.routeCoverAdjustment,0);
console.log("OK: authored defensive triangle gates existing specialist cover without new rolls or xG");


// Authored first-contact decisions. No claim of a real opponent's touch.
const duelXI=triangleXI.map(p=>p.position==="ST"?{...p,matchScore:85,
  sourcedDefensiveReactionSkills:["tackling","positioning","anticipation"]}:p);
const duelST=duelXI.find(p=>p.position==="ST").playerId;
const duelFixture=(signal,changes={})=>session("midfield_press_trap",{
  lineupSnapshot:duelXI,causalFirstDefenderDecisionVersion:1,
  causalFirstDefenderDuelVersion:1,
  opponent:{...opponent,tacticalBehaviour:{pressEscapeRoute:"third_man",
    firstDefenderDuel:{basis:"authored_scenario",route:"third_man",firstDefenderId:duelST,signal}}},
  ...changes});
const tackleSession=duelFixture("loose_touch");
const interceptSession=duelFixture("exposed_passing_lane");
const holdSession=duelFixture("controlled_touch");
const duelBase=resolve({...tackleSession,causalFirstDefenderDuelVersion:undefined},.99,.99);
const tacklePhase=resolve(tackleSession,.99,.99);
const interceptPhase=resolve(interceptSession,.99,.99);
const holdPhase=resolve(holdSession,.99,.99);
assert.equal(tacklePhase.evidence.firstDefenderDuel.choice,"tackle");
assert.equal(interceptPhase.evidence.firstDefenderDuel.choice,"intercept");
assert.equal(holdPhase.evidence.firstDefenderDuel.choice,"hold_position");
assert.ok(tacklePhase.probability>duelBase.probability);
assert.ok(tacklePhase.containmentProbability<interceptPhase.containmentProbability);
assert.ok(interceptPhase.probability>duelBase.probability);
assert.ok(holdPhase.probability<duelBase.probability);
assert.ok(holdPhase.containmentProbability>duelBase.containmentProbability);
for(const phase of [tacklePhase,interceptPhase,holdPhase]){
  assert.equal(phase.xgDeltaAgainst,duelBase.xgDeltaAgainst);
  assert.equal(phase.evidence.firstDefender,undefined);
  assert.equal(phase.evidence.firstDefenderDuel.result,"bypassed");
}
const duelPressure=(tacklePhase.probability+duelBase.probability)/2;
assert.equal(resolve(tackleSession,duelPressure,.99).status,"regain");
assert.equal(resolve({...tackleSession,causalFirstDefenderDuelVersion:undefined},duelPressure,.99).status,"escaped");
const duelProtection=(tacklePhase.containmentProbability+duelBase.containmentProbability)/2;
assert.equal(resolve(tackleSession,.99,duelProtection).status,"escaped");
assert.equal(resolve({...tackleSession,causalFirstDefenderDuelVersion:undefined},.99,duelProtection).status,"contained");
let duelDraws=0,duelProtectionDraws=0;
const duelWon=resolveOwnPressAgainstOpponent(tackleSession,{
  pressureRoll:()=>{duelDraws++;return 0;},
  protectionRoll:()=>{duelProtectionDraws++;return .99;}});
assert.equal(duelWon.evidence.firstDefenderDuel.result,"regain");
assert.equal(duelDraws,1);
assert.equal(duelProtectionDraws,0);
const duelBypassed=resolveOwnPressAgainstOpponent(tackleSession,{
  pressureRoll:()=>{duelDraws++;return .99;},
  protectionRoll:()=>{duelProtectionDraws++;return .99;}});
assert.equal(duelBypassed.evidence.firstDefenderDuel.result,"bypassed");
assert.equal(duelDraws,2);
assert.equal(duelProtectionDraws,1);
const noTackle=duelFixture("loose_touch",{lineupSnapshot:duelXI.map(p=>p.position==="ST"?{...p,sourcedDefensiveReactionSkills:[]}:p)});
assert.equal(resolve(noTackle,.99,.99).evidence.firstDefenderDuel.choice,"hold_position");
for(const fallback of [
  duelFixture("unknown"),
  duelFixture("controlled_touch",{score:{for:0,against:1}}),
  duelFixture("loose_touch",{lineupSnapshot:duelXI.map(p=>p.position==="DM"?{...p,matchFitKnown:false}:p)}),
  {...tackleSession,opponent:{...tackleSession.opponent,tacticalBehaviour:{pressEscapeRoute:"third_man"}}},
  {...tackleSession,opponent:{...tackleSession.opponent,tacticalBehaviour:{...tackleSession.opponent.tacticalBehaviour,
    firstDefenderDuel:{...tackleSession.opponent.tacticalBehaviour.firstDefenderDuel,firstDefenderId:"wrong"}}}}
]){
  assert.deepEqual(resolve(fallback,.99,.99),resolve({...fallback,causalFirstDefenderDuelVersion:undefined},.99,.99));
}
console.log("OK: first-defender duel choice with authored cue, failed-tackle cost and no new draws");


// Press signals are authored, collective timing windows rather than
// unconditional individual bonuses. Test all four named opportunities.
const cueXI=duelXI.map(p=>p.playerId===duelST||p.playerId===triangleThird?
  {...p,sourcedDefensiveReactionSkills:["anticipation","positioning"]}:p);
const cueResponses=Object.fromEntries([duelST,triangleThird].map(id=>[id,{
  recognitionSeconds:.6,movementSeconds:.5}]));
const pressCueFixture=(signal,changes={})=>session("midfield_press_trap",{
  lineupSnapshot:cueXI,causalCollectivePressTriggerVersion:1,
  causalFirstDefenderDecisionVersion:1,causalFirstDefenderDuelVersion:1,
  opponent:{...opponent,tacticalBehaviour:{pressEscapeRoute:"third_man",
    collectivePressTrigger:{basis:"authored_scenario",route:"third_man",signal,
      firstDefenderId:duelST,supportDefenderId:triangleThird,windowSeconds:1,
      responsesByPlayerId:cueResponses}}},...changes});
for(const signal of ["loose_touch","backward_pass","back_to_goal","aerial_ball"]){
  const s=pressCueFixture(signal);
  const base=resolve({...s,causalCollectivePressTriggerVersion:undefined},.99,.99);
  const timely=resolve(s,.99,.99);
  assert.equal(timely.evidence.collectivePressTrigger.signal,signal);
  assert.equal(timely.evidence.collectivePressTrigger.status,"coordinated");
  assert.equal(timely.evidence.collectivePressTrigger.timings.length,2);
  assert.ok(timely.evidence.collectivePressTrigger.timings.every(t=>t.onTime&&t.secondsSaved>0));
  assert.equal(timely.probability,base.probability);
  assert.equal(timely.containmentProbability,base.containmentProbability);
  const lateSession={...s,lineupSnapshot:cueXI.map(p=>p.playerId===triangleThird?
    {...p,sourcedDefensiveReactionSkills:[]}:p)};
  const late=resolve(lateSession,.99,.99);
  assert.equal(late.evidence.collectivePressTrigger.status,"missed_window");
  assert.ok(late.probability<timely.probability);
  assert.equal(late.containmentProbability,timely.containmentProbability);
  assert.equal(late.xgDeltaAgainst,timely.xgDeltaAgainst);
  assert.equal(late.evidence.firstDefenderDuel,undefined);
  const draw=(late.probability+timely.probability)/2;
  assert.equal(resolve(s,draw,.99).status,"regain");
  assert.equal(resolve(lateSession,draw,.99).status,"escaped");
}
const pressCue=pressCueFixture("backward_pass");
const cueShape=pressCue.opponent.tacticalBehaviour;
function changedPressCue(changes){
  return {...pressCue,opponent:{...pressCue.opponent,tacticalBehaviour:{...cueShape,
    collectivePressTrigger:{...cueShape.collectivePressTrigger,...changes}}}};
}
for(const variant of [
  changedPressCue({windowSeconds:0}),
  changedPressCue({windowSeconds:NaN}),
  changedPressCue({supportDefenderId:duelST}),
  changedPressCue({responsesByPlayerId:{}}),
  changedPressCue({responsesByPlayerId:{...cueResponses,[triangleThird]:{recognitionSeconds:-1,movementSeconds:.5}}}),
  changedPressCue({signal:"unknown"}),
  changedPressCue({basis:"inferred_from_team_score"}),
  {...pressCue,opponent:{...pressCue.opponent,tacticalBehaviour:{...cueShape,firstDefenderDuel:{}}}},
  {...pressCue,lineupSnapshot:cueXI.map(p=>p.playerId===triangleThird?{...p,matchFitKnown:false}:p)}
]){
  assert.deepEqual(resolve(variant,.99,.99),resolve({...variant,causalCollectivePressTriggerVersion:undefined},.99,.99));
}
let cuePressDraws=0,cueCoverDraws=0;
resolveOwnPressAgainstOpponent(pressCue,{pressureRoll:()=>{cuePressDraws++;return 0;},
  protectionRoll:()=>{cueCoverDraws++;return .99;}});
assert.equal(cuePressDraws,1);assert.equal(cueCoverDraws,0);
resolveOwnPressAgainstOpponent(pressCue,{pressureRoll:()=>{cuePressDraws++;return .99;},
  protectionRoll:()=>{cueCoverDraws++;return .99;}});
assert.equal(cuePressDraws,2);assert.equal(cueCoverDraws,1);
console.log("OK: four authored collective press signals, timing, source skill, non-stacking and fallback");


// Rest press is a temporary block after executed pressing phases. Use an
// existing league profile, legal 4-3-3 and synthetic role fits/freshness.
const restPressXI=fdLeagueXI().map(p=>({...p,matchScore:65,startFreshness:20,onFrom:0}));
const restPressBase=session("midfield_press_trap",{
  opponent:{...fdMolde,id:"molde",strength:72},lineupSnapshot:restPressXI,
  score:{for:1,against:0},causalCollectiveRestPressVersion:1});
restPressBase.teamFitSnapshot={...restPressBase.teamFitSnapshot,
  tacticalProfile:{...restPressBase.teamFitSnapshot.tacticalProfile,
    pressScore:65,balanceScore:70,restDefenseScore:70}};
const restPressPlayed=resolve(restPressBase,.99,.99);
assert.equal(restPressPlayed.evidence.restPress,undefined);
const restPressPeriod=(segment,from,to,phase)=>({segment,range:{from,to},
  expectedGoals:{for:.1,against:.1},tacticalPhase:phase});
const restPressHistory=[restPressPeriod(0,1,30,restPressPlayed),restPressPeriod(1,31,60,restPressPlayed)];
const restPressSession={...restPressBase,timeline:restPressHistory};
const restPressActive=resolve({...restPressSession,causalCollectiveRestPressVersion:undefined},.99,.99);
const restPressFailure=resolve(restPressSession,.99,.99);
const restPressSuccess=resolve(restPressSession,0,.99);
assert.equal(restPressFailure.evidence.restPress.choice,"rest_press");
assert.equal(restPressFailure.evidence.restPress.result,"escaped");
assert.equal(restPressSuccess.evidence.restPress.result,"contained");
assert.equal(restPressSuccess.probability,0);
assert.equal(restPressSuccess.status,"contained");
assert.equal(restPressSuccess.xgDeltaFor,0);
assert.equal(restPressSuccess.side,null);
assert.ok(restPressSuccess.evidence.restPress.averageTiredness>=.35);
assert.ok(restPressSuccess.evidence.restPress.blockEscapeProbability<=restPressSuccess.evidence.restPress.activeEscapeProbability);
assert.ok(restPressSuccess.containmentProbability>restPressActive.containmentProbability);
assert.equal(restPressFailure.xgDeltaAgainst,restPressActive.xgDeltaAgainst);
let restPressDraws=0,restPressCoverDraws=0;
resolveOwnPressAgainstOpponent(restPressSession,{pressureRoll:()=>{restPressDraws++;return 0;},
  protectionRoll:()=>{restPressCoverDraws++;return .99;}});
assert.equal(restPressDraws,1);assert.equal(restPressCoverDraws,0);
for(const variant of [
  {...restPressSession,score:{for:0,against:0}},
  {...restPressSession,score:{for:0,against:1}},
  {...restPressSession,timeline:restPressHistory.slice(0,1)},
  {...restPressSession,timeline:[...restPressHistory,restPressPeriod(2,61,75,restPressSuccess)]},
  {...restPressSession,lineupSnapshot:restPressXI.map(p=>({...p,onFrom:60,startFreshness:100}))},
  {...restPressSession,lineupSnapshot:restPressXI.map(p=>({...p,startFreshness:undefined}))},
  {...restPressSession,timeline:restPressHistory.map(p=>({...p,expectedGoals:undefined}))},
  {...restPressSession,managerPressCounter:{route:"third_man"}},
  {...restPressSession,opponent:{...opponent,tacticalBehaviour:{}}}
]){
  assert.deepEqual(resolve(variant,.99,.99),resolve({...variant,causalCollectiveRestPressVersion:undefined},.99,.99));
}
assert.deepEqual(restPressSession.lineupSnapshot,restPressXI);
console.log("OK: temporary rest press uses existing fatigue and completed pressure phases, no early regain or extra draw");


// False pressure: invited pass is not a guaranteed action. One draw chooses
// refusal or acceptance/regain; the existing protection draw is used only
// on an accepted pass that defeats the trap.
const falsePressFixture=session("midfield_press_trap",{
  lineupSnapshot:cueXI,causalFalsePressVersion:1,
  causalFirstDefenderDecisionVersion:1,causalCollectiveRestPressVersion:1,
  opponent:{...opponent,tacticalBehaviour:{pressEscapeRoute:"third_man",
    falsePress:{basis:"authored_scenario",route:"third_man",invitedPass:"central_receiver",
      firstDefenderId:duelST,supportDefenderId:triangleThird,
      opponentAlternatives:["accept","recycle"],acceptanceProbability:.8}}}});
const falsePressLegacy={...falsePressFixture,causalFalsePressVersion:undefined};
const falsePressBase=resolve(falsePressLegacy,.99,.99);
const falsePressRecycle=resolve(falsePressFixture,.99,.99);
const falsePressWin=resolve(falsePressFixture,0,.99);
assert.equal(falsePressRecycle.status,"recycled");
assert.equal(falsePressRecycle.evidence.falsePress.opponentDecision,"recycle");
assert.equal(falsePressRecycle.side,null);
assert.equal(falsePressRecycle.xgDeltaFor,0);
assert.equal(falsePressRecycle.xgDeltaAgainst,0);
assert.equal(falsePressRecycle.counterplay,null);
assert.deepEqual(falsePressRecycle.steps.slice(2).map(s=>s.result),["not_reached","not_reached"]);
assert.equal(annotateOwnPressChances([{side:"against",quality:.2}],falsePressRecycle)[0].tacticalMoment,undefined);
assert.equal(falsePressWin.status,"regain");
assert.equal(falsePressWin.evidence.falsePress.opponentDecision,"accept");
assert.ok(falsePressWin.evidence.falsePress.conditionalRegainProbability>falsePressBase.probability);
assert.ok(falsePressWin.containmentProbability<falsePressBase.containmentProbability);
assert.ok(falsePressWin.evidence.falsePress.escapeProbability<falsePressWin.evidence.falsePress.baselineEscapeProbability);
const falsePressFailDraw=(falsePressWin.evidence.falsePress.regainProbability+.8)/2;
const falsePressEscape=resolve(falsePressFixture,falsePressFailDraw,.99);
const falsePressContained=resolve(falsePressFixture,falsePressFailDraw,0);
assert.equal(falsePressEscape.status,"escaped");
assert.equal(falsePressEscape.evidence.falsePress.opponentDecision,"accept");
assert.equal(falsePressEscape.xgDeltaAgainst,falsePressBase.xgDeltaAgainst);
assert.equal(falsePressContained.status,"contained");
assert.equal(falsePressContained.xgDeltaFor,0);
for(const [draw,expected,coverDraws] of [[0,"regain",0],[.99,"recycled",0],[falsePressFailDraw,"escaped",1]]){
  let draws=0,covers=0;
  const phase=resolveOwnPressAgainstOpponent(falsePressFixture,{pressureRoll:()=>{draws++;return draw;},
    protectionRoll:()=>{covers++;return .99;}});
  assert.equal(phase.status,expected);assert.equal(draws,1);assert.equal(covers,coverDraws);
}
const falseShape=falsePressFixture.opponent.tacticalBehaviour;
function changedFalsePress(changes){
  return {...falsePressFixture,opponent:{...falsePressFixture.opponent,tacticalBehaviour:{
    ...falseShape,falsePress:{...falseShape.falsePress,...changes}}}};
}
for(const variant of [
  changedFalsePress({acceptanceProbability:NaN}),
  changedFalsePress({acceptanceProbability:.1}),
  changedFalsePress({opponentAlternatives:["accept","accept"]}),
  changedFalsePress({supportDefenderId:duelST}),
  changedFalsePress({invitedPass:"unknown"}),
  {...falsePressFixture,score:{for:0,against:1}},
  {...falsePressFixture,lineupSnapshot:cueXI.map(p=>p.playerId===triangleThird?
    {...p,sourcedDefensiveReactionSkills:[]}:p)},
  {...falsePressFixture,opponent:{...falsePressFixture.opponent,tacticalBehaviour:{
    ...falseShape,collectivePressTrigger:{}}}}
]){
  assert.deepEqual(resolve(variant,.99,.99),resolve({...variant,causalFalsePressVersion:undefined},.99,.99));
}
console.log("OK: false press invitation, opponent refusal, trap success/failure and single phase");


// One-level defensive line choice uses the actual Rosenborg run pattern,
// with synthetic ball-pressure cues and source-skilled defensive players.
const lineXI=glimtLineup.map(p=>p.position==="CB"?{...p,sourcedDefensiveReactionSkills:["positioning"]}:p);
const lineFixture=(ballPressure,primaryThreat,line="medium")=>({...runFixture,
  lineupSnapshot:lineXI,causalDynamicDefensiveLineVersion:1,
  tacticSnapshot:{id:"wide_fast_433",defensiveLine:line},
  opponent:{...rbkOpponent,tacticalBehaviour:{...rbkOpponent.tacticalBehaviour,
    defensiveLineCue:{basis:"authored_scenario",pattern:"coordinated_433_breakthrough",ballPressure,primaryThreat}}}});
const lineRun=(s,draw=.99)=>resolveOpponentRunSequence(s,{rng:()=>draw});
const stepFixture=lineFixture("closed","between_lines");
const dropFixture=lineFixture("open","depth");
const holdFixture=lineFixture("open","between_lines");
const stepLine=lineRun(stepFixture),dropLine=lineRun(dropFixture),holdLine=lineRun(holdFixture);
const baseLine=lineRun({...stepFixture,causalDynamicDefensiveLineVersion:undefined});
assert.equal(stepLine.evidence.dynamicLine.choice,"step_up");
assert.equal(stepLine.evidence.dynamicLine.effectiveLine,"medium_high");
assert.equal(dropLine.evidence.dynamicLine.choice,"drop");
assert.equal(dropLine.evidence.dynamicLine.effectiveLine,"medium_low");
assert.equal(holdLine.evidence.dynamicLine.choice,"hold");
assert.equal(holdLine.probability,baseLine.probability);
assert.ok(stepLine.evidence.dynamicLine.depthChange>0);
assert.ok(stepLine.evidence.dynamicLine.betweenLinesChange<0);
assert.ok(dropLine.evidence.dynamicLine.depthChange<0);
assert.ok(dropLine.evidence.dynamicLine.betweenLinesChange>0);
assert.ok(stepLine.probability<baseLine.probability);
assert.ok(dropLine.probability<baseLine.probability);
assert.equal(stepLine.evidence.defensiveLine,"medium");
assert.equal(stepFixture.tacticSnapshot.defensiveLine,"medium");
assert.equal(lineRun(lineFixture("closed","between_lines","high")).evidence.dynamicLine.choice,"hold");
assert.equal(lineRun(lineFixture("open","depth","low")).evidence.dynamicLine.choice,"hold");
const lineDraw=(stepLine.probability+baseLine.probability)/2;
assert.equal(lineRun(stepFixture,lineDraw).status,"contained");
assert.equal(lineRun({...stepFixture,causalDynamicDefensiveLineVersion:undefined},lineDraw).status,"breakthrough");
assert.equal(lineRun(stepFixture,0).xgDeltaAgainst,.06);
assert.equal(lineRun(stepFixture,.99).xgDeltaAgainst,-.03);
let lineDraws=0;
resolveOpponentRunSequence(stepFixture,{rng:()=>{lineDraws++;return .99;}});
assert.equal(lineDraws,1);
for(const variant of [
  {...stepFixture,lineupSnapshot:lineXI.map(p=>p.position==="CB"?{...p,sourcedDefensiveReactionSkills:[]}:p)},
  {...stepFixture,lineupSnapshot:lineXI.map(p=>p.position==="DM"?{...p,roleId:"deep_playmaker"}:p)},
  {...stepFixture,opponent:rbkOpponent},
  lineFixture("unknown","depth"),
  {...stepFixture,score:undefined},
  {...stepFixture,lineupSnapshot:lineXI.map(p=>p.position==="LB"?{...p,matchScore:60}:p)}
]){
  assert.deepEqual(lineRun(variant),lineRun({...variant,causalDynamicDefensiveLineVersion:undefined}));
}
const lineClock=advanceMatchClock({...stepFixture,id:"dynamic-line-clock"});
assert.equal(lineClock.timeline[0].tacticalPhase.evidence.dynamicLine.choice,"step_up");
assert.equal(lineClock.timeline[0].tacticalXg,undefined);
assert.equal(Math.round((lineClock.timeline[0].expectedGoals.against-lineClock.timeline[0].baselineExpectedGoals.against)*100)/100,lineClock.timeline[0].tacticalPhase.xgDeltaAgainst);
assert.equal(lineClock.tacticSnapshot.defensiveLine,"medium");
console.log("OK: dynamic line step/drop/hold, space tradeoff, one terminal draw and clock integration");


// Side shift: independent ball-side closure and far-post cover in the
// existing switch/cross sequence. Explicit fictional timing cues.
const shiftLeft=glimtLineup.find(p=>p.position==="LB");
const shiftRight=glimtLineup.find(p=>p.position==="RB");
const shiftPivot=glimtLineup.find(p=>p.position==="DM");
const shiftFixture=(flank="left",nearTime=1,screenTime=1,farTime=2)=> {
  const near=flank==="left"?shiftLeft:shiftRight,far=flank==="left"?shiftRight:shiftLeft;
  return {...godsetFixture,causalCollectiveSideShiftVersion:1,
    opponent:{...godsetOpponent,tacticalBehaviour:{...godsetOpponent.tacticalBehaviour,
      sideShiftCue:{basis:"authored_scenario",pattern:"central_switch_early_cross",
        coordinateFrame:"defending_goal_y0_right_xmax",targetFlank:flank,farPostRunner:true,
        nearDefenderId:near.playerId,farDefenderId:far.playerId,screenId:shiftPivot.playerId,
        deliveryDeadlineSeconds:2,farPostDeadlineSeconds:3,
        arrivalSecondsByPlayerId:{[near.playerId]:nearTime,[far.playerId]:farTime,[shiftPivot.playerId]:screenTime}}}}};
};
const shiftRun=(s,draw=.99)=>resolveOpponentSwitchCrossSequence(s,{rng:()=>draw});
const goodShift=shiftRun(shiftFixture());
const lateNear=shiftRun(shiftFixture("left",2.5,1,2));
const lateScreen=shiftRun(shiftFixture("left",1,2.5,2));
const lateFar=shiftRun(shiftFixture("left",1,1,3.5));
const lateBoth=shiftRun(shiftFixture("left",2.5,1,3.5));
assert.equal(goodShift.evidence.collectiveSideShift.deliveryStatus,"coordinated");
assert.equal(goodShift.evidence.collectiveSideShift.farPostStatus,"covered");
assert.equal(goodShift.evidence.crossProbability,.396);
assert.equal(goodShift.evidence.conditionalBoxProbability,.428);
assert.equal(lateNear.evidence.crossProbability,.516);
assert.equal(lateScreen.evidence.crossProbability,.516);
assert.equal(lateNear.evidence.conditionalBoxProbability,.428);
assert.equal(lateFar.evidence.crossProbability,.396);
assert.equal(lateFar.evidence.conditionalBoxProbability,.528);
assert.equal(lateBoth.evidence.crossProbability,.516);
assert.equal(lateBoth.evidence.conditionalBoxProbability,.528);
const mirroredShift=shiftRun(shiftFixture("right"));
assert.equal(mirroredShift.evidence.collectiveSideShift.nearDefenderId,shiftRight.playerId);
assert.equal(mirroredShift.evidence.collectiveSideShift.farDefenderId,shiftLeft.playerId);
assert.equal(mirroredShift.probability,goodShift.probability);
assert.equal(shiftRun(shiftFixture(),.45).status,"wide_contained");
assert.equal(shiftRun(shiftFixture("left",2.5),.45).status,"box_contained");
assert.equal(shiftRun(shiftFixture(),.19).status,"box_contained");
assert.equal(shiftRun(shiftFixture("left",1,1,3.5),.19).status,"breakthrough");
const shiftValid=shiftFixture();
const shiftCue=shiftValid.opponent.tacticalBehaviour.sideShiftCue;
const replaceShiftCue=cue=>({...shiftValid,opponent:{...shiftValid.opponent,tacticalBehaviour:{...shiftValid.opponent.tacticalBehaviour,sideShiftCue:cue}}});
for(const s of [
  {...shiftValid,causalCollectiveSideShiftVersion:undefined},
  replaceShiftCue(undefined),
  replaceShiftCue({...shiftCue,targetFlank:"unknown"}),
  replaceShiftCue({...shiftCue,farDefenderId:shiftLeft.playerId}),
  replaceShiftCue({...shiftCue,farPostRunner:false}),
  replaceShiftCue({...shiftCue,farPostDeadlineSeconds:1}),
  replaceShiftCue({...shiftCue,arrivalSecondsByPlayerId:{}}),
  {...shiftValid,lineupSnapshot:glimtLineup.map(p=>p.position==="RB"?{...p,roleId:"overlapping_fullback"}:p)}
]){
  const legacy={...s,causalCollectiveSideShiftVersion:undefined};
  assert.deepEqual(shiftRun(s),shiftRun(legacy));
}
let shiftDraws=0;
const shiftDrawPhase=resolveOpponentSwitchCrossSequence(shiftValid,{rng:()=>{shiftDraws++;return .1;}});
assert.equal(shiftDraws,1);
assert.equal(shiftDrawPhase.evidence.eventCount,1);
const shiftClock=advanceMatchClock({...shiftValid,id:"side-shift-clock"});
assert.equal(shiftClock.timeline[0].tacticalPhase.situation,"opponent_switch_cross");
assert.equal(shiftClock.timeline[0].tacticalPhase.evidence.collectiveSideShift.farPostStatus,"covered");
assert.equal(shiftClock.timeline[0].tacticalXg,undefined);
assert.equal(Math.round((shiftClock.timeline[0].expectedGoals.against-shiftClock.timeline[0].baselineExpectedGoals.against)*100)/100,shiftClock.timeline[0].tacticalPhase.xgDeltaAgainst);
console.log("OK: coordinated side shift and far post cover, mirrored roles, independent gates, one draw");


// A runner can be unmarked despite both backs reaching their zones on time.
// The receiving defender must acknowledge and take over before release.
const handoffXI=glimtLineup.map(p=>({...p,sourcedDefensiveReactionSkills:["positioning","marking"]}));
const handoffCB=handoffXI.find(p=>p.position==="CB");
const runnerHandoffFixture=(flank="left",takeover=2.4,acknowledged=true,farTime=2)=>{
  const base=shiftFixture(flank,1,1,farTime);
  const far=flank==="left"?shiftRight:shiftLeft;
  return {...base,lineupSnapshot:handoffXI,causalDefensiveRunnerHandoffVersion:1,
    opponent:{...base.opponent,tacticalBehaviour:{...base.opponent.tacticalBehaviour,
      runnerHandoffCue:{basis:"authored_scenario",pattern:"central_switch_early_cross",
        targetFlank:flank,fromZone:"central_box",toZone:"far_post",
        scenarioRunnerId:"scenario-far-post-runner",fromDefenderId:handoffCB.playerId,
        toDefenderId:far.playerId,releaseSeconds:2.5,takeoverSeconds:takeover,
        receiverAcknowledged:acknowledged}}}};
};
const handoffGood=runnerHandoffFixture();
const handoffLate=runnerHandoffFixture("left",2.8);
const handoffSilent=runnerHandoffFixture("left",2.4,false);
const handoffRun=(s,draw=.19)=>resolveOpponentSwitchCrossSequence(s,{rng:()=>draw});
const hg=handoffRun(handoffGood),hl=handoffRun(handoffLate),hs=handoffRun(handoffSilent);
assert.equal(hg.evidence.runnerHandoff.status,"continuous");
assert.equal(hl.evidence.runnerHandoff.status,"uncovered");
assert.equal(hl.evidence.runnerHandoff.gapSeconds,.3);
assert.equal(hs.evidence.runnerHandoff.status,"uncovered");
assert.equal(hs.evidence.runnerHandoff.gapSeconds,0);
assert.equal(hg.evidence.crossProbability,.396);
assert.equal(hl.evidence.crossProbability,hg.evidence.crossProbability);
assert.equal(hg.evidence.conditionalBoxProbability,.428);
assert.equal(hl.evidence.conditionalBoxProbability,.528);
assert.equal(hs.evidence.conditionalBoxProbability,.528);
assert.equal(hg.status,"box_contained");
assert.equal(hl.status,"breakthrough");
assert.equal(hs.status,"breakthrough");
const mirroredHandoff=handoffRun(runnerHandoffFixture("right"));
assert.equal(mirroredHandoff.evidence.runnerHandoff.toDefenderId,shiftLeft.playerId);
assert.equal(mirroredHandoff.probability,hg.probability);
const alreadyLate=handoffRun(runnerHandoffFixture("left",3.8,false,3.5));
assert.equal(alreadyLate.evidence.runnerHandoff,undefined);
assert.equal(alreadyLate.evidence.conditionalBoxProbability,.528);
assert.equal(handoffRun(handoffLate,.99).evidence.runnerHandoff,undefined);
const hCue=handoffGood.opponent.tacticalBehaviour.runnerHandoffCue;
const replaceHandoff=cue=>({...handoffGood,opponent:{...handoffGood.opponent,tacticalBehaviour:{...handoffGood.opponent.tacticalBehaviour,runnerHandoffCue:cue}}});
for(const s of [
  replaceHandoff(undefined),
  replaceHandoff({...hCue,fromDefenderId:shiftPivot.playerId}),
  replaceHandoff({...hCue,takeoverSeconds:1}),
  replaceHandoff({...hCue,releaseSeconds:3.5}),
  replaceHandoff({...hCue,targetFlank:"right"}),
  replaceHandoff({...hCue,scenarioRunnerId:""}),
  {...handoffGood,lineupSnapshot:handoffXI.map(p=>p.playerId===handoffCB.playerId?{...p,sourcedDefensiveReactionSkills:[]}:p)}
]){
  assert.deepEqual(handoffRun(s),handoffRun({...s,causalDefensiveRunnerHandoffVersion:undefined}));
}
let handoffDraws=0;
resolveOpponentSwitchCrossSequence(handoffLate,{rng:()=>{handoffDraws++;return .19;}});
assert.equal(handoffDraws,1);
assert.equal(hl.xgDeltaAgainst,.07);
assert.equal(hg.xgDeltaAgainst,-.02);
console.log("OK: runner handoff continuity, acknowledgement, mirrored zones and no double penalty");


// The explicit manager selection is independent of formation and plan.
// Same two runners, different defensive responsibilities, one box gate.
const markingFixture=(system,changes={})=>{
  const base=runnerHandoffFixture("left",2.8,true,2);
  const cue={basis:"authored_scenario",pattern:"central_switch_early_cross",
    targetFlank:"left",scenarioRunnerId:"scenario-far-post-runner",
    secondScenarioRunnerId:"scenario-central-runner",
    followDefenderId:handoffCB.playerId,replacementDefenderId:shiftPivot.playerId,
    followArrivalSeconds:2.7,replacementArrivalSeconds:2.2,
    secondRunnerDeadlineSeconds:2.5,centralZoneCoveredIfHold:true,...changes};
  return applyMatchMarkingSystem({...base,causalDefensiveMarkingSystemVersion:1,
    opponent:{...base.opponent,tacticalBehaviour:{...base.opponent.tacticalBehaviour,markingSystemCue:cue}}},system);
};
const markingRun=(s,draw=.19)=>resolveOpponentSwitchCrossSequence(s,{rng:()=>draw});
const mz=markingRun(markingFixture("zonal"));
const mm=markingRun(markingFixture("man_oriented"));
const mh=markingRun(markingFixture("hybrid"));
assert.equal(mz.evidence.markingSystem.choice,"handoff");
assert.equal(mz.evidence.markingSystem.runnerCovered,false);
assert.equal(mz.evidence.markingSystem.centralCovered,true);
assert.equal(mm.evidence.markingSystem.choice,"follow");
assert.equal(mm.evidence.markingSystem.runnerCovered,true);
assert.equal(mm.evidence.markingSystem.centralCovered,true);
assert.equal(mh.evidence.markingSystem.choice,"follow");
assert.equal(mz.evidence.conditionalBoxProbability,.528);
assert.equal(mm.evidence.conditionalBoxProbability,.428);
assert.equal(mh.evidence.conditionalBoxProbability,.428);
assert.equal(mz.status,"breakthrough");
assert.equal(mm.status,"box_contained");
assert.equal(mh.status,"box_contained");
const exposedMan=markingRun(markingFixture("man_oriented",{replacementArrivalSeconds:2.9}));
assert.equal(exposedMan.evidence.markingSystem.centralCovered,false);
assert.equal(exposedMan.evidence.conditionalBoxProbability,.528);
const exposedBoth=markingRun(markingFixture("man_oriented",{followArrivalSeconds:3.5,replacementArrivalSeconds:2.9}));
assert.equal(exposedBoth.evidence.conditionalBoxProbability,.528);
const hybridHold=markingRun(markingFixture("hybrid",{replacementArrivalSeconds:2.9}));
assert.equal(hybridHold.evidence.markingSystem.choice,"handoff");
assert.equal(hybridHold.status,"breakthrough");
for(const s of [
  markingFixture("unknown"),
  markingFixture("zonal",{secondScenarioRunnerId:"scenario-far-post-runner"}),
  markingFixture("hybrid",{replacementDefenderId:shiftLeft.playerId}),
  markingFixture("man_oriented",{followArrivalSeconds:NaN}),
  markingFixture("zonal",{centralZoneCoveredIfHold:undefined})
]){
  assert.deepEqual(markingRun(s),markingRun({...s,causalDefensiveMarkingSystemVersion:undefined}));
}
// Acknowledged, timely handoff can still expose the central runner.
const continuousMarking=(system,changes={})=>{
  const s=markingFixture(system,{centralZoneCoveredIfHold:false,...changes});
  const shape=s.opponent.tacticalBehaviour;
  return {...s,opponent:{...s.opponent,tacticalBehaviour:{...shape,
    runnerHandoffCue:{...shape.runnerHandoffCue,takeoverSeconds:2.4}}}};
};
const centralGap=markingRun(continuousMarking("zonal"));
const repairedGap=markingRun(continuousMarking("hybrid"));
assert.equal(centralGap.evidence.runnerHandoff.status,"continuous");
assert.equal(centralGap.evidence.markingSystem.runnerCovered,true);
assert.equal(centralGap.evidence.markingSystem.centralCovered,false);
assert.equal(repairedGap.evidence.markingSystem.choice,"follow");
assert.equal(repairedGap.evidence.markingSystem.centralCovered,true);
assert.equal(repairedGap.evidence.conditionalBoxProbability,.428);
assert.equal(centralGap.evidence.conditionalBoxProbability,.528);
assert.equal(repairedGap.status,"box_contained");
assert.equal(centralGap.status,"breakthrough");
const bothSecure=markingRun(continuousMarking("hybrid",{centralZoneCoveredIfHold:true}));
assert.equal(bothSecure.evidence.markingSystem.choice,"handoff");
const noSecure=markingRun(continuousMarking("hybrid",{replacementArrivalSeconds:2.9}));
assert.equal(noSecure.evidence.markingSystem.choice,"handoff");
assert.equal(noSecure.evidence.conditionalBoxProbability,.528);
const lateFollow=markingRun(continuousMarking("hybrid",{followArrivalSeconds:3.5}));
assert.equal(lateFollow.evidence.markingSystem.choice,"handoff");
assert.equal(lateFollow.evidence.conditionalBoxProbability,.528);
const selectedMarking=markingFixture("zonal");
const changedMarking=applyMatchMarkingSystem(selectedMarking,"hybrid");
assert.equal(changedMarking.markingSystem,"hybrid");
assert.equal(selectedMarking.markingSystem,"zonal");
assert.equal(changedMarking.markingSystemChanges.length,2);
assert.deepEqual(changedMarking.tacticSnapshot,selectedMarking.tacticSnapshot);
assert.equal(applyMatchMarkingSystem(changedMarking,"bad"),changedMarking);
assert.equal(applyMatchMarkingSystem(changedMarking,"hybrid"),changedMarking);
const resolvedMarking={...changedMarking,phase:"resolved"};
assert.equal(applyMatchMarkingSystem(resolvedMarking,"zonal"),resolvedMarking);
let markingDraws=0;
resolveOpponentSwitchCrossSequence(changedMarking,{rng:()=>{markingDraws++;return .19;}});
assert.equal(markingDraws,1);
assert.equal(markingRun(changedMarking,.99).evidence.markingSystem,undefined);
const restoredMarking=JSON.parse(JSON.stringify(changedMarking));
assert.deepEqual(markingRun(restoredMarking),markingRun(changedMarking));
console.log("OK: selected zonal/man/hybrid marking, distinct responsibilities, one draw and no double penalty");


// Ordinary profile without scenario coordinates: verified role units and
// actual marking evidence select different responsibility models.
const leagueMarkingXI=glimtLineup.map(p=>p.position==="CB"?
  {...p,matchScore:90,sourcedDefensiveReactionSkills:["marking"]}:
  ["LB","RB"].includes(p.position)?{...p,matchScore:60}:p);
const leagueMarkingFixture=system=>({...godsetFixture,causalDefensiveMarkingSystemVersion:1,
  causalLeagueMarkingSystemVersion:1,markingSystem:system,lineupSnapshot:leagueMarkingXI});
const leagueMarkingRun=(s,draw=.99)=>resolveOpponentSwitchCrossSequence(s,{rng:()=>draw});
const lmZ=leagueMarkingRun(leagueMarkingFixture("zonal"));
const lmM=leagueMarkingRun(leagueMarkingFixture("man_oriented"));
const lmH=leagueMarkingRun(leagueMarkingFixture("hybrid"));
const lmBase=leagueMarkingRun(leagueMarkingFixture(null));
assert.equal(lmZ.evidence.leagueMarkingSystem.choice,"zone_cover");
assert.equal(lmM.evidence.leagueMarkingSystem.choice,"track_box_runs");
assert.equal(lmM.evidence.leagueMarkingSystem.sourceBackedMarkerIds.length,2);
assert.equal(lmM.evidence.leagueMarkingSystem.targetFlank,null);
assert.equal(lmZ.evidence.crossProbability,lmM.evidence.crossProbability);
assert.equal(lmZ.evidence.crossProbability,lmBase.evidence.crossProbability);
assert.notEqual(lmZ.evidence.conditionalBoxProbability,lmM.evidence.conditionalBoxProbability);
assert.ok(lmH.probability<=lmM.probability&&lmH.probability<=lmZ.probability);
const lmRoll=(lmZ.probability+lmM.probability)/2;
assert.notEqual(leagueMarkingRun(leagueMarkingFixture("zonal"),lmRoll).status,
  leagueMarkingRun(leagueMarkingFixture("man_oriented"),lmRoll).status);
assert.equal(leagueMarkingRun(leagueMarkingFixture("zonal"),0).xgDeltaAgainst,.07);
let lmDraws=0;
resolveOpponentSwitchCrossSequence(leagueMarkingFixture("hybrid"),{rng:()=>{lmDraws++;return .99;}});
assert.equal(lmDraws,1);
for(const s of [
  leagueMarkingFixture("unknown"),
  {...leagueMarkingFixture("man_oriented"),lineupSnapshot:leagueMarkingXI.map(p=>({...p,sourcedDefensiveReactionSkills:[]}))},
  {...leagueMarkingFixture("zonal"),lineupSnapshot:leagueMarkingXI.map(p=>p.position==="LB"?{...p,roleId:"overlapping_fullback"}:p)},
  {...shiftFixture(),causalLeagueMarkingSystemVersion:1,markingSystem:"zonal"},
  {...leagueMarkingFixture("zonal"),causalLeagueMarkingSystemVersion:undefined}
]){
  assert.deepEqual(leagueMarkingRun(s),leagueMarkingRun({...s,causalLeagueMarkingSystemVersion:undefined}));
}
console.log("OK: ordinary league marking with known switch-cross pattern, source-backed marking and no scenario cues");

// Fotballboka v2: first action AFTER a controlled press regain. The
// authored cue is a simulated scenario, not evidence about a real club.
const transitionXI=[...lineup,{playerId:"press-extra-cb",position:"CB",
  roleId:"central_defender",matchScore:75,matchFitKnown:true}];
const transitionCue={basis:"authored_scenario",evidence:"supported",route:"front_press",
  period:0,forwardAccess:"open",forwardSupport:"available",retentionAccess:"available",
  supportPlayerId:"press-2",runnerPlayerId:"press-5"};
const transitionFixture=(patch={},changes={})=>session("high_press_343",{
  lineupSnapshot:transitionXI,causalOwnRegainTransitionVersion:1,
  opponent:{...opponent,tacticalBehaviour:{ownRegainTransition:{...transitionCue,...patch}}},
  ...changes
});
let transitionDraws=0,protectionDraws=0;
const transitionForward=resolveOwnPressAgainstOpponent(transitionFixture(),{
  pressureRoll:()=>{transitionDraws++;return 0},protectionRoll:()=>{protectionDraws++;return .99}});
const transitionRetain=resolve(transitionFixture({forwardAccess:"closed"}),0,.99);
const transitionNoSupport=resolve(transitionFixture({forwardSupport:"blocked"}),0,.99);
const transitionLegacy=resolve(transitionFixture({}, {causalOwnRegainTransitionVersion:undefined}),0,.99);
assert.equal(transitionDraws,1);
assert.equal(protectionDraws,0);
assert.equal(transitionForward.status,"regain");
assert.equal(transitionForward.evidence.ownRegainTransition.decision,"counterattack");
assert.equal(transitionForward.xgDeltaFor,transitionLegacy.xgDeltaFor);
assert.equal(transitionForward.xgDeltaAgainst,transitionLegacy.xgDeltaAgainst);
for(const held of [transitionRetain,transitionNoSupport]){
  assert.equal(held.status,"regain");
  assert.equal(held.side,null);
  assert.equal(held.evidence.ownRegainTransition.decision,"retain");
  assert.equal(held.evidence.ownRegainTransition.eventCount,1);
  assert.equal(held.evidence.ownRegainTransition.extraRandomDraws,0);
  assert.equal(held.xgDeltaFor,0);
  assert.equal(held.xgDeltaAgainst,transitionLegacy.xgDeltaAgainst);
  assert.equal(held.probability,transitionLegacy.probability);
  assert.equal(annotateOwnPressChances(brannChances,held),brannChances);
}
for(const s of [
  transitionFixture({forwardAccess:"unknown"}),transitionFixture({forwardSupport:undefined}),
  transitionFixture({retentionAccess:"unknown"}),transitionFixture({basis:"historical_profile"}),
  transitionFixture({period:1}),transitionFixture({route:"midfield_trap"}),
  transitionFixture({runnerPlayerId:"absent"}),transitionFixture({runnerPlayerId:"press-2"}),
  transitionFixture({}, {lineupSnapshot:transitionXI.slice(0,10)}),
  transitionFixture({}, {lineupSnapshot:transitionXI.map(p=>p.playerId==="press-5"?{...p,matchFitKnown:false}:p)}),
  transitionFixture({}, {opponent:{...opponent,tacticalBehaviour:{counterpressAfterLoss:"ball_near_collective",ownRegainTransition:transitionCue}}})
]){
  assert.deepEqual(resolve(s,0,.99),resolve({...s,causalOwnRegainTransitionVersion:undefined},0,.99));
}
assert.equal(resolve(transitionFixture(),.99,.99).evidence.ownRegainTransition,undefined);
// The existing counterpress continuation owns a lost regain: no transition.
const afterCounterpress=patch=>({...brannSession,lineupSnapshot:transitionXI,
  causalOwnRegainTransitionVersion:1,opponent:{...brannOpponent,tacticalBehaviour:{
    ...brannOpponent.tacticalBehaviour,ownRegainTransition:{...transitionCue,
      route:"recovery_press",...patch}}}});
assert.equal(resolve(afterCounterpress({forwardAccess:"closed"}),.3,.99).evidence.ownRegainTransition.decision,"retain");
const lostTransition=resolve(afterCounterpress({}),.6,.99);
assert.equal(lostTransition.status,"regain_lost");
assert.equal(lostTransition.evidence.ownRegainTransition,undefined);
assert.equal(lostTransition.xgDeltaFor,0);
// Real clock integration: same seed, different supported cue, no extra phase.
let transitionSeed;
for(let i=0;i<2500;i++){
  const s=transitionFixture({}, {id:"own-transition-"+i});
  if(resolve(s,highPressPhaseRoll(s,"0:own-pressure"),.99)?.status==="regain"){transitionSeed=s;break;}
}
assert.ok(transitionSeed);
const retainSeed={...transitionSeed,opponent:{...transitionSeed.opponent,tacticalBehaviour:{
  ownRegainTransition:{...transitionCue,forwardAccess:"closed"}}}};
const transitionRandom=Math.random;
try{
  Math.random=()=>.99;
  for(const [initial,decision] of [[transitionSeed,"counterattack"],[retainSeed,"retain"]]){
    const played=advanceMatchClock(initial),period=played.timeline[0];
    assert.equal(period.tacticalPhase.situation,"our_press_vs_opponent_build_up");
    assert.equal(period.tacticalPhase.evidence.ownRegainTransition.decision,decision);
    assert.equal(period.tacticalXg,undefined);
    assert.equal(Math.round((period.expectedGoals.for-period.baselineExpectedGoals.for)*100)/100,period.tacticalPhase.xgDeltaFor);
    assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,period.tacticalPhase.xgDeltaAgainst);
    assert.equal(played.minuteLog.length,period.chances);
    assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(initial))).timeline[0].tacticalPhase,period.tacticalPhase);
  }
  const open=advanceMatchClock(transitionSeed).timeline[0];
  const closed=advanceMatchClock(retainSeed).timeline[0];
  assert.ok(open.expectedGoals.for>closed.expectedGoals.for);
  assert.equal(open.expectedGoals.against,closed.expectedGoals.against);
}finally{Math.random=transitionRandom}
console.log("OK: own controlled regain, forward or retain, unknown fallback, one phase and no extra xG");

// Local counterattack extension: 3v3 and 4v2 describe only explicit
// scenario actors. Opponent slot identifiers are not historical players.
const localAttackers=[
  {playerId:"press-3",task:"carrier",corridor:"central"},
  {playerId:"press-2",task:"support",corridor:"central"},
  {playerId:"press-5",task:"runner",corridor:"left",passLane:"open"}
];
const localDefender=(slotId,targetPlayerId,arrival="initial")=>({
  slotId,assignment:targetPlayerId===null?"depth":"mark",targetPlayerId,arrival
});
const localThree={basis:"authored_scenario",evidence:"supported",pattern:"3v3",
  attackers:localAttackers,defenders:[localDefender("d1","press-3"),
    localDefender("d2",null),localDefender("d3",null)]};
const localFour={...localThree,pattern:"4v2",
  attackers:[...localAttackers,{playerId:"press-6",task:"runner",corridor:"right",passLane:"open"}],
  defenders:[localDefender("d1","press-3"),localDefender("d2","press-5")]};
const localFixture=(local,changes={})=>transitionFixture({localCounter:local},
  {causalLocalCounterOverloadVersion:1,...changes});
const localPhase=(local,changes={})=>resolve(localFixture(local,changes),0,.99);
const localThreeOpen=localPhase(localThree);
assert.equal(localThreeOpen.evidence.ownRegainTransition.localCounter.pattern,"3v3");
assert.equal(localThreeOpen.evidence.ownRegainTransition.localCounter.carrierMarked,true);
assert.equal(localThreeOpen.evidence.ownRegainTransition.runnerPlayerId,"press-5");
assert.equal(localThreeOpen.xgDeltaFor,transitionForward.xgDeltaFor);
const localFourOpen=localPhase(localFour);
assert.equal(localFourOpen.evidence.ownRegainTransition.localCounter.selectedRunnerPlayerId,"press-6");
assert.equal(localFourOpen.evidence.ownRegainTransition.runnerPlayerId,"press-6");
assert.equal(localFourOpen.xgDeltaFor,transitionForward.xgDeltaFor);
const localFourLate={...localFour,defenders:[...localFour.defenders,
  localDefender("returning","press-6","after_next_action")]};
const localFourEarly={...localFour,defenders:[...localFour.defenders,
  localDefender("returning","press-6","before_next_action")]};
const localLatePhase=localPhase(localFourLate),localEarlyPhase=localPhase(localFourEarly);
assert.equal(localLatePhase.evidence.ownRegainTransition.decision,"counterattack");
assert.equal(localLatePhase.evidence.ownRegainTransition.localCounter.defendersBeforeNextAction,2);
assert.equal(localEarlyPhase.evidence.ownRegainTransition.localCounter.defendersBeforeNextAction,3);
assert.equal(localEarlyPhase.evidence.ownRegainTransition.localCounter.initialDefenders,2);
assert.deepEqual(localEarlyPhase.evidence.ownRegainTransition.localCounter.recoveringDefenderSlots,["returning"]);
assert.equal(localEarlyPhase.evidence.ownRegainTransition.decision,"retain");
assert.equal(localEarlyPhase.side,null);
assert.equal(localEarlyPhase.xgDeltaFor,0);
assert.equal(localEarlyPhase.xgDeltaAgainst,localLatePhase.xgDeltaAgainst);
assert.equal(localEarlyPhase.probability,localLatePhase.probability);
assert.equal(localEarlyPhase.evidence.ownRegainTransition.localCounter.eventCount,1);
assert.equal(annotateOwnPressChances(brannChances,localEarlyPhase),brannChances);
const localClosed={...localFour,attackers:localFour.attackers.map(a=>
  a.task==="runner"?{...a,passLane:"closed"}:a)};
assert.equal(localPhase(localClosed).evidence.ownRegainTransition.decision,"retain");
const localSameLane={...localThree,attackers:localThree.attackers.map(a=>
  a.task==="runner"?{...a,corridor:"central"}:a)};
assert.equal(localPhase(localSameLane).evidence.ownRegainTransition.decision,"counterattack",
  "same lane is not automatic evidence of a blocked pass");
const localSeparated={...localFour,attackers:localFour.attackers.map(a=>
  a.playerId==="press-5"?{...a,corridor:"central"}:a),
  defenders:[localDefender("d1","press-3"),localDefender("d2",null)]};
assert.equal(localPhase(localSeparated).evidence.ownRegainTransition.runnerPlayerId,"press-6");
for(const local of [
  {...localFour,evidence:"unknown"},{...localFour,basis:"historical_profile"},
  {...localFour,pattern:"3v3"},{...localFour,defenders:[localDefender("d1",null)]},
  {...localFour,defenders:[...localFour.defenders,localDefender("d2",null,"before_next_action")]},
  {...localFour,defenders:[...localFour.defenders,localDefender("d3","absent","before_next_action")]},
  {...localFour,defenders:[...localFour.defenders,localDefender("d3","press-6","unknown")]},
  {...localFour,defenders:[localDefender("d1","press-2"),localDefender("d2","press-5")]},
  {...localFour,attackers:localFour.attackers.map(a=>a.playerId==="press-6"?{...a,playerId:"absent"}:a)},
  {...localFour,attackers:localFour.attackers.map(a=>a.playerId==="press-6"?{...a,passLane:"unknown"}:a)},
  {...localFour,attackers:localFour.attackers.map(a=>a.playerId==="press-6"?{...a,playerId:"press-5"}:a)}
]){
  const s=localFixture(local);
  assert.deepEqual(resolve(s,0,.99),resolve({...s,causalLocalCounterOverloadVersion:undefined},0,.99));
}
assert.deepEqual(localPhase(localFour,{causalLocalCounterOverloadVersion:undefined}),transitionForward);
assert.equal(resolve(transitionFixture({localCounter:localFour,forwardAccess:"closed"},
  {causalLocalCounterOverloadVersion:1}),0,.99).evidence.ownRegainTransition.localCounter,undefined);
assert.equal(resolve(localFixture(localFour),.99,.99).evidence.ownRegainTransition,undefined);
let localDrawCount=0;
const localOnce=resolveOwnPressAgainstOpponent(localFixture(localFourEarly),{
  pressureRoll:()=>{localDrawCount++;return 0},
  protectionRoll:()=>{throw Error("must not draw again after regain")}
});
assert.equal(localDrawCount,1);
assert.equal(localOnce.xgDeltaFor,0);
const localClockFixture=local=>({...transitionSeed,causalLocalCounterOverloadVersion:1,
  opponent:{...transitionSeed.opponent,tacticalBehaviour:{ownRegainTransition:{
    ...transitionCue,localCounter:local}}}});
const localOriginalRandom=Math.random;
try{
  Math.random=()=>.99;
  const open=advanceMatchClock(localClockFixture(localFourLate));
  const shut=advanceMatchClock(localClockFixture(localFourEarly));
  for(const [played,decision] of [[open,"counterattack"],[shut,"retain"]]){
    const period=played.timeline[0];
    assert.equal(period.tacticalPhase.situation,"our_press_vs_opponent_build_up");
    assert.equal(period.tacticalPhase.evidence.ownRegainTransition.localCounter.decision,decision);
    assert.equal(period.tacticalXg,undefined);
    assert.equal(Math.round((period.expectedGoals.for-period.baselineExpectedGoals.for)*100)/100,period.tacticalPhase.xgDeltaFor);
    assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,period.tacticalPhase.xgDeltaAgainst);
    assert.equal(played.minuteLog.length,period.chances);
  }
  assert.ok(open.timeline[0].expectedGoals.for>shut.timeline[0].expectedGoals.for);
  assert.equal(open.timeline[0].expectedGoals.against,shut.timeline[0].expectedGoals.against);
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(localClockFixture(localFourEarly))))
    .timeline[0].tacticalPhase,shut.timeline[0].tacticalPhase);
}finally{Math.random=localOriginalRandom}
console.log("OK: local 3v3/4v2, timed recovery, distinct roles, safe fallback and one terminal effect");

// Corner scenarios: explicit responsibilities affect existing gates only.
const cornerZone=(playerId,zone)=>({playerId,task:"zone",zone,targetSlot:null});
const cornerRunner=(playerId,targetSlot)=>({playerId,task:"runner",zone:null,targetSlot});
const cornerXI=glimtLineup.map(p=>p.position==="CB"?{...p,sourcedDefensiveReactionSkills:["marking"]}:p);
const cornerCue={basis:"authored_scenario",evidence:"supported",period:0,eventId:"opp_set_piece_threat",
  restart:"corner",variant:"near_post",deliveryResult:"reached_box",targetZone:"near",targetSlot:"attacker-a",
  markingSystem:"zonal",assignments:[cornerZone("glimt-test-1","near"),cornerZone("glimt-test-2","central")],
  keeperPlayerId:"glimt-test-0",keeperAccess:"available",reboundPlayerId:"glimt-test-3",reboundCover:"ready"};
const cornerFixture=(patch={},changes={})=>({...lskDeadFixture,lineupSnapshot:cornerXI,
  causalCornerDefenceVersion:1,markingSystem:patch.markingSystem||"zonal",
  opponent:{...lskDeadFixture.opponent,tacticalBehaviour:{...lskDeadFixture.opponent.tacticalBehaviour,
    cornerDefence:{...cornerCue,...patch}}},...changes});
const cornerRun=(patch={},draw=.1,changes={})=>resolveOpponentSetPiece(cornerFixture(patch,changes),{rng:()=>draw});
const cornerCovered=cornerRun(),cornerGap=cornerRun({assignments:[
  cornerZone("glimt-test-1","far"),cornerZone("glimt-test-2","central")]});
assert.equal(cornerCovered.evidence.cornerDefence.targetCovered,true);
assert.equal(cornerGap.evidence.cornerDefence.targetCovered,false);
assert.ok(cornerGap.evidence.firstContactProbability>cornerCovered.evidence.firstContactProbability);
assert.equal(cornerGap.evidence.conditionalRecoveryProbability,cornerCovered.evidence.conditionalRecoveryProbability);
const cornerKeeperGap=cornerRun({keeperAccess:"unavailable"});
assert.ok(cornerKeeperGap.evidence.firstContactProbability>cornerCovered.evidence.firstContactProbability);
const cornerReturnGap=cornerRun({reboundCover:"exposed"});
assert.equal(cornerReturnGap.evidence.firstContactProbability,cornerCovered.evidence.firstContactProbability);
assert.ok(cornerReturnGap.evidence.conditionalRecoveryProbability>cornerCovered.evidence.conditionalRecoveryProbability);
const cornerMan={markingSystem:"man_oriented",assignments:[cornerRunner("glimt-test-1","attacker-a"),cornerRunner("glimt-test-2","attacker-b")]};
const cornerHybrid={markingSystem:"hybrid",assignments:[cornerRunner("glimt-test-1","attacker-a"),cornerZone("glimt-test-2","central")]};
assert.equal(cornerRun(cornerMan).evidence.cornerDefence.targetCovered,true);
assert.equal(cornerRun(cornerHybrid).evidence.cornerDefence.system,"hybrid");
assert.equal(cornerRun({variant:"far_post",targetZone:"far"}).evidence.cornerDefence.targetCovered,false);
const cornerShort={variant:"short",deliveryResult:"blocked_before_delivery"};
let cornerDraws=0;
const cornerStopped=resolveOpponentSetPiece(cornerFixture(cornerShort),{rng:()=>{cornerDraws++;return 0}});
assert.equal(cornerDraws,1);
assert.equal(cornerStopped.status,"contained");
assert.equal(cornerStopped.side,null);
assert.equal(cornerStopped.probability,0);
assert.equal(cornerStopped.steps.length,2);
assert.equal(cornerStopped.xgDeltaAgainst,-.03);
assert.equal(annotateOpponentSetPieceChances(lskChances,cornerStopped),lskChances);
for(const [patch,changes] of [
  [{evidence:"unknown"},{}],[{period:1},{}],[{restart:"free_kick"},{}],
  [{variant:"far_post"},{}],[{keeperPlayerId:"unknown"},{}],[{reboundPlayerId:"glimt-test-6"},{}],
  [{assignments:[cornerZone("glimt-test-1","near"),cornerZone("glimt-test-1","far")]},{}],
  [cornerMan,{lineupSnapshot:glimtLineup}],
  [cornerMan,{lineupSnapshot:cornerXI.map(p=>({...p,sourcedDefensiveReactionSkills:"marking"}))}],
  [cornerMan,{markingSystem:"zonal"}],[{}, {events:[{id:"opp_set_piece_second_ball"}]}],
  [{deliveryResult:"blocked_before_delivery"},{}]
]){
  const s=cornerFixture(patch,changes);
  assert.deepEqual(resolveOpponentSetPiece(s,{rng:()=>.6}),
    resolveOpponentSetPiece({...s,causalCornerDefenceVersion:undefined},{rng:()=>.6}));
}
assert.equal(cornerRun({},.1,{causalCornerDefenceVersion:undefined}).evidence.cornerDefence,undefined);
const cornerRandom=Math.random;
try{
  Math.random=()=>.99;
  for(const patch of [{},cornerShort,{reboundCover:"exposed"},cornerMan]){
    const initial=cornerFixture(patch),played=advanceMatchClock(initial),period=played.timeline[0];
    assert.equal(period.tacticalPhase.situation,"opponent_set_piece");
    assert.ok(period.tacticalPhase.evidence.cornerDefence);
    assert.equal(period.tacticalXg,undefined);
    assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,period.tacticalPhase.xgDeltaAgainst);
    assert.equal(played.minuteLog.length,period.chances);
    assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(initial))).timeline[0].tacticalPhase,period.tacticalPhase);
    assert.notEqual(advanceMatchClock(played).timeline[1].tacticalPhase?.situation,"opponent_set_piece");
  }
}finally{Math.random=cornerRandom}
console.log("OK: corner delivery, marking, keeper, rebound, short corner and one phase");

// Own corners get a separate existing event slot and one terminal outcome.
const ownCornerCue={basis:"authored_scenario",evidence:"supported",restart:"corner",period:0,
  variant:"near_post",targetZone:"near",runPattern:"direct",deliveryAccess:"open",targetAccess:"open",
  reboundAccess:"open",counterOutlet:"open",restDefence:"exposed",takerPlayerId:"glimt-test-8",
  targetPlayerId:"glimt-test-6",linkPlayerId:null,reboundPlayerId:"glimt-test-4",
  safetyPlayerIds:["glimt-test-1","glimt-test-3"]};
const ownCornerOpp={...lskDeadFixture.opponent,id:"physical_set_piece_opponent",baseStyleId:"physical_set_piece_opponent"};
const ownCornerEvents=patch=>generateMatchdayEvents({
  opponent:ownCornerOpp,tacticalProfile:lskDeadFixture.teamFitSnapshot.tacticalProfile,
  ownCornerScenario:{...ownCornerCue,...patch}});
const ownCornerBaseEvents=generateMatchdayEvents({opponent:ownCornerOpp,
  tacticalProfile:lskDeadFixture.teamFitSnapshot.tacticalProfile});
const ownCornerScheduled=ownCornerEvents({});
assert.equal(ownCornerScheduled.length,ownCornerBaseEvents.length);
assert.equal(ownCornerScheduled[0].id,"own_corner_scenario");
assert.deepEqual(ownCornerScheduled.slice(1),ownCornerBaseEvents.slice(1));
assert.equal(ownCornerEvents({period:2})[2].id,"own_corner_scenario");
assert.deepEqual(ownCornerEvents({period:1}),ownCornerBaseEvents);
assert.deepEqual(ownCornerEvents({targetAccess:"unknown"}),ownCornerBaseEvents);
assert.ok(validOwnCornerScenario(ownCornerCue,glimtLineup));
assert.ok(!validOwnCornerScenario({...ownCornerCue,safetyPlayerIds:["glimt-test-1","glimt-test-6"]},glimtLineup));
const ownCornerFixture=(patch={},changes={})=>({...lskDeadFixture,opponent:ownCornerOpp,
  causalOwnCornerVersion:1,lineupSnapshot:glimtLineup,events:ownCornerEvents(patch),...changes});
const ownCornerRun=(patch={},draw=0,changes={})=>resolveOwnCorner(ownCornerFixture(patch,changes),{rng:()=>draw});
const ownCornerFirst=ownCornerRun();
assert.equal(ownCornerFirst.status,"first_contact_threat");
assert.equal(ownCornerFirst.xgDeltaFor,.08);
const ownCornerWeights=ownCornerFirst.evidence;
const ownCornerRebound=ownCornerRun({},ownCornerWeights.firstContactWeight+ownCornerWeights.secondBallWeight/2);
assert.equal(ownCornerRebound.status,"second_ball_threat");
assert.equal(ownCornerRebound.xgDeltaFor,.04);
const ownCornerCounterRoll=ownCornerWeights.firstContactWeight+ownCornerWeights.secondBallWeight+ownCornerWeights.counterWeight/2;
const ownCornerCounter=ownCornerRun({},ownCornerCounterRoll);
assert.equal(ownCornerCounter.status,"counterattack_against");
assert.equal(ownCornerCounter.xgDeltaFor,0);
assert.equal(ownCornerCounter.xgDeltaAgainst,.08);
assert.equal(ownCornerRun({restDefence:"ready"},ownCornerCounterRoll).status,"contained");
assert.equal(ownCornerRun({deliveryAccess:"blocked",restDefence:"ready"},0).status,"contained");
assert.equal(ownCornerRun({deliveryAccess:"blocked"},0).evidence.secondBallWeight,0);
assert.equal(ownCornerRun({targetAccess:"closed"},0).status,"second_ball_threat");
for(const patch of [{variant:"far_post",targetZone:"far"},{variant:"flick_on",linkPlayerId:"glimt-test-5"},
  {variant:"short",linkPlayerId:"glimt-test-7",runPattern:"crossing"}]){
  assert.equal(ownCornerRun(patch).route,patch.variant);
}
assert.equal(ownCornerRun({variant:"short"}),null);
assert.equal(ownCornerRun({},0,{causalOwnCornerVersion:undefined}),null);
assert.equal(ownCornerRun({},0,{lineupSnapshot:undefined}),null);
assert.equal(ownCornerRun({},0,{events:[{id:"opp_set_piece_threat",cornerScenario:ownCornerCue}]}),null);
assert.equal(ownCornerRun({},0,{lineupSnapshot:glimtLineup.map(p=>p.playerId==="glimt-test-6"?{...p,matchFitKnown:false}:p)}),null);
let ownCornerDraws=0;
resolveOwnCorner(ownCornerFixture(),{rng:()=>{ownCornerDraws++;return 0}});
assert.equal(ownCornerDraws,1);
const ownCornerAck=resolveCornerPlanAcknowledgement({event:ownCornerScheduled[0],option:ownCornerScheduled[0].options[0]});
assert.ok(Object.values(ownCornerAck.effects).every(x=>x===0));
assert.equal(ownCornerAck.tacticalPossession,null);
assert.equal(annotateOwnCornerChances([{side:"for"},{side:"for"},{side:"against"}],ownCornerFirst).filter(x=>x.tacticalMoment).length,1);
assert.equal(annotateOwnCornerChances([{side:"for"}],ownCornerCounter)[0].tacticalMoment,undefined);
const ownCornerRandom=Math.random;
try{
  Math.random=()=>.99;
  for(const patch of [{},{variant:"short",linkPlayerId:"glimt-test-7"},{deliveryAccess:"blocked",restDefence:"ready"}]){
    const initial=ownCornerFixture(patch),played=advanceMatchClock(initial),period=played.timeline[0];
    assert.equal(period.tacticalPhase.situation,"own_corner");
    assert.equal(period.tacticalXg,undefined);
    assert.equal(Math.round((period.expectedGoals.for-period.baselineExpectedGoals.for)*100)/100,period.tacticalPhase.xgDeltaFor);
    assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,period.tacticalPhase.xgDeltaAgainst);
    assert.equal(played.minuteLog.length,period.chances);
    assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(initial))).timeline[0].tacticalPhase,period.tacticalPhase);
    assert.notEqual(advanceMatchClock(played).timeline[1].tacticalPhase?.situation,"own_corner");
  }
}finally{Math.random=ownCornerRandom}
console.log("OK: own corner variants, explicit event slot, one terminal price, neutral acknowledgement and clock");

// Deterministic restart rules: no phantom goal or second tactical contribution.
const restartBase={lawVersion:"2026/27",basis:"authored_scenario",evidence:"supported",
  side:"for",period:0,kind:"indirect_free_kick",case:"goal_entry",ballInPlay:true,
  otherOffenceExcluded:true,goalEnd:"opponent",distinctTouchers:1,indirectSignalGiven:true};
const restartRule=patch=>resolveRestartRule({...restartBase,...patch});
assert.equal(restartRule({}).nextKind,"goal_kick");
assert.equal(restartRule({indirectSignalGiven:false}).status,"retake");
assert.equal(restartRule({distinctTouchers:2}).status,"goal_permitted");
for(const kind of ["direct_free_kick","kick_off","goal_kick"])
  assert.equal(restartRule({kind}).status,"goal_permitted");
for(const kind of ["throw_in","dropped_ball"])
  assert.equal(restartRule({kind}).nextKind,"goal_kick");
assert.equal(restartRule({kind:"dropped_ball",distinctTouchers:2}).status,"goal_permitted");
assert.equal(restartRule({kind:"direct_free_kick",goalEnd:"own"}).nextKind,"corner");
const restartCountdown={case:"countdown_expired",refereeCountdownStarted:true,ballInPlay:false,countdownExpired:true};
assert.equal(restartRule({...restartCountdown,kind:"throw_in"}).nextKind,"throw_in");
assert.equal(restartRule({...restartCountdown,kind:"goal_kick"}).nextKind,"corner");
assert.equal(restartRule({...restartCountdown,kind:"goal_kick",refereeCountdownStarted:false}),null);
assert.equal(restartRule({...restartCountdown,kind:"goal_kick",ballInPlay:true}),null);
assert.equal(restartRule({case:"second_touch",otherPlayerTouched:false,handballOffence:false,advantageApplied:false}).nextKind,"indirect_free_kick");
assert.equal(restartRule({case:"second_touch",kind:"dropped_ball",otherPlayerTouched:false,handballOffence:false,advantageApplied:false}),null);
assert.equal(restartRule({case:"wall_encroachment",wallPlayers:3,attackerWithinOneMetreBeforeInPlay:true,advantageApplied:false}).nextKind,"indirect_free_kick");
assert.equal(restartRule({case:"throw_not_entered",kind:"throw_in",ballInPlay:false}).status,"retake");
assert.equal(restartRule({case:"incorrect_throw",kind:"throw_in",advantageApplied:false}).nextSide,"against");
assert.equal(restartRule({case:"drop_touched_before_ground",kind:"dropped_ball",ballInPlay:false}).status,"retake");
assert.equal(restartRule({case:"drop_out_untouched",kind:"dropped_ball",distinctTouchers:0}).status,"retake");
assert.equal(restartRule({lawVersion:"unknown"}),null);
assert.equal(validRestartScenario({...restartBase,kind:"direct_free_kick"}),false);
const restartSchedule=(patch={},corner=null)=>generateMatchdayEvents({opponent:ownCornerOpp,
  tacticalProfile:lskDeadFixture.teamFitSnapshot.tacticalProfile,ownCornerScenario:corner,
  restartScenario:{...restartBase,...patch}});
const restartScheduled=restartSchedule();
assert.equal(restartScheduled.length,ownCornerBaseEvents.length);
assert.equal(restartScheduled[0].id,"restart_rule_scenario");
assert.deepEqual(restartScheduled.slice(1),ownCornerBaseEvents.slice(1));
assert.equal(restartSchedule({period:2})[2].id,"restart_rule_scenario");
assert.deepEqual(restartSchedule({period:1}),ownCornerBaseEvents);
assert.deepEqual(restartSchedule({kind:"direct_free_kick"}),ownCornerBaseEvents);
assert.equal(restartSchedule({},ownCornerCue)[0].id,"own_corner_scenario");
const restartAck=resolveCornerPlanAcknowledgement({event:restartScheduled[0],option:restartScheduled[0].options[0]});
assert.ok(Object.values(restartAck.effects).every(x=>x===0));
assert.equal(restartAck.tacticalPossession,null);
const restartFixture=patch=>({...lskDeadFixture,causalRestartRulesVersion:1,opponent:ownCornerOpp,
  lineupSnapshot:glimtLineup,events:restartSchedule(patch)});
const restartPhase=resolveRestartPhase(restartFixture({}));
assert.equal(restartPhase.evidence.rule.nextKind,"goal_kick");
assert.equal(restartPhase.evidence.randomDraws,0);
assert.equal(restartPhase.evidence.nextRestartExecuted,false);
assert.equal(resolveRestartPhase({...restartFixture({}),causalRestartRulesVersion:undefined}),null);
const restartRandom=Math.random;
try{
  Math.random=()=>.99;
  for(const [patch,status] of [[{},"award_restart"],[{indirectSignalGiven:false},"retake"],
    [{case:"legal_play_on",procedureConfirmed:true},"play_on"]]){
    const initial=restartFixture(patch),played=advanceMatchClock(initial),period=played.timeline[0];
    assert.equal(period.tacticalPhase.situation,"restart_rule");
    assert.equal(period.tacticalPhase.status,status);
    assert.equal(period.tacticalPhase.xgDeltaFor,0);
    assert.equal(period.tacticalPhase.xgDeltaAgainst,0);
    assert.equal(period.tacticalXg,undefined);
    assert.equal(played.minuteLog.length,period.chances);
    assert.ok(!played.minuteLog.some(c=>c.tacticalMoment?.kind==="restart_rule"));
    assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(initial))).timeline[0].tacticalPhase,period.tacticalPhase);
    assert.notEqual(advanceMatchClock(played).timeline[1].tacticalPhase?.situation,"restart_rule");
  }
}finally{Math.random=restartRandom}
console.log("OK: IFAB 2026/27 selected restart decisions, neutral clock integration and old saves");

// Legal own free kicks use one existing event slot and one terminal effect.
const freeKickCue={basis:"authored_scenario",evidence:"supported",period:0,kind:"direct_free_kick",
  variant:"direct_shot",location:"central",distanceBand:"medium",wallAccess:"open",keeperReadiness:"set",
  deliveryAccess:"open",targetAccess:"open",restDefence:"exposed",counterOutlet:"open",
  takerPlayerId:"glimt-test-8",targetPlayerId:null,linkPlayerId:null,
  safetyPlayerIds:["glimt-test-1","glimt-test-3"],
  rule:{lawVersion:"2026/27",basis:"authored_scenario",evidence:"supported",kind:"direct_free_kick",
    side:"for",case:"legal_play_on",ballInPlay:true,procedureConfirmed:true,otherOffenceExcluded:true}};
const freeKickSchedule=(patch={},extra={})=>generateMatchdayEvents({opponent:ownCornerOpp,
  tacticalProfile:lskDeadFixture.teamFitSnapshot.tacticalProfile,ownFreeKickScenario:{...freeKickCue,...patch},...extra});
const freeKickEvents=freeKickSchedule();
assert.equal(freeKickEvents.length,ownCornerBaseEvents.length);
assert.equal(freeKickEvents[0].id,"own_free_kick_scenario");
assert.deepEqual(freeKickEvents.slice(1),ownCornerBaseEvents.slice(1));
assert.equal(freeKickSchedule({period:2})[2].id,"own_free_kick_scenario");
assert.deepEqual(freeKickSchedule({period:1}),ownCornerBaseEvents);
assert.equal(freeKickSchedule({},{ownCornerScenario:ownCornerCue})[0].id,"own_corner_scenario");
assert.equal(freeKickSchedule({},{restartScenario:restartBase})[0].id,"restart_rule_scenario");
assert.ok(validOwnFreeKickScenario(freeKickCue,glimtLineup));
const freeKickFixture=(patch={},extra={})=>({...lskDeadFixture,opponent:ownCornerOpp,
  causalOwnFreeKickVersion:1,lineupSnapshot:glimtLineup,events:freeKickSchedule(patch),...extra});
const freeKickRun=(patch={},draw=0,extra={})=>resolveOwnFreeKick(freeKickFixture(patch,extra),{rng:()=>draw});
const freeKickDirect=freeKickRun();
assert.equal(freeKickDirect.status,"direct_shot_window");
assert.equal(freeKickDirect.xgDeltaFor,.06);
assert.ok(freeKickRun({wallAccess:"partially_blocked"}).probability<freeKickDirect.probability);
assert.ok(freeKickRun({keeperReadiness:"moving"}).probability>freeKickDirect.probability);
assert.ok(freeKickRun({keeperReadiness:"screened"}).probability>freeKickDirect.probability);
assert.ok(freeKickRun({distanceBand:"long"}).probability<freeKickDirect.probability);
assert.ok(freeKickRun({location:"wide"}).probability<freeKickDirect.probability);
assert.equal(freeKickRun({wallAccess:"blocked",restDefence:"ready"}).status,"contained");
const freeKickCross={variant:"cross",wallAccess:null,keeperReadiness:null,distanceBand:null,targetPlayerId:"glimt-test-6"};
const freeKickIndirect={kind:"indirect_free_kick",rule:{...freeKickCue.rule,kind:"indirect_free_kick"}};
assert.equal(freeKickRun(freeKickCross).status,"receiving_window");
assert.equal(freeKickRun({...freeKickCross,...freeKickIndirect}).xgDeltaFor,.08);
assert.equal(freeKickRun({...freeKickCross,...freeKickIndirect,variant:"short",linkPlayerId:"glimt-test-5"}).status,"receiving_window");
assert.equal(freeKickRun(freeKickIndirect),null);
assert.equal(freeKickRun({...freeKickCross,variant:"short"}),null);
assert.equal(freeKickRun({rule:{...freeKickCue.rule,case:"retake",refereeRetakeConfirmed:true}}),null);
assert.equal(freeKickRun({rule:{...freeKickCue.rule,otherOffenceExcluded:false}}),null);
assert.equal(freeKickRun({deliveryAccess:"closed"}).status,"counterattack_against");
assert.equal(freeKickRun({deliveryAccess:"closed"}).xgDeltaFor,0);
assert.equal(freeKickRun({deliveryAccess:"closed"}).xgDeltaAgainst,.08);
assert.equal(freeKickRun({deliveryAccess:"closed",restDefence:"ready"}).status,"contained");
assert.equal(freeKickRun({},0,{causalOwnFreeKickVersion:undefined}),null);
assert.equal(freeKickRun({},0,{lineupSnapshot:undefined}),null);
assert.equal(freeKickRun({},0,{lineupSnapshot:glimtLineup.map(p=>p.playerId==="glimt-test-8"?{...p,matchFitKnown:false}:p)}),null);
let freeKickDraws=0;
resolveOwnFreeKick(freeKickFixture(),{rng:()=>{freeKickDraws++;return 0}});
assert.equal(freeKickDraws,1);
const freeKickAck=resolveCornerPlanAcknowledgement({event:freeKickEvents[0],option:freeKickEvents[0].options[0]});
assert.ok(Object.values(freeKickAck.effects).every(x=>x===0));
assert.equal(freeKickAck.tacticalPossession,null);
assert.equal(annotateOwnFreeKickChances([{side:"for"},{side:"for"}],freeKickDirect).filter(x=>x.tacticalMoment).length,1);
const freeKickRandom=Math.random;
try{
  Math.random=()=>.99;
  for(const patch of [{},freeKickCross,{...freeKickCross,...freeKickIndirect,variant:"short",linkPlayerId:"glimt-test-5"},
    {wallAccess:"blocked",restDefence:"ready"}]){
    const initial=freeKickFixture(patch),played=advanceMatchClock(initial),period=played.timeline[0];
    assert.equal(period.tacticalPhase.situation,"own_free_kick");
    assert.equal(period.tacticalXg,undefined);
    assert.equal(Math.round((period.expectedGoals.for-period.baselineExpectedGoals.for)*100)/100,period.tacticalPhase.xgDeltaFor);
    assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,period.tacticalPhase.xgDeltaAgainst);
    assert.equal(played.minuteLog.length,period.chances);
    assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(initial))).timeline[0].tacticalPhase,period.tacticalPhase);
    assert.notEqual(advanceMatchClock(played).timeline[1].tacticalPhase?.situation,"own_free_kick");
  }
}finally{Math.random=freeKickRandom}
console.log("OK: own legal free-kick variants, separate wall/keeper gates, zero acknowledgement and one terminal effect");

// Penalty is a distinct shot, not another conversion of the same xG.
const penaltyCue={lawVersion:"2026/27",basis:"authored_scenario",evidence:"supported",
  context:"in_match",side:"for",period:0,actorPlayerId:"glimt-test-6",case:"legal_shot",
  otherOffencesExcluded:true,refereeSignal:true,penaltyAwarded:true,procedureConfirmed:true};
const penaltyRule=patch=>resolvePenaltyRule({...penaltyCue,...patch});
const penaltyAccidental={case:"accidental_double_touch",advantageApplied:false};
assert.equal(penaltyRule({...penaltyAccidental,kickResult:"entered"}).status,"retake");
assert.equal(penaltyRule({...penaltyAccidental,kickResult:"saved"}).nextKind,"indirect_free_kick");
assert.equal(penaltyRule({case:"backwards"}).nextKind,"indirect_free_kick");
assert.equal(penaltyRule({case:"illegal_feint",runUpCompleted:true}).discipline,"kicker_caution");
assert.equal(penaltyRule({case:"wrong_kicker"}).discipline,"actual_kicker_caution");
assert.equal(penaltyRule({case:"deliberate_second_touch",otherPlayerTouched:false,handballOffence:false,advantageApplied:false}).status,"award_restart");
assert.equal(penaltyRule({case:"attacking_encroachment",encroachmentPenalised:true,kickResult:"entered"}).status,"retake");
assert.equal(penaltyRule({case:"defending_encroachment",encroachmentPenalised:true,kickResult:"entered"}).status,"goal_permitted");
const penaltyKeeper={case:"keeper_offence",priorKeeperRetakeOffences:0};
assert.equal(penaltyRule({...penaltyKeeper,kickResult:"saved"}).discipline,"keeper_warning");
assert.equal(penaltyRule({...penaltyKeeper,kickResult:"saved",priorKeeperRetakeOffences:1}).discipline,"keeper_caution");
assert.equal(penaltyRule({...penaltyKeeper,kickResult:"missed",clearImpactOnKicker:false}).status,"no_retake");
assert.equal(penaltyRule({...penaltyKeeper,kickResult:"missed",clearImpactOnKicker:true}).status,"retake");
assert.equal(penaltyRule({context:"shootout"}),null);
assert.equal(penaltyRule({otherOffencesExcluded:false}),null);
const penaltySchedule=(patch={},extra={})=>generateMatchdayEvents({opponent:ownCornerOpp,
  tacticalProfile:lskDeadFixture.teamFitSnapshot.tacticalProfile,penaltyScenario:{...penaltyCue,...patch},...extra});
const penaltyEvents=penaltySchedule();
assert.equal(penaltyEvents.length,ownCornerBaseEvents.length);
assert.equal(penaltyEvents[0].id,"penalty_scenario");
assert.deepEqual(penaltyEvents.slice(1),ownCornerBaseEvents.slice(1));
assert.equal(penaltySchedule({period:2})[2].id,"penalty_scenario");
assert.equal(penaltySchedule({},{ownFreeKickScenario:freeKickCue})[0].id,"own_free_kick_scenario");
assert.deepEqual(penaltySchedule({period:1}),ownCornerBaseEvents);
assert.deepEqual(penaltySchedule({...penaltyKeeper,kickResult:"entered"}),ownCornerBaseEvents);
const penaltyFixture=(patch={},extra={})=>({...lskDeadFixture,opponent:ownCornerOpp,
  causalPenaltyVersion:1,lineupSnapshot:glimtLineup,events:penaltySchedule(patch),...extra});
const penaltyRun=(patch={},draw=0,extra={})=>resolvePenaltyPhase(penaltyFixture(patch,extra),{rng:()=>draw});
assert.equal(penaltyRun().status,"goal");
assert.equal(penaltyRun({},.8).status,"saved");
assert.equal(penaltyRun({},.99).status,"missed");
assert.equal(penaltyRun({side:"against",actorPlayerId:"glimt-test-0"}).xgDeltaAgainst,.75);
assert.equal(penaltyRun({side:"against"}),null);
assert.equal(penaltyRun({},0,{causalPenaltyVersion:undefined}),null);
const penaltyRetake={...penaltyAccidental,kickResult:"entered"};
let penaltyDraws=0;
const penaltyInvalid=resolvePenaltyPhase(penaltyFixture(penaltyRetake),{rng:()=>{penaltyDraws++;return 0}});
assert.equal(penaltyDraws,0);
assert.equal(penaltyInvalid.xgDeltaFor,0);
assert.equal(createPenaltyChance(penaltyInvalid,{from:1,to:22}),null);
const penaltyAck=resolveCornerPlanAcknowledgement({event:penaltyEvents[0],option:penaltyEvents[0].options[0]});
assert.ok(Object.values(penaltyAck.effects).every(x=>x===0));
const penaltyRandom=Math.random;
try{
  Math.random=()=>.999999;
  // Select an explicit deterministic goal seed without assuming an RNG outcome.
  let goalSeed=null;
  for(let i=0;i<100;i++){
    const s=penaltyFixture({}, {id:"penalty-seed-"+i});
    if(resolvePenaltyPhase(s,{rng:()=>highPressPhaseRoll(s,"0:penalty")})?.status==="goal"){goalSeed=s;break;}
  }
  assert.ok(goalSeed);
  for(const initial of [goalSeed,penaltyFixture({side:"against",actorPlayerId:"glimt-test-0"}),penaltyFixture(penaltyRetake)]){
    const played=advanceMatchClock(initial),period=played.timeline[0],phase=period.tacticalPhase;
    assert.equal(phase.situation,"penalty_kick");
    assert.equal(period.tacticalXg,undefined);
    assert.equal(Math.round((period.expectedGoals.for-period.baselineExpectedGoals.for)*100)/100,phase.xgDeltaFor);
    assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,phase.xgDeltaAgainst);
    const shots=played.minuteLog.filter(c=>c.penaltyShot);
    assert.equal(shots.length,phase.evidence.penaltyShot?1:0);
    assert.equal(played.minuteLog.length,period.chances);
    if(initial===goalSeed){
      assert.equal(shots[0].type,"goal");
      assert.equal(played.score.for,1);
      assert.equal(played.goalCredits.length,1);
      assert.equal(played.goalCredits[0].scorer.playerId,"glimt-test-6");
      assert.equal(played.goalCredits[0].assist,null);
    }
    assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(initial))).timeline[0].tacticalPhase,phase);
    assert.notEqual(advanceMatchClock(played).timeline[1].tacticalPhase?.situation,"penalty_kick");
  }
}finally{Math.random=penaltyRandom}
console.log("OK: penalty law, single shot, xG conservation, explicit scorer and no assist");

// Finishing duel: choose first, then create exactly one shot if appropriate.
const duelCue={basis:"authored_scenario",evidence:"supported",period:0,side:"for",
  openPlay:true,ballControl:"controlled",angle:"central",distance:"near",defenderPressure:"none",
  keeperState:"set",shotAccess:"open",lobAccess:"closed",roundAccess:"closed",passAccess:"closed",
  retentionAccess:"open",actorPlayerId:"glimt-test-6",supportPlayerId:null,defenderPlayerId:null};
const duelSchedule=(patch={},extra={})=>generateMatchdayEvents({opponent:ownCornerOpp,
  tacticalProfile:lskDeadFixture.teamFitSnapshot.tacticalProfile,finishingScenario:{...duelCue,...patch},...extra});
const duelEvents=duelSchedule();
assert.equal(duelEvents.length,ownCornerBaseEvents.length);
assert.equal(duelEvents[0].id,"finishing_duel_scenario");
assert.deepEqual(duelEvents.slice(1),ownCornerBaseEvents.slice(1));
assert.equal(duelSchedule({period:2})[2].id,"finishing_duel_scenario");
assert.deepEqual(duelSchedule({period:1}),ownCornerBaseEvents);
assert.equal(duelSchedule({},{penaltyScenario:penaltyCue})[0].id,"penalty_scenario");
assert.ok(validFinishingDuel(duelCue,glimtLineup));
const openPlayDuelFixture=(patch={},extra={})=>({...lskDeadFixture,opponent:ownCornerOpp,
  causalFinishingDuelVersion:1,lineupSnapshot:glimtLineup,events:duelSchedule(patch),...extra});
const duelRun=(patch={},draw=0,extra={})=>resolveFinishingDuel(openPlayDuelFixture(patch,extra),{rng:()=>draw});
const duelEarly=duelRun();
assert.equal(duelEarly.route,"early_shot");
assert.equal(duelEarly.status,"goal");
assert.equal(duelRun({},.5).status,"saved");
assert.equal(duelRun({},.99).status,"missed");
assert.equal(duelRun({keeperState:"closing",lobAccess:"open"}).route,"lob");
assert.equal(duelRun({keeperState:"committed",roundAccess:"open"}).route,"round_keeper");
assert.ok(duelRun({defenderPressure:"closing"}).probability<duelEarly.probability);
assert.ok(duelRun({angle:"angled"}).probability<duelEarly.probability);
assert.ok(duelRun({distance:"medium"}).probability<duelEarly.probability);
assert.ok(duelRun({keeperState:"closing"}).probability>duelEarly.probability);
const duelSquare={defenderPressure:"blocking",passAccess:"open",supportPlayerId:"glimt-test-7"};
assert.equal(duelRun(duelSquare).route,"square_pass");
assert.equal(duelRun(duelSquare).xgDeltaFor,0);
assert.equal(duelRun({defenderPressure:"blocking"}).route,"retain");
assert.equal(duelRun({defenderPressure:"blocking",retentionAccess:"closed"}).route,"no_window");
assert.equal(duelRun({ballControl:"loose"}).route,"no_control");
assert.equal(duelRun({side:"against",actorPlayerId:"glimt-test-0",defenderPlayerId:"glimt-test-1"}).xgDeltaAgainst,duelEarly.probability);
assert.equal(duelRun({passAccess:"open"}),null);
assert.equal(duelRun({},0,{causalFinishingDuelVersion:undefined}),null);
let openPlayDuelDraws=0;
const duelLoose=resolveFinishingDuel(openPlayDuelFixture({ballControl:"loose"}),{rng:()=>{openPlayDuelDraws++;return 0}});
assert.equal(openPlayDuelDraws,0);
assert.equal(createDuelChance(duelLoose,{from:1,to:22}),null);
const duelAck=resolveCornerPlanAcknowledgement({event:duelEvents[0],option:duelEvents[0].options[0]});
assert.ok(Object.values(duelAck.effects).every(x=>x===0));
const duelRandom=Math.random;
try{
  Math.random=()=>.999999;
  let duelGoalSeed=null;
  for(let i=0;i<200;i++){
    const s=openPlayDuelFixture({}, {id:"finishing-duel-seed-"+i});
    if(resolveFinishingDuel(s,{rng:()=>highPressPhaseRoll(s,"0:finishing-duel")})?.status==="goal"){duelGoalSeed=s;break;}
  }
  assert.ok(duelGoalSeed);
  for(const initial of [duelGoalSeed,openPlayDuelFixture(duelSquare),openPlayDuelFixture({side:"against",actorPlayerId:"glimt-test-0",defenderPlayerId:"glimt-test-1"})]){
    const played=advanceMatchClock(initial),period=played.timeline[0],phase=period.tacticalPhase;
    assert.equal(phase.situation,"finishing_duel");
    assert.equal(period.tacticalXg,undefined);
    assert.equal(Math.round((period.expectedGoals.for-period.baselineExpectedGoals.for)*100)/100,phase.xgDeltaFor);
    assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,phase.xgDeltaAgainst);
    const shots=played.minuteLog.filter(c=>c.duelShot);
    assert.equal(shots.length,phase.evidence.duelShot?1:0);
    assert.equal(played.minuteLog.length,period.chances);
    if(initial===duelGoalSeed){
      assert.equal(shots[0].type,"goal");
      assert.equal(played.score.for,1);
      assert.equal(played.goalCredits.length,1);
      assert.equal(played.goalCredits[0].scorer.playerId,"glimt-test-6");
      assert.equal(played.goalCredits[0].assist,null);
    }
    assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(initial))).timeline[0].tacticalPhase,phase);
    assert.notEqual(advanceMatchClock(played).timeline[1].tacticalPhase?.situation,"finishing_duel");
  }
}finally{Math.random=duelRandom}
console.log("OK: finishing duel decisions, one shot, xG accounting, actor attribution and no phantom pass-shot");

{
// Team-line spacing: preserve the original specialist term only when all
// three line representatives meet the authored spacing at the outlet.
const lineBaseline=resolve(session("midfield_press_trap",{opponent:knownExit("third_man").opponent,lineupSnapshot:eleven}),.99,.99);
const lineActors=lineBaseline.evidence.support;
const lineCue={basis:"authored_scenario",evidence:"supported",period:0,route:"midfield_trap",
  coordinateFrame:"own_goal_y0",pitchLengthMeters:105,outletSeconds:3,
  defenderId:lineActors[3].playerId,midfielderId:lineActors[2].playerId,forwardId:lineActors[0].playerId,
  limits:{maxDefenceMidfield:18,maxMidfieldAttack:18,maxTeamLength:32},
  start:{seconds:0,defenceY:20,midfieldY:41,attackY:59},
  outlet:{seconds:3,defenceY:27,midfieldY:42,attackY:57}};
const lineFixture=(patch={},extra={})=>session("midfield_press_trap",{
  causalTeamLineSpacingVersion:1,lineupSnapshot:eleven,
  opponent:{...opponent,tacticalBehaviour:{pressEscapeRoute:"third_man",ownTeamLineSpacing:{...lineCue,...patch}}},...extra});
const lineRun=(patch={},p=.99,c=.99,extra={})=>resolve(lineFixture(patch,extra),p,c);
const compressed=lineRun();
const lineEvidence=compressed.evidence.teamLineSpacing;
assert.equal(lineEvidence.start.compact,false);
assert.equal(lineEvidence.outlet.compact,true);
assert.equal(lineEvidence.movement,"compacting");
assert.equal(lineEvidence.lengthChange,-9);
assert.equal(compressed.routeCoverAdjustment,lineBaseline.routeCoverAdjustment);
assert.equal(compressed.containmentProbability,lineBaseline.containmentProbability);
const stretchedPatch={outlet:{seconds:3,defenceY:18,midfieldY:43,attackY:63}};
const stretched=lineRun(stretchedPatch);
assert.equal(stretched.evidence.teamLineSpacing.movement,"stretching");
assert.deepEqual(stretched.evidence.teamLineSpacing.outlet.gaps,["defence_midfield","midfield_attack","team_length"]);
assert.equal(stretched.routeCoverAdjustment,0);
assert.equal(stretched.counterplay.defensiveReply.containmentAdjustment,0);
assert.ok(stretched.containmentProbability<compressed.containmentProbability);
assert.equal(stretched.probability,compressed.probability);
assert.equal(stretched.xgDeltaAgainst,compressed.xgDeltaAgainst);
const lineDraw=(stretched.containmentProbability+compressed.containmentProbability)/2;
assert.equal(lineRun({},.99,lineDraw).status,"contained");
assert.equal(lineRun(stretchedPatch,.99,lineDraw).status,"escaped");
for(const [outlet,gaps] of [
  [{seconds:3,defenceY:20,midfieldY:39,attackY:50},["defence_midfield"]],
  [{seconds:3,defenceY:20,midfieldY:31,attackY:50},["midfield_attack"]],
  [{seconds:3,defenceY:20,midfieldY:37,attackY:54},["team_length"]],
  [{seconds:3,defenceY:40,midfieldY:35,attackY:55},["line_order","midfield_attack"]]
]){
  const p=lineRun({outlet});
  assert.deepEqual(p.evidence.teamLineSpacing.outlet.gaps,gaps);
  assert.equal(p.routeCoverAdjustment,0);
}
assert.equal(lineRun({outlet:{seconds:3,defenceY:20,midfieldY:38,attackY:52}}).routeCoverAdjustment,lineBaseline.routeCoverAdjustment);
let lineProtectionCalls=0;
const lineRegain=resolveOwnPressAgainstOpponent(lineFixture(stretchedPatch),{
  pressureRoll:()=>0,protectionRoll:()=>{lineProtectionCalls++;return 0}});
assert.equal(lineRegain.status,"regain");
assert.equal(lineProtectionCalls,0);
assert.equal(lineRegain.evidence.teamLineSpacing.gateReached,false);
assert.equal(lineRegain.evidence.teamLineSpacing.extraRandomDraws,0);
for(const patch of [{period:1},{evidence:"unknown"},{route:"front_press"},{defenderId:"absent"},
  {pitchLengthMeters:80},{coordinateFrame:"unknown"},{outletSeconds:0},
  {limits:{...lineCue.limits,maxTeamLength:-1}},{outlet:{...lineCue.outlet,seconds:2}},
  {start:{...lineCue.start,defenceY:-1}},{outlet:{...lineCue.outlet,attackY:106}}]){
  assert.deepEqual(lineRun(patch),lineBaseline);
}
assert.deepEqual(lineRun({},.99,.99,{causalTeamLineSpacingVersion:undefined}),lineBaseline);
assert.deepEqual(resolve(JSON.parse(JSON.stringify(lineFixture())),.99,.99),compressed);
const lineOriginalRandom=Math.random;
try{
  Math.random=()=>.99;
  const played=advanceMatchClock(lineFixture()),period=played.timeline[0];
  assert.equal(period.tacticalPhase.evidence.teamLineSpacing.outlet.compact,true);
  assert.equal(period.tacticalXg,undefined);
  assert.equal(played.minuteLog.length,period.chances);
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(lineFixture()))).timeline[0].tacticalPhase,period.tacticalPhase);
}finally{Math.random=lineOriginalRandom}
console.log("OK: team line spacing, compacting and stretching, existing cover term and clock");

}

{
  // Geometry qualifies the existing timing gates; no additional modifier.
  const cbIds=glimtLineup.filter(p=>p.position==="CB").map(p=>p.playerId);
  const geometryFixture=(flank="left",patch={},extra={})=>{
    const base=shiftFixture(flank),cue=base.opponent.tacticalBehaviour.sideShiftCue;
    const frame=(seconds,values)=>({seconds,xByPlayerId:Object.fromEntries(
      [cue.nearDefenderId,cue.farDefenderId,cue.screenId,...cbIds].map((id,i)=>[id,flank==="left"?values[i]:66-values[i]]))});
    const geometry={basis:"authored_scenario",evidence:"supported",period:0,
      coordinateFrame:"defending_goal_y0_right_xmax",pitchWidthMeters:66,maxCentreGapMeters:20,
      start:frame(0,[19,58,39,35,45]),delivery:frame(2,[10,50,24,23,35]),
      box:frame(3,[10,46,24,23,35]),...patch};
    return {...base,causalCollectiveShiftGeometryVersion:1,
      opponent:{...base.opponent,tacticalBehaviour:{...base.opponent.tacticalBehaviour,sideShiftCue:{...cue,geometry}}},...extra};
  };
  const gSession=geometryFixture(),gCue=gSession.opponent.tacticalBehaviour.sideShiftCue.geometry;
  const gRun=(patch={},draw=.99)=>shiftRun(geometryFixture("left",patch),draw);
  const compact=gRun(),geo=compact.evidence.collectiveSideShift.geometry;
  assert.equal(geo.deliveryCovered,true);
  assert.equal(geo.boxCovered,true);
  assert.equal(geo.delivery.centralGapMeters,12);
  assert.equal(geo.movement[0].towardBallMeters,9);
  assert.equal(compact.evidence.crossProbability,goodShift.evidence.crossProbability);
  assert.equal(compact.evidence.conditionalBoxProbability,goodShift.evidence.conditionalBoxProbability);
  const nearId=shiftLeft.playerId,farId=shiftRight.playerId,screenId=shiftPivot.playerId;
  const deliveryChange=(id,x)=>({delivery:{...gCue.delivery,xByPlayerId:{...gCue.delivery.xByPlayerId,[id]:x}}});
  const boxChange=(id,x)=>({box:{...gCue.box,xByPlayerId:{...gCue.box.xByPlayerId,[id]:x}}});
  for(const [patch,field] of [[deliveryChange(nearId,30),"nearReady"],
    [deliveryChange(screenId,50),"screenReady"],[deliveryChange(cbIds[1],60),"centralReady"]]){
    const phase=gRun(patch),s=phase.evidence.collectiveSideShift;
    assert.equal(s.geometry.delivery[field],false);
    assert.equal(s.deliveryStatus,"late");
    assert.equal(phase.evidence.crossProbability,lateNear.evidence.crossProbability);
    assert.equal(phase.evidence.conditionalBoxProbability,goodShift.evidence.conditionalBoxProbability);
  }
  for(const [patch,field] of [[boxChange(farId,60),"farReady"],[boxChange(cbIds[1],60),"centralReady"]]){
    const phase=gRun(patch),s=phase.evidence.collectiveSideShift;
    assert.equal(s.geometry.box[field],false);
    assert.equal(s.boxCovered,false);
    assert.equal(phase.evidence.conditionalBoxProbability,lateFar.evidence.conditionalBoxProbability);
    assert.equal(phase.evidence.crossProbability,goodShift.evidence.crossProbability);
  }
  assert.equal(gRun(deliveryChange(nearId,30),.45).status,"box_contained");
  assert.equal(gRun({},.45).status,"wide_contained");
  assert.equal(gRun(boxChange(farId,60),.19).status,"breakthrough");
  assert.equal(gRun({},.19).status,"box_contained");
  const mirror=shiftRun(geometryFixture("right"));
  assert.equal(mirror.probability,compact.probability);
  assert.equal(mirror.evidence.collectiveSideShift.geometry.movement[0].towardBallMeters,9);
  for(const patch of [{period:1},{evidence:"unknown"},{pitchWidthMeters:0},{maxCentreGapMeters:0},
    {coordinateFrame:"unknown"},deliveryChange(nearId,-1),{delivery:{...gCue.delivery,seconds:1}},
    {box:{...gCue.box,xByPlayerId:{}}}]){
    assert.deepEqual(gRun(patch),goodShift);
  }
  assert.deepEqual(shiftRun({...gSession,causalCollectiveShiftGeometryVersion:undefined}),goodShift);
  assert.deepEqual(shiftRun(JSON.parse(JSON.stringify(gSession))),compact);
  let draws=0;
  const drawPhase=resolveOpponentSwitchCrossSequence(gSession,{rng:()=>{draws++;return .1}});
  assert.equal(draws,1);
  assert.equal(drawPhase.evidence.eventCount,1);
  const played=advanceMatchClock({...gSession,id:"collective-shift-geometry-clock"});
  assert.equal(played.timeline[0].tacticalPhase.evidence.collectiveSideShift.geometry.deliveryCovered,true);
  assert.equal(played.timeline[0].tacticalXg,undefined);
  assert.equal(Math.round((played.timeline[0].expectedGoals.against-played.timeline[0].baselineExpectedGoals.against)*100)/100,played.timeline[0].tacticalPhase.xgDeltaAgainst);
  console.log("OK: collective shift geometry, central protection, mirrored flanks, existing gates and clock");
}


// Fotballboka V17: same distance and speed cap, different effective
// acceleration. The local decision changes, not the original press roll.
{
  const task={basis:"authored_task_capacity",evidence:"supported",playerId:"press-5",
    distanceMetres:10,reactionSeconds:.3,acceleration:4,speedCap:8};
  const slow={...task,acceleration:1.5};
  const fastArrival=resolveTaskArrival(task,3),slowArrival=resolveTaskArrival(slow,3);
  assert.equal(fastArrival.ready,true);
  assert.equal(slowArrival.ready,false);
  assert.equal(resolveTaskArrival({...task,distanceMetres:0},.3).ready,true);
  assert.equal(resolveTaskArrival({...task,reactionSeconds:1.5},3).ready,false);
  assert.equal(resolveTaskArrival({...task,evidence:"unknown"},3).ready,null);
  assert.equal(resolveTaskArrival({...task,acceleration:0},3),null);
  const withCapacity=(local,runners,deadlineSeconds=3)=>({...local,taskCapacity:{
    version:1,basis:"authored_scenario",evidence:"supported",deadlineSeconds,runners}});
  const fast=withCapacity(localThree,[task]),late=withCapacity(localThree,[slow]);
  const a=localPhase(fast),b=localPhase(late);
  const chain=p=>p.evidence.ownRegainTransition.localCounter;
  assert.equal(chain(a).decision,"counterattack");
  assert.equal(chain(b).decision,"retain");
  assert.equal(chain(a).candidates[0].taskArrival.ready,true);
  assert.equal(chain(b).candidates[0].taskArrival.ready,false);
  assert.equal(a.probability,b.probability);
  assert.ok(a.xgDeltaFor>b.xgDeltaFor);
  assert.equal(a.xgDeltaAgainst,b.xgDeltaAgainst);
  assert.equal(chain(localPhase(withCapacity(localThree,[{...task,evidence:"unknown"}]))).decision,"retain");
  assert.equal(chain(localPhase(withCapacity(localThree,[slow],5))).decision,"counterattack");
  const alternate=withCapacity(localSeparated,[slow,{...task,playerId:"press-6"}]);
  assert.equal(chain(localPhase(alternate)).selectedRunnerPlayerId,"press-6");
  const marked=withCapacity(localFourEarly,[task,{...task,playerId:"press-6"}]);
  assert.equal(chain(localPhase(marked)).decision,"retain");
  assert.equal(chain(localPhase(localThree)).candidates[0].taskArrival,undefined);
  let draws=0;
  const counted=resolveOwnPressAgainstOpponent(localFixture(late),{
    pressureRoll:()=>{draws++;return 0},protectionRoll:()=>{throw Error("unexpected second draw")}});
  assert.equal(draws,1);
  assert.equal(chain(counted).decision,"retain");
  assert.deepEqual(resolve(JSON.parse(JSON.stringify(localFixture(fast))),0,.99),a);
  const oldRandom=Math.random;
  try{
    Math.random=()=>.99;
    const good=advanceMatchClock(localClockFixture(fast)).timeline[0];
    const bad=advanceMatchClock(localClockFixture(late)).timeline[0];
    assert.equal(chain(good.tacticalPhase).decision,"counterattack");
    assert.equal(chain(bad.tacticalPhase).decision,"retain");
    assert.ok(good.expectedGoals.for>bad.expectedGoals.for);
    assert.equal(good.expectedGoals.against,bad.expectedGoals.against);
  }finally{Math.random=oldRandom}
  console.log("OK: Fotballboka V17 task-specific acceleration, arrival, unknown capacity, clock and single price");
}
