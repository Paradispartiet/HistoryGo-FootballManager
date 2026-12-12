import { resolveOwnPressAgainstOpponent } from "../src/football-matchday-own-press-v6.js";
import { applyPhaseResponsibilityPlan, resolveActivePhaseResponsibilities, resolvePhaseRegainSupport } from "../src/football-matchday-phase-responsibilities.js";
// Deterministic v6 turnover -> counterpress -> rest-defence integration checks.
import assert from "node:assert/strict";
import { resolveTurnoverTransition } from "../src/football-matchday-turnover-v6.js";
import { highPressPhaseRoll, resolveHighPressBuildUp, annotateHighPressBuildUpChances }
  from "../src/football-matchday-high-press-v6.js";
import { advanceMatchClock, finalizeMatchdaySession, createMatchReport, summarizePhaseResponsibilityReview }
  from "../src/football-matchday-engine.js";

const pl = (playerId, position, matchScore = 72) => ({
  playerId, position, roleId: "role_" + playerId, matchFitKnown: true, matchScore
});
const lineup = [pl("gk", "GK"), pl("cb", "CB"), pl("dm", "DM"),
  pl("am", "AM"), pl("rb", "RB"), pl("st", "ST")];
const opponent = {
  id: "high_press_opponent", strength: 74,
  matchupStyles: ["high_press"], defensiveStructure: 66,
  pressResistance: 62, transitionThreat: 78
};
function session(options = {}) {
  return {
    id: "test-transition",
    version: 2,
    causalTransitionsVersion: 1,
    selectedTacticId: "patient_build_up",
    tacticSnapshot: { id: "patient_build_up" },
    lineupSnapshot: lineup,
    opponent,
    teamFitSnapshot: {
      historicalScore: 65,
      tacticalProfile: { teamScore: 73, balanceScore: 70,
        buildUpScore: 75, pressScore: 74, restDefenseScore: 72,
        depthScore: 73, widthScore: 70, relationshipScore: 70 }
    },
    strengthSnapshot: { finalStrength: 73, modifiers: { missing: 0 } },
    planMatchup: { edge: 1.5 }, events: [], timeline: [],
    score: { for: 0, against: 0 }, minuteLog: [],
    decisions: [], planChanges: [], substitutions: [],
    ...options
  };
}
const buildUp = {
  situation: "high_press_vs_build_up", status: "turnover",
  side: "against", planId: "patient_build_up", route: "third_man",
  steps: [{ action: "Tredjemann blir stengt", result: "blocked" }],
  xgDeltaAgainst: 0.12, xgDeltaFor: 0,
  cause: "Oppbyggingen stopper."
};
const direct = (first, cover) => resolveTurnoverTransition(session(), buildUp, {
  firstPassRoll: () => first, coverRoll: () => cover
});
const regained = direct(0.99, 0);
const held = direct(0, 0);
const counter = direct(0, 0.99);
assert.deepEqual([regained.outcome, held.outcome, counter.outcome],
  ["regained", "contained", "counterattack"]);
assert.deepEqual([regained.xgDeltaAgainst, held.xgDeltaAgainst, counter.xgDeltaAgainst],
  [0, 0.02, 0.14], "one terminal risk replaces, never adds to, preliminary turnover risk");
for (const event of [regained, held, counter]) {
  assert.equal(event.steps.length, 5);
  assert.equal(event.evidence.cover.length, 2);
  assert.ok(event.probabilities.firstForwardPass >= 0.12);
  assert.ok(event.probabilities.defensiveContainment <= 0.88);
}
assert.equal(regained.steps[1].result, "intercepted");
assert.equal(regained.steps[3].result, "not_reached");
assert.equal(held.steps[3].result, "contained");
assert.equal(counter.steps[4].result, "chance_window");

assert.equal(resolveTurnoverTransition(session(), { ...buildUp, status: "breakthrough" }), null);
assert.equal(resolveTurnoverTransition(session({ causalTransitionsVersion: undefined }), buildUp), null,
  "legacy ongoing save remains on previous model");
assert.equal(resolveTurnoverTransition(session({ opponent: { ...opponent, transitionThreat: undefined } }), buildUp), null);
assert.equal(resolveTurnoverTransition(session({ teamFitSnapshot: {
  historicalScore: 65, tacticalProfile: {
    ...session().teamFitSnapshot.tacticalProfile, restDefenseScore: null
  }
} }), buildUp), null);
assert.equal(resolveTurnoverTransition(session({ lineupSnapshot: lineup.map(p =>
  p.position === "CB" ? { ...p, matchFitKnown: false } : p) }), buildUp), null);

const poorCover = session({ lineupSnapshot: lineup.map(p =>
  ["cb", "dm"].includes(p.playerId) ? { ...p, matchScore: 42 } : p) });
const poor = resolveTurnoverTransition(poorCover, buildUp, { firstPassRoll: () => 0, coverRoll: () => 0 });
assert.ok(held.probabilities.defensiveContainment > poor.probabilities.defensiveContainment,
  "same shape, different CB/midfield pairing must matter");

const lowThreat = resolveTurnoverTransition(session({ opponent: { ...opponent, transitionThreat: 40 } }),
  buildUp, { firstPassRoll: () => 0, coverRoll: () => 0 });
assert.ok(counter.probabilities.firstForwardPass > lowThreat.probabilities.firstForwardPass);
assert.ok(counter.probabilities.defensiveContainment < lowThreat.probabilities.defensiveContainment);

const chances = [{ side: "for", quality: 0.12 }, { side: "against", quality: 0.14 }];
for (const result of [regained, held]) {
  assert.equal(annotateHighPressBuildUpChances(chances, { ...buildUp, transition: result }), chances,
    "no counterattack chance attribution when press recovers or rest defence holds");
}
const annotated = annotateHighPressBuildUpChances(chances, {
  ...buildUp, transition: counter, xgDeltaAgainst: counter.xgDeltaAgainst
});
assert.equal(annotated.length, 2);
assert.equal(annotated.filter(c => c.tacticalMoment).length, 1);
assert.equal(annotated[1].tacticalMoment.kind, "counterattack");
assert.equal(annotated[1].tacticalMoment.steps.length, 6);

