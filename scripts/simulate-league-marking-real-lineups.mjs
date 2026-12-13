import { validateFineClockSave } from "../src/football-match-clock-save.js";
import { applyMatchdaySubstitution,applyMatchMarkingSystem,applyMatchPlanChange } from "../src/football-matchday-engine.js";
import { adaptHgFormations } from "../src/hg-football-formation-adapter.js";
import { advanceMatchClockBlock,resolveMatchdayDecision,logMatchMoment,applyOpponentAdaptation } from "../src/football-matchday-engine.js";
import { individualMarkingChoiceEvent,stageIndividualMarkingChoice,commitIndividualMarkingChoice } from "../src/football-manager-choice-register.js";
import { activeIndividualMarking } from "../src/football-individual-marking.js";
import { resolveOpponentRunSequence } from "../src/football-matchday-sequence-v8.js";
import { createLeagueSeason, getNextLeagueOpponent, completeLeagueRound, createLeagueTable } from "../src/football-league-season.js";
import { createLineupSnapshot } from "../src/football-player-stats.js";
import { buildPhaseSelection,activePhaseSelection } from "../src/ui/manager-phase-responsibility-editor.js";
import { resolveActivePhaseResponsibilities } from "../src/football-matchday-phase-responsibilities.js";
import { resolveOwnPressAgainstOpponent } from "../src/football-matchday-own-press-v6.js";
// Controlled phase trials with actual catalogue players from legal club pools.
// These are constructed XIs, not historical match lineups or empirical frequencies.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calculateTeamFit } from "../dist/index.js";
import { normalizeAttributeCatalogue, derivePlayerAttributeIndex } from "../src/football-player-attributes.js";
import { resolveClubSquadAccess, listPlayableClubPoolPlayers } from "../src/football-club-squad.js";
import { createMatchdaySession, advanceMatchClock, finalizeMatchdaySession } from "../src/football-matchday-engine.js";
import { resolveOpponentSwitchCrossSequence } from "../src/football-matchday-sequence-v8.js";

const read = name => JSON.parse(readFileSync(new URL("../data/"+name+".json", import.meta.url), "utf8"));
const players = read("football_players").players;
const clubs = read("football_clubs").clubs;
const roles = read("football_roles").roles;
const formations = read("football_formations").formations.filter(f => f.id==="4-3-3");
const plans = read("football_tactics").tactics.filter(t => t.id==="wide_fast_433");
const profiles = read("football_league_club_profiles").profiles;
const national = new Set((read("football_unlocks").placeUnlocks || [])
  .filter(p => String(p.placeRole || "").includes("national")).map(p => p.placeId));
const candidateIds = new Set(players.filter(p => !(p.sourcePlaceIds || []).some(id => national.has(id))).map(p => p.id));
const attrs = derivePlayerAttributeIndex(players, { catalogue:normalizeAttributeCatalogue(read("football_attributes")), roles }).profiles;
const byId = new Map(players.map(p => [p.id, {...p,attributes:attrs[p.id]}]));
const clubById = new Map(clubs.map(c => [c.id,c]));
const opponents = profiles.filter(p => p.tacticalBehaviour?.attackingRunPattern==="central_switch_early_cross")
  .map(p => ({...p,id:p.clubId,name:clubById.get(p.clubId).name,strength:clubById.get(p.clubId).strength}));
const arr = v => Array.isArray(v) ? v : [];
const roleFor = {GK:"line_keeper",CB:"ball_playing_centre_back",LB:"support_fullback",RB:"support_fullback",
  DM:"balancing_six",CM:"box_to_box",AM:"pressing_midfielder",LW:"wide_dribbler",RW:"wide_dribbler",ST:"linking_striker"};
function assign(formation, roster, plan, requireMarkers = false) {
  const slots = formation.slots.map(s => ({...s,roleId:s.slotId === "rst" ? "channel_runner" : roleFor[s.position]}));
  assert.ok(slots.every(s => roles.some(r => r.id === s.roleId && r.validPositions.includes(s.position))));
  const valid = (p,s) => !arr(p.poorFits).includes(s.position) &&
    [...arr(p.naturalPositions),...arr(p.usablePositions)].includes(s.position);
  const desired = p => plan.id === "direct_second_balls" ? ["heading"] : ["dribbling","vision","hold_up_play"];
  const priority = (p,s) => (arr(p.naturalPositions).includes(s.position) ? 2 : 0) +
    Number(arr(p.preferredRoles).includes(s.roleId)) +
    (s.roleId === "linking_striker" ? desired(p).filter(k => arr(p.strengths).includes(k) && p.attributes?.provenance?.[k] === "belagt").length*4 : 0);
  const choices = new Map(slots.map(s => [s.slotId, roster.filter(p => valid(p,s) && (!requireMarkers || s.position!=="CB" || (arr(p.strengths).includes("marking") && p.attributes?.provenance?.marking==="belagt"))).sort((a,b) => priority(b,s)-priority(a,s)||a.id.localeCompare(b.id))]));
  // Bipartite matching, so an early selection cannot falsely make a legal XI impossible.
  const assigned = new Map(), owner = new Map();
  function match(s, seen) {
    for (const p of choices.get(s.slotId)) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      if (!owner.has(p.id) || match(owner.get(p.id),seen)) {
        assigned.set(s.slotId,p.id); owner.set(p.id,s); return true;
      }
    }
    return false;
  }
  const order = [...slots].sort((a,b) =>
    Number(a.roleId==="linking_striker")-Number(b.roleId==="linking_striker") ||
    choices.get(a.slotId).length-choices.get(b.slotId).length || a.slotId.localeCompare(b.slotId));
  if (!order.every(s => match(s,new Set()))) return null;
  assert.equal(new Set(assigned.values()).size,11);
  return Object.fromEntries(slots.map(s => [s.slotId,{playerId:assigned.get(s.slotId),roleId:s.roleId}]));
}

assert.equal(formations.length,1);
assert.equal(plans.length,1);
assert.ok(opponents.length>0);
const formation=formations[0],plan=plans[0];
const stats={clubs:clubs.length,opponents:opponents.map(p=>p.id),setups:0,missingXI:0,
  sourceMarkerSetups:0,missingMarkerXI:0,phaseTrials:0,clockTrials:0,
  directActivation:{},liveActivation:{},fallback:{},examples:[],gaps:[]};
const add=(map,key)=>{map[key]=(map[key]||0)+1};
const choices=[null,"zonal","man_oriented","hybrid"];
for(const club of clubs){
  const access=resolveClubSquadAccess({club,players,candidateIds,unlockedPlaceIds:[],squadSize:15});
  const scopes={base:arr(access?.baseSquad).map(id=>byId.get(id)).filter(Boolean),
    pool:listPlayableClubPoolPlayers({clubId:club.id,players}).map(p=>byId.get(p.id)).filter(Boolean)};
  for(const [scope,roster] of Object.entries(scopes))for(const requireMarkers of [false,true]){
    const lineup=assign(formation,roster,plan,requireMarkers);
    if(!lineup){
      stats[requireMarkers?"missingMarkerXI":"missingXI"]++;
      stats.gaps.push({club:club.id,scope,requireMarkers});continue;
    }
    const fit=calculateTeamFit({lineup,formation,tactic:plan,players:roster,roles});
    assert.equal(fit.completeCount,11);
    stats.setups++;if(requireMarkers)stats.sourceMarkerSetups++;
    for(const opponent of opponents){
      if(opponent.id===club.id)continue;
      const reference=createMatchdaySession({teamFit:fit,formation,tactic:plan,opponent,roles,activeClassifications:[]});
      assert.equal(reference.lineupSnapshot.length,11);
      assert.ok(reference.lineupSnapshot.every(p=>roster.some(r=>r.id===p.playerId)));
      if(requireMarkers)assert.ok(reference.lineupSnapshot.filter(p=>p.position==="CB").every(p=>p.sourcedDefensiveReactionSkills?.includes("marking")));
      for(const system of choices){
        const session=createMatchdaySession({teamFit:fit,formation,tactic:{...plan,markingSystem:system},opponent,roles,activeClassifications:[]});
        assert.equal(session.markingSystem,system);
        for(const roll of [.01,.99]){
          const phase=resolveOpponentSwitchCrossSequence(session,{rng:()=>roll});
          const baseline=resolveOpponentSwitchCrossSequence({...session,causalLeagueMarkingSystemVersion:undefined},{rng:()=>roll});
          const evidence=phase?.evidence?.leagueMarkingSystem;
          stats.phaseTrials++;
          if(evidence){
            assert.equal(evidence.system,system);
            assert.equal(phase.evidence.crossProbability,baseline.evidence.crossProbability);
            assert.equal(phase.evidence.randomDraws,1);
            assert.equal(evidence.targetFlank,null);
            if(evidence.choice==="track_box_runs")assert.equal(evidence.sourceBackedMarkerIds.length,2);
            add(stats.directActivation,system+"/"+evidence.choice);
            if(stats.examples.length<12&&!stats.examples.some(e=>e.system===system&&e.choice===evidence.choice))stats.examples.push({club:club.id,scope,system,choice:evidence.choice,probability:phase.probability,baseline:baseline.probability,defenders:evidence.sourceBackedMarkerIds});
          }else{
            assert.deepEqual(phase,baseline);add(stats.fallback,system??"unset");
          }
        }
        const period=advanceMatchClock(session).timeline[0];
        assert.ok(Number.isFinite(period.expectedGoals.for)&&Number.isFinite(period.expectedGoals.against));
        const phase=period.tacticalPhase;
        const active=phase?.evidence?.leagueMarkingSystem;
        add(stats.liveActivation,(system??"unset")+"/"+(active?.choice||phase?.situation||"none"));
        if(active){assert.equal(period.tacticalXg,undefined);assert.equal(active.system,system);}
        stats.clockTrials++;
      }
    }
  }
}
assert.ok(stats.setups>0&&stats.phaseTrials>0);
assert.equal(stats.phaseTrials,2*stats.clockTrials);
console.log("LEAGUE_MARKING_REAL_LINEUPS "+JSON.stringify(stats));

// Real club XIs: explicit test selections are constructed from the same
// roster and role-fit pipeline as manager kickoff. Not historical orders.
const responsibilityPlan=read("football_tactics").tactics.find(t=>t.id==="high_press_343");
assert.ok(responsibilityPlan);
let responsibilitySetups=0,responsibilityDirect=0,responsibilityClock=0;
const responsibilityOpponents=profiles.filter(p=>
  (p.styleTraits?.shortBuildUp??0)>=65&&Number.isFinite(p.pressResistance)&&Number.isFinite(p.transitionThreat))
  .map(p=>({...p,id:p.clubId,name:clubById.get(p.clubId)?.name||p.clubId,strength:clubById.get(p.clubId)?.strength??72}));
for(const club of clubs){
  const roster=listPlayableClubPoolPlayers({clubId:club.id,players}).map(p=>byId.get(p.id)).filter(Boolean);
  const lineup=assign(formation,roster,responsibilityPlan);
  if(!lineup)continue;
  const fit=calculateTeamFit({lineup,formation,tactic:responsibilityPlan,players:roster,roles});
  const snap=createLineupSnapshot(fit);
  const cb=snap.filter(p=>p.position==="CB"&&p.matchFitKnown).sort((a,b)=>a.matchScore-b.matchScore)[0];
  const cm=snap.find(p=>["DM","CM"].includes(p.position)&&p.matchFitKnown);
  const st=snap.find(p=>p.position==="ST"&&p.matchFitKnown);
  const wing=snap.find(p=>["LW","RW"].includes(p.position)&&p.matchFitKnown);
  if(!cb||!cm||!st||!wing)continue;
  const choices={in_possession:{depth_cover:cb.slotId,screen:cm.slotId,forward_outlet:wing.slotId},
    defensive_transition:{depth_cover:cb.slotId,screen:cm.slotId,first_pressure:st.slotId},
    out_of_possession:{depth_cover:cb.slotId,screen:cm.slotId,first_pressure:st.slotId},
    offensive_transition:{depth_cover:cb.slotId,screen:cm.slotId,forward_outlet:st.slotId}};
  const selection=buildPhaseSelection({formationId:formation.id,planId:responsibilityPlan.id,lineup:snap,choices});
  assert.ok(selection);
  assert.equal(activePhaseSelection(selection,{formationId:"another",planId:responsibilityPlan.id,lineup:snap}),null);
  assert.equal(buildPhaseSelection({formationId:formation.id,planId:responsibilityPlan.id,lineup:snap,
    choices:{...choices,defensive_transition:{...choices.defensive_transition,first_pressure:cm.slotId}}}),null);
  responsibilitySetups++;
  for(const opp of responsibilityOpponents.filter(o=>o.id!==club.id).slice(0,3)){
    const plan=activePhaseSelection(selection,{formationId:formation.id,planId:responsibilityPlan.id,lineup:snap});
    const session=createMatchdaySession({teamFit:fit,formation,tactic:responsibilityPlan,opponent:opp,roles,phaseResponsibilityPlan:plan,activeClassifications:[]});
    assert.deepEqual(session.phaseResponsibilityPlan,plan);
    const active=resolveActivePhaseResponsibilities(session);
    assert.equal(active.phases.out_of_possession.depth_cover.playerId,cb.playerId);
    const phase=resolveOwnPressAgainstOpponent(session,{pressureRoll:()=>0,protectionRoll:()=>.99});
    if(phase?.evidence.phaseResponsibility){
      responsibilityDirect++;
      assert.equal(phase.evidence.phaseResponsibility.depthId,cb.playerId);
      assert.equal(phase.evidence.support[0].playerId,st.playerId);
    }
    const period=advanceMatchClock(session).timeline[0];
    if(period.tacticalPhase?.evidence?.phaseResponsibility){
      responsibilityClock++;
      assert.equal(period.tacticalPhase.evidence.phaseResponsibility.depthId,cb.playerId);
      assert.equal(period.tacticalXg,undefined);
    }
  }
}
assert.ok(responsibilitySetups>0,"at least one legal real-player XI");
assert.ok(responsibilityDirect>0,"authored responsibility affects a real-player press phase");
assert.ok(responsibilityClock>0,"authored responsibility reaches ordinary campaign clock");
console.log("LEAGUE_PHASE_RESPONSIBILITIES "+JSON.stringify({responsibilitySetups,responsibilityDirect,responsibilityClock}));


