// Read-only audit; no canonical mutations or fabricated ratings.
import fs from "node:fs";
import {adjustVenueXg,scoreFromUniform,seededMatchUniforms,sampleExperimentalScore} from "../src/football-experimental-score-policy.js";
import {normalizeIndividualTrainingCatalogue,calculateIndividualCapacity,sanitizeIndividualAssignments,resolveIndividualTrainingWeek} from "../src/football-individual-training.js";
import {normalizeWeaknessCatalogue,identifyPlayerWeaknesses,applyWeaknessTraining,weeklyWeaknessGrowth,getWeaknessProgress} from "../src/football-player-weaknesses.js";
import {createCondition,applyWeeklyRecovery,applyIndividualTrainingEffects} from "../src/football-player-condition.js";
import {applyTrainingRoleGrowth,getRoleFamiliarity} from "../src/football-role-familiarity-engine.js";
import {createLeagueSeason,getNextLeagueOpponent,completeLeagueRound,createLeagueTable} from "../src/football-league-season.js";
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
const qualitative=new Set(["technical_observer","self_report","coach","match_report","teammate"]);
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

// Individual training: model development needs, never assert undocumented
// personal deficiencies. The conditions are synthetic test conditions.
const rawAttributes=read("data/football_attributes.json");
const weaknessCatalogue=normalizeWeaknessCatalogue({...read("data/football_player_weaknesses.json"),attributes:rawAttributes.attributes,positionDemands:rawAttributes.positionDemands});
const individualCatalogue=normalizeIndividualTrainingCatalogue(read("data/football_individual_training.json"));
const weaknessesByPlayerId=Object.fromEntries(matchPlayers.map(p=>[p.id,identifyPlayerWeaknesses(p,{roles,catalogue:weaknessCatalogue})]));
assert.equal(weaknessesByPlayerId.assan_sanyang.length,0);
const playersById=Object.fromEntries(matchPlayers.map(p=>[p.id,p]));
const trainingTargets=Object.entries(slots).map(([slot,[playerId,roleId]])=>({slot,playerId,roleId}));
const staffCategories=["fitness_coach","tactical_coach","technical_coach","physio"];
const capacity=calculateIndividualCapacity(individualCatalogue,{staffCategories});
assert.ok(capacity>=1);
const beforeTraining=JSON.stringify(matchPlayers);
let familiarity={},weaknessProgress={};
let conditions=matchPlayers.map(p=>createCondition(p.id,p.name));
const weekly=[];
const targetIds=new Set();
for(let week=0;week<12;week++){
  const roleTarget=trainingTargets[(week*2)%trainingTargets.length];
  const weaknessTarget=trainingTargets[(week*2+1)%trainingTargets.length];
  const weakness=weaknessesByPlayerId[weaknessTarget.playerId][0];
  const proposed=[{playerId:roleTarget.playerId,trackId:"role_drills",roleId:roleTarget.roleId}];
  if(weakness)proposed.push({playerId:weaknessTarget.playerId,trackId:"weakness_work",attributeId:weakness.attributeId});
  const recoveryPlayer=trainingTargets[(week*2+2)%trainingTargets.length].playerId;
  proposed.push({playerId:recoveryPlayer,trackId:"recovery"});
  const assignments=sanitizeIndividualAssignments(proposed,{catalogue:individualCatalogue,capacity,week:week+1}).assignments;
  assert.ok(assignments.length<=capacity);
  assert.equal(new Set(assignments.map(a=>a.playerId)).size,assignments.length);
  const conditionsById=Object.fromEntries(conditions.map(c=>[c.playerId,c]));
  const playsRoleThisWeek=Object.fromEntries(trainingTargets.map(t=>[t.playerId,t.roleId]));
  const resolved=resolveIndividualTrainingWeek({catalogue:individualCatalogue,assignments,playersById,conditionsById,staffCategories,playsRoleThisWeek,weaknessesByPlayerId});
  assert.equal(resolved.reports.length,assignments.length);
  assert.ok(resolved.reports.every(r=>r.applied));
  familiarity=applyTrainingRoleGrowth(familiarity,resolved.familiarityGains);
  weaknessProgress=applyWeaknessTraining(weaknessProgress,resolved.weaknessTargets.map(t=>({...t,growth:weeklyWeaknessGrowth(weaknessCatalogue,t.attributeId,t.staffFactor)})));
  conditions=applyIndividualTrainingEffects(applyWeeklyRecovery(conditions,{trainingIntensity:1}),resolved);
  assert.ok(conditions.every(c=>c.load>=0&&c.load<=100&&Math.abs(c.form)<=3));
  assignments.forEach(a=>targetIds.add(a.playerId));
  weekly.push({week:week+1,assignments,reports:resolved.reports});
}
assert.equal(JSON.stringify(matchPlayers),beforeTraining,"training mutated base profiles");
assert.ok(trainingTargets.some(t=>getRoleFamiliarity(familiarity,t.playerId,t.roleId)>0));
assert.ok(Object.values(weaknessProgress).every(v=>v>0&&v<=100));
assert.ok(Object.values(familiarity).every(v=>v>0&&v<=100));
console.log(JSON.stringify({trainingRehearsal:{weeks:weekly.length,capacity,assignments:weekly.reduce((n,w)=>n+w.assignments.length,0),playersFollowed:targetIds.size,roleFamiliarity:familiarity,weaknessProgress,unresolvedPositionExcluded:true,baseAttributesUnchanged:true,warning:"Training gaps are model-derived, not verified personal weaknesses."}},null,2));