function findScenario(outcome) {
  for (let n = 0; n < 3000; n += 1) {
    const scenario = session({ id: "v6-transition-scenario-" + n });
    const phase = resolveHighPressBuildUp(scenario, {
      rng: () => highPressPhaseRoll(scenario, 0)
    });
    if (phase?.status !== "turnover") continue;
    const transition = resolveTurnoverTransition(scenario, phase, {
      firstPassRoll: () => highPressPhaseRoll(scenario, "0:forward-pass"),
      coverRoll: () => highPressPhaseRoll(scenario, "0:rest-defence")
    });
    if (transition?.outcome === outcome) return scenario;
  }
  throw new Error("No deterministic scenario found for " + outcome);
}
const random = Math.random;
try {
  // Shot conversion is irrelevant to the tested tactical causal chain.
  Math.random = () => 0.99;
  for (const [outcome, contribution] of [
    ["regained", 0], ["contained", 0.02], ["counterattack", 0.14]
  ]) {
    const seed = findScenario(outcome);
    const match = advanceMatchClock(seed);
    const period = match.timeline[0];
    assert.equal(period.tacticalPhase?.transition?.outcome, outcome);
    assert.equal(period.tacticalPhase.transition.xgDeltaAgainst, contribution);
    const delta = Math.round((period.expectedGoals.against -
      period.baselineExpectedGoals.against) * 100) / 100;
    assert.equal(delta, period.tacticalPhase.xgDeltaAgainst,
      "period xG equals precisely one outcome after rounding");
    assert.equal(period.tacticalXg, undefined,
      "old plan-edge contribution is absent when v6 resolves the period");
    assert.equal(match.minuteLog.length, period.chances,
      "no phantom shot or goal from an intercepted first pass");
    assert.equal(match.minuteLog.some(e => e.tacticalMoment?.kind === "counterattack"),
      outcome === "counterattack", "only real chances get counterattack annotation");
    assert.equal(advanceMatchClock(match), match);
    const replay = advanceMatchClock(JSON.parse(JSON.stringify(seed)));
    assert.deepEqual(replay.timeline[0].tacticalPhase, period.tacticalPhase,
      "the same match/period must replay the same tactical outcome");
    const result = finalizeMatchdaySession(match);
    assert.equal(result.expectedGoals.against, period.expectedGoals.against);
  }
  // The same newly created model with absent evidence must still use the old
  // preliminary turnover risk rather than fabricate the missing player trait.
  const seed = findScenario("counterattack");
  const noData = { ...seed, opponent: { ...seed.opponent, transitionThreat: undefined } };
  const old = advanceMatchClock(noData);
  assert.equal(old.timeline[0].tacticalPhase.transition, undefined);
  const previousSave = advanceMatchClock({ ...seed, causalTransitionsVersion: undefined });
  assert.equal(previousSave.timeline[0].tacticalPhase.transition, undefined);
} finally {
  Math.random = random;
}
console.log("OK: causal turnover/first pass/counterpress/rest-defence across three outcomes");

// Fotballboka 2.0 – pressure choice following one existing build-up loss.
const defensiveXI=[...lineup,pl("lb","LB"),pl("cb2","CB",65),pl("cm","CM",65),pl("lw","LW"),pl("rw","RW")];
const defensiveCue={basis:"authored_scenario",evidence:"supported",period:0,route:"third_man",
  pressureAccess:"immediate",supportAccess:"ready",depthCover:"ready",
  opponentOutlet:"completed_if_unpressed",firstDefenderId:"am",depthPlayerId:"cb",
  midfieldPlayerId:"dm",recoveringPlayerId:null,recoveryArrival:"not_required"};
const defensiveFixture=(patch={},changes={})=>session({
  lineupSnapshot:defensiveXI,causalDefensiveTransitionChoiceVersion:1,
  opponent:{...opponent,tacticalBehaviour:{ownDefensiveTransition:{...defensiveCue,...patch}}},...changes});
const delayedCue={pressureAccess:"delay_only",supportAccess:"not_ready",depthCover:"exposed",
  recoveringPlayerId:"dm",recoveryArrival:"before_next_action"};
const fallenCue={...delayedCue,pressureAccess:"none"};
const lateCue={...delayedCue,recoveryArrival:"after_next_action"};
const defensiveRun=(patch,first=.99,second=0,changes={})=>resolveTurnoverTransition(
  defensiveFixture(patch,changes),buildUp,{firstPassRoll:()=>first,coverRoll:()=>second});
const pressNew=defensiveRun({});
assert.equal(pressNew.evidence.defensiveTransitionChoice.choice,"counterpress");
assert.equal(pressNew.outcome,"regained");
assert.equal(pressNew.xgDeltaAgainst,0);
const delayNew=defensiveRun(delayedCue);
assert.equal(delayNew.evidence.defensiveTransitionChoice.choice,"delay");
assert.equal(delayNew.outcome,"contained");
assert.equal(delayNew.xgDeltaAgainst,.02);
assert.equal(delayNew.evidence.defensiveTransitionChoice.randomDraws,1);
assert.equal(delayNew.steps.some(step=>step.result==="regained"),false);
const fallNew=defensiveRun(fallenCue);
assert.equal(fallNew.evidence.defensiveTransitionChoice.choice,"fall");
assert.equal(fallNew.outcome,"contained");
assert.equal(fallNew.xgDeltaAgainst,.02);
const lateNew=defensiveRun(lateCue);
assert.equal(lateNew.evidence.defensiveTransitionChoice.choice,"fall");
assert.equal(lateNew.evidence.defensiveTransitionChoice.coverAvailable,false);
assert.equal(lateNew.outcome,"counterattack");
assert.equal(lateNew.xgDeltaAgainst,.14);
assert.equal(lateNew.evidence.defensiveTransitionChoice.randomDraws,0);
assert.equal(defensiveRun(delayedCue,.99,.99).outcome,"counterattack");
assert.equal(defensiveRun({...defensiveCue,supportAccess:"not_ready"}).evidence.defensiveTransitionChoice.choice,"fall");
let defensiveDraws=0;
const oneDefensive=resolveTurnoverTransition(defensiveFixture(delayedCue),buildUp,{
  firstPassRoll:()=>{throw Error("delay cannot draw interception")},
  coverRoll:()=>{defensiveDraws++;return 0}
});
assert.equal(defensiveDraws,1);
assert.equal(oneDefensive.xgDeltaAgainst,.02);
for(const s of [
  defensiveFixture({pressureAccess:"unknown"}),
  defensiveFixture({depthCover:"unknown"}),
  defensiveFixture({supportAccess:"unknown"}),
  defensiveFixture({opponentOutlet:"available"}),
  defensiveFixture({evidence:"unknown"}),
  defensiveFixture({period:1}),
  defensiveFixture({route:"direct"}),
  defensiveFixture({firstDefenderId:"cb"}),
  defensiveFixture({depthPlayerId:"cb2"}),
  defensiveFixture({...delayedCue,recoveringPlayerId:"absent"}),
  defensiveFixture({...delayedCue,recoveryArrival:"not_required"}),
  defensiveFixture({}, {lineupSnapshot:defensiveXI.slice(0,10)}),
  defensiveFixture({}, {lineupSnapshot:defensiveXI.map(p=>p.playerId==="am"?{...p,matchFitKnown:false}:p)})
]){
  const run=x=>resolveTurnoverTransition(x,buildUp,{firstPassRoll:()=>.99,coverRoll:()=>0});
  assert.deepEqual(run(s),run({...s,causalDefensiveTransitionChoiceVersion:undefined}));
}
assert.deepEqual(defensiveRun(delayedCue,.99,0,{causalDefensiveTransitionChoiceVersion:undefined}),
  defensiveRun(delayedCue,.99,0,{causalDefensiveTransitionChoiceVersion:undefined,opponent}));
