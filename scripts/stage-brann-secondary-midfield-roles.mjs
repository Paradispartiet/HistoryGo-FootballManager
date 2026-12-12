// Apply only the documented secondary DM positions in the isolated preview.
import fs from "node:fs";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {normalizeAttributeCatalogue,derivePlayerAttributeIndex} from "../src/football-player-attributes.js";
import {calculatePositionFit} from "../src/football-fit-engine.js";
import {listClubPoolPlayers,isSimulationReadyPlayer} from "../src/football-club-squad.js";
const read=p=>JSON.parse(fs.readFileSync(p,"utf8"));
const path="data/football_players.json",doc=read(path),original=structuredClone(doc);
const evidence=read("docs/research/brann-secondary-midfield-roles-2026-12-12.json");
const expected=["neraysho_kasanwirjo","niklas_jensen_wassberg"];
assert.deepEqual(evidence.records.map(r=>r.id).sort(),expected.slice().sort());
assert.equal(evidence.approvedNumericRatings,0);
assert.equal(doc.players.length,3461);
const catalogue=normalizeAttributeCatalogue(read("data/football_attributes.json")),roles=read("data/football_roles.json").roles;
const baseline=derivePlayerAttributeIndex(structuredClone(doc.players),{catalogue,roles});
const outcomes=[];
for(const r of evidence.records){
 assert.equal(r.publicationAllowed,false);assert.equal(r.proposed,"usable");assert.equal(r.position,"DM");
 const p=doc.players.find(p=>p.id===r.id);assert.ok(p&&p.clubAffiliations.some(a=>a.clubId==="brann"));
 assert.ok(!p.naturalPositions.includes("DM")&&!p.usablePositions.includes("DM"));
 const before=calculatePositionFit(p,{position:"DM"});
 p.usablePositions.push("DM");
 const after=calculatePositionFit(p,{position:"DM"});
 assert.ok(before<78);assert.equal(after,78);
 outcomes.push({id:p.id,before,after});
}
const next=derivePlayerAttributeIndex(structuredClone(doc.players),{catalogue,roles});
for(let i=0;i<doc.players.length;i++){
 const p=doc.players[i],o=original.players[i];
 if(expected.includes(p.id))assert.deepEqual({...p,usablePositions:o.usablePositions},o);
 else{assert.deepEqual(p,o);assert.deepEqual(next.profiles[p.id],baseline.profiles[p.id]);}
}
const pool=listClubPoolPlayers({clubId:"brann",players:doc.players});
assert.equal(pool.length,99);assert.equal(pool.filter(isSimulationReadyPlayer).length,99);
if(process.argv.includes("--write")){
 const branch="research/brann-midfield-roles-2026-12-12";
 assert.equal(process.env.GITHUB_REF_NAME,branch);
 assert.equal(execFileSync("git",["branch","--show-current"],{encoding:"utf8"}).trim(),branch);
 assert.equal(execFileSync("git",["status","--porcelain"],{encoding:"utf8"}).trim(),"");
 fs.writeFileSync(path,JSON.stringify(doc,null,2)+"\n");
}
console.log(JSON.stringify({previewOnly:true,publicationAllowed:false,unchangedOtherPlayers:3459,brannPool:99,approvedNumericRatings:0,outcomes}));
