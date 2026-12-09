// One-off migration. Dry-run by default; remove after materialization and review.
// Evidence: official RBK men's A-team listing, observed 2026-12-09.
// Preserve existing identities, ratings, unlocks, sourcePlaceIds and historical status.
// Add only separately reviewed roster candidates; provisional class tiers are derived.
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
const candidates = JSON.parse(fs.readFileSync(new URL("../docs/research/rosenborg-player-import-v1.json", import.meta.url), "utf8")).records;
const validSkills = new Set(JSON.parse(fs.readFileSync(new URL("football_attributes.json",root),"utf8")).attributes.map(a=>a.id));
const normalize = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/ø/g,"o").replace(/æ/g,"ae").replace(/[^a-z]/g,"");
const added = [];
for (const record of candidates) {
  const old = playerData.players.find(p => p.id === record.id);
  if (old) {
    assert.equal(normalize(old.name),normalize(record.name),"identity conflict");
    assert.ok(old.clubAffiliations?.some(a=>a.clubId===club.id),"existing identity needs separate affiliation review");
    continue;
  }
  assert.ok(!playerData.players.some(p=>normalize(p.name)===normalize(record.name)),"existing name: "+record.name);
  assert.ok(evidence.players.some(p=>p.number===record.number && normalize(p.name)===normalize(record.name)),"roster mismatch");
  assert.ok(record.naturalPositions.length && [...record.naturalPositions,...record.usablePositions].every(p=>positions.has(p)),"invalid position");
  assert.ok(record.strengths.every(s=>validSkills.has(s)),"invalid strength");
  assert.ok(record.positionSource.startsWith("https://") && (!record.strengths.length || record.strengthSource?.startsWith("https://")));
  playerData.players.push({
    id:record.id,name:record.name,nationality:record.nationality,era:"modern",eraSource:"belagt",
    sourcePlaceIds:["lerkendal_stadion"],classHeight:record.classHeight,classSource:"utledet",
    naturalPositions:record.naturalPositions,usablePositions:record.usablePositions,poorFits:[],
    archetypeIds:[],archetypes:[],strengths:record.strengths,needs:[],preferredRoles:[],likesTactics:[],dislikesTactics:[],
    warningWhenMisused:"Foreløpig profil; posisjoner og oppgitte styrker har kilder, øvrige verdier er utledet.",
    clubStatus:{lerkendal_stadion:"squad_profile"},clubStatusSource:{lerkendal_stadion:"belagt"},
    clubAffiliations:[{clubId:"rosenborg",relation:"played_for",status:"squad_profile",source:"belagt"}]
  });
  added.push(record.id);
}
const after = { pool:pool().length, playable:pool().filter(playable).length };
assert.equal(after.pool, before.pool + changed.length + added.length);
club.playerPoolSize = after.pool;
club.playablePlayerPoolSize = after.playable;
club.playerPoolStatus = after.playable >= 15 ? "ready" : "pending";
const write = process.argv.includes("--write");
if (write && (changed.length || added.length)) {
  fs.writeFileSync(playerUrl, JSON.stringify(playerData,null,2) + "\n");
  fs.writeFileSync(clubUrl, JSON.stringify(clubData,null,2) + "\n");
}
console.log(JSON.stringify({mode:write?"write":"dry-run",changed,added,before,after,source:evidence.source},null,2));