assert.equal(resolveTurnoverTransition(defensiveFixture({}),{...buildUp,status:"breakthrough"}),null);
// Same real clock and seed; changing only explicitly modeled arrival time
// can remove the available cover gate. No second phase or added xG.
let defensiveSeed;
for(let i=0;i<3000;i++){
  const s=defensiveFixture(delayedCue,{id:"v2-defensive-transition-"+i});
  const p=resolveHighPressBuildUp(s,{rng:()=>highPressPhaseRoll(s,0)});
  if(p?.status==="turnover"&&typeof p.route==="string"){
    const x={...s,opponent:{...s.opponent,tacticalBehaviour:{ownDefensiveTransition:{
      ...defensiveCue,...delayedCue,route:p.route}}}};
    const t=resolveTurnoverTransition(x,p,{firstPassRoll:()=>highPressPhaseRoll(x,"0:forward-pass"),
      coverRoll:()=>highPressPhaseRoll(x,"0:rest-defence")});
    if(t?.outcome==="contained"){defensiveSeed=x;break;}
  }
}
assert.ok(defensiveSeed);
const defensiveLateSeed={...defensiveSeed,opponent:{...defensiveSeed.opponent,tacticalBehaviour:{
  ownDefensiveTransition:{...defensiveSeed.opponent.tacticalBehaviour.ownDefensiveTransition,
    recoveryArrival:"after_next_action"}}}};
const defensiveRandom=Math.random;
try{
  Math.random=()=>.99;
  for(const [s,outcome,price,choice] of [[defensiveSeed,"contained",.02,"delay"],
    [defensiveLateSeed,"counterattack",.14,"fall"]]){
    const played=advanceMatchClock(s),period=played.timeline[0];
    assert.equal(period.tacticalPhase.transition.outcome,outcome);
    assert.equal(period.tacticalPhase.transition.evidence.defensiveTransitionChoice.choice,choice);
    assert.equal(period.tacticalPhase.xgDeltaAgainst,price);
    assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,price);
    assert.equal(period.tacticalXg,undefined);
    assert.equal(played.minuteLog.length,period.chances);
    assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(s))).timeline[0].tacticalPhase,period.tacticalPhase);
  }
}finally{Math.random=defensiveRandom}
console.log("OK: defensive transition counterpress/delay/fall, recovery timing, old saves and single terminal price");

// Manager-authored phase responsibilities replace the default cover pair,
// without altering lineup selection or creating an additional phase.
const phaseXI=defensiveXI.map(p=>({...p,slotId:"slot-"+p.playerId}));
const phaseTask=playerId=>{const p=phaseXI.find(p=>p.playerId===playerId);return {slotId:p.slotId,roleId:p.roleId}};
const phasePlan={basis:"authored_phase_plan",evidence:"supported",planId:"patient_build_up",phases:{
  in_possession:{depth_cover:phaseTask("cb"),screen:phaseTask("dm"),forward_outlet:phaseTask("st")},
  defensive_transition:{depth_cover:phaseTask("cb2"),screen:phaseTask("dm"),first_pressure:phaseTask("st")},
  out_of_possession:{depth_cover:phaseTask("cb"),screen:phaseTask("cm"),first_pressure:phaseTask("am")},
  offensive_transition:{depth_cover:phaseTask("cb"),screen:phaseTask("dm"),forward_outlet:phaseTask("lw")}
}};
const phaseFixture=session({lineupSnapshot:phaseXI,causalPhaseResponsibilitiesVersion:1});
const phaseApplied=applyPhaseResponsibilityPlan(phaseFixture,phasePlan);
const phaseResolved=resolveActivePhaseResponsibilities(phaseApplied);
assert.equal(Object.keys(phaseResolved.phases).length,4);
assert.ok(phaseResolved.changes[0].changes.some(c=>c.playerId==="st"&&c.fromDuty==="forward_outlet"&&c.toDuty==="first_pressure"));
assert.equal(phaseResolved.phases.defensive_transition.depth_cover.playerId,"cb2");
assert.notEqual(phaseApplied.phaseResponsibilityPlan,phasePlan);
const phaseRun=s=>resolveTurnoverTransition(s,buildUp,{firstPassRoll:()=>0,coverRoll:()=>0});
const phaseLegacy=phaseRun(phaseFixture),phaseSelected=phaseRun(phaseApplied);
assert.equal(phaseSelected.evidence.cover[0].playerId,"cb2");
assert.equal(phaseSelected.evidence.phaseResponsibility.firstPressureId,"st");
assert.ok(phaseSelected.probabilities.defensiveContainment<phaseLegacy.probabilities.defensiveContainment);
assert.equal(phaseSelected.xgDeltaAgainst,.02);
const phaseSub={...phaseApplied,lineupSnapshot:phaseXI.map(p=>p.playerId==="cb2"?{...p,playerId:"new-cb"}:p)};
assert.equal(phaseRun(phaseSub).evidence.cover[0].playerId,"new-cb");
for(const s of [
  {...phaseApplied,activePlanSnapshot:{id:"another_plan"}},
  {...phaseApplied,causalPhaseResponsibilitiesVersion:undefined},
  {...phaseApplied,lineupSnapshot:phaseXI.map(p=>p.playerId==="cb2"?{...p,roleId:"other_role"}:p)},
  {...phaseApplied,lineupSnapshot:phaseXI.map(p=>p.playerId==="cb2"?{...p,matchFitKnown:false}:p)},
  {...phaseApplied,opponent:{...opponent,tacticalBehaviour:{ownDefensiveTransition:{
    depthPlayerId:"cb",midfieldPlayerId:"dm",firstDefenderId:"am"}}}}
]){
  assert.equal(phaseRun(s).evidence.phaseResponsibility,undefined);
}
assert.equal(applyPhaseResponsibilityPlan(phaseFixture,{...phasePlan,phases:{...phasePlan.phases,
  defensive_transition:{...phasePlan.phases.defensive_transition,first_pressure:phaseTask("dm")}}}),phaseFixture);
