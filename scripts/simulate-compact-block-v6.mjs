// Deterministic tests: attack compact low blocks before event / xG generation.
import assert from "node:assert/strict";
import { resolveTacticalSpace } from "../src/football-matchday-tactical-possession.js";
import { resolvePeriodSpaceRegister } from "../src/football-matchday-space-register.js";
import { resolvePeriodSpaceEvaluation } from "../src/football-matchday-space-evaluation.js";
import { readFileSync } from "node:fs";
import { resolveCompactBlockAttack, annotateCompactBlockChances }
  from "../src/football-matchday-compact-block-v6.js";
import { resolveHighPressBuildUp, highPressPhaseRoll }
  from "../src/football-matchday-high-press-v6.js";
import { advanceMatchClock, finalizeMatchdaySession }
  from "../src/football-matchday-engine.js";

const lineup = ["GK", "CB", "DM", "CM", "AM", "ST", "LW", "RW", "LB", "RB"].map((position, i) => ({
  playerId: "player_" + i, position, roleId: "role_" + position,
  matchScore: 76, matchFitKnown: true
}));
const lowBlock = {
  id: "low_block_opponent", strength: 72,
  defensiveStructure: 81, transitionThreat: 77,
  styleTraits: { defensiveCompactness: 86, highLine: 28, pressIntensity: 31 }
};
function session(planId = "wide_fast_433", more = {}) {
  return {
    id: "compact-block-test",
    version: 2, causalCompactBlockVersion: 1, causalTransitionsVersion: 1,
    selectedTacticId: planId, tacticSnapshot: { id: planId },
    lineupSnapshot: lineup, opponent: lowBlock,
    teamFitSnapshot: {
      historicalScore: 70, tacticalProfile: {
        widthScore: 76, buildUpScore: 73, balanceScore: 72,
        depthScore: 73, pressScore: 66, restDefenseScore: 70,
        relationshipScore: 73, teamScore: 75
      }
    },
    strengthSnapshot: { finalStrength: 74, modifiers: { missing: 0 } },
    events: [], timeline: [], decisions: [], planChanges: [], substitutions: [],
    minuteLog: [], score: { for: 0, against: 0 },
    planMatchup: { edge: 1.5 },
    ...more
  };
}
const resolve = (s, roll) => resolveCompactBlockAttack(s, { rng: () => roll });

const plans = {
  positional_overloads: "wide_isolation", wide_fast_433: "wide_isolation",
  overlap_channels: "wide_isolation", crossing_box_presence: "crossing",
  target_man_focus: "wall_pass", central_possession_4231: "wall_pass",
  chase_the_equaliser: "late_commitment", all_out_attack: "late_commitment"
};
for (const [plan, route] of Object.entries(plans)) {
  const phase = resolve(session(plan, ["chase_the_equaliser", "all_out_attack"].includes(plan)
    ? { score: { for: 0, against: 1 } } : {}), 0);
  assert.equal(phase.route, route, plan);
  assert.equal(phase.status, "breakthrough");
  assert.equal(phase.side, "for");
  assert.equal(phase.steps.length, 4);
  assert.equal(phase.evidence.support.length,
    route === "crossing" || route === "late_commitment" ? 4 : 3);
  assert.ok(phase.xgDeltaFor >= 0.09 && phase.xgDeltaFor <= 0.12);
  assert.equal(phase.xgDeltaAgainst, 0);
}

for (const plan of ["chase_the_equaliser", "all_out_attack"]) {
  const trailing = session(plan, { score: { for: 0, against: 1 } });
  assert.equal(resolve(trailing, 0).route, "late_commitment");
  for (const score of [{ for: 0, against: 0 }, { for: 1, against: 0 },
    { for: 2, against: 2 }, null]) {
    assert.equal(resolve(session(plan, { score }), 0), null,
      plan + " must not win a late-pressure v6 advantage without trailing");
  }
}

const normal = resolve(session(), 0.4);
const protectedLane = resolve(session("wide_fast_433", {
  opponent: { ...lowBlock, tacticalBehaviour: { wideCover: "collective" } }
}), 0.4);
assert.ok(protectedLane.probability < normal.probability,
  "documented collective cover should defeat some wide combinations");
assert.equal(protectedLane.evidence.cover, "collective");

// Real league profile: Hødd's documented 2012 cup-final low-block phase.
const leagueProfiles = JSON.parse(readFileSync(new URL("../data/football_league_club_profiles.json", import.meta.url), "utf8")).profiles;
const hodd = leagueProfiles.find(p => p.clubId === "hodd");
assert.ok(hodd?.tacticalBehaviourEvidence?.sources?.length >= 2);
assert.equal(hodd.outOfPossessionShape.includes("4-5-1"), true);
assert.equal(hodd.matchupStyles.includes("compact_532"), false);
const hoddOpponent = { ...hodd, id: hodd.clubId, strength: 72 };
const { tacticalBehaviour: _hoddCover, ...unknownHodd } = hoddOpponent;
for (const plan of ["wide_fast_433", "target_man_focus"]) {
  const known = resolve(session(plan, { opponent: hoddOpponent }), 0.42);
  const unknown = resolve(session(plan, { opponent: unknownHodd }), 0.42);
  assert.equal(unknown.probability, 0.514);
  assert.equal(known.probability, 0.334);
  assert.equal(unknown.status, "breakthrough");
  assert.equal(known.status, "repelled");
  assert.equal(known.evidence.cover, "collective");
  assert.equal(known.xgDeltaFor, 0);
  assert.equal(known.xgDeltaAgainst, 0, "sound rest defence protects against the counter");
  assert.equal(resolve(session(plan, { opponent: hoddOpponent }), 0.01).status, "breakthrough");
}
const knownBox = resolve(session("crossing_box_presence", { opponent: hoddOpponent }), 0.42);
const unknownBox = resolve(session("crossing_box_presence", { opponent: unknownHodd }), 0.42);
assert.equal(knownBox.evidence.cover, "unknown");
assert.equal(knownBox.probability, unknownBox.probability, "wide/central cover must not infer box cover");

// Åsane's documented low block against Kongsvinger, June 2026.
const asane = leagueProfiles.find(p => p.clubId === "asane");
assert.equal(asane?.tacticalBehaviourEvidence?.era, "2026");
assert.ok(asane.tacticalBehaviourEvidence.sources.length >= 1);
const asaneOpponent = { ...asane, id: asane.clubId, strength: 72 };
const { tacticalBehaviour: _asaneCover, ...unknownAsane } = asaneOpponent;
const asaneCentral = resolve(session("target_man_focus", { opponent: asaneOpponent }), 0.42);
const asaneUnknown = resolve(session("target_man_focus", { opponent: unknownAsane }), 0.42);
assert.equal(asaneUnknown.probability, 0.549);
assert.equal(asaneCentral.probability, 0.369);
assert.equal(asaneUnknown.status, "breakthrough");
assert.equal(asaneCentral.status, "repelled");
assert.equal(asaneCentral.evidence.cover, "collective");
assert.equal(asaneCentral.xgDeltaFor, 0);
assert.equal(asaneCentral.xgDeltaAgainst, 0);
assert.equal(resolve(session("target_man_focus", { opponent: asaneOpponent }), 0.01).status, "breakthrough");
for (const plan of ["wide_fast_433", "crossing_box_presence"]) {
  const known = resolve(session(plan, { opponent: asaneOpponent }), 0.42);
  const unknown = resolve(session(plan, { opponent: unknownAsane }), 0.42);
  assert.equal(known.evidence.cover, "unknown");
  assert.equal(known.probability, unknown.probability);
}

const poor = resolve(session("wide_fast_433", {
  lineupSnapshot: lineup.map((p) => ["RW", "LW", "LB", "RB", "CB", "DM"].includes(p.position)
    ? { ...p, matchScore: 40 } : p)
}), 0.5);
assert.ok(normal.probability > poor.probability, "same shape but different role fit matters");

const repelledStrong = resolve(session(), 0.99);
assert.equal(repelledStrong.status, "repelled");
assert.equal(repelledStrong.xgDeltaAgainst, 0);
assert.equal(repelledStrong.side, null, "effective rest defence prevents added counter risk");
const repelledAverage = resolve(session("wide_fast_433", {
  teamFitSnapshot: {
    ...session().teamFitSnapshot,
    tacticalProfile: { ...session().teamFitSnapshot.tacticalProfile, restDefenseScore: 60 }
  }
}), 0.99);
assert.equal(repelledAverage.xgDeltaAgainst, 0.03);
assert.equal(repelledAverage.side, "against");
const repelledWeak = resolve(session("wide_fast_433", {
  teamFitSnapshot: {
    ...session().teamFitSnapshot,
    tacticalProfile: { ...session().teamFitSnapshot.tacticalProfile, restDefenseScore: 43 }
  }
}), 0.99);
assert.equal(repelledWeak.xgDeltaAgainst, 0.09);
assert.ok(repelledWeak.xgDeltaAgainst > repelledAverage.xgDeltaAgainst);
const noTransitionThreat = resolve(session("wide_fast_433", {
  opponent: { ...lowBlock, transitionThreat: undefined,
    styleTraits: { ...lowBlock.styleTraits, transitionThreat: undefined } }
}), 0);
assert.equal(noTransitionThreat, null, "unknown threat must not fabricate transition risk");
assert.equal(resolve(session("wide_fast_433", { causalCompactBlockVersion: undefined }), 0), null);
assert.equal(resolve(session("high_press_343"), 0), null);
assert.equal(resolve(session("wide_fast_433", {
  opponent: { id: "arbitrary", styleTraits: { defensiveCompactness: 86 } }
}), 0), null, "unknown defensive line must not be assumed low");
assert.equal(resolve(session("wide_fast_433", {
  opponent: { ...lowBlock, styleTraits: { defensiveCompactness: 86, highLine: 77 } }
}), 0), null, "high compact block is not automatically a LOW block");
assert.equal(resolve(session("wide_fast_433", {
  lineupSnapshot: lineup.map((p) => ["LB","RB"].includes(p.position)
    ? { ...p, matchFitKnown: false } : p)
}), 0), null, "unknown player fit must never imply a proven overlap");
assert.equal(resolve(session("wide_fast_433", {
  teamFitSnapshot: { ...session().teamFitSnapshot,
    tacticalProfile: { ...session().teamFitSnapshot.tacticalProfile, widthScore: undefined }
  }
}), 0), null);
const chances = [{ side: "for", quality: 0.12 }, { side: "against", quality: 0.07 }];
assert.equal(annotateCompactBlockChances(chances, repelledStrong), chances,
  "repelled attack with intact rest defence must not claim counterattack");
