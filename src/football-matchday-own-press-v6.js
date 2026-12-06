import { resolvePhasePressUnit, resolvePhaseRegainSupport } from "./football-matchday-phase-responsibilities.js";
import { resolvePressEscapeEvidence } from "./football-live-tactical-exchange.js";
import { opponentPressWorkload } from "./football-matchday-high-press-v6.js";
import { tirednessOf } from "./football-substitutions.js";
import { resolveLocalCounterOverload } from "./football-matchday-local-counter.js";

// Kampmotor v6: own collective pressing versus an opponent's build-up.
// The outcome of ONE linked chain is priced before period chance generation.
// FIFA/England Football support the principles, not these game probability values.
const ROUTES = Object.freeze({
  front_press: {
    plans: ["high_press_343"],
    opponentMetric: "shortBuildUp", opponentMin: 65,
    positions: [["ST"], ["LW", "RW", "WB", "LB", "RB"], ["DM", "CM"], ["CB"]],
    metrics: ["pressScore", "balanceScore", "restDefenseScore"],
    steps: [
      "Spissen styrer motstanderens første oppspill til én side",
      "Kant eller vingback presser mottakeren samtidig",
      "Midtbanen skjermer støttepasningen og returen",
      "Stopperleddet sikrer rommet bak når presset utløses"
    ],
    regain: "Samordnet førsteforsvar og pasningsdekning vinner ballen høyt.",
    xgFor: 0.11
  },
  midfield_trap: {
    plans: ["midfield_press_trap"],
    opponentMetric: "possessionControl", opponentMin: 65,
    positions: [["ST", "AM"], ["DM", "CM"], ["CM", "DM", "AM"], ["CB"]],
    metrics: ["pressScore", "balanceScore", "restDefenseScore"],
    steps: [
      "Fremste ledd lar ballen spilles inn i midtbaneområdet",
      "Sekseren skjermer sentral mottaker",
      "Neste midtbanespiller presser på avtalt pasningssignal",
      "Stopperne sikrer rommet når ballen brytes"
    ],
    regain: "Kollektiv midtbanefelle stenger mottakerens neste pasning og gir gjenvinning.",
    xgFor: 0.08
  },
  recovery_press: {
    plans: ["counter_press_recovery"],
    opponentMetric: "transitionThreat", opponentMin: 66,
    positions: [["ST", "LW", "RW", "AM"], ["DM", "CM"], ["CB"]],
    metrics: ["pressScore", "restDefenseScore", "balanceScore"],
    steps: [
      "Et balltap setter motstanderens overgang i gang",
      "Nærmeste angrepsspiller setter inn umiddelbart press",
      "Midtbanen stenger første vertikale pasning",
      "Stopperen sikrer rommet bak presset og angriper returen"
    ],
    regain: "Kollektivt gjenvinningspress hindrer første utpasning og vinner andreballen.",
    xgFor: 0.08
  }
});
// Counterplay is a second, route-specific four-action chain. The named
// mechanisms are tactical hypotheses, not observed passes or positional data.
// Preserve the existing probabilistic model until route-specific effects are
// separately falsified; this layer records *which* space is attacked and what
// prevents or completes the outlet, without awarding a second xG event.
// Third-player: first pass, lay-off, blind-side run, through pass (FIFA).
// Switch: attract pressure, release, weak-side receiver, exploit far flank (FIFA).
// Declared GAME heuristics for the quality of ONE completed post-press
// attack, not historical observations, player skills, or extra chances.
// Central third-man penetration is marginally more dangerous than a direct
// outlet; a wide switch is marginally less direct. Apply ONLY to the terminal
// conceded-xG event, when this named route is explicitly supported, and
// ONLY in new matches opting in to the versioned mechanic.
const PRESS_EXIT_TERMINAL_XG_OFFSET = Object.freeze({
  third_man: 0.01,
  direct: 0,
  switch_play: -0.01
});
const PRESS_EXIT_PATHWAYS = Object.freeze({
  third_man: Object.freeze({
    label: "Tredjemann gjennom midtbanen",
    exposedChannel: "central_between_lines",
    actions: Object.freeze([
      "Første pasning finner en mottaker under sentralt press",
      "Mottakeren legger av til en støttepasning bak presslinjen",
      "Tredjemann tar et timet løp utenfor markeringen",
      "Neste pasning finner tredjemann i rommet bak midtbanen"
    ]),
    containedCause: "Motstanderens avlegg og tredjemannsløp bryter midtbanepresset, men sikringen fanger løperen.",
    escapedCause: "Motstanderen bruker avlegg og tredjemannsløp til å angripe rommet bak midtbanepresset."
  }),
  switch_play: Object.freeze({
    label: "Sideskift til motsatt kant",
    exposedChannel: "far_side_wide",
    actions: Object.freeze([
      "Motstanderen samler ball og støtte på én side og trekker presset dit",
      "En bakover- eller tverrpasning frigjør tid til å vende",
      "Et raskt sideskift finner mottaker på motsatt side",
      "Mottakeren angriper ytre korridor før sikringen rekker over"
    ]),
    containedCause: "Motstanderen vender spillet forbi ballsidepresset, men restforsvaret dekker den motsatte kanten.",
    escapedCause: "Motstanderen vender raskt fra ballside til motsatt kant og angriper rommet bak sidesikringen."
  }),
  direct: Object.freeze({
    label: "Direkte utspill bak presset",
    exposedChannel: "depth_behind_press",
    actions: Object.freeze([
      "Ballfører leser pressleddet og søker direkte pasning",
      "Laget spiller tidlig over eller gjennom første pressledd",
      "Fremre mottaker tar imot bak pressutløseren",
      "Støtteløpet angriper rommet før laget rekker å reorganisere"
    ]),
    containedCause: "Motstanderen går direkte forbi første pressledd, men restforsvaret kontrollerer mottakeren.",
    escapedCause: "Motstanderen spiller direkte bak pressleddet og angriper rommet før sikringen er på plass."
  })
});

// Route-specific defensive replies inspect real formation slots, player role
// evidence and existing team metrics. They describe *possible* protection,
// not a free probability/xG boost and not observed player coordinates.
// Without a documented target flank, both backs must be known for a switch.
// With an explicitly documented DEFENDING-team left/right target flank, inspect
// only that flank. This is nominal formation coverage, not live tracking data.
const PRESS_EXIT_DEFENCES = Object.freeze({
  third_man: Object.freeze({
    id: "screen_layoff_and_track_third_runner",
    title: "Sikre avlegget og følge tredjemann",
    target: "central_between_lines",
    actions: Object.freeze([
      "Sekseren skygger avlegget til støttepasningen",
      "Nærmeste indreløper følger tredjemannsbevegelsen",
      "Midtstopperen holder igjen og sikrer mellomrommet",
      "Bakre ledd møter gjennomspillet uten å åpne rom sentralt"
    ])
  }),
  switch_play: Object.freeze({
    id: "recover_far_side_and_hold_width",
    title: "Forskyve og sikre motsatt kant",
    target: "far_side_wide",
    actions: Object.freeze([
      "Ballsidepresset holder igjen den første vendingen",
      "Midtbanen flytter samlet idet pasningen vendes",
      "Motsatt back sikrer ytterkorridoren",
      "Bakre ledd beskytter boksen mens kanten får støtte"
    ])
  }),
  direct: Object.freeze({
    id: "hold_depth_and_compete_for_second_ball",
    title: "Sikre dybden og andreballen",
    target: "depth_behind_press",
    actions: Object.freeze([
      "Første stopper faller av foran den direkte pasningen",
      "Andre stopper dekker mottakerens første berøring",
      "Sekseren orienterer seg mot nedfalls- eller avleggsrommet",
      "Bakre ledd står igjen for å stoppe løpet etter mottaket"
    ])
  })
});

function defensiveReplyForPressExit(route, lineup, profile, outcome, targetFlank = null) {
  const config = PRESS_EXIT_DEFENCES[route];
  if (!config) return null;
  const all = Array.isArray(lineup) ? lineup : [];
  const known = all.filter(player => player?.playerId &&
    player.matchFitKnown === true && finite(player.matchScore) &&
    typeof player.roleId === "string" && player.roleId.length);
  // A route needs one competent defender per tactical responsibility,
  // not EVERY player who happens to carry the same role label. Using the
  // weakest of all candidates can wrongly cancel verified cover because of
  // an unrelated second midfielder or third centre-back. Select the best
  // role-matched specialist from the actual, documented XI; ties use player
  // ID for stable replays. Two distinct centre-backs remain mandatory for
  // direct depth protection. No extra bonus is created by extra specialists.
  const list = (positions, roles = null, count = 1) => known.filter(player =>
    positions.includes(player.position) &&
    (!roles || roles.includes(player.roleId)))
    .sort((a, b) => b.matchScore - a.matchScore ||
      String(a.playerId).localeCompare(String(b.playerId)))
    .slice(0, count).map(player => player.playerId);
  const screeningSix = list(["DM", "CM"], ["balancing_six"]);
  const pressingMidfielder = list(["CM", "DM"], ["pressing_midfielder"]);
  const leftSupport = list(["LB"], ["support_fullback"]);
  const rightSupport = list(["RB"], ["support_fullback"]);
  const documentedFlank = route === "switch_play" &&
    ["left", "right"].includes(targetFlank) ? targetFlank : null;
  const targetSideSupport = documentedFlank === "left" ? leftSupport :
    documentedFlank === "right" ? rightSupport : [...leftSupport, ...rightSupport];
  const centralBacks = list(["CB"], null, 2);
  const knownTacticalRoles = known.some(player => [
    "balancing_six", "pressing_midfielder", "support_fullback",
    "overlapping_fullback", "ball_playing_centre_back", "wingback"
  ].includes(player.roleId));
  // One unknown/invalid player in an eleven must not be silently ignored.
  // Ten fully evidenced players are still valid after a dismissal.
  const sufficientEvidence = hasVerifiedLineup(all) && knownTacticalRoles &&
    finite(profile?.balanceScore) && finite(profile?.restDefenseScore);
  const roleSupported = route === "third_man"
    ? screeningSix.length > 0 && pressingMidfielder.length > 0
    : route === "switch_play"
      ? documentedFlank ? targetSideSupport.length > 0 :
        leftSupport.length > 0 && rightSupport.length > 0
      : centralBacks.length >= 2 && screeningSix.length > 0;
  const activeCover = route === "third_man"
    ? [...screeningSix, ...pressingMidfielder]
    : route === "switch_play"
      ? targetSideSupport
      : [...centralBacks, ...screeningSix];
  return {
    id: config.id, title: config.title, target: config.target,
    // Weak evidence must not be misreported as a tactical weakness.
    roleReadiness: !sufficientEvidence ? "unknown" :
      roleSupported ? "supported_by_roles" : "not_supported_by_checked_roles",
    simulatedResult: outcome === "regain" ? "not_required" :
      outcome === "contained" ? "stopped_attack" : "could_not_stop_attack",
    actions: config.actions.map((action, index) => ({
      action, result: outcome === "regain" ? "not_required" :
        outcome === "contained" && index === 3 ? "completed" :
          outcome === "escaped" && index === 3 ? "breached" : "attempted"
    })),
    evidence: {
      supportingPlayerIds: [...new Set(activeCover)],
      screenedCentralBy: screeningSix, thirdRunnerTrackedBy: pressingMidfielder,
      farSideBackCandidates: { left: leftSupport, right: rightSupport },
      documentedTargetFlank: documentedFlank,
      availableCentreBacks: centralBacks,
      formationPositions: known.map(player => player.position),
      balanceScore: finite(profile?.balanceScore) ? profile.balanceScore : null,
      restDefenseScore: finite(profile?.restDefenseScore) ? profile.restDefenseScore : null
    },
    basis: "documented_lineup_roles_and_calculated_team_metrics",
    // Press probability is unchanged; only downstream containment is conditional.
    probabilityAdjustment: 0
  };
}

// Recovery timing is an OPTIONAL authored-scenario input, never inferred from
// positions, player fit, or tactical labels. All complementary specialists must
// reach their cover positions before the documented attacking outlet deadline.
// The timing result only GATES the existing <=0.03 coordination bonus: it
// cannot penalise generic rest defence, alter initial pressure or add xG.
// Missing / untrusted timing data preserves the previous baseline exactly.
// Each route has four named post-break attack decisions. Durations are
// explicitly authored and start AFTER the first press has been beaten. The
// scenario does not assert that these were observed movements or GPS points.
const PRESS_EXIT_TIMED_ACTIONS = Object.freeze({
  third_man: Object.freeze(["receive", "layoff", "third_runner", "through_pass"]),
  switch_play: Object.freeze(["receive", "release", "switch_pass", "wide_attack"]),
  direct: Object.freeze(["receive", "direct_ball", "first_touch", "support_run"])
});

// Named defensive tasks pair an actual change of defensive responsibility
// with the *next attacking action* it must prevent. These are authored
// tactical contracts; neither movement times nor positions are inferred.
// A chain is evaluated IN ORDER, with no reset of the defender's clock.
// This is the same single route-cover gate, not one modifier per transition.
const PRESS_EXIT_DEFENSIVE_TASKS = Object.freeze({
  third_man: Object.freeze({
    screen_layoff: "layoff",
    follow_third_runner: "third_runner",
    drop_for_through_pass: "through_pass"
  }),
  switch_play: Object.freeze({
    delay_release: "release",
    shift_to_far_side: "switch_pass",
    hold_wide_channel: "wide_attack"
  }),
  direct: Object.freeze({
    drop_behind_press: "direct_ball",
    challenge_first_touch: "first_touch",
    protect_support_run: "support_run"
  })
});

// Resolve authored action durations and each specialist's independent
// recognition + repositioning delays, anchored to an optional named cue.
// No time is inferred from ratings,
// nominal formations, historical players, or a generic 'fast' tactic tag.
// Optional discrete geometry is an AUTHORED scenario calculation, not
// observed tracking or a movement speed derived from a player's skill score.
// The pitch size must be explicit; coordinates use metres from a shared
// defending-team viewpoint (x across the width, y along the length).
function authoredCoverMove(response, sequence) {
  const withSeconds = Object.prototype.hasOwnProperty.call(response, "coverMoveSeconds");
  const withGeometry = Object.prototype.hasOwnProperty.call(response, "coverMovement");
  // Both modes supplied (or neither) is ambiguous and cannot earn cover.
  if (withSeconds === withGeometry) return null;
  if (withSeconds) return finite(response.coverMoveSeconds) &&
    response.coverMoveSeconds >= 0 && response.coverMoveSeconds <= 20
    ? { seconds: response.coverMoveSeconds, model: "authored_move_seconds" } : null;
  const pitch = sequence.pitchDimensionsMeters;
  const movement = response.coverMovement;
  if (!pitch || typeof pitch !== "object" || Array.isArray(pitch) ||
    !finite(pitch.widthMeters) || pitch.widthMeters < 45 || pitch.widthMeters > 90 ||
    !finite(pitch.lengthMeters) || pitch.lengthMeters < 90 || pitch.lengthMeters > 120 ||
    !movement || typeof movement !== "object" || Array.isArray(movement) ||
    movement.basis !== "authored_pitch_geometry" ||
    !finite(movement.averageSpeedMetersPerSecond) ||
    movement.averageSpeedMetersPerSecond < 0.5 ||
    movement.averageSpeedMetersPerSecond > 10) return null;
  const validPoint = point => point && typeof point === "object" &&
    !Array.isArray(point) && finite(point.x) && finite(point.y) &&
    point.x >= 0 && point.x <= pitch.widthMeters &&
    point.y >= 0 && point.y <= pitch.lengthMeters;
  if (!validPoint(movement.startMeters) || !validPoint(movement.coverMeters))
    return null;
  const dx = movement.coverMeters.x - movement.startMeters.x;
  const dy = movement.coverMeters.y - movement.startMeters.y;
  const distanceMeters = Math.hypot(dx, dy);
  const seconds = distanceMeters / movement.averageSpeedMetersPerSecond;
  return finite(seconds) && seconds <= 20
    ? { seconds, model: "authored_pitch_geometry" } : null;
}

