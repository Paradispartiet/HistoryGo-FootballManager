// Compressed league simulation: at most one own restart in a fixture. This
// schedule is a game-design sampler, not an estimate of real restart frequency.
import { annotateOwnCornerChances, resolveOwnCorner } from "./football-matchday-own-corner.js";
import { annotateOwnFreeKickChances, resolveOwnFreeKick } from "./football-matchday-own-free-kick.js";

const BACK = ["CB", "DM", "CM", "LB", "RB", "WB", "LWB", "RWB"];
const REBOUND = ["DM", "CM", "AM", "LB", "RB", "WB", "LWB", "RWB"];
const DELIVERY = ["LW", "RW", "LM", "RM", "LB", "RB", "WB", "LWB", "RWB", "AM", "CM"];
const TARGET = ["ST", "CF", "SS", "CB", "AM", "LW", "RW"];
const BEFORE_LAST_DECISION = 2;
const SIMULATED_BASIS = "league_restart_sample_v1_not_observed";

export const LEAGUE_CORNER_ROUTINES = Object.freeze([
  Object.freeze({ id: "auto", label: "Automatisk" }),
  Object.freeze({ id: "near_post", label: "Nærstolpe" }),
  Object.freeze({ id: "far_post", label: "Bakstolpe" })
]);

function validRoutine(value) {
  return LEAGUE_CORNER_ROUTINES.some(routine => routine.id === value);
}

export function canPlanLeagueCorner(session) {
  const fixtureId = session?.leagueSetPieceFixtureId;
  const events = session?.events;
  return typeof fixtureId === "string" && fixtureId.length > 0 &&
    fixtureId === session?.opponent?.matchId && !session.opponent.isPlayoff &&
    Array.isArray(events) && events.length === 3 &&
    !events.some(e => e?.cornerScenario || e?.freeKickScenario || e?.restartScenario || e?.penaltyScenario);
}

export function applyLeagueCornerRoutine(session, routine) {
  if (session?.phase !== "pre_match" || !canPlanLeagueCorner(session) || !validRoutine(routine) ||
      (session.leagueCornerRoutine || "auto") === routine) return session;
  return { ...session, leagueCornerRoutine: routine };
}

export function leagueSetPieceRoll(fixtureId, key) {
  // Stable across reloads; mix the final bits so adjacent fixture IDs are
  // not all assigned the same restart.
  let bits = 2166136261;
  for (const char of `league-restart-v1:${key}:${fixtureId}`) {
    bits = Math.imul(bits ^ char.charCodeAt(0), 16777619);
  }
  bits = Math.imul(bits ^ (bits >>> 16), 0x85ebca6b);
  bits = Math.imul(bits ^ (bits >>> 13), 0xc2b2ae35);
  return ((bits ^ (bits >>> 16)) >>> 0) / 4294967296;
}

