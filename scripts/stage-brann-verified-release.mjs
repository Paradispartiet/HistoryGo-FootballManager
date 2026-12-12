import assert from "node:assert/strict";
import fs from "node:fs";
import {execFileSync} from "node:child_process";
import {normalizeAttributeCatalogue,derivePlayerAttributeIndex} from "../src/football-player-attributes.js";
const read=p=>JSON.parse(fs.readFileSync(p,"utf8")),write=(p,d)=>fs.writeFileSync(p,JSON.stringify(d,null,2)+"\n");
const ids=["leo_cornic","joachim_soltvedt","vetle_dragsnes","thore_pedersen","sondre_tronstad","sakarias_opsahl","ulrik_mathisen","kristian_eriksen","niklas_castro","noah_jean_holm","julian_laegreid"];
const pp="data/football_players.json",cp="data/football_clubs.json",p=read(pp),c=read(cp),old=structuredClone(p),oldc=structuredClone(c);
assert.equal(process.env.GITHUB_REF_NAME,"release/brann-verified-affiliations-2026-12-12");
assert.equal(execFileSync("git",["branch","--show-current"],{encoding:"utf8"}).trim(),"release/brann-verified-affiliations-2026-12-12");
assert.equal(execFileSync("git",["status","--porcelain"],{encoding:"utf8"}).trim(),"");
const b=c.clubs.find(x=>x.id==="brann");
assert.equal(p.players.length,3448);assert.equal(b.playerPoolSize,75);assert.equal(b.playablePlayerPoolSize,75);
for(const id of ids){const x=p.players.find(x=>x.id===id);assert.ok(x);assert.ok(!x.clubAffiliations.some(a=>a.clubId==="brann"));x.clubAffiliations.push({clubId:"brann",relation:id==="sondre_tronstad"?"contracted_to":"played_for",status:"squad_profile",source:"belagt"});x.clubAffiliations.sort((a,b)=>a.clubId.localeCompare(b.clubId));}
const restored=structuredClone(p);for(const x of restored.players.filter(x=>ids.includes(x.id)))x.clubAffiliations=x.clubAffiliations.filter(a=>a.clubId!=="brann");assert.deepEqual(restored,old);
b.playerPoolSize=b.playablePlayerPoolSize=86;
const restoredClubs=structuredClone(c);const bc=restoredClubs.clubs.find(x=>x.id==="brann");bc.playerPoolSize=bc.playablePlayerPoolSize=75;assert.deepEqual(restoredClubs,oldc);
const catalogue=normalizeAttributeCatalogue(read("data/football_attributes.json")),roles=read("data/football_roles.json").roles;
const before=derivePlayerAttributeIndex(structuredClone(old.players),{catalogue,roles}),after=derivePlayerAttributeIndex(structuredClone(p.players),{catalogue,roles});assert.deepEqual(after,before);
function patch(path,pairs){let text=fs.readFileSync(path,"utf8");for(const [from,to] of pairs){assert.equal(text.split(from).length,2,path+": unique anchor");text=text.replace(from,to);}fs.writeFileSync(path,text);}
patch("scripts/sync-club-affiliations.mjs",[['["played_for", "academy", "origin_club", "predecessor_club"].includes(affiliation.relation)','["played_for", "contracted_to", "academy", "origin_club", "predecessor_club"].includes(affiliation.relation)']]);
patch("src/football-club-squad.js",[['clubStatusLabel: CLUB_STATUS_LABEL[status] || "",','clubStatusLabel: affiliation?.relation === "contracted_to" ? "Kontraktstilknytning" : CLUB_STATUS_LABEL[status] || "",'],['function asIdSet(value) {','export function describeClubHeritageNames(heritage = []) {\n  return heritage.map(entry => entry.clubRelation === "contracted_to"\n    ? `${entry.name} (kontraktstilknytning; seniorkamp ikke bekreftet)`\n    : entry.name).join(", ");\n}\n\nfunction asIdSet(value) {']]);
patch("src/app.js",[['  listClubHeritagePlayers\n} from "./football-club-squad.js";','  listClubHeritagePlayers,\n  describeClubHeritageNames\n} from "./football-club-squad.js";'],['access.heritage.map((entry) => entry.name).join(", ")','describeClubHeritageNames(access.heritage)']]);
patch("docs/klubbvalg.md",[["| Brann | Brann Stadion | 75 |","| Brann | Brann Stadion | 86 |"]]);
write(pp,p);write(cp,c);
console.log(JSON.stringify({existingIdentitiesPreserved:3448,affiliationsAdded:11,newIdentities:0,newClassValues:0,brannPool:86,glimtPool:c.clubs.find(x=>/glimt/.test(x.id)).playerPoolSize,unchangedAttributes:3448}));