// Optional *route-specific* lane contract. These fractions are EXPLICIT game
// zoning conventions (central half / outer quarter / defending half), not
// inferred tracking coordinates or evidence that a real player occupied them.
// A scenario with such a contract must assign all route specialists geometry
// inside the SAME defended channel. Older scenarios remain fully compatible.
function authoredLaneCheck(route, sequence, playerIds, targetFlank) {
  const lane = sequence.spatialLane;
  if (lane == null) return "not_provided";
  const pitch = sequence.pitchDimensionsMeters;
  const expectedChannel = PRESS_EXIT_DEFENCES[route]?.target;
  if (!lane || typeof lane !== "object" || Array.isArray(lane) ||
    lane.basis !== "authored_route_lane" || lane.route !== route ||
    lane.channel !== expectedChannel ||
    lane.coordinateFrame !== "defending_goal_y0_right_xmax" ||
    !pitch || !finite(pitch.widthMeters) || !finite(pitch.lengthMeters))
    return "invalid";
  const side = lane.targetFlank;
  if (route === "switch_play") {
    if (!["left", "right"].includes(side) || side !== targetFlank) return "invalid";
  } else if (Object.prototype.hasOwnProperty.call(lane, "targetFlank"))
    return "invalid";
  // Invalid or missing movement evidence cannot claim a known positional
  // error. Only a VALID authored endpoint in the wrong defensive lane
  // produces a genuine tactical failure rather than a neutral fallback.
  const moves = playerIds.map(id =>
    sequence.defenderResponsesByPlayerId?.[id]?.coverMovement);
  if (moves.some((move, i) =>
    move?.basis !== "authored_pitch_geometry" ||
    !authoredCoverMove(sequence.defenderResponsesByPlayerId[playerIds[i]], sequence)))
    return "invalid";
  const isAligned = point => {
    if (route === "third_man")
      return point.x >= pitch.widthMeters * 0.25 &&
        point.x <= pitch.widthMeters * 0.75;
    if (route === "switch_play")
      return side === "left"
        ? point.x <= pitch.widthMeters * 0.25
        : point.x >= pitch.widthMeters * 0.75;
    return route === "direct" && point.y <= pitch.lengthMeters * 0.5;
  };
  return moves.every(move => isAligned(move.coverMeters))
    ? "aligned" : "wrong_corridor";
}

// v7: modest causal sensitivity to independently sourced PLAYER strengths.
// These are explicit GAME calibration factors, not measured running speeds.
// They shorten only the supplied, authored action timings; missing skills
// leave those timings untouched. Never invent a sequence from team ratings.
// One task's total saving is bounded to 0.25 seconds, with no xG multiplier.
function sourcedDefensiveTaskTiming(playerId, lineup, recognitionSeconds, moveSeconds, taskId = null) {
  const player = Array.isArray(lineup)
    ? lineup.find(entry => entry?.playerId === playerId) : null;
  const sourced = Array.isArray(player?.sourcedDefensiveReactionSkills)
    ? player.sourcedDefensiveReactionSkills : [];
  const valid = new Set(["pace", "positioning", "anticipation", "game_reading",
    "defensive_reading", "marking", "tackling"]);
  const skills = [...new Set(sourced.filter(skill => valid.has(skill)))];
  const recognition = skills.some(skill =>
    ["anticipation", "game_reading", "defensive_reading"].includes(skill))
    ? recognitionSeconds * 0.75 : recognitionSeconds;
  let move = moveSeconds * (skills.includes("pace") ? 0.80 : 1) *
    (skills.includes("positioning") ? 0.90 : 1);
  // A documented defensive strength helps with the actual contest, not an
  // unrelated covering run or a positional assignment.
  if (taskId && ["challenge_first_touch", "follow_third_runner",
    "protect_support_run"].includes(taskId) &&
    skills.some(skill => ["marking", "tackling"].includes(skill)))
    move *= 0.92;
  const saving = recognitionSeconds + moveSeconds - recognition - move;
  const scale = saving > 0.25 ? 0.25 / saving : 1;
  const result = {
    recognitionSeconds: recognitionSeconds - (recognitionSeconds - recognition) * scale,
    moveSeconds: moveSeconds - (moveSeconds - move) * scale,
    secondsSaved: Math.round(Math.min(0.25, saving) * 1000) / 1000,
    // Report only traits that had a relevant effect on this task.
    skills: [
      ...skills.filter(skill => ["anticipation", "game_reading",
        "defensive_reading"].includes(skill) && recognitionSeconds > 0),
      ...skills.filter(skill => ["pace", "positioning"].includes(skill) && moveSeconds > 0),
      ...skills.filter(skill => ["marking", "tackling"].includes(skill) && moveSeconds > 0 &&
        ["challenge_first_touch", "follow_third_runner", "protect_support_run"].includes(taskId))
    ]
  };
  return result;
}

function recoveryFromAuthoredActions(route, playerIds, sequence, lineup, targetFlank) {
  const expected = PRESS_EXIT_TIMED_ACTIONS[route];
  if (!expected || sequence?.route !== route ||
    !Array.isArray(sequence.actions) || sequence.actions.length !== expected.length ||
    !sequence.actions.every((entry, index) =>
      entry?.id === expected[index] && finite(entry.durationSeconds) &&
      entry.durationSeconds > 0 && entry.durationSeconds <= 20)) return null;
  const attackWindowSeconds = sequence.actions.reduce(
    (total, entry) => total + entry.durationSeconds, 0);
  if (attackWindowSeconds > 20) return null;
  const responses = sequence.defenderResponsesByPlayerId;
  if (!responses || typeof responses !== "object" || Array.isArray(responses) ||
    !Array.isArray(playerIds) || playerIds.length === 0) return null;
  const laneStatus = authoredLaneCheck(route, sequence, playerIds, targetFlank);
  if (laneStatus === "invalid") return null;
  const defenderArrivalSecondsByPlayerId = {};
  const defenderDeadlineSecondsByPlayerId = {};
  const defenderTransitionStages = [];
  const defenderSkillTiming = [];
  let defenderCoverHandoff = null;
  let usesIndividualDeadline = false;
  const movementModels = new Set();
  for (const id of playerIds) {
    const response = Object.prototype.hasOwnProperty.call(responses, id)
      ? responses[id] : null;
    if (!response || typeof response !== "object" || Array.isArray(response))
      return null;
    // An optional sequential reply replaces, rather than stacks on top of,
    // the legacy single-response model. A defender starts each next move no
    // earlier than BOTH the named cue and the end of the previous move.
    if (Object.prototype.hasOwnProperty.call(response, "defensiveActionChain")) {
      const tasks = PRESS_EXIT_DEFENSIVE_TASKS[route];
      const stages = response.defensiveActionChain;
      if (laneStatus !== "not_provided" ||
        ["recognitionDelaySeconds", "coverMoveSeconds", "coverMovement",
          "triggerActionId", "sourcedCue", "mustCoverByActionId"]
          .some(key => Object.prototype.hasOwnProperty.call(response, key)) ||
        !Array.isArray(stages) || stages.length < 2 || stages.length > 3)
        return null;
      let previousCompletion = 0;
      let previousTaskIndex = -1;
      let previousDeadlineIndex = -1;
      const taskNames = Object.keys(tasks);
      for (const stage of stages) {
        if (!stage || typeof stage !== "object" || Array.isArray(stage) ||
          !Object.prototype.hasOwnProperty.call(tasks, stage.taskId) ||
          !Object.prototype.hasOwnProperty.call(stage, "triggerActionId") ||
          !finite(stage.recognitionDelaySeconds) ||
          stage.recognitionDelaySeconds < 0 ||
          stage.recognitionDelaySeconds > 20) return null;
        const taskIndex = taskNames.indexOf(stage.taskId);
        const deadlineActionId = tasks[stage.taskId];
        const deadlineIndex = expected.indexOf(deadlineActionId);
        const cueIndex = expected.indexOf(stage.triggerActionId);
        // A reply cannot be completed before it is triggered, skip back to a
        // previous task, or count two independent moves for the same deadline.
        if (cueIndex < 0 || cueIndex >= deadlineIndex ||
          deadlineIndex <= previousDeadlineIndex ||
          taskIndex <= previousTaskIndex) return null;
        const move = authoredCoverMove(stage, sequence);
        // Explicit times are supported for these named sub-corridors.
        // Unverified geometry across different corridors is NOT.
        if (move?.model !== "authored_move_seconds") return null;
        const cueSeconds = sequence.actions.slice(0, cueIndex)
          .reduce((sum, action) => sum + action.durationSeconds, 0);
        const deadlineSeconds = sequence.actions.slice(0, deadlineIndex)
          .reduce((sum, action) => sum + action.durationSeconds, 0);
        const skillTiming = sourcedDefensiveTaskTiming(id, lineup,
          stage.recognitionDelaySeconds, move.seconds, stage.taskId);
        if (skillTiming.secondsSaved > 0) defenderSkillTiming.push({
          defenderId: id, taskId: stage.taskId, skills: skillTiming.skills,
          secondsSaved: skillTiming.secondsSaved
        });
        const movementStartSeconds = Math.max(cueSeconds, previousCompletion) +
          skillTiming.recognitionSeconds;
        const completionSeconds = movementStartSeconds + skillTiming.moveSeconds;
        if (completionSeconds > 20) return null;
        defenderTransitionStages.push({
          defenderId: id, taskId: stage.taskId,
          triggerActionId: stage.triggerActionId, deadlineActionId,
          movementStartSeconds, completionSeconds, deadlineSeconds
        });
        previousCompletion = completionSeconds;
        previousTaskIndex = taskIndex;
        previousDeadlineIndex = deadlineIndex;
      }
      defenderArrivalSecondsByPlayerId[id] = previousCompletion;
      defenderDeadlineSecondsByPlayerId[id] = sequence.actions
        .slice(0, previousDeadlineIndex)
        .reduce((sum, action) => sum + action.durationSeconds, 0);
      usesIndividualDeadline = true;
      movementModels.add("authored_sequential_moves");
      continue;
    }
    if (!finite(response.recognitionDelaySeconds) ||
      response.recognitionDelaySeconds < 0 || response.recognitionDelaySeconds > 20)
      return null;
    const travel = authoredCoverMove(response, sequence);
    if (!travel) return null;
    movementModels.add(travel.model);
    // Recognition starts when the defender sees a named attacking cue.
    // No cue means the first action, preserving old scenario behaviour.
    const hasCue = Object.prototype.hasOwnProperty.call(response, "triggerActionId");
    const hasSourcedCue = Object.prototype.hasOwnProperty.call(response, "sourcedCue");
    if (hasCue && hasSourcedCue) return null;
    let cueId = hasCue ? response.triggerActionId : expected[0];
    if (hasSourcedCue) {
      const cue = response.sourcedCue;
      const validSkill = ["anticipation", "game_reading", "defensive_reading"]
        .includes(cue?.skill);
      if (!cue || typeof cue !== "object" || Array.isArray(cue) ||
        !validSkill || !expected.includes(cue.earlyActionId) ||
        !expected.includes(cue.defaultActionId) ||
        expected.indexOf(cue.earlyActionId) > expected.indexOf(cue.defaultActionId))
        return null;
      const player = Array.isArray(lineup)
        ? lineup.find(entry => entry?.playerId === id) : null;
      const sourceConfirmed = Array.isArray(player?.sourcedRecoverySkills) &&
        player.sourcedRecoverySkills.includes(cue.skill);
      cueId = sourceConfirmed ? cue.earlyActionId : cue.defaultActionId;
    }
    const cueIndex = expected.indexOf(cueId);
    if (cueIndex < 0) return null;
    const elapsedBeforeCue = sequence.actions.slice(0, cueIndex)
      .reduce((sum, action) => sum + action.durationSeconds, 0);
    const skillTiming = sourcedDefensiveTaskTiming(id, lineup,
      response.recognitionDelaySeconds, travel.seconds);
    if (skillTiming.secondsSaved > 0) defenderSkillTiming.push({
      defenderId: id, taskId: null, skills: skillTiming.skills,
      secondsSaved: skillTiming.secondsSaved
    });
    const arrival = elapsedBeforeCue + skillTiming.recognitionSeconds +
      skillTiming.moveSeconds;
    if (arrival > 20) return null;
    defenderArrivalSecondsByPlayerId[id] = arrival;
    // A specialist may have to seal a pass or runner BEFORE the next
    // attacking action begins, not just before this four-step move ends.
    // The optional deadline is an authored scenario premise, never a
    // duration inferred from player skills or formation.
    const hasDeadline = Object.prototype.hasOwnProperty.call(
      response, "mustCoverByActionId");
    const deadlineIndex = hasDeadline
      ? expected.indexOf(response.mustCoverByActionId) : expected.length;
    if (deadlineIndex < 0) return null;
    if (hasDeadline) usesIndividualDeadline = true;
    defenderDeadlineSecondsByPlayerId[id] = sequence.actions
      .slice(0, deadlineIndex)
      .reduce((sum, action) => sum + action.durationSeconds, 0);
  }
  // An authored handoff connects TWO of the existing route specialists.
  // The incoming player must take the shared corridor BEFORE the departing
  // defender starts moving toward his NEXT defensive task. Neither a second
  // bonus nor arbitrary new players are introduced by this contract.
  if (Object.prototype.hasOwnProperty.call(sequence, "defenderCoverHandoff")) {
    const h = sequence.defenderCoverHandoff;
    if (!h || typeof h !== "object" || Array.isArray(h) ||
      !playerIds.includes(h.fromDefenderId) ||
      !playerIds.includes(h.toDefenderId) ||
      h.fromDefenderId === h.toDefenderId ||
      h.coveredChannel !== PRESS_EXIT_DEFENCES[route].target)
      return null;
    // An unobserved target flank cannot be invented from a general
    // switch-play label. Require a named defensive side and two relevant
    // specialists on that side when a flank-specific handoff is claimed.
    if (route === "switch_play"
      ? !["left", "right"].includes(targetFlank) ||
        h.targetFlank !== targetFlank
      : Object.prototype.hasOwnProperty.call(h, "targetFlank"))
      return null;
    const sourceStages = defenderTransitionStages.filter(
      stage => stage.defenderId === h.fromDefenderId);
    const departingStage = sourceStages.find(
      stage => stage.taskId === h.releaseTaskId);
    const receiver = responses[h.toDefenderId];
    // Without explicit intermediate corridor occupancy, a receiver who is
    // already executing another chain cannot be asserted to still be here.
    if (sourceStages.indexOf(departingStage) < 1 ||
      Object.prototype.hasOwnProperty.call(receiver, "defensiveActionChain"))
      return null;
    defenderCoverHandoff = {
      fromDefenderId: h.fromDefenderId,
      toDefenderId: h.toDefenderId,
      coveredChannel: h.coveredChannel,
      releaseTaskId: h.releaseTaskId,
      releaseSeconds: departingStage.movementStartSeconds,
      takeoverSeconds: defenderArrivalSecondsByPlayerId[h.toDefenderId]
    };
  }
  return { basis: "authored_scenario", route, attackWindowSeconds,
    defenderArrivalSecondsByPlayerId,
    ...(usesIndividualDeadline ? { defenderDeadlineSecondsByPlayerId } : {}),
    ...(defenderTransitionStages.length ? { defenderTransitionStages } : {}),
    ...(defenderSkillTiming.length ? { defenderSkillTiming } : {}),
    ...(defenderCoverHandoff ? { defenderCoverHandoff } : {}),
    movementModel: movementModels.size === 1 ? [...movementModels][0] :
      "mixed_authored_responses",
    spatialLane: sequence.spatialLane?.channel || null,
    laneStatus };
}

