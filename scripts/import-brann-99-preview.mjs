// Staged identity import. NEVER publish these provisional ratings.
import fs from "node:fs";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {normalizeAttributeCatalogue,derivePlayerAttributeIndex} from "../src/football-player-attributes.js";
import {listClubPoolPlayers,isSimulationReadyPlayer} from "../src/football-club-squad.js";
const read=p=>JSON.parse(fs.readFileSync(p,"utf8"));
const pp="data/football_players.json",cp="data/football_clubs.json",dp="docs/klubbvalg.md";
const players=read(pp),clubs=read(cp),docs=fs.readFileSync(dp,"utf8");
const original=structuredClone(players),originalClubs=structuredClone(clubs);
const research=read("docs/research/brann-new-identity-calibration-2026-12-11.json").records;
const catalogue=normalizeAttributeCatalogue(read("data/football_attributes.json")),roles=read("data/football_roles.json").roles;
const baseline=derivePlayerAttributeIndex(structuredClone(players.players),{catalogue,roles});
const pool=ps=>listClubPoolPlayers({clubId:"brann",players:ps});
const club=clubs.clubs.find(c=>c.id==="brann");
assert.equal(players.players.length,3448);assert.equal(pool(players.players).length,86);
assert.equal(club.playerPoolSize,86);assert.equal(club.playablePlayerPoolSize,86);
assert.equal(research.length,13);
const normalize=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/ø/g,"o").replace(/æ/g,"ae").replace(/ð/g,"d").replace(/[^a-z]/g,"");
const names=new Set(players.players.map(p=>normalize(p.name)));
const ids=new Set(players.players.map(p=>p.id));assert.equal(ids.size,3448);
const nationality={simen_vidtun_nilsen:"Norge",tom_bramel:"Nederland",hakon_melas_hellesoy:"Norge",nana_kwame_boakye:"Ghana",jonas_torsvik:"Norge",neraysho_kasanwirjo:"Nederland",kjartan_mar_kjartansson:"Island",jacob_lungi_sorensen:"Danmark",eggert_aron_gudmundsson:"Island",niklas_jensen_wassberg:"Norge",kristall_mani_ingason:"Island",saevar_atli_magnusson:"Island",chinedu_cyprain_ononogbo:"Nigeria"};
const groups={kjartan_mar_kjartansson:["DM","CM","AM"],chinedu_cyprain_ononogbo:["LW","RW"]};
for(const r of research){
 assert.equal(r.publicationAllowed,false);assert.equal(r.approvedNumericRatings,0);assert.equal(r.classHeight,null);
 assert.ok(r.sources.length&&nationality[r.id]);assert.ok(!ids.has(r.id)&&!names.has(normalize(r.name)),"duplicate "+r.id);
 for(const alias of r.sourceReview20261212?.aliasCandidates||[]) assert.ok(!names.has(normalize(alias)),"alias collision "+alias);
 const group=groups[r.id],naturalPositions=[...r.positions.supported],usablePositions=group||[];
 assert.ok(naturalPositions.length||usablePositions.length);
 assert.ok(!group||!naturalPositions.length);
 const [lo,hi]=r.provisionalClassInterval;
 const classHeight=Math.round((lo+hi)/2);
 assert.ok(classHeight>=baseline.scaling.classBand.low&&classHeight<=baseline.scaling.classBand.high);
 const reserve=r.rosterStatus==="reserve_development"||r.rosterStatus==="senior_contract_match_status_unresolved";
 players.players.push({id:r.id,name:r.name,nationality:nationality[r.id],era:"modern",eraSource:"belagt",sourcePlaceIds:[],classHeight,classSource:"utledet",naturalPositions,usablePositions,...(group?{positionSource:"gruppe"}:{}),poorFits:[],archetypeIds:[],archetypes:[],strengths:[],needs:[],preferredRoles:[],likesTactics:[],dislikesTactics:[],warningWhenMisused:"Foreløpig testprofil: klassehøyde er et simulert intervallmidtpunkt, individuelle styrker er ikke godkjent; se forskningsregisteret.",clubStatus:{},clubStatusSource:{},clubAffiliations:[{clubId:"brann",relation:reserve?"academy":"played_for",status:"squad_profile",source:"belagt"}]});
 ids.add(r.id);names.add(normalize(r.name));
}
assert.equal(players.players.length,3461);assert.equal(ids.size,3461);
assert.deepEqual(players.players.slice(0,3448),original.players);
assert.equal(pool(players.players).length,99);assert.equal(pool(players.players).filter(isSimulationReadyPlayer).length,99);
club.playerPoolSize=99;club.playablePlayerPoolSize=99;
const check=structuredClone(clubs);Object.assign(check.clubs.find(c=>c.id==="brann"),originalClubs.clubs.find(c=>c.id==="brann"));assert.deepEqual(check,originalClubs);
const next=derivePlayerAttributeIndex(structuredClone(players.players),{catalogue,roles});
for(const p of original.players) assert.deepEqual(next.profiles[p.id],baseline.profiles[p.id],"existing profile changed "+p.id);
assert.deepEqual(players.players.slice(0,3448),original.players,"canonical records must remain unchanged after both index derivations");
assert.ok(players.players.slice(3448).every(p=>p.strengths.length===0),"provisional import must not persist source-overlay strengths");
const old="| Brann | Brann Stadion | 86 |";assert.equal(docs.split(old).length,2);
if(process.argv.includes("--write")){
 const branch="data/brann-99-preview-2026-12-12";
 assert.equal(process.env.GITHUB_REF_NAME,branch);assert.equal(execFileSync("git",["branch","--show-current"],{encoding:"utf8"}).trim(),branch);
 assert.equal(execFileSync("git",["status","--porcelain"],{encoding:"utf8"}).trim(),"");
 fs.writeFileSync(pp,JSON.stringify(players,null,2)+"\n");fs.writeFileSync(cp,JSON.stringify(clubs,null,2)+"\n");fs.writeFileSync(dp,docs.replace(old,"| Brann | Brann Stadion | 99 |"));
}
console.log(JSON.stringify({previewOnly:true,publicationAllowed:false,existingProfilesPreserved:3448,newIdentities:13,total:3461,pool:99,playable:99,groupPositions:2,approvedStrengths:0,approvedNumericRatings:0,writeRequested:process.argv.includes("--write")},null,2));
