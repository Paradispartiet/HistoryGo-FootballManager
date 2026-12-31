import assert from "node:assert/strict";
import {reconcileMoldeAffiliation} from "./molde-affiliation-preview.mjs";
import {readFileSync,writeFileSync} from "node:fs";
import {derivePlayerAttributeIndex,normalizeAttributeCatalogue} from "../src/football-player-attributes.js";
import {listClubPoolPlayers,isSimulationReadyPlayer,buildClubBaseSquad} from "../src/football-club-squad.js";
const read=p=>JSON.parse(readFileSync(p,"utf8"));
const players=read("data/football_players.json").players;
const first=read("docs/research/molde-player-evidence-2026-12-12.json");
const next=read("docs/research/molde-historical-expansion-2026-12-13.json");
const research=read("docs/research/molde-identity-profiles-2026-12-13.json");
const preview=structuredClone(players),byId=new Map(preview.map(p=>[p.id,p]));
const reviewed=new Map(research.profiles.map(p=>[p.candidateId,p]));
const before=listClubPoolPlayers({clubId:"molde",players:preview});
const affIds=new Set(),affRecords=new Set();
for(const r of [...first.affiliations,...next.affiliations]){
 const p=byId.get(r.playerId);
 if(reconcileMoldeAffiliation(p,r,affRecords))affIds.add(p.id);
}
const newIds=new Set(),positioned=new Set();
for(const r of next.identities){
 const review=reviewed.get(r.candidateId);assert.ok(review&&!byId.has(r.candidateId)&&!newIds.has(r.candidateId));
 assert.equal(review.publicationAllowed,false);assert.equal(r.publicationAllowed,false);
 const position=review.naturalPositionCandidate;
 // Minimal test-only records. No guessed classHeight, role or strength ratings.
 // Not suitable for serializing to the canonical catalogue.
 const candidate={id:r.candidateId,name:r.name,naturalPositions:position?[position]:[],usablePositions:[],strengths:[],clubAffiliations:[{clubId:"molde",relation:"played_for",status:"squad_profile",source:"belagt"}]};
 assert.equal(isSimulationReadyPlayer(candidate),Boolean(position));
 if(position)positioned.add(candidate.id);newIds.add(candidate.id);
 preview.push(candidate);
}
const pool=listClubPoolPlayers({clubId:"molde",players:preview});
const playable=pool.filter(isSimulationReadyPlayer);
assert.equal(pool.length,before.length+affIds.size+newIds.size);
assert.equal(playable.length,before.filter(isSimulationReadyPlayer).length+preview.filter(p=>affIds.has(p.id)&&isSimulationReadyPlayer(p)).length+positioned.size);
assert.equal(new Set(preview.map(p=>p.id)).size,preview.length);
for(const p of players){const q=byId.get(p.id);assert.deepEqual({...q,clubAffiliations:affIds.has(p.id)?q.clubAffiliations.filter(a=>a.clubId!=="molde"):q.clubAffiliations},p);}
const squad=buildClubBaseSquad({players:pool,clubId:"molde",size:20});
assert.equal(squad.length,20);assert.equal(new Set(squad).size,20);
assert.ok(squad.every(id=>playable.some(p=>p.id===id)));
const catalogue=normalizeAttributeCatalogue(read("data/football_attributes.json"));
const roles=read("data/football_roles.json").roles;
const beforeIndex=derivePlayerAttributeIndex(structuredClone(players),{catalogue,roles});
const afterIndex=derivePlayerAttributeIndex(structuredClone(preview),{catalogue,roles});
for(const p of players)assert.deepEqual(afterIndex.profiles[p.id],beforeIndex.profiles[p.id],p.id);
for(const id of positioned){
 const p=afterIndex.profiles[id];assert.ok(p,id);
 assert.equal(Object.keys(p.values).length,read("data/football_attributes.json").attributes.length,id);
 assert.ok(Object.values(p.values).every(v=>Number.isInteger(v)&&v>=1&&v<=20),id);
}
if(process.argv[2]){
 const candidateRows=preview.filter(p=>newIds.has(p.id));
 writeFileSync(process.argv[2],JSON.stringify({schema:"molde-import-preview-v1",publicationAllowed:false,canonicalWrite:false,affiliations:[...first.affiliations,...next.affiliations],identityPrototypes:candidateRows,generatedAttributeProfiles:candidateRows.filter(p=>positioned.has(p.id)).map(p=>({id:p.id,profile:afterIndex.profiles[p.id],provisional:true}))},null,2)+"\n");
}
console.log("MOLDE_CATALOGUE_MATERIALIZATION",JSON.stringify({original:before.length,affiliations:affIds.size,alreadyImportedAffiliations:affRecords.size-affIds.size,documented:pool.length,positionEligible:playable.length,archiveOnly:newIds.size-positioned.size,newIdentityPrototypes:newIds.size,newPositionEligible:positioned.size,baseSquad:squad.length,attributeProfilesChecked:positioned.size,existingAttributeProfilesPreserved:players.length,unchangedOriginalIdentities:players.length,canonicalWrite:false,fullRatingsApproved:false}));