// Recovery timing is OPTIONAL scenario input, never inferred from fitness,
// player fit or coordinates. A late specialist gates only an ALREADY earned
// route-specific coordination term; there is no new xG, time bonus or penalty.
function specialistRecoveryWindow(route, playerIds, timing, lineup, targetFlank) {
  const neutral = { status: "not_provided", basis: null,
    attackWindowSeconds: null, latestRecoverySeconds: null, marginSeconds: null,
    movementModel: null, spatialLane: null };
  if (timing == null) return neutral;
  const invalid = { ...neutral, status: "invalid_or_incomplete" };
  if (!timing || typeof timing !== "object" || Array.isArray(timing)) return invalid;
  const isSequence = timing.basis === "authored_action_sequence";
  const derived = isSequence
    ? recoveryFromAuthoredActions(route, playerIds, timing, lineup, targetFlank) : timing;
  if (!derived || derived.basis !== "authored_scenario" ||
    derived.route !== route || !finite(derived.attackWindowSeconds) ||
    derived.attackWindowSeconds <= 0 || derived.attackWindowSeconds > 20 ||
    !derived.defenderArrivalSecondsByPlayerId ||
    typeof derived.defenderArrivalSecondsByPlayerId !== "object" ||
    Array.isArray(derived.defenderArrivalSecondsByPlayerId) ||
    !Array.isArray(playerIds) || playerIds.length === 0) return invalid;
  const arrival = playerIds.map(id =>
    Object.prototype.hasOwnProperty.call(derived.defenderArrivalSecondsByPlayerId, id)
      ? derived.defenderArrivalSecondsByPlayerId[id] : null);
  if (!arrival.every(time => finite(time) && time >= 0 && time <= 20))
    return invalid;
  const latest = Math.max(...arrival);
  const actionDeadlines = isSequence
    ? derived.defenderDeadlineSecondsByPlayerId : null;
  const deadlineSeconds = actionDeadlines
    ? playerIds.map(id => Object.prototype.hasOwnProperty.call(actionDeadlines, id)
      ? actionDeadlines[id] : null)
    : playerIds.map(() => derived.attackWindowSeconds);
  if (!deadlineSeconds.every(time => finite(time) &&
    time >= 0 && time <= derived.attackWindowSeconds)) return invalid;
  const transitionStages = isSequence ? derived.defenderTransitionStages : null;
  // Every required earlier task is decisive even if the defender reaches the
  // FINAL corridor on time. The smallest margin across ALL required tasks
  // controls the single existing containment adjustment.
  const candidates = [
    ...(transitionStages || []).map(stage => ({
      defenderId: stage.defenderId, taskId: stage.taskId,
      arrival: stage.completionSeconds, deadline: stage.deadlineSeconds
    })),
    ...(isSequence && derived.defenderCoverHandoff ? [{
      defenderId: derived.defenderCoverHandoff.toDefenderId,
      taskId: null, handoff: derived.defenderCoverHandoff,
      arrival: derived.defenderCoverHandoff.takeoverSeconds,
      deadline: derived.defenderCoverHandoff.releaseSeconds
    }] : []),
    ...playerIds.map((id, i) => ({
      defenderId: id, taskId: null,
      arrival: arrival[i], deadline: deadlineSeconds[i]
    }))
  ];
  const critical = candidates.reduce((a, b) =>
    b.deadline - b.arrival < a.deadline - a.arrival ? b : a);
  const margin = critical.deadline - critical.arrival;
  return {
    status: isSequence && derived.laneStatus === "wrong_corridor"
      ? "wrong_corridor" : margin >= 0 ? "in_time" : "late",
    basis: isSequence ? "authored_action_sequence" : "authored_scenario",
    attackWindowSeconds: Math.round(derived.attackWindowSeconds * 1000) / 1000,
    latestRecoverySeconds: Math.round(latest * 1000) / 1000,
    marginSeconds: Math.round(margin * 1000) / 1000,
    movementModel: isSequence ? derived.movementModel : null,
    spatialLane: isSequence ? derived.spatialLane : null,
    ...(isSequence && derived.defenderSkillTiming?.length ? {
      defenderSkillTiming: derived.defenderSkillTiming
    } : {}),
    ...(actionDeadlines ? {
      deadlineModel: "per_defender_action_start",
      criticalDefenderId: critical.defenderId,
      criticalDeadlineSeconds: Math.round(critical.deadline * 1000) / 1000,
      ...(critical.taskId ? { criticalTaskId: critical.taskId } : {}),
      ...(critical.handoff ? { criticalHandoff: {
        fromDefenderId: critical.handoff.fromDefenderId,
        toDefenderId: critical.handoff.toDefenderId,
        releaseTaskId: critical.handoff.releaseTaskId
      } } : {})
    } : {}),
    ...(isSequence && derived.defenderCoverHandoff ? {
      coverHandoff: {
        fromDefenderId: derived.defenderCoverHandoff.fromDefenderId,
        toDefenderId: derived.defenderCoverHandoff.toDefenderId,
        coveredChannel: derived.defenderCoverHandoff.coveredChannel,
        releaseTaskId: derived.defenderCoverHandoff.releaseTaskId,
        releaseSeconds: round3(derived.defenderCoverHandoff.releaseSeconds),
        takeoverSeconds: round3(derived.defenderCoverHandoff.takeoverSeconds),
        marginSeconds: round3(derived.defenderCoverHandoff.releaseSeconds -
          derived.defenderCoverHandoff.takeoverSeconds),
        status: derived.defenderCoverHandoff.takeoverSeconds <=
          derived.defenderCoverHandoff.releaseSeconds ? "in_time" : "late"
      }
    } : {}),
    ...(transitionStages?.length ? {
      defensiveSequenceModel: "sequential_defender_tasks",
      defensiveTransitions: transitionStages.map(stage => ({
        defenderId: stage.defenderId, taskId: stage.taskId,
        triggerActionId: stage.triggerActionId,
        deadlineActionId: stage.deadlineActionId,
        completionSeconds: round3(stage.completionSeconds),
        deadlineSeconds: round3(stage.deadlineSeconds),
        marginSeconds: round3(stage.deadlineSeconds - stage.completionSeconds),
        status: stage.completionSeconds <= stage.deadlineSeconds ?
          "in_time" : "late"
      }))
    } : {})
  };
}

// Stage two only: a documented offensive escape meets the *matching*
// defensive reply. The small additional coverage term is a bounded GAME
// HYPOTHESIS, not an empirically calibrated percentage. It is earned only by
// known, correct complementary roles with a verified real match-fit score.
// Unknown scouting/fit gets 0, never a fictitious weakness or free bonus.
// Existing aggregate rest-defence/balance metrics remain the base probability;
// this additional term measures route-specific COORDINATION, once per phase.
// Optional scenario contract at the END of the authored third-man sequence.
// The two cover endpoints are the same endpoints used for travel timing.
// No positions, universal distances or body angles are inferred from roles.
export function evaluateDefensiveTriangle(sequence, ids, lineup) {
  const t=sequence?.defensiveTriangle;
  if (t == null) return null;
  const invalid={status:"invalid_or_incomplete",basis:"authored_defensive_triangle"};
  const pitch=sequence.pitchDimensionsMeters;
  const point=p=>p && finite(p.x)&&finite(p.y)&&p.x>=0&&p.x<=pitch.widthMeters&&p.y>=0&&p.y<=pitch.lengthMeters;
  if (sequence.basis!=="authored_action_sequence" || sequence.route!=="third_man" ||
      t.basis!=="authored_defensive_triangle" || t.coordinateFrame!=="defending_goal_y0_right_xmax" ||
      t.checkpoint!=="end_of_sequence" ||
      !pitch || !finite(pitch.widthMeters)||pitch.widthMeters<45||pitch.widthMeters>90||
      !finite(pitch.lengthMeters)||pitch.lengthMeters<90||pitch.lengthMeters>120||
      !hasVerifiedLineup(lineup)||ids.length!==2 ||
      new Set([t.firstDefenderId,t.secondDefenderId,t.thirdDefenderId]).size!==3 ||
      !ids.includes(t.secondDefenderId)||!ids.includes(t.thirdDefenderId)||
      ids.includes(t.firstDefenderId)||!point(t.ballMeters)||!point(t.firstDefenderMeters)) return invalid;
  const first=lineup.find(p=>p.playerId===t.firstDefenderId);
  const second=lineup.find(p=>p.playerId===t.secondDefenderId);
  const third=lineup.find(p=>p.playerId===t.thirdDefenderId);
  if (first?.roleId!=="pressing_forward"||first.position!=="ST"||
      second?.roleId!=="balancing_six"||third?.roleId!=="pressing_midfielder") return invalid;
  const response=id=>sequence.defenderResponsesByPlayerId?.[id];
  const p2=response(t.secondDefenderId),p3=response(t.thirdDefenderId);
  if (p2?.coverMovement?.basis!=="authored_pitch_geometry"||
      p3?.coverMovement?.basis!=="authored_pitch_geometry"||
      !authoredCoverMove(p2,sequence)||!authoredCoverMove(p3,sequence)) return invalid;
  const a=t.firstDefenderMeters,b=p2.coverMovement.coverMeters,d=p3.coverMovement.coverMeters;
  const limits=t.scenarioLimits;
  if (!limits||!finite(limits.maxPressDistanceMeters)||limits.maxPressDistanceMeters<=0||
      limits.maxPressDistanceMeters>15||
      !finite(limits.minSupportDistanceMeters)||limits.minSupportDistanceMeters<=0||
      !finite(limits.maxSupportDistanceMeters)||limits.maxSupportDistanceMeters<limits.minSupportDistanceMeters||
      limits.maxSupportDistanceMeters>40||
      !finite(limits.minSupportAngleDegrees)||limits.minSupportAngleDegrees<=0||
      !finite(limits.maxSupportAngleDegrees)||limits.maxSupportAngleDegrees>180||
      limits.maxSupportAngleDegrees<limits.minSupportAngleDegrees) return invalid;
  const dist=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
  const pressDistance=dist(a,t.ballMeters), secondDistance=dist(a,b),thirdDistance=dist(a,d);
  if (!secondDistance||!thirdDistance) return {status:"misaligned",basis:t.basis,reason:"overlapping_defenders"};
  const angle=Math.acos(clamp(((b.x-a.x)*(d.x-a.x)+(b.y-a.y)*(d.y-a.y))/(secondDistance*thirdDistance),-1,1))*180/Math.PI;
  const depth=a.y<t.ballMeters.y&&b.y<a.y&&d.y<a.y;
  const separation=(b.x-a.x)*(d.x-a.x)<0;
  const distanceOk=pressDistance<=limits.maxPressDistanceMeters&&
    [secondDistance,thirdDistance].every(v=>v>=limits.minSupportDistanceMeters&&v<=limits.maxSupportDistanceMeters);
  const angleOk=angle>=limits.minSupportAngleDegrees&&angle<=limits.maxSupportAngleDegrees;
  return {status:depth&&separation&&distanceOk&&angleOk?"aligned":"misaligned",
    basis:t.basis,checkpoint:t.checkpoint,firstDefenderId:t.firstDefenderId,
    secondDefenderId:t.secondDefenderId,thirdDefenderId:t.thirdDefenderId,
    pressDistanceMeters:round3(pressDistance),secondDistanceMeters:round3(secondDistance),
    thirdDistanceMeters:round3(thirdDistance),supportAngleDegrees:round3(angle),
    depthOk:depth,separateSides:separation,distanceOk,angleOk};
}

function routeCoverEvidence(opponentRoute, escapeEvidence, lineup, profile, targetFlank, timingInput, triangleEnabled=false) {
  const neutral = { adjustment: 0, weakestCoverFit: null, timing: {
    status: "not_applicable", basis: null, attackWindowSeconds: null,
    latestRecoverySeconds: null, marginSeconds: null
  } };
  if (escapeEvidence !== "supported" ||
    !Object.prototype.hasOwnProperty.call(PRESS_EXIT_DEFENCES, opponentRoute))
    return neutral;
  const reply = defensiveReplyForPressExit(opponentRoute, lineup, profile, "preflight", targetFlank);
  if (reply?.roleReadiness !== "supported_by_roles") return neutral;
  const ids = reply.evidence.supportingPlayerIds;
  if (!ids.length) return neutral;
  const scores = ids.map(id => lineup.find(player =>
    player?.playerId === id && player.matchFitKnown === true &&
    finite(player.matchScore))?.matchScore);
  if (scores.length !== ids.length || !scores.every(finite)) return neutral;
  const weakestCoverFit = Math.min(...scores);
  // Missing authored timing never changes existing gameplay. Fully evidenced
  // late coordination forfeits ONLY the specialist term already earned.
  const timing = specialistRecoveryWindow(opponentRoute, ids, timingInput, lineup, targetFlank);
  const specialistAdjustment = clamp((weakestCoverFit - 60) * 0.0015, 0, 0.03);
  const triangle=triangleEnabled&&opponentRoute==="third_man"&&timing.status==="in_time"
    ? evaluateDefensiveTriangle(timingInput,ids,lineup):null;
  return {
    ...(triangle?{triangle}:{}),
    adjustment: ["late", "wrong_corridor"].includes(timing.status) || triangle?.status==="misaligned"
      ? 0 : specialistAdjustment,
    weakestCoverFit,
    timing
  };
}

// The tactical replay can explain the decisive COVER failure without
// pretending to have live tracking data. Explanations are descriptive only:
// the probability and the single terminal xG result remain unchanged.
const DEFENSIVE_TASK_LABELS = Object.freeze({
  screen_layoff: "skjermingen av avlegget",
  follow_third_runner: "følgingen av tredjemann",
  drop_for_through_pass: "fallet mot gjennomspillet",
  delay_release: "forsinkelsen av vendingen",
  shift_to_far_side: "forskyvningen mot motsatt side",
  hold_wide_channel: "sikringen av ytterkorridoren",
  drop_behind_press: "fallet bak pressleddet",
  challenge_first_touch: "presset mot førsteberøringen",
  protect_support_run: "sikringen av støtteløpet"
});

function explainDefensiveCoverTiming(timing) {
  if (!timing || timing.status === "not_applicable" ||
    timing.status === "not_provided") return {
    kind: "unknown", label: "Sikring uten tidsmåling",
    description: "Ingen dokumenterte individuelle sikringstider er tilgjengelige."
  };
  if (timing.status === "invalid_or_incomplete") return {
    kind: "unknown", label: "Uavklart sikringsforløp",
    description: "Sikringsdataene er ufullstendige eller motstridende. Det er ikke påvist en defensiv tidsfeil."
  };
  if (timing.status === "wrong_corridor") return {
    kind: "wrong_corridor", label: "Feil sikringsrom",
    description: "Forsvaret rekker frem, men sikrer ikke den dokumenterte angrepskorridoren."
  };
  if (timing.status === "in_time") return {
    kind: "in_time", label: "Sikringen er på plass",
    description: (timing.coverHandoff
      ? "Sikringsbyttet og de nødvendige defensive handlingene ble fullført innen fristene."
      : "De defensive handlingene ble fullført innen fristene.") +
      (timing.defenderSkillTiming?.length
        ? " Kildebelagte spilleregenskaper forkortet reaksjons- eller forflytningstiden i simuleringen."
        : "")
  };
  if (timing.status === "late" && timing.criticalHandoff) return {
    kind: "late_handoff", label: "For sent sikringsbytte",
    description: "Avløseren nådde sikringskorridoren etter at første forsvarer startet sin neste oppgave."
  };
  if (timing.status === "late" && timing.criticalTaskId) return {
    kind: "late_task", label: "For sen defensiv handling",
    description: "Forsvaret kom for sent med " +
      (DEFENSIVE_TASK_LABELS[timing.criticalTaskId] || "den nødvendige sikringsoppgaven") +
      "."
  };
  return {
    kind: "late_recovery", label: "For sen sikring",
    description: "En nødvendig forsvarer nådde ikke sikringsrommet innen sin dokumenterte frist."
  };
}

function counterplayForPressExit(opponentRoute, escapeEvidence, outcome, lineup, profile, cover, targetFlank, adaptiveChoice = null, adaptationPolicy = "weakest_verified_flank") {
  // An explicit observation of isolation overrides an older authored route.
  // A generic 'supported' observation with no named route must not invent one.
  if (escapeEvidence !== "supported" ||
    !Object.prototype.hasOwnProperty.call(PRESS_EXIT_PATHWAYS, opponentRoute)) return null;
  const pathway = PRESS_EXIT_PATHWAYS[opponentRoute];
  const advancedFullbacks = Array.isArray(lineup) && opponentRoute === "switch_play"
    ? lineup.filter(player => ["LB", "RB"].includes(player.position) &&
        player.roleId === "overlapping_fullback")
      .map(player => player.playerId) : [];
  return {
    pathwayId: opponentRoute, label: pathway.label,
    documentedTargetFlank: adaptiveChoice ? null : targetFlank,
    ...(adaptiveChoice ? {
      simulatedTargetFlank: targetFlank,
      opponentAdaptation: {
        // A flank inferred while choosing an outlet belongs to the
        // multi-route policy, not the independent weak-flank policy.
        policy: adaptationPolicy,
        selectedFlank: targetFlank,
        reason: adaptiveChoice.reason,
        basis: adaptiveChoice.basis
      }
    } : {}),
    exposedChannel: pathway.exposedChannel,
    basis: "simulated_tactical_hypothesis_v6",
    status: outcome === "regain" ? "prevented" :
      outcome === "contained" ? "contained_by_rest_defence" : "progressed",
    actions: pathway.actions.map((action, index) => ({
      action, result: outcome === "regain"
        ? index === 0 ? "interrupted" : "not_reached"
        : index === pathway.actions.length - 1 && outcome === "contained"
          ? "contained" : "completed"
    })),
    // This is descriptive role evidence. Rest-defence already affects the
    // containment probability; never count these advanced backs a second time.
    advancedFullbacks,
    defensiveReply: {
      ...defensiveReplyForPressExit(opponentRoute, lineup, profile, outcome, targetFlank),
      ...(adaptiveChoice ? { evidence: {
        ...defensiveReplyForPressExit(opponentRoute, lineup, profile, outcome, targetFlank).evidence,
        documentedTargetFlank: null, simulatedTargetFlank: targetFlank
      } } : {}),
      containmentAdjustment: round3(cover.adjustment),
      weakestCoverFit: cover.weakestCoverFit,
      ...(cover.triangle ? {defensiveTriangle:cover.triangle}:{}),
      coverTiming: cover.timing,
      coverTimingExplanation: explainDefensiveCoverTiming(cover.timing)
    },
    containedCause: pathway.containedCause,
    escapedCause: pathway.escapedCause
  };
}