// Paired full seasons. Same fixed legal XI and schedule; only depth duty varies.
// Real catalogue players and club-style profiles, not historical match XIs.
// Fixed squad/fitness and no manual match decisions isolate the phase selection.
const topTier=read("football_clubs").tiers.find(t=>t.level===1);
const topClubs=clubs.filter(c=>c.tier===topTier.id);
assert.equal(topClubs.length,16);
const profileByClub=new Map(profiles.map(p=>[p.clubId,p]));
const opponentForFixture=fixture=>{
  const p=profileByClub.get(fixture.id);
  assert.ok(p,"Missing league style profile "+fixture.id);
  return {...p,id:fixture.id,name:fixture.name,strength:fixture.strength,
    homeAway:fixture.homeAway,round:fixture.round,matchId:fixture.matchId,
    ground:fixture.ground,tacticalIdentity:fixture.tacticalIdentity,
    archetypeName:p.styleName||null,isClubProfile:true};
};
const selectionFor=(snap,depth,cm,st,wing)=>{
  const choices={in_possession:{depth_cover:depth.slotId,screen:cm.slotId,forward_outlet:wing.slotId},
    defensive_transition:{depth_cover:depth.slotId,screen:cm.slotId,first_pressure:st.slotId},
    out_of_possession:{depth_cover:depth.slotId,screen:cm.slotId,first_pressure:st.slotId},
    offensive_transition:{depth_cover:depth.slotId,screen:cm.slotId,forward_outlet:st.slotId}};
  const sel=buildPhaseSelection({formationId:formation.id,planId:responsibilityPlan.id,lineup:snap,choices});
  return activePhaseSelection(sel,{formationId:formation.id,planId:responsibilityPlan.id,lineup:snap});
};
let pairedSetup=null;
for(const club of topClubs){
  const roster=listPlayableClubPoolPlayers({clubId:club.id,players}).map(p=>byId.get(p.id)).filter(Boolean);
  const lineup=assign(formation,roster,responsibilityPlan);
  if(!lineup)continue;
  const fit=calculateTeamFit({lineup,formation,tactic:responsibilityPlan,players:roster,roles});
  const snap=createLineupSnapshot(fit);
  const cbs=snap.filter(p=>p.position==="CB"&&p.matchFitKnown).sort((a,b)=>a.matchScore-b.matchScore);
  const cm=snap.find(p=>["DM","CM"].includes(p.position)&&p.matchFitKnown);
  const st=snap.find(p=>p.position==="ST"&&p.matchFitKnown);
  const wing=snap.find(p=>["LW","RW"].includes(p.position)&&p.matchFitKnown);
  if(cbs.length<2||cbs.at(-1).matchScore<=cbs[0].matchScore||!cm||!st||!wing)continue;
  const low=selectionFor(snap,cbs[0],cm,st,wing),high=selectionFor(snap,cbs.at(-1),cm,st,wing);
  if(!low||!high)continue;
  const make=(opp,plan)=>createMatchdaySession({teamFit:fit,formation,tactic:responsibilityPlan,opponent:opp,roles,phaseResponsibilityPlan:plan,activeClassifications:[]});
  // Select a club with at least one evidenced, non-saturated causal contrast.
  // Report this eligibility choice; it is not a representative league estimate.
  const contrasting=topClubs.filter(c=>c.id!==club.id).some(c=>{
    const opp=opponentForFixture({...c,homeAway:"home",round:1});
    const a=resolveOwnPressAgainstOpponent(make(opp,low),{pressureRoll:()=>.01,protectionRoll:()=>.99});
    const b=resolveOwnPressAgainstOpponent(make(opp,high),{pressureRoll:()=>.01,protectionRoll:()=>.99});
    return a?.evidence?.phaseResponsibility&&b?.evidence?.phaseResponsibility&&a.probability!==b.probability;
  });
  if(!contrasting)continue;
  pairedSetup={club,fit,low,high,lowPlayer:cbs[0],highPlayer:cbs.at(-1)};
  break;
}
assert.ok(pairedSetup,"No legal top-tier XI with a documented press probability contrast");
const freshPaired=pairedSeed=>createLeagueSeason({managerClub:pairedSetup.club,opponents:topClubs,tier:topTier,seed:pairedSeed});
function seededRandom(key){
  let state=2166136261;
  for(const char of key)state=Math.imul(state^char.charCodeAt(0),16777619)>>>0;
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
}
function playFixedFixture(fixture,plan,depth,pairedSeed){
  const originalRandom=Math.random;
  try{
    Math.random=seededRandom(pairedSeed+":"+fixture.matchId);
    let session=createMatchdaySession({teamFit:pairedSetup.fit,formation,tactic:responsibilityPlan,
      opponent:opponentForFixture(fixture),roles,phaseResponsibilityPlan:plan,activeClassifications:[]});
    assert.deepEqual(session.phaseResponsibilityPlan,plan);
    session={...session,id:pairedSeed+":"+fixture.matchId};
    const count=session.events.length+1;
    for(let i=0;i<count;i++)session=advanceMatchClock(session);
    assert.equal(session.timeline.length,count);
    const result=finalizeMatchdaySession(session);
    assert.deepEqual(result.score,session.score);
    for(const side of ["for","against"]){
      assert.equal(Math.round(result.expectedGoals[side]*100),Math.round(session.timeline.reduce((n,p)=>n+p.expectedGoals[side],0)*100));
    }
    const periods=session.timeline.map(p=>{
      const phase=p.tacticalPhase;
      const e=phase?.evidence?.phaseResponsibility;
      if(e){
        assert.equal(e.depthId,depth.playerId);
        assert.equal(p.tacticalXg,undefined);
      }
      return {phase:phase?.situation||null,status:phase?.status||null,
        probability:e?phase.probability:null,active:Boolean(e),
        xgFor:p.expectedGoals.for,xgAgainst:p.expectedGoals.against};
    });
    return {score:result.score,xg:result.expectedGoals,periods};
  }finally{Math.random=originalRandom;}
}
function comparePairedSeason(pairedSeed,requireContrast=true){
let lower=freshPaired(pairedSeed),higher=freshPaired(pairedSeed);
assert.deepEqual(lower.fixtures,higher.fixtures);
const seasonComparison={club:pairedSetup.club.id,lowPlayer:pairedSetup.lowPlayer.playerId,highPlayer:pairedSetup.highPlayer.playerId,
  lowFit:pairedSetup.lowPlayer.matchScore,highFit:pairedSetup.highPlayer.matchScore,
  matches:0,activePairedPeriods:0,probabilityDifferences:0,statusDifferences:0,xgDifferences:0,scoreDifferences:0,
  lowerXg:{for:0,against:0},higherXg:{for:0,against:0}};
while(lower.status==="active"){
  const fixture=getNextLeagueOpponent(lower);
  assert.deepEqual(fixture,getNextLeagueOpponent(higher));
  const a=playFixedFixture(fixture,pairedSetup.low,pairedSetup.lowPlayer,pairedSeed);
  const b=playFixedFixture(fixture,pairedSetup.high,pairedSetup.highPlayer,pairedSeed);
  if(seasonComparison.matches===0)assert.deepEqual(playFixedFixture(fixture,pairedSetup.low,pairedSetup.lowPlayer,pairedSeed),a);
  assert.equal(a.periods.length,b.periods.length);
  for(let i=0;i<a.periods.length;i++){
    const p=a.periods[i],q=b.periods[i];
    if(p.active&&q.active){
      seasonComparison.activePairedPeriods++;
      if(p.probability!==q.probability)seasonComparison.probabilityDifferences++;
      if(p.status!==q.status)seasonComparison.statusDifferences++;
    }
  }
  if(JSON.stringify(a.xg)!==JSON.stringify(b.xg))seasonComparison.xgDifferences++;
  if(JSON.stringify(a.score)!==JSON.stringify(b.score))seasonComparison.scoreDifferences++;
  for(const side of ["for","against"]){
    seasonComparison.lowerXg[side]+=a.xg[side];
    seasonComparison.higherXg[side]+=b.xg[side];
  }
  lower=completeLeagueRound(lower,a);higher=completeLeagueRound(higher,b);
  seasonComparison.matches++;
}
assert.equal(higher.status,"completed");
assert.equal(seasonComparison.matches,30);
assert.equal(lower.completedMatchIds.length,240);
assert.equal(higher.completedMatchIds.length,240);
assert.deepEqual(lower.completedMatchIds,higher.completedMatchIds);
for(const season of [lower,higher]){
  const table=createLeagueTable(season);
  assert.equal(table.length,16);
  assert.ok(table.every(row=>row.played===30));
}
if(requireContrast){
  assert.ok(seasonComparison.activePairedPeriods>0,"No phase responsibility period reached the league clock");
  assert.ok(seasonComparison.probabilityDifferences>0,"Different depth duty never changed a press probability");
}
for(const side of ["for","against"]){
  seasonComparison.lowerXg[side]=Math.round(seasonComparison.lowerXg[side]*100)/100;
  seasonComparison.higherXg[side]=Math.round(seasonComparison.higherXg[side]*100)/100;
}
seasonComparison.lowerTable=createLeagueTable(lower).find(r=>r.clubId===pairedSetup.club.id)||null;
seasonComparison.higherTable=createLeagueTable(higher).find(r=>r.clubId===pairedSetup.club.id)||null;
// Differences in realised outcomes are measured, not required; equal rolls
// may legitimately produce the same outcomes across both variants.
assert.ok(seasonComparison.lowerTable&&seasonComparison.higherTable);
return seasonComparison;
}
const pairedSeeds=Array.from({length:16},(_,i)=>i===0?"phase-responsibility-season-v1":"phase-responsibility-season-v1-rep-"+i);
const pairedResults=pairedSeeds.map(comparePairedSeason);
console.log("LEAGUE_PHASE_PAIRED_SEASONS "+JSON.stringify(pairedResults[0]));
const sum=key=>pairedResults.reduce((n,r)=>n+r[key],0);
const deltas=pairedResults.map((r,i)=>({seed:pairedSeeds[i],
  xgFor:Math.round((r.higherXg.for-r.lowerXg.for)*100)/100,
  xgAgainst:Math.round((r.higherXg.against-r.lowerXg.against)*100)/100,
  points:r.higherTable.points-r.lowerTable.points,
  position:r.lowerTable.position-r.higherTable.position,
  changedMatches:r.scoreDifferences,changedXg:r.xgDifferences,changedStatuses:r.statusDifferences}));
const describeDelta=key=>{
  const values=deltas.map(r=>r[key]);
  return {mean:Math.round(values.reduce((a,b)=>a+b,0)/values.length*1000)/1000,
    min:Math.min(...values),max:Math.max(...values),
    positive:values.filter(v=>v>0).length,zero:values.filter(v=>v===0).length,negative:values.filter(v=>v<0).length};
};
const batch={club:pairedSetup.club.id,lowPlayer:pairedSetup.lowPlayer.playerId,highPlayer:pairedSetup.highPlayer.playerId,
  seasonPairs:pairedResults.length,managerMatches:sum("matches")*2,scheduleMatches:pairedResults.length*480,
  activePairedPeriods:sum("activePairedPeriods"),probabilityDifferences:sum("probabilityDifferences"),
  statusDifferences:sum("statusDifferences"),xgDifferences:sum("xgDifferences"),scoreDifferences:sum("scoreDifferences"),
  higherMinusLower:{xgFor:describeDelta("xgFor"),xgAgainst:describeDelta("xgAgainst"),points:describeDelta("points"),positionImprovement:describeDelta("position")},
  perSeed:deltas};
assert.equal(batch.managerMatches,960);
assert.equal(batch.scheduleMatches,7680);
assert.ok(batch.probabilityDifferences>0);
assert.ok(batch.scoreDifferences<=batch.managerMatches/2);
// Report zero differences honestly. Never adjust the model to force an effect.
// One selected club and a fixed XI are not a population estimate.
console.log("LEAGUE_PHASE_PAIRED_BATCH "+JSON.stringify(batch));


// Unselected top-tier cohort: keep every legal XI with two different
// known CB role-fit values, including clubs with ZERO observed effect.
// Four predetermined seeds per club, no tuning from the first experiment.
const referenceSetup=pairedSetup;
const cohort=[],cohortGaps=[];
const dutyTrials={screen:{pairs:0,bothActive:0,probabilityDifferences:0,statusDifferences:0},first_pressure:{pairs:0,bothActive:0,probabilityDifferences:0,statusDifferences:0},forward_outlet:{pairs:0,bothActive:0,probabilityDifferences:0,statusDifferences:0}};
for(const club of topClubs){
  const roster=listPlayableClubPoolPlayers({clubId:club.id,players}).map(p=>byId.get(p.id)).filter(Boolean);
  const lineup=assign(formation,roster,responsibilityPlan);
  if(!lineup){cohortGaps.push({club:club.id,reason:"no_legal_XI"});continue;}
  const fit=calculateTeamFit({lineup,formation,tactic:responsibilityPlan,players:roster,roles});
  const snap=createLineupSnapshot(fit);
  const known=snap.filter(p=>p.matchFitKnown&&Number.isFinite(p.matchScore));
  const cbs=known.filter(p=>p.position==="CB").sort((a,b)=>a.matchScore-b.matchScore||a.playerId.localeCompare(b.playerId));
  const cm=known.find(p=>["DM","CM"].includes(p.position));
  const st=known.find(p=>p.position==="ST");
  const wing=known.find(p=>["LW","RW"].includes(p.position));
  if(cbs.length<2||!cm||!st||!wing){cohortGaps.push({club:club.id,reason:"missing_known_duty_players"});continue;}
  const low=selectionFor(snap,cbs[0],cm,st,wing),high=selectionFor(snap,cbs.at(-1),cm,st,wing);
  if(!low||!high){cohortGaps.push({club:club.id,reason:"invalid_phase_plan"});continue;}
  const depthGap=cbs.at(-1).matchScore-cbs[0].matchScore;
  if(depthGap>0){
    pairedSetup={club,fit,low,high,lowPlayer:cbs[0],highPlayer:cbs.at(-1)};
    const seeds=Array.from({length:4},(_,i)=>"phase-cohort-v1-"+club.id+"-"+i);
    const results=seeds.map(seed=>comparePairedSeason(seed,false));
    const sum=key=>results.reduce((n,r)=>n+r[key],0);
    cohort.push({club:club.id,depthGap,lowFit:cbs[0].matchScore,highFit:cbs.at(-1).matchScore,
      seasonPairs:results.length,matchPairs:sum("matches"),activePairedPeriods:sum("activePairedPeriods"),
      probabilityDifferences:sum("probabilityDifferences"),statusDifferences:sum("statusDifferences"),
      xgDifferences:sum("xgDifferences"),scoreDifferences:sum("scoreDifferences"),
      xgForDelta:Math.round(results.reduce((n,r)=>n+r.higherXg.for-r.lowerXg.for,0)*100)/100,
      xgAgainstDelta:Math.round(results.reduce((n,r)=>n+r.higherXg.against-r.lowerXg.against,0)*100)/100,
      pointsDelta:results.reduce((n,r)=>n+r.higherTable.points-r.lowerTable.points,0)});
  }else cohortGaps.push({club:club.id,reason:"equal_CB_fit"});
  // One duty at a time, same opponents and fixed draws. Incompatible route
  // assignments count as non-activation, not a negative player effect.
  const alternatives=[
    {duty:"screen",phases:["out_of_possession"],original:cm,candidates:known.filter(p=>["DM","CM"].includes(p.position))},
    {duty:"first_pressure",phases:["out_of_possession"],original:st,candidates:known.filter(p=>["ST","LW","RW"].includes(p.position))},
    {duty:"forward_outlet",phases:["offensive_transition"],original:st,candidates:known.filter(p=>["ST","AM"].includes(p.position))}
  ];
  for(const a of alternatives){
    for(const alt of a.candidates.filter(p=>p.playerId!==a.original.playerId)){
      const changed=structuredClone(low);
      for(const phase of a.phases)changed.phases[phase][a.duty]={slotId:alt.slotId,roleId:alt.roleId};
      for(const c of topClubs.filter(p=>p.id!==club.id)){
        const opponent=opponentForFixture({...c,homeAway:"home",round:1});
        const make=plan=>createMatchdaySession({teamFit:fit,formation,tactic:responsibilityPlan,opponent,roles,phaseResponsibilityPlan:plan,activeClassifications:[]});
        const before=make(low),after=make(changed);
        if(!after.phaseResponsibilityPlan)continue;
        for(const roll of [0,.5,.99]){
          const resolve=session=>resolveOwnPressAgainstOpponent(session,{pressureRoll:()=>roll,protectionRoll:()=>.99});
          const p=resolve(before),q=resolve(after),stats=dutyTrials[a.duty];
          stats.pairs++;
          const release=a.duty==="forward_outlet";
          const e=release?p?.evidence?.regainCounterpress?.phaseResponsibility:p?.evidence?.phaseResponsibility;
          const g=release?q?.evidence?.regainCounterpress?.phaseResponsibility:q?.evidence?.phaseResponsibility;
          const field=release?"outletId":a.duty==="screen"?"screenId":"firstPressureId";
          if(e?.[field]!==a.original.playerId||g?.[field]!==alt.playerId)continue;
          stats.bothActive++;
          const probability=x=>release?x.evidence.regainCounterpress.conditionalReleaseProbability:x.probability;
          if(probability(p)!==probability(q))stats.probabilityDifferences++;
          if(p.status!==q.status)stats.statusDifferences++;
        }
      }
    }
  }
}
pairedSetup=referenceSetup;
assert.ok(cohort.length>0);
assert.equal(cohort.length+cohortGaps.length,topClubs.length);
const total=key=>cohort.reduce((n,c)=>n+c[key],0);
const summary={eligibleClubs:cohort.length,excluded:cohortGaps,seasonPairs:total("seasonPairs"),
  managerMatches:total("matchPairs")*2,activePairedPeriods:total("activePairedPeriods"),
  probabilityDifferences:total("probabilityDifferences"),statusDifferences:total("statusDifferences"),
  xgDifferences:total("xgDifferences"),scoreDifferences:total("scoreDifferences"),
  dutyTrials,clubs:cohort};
