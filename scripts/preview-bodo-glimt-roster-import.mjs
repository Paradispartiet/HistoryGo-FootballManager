// Read-only audit; no canonical mutations or fabricated ratings.
import fs from "node:fs";
import assert from "node:assert/strict";
import {normalizeAttributeCatalogue,derivePlayerAttributeIndex} from "../src/football-player-attributes.js";
import {listClubPoolPlayers,isSimulationReadyPlayer} from "../src/football-club-squad.js";
const read=p=>JSON.parse(fs.readFileSync(new URL("../"+p,import.meta.url),"utf8"));
const research=read("docs/research/bodo-glimt-a-team-2026-12-10.json");
const original=read("data/football_players.json").players;
const clubs=read("data/football_clubs.json").clubs;
const club=clubs.find(c=>c.id===research.clubId);
const catalogue=normalizeAttributeCatalogue(read("data/football_attributes.json"));
const roles=read("data/football_roles.json").roles;
const trial=structuredClone(original);
const byId=new Map(trial.map(p=>[p.id,p]));
const pool=()=>listClubPoolPlayers({clubId:club.id,players:trial});
assert.ok(!process.argv.includes("--write"));
assert.equal(research.players.length,24);
assert.equal(new Set(research.players.map(p=>p.number)).size,24);
assert.equal(new Set(research.players.map(p=>p.catalogueId||p.candidateId)).size,24);
assert.equal(byId.size,trial.length);
assert.equal(pool().length,club.playerPoolSize);
assert.equal(catalogue.attributes.length,58);
const before=derivePlayerAttributeIndex(trial,{catalogue,roles});
const baseline=structuredClone(trial);
const valid=new Set(catalogue.attributes.map(a=>a.id));
const touched=new Set();
let adds=0, skillProfiles=0, skillTokens=0;
for(const row of research.players){
  assert.ok(row.candidateStrengths.every(s=>valid.has(s)));
  assert.equal(new Set(row.candidateStrengths).size,row.candidateStrengths.length);
  if(row.evidence) assert.match(row.evidence.source,/^https:\/\//);
  if(!row.catalogueId){
    assert.ok(row.candidateId&&!byId.has(row.candidateId));
    continue; // unresolved identities intentionally NOT materialized
  }
  const p=byId.get(row.catalogueId);
  assert.ok(p,row.name);
  const raw=original.find(x=>x.id===p.id);
  assert.deepEqual(raw.naturalPositions,row.rawPositions);
  assert.deepEqual(raw.strengths,row.rawStrengths);
  const affiliated=p.clubAffiliations.some(a=>a.clubId===club.id);
  assert.equal(affiliated,row.review==="existing_affiliation");
  if(!affiliated){
    p.clubAffiliations.push({clubId:club.id,relation:"played_for",status:"squad_profile",source:"belagt"});
    adds++;
  }
  // Rehearse only qualitative observer/self-report claims on existing IDs.
  // Statistical candidates are excluded pending contextual validation.
  if(row.evidence?.kind==="technical_observer"||row.evidence?.kind==="self_report"){
    p.strengths=[...new Set([...p.strengths,...row.candidateStrengths])];
    if(row.candidateStrengths.length){skillProfiles++;skillTokens+=row.candidateStrengths.length;}
  }
  touched.add(p.id);
}
const after=derivePlayerAttributeIndex(trial,{catalogue,roles});
for(const p of baseline){
  const now=byId.get(p.id);
  assert.deepEqual(now.naturalPositions,p.naturalPositions);
  assert.deepEqual(now.sourcePlaceIds,p.sourcePlaceIds);
  assert.ok(p.clubAffiliations.every(a=>now.clubAffiliations.some(b=>JSON.stringify(a)===JSON.stringify(b))));
  assert.ok(p.strengths.every(s=>now.strengths.includes(s)));
  if(!touched.has(p.id))assert.deepEqual(after.profiles[p.id].values,before.profiles[p.id].values,"unrelated profile drift: "+p.id);
}
for(const id of touched){
  assert.ok(catalogue.attributes.every(a=>Number.isFinite(after.profiles[id].values[a.id])&&after.profiles[id].values[a.id]>=1&&after.profiles[id].values[a.id]<=20));
}
assert.equal(adds,5);
assert.equal(pool().length,club.playerPoolSize+adds);
assert.equal(trial.length,original.length);
assert.deepEqual(original,read("data/football_players.json").players);
console.log(JSON.stringify({mode:"read-only existing identity rehearsal",canonicalWrites:0,roster:24,existingIdentities:touched.size,unresolvedIdentities:5,affiliationAdds:adds,poolBefore:club.playerPoolSize,poolAfter:pool().length,playablePoolAfter:pool().filter(isSimulationReadyPlayer).length,skillProfiles,skillTokens,publicationBlocked:true},null,2));