const annotated = annotateCompactBlockChances(chances, repelledWeak);
assert.equal(annotated.filter(x => x.tacticalMoment).length, 1);
assert.equal(annotated[1].tacticalMoment.kind, "counter_window");
assert.equal(annotateCompactBlockChances(chances, normal).filter(x => x.tacticalMoment).length, 1);
assert.equal(annotateCompactBlockChances([], normal).length, 0, "no phantom chances");

function findResult(kind) {
  for (let i = 0; i < 3000; i += 1) {
    const s = session("crossing_box_presence", { id: "compact-match-" + i });
    const phase = resolve(s, highPressPhaseRoll(s, "0:compact-block"));
    if (phase?.status === kind) return s;
  }
  throw new Error("No deterministic " + kind + " candidate");
}
const originalRandom = Math.random;
try {
  Math.random = () => 0.99;
  for (const status of ["breakthrough", "repelled"]) {
    const seed = findResult(status);
    const played = advanceMatchClock(seed);
    const period = played.timeline[0];
    assert.equal(period.tacticalPhase.situation, "compact_block_vs_attack");
    assert.equal(period.tacticalPhase.status, status);
    assert.equal(period.tacticalXg, undefined, "previous static matchup edge must not stack");
    assert.equal(
      Math.round((period.expectedGoals.for - period.baselineExpectedGoals.for) * 100) / 100,
      period.tacticalPhase.xgDeltaFor
    );
    assert.equal(
      Math.round((period.expectedGoals.against - period.baselineExpectedGoals.against) * 100) / 100,
      period.tacticalPhase.xgDeltaAgainst
    );
    assert.equal(played.minuteLog.length, period.chances,
      "every logged chance must have been generated once");
    assert.ok(played.minuteLog.filter(e => e.tacticalMoment).length <= 1);
    assert.deepEqual(advanceMatchClock(played), played, "no repeat of completed period");
    const replay = advanceMatchClock(JSON.parse(JSON.stringify(seed)));
    assert.deepEqual(replay.timeline[0].tacticalPhase, period.tacticalPhase);
    const final = finalizeMatchdaySession(played);
    assert.equal(final.expectedGoals.for, period.expectedGoals.for);
    assert.equal(final.expectedGoals.against, period.expectedGoals.against);
  }
  const highPressOpponent = {
    ...lowBlock, id: "high_press_opponent",
    matchupStyles: ["high_press"],
    styleTraits: { ...lowBlock.styleTraits, highLine: 30 }
  };
  const overlapping = advanceMatchClock(session("overlap_channels", {
    opponent: highPressOpponent
  }));
  // High press gets priority; the same period must never execute BOTH chains.
  assert.equal(overlapping.timeline[0].tacticalPhase.situation, "high_press_vs_build_up");
  const legacy = advanceMatchClock(session("wide_fast_433", {
    causalCompactBlockVersion: undefined
  }));
  assert.equal(legacy.timeline[0].tacticalPhase, undefined);
} finally {
  Math.random = originalRandom;
}
console.log("OK: compact low block chains, 8 plans, causal xG, evidence and regression");


// Fotballboka: keep chosen rest-defence duties outside the wide attack chain.
const wideXI=[...lineup,{playerId:"cb_extra",position:"CB",roleId:"role_CB",matchFitKnown:true,matchScore:70}]
  .map(p=>({...p,slotId:"slot-"+p.playerId,matchScore:p.position==="RB"?99:p.position==="LW"?90:p.position==="RW"?60:p.matchScore}));
const duty=id=>{const p=wideXI.find(p=>p.playerId===id);return {slotId:p.slotId,roleId:p.roleId};};
const widePlan={basis:"authored_phase_plan",evidence:"supported",planId:"wide_fast_433",phases:{
  in_possession:{depth_cover:duty("player_9"),screen:duty("player_2"),forward_outlet:duty("player_6")},
  defensive_transition:{depth_cover:duty("player_1"),screen:duty("player_2"),first_pressure:duty("player_5")},
  out_of_possession:{depth_cover:duty("player_1"),screen:duty("player_2"),first_pressure:duty("player_5")},
  offensive_transition:{depth_cover:duty("player_1"),screen:duty("player_2"),forward_outlet:duty("player_5")}}};
const wideFixture=session("wide_fast_433",{lineupSnapshot:wideXI,causalPhaseResponsibilitiesVersion:1});
const chosenWide={...wideFixture,phaseResponsibilityPlan:widePlan};
const wideAuto=resolve(wideFixture,0),wideChosen=resolve(chosenWide,0);
assert.equal(wideAuto.evidence.support[2].playerId,"player_9");
assert.equal(wideChosen.evidence.phaseResponsibility.depthId,"player_9");
assert.equal(wideChosen.evidence.phaseResponsibility.screenId,"player_2");
assert.equal(wideChosen.evidence.phaseResponsibility.outletId,"player_6");
assert.equal(wideChosen.evidence.phaseResponsibility.flank,"left");
assert.equal(wideChosen.evidence.phaseResponsibility.status,"available");
assert.equal(wideChosen.evidence.phaseResponsibility.overlapId,"player_8");
assert.ok(!wideChosen.evidence.support.some(p=>["player_9","player_2"].includes(p.playerId)));
assert.equal(new Set(wideChosen.evidence.support.map(p=>p.playerId)).size,3);
assert.ok(wideChosen.probability<wideAuto.probability);
assert.equal(wideChosen.xgDeltaFor,wideAuto.xgDeltaFor);
assert.equal(wideChosen.xgDeltaAgainst,wideAuto.xgDeltaAgainst);
let wideDraws=0;
assert.deepEqual(resolveCompactBlockAttack(chosenWide,{rng:()=>{wideDraws++;return 0;}}),wideChosen);
assert.equal(wideDraws,1);
const switchWing=JSON.parse(JSON.stringify(widePlan));switchWing.phases.in_possession.forward_outlet=duty("player_7");
let blockedDraws=0;
assert.equal(resolveCompactBlockAttack({...chosenWide,phaseResponsibilityPlan:switchWing},{rng:()=>{blockedDraws++;return 0;}}),null,
  "reserved right back must not be replaced by left back in a right-flank overlap");
assert.equal(blockedDraws,0);
const freeRight=JSON.parse(JSON.stringify(switchWing));freeRight.phases.in_possession.depth_cover=duty("player_8");
const rightWide=resolve({...chosenWide,phaseResponsibilityPlan:freeRight},0);
assert.equal(rightWide.evidence.phaseResponsibility.flank,"right");
assert.equal(rightWide.evidence.phaseResponsibility.overlapId,"player_9");
assert.equal(rightWide.evidence.phaseResponsibility.outletId,"player_7");
assert.ok(!rightWide.evidence.support.some(p=>["player_8","player_2"].includes(p.playerId)));
assert.equal(resolve({...chosenWide,lineupSnapshot:wideXI.map(p=>p.playerId==="player_8"?{...p,matchFitKnown:false}:p)},0),null,
  "unknown same-side back cannot establish a compatible local combination");
const incompatible=JSON.parse(JSON.stringify(widePlan));incompatible.phases.in_possession.forward_outlet=duty("player_5");
assert.deepEqual(resolve({...chosenWide,phaseResponsibilityPlan:incompatible},0),wideAuto);
assert.deepEqual(resolve({...chosenWide,causalPhaseResponsibilitiesVersion:undefined},0),wideAuto);
const reserve={...chosenWide,lineupSnapshot:wideXI.map(p=>p.playerId==="player_9"?{...p,playerId:"reserve-rb"}:p)};
assert.equal(resolve(reserve,0).evidence.phaseResponsibility.depthId,"reserve-rb");
assert.ok(!resolve(reserve,0).evidence.support.some(p=>p.playerId==="reserve-rb"));
assert.deepEqual(resolve(JSON.parse(JSON.stringify(chosenWide)),0),wideChosen);
const widePeriod=advanceMatchClock(chosenWide).timeline[0];
assert.equal(widePeriod.tacticalPhase?.evidence?.phaseResponsibility?.outletId,"player_6");
assert.equal(widePeriod.tacticalPhase?.evidence?.phaseResponsibility?.flank,"left");
assert.equal(widePeriod.tacticalXg,undefined);
console.log("OK: phase-aware wide attack, assigned outlet, reserved depth and screen, existing probability and clock");


// Authored decoy cue: local marker response and residual cover, not an
// invented historical defender or a second scoring mechanism.
const decoyXI=wideXI.map(p=>({...p,
  ...(p.playerId==="player_3"?{roleId:"box_to_box",matchScore:85}:{}),
  ...(p.playerId==="player_4"?{roleId:"classic_ten"}:{}),
  ...(p.playerId==="player_5"?{roleId:"linking_striker"}:{})}));