assert.equal(applyPhaseResponsibilityPlan(phaseApplied,null).phaseResponsibilityPlan,null);
assert.deepEqual(resolveActivePhaseResponsibilities(JSON.parse(JSON.stringify(phaseApplied))),phaseResolved);
let phaseSeed=null;
for(let i=0;i<3000;i++){
  const s={...phaseApplied,id:"phase-responsibility-"+i};
  if(resolveHighPressBuildUp(s,{rng:()=>highPressPhaseRoll(s,0)})?.status==="turnover"){phaseSeed=s;break;}
}
assert.ok(phaseSeed);
const phaseOriginalRandom=Math.random;
try{
  Math.random=()=>.99;
  const match=advanceMatchClock(phaseSeed),period=match.timeline[0];
  assert.equal(period.tacticalPhase.transition.evidence.phaseResponsibility.cover[0].playerId,"cb2");
  assert.equal(period.tacticalXg,undefined);
  assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,period.tacticalPhase.xgDeltaAgainst);
  assert.equal(match.minuteLog.length,period.chances);
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(phaseSeed))).timeline[0].tacticalPhase,period.tacticalPhase);
}finally{Math.random=phaseOriginalRandom}
console.log("OK: four phase responsibility plan, active slot handover, tactical switch invalidation and existing cover gate");

// Phase responsibility plan now drives existing collective press and the
// already-modeled release against a counterpress. No new phase or bonus.
const linkedXI=phaseXI.map(p=>p.playerId==="am"?{...p,matchScore:58}:p);
const linkedPlan=id=>({...phasePlan,planId:id,phases:{
  ...phasePlan.phases,
  out_of_possession:{depth_cover:phaseTask("cb2"),screen:phaseTask("cm"),first_pressure:phaseTask("st")},
  defensive_transition:{depth_cover:phaseTask("cb2"),screen:phaseTask("cm"),first_pressure:phaseTask("am")},
  offensive_transition:{depth_cover:phaseTask("cb"),screen:phaseTask("cm"),forward_outlet:phaseTask("am")}
}});
const linkedSession=(id,extra={})=>session({
  id:"linked-phase-"+id,selectedTacticId:id,tacticSnapshot:{id},
  lineupSnapshot:linkedXI,causalPressingVersion:1,causalPhaseResponsibilitiesVersion:1,
  causalRegainCounterpressVersion:1,phaseResponsibilityPlan:linkedPlan(id),
  opponent:{...opponent,styleTraits:{shortBuildUp:82,possessionControl:80,transitionThreat:78},
    tacticalBehaviour:{counterpressAfterLoss:"ball_near_collective"}},...extra
});
const linkedRun=s=>resolveOwnPressAgainstOpponent(s,{pressureRoll:()=>0,protectionRoll:()=>{throw Error("regain must not draw protection")}});
for(const [id,phaseName,first] of [["high_press_343","out_of_possession","st"],
  ["midfield_press_trap","out_of_possession","st"],["counter_press_recovery","defensive_transition","am"]]){
  const s=linkedSession(id),p=linkedRun(s),legacy=linkedRun({...s,phaseResponsibilityPlan:null});
  assert.equal(p.status,"regain");
  assert.equal(p.evidence.phaseResponsibility.phase,phaseName);
  assert.equal(p.evidence.support[0].playerId,first);
  assert.equal(p.evidence.support.at(-1).playerId,"cb2");
  assert.ok(p.probability<legacy.probability);
  assert.equal(p.evidence.regainCounterpress.phaseResponsibility.phase,"offensive_transition");
  assert.equal(p.evidence.regainCounterpress.support[0].playerId,"cm");
  assert.equal(p.evidence.regainCounterpress.support[2].playerId,"am");
  assert.ok(p.evidence.regainCounterpress.conditionalReleaseProbability<legacy.evidence.regainCounterpress.conditionalReleaseProbability);
  assert.equal(p.xgDeltaFor,legacy.xgDeltaFor);
  assert.equal(p.xgDeltaAgainst,legacy.xgDeltaAgainst);
  assert.equal(p.evidence.regainCounterpress.extraRandomDraws,0);
}
const linkedFront=linkedSession("high_press_343");
const linkedSub={...linkedFront,lineupSnapshot:linkedXI.map(p=>p.playerId==="cb2"?{...p,playerId:"new-cb2"}:p)};
assert.equal(linkedRun(linkedSub).evidence.support.at(-1).playerId,"new-cb2");
for(const s of [{...linkedFront,causalPhaseResponsibilitiesVersion:undefined},
  {...linkedFront,phaseResponsibilityPlan:{...linkedFront.phaseResponsibilityPlan,planId:"other"}},
  {...linkedFront,phaseResponsibilityPlan:{...linkedFront.phaseResponsibilityPlan,phases:{...linkedFront.phaseResponsibilityPlan.phases,
    out_of_possession:{depth_cover:phaseTask("cb"),screen:phaseTask("cm"),first_pressure:phaseTask("am")}}}}]){
  assert.equal(linkedRun(s).evidence.phaseResponsibility,undefined);
}
const linkedTiming={...linkedFront,opponent:{...linkedFront.opponent,tacticalBehaviour:{
  ...linkedFront.opponent.tacticalBehaviour,pressEscapeTiming:{}}}};
assert.equal(linkedRun(linkedTiming).evidence.phaseResponsibility,undefined);
const linkedConflict={...linkedFront,opponent:{...linkedFront.opponent,tacticalBehaviour:{
  ...linkedFront.opponent.tacticalBehaviour,ownRegainTransition:{supportPlayerId:"dm",runnerPlayerId:"st"}}}};
assert.equal(linkedRun(linkedConflict).evidence.regainCounterpress.phaseResponsibility,undefined);
const linkedRandom=Math.random;
try{
  Math.random=()=>.99;
  const s=linkedFront,played=advanceMatchClock(s),period=played.timeline[0];
  assert.equal(period.tacticalPhase.situation,"our_press_vs_opponent_build_up");
  assert.equal(period.tacticalPhase.evidence.phaseResponsibility.depthId,"cb2");
  assert.equal(period.tacticalXg,undefined);
  assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,period.tacticalPhase.xgDeltaAgainst);
  assert.equal(Math.round((period.expectedGoals.for-period.baselineExpectedGoals.for)*100)/100,period.tacticalPhase.xgDeltaFor);
  assert.equal(played.minuteLog.length,period.chances);
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(s))).timeline[0].tacticalPhase,period.tacticalPhase);
}finally{Math.random=linkedRandom}
console.log("OK: phase-assigned press and regain support, no additional xG, clock and fallback");