console.log("LEAGUE_PHASE_CLUB_COHORT "+JSON.stringify(summary));


// Close position-compatibility gaps from the initial 4-3-3 front-press cohort.
// Keep the registered opposition profile unchanged and report every eligible pair.
const compatibleFormations=read("football_formations").formations.filter(f=>["4-4-2","4-2-3-1","4-3-3"].includes(f.id));
const recoveryPlan=read("football_tactics").tactics.find(t=>t.id==="counter_press_recovery");
assert.ok(recoveryPlan);
const compatibleStats={};
const trialSpecs=[
  {id:"two_striker_front_press",formation:"4-4-2",plan:responsibilityPlan,phase:"out_of_possession",duty:"first_pressure",positions:["ST"],release:false},
  {id:"recovery_first_pressure",formation:"4-3-3",plan:recoveryPlan,phase:"defensive_transition",duty:"first_pressure",positions:["ST","LW","RW"],release:false},
  {id:"two_striker_regain_outlet",formation:"4-4-2",plan:recoveryPlan,phase:"offensive_transition",duty:"forward_outlet",positions:["ST"],release:true},
  {id:"striker_ten_regain_outlet",formation:"4-2-3-1",plan:recoveryPlan,phase:"offensive_transition",duty:"forward_outlet",positions:["ST","AM"],release:true}
];
for(const spec of trialSpecs){
  const form=compatibleFormations.find(f=>f.id===spec.formation);
  assert.ok(form);
  const stats={formation:form.id,plan:spec.plan.id,phase:spec.phase,clubs:0,missingXI:0,
    validPairs:0,directTrials:0,bothActive:0,probabilityDifferences:0,outcomeDifferences:0,
    clockPairs:0,clockBothActive:0,clockProbabilityDifferences:0,clockOutcomeDifferences:0,
    examples:[]};
  compatibleStats[spec.id]=stats;
  for(const club of topClubs){
    const roster=listPlayableClubPoolPlayers({clubId:club.id,players}).map(p=>byId.get(p.id)).filter(Boolean);
    const lineup=assign(form,roster,spec.plan);
    if(!lineup){stats.missingXI++;continue;}
    const fit=calculateTeamFit({lineup,formation:form,tactic:spec.plan,players:roster,roles});
    const snap=createLineupSnapshot(fit);
    const known=snap.filter(p=>p.matchFitKnown&&Number.isFinite(p.matchScore));
    const cb=known.find(p=>p.position==="CB"),cm=known.find(p=>["DM","CM"].includes(p.position));
    const st=known.find(p=>p.position==="ST"),wing=known.find(p=>["LW","RW"].includes(p.position));
    if(!cb||!cm||!st||!wing)continue;
    const choices={in_possession:{depth_cover:cb.slotId,screen:cm.slotId,forward_outlet:wing.slotId},
      defensive_transition:{depth_cover:cb.slotId,screen:cm.slotId,first_pressure:st.slotId},
      out_of_possession:{depth_cover:cb.slotId,screen:cm.slotId,first_pressure:st.slotId},
      offensive_transition:{depth_cover:cb.slotId,screen:cm.slotId,forward_outlet:st.slotId}};
    const makePlan=ch=>{
      const selection=buildPhaseSelection({formationId:form.id,planId:spec.plan.id,lineup:snap,choices:ch});
      return selection?activePhaseSelection(selection,{formationId:form.id,planId:spec.plan.id,lineup:snap}):null;
    };
    const before=makePlan(choices);
    if(!before)continue;
    const candidates=known.filter(p=>p.playerId!==st.playerId&&spec.positions.includes(p.position));
    if(!candidates.length)continue;
    stats.clubs++;
    for(const alt of candidates){
      const changed=structuredClone(choices);
      changed[spec.phase][spec.duty]=alt.slotId;
      const after=makePlan(changed);
      if(!after)continue;
      stats.validPairs++;
      for(const c of topClubs.filter(p=>p.id!==club.id)){
        const opponent=opponentForFixture({...c,homeAway:"home",round:1});
        if(spec.release&&opponent.tacticalBehaviour?.counterpressAfterLoss!=="ball_near_collective")continue;
        const make=plan=>createMatchdaySession({teamFit:fit,formation:form,tactic:spec.plan,opponent,roles,phaseResponsibilityPlan:plan,activeClassifications:[]});
        const a=make(before),b=make(after);
        assert.deepEqual(a.phaseResponsibilityPlan,before);
        assert.deepEqual(b.phaseResponsibilityPlan,after);
        const field=spec.release?"outletId":"firstPressureId";
        const evidence=p=>spec.release?p?.evidence?.regainCounterpress?.phaseResponsibility:p?.evidence?.phaseResponsibility;
        const probability=p=>spec.release?p.evidence.regainCounterpress.conditionalReleaseProbability:p.probability;
        const outcome=p=>spec.release?p.evidence.regainCounterpress.status:p.status;
        const active=(p,q)=>evidence(p)?.[field]===st.playerId&&evidence(q)?.[field]===alt.playerId;
        const resolve=(s,roll)=>resolveOwnPressAgainstOpponent(s,{pressureRoll:()=>roll,protectionRoll:()=>.99});
        // Fixed grid plus the midpoint of rounded conditional thresholds.
        // No claim of empirical frequency is made from these direct trials.
        const rolls=[0,.1,.2,.3,.4,.5,.6,.7,.8,.9,.99];
        const p0=resolve(a,0),q0=resolve(b,0);
        if(active(p0,q0)){
          const threshold=p=>spec.release?p.evidence.regainCounterpress.retainedRegainProbability:p.probability;
          const mid=(threshold(p0)+threshold(q0))/2;
          if(Number.isFinite(mid)&&mid>=0&&mid<1)rolls.push(mid);
        }
        for(const roll of rolls){
          const p=resolve(a,roll),q=resolve(b,roll);
          stats.directTrials++;
          if(!active(p,q))continue;
          stats.bothActive++;
          if(probability(p)!==probability(q)){
            stats.probabilityDifferences++;
            if(stats.examples.length<3)stats.examples.push({club:club.id,opponent:c.id,from:st.playerId,to:alt.playerId,
              before:probability(p),after:probability(q)});
          }
          if(outcome(p)!==outcome(q))stats.outcomeDifferences++;
        }
        // Real campaign clock, same seeded session ID and PRNG, no authored cue.
        for(let seed=0;seed<4;seed++){
          const key="phase-compatible-v1:"+spec.id+":"+club.id+":"+c.id+":"+alt.playerId+":"+seed;
          const original=Math.random;
          const step=session=>{
            try{
              Math.random=seededRandom(key);
              return advanceMatchClock({...session,id:key}).timeline[0];
            }finally{Math.random=original;}
          };
          const p=step(a),q=step(b);
          stats.clockPairs++;
          assert.ok(Number.isFinite(p.expectedGoals.for)&&Number.isFinite(q.expectedGoals.against));
          if(!active(p.tacticalPhase,q.tacticalPhase))continue;
          stats.clockBothActive++;
          assert.equal(p.tacticalXg,undefined);
          assert.equal(q.tacticalXg,undefined);
          if(probability(p.tacticalPhase)!==probability(q.tacticalPhase))stats.clockProbabilityDifferences++;
          if(outcome(p.tacticalPhase)!==outcome(q.tacticalPhase))stats.clockOutcomeDifferences++;
        }
      }
    }
  }
  assert.ok(stats.validPairs>0,"No legal alternative: "+spec.id);
  assert.ok(stats.bothActive>0,"No direct activation: "+spec.id);
  assert.ok(stats.clockBothActive>0,"No clock activation: "+spec.id);
}
console.log("LEAGUE_PHASE_COMPATIBLE_FORMATIONS "+JSON.stringify(compatibleStats));

 
// Named-marking reach in ordinary league contexts. No fabricated attributes,
// players or roles. Legal constructed XIs are not historical lineups.
// A zero count is a documented coverage gap, not a successful activation.
const namedMarking={legalXI:0,missingXI:0,fixtures:0,identityMissing:0,notOffered:0,offered:0,
  directPairs:0,clockPairs:0,clockBothActive:0,probabilityDifferences:0,examples:[],gaps:{}};
const namedPlans=read("football_tactics").tactics.filter(t=>["wide_fast_433","patient_build_up","direct_second_balls"].includes(t.id));
const legacyFormations=read("football_formations").formations;
for(const club of topClubs.filter(c=>c.id!=="rosenborg")){
  const access=resolveClubSquadAccess({club,players,candidateIds,unlockedPlaceIds:[],squadSize:15});
  const scopes={base:arr(access?.baseSquad).map(id=>byId.get(id)).filter(Boolean),
    pool:listPlayableClubPoolPlayers({clubId:club.id,players}).map(p=>byId.get(p.id)).filter(Boolean)};
  const season=createLeagueSeason({managerClub:club,opponents:topClubs,tier:topTier,seed:"named-marking-coverage"});
  const fixtures=season.fixtures.flatMap(r=>r.matches).filter(m=>
    [m.homeClubId,m.awayClubId].includes(club.id)&&[m.homeClubId,m.awayClubId].includes("rosenborg"));
  assert.equal(fixtures.length,2);
  for(const [scope,roster] of Object.entries(scopes))for(const tactic of namedPlans){
    const lineup=assign(formation,roster,tactic,true);
    if(!lineup){namedMarking.missingXI++;continue;}
    const fit=calculateTeamFit({lineup,formation,tactic,players:roster,roles});
    assert.equal(fit.completeCount,11);
    namedMarking.legalXI++;
    for(const match of fixtures){
      const opp=opponentForFixture({id:"rosenborg",name:clubById.get("rosenborg").name,
        strength:clubById.get("rosenborg").strength,homeAway:match.homeClubId===club.id?"home":"away",
        round:match.round,matchId:match.id});
      const session=createMatchdaySession({teamFit:fit,formation,tactic:{...tactic,markingSystem:"man_oriented"},
        opponent:opp,roles,activeClassifications:[],opponentIdentityContext:{formations:legacyFormations,players}});
      namedMarking.fixtures++;
      assert.equal(session.lineupSnapshot.length,11);
      assert.ok(session.lineupSnapshot.every(p=>roster.some(r=>r.id===p.playerId)));
      if(!session.opponentIdentity){namedMarking.identityMissing++;continue;}
      const event=individualMarkingChoiceEvent(session,-1);
      if(!event){
        namedMarking.notOffered++;
        const screen=session.lineupSnapshot.filter(p=>["CM","DM"].includes(p.position)).sort((a,b)=>b.matchScore-a.matchScore||a.playerId.localeCompare(b.playerId))[0];
        add(namedMarking.gaps,screen?.position==="DM"&&screen.roleId==="balancing_six"?"other_gate":"screen_gate");
        continue;
      }
      namedMarking.offered++;
      const pair=event.options.map(o=>{
        const staged=stageIndividualMarkingChoice(session,null,-1,"level",o.id);
        const committed=commitIndividualMarkingChoice(JSON.parse(JSON.stringify(staged)),null,-1,"level");
        assert.equal(activeIndividualMarking(committed.session)?.marker.playerId,o.id);
        assert.equal(committed.register.history.length,1);
        assert.equal(committed.register.history[0].optionId,o.id);
        assert.ok(!Object.hasOwn(committed.session,"managerIndividualMarkingPreference"));
        return committed.session;
      });
      const phases=pair.map(s=>resolveOpponentRunSequence(s,{rng:()=>.01}));
      for(let i=0;i<pair.length;i++){
        const e=phases[i]?.evidence?.runMarking?.individualMarking;
        assert.ok(e,"Offered choice must reach direct named-marking phase");
        assert.equal(e.markerId,event.options[i].id);
        assert.equal(e.targetId,event.targetId);
        assert.equal(e.coverIds.length,4);
      }
      namedMarking.directPairs++;
      const key="named-marking:"+club.id+":"+scope+":"+tactic.id+":"+match.id;
      const step=s=>{const original=Math.random;try{
        Math.random=seededRandom(key);
        return advanceMatchClock({...s,id:key,phase:"event_1"}).timeline[0];
      }finally{Math.random=original;}};
      const [a,b]=pair.map(step);
      namedMarking.clockPairs++;
      const ea=a?.tacticalPhase?.evidence?.runMarking?.individualMarking;
      const eb=b?.tacticalPhase?.evidence?.runMarking?.individualMarking;
      if(ea&&eb){
        namedMarking.clockBothActive++;
        assert.equal(ea.markerId,event.options[0].id);
        assert.equal(eb.markerId,event.options[1].id);
        if(ea.probability!==eb.probability)namedMarking.probabilityDifferences++;
      }
      if(namedMarking.examples.length<12)namedMarking.examples.push({club:club.id,scope,plan:tactic.id,
        homeAway:opp.homeAway,target:event.targetName,markers:event.options,clockActive:Boolean(ea&&eb),lineup});
    }
  }
}
assert.equal(namedMarking.fixtures,namedMarking.identityMissing+namedMarking.notOffered+namedMarking.offered);
assert.equal(namedMarking.offered,namedMarking.directPairs);
assert.equal(namedMarking.offered,namedMarking.clockPairs);
console.log("NAMED_MARKING_REAL_LINEUPS "+JSON.stringify(namedMarking));

