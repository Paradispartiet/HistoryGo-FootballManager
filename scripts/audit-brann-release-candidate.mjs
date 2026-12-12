// Release-candidate audit: validate the exact Brann delta against the known main baseline.
// A successful structural audit is not approval of the provisional career levels.
import fs from "node:fs";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {normalizeAttributeCatalogue,derivePlayerAttributeIndex} from "../src/football-player-attributes.js";
import {listClubPoolPlayers,isSimulationReadyPlayer,clubAffiliationFor} from "../src/football-club-squad.js";
const baselineRef=process.env.BRANN_BASE_SHA||"3fc493d43abb77b4a454a9329554a9d49c3cb1f3";
assert.match(baselineRef,/^[0-9a-f]{40}$/);
const read=p=>JSON.parse(fs.readFileSync(p,"utf8"));
const old=p=>JSON.parse(execFileSync("git",["show",baselineRef+":"+p],{encoding:"utf8",maxBuffer:32*1024*1024}));
const pp="data/football_players.json",cp="data/football_clubs.json";
const previous=old(pp),current=read(pp),before=previous.players,after=current.players;
assert.equal(before.length,3448);assert.equal(after.length,3461);
const map=new Map(after.map(p=>[p.id,p]));assert.equal(map.size,after.length);
const levels=read("docs/research/brann-new-identity-calibration-2026-12-11.json").records;
const strengths=read("docs/research/brann-strength-evidence-2026-12-12.json").records;
const review=read("docs/research/brann-affiliation-evidence-review-2026-12-12.json");
const additions=new Set(review.records.map(r=>r.id));assert.equal(additions.size,24);
assert.equal(review.publicationAllowed,false);
const oldIds=new Set(before.map(p=>p.id));
let existingAffiliationsAdded=0;
for(const p of before){
 const q=map.get(p.id);assert.ok(q,"lost identity "+p.id);
 const restored=structuredClone(q);
 if(additions.has(p.id)){
  assert.ok(!clubAffiliationFor(p,"brann"));const a=clubAffiliationFor(q,"brann");assert.ok(a);
  assert.equal(a.source,"belagt");assert.equal(a.relation,p.id==="sondre_tronstad"?"contracted_to":"played_for");
  restored.clubAffiliations=restored.clubAffiliations.filter(a=>a.clubId!=="brann");existingAffiliationsAdded++;
 }
 assert.deepEqual(restored,p,"unexpected change "+p.id);
}
assert.equal(existingAffiliationsAdded,11);
const fresh=after.filter(p=>!oldIds.has(p.id));assert.equal(fresh.length,13);
assert.deepEqual(fresh.map(p=>p.id).sort(),levels.map(r=>r.id).sort());
let strengthCount=0,emptyStrengthProfiles=0;
for(const p of fresh){
 const r=levels.find(r=>r.id===p.id),s=strengths.find(r=>r.id===p.id);
 assert.ok(additions.has(p.id)&&r&&s);assert.equal(p.classSource,"utledet");
 assert.equal(p.classHeight,Math.round((r.provisionalClassInterval[0]+r.provisionalClassInterval[1])/2));
 assert.equal(r.approvedNumericRatings,0);assert.equal(r.publicationAllowed,false);
 assert.equal(s.approvedNumericRatings,0);assert.equal(s.publicationAllowed,false);
 assert.deepEqual(p.strengths,s.claims.filter(c=>c.status==="source_supported_for_preview").map(c=>c.token));
 assert.ok(clubAffiliationFor(p,"brann"));strengthCount+=p.strengths.length;if(!p.strengths.length)emptyStrengthProfiles++;
}
assert.equal(strengthCount,12);assert.equal(emptyStrengthProfiles,5);
for(const [id,pos] of [["jonas_torsvik","RB"],["neraysho_kasanwirjo","DM"],["niklas_jensen_wassberg","DM"]]){
 const p=map.get(id);assert.ok(p.usablePositions.includes(pos)&&!p.naturalPositions.includes(pos));
}
const clubs=read(cp),oldClubs=old(cp);
const restoredClubs=structuredClone(clubs);
const b=restoredClubs.clubs.find(c=>c.id==="brann");assert.equal(b.playerPoolSize,99);assert.equal(b.playablePlayerPoolSize,99);
b.playerPoolSize=75;b.playablePlayerPoolSize=75;
assert.deepEqual(restoredClubs,oldClubs,"unrelated club metadata changed");
const pool=listClubPoolPlayers({clubId:"brann",players:after});assert.equal(pool.length,99);assert.equal(pool.filter(isSimulationReadyPlayer).length,99);
const catalogue=normalizeAttributeCatalogue(read("data/football_attributes.json")),roles=read("data/football_roles.json").roles;
const prevIndex=derivePlayerAttributeIndex(structuredClone(before),{catalogue,roles}),nextIndex=derivePlayerAttributeIndex(structuredClone(after),{catalogue,roles});
for(const p of before)assert.deepEqual(nextIndex.profiles[p.id].values,prevIndex.profiles[p.id].values,"changed legacy attributes "+p.id);
console.log(JSON.stringify({ok:true,baselineRef,existingIdentitiesPreserved:3448,existingAffiliationsAdded,newIdentities:13,brannPool:99,unchangedLegacyAttributeProfiles:3448,strengthCount,emptyStrengthProfiles,positionsAdded:3,unrelatedClubChanges:0,approvedNumericRatings:0,publicationAllowed:false}));
