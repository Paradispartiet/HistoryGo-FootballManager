// Controlled phase trials with actual catalogue players from legal club pools.
// These are constructed XIs, not historical match lineups or empirical frequencies.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calculateTeamFit } from "../dist/index.js";
import { normalizeAttributeCatalogue, derivePlayerAttributeIndex } from "../src/football-player-attributes.js";
import { resolveClubSquadAccess, listPlayableClubPoolPlayers } from "../src/football-club-squad.js";
import { createMatchdaySession, advanceMatchClock } from "../src/football-matchday-engine.js";
import { resolveOpponentSwitchCrossSequence, resolveOpponentRunSequence, resolveOpponentFullbackOverlap, resolveOpponentDirectSecondBall, resolveOpponentWingbackPin, resolveOpponentThreeSpaceCombination, resolveOpponentRehearsedOutlet } from "../src/football-matchday-sequence-v8.js";

const read = name => JSON.parse(readFileSync(new URL("../data/"+name+".json", import.meta.url), "utf8"));
const players = read("football_players").players;
const clubs = read("football_clubs").clubs;
const roles = read("football_roles").roles;
const formations = read("football_formations").formations.filter(f => f.id==="4-3-3");
const plans = read("football_tactics").tactics.filter(t => ["wide_fast_433","midfield_press_trap"].includes(t.id));
const profiles = read("football_league_club_profiles").profiles;
const national = new Set((read("football_unlocks").placeUnlocks || [])
  .filter(p => String(p.placeRole || "").includes("national")).map(p => p.placeId));
