// Preview-only qualitative claims, no numerical ratings or production approval.
import fs from "node:fs";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {derivePlayerAttributeIndex,normalizeAttributeCatalogue} from "../src/football-player-attributes.js";
const read=p=>JSON.parse(fs.readFileSync(p,"utf8"));
const path="data/football_players.json", doc=read(path), old=structuredClone(doc);
const review=read("docs/research/brann-strength-evidence-2026-12-12.json");
const catalogue=normalizeAttributeCatalogue(read("data/football_attributes.json")),roles=read("data/football_roles.json").roles;
assert.equal(doc.players.length,3461);assert.equal(review.records.length,13);
const ids=new Set(review.records.map(r=>r.id));assert.equal(ids.size,13);
const baseline=derivePlayerAttributeIndex(structuredClone(doc.players),{catalogue,roles});
let count=0, changed=0;
for(const r of review.records){
 const p=doc.players.find(p=>p.id===r.id);assert.ok(p);
 assert.equal(r.publicationAllowed,false);assert.equal(r.approvedNumericRatings,0);
 assert.ok(r.source.startsWith("https://www.brann.no/"));
 assert.ok(p.clubAffiliations.some(a=>a.clubId==="brann"));
 const strengths=r.claims.filter(c=>c.status==="source_supported_for_preview").map(c=>c.token);
 assert.ok(strengths.every(s=>catalogue.byId.has(s)||catalogue.aliases[s]));
 assert.ok(p.strengths.length===0||JSON.stringify(p.strengths)===JSON.stringify(strengths));
 if(strengths.length)changed++;
 p.strengths=strengths;count+=strengths.length;
}
assert.equal(count,12);assert.equal(changed,8);
for(let i=0;i<doc.players.length;i++){
 const p=doc.players[i], prev=old.players[i];
 if(ids.has(p.id))assert.deepEqual({...p,strengths:prev.strengths},prev);
 else assert.deepEqual(p,prev);
}
const next=derivePlayerAttributeIndex(structuredClone(doc.players),{catalogue,roles});
let altered=0;
for(const p of old.players){
 if(!ids.has(p.id))assert.deepEqual(next.profiles[p.id],baseline.profiles[p.id],"unrelated profile changed "+p.id);
 else if(JSON.stringify(next.profiles[p.id].values)!==JSON.stringify(baseline.profiles[p.id].values))altered++;
}
assert.equal(altered,8,"each qualitative profile must affect attributes");
if(process.argv.includes("--write")){
 const branch="data/brann-99-preview-2026-12-12";
 assert.equal(process.env.GITHUB_REF_NAME,branch);
 assert.equal(execFileSync("git",["branch","--show-current"],{encoding:"utf8"}).trim(),branch);
 assert.equal(execFileSync("git",["status","--porcelain"],{encoding:"utf8"}).trim(),"");
 fs.writeFileSync(path,JSON.stringify(doc,null,2)+"\n");
}
console.log(JSON.stringify({previewOnly:true,publicationAllowed:false,qualitativeClaims:count,playersWithClaims:changed,profilesWithChangedAttributes:altered,existingProfilesPreserved:3448,approvedNumericRatings:0,writeRequested:process.argv.includes("--write")}));