// Historical benchmarks are independently validated and kept out of the
// simulation inputs. No tuning to the observed points/goals, no venue bonus
// is invented. Simulated points vary with the stochastic match engine.
const benchmark=read("docs/research/bodo-glimt-season-calibration-2026-12-10.json");
assert.equal(benchmark.clubId,club.id);
assert.equal(benchmark.stadium.id,club.homePlaceId);
for(const season of benchmark.seasons){
  for(const row of [season.home,season.away,season.total]){
    assert.equal(row.played,row.won+row.drawn+row.lost);
    assert.equal(row.points,3*row.won+row.drawn);
  }
  for(const key of Object.keys(season.total))assert.equal(season.total[key],season.home[key]+season.away[key],season.year+" "+key);
  assert.equal(season.complete,season.total.played===30);
}
const tier=read("data/football_clubs.json").tiers.find(t=>t.id==="eliteserien");
const leagueOpponents=clubs.filter(c=>c.tier===tier.id);
const seasonLineup=Object.fromEntries(Object.entries(slots).map(([slotId,[playerId,roleId]])=>[slotId,{playerId,roleId}]));
const seasonTactic=tactics.find(t=>t.id==="wide_fast_433");
const seasonFit=calculateTeamFit({lineup:seasonLineup,formation,tactic:seasonTactic,players:matchPlayers,roles});
assert.equal(seasonFit.completeCount,11);
let league=createLeagueSeason({managerClub:club,opponents:leagueOpponents,tier,seed:"glimt-calibration-preview"});
const seasonMatches=[];
for(let round=1;round<=30;round++){
  const next=getNextLeagueOpponent(league);
  assert.ok(next&&next.round===round);
  // Same opponent profile for both venues except identity, venue and strength
  // from the canonical league. This measures whether the simple engine itself
  // differentiates venues, rather than presuming an advantage exists.
  const result=simulateMatchday({teamFit:seasonFit,formation,opponent:{...opponent,...next},activeClassifications:[]});
  assert.ok(Number.isFinite(result.expectedGoals.for)&&Number.isFinite(result.expectedGoals.against));
  seasonMatches.push({round,opponentId:next.id,venue:next.homeAway,xg:result.expectedGoals,score:result.score});
  league=completeLeagueRound(league,result);
}
assert.equal(league.status,"completed");
assert.equal(league.completedMatchIds.length,240);
assert.equal(new Set(seasonMatches.map(m=>m.opponentId)).size,15);
const aggregate=venue=>{
  const matches=seasonMatches.filter(m=>m.venue===venue);
  assert.equal(matches.length,15);
  const sum=f=>matches.reduce((n,m)=>n+f(m),0);
  return {played:matches.length,points:sum(m=>m.score.for>m.score.against?3:m.score.for===m.score.against?1:0),gf:sum(m=>m.score.for),ga:sum(m=>m.score.against),xgf:sum(m=>m.xg.for),xga:sum(m=>m.xg.against)};
};
const home=aggregate("home"),away=aggregate("away");
const tableRow=createLeagueTable(league).find(r=>r.clubId===club.id);
assert.equal(tableRow.played,30);
assert.equal(tableRow.points,home.points+away.points);
assert.equal(tableRow.goalsFor,home.gf+away.gf);
assert.equal(tableRow.goalsAgainst,home.ga+away.ga);
const venueContrast=seasonMatches.filter(m=>m.venue==="home").map(h=>{
  const a=seasonMatches.find(m=>m.venue==="away"&&m.opponentId===h.opponentId);
  assert.ok(a);return {opponentId:h.opponentId,xgForDelta:h.xg.for-a.xg.for,xgAgainstDelta:h.xg.against-a.xg.against};
});
console.log(JSON.stringify({seasonRehearsal:{matches:30,home,away,tableRow,venueContrast,benchmark:benchmark.seasons,warning:"Diagnostic only: fixed lineup, generic opponent style, random scores, no physical venue effects added, no calibration acceptance."}},null,2));