// Regain support may not consume a fullback assigned to rest defence.
const heldBackXI=linkedXI.map(p=>p.playerId==="rb"?{...p,matchScore:99}:p);
const heldBackPlan=linkedPlan("high_press_343");
heldBackPlan.phases.offensive_transition.depth_cover=phaseTask("rb");
const heldBackSession=linkedSession("high_press_343",{lineupSnapshot:heldBackXI,phaseResponsibilityPlan:heldBackPlan});
const regainGroups=[["DM","CM"],["LB","RB","WB","LW","RW"],["ST","AM"]];
const heldBackSupport=resolvePhaseRegainSupport(heldBackSession,regainGroups);
assert.equal(heldBackSupport.depthId,"rb");
assert.notEqual(heldBackSupport.widthSupportId,"rb");
assert.equal(new Set(heldBackSupport.players.map(p=>p.playerId)).size,3);
assert.ok(heldBackSupport.players.every(p=>p.playerId!=="rb"));
const heldBackEvent=linkedRun(heldBackSession);
const ordinaryEvent=linkedRun({...heldBackSession,phaseResponsibilityPlan:linkedPlan("high_press_343")});
assert.equal(ordinaryEvent.evidence.regainCounterpress.support[1].playerId,"rb");
assert.ok(heldBackEvent.evidence.regainCounterpress.support.every(p=>p.playerId!=="rb"));
assert.ok(heldBackEvent.evidence.regainCounterpress.conditionalReleaseProbability<
  ordinaryEvent.evidence.regainCounterpress.conditionalReleaseProbability);
assert.equal(heldBackEvent.evidence.regainCounterpress.extraRandomDraws,0);
assert.equal(heldBackEvent.xgDeltaFor,ordinaryEvent.xgDeltaFor);
assert.equal(heldBackEvent.xgDeltaAgainst,ordinaryEvent.xgDeltaAgainst);
assert.equal(resolvePhaseRegainSupport(heldBackSession,[["CM"],["RB"],["AM"]]),null);
const replacementBack={...heldBackSession,lineupSnapshot:heldBackXI.map(p=>p.playerId==="rb"?{...p,playerId:"reserve-rb"}:p)};
assert.equal(resolvePhaseRegainSupport(replacementBack,regainGroups).depthId,"reserve-rb");
assert.ok(resolvePhaseRegainSupport(replacementBack,regainGroups).players.every(p=>p.playerId!=="reserve-rb"));
console.log("OK: regain support preserves assigned depth cover, alternative width, slot handover and existing release gate");

// Planned cover transfers identify both players and slots, not observed runs.
const coverTransfer=phaseSelected.evidence.phaseResponsibility.plannedHandover;
assert.equal(coverTransfer.basis,"planned_duty_transfer_not_observed_movement");
assert.equal(coverTransfer.from,"in_possession");
assert.equal(coverTransfer.to,"defensive_transition");
const coverDuty=coverTransfer.duties.find(d=>d.duty==="depth_cover");
assert.equal(coverDuty.toPlayerId,"cb2");
assert.equal(coverDuty.fromPlayerId,phaseResolved.phases.in_possession.depth_cover.playerId);
assert.equal(coverDuty.toSlotId,phaseTask("cb2").slotId);
const linkedTransfer=linkedRun(linkedFront).evidence.regainCounterpress.phaseResponsibility.plannedHandover;
assert.equal(linkedTransfer.duties.find(d=>d.duty==="depth_cover").status,"reassigned");
assert.equal(linkedTransfer.duties.find(d=>d.duty==="depth_cover").fromPlayerId,"cb2");
assert.equal(linkedTransfer.duties.find(d=>d.duty==="depth_cover").toPlayerId,"cb");
assert.equal(linkedTransfer.duties.find(d=>d.duty==="screen").status,"retained");
assert.deepEqual(linkedRun(JSON.parse(JSON.stringify(linkedFront))).evidence.regainCounterpress.phaseResponsibility.plannedHandover,linkedTransfer);
assert.equal(resolvePhaseRegainSupport(replacementBack,regainGroups).plannedHandover.duties.find(d=>d.duty==="depth_cover").toPlayerId,"reserve-rb");
console.log("OK: explicit planned duty transfers in existing causal phases, with current lineup actors");

// Timed transfer: only explicitly authored arrival can close the existing cover gate.
const handoverCue={basis:"authored_scenario",evidence:"supported",period:0,route:"third_man",
  fromPlayerId:"cb",toPlayerId:"cb2",recognitionSeconds:1,movementSeconds:1,outletDeadlineSeconds:3};
const timedFixture=(patch={},extra={})=>({...phaseApplied,causalDefensiveTransitionChoiceVersion:1,
  opponent:{...opponent,tacticalBehaviour:{ownCoverHandover:{...handoverCue,...patch}}},...extra});
const earlyHandover=phaseRun(timedFixture());
assert.equal(earlyHandover.evidence.timedCoverHandover.coverAvailable,true);
assert.equal(earlyHandover.outcome,"contained");
assert.deepEqual(earlyHandover.probabilities,phaseSelected.probabilities);
let lateCoverDraws=0;
const lateHandover=resolveTurnoverTransition(timedFixture({movementSeconds:2}),buildUp,
  {firstPassRoll:()=>0,coverRoll:()=>{lateCoverDraws++;return 0}});
assert.equal(lateHandover.evidence.timedCoverHandover.coverAvailable,false);
assert.equal(lateHandover.outcome,"counterattack");
assert.equal(lateHandover.xgDeltaAgainst,.14);
assert.equal(lateHandover.probabilities.defensiveContainment,0);
assert.equal(lateCoverDraws,0);
const interceptedHandover=resolveTurnoverTransition(timedFixture({movementSeconds:3}),buildUp,
  {firstPassRoll:()=>.99,coverRoll:()=>{throw Error("intercepted pass must not draw cover")}});
assert.equal(interceptedHandover.outcome,"regained");
assert.equal(interceptedHandover.xgDeltaAgainst,0);
assert.equal(interceptedHandover.evidence.timedCoverHandover.gateReached,false);
for(const patch of [{route:"direct"},{period:1},{fromPlayerId:"rb"},{toPlayerId:"cb"},
  {movementSeconds:-1},{recognitionSeconds:NaN},{outletDeadlineSeconds:0},{evidence:"unknown"}]){
  assert.deepEqual(phaseRun(timedFixture(patch)),phaseSelected);
}
assert.deepEqual(phaseRun(timedFixture({}, {causalDefensiveTransitionChoiceVersion:undefined})),phaseSelected);
assert.deepEqual(phaseRun(JSON.parse(JSON.stringify(timedFixture()))),earlyHandover);
console.log("OK: timed planned cover transfer, early/late arrival, interception, no extra draw and invalid cue fallback");

// Explicit width bands qualify an otherwise timely planned cover transfer.
const spatialCue={basis:"authored_pitch_geometry",targetCorridor:"central",
  pitchWidthMeters:66,arrivalXMeters:33,coverRoleId:phaseTask("cb2").roleId};