const finite = n => typeof n === "number" && Number.isFinite(n);
// Roster evidence is complete only if EVERY on-pitch player has a verified
// valid role fit. A single unknown GK or winger is not proof of a weakness in
// the opponent's route or of collective defensive cover. Explicit ten-player
// sides retain eligible evidence; incomplete/corrupt snapshots do not.
function hasVerifiedLineup(lineup) {
  return Array.isArray(lineup) && lineup.length >= 10 && lineup.length <= 11 &&
    lineup.every(player => player?.playerId &&
      player.matchFitKnown === true &&
      finite(player.matchScore) && player.matchScore >= 0 &&
      player.matchScore <= 100 &&
      typeof player.roleId === "string" && player.roleId.length > 0) &&
    new Set(lineup.map(player => player.playerId)).size === lineup.length;
}
// v7.7: after ONE confirmed second-ball recovery, a verified 6 -> connector ->
// forward chain can turn possession into an attack through the EXISTING
// period xG/chance ledger. This is a bounded game assumption (not tracking).
// Distinct, role-matched players and both team metrics must be known. Missing
// evidence NEVER implies a weak opponent or grants an attacking benefit.
// v7.9: route-specific terminal continuations keep ONE broken-press ball
// and change the EXISTING conceded-chance price. The attacker continuation
// is explicit authored scenario data, never inferred from a real opponent.
const PRESS_EXIT_FINISH = Object.freeze({
  third_man: Object.freeze({
    runner_connected: Object.freeze({
      offset: 0.02,
      finalAction: "Tredjemann mottar gjennomspillet mellom leddene",
      explanation: "I simuleringen finner tredjemann gjennomspillet, slik at sluttfasen blir farligere."
    }),
    runner_screened: Object.freeze({
      offset: 0,
      finalAction: "Dekningen skyver tredjemann ut av sentralt avslutningsrom",
      explanation: "I simuleringen skyves tredjemann ut av sentralt avslutningsrom, selv om presset ble brutt."
    })
  }),
  switch_play: Object.freeze({
    cross_arrival: Object.freeze({
      offset: 0.01,
      finalAction: "Innlegget når en på forhånd beskrevet mottaker i boksen",
      explanation: "I simuleringen finner innlegget en dokumentert mottaker i boksen."
    }),
    cross_screened: Object.freeze({
      offset: -0.02,
      finalAction: "Back og bakre sikring skjermer mottaksrommet i boksen",
      explanation: "I simuleringen er innleggsrommet skjermet, så avslutningen blir mindre farlig."
    })
  })
});

// Four decisions are an ACCOUNT of the single existing escape, not new
// possession rolls. Both the exact route and continuation need explicit,
// supported authorship; checked defensive roles must be present to name a
// tactical reply. Missing opponent tracking or an unknown XI changes nothing.
function documentedTerminalFinish(session, route, escapeEvidence,
  outcome, counterplay) {
  if (session?.causalRouteFinishVersion !== 1 ||
    outcome !== "escaped" || escapeEvidence !== "supported" ||
    !counterplay?.pathwayId || counterplay.pathwayId !== route ||
    !hasVerifiedLineup(session.lineupSnapshot)) return null;
  const authored = session.opponent?.tacticalBehaviour?.pressExitFinish;
  // Authored action IDs are untrusted: never inherit prototype properties
  // (e.g. "constructor" or "__proto__") as fake finishing mechanisms.
  const options = Object.prototype.hasOwnProperty.call(PRESS_EXIT_FINISH, route)
    ? PRESS_EXIT_FINISH[route] : null;
  const named = options && typeof authored?.action === "string" &&
    Object.prototype.hasOwnProperty.call(options, authored.action)
    ? options[authored.action] : null;
  const defence = counterplay.defensiveReply;
  if (!named || authored?.basis !== "authored_scenario" ||
    authored.evidence !== "supported" || authored.route !== route ||
    defence?.roleReadiness !== "supported_by_roles" ||
    !Array.isArray(defence.evidence?.supportingPlayerIds) ||
    !defence.evidence.supportingPlayerIds.length) return null;
  const firstThree = PRESS_EXIT_PATHWAYS[route].actions.slice(0, 3);
  return {
    status: "authored_terminal_action", route, action: authored.action,
    basis: "supported_authored_scenario_and_verified_defensive_roles_not_observed",
    previousRouteOffsetXg: PRESS_EXIT_TERMINAL_XG_OFFSET[route],
    routeOffsetXg: named.offset,
    defensiveReplyId: defence.id,
    verifiedDefenderIds: [...new Set(defence.evidence.supportingPlayerIds)],
    steps: [...firstThree.map(action => ({ action, result: "simulated" })),
      { action: named.finalAction, result: "simulated" }],
    explanation: named.explanation,
    eventCount: 1
  };
}

function secondBallReleaseFor(session, directSecondBall) {
  if (session?.causalSecondBallReleaseVersion !== 1 ||
    directSecondBall?.secondBall !== "defender_recovered") return null;
  const lineup = session.lineupSnapshot;
  const profile = session.teamFitSnapshot?.tacticalProfile;
  const sufficientEvidence = hasVerifiedLineup(lineup) &&
    finite(profile?.buildUpScore) && finite(profile?.depthScore);
  if (!sufficientEvidence) return {
    status: "unknown", reason: "insufficient_lineup_or_team_metrics",
    basis: "no_inferred_player_skills", xgDeltaFor: 0
  };
  const choose = (position, roleIds) => lineup
    .filter(p => p.position === position && roleIds.includes(p.roleId) &&
      p.matchFitKnown === true && finite(p.matchScore) &&
      p.matchScore >= 60)
    .sort((a, b) => b.matchScore - a.matchScore ||
      String(a.playerId).localeCompare(String(b.playerId)))[0];
  const six = choose("DM", ["balancing_six"]);
  const connector = choose("CM", ["deep_playmaker", "pressing_midfielder"]);
  const runner = choose("ST", ["channel_runner", "pressing_forward"]);
  // Declared GAME thresholds: a strong enough build-up link (55) and
  // at least neutral depth support (50); not an empirical calibration.
  if (!six || !connector || !runner ||
    profile.buildUpScore < 55 || profile.depthScore < 50) return {
    status: "unverified_support",
    reason: "missing_verified_link_or_team_metric",
    basis: "known_lineup_roles_and_calculated_team_metrics",
    xgDeltaFor: 0
  };
  // v7.8: an explicitly authored and SUPPORTED counterpress can challenge
  // the central release. It changes the outcome of THIS SAME ball, not the
  // first-ball roll, opponent xG or an independent chance. Without positive
  // scenario evidence the v7.7 release remains untouched.
  const counter = session.causalSecondBallCounterpressVersion === 1
    ? session.opponent?.tacticalBehaviour?.secondBallCounterpress : null;
  const counterSupported = counter?.basis === "authored_scenario" &&
    counter?.evidence === "supported" &&
    counter?.mechanism === "screen_central_connector";
  if (counterSupported) {
    const counterplay = {
      mechanism: "screen_central_connector",
      status: "simulated_supported",
      basis: "authored_scenario_not_observed"
    };
    // A central link can be screened, but only a VERIFIED flank advantage
    // justifies switching the next pass. No tracking positions are inferred.
    // Ties are unknown: never arbitrarily declare a weak defensive flank.
    const wideOptions = [
      { flank: "left", back: choose("LB", ["support_fullback"]),
        winger: choose("LW", ["wide_dribbler", "inverted_winger"]) },
      { flank: "right", back: choose("RB", ["support_fullback"]),
        winger: choose("RW", ["wide_dribbler", "inverted_winger"]) }
    ].filter(option => option.back && option.winger)
      .map(option => ({ ...option,
        fitFloor: Math.min(option.back.matchScore, option.winger.matchScore) }))
      .sort((a, b) => b.fitFloor - a.fitFloor ||
        a.flank.localeCompare(b.flank));
    const eligibleWideReply = finite(profile.widthScore) &&
      profile.widthScore >= 50 && wideOptions.length &&
      (wideOptions.length === 1 ||
        wideOptions[0].fitFloor - wideOptions[1].fitFloor >= 5)
      ? wideOptions[0] : null;
    if (!eligibleWideReply) return {
      status: "blocked_by_counterpress", xgDeltaFor: 0,
      basis: "simulated_counterplay_not_observed",
      counterplay, eventCount: 1,
      steps: [
        { action: "Sekseren sikrer andreballen", playerId: six.playerId,
          roleId: six.roleId, result: "completed" },
        { action: "Motpresset skjermer den sentrale støttepasningen",
          result: "blocked" },
        { action: "Ingen verifisert alternativ kantforbindelse",
          result: "not_verified" }
      ],
      reason: "central_link_blocked_wide_reply_unverified"
    };
    const { back, winger, flank } = eligibleWideReply;
    return {
      status: "wide_reply", basis: "simulated_verified_wide_reply_not_observed",
      // REPLACES the +0.02 central release, never stacks on top of it.
      xgDeltaFor: 0.01, eventCount: 1, counterplay,
      selectedFlank: flank,
      steps: [
        { action: "Sekseren sikrer andreballen", playerId: six.playerId,
          roleId: six.roleId },
        { action: "Backen tilbyr en alternativ støttepasning",
          playerId: back.playerId, roleId: back.roleId },
        { action: "Kantspilleren tar imot og fører angrepet videre",
          playerId: winger.playerId, roleId: winger.roleId }
      ],
      knownMetrics: { buildUpScore: profile.buildUpScore,
        depthScore: profile.depthScore, widthScore: profile.widthScore }
    };
  }
  // A single documented chain earns one small modelled attacking effect.
  // It does not roll a shot, select a scorer or create an independent chance.
  return {
    status: "released", basis: "simulated_role_chain_not_observed",
    xgDeltaFor: 0.02,
    steps: [
      { action: "Sekseren sikrer nedfallsrommet", playerId: six.playerId,
        roleId: six.roleId },
      { action: "Midtbanen gir neste støttepasning", playerId: connector.playerId,
        roleId: connector.roleId },
      { action: "Spissen angriper rommet foran", playerId: runner.playerId,
        roleId: runner.roleId }
    ],
    knownMetrics: { buildUpScore: profile.buildUpScore,
      depthScore: profile.depthScore },
    eventCount: 1
  };
}

const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const round3 = n => Math.round(n * 1000) / 1000;

function distinctSupport(lineup, groups) {
  if (!Array.isArray(lineup)) return null;
  const used = new Set(), selected = [];
  for (const positions of groups) {
    const player = lineup.filter(p => p?.playerId &&
      !used.has(p.playerId) && p.matchFitKnown === true &&
      finite(p.matchScore) && positions.includes(p.position))
      .sort((a,b) => b.matchScore - a.matchScore)[0];
    if (!player) return null;
    used.add(player.playerId);
    selected.push(player);
  }
  return selected;
}


// v7.1 opponent choice: a KNOWN wide-escape route may select the weaker
// VERIFIED defensive flank. The opt-in describes a simulated tactical
// decision, not historical scouting or hidden positional tracking.
// We require both backs and their role fits, so missing data is not treated
// as proof of a defensive weakness. Tied or near-equal fits are neutral.
function selectVerifiedWeakFlank(lineup, profile) {
  if (!Array.isArray(lineup) || !finite(profile?.balanceScore) ||
    !finite(profile?.restDefenseScore)) return null;
  if (!hasVerifiedLineup(lineup)) return null;
  const back = position => {
    const candidates = lineup.filter(player => player?.position === position);
    if (candidates.length !== 1) return null;
    const p = candidates[0];
    return p?.playerId && p.matchFitKnown === true &&
      finite(p.matchScore) && p.matchScore >= 0 && p.matchScore <= 100 &&
      typeof p.roleId === "string" && p.roleId.length ? p : null;
  };
  const left = back("LB");
  const right = back("RB");
  if (!left || !right || left.playerId === right.playerId) return null;
  const leftCovered = left.roleId === "support_fullback";
  const rightCovered = right.roleId === "support_fullback";
  // No evidence of ANY supported wide cover: do not rank two unknown gaps.
  if (!leftCovered && !rightCovered) return null;
  if (leftCovered !== rightCovered) return {
    flank: leftCovered ? "right" : "left",
    reason: "verified_role_coverage_gap",
    basis: "known_formation_roles_and_fit"
  };
  // A 5-point game-model threshold avoids arbitrary switches on tiny fit
  // differences. Ratings remain role-match evidence, not measured speed.
  if (Math.abs(left.matchScore - right.matchScore) < 5) return null;
  return {
    flank: left.matchScore < right.matchScore ? "left" : "right",
    reason: "weaker_documented_role_fit",
    basis: "known_formation_roles_and_fit"
  };
}


// v7.2: an opponent may CHOOSE only among explicitly supplied, independently
// verified available outlets. Neither generic possession ratings nor the
// defending XI create an attacking route. Each candidate uses the existing
// single cover gate; unknown evidence or near-ties yield no inferred route.
const VERIFIED_OUTLETS = new Set(["third_man", "switch_play", "direct"]);
function selectVerifiedWeakOutlet(shape, lineup, profile, includeDefenderEvidence = false, managerCounter = null) {
  const candidates = shape?.pressEscapeCandidateRoutes;
  if (shape?.pressEscape !== "supported" ||
    shape?.pressEscapeRoutePolicy !== "weakest_verified_cover" ||
    !Array.isArray(candidates) || candidates.length < 2 || candidates.length > 3 ||
    candidates.some(route => !VERIFIED_OUTLETS.has(route)) ||
    new Set(candidates).size !== candidates.length ||
    !Array.isArray(lineup)) return null;

  const flank = candidates.includes("switch_play")
    ? selectVerifiedWeakFlank(lineup, profile) : null;
  // A wide target with unknown left/right cover cannot be fairly compared
  // against centrally named outlets.
  if (candidates.includes("switch_play") && !flank) return null;
  const verified = [];
  for (const route of candidates) {
    const target = route === "switch_play" ? flank.flank : null;
    const reply = defensiveReplyForPressExit(
      route, lineup, profile, "preflight", target);
    if (!reply || reply.roleReadiness === "unknown") return null;
    const cover = routeCoverEvidence(
      route, "supported", lineup, profile, target, null);
    verified.push({
      route, targetFlank: target,
      roleReadiness: reply.roleReadiness,
      coverAdjustment: round3(cover.adjustment),
      // v7.3 snapshots exactly the defender evidence used for this candidate.
      // Earlier v7.2 sessions keep their original payload.
      ...(includeDefenderEvidence ? {
        defenders: reply.evidence.supportingPlayerIds.map(playerId => {
          const player = lineup.find(entry => entry.playerId === playerId);
          return {
            playerId, position: player.position, roleId: player.roleId,
            matchScore: player.matchScore
          };
        })
      } : {})
    });
  }
  // v7.4: manager may redistribute an ALREADY EARNED specialist cover term
  // from one documented route to another. No new defensive skill is created:
  // the donor loses exactly what the prioritised route gains. The transfer
  // requires positively verified roles in both corridors and a route the
  // manager explicitly named after an actual executed press escape.
  let adjusted = verified;
  let redistribution = null;
  const focus = managerCounter?.route &&
    verified.find(item => item.route === managerCounter.route);
  if (focus?.roleReadiness === "supported_by_roles" &&
    includeDefenderEvidence) {
    const donor = [...verified]
      .filter(item => item.route !== focus.route &&
        item.roleReadiness === "supported_by_roles")
      .sort((a, b) => b.coverAdjustment - a.coverAdjustment ||
        a.route.localeCompare(b.route))[0];
    const transferred = donor ? round3(Math.min(0.017,
      0.03 - focus.coverAdjustment, donor.coverAdjustment)) : 0;
    if (transferred >= 0.001) {
      adjusted = verified.map(item => item.route === focus.route
        ? { ...item, coverAdjustment: round3(item.coverAdjustment + transferred) }
        : item.route === donor.route
          ? { ...item, coverAdjustment: round3(item.coverAdjustment - transferred) }
          : item);
      redistribution = {
        status: "redistributed", prioritisedRoute: focus.route,
        exposedRoute: donor.route, transfer: transferred,
        sourceSegment: managerCounter.sourceSegment,
        basis: "manager_reallocation_of_existing_verified_cover"
      };
    }
  }

  // Least protected FIRST, with a 0.008 probability-point separation
  // between the two weakest lanes. This is an explicit model threshold,
  // never observed opponent intelligence. Identical / near-tied routes
  // remain unknown rather than being selected by array order.
  const sorted = [...adjusted].sort((a, b) =>
    a.coverAdjustment - b.coverAdjustment || a.route.localeCompare(b.route));
  if (sorted[1].coverAdjustment - sorted[0].coverAdjustment < 0.008) return null;
  return {
    route: sorted[0].route,
    flankChoice: sorted[0].route === "switch_play" ? flank : null,
    candidates: adjusted, redistribution,
    basis: "authored_available_routes_and_verified_defensive_roles"
  };
}