const decoyCue={basis:"authored_scenario",evidence:"supported",planId:"target_man_focus",period:0,
  passerId:"player_3",decoyId:"player_5",runnerId:"player_4",markerResponse:"follows",remainingLane:"open"};
const decoyBase=session("target_man_focus",{lineupSnapshot:decoyXI,causalPhaseResponsibilitiesVersion:1,
  opponent:{...lowBlock,tacticalBehaviour:{centralCover:"collective"}}});
const decoyFixture=patch=>({...decoyBase,opponent:{...decoyBase.opponent,tacticalBehaviour:{
  ...decoyBase.opponent.tacticalBehaviour,ownDecoyThirdMan:{...decoyCue,...patch}}}});
const opened=resolve(decoyFixture({}),0),covered=resolve(decoyFixture({remainingLane:"covered"}),0);
const held=resolve(decoyFixture({markerResponse:"holds",remainingLane:"covered"}),0);
assert.equal(opened.evidence.decoyThirdMan.laneOpened,true);
assert.equal(opened.evidence.decoyThirdMan.opponentMarkerId,null);
assert.equal(covered.evidence.decoyThirdMan.laneOpened,false);
assert.equal(held.probability,covered.probability);
assert.ok(opened.probability>covered.probability);
assert.equal(opened.xgDeltaFor,covered.xgDeltaFor);
assert.equal(opened.xgDeltaAgainst,covered.xgDeltaAgainst);
const threshold=(opened.probability+covered.probability)/2;
assert.equal(resolve(decoyFixture({}),threshold).status,"breakthrough");
assert.equal(resolve(decoyFixture({remainingLane:"covered"}),threshold).status,"repelled");
assert.equal(resolve(decoyFixture({}),.99).status,"repelled");
assert.equal(resolve(decoyFixture({}),.99).xgDeltaFor,0);
let decoyDraws=0;
assert.deepEqual(resolveCompactBlockAttack(decoyFixture({}),{rng:()=>{decoyDraws++;return 0;}}),opened);
assert.equal(decoyDraws,1);
const oldDecoy=resolve(decoyBase,0);
for(const patch of [{basis:"unknown"},{evidence:"unknown"},{planId:"other"},{period:1},
  {runnerId:"player_5"},{runnerId:"player_9"},{markerResponse:"unknown"},{remainingLane:"unknown"},{markerResponse:"holds"}]){
  assert.deepEqual(resolve(decoyFixture(patch),0),oldDecoy);
}
assert.deepEqual(resolve({...decoyFixture({}),causalPhaseResponsibilitiesVersion:undefined},0),oldDecoy);
assert.deepEqual(resolve(JSON.parse(JSON.stringify(decoyFixture({}))),0),opened);
const decoyPeriod=advanceMatchClock(decoyFixture({})).timeline[0];
assert.equal(decoyPeriod.tacticalPhase?.evidence?.decoyThirdMan?.runnerId,"player_4");
assert.equal(decoyPeriod.tacticalXg,undefined);
console.log("OK: decoy run and third-man lane, authored response, residual cover, one gate and clock");


// The same flank, XI, tactical axes and random roll are held fixed. Only
// the explicitly authored local actors, deadline and remaining lane vary.
const localBase={...chosenWide,lineupSnapshot:wideXI.map(p=>p.playerId==="player_3"?{...p,matchScore:88}:p),
  opponent:{...lowBlock,tacticalBehaviour:{wideCover:"collective"}}};
const localCue={basis:"authored_scenario",evidence:"supported",planId:"wide_fast_433",period:0,flank:"left",
  attackerIds:["player_6","player_8"],deadlineSeconds:4,remainingLane:"open",
  defenders:[{scenarioId:"d1",arrivalSeconds:0},{scenarioId:"d2",arrivalSeconds:5}]};
const localFixture=patch=>({...localBase,opponent:{...localBase.opponent,tacticalBehaviour:{
  ...localBase.opponent.tacticalBehaviour,ownLocalWideOverload:{...localCue,...patch}}}});
const localPhase=patch=>resolve(localFixture(patch),0);
const late=localPhase({}),onTime=localPhase({defenders:[{scenarioId:"d1",arrivalSeconds:0},{scenarioId:"d2",arrivalSeconds:4}]});
assert.equal(late.evidence.localWideOverload.numericalState,"overload");
assert.equal(late.evidence.localWideOverload.attackers,2);
assert.equal(late.evidence.localWideOverload.readyDefenders,1);
assert.equal(onTime.evidence.localWideOverload.readyDefenders,2);
assert.equal(onTime.evidence.localWideOverload.balanceRestored,true);
assert.equal(onTime.evidence.localWideOverload.numericalState,"balanced");
assert.ok(late.probability>onTime.probability);
assert.equal(late.xgDeltaFor,onTime.xgDeltaFor);
assert.equal(late.xgDeltaAgainst,onTime.xgDeltaAgainst);
const third=["player_6","player_8","player_3"];
const threeTwo=localPhase({attackerIds:third,defenders:[{scenarioId:"d1",arrivalSeconds:0},{scenarioId:"d2",arrivalSeconds:0},{scenarioId:"d3",arrivalSeconds:5}]});
const threeThree=localPhase({attackerIds:third,defenders:[{scenarioId:"d1",arrivalSeconds:0},{scenarioId:"d2",arrivalSeconds:0},{scenarioId:"d3",arrivalSeconds:4}]});
assert.equal(threeTwo.evidence.localWideOverload.attackers,3);
assert.equal(threeTwo.evidence.localWideOverload.readyDefenders,2);
assert.equal(threeThree.evidence.localWideOverload.readyDefenders,3);
assert.equal(threeThree.evidence.localWideOverload.balanceRestored,true);
assert.ok(threeTwo.probability>threeThree.probability);
const under=localPhase({defenders:[{scenarioId:"d1",arrivalSeconds:0},{scenarioId:"d2",arrivalSeconds:0},{scenarioId:"d3",arrivalSeconds:0}]});
assert.equal(under.evidence.localWideOverload.numericalState,"underload");
assert.equal(under.probability,onTime.probability,"do not stack a new undertall penalty");
assert.equal(localPhase({remainingLane:"covered"}).probability,onTime.probability,"surplus alone cannot prove an open lane");
const midpoint=(late.probability+onTime.probability)/2;
assert.equal(resolve(localFixture({}),midpoint).status,"breakthrough");
assert.equal(resolve(localFixture({defenders:onTime.evidence.localWideOverload.defenders}),midpoint).status,"repelled");
assert.equal(resolve(localFixture({}),.99).status,"repelled");
let localDraws=0;
assert.deepEqual(resolveCompactBlockAttack(localFixture({}),{rng:()=>{localDraws++;return 0;}}),late);
assert.equal(localDraws,1);
const noLocal=resolve(localBase,0);
for(const patch of [{period:1},{flank:"right"},{planId:"other"},{evidence:"unknown"},{remainingLane:"unknown"},
  {attackerIds:["player_6","player_8","player_2"]},{attackerIds:["player_6","player_6"]},{deadlineSeconds:0},
  {defenders:[{scenarioId:"d1",arrivalSeconds:0},{scenarioId:"d1",arrivalSeconds:0}]},
  {defenders:[{scenarioId:"d1",arrivalSeconds:5}]}]){
  assert.deepEqual(localPhase(patch),noLocal);
}
assert.deepEqual(resolve(JSON.parse(JSON.stringify(localFixture({}))),0),late);
const localPeriod=advanceMatchClock(localFixture({})).timeline[0];
assert.equal(localPeriod.tacticalPhase?.evidence?.localWideOverload?.numericalState,"overload");
console.log("OK: local 2v1/3v2, deadline, numerical recovery, residual cover and clock");


// Stretch–meet: separate actors and explicit timing, existing lane penalty.
const stretchXI=decoyXI.map(p=>p.playerId==="player_5"?{...p,roleId:"channel_runner"}:p);
const stretchBase={...decoyBase,lineupSnapshot:stretchXI};
const stretchCue={...decoyCue,movement:"stretch_meet",stretchStartSeconds:1,meetStartSeconds:2,
  receiptSeconds:3,coverArrivalSeconds:4};
const stretchFixture=patch=>({...stretchBase,opponent:{...stretchBase.opponent,tacticalBehaviour:{
  ...stretchBase.opponent.tacticalBehaviour,ownDecoyThirdMan:{...stretchCue,...patch}}}});
