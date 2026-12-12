// Narrow, idempotent affiliation migration; no new identities, ratings or unlocks.
import fs from "node:fs";
import assert from "node:assert/strict";
import {listClubPoolPlayers,isSimulationReadyPlayer} from "../src/football-club-squad.js";
import {normalizeAttributeCatalogue,derivePlayerAttributeIndex} from "../src/football-player-attributes.js";
const path=p=>new URL("../data/"+p,import.meta.url);
const read=p=>JSON.parse(fs.readFileSync(path(p),"utf8"));
const ids=["sondre_auklend","joshua_kitolano","ole_didrik_blomberg","ola_brynhildsen","andreas_helmersen"];
const clubId="bodo_glimt";
const sources={
  sondre_auklend:"https://www.glimt.no/nyheter/sondre-er-ny-glimt-spiller--foles-utrolig-deilig",
  joshua_kitolano:"https://www.glimt.no/nyheter/joshua-kitolano-blir-glimt-spiller",
  ole_didrik_blomberg:"https://www.glimt.no/nyheter/ole-didrik-blomberg-klar-for-glimt--spent-og-glad",
  ola_brynhildsen:"https://www.fcm.dk/nyheder/ola-brynhildsen-solgt-til-bodoe-glimt/",
  andreas_helmersen:"https://www.glimt.no/lag"
};
const original=read("football_players.json"), originalClubs=read("football_clubs.json");
const catalogue=normalizeAttributeCatalogue(read("football_attributes.json")),roles=read("football_roles.json").roles;
function migrate(playersDoc,clubsDoc){
  const data=structuredClone(playersDoc),clubs=structuredClone(clubsDoc);
  const club=clubs.clubs.find(c=>c.id===clubId);
  assert.ok(club&&club.homePlaceId==="aspmyra_stadion");
  assert.equal(new Set(data.players.map(p=>p.id)).size,data.players.length);
  const before=listClubPoolPlayers({clubId,players:data.players});
  assert.equal(club.playerPoolSize,before.length,"stale declared pool");
  assert.equal(club.playablePlayerPoolSize,before.filter(isSimulationReadyPlayer).length);
  let added=0;
  for(const id of ids){
    const p=data.players.find(p=>p.id===id);
    assert.ok(p&&isSimulationReadyPlayer(p),id);
    assert.match(sources[id],/^https:\/\//);
    const aff=p.clubAffiliations.filter(a=>a.clubId===clubId);
    assert.ok(aff.length<=1,id+" duplicate");
    if(!aff.length){p.clubAffiliations.push({clubId,relation:"played_for",status:"squad_profile",source:"belagt"});added++;}
    p.clubAffiliations.sort((a,b)=>a.clubId.localeCompare(b.clubId));
  }
  const after=listClubPoolPlayers({clubId,players:data.players});
  assert.equal(after.length,before.length+added);
  club.playerPoolSize=after.length;
  club.playablePlayerPoolSize=after.filter(isSimulationReadyPlayer).length;
  assert.equal(club.playablePlayerPoolSize,after.length===99?98:after.length);
  return {data,clubs,added,poolBefore:before.length,poolAfter:after.length};
}
const result=migrate(original,originalClubs);
const repeat=migrate(result.data,result.clubs);
assert.equal(repeat.added,0);
assert.deepEqual(repeat.data,result.data);
assert.deepEqual(repeat.clubs,result.clubs);
assert.equal(result.data.players.length,original.players.length);
// Remove just the newly appended affiliation from the five identities, then
// require exact deep equality of all other fields, metadata and players.
const reverted=structuredClone(result.data);
for(const p of reverted.players){
  const old=original.players.find(o=>o.id===p.id);
  assert.ok(old);
  if(ids.includes(p.id))p.clubAffiliations=old.clubAffiliations;
}
assert.deepEqual(reverted,original);
const revertedClubs=structuredClone(result.clubs);
const oldClub=originalClubs.clubs.find(c=>c.id===clubId);
const newClub=revertedClubs.clubs.find(c=>c.id===clubId);
newClub.playerPoolSize=oldClub.playerPoolSize;
newClub.playablePlayerPoolSize=oldClub.playablePlayerPoolSize;
assert.deepEqual(revertedClubs,originalClubs);
const before=derivePlayerAttributeIndex(structuredClone(original.players),{catalogue,roles});
const after=derivePlayerAttributeIndex(structuredClone(result.data.players),{catalogue,roles});
assert.deepEqual(after.scaling,before.scaling,"affiliation-only import changed scale");
for(const p of original.players)assert.deepEqual(after.profiles[p.id],before.profiles[p.id],"unexpected profile drift "+p.id);
assert.ok([94,99].includes(result.poolAfter),"unexpected dated Glimt pool");
assert.ok(result.added===5||result.added===0);
const write=process.argv.includes("--write");
if(write){
  fs.writeFileSync(path("football_players.json"),JSON.stringify(result.data,null,2)+"\n");
  fs.writeFileSync(path("football_clubs.json"),JSON.stringify(result.clubs,null,2)+"\n");
}else{
  assert.deepEqual(read("football_players.json"),original);
  assert.deepEqual(read("football_clubs.json"),originalClubs);
}
console.log(JSON.stringify({mode:write?"write":"preview",added:result.added,poolBefore:result.poolBefore,poolAfter:result.poolAfter,existingProfilesVerified:original.players.length,profileChanges:0,unlocksChanged:0,idempotent:true,sources,heldBack:["five new player identities","candidate strengths","role changes","score policy"]},null,2));
