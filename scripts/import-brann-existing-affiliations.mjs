import fs from "node:fs";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {listClubPoolPlayers,isSimulationReadyPlayer} from "../src/football-club-squad.js";
const ids=["leo_cornic","joachim_soltvedt","vetle_dragsnes","thore_pedersen","sondre_tronstad","sakarias_opsahl","ulrik_mathisen","kristian_eriksen","niklas_castro","noah_jean_holm","julian_laegreid"];
const paths=["data/football_players.json","data/football_clubs.json"];
const read=p=>JSON.parse(fs.readFileSync(p,"utf8"));
const [players,clubs]=paths.map(read);
const old=structuredClone(players),oldClubs=structuredClone(clubs);
const club=clubs.clubs.find(c=>c.id==="brann");
assert.equal(players.players.length,3448);
assert.equal(new Set(players.players.map(p=>p.id)).size,3448);
const pool=()=>listClubPoolPlayers({clubId:"brann",players:players.players});
const before=pool().length;
assert.ok([75,86].includes(before));
assert.equal(club.playerPoolSize,before);
assert.equal(club.playablePlayerPoolSize,pool().filter(isSimulationReadyPlayer).length);
let added=0;
for(const id of ids){
 const p=players.players.find(p=>p.id===id);
 assert.ok(p);
 const matches=p.clubAffiliations.filter(a=>a.clubId==="brann");
 assert.ok(matches.length<=1);
 if(!matches.length){p.clubAffiliations.push({clubId:"brann",relation:"played_for",status:"squad_profile",source:"belagt"});added++;}
}
assert.ok(added===11||added===0);
const check=structuredClone(players);
for(const p of check.players.filter(p=>ids.includes(p.id))) {
 const previous=old.players.find(q=>q.id===p.id);
 if(!previous.clubAffiliations.some(a=>a.clubId==="brann"))p.clubAffiliations.pop();
}
assert.deepEqual(check,old);
assert.equal(pool().length,86);
assert.equal(pool().filter(isSimulationReadyPlayer).length,86);
club.playerPoolSize=86;club.playablePlayerPoolSize=86;
const cc=structuredClone(clubs);
Object.assign(cc.clubs.find(c=>c.id==="brann"),{playerPoolSize:before,playablePlayerPoolSize:before});
assert.deepEqual(cc,oldClubs);
if(process.argv.includes("--write")){
 assert.equal(process.env.GITHUB_REF_NAME,"data/brann-existing-affiliations-2026-12-11");
 assert.equal(execFileSync("git",["branch","--show-current"],{encoding:"utf8"}).trim(),"data/brann-existing-affiliations-2026-12-11");
 if(added===11){
  for(const [i,doc] of [players,clubs].entries())fs.writeFileSync(paths[i],JSON.stringify(doc,null,2)+"\n");
 }
}
console.log(JSON.stringify({added,poolBefore:before,poolAfter:86,identities:3448,otherChanges:0,writeRequested:process.argv.includes("--write")}));
