// Preview-only documented secondary position; never publish automatically.
import fs from "node:fs";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {normalizeAttributeCatalogue,derivePlayerAttributeIndex} from "../src/football-player-attributes.js";
import {calculatePositionFit} from "../src/football-fit-engine.js";
import {listClubPoolPlayers,isSimulationReadyPlayer} from "../src/football-club-squad.js";
const read=p=>JSON.parse(fs.readFileSync(p,"utf8"));
const path="data/football_players.json",doc=read(path),original=structuredClone(doc);
const catalogue=normalizeAttributeCatalogue(read("data/football_attributes.json")),roles=read("data/football_roles.json").roles;
const evidence=read("docs/research/brann-season-evidence-2026-12-12.json");
const record=evidence.records.find(r=>r.id==="jonas_torsvik");
assert.equal(evidence.publicationAllowed,false);assert.ok(record.recommendation.RB);
assert.ok(record.sources.some(s=>s.matches?.filter(m=>m.position==="RB").length>=3));
const p=doc.players.find(p=>p.id==="jonas_torsvik");assert.ok(p.naturalPositions.includes("LB"));
assert.ok(!p.naturalPositions.includes("RB")&&!p.usablePositions.includes("RB"));
const before=calculatePositionFit(p,{position:"RB"});
const baseline=derivePlayerAttributeIndex(structuredClone(doc.players),{catalogue,roles});
p.usablePositions.push("RB");
assert.equal(before,66);assert.equal(calculatePositionFit(p,{position:"RB"}),78);
assert.equal(calculatePositionFit(p,{position:"LB"}),96);
const next=derivePlayerAttributeIndex(structuredClone(doc.players),{catalogue,roles});
for(const old of original.players){
 const current=doc.players.find(q=>q.id===old.id);
 if(old.id===p.id)assert.deepEqual({...current,usablePositions:old.usablePositions},old);
 else assert.deepEqual(current,old);
 assert.deepEqual(next.profiles[old.id].values,baseline.profiles[old.id].values,"attribute changed "+old.id);
}
assert.equal(doc.players.length,3461);
const pool=listClubPoolPlayers({clubId:"brann",players:doc.players});
assert.equal(pool.length,99);assert.equal(pool.filter(isSimulationReadyPlayer).length,99);
if(process.argv.includes("--write")){
 const branch="research/brann-season-evidence-2026-12-12";
 assert.equal(process.env.GITHUB_REF_NAME,branch);
 assert.equal(execFileSync("git",["branch","--show-current"],{encoding:"utf8"}).trim(),branch);
 assert.equal(execFileSync("git",["status","--porcelain"],{encoding:"utf8"}).trim(),"");
 fs.writeFileSync(path,JSON.stringify(doc,null,2)+"\n");
}
console.log(JSON.stringify({previewOnly:true,publicationAllowed:false,positionFitBefore:before,positionFitAfter:78,unchangedOtherPlayers:3460,unchangedAttributeProfiles:3461,brannPool:99,approvedNumericRatings:0}));