const stretchRun=(patch={},draw=0)=>resolve(stretchFixture(patch),draw);
const stretchOpen=stretchRun(),stretchClosed=stretchRun({coverArrivalSeconds:3});
assert.equal(stretchOpen.evidence.decoyThirdMan.movement.kind,"stretch_meet");
assert.equal(stretchOpen.evidence.decoyThirdMan.movement.coordinated,true);
assert.equal(stretchOpen.evidence.decoyThirdMan.laneOpened,true);
assert.equal(stretchClosed.evidence.decoyThirdMan.laneOpened,false);
assert.ok(stretchOpen.probability>stretchClosed.probability);
assert.equal(stretchOpen.xgDeltaFor,stretchClosed.xgDeltaFor);
assert.equal(stretchOpen.xgDeltaAgainst,stretchClosed.xgDeltaAgainst);
for(const patch of [{meetStartSeconds:.5},{meetStartSeconds:3},{remainingLane:"covered"},
  {markerResponse:"holds",remainingLane:"covered"}]){
  const phase=stretchRun(patch);
  assert.equal(phase.evidence.decoyThirdMan.laneOpened,false);
  assert.equal(phase.probability,stretchClosed.probability);
}
const stretchMid=(stretchOpen.probability+stretchClosed.probability)/2;
assert.equal(stretchRun({},stretchMid).status,"breakthrough");
assert.equal(stretchRun({coverArrivalSeconds:3},stretchMid).status,"repelled");
assert.equal(stretchRun({},.99).status,"repelled");
const noStretch=resolve(stretchBase,0);
for(const patch of [{movement:"unknown"},{receiptSeconds:0},{meetStartSeconds:NaN},{coverArrivalSeconds:21},
  {decoyId:"player_4"},{runnerId:"player_5"},{period:1}]){
  assert.deepEqual(stretchRun(patch),noStretch);
}
assert.deepEqual(resolve({...stretchFixture({}),lineupSnapshot:decoyXI},0),oldDecoy);
let stretchDraws=0;
assert.deepEqual(resolveCompactBlockAttack(stretchFixture({}),{rng:()=>{stretchDraws++;return 0;}}),stretchOpen);
assert.equal(stretchDraws,1);
assert.deepEqual(resolve(JSON.parse(JSON.stringify(stretchFixture({}))),0),stretchOpen);
const stretchPeriod=advanceMatchClock(stretchFixture({})).timeline[0];
assert.equal(stretchPeriod.tacticalPhase?.evidence?.decoyThirdMan?.movement?.kind,"stretch_meet");
assert.equal(stretchPeriod.tacticalXg,undefined);
console.log("OK: stretch–meet, separate actors, timing, existing lane penalty and clock");


// Sweeping space: leaving an area, moving the marker, and arriving in the
// cleared pocket are distinct events. No new probability gate or xG award.
const sweepCue={...decoyCue,movement:"sweep_space",vacatedZone:"central_pocket",decoyDestination:"left_halfspace",
  exitSeconds:1,markerExitSeconds:2,entrySeconds:3,receiptSeconds:4,coverArrivalSeconds:5};
const sweepRun=(patch={},draw=0)=>resolve(decoyFixture({...sweepCue,...patch}),draw);
const sweepOpen=sweepRun(),sweepLate=sweepRun({coverArrivalSeconds:4});
assert.equal(sweepOpen.evidence.decoyThirdMan.movement.kind,"sweep_space");
assert.equal(sweepOpen.evidence.decoyThirdMan.movement.cleared,true);
assert.equal(sweepOpen.evidence.decoyThirdMan.laneOpened,true);
assert.equal(sweepLate.evidence.decoyThirdMan.movement.cleared,true);
assert.equal(sweepLate.evidence.decoyThirdMan.laneOpened,false);
assert.equal(sweepOpen.probability,opened.probability);
assert.equal(sweepLate.probability,covered.probability);
assert.equal(sweepOpen.xgDeltaFor,sweepLate.xgDeltaFor);
assert.equal(sweepOpen.xgDeltaAgainst,sweepLate.xgDeltaAgainst);
assert.equal(sweepRun({decoyDestination:"right_halfspace"}).probability,sweepOpen.probability);
for(const patch of [{entrySeconds:1},{entrySeconds:5},{markerExitSeconds:5},{remainingLane:"covered"},
  {markerResponse:"holds",markerExitSeconds:null,remainingLane:"covered"}]){
  const phase=sweepRun(patch);
  assert.equal(phase.evidence.decoyThirdMan.laneOpened,false);
  assert.equal(phase.probability,sweepLate.probability);
}
const sweepThreshold=(sweepOpen.probability+sweepLate.probability)/2;
assert.equal(sweepRun({},sweepThreshold).status,"breakthrough");
assert.equal(sweepRun({coverArrivalSeconds:4},sweepThreshold).status,"repelled");
assert.equal(sweepRun({},.99).xgDeltaFor,0);
for(const patch of [{vacatedZone:"unknown"},{decoyDestination:"central_pocket"},{exitSeconds:3},
  {receiptSeconds:0},{markerExitSeconds:null},{entrySeconds:NaN},{coverArrivalSeconds:21},
  {markerResponse:"holds",remainingLane:"covered"},{period:1},{runnerId:"player_5"}]){
  assert.deepEqual(sweepRun(patch),oldDecoy);
}
let sweepDraws=0;
assert.deepEqual(resolveCompactBlockAttack(decoyFixture(sweepCue),{rng:()=>{sweepDraws++;return 0;}}),sweepOpen);
assert.equal(sweepDraws,1);
assert.deepEqual(resolve(JSON.parse(JSON.stringify(decoyFixture(sweepCue))),0),sweepOpen);
const sweepPeriod=advanceMatchClock(decoyFixture(sweepCue)).timeline[0];
assert.equal(sweepPeriod.tacticalPhase?.evidence?.decoyThirdMan?.movement?.kind,"sweep_space");
assert.equal(sweepPeriod.tacticalXg,undefined);
console.log("OK: sweep space, marker exit, replacement timing, remaining cover and clock");


// Restore width after a prior simulated central failure, not inferred geometry.
const restoreCentral=session("target_man_focus",{lineupSnapshot:wideXI,opponent:{...lowBlock,tacticalBehaviour:{centralCover:"collective",wideCover:"collective"}}});
const restorePrior=resolve(restoreCentral,.99);
assert.equal(restorePrior.status,"repelled");
const restoreBase=session("wide_fast_433",{lineupSnapshot:wideXI,opponent:restoreCentral.opponent,
  causalWidthRestorationVersion:1,causalPhaseResponsibilitiesVersion:1,timeline:[{segment:0,tacticalPhase:restorePrior}]});
const restoreRun=(patch={},draw=0)=>resolve({...restoreBase,...patch},draw);
const restoreWide=restoreRun(),restoreOld=restoreRun({causalWidthRestorationVersion:undefined});
assert.equal(restoreWide.evidence.widthRestoration.sourceSegment,0);
assert.equal(restoreWide.evidence.widthRestoration.physicalSpaceKnown,false);
assert.equal(restoreWide.evidence.widthRestoration.flank,"left");
assert.equal(restoreWide.evidence.support[1].playerId,"player_6");
assert.equal(restoreWide.evidence.support[2].playerId,"player_8");
assert.equal(restoreOld.evidence.support[2].playerId,"player_9");
assert.equal(restoreWide.evidence.cover,"collective");
assert.equal(restoreWide.xgDeltaFor,restoreOld.xgDeltaFor);
assert.equal(restoreWide.xgDeltaAgainst,restoreOld.xgDeltaAgainst);
const restoreRight=restoreRun({lineupSnapshot:wideXI.map(p=>p.position==="RW"?{...p,matchScore:100}:p)});
assert.equal(restoreRight.evidence.widthRestoration.flank,"right");
assert.equal(restoreRight.evidence.support[2].playerId,"player_9");
const restoreDuty=restoreRun({phaseResponsibilityPlan:widePlan});
assert.equal(restoreDuty.evidence.widthRestoration.selection,"manager_phase_duties");
assert.ok(!restoreDuty.evidence.support.some(p=>["player_2","player_9"].includes(p.playerId)));
assert.equal(restoreRun({phaseResponsibilityPlan:switchWing}),null);
assert.deepEqual(restoreRun({timeline:[]}),restoreOld);
for(const patch of [{status:"breakthrough"},{route:"crossing"},{side:"against"},{evidence:{...restorePrior.evidence,cover:"unknown"}}]){
  assert.deepEqual(restoreRun({timeline:[{segment:0,tacticalPhase:{...restorePrior,...patch}}]}),restoreOld);
}
assert.deepEqual(restoreRun({timeline:[{segment:9,tacticalPhase:restorePrior}]}),restoreOld);
assert.equal(restoreRun({lineupSnapshot:wideXI.filter(p=>p.position!=="LB")}).evidence.widthRestoration,undefined);
assert.deepEqual(restoreRun({phaseResponsibilityPlan:incompatible}),restoreOld);
let restoreDraws=0;
assert.deepEqual(resolveCompactBlockAttack(restoreBase,{rng:()=>{restoreDraws++;return 0;}}),restoreWide);
assert.equal(restoreDraws,1);
assert.deepEqual(resolve(JSON.parse(JSON.stringify(restoreBase)),0),restoreWide);
// Produce the prior failure through the real clock, then change the plan.
let restoreSeed;
for(let i=0;i<3000;i++){
  const candidate={...restoreCentral,id:"restore-width-"+i,events:[{}]};
  if(resolve(candidate,highPressPhaseRoll(candidate,"0:compact-block"))?.status==="repelled"){restoreSeed=candidate;break;}
}
assert.ok(restoreSeed);
const restoreFirst=advanceMatchClock(restoreSeed);
assert.equal(restoreFirst.timeline[0].tacticalPhase.status,"repelled");
const restoreNext=advanceMatchClock({...restoreFirst,selectedTacticId:"wide_fast_433",tacticSnapshot:{id:"wide_fast_433"},
  causalWidthRestorationVersion:1,causalPhaseResponsibilitiesVersion:1});
assert.equal(restoreNext.timeline[1].tacticalPhase.evidence.widthRestoration.sourceSegment,0);
assert.equal(restoreNext.timeline[1].tacticalXg,undefined);
assert.deepEqual(restoreNext.timeline[0],restoreFirst.timeline[0]);
console.log("OK: width restoration from prior period, coherent flank, duties, same chance ledger");