export function resolveLeagueOwnSetPiece(session, rngForKey = (key) =>
  leagueSetPieceRoll(session.leagueSetPieceFixtureId, key)) {
  const period = Array.isArray(session?.timeline) ? session.timeline.length : -1;
  if (period !== BEFORE_LAST_DECISION || !canPlanLeagueCorner(session)) return null;
  const fixtureId = session.leagueSetPieceFixtureId;
  const events = session.events;

  const occurrence = rngForKey("occurrence");
  if (!Number.isFinite(occurrence) || occurrence < 0 || occurrence >= .44) return null;
  const kind = occurrence < .22 ? "corner" : "free_kick";
  const requestedRoutine = kind === "corner" && validRoutine(session.leagueCornerRoutine)
    ? session.leagueCornerRoutine : "auto";
  const flank = requestedRoutine === "near_post" ? "near"
    : requestedRoutine === "far_post" ? "far" : rngForKey("corner-post") < .5 ? "near" : "far";
  // Role fit assigns responsibilities, not assumed crossing/finishing
  // abilities. Recalculate from the XI currently on the pitch after any swaps.
  const lineup = Array.isArray(session.lineupSnapshot) ? session.lineupSnapshot : [];
  if (lineup.length !== 11 || !lineup.every(p =>
    p?.matchFitKnown === true && typeof p.playerId === "string" && Number.isFinite(p.matchScore))) return null;
  const outfield = lineup.filter(p => p.position !== "GK")
    .sort((a, b) => b.matchScore - a.matchScore || a.playerId.localeCompare(b.playerId));
  const roles = new Set();
  const take = (positions, predicate = () => true) => {
    const player = outfield.find(p => positions.includes(p.position) && !roles.has(p.playerId) && predicate(p));
    if (player) roles.add(player.playerId);
    return player?.playerId;
  };
  // A chosen delivery assigns a runner before selecting the safety pair.
  // Far-post preference uses documented heading only; it never invents it.
  const nominatedTarget = requestedRoutine === "near_post" ? take(["ST", "CF", "SS"])
    : requestedRoutine === "far_post"
      ? take(TARGET, p => Array.isArray(p.sourcedAerialSkills) && p.sourcedAerialSkills.includes("heading")) ||
        take(["CB"])
      : null;
  const safetyPlayerIds = [take(["CB"]) || take(BACK), take(["CB"]) || take(BACK)];
  const targetPlayerId = nominatedTarget || take(TARGET);
  const takerPlayerId = take(DELIVERY);
  const reboundPlayerId = kind === "corner" ? take(REBOUND) : null;
  if (![...safetyPlayerIds, targetPlayerId, takerPlayerId].every(Boolean) ||
      (kind === "corner" && !reboundPlayerId)) return null;

  const restDefence = session.teamFitSnapshot?.tacticalProfile?.restDefenseScore >= 65 ? "ready" : "exposed";
  const common = {
    basis: "authored_scenario", evidence: "supported", period, takerPlayerId,
    targetPlayerId, safetyPlayerIds, linkPlayerId: null, restDefence, counterOutlet: "open",
    deliveryAccess: "open", targetAccess: "contested"
  };
  // These are explicit facts of this simulated restart template, not claims
  // about the opponent or a real incident. No manufactured penalty or wall.
  const corner = { ...common, restart: "corner", variant: `${flank}_post`,
    targetZone: flank, runPattern: "direct", reboundAccess: "open", reboundPlayerId };
  const freeKick = { ...common, kind: "direct_free_kick", variant: "cross", location: "wide",
    wallAccess: null, distanceBand: null, keeperReadiness: null,
    rule: { lawVersion: "2026/27", basis: "authored_scenario", evidence: "supported",
      kind: "direct_free_kick", side: "for", case: "legal_play_on", ballInPlay: true,
      procedureConfirmed: true, otherOffenceExcluded: true } };

  // Give the existing resolver a transient event view. Never overwrite the
  // manager's decision list or persist the synthetic resolver-only event.
  const event = kind === "corner"
    ? { id: "own_corner_scenario", cornerScenario: corner }
    : { id: "own_free_kick_scenario", freeKickScenario: freeKick };
  const transient = { ...session, events: events.map((e, i) => i === period ? event : e) };
  const resolve = kind === "corner" ? resolveOwnCorner : resolveOwnFreeKick;
  const phase = resolve(transient, { rng: () => rngForKey("execution") });
  if (!phase) return null;
  const award = kind === "corner" ? "Motstanderen blokkerer ballen over egen dødlinje."
    : "Dommeren dømmer frispark for laget ute på siden.";
  const nameOf = (id) => {
    const name = outfield.find(p => p.playerId === id)?.name;
    return typeof name === "string" ? name.trim() : "";
  };
  const taker = nameOf(takerPlayerId);
  const target = nameOf(targetPlayerId);
  const routine = !taker || !target ? "" : kind === "corner"
    ? ` ${taker} slår mot ${target} ved ${flank === "near" ? "nærstolpen" : "bakstolpen"}.`
    : ` ${taker} slår frisparket inn mot ${target}.`;
  return { ...phase, cause: `${award}${routine} ${phase.cause}`, xgDeltaFor: 0, xgDeltaAgainst: 0,
    evidence: { ...phase.evidence, basis: SIMULATED_BASIS, fixtureId, sharedChanceBudget: true,
      ...(kind === "corner" ? { requestedRoutine } : {}) } };
}

export function attachLeagueSetPieceToChance(chances, phase) {
  if (!Array.isArray(chances) || !phase?.side) return { chances, attached: false };
  // Never steal a shot already explained by open play. A restart may have no
  // attached shot; its outcome is still available in the period report.
  const index = chances.findIndex(c => c.side === phase.side && !c.tacticalMoment);
  if (index < 0) return { chances, attached: false };
  const annotate = phase.situation === "own_corner" ? annotateOwnCornerChances : annotateOwnFreeKickChances;
  const [tagged] = annotate([chances[index]], phase);
  return { attached: true, chances: chances.map((c, i) => i === index
    ? { ...tagged, tacticalMoment: { ...tagged.tacticalMoment, basis: SIMULATED_BASIS } }
    : c) };
}