// Runtime reach: unlike legacy 4-3-3, the actual adapter determines positions.
// Do not change roles, source gates or phase priority simply to pass a test.
const runtimeFormations=adaptHgFormations(read("hgFootball/formations"),null)
  .filter(f=>["modern_433","modern_4231"].includes(f.id));
assert.equal(runtimeFormations.length,2);
const runtimePlans=read("football_tactics").tactics.filter(t=>
  !["see_out_the_game","chase_the_equaliser","all_out_attack"].includes(t.id));
const combinedManagerFlow=[];
const spaceCounts=()=>({matches:0,periods:0,unknownOnly:0,localAdvice:0,specialistAssignments:0,
  planChanges:0,playerReplacements:0,reactionPeriods:0,phases:{},reactionVersions:{}});
const spatialCoverage={combined:spaceCounts(),ordinary:spaceCounts()};
function validateSpaceTimeline(timeline,stats){
  stats.matches++;
  let previous=null;
  for(const [index,p] of timeline.entries()){
    const r=p.spaceRegister,e=p.spaceEvaluation;
    assert.equal(r?.basis,"period_own_assignments_not_tracking","Romregister i hver avsluttet periode");
    assert.equal(r.segment,index);
    assert.equal(r.previousSegment,index===0?null:index-1);
    assert.equal(r.planChanged,previous?previous.planId!==r.planId:null);
    assert.equal(r.physicalSpaceKnown,false);
    assert.equal(r.extraRandomDraws,0);
    assert.equal(r.scoring,"none");
    assert.equal(r.players.length,11);
    assert.equal(new Set(r.players.map(x=>x.playerId)).size,11);
    assert.equal(new Set(r.players.map(x=>x.slotId)).size,11);
    assert.equal(r.corridors.length,5);
    const assigned=r.corridors.flatMap(c=>c.ownPlayerIds);
    assert.equal(new Set([...assigned,...r.unknownPlayerIds]).size,11);
    assert.deepEqual([...assigned,...r.unknownPlayerIds].sort(),r.players.map(x=>x.playerId).sort());
    for(const c of r.corridors){
      assert.equal(c.ownAssignmentCount,c.ownPlayerIds.length);
      assert.deepEqual(c.ownPlayerIds,r.players.filter(x=>x.corridor===c.id).map(x=>x.playerId));
      assert.equal(c.specialistAssignmentCount,r.players.filter(x=>x.corridor===c.id&&x.basis==="resolved_specialist_assignment").length);
      assert.equal(c.actualOwnCount,null);assert.equal(c.actualOpponentCount,null);
      assert.equal(c.numericalBalance,null);assert.equal(c.availability,"unknown");
      stats.specialistAssignments+=c.specialistAssignmentCount;
    }
    assert.equal(e?.basis,"validated_current_scenario_advice_not_tracking");
    assert.equal(e.segment,index);assert.equal(e.planId,r.planId);
    assert.equal(e.physicalSpaceKnown,false);assert.equal(e.automaticallyExecuted,false);
    assert.equal(e.extraRandomDraws,0);assert.equal(e.scoring,"none");
    assert.deepEqual(e.corridors.map(c=>c.id),r.corridors.map(c=>c.id));
    if(e.recommendation){
      assert.equal(e.recommendation.validForSegment,index);
      assert.equal(e.recommendation.passExecuted,false);
      stats.localAdvice++;
    }
    if(e.corridors.every(c=>c.state==="unknown"))stats.unknownOnly++;
    if(r.planChanged)stats.planChanges++;
    stats.playerReplacements+=r.changes.filter(c=>c.kind==="player_replaced").length;
    const reaction=p.tacticalPhase?.evidence?.meetingForward?.spatialChoice?.opponentReaction;
    if(reaction){stats.reactionPeriods++;add(stats.reactionVersions,String(reaction.version));}
    add(stats.phases,p.tacticalPhase?.situation||"none");
    stats.periods++;
    previous=r;
  }
}

const runtimeReach={formations:runtimeFormations.map(f=>({id:f.id,positions:f.slots.map(s=>s.position)})),
  plans:runtimePlans.length,attempted:0,legalXI:0,missingXI:0,fixtures:0,offered:0,identityMissing:0,
  gaps:{},phaseCounts:{},fullMatches:0,activeMatches:0,activePeriods:0,examples:[]};
function namedFullMatch(initial,clock,key,restore,atFirstPause=null){
  const oldRandom=Math.random;
  try{
    Math.random=seededRandom(key);
    let s={...JSON.parse(JSON.stringify(initial)),id:key,phase:"event_1",liveMinute:0,
      ...(clock===2?{matchClockVersion:2}:{})};
    const total=s.events.length+1;
    for(let block=0;block<total;block++){
      const before=s.timeline.length;
      s=advanceMatchClockBlock(s);
      assert.ok(s.timeline.length>before,"Block must advance");
      const end=s.timeline.at(-1).range.to;
      s={...s,liveMinute:end};
      if(restore)s=JSON.parse(JSON.stringify(s));
      if(block===total-1)break;
      if(block===0&&atFirstPause)s=atFirstPause(s);
      const event=s.events[block],option=event.options[0];
      const resolution=resolveMatchdayDecision({event,option,tacticalProfile:s.teamFitSnapshot?.tacticalProfile,
        matchEngineEffects:s.matchEngineEffects,coachSnapshot:s.coachSnapshot,trainingFocus:s.trainingFocus});
      assert.ok(resolution);
      s=logMatchMoment(s,{type:"decision",side:"for",detail:option.label});
      s={...s,decisions:[...s.decisions,{eventId:event.id,eventTitle:event.title,optionId:option.id,
        optionLabel:option.label,tone:resolution.tone,effects:resolution.effects,feedback:resolution.feedback}],
        phase:"event_"+Math.min(block+2,s.events.length)};
      s=applyOpponentAdaptation(s);
    }
    const result=finalizeMatchdaySession(s);
    assert.ok(result);
    assert.equal(s.timeline.at(-1).range.to,90);
    return {timeline:s.timeline,score:result.score,xg:result.expectedGoals,minuteLog:s.minuteLog};
  }finally{Math.random=oldRandom;}
}
for(const f of runtimeFormations)for(const club of topClubs.filter(c=>c.id!=="rosenborg")){
  const roster=listPlayableClubPoolPlayers({clubId:club.id,players}).map(p=>byId.get(p.id)).filter(Boolean);
  const season=createLeagueSeason({managerClub:club,opponents:topClubs,tier:topTier,seed:"named-runtime-v7"});
  const fixtures=season.fixtures.flatMap(r=>r.matches).filter(m=>
    [m.homeClubId,m.awayClubId].includes(club.id)&&[m.homeClubId,m.awayClubId].includes("rosenborg"));
  for(const tactic of runtimePlans){
    runtimeReach.attempted++;
    const lineup=assign(f,roster,tactic,true);
    if(!lineup){runtimeReach.missingXI++;continue;}
    runtimeReach.legalXI++;
    const fit=calculateTeamFit({lineup,formation:f,tactic,players:roster,roles});
    assert.equal(fit.completeCount,11);
    for(const m of fixtures){
      runtimeReach.fixtures++;
      const opp=opponentForFixture({id:"rosenborg",name:clubById.get("rosenborg").name,
        strength:clubById.get("rosenborg").strength,homeAway:m.homeClubId===club.id?"home":"away",round:m.round,matchId:m.id});
      const session=createMatchdaySession({teamFit:fit,formation:f,tactic:{...tactic,markingSystem:"man_oriented"},
        opponent:opp,roles,activeClassifications:[],opponentIdentityContext:{formations:legacyFormations,players}});
      if(!session.opponentIdentity){runtimeReach.identityMissing++;continue;}
      const e=individualMarkingChoiceEvent(session,-1);
      if(!e){
        const screen=session.lineupSnapshot.filter(p=>["DM","CM"].includes(p.position))
          .sort((a,b)=>b.matchScore-a.matchScore||a.playerId.localeCompare(b.playerId))[0];
        add(runtimeReach.gaps,f.id+"/"+(screen?.position==="DM"&&screen.roleId==="balancing_six"?"other_gate":"screen_gate"));
        continue;
      }
      runtimeReach.offered++;

      if(club.id==="molde"&&f.id==="modern_4231"&&tactic.id==="positional_overloads"&&
        session.events.length===3&&!session.events.some(e=>/scenario|opp_set_piece/.test(e.id))){
        const starters=new Set(Object.values(lineup).map(p=>p.playerId));
        const bench=roster.filter(p=>!starters.has(p.id)&&
          [...arr(p.naturalPositions),...arr(p.usablePositions)].includes("CB")&&
          !arr(p.poorFits).includes("CB")).sort((a,b)=>a.id.localeCompare(b.id)).slice(0,4);
        assert.ok(bench.length,"Real eligible replacement required");
        const initial=createMatchdaySession({teamFit:fit,formation:f,tactic:{...tactic,markingSystem:"man_oriented"},
          opponent:opp,roles,benchPlayers:bench,activeClassifications:[],opponentIdentityContext:{formations:legacyFormations,players}});
        const key="combined-manager-flow:"+m.id;
        const run=restore=>{
          const original=Math.random;
          try{
            Math.random=seededRandom(key);
            let s={...JSON.parse(JSON.stringify(initial)),id:key,matchClockVersion:2,liveMinute:0};
            let register=null;
            const standing=()=>s.score.for>s.score.against?"leading":s.score.for<s.score.against?"behind":"level";
            const roundTrip=()=>{assert.ok(validateFineClockSave(s),"Valid save at "+s.phase+"/"+s.liveMinute);
              if(restore){s=JSON.parse(JSON.stringify(s));register=JSON.parse(JSON.stringify(register));}
              assert.ok(validateFineClockSave(s));};
            const stage=(index,marker)=>{const next=stageIndividualMarkingChoice(s,register,index,standing(),marker);
              assert.notEqual(next,s);s=next;assert.equal(activeIndividualMarking(s)?.marker.playerId,marker);};
            const commit=index=>{const result=commitIndividualMarkingChoice(s,register,index,standing());
              s=result.session;register=result.register;assert.ok(!Object.hasOwn(s,"managerIndividualMarkingPreference"));};
            const kickoff=individualMarkingChoiceEvent(s,-1);
            assert.ok(kickoff);
            const [first,second]=kickoff.options.map(o=>o.id);
            stage(-1,first);roundTrip();commit(-1);assert.equal(register.history.length,1);
            s={...s,phase:"event_1"};
            const counts=[4,9,14,18],minutes=[20,45,70,90];
            const checkpoints=[];
            for(let block=0;block<4;block++){
              s=advanceMatchClockBlock(s);s={...s,liveMinute:minutes[block]};
              assert.equal(s.timeline.length,counts[block]);roundTrip();
              const prior=structuredClone(s.timeline);
              if(block===3)break;
              if(block===0){
                assert.ok(individualMarkingChoiceEvent(s,0),"Named marking at first pause");
                stage(0,second);roundTrip();commit(0);assert.equal(register.history.length,2);
              }
              if(block===1){
                const active=activeIndividualMarking(s);
                assert.equal(active?.marker.playerId,second);
                const candidate=s.benchSnapshot.find(p=>p.fitBySlot?.[active.marker.slotId]);
                assert.ok(candidate);
                const switched=applyMatchdaySubstitution(s,{outPlayerId:second,inPlayerId:candidate.playerId,minute:45,gameState:standing()});
                assert.notEqual(switched,s);s=switched;
                assert.equal(s.substitutions.length,1);
                assert.ok(s.lineupSnapshot.some(p=>p.playerId===candidate.playerId));
                assert.equal(activeIndividualMarking(s),null);
                assert.ok(!Object.hasOwn(s,"individualMarking"));
              }
              if(block===2){
                s=applyMatchMarkingSystem(s,"zonal");
                assert.equal(s.markingSystem,"zonal");
                assert.equal(individualMarkingChoiceEvent(s,2),null);
              }
              assert.deepEqual(s.timeline,prior,"Manager action must not rewrite completed periods");
              roundTrip();
              checkpoints.push({minute:s.liveMinute,history:register.history.length,marker:activeIndividualMarking(s)?.marker.playerId||null});
              const ev=s.events[block],option=ev.options[0];
              const resolution=resolveMatchdayDecision({event:ev,option,tacticalProfile:s.teamFitSnapshot?.tacticalProfile,
                matchEngineEffects:s.matchEngineEffects,coachSnapshot:s.coachSnapshot,trainingFocus:s.trainingFocus});
              assert.ok(resolution);
              s=logMatchMoment(s,{type:"decision",side:"for",detail:option.label});
              s={...s,decisions:[...s.decisions,{eventId:ev.id,eventTitle:ev.title,optionId:option.id,
                optionLabel:option.label,tone:resolution.tone,effects:resolution.effects,feedback:resolution.feedback}],
                phase:block===2?"event_3":"event_"+(block+2)};
              s=applyOpponentAdaptation(s);
              // Final block is simulated while event_3 is active; persist final_playback after advancement.
              if(block===2){
                s=advanceMatchClockBlock(s);
                s={...s,phase:"final_playback",liveMinute:90};
                assert.equal(s.timeline.length,18);roundTrip();
                break;
              }
            }
            const report=finalizeMatchdaySession(s);
            assert.ok(report);assert.deepEqual(report.score,s.score);
            assert.equal(s.timeline.length,18);
            assert.equal(s.decisions.length,3);
            assert.equal(register.history.length,2);
            assert.equal(s.substitutions.length,1);
            const named=s.timeline.flatMap(p=>{
              const n=p.tacticalPhase?.evidence?.runMarking?.individualMarking;
              if(!n)return [];
              assert.ok(p.range.to<=45,"No named assignment after substitution");
              assert.equal(n.markerId,p.range.to<=20?first:second);
              assert.equal(n.targetId,kickoff.targetId);
              assert.equal(n.coverIds.length,4);
              return [n];
            });
            return {timeline:s.timeline,score:report.score,xg:report.expectedGoals,minuteLog:s.minuteLog,
              register,checkpoints,namedPeriods:named.length,substitutions:s.substitutions};
          }finally{Math.random=original;}
        };
        const uninterrupted=run(false),restored=run(true);
        assert.deepEqual(JSON.parse(JSON.stringify(restored)),JSON.parse(JSON.stringify(uninterrupted)));
        validateSpaceTimeline(uninterrupted.timeline,spatialCoverage.combined);
        const replaced=uninterrupted.timeline[9].spaceRegister.changes.filter(c=>c.kind==="player_replaced");
        assert.equal(replaced.length,1,"Romregisteret skal registrere det faktiske innbyttet ved 45 min");
        assert.ok(uninterrupted.timeline[8].spaceRegister.players.some(p=>p.playerId===replaced[0].previousPlayerId));
        assert.ok(uninterrupted.timeline[9].spaceRegister.players.some(p=>p.playerId===replaced[0].playerId));
        combinedManagerFlow.push({club:club.id,homeAway:opp.homeAway,periods:18,pauses:3,
          registerEntries:2,substitutions:1,namedPeriods:uninterrupted.namedPeriods,restoreIdentical:true});
      }
      const options=e.options.map(o=>commitIndividualMarkingChoice(
        stageIndividualMarkingChoice(session,null,-1,"level",o.id),null,-1,"level").session);
      for(const clock of [1,2]){
        if(clock===2&&(session.events.length!==3||session.events.some(e=>/scenario|opp_set_piece/.test(e.id))))continue;
        for(let i=0;i<options.length;i++){
          const key="named-runtime:"+f.id+":"+club.id+":"+tactic.id+":"+m.id+":"+clock;
          const played=namedFullMatch(options[i],clock,key,false);
          const restored=namedFullMatch(options[i],clock,key,true);
          assert.deepEqual(JSON.parse(JSON.stringify(restored)),JSON.parse(JSON.stringify(played)));
          runtimeReach.fullMatches++;
          let active=0;
          for(const p of played.timeline){
            add(runtimeReach.phaseCounts,clock+"/"+(p.tacticalPhase?.situation||"none"));
            const named=p.tacticalPhase?.evidence?.runMarking?.individualMarking;
            const instruction=p.individualMarkingInstruction;
            assert.equal(instruction?.markerId,e.options[i].id);
            assert.equal(instruction?.targetId,e.targetId);
            if(named){
              active++;
              assert.equal(named.markerId,e.options[i].id);
              assert.equal(named.targetId,e.targetId);
              assert.equal(p.tacticalXg,undefined);
            }
          }
          if(active){runtimeReach.activeMatches++;runtimeReach.activePeriods+=active;}
          if(runtimeReach.examples.length<20)runtimeReach.examples.push({club:club.id,formation:f.id,
            plan:tactic.id,homeAway:opp.homeAway,clock,active,target:e.targetName,marker:e.options[i],lineup});
        }
      }
    }
  }
}
assert.equal(runtimeReach.attempted,runtimeReach.legalXI+runtimeReach.missingXI);
assert.equal(runtimeReach.fixtures,runtimeReach.identityMissing+runtimeReach.offered+Object.values(runtimeReach.gaps).reduce((a,b)=>a+b,0));
console.log("NAMED_MARKING_RUNTIME_FULL_MATCHES "+JSON.stringify(runtimeReach));

