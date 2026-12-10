// Read-only scouting coverage, using the same effective source overlay as matchday.
import assert from "node:assert/strict";
import { buildSimulatedOpponentXI } from "../src/football-opponent-identity.js";
import { readFileSync } from "node:fs";
import { normalizeAttributeCatalogue, derivePlayerAttributeIndex } from "../src/football-player-attributes.js";
import { resolveClubSquadAccess, listPlayableClubPoolPlayers } from "../src/football-club-squad.js";

const read = name => JSON.parse(readFileSync(new URL("../data/"+name+".json", import.meta.url), "utf8"));
const {players}=read("football_players"), {clubs}=read("football_clubs"), {roles}=read("football_roles");
const catalogue=normalizeAttributeCatalogue(read("football_attributes"));
const arr=v=>Array.isArray(v)?v:[];
const national=new Set(arr(read("football_unlocks").placeUnlocks).filter(p=>String(p.placeRole||"").includes("national")).map(p=>p.placeId));
const candidateIds=new Set(players.filter(p=>!arr(p.sourcePlaceIds).some(id=>national.has(id))).map(p=>p.id));
const raw=JSON.stringify(players);
const effective=JSON.parse(raw);
const {profiles}=derivePlayerAttributeIndex(effective,{catalogue,roles});
const byId=new Map(effective.map(p=>[p.id,p]));
const demands={
  CB:["marking","positioning","defensive_reading","heading","duels","concentration"],
  LB:["marking","positioning","defensive_reading","tackling","acceleration"],
  RB:["marking","positioning","defensive_reading","tackling","acceleration"],
  DM:["positioning","defensive_reading","interceptions","anticipation","teamwork"]
};
const valid=(p,pos)=>!arr(p.poorFits).includes(pos)&&[...arr(p.naturalPositions),...arr(p.usablePositions)].includes(pos);
const sourced=(p,k)=>profiles[p.id]?.provenance?.[k]==="belagt";
const marker=p=>arr(p.strengths).includes("marking")&&sourced(p,"marking");
const coverage=(roster,pos)=> {
  const eligible=roster.filter(p=>valid(p,pos));
  const skills=Object.fromEntries(demands[pos].map(k=>[k,eligible.filter(p=>sourced(p,k)).length]));
  const gaps=eligible.map(p=>({playerId:p.id,missing:demands[pos].filter(k=>!sourced(p,k))})).filter(p=>p.missing.length);
  return {eligible:eligible.length,skills,gaps,...(pos==="CB"?{matchdayMarkers:eligible.filter(marker).map(p=>p.id)}:{})};
};
assert.ok(clubs.length&&effective.length);
assert.equal(byId.size,effective.length);
const rows=[];
for(const club of clubs){
  const access=resolveClubSquadAccess({club,players:effective,candidateIds,unlockedPlaceIds:[],squadSize:15});
  const scopes={base:arr(access?.baseSquad).map(id=>byId.get(id)).filter(Boolean),
    pool:listPlayableClubPoolPlayers({clubId:club.id,players:effective}).map(p=>byId.get(p.id)).filter(Boolean)};
  for(const [scope,roster] of Object.entries(scopes)){
    const unique=[...new Map(roster.map(p=>[p.id,p])).values()];
    const positions=Object.fromEntries(Object.keys(demands).map(pos=>[pos,coverage(unique,pos)]));
    rows.push({club:club.id,scope,positions,markerShortfall:Math.max(0,2-positions.CB.matchdayMarkers.length)});
  }
}
assert.equal(JSON.stringify(players),raw,"Raw catalogue mutated");
assert.equal(rows.length,clubs.length*2);
for(const r of rows) for(const p of Object.values(r.positions)) for(const n of Object.values(p.skills)) assert.ok(n>=0&&n<=p.eligible);
const summary=Object.fromEntries(["base","pool"].map(scope=>{
  const rs=rows.filter(r=>r.scope===scope);
  return [scope,{clubs:rs.length,clubsWithTwoMarkers:rs.filter(r=>r.markerShortfall===0).length,
    clubsMissingMarkers:rs.filter(r=>r.markerShortfall>0).length,
    priority:rs.filter(r=>r.markerShortfall>0).map(r=>({club:r.club,missing:r.markerShortfall,eligibleCB:r.positions.CB.eligible})).sort((a,b)=>b.missing-a.missing||a.club.localeCompare(b.club)),
    positions:Object.fromEntries(Object.keys(demands).map(pos=>[pos,{eligibleClubSlots:rs.reduce((s,r)=>s+r.positions[pos].eligible,0),
      sourcedClubSlots:Object.fromEntries(demands[pos].map(k=>[k,rs.reduce((s,r)=>s+r.positions[pos].skills[k],0)]))}]))}];
}));
const global=Object.fromEntries(Object.keys(demands).map(pos=>[pos,coverage(effective,pos)]));
console.log("DEFENSIVE_MARKING_COVERAGE "+JSON.stringify({players:effective.length,summary,global:Object.fromEntries(Object.entries(global).map(([pos,{gaps,...v}])=>[pos,v]))}));
if(process.argv.includes("--details")) console.log(JSON.stringify(rows,null,2));

 // Individual opponent identity readiness. A catalogue XI is a simulation,
 // never a claim about a historical/current starting lineup or causal marking.
