import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {listClubPoolPlayers,isSimulationReadyPlayer} from "../src/football-club-squad.js";
const read=p=>JSON.parse(readFileSync(p,"utf8"));
const playerPath="data/football_players.json",clubPath="data/football_clubs.json";
const original=read(playerPath),data=structuredClone(original),clubs=read(clubPath),oldClubs=structuredClone(clubs);
const manifest=read("docs/research/molde-verified-affiliations-2026-12-13.json");
const byId=new Map(data.players.map(p=>[p.id,p]));
assert.equal(byId.size,data.players.length);
assert.equal(manifest.affiliations.length,22);
const ids=new Set();let added=0;
for(const r of manifest.affiliations){
 const p=byId.get(r.playerId);assert.ok(p&&p.name===r.name&&!ids.has(p.id));ids.add(p.id);
 assert.deepEqual(r.affiliation,{clubId:"molde",relation:"played_for",status:"squad_profile",source:"belagt"});
 const found=p.clubAffiliations.filter(a=>a.clubId==="molde");
 if(found.length){assert.deepEqual(found,[r.affiliation]);continue;}
 p.clubAffiliations.push(structuredClone(r.affiliation));p.clubAffiliations.sort((a,b)=>a.clubId<b.clubId?-1:a.clubId>b.clubId?1:0);added++;
}
const before=listClubPoolPlayers({clubId:"molde",players:original.players});
const pool=listClubPoolPlayers({clubId:"molde",players:data.players}),playable=pool.filter(isSimulationReadyPlayer).length;
assert.equal(pool.length,before.length+added);assert.equal(playable,pool.length);
const club=clubs.clubs.find(c=>c.id==="molde");assert.equal(club.playerPoolSize,before.length);
club.playerPoolSize=pool.length;club.playablePlayerPoolSize=playable;
for(const p of original.players){
 const q=byId.get(p.id);assert.deepEqual({...q,clubAffiliations:ids.has(p.id)&&!p.clubAffiliations.some(a=>a.clubId==="molde")?q.clubAffiliations.filter(a=>a.clubId!=="molde"):q.clubAffiliations},p);
}
for(const c of oldClubs.clubs)if(c.id!=="molde")assert.deepEqual(clubs.clubs.find(x=>x.id===c.id),c);
if(process.argv.includes("--apply")&&added){
 assert.equal(added,22);assert.equal(before.length,89);assert.equal(pool.length,111);
 writeFileSync(playerPath,JSON.stringify(data,null,2)+"\n");writeFileSync(clubPath,JSON.stringify(clubs,null,2)+"\n");
}
console.log("MOLDE_VERIFIED_IMPORT",JSON.stringify({added,before:before.length,after:pool.length,playable,preservedIdentities:data.players.length,applied:process.argv.includes("--apply")&&added>0}));