// V11: real modern_433 with an explicit holding CM. Test every midfield
// slot as a candidate role assignment, never alter player attributes or fit.
// Keep the previous V7 coverage matrix intact.
const holdingReach={attempts:0,legalXI:0,offered:0,notOffered:0,baselinePairs:0,fullMatches:0,
  activeMatches:0,activePeriods:0,examples:[],gaps:{}};
const holdingFormation=runtimeFormations.find(f=>f.id==="modern_433");
const holdingSlots=holdingFormation.slots.filter(s=>s.position==="CM");
for(const club of topClubs.filter(c=>c.id!=="rosenborg")){
  const roster=listPlayableClubPoolPlayers({clubId:club.id,players}).map(p=>byId.get(p.id)).filter(Boolean);
  const season=createLeagueSeason({managerClub:club,opponents:topClubs,tier:topTier,seed:"named-holding-v11"});
  const fixtures=season.fixtures.flatMap(r=>r.matches).filter(m=>[m.homeClubId,m.awayClubId].includes(club.id)&&[m.homeClubId,m.awayClubId].includes("rosenborg"));
  for(const tactic of runtimePlans){
    holdingReach.attempts++;
    const xi=assign(holdingFormation,roster,tactic,true);
    if(!xi)continue;
    holdingReach.legalXI++;
    for(const slot of holdingSlots){
      const lineup={...xi,[slot.slotId]:{...xi[slot.slotId],roleId:"holding_midfielder"}};
      const fit=calculateTeamFit({lineup,formation:holdingFormation,tactic,players:roster,roles});
      assert.equal(fit.completeCount,11);
      for(const m of fixtures){
        const opp=opponentForFixture({id:"rosenborg",name:clubById.get("rosenborg").name,
          strength:clubById.get("rosenborg").strength,homeAway:m.homeClubId===club.id?"home":"away",round:m.round,matchId:m.id});
        const session=createMatchdaySession({teamFit:fit,formation:holdingFormation,tactic:{...tactic,markingSystem:"man_oriented"},
          opponent:opp,roles,activeClassifications:[],opponentIdentityContext:{formations:legacyFormations,players}});
        const e=individualMarkingChoiceEvent(session,-1);
        const old={...session,causalNamedMarkingHoldingMidfielderVersion:undefined};
        assert.equal(individualMarkingChoiceEvent(old,-1),null);
        const phase=s=>resolveOpponentRunSequence(s,{rng:()=>.01});
        assert.deepEqual(phase(session),phase(old));
        holdingReach.baselinePairs++;
        if(!e){
          holdingReach.notOffered++;
          const pivot=session.lineupSnapshot.find(p=>p.slotId===slot.slotId);
          const reason=!session.opponentIdentity?"identity_missing":pivot?.roleId!=="holding_midfielder"?"role_missing":pivot?.matchFitKnown!==true?"fit_unknown":pivot.matchScore<55?"fit_below_gate":"other_gate";
          add(holdingReach.gaps,reason);
          continue;
        }
        holdingReach.offered++;
        for(const option of e.options){
          const chosen=commitIndividualMarkingChoice(stageIndividualMarkingChoice(session,null,-1,"level",option.id),null,-1,"level").session;
          const direct=phase(chosen)?.evidence?.runMarking?.individualMarking;
          assert.equal(direct?.markerId,option.id);
          assert.equal(direct?.targetId,e.targetId);
          assert.ok(direct.coverIds.includes(lineup[slot.slotId].playerId));
          for(const clock of [1,2]){
            const key="named-holding:"+club.id+":"+tactic.id+":"+m.id+":"+slot.slotId+":"+clock;
            const played=namedFullMatch(chosen,clock,key,false),restored=namedFullMatch(chosen,clock,key,true);
            assert.deepEqual(JSON.parse(JSON.stringify(played)),JSON.parse(JSON.stringify(restored)));
            holdingReach.fullMatches++;
            let active=0;
            for(const p of played.timeline){
              const named=p.tacticalPhase?.evidence?.runMarking?.individualMarking;
              if(!named)continue;
              assert.equal(named.markerId,option.id);
              assert.equal(named.targetId,e.targetId);
              assert.ok(named.coverIds.includes(lineup[slot.slotId].playerId));
              active++;
            }
            if(active){holdingReach.activeMatches++;holdingReach.activePeriods+=active;}
            if(holdingReach.examples.length<8)holdingReach.examples.push({club:club.id,plan:tactic.id,clock,active,slot:slot.slotId,marker:option.id});
          }
        }
      }
    }
  }
}
assert.equal(holdingReach.baselinePairs,holdingReach.offered+holdingReach.notOffered);
console.log("NAMED_MARKING_HOLDING_433 "+JSON.stringify(holdingReach));
assert.ok(holdingReach.offered>0,"Moderne 4-3-3 må tilby navngitt markering i minst ett faktisk katalogoppsett");
assert.ok(holdingReach.activeMatches>0&&holdingReach.activePeriods>0,"Moderne 4-3-3 må nå minst én faktisk kampfase med navngitt markering");

assert.equal(combinedManagerFlow.length,2,"Molde home and away combined flow");
assert.ok(combinedManagerFlow.some(c=>c.namedPeriods>0),"Named marking must actually reach at least one period");
console.log("COMBINED_MANAGER_FLOW "+JSON.stringify(combinedManagerFlow));

// Full-match spatial accounting without a source-marking gate. Catalogue
// players and ordinary league profiles, not artificial tracking coordinates.
// Compare the same complete match with and without the reporting-only registers.
const spatialMatrix={attempted:0,legalXI:0,missingXI:0,baselinePairs:0,restorePairs:0,
  skippedFine:0,manualPlanSwitches:0,clubs:[],opponents:[],formations:{},clocks:{}};
const spatialPlans=runtimePlans.filter(p=>["wide_fast_433","patient_build_up"].includes(p.id));
assert.equal(spatialPlans.length,2);
const stripSpace=match=>({...match,timeline:match.timeline.map(({spaceRegister,spaceEvaluation,...period})=>period)});
for(const f of runtimeFormations)for(const club of topClubs){
  const roster=listPlayableClubPoolPlayers({clubId:club.id,players}).map(p=>byId.get(p.id)).filter(Boolean);
  const targetId=club.id==="brann"?"rosenborg":"brann";
  const targetClub=clubById.get(targetId);
  for(const tactic of spatialPlans){
    spatialMatrix.attempted++;
    const xi=assign(f,roster,tactic);
    if(!xi){spatialMatrix.missingXI++;continue;}
    spatialMatrix.legalXI++;
    if(!spatialMatrix.clubs.includes(club.id))spatialMatrix.clubs.push(club.id);
    const fit=calculateTeamFit({lineup:xi,formation:f,tactic,players:roster,roles});
    assert.equal(fit.completeCount,11);
    const nextPlan=spatialPlans.find(p=>p.id!==tactic.id);
    const nextFit=calculateTeamFit({lineup:xi,formation:f,tactic:nextPlan,players:roster,roles});
    for(const homeAway of ["home","away"]){
      const key="spatial-full:"+club.id+":"+f.id+":"+tactic.id+":"+homeAway;
      const opp=opponentForFixture({id:targetId,name:targetClub.name,strength:targetClub.strength,homeAway,round:2,matchId:key});
      const session=createMatchdaySession({teamFit:fit,formation:f,tactic,opponent:opp,roles,
        activeClassifications:[],opponentIdentityContext:{formations:legacyFormations,players}});
      if(!spatialMatrix.opponents.includes(targetId))spatialMatrix.opponents.push(targetId);
      for(const clock of [1,2]){
        if(clock===2&&(session.events.length!==3||session.events.some(e=>/scenario|opp_set_piece/.test(e.id)))){
          spatialMatrix.skippedFine++;continue;
        }
        const trialKey=key+":"+clock;
        const switchPlan=current=>{
          const prior=structuredClone(current.timeline);
          const next=applyMatchPlanChange(current,nextPlan,{currentTeamFit:fit,nextTeamFit:nextFit,
            currentPlanData:tactic,players:roster,roles});
          assert.equal(next.activePlanSnapshot?.id,nextPlan.id);
          assert.deepEqual(next.timeline,prior,"Planbytte skal ikke endre historiske romoppgaver");
          return next;
        };
        // Explicit plan change only in selected representative fixtures. All
        // three parallel executions use the same intervention and PRNG seed.
        const doSwitch=homeAway==="home"&&tactic.id==="wide_fast_433";
        const intervention=doSwitch?switchPlan:null;
        const played=namedFullMatch(session,clock,trialKey,false,intervention);
        const restored=namedFullMatch(session,clock,trialKey,true,intervention);
        assert.deepEqual(JSON.parse(JSON.stringify(played)),JSON.parse(JSON.stringify(restored)));
        spatialMatrix.restorePairs++;
        const baseline=namedFullMatch({...session,causalPeriodSpaceRegisterVersion:undefined,
          causalPeriodSpaceEvaluationVersion:undefined},clock,trialKey,false,intervention);
        assert.ok(baseline.timeline.every(p=>!Object.hasOwn(p,"spaceRegister")&&!Object.hasOwn(p,"spaceEvaluation")));
        assert.deepEqual(stripSpace(played),baseline,"Romrapportering må ikke påvirke kampresultat, xG, trekninger eller hendelser");
        spatialMatrix.baselinePairs++;
        validateSpaceTimeline(played.timeline,spatialCoverage.ordinary);
        if(doSwitch){
          assert.ok(played.timeline.some(p=>p.spaceRegister.planChanged===true&&p.spaceRegister.planId===nextPlan.id));
          spatialMatrix.manualPlanSwitches++;
        }
        add(spatialMatrix.formations,f.id);add(spatialMatrix.clocks,String(clock));
      }
    }
  }
}
assert.equal(spatialMatrix.attempted,spatialMatrix.legalXI+spatialMatrix.missingXI);
assert.equal(spatialMatrix.baselinePairs,spatialMatrix.restorePairs);
assert.ok(spatialMatrix.baselinePairs>0&&spatialMatrix.manualPlanSwitches>0);
assert.ok(spatialMatrix.clocks["1"]>0&&spatialMatrix.clocks["2"]>0);
assert.equal(spatialCoverage.combined.playerReplacements,2);
console.log("LEAGUE_SPACE_FULL_MATCHES "+JSON.stringify({matrix:spatialMatrix,coverage:spatialCoverage}));

// Explicit experimental flag only; never enable the pilot in existing saves.
// No authored cue or generated timings are written to the opponent catalogue.
const leagueReactionPilot={attempted:0,legalXI:0,fullMatches:0,restorePairs:0,
  activeMatches:0,activePeriods:0,openWide:0,coveredCentral:0,changedChoices:0,
  unsupported:0,byOpponent:{},byClock:{},byFormation:{},baselineActivePeriods:0};
const leagueMemoryPilot={fullMatches:0,restorePairs:0,activePeriods:0,adaptedMatches:0,adaptedPeriods:0,
  closedWide:0,unsupported:0,byClock:{},byOpponent:{},byFormation:{}};
const leagueGeometryPilot={fullMatches:0,restorePairs:0,activeMatches:0,activePeriods:0,
  adaptedMatches:0,adaptedPeriods:0,screenedWide:0,openWide:0,byClock:{},byOpponent:{},byFormation:{}};
const leagueSupportPilot={fullMatches:0,restorePairs:0,activePeriods:0,
  memoryPeriods:0,counterMatches:0,counterPeriods:0,selectedWide:0,
  successful:0,failed:0,byClock:{},byOpponent:{},byFormation:{}};
const decisionStats=()=>({fullMatches:0,restorePairs:0,activeMatches:0,activePeriods:0,
  shortCounters:0,shortAnticipated:0,decoyMatches:0,decoys:0,decoySuccess:0,decoyLoss:0,
  recycleMatches:0,dynamicRecycle:0,recycleSuccess:0,recycleLoss:0,ordinaryRetention:0,
  unsupported:0,unsupportedBreakthrough:0,shortAnticipatedWithoutCounter:0,
  byClock:{},byFormation:{},byOpponent:{},centralRoles:{},shieldingProfiles:{},examples:[]});
