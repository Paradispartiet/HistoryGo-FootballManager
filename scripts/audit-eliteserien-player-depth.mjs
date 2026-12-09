// Read-only audit of the 2026 league snapshot, not current registered squads.
import assert from "node:assert/strict";
import fs from "node:fs";
import { normalizeAttributeCatalogue, derivePlayerAttributeIndex } from "../src/football-player-attributes.js";
import { listClubPoolPlayers, listPlayableClubPoolPlayers } from "../src/football-club-squad.js";
import { normalizeWeaknessCatalogue, identifyPlayerWeaknesses } from "../src/football-player-weaknesses.js";
const read = name => JSON.parse(fs.readFileSync(new URL("../data/" + name + ".json", import.meta.url), "utf8"));
const { players } = read("football_players");
const { clubs } = read("football_clubs");
const { roles } = read("football_roles");
const raw = read("football_attributes");
const catalogue = normalizeAttributeCatalogue(raw);
const weaknessCatalogue = normalizeWeaknessCatalogue({
  ...read("football_player_weaknesses"), attributes: raw.attributes, positionDemands: raw.positionDemands
});
const index = derivePlayerAttributeIndex(players, { catalogue, roles }).profiles;
const league = clubs.filter(c => c.tier === "eliteserien");
assert.equal(league.length, 16);
assert.equal(new Set(players.map(p => p.id)).size, players.length);
const inspect = p => {
  const profile = index[p.id];
  assert.ok(profile, p.id);
  const values = profile.values;
  const provenance = profile.provenance;
  const documented = catalogue.attributes.filter(a => provenance[a.id] === "belagt").length;
  const complete = catalogue.attributes.every(a => Number.isFinite(values[a.id]) && values[a.id] >= 1 && values[a.id] <= 20);
  const strengths = (p.strengths || []).length;
  const weaknesses = identifyPlayerWeaknesses(p, { roles, catalogue: weaknessCatalogue }).length;
  return { id: p.id, name: p.name, complete, documented, strengths, derivedWeaknesses: weaknesses };
};
const summary = rows => ({
  players: rows.length,
  completeNumericProfiles: rows.filter(p => p.complete).length,
  withStrengths: rows.filter(p => p.strengths > 0).length,
  withThreeOrMoreStrengths: rows.filter(p => p.strengths >= 3).length,
  withDocumentedAttributes: rows.filter(p => p.documented > 0).length,
  withDerivedWeaknesses: rows.filter(p => p.derivedWeaknesses > 0).length
});
const unique = new Map();
const rows = league.map(club => {
  const pool = listClubPoolPlayers({ clubId: club.id, players });
  const playable = listPlayableClubPoolPlayers({ clubId: club.id, players });
  const entries = playable.map(inspect);
  for (const entry of entries) unique.set(entry.id, entry);
  assert.ok(entries.every(p => p.complete), club.id + ": invalid numeric profile");
  return { id: club.id, name: club.name, historicalPool: pool.length, ...summary(entries),
    missingStrengths: entries.filter(p => p.strengths === 0).map(({id,name}) => ({id,name})) };
});
console.log(JSON.stringify({
  snapshot: "2026", attributes: catalogue.attributes.length, clubs: rows,
  uniquePlayablePlayers: summary([...unique.values()]),
  limitations: ["Historical affiliations, not verified current A-team rosters.",
    "Derived numeric values are not individually researched ratings.",
    "Derived weaknesses are training hypotheses, not verified negative player traits."]
}, null, 2));