// Halfspace response is an inside route choice after a coherent wide failure.
const halfXI=decoyXI.map(p=>p.playerId==="player_2"?{...p,roleId:"holding_midfielder"}:p);
const halfPrior=resolve({...restoreBase,lineupSnapshot:halfXI},.99);
assert.equal(halfPrior.status,"repelled");
const halfBase=session("central_possession_4231",{lineupSnapshot:halfXI,opponent:restoreCentral.opponent,
  causalHalfspaceResponseVersion:1,causalPhaseResponsibilitiesVersion:1,timeline:[{segment:0,tacticalPhase:halfPrior}]});
const halfRun=(patch={},draw=0)=>resolve({...halfBase,...patch},draw);
const halfOpen=halfRun(),halfOld=halfRun({causalHalfspaceResponseVersion:undefined});
assert.equal(halfOpen.evidence.halfspaceResponse.targetCorridor,"left_halfspace");
assert.equal(halfOpen.evidence.halfspaceResponse.physicalSpaceKnown,false);
assert.equal(halfOpen.evidence.halfspaceResponse.runnerId,"player_3");
assert.equal(halfOpen.evidence.halfspaceResponse.passerId,"player_2");
assert.equal(halfOpen.evidence.halfspaceResponse.supportId,"player_5");
assert.equal(halfOpen.evidence.cover,"collective");
assert.equal(halfOpen.xgDeltaFor,halfOld.xgDeltaFor);
assert.equal(halfOpen.xgDeltaAgainst,halfOld.xgDeltaAgainst);
const halfDuty=JSON.parse(JSON.stringify(widePlan));halfDuty.planId="central_possession_4231";
halfDuty.phases.in_possession.forward_outlet=duty("player_4");
halfDuty.phases.in_possession.forward_outlet.roleId="classic_ten";
for(const phase of Object.values(halfDuty.phases)){
  for(const task of Object.values(phase)){const player=halfXI.find(p=>p.slotId===task.slotId);task.roleId=player.roleId;}
}
const halfAssigned=halfRun({phaseResponsibilityPlan:halfDuty});
assert.equal(halfAssigned.evidence.halfspaceResponse.runnerId,"player_4");
assert.equal(halfAssigned.evidence.halfspaceResponse.passerId,"player_3");
assert.ok(!halfAssigned.evidence.support.some(p=>["player_2","player_9"].includes(p.playerId)));
const halfIncompatible=JSON.parse(JSON.stringify(halfDuty));
halfIncompatible.phases.in_possession.forward_outlet={slotId:"slot-player_5",roleId:"linking_striker"};
assert.deepEqual(halfRun({phaseResponsibilityPlan:halfIncompatible}),halfOld);
const halfMirror=resolve({...restoreBase,lineupSnapshot:halfXI.map(p=>p.position==="RW"?{...p,matchScore:100}:p)},.99);
assert.equal(halfRun({timeline:[{segment:0,tacticalPhase:halfMirror}]}).evidence.halfspaceResponse.targetCorridor,"right_halfspace");
assert.deepEqual(halfRun({timeline:[]}),halfOld);
for(const patch of [{status:"breakthrough"},{side:"against"},{route:"crossing"},
  {evidence:{...halfPrior.evidence,cover:"unknown"}},
  {evidence:{...halfPrior.evidence,support:halfPrior.evidence.support.map((p,i)=>i===2?{...p,position:"RB"}:p)}}]){
  assert.deepEqual(halfRun({timeline:[{segment:0,tacticalPhase:{...halfPrior,...patch}}]}),halfOld);
}
assert.deepEqual(halfRun({timeline:[{segment:9,tacticalPhase:halfPrior}]}),halfOld);
assert.equal(halfRun({lineupSnapshot:halfXI.map(p=>p.position==="ST"?{...p,roleId:"unknown"}:p)}).evidence.halfspaceResponse,undefined);
assert.deepEqual(halfRun({opponent:{...halfBase.opponent,tacticalBehaviour:{...halfBase.opponent.tacticalBehaviour,ownDecoyThirdMan:{evidence:"unknown"}}}}),halfOld);
let halfDraws=0;
assert.deepEqual(resolveCompactBlockAttack(halfBase,{rng:()=>{halfDraws++;return 0;}}),halfOpen);
assert.equal(halfDraws,1);
assert.deepEqual(resolve(JSON.parse(JSON.stringify(halfBase)),0),halfOpen);
// Execute the previous wide failure with the clock, then choose the inside plan.
let halfSeed;
for(let i=0;i<3000;i++){
  const candidate={...restoreBase,lineupSnapshot:halfXI,id:"halfspace-"+i,events:[{},{}]};
  if(resolve(candidate,highPressPhaseRoll(candidate,"1:compact-block"))?.status==="repelled"){halfSeed=candidate;break;}
}
assert.ok(halfSeed);
const halfFirst=advanceMatchClock(halfSeed);
assert.equal(halfFirst.timeline[1].tacticalPhase.status,"repelled");
const halfNext=advanceMatchClock({...halfFirst,selectedTacticId:"central_possession_4231",tacticSnapshot:{id:"central_possession_4231"},causalHalfspaceResponseVersion:1});
assert.equal(halfNext.timeline[2].tacticalPhase.evidence.halfspaceResponse.sourceSegment,1);
assert.equal(halfNext.timeline[2].tacticalXg,undefined);
assert.deepEqual(halfNext.timeline[1],halfFirst.timeline[1]);
console.log("OK: halfspace response from prior flank, role fit, reserved duties and clock");


// Corridor account: actual phase participants, intended zone only.
// All opponent counts remain unknown rather than becoming artificial zeroes.
const spaceSession={...halfBase,causalTacticalSpaceVersion:1};
const halfSpaceAccount=resolveTacticalSpace(spaceSession,halfOpen);
assert.equal(halfSpaceAccount.targetCorridor,"left_halfspace");
assert.equal(halfSpaceAccount.segment,1);
assert.equal(halfSpaceAccount.sourceSegment,0);
assert.equal(halfSpaceAccount.physicalSpaceKnown,false);
assert.equal(halfSpaceAccount.corridors.length,5);
assert.equal(halfSpaceAccount.corridors.flatMap(c=>c.assignedPlayers).length,3);
assert.equal(halfSpaceAccount.unassignedPlayerIds.length,8);
assert.deepEqual(halfSpaceAccount.corridors.find(c=>c.id==="left_halfspace").assignedPlayers.map(p=>p.playerId),["player_3"]);
assert.ok(halfSpaceAccount.corridors.every(c=>c.actualOwnCount===null&&c.actualOpponentCount===null&&c.numericalBalance===null));
assert.equal(halfSpaceAccount.scoring,"existing_phase_only");
assert.equal(halfSpaceAccount.extraRandomDraws,0);
const widthSpaceAccount=resolveTacticalSpace({...restoreBase,causalTacticalSpaceVersion:1},restoreWide);
assert.equal(widthSpaceAccount.targetCorridor,"left_wide");
assert.deepEqual(widthSpaceAccount.corridors.find(c=>c.id==="left_wide").assignedPlayers.map(p=>p.playerId),["player_6","player_8"]);
const reservedSpace=resolveTacticalSpace({...spaceSession,phaseResponsibilityPlan:halfDuty},halfAssigned);
assert.deepEqual(reservedSpace.reservedDuties,{depthId:"player_9",screenId:"player_2"});
assert.ok(reservedSpace.unassignedPlayerIds.includes("player_9"));
assert.ok(reservedSpace.unassignedPlayerIds.includes("player_2"));
assert.equal(resolveTacticalSpace(halfBase,halfOpen),null);
assert.equal(resolveTacticalSpace(spaceSession,halfOld),null);
assert.equal(resolveTacticalSpace(spaceSession,{...halfOpen,status:"unknown"}),null);
assert.equal(resolveTacticalSpace({...spaceSession,timeline:[]},halfOpen),null);
assert.equal(resolveTacticalSpace({...spaceSession,lineupSnapshot:halfXI.map(p=>p.playerId==="player_3"?{...p,playerId:"substitute"}:p)},halfOpen),null);
assert.equal(resolveTacticalSpace(spaceSession,{...halfOpen,evidence:{...halfOpen.evidence,halfspaceResponse:{...halfOpen.evidence.halfspaceResponse,targetCorridor:"right_halfspace"}}}),null);
assert.equal(resolveTacticalSpace(spaceSession,{...halfOpen,evidence:{...halfOpen.evidence,halfspaceResponse:{...halfOpen.evidence.halfspaceResponse,depthId:"player_3"}}}),null);
assert.equal(resolveTacticalSpace(spaceSession,halfRun({},.99)).outcome,"repelled");
assert.deepEqual(resolveTacticalSpace(JSON.parse(JSON.stringify(spaceSession)),JSON.parse(JSON.stringify(halfOpen))),halfSpaceAccount);
// Same already-resolved clock phase: opt-in records the account only.
const spaceClockInput={...halfFirst,selectedTacticId:"central_possession_4231",tacticSnapshot:{id:"central_possession_4231"},causalHalfspaceResponseVersion:1};
const spaceRandom=Math.random;
try{
  Math.random=()=>.99;
  const spaceClockOld=advanceMatchClock(spaceClockInput);
  const spaceClockNew=advanceMatchClock({...spaceClockInput,causalTacticalSpaceVersion:1});
  const {tacticalSpace:spaceClockAccount,...spaceClockPeriod}=spaceClockNew.timeline[2];
  assert.equal(spaceClockAccount.targetCorridor,"left_halfspace");
  assert.deepEqual(spaceClockPeriod,spaceClockOld.timeline[2]);
  assert.deepEqual(spaceClockNew.minuteLog,spaceClockOld.minuteLog);
  assert.deepEqual(spaceClockNew.timeline.slice(0,2),spaceClockInput.timeline);
}finally{Math.random=spaceRandom;}
console.log("OK: five-corridor assignment account, unknown occupancy, no extra scoring");


