// Read-only historical selection audit. No quota, no writes, no save migration.
import fs from "node:fs";
import assert from "node:assert/strict";
import { listClubPoolPlayers, isSimulationReadyPlayer, resolveClubSquadAccess } from "../src/football-club-squad.js";
const read = path => JSON.parse(fs.readFileSync(new URL("../" + path, import.meta.url), "utf8"));
const review = read("docs/research/bodo-glimt-historical-selection-v1.json");
const players = read("data/football_players.json").players;
const club = read("data/football_clubs.json").clubs.find(c => c.id === review.clubId);
const pool = listClubPoolPlayers({clubId: review.clubId, players});
const before = JSON.stringify(players);
const byId = new Map(pool.map(p => [p.id, p]));
assert.equal(byId.size, pool.length);
assert.equal(new Set(review.players.map(p => p.playerId)).size, review.players.length);
assert.equal(review.players.length, pool.length, "New or removed affiliation requires review");
const decisions = ["qualifies_in_review", "needs_review", "defer"];
for (const r of review.players) {
  assert.equal(byId.get(r.playerId)?.name, r.name);
  assert.ok(decisions.includes(r.decision));
  assert.ok(typeof r.reason === "string" && r.reason.length > 20);
  if (r.decision === "qualifies_in_review") {
    assert.ok(review.policy.eligible.includes(r.category));
    assert.ok(r.period && r.sources?.length && r.sources.every(s => /^https:\/\//.test(s)));
  }
}
const ids = new Set(review.players.filter(r => r.decision === "qualifies_in_review").map(r => r.playerId));
const selected = pool.filter(p => ids.has(p.id));
const base = resolveClubSquadAccess({club, players:selected, unlockedPlaceIds:[]});
const visited = resolveClubSquadAccess({club, players:selected, unlockedPlaceIds:[club.homePlaceId]});
assert.ok(base.baseSquad.every(id => ids.has(id)));
assert.ok(visited.clubPoolIds.every(id => ids.has(id)));
assert.equal(visited.clubPoolIds.length, selected.filter(isSimulationReadyPlayer).length);
assert.equal(JSON.stringify(players), before);
console.log(JSON.stringify({club:club.id, archive:pool.length, decisions:Object.fromEntries(decisions.map(d => [d,review.players.filter(p=>p.decision===d).length])), playableCandidates:selected.filter(isSimulationReadyPlayer).length, baseMode:base.mode, baseSquad:base.baseSquad, visitedMode:visited.mode, visitedPool:visited.clubPoolIds.length, canonicalDataUnchanged:true, note:"Preview only; no production or save migration."}, null, 2));
