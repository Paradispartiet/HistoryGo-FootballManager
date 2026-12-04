import { createLineupSnapshot } from "../src/football-player-stats.js";
import { buildPhaseSelection,activePhaseSelection } from "../src/ui/manager-phase-responsibility-editor.js";
import { resolveActivePhaseResponsibilities } from "../src/football-matchday-phase-responsibilities.js";
import { resolveOwnPressAgainstOpponent } from "../src/football-matchday-own-press-v6.js";
import { highPressPhaseRoll } from "../src/football-matchday-high-press-v6.js";
// Controlled phase trials with actual catalogue players from legal club pools.
// These are constructed XIs, not historical match lineups or empirical frequencies.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calculateTeamFit } from "../dist/index.js";
import { normalizeAttributeCatalogue, derivePlayerAttributeIndex } from "../src/football-player-attributes.js";
import { resolveClubSquadAccess, listPlayableClubPoolPlayers } from "../src/football-club-squad.js";
import { createMatchdaySession, advanceMatchClock } from "../src/football-matchday-engine.js";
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
  DM:"balancing_six",CM:"box_to_box",LW:"wide_dribbler",RW:"wide_dribbler",ST:"linking_striker"};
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

const fullMatchPairs=[];
const sensitivity={tested:0,probabilityChanged:0,lower:0,higher:0,directOutcomeChanged:0,clockOutcomeChanged:0,clockXgChanged:0,examples:[]};
const roundXg=x=>Math.round(x*100)/100;
function comparePhaseSensitivity(session,phase,club,opponent){
  const baseline={...session,phaseResponsibilityPlan:null};
  const run=(s,roll,protection=.99)=>resolveOwnPressAgainstOpponent(s,{pressureRoll:()=>roll,protectionRoll:()=>protection});
  const automatic=run(baseline,0);
  sensitivity.tested++;
  if(!automatic||!Number.isFinite(automatic.probability)||!Number.isFinite(phase.probability))return;
  const low=Math.min(automatic.probability,phase.probability),high=Math.max(automatic.probability,phase.probability);
  if(high===low)return;
  sensitivity.probabilityChanged++;
  sensitivity[phase.probability<automatic.probability?"lower":"higher"]++;
  // Target the reported probability gap, not the match score. This is a
  // deliberately selected sensitivity case, never a representative frequency.
  if(high-low<=.002)return;
  const midpoint=(high+low)/2;
  const directA=run(baseline,midpoint),directB=run(session,midpoint);
  if(directA?.status!==directB?.status)sensitivity.directOutcomeChanged++;
  if(sensitivity.examples.length>=6)return;
  for(let i=0;i<12000;i++){
    const id="phase-pair-"+club+"-"+opponent+"-"+i;
    const a={...baseline,id},b={...session,id};
    const roll=highPressPhaseRoll(a,"0:own-pressure");
    if(roll<=low+.001||roll>=high-.001)continue;
    const protection=highPressPhaseRoll(a,"0:press-protection");
    const da=run(a,roll,protection),db=run(b,roll,protection);
    if(!da||!db||da.status===db.status)continue;
    const before=Math.random;
    let pa,pb;
    try{
      Math.random=()=>.99;
      pa=advanceMatchClock(a).timeline[0];
      pb=advanceMatchClock(b).timeline[0];
    }finally{Math.random=before;}
    if(pa.tacticalPhase?.status!==da.status||pb.tacticalPhase?.status!==db.status||
      !pb.tacticalPhase?.evidence?.phaseResponsibility)continue;
    sensitivity.clockOutcomeChanged++;
    if(pa.expectedGoals.for===pb.expectedGoals.for&&pa.expectedGoals.against===pb.expectedGoals.against)break;
    sensitivity.clockXgChanged++;
    assert.equal(pb.tacticalXg,undefined);
    const automaticMatch=playPairedPhaseMatch(a),authoredMatch=playPairedPhaseMatch(b);
    sensitivity.examples.push({club,opponent,id,roll,
      automaticProbability:automatic.probability,authoredProbability:phase.probability,
      automaticStatus:da.status,authoredStatus:db.status,
      automaticPeriodXg:pa.expectedGoals,authoredPeriodXg:pb.expectedGoals,
      automaticMatch:{score:automaticMatch.score,xg:{for:roundXg(automaticMatch.xg.for),against:roundXg(automaticMatch.xg.against)}},
      authoredMatch:{score:authoredMatch.score,xg:{for:roundXg(authoredMatch.xg.for),against:roundXg(authoredMatch.xg.against)}}});
    break;
  }
}
function playPairedPhaseMatch(session){
  let current=JSON.parse(JSON.stringify(session));
  const total=current.events.length+1;
  const original=Math.random;
  try{
    for(let segment=0;segment<total;segment++){
      // Reset the external stream per segment for both arms. Tactical draws
      // already use the same session ID and segment in the match engine.
      let seed=(0x12345678+segment)>>>0;
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      current=advanceMatchClock(current);
    }
  }finally{Math.random=original;}
  assert.equal(current.timeline.length,total);
  assert.equal(advanceMatchClock(current),current);
  assert.equal(current.minuteLog.length,current.timeline.reduce((sum,p)=>sum+p.chances,0));
  const goals=side=>current.minuteLog.filter(e=>e.type==="goal"&&e.side===side).length;
  assert.equal(current.score.for,goals("for"));
  assert.equal(current.score.against,goals("against"));
  const xg={for:0,against:0};
  let activations=0;
  for(const period of current.timeline){
    for(const side of ["for","against"]){
      assert.ok(Number.isFinite(period.expectedGoals[side])&&period.expectedGoals[side]>=0);
      xg[side]+=period.expectedGoals[side];
    }
    if(period.tacticalPhase?.evidence?.phaseResponsibility){
      activations++;
      assert.equal(period.tacticalXg,undefined);
    }
  }
  return {score:current.score,xg,activations};
}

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
      comparePhaseSensitivity(session,phase,club.id,opp.id);
      if(fullMatchPairs.length<6){
        const baseline={...session,phaseResponsibilityPlan:null};
        assert.deepEqual(baseline.lineupSnapshot,session.lineupSnapshot);
        const automatic=playPairedPhaseMatch(baseline);
        const authored=playPairedPhaseMatch(session);
        assert.equal(automatic.activations,0);
        assert.ok(authored.activations>0);
        fullMatchPairs.push({club:club.id,opponent:opp.id,automatic,authored});
      }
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

assert.ok(fullMatchPairs.length>0,"at least one full paired match");
console.log("LEAGUE_PHASE_FULL_MATCH_PAIRS "+JSON.stringify(fullMatchPairs));

console.log("LEAGUE_PHASE_SENSITIVITY "+JSON.stringify(sensitivity));
assert.ok(sensitivity.probabilityChanged>0,"real-player assignment must change at least one press probability");
assert.ok(sensitivity.directOutcomeChanged>0,"same draw can change a real-player press outcome");
assert.ok(sensitivity.clockXgChanged>0,"same match ID can change a real-player period outcome and xG");