// V2: attacker and defender arrivals at the same deadline. The scenario's
// counts are exposed in the corridor account without pretending to track.
const v2Arrivals=[{playerId:"player_6",arrivalSeconds:0},{playerId:"player_8",arrivalSeconds:3}];
const v2Fixture=(patch={})=>({...localFixture({attackerArrivals:v2Arrivals,...patch}),causalLocalSpaceVersion:1,causalTacticalSpaceVersion:1});
const v2Run=(patch={},draw=0)=>resolve(v2Fixture(patch),draw);
const v2Early=v2Run(),v2Late=v2Run({attackerArrivals:[v2Arrivals[0],{...v2Arrivals[1],arrivalSeconds:5}]});
assert.equal(v2Early.evidence.localWideOverload.attackers,2);
assert.equal(v2Late.evidence.localWideOverload.attackers,1);
assert.equal(v2Late.evidence.localWideOverload.corePairReady,false);
assert.equal(v2Late.evidence.localWideOverload.numericalState,"balanced");
assert.equal(v2Early.probability,late.probability);
assert.equal(v2Late.probability,onTime.probability);
assert.equal(v2Early.xgDeltaFor,v2Late.xgDeltaFor);
assert.equal(v2Early.xgDeltaAgainst,v2Late.xgDeltaAgainst);
assert.equal(v2Run({attackerArrivals:[v2Arrivals[0],{...v2Arrivals[1],arrivalSeconds:4}]}).probability,v2Early.probability);
assert.equal(v2Run({remainingLane:"covered"}).probability,v2Late.probability);
const v2ThreeLate=v2Run({attackerIds:third,attackerArrivals:[v2Arrivals[0],{...v2Arrivals[1],arrivalSeconds:5},{playerId:"player_3",arrivalSeconds:1}]});
assert.equal(v2ThreeLate.evidence.localWideOverload.numericalState,"overload");
assert.equal(v2ThreeLate.evidence.localWideOverload.corePairReady,false);
assert.equal(v2ThreeLate.probability,v2Late.probability);
const v2Balanced=v2Run({defenders:onTime.evidence.localWideOverload.defenders});
assert.equal(v2Balanced.evidence.localWideOverload.balanceRestored,true);
const v2NeverAhead=v2Run({attackerArrivals:[{...v2Arrivals[0],arrivalSeconds:4},{...v2Arrivals[1],arrivalSeconds:4}],defenders:onTime.evidence.localWideOverload.defenders});
assert.equal(v2NeverAhead.evidence.localWideOverload.balanceRestored,false);
for(const arrivals of [[],[v2Arrivals[0],v2Arrivals[0]],[v2Arrivals[0],{playerId:"player_2",arrivalSeconds:1}],
  [v2Arrivals[0],{...v2Arrivals[1],arrivalSeconds:NaN}]]){
  assert.deepEqual(v2Run({attackerArrivals:arrivals}),noLocal);
}
assert.deepEqual(resolve({...v2Fixture({}),causalLocalSpaceVersion:undefined},0),late);
const v2Account=resolveTacticalSpace(v2Fixture(),v2Early);
assert.equal(v2Account.version,2);
assert.equal(v2Account.targetCorridor,"left_wide");
assert.equal(v2Account.physicalSpaceKnown,false);
const v2Numbers=v2Account.corridors.find(c=>c.id==="left_wide").localNumbers;
assert.equal(v2Numbers.difference,1);
assert.equal(v2Numbers.numericalState,"overload");
assert.deepEqual(v2Numbers.readyDefenderScenarioIds,["d1"]);
assert.deepEqual(v2Numbers.lateDefenderScenarioIds,["d2"]);
assert.ok(v2Account.corridors.every(c=>c.actualOwnCount===null&&c.actualOpponentCount===null&&c.numericalBalance===null));
assert.deepEqual(v2Account.reservedDuties,{depthId:"player_9",screenId:"player_2"});
assert.equal(resolveTacticalSpace(v2Fixture(),{...v2Early,evidence:{...v2Early.evidence,localWideOverload:{...v2Early.evidence.localWideOverload,readyDefenders:0}}}),null);
const v2Legacy=resolveTacticalSpace({...localFixture({}),causalLocalSpaceVersion:1,causalTacticalSpaceVersion:1},late);
assert.equal(v2Legacy.corridors.find(c=>c.id==="left_wide").localNumbers.attackerArrivals,null);
let v2Draws=0;
assert.deepEqual(resolveCompactBlockAttack(v2Fixture(),{rng:()=>{v2Draws++;return 0;}}),v2Early);
assert.equal(v2Draws,1);
assert.deepEqual(resolveTacticalSpace(JSON.parse(JSON.stringify(v2Fixture())),JSON.parse(JSON.stringify(v2Early))),v2Account);
const v2Clock=advanceMatchClock(v2Fixture()).timeline[0];
assert.equal(v2Clock.tacticalSpace.version,2);
assert.equal(v2Clock.tacticalSpace.targetCorridor,"left_wide");
assert.equal(v2Clock.tacticalXg,undefined);
console.log("OK: local space V2, attacker arrivals, core pair, numerical recovery and corridor account");


// Coordination: the existing local cover gate is relieved only when a
// compatible progressive pass is available. A support preference is not a
// second simulated event or proof of retained possession.
const passCue={basis:"authored_scenario",evidence:"supported",ballCarrierId:"player_6",receiverId:"player_8",
  releaseSeconds:2,runStartSeconds:1,orientation:"forward",pressure:"free",footLane:"open",spaceLane:"open",supportLane:"covered"};
const passFixture=(p={},patch={})=>({...v2Fixture({...patch,passWindow:{...passCue,...p}}),causalLocalPassVersion:1});
const passRun=(p={},patch={},draw=0)=>resolve(passFixture(p,patch),draw);
const passSpace=passRun(),passFoot=passRun({releaseSeconds:3});
assert.equal(passSpace.evidence.localWideOverload.passWindow.choice,"into_space");
assert.equal(passFoot.evidence.localWideOverload.passWindow.choice,"to_feet");
assert.equal(passSpace.probability,v2Early.probability);
assert.equal(passFoot.probability,v2Early.probability);
const passHard=passRun({pressure:"hard"}),passBack=passRun({orientation:"backwards"});
assert.equal(passHard.evidence.localWideOverload.passWindow.choice,"no_coordinated_pass");
assert.equal(passHard.probability,v2Late.probability);
assert.equal(passBack.probability,v2Late.probability);
assert.equal(passRun({runStartSeconds:2.5}).probability,v2Late.probability);
assert.equal(passRun({spaceLane:"covered"}).probability,v2Late.probability);
assert.equal(passRun({releaseSeconds:3,footLane:"covered"}).probability,v2Late.probability);
assert.equal(passRun({pressure:"light",orientation:"sideways"}).probability,v2Early.probability);
assert.equal(passRun({}, {remainingLane:"covered"}).probability,v2Late.probability);
assert.equal(passRun({}, {defenders:onTime.evidence.localWideOverload.defenders}).probability,v2Late.probability);
const passSupport=passRun({pressure:"hard",supportLane:"open"},{attackerIds:third,
  attackerArrivals:[...v2Arrivals,{playerId:"player_3",arrivalSeconds:1}]});
assert.equal(passSupport.evidence.localWideOverload.passWindow.choice,"support_preferred");
assert.equal(passSupport.evidence.localWideOverload.passWindow.supportId,"player_3");
assert.equal(passSupport.evidence.localWideOverload.coverPenalty,.18);
assert.equal(passRun({pressure:"hard",supportLane:"open"}).evidence.localWideOverload.passWindow.choice,"no_coordinated_pass");
assert.equal(passRun({}, {attackerArrivals:[{...v2Arrivals[0],arrivalSeconds:3},v2Arrivals[1]]}).evidence.localWideOverload.passWindow.carrierReady,false);
assert.equal(passSpace.xgDeltaFor,passHard.xgDeltaFor);
assert.equal(passSpace.xgDeltaAgainst,passHard.xgDeltaAgainst);
for(const p of [{evidence:"unknown"},{releaseSeconds:4},{runStartSeconds:5},{receiverId:"player_2"},{pressure:"unknown"}]){
  assert.deepEqual(passRun(p),noLocal);
}
assert.deepEqual(passRun({}, {attackerArrivals:undefined}),noLocal);
assert.deepEqual(resolve({...passFixture(),causalLocalPassVersion:undefined},0),v2Early);
const passAccount=resolveTacticalSpace(passFixture(),passSpace);
assert.deepEqual(passAccount.corridors.find(c=>c.id==="left_wide").localNumbers.passWindow,passSpace.evidence.localWideOverload.passWindow);
assert.equal(resolveTacticalSpace(passFixture(),{...passSpace,evidence:{...passSpace.evidence,localWideOverload:{...passSpace.evidence.localWideOverload,passWindow:{...passSpace.evidence.localWideOverload.passWindow,choice:"to_feet"}}}}),null);
let passDraws=0;
assert.deepEqual(resolveCompactBlockAttack(passFixture(),{rng:()=>{passDraws++;return 0;}}),passSpace);
assert.equal(passDraws,1);
assert.deepEqual(resolveTacticalSpace(JSON.parse(JSON.stringify(passFixture())),JSON.parse(JSON.stringify(passSpace))),passAccount);
const passClock=advanceMatchClock(passFixture()).timeline[0];
assert.equal(passClock.tacticalSpace.corridors.find(c=>c.id==="left_wide").localNumbers.passWindow.choice,"into_space");
assert.equal(passClock.tacticalXg,undefined);
console.log("OK: local pass coordination, timing, pressure, existing cover gate and clock");

