// One evidence correction on the isolated Brann review branch.
import fs from "node:fs";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {clubAffiliationFor,listClubPoolPlayers,resolveClubSquadAccess} from "../src/football-club-squad.js";
import {normalizeAttributeCatalogue,derivePlayerAttributeIndex} from "../src/football-player-attributes.js";
const read=p=>JSON.parse(fs.readFileSync(p,"utf8"));
const path="data/football_players.json",doc=read(path),before=structuredClone(doc);
const evidence=read("docs/research/brann-affiliation-evidence-review-2026-12-12.json");
const r=evidence.records.find(r=>r.id==="sondre_tronstad");
assert.equal(r.reviewFlag,"contract_affiliation_not_proof_of_played_for");assert.equal(r.seniorMatchAppearance,"unverified");
const p=doc.players.find(p=>p.id===r.id),a=p.clubAffiliations.find(a=>a.clubId==="brann");
assert.equal(a.source,"belagt");assert.ok(["played_for","contracted_to"].includes(a.relation));
const originalRelation=a.relation;a.relation="contracted_to";
assert.equal(clubAffiliationFor(p,"brann").relation,"contracted_to");
const club=read("data/football_clubs.json").clubs.find(c=>c.id==="brann");
const pool=listClubPoolPlayers({clubId:"brann",players:doc.players});
assert.equal(pool.length,99);
const access=resolveClubSquadAccess({club,players:doc.players,unlockedPlaceIds:[club.homePlaceId]});
assert.equal(access.heritage.length,99);
const shown=access.heritage.find(q=>q.id===p.id);assert.equal(shown.clubRelation,"contracted_to");assert.equal(shown.clubStatusLabel,"Kontraktstilknytning");
for(const q of doc.players){const old=before.players.find(o=>o.id===q.id);if(q.id!==p.id)assert.deepEqual(q,old);else{const restored=structuredClone(q);restored.clubAffiliations.find(a=>a.clubId==="brann").relation=originalRelation;assert.deepEqual(restored,old);}}
const catalogue=normalizeAttributeCatalogue(read("data/football_attributes.json")),roles=read("data/football_roles.json").roles;
const b=derivePlayerAttributeIndex(structuredClone(before.players),{catalogue,roles});
const n=derivePlayerAttributeIndex(structuredClone(doc.players),{catalogue,roles});
assert.deepEqual(n,b);
if(process.argv.includes("--write")){
 const branch="research/brann-final-class-review-2026-12-12";
 assert.equal(process.env.GITHUB_REF_NAME,branch);assert.equal(execFileSync("git",["branch","--show-current"],{encoding:"utf8"}).trim(),branch);
 assert.equal(execFileSync("git",["status","--porcelain"],{encoding:"utf8"}).trim(),"");
 if(originalRelation!=="contracted_to")fs.writeFileSync(path,JSON.stringify(doc,null,2)+"\n");
}
console.log(JSON.stringify({previewOnly:true,publicationAllowed:false,player:p.id,relation:a.relation,originalRelation,unchangedOtherPlayers:doc.players.length-1,unchangedAttributeProfiles:doc.players.length,brannPool:pool.length}));