const spatialFixture=(patch={},timing={})=>timedFixture({...timing,spatial:{...spatialCue,...patch}});
const centralCover=phaseRun(spatialFixture());
assert.equal(centralCover.evidence.timedCoverHandover.corridor.correctCorridor,true);
assert.equal(centralCover.outcome,"contained");
assert.deepEqual(centralCover.probabilities,earlyHandover.probabilities);
for(const [target,x] of [["left",11],["central",22],["central",33],["right",44],["right",66]]){
  const p=phaseRun(spatialFixture({targetCorridor:target,arrivalXMeters:x}));
  assert.equal(p.evidence.timedCoverHandover.corridor.arrivalCorridor,target);
  assert.equal(p.outcome,"contained");
}
let wrongCorridorDraws=0;
const wrongCorridor=resolveTurnoverTransition(spatialFixture({arrivalXMeters:55}),buildUp,
  {firstPassRoll:()=>0,coverRoll:()=>{wrongCorridorDraws++;return 0}});
assert.equal(wrongCorridor.evidence.timedCoverHandover.inTime,true);
assert.equal(wrongCorridor.evidence.timedCoverHandover.corridor.correctCorridor,false);
assert.equal(wrongCorridor.outcome,"counterattack");
assert.equal(wrongCorridor.xgDeltaAgainst,.14);
assert.equal(wrongCorridor.probabilities.firstForwardPass,centralCover.probabilities.firstForwardPass);
assert.equal(wrongCorridorDraws,0);
assert.ok(wrongCorridor.steps.some(s=>s.action.includes("feil korridor")));
assert.equal(phaseRun(spatialFixture({}, {movementSeconds:3})).outcome,"counterattack");
for(const patch of [{basis:"unknown"},{targetCorridor:"halfspace"},{coverRoleId:"other"},
  {arrivalXMeters:-1},{arrivalXMeters:67},{pitchWidthMeters:0}]){
  assert.deepEqual(phaseRun(spatialFixture(patch)),earlyHandover);
}
const spatialIntercept=resolveTurnoverTransition(spatialFixture({arrivalXMeters:55}),buildUp,
  {firstPassRoll:()=>.99,coverRoll:()=>{throw Error("interception ends chain")}});
assert.equal(spatialIntercept.outcome,"regained");
assert.equal(spatialIntercept.xgDeltaAgainst,0);
assert.deepEqual(phaseRun(JSON.parse(JSON.stringify(spatialFixture()))),centralCover);
console.log("OK: authored cover corridor, timing, role validation, boundary, fallback and single event");

// Coordinated shift requires both existing cover actors when explicitly modeled.
const screenCue={basis:"authored_scenario",evidence:"supported",playerId:"dm",
  recognitionSeconds:.5,movementSeconds:1,
  spatial:{basis:"authored_pitch_geometry",targetCorridor:"left",pitchWidthMeters:66,
    arrivalXMeters:11,coverRoleId:phaseTask("dm").roleId}};
const collectiveFixture=(patch={},depth={},timing={})=>spatialFixture(depth,
  {...timing,collectiveScreen:{...screenCue,...patch}});
const coordinated=phaseRun(collectiveFixture());
assert.equal(coordinated.outcome,"contained");
const coordinatedEvidence=coordinated.evidence.timedCoverHandover.collective;
assert.equal(coordinatedEvidence.screenPlayerId,"dm");
assert.equal(coordinatedEvidence.depthPlayerId,"cb2");
assert.equal(coordinatedEvidence.coverAvailable,true);
assert.deepEqual(coordinated.probabilities,centralCover.probabilities);
for(const patch of [{movementSeconds:3},{spatial:{...screenCue.spatial,arrivalXMeters:55}}]){
  let coverDraws=0;
  const p=resolveTurnoverTransition(collectiveFixture(patch),buildUp,
    {firstPassRoll:()=>0,coverRoll:()=>{coverDraws++;return 0}});
  assert.equal(p.outcome,"counterattack");
  assert.equal(p.evidence.timedCoverHandover.collective.depthReady,true);
  assert.equal(p.evidence.timedCoverHandover.collective.screenReady,false);
  assert.equal(p.xgDeltaAgainst,.14);
  assert.equal(coverDraws,0);
  assert.ok(p.steps.some(s=>s.action.includes("Midtbaneskjermen dekker ikke")));
}
assert.equal(phaseRun(collectiveFixture({}, {arrivalXMeters:55})).outcome,"counterattack");
assert.equal(phaseRun(collectiveFixture({}, {}, {movementSeconds:3})).outcome,"counterattack");
for(const patch of [{playerId:"cb2"},{evidence:"unknown"},{movementSeconds:-1},
  {spatial:{...screenCue.spatial,pitchWidthMeters:68}},
  {spatial:{...screenCue.spatial,coverRoleId:"other"}}]){
  assert.deepEqual(phaseRun(collectiveFixture(patch)),centralCover);
}
assert.deepEqual(phaseRun(collectiveFixture({}, {coverRoleId:"wrong"})),earlyHandover);
const collectiveIntercept=resolveTurnoverTransition(collectiveFixture({movementSeconds:3}),buildUp,
  {firstPassRoll:()=>.99,coverRoll:()=>{throw Error("interception ends chain")}});
assert.equal(collectiveIntercept.outcome,"regained");
assert.equal(collectiveIntercept.xgDeltaAgainst,0);
assert.deepEqual(phaseRun(JSON.parse(JSON.stringify(collectiveFixture()))),coordinated);
console.log("OK: collective screen and depth cover, correct corridor, common deadline and single gate");

// Both actors may reach their corridors but still leave an excessive gap.
const spacingCue={basis:"authored_cover_spacing",coordinateFrame:"defending_goal_y0_right_xmax",
  pitchLengthMeters:105,depthYMeters:25,screenYMeters:37,
  minVerticalGapMeters:5,maxVerticalGapMeters:18,maxHorizontalGapMeters:24};
const spacingFixture=(patch={},screen={},depth={})=>collectiveFixture(screen,depth,
  {localCoverSpacing:{...spacingCue,...patch}});