const {formations}=read("football_formations");
const identityRows=[];
for(const club of clubs)for(const formation of formations){
  const xi=buildSimulatedOpponentXI({clubId:club.id,formation,players:effective});
  const reversed=buildSimulatedOpponentXI({clubId:club.id,formation,players:[...effective].reverse()});
  assert.deepEqual(xi,reversed,"Selection must not depend on catalogue order");
  if(xi){
    assert.equal(xi.basis,"simulated_catalogue_xi_not_historical_lineup");
    assert.equal(xi.clubId,club.id);
    assert.equal(xi.formationId,formation.id);
    assert.equal(xi.lineup.length,11);
    assert.equal(new Set(xi.lineup.map(p=>p.playerId)).size,11);
    for(const [i,entry] of xi.lineup.entries()){
      const slot=formation.slots[i],player=byId.get(entry.playerId);
      assert.equal(entry.slotId,slot.slotId);
      assert.equal(entry.position,slot.position);
      assert.equal(entry.name,player.name);
      assert.ok(player.clubAffiliations.some(a=>a.clubId===club.id&&a.relation==="played_for"&&a.source==="belagt"));
      assert.notEqual(player.positionSource,"gruppe");
      assert.ok(valid(player,entry.position));
      assert.equal(entry.fit,arr(player.naturalPositions).includes(entry.position)?"natural":"usable");
    }
  }
  identityRows.push({club:club.id,tier:club.tier,formation:formation.id,ready:Boolean(xi)});
}
assert.equal(identityRows.length,clubs.length*formations.length);
assert.ok(identityRows.some(r=>r.ready),"At least one real catalogue XI is available");
const sample=identityRows.find(r=>r.ready), sampleFormation=formations.find(f=>f.id===sample.formation);
const sampleXI=buildSimulatedOpponentXI({clubId:sample.club,formation:sampleFormation,players:effective});
const exact=sampleXI.lineup.map(e=>byId.get(e.playerId));
const attempt=(players,formation=sampleFormation,clubId=sample.club)=>buildSimulatedOpponentXI({clubId,formation,players});
assert.ok(attempt(exact));
assert.equal(attempt(exact.slice(1)),null);
assert.equal(attempt([...exact,exact[0]]),null);
assert.equal(attempt(exact.map(p=>({...p,positionSource:"gruppe"}))),null);
assert.equal(attempt(exact.map(p=>({...p,clubAffiliations:p.clubAffiliations.map(a=>({...a,source:"utledet"}))}))),null);
assert.equal(attempt(exact.map(p=>({...p,clubAffiliations:p.clubAffiliations.map(a=>({...a,relation:"academy"}))}))),null);
assert.equal(attempt(exact,{...sampleFormation,slots:sampleFormation.slots.slice(1)}),null);
assert.equal(attempt(exact,{...sampleFormation,slots:sampleFormation.slots.map((s,i)=>i===1?{...s,slotId:sampleFormation.slots[0].slotId}:s)}),null);
assert.equal(attempt(exact.map(p=>({...p,poorFits:[...arr(p.naturalPositions),...arr(p.usablePositions)]}))),null);
assert.equal(attempt(exact,sampleFormation,"__unknown_club__"),null);
assert.equal(JSON.stringify(players),raw,"Identity audit must not modify original catalogue");
const identityByTier=Object.fromEntries([...new Set(clubs.map(c=>c.tier))].map(tier=>{
  const rs=identityRows.filter(r=>r.tier===tier),ids=[...new Set(rs.map(r=>r.club))];
  return [tier,{clubs:ids.length,clubsReady:ids.filter(id=>rs.some(r=>r.club===id&&r.ready)).length,
    formationTrials:rs.length,ready:rs.filter(r=>r.ready).length,
    missingClubs:ids.filter(id=>!rs.some(r=>r.club===id&&r.ready))}];
}));
console.log("OPPONENT_IDENTITY_READINESS "+JSON.stringify({basis:"simulated_catalogue_xi_not_historical_lineup",tiers:identityByTier}));
if(process.argv.includes("--details"))console.log(JSON.stringify(identityRows,null,2));
