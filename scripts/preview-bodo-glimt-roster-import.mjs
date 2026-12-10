// Read-only audit; no canonical mutations or fabricated ratings.
import fs from "node:fs";
import {calculateTeamFit} from "../src/football-team-fit-engine.js";
import {simulateMatchday,OPPONENT_PROFILES} from "../src/football-matchday-engine.js";
import assert from "node:assert/strict";
import {normalizeAttributeCatalogue,derivePlayerAttributeIndex,derivePlayerAttributes} from "../src/football-player-attributes.js";
import {listClubPoolPlayers,isSimulationReadyPlayer} from "../src/football-club-squad.js";
const read=p=>JSON.parse(fs.readFileSync(new URL("../"+p,import.meta.url),"utf8"));
const research=read("docs/research/bodo-glimt-a-team-2026-12-10.json");
const original=read("data/football_players.json").players;
const clubs=read("data/football_clubs.json").clubs;
const club=clubs.find(c=>c.id===research.clubId);
const catalogue=normalizeAttributeCatalogue(read("data/football_attributes.json"));
const roles=read("data/football_roles.json").roles;
const trial=structuredClone(original);
const byId=new Map(trial.map(p=>[p.id,p]));
const pool=()=>listClubPoolPlayers({clubId:club.id,players:trial});
assert.ok(!process.argv.includes("--write"));
assert.equal(research.players.length,24);
assert.equal(new Set(research.players.map(p=>p.number)).size,24);
assert.equal(new Set(research.players.map(p=>p.catalogueId||p.candidateId)).size,24);
assert.equal(byId.size,trial.length);
assert.equal(pool().length,club.playerPoolSize);
assert.equal(catalogue.attributes.length,58);
const before=derivePlayerAttributeIndex(trial,{catalogue,roles});
const baseline=structuredClone(trial);
const valid=new Set(catalogue.attributes.map(a=>a.id));
const touched=new Set();
let adds=0, newIdentities=0, skillProfiles=0, skillTokens=0;
const normalize=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/ø/g,"o").replace(/[^a-z]/g,"");
const qualitative=new Set(["technical_observer","self_report","coach","match_report"]);
const trialClassHeight=75; // common TEST fixture only, not a rating
const originalById=new Map(original.map(p=>[p.id,p]));
for(const row of research.players){
  assert.ok(row.candidateStrengths.every(s=>valid.has(s)));
  assert.equal(new Set(row.candidateStrengths).size,row.candidateStrengths.length);
  if(row.evidence) assert.match(row.evidence.source,/^https:\/\//);
  let p;
  if(!row.catalogueId){
    const e=row.identityEvidence;
    assert.ok(row.candidateId&&!byId.has(row.candidateId)&&e);
    assert.match(e.source,/^https:\/\//);
    assert.ok(!original.some(x=>[normalize(row.name),normalize(row.registrationName)].includes(normalize(x.name))),"possible duplicate "+row.name);
    p={id:row.candidateId,name:row.registrationName,nationality:e.nationality,era:"modern",eraSource:"belagt",classHeight:trialClassHeight,classSource:"utledet",naturalPositions:[...e.natural],usablePositions:[],poorFits:[],strengths:[],archetypeIds:[],archetypes:[],preferredRoles:[],needs:[],likesTactics:[],dislikesTactics:[],sourcePlaceIds:[],clubStatus:{},clubStatusSource:{},clubAffiliations:[{clubId:club.id,relation:e.academy?"academy":"played_for",status:"squad_profile",source:"belagt"}],warningWhenMisused:"Prøveprofil; ikke vurdert tallnivå."};
    trial.push(p);
    byId.set(p.id,p);
    newIdentities++;
  }else{
    p=byId.get(row.catalogueId);
    assert.ok(p,row.name);
    const raw=originalById.get(p.id);
    assert.deepEqual(raw.naturalPositions,row.rawPositions);
    assert.deepEqual(raw.strengths,row.rawStrengths);
    const affiliated=p.clubAffiliations.some(a=>a.clubId===club.id);
    assert.equal(affiliated,row.review==="existing_affiliation");
    if(!affiliated){
      p.clubAffiliations.push({clubId:club.id,relation:"played_for",status:"squad_profile",source:"belagt"});
      adds++;
    }
  }
  if(qualitative.has(row.evidence?.kind)){
    p.strengths=[...new Set([...p.strengths,...row.candidateStrengths])];
    if(row.candidateStrengths.length){skillProfiles++;skillTokens+=row.candidateStrengths.length;}
  }
  touched.add(p.id);
}
// Freeze scaling for the isolated trial; separately report whole-index drift.
// Adding identities changes the population used to fit the numeric scale.
const after=derivePlayerAttributeIndex(trial,{catalogue,roles});
const fixed=new Map(trial.map(p=>[p.id,derivePlayerAttributes(p,{catalogue,roles,scaling:before.scaling})]));
const changedOther=[];
for(const p of baseline){
  const now=byId.get(p.id);
  assert.deepEqual(now.naturalPositions,p.naturalPositions);
  assert.deepEqual(now.sourcePlaceIds,p.sourcePlaceIds);
  assert.ok(p.clubAffiliations.every(a=>now.clubAffiliations.some(b=>JSON.stringify(a)===JSON.stringify(b))));
  assert.ok(p.strengths.every(s=>now.strengths.includes(s)));
  if(!touched.has(p.id)){
    assert.deepEqual(fixed.get(p.id).values,before.profiles[p.id].values,"unrelated fixed-scale drift: "+p.id);
    if(JSON.stringify(after.profiles[p.id].values)!==JSON.stringify(before.profiles[p.id].values))changedOther.push(p.id);
  }
}
for(const id of touched){
  assert.ok(catalogue.attributes.every(a=>Number.isFinite(after.profiles[id].values[a.id])&&after.profiles[id].values[a.id]>=1&&after.profiles[id].values[a.id]<=20));
}
assert.equal(adds,5);
assert.equal(newIdentities,5);
assert.equal(pool().length,club.playerPoolSize+adds+newIdentities);
assert.equal(trial.length,original.length+newIdentities);
assert.deepEqual(original,read("data/football_players.json").players);
const current=research.players.map(r=>byId.get(r.catalogueId||r.candidateId));
assert.equal(current.length,24);
assert.equal(current.filter(isSimulationReadyPlayer).length,23);
assert.ok(!isSimulationReadyPlayer(byId.get("assan_sanyang")));
const signatures=new Map();
for(const p of current){
  const sig=JSON.stringify(fixed.get(p.id).values);
  signatures.set(sig,[...(signatures.get(sig)||[]),p.id]);
}
const identicalProfiles=[...signatures.values()].filter(ids=>ids.length>1);
console.log(JSON.stringify({mode:"read-only full identity rehearsal",canonicalWrites:0,roster:24,existingIdentities:touched.size-newIdentities,newIdentities,unresolvedPositions:1,simulationReadyRoster:23,affiliationAdds:adds,poolBefore:club.playerPoolSize,poolAfter:pool().length,playablePoolAfter:pool().filter(isSimulationReadyPlayer).length,skillProfiles,skillTokens,identicalProfiles,unrelatedGlobalScaleChanges:changedOther.length,publicationBlocked:true},null,2));

// Explicit tactical rehearsal, not a historical result reconstruction.
// Only the test copies gain role alternatives. No new strengths or numeric
// overrides are introduced here, and no game output is persisted.
const formation=read("data/football_formations.json").formations.find(f=>f.id==="4-3-3");
const tactics=read("data/football_tactics.json").tactics;
const matchPlayers=current.map(p=>{
  const row=research.players.find(r=>(r.catalogueId||r.candidateId)===p.id);
  return {...structuredClone(p),usablePositions:[...new Set([...p.usablePositions,...(row.roleReview?.usable||[])])],attributes:fixed.get(p.id)};
});
const matchById=new Map(matchPlayers.map(p=>[p.id,p]));
const slots={
  gk:["nikita_haikin","line_keeper"],
  lb:["fredrik_andre_bjorkan","overlapping_fullback"],
  lcb:["haitam_aleesami","ball_playing_centre_back"],
  rcb:["odin_bjortuft","duel_centre_back"],
  rb:["fredrik_sjovold","inverted_fullback"],
  dm:["patrick_berg","balancing_six"],
  lcm:["sondre_fet","box_to_box"],
  rcm:["sondre_auklend","pressing_midfielder"],
  lw:["jens_petter_hauge","wide_dribbler"],
  st:["ola_brynhildsen","channel_runner"],
  rw:["ole_didrik_blomberg","wide_dribbler"]
};
const opponent=OPPONENT_PROFILES.find(p=>p.id==="high_press_opponent");
assert.ok(formation?.slots?.length===11&&opponent);
function scenario(label,tacticId,striker,roleId){
  const pairs={...slots,st:[striker,roleId]};
  const lineup=Object.fromEntries(Object.entries(pairs).map(([slotId,[playerId,roleId]])=>[slotId,{playerId,roleId}]));
  assert.equal(new Set(Object.values(lineup).map(p=>p.playerId)).size,11);
  for(const slot of formation.slots){
    const assignment=lineup[slot.slotId];
    const player=matchById.get(assignment.playerId);
    const role=roles.find(r=>r.id===assignment.roleId);
    assert.ok(player&&role?.validPositions.includes(slot.position),slot.slotId+" invalid role or identity");
    assert.ok([...player.naturalPositions,...player.usablePositions].includes(slot.position),slot.slotId+" position not in trial review");
  }
  const tactic=tactics.find(t=>t.id===tacticId);
  assert.ok(tactic);
  const teamFit=calculateTeamFit({lineup,formation,tactic,players:matchPlayers,roles});
  assert.equal(teamFit.completeCount,11);
  const outcome=simulateMatchday({teamFit,formation,tactic,opponent,activeClassifications:[]});
  assert.ok(Number.isFinite(outcome.expectedGoals.for)&&Number.isFinite(outcome.expectedGoals.against));
  return {label,tacticId,striker,roleId,teamScore:teamFit.teamScore,metrics:teamFit.metrics,xg:outcome.expectedGoals};
}
const scenarios=[
  scenario("Brynhildsen same role control","patient_build_up","ola_brynhildsen","channel_runner"),
  scenario("Helmersen same role control","patient_build_up","andreas_helmersen","channel_runner"),
  scenario("Helmersen alternative role","patient_build_up","andreas_helmersen","target_striker"),
  scenario("Glimt wide alternative","wide_fast_433","andreas_helmersen","target_striker"),
  scenario("Glimt pressing alternative","counter_press_recovery","ola_brynhildsen","channel_runner")
];
console.log(JSON.stringify({tacticalRehearsal:scenarios,interpretation:"Candidate-role sensitivity only, not calibrated match prediction or approval"},null,2));
