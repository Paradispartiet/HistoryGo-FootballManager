// One-off migration. Dry-run by default; remove after materialization and review.
// Evidence: official RBK men's A-team listing, observed 2026-12-09.
// Preserve existing identities, ratings, unlocks, sourcePlaceIds and historical status.
// Add only separately reviewed roster candidates; provisional class tiers are derived.
import assert from "node:assert/strict";
import fs from "node:fs";
import { getSourceDepthRecord } from "../src/football-player-source-claims-depth.js";
import { listClubPoolPlayers, isSimulationReadyPlayer, resolveClubSquadAccess } from "../src/football-club-squad.js";
import { normalizeAttributeCatalogue, derivePlayerAttributeIndex } from "../src/football-player-attributes.js";
import { calculatePlayerMatchFit } from "../src/football-fit-engine.js";
import { normalizeWeaknessCatalogue, identifyPlayerWeaknesses } from "../src/football-player-weaknesses.js";
const root = new URL("../data/", import.meta.url);
const playerUrl = new URL("football_players.json", root);
const clubUrl = new URL("football_clubs.json", root);
const playerData = JSON.parse(fs.readFileSync(playerUrl, "utf8"));
const clubData = JSON.parse(fs.readFileSync(clubUrl, "utf8"));
const unlockUrl = new URL("football_unlocks.json", root);
const unlockData = JSON.parse(fs.readFileSync(unlockUrl, "utf8"));
const docsUrl = new URL("../docs/klubbvalg.md", import.meta.url);
const docs = fs.readFileSync(docsUrl, "utf8");
const originalPlayers = structuredClone(playerData.players);
assert.equal(new Set(originalPlayers.map(p=>p.id)).size, originalPlayers.length, "duplicate existing ID");
const evidence = JSON.parse(fs.readFileSync(new URL("../docs/research/rosenborg-a-team-2026-12-09.json", import.meta.url), "utf8"));
const ids = ["leopold_wahlstedt","rasmus_sandberg","simen_bolkan_nordli","iver_fossum"];
const positions = new Set(["GK","CB","LB","RB","WB","DM","CM","AM","LW","RW","ST"]);
const club = clubData.clubs.find(c => c.id === "rosenborg");
assert.ok(club);
const pool = () => listClubPoolPlayers({clubId:club.id,players:playerData.players});
const playable = isSimulationReadyPlayer;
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
const research = JSON.parse(fs.readFileSync(new URL("../docs/research/rosenborg-player-import-v1.json", import.meta.url), "utf8"));
const candidates = research.records;
const roster = [...evidence.players,...(evidence.additionalContractPlayers || [])];
const corrected = [];
for (const correction of research.identityCorrections || []) {
  assert.equal(correction.field,"nationality");
  assert.ok(correction.source.startsWith("https://"));
  const p = playerData.players.find(p=>p.id===correction.id);
  assert.ok(p,"missing correction identity");
  if (p.nationality===correction.to) continue;
  assert.equal(p.nationality,correction.from,"unexpected nationality");
  p.nationality=correction.to; corrected.push(correction.id);
}
const validSkills = new Set(JSON.parse(fs.readFileSync(new URL("football_attributes.json",root),"utf8")).attributes.map(a=>a.id));
const strengthened = [];
for (const claim of research.existingStrengthClaims || []) {
  const p=playerData.players.find(p=>p.id===claim.id);
  assert.ok(p?.clubAffiliations?.some(a=>a.clubId===club.id),"missing existing strength identity");
  assert.ok(claim.source.startsWith("https://") && claim.strengths.length && claim.strengths.every(s=>validSkills.has(s)));
  // Existing P2 identities must preserve their original raw heritage profile.
  // The separately documented career claim is applied by the runtime source layer.
  if (claim.id === "rasmus_sandberg") {
    const overlay = getSourceDepthRecord(p);
    assert.deepEqual(p.strengths,claim.expectedStrengths,"P2 raw strengths must remain unchanged");
    assert.deepEqual(overlay?.strengths,claim.strengths,"source-depth strength mismatch");
    assert.equal(overlay?.source,claim.source,"source-depth URL mismatch");
    continue;
  }
  if (JSON.stringify(p.strengths)===JSON.stringify(claim.strengths)) continue;
  assert.deepEqual(p.strengths,claim.expectedStrengths,"unexpected existing strength state");
  p.strengths=[...claim.strengths]; strengthened.push(p.id);
}
const normalize = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/ø/g,"o").replace(/æ/g,"ae").replace(/[^a-z]/g,"");
assert.equal(evidence.players.length, 28, "club snapshot size");
assert.equal(roster.length,29,"official list plus separately verified contract");
assert.equal(new Set(roster.map(p=>p.number)).size, roster.length, "duplicate roster number");
assert.equal(candidates.length, 18, "candidate count");
assert.equal(new Set(candidates.map(p=>p.id)).size, candidates.length, "duplicate candidate ID");
const added = [];
const deferred = [];
for (const record of candidates) {
  if (record.reviewRequired) { deferred.push(record.id); continue; }
  const old = playerData.players.find(p => p.id === record.id);
  if (old) {
    assert.equal(normalize(old.name),normalize(record.name),"identity conflict");
    assert.ok(old.clubAffiliations?.some(a=>a.clubId===club.id),"existing identity needs separate affiliation review");
    continue;
  }
  assert.ok(!playerData.players.some(p=>normalize(p.name)===normalize(record.name)),"existing name: "+record.name);
  assert.ok(roster.some(p=>p.number===record.number && normalize(p.name)===normalize(record.name)),"roster mismatch");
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
// Existing records may only acquire approved affiliations, sourced nationality and explicitly researched strengths.
const byId = new Map(playerData.players.map(p=>[p.id,p]));
assert.equal(byId.size, playerData.players.length, "duplicate final ID");
for (const old of originalPlayers) {
  const next = byId.get(old.id);
  assert.ok(next, "deleted existing identity "+old.id);
  const restored = {...next};
  if (changed.includes(old.id)) restored.clubAffiliations=next.clubAffiliations.filter(a=>a.clubId!==club.id);
  if (corrected.includes(old.id)) restored.nationality=old.nationality;
  if (strengthened.includes(old.id)) restored.strengths=old.strengths;
  assert.deepEqual(restored,old,"unexpected existing profile edit "+old.id);
}
const after = { pool:pool().length, playable:pool().filter(playable).length };
assert.equal(after.pool, before.pool + changed.length + added.length);
club.playerPoolSize = after.pool;
club.playablePlayerPoolSize = after.playable;
club.playerPoolStatus = after.playable >= 15 ? "ready" : "pending";
// Match the existing importer's unlock contract, without changing old sourcePlaceIds.
const ground = unlockData.placeUnlocks.find(p=>p.placeId===club.homePlaceId);
assert.ok(ground, "missing home ground");
const unlockIds = new Set(ground.unlocks.filter(u=>u.type==="player_candidate").map(u=>u.targetId));
const newUnlocks = [];
for (const p of pool().filter(playable)) {
  if (!unlockIds.has(p.id)) {
    ground.unlocks.push({type:"player_candidate",targetId:p.id});
    unlockIds.add(p.id); newUnlocks.push(p.id);
  }
}
const docRow = "| Rosenborg | Lerkendal | "+before.pool+" |";
assert.equal(docs.split(docRow).length,2,"missing or ambiguous club docs row");
const nextDocs = docs.replace(docRow,"| Rosenborg | Lerkendal | "+after.pool+" |");
// Validate using the real attribute and fit engines, on a clone because
// source overlays intentionally mutate their input. No synthetic ratings written.
const effective = structuredClone(playerData.players);
const catalogue = normalizeAttributeCatalogue(JSON.parse(fs.readFileSync(new URL("football_attributes.json",root),"utf8")));
const roles = JSON.parse(fs.readFileSync(new URL("football_roles.json",root),"utf8")).roles;
assert.equal(catalogue.attributes.length,58);
const baseline = derivePlayerAttributeIndex(structuredClone(originalPlayers),{catalogue,roles});
const imported = derivePlayerAttributeIndex(effective,{catalogue,roles});
const { profiles } = imported;
// A roster import must not silently recalibrate the rest of the game.
assert.deepEqual(imported.scaling.classBand,baseline.scaling.classBand,"unexpected class-band change");
for (const key of ["low","high"]) {
  assert.equal(imported.scaling[key],baseline.scaling[key],"unexpected global attribute scale change: "+key);
}
const changedExistingProfiles = [];
for (const old of originalPlayers) {
  if (JSON.stringify(baseline.profiles[old.id].values) === JSON.stringify(profiles[old.id].values)) continue;
  assert.ok(strengthened.includes(old.id),"unrelated existing numeric profile changed: "+old.id);
  changedExistingProfiles.push(old.id);
}
const resolved = roster.map(row=>row.catalogueId || candidates.find(c=>c.number===row.number)?.id);
assert.ok(resolved.every(Boolean),"unresolved roster identity");
assert.equal(new Set(resolved).size,roster.length,"duplicate roster identity");
const effectiveById = new Map(effective.map(p=>[p.id,p]));
const rawAttributes = JSON.parse(fs.readFileSync(new URL("football_attributes.json",root),"utf8"));
const weaknessCatalogue = normalizeWeaknessCatalogue({...JSON.parse(fs.readFileSync(new URL("football_player_weaknesses.json",root),"utf8")),attributes:rawAttributes.attributes,positionDemands:rawAttributes.positionDemands});
let numericProfiles = 0;
let profilesWithStrengths = 0;
let profilesWithDerivedWeaknesses = 0;
const missingStrengths = [];
for (const id of resolved) {
  if (deferred.includes(id)) continue;
  const p = effectiveById.get(id);
  assert.ok(p?.clubAffiliations?.some(a=>a.clubId===club.id), "missing club membership "+id);
  const profile = profiles[id];
  assert.ok(catalogue.attributes.every(a=>Number.isFinite(profile?.values[a.id]) && profile.values[a.id]>=1 && profile.values[a.id]<=20), "invalid numeric profile "+id);
  numericProfiles++;
  if (p.strengths?.length) profilesWithStrengths++; else missingStrengths.push({id,name:p.name});
  if (identifyPlayerWeaknesses(p,{roles,catalogue:weaknessCatalogue}).length) profilesWithDerivedWeaknesses++;
}
assert.equal(numericProfiles,roster.length,"all roster profiles must be present");
assert.equal(profilesWithStrengths,roster.length,"all roster profiles must have effective strengths");
const access = resolveClubSquadAccess({club,players:playerData.players,unlockedPlaceIds:[],squadSize:15});
assert.equal(access.baseSquad.length,20,"Rosenborg season squad depth");
assert.ok(access.baseSquad.every(id=>pool().some(p=>p.id===id)), "foreign player in base squad");
const chiakha = effectiveById.get("amin_chiakha");
if (chiakha) {
  const role = roles.find(r=>r.requires?.includes("pressing") && r.validPositions?.includes("ST")) || roles.find(r=>r.requires?.includes("pressing"));
  assert.ok(role,"missing pressing role");
  const tactic = {id:"test",tags:[]};
  const fit = p=>calculatePlayerMatchFit(p,{position:"ST"},role,tactic,roles);
  const without = {...chiakha,strengths:chiakha.strengths.filter(s=>s!=="pressing")};
  assert.ok(fit(chiakha).roleFit>fit(without).roleFit,"documented pressing must change role fit");
}
const write = process.argv.includes("--write");
assert.ok(!write || deferred.length===0,"deferred profiles: do not write incomplete batch");
if (write && (changed.length || added.length || corrected.length || strengthened.length)) {
  fs.writeFileSync(playerUrl, JSON.stringify(playerData,null,2) + "\n");
  fs.writeFileSync(clubUrl, JSON.stringify(clubData,null,2) + "\n");
  fs.writeFileSync(unlockUrl, JSON.stringify(unlockData,null,2) + "\n");
  fs.writeFileSync(docsUrl, nextDocs);
}
console.log(JSON.stringify({mode:write?"write":"dry-run",changed,added,corrected,strengthened,deferred,newUnlocks,before,after,numericProfiles,profilesWithStrengths,profilesWithDerivedWeaknesses,changedExistingProfiles,missingStrengths,officialListCount:evidence.players.length,additionalContractCount:roster.length-evidence.players.length,source:evidence.source},null,2));