// Fotballboka V11: information changes the actual local pass gate before
// chance generation, rather than adding a second xG modifier.
{
  const scan=(state="open",seconds=1,lane="space")=>({kind:"scan",actorId:"player_6",recipientId:"player_6",state,seconds,lane});
  const signal=(state="open",seconds=1,actorId="player_8",recipientId="player_6",lane="space")=>({kind:"signal",actorId,recipientId,state,seconds,lane});
  const info=events=>({information:{version:1,events}});
  const run=(events,p={},patch={},draw=0)=>passRun({...info(events),...p},patch,draw);
  const window=phase=>phase.evidence.localWideOverload.passWindow;
  const open=run([scan()]), unknown=run([]), earlySignal=run([signal()]);
  assert.equal(window(open).choice,"into_space");
  assert.equal(window(earlySignal).choice,"into_space");
  assert.equal(open.probability,passSpace.probability);
  assert.equal(earlySignal.probability,open.probability);
  assert.equal(window(unknown).choice,"no_coordinated_pass");
  assert.equal(unknown.probability,passHard.probability);
  assert.ok(open.probability>unknown.probability);
  for(const events of [[signal("open",2)],[signal("open",3)],[signal("open",1,"stranger")],
    [signal("open",1,"player_8","other")],[scan("covered")],[scan("unknown")],
    [scan("open",.5),scan("covered",1.5)],[scan("open",.5),signal("unknown",1.5)],
    [scan(),signal("covered")]]){
    const result=run(events);
    assert.equal(window(result).progressive,false);
    assert.equal(result.probability,unknown.probability);
  }
  const updated=run([scan("covered",.5),signal("open",1.5)]);
  assert.equal(window(updated).choice,"into_space");
  assert.equal(window(updated).information.lanes.space.seconds,1.5);
  assert.deepEqual(run([signal("open",1.5),scan("covered",.5)]),updated);
  assert.equal(window(run([scan(),signal("covered")])).information.lanes.space.conflict,true);
  assert.equal(window(run([scan(),signal("covered",2.5)])).choice,"into_space");
  assert.equal(window(run([signal()],{spaceLane:"covered"})).progressive,false);
  assert.equal(window(run([signal()],{orientation:"backwards"})).progressive,false);
  assert.equal(window(run([signal()],{pressure:"hard"})).progressive,false);
  assert.equal(window(run([scan("open",1,"foot")],{releaseSeconds:3})).choice,"to_feet");
  assert.equal(window(run([scan()],{releaseSeconds:3})).progressive,false);
  const supportPatch={attackerIds:third,attackerArrivals:[...v2Arrivals,{playerId:"player_3",arrivalSeconds:1}]};
  const support=run([signal("open",1.5,"player_3","player_6","support")],{pressure:"hard",supportLane:"open"},supportPatch);
  assert.equal(window(support).choice,"support_preferred");
  assert.equal(support.evidence.localWideOverload.coverPenalty,.18);
  assert.equal(window(run([signal("open",1.5,"player_8","player_6","support")],{pressure:"hard",supportLane:"open"},supportPatch)).choice,"no_coordinated_pass");
  const midpoint=(open.probability+unknown.probability)/2;
  assert.equal(run([signal()],{}, {},midpoint).status,"breakthrough");
  assert.equal(run([],{}, {},midpoint).status,"repelled");
  const fixture=passFixture(info([signal()]));
  let draws=0;
  assert.deepEqual(resolveCompactBlockAttack(fixture,{rng:()=>{draws++;return 0;}}),earlySignal);
  assert.equal(draws,1);
  const account=resolveTacticalSpace(fixture,earlySignal);
  assert.deepEqual(account.corridors.find(c=>c.id==="left_wide").localNumbers.passWindow,window(earlySignal));
  assert.deepEqual(resolveTacticalSpace(JSON.parse(JSON.stringify(fixture)),JSON.parse(JSON.stringify(earlySignal))),account);
  const clock=advanceMatchClock(fixture).timeline[0];
  assert.equal(clock.tacticalSpace.corridors.find(c=>c.id==="left_wide").localNumbers.passWindow.choice,"into_space");
  assert.equal(clock.tacticalXg,undefined);
  for(const invalid of [null,{version:2,events:[]},{version:1,events:[{...scan(),seconds:-1}]},
    {version:1,events:[{...scan(),state:"invalid"}]}]){
    assert.deepEqual(passRun({information:invalid}),noLocal);
  }
  assert.equal(window(passRun()).information,undefined);
  console.log("OK: Fotballboka V11 local perception, communication timing, conflict and existing phase ownership");
}


{
  // Every completed period gets a fresh assignment account, even without
  // specialist action. No empty corridor is claimed to be unmarked.
  const xi=[...lineup,{playerId:"second-cb",position:"CB",roleId:"role_CB",matchScore:76,matchFitKnown:true}]
    .map((p,i)=>({...p,slotId:"space-slot-"+i}));
  const s=session("wide_fast_433",{lineupSnapshot:xi,causalPeriodSpaceRegisterVersion:1});
  const initial=resolvePeriodSpaceRegister(s,null);
  assert.equal(initial.version,3);
  assert.equal(initial.players.length,11);
  assert.equal(initial.previousSegment,null);
  assert.equal(initial.planChanged,null);
  assert.equal(initial.corridors.reduce((n,c)=>n+c.ownAssignmentCount,0),11);
  assert.ok(initial.corridors.every(c=>c.availability==="unknown"&&c.actualOwnCount===null&&c.actualOpponentCount===null&&c.numericalBalance===null));
  assert.equal(initial.corridors.find(c=>c.id==="left_halfspace").ownAssignmentCount,0);
  assert.equal(initial.physicalSpaceKnown,false);
  assert.equal(initial.scoring,"none");
  assert.equal(initial.extraRandomDraws,0);
  const wing=xi.find(p=>p.position==="LW");
  const specialist={version:2,basis:"simulated_corridor_assignments_not_tracking",segment:0,planId:"wide_fast_433",physicalSpaceKnown:false,
    corridors:initial.corridors.map(c=>({id:c.id,assignedPlayers:c.id==="left_halfspace"?[
      {playerId:wing.playerId,position:wing.position,roleId:wing.roleId,duty:"inside_outlet"}]:[]}))};
  const moved=resolvePeriodSpaceRegister(s,specialist);
  assert.equal(moved.players.find(p=>p.playerId===wing.playerId).corridor,"left_halfspace");
  assert.equal(moved.players.find(p=>p.playerId===wing.playerId).nominalCorridor,"left_wide");
  assert.equal(moved.corridors.find(c=>c.id==="left_halfspace").specialistAssignmentCount,1);
  assert.equal(moved.corridors.reduce((n,c)=>n+c.ownAssignmentCount,0),11);
  const next={...s,timeline:[{spaceRegister:moved}]};
  const reset=resolvePeriodSpaceRegister(next,null);
  assert.equal(reset.previousSegment,0);
  assert.deepEqual(reset.changes,[{slotId:wing.slotId,playerId:wing.playerId,
    fromCorridor:"left_halfspace",toCorridor:"left_wide",kind:"assignment_changed"}]);
  assert.equal(reset.planChanged,false);
  const switched=resolvePeriodSpaceRegister({...next,activePlanSnapshot:{id:"target_man_focus"}},null);
  assert.equal(switched.planChanged,true);
  assert.equal(switched.planId,"target_man_focus");
  const replaced=resolvePeriodSpaceRegister({...next,lineupSnapshot:xi.map(p=>p===wing?{...p,playerId:"reserve-wing"}:p)},null);
  assert.deepEqual(replaced.changes,[{slotId:wing.slotId,playerId:"reserve-wing",previousPlayerId:wing.playerId,kind:"player_replaced"}]);
  assert.ok(!replaced.players.some(p=>p.playerId===wing.playerId));
  const unknown=resolvePeriodSpaceRegister({...s,lineupSnapshot:xi.map(p=>p===wing?{...p,position:"WB"}:p)},null);
  assert.deepEqual(unknown.unknownPlayerIds,[wing.playerId]);
  assert.equal(unknown.corridors.reduce((n,c)=>n+c.ownAssignmentCount,0),10);
  for(const invalid of [{...specialist,segment:1},{...specialist,planId:"other"},
    {...specialist,corridors:specialist.corridors.map(c=>c.id==="left_halfspace"?{...c,assignedPlayers:[...c.assignedPlayers,...c.assignedPlayers]}:c)}]){
    assert.deepEqual(resolvePeriodSpaceRegister(s,invalid),initial);
  }
  for(const invalid of [{...s,causalPeriodSpaceRegisterVersion:undefined},
    {...s,lineupSnapshot:xi.slice(0,9)},{...s,lineupSnapshot:[...xi,xi[0]]},
    {...s,lineupSnapshot:xi.map(p=>p===wing?{...p,slotId:xi[0].slotId}:p)}]){
    assert.equal(resolvePeriodSpaceRegister(invalid,null),null);
  }
  assert.deepEqual(resolvePeriodSpaceRegister(JSON.parse(JSON.stringify(next)),null),reset);
  assert.equal(resolvePeriodSpaceRegister({...next,timeline:[{spaceRegister:{...moved,segment:8}}]},null).previousSegment,null);
  const originalRandom=Math.random;
  try{
    Math.random=()=>.99;
    const legacy=advanceMatchClock({...s,causalPeriodSpaceRegisterVersion:undefined});
    const played=advanceMatchClock(s);
    const {spaceRegister,...withoutRegister}=played.timeline[0];
    assert.deepEqual(withoutRegister,legacy.timeline[0]);
    assert.equal(spaceRegister.version,3);
    assert.equal(spaceRegister.segment,0);
    assert.equal(spaceRegister.players.length,11);
    assert.deepEqual(played.minuteLog,legacy.minuteLog);
    assert.deepEqual(played.score,legacy.score);
    assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(s))).timeline[0],played.timeline[0]);
  }finally{Math.random=originalRandom}
  console.log("OK: period space register, unknown opponent, replacement, plan changes, no scoring effect");
}

