import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {listClubPoolPlayers,isSimulationReadyPlayer,buildClubBaseSquad} from "../src/football-club-squad.js";
const read=p=>JSON.parse(readFileSync(p,"utf8"));
const players=read("data/football_players.json").players;
const first=read("docs/research/molde-player-evidence-2026-12-12.json");
const next=read("docs/research/molde-historical-expansion-2026-12-13.json");
const research=read("docs/research/molde-identity-profiles-2026-12-13.json");
const preview=structuredClone(players),byId=new Map(preview.map(p=>[p.id,p]));
const reviewed=new Map(research.profiles.map(p=>[p.candidateId,p]));
const before=listClubPoolPlayers({clubId:"molde",players:preview});
const affIds=new Set();
for(const r of [...first.affiliations,...next.affiliations]){
 const p=byId.get(r.playerId);assert.ok(p&&p.name===r.name&&!affIds.has(p.id));
 assert.ok(!p.clubAffiliations.some(a=>a.clubId==="molde"));affIds.add(p.id);
 p.clubAffiliations.push(structuredClone(r.affiliation));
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
console.log("MOLDE_CATALOGUE_MATERIALIZATION",JSON.stringify({original:before.length,affiliations:affIds.size,documented:pool.length,positionEligible:playable.length,archiveOnly:newIds.size-positioned.size,newIdentityPrototypes:newIds.size,newPositionEligible:positioned.size,baseSquad:squad.length,unchangedOriginalIdentities:players.length,canonicalWrite:false,fullRatingsApproved:false}));
