// Source: https://www.kil.no/nyheter/klart-for-ny-kamp-her-er-laget-mot-odd
// Dry-run by default; --write applies the three synchronized canonical edits.
import assert from "node:assert/strict";
import fs from "node:fs";
const url = path => new URL("../" + path, import.meta.url);
const read = path => fs.readFileSync(url(path), "utf8");
const playersPath = "data/football_players.json";
const clubsPath = "data/football_clubs.json";
const docsPath = "docs/klubbvalg.md";
const rawPlayers = read(playersPath), rawClubs = read(clubsPath), rawDocs = read(docsPath);
const players = JSON.parse(rawPlayers).players;
const clubs = JSON.parse(rawClubs).clubs;
const player = players.find(p => p.id === "markus_flores");
const club = clubs.find(c => c.id === "kongsvinger");
assert.ok(player && club);
const format = obj => JSON.stringify(obj,null,2).split("\n").map(l=>"    "+l).join("\n");
const oldPlayer = format(player), oldClub = format(club);
const already = player.usablePositions.includes("LW") && player.clubAffiliations.some(a=>a.clubId==="kongsvinger"&&a.source==="belagt");
if (already) { console.log("Already applied; run sync-club-affiliations audit."); process.exit(0); }
assert.ok(!player.usablePositions.includes("LW") && !player.clubAffiliations.some(a=>a.clubId==="kongsvinger"),"partially applied: inspect manually");
assert.ok(rawPlayers.includes(oldPlayer)&&rawClubs.includes(oldClub));
const oldCount=club.playerPoolSize;
assert.equal(oldCount, players.filter(p=>p.clubAffiliations.some(a=>a.clubId===club.id)).length);
assert.equal(club.playablePlayerPoolSize,oldCount);
const docAnchor="| Kongsvinger | Gjemselund | "+oldCount+" |";
assert.ok(rawDocs.includes(docAnchor));
player.usablePositions.push("LW");
player.clubAffiliations.push({clubId:"kongsvinger",relation:"played_for",status:"club_profile",source:"belagt"});
player.clubAffiliations.sort((a,b)=>a.clubId.localeCompare(b.clubId));
club.playerPoolSize++;club.playablePlayerPoolSize++;
const newPlayers=rawPlayers.replace(oldPlayer,format(player));
const newClubs=rawClubs.replace(oldClub,format(club));
const newDocs=rawDocs.replace(docAnchor,"| Kongsvinger | Gjemselund | "+club.playerPoolSize+" |")+
  "\n\n### Kongsvinger – dokumentert venstrekant (2026-11-29)\nMarkus Flores: [KILs laguttak mot Odd i 2025](https://www.kil.no/nyheter/klart-for-ny-kamp-her-er-laget-mot-odd) dokumenterer LW som brukbar posisjon og Kongsvinger-tilknytning etter overgangen fra Ull/Kisa. Ingen ny klasse, styrke, hovedposisjon eller stadionopplåsing.\n";
assert.equal(JSON.parse(newPlayers).players.length,players.length);
assert.equal(JSON.parse(newClubs).clubs.length,clubs.length);
if(process.argv.includes("--write")){
  fs.writeFileSync(url(playersPath),newPlayers);
  fs.writeFileSync(url(clubsPath),newClubs);
  fs.writeFileSync(url(docsPath),newDocs);
}
console.log(JSON.stringify({mode:process.argv.includes("--write")?"write":"dry-run",player:player.id,position:"LW",club:club.id,poolBefore:oldCount,poolAfter:club.playerPoolSize}));