const compactPair=phaseRun(spacingFixture());
assert.equal(compactPair.outcome,"contained");
const compactEvidence=compactPair.evidence.timedCoverHandover.collective.spacing;
assert.equal(compactEvidence.verticalGapMeters,12);
assert.equal(compactEvidence.horizontalGapMeters,22);
assert.equal(compactEvidence.compact,true);
assert.deepEqual(compactPair.probabilities,coordinated.probabilities);
for(const patch of [{screenYMeters:50},{screenYMeters:25},{screenYMeters:20},
  {screenYMeters:27},{maxHorizontalGapMeters:21}]){
  let coverDraws=0;
  const p=resolveTurnoverTransition(spacingFixture(patch),buildUp,
    {firstPassRoll:()=>0,coverRoll:()=>{coverDraws++;return 0}});
  const e=p.evidence.timedCoverHandover.collective;
  assert.equal(e.depthReady,true);
  assert.equal(e.screenReady,true);
  assert.equal(e.spacing.compact,false);
  assert.equal(p.outcome,"counterattack");
  assert.equal(p.xgDeltaAgainst,.14);
  assert.equal(coverDraws,0);
}
for(const patch of [{screenYMeters:30},{screenYMeters:43},{maxHorizontalGapMeters:22}]){
  assert.equal(phaseRun(spacingFixture(patch)).outcome,"contained");
}
for(const patch of [{coordinateFrame:"unknown"},{pitchLengthMeters:0},{depthYMeters:-1},
  {screenYMeters:106},{minVerticalGapMeters:0},{maxVerticalGapMeters:4},{maxHorizontalGapMeters:67}]){
  assert.deepEqual(phaseRun(spacingFixture(patch)),coordinated);
}
const compactIntercept=resolveTurnoverTransition(spacingFixture({screenYMeters:50}),buildUp,
  {firstPassRoll:()=>.99,coverRoll:()=>{throw Error("interception ends chain")}});
assert.equal(compactIntercept.outcome,"regained");
assert.equal(compactIntercept.xgDeltaAgainst,0);
assert.deepEqual(phaseRun(JSON.parse(JSON.stringify(spacingFixture()))),compactPair);
console.log("OK: local pair spacing, vertical and horizontal gaps, depth order, fallback and single gate");

// The existing match report reads actual period evidence, never replays xG.
const reviewPeriod=t=>({tacticalPhase:{situation:"high_press_vs_build_up",transition:t}});
const reviewTimeline=[phaseSelected,lateHandover,wrongCorridor,compactIntercept,compactPair,
  phaseRun(collectiveFixture({movementSeconds:3})),phaseRun(spacingFixture({screenYMeters:50}))].map(reviewPeriod);
reviewTimeline.push({tacticalPhase:linkedRun(linkedFront)});
const reviewSnapshot=JSON.stringify(reviewTimeline);
const reviewLines=summarizePhaseResponsibilityReview(reviewTimeline);
assert.ok(reviewLines.some(l=>l.includes("7 perioder med avtalt sikring")&&l.includes("1 gjenvinning")));
assert.ok(reviewLines.some(l=>l.includes("1 sen dybdesikring")&&l.includes("1 feil dybdekorridor")&&
  l.includes("1 svikt i midtbaneskjerm")&&l.includes("1 brudd på avstandsavtalen")));
assert.ok(reviewLines.some(l=>l.includes("Faseansvar i press: 1")));
assert.ok(reviewLines.some(l=>l.includes("Faseansvar ved ballvinning: 1 av 1")));
assert.deepEqual(summarizePhaseResponsibilityReview([reviewPeriod(phaseLegacy)]),[]);
assert.deepEqual(summarizePhaseResponsibilityReview(undefined),[]);
assert.deepEqual(createMatchReport({analysis:["Eksisterende analyse"],timeline:reviewTimeline}).analysis,
  ["Eksisterende analyse",...reviewLines]);
assert.deepEqual(createMatchReport({timeline:reviewTimeline}).phaseResponsibilityReview,reviewLines);
assert.deepEqual(createMatchReport({analysis:["Eldre kamp"]}).analysis,["Eldre kamp"]);
assert.deepEqual(createMatchReport({analysis:["Eldre kamp"]}).phaseResponsibilityReview,[]);
assert.equal(JSON.stringify(reviewTimeline),reviewSnapshot);
console.log("OK: phase responsibility review from period evidence, one diagnostic per reached gate, legacy and no mutation");

// Dynamic rest defence: attacking departure, replacement and central protection.
const dynamicCue={basis:"authored_scenario",evidence:"supported",period:0,route:"third_man",
  flank:"left",lossSeconds:2,outletDeadlineSeconds:4,
  departures:[{playerId:"lb",fromCorridor:"left",departureSeconds:0,returnSeconds:5}],
  coverArrivals:[{playerId:"cb2",corridor:"central",arrivalSeconds:1},
    {playerId:"dm",corridor:"left",arrivalSeconds:3}]};
const dynamicFixture=(patch={},extra={})=>({...phaseApplied,causalDynamicRestDefenceVersion:1,
  opponent:{...opponent,tacticalBehaviour:{ownDynamicRestDefence:{...dynamicCue,...patch}}},...extra});
const dynamicRun=(patch={},extra={})=>phaseRun(dynamicFixture(patch,extra));
const dynamicEarly=dynamicRun();
assert.equal(dynamicEarly.outcome,"contained");
assert.deepEqual(dynamicEarly.probabilities,phaseSelected.probabilities);
assert.deepEqual(dynamicEarly.evidence.dynamicRestDefence.exposedAtLoss,["left"]);
assert.deepEqual(dynamicEarly.evidence.dynamicRestDefence.exposedAtOutlet,[]);
assert.equal(dynamicEarly.evidence.dynamicRestDefence.coverDraws,1);
assert.equal(dynamicEarly.evidence.dynamicRestDefence.extraRandomDraws,0);
for(const arrivals of [
  [{playerId:"cb2",corridor:"central",arrivalSeconds:1},{playerId:"dm",corridor:"left",arrivalSeconds:4}],
  [{playerId:"cb2",corridor:"left",arrivalSeconds:1},{playerId:"dm",corridor:"left",arrivalSeconds:3}],
  [{playerId:"cb2",corridor:"central",arrivalSeconds:1},{playerId:"dm",corridor:"central",arrivalSeconds:3}]
]){
  const p=resolveTurnoverTransition(dynamicFixture({coverArrivals:arrivals}),buildUp,
    {firstPassRoll:()=>0,coverRoll:()=>{throw Error("exposed cover must not draw")}});
  assert.equal(p.outcome,"counterattack");
  assert.equal(p.xgDeltaAgainst,.14);
  assert.equal(p.evidence.dynamicRestDefence.coverAvailable,false);
  assert.equal(p.evidence.dynamicRestDefence.coverDraws,0);
}
const dynamicLate={coverArrivals:[{playerId:"cb2",corridor:"central",arrivalSeconds:1},
  {playerId:"dm",corridor:"left",arrivalSeconds:4}]};
const dynamicIntercept=resolveTurnoverTransition(dynamicFixture(dynamicLate),buildUp,
  {firstPassRoll:()=>.99,coverRoll:()=>{throw Error("intercept ends chain")}});