const leagueDecisionPilot={6:decisionStats(),7:decisionStats(),8:{...decisionStats(),blockedExecutions:0}};
const retainedRestartPilot={fullMatches:0,restorePairs:0,restarts:0,breakthroughs:0,retained:0,turnovers:0,byFormation:{},byClub:{}};
function auditLeagueDecisions(match,stats,version,session,clock,formation,targetId,clubId){
  let active=0,decoys=0,recycles=0;
  const actors=new Map(session.lineupSnapshot.map(p=>[p.playerId,p]));
  for(const p of match.timeline){
    const phase=p.tacticalPhase,m=phase?.evidence?.meetingForward,s=m?.spatialChoice,r=s?.opponentReaction;
    if(!r)continue;
    const origin=r.scenarioOrigin,c=r.ownLeagueCounter,ret=s.dynamicLeagueRecycle;
    assert.equal(origin?.version,version);
    assert.equal(origin.profileId,targetId);
    assert.equal(r.period,p.segment);
    assert.equal(r.carrierId,m.forwardId);
    assert.equal(r.extraRandomDraws,0);
    assert.equal(s.extraRandomDraws,0);
    assert.equal(p.tacticalXg,undefined);
    assert.ok(actors.has(m.forwardId)&&actors.has(m.receiverId));
    assert.ok(r.options.every(o=>actors.has(o.receiverId)));
    active++;stats.activePeriods++;
    const central=r.options.find(o=>o.choice==="central_layoff");
    add(stats.centralRoles,actors.get(central.receiverId).roleId);
    add(stats.shieldingProfiles,actors.get(m.forwardId).sourcedHoldUpSkills?.includes("hold_up_play")?"documented":"not_documented");
    if(origin.shortAnticipated){
      stats.shortAnticipated++;
      assert.equal(origin.timing.reactionSeconds,.25);
      assert.deepEqual(origin.memory.observations.map(x=>x.segment),[p.segment-2,p.segment-1]);
      for(const observation of origin.memory.observations){
        const past=match.timeline[observation.segment].tacticalPhase;
        const previous=past.evidence.meetingForward;
        assert.equal(past.status,"breakthrough");
        assert.equal(past.planId,phase.planId);
        assert.equal(previous.choice,"wide_layoff");
        assert.equal(previous.receiverId,observation.receiverId);
        assert.equal(previous.forwardId,m.forwardId);
        assert.equal(previous.spatialChoice.selectedChoice,"wide_layoff");
        assert.equal(previous.spatialChoice.opponentReaction.ownLeagueCounter.action,"short_wide_support_and_late_check");
        assert.equal(observation.short,true);
      }
      assert.notEqual(c?.action,"short_wide_support_and_late_check","No repeated short counter after anticipation");
      if(!c&&!ret)stats.shortAnticipatedWithoutCounter++;
    }
    if(s.status==="no_supported_option"){
      assert.equal(s.selectedChoice,null);
      assert.ok(s.considered.every(o=>!o.available));
      stats.unsupported++;
      // Legacy fallback still runs; never misreport this as a supported pass.
      if(phase.status==="breakthrough")stats.unsupportedBreakthrough++;
      if(version===8){
        assert.equal(s.executionGate?.status,"blocked");
        assert.equal(phase.probability,0);
        assert.equal(phase.status,"turnover");
        assert.equal(phase.xgDeltaFor,0);
        stats.blockedExecutions++;
      }
    }else{
      assert.equal(s.selectedChoice,m.choice);
      assert.ok(s.considered.some(o=>o.choice===m.choice&&o.receiverId===m.receiverId&&o.available));
    }
    if(c){
      assert.equal(c.extraRandomDraws,0);
      assert.equal(c.scoring,"existing_execution_only");
      assert.ok(c.baselineOptions.every(o=>o.laneState==="covered"||o.receptionSeconds>o.deadlineSeconds));
      if(c.action==="short_wide_support_and_late_check"){
        assert.equal(origin.shortAnticipated,false);
        assert.equal(s.selectedChoice,"wide_layoff");
        stats.shortCounters++;
      }else{
        assert.equal(c.action,"wide_decoy_and_central_release");
        assert.equal(origin.shortAnticipated,true);
        assert.equal(s.selectedChoice,"central_layoff");
        assert.equal(central.receiverId,c.receiverId);
        assert.equal(central.laneState,"open");
        assert.equal(central.formationScreened,false);
        assert.notEqual(c.decoyId,c.receiverId);
        assert.ok(["CM","AM"].includes(actors.get(c.receiverId).position));
        assert.equal(r.options.find(o=>o.choice==="wide_layoff").laneState,"covered");
        assert.ok(["breakthrough","turnover"].includes(phase.status));
        stats.decoys++;decoys++;
        if(phase.status==="breakthrough")stats.decoySuccess++;else stats.decoyLoss++;
      }
    }
    if(ret){
      assert.ok([7,8].includes(version));
      assert.equal(ret.extraRandomDraws,0);
      assert.equal(ret.scoring,"existing_retention_only");
      assert.ok(ret.baseline.every(o=>!o.available));
      assert.equal(s.selectedChoice,"shield_and_recycle");
      assert.equal(ret.receiverId,m.receiverId);
      assert.ok(["DM","CM"].includes(actors.get(ret.receiverId).position));
      assert.ok(actors.get(m.forwardId).sourcedHoldUpSkills?.includes("hold_up_play"));
      assert.ok(["retained","turnover"].includes(phase.status));
      assert.equal(phase.xgDeltaFor,0);
      if(phase.status==="retained"){
        assert.equal(phase.xgDeltaAgainst,0);
        assert.equal(phase.side,null);
        stats.recycleSuccess++;
      }else stats.recycleLoss++;
      stats.dynamicRecycle++;recycles++;
    }else if(m.choice==="shield_and_recycle")stats.ordinaryRetention++;
    if((c?.action==="wide_decoy_and_central_release"||ret)&&stats.examples.length<8)
      stats.examples.push({clubId,targetId,formation,clock,segment:p.segment,action:c?.action??"dynamic_recycle",status:phase.status,
        forwardId:m.forwardId,receiverId:m.receiverId});
  }
  if(active){stats.activeMatches++;add(stats.byClock,String(clock));add(stats.byFormation,formation);add(stats.byOpponent,targetId);}
  if(decoys)stats.decoyMatches++;
  if(recycles)stats.recycleMatches++;
}
const pilotPlan=runtimePlans.find(p=>p.id==="patient_build_up");
assert.ok(pilotPlan);
for(const f of runtimeFormations)for(const club of topClubs){
  const roster=listPlayableClubPoolPlayers({clubId:club.id,players}).map(p=>byId.get(p.id)).filter(Boolean);
  const xi=assign(f,roster,pilotPlan);
  leagueReactionPilot.attempted++;
  if(!xi)continue;
  leagueReactionPilot.legalXI++;
  const fit=calculateTeamFit({lineup:xi,formation:f,tactic:pilotPlan,players:roster,roles});
  assert.equal(fit.completeCount,11);
  const targetId=club.id==="brann"?"rosenborg":"brann",target=clubById.get(targetId);
  for(const homeAway of ["home","away"]){
    const key="league-reaction-pilot:"+club.id+":"+f.id+":"+homeAway;
    const opponent=opponentForFixture({id:targetId,name:target.name,strength:target.strength,
      homeAway,round:2,matchId:key});
    const session=createMatchdaySession({teamFit:fit,formation:f,tactic:pilotPlan,opponent,roles,
      activeClassifications:[],opponentIdentityContext:{formations:legacyFormations,players}});
    assert.equal(session.opponent.tacticalBehaviour.ownOpponentReaction,undefined);
    assert.equal(session.causalLeagueReactionPilotVersion,undefined);
    const pilot={...session,causalLeagueReactionPilotVersion:1};
    for(const clock of [1,2]){
      if(clock===2&&(session.events.length!==3||session.events.some(e=>/scenario|opp_set_piece/.test(e.id))))continue;
      const seed=key+":"+clock;
      const ordinary=namedFullMatch(session,clock,seed,false);
      const played=namedFullMatch(pilot,clock,seed,false);
      const restored=namedFullMatch(pilot,clock,seed,true);
      assert.deepEqual(JSON.parse(JSON.stringify(played)),JSON.parse(JSON.stringify(restored)));
      leagueReactionPilot.fullMatches++;leagueReactionPilot.restorePairs++;
      let active=0;
      for(const p of ordinary.timeline){
        if(p.tacticalPhase?.evidence?.meetingForward?.spatialChoice?.opponentReaction)leagueReactionPilot.baselineActivePeriods++;
      }
      for(const p of played.timeline){
        const phase=p.tacticalPhase,m=phase?.evidence?.meetingForward,spatial=m?.spatialChoice;
        const reaction=spatial?.opponentReaction;
        if(!reaction)continue;
        assert.equal(reaction.scenarioOrigin?.basis,"simulated_league_collective_cover_v1_not_tracking");
        assert.equal(reaction.scenarioOrigin.profileId,targetId);
        assert.equal(reaction.period,p.segment);
        assert.equal(reaction.carrierId,m.forwardId);
        assert.ok(Object.values(xi).some(x=>x.playerId===m.forwardId));
        assert.ok(reaction.options.every(o=>Object.values(xi).some(x=>x.playerId===o.receiverId)));
        assert.equal(reaction.extraRandomDraws,0);
        assert.equal(p.tacticalXg,undefined);
        if(reaction.options.some(o=>o.choice==="wide_layoff"&&o.laneState==="open"))leagueReactionPilot.openWide++;
        if(reaction.options.some(o=>o.choice==="central_layoff"&&o.laneState==="covered"))leagueReactionPilot.coveredCentral++;
        if(spatial.status==="changed")leagueReactionPilot.changedChoices++;
        if(spatial.status==="no_supported_option")leagueReactionPilot.unsupported++;
        active++;
      }
      if(active){leagueReactionPilot.activeMatches++;leagueReactionPilot.activePeriods+=active;
        add(leagueReactionPilot.byOpponent,targetId);add(leagueReactionPilot.byClock,String(clock));add(leagueReactionPilot.byFormation,f.id);}
      const v2={...session,causalLeagueReactionPilotVersion:2};
      const adapted=namedFullMatch(v2,clock,seed,false),adaptedRestored=namedFullMatch(v2,clock,seed,true);
      assert.deepEqual(JSON.parse(JSON.stringify(adapted)),JSON.parse(JSON.stringify(adaptedRestored)));
      leagueMemoryPilot.fullMatches++;leagueMemoryPilot.restorePairs++;
      let responses=0;
      for(const p of adapted.timeline){
        const m=p.tacticalPhase?.evidence?.meetingForward,s=m?.spatialChoice,r=s?.opponentReaction;
        if(!r)continue;
        const o=r.scenarioOrigin;
        assert.equal(o?.version,2);assert.equal(o.profileId,targetId);
        assert.equal(r.period,p.segment);assert.equal(r.extraRandomDraws,0);
        leagueMemoryPilot.activePeriods++;
        const memory=o.memory;
        if(!memory)continue;
        assert.deepEqual(memory.observations.map(x=>x.segment),[p.segment-2,p.segment-1]);
        for(const observation of memory.observations){
          const past=adapted.timeline[observation.segment].tacticalPhase;
          assert.equal(past.status,"breakthrough");
          assert.equal(past.planId,p.tacticalPhase.planId);
          assert.equal(past.evidence.meetingForward.receiverId,observation.receiverId);
          assert.equal(past.evidence.meetingForward.spatialChoice.opponentReaction.scenarioOrigin.wideLane,o.wideLane);
        }
        assert.equal(o.timing.reactionSeconds,1);
        assert.equal(r.options.find(x=>x.choice==="wide_layoff").laneState,"covered");
        assert.notEqual(s.selectedChoice,"wide_layoff");
        if(s.status==="no_supported_option"){assert.equal(s.selectedChoice,null);leagueMemoryPilot.unsupported++;}
        leagueMemoryPilot.closedWide++;responses++;
      }
      if(responses){leagueMemoryPilot.adaptedMatches++;leagueMemoryPilot.adaptedPeriods+=responses;
        add(leagueMemoryPilot.byClock,String(clock));add(leagueMemoryPilot.byOpponent,targetId);add(leagueMemoryPilot.byFormation,f.id);}
      const v3={...session,causalLeagueReactionPilotVersion:3};
      const geometric=namedFullMatch(v3,clock,seed,false),geometricRestored=namedFullMatch(v3,clock,seed,true);
      assert.deepEqual(JSON.parse(JSON.stringify(geometric)),JSON.parse(JSON.stringify(geometricRestored)));
      leagueGeometryPilot.fullMatches++;leagueGeometryPilot.restorePairs++;
      let geometryPeriods=0,geometryResponses=0;
      for(const p of geometric.timeline){
        const m=p.tacticalPhase?.evidence?.meetingForward,s=m?.spatialChoice,r=s?.opponentReaction;
        if(!r)continue;
        assert.equal(r.scenarioOrigin?.version,3);assert.equal(r.scenarioOrigin.profileId,targetId);
        assert.equal(r.scenarioOrigin.geometryBasis,"nominal_lane_targets_and_aggregate_bands_not_tracking");
        assert.equal(r.period,p.segment);assert.equal(r.extraRandomDraws,0);
        const g=r.formationGeometry;
        assert.equal(g?.basis,"simulated_aggregate_screening_bands_not_tracking");
        assert.equal(g.extraRandomDraws,0);
        assert.ok(g.start.lineGap>0&&g.end.lineGap>0);
        assert.ok(g.start.midfieldWidth>0&&g.end.midfieldWidth===g.start.midfieldWidth);
        for(const option of g.options){
          const resolved=r.options.find(x=>x.choice===option.choice&&x.receiverId===option.receiverId);
          assert.ok(resolved);
          if(option.screened)assert.equal(resolved.laneState,"covered","Geometry cannot reopen cover");
        }
        const wide=r.options.find(o=>o.choice==="wide_layoff");
        assert.ok(wide);
        if(wide.laneState==="open")leagueGeometryPilot.openWide++;
        if(wide.formationScreened)leagueGeometryPilot.screenedWide++;
        geometryPeriods++;
        if(r.scenarioOrigin.memory){
          assert.equal(wide.formationScreened,true);
          assert.equal(wide.laneState,"covered");
          assert.notEqual(s.selectedChoice,"wide_layoff");
          geometryResponses++;
        }
      }
      if(geometryPeriods){leagueGeometryPilot.activeMatches++;leagueGeometryPilot.activePeriods+=geometryPeriods;
        add(leagueGeometryPilot.byClock,String(clock));add(leagueGeometryPilot.byOpponent,targetId);add(leagueGeometryPilot.byFormation,f.id);}
      if(geometryResponses){leagueGeometryPilot.adaptedMatches++;leagueGeometryPilot.adaptedPeriods+=geometryResponses;}
      // V4 must be exercised in complete matches using the same fixture and
      // seed, with a real save/restore pair. Count only actual motor choices.
      const v4={...session,causalLeagueReactionPilotVersion:4};
      const supported=namedFullMatch(v4,clock,seed,false),supportedRestored=namedFullMatch(v4,clock,seed,true);
      assert.deepEqual(JSON.parse(JSON.stringify(supported)),JSON.parse(JSON.stringify(supportedRestored)));
      leagueSupportPilot.fullMatches++;leagueSupportPilot.restorePairs++;
      let counters=0;
      for(const p of supported.timeline){
        const phase=p.tacticalPhase,m=phase?.evidence?.meetingForward,s=m?.spatialChoice,r=s?.opponentReaction;
        if(!r)continue;
        const origin=r.scenarioOrigin;
        assert.equal(origin?.version,4);
        assert.equal(origin.profileId,targetId);
        assert.equal(r.period,p.segment);
        assert.equal(r.extraRandomDraws,0);
        assert.equal(p.tacticalXg,undefined);
        leagueSupportPilot.activePeriods++;
        if(origin.memory)leagueSupportPilot.memoryPeriods++;
        const c=r.ownLeagueCounter;
        if(!c)continue;
        assert.ok(origin.memory,"Counter requires prior qualified exits");
        assert.deepEqual(origin.memory.observations.map(x=>x.segment),[p.segment-2,p.segment-1]);
        assert.equal(c.action,"short_wide_support_and_late_check");
        assert.equal(c.extraRandomDraws,0);
        assert.equal(c.scoring,"existing_execution_only");
        assert.ok(c.baselineOptions.every(o=>o.laneState==="covered"||o.receptionSeconds>o.deadlineSeconds));
        const wide=r.options.find(o=>o.choice==="wide_layoff");
        assert.equal(wide.receiverId,c.receiverId);
        assert.equal(wide.laneState,"open");
        assert.equal(wide.formationScreened,false);
        assert.ok(wide.receptionSeconds<=wide.deadlineSeconds);
        assert.equal(s.selectedChoice,"wide_layoff");
        assert.equal(m.receiverId,c.receiverId);
        assert.ok(Object.values(xi).some(x=>x.playerId===c.receiverId));
        assert.ok(["breakthrough","turnover"].includes(phase.status));
        if(phase.status==="breakthrough")leagueSupportPilot.successful++;
        else leagueSupportPilot.failed++;
        leagueSupportPilot.selectedWide++;counters++;
      }
      if(counters){leagueSupportPilot.counterMatches++;leagueSupportPilot.counterPeriods+=counters;
        add(leagueSupportPilot.byClock,String(clock));add(leagueSupportPilot.byOpponent,targetId);
        add(leagueSupportPilot.byFormation,f.id);}
      // Both versions get the identical catalogue XI, fixture, clock and seed.
      // Every result, including an unsupported legacy fallback, is counted.
      for(const version of [6,7,8]){
        const trial={...session,causalLeagueReactionPilotVersion:version};
        const match=namedFullMatch(trial,clock,seed,false);
        const restored=namedFullMatch(trial,clock,seed,true);
        assert.deepEqual(JSON.parse(JSON.stringify(match)),JSON.parse(JSON.stringify(restored)));
        const stats=leagueDecisionPilot[version];
        stats.fullMatches++;stats.restorePairs++;
        auditLeagueDecisions(match,stats,version,session,clock,f.id,targetId,club.id);
        if(version===8&&clock===2){
          const restartTrial={...trial,causalLeagueRetainedRestartVersion:1};
          const restarted=namedFullMatch(restartTrial,clock,seed,false);
          const restoredRestart=namedFullMatch(restartTrial,clock,seed,true);
          assert.deepEqual(JSON.parse(JSON.stringify(restarted)),JSON.parse(JSON.stringify(restoredRestart)));
          retainedRestartPilot.fullMatches++;retainedRestartPilot.restorePairs++;
          for(const p of restarted.timeline){
            const phase=p.tacticalPhase,e=phase?.evidence?.meetingForward?.retainedRestart;
            if(!e)continue;
            const prior=restarted.timeline[p.segment-1];
            assert.equal(e.fromSegment,p.segment-1);assert.equal(e.toSegment,p.segment);
            assert.equal(prior.endsManagerBlock,false);assert.equal(prior.chances,0);
            assert.equal(prior.tacticalPhase.status,"retained");
            assert.equal(prior.tacticalPhase.evidence.meetingForward.receiverId,e.returnReceiverId);
            assert.equal(phase.evidence.support[0].playerId,e.returnReceiverId);
            assert.equal(e.continuousPossessionKnown,false);
            assert.equal(e.extraRandomDraws,0);
            assert.equal(new Set(e.participantIds).size,e.participantIds.length);
            assert.equal(phase.evidence.meetingForward.spatialChoice?.executionGate?phase.xgDeltaFor:0,0);
            retainedRestartPilot.restarts++;
            if(phase.status==="breakthrough")retainedRestartPilot.breakthroughs++;
            else if(phase.status==="retained")retainedRestartPilot.retained++;
            else {assert.equal(phase.status,"turnover");retainedRestartPilot.turnovers++;}
            add(retainedRestartPilot.byFormation,f.id);add(retainedRestartPilot.byClub,club.id);
          }
        }
      }

    }
  }
}
assert.equal(leagueReactionPilot.baselineActivePeriods,0);
assert.equal(leagueReactionPilot.fullMatches,leagueReactionPilot.restorePairs);
assert.ok(leagueReactionPilot.activeMatches>0&&leagueReactionPilot.activePeriods>0,"Pilot must actually reach league periods");
assert.ok(leagueReactionPilot.byClock["1"]>0&&leagueReactionPilot.byClock["2"]>0);
console.log("LEAGUE_REACTION_PILOT "+JSON.stringify(leagueReactionPilot));

