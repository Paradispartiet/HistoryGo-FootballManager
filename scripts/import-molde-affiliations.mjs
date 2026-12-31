// Import only documented club affiliations; preserve all player attributes.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {reconcileMoldeAffiliation} from './molde-affiliation-preview.mjs';
import {listClubPoolPlayers,isSimulationReadyPlayer} from '../src/football-club-squad.js';
import {derivePlayerAttributeIndex,normalizeAttributeCatalogue} from '../src/football-player-attributes.js';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const original=read('data/football_players.json'), clubs=read('data/football_clubs.json');
const records=['docs/research/molde-player-evidence-2026-12-12.json','docs/research/molde-historical-expansion-2026-12-13.json'].flatMap(p=>read(p).affiliations);
assert.equal(records.length,22);
function migrate(input){
 const result=structuredClone(input), byId=new Map(result.players.map(p=>[p.id,p])),seen=new Set();
 assert.equal(byId.size,result.players.length);
 let added=0;
 for(const r of records){
  assert.ok(r.source.startsWith('https://www.moldefk.no/')&&r.evidence);
  added+=Number(reconcileMoldeAffiliation(byId.get(r.playerId),r,seen));
 }
 return {result,added};
}
const {result,added}=migrate(original),repeat=migrate(result);
assert.equal(repeat.added,0);assert.deepEqual(repeat.result,result);
const restored=structuredClone(result);
for(let i=0;i<restored.players.length;i++)restored.players[i].clubAffiliations=original.players[i].clubAffiliations;
assert.deepEqual(restored,original);
const catalogue=normalizeAttributeCatalogue(read('data/football_attributes.json')), roles=read('data/football_roles.json').roles;
assert.deepEqual(derivePlayerAttributeIndex(structuredClone(result.players),{catalogue,roles}),derivePlayerAttributeIndex(structuredClone(original.players),{catalogue,roles}));
const before=listClubPoolPlayers({clubId:'molde',players:original.players});
const after=listClubPoolPlayers({clubId:'molde',players:result.players});
assert.equal(after.length,before.length+added);
const updatedClubs=structuredClone(clubs),club=updatedClubs.clubs.find(c=>c.id==='molde');
club.playerPoolSize=after.length;club.playablePlayerPoolSize=after.filter(isSimulationReadyPlayer).length;
if(process.argv.includes('--write')){
 fs.writeFileSync('data/football_players.json',JSON.stringify(result,null,2)+'\n');
 fs.writeFileSync('data/football_clubs.json',JSON.stringify(updatedClubs,null,2)+'\n');
}
console.log(JSON.stringify({added,before:before.length,after:after.length,playable:club.playablePlayerPoolSize,preservedProfiles:original.players.length,idempotent:true}));