// Only an already PLAYED, unsuccessful press can inform a new tactical
// manager instruction. Recovered balls do not expose a route, and older
// matches without verified individual snapshots cannot unlock this choice.
export function getManagerPressCounterOptions(session) {
  if (session?.causalManagerPressCounterVersion !== 1 ||
    session?.causalOpponentSequenceVersion !== 1 ||
    session?.causalOpponentRouteAdaptationVersion !== 1 ||
    !/^event_\d+$/.test(session?.phase || "")) return null;
  const behaviour = session.opponent?.tacticalBehaviour;
  const known = behaviour?.pressEscapeCandidateRoutes;
  if (behaviour?.pressEscape !== "supported" ||
    behaviour.pressEscapeRoutePolicy !== "weakest_verified_cover" ||
    !Array.isArray(known) || known.length < 2 ||
    known.length > 3 || new Set(known).size !== known.length ||
    known.some(route => !VERIFIED_OUTLETS.has(route)) ||
    Object.prototype.hasOwnProperty.call(behaviour, "pressEscapeRoute") ||
    Object.prototype.hasOwnProperty.call(behaviour, "pressEscapeTargetFlank") ||
    behaviour.pressEscapeTiming != null ||
    behaviour.pressEscapeActionSequence != null) return null;
  const last = (Array.isArray(session.timeline) ? session.timeline : [])
    .at(-1);
  const phase = last?.tacticalPhase;
  const adaptation = phase?.evidence?.opponentRouteAdaptation;
  if (!Number.isInteger(last?.segment) ||
    phase?.situation !== "our_press_vs_opponent_build_up" ||
    phase.status === "regain" || adaptation?.status !== "selected" ||
    !known.includes(adaptation.selectedRoute) ||
    !Array.isArray(adaptation.candidates) ||
    adaptation.candidates.length !== known.length ||
    !known.every(route => adaptation.candidates.some(item => item.route === route)) ||
    !adaptation.candidates.every(item =>
      Array.isArray(item.defenders) && item.defenders.length > 0 &&
      item.defenders.every(defender => defender?.playerId &&
        Number.isFinite(defender.matchScore)))) return null;
  if (session.managerPressCounter?.sourceSegment === last.segment) return null;
  return {
    sourceSegment: last.segment, observedRoute: adaptation.selectedRoute,
    routes: adaptation.candidates
      .filter(item => item.roleReadiness === "supported_by_roles" &&
        Number.isFinite(item.coverAdjustment) &&
        item.coverAdjustment < 0.03 &&
        adaptation.candidates.some(donor =>
          donor.route !== item.route &&
          donor.roleReadiness === "supported_by_roles" &&
          Number.isFinite(donor.coverAdjustment) &&
          donor.coverAdjustment > 0))
      .map(item => item.route)
  };
}

// v7.3 compares ACTUALLY PLAYED press escapes across stored match phases.
// This is an explanation of the already-calculated v7.2 choice, not a
// second probability adjustment, fabricated opponent route or new xG event.
// Only earlier v7.3 phases with the exact player-evidence snapshot qualify.
function opponentPhaseContinuity(session, choice, outcome) {
  const timeline = Array.isArray(session.timeline) ? session.timeline : [];
  const phaseNumber = timeline.length + 1;
  if (outcome === "regain") return {
    status: "press_regained", phaseNumber, currentRoute: choice.route,
    basis: "simulated_route_not_executed"
  };
  const previous = [...timeline].reverse().find(entry => {
    const phase = entry?.tacticalPhase;
    const saved = phase?.evidence?.opponentRouteAdaptation;
    return phase?.situation === "our_press_vs_opponent_build_up" &&
      phase.status !== "regain" && saved?.status === "selected" &&
      Array.isArray(saved.candidates) &&
      saved.candidates.every(candidate => Array.isArray(candidate.defenders));
  });
  if (!previous) return {
    status: "first_executed_route", phaseNumber,
    currentRoute: choice.route,
    basis: "authored_routes_and_current_verified_defenders"
  };
  const prior = previous.tacticalPhase.evidence.opponentRouteAdaptation;
  const coverChanges = choice.candidates.flatMap(candidate => {
    const before = prior.candidates.find(item => item.route === candidate.route);
    if (!before) return [];
    const defendersChanged = JSON.stringify(before.defenders) !==
      JSON.stringify(candidate.defenders);
    const adjustmentChanged = before.coverAdjustment !== candidate.coverAdjustment;
    if (!defendersChanged && !adjustmentChanged) return [];
    return [{
      route: candidate.route,
      previousAdjustment: before.coverAdjustment,
      currentAdjustment: candidate.coverAdjustment,
      defendersChanged,
      ...(defendersChanged ? {
        previousDefenders: before.defenders,
        currentDefenders: candidate.defenders
      } : {})
    }];
  });
  return {
    status: prior.selectedRoute === choice.route ? "held_route" : "switched_route",
    phaseNumber,
    previousPhaseNumber: previous.segment + 1,
    previousRoute: prior.selectedRoute,
    currentRoute: choice.route,
    coverChanges,
    // These snapshots show correlations, never claim measured opponent intent.
    basis: "simulated_phase_comparison_of_verified_cover"
  };
}

// A documented ball-near counterpress can challenge a newly won ball.
 // Split the existing regain interval into retained and lost outcomes, rather
 // than creating a second possession, random draw or xG event.
function resolveRegainCounterpress(session, shape, profile, pressResult, pressProbability) {
  if (session.causalRegainCounterpressVersion !== 1 ||
      shape?.counterpressAfterLoss !== "ball_near_collective") return null;
  const buildUp = profile?.buildUpScore, balance = profile?.balanceScore;
  const groups=[["DM", "CM"], ["LB", "RB", "WB", "LW", "RW"], ["ST", "AM"]];
  const responsibility=resolvePhaseRegainSupport(session,groups);
  const support=responsibility?.players||distinctSupport(session.lineupSnapshot,groups);
  if (![buildUp,balance].every(v=>finite(v)&&v>=0&&v<=100) ||
      !support || !support.every(p=>p.matchScore>=0&&p.matchScore<=100)) return null;
  const avg = support.reduce((sum,p)=>sum+p.matchScore,0)/support.length;
  const workload = opponentPressWorkload(session);
  const releaseProbability = clamp((workload?.adjustment || 0) + 0.62 + (buildUp-65)*0.004 +
    (balance-65)*0.003 + (avg-65)*0.003,0.12,0.88);
  const conditionalRoll = clamp(pressResult,0,0.999999999)/pressProbability;
  const retained = conditionalRoll < releaseProbability;
  return {
    status: retained ? "released" : "regain_lost",
    mechanism: "ball_near_collective",
    basis: "sourced_pattern_bounded_game_heuristic_not_observed",
    ...(responsibility?{phaseResponsibility:responsibility}:{}),
    conditionalReleaseProbability: round3(releaseProbability),
    retainedRegainProbability: round3(pressProbability*releaseProbability),
    extraRandomDraws: 0, eventCount: 1,
    ...(workload ? { opponentPressWorkload: workload } : {}),
    support: support.map(({playerId,position,roleId,matchScore})=>({playerId,position,roleId,matchScore})),
    steps: [
      { action:"Vi vinner ballen", result:"completed" },
      { action:"Motstanderen presser ballvinneren og begrenser støttepasningene", result:"simulated_available" },
      { action:"Sentralt støtteledd, bredde og fremre mottaker tilbyr utvei", result:retained?"completed":"blocked" },
      { action:retained?"Vi beholder ballen og kan angripe":"Motstanderen vinner ballen tilbake", result:"completed" }
    ]
  };
}

// A controlled simulated regain already belongs to the press phase.
// Explicit, period-scoped authored cues describe available routes, not
// historical opponent tracking. Never infer space from formation or fit.
// No roll and no new xG: the existing regain price is retained for a
// forward attempt or removed when the safe choice is to keep possession.
export function resolveOwnRegainTransition(session, route, outcome, regainCounterpress) {
  if (session?.causalOwnRegainTransitionVersion !== 1 || outcome !== "regain" ||
      !hasVerifiedLineup(session.lineupSnapshot) || session.lineupSnapshot.length !== 11) return null;
  const shape=session.opponent?.tacticalBehaviour;
  if (shape?.counterpressAfterLoss === "ball_near_collective" &&
      regainCounterpress?.status !== "released") return null;
  const cue=shape?.ownRegainTransition;
  const period=Array.isArray(session.timeline)?session.timeline.length:0;
  if (cue?.basis !== "authored_scenario" || cue.evidence !== "supported" ||
      cue.route !== route || cue.period !== period ||
      !["open","closed"].includes(cue.forwardAccess) ||
      !["available","blocked"].includes(cue.forwardSupport) ||
      cue.retentionAccess !== "available" ||
      typeof cue.supportPlayerId !== "string" || typeof cue.runnerPlayerId !== "string" ||
      cue.supportPlayerId === cue.runnerPlayerId) return null;
  const support=session.lineupSnapshot.find(p=>p.playerId===cue.supportPlayerId);
  const runner=session.lineupSnapshot.find(p=>p.playerId===cue.runnerPlayerId);
  if (!support || !runner ||
      !["DM","CM","AM","LB","RB","WB"].includes(support.position) ||
      !["ST","LW","RW","AM"].includes(runner.position)) return null;
  // Known selected roles are not a proof of spatial access; that comes
  // solely from the explicit scenario cue. No player strength is inferred.
  const decision=cue.forwardAccess==="open"&&cue.forwardSupport==="available"
    ?"counterattack":"retain";
  const transition = {decision,basis:"authored_scenario_simulated_regain_not_observed",
    route,period,forwardAccess:cue.forwardAccess,forwardSupport:cue.forwardSupport,
    retentionAccess:cue.retentionAccess,supportPlayerId:support.playerId,
    runnerPlayerId:runner.playerId,extraRandomDraws:0,eventCount:1,
    step:{action:decision==="counterattack"
      ?"Vi velger fremoverhandling etter kontrollert gjenvinning; rom og støtte er tilgjengelig i scenarioet."
      :"Vi beholder ballen via tilgjengelig støtte; gjennombruddsveien eller fremre støtte er stengt.",
      result:decision==="counterattack"?"simulated_available":"retained"}};
  const localCounter=session.causalLocalCounterOverloadVersion===1
    ? resolveLocalCounterOverload(session.lineupSnapshot,cue,transition) : null;
  if(!localCounter)return transition;
  const selected=localCounter.decision==="counterattack";
  return {...transition,decision:localCounter.decision,
    ...(selected?{runnerPlayerId:localCounter.selectedRunnerPlayerId}:{}),
    localCounter,
    step:{action:selected
      ?"Vi velger en tilgjengelig fremre mottaker i det beskrevne kontringsovertallet."
      :"Innhenting, markering eller stengte pasningsbaner fjerner fremre utvei; vi beholder ballen via støtte.",
      result:selected?"simulated_available":"retained"}};
}

// One tactical decision within the existing collective press. No extra
// draw, spatial claim or individual skill inferred from an assigned role.
export function resolveFirstDefenderDecision(session, route, counter, escapeEvidence, players, cover, targetFlank, pressProbability, containment) {
  if (session?.causalFirstDefenderDecisionVersion !== 1 ||
      !["front_press","midfield_trap"].includes(route) ||
      !["third_man","switch_play"].includes(counter) || escapeEvidence !== "supported" ||
      !hasVerifiedLineup(session.lineupSnapshot) ||
      session.opponent?.tacticalBehaviour?.pressEscapeTiming != null ||
      session.opponent?.tacticalBehaviour?.pressEscapeActionSequence != null) return null;
  const score = session.score;
  if (!finite(score?.for) || !finite(score?.against) ||
      score.for < 0 || score.against < 0 || score.for < score.against) return null;
  const first = players[0];
  if (!first || first.position !== "ST" || first.roleId !== "pressing_forward" ||
      first.matchScore < 65) return null;
  const reply = defensiveReplyForPressExit(counter, session.lineupSnapshot,
    session.teamFitSnapshot?.tacticalProfile, "preflight", targetFlank);
  const ids = reply?.evidence?.supportingPlayerIds;
  if (reply?.roleReadiness !== "supported_by_roles" || !Array.isArray(ids) || !ids.length ||
      !finite(cover.weakestCoverFit) || cover.weakestCoverFit < 45 || cover.weakestCoverFit >= 65) return null;
  // Sacrifice some immediate regain probability for time to reorganise.
  // These bounded numbers are provisional game heuristics, not measured
  // delays. Only select delay if total escape risk actually decreases.
  const delayedPress = clamp(pressProbability - 0.08, 0.12, 0.85);
  const delayedContainment = clamp(containment + 0.14, 0.12, 0.88);
  const pressEscape = (1 - pressProbability) * (1 - containment);
  const delayEscape = (1 - delayedPress) * (1 - delayedContainment);
  if (!(delayedPress < pressProbability && delayEscape < pressEscape)) return null;
  return {choice:"delay", firstDefenderId:first.playerId, supportingPlayerIds:ids,
    coverFit:cover.weakestCoverFit, pressProbability:delayedPress, containmentProbability:delayedContainment,
    immediatePress:{regainProbability:round3(pressProbability),containmentProbability:round3(containment),escapeProbability:round3(pressEscape)},
    delay:{regainProbability:round3(delayedPress),containmentProbability:round3(delayedContainment),escapeProbability:round3(delayEscape)},
    basis:"simulated_role_fit_tradeoff_not_measured_position_or_time"};
}

// Steering is an attempt to influence a known opponent choice, not a claim
// that an open corridor can be inferred from static formations. Reserve a
// portion of the existing failed-press roll for a successful steering action.
export function resolveFirstDefenderSteering(session, route, routeChoice, players, profile, pressure, baseContainment) {
  if (session?.causalFirstDefenderSteeringVersion !== 1 ||
      !["front_press","midfield_trap"].includes(route) || !routeChoice ||
      routeChoice.redistribution || session.managerPressCounter ||
      !hasVerifiedLineup(session.lineupSnapshot) ||
      !finite(pressure) || !finite(baseContainment)) return null;
  const shape = session.opponent?.tacticalBehaviour;
  if (shape?.pressEscape !== "supported" || shape.pressEscapeTiming != null ||
      shape.pressEscapeActionSequence != null || shape.pressEscapeTargetPolicy != null ||
      shape.keeperBuildUpPattern != null) return null;
  const candidates = routeChoice.candidates;
  if (!Array.isArray(candidates) || candidates.length !== 2 ||
      !["third_man","switch_play"].every(r=>candidates.some(c=>c.route===r)) ||
      candidates.some(c=>c.roleReadiness!=="supported_by_roles" || !finite(c.coverAdjustment))) return null;
  const first = players[0];
  if (first?.roleId !== "pressing_forward" || first.position !== "ST" || first.matchScore < 75 ||
      !Array.isArray(first.sourcedDefensiveReactionSkills) ||
      !first.sourcedDefensiveReactionSkills.some(s=>["positioning","anticipation","game_reading","defensive_reading"].includes(s))) return null;
  const original = candidates.find(c=>c.route===routeChoice.route);
  const target = candidates.find(c=>c.route!==routeChoice.route);
  if (!original || !target || target.coverAdjustment-original.coverAdjustment < 0.015) return null;
  const originalCover = routeCoverEvidence(original.route,"supported",session.lineupSnapshot,profile,original.targetFlank,null);
  const targetCover = routeCoverEvidence(target.route,"supported",session.lineupSnapshot,profile,target.targetFlank,null);
  // Leave the separately modelled weak-cover delay decision intact.
  if (!finite(originalCover.weakestCoverFit) || originalCover.weakestCoverFit < 65 ||
      !finite(targetCover.weakestCoverFit) || targetCover.weakestCoverFit <= originalCover.weakestCoverFit) return null;
  const steerProbability=clamp(0.55+(first.matchScore-75)*0.008,0.55,0.75);
  const regainProbability=clamp(pressure-0.01,0.12,0.85);
  const oldContainment=clamp(baseContainment+originalCover.adjustment,0.12,0.88);
  const newContainment=clamp(baseContainment+targetCover.adjustment,0.12,0.88);
  const originalRisk=(1-pressure)*(1-oldContainment);
  const steeringRisk=(1-regainProbability)*(1-(steerProbability*newContainment+(1-steerProbability)*oldContainment));
  if (!(regainProbability<pressure && steeringRisk<originalRisk)) return null;
  return {firstDefenderId:first.playerId, originalRoute:original.route,
    targetRoute:target.route,targetFlank:target.targetFlank,
    originalCoverFit:originalCover.weakestCoverFit,targetCoverFit:targetCover.weakestCoverFit,
    regainProbability,conditionalSteeringProbability:steerProbability,
    immediateEscapeProbability:round3(originalRisk),steeringEscapeProbability:round3(steeringRisk),
    basis:"simulated_steering_of_two_known_outlets_not_measured_body_orientation"};
}

