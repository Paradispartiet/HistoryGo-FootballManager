import assert from "node:assert/strict";
import fs from "node:fs";
import {describeClubHeritageNames,resolveClubSquadAccess,listClubPoolPlayers} from "../src/football-club-squad.js";
const read=p=>JSON.parse(fs.readFileSync(new URL("../"+p,import.meta.url),"utf8"));
const players=read("data/football_players.json").players;
const clubs=read("data/football_clubs.json").clubs;
const brann=clubs.find(c=>c.id==="brann");
const access=resolveClubSquadAccess({club:brann,players,unlockedPlaceIds:[brann.homePlaceId]});
assert.equal(access.heritage.length,99);
const tronstad=access.heritage.find(p=>p.id==="sondre_tronstad");
assert.equal(tronstad.clubRelation,"contracted_to");
assert.equal(describeClubHeritageNames([tronstad]),tronstad.name+" (kontraktstilknytning; seniorkamp ikke bekreftet)");
const other=access.heritage.filter(p=>p.id!==tronstad.id);
assert.equal(describeClubHeritageNames(other),other.map(p=>p.name).join(", "));
assert.equal(describeClubHeritageNames([]),"");
assert.equal(listClubPoolPlayers({clubId:"brann",players}).length,99);
let legacyClubs=0,legacyProfiles=0;
for(const club of clubs.filter(c=>c.id!=="brann"&&c.homePlaceId&&c.playerPoolStatus==="ready")){
 const access=resolveClubSquadAccess({club,players,unlockedPlaceIds:[club.homePlaceId]});
 if(access.heritage.some(p=>p.clubRelation==="contracted_to"))continue;
 assert.equal(describeClubHeritageNames(access.heritage),access.heritage.map(p=>p.name).join(", "));
 legacyClubs++;legacyProfiles+=access.heritage.length;
}
const app=fs.readFileSync(new URL("../src/app.js",import.meta.url),"utf8");
assert.ok(app.includes("describeClubHeritageNames(access.heritage)"));
console.log(JSON.stringify({ok:true,brannProfiles:99,explicitContractLabels:1,legacyBrannNames:98,legacyClubs,legacyProfiles,canonicalWrites:0}));
