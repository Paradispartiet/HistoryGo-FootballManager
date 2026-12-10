// Cross-club validation of the experimental scoring policy.
// Historic club pools, independent manager scenarios, NOT contemporary rosters
// or a mutually consistent league table. No canonical files are written.
import fs from "node:fs";
import assert from "node:assert/strict";
import {normalizeAttributeCatalogue,derivePlayerAttributeIndex} from "../src/football-player-attributes.js";
import {listClubPoolPlayers,buildClubBaseSquad} from "../src/football-club-squad.js";
import {calculateTeamFit} from "../src/football-team-fit-engine.js";
import {simulateMatchday,OPPONENT_PROFILES} from "../src/football-matchday-engine.js";
import {sampleExperimentalScore,adjustVenueXg} from "../src/football-experimental-score-policy.js";
const read=p=>JSON.parse(fs.readFileSync(new URL("../data/"+p,import.meta.url),"utf8"));
const players=read("football_players.json").players;
const clubs=read("football_clubs.json").clubs.filter(c=>c.tier==="eliteserien");
const roles=read("football_roles.json").roles;
const catalogue=normalizeAttributeCatalogue(read("football_attributes.json"));
const formation=read("football_formations.json").formations.find(f=>f.id==="4-3-3");
const tactics=read("football_tactics.json").tactics.filter(t=>["patient_build_up","wide_fast_433"].includes(t.id));
assert.equal(clubs.length,16);
assert.equal(formation.slots.length,11);
assert.equal(tactics.length,2);
const index=derivePlayerAttributeIndex(players,{catalogue,roles});
const defaultRoles={GK:"line_keeper",LB:"overlapping_fullback",RB:"inverted_fullback",CB:"ball_playing_centre_back",DM:"balancing_six",CM:"box_to_box",LW:"wide_dribbler",RW:"wide_dribbler",ST:"channel_runner"};
// Bipartite matching ensures no player is assigned twice; no position invented.
function assignEleven(pool){
  const owner=new Map(),assigned=new Map();
  function pick(slot,seen){
    const candidates=pool.filter(p=>[...p.naturalPositions,...p.usablePositions].includes(slot.position)).sort((a,b)=>Number(b.naturalPositions.includes(slot.position))-Number(a.naturalPositions.includes(slot.position))||b.classHeight-a.classHeight||a.id.localeCompare(b.id));
    for(const p of candidates){
      if(seen.has(p.id))continue;
      seen.add(p.id);
      if(!owner.has(p.id)||pick(owner.get(p.id),seen)){owner.set(p.id,slot);assigned.set(slot.slotId,p);return true;}
    }
    return false;
  }
  for(const slot of formation.slots)pick(slot,new Set());
  return assigned;
}
const template=OPPONENT_PROFILES.find(p=>p.id==="high_press_opponent");
assert.ok(template);
const rows=[];
const trials=100;
const edges=[0,.1,.2,.3];
for(const club of clubs){
  const pool=listClubPoolPlayers({clubId:club.id,players});
  assert.equal(pool.length,club.playerPoolSize);
  const assigned=assignEleven(pool);
  assert.equal(assigned.size,11,club.id+" lacks position coverage");
  const baseIds=buildClubBaseSquad({players:pool,clubId:club.id,size:20});
  const baseCoverage=assignEleven(pool.filter(p=>baseIds.includes(p.id))).size;
  const lineup=Object.fromEntries(formation.slots.map(s=>{
    const p=assigned.get(s.slotId);
    const role=roles.find(r=>r.id===defaultRoles[s.position]);
    assert.ok(role?.validPositions.includes(s.position));
    assert.ok([...p.naturalPositions,...p.usablePositions].includes(s.position));
    return [s.slotId,{playerId:p.id,roleId:role.id}];
  }));
  assert.equal(new Set(Object.values(lineup).map(p=>p.playerId)).size,11);
  const matchPlayers=[...assigned.values()].map(p=>({...p,attributes:index.profiles[p.id]}));
  const scenarios=[];
  for(const tactic of tactics){
    const teamFit=calculateTeamFit({lineup,formation,tactic,players:matchPlayers,roles});
    assert.equal(teamFit.completeCount,11);
    const fixtures=[];
    for(const other of clubs.filter(c=>c.id!==club.id)){
      for(const venue of ["home","away"]){
        const r=simulateMatchday({teamFit,formation,opponent:{...template,...other,homeAway:venue},activeClassifications:[]});
        assert.ok(Number.isFinite(r.expectedGoals.for)&&Number.isFinite(r.expectedGoals.against));
        fixtures.push({opponentId:other.id,venue,xg:r.expectedGoals});
      }
    }
    assert.equal(fixtures.length,30);
    const policies=edges.map(edge=>{
      const seasonPoints=[];
      let points=0,homePoints=0,awayPoints=0,win=0,draw=0,loss=0,gf=0,ga=0,expectedGf=0,expectedGa=0;
      for(let n=0;n<trials;n++){
        let season=0;
        for(const f of fixtures){
          // Same random numbers across venue policies AND tactics.
          const r=sampleExperimentalScore(f.xg,{edge,venue:f.venue,seed:club.id+":"+n+":"+f.opponentId+":"+f.venue});
          const p=r.outcome==="win"?3:r.outcome==="draw"?1:0;
          season+=p;points+=p;
          if(f.venue==="home")homePoints+=p;else awayPoints+=p;
          if(r.outcome==="win")win++;else if(r.outcome==="draw")draw++;else loss++;
          gf+=r.score.for;ga+=r.score.against;
          expectedGf+=r.expectedGoals.for;expectedGa+=r.expectedGoals.against;
        }
        seasonPoints.push(season);
      }
      const n=trials*30;
      assert.equal(win+draw+loss,n);
      assert.equal(points,3*win+draw);
      assert.equal(homePoints+awayPoints,points);
      assert.ok(Math.abs(gf-expectedGf)/n<.15);
      assert.ok(Math.abs(ga-expectedGa)/n<.15);
      seasonPoints.sort((a,b)=>a-b);
      return {edge,matches:n,meanPoints:points/trials,homePPG:homePoints/(trials*15),awayPPG:awayPoints/(trials*15),winRate:win/n,drawRate:draw/n,lossRate:loss/n,meanGF:gf/trials,meanGA:ga/trials,p10:seasonPoints[10],median:seasonPoints[50],p90:seasonPoints[90],perfectSeasons:seasonPoints.filter(p=>p===90).length};
    });
    // With paired uniforms, increasing home edge can never harm a home
    // result, and increasing away disadvantage can never improve away result.
    for(let i=1;i<policies.length;i++){
      assert.ok(policies[i].homePPG>=policies[i-1].homePPG);
      assert.ok(policies[i].awayPPG<=policies[i-1].awayPPG);
    }
    assert.ok(policies.every(p=>p.drawRate>0&&p.lossRate>0&&p.p90>p.p10));
    scenarios.push({tactic:tactic.id,teamScore:teamFit.teamScore,policies});
  }
  rows.push({clubId:club.id,club:club.name,pool:pool.length,baseCoverage,eleven:[...assigned.values()].map(p=>p.id),scenarios});
}
assert.equal(rows.length,16);
const samples=rows.flatMap(r=>r.scenarios.flatMap(s=>s.policies));
const summary={clubs:rows.length,completeLineups:rows.filter(r=>r.eleven.length===11).length,baseSquadsWithFullCoverage:rows.filter(r=>r.baseCoverage===11).length,tactics:tactics.length,policies:edges.length,seasons:rows.length*tactics.length*edges.length*trials,matches:samples.reduce((n,p)=>n+p.matches,0),scenariosWithLossAndDraw:samples.filter(p=>p.lossRate>0&&p.drawRate>0).length,perfectSeasons:samples.reduce((n,p)=>n+p.perfectSeasons,0)};
console.log(JSON.stringify({summary,rows,limitations:["Historic and potentially overlapping club pools; these are independent manager perspectives, not actual current squads.","Generic opponent style, actual club strength fields, fixed starting eleven; not a complete competitive league simulation.","Experimental scoring only; production engine unchanged. Venue edge values are sensitivity inputs, not fitted estimates."]},null,2));