// Explicit first-contact cue in a synthetic/authored phase. Do not infer a
// loose touch, open passing lane or opponent orientation from fit scores.
export function resolveFirstDefenderDuel(session, route, counter, escapeEvidence, players, cover, pressProbability, containment) {
  if (session?.causalFirstDefenderDuelVersion!==1 ||
      !["front_press","midfield_trap"].includes(route) ||
      counter!=="third_man" || escapeEvidence!=="supported" ||
      !hasVerifiedLineup(session.lineupSnapshot) ||
      !finite(pressProbability)||!finite(containment)) return null;
  const shape=session.opponent?.tacticalBehaviour;
  const cue=shape?.firstDefenderDuel;
  if (cue?.basis!=="authored_scenario" || cue.route!==counter ||
      shape.pressEscapeRoute!==counter || shape.pressEscapeTiming!=null ||
      shape.pressEscapeActionSequence!=null || shape.pressEscapeCandidateRoutes!=null ||
      !["loose_touch","exposed_passing_lane","controlled_touch"].includes(cue.signal)) return null;
  const first=players[0];
  if (!first || first.playerId!==cue.firstDefenderId || first.position!=="ST" ||
      first.roleId!=="pressing_forward" || first.matchScore<65 ||
      !finite(cover.weakestCoverFit)||cover.weakestCoverFit<45) return null;
  const score=session.score;
  if(!finite(score?.for)||!finite(score?.against)||score.for<0||score.against<0) return null;
  const skills=Array.isArray(first.sourcedDefensiveReactionSkills)?first.sourcedDefensiveReactionSkills:[];
  const reply=defensiveReplyForPressExit(counter,session.lineupSnapshot,session.teamFitSnapshot?.tacticalProfile,"preflight");
  if(reply?.roleReadiness!=="supported_by_roles")return null;
  // Alternative allocations of the EXISTING two probability gates.
  // A failed tackle leaves more space than a failed interception. Waiting
  // sacrifices immediate regains for containment. Numbers are game policy.
  const candidate=(choice,dp,dc)=>{
    const p=clamp(pressProbability+dp,.12,.85),q=clamp(containment+dc,.12,.88);
    return {choice,regainProbability:p,containmentProbability:q,escapeProbability:(1-p)*(1-q)};
  };
  const baseline=candidate("collective_press",0,0);
  const options=[baseline];
  if(score.for>=score.against)
    options.push(candidate("hold_position",-.08,.14));
  if(cover.weakestCoverFit>=65&&first.matchScore>=75&&cue.signal==="loose_touch"&&skills.includes("tackling"))
    options.push(candidate("tackle",.09,-.06));
  if(cover.weakestCoverFit>=65&&first.matchScore>=75&&cue.signal==="exposed_passing_lane"&&
      skills.includes("positioning")&&skills.some(s=>["anticipation","game_reading","defensive_reading"].includes(s)))
    options.push(candidate("intercept",.06,-.025));
  // On a documented attacking cue consider the corresponding intervention
  // only if its total breach risk does not rise (or chasing a goal).
  // Otherwise prefer conservative containment if that lowers breach risk.
  const proactive=options.find(o=>["tackle","intercept"].includes(o.choice)&&
    o.regainProbability>baseline.regainProbability&&
    (score.for<score.against||o.escapeProbability<=baseline.escapeProbability));
  const hold=options.find(o=>o.choice==="hold_position"&&o.regainProbability<baseline.regainProbability&&o.escapeProbability<baseline.escapeProbability);
  const chosen=proactive||hold;
  if(!chosen)return null;
  return {...chosen,signal:cue.signal,firstDefenderId:first.playerId,
    supportingPlayerIds:reply.evidence.supportingPlayerIds,
    alternatives:options.map(o=>({...o,regainProbability:round3(o.regainProbability),
      containmentProbability:round3(o.containmentProbability),escapeProbability:round3(o.escapeProbability)})),
    basis:"authored_cue_and_sourced_role_tradeoff_not_observed"};
}

// Press triggers describe a joint cue and a limited response window, not
// an individual tackle. Inputs are authored scenarios, never inferred from
// opponent style scores or a player's nominal position.
const COLLECTIVE_PRESS_SIGNALS=Object.freeze({
  loose_touch:"Løs førsteberøring",
  backward_pass:"Bakoverpasning",
  back_to_goal:"Feilvendt mottaker",
  aerial_ball:"Luftball før mottak"
});

export function resolveCollectivePressTrigger(session,route,counter,escapeEvidence,players,cover,pressProbability) {
  if(session?.causalCollectivePressTriggerVersion!==1||route!=="midfield_trap"||
    counter!=="third_man"||escapeEvidence!=="supported"||
    !hasVerifiedLineup(session.lineupSnapshot)||!finite(pressProbability)||
    !finite(cover.weakestCoverFit)||cover.weakestCoverFit<45)return null;
  const shape=session.opponent?.tacticalBehaviour;
  const cue=shape?.collectivePressTrigger;
  if(cue?.basis!=="authored_scenario"||cue.route!==counter||
    shape.pressEscapeRoute!==counter||shape.pressEscapeTiming!=null||
    shape.pressEscapeActionSequence!=null||shape.pressEscapeCandidateRoutes!=null||
    shape.firstDefenderDuel!=null||session.managerPressCounter||
    !Object.prototype.hasOwnProperty.call(COLLECTIVE_PRESS_SIGNALS,cue.signal)||
    !finite(cue.windowSeconds)||cue.windowSeconds<=0||cue.windowSeconds>10)return null;
  const first=players[0];
  // One explicitly identified press midfielder, already present in the
  // defensive reply. Do not assume the best-rated player is the nearest.
  const reply=defensiveReplyForPressExit(counter,session.lineupSnapshot,
    session.teamFitSnapshot?.tacticalProfile,"preflight");
  const supporter=session.lineupSnapshot.find(p=>p.playerId===cue.supportDefenderId);
  if(first?.position!=="ST"||first.roleId!=="pressing_forward"||
    first.playerId!==cue.firstDefenderId||first.matchScore<65||
    !supporter||supporter.roleId!=="pressing_midfielder"||
    !reply?.evidence?.thirdRunnerTrackedBy?.includes(supporter.playerId)||
    reply.roleReadiness!=="supported_by_roles"||
    supporter.playerId===first.playerId||supporter.matchScore<45)return null;
  const responses=cue.responsesByPlayerId;
  if(!responses||typeof responses!=="object"||Array.isArray(responses)||
    Object.keys(responses).length!==2)return null;
  const timings=[];
  for(const id of [first.playerId,supporter.playerId]){
    const r=Object.prototype.hasOwnProperty.call(responses,id)?responses[id]:null;
    if(!r||!finite(r.recognitionSeconds)||r.recognitionSeconds<0||r.recognitionSeconds>10||
      !finite(r.movementSeconds)||r.movementSeconds<0||r.movementSeconds>10)return null;
    // Reuse the established skill-timing model, not a second skills bonus.
    const adjusted=sourcedDefensiveTaskTiming(id,session.lineupSnapshot,r.recognitionSeconds,r.movementSeconds);
    const arrival=adjusted.recognitionSeconds+adjusted.moveSeconds;
    timings.push({playerId:id,arrivalSeconds:round3(arrival),secondsSaved:adjusted.secondsSaved,
      skills:adjusted.skills,onTime:arrival<=cue.windowSeconds});
  }
  const coordinated=timings.every(t=>t.onTime);
  // An on-time coordinated press keeps the existing press probability.
  // Missing the window forfeits a bounded part of that existing opportunity.
  // No extra xG, no independent duel or aerial-win probability.
  const adjustedProbability=coordinated?pressProbability:clamp(pressProbability-.08,.12,.85);
  return {signal:cue.signal,label:COLLECTIVE_PRESS_SIGNALS[cue.signal],
    status:coordinated?"coordinated":"missed_window",windowSeconds:cue.windowSeconds,
    firstDefenderId:first.playerId,supportDefenderId:supporter.playerId,
    timings,baselineProbability:round3(pressProbability),pressProbability:adjustedProbability,
    basis:"authored_collective_cue_and_response_window_not_observed"};
}

// Rest press is a temporary block decision, not a permanent plan switch.
// No new fitness state: use existing minutes/freshness and executed phases.
export function resolveCollectiveRestPress(session,route,counter,escapeEvidence,players,cover,pressProbability,containment) {
  if(session?.causalCollectiveRestPressVersion!==1||
    !["front_press","midfield_trap"].includes(route)||
    !["third_man","switch_play"].includes(counter)||escapeEvidence!=="supported"||
    !hasVerifiedLineup(session.lineupSnapshot)||!finite(pressProbability)||!finite(containment)||
    !finite(cover.weakestCoverFit)||cover.weakestCoverFit<65||
    session.managerPressCounter)return null;
  const shape=session.opponent?.tacticalBehaviour;
  if(shape?.pressEscapeTiming!=null||shape?.pressEscapeActionSequence!=null||
    shape?.firstDefenderDuel!=null||shape?.collectivePressTrigger!=null||
    shape?.keeperBuildUpPattern!=null)return null;
  const score=session.score,profile=session.teamFitSnapshot?.tacticalProfile;
  if(!finite(score?.for)||!finite(score?.against)||score.for<=score.against||score.against<0||
    !finite(profile?.balanceScore)||profile.balanceScore<70||
    !finite(profile?.restDefenseScore)||profile.restDefenseScore<70)return null;
  const history=session.timeline;
  if(!Array.isArray(history)||history.length<2)return null;
  const last=history.slice(-2);
  const activeIds=players.map(p=>p.playerId);
  if(!last.every((p,i)=>p?.segment===history.length-2+i&&
    finite(p.range?.from)&&finite(p.range?.to)&&p.range.from>=1&&p.range.to<=90&&p.range.to>=p.range.from&&
    finite(p.expectedGoals?.for)&&finite(p.expectedGoals?.against)&&
    p.tacticalPhase?.situation==="our_press_vs_opponent_build_up"&&
    p.tacticalPhase.route===route&&
    ["regain","regain_lost","contained","escaped"].includes(p.tacticalPhase.status)&&
    !p.tacticalPhase.evidence?.restPress&&
    Array.isArray(p.tacticalPhase.evidence?.support)&&
    p.tacticalPhase.evidence.support.filter(s=>activeIds.includes(s.playerId)).length>=2)||
    last[0].range.to>=last[1].range.from)return null;
  const minute=last[1].range.to;
  if(minute<45||minute>=90||
    !players.every(p=>finite(p.startFreshness)&&p.startFreshness>=0&&p.startFreshness<=100&&
      finite(p.onFrom)&&p.onFrom>=0&&p.onFrom<=minute))return null;
  const tiredness=players.map(p=>({playerId:p.playerId,minutes:minute-p.onFrom,
    tiredness:round3(tirednessOf(p,minute))}));
  const average=tiredness.reduce((sum,p)=>sum+p.tiredness,0)/tiredness.length;
  if(average<.35)return null;
  // A protected block gives up early regains and has one containment gate.
  // Only use if the modeled risk of conceding a breakthrough is no higher.
  // The .18 transfer represents a lower, compact block in the game, NOT
  // measured recovery, intensity or a permanent increase in player stamina.
  const block=clamp(containment+.18,.12,.88);
  const activeRisk=(1-pressProbability)*(1-containment);
  const blockRisk=1-block;
  if(blockRisk>activeRisk)return null;
  return {choice:"rest_press",minute,activeSegments:last.map(p=>p.segment),
    tiredness,averageTiredness:round3(average),regainProbability:0,
    containmentProbability:block,activeEscapeProbability:round3(activeRisk),
    blockEscapeProbability:round3(blockRisk),basis:"completed_simulated_press_periods_and_existing_tiredness"};
}

// False pressing invites a central pass without assuming the opponent
// accepts it. Use one existing draw for the invitation and initial regain.
export function resolveFalsePress(session,route,counter,escapeEvidence,players,cover,pressProbability,containment,draw) {
  if(session?.causalFalsePressVersion!==1||route!=="midfield_trap"||
    counter!=="third_man"||escapeEvidence!=="supported"||
    !hasVerifiedLineup(session.lineupSnapshot)||!finite(cover.weakestCoverFit)||
    cover.weakestCoverFit<70||!finite(draw)||!finite(pressProbability)||!finite(containment)||
    session.managerPressCounter)return null;
  const shape=session.opponent?.tacticalBehaviour;
  const cue=shape?.falsePress;
  if(cue?.basis!=="authored_scenario"||cue.route!==counter||
    cue.invitedPass!=="central_receiver"||shape.pressEscapeRoute!==counter||
    shape.pressEscapeTiming!=null||shape.pressEscapeActionSequence!=null||
    shape.pressEscapeCandidateRoutes!=null||shape.firstDefenderDuel!=null||
    shape.collectivePressTrigger!=null||shape.keeperBuildUpPattern!=null||
    !Array.isArray(cue.opponentAlternatives)||cue.opponentAlternatives.length!==2||
    !["accept","recycle"].every(x=>cue.opponentAlternatives.includes(x))||
    !finite(cue.acceptanceProbability)||cue.acceptanceProbability<.2||cue.acceptanceProbability>.9)return null;
  const score=session.score;
  if(!finite(score?.for)||!finite(score?.against)||score.for<score.against||score.against<0)return null;
  const first=players[0],reply=defensiveReplyForPressExit(counter,session.lineupSnapshot,
    session.teamFitSnapshot?.tacticalProfile,"preflight");
  const second=session.lineupSnapshot.find(p=>p.playerId===cue.supportDefenderId);
  const reads=p=>Array.isArray(p?.sourcedDefensiveReactionSkills)&&
    p.sourcedDefensiveReactionSkills.some(s=>["anticipation","game_reading","defensive_reading"].includes(s));
  if(first?.playerId!==cue.firstDefenderId||first.position!=="ST"||
    first.roleId!=="pressing_forward"||first.matchScore<75||!reads(first)||
    second?.roleId!=="pressing_midfielder"||second.matchScore<70||!reads(second)||
    first.playerId===second.playerId||reply?.roleReadiness!=="supported_by_roles"||
    !reply.evidence.thirdRunnerTrackedBy.includes(second.playerId))return null;
  // Conditional gain if the trap is accepted, at the cost of exposed space.
  // The invitation's probability is explicitly authored, not inferred.
  const acceptance=cue.acceptanceProbability;
  const conditionalRegain=clamp(pressProbability+.10,.12,.85);
  const trapContainment=clamp(containment-.10,.12,.88);
  const regain=acceptance*conditionalRegain;
  const escape=acceptance*(1-conditionalRegain)*(1-trapContainment);
  const baselineEscape=(1-pressProbability)*(1-containment);
  if(regain<pressProbability*.65||escape>=baselineEscape)return null;
  return {choice:"false_press",invitedPass:cue.invitedPass,firstDefenderId:first.playerId,
    supportDefenderId:second.playerId,acceptanceProbability:acceptance,
    conditionalRegainProbability:conditionalRegain,regainProbability:regain,
    containmentProbability:trapContainment,baselineEscapeProbability:round3(baselineEscape),
    escapeProbability:round3(escape),opponentDecision:clamp(draw,0,.999999999)<acceptance?"accept":"recycle",
    basis:"authored_invitation_and_two_opponent_options_not_observed"};
}