// Exact distribution diagnostics. No Math.random, no production changes.
// Legacy score sampler is replicated from rollGoals (floor + Bernoulli,
// plus independent 18% goal above 1.6). Poisson is an alternative hypothesis,
// not a claim that real goals are independent Poisson draws.
function legacyDistribution(xg){
  const x=Math.max(0,Math.min(6,xg)),base=Math.floor(x),f=x-base,b=x>1.6?0.18:0;
  const p=Array(7).fill(0);
  for(const [i,pi] of [[0,1-f],[1,f]])for(const [j,pj] of [[0,1-b],[1,b]])p[Math.min(6,base+i+j)]+=pi*pj;
  return p;
}
function poissonDistribution(xg){
  assert.ok(Number.isFinite(xg)&&xg>=0);
  const p=[Math.exp(-xg)];
  for(let k=1;k<20;k++)p.push(p[k-1]*xg/k);
  p.push(Math.max(0,1-p.reduce((a,b)=>a+b,0)));
  return p;
}
function moments(p){
  const mean=p.reduce((n,v,k)=>n+k*v,0);
  return {mean,variance:p.reduce((n,v,k)=>n+(k-mean)**2*v,0)};
}
function outcomeProbabilities(h,a){
  const result={win:0,draw:0,loss:0};
  for(let i=0;i<h.length;i++)for(let j=0;j<a.length;j++)result[i>j?"win":i===j?"draw":"loss"]+=h[i]*a[j];
  assert.ok(Math.abs(result.win+result.draw+result.loss-1)<1e-9);
  return {...result,points:3*result.win+result.draw};
}
for(const x of [0,0.2,0.53,1,1.6,1.94,2.4,4]){
  for(const p of [legacyDistribution(x),poissonDistribution(x)]){
    assert.ok(p.every(v=>v>=0&&Number.isFinite(v)));
    assert.ok(Math.abs(p.reduce((a,b)=>a+b,0)-1)<1e-9);
  }
  assert.ok(Math.abs(moments(poissonDistribution(x)).mean-x)<1e-8);
}
const old=outcomeProbabilities(legacyDistribution(1.94),legacyDistribution(.53));
const alternative=outcomeProbabilities(poissonDistribution(1.94),poissonDistribution(.53));
assert.equal(old.loss,0);
assert.ok(alternative.loss>0&&alternative.draw>0);
const sensitivity=[];
for(const model of ["legacy","poisson"]){
  const dist=model==="legacy"?legacyDistribution:poissonDistribution;
  // Reciprocal generic venue stress test, not inferred from Glimt results.
  // Shift expected scoring/conceding symmetrically between venues.
  for(const edge of [0,0.1,0.2,0.3]){
    const rows=seasonMatches.map(m=>{
      const sign=m.venue==="home"?1:-1;
      const gf=Math.max(.1,m.xg.for+sign*edge),ga=Math.max(.1,m.xg.against-sign*edge);
      return {venue:m.venue,gf,ga,...outcomeProbabilities(dist(gf),dist(ga))};
    });
    const total=rows.reduce((n,m)=>n+m.points,0);
    const avg=(venue,key)=>rows.filter(m=>m.venue===venue).reduce((n,m)=>n+m[key],0)/15;
    sensitivity.push({model,edge,expectedPoints:total,expectedWins:rows.reduce((n,m)=>n+m.win,0),expectedDraws:rows.reduce((n,m)=>n+m.draw,0),expectedLosses:rows.reduce((n,m)=>n+m.loss,0),homePointsPerGame:avg("home","points"),awayPointsPerGame:avg("away","points")});
  }
}
assert.equal(sensitivity.length,8);
const rawSignatures=new Map();
for(const p of current){
  const raw=derivePlayerAttributes(p,{catalogue,roles,rawOnly:true}).values;
  const sig=JSON.stringify(raw);
  rawSignatures.set(sig,[...(rawSignatures.get(sig)||[]),p.id]);
}
const rawIdentical=[...rawSignatures.values()].filter(ids=>ids.length>1);
const blockers=[];
if(identicalProfiles.length)blockers.push("identical numeric player profiles");
if(changedOther.length)blockers.push("recomputed global scaling changes unrelated players");
if(venueContrast.every(v=>v.xgForDelta===0&&v.xgAgainstDelta===0))blockers.push("no venue sensitivity in simple match engine");
if(old.loss===0)blockers.push("legacy score distribution rules out plausible defeats");
if(!isSimulationReadyPlayer(byId.get("assan_sanyang")))blockers.push("Sanyang precise position unresolved");
console.log(JSON.stringify({qualityDiagnostics:{legacyExample:old,poissonExample:alternative,legacyMoments:moments(legacyDistribution(1.94)),poissonMoments:moments(poissonDistribution(1.94)),sensitivity,rawIdentical,identicalProfiles,globalScale:{before:before.scaling,after:after.scaling,unrelatedProfilesChanged:changedOther.length},publicationBlockers:blockers,publicationBlocked:blockers.length>0,warning:"Diagnostic hypotheses only; production simulation and canonical scaling unchanged."}},null,2));

