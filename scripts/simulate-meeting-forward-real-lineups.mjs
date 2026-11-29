// Controlled phase trials with actual catalogue players from legal club pools.
// These are constructed XIs, not historical match lineups or empirical frequencies.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calculateTeamFit } from "../dist/index.js";
import { normalizeAttributeCatalogue, derivePlayerAttributeIndex } from "../src/football-player-attributes.js";
import { resolveClubSquadAccess, listPlayableClubPoolPlayers } from "../src/football-club-squad.js";
import { createMatchdaySession, advanceMatchClock } from "../src/football-matchday-engine.js";
import { resolveHighPressBuildUp } from "../src/football-matchday-high-press-v6.js";

const read = name => JSON.parse(readFileSync(new URL("../data/"+name+".json", import.meta.url), "utf8"));
const players = read("football_players").players;
const clubs = read("football_clubs").clubs;
const roles = read("football_roles").roles;
const formations = read("football_formations").formations.filter(f => ["4-3-3","4-4-2"].includes(f.id));
const plans = read("football_tactics").tactics.filter(t => ["patient_build_up","direct_second_balls"].includes(t.id));
const profiles = read("football_league_club_profiles").profiles;
const national = new Set((read("football_unlocks").placeUnlocks || [])
  .filter(p => String(p.placeRole || "").includes("national")).map(p => p.placeId));
const candidateIds = new Set(players.filter(p => !(p.sourcePlaceIds || []).some(id => national.has(id))).map(p => p.id));
const attrs = derivePlayerAttributeIndex(players, { catalogue:normalizeAttributeCatalogue(read("football_attributes")), roles }).profiles;
const byId = new Map(players.map(p => [p.id, {...p,attributes:attrs[p.id]}]));
const clubById = new Map(clubs.map(c => [c.id,c]));
const opponents = profiles.filter(p => p.tacticalBehaviour?.pressCoordination === "collective" &&
  ["central","wide"].includes(p.tacticalBehaviour?.passingLaneCover))
  .map(p => ({...p,id:p.clubId,name:clubById.get(p.clubId).name,strength:clubById.get(p.clubId).strength}));
const arr = v => Array.isArray(v) ? v : [];
const roleFor = {GK:"line_keeper",CB:"ball_playing_centre_back",LB:"support_fullback",RB:"support_fullback",
  DM:"balancing_six",CM:"box_to_box",LW:"wide_dribbler",RW:"wide_dribbler",ST:"linking_striker"};