// Three explicitly identified representatives of the selected press unit.
// Longitudinal coordinates grow away from OUR goal. Two authored frames
// distinguish compacting/stretching from static compactness, not tracking.
export function resolveTeamLineSpacing(session,route,counter,escapeEvidence,players){
  const shape=session?.opponent?.tacticalBehaviour;
  const cue=shape?.ownTeamLineSpacing;
  const period=Array.isArray(session?.timeline)?session.timeline.length:0;
  if(session?.causalTeamLineSpacingVersion!==1||route!=="midfield_trap"||
    counter!=="third_man"||escapeEvidence!=="supported"||
    !hasVerifiedLineup(session.lineupSnapshot)||session.lineupSnapshot.length!==11||
    !Array.isArray(players)||players.length!==4||
    session.managerPressCounter||shape?.pressEscapeRoute!==counter||
    ["pressEscapeTiming","pressEscapeActionSequence","pressEscapeCandidateRoutes",
      "collectivePressTrigger","firstDefenderDuel","falsePress","collectiveRestPress",
      "firstDefenderDecision","firstDefenderSteering"].some(k=>shape[k]!=null)||
    cue?.basis!=="authored_scenario"||cue.evidence!=="supported"||cue.period!==period||
    cue.route!==route||cue.coordinateFrame!=="own_goal_y0"||
    !finite(cue.pitchLengthMeters)||cue.pitchLengthMeters<90||cue.pitchLengthMeters>120||
    !finite(cue.outletSeconds)||cue.outletSeconds<=0||cue.outletSeconds>20)return null;
  const ids=[players[3]?.playerId,players[2]?.playerId,players[0]?.playerId];
  if(new Set(ids).size!==3||ids.some(id=>!id)||
    cue.defenderId!==ids[0]||cue.midfielderId!==ids[1]||cue.forwardId!==ids[2])return null;
  const limits=cue.limits;
  if(!limits||![limits.maxDefenceMidfield,limits.maxMidfieldAttack,limits.maxTeamLength]
    .every(v=>finite(v)&&v>0&&v<=cue.pitchLengthMeters))return null;
  const frame=f=>{
    if(!f||![f.defenceY,f.midfieldY,f.attackY].every(v=>finite(v)&&v>=0&&v<=cue.pitchLengthMeters))return null;
    const defenceMidfield=f.midfieldY-f.defenceY,midfieldAttack=f.attackY-f.midfieldY,
      teamLength=f.attackY-f.defenceY;
    const gaps=[];
    if(defenceMidfield<0||midfieldAttack<0)gaps.push("line_order");
    if(defenceMidfield>limits.maxDefenceMidfield)gaps.push("defence_midfield");
    if(midfieldAttack>limits.maxMidfieldAttack)gaps.push("midfield_attack");
    if(teamLength>limits.maxTeamLength)gaps.push("team_length");
    return {defenceY:f.defenceY,midfieldY:f.midfieldY,attackY:f.attackY,
      defenceMidfield,midfieldAttack,teamLength,gaps,compact:gaps.length===0};
  };
  if(cue.start?.seconds!==0||cue.outlet?.seconds!==cue.outletSeconds)return null;
  const start=frame(cue.start),outlet=frame(cue.outlet);
  if(!start||!outlet)return null;
  const lengthChange=outlet.teamLength-start.teamLength;
  return {basis:"authored_team_line_spacing_not_tracking",period,route,counter,
    defenderId:ids[0],midfielderId:ids[1],forwardId:ids[2],outletSeconds:cue.outletSeconds,
    limits:{...limits},start,outlet,lengthChange,
    movement:lengthChange<0?"compacting":lengthChange>0?"stretching":"unchanged",
    extraRandomDraws:0,eventCount:1};
}