assert.equal(leagueMemoryPilot.fullMatches,leagueReactionPilot.fullMatches);
assert.equal(leagueMemoryPilot.fullMatches,leagueMemoryPilot.restorePairs);
assert.ok(leagueMemoryPilot.adaptedMatches>0&&leagueMemoryPilot.adaptedPeriods>0,"V2 must learn from actual league periods");
assert.equal(leagueMemoryPilot.closedWide,leagueMemoryPilot.adaptedPeriods);
console.log("LEAGUE_REACTION_MEMORY_PILOT "+JSON.stringify(leagueMemoryPilot));

assert.equal(leagueGeometryPilot.fullMatches,leagueReactionPilot.fullMatches);
assert.equal(leagueGeometryPilot.fullMatches,leagueGeometryPilot.restorePairs);
assert.ok(leagueGeometryPilot.activePeriods>0&&leagueGeometryPilot.openWide>0&&leagueGeometryPilot.screenedWide>0);
assert.ok(leagueGeometryPilot.adaptedMatches>0&&leagueGeometryPilot.adaptedPeriods>0);
assert.ok(leagueGeometryPilot.byClock["1"]>0&&leagueGeometryPilot.byClock["2"]>0);
console.log("LEAGUE_REACTION_GEOMETRY_PILOT "+JSON.stringify(leagueGeometryPilot));

assert.equal(leagueSupportPilot.fullMatches,leagueReactionPilot.fullMatches);
assert.equal(leagueSupportPilot.fullMatches,leagueSupportPilot.restorePairs);
assert.ok(leagueSupportPilot.activePeriods>0&&leagueSupportPilot.memoryPeriods>0);
assert.ok(leagueSupportPilot.counterMatches>0&&leagueSupportPilot.counterPeriods>0,
  "V4 must create an actual supported choice in a full league match");
assert.equal(leagueSupportPilot.counterPeriods,leagueSupportPilot.selectedWide);
assert.equal(leagueSupportPilot.counterPeriods,leagueSupportPilot.successful+leagueSupportPilot.failed);
console.log("LEAGUE_REACTION_SUPPORT_PILOT "+JSON.stringify(leagueSupportPilot));

for(const version of [6,7,8]){
  const stats=leagueDecisionPilot[version];
  assert.equal(stats.fullMatches,leagueReactionPilot.fullMatches);
  assert.equal(stats.fullMatches,stats.restorePairs);
  assert.ok(stats.activePeriods>0&&stats.shortCounters>0&&stats.shortAnticipated>0,
    "Both second-order pilots must actually reach anticipation in full matches");
  assert.ok(stats.byClock["1"]>0&&stats.byClock["2"]>0);
  assert.equal(stats.decoys,stats.decoySuccess+stats.decoyLoss);
  assert.equal(stats.dynamicRecycle,stats.recycleSuccess+stats.recycleLoss);
  assert.ok(stats.unsupportedBreakthrough<=stats.unsupported);
  if(version===6)assert.equal(stats.dynamicRecycle,0);
  if(version===8){assert.equal(stats.unsupportedBreakthrough,0);assert.equal(stats.blockedExecutions,stats.unsupported);}
  // Report real coverage gaps instead of inventing a shielding attribute.
  // Production activation requires positive coverage of both new actions.
  console.log("LEAGUE_REACTION_DECISION_PILOT_V"+version+" "+JSON.stringify(stats));
}
console.log("LEAGUE_REACTION_DECISION_RELEASE_GATE "+JSON.stringify({
  decoyCovered:leagueDecisionPilot[6].decoys>0&&leagueDecisionPilot[7].decoys>0,
  dynamicRecycleCovered:leagueDecisionPilot[7].dynamicRecycle>0,
  unsupportedBreakthroughs:leagueDecisionPilot[7].unsupportedBreakthrough,
  strictUnsupportedBreakthroughs:leagueDecisionPilot[8].unsupportedBreakthrough,
  strictBlockedExecutions:leagueDecisionPilot[8].blockedExecutions,
  productionActivation:false
}));

assert.ok(retainedRestartPilot.fullMatches>0);
assert.equal(retainedRestartPilot.fullMatches,retainedRestartPilot.restorePairs);
assert.equal(retainedRestartPilot.restarts,retainedRestartPilot.breakthroughs+retainedRestartPilot.retained+retainedRestartPilot.turnovers);
console.log("LEAGUE_RETAINED_RESTART_PILOT "+JSON.stringify(retainedRestartPilot));
// Positive real-match reach remains a release gate, not an invented player skill.

// Real catalogue XIs with another legal midfield role, no altered attributes.
// The default matrix chose box_to_box for all central receivers, which made
// the V6 decoy available in every anticipated short-support situation.
{
const coverage={lineups:0,documentedLineups:0,fullMatches:0,restorePairs:0,
  dynamicRetentions:0,dynamicAttempts:0,returnLosses:0,blocked:0,retainedWithoutChance:0,
  restarts:0,restartBreakthroughs:0,restartRetentions:0,restartTurnovers:0,
  activeClubs:[],restartClubs:[],centralRoles:{},examples:[]};
const form=runtimeFormations.find(f=>f.id==="modern_433");
assert.ok(form);
assert.ok(roles.some(r=>r.id==="holding_midfielder"&&r.validPositions.includes("CM")));
for(const club of topClubs){
  const roster=listPlayableClubPoolPlayers({clubId:club.id,players}).map(p=>byId.get(p.id)).filter(Boolean);
  const xi=assign(form,roster,pilotPlan);
  if(!xi)continue;
  const holdingXI=Object.fromEntries(Object.entries(xi).map(([slotId,p])=>[slotId,{
    ...p,roleId:form.slots.find(s=>s.slotId===slotId)?.position==="CM"?"holding_midfielder":p.roleId
  }]));
  const fit=calculateTeamFit({lineup:holdingXI,formation:form,tactic:pilotPlan,players:roster,roles});
  assert.equal(fit.completeCount,11);
  coverage.lineups++;
  const targetId=club.id==="brann"?"rosenborg":"brann",target=clubById.get(targetId);
  for(const homeAway of ["home","away"]){
    const key="league-holding-restart:"+club.id+":"+homeAway;
    const opponent=opponentForFixture({id:targetId,name:target.name,strength:target.strength,homeAway,round:2,matchId:key});
    const session=createMatchdaySession({teamFit:fit,formation:form,tactic:pilotPlan,opponent,roles,
      activeClassifications:[],opponentIdentityContext:{formations:legacyFormations,players}});
    assert.equal(session.lineupSnapshot.length,11);
    assert.ok(session.lineupSnapshot.filter(p=>p.position==="CM").every(p=>p.roleId==="holding_midfielder"));
    const documented=session.lineupSnapshot.some(p=>p.position==="ST"&&p.roleId==="linking_striker"&&p.sourcedHoldUpSkills?.includes("hold_up_play"));
    if(homeAway==="home"&&documented)coverage.documentedLineups++;
    if(session.events.length!==3||session.events.some(e=>/scenario|opp_set_piece/.test(e.id)))continue;
    // Fixed seeds, including squads without shielding evidence as controls.
    for(let i=0;i<4;i++){
      const seed=key+":"+i,trial={...session,causalLeagueReactionPilotVersion:8,causalLeagueRetainedRestartVersion:1};
      const played=namedFullMatch(trial,2,seed,false),restored=namedFullMatch(trial,2,seed,true);
      assert.deepEqual(JSON.parse(JSON.stringify(played)),JSON.parse(JSON.stringify(restored)));
      coverage.fullMatches++;coverage.restorePairs++;
      for(const p of played.timeline){
        const phase=p.tacticalPhase,m=phase?.evidence?.meetingForward,s=m?.spatialChoice,r=s?.opponentReaction;
        if(!r)continue;
        const c=r.options.find(o=>o.choice==="central_layoff"),receiver=session.lineupSnapshot.find(p=>p.playerId===c.receiverId);
        assert.ok(receiver);add(coverage.centralRoles,receiver.roleId);
        assert.notEqual(r.ownLeagueCounter?.action,"wide_decoy_and_central_release");
        if(s.executionGate){assert.equal(phase.status,"turnover");assert.equal(phase.xgDeltaFor,0);coverage.blocked++;}
        if(s.dynamicLeagueRecycle){
          assert.ok(documented);assert.equal(s.selectedChoice,"shield_and_recycle");
          assert.equal(m.receiverId,s.dynamicLeagueRecycle.receiverId);assert.equal(phase.xgDeltaFor,0);
          coverage.dynamicAttempts++;
          if(!coverage.activeClubs.includes(club.id))coverage.activeClubs.push(club.id);
          if(phase.status==="retained"){
            assert.equal(phase.xgDeltaAgainst,0);coverage.dynamicRetentions++;
            if(p.chances===0&&p.endsManagerBlock===false)coverage.retainedWithoutChance++;
          }else {assert.equal(phase.status,"turnover");coverage.returnLosses++;}
        }
        if(m.retainedRestart){
          const e=m.retainedRestart,prior=played.timeline[p.segment-1];
          assert.equal(prior.tacticalPhase.status,"retained");
          assert.equal(prior.chances,0);assert.equal(prior.endsManagerBlock,false);
          assert.equal(e.returnReceiverId,prior.tacticalPhase.evidence.meetingForward.receiverId);
          assert.equal(phase.evidence.support[0].playerId,e.returnReceiverId);
          assert.equal(e.extraRandomDraws,0);assert.equal(e.continuousPossessionKnown,false);
          coverage.restarts++;
          if(!coverage.restartClubs.includes(club.id))coverage.restartClubs.push(club.id);
          if(phase.status==="breakthrough")coverage.restartBreakthroughs++;
          else if(phase.status==="retained")coverage.restartRetentions++;
          else {assert.equal(phase.status,"turnover");coverage.restartTurnovers++;}
          if(coverage.examples.length<6)coverage.examples.push({club:club.id,targetId,seed,segment:p.segment,receiverId:e.returnReceiverId,status:phase.status});
        }
      }
    }
  }
}
console.log("LEAGUE_HOLDING_RESTART_COVERAGE "+JSON.stringify(coverage));
assert.ok(coverage.fullMatches>0&&coverage.documentedLineups>0);
assert.equal(coverage.fullMatches,coverage.restorePairs);
assert.equal(coverage.dynamicAttempts,coverage.dynamicRetentions+coverage.returnLosses);
assert.equal(coverage.restarts,coverage.restartBreakthroughs+coverage.restartRetentions+coverage.restartTurnovers);
assert.ok(coverage.dynamicRetentions>0,"V7 needs a completed return in a catalogue XI full match");
assert.ok(coverage.restarts>0,"V9 needs a next-period restart in a catalogue XI full match");
}