// Exercise the reference-scale API through the same public attribute wrapper
// used by the rest of the application. All baseline data remain intact.
const reference=JSON.parse(JSON.stringify(before.scaling));
const stable=derivePlayerAttributeIndex(structuredClone(trial),{catalogue,roles,referenceScaling:reference});
assert.deepEqual(stable.scaling,before.scaling);
assert.ok(Object.isFrozen(stable.scaling)&&Object.isFrozen(stable.scaling.classBand));
assert.throws(()=>derivePlayerAttributeIndex([], {catalogue,roles,referenceScaling:{}}),RangeError);
assert.throws(()=>derivePlayerAttributeIndex([], {catalogue,roles,referenceScaling:{...reference,high:reference.low}}),RangeError);
assert.throws(()=>derivePlayerAttributeIndex([], {catalogue,roles,referenceScaling:{...reference,classBand:{low:90,high:75}}}),RangeError);
let stableUnrelated=0, stableChangedPlayers=0;
for(const p of baseline){
  const changed=JSON.stringify(stable.profiles[p.id].values)!==JSON.stringify(before.profiles[p.id].values);
  if(changed&&!touched.has(p.id))stableUnrelated++;
  if(changed&&touched.has(p.id))stableChangedPlayers++;
}
assert.equal(stableUnrelated,0);
for(const p of trial)assert.deepEqual(stable.profiles[p.id].values,fixed.get(p.id).values);
const reversed=derivePlayerAttributeIndex(structuredClone(trial).reverse(),{catalogue,roles,referenceScaling:reference});
for(const p of trial)assert.deepEqual(reversed.profiles[p.id].values,stable.profiles[p.id].values);
assert.deepEqual(reference,before.scaling);
console.log(JSON.stringify({stableScale:{reference,untouchedProfiles:baseline.length-(touched.size-newIdentities),unrelatedDriftWithoutReference:changedOther.length,unrelatedDriftWithReference:stableUnrelated,changedExistingGlimtProfiles:stableChangedPlayers,orderInvariant:true,defaultUnchanged:true}},null,2));