assert.equal(dynamicIntercept.outcome,"regained");
assert.equal(dynamicIntercept.xgDeltaAgainst,0);
assert.equal(dynamicIntercept.evidence.dynamicRestDefence.gateReached,false);
const returningScreen={departures:[{playerId:"dm",fromCorridor:"left",departureSeconds:1,returnSeconds:3}]};
assert.equal(dynamicRun(returningScreen).outcome,"contained");
assert.deepEqual(dynamicRun({departures:[{...returningScreen.departures[0],returnSeconds:5}]}),phaseSelected);
for(const patch of [{period:1},{route:"direct"},{evidence:"unknown"},{flank:"right"},
  {outletDeadlineSeconds:2},{departures:[]},{departures:[{...dynamicCue.departures[0],playerId:"gk"}]},
  {departures:[{...dynamicCue.departures[0],departureSeconds:3}]},
  {departures:[...dynamicCue.departures,...dynamicCue.departures]},
  {coverArrivals:[dynamicCue.coverArrivals[0],dynamicCue.coverArrivals[0]]},
  {coverArrivals:[dynamicCue.coverArrivals[0],{...dynamicCue.coverArrivals[1],arrivalSeconds:NaN}]}]){
  assert.deepEqual(dynamicRun(patch),phaseSelected);
}
assert.deepEqual(dynamicRun({}, {causalDynamicRestDefenceVersion:undefined}),phaseSelected);
assert.deepEqual(dynamicRun({}, {phaseResponsibilityPlan:null}),phaseLegacy);
assert.deepEqual(phaseRun(JSON.parse(JSON.stringify(dynamicFixture()))),dynamicEarly);
const mirrored=dynamicRun({flank:"right",departures:[{...dynamicCue.departures[0],playerId:"rb",fromCorridor:"right"}],
  coverArrivals:[dynamicCue.coverArrivals[0],{...dynamicCue.coverArrivals[1],corridor:"right"}]});
assert.equal(mirrored.outcome,"contained");
assert.deepEqual(mirrored.evidence.dynamicRestDefence.exposedAtLoss,["right"]);
let dynamicSeed=null;
for(let i=0;i<3000;i++){
  const s=dynamicFixture({}, {id:"dynamic-rest-defence-"+i});
  const p=resolveHighPressBuildUp(s,{rng:()=>highPressPhaseRoll(s,0)});
  if(p?.status!=="turnover")continue;
  const x=dynamicFixture({route:p.route},{id:s.id});
  const t=resolveTurnoverTransition(x,p,{firstPassRoll:()=>highPressPhaseRoll(x,"0:forward-pass"),
    coverRoll:()=>highPressPhaseRoll(x,"0:rest-defence")});
  if(t?.outcome==="contained"){dynamicSeed={id:s.id,route:p.route};break;}
}
assert.ok(dynamicSeed);
const dynamicRandom=Math.random;
try{
  Math.random=()=>.99;
  for(const [patch,outcome,price] of [[{},"contained",.02],[dynamicLate,"counterattack",.14]]){
    const s=dynamicFixture({...patch,route:dynamicSeed.route},{id:dynamicSeed.id});
    const played=advanceMatchClock(s),period=played.timeline[0];
    assert.equal(period.tacticalPhase.transition.outcome,outcome);
    assert.equal(period.tacticalPhase.transition.evidence.dynamicRestDefence.gateReached,true);
    assert.equal(period.tacticalPhase.xgDeltaAgainst,price);
    assert.equal(Math.round((period.expectedGoals.against-period.baselineExpectedGoals.against)*100)/100,price);
    assert.equal(period.tacticalXg,undefined);
    assert.equal(played.minuteLog.length,period.chances);
    assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(s))).timeline[0].tacticalPhase,period.tacticalPhase);
  }
}finally{Math.random=dynamicRandom}
console.log("OK: dynamic rest defence, attacking departure, central and flank cover, clock and single risk");


// Fotballboka V16: the existing transition cover gate uses the active
// reduced unit, not a fictitious replacement or an extra goal modifier.
{
  const reduced=(dismissedIds,extra={})=>({...phaseApplied,causalUnderloadDutiesVersion:1,
    lineupSnapshot:phaseXI.filter(p=>!dismissedIds.includes(p.playerId)),
    underloadScenario:{basis:"authored_scenario",evidence:"supported",dismissalConfirmed:true,
      fromSegment:0,priorLineup:phaseXI,dismissedIds},...extra});
  const six=reduced(["dm"]),forward=reduced(["st"]),stopper=reduced(["cb2"]);
  const a=resolveActivePhaseResponsibilities(six),b=resolveActivePhaseResponsibilities(forward);
  assert.equal(a.underload.activeCount,10);
  assert.equal(a.phases.defensive_transition.screen.playerId,"cm");
  assert.equal(a.phases.defensive_transition.first_pressure.playerId,"st");
  assert.equal(b.phases.defensive_transition.screen.playerId,"dm");
  assert.notEqual(b.phases.defensive_transition.first_pressure.playerId,"st");
  assert.notEqual(resolveActivePhaseResponsibilities(stopper).phases.defensive_transition.depth_cover.playerId,"cb2");
  for(const [s,p] of [[six,a],[forward,b]]){
    for(const phase of Object.values(p.phases)){
      const ids=Object.values(phase).map(x=>x.playerId);
      assert.equal(new Set(ids).size,3);
      assert.ok(ids.every(id=>s.lineupSnapshot.some(x=>x.playerId===id)));
    }
    assert.deepEqual(resolveActivePhaseResponsibilities(JSON.parse(JSON.stringify(s))),p);
  }
  const actual=phaseRun(six);
  assert.equal(actual.evidence.phaseResponsibility.cover[1].playerId,"cm");
  assert.equal(actual.evidence.phaseResponsibility.firstPressureId,"st");
  assert.equal(actual.xgDeltaAgainst,.02);
  assert.equal(phaseRun(forward).evidence.phaseResponsibility.cover[1].playerId,"dm");
  assert.equal(resolveActivePhaseResponsibilities({...six,causalUnderloadDutiesVersion:undefined}),null);
  assert.equal(resolveActivePhaseResponsibilities({...six,underloadScenario:{...six.underloadScenario,dismissalConfirmed:false}}),null);
  assert.equal(resolveActivePhaseResponsibilities({...six,underloadScenario:{...six.underloadScenario,fromSegment:1}}),null);
  assert.equal(resolveActivePhaseResponsibilities({...six,underloadScenario:{...six.underloadScenario,dismissedIds:["st"]}}),null);
  assert.equal(resolveActivePhaseResponsibilities(reduced(["dm","cm"])),null);
  assert.equal(resolveActivePhaseResponsibilities(reduced(["gk"])),null);
  assert.deepEqual(resolveActivePhaseResponsibilities(phaseApplied),phaseResolved);
  console.log("OK: Fotballboka V16 reduced phase duties, active IDs, no replacement, existing transition");
}