{
  // Evaluate only freshly validated local scenario evidence, not nominal counts.
  const scenario=(patch={})=>({...v2Fixture(patch),causalPeriodSpaceRegisterVersion:1,causalPeriodSpaceEvaluationVersion:1});
  const evaluate=(s,p=resolve(s,0))=>resolvePeriodSpaceEvaluation(s,p);
  const s=scenario(),p=resolve(s,0),good=evaluate(s,p);
  const corridor=a=>a.corridors.find(c=>c.id==="left_wide");
  assert.equal(good.corridors.length,5);
  assert.equal(corridor(good).state,"attack_candidate");
  assert.equal(good.recommendation.action,"consider_progression");
  assert.equal(good.recommendation.passExecuted,false);
  assert.equal(good.recommendation.validForSegment,0);
  assert.equal(good.recommendation.coordinatedPassChoice,null);
  assert.equal(corridor(good).scenarioAttackers,2);
  assert.equal(corridor(good).scenarioDefenders,1);
  assert.equal(corridor(good).deadlineSeconds,4);
  assert.equal(good.corridors.filter(c=>c.state==="unknown").length,4);
  assert.deepEqual(good.restDefence,{depthId:"player_9",screenId:"player_2",
    action:"preserve_reserved_duties",actualCoverKnown:false});
  assert.equal(good.automaticallyExecuted,false);
  assert.equal(good.extraRandomDraws,0);
  assert.equal(good.scoring,"none");
  for(const [patch,state,reason] of [
    [{remainingLane:"covered"},"covered","remaining_lane_covered"],
    [{attackerArrivals:[v2Arrivals[0],{...v2Arrivals[1],arrivalSeconds:5}]},"not_ready","core_pair_late"],
    [{defenders:onTime.evidence.localWideOverload.defenders},"contested","no_local_numerical_advantage"],
    [{defenders:[{scenarioId:"d1",arrivalSeconds:0},{scenarioId:"d2",arrivalSeconds:0},{scenarioId:"d3",arrivalSeconds:0}]},"contested","no_local_numerical_advantage"]
  ]){
    const result=evaluate(scenario(patch));
    assert.equal(corridor(result).state,state);
    assert.equal(result.recommendation.reason,reason);
    assert.notEqual(result.recommendation.action,"consider_progression");
  }
  const noTiming={...localFixture({}),causalLocalSpaceVersion:1,causalTacticalSpaceVersion:1,
    causalPeriodSpaceRegisterVersion:1,causalPeriodSpaceEvaluationVersion:1};
  const untimed=evaluate(noTiming);
  assert.equal(corridor(untimed).state,"unknown");
  assert.equal(untimed.recommendation,null);
  const neutral=evaluate(s,null);
  assert.ok(neutral.corridors.every(c=>c.state==="unknown"&&c.scenarioAttackers===null));
  assert.equal(neutral.recommendation,null);
  assert.equal(neutral.restDefence,null);
  const stale=evaluate({...s,timeline:[{spaceEvaluation:good}]},p);
  assert.equal(stale.recommendation,null);
  assert.equal(stale.segment,1);
  const altered={...p,evidence:{...p.evidence,localWideOverload:{...p.evidence.localWideOverload,readyDefenders:0}}};
  assert.equal(evaluate(s,altered).recommendation,null);
  assert.equal(evaluate({...s,causalPeriodSpaceEvaluationVersion:undefined},p),null);
  assert.equal(evaluate({...s,causalPeriodSpaceRegisterVersion:undefined},p),null);
  assert.deepEqual(evaluate(JSON.parse(JSON.stringify(s)),JSON.parse(JSON.stringify(p))),good);
  assert.equal(good.physicalSpaceKnown,false);
  const before=JSON.stringify(s);
  evaluate(s,p);
  assert.equal(JSON.stringify(s),before);
  const previousRandom=Math.random;
  try{
    Math.random=()=>.99;
    const withAdvice=advanceMatchClock(s),legacy=advanceMatchClock({...s,causalPeriodSpaceEvaluationVersion:undefined});
    const {spaceEvaluation,...period}=withAdvice.timeline[0];
    assert.equal(spaceEvaluation.recommendation.action,"consider_progression");
    assert.deepEqual(period,legacy.timeline[0]);
    assert.deepEqual(withAdvice.score,legacy.score);
    assert.deepEqual(withAdvice.minuteLog,legacy.minuteLog);
  }finally{Math.random=previousRandom}
  console.log("OK: current space evaluation, evidence gates, safe advisory, no scoring");
}


// Fotballboka V12: same creator, same role fit, different defender response.
// The dribble and release remain one existing specialist event and one draw.
{
  const xi=[...lineup,{playerId:"second-cb",position:"CB",roleId:"role_CB",matchScore:76,matchFitKnown:true}]
    .map(p=>p.playerId==="player_4"?{...p,roleId:"free_creator",sourcedCreativeSkills:["dribbling","vision"]}:
      p.playerId==="player_5"?{...p,matchScore:84}:p);
  const base=session("central_possession_4231",{lineupSnapshot:xi,causalSourcedCreativeBreakthroughVersion:1});
  const cue={basis:"authored_scenario",evidence:"supported",version:1,period:0,planId:"central_possession_4231",
    creatorId:"player_4",receiverId:"player_5",move:"feint",fakeSide:"left",exitSide:"right",
    defenderPolicy:"commit",feintSeconds:1,exitSeconds:2,releaseSeconds:3,
    reactionDelaySeconds:.5,recoverySeconds:1.5,supportArrivalSeconds:2.5,exitLane:"open",releaseLane:"open"};
  const fixture=(patch={})=>({...base,opponent:{...lowBlock,tacticalBehaviour:{creativeDribbleDuel:{...cue,...patch}}}});
  const run=(patch={},draw=0)=>resolve(fixture(patch),draw);
  const legacy=resolve(base,0), fooled=run(), held=run({defenderPolicy:"hold"}), recovered=run({recoverySeconds:.5});
  const duel=p=>p.evidence.dribbleDuel;
  assert.equal(fooled.route,"sourced_creative_breakthrough");
  assert.equal(duel(fooled).defenderResponse,"wrong_footed");
  assert.equal(duel(held).defenderResponse,"held_position");
  assert.equal(duel(recovered).defenderResponse,"recovered");
  assert.equal(duel(run({reactionDelaySeconds:2})).defenderResponse,"not_committed");
  assert.ok(fooled.probability>legacy.probability);
  assert.ok(legacy.probability>held.probability);
  assert.equal(recovered.probability,held.probability);
  assert.equal(run({move:"straight"}).probability,legacy.probability);
  assert.ok(run({move:"brake_feint"}).probability>legacy.probability);
  assert.ok(run({move:"brake_feint",defenderPolicy:"hold"}).probability<held.probability);
  const roll=(fooled.probability+held.probability)/2;
  assert.equal(run({},roll).status,"breakthrough");
  assert.equal(run({defenderPolicy:"hold"},roll).status,"release_contained");
  const blocked=run({exitLane:"covered"}),closed=run({releaseLane:"covered"}),late=run({supportArrivalSeconds:4});
  assert.equal(blocked.status,"dribble_contained");
  assert.equal(blocked.evidence.dribbleProbability,0);
  assert.equal(closed.status,"release_contained");
  assert.equal(late.status,"release_contained");
  for(const p of [blocked,closed,late]){
    assert.equal(p.probability,0);
    assert.equal(p.xgDeltaFor,0);
    assert.equal(p.side,null);
  }
  assert.equal(duel(late).supportReady,false);
  assert.equal(fooled.xgDeltaFor,legacy.xgDeltaFor);
  for(const patch of [{evidence:"unknown"},{period:1},{creatorId:"unknown"},{receiverId:"player_3"},
    {move:"invalid"},{fakeSide:"right"},{releaseSeconds:1},{reactionDelaySeconds:-1}]){
    assert.deepEqual(run(patch),legacy);
  }
  const noSkill={...fixture(),lineupSnapshot:xi.map(p=>p.playerId==="player_4"?{...p,sourcedCreativeSkills:[]}:p)};
  assert.equal(resolve(noSkill,0).route,"wall_pass");
  let draws=0;
  assert.deepEqual(resolveCompactBlockAttack(fixture(),{rng:()=>{draws++;return 0}}),fooled);
  assert.equal(draws,1);
  assert.deepEqual(resolve(JSON.parse(JSON.stringify(fixture())),0),fooled);
  const chance=annotateCompactBlockChances([{side:"for",quality:.1}],fooled)[0];
  assert.equal(chance.tacticalMoment.kind,"sourced_creative_breakthrough");
  assert.equal(chance.tacticalMoment.xgDelta,fooled.xgDeltaFor);
  assert.equal(annotateCompactBlockChances([{side:"for",quality:.1}],late)[0].tacticalMoment,undefined);
  console.log("OK: Fotballboka V12 creative dribble, defender response, timing, release and one phase");
}