// Evaluate a reproducible policy using exactly the previously calculated xG
// matrix. No adjustment to player level, expected goals or historical scores
// to force Glimt to match the real table.
const example={for:1.94,against:.53};
assert.deepEqual(adjustVenueXg(example),example);
assert.deepEqual(adjustVenueXg(example,{venue:"neutral",edge:.2}),example);
assert.deepEqual(seededMatchUniforms("glimt-test"),seededMatchUniforms("glimt-test"));
assert.equal(scoreFromUniform(0,.999),0);
assert.equal(scoreFromUniform(1,.1),0);
assert.throws(()=>scoreFromUniform(-1,.5),RangeError);
assert.throws(()=>scoreFromUniform(1,1),RangeError);
assert.throws(()=>adjustVenueXg(example,{venue:"home",edge:.31}),RangeError);
assert.throws(()=>adjustVenueXg(example,{venue:"unknown",edge:0}),RangeError);
assert.throws(()=>sampleExperimentalScore(example),TypeError);
for(const xg of [example,{for:0,against:0},{for:6,against:6},{for:0,against:.1}]){
  for(const venue of ["home","away","neutral"]){
    const adjusted=adjustVenueXg(xg,{venue,edge:.3});
    assert.ok(adjusted.for>=0&&adjusted.against>=0&&adjusted.for<=6&&adjusted.against<=6);
    assert.ok(Math.abs(adjusted.for+adjusted.against-xg.for-xg.against)<1e-9);
  }
}
const trials=500;
const policies=[0,.1,.2,.3].map(edge=>{
  const seasons=[];
  for(let n=0;n<trials;n++){
    const agg={points:0,won:0,drawn:0,lost:0,gf:0,ga:0,homePoints:0,awayPoints:0,expectedGf:0,expectedGa:0};
    for(const m of seasonMatches){
      const result=sampleExperimentalScore(m.xg,{venue:m.venue,edge,seed:"glimt-season:"+n+":"+m.round});
      const points=result.outcome==="win"?3:result.outcome==="draw"?1:0;
      agg.points+=points;agg[m.venue==="home"?"homePoints":"awayPoints"]+=points;
      agg[result.outcome==="win"?"won":result.outcome==="draw"?"drawn":"lost"]++;
      agg.gf+=result.score.for;agg.ga+=result.score.against;
      agg.expectedGf+=result.expectedGoals.for;agg.expectedGa+=result.expectedGoals.against;
    }
    assert.equal(agg.won+agg.drawn+agg.lost,30);
    assert.equal(agg.points,3*agg.won+agg.drawn);
    seasons.push(agg);
  }
  const mean=k=>seasons.reduce((sum,s)=>sum+s[k],0)/trials;
  const points=seasons.map(s=>s.points).sort((a,b)=>a-b);
  assert.ok(Math.abs(mean("gf")-mean("expectedGf"))<1);
  assert.ok(Math.abs(mean("ga")-mean("expectedGa"))<1);
  return {edge,trials,matches:trials*30,meanPoints:mean("points"),meanWins:mean("won"),meanDraws:mean("drawn"),meanLosses:mean("lost"),meanGf:mean("gf"),meanGa:mean("ga"),meanExpectedGf:mean("expectedGf"),meanExpectedGa:mean("expectedGa"),meanHomePPG:mean("homePoints")/15,meanAwayPPG:mean("awayPoints")/15,pointsP10:points[Math.floor(trials*.1)],pointsMedian:points[Math.floor(trials*.5)],pointsP90:points[Math.floor(trials*.9)],perfectSeasons:seasons.filter(s=>s.points===90).length};
});
assert.ok(policies.every(p=>p.meanLosses>0&&p.meanDraws>0&&p.pointsP90>p.pointsP10));
assert.ok(policies[3].meanHomePPG>policies[3].meanAwayPPG);
assert.ok(policies[3].meanHomePPG>=policies[0].meanHomePPG);
assert.ok(policies[3].meanAwayPPG<=policies[0].meanAwayPPG);
console.log(JSON.stringify({experimentalScorePolicy:{trialsPerPolicy:trials,policies,totalSimulatedMatches:trials*30*policies.length,warning:"Research policy, not a production score or venue calibration. Fixed xG inputs and common seeds; no season development feedback."}},null,2));
