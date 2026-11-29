// Read-only eligibility audit, not a claim that a tactical action occurs in a match.
// Uses the same source overlays and attribute provenance as the running game.
import assert from "node:assert/strict";
import fs from "node:fs";
import { normalizeAttributeCatalogue, derivePlayerAttributeIndex } from "../src/football-player-attributes.js";
import { sourcedCreativeSkillsForPlayer, sourcedAerialSkillsForPlayer } from "../src/football-player-stats.js";
import { listPlayableClubPoolPlayers, resolveClubSquadAccess } from "../src/football-club-squad.js";

const read = name => JSON.parse(fs.readFileSync(new URL("../data/" + name + ".json", import.meta.url), "utf8"));
const players = read("football_players").players;
const clubs = read("football_clubs").clubs;
const profiles = read("football_league_club_profiles").profiles;
const roles = read("football_roles").roles;
const catalogue = normalizeAttributeCatalogue(read("football_attributes"));
const nationalPlaces = new Set((read("football_unlocks").placeUnlocks || [])
  .filter(p => String(p.placeRole || "").includes("national")).map(p => p.placeId));
const candidateIds = new Set(players.filter(p => !(p.sourcePlaceIds || []).some(id => nationalPlaces.has(id))).map(p => p.id));
const index = derivePlayerAttributeIndex(players, { catalogue, roles }).profiles;
const byId = new Map(players.map(p => [p.id, { ...p, attributes: index[p.id] }]));
assert.equal(byId.size, players.length);
assert.ok(roles.some(r => r.id === "linking_striker" && r.validPositions.includes("ST")));
const arr = v => Array.isArray(v) ? v : [];
const eligible = p => [...arr(p.naturalPositions), ...arr(p.usablePositions)].includes("ST") && !arr(p.poorFits).includes("ST");
function skills(p) {
  const creative = sourcedCreativeSkillsForPlayer(p);
  return {
    turn: creative.includes("dribbling") && creative.includes("vision"),
    flick: sourcedAerialSkillsForPlayer(p).includes("heading"),
    // Exact v3 provenance predicate; kept local so this audit can run on v2/main.
    retain: arr(p.strengths).includes("hold_up_play") && p.attributes?.provenance?.hold_up_play === "belagt"
  };
}
// Readiness for a future receiving model, NOT an observed body angle or scan.
const receivingTokens = ["first_touch","vision","game_reading","anticipation","composure","decisions","balance","agility"];
function receiving(p) {
  const direct = receivingTokens.filter(k=>arr(p.strengths).includes(k) && p.attributes?.provenance?.[k] === "belagt");
  const firstTouch = direct.includes("first_touch");
  const perceptionCue = ["vision","game_reading","anticipation"].some(k=>direct.includes(k));
  return {direct,firstTouch,perceptionCue,combined:firstTouch&&perceptionCue};
}
function inspect(pool) {
  const strikers = pool.map(p => byId.get(typeof p === "string" ? p : p.id)).filter(p => p && eligible(p));
  const rows = strikers.map(p => ({ id: p.id, name: p.name, ...skills(p),
    preferredRoles: arr(p.preferredRoles), receiving: receiving(p) }));
  return { strikers: rows.length, turn: rows.filter(p => p.turn),
    flick: rows.filter(p => p.flick), retain: rows.filter(p => p.retain),
    receiving: rows.filter(p=>p.receiving.direct.length>0).map(p=>({id:p.id,name:p.name,...p.receiving})) };
}
function pressing(p) {
  const t = p.styleTraits;
  return arr(p.matchupStyles).includes("high_press") ||
    (Number.isFinite(t?.pressIntensity) && t.pressIntensity >= 70 &&
      Number.isFinite(t?.highLine) && t.highLine >= 62);
}
const opponentRows = profiles.map(p => ({
  id: p.clubId, pressPhase: pressing(p),
  knownCover: p.tacticalBehaviour?.pressCoordination === "collective" &&
    ["central", "wide"].includes(p.tacticalBehaviour?.passingLaneCover),
  highLine: Number.isFinite(p.styleTraits?.highLine) && p.styleTraits.highLine >= 62
}));
const clubRows = clubs.filter(c => profiles.some(p => p.clubId === c.id)).map(club => {
  const pool = listPlayableClubPoolPlayers({ clubId: club.id, players });
  const access = resolveClubSquadAccess({ club, players, candidateIds, unlockedPlaceIds: [], squadSize: 15 });
  return { id: club.id, name: club.name, tier: club.tier,
    playablePool: inspect(pool), noVisitBaseSquad: inspect(arr(access?.baseSquad)) };
});
assert.equal(new Set(opponentRows.map(p => p.id)).size, profiles.length);
assert.equal(clubRows.length, profiles.length, "every league profile must have a club");
for (const c of clubRows) for (const scope of [c.playablePool, c.noVisitBaseSquad]) {
  for (const action of ["turn", "flick", "retain"]) {
    assert.ok(scope[action].length <= scope.strikers);
    assert.ok(scope[action].every(p => skills(byId.get(p.id))[action]));
  }
}
const receivingCoverage = scope => Object.fromEntries(["firstTouch","perceptionCue","combined"].map(key=>
  [key,clubRows.filter(c=>c[scope].receiving.some(p=>p[key])).length]));
const summary = {
  clubs: clubRows.length,
  receivingClubCoverage: {playablePool:receivingCoverage("playablePool"),noVisitBaseSquad:receivingCoverage("noVisitBaseSquad")},
  opponentsWithPressAndCover: opponentRows.filter(p => p.pressPhase && p.knownCover).map(p => p.id),
  opponentsWithPressCoverAndHighLine: opponentRows.filter(p => p.pressPhase && p.knownCover && p.highLine).map(p => p.id),
  playableClubCoverage: Object.fromEntries(["turn", "flick", "retain"].map(action =>
    [action, clubRows.filter(c => c.playablePool[action].length).length])),
  baseSquadClubCoverage: Object.fromEntries(["turn", "flick", "retain"].map(action =>
    [action, clubRows.filter(c => c.noVisitBaseSquad[action].length).length]))
};
console.log(JSON.stringify({ summary, opponents: opponentRows, clubs: clubRows,
  limitation: "Eligibility only: complete XI, assigned role, tactical axes, separate runners/support, score and actual outcomes still require match simulation." }, null, 2));
