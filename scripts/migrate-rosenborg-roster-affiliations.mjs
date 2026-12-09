// One-off migration. Dry-run by default; remove after materialization and review.
// Evidence: official RBK men's A-team listing, observed 2026-12-09.
// No new identities, ratings, unlocks, sourcePlaceIds or historical status changes.
import assert from "node:assert/strict";
import fs from "node:fs";
const root = new URL("../data/", import.meta.url);
const playerUrl = new URL("football_players.json", root);
const clubUrl = new URL("football_clubs.json", root);
const playerData = JSON.parse(fs.readFileSync(playerUrl, "utf8"));
const clubData = JSON.parse(fs.readFileSync(clubUrl, "utf8"));
const evidence = JSON.parse(fs.readFileSync(new URL("../docs/research/rosenborg-a-team-2026-12-09.json", import.meta.url), "utf8"));
const ids = ["leopold_wahlstedt","rasmus_sandberg","simen_bolkan_nordli","iver_fossum"];
const positions = new Set(["GK","CB","LB","RB","WB","DM","CM","AM","LW","RW","ST"]);
const club = clubData.clubs.find(c => c.id === "rosenborg");
assert.ok(club);
const pool = () => playerData.players.filter(p => p.clubAffiliations?.some(a => a.clubId === "rosenborg"));
const playable = p => [...(p.naturalPositions || []), ...(p.usablePositions || [])].some(x => positions.has(x));
const before = { pool: pool().length, playable: pool().filter(playable).length };
assert.equal(club.playerPoolSize, before.pool, "existing pool drift; sync and review first");
assert.equal(club.playablePlayerPoolSize, before.playable, "existing playable pool drift");
const changed = [];
for (const id of ids) {
  const found = playerData.players.filter(p => p.id === id);
  assert.equal(found.length, 1, id);
  assert.ok(evidence.players.some(row => row.catalogueId === id), "missing roster evidence");
  const p = found[0];
  if (p.clubAffiliations.some(a => a.clubId === club.id)) continue;
  p.clubAffiliations.push({clubId:club.id,relation:"played_for",status:"squad_profile",source:"belagt"});
  p.clubAffiliations.sort((a,b) => a.clubId.localeCompare(b.clubId));
  changed.push(id);
}
const after = { pool:pool().length, playable:pool().filter(playable).length };
assert.equal(after.pool, before.pool + changed.length);
club.playerPoolSize = after.pool;
club.playablePlayerPoolSize = after.playable;
club.playerPoolStatus = after.playable >= 15 ? "ready" : "pending";
const write = process.argv.includes("--write");
if (write && changed.length) {
  fs.writeFileSync(playerUrl, JSON.stringify(playerData,null,2) + "\n");
  fs.writeFileSync(clubUrl, JSON.stringify(clubData,null,2) + "\n");
}
console.log(JSON.stringify({mode:write?"write":"dry-run",changed,before,after,source:evidence.source},null,2));