// V10–V12 full-match coverage, independent of prior V7/V9 release gate.
{
const form=runtimeFormations.find(f=>f.id==="modern_433");
const stats={fullMatches:0,restorePairs:0,chains:0,firstFailures:0,secondFailures:0,completed:0,
  firstScreened:0,firstOpen:0,unknownFeed:0,alternateFeeds:0,alternateBreakthroughs:0,
  alternateRetentions:0,alternateLosses:0,clubs:[],examples:[]};
for(const club of topClubs){
  const roster=listPlayableClubPoolPlayers({clubId:club.id,players}).map(p=>byId.get(p.id)).filter(Boolean);
  const xi=assign(form,roster,pilotPlan);
  if(!xi)continue;
  const fit=calculateTeamFit({lineup:xi,formation:form,tactic:pilotPlan,players:roster,roles});
  assert.equal(fit.completeCount,11);
  const targetId=club.id==="brann"?"rosenborg":"brann",target=clubById.get(targetId);
  for(const homeAway of ["home","away"]){
    const key="league-feed-v12:"+club.id+":"+homeAway;
    const opponent=opponentForFixture({id:targetId,name:target.name,strength:target.strength,homeAway,round:2,matchId:key});
    const initial=createMatchdaySession({teamFit:fit,formation:form,tactic:pilotPlan,opponent,roles,
      activeClassifications:[],opponentIdentityContext:{formations:legacyFormations,players}});
    if(initial.events.length!==3||initial.events.some(e=>/scenario|opp_set_piece/.test(e.id)))continue;
    const trial={...initial,causalLeagueReactionPilotVersion:8,causalLeagueRetainedRestartVersion:1,
      causalLeaguePassSequenceVersion:1,causalLeagueFirstFeedGeometryVersion:1,causalLeagueAlternateFeedVersion:1};
    for(let i=0;i<2;i++){
      const seed=key+":"+i,game=namedFullMatch(trial,2,seed,false),restored=namedFullMatch(trial,2,seed,true);
      assert.deepEqual(JSON.parse(JSON.stringify(game)),JSON.parse(JSON.stringify(restored)));
      stats.fullMatches++;stats.restorePairs++;
      for(const p of game.timeline){
        const phase=p.tacticalPhase,m=phase?.evidence?.meetingForward,s=m?.passSequence;
        if(!s)continue;
        stats.chains++;
        assert.equal(s.legs[0].toId,s.legs[1].fromId);
        assert.equal(s.legs[1].toId,m.receiverId);
        assert.equal(s.extraRandomDraws,0);
        if(s.failedLeg===1){stats.firstFailures++;assert.equal(s.legs[1].result,"not_attempted");}
        else if(s.failedLeg===2){stats.secondFailures++;assert.equal(s.legs[0].result,"completed");}
        else {assert.equal(s.failedLeg,null);stats.completed++;assert.ok(s.legs.every(l=>l.result==="completed"));}
        if(s.failedLeg!==null){assert.equal(phase.status,"turnover");assert.equal(phase.xgDeltaFor,0);}
        if(s.firstFeedGeometry?.screened){stats.firstScreened++;assert.equal(s.failedLeg,1);assert.equal(phase.probability,0);}
        else if(s.firstFeedGeometry)stats.firstOpen++;else stats.unknownFeed++;
        if(s.alternateFeed){
          const e=s.alternateFeed;stats.alternateFeeds++;
          assert.equal(e.previousGeometry.screened,true);assert.equal(e.selectedGeometry.screened,false);
          assert.equal(e.selectedPasserId,s.legs[0].fromId);assert.equal(e.additionalPasses,0);
          assert.ok(phase.evidence.support.some(a=>a.playerId===e.selectedPasserId));
          assert.ok(!phase.evidence.support.some(a=>a.playerId===e.previousPasserId));
          assert.equal(m.retainedRestart,undefined);
          if(!stats.clubs.includes(club.id))stats.clubs.push(club.id);
          if(phase.status==="breakthrough")stats.alternateBreakthroughs++;
          else if(phase.status==="retained")stats.alternateRetentions++;else stats.alternateLosses++;
          if(stats.examples.length<8)stats.examples.push({club:club.id,segment:p.segment,from:e.previousPasserId,to:e.selectedPasserId,status:phase.status});
        }
      }
    }
  }
}
console.log("LEAGUE_ALTERNATE_FEED_COVERAGE "+JSON.stringify(stats));
assert.ok(stats.fullMatches>0&&stats.chains>0&&stats.alternateFeeds>0,"V12 must select a real alternative in a full league match");
assert.equal(stats.fullMatches,stats.restorePairs);
assert.equal(stats.chains,stats.firstFailures+stats.secondFailures+stats.completed);
assert.equal(stats.chains,stats.firstScreened+stats.firstOpen+stats.unknownFeed);
assert.equal(stats.alternateFeeds,stats.alternateBreakthroughs+stats.alternateRetentions+stats.alternateLosses);
}

 // V13–V15 positive coverage is reported independently from V12. No
 // claim of production readiness on zero activation; do not synthesize history.
{
const form=runtimeFormations.find(f=>f.id==="modern_433");
const coverage={fullMatches:0,restorePairs:0,chains:0,movements:0,reactionQualified:0,counters:0,counterCompleted:0,roleVariants:{},localPilotEpisodes:0,localPilotActions:0,localPilotPasses:0,localPilotPairs:0,localPilotClubs:[],localReceived:0,localControlledInterceptions:0,localLooseBalls:0,localRecovered:0,localContested:0,localOwnPasses:0,localOpponentPasses:0,localStops:{},localV21Pairs:0,localV22Episodes:0};
for(const club of topClubs){
  const roster=listPlayableClubPoolPlayers({clubId:club.id,players}).map(p=>byId.get(p.id)).filter(Boolean);
  const xi=assign(form,roster,pilotPlan);if(!xi)continue;
  // Recompute role fit from catalogue attributes; never override scores.
  const variants=[["default",xi],...["cm1","cm3"].map(side=>[side,Object.fromEntries(Object.entries(xi).map(([slot,p])=>[slot,{
    ...p,roleId:form.slots.find(s=>s.slotId===slot)?.position==="CM"?(slot===side?"box_to_box":"holding_midfielder"):p.roleId}]))])];
  for(const [variant,selectedXI] of variants){
  const fit=calculateTeamFit({lineup:selectedXI,formation:form,tactic:pilotPlan,players:roster,roles});
  if(fit.completeCount!==11)continue;
  const targetId=club.id==="brann"?"rosenborg":"brann",target=clubById.get(targetId);
  for(const homeAway of ["home","away"]){
    const key="league-link-v15:"+club.id+":"+homeAway+":"+variant;
    const opponent=opponentForFixture({id:targetId,name:target.name,strength:target.strength,homeAway,round:2,matchId:key});
    const initial=createMatchdaySession({teamFit:fit,formation:form,tactic:pilotPlan,opponent,roles,
      activeClassifications:[],opponentIdentityContext:{formations:legacyFormations,players}});
    if(initial.events.length!==3||initial.events.some(e=>/scenario|opp_set_piece/.test(e.id)))continue;
    const trial={...initial,causalLeagueReactionPilotVersion:8,causalLeaguePassSequenceVersion:1,
      causalLeagueFirstFeedGeometryVersion:1,causalLeagueAlternateFeedVersion:1,causalLeagueLinkMovementVersion:1,
      causalLeagueLinkReactionVersion:1,causalLeagueLinkCounterVersion:1,causalLeagueLocalPilotVersion:1,causalLeagueLocalLooseBallVersion:1};
    for(let i=0;i<4;i++){
      const seed=key+":"+i,game=namedFullMatch(trial,2,seed,false),restored=namedFullMatch(trial,2,seed,true);
      assert.deepEqual(JSON.parse(JSON.stringify(game)),JSON.parse(JSON.stringify(restored)));
      coverage.fullMatches++;coverage.restorePairs++;
      coverage.roleVariants[variant]=(coverage.roleVariants[variant]||0)+1;
      if(i===0&&variant==="default"){
        const legacy=namedFullMatch({...trial,causalLeagueLocalPilotVersion:undefined},2,seed,false);
        const prior=namedFullMatch({...trial,causalLeagueLocalLooseBallVersion:undefined},2,seed,false);
        const strip=(g)=>({...g,timeline:g.timeline.map(p=>{
          const phase=p.tacticalPhase;if(!phase?.evidence?.leagueLocalPilot)return p;
          const {leagueLocalPilot,...evidence}=phase.evidence;
          return {...p,tacticalPhase:{...phase,evidence}};
        })});
        assert.deepEqual(JSON.parse(JSON.stringify(strip(game))),JSON.parse(JSON.stringify(legacy)),"shadow pilot must not change actual result, shots or xG");
        assert.deepEqual(JSON.parse(JSON.stringify(strip(prior))),JSON.parse(JSON.stringify(legacy)),"V21 must preserve the same actual match");
        coverage.localPilotPairs++;coverage.localV21Pairs++;
      }
      for(const p of game.timeline){
        const phase=p.tacticalPhase,s=phase?.evidence?.meetingForward?.passSequence;
        const local=phase?.evidence?.leagueLocalPilot;
        if(local){
          coverage.localPilotEpisodes++;coverage.localPilotActions+=local.actions.length;
          coverage.localPilotPasses+=local.actions.filter(a=>a.kind==="pass").length;
          assert.equal(local.authoritative,false);assert.equal(local.randomDraws,0);
          assert.equal(local.nextBucketControl,"unknown");assert.equal(local.finish,null);
          assert.equal(local.policyVersion,22);coverage.localV22Episodes++;
          coverage.localStops[local.stop]=(coverage.localStops[local.stop]||0)+1;
          assert.equal(local.startPositions.length,22);assert.equal(new Set(local.startPositions.map(x=>x.id)).size,22);
          assert.equal(local.initial.playerId,s.fromId);
          for(let j=0;j<local.actions.length;j++){
            const a=local.actions[j];
            if(j===0)assert.deepEqual(a.before,local.initial);
            else assert.deepEqual(a.before,local.actions[j-1].after);
            assert.ok(a.after.seconds>=a.before.seconds&&a.after.seconds<=8);
            if(a.kind==="pass"){
              assert.ok(["for","against"].includes(a.before.control));
              if(a.before.control==="for")coverage.localOwnPasses++;else coverage.localOpponentPasses++;
              if(a.result==="received"){coverage.localReceived++;assert.equal(a.after.control,a.before.control);}
              if(a.result==="intercepted_controlled"){coverage.localControlledInterceptions++;assert.notEqual(a.after.control,a.before.control);}
            }else if(a.kind==="loose_ball"){
              coverage.localLooseBalls++;assert.equal(a.before.control,"loose");
              if(a.result==="controlled_recovery"){coverage.localRecovered++;assert.ok(["for","against"].includes(a.after.control));}
              if(a.result==="contested_recovery"){coverage.localContested++;assert.equal(a.after.control,"loose");assert.equal(a.after.playerId,null);}
            }else assert.fail("Unexpected scoring/other action in pass-only shadow pilot");
          }
          if(local.actions.length)assert.deepEqual(local.terminal,local.actions.at(-1).after);
          else assert.deepEqual(local.terminal,local.initial);
          if(!coverage.localPilotClubs.includes(club.id))coverage.localPilotClubs.push(club.id);
        }
        if(!s)continue;
        coverage.chains++;
        if(s.linkMovement){coverage.movements++;assert.equal(s.firstFeedGeometry.screened,false);}
        if(s.firstFeedGeometry?.linkMovementReaction||s.firstFeedGeometry?.counterReaction||
           s.alternateFeed?.previousGeometry?.linkMovementReaction)coverage.reactionQualified++;
        if(s.linkCounter){coverage.counters++;assert.equal(s.firstFeedGeometry.screened,false);
          assert.equal(s.legs[1].toId,s.linkCounter.receiverId);assert.equal(s.extraRandomDraws,0);
          if(s.failedLeg===null)coverage.counterCompleted++;else assert.equal(phase.xgDeltaFor,0);}
      }
    }
  }
}
}
assert.ok(coverage.fullMatches>0&&coverage.chains>0);
assert.equal(coverage.fullMatches,coverage.restorePairs);
console.log("LEAGUE_LINK_V13_V15_COVERAGE "+JSON.stringify(coverage));
if(!coverage.localPilotEpisodes||!coverage.localPilotPasses)console.log("LEAGUE_LOCAL_V21_RELEASE_GATE_OPEN: no generated pass activation");
assert.ok(coverage.localPilotPairs>0);
assert.equal(coverage.localPilotPairs,coverage.localV21Pairs);
assert.equal(coverage.localPilotPasses,coverage.localOwnPasses+coverage.localOpponentPasses);
assert.equal(coverage.localPilotEpisodes,coverage.localV22Episodes);
assert.ok(coverage.localPilotEpisodes>0&&coverage.localPilotPasses>0,"generated local pass pilot must activate with the catalogue XI");
if(!coverage.localOpponentPasses||!coverage.localRecovered)console.log("LEAGUE_LOCAL_V22_RELEASE_GATE_OPEN: opponent pass or loose-ball recovery not yet established");
if(!coverage.movements||!coverage.reactionQualified||!coverage.counterCompleted)
  console.log("LEAGUE_LINK_V13_V15_RELEASE_GATE_OPEN: positive catalogue activation not established for all three mechanisms");
}
