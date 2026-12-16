// Guarded, idempotent preview of seven verified senior club affiliations.
import assert from "node:assert/strict";
import fs from "node:fs";
import {listClubPoolPlayers,isSimulationReadyPlayer} from "../src/football-club-squad.js";
import {normalizeAttributeCatalogue,derivePlayerAttributeIndex} from "../src/football-player-attributes.js";
const read=p=>JSON.parse(fs.readFileSync(new URL("../"+p,import.meta.url),"utf8"));
const base=read("data/football_players.json").players;
const evidence=read("docs/research/valerenga-existing-affiliation-evidence-2026-12-12.json");
const catalogue=normalizeAttributeCatalogue(read("data/football_attributes.json"));
const roles=read("data/football_roles.json").roles;
const pool=players=>listClubPoolPlayers({clubId:evidence.clubId,players});
assert.equal(evidence.records.length,7);
assert.equal(new Set(base.map(p=>p.id)).size,base.length);
const candidate=structuredClone(base);
const index=new Map(candidate.map(p=>[p.id,p]));
function add(){
 let changes=0;
 for(const record of evidence.records){
  assert.ok(record.source.startsWith("https://")&&record.claim);
  assert.equal(record.affiliation.clubId,evidence.clubId);
  assert.equal(record.affiliation.relation,"played_for");
  const p=index.get(record.playerId);assert.ok(p,record.playerId);
  const matches=p.clubAffiliations.filter(a=>a.clubId===evidence.clubId);
  assert.ok(matches.length<=1);
  if(matches.length){assert.deepEqual(matches[0],record.affiliation);continue;}
  p.clubAffiliations.push(record.affiliation);
  p.clubAffiliations.sort((a,b)=>a.clubId<b.clubId?-1:a.clubId>b.clubId?1:0);
  changes++;
 }
 return changes;
}
const added=add();assert.equal(add(),0);
assert.equal(candidate.length,base.length);
assert.equal(pool(candidate).length,pool(base).length+added);
assert.equal(pool(candidate).filter(isSimulationReadyPlayer).length,pool(base).filter(isSimulationReadyPlayer).length+added);
const allowed=new Set(evidence.records.map(x=>x.playerId));
for(let i=0;i<base.length;i++){
 const old=base[i],next=candidate[i];
 if(!allowed.has(old.id))assert.deepEqual(next,old);
 const {clubAffiliations:a,...x}=old,{clubAffiliations:b,...y}=next;
 assert.deepEqual(x,y);
 for(const aff of a??[])assert.ok(b.some(z=>JSON.stringify(z)===JSON.stringify(aff)));
}
const before=derivePlayerAttributeIndex(structuredClone(base),{catalogue,roles});
const after=derivePlayerAttributeIndex(structuredClone(candidate),{catalogue,roles});
for(const p of base)assert.deepEqual(after.profiles[p.id],before.profiles[p.id],"attribute drift "+p.id);
console.log(JSON.stringify({mode:"read-only",catalogue:base.length,originalPool:pool(base).length,proposedPool:pool(candidate).length,playable:pool(candidate).filter(isSimulationReadyPlayer).length,added,repeatAdded:0,unchangedAttributeProfiles:base.length},null,2));
