// Glimt: five identities, conservative position evidence, derived class proposals.
import fs from "node:fs";
import assert from "node:assert/strict";
import {normalizeAttributeCatalogue,derivePlayerAttributeIndex} from "../src/football-player-attributes.js";
import {listClubPoolPlayers,isSimulationReadyPlayer} from "../src/football-club-squad.js";
const url=p=>new URL("../"+p,import.meta.url);
const read=p=>JSON.parse(fs.readFileSync(url(p),"utf8"));
const playerPath="data/football_players.json",clubPath="data/football_clubs.json",docPath="docs/klubbvalg.md";
const review=read("docs/research/bodo-glimt-new-identities-2026-12-10.json");
const data=read(playerPath),clubs=read(clubPath),doc=fs.readFileSync(url(docPath),"utf8");
const roles=read("data/football_roles.json").roles,catalogue=normalizeAttributeCatalogue(read("data/football_attributes.json"));
const ids=new Set(review.candidates.map(c=>c.id));
assert.equal(ids.size,5);
const baseline=data.players.filter(p=>!ids.has(p.id));
assert.equal(baseline.length,3448);
const additions=review.candidates.map(c=>({id:c.id,name:c.name,nationality:c.nationality,era:"modern",eraSource:"belagt",classHeight:c.calibration.proposal,classSource:"utledet",naturalPositions:c.positionEvidence,usablePositions:[],poorFits:[],strengths:c.strengthCandidates,archetypeIds:[],archetypes:[],needs:[],preferredRoles:[],likesTactics:[],dislikesTactics:[],sourcePlaceIds:[],clubStatus:{},clubStatusSource:{},clubAffiliations:[{clubId:review.clubId,relation:c.academy?"academy":"played_for",status:"squad_profile",source:"belagt"}],warningWhenMisused:c.positionEvidence.length?"Foreløpig spillbalanse; klassehøyde er utledet, ikke en kildebelagt prestasjonskarakter.":"Presis midtbaneposisjon og individuelle styrker er ikke kildebelagt."}));
const stored=data.players.filter(p=>ids.has(p.id));
assert.ok(stored.length===0||stored.length===5);
if(stored.length)assert.deepEqual(stored,additions);
const normalize=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/ø/g,"o").replace(/[^a-z]/g,"");
for(const c of review.candidates)assert.ok(!baseline.some(p=>[normalize(c.name),normalize(c.displayName)].includes(normalize(p.name))),c.id);
const next=structuredClone(data);next.players=[...baseline,...additions];
assert.equal(new Set(next.players.map(p=>p.id)).size,3453);
const nextClubs=structuredClone(clubs),club=nextClubs.clubs.find(c=>c.id===review.clubId);
assert.equal(club.playerPoolSize,stored.length?99:94);
assert.equal(club.playablePlayerPoolSize,stored.length?98:94);
const pool=listClubPoolPlayers({clubId:review.clubId,players:next.players});
assert.equal(pool.length,99);
assert.equal(pool.filter(isSimulationReadyPlayer).length,98);
club.playerPoolSize=99;club.playablePlayerPoolSize=98;
const before=derivePlayerAttributeIndex(structuredClone(baseline),{catalogue,roles});
const after=derivePlayerAttributeIndex(structuredClone(next.players),{catalogue,roles});
for(const p of baseline)assert.deepEqual(after.profiles[p.id],before.profiles[p.id],p.id);
for(const p of additions){const profile=after.profiles[p.id];assert.equal(Object.keys(profile.values).length,58);for(const id of p.strengths)assert.equal(profile.provenance[id],"belagt");}
const oldRow="| Bodø/Glimt | Aspmyra stadion | 94 |",newRow="| Bodø/Glimt | Aspmyra stadion | 99 |";
assert.equal(doc.split(stored.length?newRow:oldRow).length,2);
const nextDoc=doc.replace(oldRow,newRow);
if(stored.length){assert.deepEqual(next,data);assert.deepEqual(nextClubs,clubs);assert.equal(nextDoc,doc);}
if(process.argv.includes("--write")){fs.writeFileSync(url(playerPath),JSON.stringify(next,null,2)+"\n");fs.writeFileSync(url(clubPath),JSON.stringify(nextClubs,null,2)+"\n");fs.writeFileSync(url(docPath),nextDoc);}
console.log(JSON.stringify({registered:99,playable:98,existingProfilesUnchanged:baseline.length,added:5-stored.length,provisionalClasses:5,unresolvedPosition:"assan_sanyang",mode:process.argv.includes("--write")?"write":"preview"},null,2));