export function resolveOwnPressAgainstOpponent(session, {
  pressureRoll = Math.random,
  protectionRoll = Math.random
} = {}) {
  if (session?.causalPressingVersion !== 1) return null;
  const id = session.activePlanSnapshot?.id ||
    session.tacticSnapshot?.id || session.selectedTacticId;
  const entry = Object.entries(ROUTES).find(([, config]) => config.plans.includes(id));
  if (!entry) return null;
  const [route, config] = entry;
  const opponent = session.opponent;
  const originalShape = opponent?.tacticalBehaviour;
  // A specifically sourced DIRECT outlet against high press is not evidence
  // of short build-up. Permit that phase without inflating shortBuildUp.
  // Keep this field scoped to front_press; existing live/explicit escape
  // observations take precedence and legacy profiles stay unchanged.
  const scopedDirect = route === "front_press" &&
    originalShape?.highPressEscapeRoute === "direct" &&
    originalShape?.pressEscape == null &&
    originalShape?.pressEscapeRoute == null &&
    originalShape?.pressEscapeCandidateRoutes == null;
  // Helstrup 2023: keeper participates as the fourth build-up player.
  // Scope the known alternatives to high press; never overwrite explicit
  // live escape evidence or assume exact opponent player identities.
  const scopedKeeper = session.causalOpponentKeeperBuildUpVersion === 1 &&
    route === "front_press" && originalShape?.keeperBuildUpPattern === "keeper_back_four" &&
    originalShape.pressEscape == null && originalShape.pressEscapeRoute == null &&
    originalShape.pressEscapeCandidateRoutes == null &&
    originalShape.pressEscapeTargetFlank == null &&
    originalShape.pressEscapeTiming == null && originalShape.pressEscapeActionSequence == null &&
    hasVerifiedLineup(session.lineupSnapshot);
  const frontRoles = scopedKeeper ? session.lineupSnapshot.filter(p =>
    ["ST","LW","RW","AM"].includes(p.position)) : [];
  // Four nominal build-up players versus available forward press roles.
  // This is a bounded structural proxy, not live marking/tracking.
  const keeperModel = scopedKeeper && frontRoles.length >= 2 ? {
    basis:"sourced_keeper_back_four_generic_game_hypothesis_not_observed",
    opponentPlayerId:null,buildUpSlots:4,nominalForwardPressRoles:frontRoles.length,
    pressingPlayers:frontRoles.map(p=>p.playerId),
    pressPenalty:frontRoles.length>=4?0.11:frontRoles.length===3?0.15:0.19,
    availableOutlets:["third_man","direct"]
  } : null;
  const shape = scopedDirect
    ? { ...originalShape, pressEscapeRoute: "direct" }
    : keeperModel ? {...originalShape,pressEscape:"supported",
        pressEscapeCandidateRoutes:keeperModel.availableOutlets,
        pressEscapeRoutePolicy:"weakest_verified_cover"}
    : originalShape;
  const scenario = opponent?.styleTraits?.[config.opponentMetric] ??
    (config.opponentMetric === "transitionThreat" ? opponent?.transitionThreat : null);
  const resistance = opponent?.pressResistance;
  const threat = opponent?.transitionThreat ?? opponent?.styleTraits?.transitionThreat;
  const profile = session.teamFitSnapshot?.tacticalProfile;
  const metrics = config.metrics.map(name => profile?.[name]);
  const restDefense = profile?.restDefenseScore;
  const balance = profile?.balanceScore;
  const pressResponsibility=resolvePhasePressUnit(session,route,config.positions);
  const players=pressResponsibility?.players||distinctSupport(session.lineupSnapshot,config.positions);
  // Do not mistake missing opposition scouting/role fit for a weakness.
  if (!finite(scenario) || (scenario < config.opponentMin && !scopedDirect) ||
    !finite(resistance) || !finite(threat) || !finite(restDefense) ||
    !finite(balance) || !metrics.every(finite) || !players) return null;

  const avgFit = players.reduce((sum, p) => sum + p.matchScore, 0) / players.length;
  const weakestFit = Math.min(...players.map(p => p.matchScore));
  const routePolicyRequested = (session.causalOpponentRouteAdaptationVersion === 1 || Boolean(keeperModel)) &&
    shape?.pressEscapeRoutePolicy === "weakest_verified_cover" &&
    !Object.prototype.hasOwnProperty.call(shape, "pressEscapeRoute") &&
    !Object.prototype.hasOwnProperty.call(shape, "pressEscapeTargetFlank") &&
    shape.pressEscapeTiming == null && shape.pressEscapeActionSequence == null;
  let routeChoice = routePolicyRequested
    ? selectVerifiedWeakOutlet(shape, session.lineupSnapshot, profile,
        session.causalOpponentSequenceVersion === 1,
        session.causalManagerPressCounterVersion === 1
          ? session.managerPressCounter : null) : null;
  let counter = routeChoice?.route || shape?.pressEscapeRoute;
  // Both a known authored outlet and simulated live pressEscape describe
  // one documented route through the press. "isolated" is stronger direct
  // evidence than an older route label; unknown data awards no free bypass.
  const escapeEvidence = resolvePressEscapeEvidence(shape);
  // Input convention: target flank is expressed from OUR defending viewpoint.
  // No guess from a route label or lineup when the destination is unknown.
  const targetFlankInput = opponent?.tacticalBehaviour?.pressEscapeTargetFlank;
  const explicitlyTargeted = counter === "switch_play" &&
    escapeEvidence === "supported" && ["left", "right"].includes(targetFlankInput);
  const hasAuthoredTarget = Object.prototype.hasOwnProperty.call(
    opponent?.tacticalBehaviour || {}, "pressEscapeTargetFlank");
  const adaptationRequested = counter === "switch_play" &&
    escapeEvidence === "supported" && !hasAuthoredTarget &&
    opponent?.tacticalBehaviour?.pressEscapeTargetPolicy === "weakest_verified_flank";
  // An authored timeline or historic timing window must never be silently
  // remapped to a different channel. Authors must explicitly target it.
  const canAdapt = adaptationRequested &&
    opponent?.tacticalBehaviour?.pressEscapeTiming == null &&
    opponent?.tacticalBehaviour?.pressEscapeActionSequence == null;
  let adaptiveChoice = routeChoice?.flankChoice ||
    (canAdapt ? selectVerifiedWeakFlank(session.lineupSnapshot, profile) : null);
  let targetFlank = explicitlyTargeted ? targetFlankInput :
    adaptiveChoice?.flank || null;
  const documentedEscape = escapeEvidence === "supported";
  let pressProbability = clamp(
    0.53 + (avgFit - 65) * 0.004 +
      (Math.min(...metrics) - 65) * 0.003 +
      (weakestFit - 60) * 0.001 -
      (resistance - 70) * 0.004 -
      (documentedEscape ? keeperModel?.pressPenalty ?? 0.15 : 0),
    0.12, 0.85
  );
  const pressResult = Number(pressureRoll());
  if (!finite(pressResult)) return null;
  const preflightContainment = 0.48 + (restDefense - 65) * 0.005 +
    (balance - 65) * 0.002 + (avgFit - 65) * 0.001 - (threat - 70) * 0.004;
  const steering = !keeperModel && resolveFirstDefenderSteering(session, route, routeChoice,
    players, profile, pressProbability, preflightContainment);
  if (steering) {
    pressProbability=steering.regainProbability;
    const normalized=clamp(pressResult,0,0.999999999);
    const redirected=normalized>=pressProbability &&
      (normalized-pressProbability)/(1-pressProbability)<steering.conditionalSteeringProbability;
    steering.result=normalized<pressProbability?"regain_before_outlet":redirected?"redirected":"opponent_keeps_outlet";
    if (redirected) {
      counter=steering.targetRoute;
      targetFlank=steering.targetFlank;
      adaptiveChoice=counter==="switch_play"?selectVerifiedWeakFlank(session.lineupSnapshot,profile):null;
      routeChoice={...routeChoice,route:counter,flankChoice:adaptiveChoice,
        basis:"simulated_first_defender_redirection_between_known_outlets"};
    }
  }
  // Preflight cover is available for the first-defender decision; only a
  // failed press actually uses the containment draw.
  const baseCover = routeCoverEvidence(counter, escapeEvidence,
    session.lineupSnapshot, profile, targetFlank,
    // Explicit aggregate timing retains precedence for older fixtures/saves.
    // A four-action in-match sequence is an alternate, never an extra modifier.
    opponent?.tacticalBehaviour?.pressEscapeTiming ??
      opponent?.tacticalBehaviour?.pressEscapeActionSequence,
      session.causalDefensiveTriangleVersion===1);
  // One single existing specialist cover gate. Its redistributed amount is
  // taken from the OTHER candidate, never stacked onto this outcome.
  const selectedCover = routeChoice?.redistribution
    ? routeChoice.candidates.find(candidate => candidate.route === counter)
    : null;
  const cover = selectedCover
    ? { ...baseCover, adjustment: selectedCover.coverAdjustment }
    : baseCover;
  // v7.6: a direct ball can be won in the first duel OR recovered as a
  // second ball. The existing protection roll resolves both stages: never
  // create another random draw or another xG event. The already earned
  // specialist cover term is split into first-duel and second-ball protection.
  // An explicitly AUTHORED coordinated opponent support contests HALF of
  // that term (game heuristic, not a claim of observed opponent skills).
  // Unknown scouting/roles and pre-v7.6 saves are completely unchanged.
  const directReply = counter === "direct" && documentedEscape
    ? defensiveReplyForPressExit(counter, session.lineupSnapshot,
      profile, "preflight", targetFlank) : null;
  const traceDirectSecondBall = session.causalDirectSecondBallVersion === 1 &&
    counter === "direct" && documentedEscape &&
    directReply?.roleReadiness === "supported_by_roles";
  const coordinatedSecondBall = traceDirectSecondBall &&
    shape?.directSecondBall?.basis === "authored_scenario" &&
    shape.directSecondBall.opponentSupport === "coordinated";
  const contestedCover = coordinatedSecondBall
    ? round3(cover.adjustment / 2) : 0;
  let appliedCover = contestedCover
    ? { ...cover, adjustment: round3(cover.adjustment - contestedCover) }
    : cover;
  const firstBallContainment = clamp(
    0.48 + (restDefense - 65) * 0.005 +
      (balance - 65) * 0.002 +
      (avgFit - 65) * 0.001 -
      (threat - 70) * 0.004, 0.12, 0.88
  );
  let containment = clamp(
    0.48 + (restDefense - 65) * 0.005 +
      (balance - 65) * 0.002 +
      (avgFit - 65) * 0.001 -
      (threat - 70) * 0.004 +
      appliedCover.adjustment, 0.12, 0.88
  );
  const falsePress=!steering&&!keeperModel&&!routeChoice&&
    resolveFalsePress(session,route,counter,escapeEvidence,players,appliedCover,pressProbability,containment,pressResult);
  const recycled=falsePress?.opponentDecision==="recycle";
  if(falsePress){pressProbability=falsePress.regainProbability;containment=falsePress.containmentProbability;}
  const restPress=!falsePress&&!steering&&!keeperModel&&!routeChoice?.redistribution&&
    resolveCollectiveRestPress(session,route,counter,escapeEvidence,players,appliedCover,pressProbability,containment);
  if(restPress){pressProbability=0;containment=restPress.containmentProbability;}
  const trigger=!falsePress&&!restPress&&!steering&&!keeperModel&&!routeChoice&&
    resolveCollectivePressTrigger(session,route,counter,escapeEvidence,players,appliedCover,pressProbability);
  if(trigger)pressProbability=trigger.pressProbability;
  const duel=!falsePress&&!restPress&&!trigger&&!steering&&!keeperModel&&!routeChoice&&
    resolveFirstDefenderDuel(session,route,counter,escapeEvidence,players,appliedCover,pressProbability,containment);
  if(duel){
    pressProbability=duel.regainProbability;
    containment=duel.containmentProbability;
  }
  const firstDefender = !falsePress && !restPress && !trigger && !duel && !steering && !keeperModel && !routeChoice?.redistribution &&
    resolveFirstDefenderDecision(session, route, counter, escapeEvidence, players,
      appliedCover, targetFlank, pressProbability, containment);
  if (firstDefender) {
    pressProbability = firstDefender.pressProbability;
    containment = firstDefender.containmentProbability;
  }
  const lineSpacing=!falsePress&&!restPress&&!trigger&&!duel&&!firstDefender&&!steering&&!keeperModel&&!routeChoice&&
    resolveTeamLineSpacing(session,route,counter,escapeEvidence,players);
  if(lineSpacing){
    lineSpacing.originalSpecialistCover=round3(appliedCover.adjustment);
    if(!lineSpacing.outlet.compact){
      appliedCover={...appliedCover,adjustment:0};
      containment=firstBallContainment;
    }
    lineSpacing.appliedSpecialistCover=round3(appliedCover.adjustment);
  }
  const regained = !recycled && clamp(pressResult, 0, 0.999999999) < pressProbability;
  const protection = regained || recycled ? null : restPress ? pressResult : Number(protectionRoll());
  if (!regained && !recycled && !finite(protection)) return null;
  const contained = !recycled && !regained && clamp(protection, 0, 0.999999999) < containment;
  const regainCounterpress = regained
    ? resolveRegainCounterpress(session, shape, profile, pressResult, pressProbability) : null;
  const regainLost = regainCounterpress?.status === "regain_lost";
  const outcome = recycled ? "recycled" : regainLost ? "regain_lost" : regained ? "regain" : contained ? "contained" : "escaped";
  const directSecondBall = traceDirectSecondBall && !regained ? {
    basis: "simulated_game_heuristic_not_observed",
    opponentSupport: coordinatedSecondBall ? "authored_coordinated" : "unknown",
    firstBall: protection < firstBallContainment
      ? "defender_won" : "opponent_won",
    secondBall: protection < firstBallContainment
      ? "not_required" : contained ? "defender_recovered" : "opponent_retained",
    firstBallContainmentProbability: round3(firstBallContainment),
    originalSpecialistCover: round3(cover.adjustment),
    appliedSpecialistCover: round3(appliedCover.adjustment),
    // This is a redistribution of existing defensive cover, not a second award.
    opponentSupportContestation: contestedCover,
    eventCount: 1
  } : null;
  const originalCounterplay = recycled ? null : counterplayForPressExit(counter, escapeEvidence,
    outcome, session.lineupSnapshot, profile, appliedCover, targetFlank, adaptiveChoice,
    routeChoice?.flankChoice ? "weakest_verified_cover" : "weakest_verified_flank");
  const phaseContinuity = routeChoice &&
    session.causalOpponentSequenceVersion === 1
    ? opponentPhaseContinuity(session, routeChoice, outcome) : null;
  const routeAdaptation = routeChoice ? {
    status: "selected", selectedRoute: routeChoice.route,
    candidates: routeChoice.candidates,
    basis: routeChoice.basis,
    ...(routeChoice.redistribution ? {
      managerCounter: routeChoice.redistribution
    } : {}),
    ...(phaseContinuity ? { sequence: phaseContinuity } : {})
  } : routePolicyRequested
    ? { status: "insufficient_or_conflicting_evidence" } : null;
  const counterplay = originalCounterplay && routeChoice ? {
    ...originalCounterplay, opponentRouteAdaptation: routeAdaptation
  } : originalCounterplay;
  // A recovered direct second ball may be released by three DIFFERENT,
  // documented attacking roles. The existing period rate consumes the
  // resulting xG once; no new generator and no additional random roll.
  const secondBallRelease = secondBallReleaseFor(session, directSecondBall);
  const releasedAttack = ["released", "wide_reply"].includes(
    secondBallRelease?.status);
  const ownRegainTransition = resolveOwnRegainTransition(session, route, outcome, regainCounterpress);
  const retainedPossession = ownRegainTransition?.decision === "retain";
  const chanceSide = (regained && !regainLost && !retainedPossession) || releasedAttack ? "for" :
    outcome === "escaped" ? "against" : null;
  // This REPLACES the route-neutral terminal risk; the existing phase still
  // pays exactly one xG delta before chance generation. Older saved matches,
  // isolated/unknown routes, regains and contained escapes are unchanged.
  const baseEscapeXg = restDefense >= 70 ? 0.06 : 0.12;
  const pricedRoute = session.causalRouteChanceQualityVersion === 1 &&
    outcome === "escaped" && escapeEvidence === "supported" &&
    counterplay?.pathwayId && Object.prototype.hasOwnProperty.call(
      PRESS_EXIT_TERMINAL_XG_OFFSET, counterplay.pathwayId)
    ? counterplay.pathwayId : null;
  const terminalFinish = pricedRoute
    ? documentedTerminalFinish(session, pricedRoute, escapeEvidence,
      outcome, counterplay) : null;
  // Replace the v7.5 route price; NEVER add another shot, bonus or roll.
  const routeXgOffset = pricedRoute
    ? terminalFinish?.routeOffsetXg ?? PRESS_EXIT_TERMINAL_XG_OFFSET[pricedRoute]
    : 0;
  const terminalConcededXg = recycled || regainLost ? 0 : outcome === "regain" ? -0.01 :
    outcome === "contained" ? 0.02 :
      round3(baseEscapeXg + routeXgOffset);
  const phaseActions = falsePress ? [
    "Førsteforsvareren viser en tilsynelatende åpen sentral pasning",
    recycled?"Motstanderen avstår fra invitasjonen og spiller tilbake":"Motstanderen tar den inviterte pasningen",
    "Presspiss og midtbanespiller stenger mottakerens pasningsrom",
    "Restforsvaret sikrer dersom pressfellen brytes"
  ] : restPress ? [
    "Laget avstår fra å jage den første pasningen etter gjentatte aktive pressperioder",
    "Fremste ledd skjermer det sentrale pasningsrommet",
    "Midtbanen og bakre ledd holder en kompakt sikringsstruktur",
    "Forsvaret forsøker å stoppe gjennombrudd uten tidlig ballvinning"
  ] : trigger ? [
    trigger.label+" utløser det avtalte pressforsøket",
    "Førsteforsvarer forsøker å nå ballfører innen signalets tidsvindu",
    "Pressende midtbanespiller forsøker å stenge neste pasningsrom samtidig",
    "Restforsvaret sikrer dersom motstanderen spiller seg ut"
  ] : duel ? [
    duel.choice==="tackle"?"Førsteforsvareren reagerer på en løs førsteberøring og forsøker takling":
      duel.choice==="intercept"?"Førsteforsvareren leser den åpne pasningsbanen og forsøker avskjæring":
      "Førsteforsvareren holder posisjonen og avventer en tryggere mulighet",
    "Neste forsvarer forsøker å stenge støttepasningen",
    "Tredje forsvarer forsøker å sikre neste rom",
    "Bakre ledd forsøker å stoppe et eventuelt gjennombrudd"
  ] : steering ? [
    "Førsteforsvareren forsøker å stenge den svakere sikrede utveien",
    "Pressleddet forsøker å lede oppspillet mot den bedre sikrede korridoren",
    "Midtbanen og kantleddet forsøker å følge den faktiske pasningen",
    "Restforsvaret forsøker å stoppe gjennombruddet i den valgte korridoren"
  ] : firstDefender ? [
    "Førsteforsvareren holder igjen og forsøker å forsinke oppspillet",
    "Midtbanen forsøker å rekke tilbake i sikring",
    "Pressleddet forsøker å stenge neste pasning når støtten er på plass",
    "Bakre ledd forsøker å kontrollere gjennombruddsrommet"
  ] : keeperModel ? [
    "Keeperen og tre stoppere danner et situasjonsavhengig oppspillsledd",
    "Vårt fremste pressledd forsøker å stenge keeperens og stoppernes pasningsvinkler",
    "Midtbanen forsøker å stenge den ledige sentrale mottakeren",
    "Stopperne sikrer bakrommet dersom presset passeres"
  ] : config.steps;
  const steps = phaseActions.map((action, i) => ({
    action,
    result: recycled ? i<2?"completed":"not_reached" : restPress ? i<3?"completed":contained?"contained":"exposed" :
      regained ? "completed" :
      i === 0 ? "completed" :
        i === 1 ? "bypassed" :
          i === 2 ? "failed" : contained ? "contained" : "exposed"
  }));
  return {
    version: 6,
    situation: "our_press_vs_opponent_build_up",
    planId: id, route, status: outcome, side: chanceSide,
    probability: round3(pressProbability),
    containmentProbability: round3(containment),
    routeCoverAdjustment: round3(appliedCover.adjustment),
    xgDeltaFor: regainLost || retainedPossession ? 0 : regained ? config.xgFor :
      releasedAttack ? secondBallRelease.xgDeltaFor : 0,
    // The terminal outcome owns this single risk; no separate bonus for
    // stage two or for each player in the pressing unit.
    xgDeltaAgainst: terminalConcededXg,
    cause: recycled ? "Motstanderen avstår fra den inviterte pasningen. Ingen pressfelle, ballvinning eller gjennombrudd oppstår i dette forløpet." :
      (falsePress ? "Falskt press: motstanderen tar den inviterte sentrale pasningen. " : "") + (restPress ? "Etter to aktive pressperioder velger laget hvilepress på grunn av kampstilling og modellert spillerbelastning. " : "") + (trigger ? trigger.label + (trigger.status==="coordinated"?
      ": pressleddet reagerer innenfor det beskrevne tidsvinduet. ":
      ": minst én forsvarer reagerer for sent; gjenvinningsmuligheten reduseres. ") : "") + (duel ? (duel.choice==="tackle"?"Taklingsforsøk ved løs førsteberøring. ":
      duel.choice==="intercept"?"Avskjæringsforsøk ved kjent åpen pasningsbane. ":
      "Førsteforsvareren avventer og beskytter rommet. ") : "") + (firstDefender ? "Førsteforsvareren velger forsinkelse fremfor umiddelbart press. " : "") + (regainLost ? config.regain + " Motstanderens ballnære gjenvinningspress tar ballen tilbake før vi kan etablere angrep." :
      regained ? config.regain + (regainCounterpress ? " Vi finner støtte og spiller oss fri fra motpresset." : "") :
      (restPress ? contained
        ? "Den kompakte blokken stanser gjennombruddet uten tidlig ballvinning."
        : "Motstanderen finner gjennombrudd selv om laget holder igjen."
      : contained
        ? counterplay?.containedCause ||
          "Motstanderen spiller seg ut av første press, men restforsvaret stanser overgangen."
        : counterplay?.escapedCause ||
          (documentedEscape
            ? "Motstanderen bruker dokumentert utvei fra presset; bakre sikring blir utfordret."
            : "Første pressledd brytes og restforsvaret rekker ikke å stenge neste rom.")) +
      (adaptiveChoice && !regained
        ? " Motstanderen valgte vår " +
          (targetFlank === "left" ? "venstre" : "høyre") +
          " kant ut fra kjent forsvarsrolle og rollepassform."
        : "") +
      (steering && !regained
        ? steering.result === "redirected"
          ? " Førsteforsvarerens styringsforsøk leder i simuleringen oppspillet til den bedre sikrede korridoren."
          : " Styringsforsøket lykkes ikke; motstanderen beholder sin foretrukne utvei."
        : "") +
      (routeChoice && !regained && steering?.result !== "redirected"
        ? " Blant kjente utveier valgte motstanderen " +
          (counter === "third_man" ? "tredjemann sentralt" :
            counter === "switch_play" ? "sideskift" : "direkte utspill") +
          " mot vår svakere dokumenterte sikring."
        : "") +
      (phaseContinuity?.status === "switched_route" && !regained
        ? " Fra forrige dokumenterte pressfase har motstanderen skiftet utvei."
        : "") +
      (routeChoice?.redistribution && !regained
        ? " Manageren har omfordelt kjent sikring til " +
          (routeChoice.redistribution.prioritisedRoute === "third_man"
            ? "tredjemann" : routeChoice.redistribution.prioritisedRoute === "switch_play"
              ? "sideskift" : "direkte utspill") +
          ", på bekostning av dekning i en annen kjent korridor."
        : "") +
      (directSecondBall
        ? directSecondBall.firstBall === "defender_won"
          ? " I simuleringen kontrollerer forsvaret førsteballen fra det direkte oppspillet."
          : directSecondBall.secondBall === "defender_recovered"
            ? " I simuleringen taper forsvaret førsteballen, men sikrer andreballen."
            : " I simuleringen vinner motstanderen både førsteballen og andreballen."
        : "") +
      (releasedAttack
        ? secondBallRelease.status === "wide_reply"
          ? " I simuleringen skjermer motpresset den sentrale veien, men en verifisert back og kantspiller åpner en bredere utvei."
          : " I simuleringen sikrer sekseren andreballen, midtbanen frigjør støttepasningen og spissen angriper rommet."
        : secondBallRelease?.status === "blocked_by_counterpress"
          ? " I simuleringen stopper motpresset støttepasningen, og ingen alternativ utvei er verifisert."
          : "") +
      (appliedCover.triangle?.status==="misaligned" && !regained ? " Sikringsspillerne rekker frem, men oppfyller ikke scenarioets krav til forsvarstriangelet." : "") +
      (lineSpacing&&!regained&&!recycled&&!lineSpacing.outlet.compact&&lineSpacing.originalSpecialistCover>0 ? " Avstanden mellom lagleddene bryter scenarioets avstandsavtale; den eksisterende spesialistsikringen faller bort." : "") +
      (ownRegainTransition ? " " + ownRegainTransition.step.action : "") +
      (terminalFinish ? " " + terminalFinish.explanation : "") +
      (keeperModel && !regained ? " Keeperens deltakelse gir motstanderen en ekstra oppspillsspiller; sentral sikring og bakrom må dekkes samtidig." : "")),
    steps: [...steps, ...(regainCounterpress ? regainCounterpress.steps.slice(1) : []),
      ...(ownRegainTransition ? [ownRegainTransition.step] : [])],
    counterplay: counterplay && directSecondBall
      ? { ...counterplay, directSecondBall } : counterplay,
    evidence: {
      ...(lineSpacing?{teamLineSpacing:{...lineSpacing,gateReached:!regained&&!recycled}}:{}),
      ...(pressResponsibility?{phaseResponsibility:pressResponsibility}:{}),
      opponentTrigger: config.opponentMetric, opponentValue: scenario,
      ...(scopedDirect ? { opponentTriggerBasis: "documented_direct_high_press_escape" } : {}),
      ...(keeperModel ? {keeperBuildUp: {...keeperModel,selectedOutlet:routeChoice?.route || null}} : {}),
      ...(falsePress?{falsePress:{...falsePress,result:outcome,randomDraws:regained||recycled?1:2}}:{}),
      ...(restPress?{restPress:{...restPress,result:contained?"contained":"escaped",randomDraws:1}}:{}),
      ...(trigger?{collectivePressTrigger:{...trigger,result:regained?"regain":contained?"contained":"escaped"}}:{}),
      ...(duel?{firstDefenderDuel:{...duel,result:regained?"regain":contained?"contained":"bypassed"}}:{}),
      ...(firstDefender ? {firstDefender} : {}),
      ...(steering ? {firstDefenderSteering:steering} : {}),
      pressResistance: resistance, transitionThreat: threat,
      opponentEscapeRoute: shape?.pressEscapeRoute || "unknown",
      ...(routePolicyRequested ? { opponentRouteAdaptation: routeAdaptation } : {}),
      documentedTargetFlank: adaptiveChoice ? null : targetFlank,
      ...(adaptationRequested ? {
        opponentFlankAdaptation: adaptiveChoice
          ? { status: "selected", selectedFlank: adaptiveChoice.flank,
              reason: adaptiveChoice.reason, basis: adaptiveChoice.basis }
          : { status: "insufficient_or_conflicting_evidence" }
      } : {}),
      opponentEscapeEvidence: escapeEvidence || "unknown",
      resolvedEscapePathway: counterplay?.pathwayId || "unknown",
      ...(directSecondBall ? { directSecondBall } : {}),
      ...(secondBallRelease ? { secondBallRelease } : {}),
      ...(regainCounterpress ? { regainCounterpress } : {}),
      ...(ownRegainTransition ? { ownRegainTransition } : {}),
      ...(terminalFinish ? { terminalFinish } : {}),
      ...(pricedRoute ? { terminalChanceQuality: {
        basis: "bounded_game_heuristic_not_observed",
        route: pricedRoute,
        baseXgAgainst: baseEscapeXg,
        routeOffsetXg: routeXgOffset,
        ...(terminalFinish ? { terminalAction: terminalFinish.action,
          previousRouteOffsetXg: terminalFinish.previousRouteOffsetXg } : {}),
        terminalXgAgainst: terminalConcededXg,
        eventCount: 1
      } } : {}),
      ...(appliedCover.triangle?{defensiveTriangle:appliedCover.triangle}:{}),
      routeCoverFitFloor: cover.weakestCoverFit,
      routeCoverTiming: cover.timing,
      support: players.map(p => ({
        playerId: p.playerId, position: p.position,
        roleId: p.roleId, matchScore: p.matchScore
      })),
      metricNames: config.metrics.slice(), metricValues: metrics,
      restDefenseScore: restDefense, balanceScore: balance
    }
  };
}

export function annotateOwnPressChances(chances, phase) {
  if (!Array.isArray(chances) || !phase || !phase.side) return chances;
  const chosen = chances.findIndex(chance => chance.side === phase.side);
  if (chosen < 0) return chances;
  const released = ["released", "wide_reply"].includes(
    phase.evidence?.secondBallRelease?.status);
  const won = phase.status === "regain" || released;
  return chances.map((chance, i) => i !== chosen ? chance : {
    ...chance,
    tacticalMoment: {
      kind: released ? "second_ball_release" :
        won ? "press_regain" : "press_broken",
      label: released ? "Andreball til angrep" :
        won ? "Kollektiv gjenvinning" : "Motstander spiller av press",
      description: phase.cause,
      planId: phase.planId, planTitle: "Kollektivt press og motspill",
      status: won ? "advantage" : "countered", side: phase.side,
      keyAction: phase.steps.find(step => step.result === "failed")?.action ||
        phase.steps[phase.steps.length - 1]?.action,
      cause: phase.cause, steps: phase.steps, counterplay: phase.counterplay || null,
      ...(released ? { secondBallRelease: phase.evidence.secondBallRelease } : {}),
      observed: false, basis: released
        ? "simulated_second_ball_role_link_v7_7" : "simulated_before_chances_v6",
      xgDelta: won ? phase.xgDeltaFor : phase.xgDeltaAgainst
    }
  });
}