const candidateIds = new Set(players.filter(p => !(p.sourcePlaceIds || []).some(id => national.has(id))).map(p => p.id));
const attrs = derivePlayerAttributeIndex(players, { catalogue:normalizeAttributeCatalogue(read("football_attributes")), roles }).profiles;
const byId = new Map(players.map(p => [p.id, {...p,attributes:attrs[p.id]}]));
const clubById = new Map(clubs.map(c => [c.id,c]));
const patterns = {
  central_switch_early_cross:{resolve:resolveOpponentSwitchCrossSequence,flag:"causalLeagueMarkingSystemVersion",evidence:"leagueMarkingSystem",plan:"wide_fast_433",fixed:["crossProbability"]},
  coordinated_433_breakthrough:{resolve:resolveOpponentRunSequence,flag:"causalRunMarkingSystemVersion",evidence:"runMarking",plan:"wide_fast_433",fixed:[]},
  rehearsed_fullback_overlap:{resolve:resolveOpponentFullbackOverlap,flag:"causalOverlapMarkingVersion",evidence:"overlapMarking",plan:"midfield_press_trap",fixed:["overlapProbability","shortCombinationWeight"]},
  direct_duel_second_ball:{resolve:resolveOpponentDirectSecondBall,flag:"causalSecondBallMarkingVersion",evidence:"secondBallMarking",plan:"midfield_press_trap",fixed:["firstDuelProbability","creativeAlternativeWeight"]},
  wingback_pin_false_nine:{resolve:resolveOpponentWingbackPin,flag:"causalWingbackPinMarkingVersion",evidence:"wingbackPinMarking",plan:"wide_fast_433",fixed:["wideEntryProbability","pinPressure"]},
  three_space_combination:{resolve:resolveOpponentThreeSpaceCombination,flag:"causalThreeSpaceMarkingVersion",evidence:"threeSpaceMarking",plan:"wide_fast_433",fixed:["creationProbability","conditionalDisplacementProbability","conditionalReleaseProbability"]},
  rehearsed_longer_pass_support:{resolve:resolveOpponentRehearsedOutlet,flag:"causalRehearsedOutletMarkingVersion",evidence:"outletMarking",plan:"midfield_press_trap",fixed:[]}
};
const opponents = profiles.filter(p => Object.hasOwn(patterns,p.tacticalBehaviour?.attackingRunPattern))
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
assert.equal(plans.length,2);
assert.equal(opponents.length,7);
assert.equal(clubs.length,60);
assert.equal(new Set(opponents.map(p=>p.tacticalBehaviour.attackingRunPattern)).size,7);
const formation=formations[0],planById=new Map(plans.map(p=>[p.id,p]));
const stats={clubs:clubs.length,opponents:opponents.map(p=>p.id),patternStats:{},gaps:[],examples:[]};
const add=(map,key)=>{map[key]=(map[key]||0)+1};
const choices=[null,"zonal","man_oriented","hybrid"];
const trackingChoices=new Set(["track_box_runs","track_runs","box_runner_tracking","track_targets_screen_recovery","follow_receiver_cover_depth","track_depth_runner_screen_late","track_receiver_cover_support"]);
const round=n=>Math.round(n*100)/100;
for(const opponent of opponents){
  const pattern=opponent.tacticalBehaviour.attackingRunPattern,meta=patterns[pattern],plan=planById.get(meta.plan);
  const report=stats.patternStats[pattern]={opponent:opponent.id,plan:plan.id,clubsChecked:0,setups:0,sourceMarkerSetups:0,missingXI:0,missingMarkerXI:0,phaseTrials:0,clockTrials:0,directActivation:{},clockActivation:{},clockMarkingActivation:{},fallback:{},noPhase:{},directPhase:{},markerXI:[]};
  for(const club of clubs){
    if(club.id===opponent.id)continue;
    report.clubsChecked++;
    const access=resolveClubSquadAccess({club,players,candidateIds,unlockedPlaceIds:[],squadSize:15});
    const scopes={base:arr(access?.baseSquad).map(id=>byId.get(id)).filter(Boolean),
      pool:listPlayableClubPoolPlayers({clubId:club.id,players}).map(p=>byId.get(p.id)).filter(Boolean)};
    for(const [scope,roster] of Object.entries(scopes))for(const requireMarkers of [false,true]){
      const lineup=assign(formation,roster,plan,requireMarkers);
      if(!lineup){report[requireMarkers?"missingMarkerXI":"missingXI"]++;stats.gaps.push({opponent:opponent.id,club:club.id,scope,requireMarkers});continue;}
      const fit=calculateTeamFit({lineup,formation,tactic:plan,players:roster,roles});
      assert.equal(fit.completeCount,11);
      report.setups++;
      const reference=createMatchdaySession({teamFit:fit,formation,tactic:plan,opponent,roles,activeClassifications:[]});
      assert.equal(reference.lineupSnapshot.length,11);
      assert.ok(reference.lineupSnapshot.every(p=>roster.some(r=>r.id===p.playerId)));
      const markerIds=reference.lineupSnapshot.filter(p=>p.position==="CB"&&p.sourcedDefensiveReactionSkills?.includes("marking")).map(p=>p.playerId);
      if(requireMarkers){assert.equal(markerIds.length,2);report.sourceMarkerSetups++;report.markerXI.push({club:club.id,scope,markerIds});}
      for(const system of choices){
        const session=createMatchdaySession({teamFit:fit,formation,tactic:{...plan,markingSystem:system},opponent,roles,activeClassifications:[]});
        assert.equal(session.markingSystem,system);
        assert.equal(session[meta.flag],1,"new match must enable its marking feature");
        for(const roll of [.01,.5,.99]){
          let draws=0;
          const phase=meta.resolve(session,{minute:0,rng:()=>{draws++;return roll;}});
          const baseline=meta.resolve({...session,[meta.flag]:undefined},{minute:0,rng:()=>roll});
          const evidence=phase?.evidence?.[meta.evidence];
          report.phaseTrials++;
          if(!phase){assert.equal(baseline,null);assert.equal(draws,0);add(report.noPhase,system??"unset");continue;}
          assert.equal(draws,1);assert.equal(phase.evidence.randomDraws,1);assert.equal(phase.evidence.eventCount,1);
          assert.ok(Number.isFinite(phase.probability)&&phase.probability>=0&&phase.probability<=1);
          add(report.directPhase,phase.situation);
          if(evidence){
            assert.equal(evidence.system,system);
            for(const k of meta.fixed)assert.equal(phase.evidence[k],baseline.evidence[k],pattern+" changed unrelated gate "+k);
            if(trackingChoices.has(evidence.choice)){
              assert.equal(evidence.sourceBackedMarkerIds.length,2);
              assert.ok(evidence.sourceBackedMarkerIds.every(id=>markerIds.includes(id)));
            }
            add(report.directActivation,system+"/"+evidence.choice);
            if(!stats.examples.some(x=>x.pattern===pattern&&x.system===system&&x.choice===evidence.choice))
              stats.examples.push({pattern,club:club.id,scope,system,choice:evidence.choice,probability:phase.probability,baseline:baseline.probability,markerIds});
          }else{assert.deepEqual(phase,baseline);add(report.fallback,system??"unset");}
        }
        // First ordinary clock period, without forcing a specialist phase.
        const period=advanceMatchClock(session).timeline[0];
        assert.ok(Number.isFinite(period.expectedGoals.for)&&Number.isFinite(period.expectedGoals.against));
        const phase=period.tacticalPhase,active=phase?.evidence?.[meta.evidence];
        add(report.clockActivation,(system??"unset")+"/"+(active?.choice||phase?.situation||"none"));
        if(active){
          add(report.clockMarkingActivation,system+"/"+active.choice);
          assert.equal(active.system,system);assert.equal(period.tacticalXg,undefined);
          for(const side of ["for","against"])assert.equal(round(period.expectedGoals[side]-period.baselineExpectedGoals[side]),phase[side==="for"?"xgDeltaFor":"xgDeltaAgainst"]);
        }
        report.clockTrials++;
      }
    }
  }
  assert.equal(report.clubsChecked,59);
  assert.ok(report.setups>0);
  assert.equal(report.phaseTrials,3*report.clockTrials);
  assert.equal(report.setups+report.missingXI+report.missingMarkerXI,59*2*2);
}
const sums={};for(const report of Object.values(stats.patternStats))for(const key of ["clubsChecked","setups","sourceMarkerSetups","missingXI","missingMarkerXI","phaseTrials","clockTrials"])sums[key]=(sums[key]||0)+report[key];
// Explicitly distinguish a working resolver from a marking system that was
// actually exercised with catalogue players. Missing data is not a failed
// football skill and must not be silently counted as successful activation.
const activationCoverage=Object.entries(stats.patternStats).map(([pattern,report])=>{
  const systems=["zonal","man_oriented","hybrid"].map(system=>{
    const direct=Object.entries(report.directActivation).filter(([k])=>k.startsWith(system+"/")).reduce((n,[,v])=>n+v,0);
    const clock=Object.entries(report.clockMarkingActivation).filter(([k])=>k.startsWith(system+"/")).reduce((n,[,v])=>n+v,0);
    return {system,direct,clock,status:direct===0?"not_exercised":clock===0?"resolver_only":"clock_and_resolver"};
  });
  // Zone coverage needs no sourced man-marking pair; a zero here would
  // make this broad regression suite vacuous for the pattern.
  assert.ok(systems[0].direct>0,pattern+" did not exercise zonal marking with a legal XI");
  return {pattern,opponent:report.opponent,systems};
});
const unique=values=>[...new Set(values)].sort();
const playerDataGaps=Object.fromEntries(["base","pool"].map(scope=>[scope,{
  missingLegalXI:unique(stats.gaps.filter(g=>g.scope===scope&&!g.requireMarkers).map(g=>g.club)),
  missingMarkerXI:unique(stats.gaps.filter(g=>g.scope===scope&&g.requireMarkers).map(g=>g.club)),
  clubsWithMarkerXI:unique(Object.values(stats.patternStats).flatMap(r=>r.markerXI.filter(x=>x.scope===scope).map(x=>x.club)))
}]));
console.log("ALL_LEAGUE_MARKING_PATTERNS "+JSON.stringify({...stats,totals:sums,activationCoverage,playerDataGaps}));
