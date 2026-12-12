import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>JSON.parse(readFileSync(p,"utf8"));
const packet=read("docs/research/molde-identity-profiles-2026-12-13.json");
const expansion=read("docs/research/molde-historical-expansion-2026-12-13.json");
const players=read("data/football_players.json").players;
const tokens=new Set(read("data/football_attributes.json").attributes.map(a=>a.id));
const candidates=new Set(expansion.identities.map(r=>r.candidateId)),existing=new Set(players.map(p=>p.id)),seen=new Set();
assert.equal(packet.schema,"molde-identity-profiles-v1");
assert.equal(packet.publicationAllowed,false);
let positionCandidates=0,traitCandidates=0,playersWithTraits=0;
for(const p of packet.profiles){
 assert.ok(candidates.has(p.candidateId)&&!existing.has(p.candidateId)&&!seen.has(p.candidateId));
 seen.add(p.candidateId);
 assert.equal(p.approval,"research_only");assert.equal(p.publicationAllowed,false);
 assert.match(p.source,/^https:\/\//);assert.ok(p.evidence&&p.scope);
 assert.ok(p.naturalPositionCandidate===null||["GK","CB","LB","LW","ST","CM"].includes(p.naturalPositionCandidate));
 assert.ok(p.strengthCandidates.every(t=>tokens.has(t)));
 assert.equal(new Set(p.strengthCandidates).size,p.strengthCandidates.length);
 positionCandidates+=Number(p.naturalPositionCandidate!==null);
 traitCandidates+=p.strengthCandidates.length;playersWithTraits+=Number(p.strengthCandidates.length>0);
}
assert.equal(seen.size,candidates.size);
console.log("MOLDE_IDENTITY_PROFILES",JSON.stringify({reviewed:seen.size,positionCandidates,traitCandidates,playersWithTraits,unresolvedPositions:seen.size-positionCandidates,canonicalWrite:false,publicationAllowed:false}));
