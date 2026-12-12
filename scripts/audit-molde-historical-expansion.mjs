import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {listClubPoolPlayers,isSimulationReadyPlayer} from "../src/football-club-squad.js";
const read=p=>JSON.parse(readFileSync(p,"utf8"));
const original=read("data/football_players.json").players;
const old=read("docs/research/molde-player-evidence-2026-12-12.json");
const packet=read("docs/research/molde-historical-expansion-2026-12-13.json");
assert.equal(packet.schema,"molde-historical-expansion-v1");
assert.equal(packet.publicationAllowed,false);
const preview=structuredClone(original),byId=new Map(preview.map(p=>[p.id,p]));
assert.equal(byId.size,original.length);
const key=s=>s.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]/g,"");
const names=new Set(original.map(p=>key(p.name))),seen=new Set(),proposed=new Set(),proposedNames=new Set();
const check=r=>{assert.equal(r.approval,"research_only");assert.equal(r.publicationAllowed,false);assert.ok(r.source.startsWith("https://www.moldefk.no/")&&r.evidence);};
const before=listClubPoolPlayers({clubId:"molde",players:preview}).length;
for(const r of [...old.affiliations,...packet.affiliations]){
 check(r);const p=byId.get(r.playerId);assert.ok(p&&p.name===r.name&&!seen.has(p.id));
 assert.ok(!p.clubAffiliations.some(a=>a.clubId==="molde"));
 assert.deepEqual(r.affiliation,{clubId:"molde",relation:"played_for",status:"squad_profile",source:"belagt"});
 seen.add(p.id);p.clubAffiliations.push(structuredClone(r.affiliation));p.clubAffiliations.sort((a,b)=>a.clubId<b.clubId?-1:a.clubId>b.clubId?1:0);
}
for(const r of packet.identities){
 check(r);const n=key(r.name);assert.ok(!byId.has(r.candidateId)&&!names.has(n)&&!proposed.has(r.candidateId)&&!proposedNames.has(n),r.name);
 proposed.add(r.candidateId);proposedNames.add(n);
}
for(const p of original){const q=byId.get(p.id);assert.deepEqual({...q,clubAffiliations:seen.has(p.id)?q.clubAffiliations.filter(a=>a.clubId!=="molde"):q.clubAffiliations},p);}
const pool=listClubPoolPlayers({clubId:"molde",players:preview});assert.equal(pool.length,before+seen.size);assert.equal(preview.length,original.length);
assert.equal(execFileSync("git",["status","--porcelain"],{encoding:"utf8"}).trim(),"");
console.log("MOLDE_HISTORICAL_EXPANSION",JSON.stringify({before,after:pool.length,playable:pool.filter(isSimulationReadyPlayer).length,newAffiliations:packet.affiliations.length,previousAffiliations:old.affiliations.length,identityCandidates:proposed.size,identitiesImported:0,preservedIdentities:original.length,canonicalWrite:false,publicationAllowed:false}));