function assign(formation, roster, plan, pinnedForwardId = null) {
  const slots = formation.slots.map(s => ({...s,roleId:s.slotId === "rst" ? "channel_runner" : roleFor[s.position]}));
  assert.ok(slots.every(s => roles.some(r => r.id === s.roleId && r.validPositions.includes(s.position))));
  const valid = (p,s) => !arr(p.poorFits).includes(s.position) &&
    [...arr(p.naturalPositions),...arr(p.usablePositions)].includes(s.position);
  const desired = p => plan.id === "direct_second_balls" ? ["heading"] : ["dribbling","vision","hold_up_play"];
  const priority = (p,s) => (arr(p.naturalPositions).includes(s.position) ? 2 : 0) +
    Number(arr(p.preferredRoles).includes(s.roleId)) +
    (s.roleId === "linking_striker" ? desired(p).filter(k => arr(p.strengths).includes(k) && p.attributes?.provenance?.[k] === "belagt").length*4 : 0);
  const choices = new Map(slots.map(s => [s.slotId, roster.filter(p => valid(p,s) && (!pinnedForwardId || (s.roleId === "linking_striker" ? p.id === pinnedForwardId : p.id !== pinnedForwardId))).sort((a,b) => priority(b,s)-priority(a,s)||a.id.localeCompare(b.id))]));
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
assert.equal(formations.length,2);
assert.equal(plans.length,2);
const outcomes = {}, selections = {}, liveSelections = {}, samples = {};
const add = (map,key) => {map[key]=(map[key]||0)+1;};
const actionFor = phase => phase?.evidence?.meetingForward?.choice ||
  (phase?.evidence?.directFlick ? "direct_flick" : phase ? "legacy_"+phase.route : "no_phase");
let setups=0, missingXI=0, trials=0, liveTrials=0;
const gaps=[];
for (const club of clubs) {
  const access=resolveClubSquadAccess({club,players,candidateIds,unlockedPlaceIds:[],squadSize:15});
  const scopes={
    base:arr(access?.baseSquad).map(id=>byId.get(id)).filter(Boolean),
    pool:listPlayableClubPoolPlayers({clubId:club.id,players}).map(p=>byId.get(p.id)).filter(Boolean)
  };
  for (const [scope,roster] of Object.entries(scopes)) for (const formation of formations) for (const tactic of plans) {
    const lineup=assign(formation,roster,tactic);
    if (!lineup) {missingXI++;gaps.push({club:club.id,scope,formation:formation.id,plan:tactic.id});continue;}
    const fit=calculateTeamFit({lineup,formation,tactic,players:roster,roles});
    assert.equal(fit.completeCount,11);
    setups++;
    for (const opponent of opponents) {
      if (opponent.id===club.id) continue;
      const kickoff=createMatchdaySession({teamFit:fit,formation,tactic,opponent,roles,activeClassifications:[]});
      assert.equal(kickoff.lineupSnapshot.length,11);
      const actualIds=new Set(roster.map(p=>p.id));
      assert.ok(kickoff.lineupSnapshot.every(p=>actualIds.has(p.playerId)));
      // Paired forced low/high rolls are outcome probes, never frequency estimates.
      let choice;
      for (const roll of [0.01,0.99]) {
        const phase=resolveHighPressBuildUp(kickoff,{rng:()=>roll});
        const action=actionFor(phase);
        if(choice!==undefined) assert.equal(action,choice);
        choice=action;
        add(outcomes,action+"/"+(phase?.status||"none"));
        if(phase?.status==="retained") {
          assert.equal(phase.xgDeltaFor,0); assert.equal(phase.xgDeltaAgainst,0); assert.equal(phase.side,null);
        }
        if(!samples[action] && phase?.evidence?.meetingForward) samples[action]={club:club.id,opponent:opponent.id,scope,formation:formation.id,plan:tactic.id,evidence:phase.evidence.meetingForward};
        if(!samples[action] && phase?.evidence?.directFlick) samples[action]={club:club.id,opponent:opponent.id,scope,formation:formation.id,plan:tactic.id,evidence:phase.evidence.directFlick};
        trials++;
      }
      add(selections,choice);
      const next=advanceMatchClock(kickoff);
      const period=next.timeline[0];
      assert.ok(Number.isFinite(period.expectedGoals.for)&&Number.isFinite(period.expectedGoals.against));
      const livePhase=period.tacticalPhase;
      if(livePhase?.situation==="high_press_vs_build_up") {
        assert.equal(period.tacticalXg,undefined);
        if(livePhase.status==="retained") {
          assert.equal(period.expectedGoals.for,period.baselineExpectedGoals.for);
          assert.equal(period.expectedGoals.against,period.baselineExpectedGoals.against);
        }
        add(liveSelections,actionFor(livePhase));
      } else add(liveSelections,"other_or_no_phase");
      liveTrials++;
    }
  }
}
assert.ok(setups>0 && trials>0,"actual catalogue must yield testable setups");
assert.equal(trials,2*liveTrials);
console.log("MEETING_FORWARD_REAL_LINEUPS "+JSON.stringify({clubs:clubs.length,opponents:opponents.map(p=>p.id),setups,missingXI,trials,liveTrials,selections,outcomes,liveSelections,samples,gaps}));

// Separate targeted probes: a legal preferred XI may not include the only
// source-backed specialist. Pin each eligible real player individually and
// leave all other slots subject to the same positional matching rules.
const targeted = {};
const sourceSkill = (p,k) => arr(p.strengths).includes(k) && p.attributes?.provenance?.[k] === "belagt";
const targets = [
  {action:"turn_and_release",plan:"patient_build_up",formation:"4-4-2",skills:["dribbling","vision"]},
  {action:"direct_flick",plan:"direct_second_balls",formation:"4-4-2",skills:["heading"]},
  {action:"shield_and_recycle",plan:"patient_build_up",formation:"4-3-3",skills:["hold_up_play"]}
];
for(const target of targets) {
  const tally = {candidates:0,legalXI:0,noLegalXI:0,matchups:0,selected:0,offered:0,choices:{},examples:[],selectedExamples:[]};
  const formation=formations.find(f=>f.id===target.formation);
  const tactic=plans.find(t=>t.id===target.plan);
  for(const club of clubs) {
    const roster=listPlayableClubPoolPlayers({clubId:club.id,players}).map(p=>byId.get(p.id)).filter(Boolean);
    for(const forward of roster.filter(p=>[...arr(p.naturalPositions),...arr(p.usablePositions)].includes("ST") &&
      !arr(p.poorFits).includes("ST") && target.skills.every(k=>sourceSkill(p,k)))) {
      tally.candidates++;
      const lineup=assign(formation,roster,tactic,forward.id);
      if(!lineup){tally.noLegalXI++;continue;}
      tally.legalXI++;
      const fit=calculateTeamFit({lineup,formation,tactic,players:roster,roles});
      assert.equal(fit.completeCount,11);
      for(const opponent of opponents) {
        if(opponent.id===club.id)continue;
        const kickoff=createMatchdaySession({teamFit:fit,formation,tactic,opponent,roles,activeClassifications:[]});
        assert.ok(kickoff.lineupSnapshot.some(p=>p.playerId===forward.id&&p.roleId==="linking_striker"));
        const phase=resolveHighPressBuildUp(kickoff,{rng:()=>.01});
        const choice=actionFor(phase);
        const evidence=phase?.evidence?.meetingForward || phase?.evidence?.directFlick;
        const offered=choice===target.action||arr(evidence?.alternatives).some(a=>a.choice===target.action);
        tally.matchups++;add(tally.choices,choice);
        if(offered)tally.offered++;
        const sample={club:club.id,opponent:opponent.id,playerId:forward.id,playerName:forward.name,choice,offered,evidence:evidence||null};
        if(tally.examples.length<4)tally.examples.push(sample);
        if(choice===target.action){
          tally.selected++;
          if(tally.selectedExamples.length<4)tally.selectedExamples.push(sample);
          assert.equal(evidence.forwardId,forward.id);
          if(phase.status==="retained"){assert.equal(phase.xgDeltaFor,0);assert.equal(phase.xgDeltaAgainst,0);}
        }
      }
    }
  }
  assert.equal(tally.candidates,tally.legalXI+tally.noLegalXI);
  assert.ok(tally.selected<=tally.offered&&tally.offered<=tally.matchups);
  targeted[target.action]=tally;
}
console.log("MEETING_FORWARD_TARGETED "+JSON.stringify(targeted));
