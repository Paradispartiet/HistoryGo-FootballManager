import { resolveFinishingDuel, createDuelChance } from "../src/football-matchday-finishing-duel.js";
import { resolveLeagueLinkMarking } from "../src/football-matchday-link-marking.js";
import { qualifyLinkRestDefence, resolveLinkRestDefence } from "../src/football-matchday-link-rest-defence.js";
import { resolveLinkTransitionChoice } from "../src/football-matchday-link-transition-choice.js";
import { resolveTurnoverTransition } from "../src/football-matchday-turnover-v6.js";
import { resolvePenaltyPhase, createPenaltyChance } from "../src/football-matchday-penalty.js";
import { createLeagueOpponentReactionCue } from "../src/football-matchday-league-reaction-pilot.js";
import { confirmedLeagueWindowClosure, previewHighPressBuildUp } from "../src/football-matchday-high-press-v6.js";
import { resolveLeagueRetainedRestart } from "../src/football-matchday-retained-restart.js";
import { createLeaguePassSequence, resolveLeaguePassSequence } from "../src/football-matchday-pass-sequence.js";
import { intersectsMovingFeedBand, qualifyLeagueFirstFeed } from "../src/football-matchday-first-feed-geometry.js";
import { advanceMatchClockBlock, currentMatchMinute, logMatchMoment } from "../src/football-matchday-engine.js";
import { opponentPressWorkload } from "../src/football-matchday-high-press-v6.js";
import { openPlayChanceBudget, dedicatedShotPeriod } from "../src/football-match-clock-chances.js";
import { allocateOpenPlayXg, reportClockXg } from "../src/football-match-clock-xg.js";
import { buildMatchClockSchedule, nextMatchClockBlock } from "../src/football-match-clock-schedule.js";
// Focused deterministic regression for matchday v6's first playable situation.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sourcedAerialSkillsForPlayer, sourcedHoldUpSkillsForPlayer, sourcedReceivingSkillsForPlayer, createLineupSnapshot } from "../src/football-player-stats.js";
import { resolveHighPressBuildUp, annotateHighPressBuildUpChances, highPressPhaseRoll }
  from "../src/football-matchday-high-press-v6.js";
import { advanceMatchClock, applyMatchPlanChange, createLeaguePressEscapePolicy, finalizeMatchdaySession, evaluateAutonomousPressEscapePlan }
  from "../src/football-matchday-engine.js";

const highPress = {
  id: "high_press_opponent",
  strength: 74,
  defensiveStructure: 66,
  transitionThreat: 76,
  pressResistance: 62,
  matchupStyles: ["high_press"]
};
const player = (playerId, position, matchScore = 74, known = true) => ({
  playerId, position, roleId: "test_" + position.toLowerCase(),
  matchScore, matchFitKnown: known
});
const lineup = [
  player("gk", "GK"), player("cb", "CB"), player("dm", "DM"),
  player("cm", "CM"), player("am", "AM"), player("lb", "LB"),
  player("rb", "RB"), player("st", "ST")
];
function session(overrides = {}) {
  return {
    selectedFormationId: "same_433",
    selectedTacticId: "patient_build_up",
    tacticSnapshot: { id: "patient_build_up" },
    lineupSnapshot: lineup,
    opponent: highPress,
    teamFitSnapshot: {
      historicalScore: 65,
      tacticalProfile: {
        buildUpScore: 75, balanceScore: 73, widthScore: 71,
        depthScore: 72, restDefenseScore: 68,
        pressScore: 65, relationshipScore: 65, teamScore: 75
      }
    },
    strengthSnapshot: { finalStrength: 72, modifiers: { missing: 0 } },
    planMatchup: { edge: 1.5 },
    events: [], timeline: [], decisions: [], substitutions: [],
    planChanges: [], minuteLog: [], score: { for: 0, against: 0 },
    ...overrides
  };
}
function withProfile(changes, other = {}) {
  const s = session(other);
  return { ...s, teamFitSnapshot: {
    ...s.teamFitSnapshot,
    tacticalProfile: { ...s.teamFitSnapshot.tacticalProfile, ...changes }
  }};
}

const positive = resolveHighPressBuildUp(session(), { rng: () => 0.01 });
assert.equal(positive.route, "third_man");
assert.equal(positive.status, "breakthrough");
assert.equal(positive.steps.length, 4);
assert.equal(positive.evidence.support.length, 4);
assert.equal(positive.xgDeltaFor, 0.12);
assert.equal(positive.xgDeltaAgainst, -0.02);

const turnover = resolveHighPressBuildUp(session(), { rng: () => 0.99 });
assert.equal(turnover.status, "turnover");
assert.equal(turnover.xgDeltaFor, 0);
assert.equal(turnover.xgDeltaAgainst, 0.04);
assert.equal(turnover.steps.filter(x => x.result === "blocked").length, 1);

const exposed = resolveHighPressBuildUp(withProfile({ restDefenseScore: 40 }), { rng: () => 0.99 });
assert.equal(exposed.xgDeltaAgainst, 0.12, "weak rest defence exposes turnovers");

const better = resolveHighPressBuildUp(session(), { rng: () => 0.5 });
const worse = resolveHighPressBuildUp(session({ lineupSnapshot: lineup.map(x => ({
  ...x, matchScore: x.playerId === "gk" || x.playerId === "cb" ||
    x.playerId === "dm" || x.playerId === "am" ? 45 : x.matchScore
})) }), { rng: () => 0.5 });
assert.ok(better.probability > worse.probability, "same formation, different players");

const covered = resolveHighPressBuildUp(session({ opponent: {
  ...highPress,
  tacticalBehaviour: { pressCoordination: "collective", passingLaneCover: "central" }
}}), { rng: () => 0.5 });
assert.ok(covered.probability < better.probability);
assert.equal(covered.evidence.laneCover, "central");

// A real league profile, not an invented opponent: the source-backed 2024
// Brann style is passed through by the app's league opponent snapshot.
const leagueProfiles = JSON.parse(readFileSync(
  new URL("../data/football_league_club_profiles.json", import.meta.url), "utf8"
)).profiles;
const brann = leagueProfiles.find(profile => profile.clubId === "brann");
assert.ok(brann, "Brann league profile must exist");
assert.equal(brann.tacticalBehaviourEvidence?.era, "2024");
assert.ok(brann.tacticalBehaviourEvidence?.sources?.length >= 2);
const brannOpponent = { ...brann, id: brann.clubId, name: "Brann", strength: 74 };
const { tacticalBehaviour: _cover, ...unknownBrann } = brannOpponent;
const brannKnown = resolveHighPressBuildUp(session({ opponent: brannOpponent }), { rng: () => 0.42 });
const brannUnknown = resolveHighPressBuildUp(session({ opponent: unknownBrann }), { rng: () => 0.42 });
assert.equal(brannUnknown.evidence.laneCover, "unknown");
assert.equal(brannKnown.evidence.laneCover, "central");
assert.equal(brannKnown.evidence.coordination, "collective");
assert.equal(brannUnknown.probability, 0.525);
assert.equal(brannKnown.probability, 0.325);
assert.equal(brannUnknown.status, "breakthrough");
assert.equal(brannKnown.status, "turnover");
assert.equal(brannUnknown.xgDeltaFor, 0.12);
assert.equal(brannKnown.xgDeltaFor, 0);
assert.equal(brannKnown.xgDeltaAgainst, 0.04);
assert.equal(brannKnown.steps[2].result, "blocked");
assert.equal(resolveHighPressBuildUp(session({ opponent: brannOpponent }), { rng: () => 0.01 }).status, "breakthrough",
  "central coverage reduces probability but does not make success impossible");
const widePlan = { selectedTacticId: "switching_play", tacticSnapshot: { id: "switching_play" } };
const wideKnown = resolveHighPressBuildUp(session({ ...widePlan, opponent: brannOpponent }), { rng: () => 0.42 });
const wideUnknown = resolveHighPressBuildUp(session({ ...widePlan, opponent: unknownBrann }), { rng: () => 0.42 });
assert.equal(wideKnown.probability, wideUnknown.probability,
  "central coverage must not penalize the wide route or grant a bonus");
const rosenborg = leagueProfiles.find(profile => profile.clubId === "rosenborg");
assert.equal(rosenborg.tacticalBehaviourEvidence?.era, "1994–1999");
const rbkOpponent = { ...rosenborg, id: rosenborg.clubId, name: "Rosenborg", strength: 74 };
const { tacticalBehaviour: _rbkCover, ...unknownRbk } = rbkOpponent;
const rbkKnown = resolveHighPressBuildUp(session({ opponent: rbkOpponent }), { rng: () => 0.42 });
const rbkUnknown = resolveHighPressBuildUp(session({ opponent: unknownRbk }), { rng: () => 0.42 });
assert.equal(rbkKnown.evidence.laneCover, "central");
assert.equal(rbkKnown.evidence.coordination, "collective");
assert.equal(rbkUnknown.evidence.laneCover, "unknown");
assert.equal(rbkUnknown.probability, 0.585);
assert.equal(rbkKnown.probability, 0.385);
assert.equal(rbkUnknown.status, "breakthrough");
assert.equal(rbkKnown.status, "turnover");
assert.equal(rbkKnown.xgDeltaAgainst, 0.04);
assert.equal(rbkKnown.xgDeltaFor, 0);
assert.equal(rbkUnknown.xgDeltaFor, 0.12);
assert.equal(resolveHighPressBuildUp(session({ opponent: rbkOpponent }), { rng: () => 0.01 }).status, "breakthrough");
assert.ok(rbkKnown.probability > brannKnown.probability, "different club pressure remains meaningful");
assert.equal(
  resolveHighPressBuildUp(session({ ...widePlan, opponent: rbkOpponent }), { rng: () => 0.42 }).probability,
  resolveHighPressBuildUp(session({ ...widePlan, opponent: unknownRbk }), { rng: () => 0.42 }).probability
);
const godset = leagueProfiles.find(profile => profile.clubId === "stromsgodset");
assert.equal(godset.tacticalBehaviourEvidence?.era, "2011–2014");
assert.ok(godset.tacticalBehaviourEvidence?.sources?.length >= 2);
const godsetOpponent = { ...godset, id: godset.clubId, name: "Strømsgodset", strength: 74 };
const { tacticalBehaviour: _godsetCover, ...unknownGodset } = godsetOpponent;
const godsetKnown = resolveHighPressBuildUp(session({ opponent: godsetOpponent }), { rng: () => 0.42 });
const godsetUnknown = resolveHighPressBuildUp(session({ opponent: unknownGodset }), { rng: () => 0.42 });
assert.equal(godsetKnown.evidence.laneCover, "central");
assert.equal(godsetKnown.evidence.coordination, "collective");
assert.equal(godsetUnknown.evidence.laneCover, "unknown");
assert.equal(godsetUnknown.probability, 0.546);
assert.equal(godsetKnown.probability, 0.346);
assert.equal(godsetUnknown.status, "breakthrough");
assert.equal(godsetKnown.status, "turnover");
assert.equal(godsetKnown.xgDeltaAgainst, 0.04);
assert.equal(godsetKnown.xgDeltaFor, 0);
assert.equal(godsetUnknown.xgDeltaFor, 0.12);
assert.equal(resolveHighPressBuildUp(session({ opponent: godsetOpponent }), { rng: () => 0.01 }).status, "breakthrough");
assert.ok(brannKnown.probability < godsetKnown.probability && godsetKnown.probability < rbkKnown.probability);
assert.equal(
  resolveHighPressBuildUp(session({ ...widePlan, opponent: godsetOpponent }), { rng: () => 0.42 }).probability,
  resolveHighPressBuildUp(session({ ...widePlan, opponent: unknownGodset }), { rng: () => 0.42 }).probability
);
const undocumented = leagueProfiles.find(profile => profile.clubId === "valerenga" && !profile.tacticalBehaviour);
if (undocumented) {
  const phase = resolveHighPressBuildUp(session({ opponent: { ...undocumented, id: undocumented.clubId } }), { rng: () => 0.42 });
  assert.equal(phase.evidence.laneCover, "unknown");
}

const missing = session({ lineupSnapshot: lineup.map((entry) =>
  entry.position === "DM" || entry.position === "CM" ? { ...entry, matchFitKnown: false } : entry
) });
assert.equal(resolveHighPressBuildUp(missing), null, "missing role fit must not become invented skill");
assert.equal(resolveHighPressBuildUp(withProfile({ buildUpScore: null })), null, "missing metric blocks v6");
assert.equal(resolveHighPressBuildUp(session({ opponent: { id: "low_block_opponent", styleTraits: {} } })), null);

const switching = resolveHighPressBuildUp(session({
  selectedTacticId: "switching_play", tacticSnapshot: { id: "switching_play" }
}), { rng: () => 0 });
assert.equal(switching.route, "switch_play");
const direct = resolveHighPressBuildUp(session({
  selectedTacticId: "direct_second_balls", tacticSnapshot: { id: "direct_second_balls" }
}), { rng: () => 0 });
assert.equal(direct.route, "direct_outlet");

const existing = [{ side: "for", quality: 0.1 }, { side: "against", quality: 0.2 }];
const attached = annotateHighPressBuildUpChances(existing, positive);
assert.equal(attached.length, existing.length, "no extra chance");
assert.equal(attached.filter(x => x.tacticalMoment).length, 1, "one event attached at most");
assert.equal(attached[0].tacticalMoment.xgDelta, 0.12);

const roll = Math.random;
try {
  Math.random = () => 0.01;
  const advanced = advanceMatchClock(session());
  const period = advanced.timeline[0];
  assert.equal(period.tacticalPhase.status, "breakthrough");
  assert.equal(period.tacticalXg, undefined, "legacy plan-edge is not re-applied");
  assert.equal(Math.round((period.expectedGoals.for - period.baselineExpectedGoals.for) * 100) / 100,
    period.tacticalPhase.xgDeltaFor);
  assert.equal(Math.round((period.expectedGoals.against - period.baselineExpectedGoals.against) * 100) / 100,
    period.tacticalPhase.xgDeltaAgainst);
  assert.equal(advanced.minuteLog.length, period.chances, "v6 adds no phantom chances");
  assert.equal(advanced.minuteLog.filter(x => x.tacticalMoment).length <= 1, true);
  assert.equal(advanced.score.for, advanced.minuteLog.filter(x => x.type === "goal" && x.side === "for").length);
  assert.equal(advanced.score.against, advanced.minuteLog.filter(x => x.type === "goal" && x.side === "against").length);
  assert.equal(advanceMatchClock(advanced), advanced, "completed clock is idempotent");

  // Same random draw and same XI: only the sourced league cover changes.
  Math.random = () => 0.42;
  const brannPeriodKnown = advanceMatchClock(session({ opponent: brannOpponent })).timeline[0];
  const brannPeriodUnknown = advanceMatchClock(session({ opponent: unknownBrann })).timeline[0];
  assert.equal(brannPeriodKnown.tacticalPhase.status, "turnover");
  assert.equal(brannPeriodUnknown.tacticalPhase.status, "breakthrough");
  assert.equal(brannPeriodKnown.tacticalPhase.xgDeltaFor, 0);
  assert.equal(brannPeriodUnknown.tacticalPhase.xgDeltaFor, 0.12);
  assert.equal(brannPeriodKnown.tacticalPhase.xgDeltaAgainst, 0.04);

  Math.random = () => 0.99;
  const failed = advanceMatchClock(session());
  assert.equal(failed.timeline[0].tacticalPhase.status, "turnover");
  assert.ok(failed.timeline[0].expectedGoals.against > failed.timeline[0].baselineExpectedGoals.against);

  const old = advanceMatchClock(session({ lineupSnapshot: lineup.map(({ matchFitKnown, ...entry }) => entry) }));
  assert.equal(old.timeline[0].tacticalPhase, undefined, "legacy save gets legacy model");

  // The match report must use the exact same period xG, not apply v6 again.
  const result = finalizeMatchdaySession(advanced);
  assert.equal(result.expectedGoals.for, period.expectedGoals.for);
  assert.equal(result.expectedGoals.against, period.expectedGoals.against);
} finally {
  Math.random = roll;
}
console.log("OK: v6 high-press/build-up causal chain, conservation, evidence and legacy fallback");

// Meeting-forward decision v1: real role IDs, known central cover from the
// league profile, complete XI; fixture players are synthetic for isolation.
const meetingXI = [
  {...player("gk","GK"),roleId:"line_keeper"},
  {...player("cb","CB"),roleId:"ball_playing_centre_back"},
  {...player("cb2","CB"),roleId:"duel_centre_back"},
  {...player("lb","LB"),roleId:"support_fullback"},
  {...player("rb","RB"),roleId:"support_fullback"},
  {...player("dm","DM"),roleId:"balancing_six"},
  {...player("cm","CM"),roleId:"box_to_box"},
  {...player("am","AM"),roleId:"classic_ten"},
  {...player("lw","LW"),roleId:"wide_dribbler"},
  {...player("rw","RW"),roleId:"inverted_winger"},
  {...player("st","ST"),roleId:"linking_striker"}
];
const meetingSession = session({causalMeetingForwardDecisionVersion:1,
  lineupSnapshot:meetingXI, opponent:brannOpponent});
let draws=0;
const meeting = resolveHighPressBuildUp(meetingSession,{rng:()=>{draws++;return .01;}});
assert.equal(draws,1);
assert.equal(meeting.evidence.meetingForward.choice,"wide_layoff");
assert.equal(meeting.evidence.meetingForward.forwardId,"st");
assert.equal(meeting.evidence.meetingForward.receiverId,"lw");
assert.equal(meeting.evidence.support.length,4);
assert.equal(new Set(meeting.evidence.support.map(p=>p.playerId)).size,4);
assert.equal(meeting.evidence.meetingForward.alternatives.length,2);
assert.equal(meeting.route,"third_man");
assert.equal(meeting.xgDeltaFor,.12);
assert.equal(meeting.xgDeltaAgainst,-.02);
const wideCover = {...brannOpponent,tacticalBehaviour:{pressCoordination:"collective",passingLaneCover:"wide"}};
const centralMeeting = resolveHighPressBuildUp({...meetingSession,opponent:wideCover},{rng:()=>.01});
assert.equal(centralMeeting.evidence.meetingForward.choice,"central_layoff");
const weakWide = resolveHighPressBuildUp({...meetingSession,lineupSnapshot:meetingXI.map(p=>p.playerId==="lw"?{...p,matchScore:10}:p)},{rng:()=>.01});
assert.equal(weakWide.evidence.meetingForward.choice,"central_layoff","covered central lane may still be best with poor wide fit");
const legacyMeeting = {...meetingSession,causalMeetingForwardDecisionVersion:undefined};
for(const fallback of [
  {...meetingSession,opponent:unknownBrann},
  {...meetingSession,lineupSnapshot:meetingXI.slice(0,10)},
  {...meetingSession,lineupSnapshot:meetingXI.map(p=>p.playerId==="st"?{...p,roleId:"advanced_forward"}:p)},
  {...meetingSession,lineupSnapshot:meetingXI.map(p=>p.playerId==="lw"?{...p,matchFitKnown:false}:p)},
  {...meetingSession,lineupSnapshot:meetingXI.map(p=>p.playerId==="lw"?{...p,playerId:"st"}:p)}
]){
  const {causalMeetingForwardDecisionVersion:_,...oldSession}=fallback;
  assert.deepEqual(resolveHighPressBuildUp(fallback,{rng:()=>.42}),resolveHighPressBuildUp(oldSession,{rng:()=>.42}));
}
assert.equal(resolveHighPressBuildUp(legacyMeeting,{rng:()=>.01}).evidence.meetingForward,undefined);
const failure=resolveHighPressBuildUp(meetingSession,{rng:()=>.99});
assert.equal(failure.status,"turnover");
assert.equal(failure.xgDeltaFor,0);
assert.equal(failure.xgDeltaAgainst,.04);
assert.equal(resolveHighPressBuildUp(meetingSession,{rng:()=>NaN}),null);
assert.equal(annotateHighPressBuildUpChances(existing,meeting).filter(x=>x.tacticalMoment).length,1);
try {
  Math.random=()=>.01;
  const period=advanceMatchClock(meetingSession).timeline[0];
  assert.equal(period.tacticalPhase.evidence.meetingForward.choice,"wide_layoff");
  assert.equal(Math.round((period.expectedGoals.for-period.baselineExpectedGoals.for)*100)/100,period.tacticalPhase.xgDeltaFor);
  assert.equal(period.tacticalXg,undefined);
} finally { Math.random=roll; }
console.log("OK: meeting-forward choice, known cover, role suitability, fallback and single-phase xG");


// v2: explicit high line and wide cover, sourced creative strengths, and a
// second striker with a real depth role. Synthetic fixture, not club history.
const turningXI = meetingXI.map(p => p.playerId === "st"
  ? {...p,matchScore:90,sourcedCreativeSkills:["dribbling","vision"]}
  : p.playerId === "am" ? {...p,position:"ST",roleId:"channel_runner",matchScore:95}
  : ["dm","cm"].includes(p.playerId) ? {...p,matchScore:45} : p);
const turningSession = {...meetingSession,causalMeetingForwardDecisionVersion:2,
  lineupSnapshot:turningXI,
  opponent:{...wideCover,styleTraits:{...wideCover.styleTraits,highLine:75}}};
let turnDraws=0;
const turning = resolveHighPressBuildUp(turningSession,{rng:()=>{turnDraws++;return .01;}});
assert.equal(turnDraws,1);
assert.equal(turning.evidence.meetingForward.version,2);
assert.equal(turning.evidence.meetingForward.choice,"turn_and_release");
assert.equal(turning.evidence.meetingForward.receiverId,"am");
assert.equal(turning.evidence.meetingForward.alternatives.length,3);
assert.equal(new Set(turning.evidence.support.map(p=>p.playerId)).size,4);
assert.equal(turning.xgDeltaFor,.12);
assert.equal(turning.xgDeltaAgainst,-.02);
assert.match(turning.cause,/vender/);
const turnFailure = resolveHighPressBuildUp(turningSession,{rng:()=>.99});
assert.equal(turnFailure.status,"turnover");
assert.equal(turnFailure.xgDeltaFor,0);
assert.equal(turnFailure.xgDeltaAgainst,.04);
assert.equal(turnFailure.steps[2].result,"blocked");
const turnLowFit={...turningSession,lineupSnapshot:turningXI.map(p=>p.playerId==="am"?{...p,matchScore:10}:p)};
assert.notEqual(resolveHighPressBuildUp(turnLowFit,{rng:()=>.01}).evidence.meetingForward.choice,"turn_and_release");
const turnFallbacks=[
  {...turningSession,lineupSnapshot:turningXI.map(p=>p.playerId==="st"?{...p,sourcedCreativeSkills:["vision"]}:p)},
  {...turningSession,lineupSnapshot:turningXI.map(p=>p.playerId==="am"?{...p,roleId:"box_striker"}:p)},
  {...turningSession,opponent:{...turningSession.opponent,styleTraits:{...turningSession.opponent.styleTraits,highLine:undefined}}},
  {...turningSession,opponent:{...turningSession.opponent,styleTraits:{...turningSession.opponent.styleTraits,highLine:61}}},
  {...turningSession,teamFitSnapshot:{...turningSession.teamFitSnapshot,tacticalProfile:{...turningSession.teamFitSnapshot.tacticalProfile,depthScore:null}}}
];
for(const noTurn of turnFallbacks){
  assert.deepEqual(resolveHighPressBuildUp(noTurn,{rng:()=>.42}),
    resolveHighPressBuildUp({...noTurn,causalMeetingForwardDecisionVersion:1},{rng:()=>.42}));
}
const centralTurn = resolveHighPressBuildUp({...turningSession,opponent:{...turningSession.opponent,
  tacticalBehaviour:{pressCoordination:"collective",passingLaneCover:"central"}}},{rng:()=>.01});
assert.notEqual(centralTurn.evidence.meetingForward.choice,"turn_and_release");
assert.equal(centralTurn.evidence.meetingForward.alternatives.find(a=>a.choice==="turn_and_release").coverPenalty,.25);
assert.equal(resolveHighPressBuildUp({...turningSession,causalMeetingForwardDecisionVersion:1},{rng:()=>.01}).evidence.meetingForward.alternatives.length,2);
try{
  Math.random=()=>.01;
  const turnPeriod=advanceMatchClock(turningSession).timeline[0];
  assert.equal(turnPeriod.tacticalPhase.evidence.meetingForward.choice,"turn_and_release");
  assert.equal(Math.round((turnPeriod.expectedGoals.for-turnPeriod.baselineExpectedGoals.for)*100)/100,turnPeriod.tacticalPhase.xgDeltaFor);
  assert.equal(turnPeriod.tacticalXg,undefined);
}finally{Math.random=roll;}
console.log("OK: meeting-forward v2 turn, depth role, known cover, legacy and single-phase xG");


// Direct flick-on: real Brann cover/line, synthetic two-striker XI.
const flickXI = meetingXI.map(p=>p.playerId==="st"
  ? {...p,matchScore:100,sourcedAerialSkills:["heading"]}
  : p.playerId==="am" ? {...p,position:"ST",roleId:"channel_runner",matchScore:100}
  : ["gk","cb"].includes(p.playerId) ? {...p,matchScore:100}
  : ["dm","cm"].includes(p.playerId) ? {...p,matchScore:10} : p);
const flickSession=session({selectedTacticId:"direct_second_balls",tacticSnapshot:{id:"direct_second_balls"},
  causalDirectFlickVersion:1,lineupSnapshot:flickXI,opponent:brannOpponent});
let flickDraws=0;
const flickPhase=resolveHighPressBuildUp(flickSession,{rng:()=>{flickDraws++;return .01;}});
assert.equal(flickDraws,1);
assert.equal(flickPhase.route,"direct_outlet");
assert.equal(flickPhase.evidence.directFlick.forwardId,"st");
assert.equal(flickPhase.evidence.directFlick.runnerId,"am");
assert.equal(flickPhase.evidence.support.length,4);
assert.equal(new Set(flickPhase.evidence.support.map(p=>p.playerId)).size,4);
assert.ok(flickPhase.evidence.directFlick.probability>flickPhase.evidence.directFlick.baselineProbability);
assert.equal(flickPhase.xgDeltaFor,.09);
assert.equal(flickPhase.xgDeltaAgainst,-.02);
assert.match(flickPhase.cause,/stusser/);
const flickFailure=resolveHighPressBuildUp(flickSession,{rng:()=>.99});
assert.equal(flickFailure.status,"turnover");
assert.equal(flickFailure.steps[2].result,"blocked");
assert.equal(flickFailure.xgDeltaFor,0);
assert.equal(flickFailure.xgDeltaAgainst,.04);
for(const other of [
  {...flickSession,lineupSnapshot:flickXI.map(p=>p.playerId==="st"?{...p,sourcedAerialSkills:[]}:p)},
  {...flickSession,lineupSnapshot:flickXI.map(p=>p.playerId==="am"?{...p,roleId:"box_striker"}:p)},
  {...flickSession,lineupSnapshot:flickXI.map(p=>["dm","cm"].includes(p.playerId)?{...p,matchScore:95}:p)},
  {...flickSession,opponent:unknownBrann},
  {...flickSession,opponent:{...brannOpponent,styleTraits:{...brannOpponent.styleTraits,highLine:undefined}}},
  {...flickSession,lineupSnapshot:flickXI.slice(0,10)},
  {...flickSession,selectedTacticId:"direct_counter_442",tacticSnapshot:{id:"direct_counter_442"}}
]){
  assert.deepEqual(resolveHighPressBuildUp(other,{rng:()=>.42}),
    resolveHighPressBuildUp({...other,causalDirectFlickVersion:undefined},{rng:()=>.42}));
}
const documentedHeader={id:"header",strengths:["heading"],attributes:{provenance:{heading:"belagt"}}};
assert.deepEqual(sourcedAerialSkillsForPlayer(documentedHeader),["heading"]);
assert.deepEqual(sourcedAerialSkillsForPlayer({...documentedHeader,attributes:{}}),[]);
assert.deepEqual(sourcedAerialSkillsForPlayer({...documentedHeader,strengths:[]}),[]);
assert.deepEqual(createLineupSnapshot({assignments:[{player:documentedHeader,slot:{position:"ST"},
  role:{id:"linking_striker"},fit:{matchScore:90}}]})[0].sourcedAerialSkills,["heading"]);
try{
  Math.random=()=>.01;
  const flickPeriod=advanceMatchClock(flickSession).timeline[0];
  assert.equal(flickPeriod.tacticalPhase.evidence.directFlick.runnerId,"am");
  assert.equal(Math.round((flickPeriod.expectedGoals.for-flickPeriod.baselineExpectedGoals.for)*100)/100,flickPeriod.tacticalPhase.xgDeltaFor);
  assert.equal(flickPeriod.tacticalXg,undefined);
}finally{Math.random=roll;}
console.log("OK: direct flick-on, heading provenance, alternative roles, legacy and single-phase xG");


// v3: patient build-up can retain possession rather than force a chance.
const retentionXI=meetingXI.map(p=>p.playerId==="st"?
  {...p,matchScore:90,sourcedHoldUpSkills:["hold_up_play"]}:
  p.playerId==="dm"?{...p,matchScore:90}:p.playerId==="lw"?{...p,matchScore:10}:p);
const retentionSession={...meetingSession,causalMeetingForwardDecisionVersion:3,
  lineupSnapshot:retentionXI,score:{for:1,against:0}};
let retainDraws=0;
const retained=resolveHighPressBuildUp(retentionSession,{rng:()=>{retainDraws++;return .01;}});
assert.equal(retainDraws,1);
assert.equal(retained.status,"retained");
assert.equal(retained.side,null);
assert.equal(retained.evidence.meetingForward.version,3);
assert.equal(retained.evidence.meetingForward.choice,"shield_and_recycle");
assert.equal(retained.evidence.meetingForward.receiverId,"dm");
assert.equal(retained.xgDeltaFor,0);
assert.equal(retained.xgDeltaAgainst,0);
assert.deepEqual(annotateHighPressBuildUpChances(existing,retained),existing);
const retainFailure=resolveHighPressBuildUp(retentionSession,{rng:()=>.99});
assert.equal(retainFailure.status,"turnover");
assert.equal(retainFailure.side,"against");
assert.equal(retainFailure.xgDeltaFor,0);
assert.equal(retainFailure.xgDeltaAgainst,.04);
assert.match(retainFailure.cause,/skjerming/);
for(const fallback of [
  {...retentionSession,score:{for:0,against:1}},
  {...retentionSession,score:undefined},
  {...retentionSession,lineupSnapshot:retentionXI.map(p=>p.playerId==="st"?{...p,sourcedHoldUpSkills:[]}:p)},
  {...retentionSession,lineupSnapshot:retentionXI.map(p=>["dm","cm"].includes(p.playerId)?{...p,roleId:"pressing_midfielder"}:p)},
  {...retentionSession,opponent:unknownBrann},
  {...retentionSession,selectedTacticId:"central_possession_4231",tacticSnapshot:{id:"central_possession_4231"}},
  {...retentionSession,lineupSnapshot:retentionXI.map(p=>p.playerId==="lw"?{...p,matchScore:100}:p)}
]){
  assert.deepEqual(resolveHighPressBuildUp(fallback,{rng:()=>.42}),
    resolveHighPressBuildUp({...fallback,causalMeetingForwardDecisionVersion:2},{rng:()=>.42}));
}
assert.equal(resolveHighPressBuildUp({...retentionSession,causalMeetingForwardDecisionVersion:2},{rng:()=>.01}).status,"breakthrough");
assert.deepEqual(sourcedHoldUpSkillsForPlayer({strengths:["hold_up_play"],attributes:{provenance:{hold_up_play:"belagt"}}}),["hold_up_play"]);
assert.deepEqual(sourcedHoldUpSkillsForPlayer({strengths:["hold_up_play"],attributes:{provenance:{}}}),[]);
try{
  Math.random=()=>.01;
  const period=advanceMatchClock(retentionSession).timeline[0];
  assert.equal(period.tacticalPhase.status,"retained");
  assert.equal(period.tacticalPhase.transition,undefined);
  assert.equal(period.expectedGoals.for,period.baselineExpectedGoals.for);
  assert.equal(period.expectedGoals.against,period.baselineExpectedGoals.against);
  assert.equal(period.tacticalXg,undefined);
}finally{Math.random=roll;}
console.log("OK: meeting-forward v3 retention, provenance, score, support and no extra xG");

// v4: common covered-feed mitigation, not a fabricated receiving angle.
const receivingXI=meetingXI.map(p=>p.playerId==="st"?{...p,sourcedReceivingSkills:["first_touch","game_reading"]}:p);
const receivingSession={...meetingSession,causalMeetingForwardDecisionVersion:4,lineupSnapshot:receivingXI};
let receivingDraws=0;
const received=resolveHighPressBuildUp(receivingSession,{rng:()=>{receivingDraws++;return .01;}});
const beforeReceiving=resolveHighPressBuildUp({...receivingSession,causalMeetingForwardDecisionVersion:3},{rng:()=>.01});
assert.equal(receivingDraws,1);
assert.equal(received.evidence.meetingForward.version,4);
assert.equal(received.evidence.meetingForward.receiving.coverRelief,.03);
assert.equal(received.evidence.meetingForward.alternatives.length,beforeReceiving.evidence.meetingForward.alternatives.length);
for(const candidate of received.evidence.meetingForward.alternatives){
  const old=beforeReceiving.evidence.meetingForward.alternatives.find(a=>a.choice===candidate.choice);
  assert.ok(Math.abs(old.coverPenalty-candidate.coverPenalty-.03)<1e-9);
  assert.ok(candidate.probability>=old.probability);
}
assert.equal(received.xgDeltaFor,beforeReceiving.xgDeltaFor);
assert.equal(received.xgDeltaAgainst,beforeReceiving.xgDeltaAgainst);
for(const fallback of [
  {...receivingSession,lineupSnapshot:receivingXI.map(p=>p.playerId==="st"?{...p,sourcedReceivingSkills:["first_touch"]}:p)},
  {...receivingSession,lineupSnapshot:receivingXI.map(p=>p.playerId==="st"?{...p,sourcedReceivingSkills:["vision"]}:p)},
  {...receivingSession,opponent:wideCover},
  {...receivingSession,opponent:unknownBrann}
]){
  assert.deepEqual(resolveHighPressBuildUp(fallback,{rng:()=>.42}),
    resolveHighPressBuildUp({...fallback,causalMeetingForwardDecisionVersion:3},{rng:()=>.42}));
}
assert.deepEqual(sourcedReceivingSkillsForPlayer({strengths:["first_touch","vision"],attributes:{provenance:{first_touch:"belagt",vision:"utledet"}}}),["first_touch"]);
assert.deepEqual(sourcedReceivingSkillsForPlayer({strengths:["first_touch"],attributes:{provenance:{}}}),[]);
const receivingFailed=resolveHighPressBuildUp(receivingSession,{rng:()=>.99});
assert.equal(receivingFailed.status,"turnover");
assert.equal(receivingFailed.xgDeltaFor,0);
try{
  Math.random=()=>.01;
  const period=advanceMatchClock(receivingSession).timeline[0];
  assert.equal(period.tacticalPhase.evidence.meetingForward.receiving.coverRelief,.03);
  assert.equal(period.tacticalXg,undefined);
}finally{Math.random=roll;}
console.log("OK: source-backed receiving v4, common feed, one roll and legacy fallback");


// A manager's suitable outlet participates in the existing meeting-forward
// comparison. Cover still decides the best choice; no new shot or roll.
const phaseMeetingXI=meetingXI.map(p=>({...p,slotId:"slot-"+p.playerId,
  ...(p.playerId==="rw"?{roleId:"wide_dribbler",matchScore:68}:{}),
  ...(p.playerId==="dm"?{matchScore:99}:{}),
  ...(p.playerId==="am"?{matchScore:85}:{})}));
const phaseDuty=id=>{const p=phaseMeetingXI.find(p=>p.playerId===id);return {slotId:p.slotId,roleId:p.roleId};};
const meetingPlan={basis:"authored_phase_plan",evidence:"supported",planId:"patient_build_up",phases:{
  in_possession:{depth_cover:phaseDuty("cb2"),screen:phaseDuty("dm"),forward_outlet:phaseDuty("rw")},
  defensive_transition:{depth_cover:phaseDuty("cb2"),screen:phaseDuty("dm"),first_pressure:phaseDuty("st")},
  out_of_possession:{depth_cover:phaseDuty("cb2"),screen:phaseDuty("dm"),first_pressure:phaseDuty("st")},
  offensive_transition:{depth_cover:phaseDuty("cb2"),screen:phaseDuty("dm"),forward_outlet:phaseDuty("st")}}};
const phaseMeetingBase={...meetingSession,lineupSnapshot:phaseMeetingXI,causalPhaseResponsibilitiesVersion:1};
const phaseMeeting={...phaseMeetingBase,phaseResponsibilityPlan:meetingPlan};
const mrun=(s,r=.01)=>resolveHighPressBuildUp(s,{rng:()=>r});
const autoM=mrun(phaseMeetingBase),chosenM=mrun(phaseMeeting);
assert.equal(autoM.evidence.meetingForward.alternatives.find(a=>a.choice==="central_layoff").receiverId,"dm");
assert.equal(autoM.evidence.meetingForward.alternatives.find(a=>a.choice==="wide_layoff").receiverId,"lw");
assert.equal(chosenM.evidence.meetingForward.alternatives.find(a=>a.choice==="central_layoff").receiverId,"am");
assert.equal(chosenM.evidence.meetingForward.alternatives.find(a=>a.choice==="wide_layoff").receiverId,"rw");
assert.equal(chosenM.evidence.phaseResponsibility.outletId,"rw");
assert.equal(chosenM.evidence.phaseResponsibility.screenId,"dm");
assert.equal(chosenM.evidence.phaseResponsibility.selectedReceiverId,chosenM.evidence.meetingForward.receiverId);
assert.equal(chosenM.evidence.phaseResponsibility.requestedOutletAvailable,true);
assert.equal(chosenM.xgDeltaFor,autoM.xgDeltaFor);
assert.equal(chosenM.xgDeltaAgainst,autoM.xgDeltaAgainst);
let mdraws=0;
assert.deepEqual(resolveHighPressBuildUp(phaseMeeting,{rng:()=>{mdraws++;return .01;}}),chosenM);
assert.equal(mdraws,1);
const centreM=mrun({...phaseMeeting,opponent:wideCover});
assert.equal(centreM.evidence.meetingForward.choice,"central_layoff");
assert.equal(centreM.evidence.phaseResponsibility.selectedReceiverId,"am");
const incompatibleM=JSON.parse(JSON.stringify(meetingPlan));incompatibleM.phases.in_possession.forward_outlet=phaseDuty("st");
assert.deepEqual(mrun({...phaseMeeting,phaseResponsibilityPlan:incompatibleM}),autoM);
assert.deepEqual(mrun({...phaseMeeting,causalPhaseResponsibilitiesVersion:undefined}),autoM);
const subM={...phaseMeeting,lineupSnapshot:phaseMeetingXI.map(p=>p.playerId==="rw"?{...p,playerId:"replacement-rw"}:p)};
assert.equal(mrun(subM).evidence.phaseResponsibility.outletId,"replacement-rw");
assert.deepEqual(mrun(JSON.parse(JSON.stringify(phaseMeeting))),chosenM);
const clockM=advanceMatchClock(phaseMeeting).timeline[0];
assert.equal(clockM.tacticalPhase.evidence.phaseResponsibility.outletId,"rw");
assert.equal(clockM.tacticalXg,undefined);
console.log("OK: meeting-forward phase outlet, reserved screen, cover-aware alternative, fallback and clock");

{
  // Select among existing pre-pass alternatives using complete, current
  // scenario windows. Identical probability and single roll for execution.
  const base={...meetingSession,causalAutonomousSpaceChoiceVersion:1};
  const legacy=resolveHighPressBuildUp(base,{rng:()=>.01});
  const info=legacy.evidence.meetingForward;
  const windows=info.alternatives.map(a=>({choice:a.choice,receiverId:a.receiverId,
    lane:a.choice==="wide_layoff"?"covered":"open",arrivalSeconds:2,deadlineSeconds:4}));
  const cue={basis:"authored_scenario",evidence:"supported",period:0,planId:"patient_build_up",
    carrierId:info.forwardId,orientation:"forward",pressure:"light",releaseSeconds:1,windows};
  const spatial=(patch={},extra={})=>({...base,opponent:{...base.opponent,tacticalBehaviour:{
    ...base.opponent.tacticalBehaviour,ownSpaceChoice:{...cue,...patch}}},...extra});
  const run=(patch={},roll=.01,extra={})=>resolveHighPressBuildUp(spatial(patch,extra),{rng:()=>roll});
  const central=run(),choice=central.evidence.meetingForward.spatialChoice;
  assert.equal(info.choice,"wide_layoff");
  assert.equal(central.evidence.meetingForward.choice,"central_layoff");
  assert.equal(choice.status,"changed");
  assert.equal(choice.previousChoice,"wide_layoff");
  assert.equal(choice.selectedChoice,"central_layoff");
  assert.equal(central.probability,info.alternatives.find(a=>a.choice==="central_layoff").probability);
  assert.equal(central.xgDeltaFor,legacy.xgDeltaFor);
  assert.equal(central.xgDeltaAgainst,legacy.xgDeltaAgainst);
  assert.equal(choice.considered.find(a=>a.choice==="wide_layoff").reason,"covered_lane");
  const opened=windows.map(w=>({...w,lane:"open"}));
  assert.equal(run({windows:opened}).evidence.meetingForward.spatialChoice.status,"kept");
  const late=run({windows:opened.map(w=>w.choice==="wide_layoff"?{...w,arrivalSeconds:5}:w)});
  assert.equal(late.evidence.meetingForward.choice,"central_layoff");
  assert.equal(late.evidence.meetingForward.spatialChoice.considered.find(a=>a.choice==="wide_layoff").reason,"late_receiver");
  for(const patch of [{orientation:"backwards"},{pressure:"hard"},{windows:windows.map(w=>({...w,lane:"covered"}))}]){
    const no=run(patch),e=no.evidence.meetingForward.spatialChoice;
    assert.equal(e.status,"no_supported_option");
    assert.equal(e.selectedChoice,null);
    assert.equal(no.probability,legacy.probability);
    assert.equal(no.evidence.meetingForward.choice,info.choice);
  }
  for(const patch of [{period:1},{planId:"other"},{carrierId:"absent"},{evidence:"unknown"},
    {windows:windows.slice(0,1)},{windows:[windows[0],windows[0]]},
    {windows:windows.map(w=>({...w,receiverId:"absent"}))},
    {releaseSeconds:4},{windows:windows.map(w=>({...w,arrivalSeconds:NaN}))}]){
    assert.deepEqual(run(patch),legacy);
  }
  assert.deepEqual(run({},.01,{causalAutonomousSpaceChoiceVersion:undefined}),legacy);
  let draws=0;
  assert.deepEqual(resolveHighPressBuildUp(spatial(),{rng:()=>{draws++;return .01}}),central);
  assert.equal(draws,1);
  assert.equal(choice.extraRandomDraws,0);
  assert.equal(run({},.99).status,"turnover");
  assert.deepEqual(resolveHighPressBuildUp(JSON.parse(JSON.stringify(spatial())),{rng:()=>.01}),central);
  // Retention is an existing objective, not a new successful pass.
  const retentionBase={...retentionSession,causalAutonomousSpaceChoiceVersion:1};
  const retentionLegacy=resolveHighPressBuildUp(retentionBase,{rng:()=>.01});
  const retentionInfo=retentionLegacy.evidence.meetingForward;
  const retentionCue={...cue,carrierId:retentionInfo.forwardId,orientation:"backwards",pressure:"hard",
    windows:retentionInfo.alternatives.map(a=>({choice:a.choice,receiverId:a.receiverId,lane:"open",arrivalSeconds:2,deadlineSeconds:4}))};
  const retentionSpatial={...retentionBase,opponent:{...retentionBase.opponent,tacticalBehaviour:{
    ...retentionBase.opponent.tacticalBehaviour,ownSpaceChoice:retentionCue}}};
  const retained=resolveHighPressBuildUp(retentionSpatial,{rng:()=>.01});
  assert.equal(retained.status,"retained");
  assert.equal(retained.evidence.meetingForward.spatialChoice.selectedChoice,"shield_and_recycle");
  assert.equal(retained.xgDeltaFor,0);
  assert.equal(retained.xgDeltaAgainst,0);
  const randomBefore=Math.random;
  try{
    Math.random=()=>.99;
    const period=advanceMatchClock(spatial()).timeline[0];
    assert.equal(period.tacticalPhase.evidence.meetingForward.spatialChoice.selectedChoice,"central_layoff");
    assert.equal(period.tacticalXg,undefined);
    assert.equal(period.tacticalPhase.evidence.meetingForward.spatialChoice.eventCount,1);
  }finally{Math.random=randomBefore}
  console.log("OK: pre-pass spatial choice, actual existing route selection, one draw and clock");
}

{
  // Opponent movement derives lane states, before the existing choice and
  // same execution roll. The cover unit is anonymous and scenario-local.
  const base={...meetingSession,causalAutonomousSpaceChoiceVersion:1,causalOpponentReactionWindowsVersion:1};
  const baseline=resolveHighPressBuildUp(base,{rng:()=>.01}),info=baseline.evidence.meetingForward;
  const movements=info.alternatives.map(a=>({choice:a.choice,receiverId:a.receiverId,
    startSeconds:0,readySeconds:2,flightSeconds:1,deadlineSeconds:6}));
  const coverUnit={initialLane:"central",policy:"follow",triggerChoice:"wide_layoff",reactionSeconds:1,travelSeconds:1};
  const cue={basis:"authored_scenario",evidence:"supported",period:0,planId:"patient_build_up",
    carrierId:info.forwardId,orientation:"forward",pressure:"light",releaseSeconds:3,
    movements,coverUnit,staticCoveredLanes:[]};
  const fixture=(patch={},extra={})=>({...base,opponent:{...base.opponent,tacticalBehaviour:{
    ...base.opponent.tacticalBehaviour,ownOpponentReaction:{...cue,...patch}}},...extra});
  const run=(patch={},roll=.01,extra={})=>resolveHighPressBuildUp(fixture(patch,extra),{rng:()=>roll});
  const follow=run(),ev=follow.evidence.meetingForward.spatialChoice;
  const reaction=ev.opponentReaction;
  const option=(result,choice)=>result.evidence.meetingForward.spatialChoice.opponentReaction.options.find(o=>o.choice===choice);
  assert.equal(ev.basis,"generated_cover_reaction_windows_not_tracking");
  assert.equal(reaction.responseStart,1);
  assert.equal(reaction.responseEnd,2);
  assert.equal(reaction.targetLane,"left_wide");
  assert.equal(option(follow,"central_layoff").laneState,"open");
  assert.equal(option(follow,"wide_layoff").laneState,"covered");
  assert.equal(follow.evidence.meetingForward.choice,"central_layoff");
  assert.equal(follow.probability,info.alternatives.find(a=>a.choice==="central_layoff").probability);
  assert.equal(follow.xgDeltaFor,baseline.xgDeltaFor);
  assert.equal(follow.xgDeltaAgainst,baseline.xgDeltaAgainst);
  const hold=run({coverUnit:{...coverUnit,policy:"hold"}});
  assert.equal(hold.evidence.meetingForward.choice,"wide_layoff");
  assert.equal(option(hold,"central_layoff").laneState,"covered");
  assert.equal(option(hold,"wide_layoff").laneState,"open");
  assert.equal(hold.evidence.meetingForward.spatialChoice.opponentReaction.responseStart,null);
  const early=run({releaseSeconds:0,coverUnit:{...coverUnit,reactionSeconds:5}});
  assert.equal(early.evidence.meetingForward.choice,"wide_layoff");
  assert.equal(option(early,"wide_layoff").receptionSeconds,3);
  assert.equal(option(early,"wide_layoff").laneState,"open");
  const moving=run({releaseSeconds:1});
  assert.equal(option(moving,"central_layoff").laneState,"covered");
  assert.equal(option(moving,"wide_layoff").laneState,"covered");
  assert.equal(moving.evidence.meetingForward.spatialChoice.status,"no_supported_option");
  const residual=run({staticCoveredLanes:["central"]});
  assert.equal(option(residual,"central_layoff").stationaryCovered,true);
  assert.equal(residual.evidence.meetingForward.spatialChoice.status,"no_supported_option");
  const slow=run({movements:movements.map(m=>m.choice==="central_layoff"?{...m,flightSeconds:5}:m)});
  assert.equal(slow.evidence.meetingForward.spatialChoice.considered.find(o=>o.choice==="central_layoff").reason,"late_receiver");
  assert.equal(slow.evidence.meetingForward.spatialChoice.status,"no_supported_option");
  for(const patch of [{period:1},{planId:"other"},{carrierId:"absent"},{evidence:"unknown"},
    {movements:movements.slice(0,1)},{movements:movements.map(m=>({...m,receiverId:"absent"}))},
    {coverUnit:{...coverUnit,travelSeconds:0}},{coverUnit:{...coverUnit,triggerChoice:"central_layoff"}},
    {staticCoveredLanes:["unknown"]},{releaseSeconds:NaN}]){
    assert.deepEqual(run(patch),baseline);
  }
  assert.deepEqual(run({},.01,{causalOpponentReactionWindowsVersion:undefined}),baseline);
  assert.deepEqual(run({},.01,{causalAutonomousSpaceChoiceVersion:undefined}),baseline);
  const withExplicit=fixture();
  withExplicit.opponent.tacticalBehaviour.ownSpaceChoice={...cue,windows:movements.map(m=>({
    choice:m.choice,receiverId:m.receiverId,lane:m.choice==="wide_layoff"?"open":"covered",arrivalSeconds:2,deadlineSeconds:6}))};
  const explicit=resolveHighPressBuildUp(withExplicit,{rng:()=>.01});
  assert.equal(explicit.evidence.meetingForward.choice,"wide_layoff");
  assert.equal(explicit.evidence.meetingForward.spatialChoice.opponentReaction,undefined);
  let draws=0;
  assert.deepEqual(resolveHighPressBuildUp(fixture(),{rng:()=>{draws++;return .01}}),follow);
  assert.equal(draws,1);
  assert.equal(reaction.extraRandomDraws,0);
  assert.equal(run({},.99).status,"turnover");
  assert.deepEqual(resolveHighPressBuildUp(JSON.parse(JSON.stringify(fixture())),{rng:()=>.01}),follow);
  const period=advanceMatchClock(fixture()).timeline[0];
  assert.equal(period.tacticalPhase.evidence.meetingForward.spatialChoice.opponentReaction.responseEnd,2);
  assert.equal(period.tacticalXg,undefined);
  console.log("OK: opponent cover reaction, generated windows, selection and existing scoring");
}

{
  // A covering unit follows the wing, another replaces its central duty.
  // Compare the same XI, timing, alternative probabilities and random draw.
  const base={...meetingSession,causalAutonomousSpaceChoiceVersion:1,
    causalOpponentReactionWindowsVersion:1,causalCollectiveOpponentCoverVersion:1};
  const baseline=resolveHighPressBuildUp(base,{rng:()=>.01}),info=baseline.evidence.meetingForward;
  const movements=info.alternatives.map(a=>({choice:a.choice,receiverId:a.receiverId,
    startSeconds:0,readySeconds:2,flightSeconds:1,deadlineSeconds:8}));
  const primary={unitId:"cover-a",initialLane:"central",policy:"follow",
    triggerChoice:"wide_layoff",reactionSeconds:1,travelSeconds:1};
  const backup={unitId:"cover-b",initialLane:"depth",policy:"handoff",
    replacesUnitId:"cover-a",reactionSeconds:0,travelSeconds:1};
  const cue={basis:"authored_scenario",evidence:"supported",period:0,planId:"patient_build_up",
    carrierId:info.forwardId,orientation:"forward",pressure:"light",releaseSeconds:3,
    movements,coverUnits:[primary,backup],staticCoveredLanes:[]};
  const fixture=(patch={},extra={})=>({...base,opponent:{...base.opponent,tacticalBehaviour:{
    ...base.opponent.tacticalBehaviour,ownOpponentReaction:{...cue,...patch}}},...extra});
  const run=(patch={},roll=.01,extra={})=>resolveHighPressBuildUp(fixture(patch,extra),{rng:()=>roll});
  const reaction=p=>p.evidence.meetingForward.spatialChoice.opponentReaction;
  const lane=(p,choice)=>reaction(p).options.find(o=>o.choice===choice);
  const coordinated=run(),ev=reaction(coordinated);
  assert.equal(ev.version,2);
  assert.equal(ev.units.length,2);
  assert.deepEqual(ev.handoffs,[{fromUnitId:"cover-a",toUnitId:"cover-b",lane:"central",
    releaseSeconds:2,takeoverSeconds:2,gapSeconds:0,status:"continuous"}]);
  assert.deepEqual(lane(coordinated,"central_layoff").coverUnitIds,["cover-b"]);
  assert.deepEqual(lane(coordinated,"wide_layoff").coverUnitIds,["cover-a"]);
  assert.equal(coordinated.evidence.meetingForward.spatialChoice.status,"no_supported_option");
  const late=run({coverUnits:[primary,{...backup,travelSeconds:5}]});
  assert.equal(reaction(late).handoffs[0].gapSeconds,4);
  assert.equal(reaction(late).handoffs[0].status,"gap");
  assert.equal(lane(late,"central_layoff").laneState,"open");
  assert.equal(late.evidence.meetingForward.choice,"central_layoff");
  assert.equal(late.probability,info.alternatives.find(a=>a.choice==="central_layoff").probability);
  const recovered=run({releaseSeconds:6,coverUnits:[primary,{...backup,travelSeconds:5}]});
  assert.equal(lane(recovered,"central_layoff").laneState,"covered");
  const early=run({releaseSeconds:0,coverUnits:[{...primary,reactionSeconds:5},backup]});
  assert.equal(lane(early,"wide_layoff").laneState,"open");
  assert.equal(early.evidence.meetingForward.choice,"wide_layoff");
  const stationary=run({coverUnits:[primary,{...backup,policy:"hold",replacesUnitId:undefined}]});
  assert.equal(lane(stationary,"central_layoff").laneState,"open");
  assert.equal(reaction(stationary).handoffs.length,0);
  const third={unitId:"cover-c",initialLane:"central",policy:"hold",reactionSeconds:0,travelSeconds:1};
  const extra=run({coverUnits:[primary,{...backup,travelSeconds:5},third]});
  assert.deepEqual(lane(extra,"central_layoff").coverUnitIds,["cover-c"]);
  assert.equal(extra.evidence.meetingForward.spatialChoice.status,"no_supported_option");
  const residual=run({coverUnits:[primary,{...backup,travelSeconds:5}],staticCoveredLanes:["central"]});
  assert.equal(lane(residual,"central_layoff").stationaryCovered,true);
  assert.equal(lane(residual,"central_layoff").laneState,"covered");
  for(const patch of [{coverUnits:[primary]},{coverUnits:[primary,{...backup,unitId:"cover-a"}]},
    {coverUnits:[primary,{...backup,replacesUnitId:"absent"}]},
    {coverUnits:[primary,{...backup,initialLane:"central"}]},
    {coverUnits:[primary,backup,{...backup,unitId:"cover-c"}]},
    {coverUnits:[{...primary,policy:"handoff",replacesUnitId:"cover-b"},backup]},
    {coverUnits:[primary,{...backup,travelSeconds:NaN}]},
    {coverUnits:[primary,{...backup,travelSeconds:20}]},
    {coverUnit:primary},{period:1}]){
    assert.deepEqual(run(patch),baseline);
  }
  assert.deepEqual(run({},.01,{causalCollectiveOpponentCoverVersion:undefined}),baseline);
  // Old single-unit scenarios remain identical with or without V2.
  const oldCue={coverUnits:undefined,coverUnit:{...primary}};
  assert.deepEqual(run(oldCue),run(oldCue,.01,{causalCollectiveOpponentCoverVersion:undefined}));
  let draws=0;
  assert.deepEqual(resolveHighPressBuildUp(fixture(),{rng:()=>{draws++;return .01}}),coordinated);
  assert.equal(draws,1);
  assert.equal(ev.extraRandomDraws,0);
  assert.equal(coordinated.xgDeltaFor,baseline.xgDeltaFor);
  assert.equal(coordinated.xgDeltaAgainst,baseline.xgDeltaAgainst);
  assert.deepEqual(resolveHighPressBuildUp(JSON.parse(JSON.stringify(fixture())),{rng:()=>.01}),coordinated);
  const clock=advanceMatchClock(fixture()).timeline[0];
  assert.equal(clock.tacticalPhase.evidence.meetingForward.spatialChoice.opponentReaction.handoffs[0].status,"continuous");
  assert.equal(clock.tacticalXg,undefined);
  console.log("OK: collective cover, handoff, timing gap, residual protection, one existing draw");
}

{
  // Moving aggregate line bands screen the actual candidate pass segment.
  // Never reopen a lane already covered by a V2 unit.
  const base={...meetingSession,causalAutonomousSpaceChoiceVersion:1,
    causalOpponentReactionWindowsVersion:1,causalCollectiveOpponentCoverVersion:1,
    causalOpponentFormationGeometryVersion:1};
  const baseline=resolveHighPressBuildUp(base,{rng:()=>.01}),info=baseline.evidence.meetingForward;
  const movements=info.alternatives.map(a=>({choice:a.choice,receiverId:a.receiverId,
    startSeconds:0,readySeconds:2,flightSeconds:1,deadlineSeconds:8}));
  const primary={unitId:"cover-a",initialLane:"central",policy:"follow",triggerChoice:"wide_layoff",reactionSeconds:1,travelSeconds:1};
  const backup={unitId:"cover-b",initialLane:"depth",policy:"handoff",replacesUnitId:"cover-a",reactionSeconds:0,travelSeconds:5};
  const lines=[{id:"midfield",halfDepth:1,start:{left:18,right:48,y:45},end:{left:2,right:25,y:45}},
    {id:"defence",halfDepth:1,start:{left:15,right:51,y:65},end:{left:2,right:28,y:65}}];
  const targets=info.alternatives.map(a=>({choice:a.choice,receiverId:a.receiverId,
    x:a.choice==="wide_layoff"?8:33,y:55}));
  const geometry={basis:"authored_screening_bands",evidence:"supported",
    coordinateFrame:"own_goal_y0_left_x0",pitchWidth:66,pitchLength:105,shiftEndSeconds:2,
    carrier:{x:33,y:35},targets,lines};
  const cue={basis:"authored_scenario",evidence:"supported",period:0,planId:"patient_build_up",
    carrierId:info.forwardId,orientation:"forward",pressure:"light",releaseSeconds:3,
    movements,coverUnits:[primary,backup],staticCoveredLanes:[],formationGeometry:geometry};
  const fixture=(patch={},extra={})=>({...base,opponent:{...base.opponent,tacticalBehaviour:{
    ...base.opponent.tacticalBehaviour,ownOpponentReaction:{...cue,...patch}}},...extra});
  const run=(patch={},roll=.01,extra={})=>resolveHighPressBuildUp(fixture(patch,extra),{rng:()=>roll});
  const reaction=p=>p.evidence.meetingForward.spatialChoice.opponentReaction;
  const option=(p,choice)=>reaction(p).options.find(o=>o.choice===choice);
  const shifted=run(),g=reaction(shifted).formationGeometry;
  assert.equal(reaction(shifted).version,3);
  assert.equal(g.start.lineGap,20);
  assert.equal(g.start.unscreenedInterlineGap,18);
  assert.equal(g.start.midfieldWidth,30);
  assert.equal(g.end.midfieldWidth,23);
  assert.equal(g.end.midfieldCentreX,13.5);
  assert.equal(option(shifted,"central_layoff").formationScreened,false);
  assert.equal(option(shifted,"central_layoff").laneState,"open");
  assert.equal(option(shifted,"wide_layoff").laneState,"covered");
  assert.equal(shifted.evidence.meetingForward.choice,"central_layoff");
  const compact=run({formationGeometry:{...geometry,lines:lines.map(l=>({...l,end:l.start}))}});
  assert.deepEqual(option(compact,"central_layoff").screeningLineIds,["midfield"]);
  assert.equal(option(compact,"central_layoff").laneState,"covered");
  assert.equal(compact.evidence.meetingForward.spatialChoice.status,"no_supported_option");
  const moving=run({formationGeometry:{...geometry,shiftEndSeconds:8}});
  assert.equal(option(moving,"central_layoff").formationScreened,true);
  const depthTarget=targets.map(t=>t.choice==="central_layoff"?{...t,y:80}:t);
  const two=run({formationGeometry:{...geometry,targets:depthTarget,lines:lines.map(l=>({...l,end:l.start}))}});
  assert.deepEqual(option(two,"central_layoff").screeningLineIds,["midfield","defence"]);
  const legacy=run({formationGeometry:undefined});
  for(const patch of [{pitchWidth:0},{pitchLength:80},{shiftEndSeconds:0},{evidence:"unknown"},
    {targets:targets.slice(0,1)},{targets:targets.map(t=>({...t,receiverId:"absent"}))},
    {targets:targets.map(t=>t.choice==="wide_layoff"?{...t,x:33}:t)},
    {lines:[lines[0],{...lines[1],start:{...lines[1].start,y:40}}]},
    {lines:lines.map(l=>({...l,halfDepth:0}))},{carrier:{x:NaN,y:35}}]){
    assert.deepEqual(run({formationGeometry:{...geometry,...patch}}),legacy);
  }
  assert.deepEqual(run({},.01,{causalOpponentFormationGeometryVersion:undefined}),legacy);
  assert.equal(shifted.probability,legacy.probability);
  assert.equal(shifted.xgDeltaFor,legacy.xgDeltaFor);
  assert.equal(shifted.xgDeltaAgainst,legacy.xgDeltaAgainst);
  assert.equal(g.extraRandomDraws,0);
  let draws=0;
  assert.deepEqual(resolveHighPressBuildUp(fixture(),{rng:()=>{draws++;return .01}}),shifted);
  assert.equal(draws,1);
  assert.deepEqual(resolveHighPressBuildUp(JSON.parse(JSON.stringify(fixture())),{rng:()=>.01}),shifted);
  const clock=advanceMatchClock(fixture()).timeline[0];
  assert.equal(clock.tacticalPhase.evidence.meetingForward.spatialChoice.opponentReaction.version,3);
  assert.equal(clock.tacticalXg,undefined);
  console.log("OK: moving opponent line bands, screened passes, compactness and existing gates");
}

{
  // Two actual resolved breakthroughs with supported windows teach the
  // opponent to redirect its screening bands in the next period.
  const base={...meetingSession,causalAutonomousSpaceChoiceVersion:1,
    causalOpponentReactionWindowsVersion:1,causalCollectiveOpponentCoverVersion:1,
    causalOpponentFormationGeometryVersion:1,causalOpponentTacticalMemoryVersion:1};
  const baseline=resolveHighPressBuildUp(base,{rng:()=>.01}),info=baseline.evidence.meetingForward;
  const movements=info.alternatives.map(a=>({choice:a.choice,receiverId:a.receiverId,
    startSeconds:0,readySeconds:2,flightSeconds:1,deadlineSeconds:8}));
  const coverUnits=[{unitId:"cover-a",initialLane:"central",policy:"follow",triggerChoice:"wide_layoff",reactionSeconds:1,travelSeconds:1},
    {unitId:"cover-b",initialLane:"depth",policy:"handoff",replacesUnitId:"cover-a",reactionSeconds:0,travelSeconds:5}];
  const formationGeometry={basis:"authored_screening_bands",evidence:"supported",coordinateFrame:"own_goal_y0_left_x0",
    pitchWidth:66,pitchLength:105,shiftEndSeconds:2,carrier:{x:33,y:35},
    targets:info.alternatives.map(a=>({choice:a.choice,receiverId:a.receiverId,x:a.choice==="wide_layoff"?8:33,y:55})),
    lines:[{id:"midfield",halfDepth:1,start:{left:18,right:48,y:45},end:{left:2,right:25,y:45}},
      {id:"defence",halfDepth:1,start:{left:15,right:51,y:65},end:{left:2,right:28,y:65}}]};
  const adaptationPolicy={basis:"authored_adaptation_policy",evidence:"supported",maxShiftMeters:10,maxGapReductionMeters:4};
  const cue={basis:"authored_scenario",evidence:"supported",planId:"patient_build_up",carrierId:info.forwardId,
    orientation:"forward",pressure:"light",releaseSeconds:3,movements,coverUnits,staticCoveredLanes:[],
    formationGeometry,adaptationPolicy};
  const fixture=(timeline=[],patch={},extra={})=>({...base,timeline,opponent:{...base.opponent,tacticalBehaviour:{
    ...base.opponent.tacticalBehaviour,ownOpponentReaction:{...cue,period:timeline.length,...patch}}},...extra});
  const run=(timeline=[],patch={},roll=.01,extra={})=>resolveHighPressBuildUp(fixture(timeline,patch,extra),{rng:()=>roll});
  const reaction=p=>p.evidence.meetingForward.spatialChoice.opponentReaction;
  const entry=(segment,tacticalPhase)=>({segment,tacticalPhase,expectedGoals:{for:.3,against:.2}});
  const p0=run(),h0=[entry(0,p0)],p1=run(h0),history=[...h0,entry(1,p1)];
  assert.equal(p0.status,"breakthrough");
  assert.equal(p0.evidence.meetingForward.choice,"central_layoff");
  assert.equal(reaction(p0).version,3);
  assert.equal(reaction(p1).version,3);
  const p2=run(history),r2=reaction(p2),memory=r2.tacticalMemory;
  assert.equal(r2.version,4);
  assert.deepEqual(memory.observedSegments,[0,1]);
  assert.equal(memory.priorityLane,"central");
  assert.equal(memory.priorityChoice,"central_layoff");
  assert.equal(memory.shifts[0].shiftMeters,10);
  assert.equal(memory.gapReductionMeters,4);
  assert.equal(memory.baselineEnd.lineGap,20);
  assert.equal(memory.adjustedEnd.lineGap,16);
  assert.equal(memory.adjustedEnd.midfieldWidth,memory.baselineEnd.midfieldWidth);
  assert.equal(r2.options.find(o=>o.choice==="central_layoff").laneState,"covered");
  assert.equal(p2.evidence.meetingForward.spatialChoice.status,"no_supported_option");
  const old=run(history,{adaptationPolicy:undefined});
  assert.equal(reaction(old).version,3);
  assert.equal(old.evidence.meetingForward.choice,"central_layoff");
  assert.deepEqual(run(history,{},.01,{causalOpponentTacticalMemoryVersion:undefined}),old);
  for(const patch of [{evidence:"unknown"},{maxShiftMeters:0},{maxShiftMeters:16},{maxGapReductionMeters:9}]){
    assert.deepEqual(run(history,{adaptationPolicy:{...adaptationPolicy,...patch}}),old);
  }
  for(const bad of [
    [history[0],{...history[1],segment:0}],
    [history[0],{...history[1],expectedGoals:null}],
    [history[0],entry(1,{...p1,status:"turnover"})],
    [history[0],entry(1,{...p1,planId:"other"})],
    [history[0],entry(1,{...p1,evidence:{...p1.evidence,meetingForward:{...p1.evidence.meetingForward,
      spatialChoice:{...p1.evidence.meetingForward.spatialChoice,status:"no_supported_option"}}}})],
    [history[0],entry(1,run(h0,{coverUnits:[{...coverUnits[0],policy:"hold",triggerChoice:undefined},
      {...coverUnits[1],policy:"hold",replacesUnitId:undefined}],formationGeometry:undefined}))] ]){
    assert.equal(reaction(run(bad)).version,3);
  }
  const snapshot=JSON.stringify(history);
  assert.deepEqual(run(JSON.parse(snapshot)),p2);
  assert.equal(JSON.stringify(history),snapshot);
  assert.equal(memory.extraRandomDraws,0);
  let draws=0;
  assert.deepEqual(resolveHighPressBuildUp(fixture(history),{rng:()=>{draws++;return .01}}),p2);
  assert.equal(draws,1);
  assert.equal(p2.xgDeltaFor,p0.xgDeltaFor);
  assert.equal(p2.xgDeltaAgainst,p0.xgDeltaAgainst);
  const clock=advanceMatchClock(fixture(history,{}, {events:[{},{}]})).timeline[2];
  assert.equal(clock.tacticalPhase.evidence.meetingForward.spatialChoice.opponentReaction.version,4);
  assert.equal(clock.tacticalXg,undefined);
  console.log("OK: opponent tactical memory, repeated successful route, bounded shape adjustment, no extra scoring");

  // Own counter-adaptation changes the release time only if every original
  // window is blocked by the current opponent-memory scenario.
  const counterPolicy={basis:"authored_counter_timing_policy",evidence:"supported",releaseCandidates:[0,2]};
  const counterPatch={counterTimingPolicy:counterPolicy,
    coverUnits:[{...coverUnits[0],reactionSeconds:4},coverUnits[1]],
    movements:movements.map(m=>m.choice==="wide_layoff"?{...m,readySeconds:0}:m),
    formationGeometry:{...formationGeometry,targets:formationGeometry.targets.map(q=>
      q.choice==="wide_layoff"?{...q,y:40}:q)}};
  const counterFlag={causalOwnCounterTimingVersion:1};
  const beforeCounter=run(history,counterPatch);
  assert.equal(beforeCounter.evidence.meetingForward.spatialChoice.status,"no_supported_option");
  const counter=run(history,counterPatch,.01,counterFlag),ce=counter.evidence.meetingForward.spatialChoice.ownCounterTiming;
  assert.equal(ce.status,"changed");
  assert.equal(ce.baselineReleaseSeconds,3);
  assert.equal(ce.selectedReleaseSeconds,2);
  assert.equal(ce.selectedChoice,"wide_layoff");
  assert.equal(ce.tempoChange,"earlier");
  assert.equal(counter.evidence.meetingForward.choice,"wide_layoff");
  assert.equal(counter.evidence.meetingForward.spatialChoice.releaseSeconds,2);
  assert.equal(counter.probability,info.alternatives.find(a=>a.choice==="wide_layoff").probability);
  assert.equal(counter.xgDeltaFor,beforeCounter.xgDeltaFor);
  assert.equal(counter.xgDeltaAgainst,beforeCounter.xgDeltaAgainst);
  assert.equal(ce.extraRandomDraws,0);
  const noCounter=run(history,{...counterPatch,counterTimingPolicy:{...counterPolicy,releaseCandidates:[4]}},.01,counterFlag);
  assert.equal(noCounter.evidence.meetingForward.spatialChoice.ownCounterTiming.status,"no_supported_counter");
  assert.equal(noCounter.evidence.meetingForward.spatialChoice.ownCounterTiming.selectedChoice,null);
  assert.equal(noCounter.probability,beforeCounter.probability);
  for(const releaseCandidates of [[],[3],[0,0],[-1],[9],[NaN],[0,1,2,4,5]]){
    assert.deepEqual(run(history,{...counterPatch,counterTimingPolicy:{...counterPolicy,releaseCandidates}},.01,counterFlag),beforeCounter);
  }
  assert.deepEqual(run(history,{...counterPatch,counterTimingPolicy:{...counterPolicy,evidence:"unknown"}},.01,counterFlag),beforeCounter);
  assert.deepEqual(run(history,counterPatch,.01,{causalOwnCounterTimingVersion:undefined}),beforeCounter);
  assert.equal(run([],counterPatch,.01,counterFlag).evidence.meetingForward.spatialChoice.ownCounterTiming,undefined);
  assert.equal(run(history,counterPatch,.99,counterFlag).status,"turnover");
  const counterInput=fixture(history,counterPatch,counterFlag);
  let counterDraws=0;
  assert.deepEqual(resolveHighPressBuildUp(counterInput,{rng:()=>{counterDraws++;return .01}}),counter);
  assert.equal(counterDraws,1);
  assert.deepEqual(resolveHighPressBuildUp(JSON.parse(JSON.stringify(counterInput)),{rng:()=>.01}),counter);
  // The two completed periods require two scheduled events to allow a third.
  const counterClockInput={...counterInput,events:[{},{}]};
  const counterClock=advanceMatchClock(counterClockInput).timeline[2];
  assert.ok(counterClock,"third period must be playable before checking counter timing");
  assert.equal(counterClock.tacticalPhase.evidence.meetingForward.spatialChoice.ownCounterTiming.selectedReleaseSeconds,2);
  assert.equal(counterClock.tacticalXg,undefined);
  console.log("OK: own counter timing, alternate release, existing choice and one execution roll");

  // Keep release time fixed. A delayed wide run changes the opponent's
  // response start and opens an otherwise closed reception window.
  const wideId=info.alternatives.find(a=>a.choice==="wide_layoff").receiverId;
  const lateRun={choice:"wide_layoff",receiverId:wideId,startSeconds:1,readySeconds:1};
  const ineffective={...lateRun,startSeconds:0};
  const runPolicy={basis:"authored_counter_run_policy",evidence:"supported",candidates:[ineffective,lateRun]};
  const runPatch={...counterPatch,counterTimingPolicy:undefined,counterRunPolicy:runPolicy};
  const runFlag={causalOwnCounterRunsVersion:1};
  const originalRun=run(history,runPatch);
  assert.equal(originalRun.evidence.meetingForward.spatialChoice.status,"no_supported_option");
  const adjustedRun=run(history,runPatch,.01,runFlag);
  const re=adjustedRun.evidence.meetingForward.spatialChoice.ownCounterRuns;
  assert.equal(re.status,"changed");
  assert.equal(re.releaseSeconds,3);
  assert.equal(re.selectedChoice,"wide_layoff");
  assert.equal(re.selectedMovement.receiverId,wideId);
  assert.equal(re.selectedMovement.startSeconds,1);
  assert.equal(re.selectedMovement.previousStartSeconds,0);
  assert.equal(re.candidates[0].selectedChoice,null);
  assert.equal(adjustedRun.evidence.meetingForward.choice,"wide_layoff");
  assert.equal(adjustedRun.evidence.meetingForward.spatialChoice.releaseSeconds,3);
  assert.equal(reaction(adjustedRun).units.find(u=>u.unitId==="cover-a").responseStart,5);
  assert.equal(adjustedRun.probability,info.alternatives.find(a=>a.choice==="wide_layoff").probability);
  assert.equal(adjustedRun.xgDeltaFor,originalRun.xgDeltaFor);
  assert.equal(adjustedRun.xgDeltaAgainst,originalRun.xgDeltaAgainst);
  assert.equal(re.extraRandomDraws,0);
  const noRun=run(history,{...runPatch,counterRunPolicy:{...runPolicy,candidates:[ineffective]}},.01,runFlag);
  assert.equal(noRun.evidence.meetingForward.spatialChoice.ownCounterRuns.status,"no_supported_counter");
  assert.equal(noRun.probability,originalRun.probability);
  for(const candidates of [[],[lateRun,lateRun],[{...lateRun,receiverId:"absent"}],
    [{...lateRun,startSeconds:2,readySeconds:1}],[{...lateRun,startSeconds:4,readySeconds:4}],
    [{...lateRun,readySeconds:NaN}],[{...lateRun,choice:"shield_and_recycle"}],
    [{...lateRun,startSeconds:0,readySeconds:0}]]){
    assert.deepEqual(run(history,{...runPatch,counterRunPolicy:{...runPolicy,candidates}},.01,runFlag),originalRun);
  }
  assert.deepEqual(run(history,{...runPatch,counterRunPolicy:{...runPolicy,evidence:"unknown"}},.01,runFlag),originalRun);
  assert.deepEqual(run(history,runPatch,.01,{causalOwnCounterRunsVersion:undefined}),originalRun);
  const timingFirst=run(history,{...runPatch,counterTimingPolicy:counterPolicy},.01,{...runFlag,...counterFlag});
  assert.equal(timingFirst.evidence.meetingForward.spatialChoice.ownCounterTiming.status,"changed");
  assert.equal(timingFirst.evidence.meetingForward.spatialChoice.ownCounterRuns,undefined);
  const both=run(history,{...runPatch,counterTimingPolicy:{...counterPolicy,releaseCandidates:[4]}},.01,{...runFlag,...counterFlag});
  assert.equal(both.evidence.meetingForward.spatialChoice.ownCounterTiming.status,"no_supported_counter");
  assert.equal(both.evidence.meetingForward.spatialChoice.ownCounterRuns.status,"changed");
  assert.equal(run([],runPatch,.01,runFlag).evidence.meetingForward.spatialChoice.ownCounterRuns,undefined);
  assert.equal(run(history,runPatch,.99,runFlag).status,"turnover");
  const runInput=fixture(history,runPatch,runFlag);
  let runDraws=0;
  assert.deepEqual(resolveHighPressBuildUp(runInput,{rng:()=>{runDraws++;return .01}}),adjustedRun);
  assert.equal(runDraws,1);
  assert.deepEqual(resolveHighPressBuildUp(JSON.parse(JSON.stringify(runInput)),{rng:()=>.01}),adjustedRun);
  const runClock=advanceMatchClock({...runInput,events:[{},{}]}).timeline[2];
  assert.ok(runClock);
  assert.equal(runClock.tacticalPhase.evidence.meetingForward.spatialChoice.ownCounterRuns.selectedMovement.startSeconds,1);
  assert.equal(runClock.tacticalXg,undefined);
  console.log("OK: own counter runs, delayed trigger, preserved pass timing, one execution roll");

  // Change the endpoint and derive readiness from the actual polyline.
  const pathA={choice:"wide_layoff",receiverId:wideId,waypoints:[{x:8,y:51}]};
  const pathB={choice:"wide_layoff",receiverId:wideId,waypoints:[{x:10,y:36},{x:8,y:40}]};
  const pathPolicy={basis:"authored_counter_path_policy",evidence:"supported",
    origins:[{receiverId:wideId,x:12,y:32,speedMetersPerSecond:5}],candidates:[pathA,pathB]};
  const pathPatch={counterPathPolicy:pathPolicy,coverUnits:[{...coverUnits[0],reactionSeconds:5},coverUnits[1]]};
  const pathFlag={causalOwnCounterPathsVersion:1};
  const pathBase=run(history,pathPatch);
  assert.equal(pathBase.evidence.meetingForward.spatialChoice.status,"no_supported_option");
  const pathResult=run(history,pathPatch,.01,pathFlag),pe=pathResult.evidence.meetingForward.spatialChoice.ownCounterPaths;
  assert.equal(pe.status,"changed");
  assert.equal(pe.selectedChoice,"wide_layoff");
  assert.deepEqual(pe.selectedPath.target,{x:8,y:40});
  assert.deepEqual(pe.selectedPath.previousTarget,{x:8,y:55});
  assert.equal(pe.selectedPath.points.length,3);
  assert.ok(Math.abs(pe.selectedPath.lengthMeters-Math.sqrt(20)*2)<1e-9);
  assert.ok(Math.abs(pe.selectedPath.readySeconds-Math.sqrt(20)*2/5)<1e-9);
  assert.ok(Math.abs(pe.selectedPath.flightSeconds-Math.hypot(25,5)/Math.hypot(25,20))<1e-9);
  assert.equal(pe.candidates[0].selectedChoice,null);
  assert.equal(pathResult.evidence.meetingForward.choice,"wide_layoff");
  assert.equal(pathResult.evidence.meetingForward.spatialChoice.releaseSeconds,3);
  assert.equal(pathResult.probability,info.alternatives.find(a=>a.choice==="wide_layoff").probability);
  assert.equal(pathResult.xgDeltaFor,pathBase.xgDeltaFor);
  assert.equal(pathResult.xgDeltaAgainst,pathBase.xgDeltaAgainst);
  const noPath=run(history,{...pathPatch,counterPathPolicy:{...pathPolicy,candidates:[pathA]}},.01,pathFlag);
  assert.equal(noPath.evidence.meetingForward.spatialChoice.ownCounterPaths.status,"no_supported_counter");
  assert.equal(noPath.probability,pathBase.probability);
  for(const candidates of [[],[pathB,pathB],[{...pathB,receiverId:"absent"}],
    [{...pathB,waypoints:[{x:-1,y:40}]}],[{...pathB,waypoints:[{x:33,y:40}]}],
    [{...pathB,waypoints:[{x:8,y:55}]}],[{...pathB,waypoints:[{x:12,y:32},{x:8,y:40}]}],
    [{...pathB,waypoints:[{x:8,y:100}]}],[{...pathB,waypoints:[{x:8,y:NaN}]}]]){
    assert.deepEqual(run(history,{...pathPatch,counterPathPolicy:{...pathPolicy,candidates}},.01,pathFlag),pathBase);
  }
  for(const origins of [[],[{...pathPolicy.origins[0],speedMetersPerSecond:0}],
    [{...pathPolicy.origins[0],speedMetersPerSecond:10}], [pathPolicy.origins[0],pathPolicy.origins[0]]]){
    assert.deepEqual(run(history,{...pathPatch,counterPathPolicy:{...pathPolicy,origins}},.01,pathFlag),pathBase);
  }
  assert.deepEqual(run(history,{...pathPatch,counterPathPolicy:{...pathPolicy,evidence:"unknown"}},.01,pathFlag),pathBase);
  assert.deepEqual(run(history,pathPatch,.01,{causalOwnCounterPathsVersion:undefined}),pathBase);
  assert.equal(run([],pathPatch,.01,pathFlag).evidence.meetingForward.spatialChoice.ownCounterPaths,undefined);
  assert.equal(pe.extraRandomDraws,0);
  assert.equal(run(history,pathPatch,.99,pathFlag).status,"turnover");
  const pathInput=fixture(history,pathPatch,pathFlag);
  let pathDraws=0;
  assert.deepEqual(resolveHighPressBuildUp(pathInput,{rng:()=>{pathDraws++;return .01}}),pathResult);
  assert.equal(pathDraws,1);
  assert.deepEqual(resolveHighPressBuildUp(JSON.parse(JSON.stringify(pathInput)),{rng:()=>.01}),pathResult);
  const pathClock=advanceMatchClock({...pathInput,events:[{},{}]}).timeline[2];
  assert.ok(pathClock);
  assert.equal(pathClock.tacticalPhase.evidence.meetingForward.spatialChoice.ownCounterPaths.selectedChoice,"wide_layoff");
  assert.equal(pathClock.tacticalXg,undefined);
  console.log("OK: counter path geometry, arrival, pass travel and one execution roll");

  const tempoPolicy = {basis:"authored_counter_tempo_policy", evidence:"supported",
    maxHoldSeconds:2, burstMultiplier:2};
  const tempoPatch = {
    counterTempoPolicy:tempoPolicy,
    coverUnits:[{...coverUnits[0], reactionSeconds:3}, coverUnits[1]],
    movements:movements.map(m => m.choice === "central_layoff"
      ? {...m, readySeconds:7, deadlineSeconds:6.5} : m),
    formationGeometry:{...formationGeometry, targets:formationGeometry.targets.map(t =>
      t.choice === "central_layoff" ? {...t, y:40} : t)}
  };
  const tempoFlag = {causalOwnCounterTempoVersion:1};
  const tempoBefore = run(history, tempoPatch);
  assert.equal(tempoBefore.evidence.meetingForward.spatialChoice.status, "no_supported_option");
  const tempo = run(history, tempoPatch, .01, tempoFlag);
  const tempoChoice = tempo.evidence.meetingForward.spatialChoice;
  assert.deepEqual(tempoChoice.ownCounterTempo, {
    basis:"simulated_hold_and_accelerate", status:"changed", baselineReleaseSeconds:3,
    selectedChoice:"central_layoff", switchSeconds:4, holdSeconds:1, pressUnitId:"cover-a",
    openedLane:"central", previousReadySeconds:7, readySeconds:5.5, burstMultiplier:2, extraRandomDraws:0
  });
  assert.equal(tempoChoice.considered.find(o => o.choice === "central_layoff").arrivalSeconds, 6.5);
  assert.equal(tempo.probability, info.alternatives.find(a => a.choice === "central_layoff").probability);
  assert.equal(tempo.xgDeltaFor, tempoBefore.xgDeltaFor);
  assert.equal(tempo.xgDeltaAgainst, tempoBefore.xgDeltaAgainst);
  for (const patch of [
    {counterTempoPolicy:{...tempoPolicy, maxHoldSeconds:.5}},
    {counterTempoPolicy:{...tempoPolicy, burstMultiplier:1.5}},
    {staticCoveredLanes:["central"]},
    {coverUnits:[tempoPatch.coverUnits[0], {...coverUnits[1], reactionSeconds:0, travelSeconds:1}]}
  ]) {
    const result = run(history, {...tempoPatch, ...patch}, .01, tempoFlag);
    assert.equal(result.evidence.meetingForward.spatialChoice.ownCounterTempo.status, "no_supported_counter");
  }
  for (const policy of [undefined, {...tempoPolicy, maxHoldSeconds:Infinity},
    {...tempoPolicy, burstMultiplier:3}, {...tempoPolicy, evidence:"unknown"}]) {
    assert.deepEqual(run(history, {...tempoPatch, counterTempoPolicy:policy}, .01, tempoFlag), tempoBefore);
  }
  assert.equal(run(history, {...tempoPatch, pressure:"hard"}, .01, tempoFlag)
    .evidence.meetingForward.spatialChoice.ownCounterTempo, undefined);
  assert.equal(run(history, tempoPatch, .99, tempoFlag).status, "turnover");
  const tempoInput = fixture(history, tempoPatch, tempoFlag);
  let tempoDraws = 0;
  assert.deepEqual(resolveHighPressBuildUp(JSON.parse(JSON.stringify(tempoInput)),
    {rng:() => {tempoDraws++; return .01;}}), tempo);
  assert.equal(tempoDraws, 1);
  const tempoClock = advanceMatchClock({...tempoInput, events:[{},{}]}).timeline[2];
  assert.deepEqual(tempoClock.tacticalPhase.evidence.meetingForward.spatialChoice.ownCounterTempo,
    tempoChoice.ownCounterTempo);
  assert.equal(tempoClock.tacticalXg, undefined);
  console.log("OK: hold for press, accelerate into the vacated lane, respect handoff and deadline");

  const shapeLineup = {lineupSnapshot:meetingXI.map(p => p.playerId === "cm" ? {...p, matchScore:100} : p)};
  const withIndreloper = m => m.choice === "central_layoff" ? {...m, receiverId:"cm"} : m;
  const shapeScenario = {movements:movements.map(withIndreloper),
    formationGeometry:{...formationGeometry, targets:formationGeometry.targets.map(withIndreloper)}};
  const shapeFirst = run([], shapeScenario, .01, shapeLineup);
  const shapeSecond = run([entry(0,shapeFirst)], shapeScenario, .01, shapeLineup);
  const shapeHistory = [entry(0,shapeFirst), entry(1,shapeSecond)];
  const shapeBaseline = run(shapeHistory, shapeScenario, .01, shapeLineup);
  const shapePolicy = {
    basis:"authored_wide_and_half_space", evidence:"supported",
    winger:{receiverId:wideId, target:{x:3,y:54}},
    midfielder:{receiverId:"cm",
      origin:{x:33,y:35}, target:{x:22,y:40}, speedMetersPerSecond:5}
  };
  const shapePatch = {...shapeScenario, collectiveAttackShapePolicy:shapePolicy};
  const shapeFlag = {...shapeLineup, causalCollectiveAttackShapeVersion:1};
  const reshaped = run(shapeHistory, shapePatch, .01, shapeFlag);
  const shapeChoice = reshaped.evidence.meetingForward.spatialChoice;
  assert.equal(shapeChoice.collectiveAttackShape?.status, "changed");
  assert.equal(shapeChoice.selectedChoice, "central_layoff");
  assert.match(reshaped.cause, /halvkorridoren/);
  assert.deepEqual(shapeChoice.opponentReaction.formationGeometry.options
    .find(o => o.choice === "wide_layoff").target, shapePolicy.winger.target);
  assert.deepEqual(shapeChoice.opponentReaction.formationGeometry.options
    .find(o => o.choice === "central_layoff").target, shapePolicy.midfielder.target);
  const blockedShape = run(shapeHistory, {...shapePatch, staticCoveredLanes:["central"]}, .01, shapeFlag);
  assert.equal(blockedShape.evidence.meetingForward.spatialChoice.collectiveAttackShape.status,
    "no_supported_counter");
  assert.equal(blockedShape.evidence.meetingForward.spatialChoice.selectedChoice, null);
  const lateShape = {...shapePolicy, midfielder:{...shapePolicy.midfielder, speedMetersPerSecond:1}};
  assert.equal(run(shapeHistory, {...shapeScenario, collectiveAttackShapePolicy:lateShape}, .01, shapeFlag)
    .evidence.meetingForward.spatialChoice.collectiveAttackShape.status, "no_supported_counter");
  const badShape = {...shapePolicy, midfielder:{...shapePolicy.midfielder, target:{x:33,y:40}}};
  assert.deepEqual(run(shapeHistory, {...shapeScenario, collectiveAttackShapePolicy:badShape}, .01, shapeFlag), shapeBaseline);
  assert.deepEqual(run(shapeHistory, shapePatch, .01, shapeLineup), shapeBaseline);
  assert.equal(run(shapeHistory, shapePatch, .99, shapeFlag).status, "turnover");
  let shapeDraws = 0;
  const shapeInput = fixture(shapeHistory, shapePatch, shapeFlag);
  assert.deepEqual(resolveHighPressBuildUp(JSON.parse(JSON.stringify(shapeInput)),
    {rng:() => {shapeDraws++; return .01;}}), reshaped);
  assert.equal(shapeDraws, 1);
  assert.equal(reshaped.xgDeltaFor, shapeBaseline.xgDeltaFor);
  assert.equal(reshaped.xgDeltaAgainst, shapeBaseline.xgDeltaAgainst);
  const shapeClock = advanceMatchClock({...shapeInput, events:[{},{}]}).timeline[2];
  assert.deepEqual(shapeClock.tacticalPhase.evidence.meetingForward.spatialChoice.collectiveAttackShape,
    shapeChoice.collectiveAttackShape);
  assert.equal(shapeClock.tacticalXg, undefined);
  console.log("OK: collective width and half-space movement, blocked lane, clock and one roll");

  const plans = JSON.parse(readFileSync(new URL("../data/football_tactics.json", import.meta.url))).tactics;
  const nextPlan = plans.find(plan => plan.id === "direct_second_balls");
  const blockedPatch = {...shapePatch, staticCoveredLanes:["central"]};
  const firstLoss = entry(0, run([], blockedPatch, .99, shapeFlag));
  const secondLoss = entry(1, run([firstLoss], blockedPatch, .99, shapeFlag));
  const planInput = {...fixture([firstLoss,secondLoss], blockedPatch, shapeFlag), id:"v7-plan-replay-regression", events:[{},{}],
    activePlanSnapshot:plans.find(plan => plan.id === "patient_build_up"),
    autonomousPlanScenario:{basis:"authored_press_escape_plan", nextPlan}};
  const changedPlan = advanceMatchClock(planInput);
  assert.equal(changedPlan.activePlanSnapshot.id, "direct_second_balls");
  assert.equal(changedPlan.timeline[2].tacticalPhase.route, "direct_outlet");
  assert.deepEqual(changedPlan.planChanges[0].trigger.observedSegments, [0,1]);
  assert.deepEqual(changedPlan.timeline.slice(0,2), planInput.timeline);
  assert.deepEqual(advanceMatchClock(changedPlan), changedPlan);
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(planInput))).planChanges, changedPlan.planChanges);
  assert.match(changedPlan.planChanges[0].feedback, /to perioder på rad/);
  for (const input of [
    {...planInput, autonomousPlanScenario:undefined},
    {...planInput, timeline:[firstLoss]},
    {...planInput, timeline:[firstLoss, {...secondLoss, tacticalPhase:{...secondLoss.tacticalPhase, status:"breakthrough"}}]}
  ]) assert.equal(advanceMatchClock(input).selectedTacticId, "patient_build_up");
  const manual = {...planInput, planChanges:[{toPlanId:"patient_build_up"}]};
  assert.equal(advanceMatchClock(manual).selectedTacticId, "patient_build_up");
  console.log("OK: two blocked build-ups trigger one authored plan switch, manual choice takes precedence");
  // V7: only completed direct outlets under the chosen plan count.
  const autoChange = changedPlan.planChanges[0];
  const observedOutcome = changedPlan.timeline[2].tacticalPhase.status;
  assert.equal(autoChange.evaluation.status, "insufficient_evidence");
  assert.deepEqual(autoChange.evaluation.observations, [{segment:2,outcome:observedOutcome}]);
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(planInput))).planChanges,
    changedPlan.planChanges);
  const longerInput = {...planInput, events:[{},{},{}]};
  const firstObserved = advanceMatchClock(longerInput);
  assert.equal(firstObserved.planChanges[0].evaluation.status, "pending");
  const secondObserved = advanceMatchClock(firstObserved);
  assert.equal(secondObserved.planChanges[0].evaluation.observations.length, 2);
  assert.notEqual(secondObserved.planChanges[0].evaluation.status, "pending");
  assert.deepEqual(secondObserved.timeline.slice(0,3), firstObserved.timeline);
  const manualAfter = applyMatchPlanChange(firstObserved, plans.find(plan => plan.id === "patient_build_up"));
  assert.equal(manualAfter.planChanges[0].evaluation.status, "interrupted");
  assert.equal(manualAfter.activePlanSnapshot.id, "patient_build_up");
  assert.deepEqual(advanceMatchClock(manualAfter).planChanges[0], manualAfter.planChanges[0]);

  const direct = (segment,status,patch={}) => ({segment,tacticalPhase:{
    situation:"high_press_vs_build_up",planId:"direct_second_balls",route:"direct_outlet",status,...patch}});
  const evaluate = (a,b) => evaluateAutonomousPressEscapePlan(autoChange,[firstLoss,secondLoss,a,b]);
  assert.equal(evaluate(direct(2,"breakthrough"),direct(3,"breakthrough")).status,"improvement_observed");
  assert.equal(evaluate(direct(2,"turnover"),direct(3,"turnover")).status,"no_improvement_observed");
  assert.equal(evaluate(direct(2,"retained"),direct(3,"turnover")).status,"mixed_observed");
  assert.equal(evaluate(direct(2,"breakthrough"),direct(3,"breakthrough",{route:"third_man"})).status,"insufficient_evidence");
  assert.equal(evaluate(direct(2,"breakthrough"),direct(3,"breakthrough",{planId:"patient_build_up"})).status,"insufficient_evidence");
  assert.equal(evaluate(direct(2,"breakthrough"),direct(4,"breakthrough")).status,"insufficient_evidence");
  assert.equal(evaluate(direct(2,"breakthrough"),direct(3,"unknown")).status,"insufficient_evidence");
  assert.equal(evaluateAutonomousPressEscapePlan({toPlanId:"direct_second_balls"},[]),null);
  assert.equal(evaluateAutonomousPressEscapePlan({...autoChange,trigger:{...autoChange.trigger,observedSegments:[0,2]}},[]),null);
  console.log("OK: observed plan evaluation, limited sample, manual interruption and clock replay");

  const supportPolicy = {
    basis:"authored_second_ball_support",evidence:"supported",
    passerId:"gk",forwardId:"st",landing:{x:60,y:34},
    ballArrivalSeconds:2,opponentReadySeconds:4,
    candidates:[
      {playerId:"dm",origin:{x:35,y:34},speedMetersPerSecond:5,reactionSeconds:0},
      {playerId:"cm",origin:{x:52,y:34},speedMetersPerSecond:5,reactionSeconds:0.2}
    ]
  };
  const directInput = session({selectedTacticId:"direct_second_balls",
    tacticSnapshot:{id:"direct_second_balls"},lineupSnapshot:meetingXI});
  const supportInput = policy => ({...directInput,opponent:{...directInput.opponent,
    tacticalBehaviour:{...directInput.opponent.tacticalBehaviour,ownSecondBallSupport:policy}}});
  const baselineDirect = resolveHighPressBuildUp(directInput,{rng:()=>.01});
  let supportDraws=0;
  const supported = resolveHighPressBuildUp(supportInput(supportPolicy),{rng:()=>{supportDraws++;return .01;}});
  assert.equal(supportDraws,1);
  assert.equal(supported.evidence.secondBallSupport.selectedSupportId,"cm");
  assert.equal(supported.evidence.secondBallSupport.baselineSupportId,"dm");
  assert.deepEqual(supported.evidence.support.map(p=>p.playerId),["gk","st","cm"]);
  assert.equal(supported.evidence.secondBallSupport.candidates[0].reason,"too_late");
  assert.equal(supported.evidence.secondBallSupport.candidates[1].reason,"available");
  assert.equal(supported.xgDeltaFor,baselineDirect.xgDeltaFor);
  assert.equal(supported.xgDeltaAgainst,baselineDirect.xgDeltaAgainst);
  const tooLate = resolveHighPressBuildUp(supportInput({...supportPolicy,opponentReadySeconds:1}),{rng:()=>.01});
  assert.equal(tooLate.evidence.secondBallSupport.status,"no_supported_support");
  assert.equal(tooLate.probability,baselineDirect.probability);
  for(const patch of [
    {evidence:"unknown"},{passerId:"cb"},{landing:{x:106,y:34}},
    {candidates:[supportPolicy.candidates[0],supportPolicy.candidates[0]]},
    {candidates:[{...supportPolicy.candidates[1],speedMetersPerSecond:Infinity}]},
    {candidates:[{...supportPolicy.candidates[1],playerId:"absent"}]}
  ]) assert.deepEqual(resolveHighPressBuildUp(supportInput({...supportPolicy,...patch}),{rng:()=>.01}),baselineDirect);
  const supportReplay = JSON.parse(JSON.stringify(supportInput(supportPolicy)));
  assert.deepEqual(resolveHighPressBuildUp(supportReplay,{rng:()=>.01}),supported);
  assert.equal(resolveHighPressBuildUp(supportReplay,{rng:()=>.99}).status,"turnover");
  assert.equal(advanceMatchClock(supportReplay).timeline[0].tacticalPhase.evidence.secondBallSupport.selectedSupportId,"cm");
  console.log("OK: second-ball support arrival, late fallback, evidence and single execution roll");

  const responsePolicy={...supportPolicy,opponentAdaptation:{
    basis:"authored_second_ball_cover_response",evidence:"supported",advanceSeconds:2}};
  const responseInput=(policy,history)=>({...supportInput(policy),timeline:history,
    opponent:{...directInput.opponent,tacticalBehaviour:{
      ...directInput.opponent.tacticalBehaviour,pressCoordination:"collective",ownSecondBallSupport:policy}}});
  const responseRun=(policy,history,roll=.01)=>resolveHighPressBuildUp(responseInput(policy,history),{rng:()=>roll});
  const successful=responseRun(responsePolicy,[]);
  assert.equal(successful.status,"breakthrough");
  assert.equal(successful.evidence.secondBallSupport.opponentAdaptation,undefined);
  const completed=(segment,tacticalPhase)=>({segment,tacticalPhase});
  const repeated=[completed(0,successful),completed(1,successful)];
  const adapted=responseRun(responsePolicy,repeated);
  assert.deepEqual(adapted.evidence.secondBallSupport.opponentAdaptation,{
    basis:"simulated_repeated_direct_outlet_cover",observedSegments:[0,1],
    previousReadySeconds:4,readySeconds:2,advanceSeconds:2,
    status:"closed_window",previousSupportId:"cm"});
  assert.equal(adapted.evidence.secondBallSupport.selectedSupportId,null);
  assert.ok(adapted.probability<successful.probability);
  assert.equal(adapted.xgDeltaFor,successful.xgDeltaFor);
  assert.equal(adapted.xgDeltaAgainst,successful.xgDeltaAgainst);
  const partial=responseRun({...responsePolicy,opponentAdaptation:{...responsePolicy.opponentAdaptation,advanceSeconds:1}},repeated);
  assert.equal(partial.evidence.secondBallSupport.opponentAdaptation.status,"window_remains");
  assert.equal(partial.evidence.secondBallSupport.selectedSupportId,"cm");
  assert.equal(partial.probability,successful.probability);
  const beforeResponse=responseRun({...responsePolicy,opponentAdaptation:undefined},repeated);
  for(const history of [[],repeated.slice(0,1),
    [repeated[0],completed(1,{...successful,status:"turnover"})],
    [repeated[0],completed(1,{...successful,planId:"patient_build_up"})],
    [repeated[0],completed(3,successful)],
    [repeated[0],completed(1,{...successful,evidence:{...successful.evidence,
      secondBallSupport:{...successful.evidence.secondBallSupport,candidates:{}}}})]
  ]) assert.deepEqual(responseRun(responsePolicy,history),beforeResponse);
  for(const advanceSeconds of [0,3,Infinity]) assert.deepEqual(responseRun({
    ...responsePolicy,opponentAdaptation:{...responsePolicy.opponentAdaptation,advanceSeconds}},repeated),beforeResponse);
  assert.equal(responseRun({...responsePolicy,landing:{x:61,y:34}},repeated)
    .evidence.secondBallSupport.opponentAdaptation,undefined);
  let responseDraws=0;
  const replay=JSON.parse(JSON.stringify(responseInput(responsePolicy,repeated)));
  assert.deepEqual(resolveHighPressBuildUp(replay,{rng:()=>{responseDraws++;return .01}}),adapted);
  assert.equal(responseDraws,1);
  assert.match(responseRun(responsePolicy,repeated,.99).cause,/nedfallsrommet/);
  const clockResponse=advanceMatchClock({...replay,events:[{},{}]}).timeline[2];
  assert.deepEqual(clockResponse.tacticalPhase.evidence.secondBallSupport.opponentAdaptation,
    adapted.evidence.secondBallSupport.opponentAdaptation);
  console.log("OK: opponent anticipates repeated successful direct outlets, bounded cover and clock replay");

  // V10: an actual adapted loss is required, and the original plan needs
  // a current, supported central window rather than an assumed open lane.
  const returnHistory=[firstLoss,secondLoss,entry(2,successful),entry(3,successful)];
  const adaptedLoss=responseRun(responsePolicy,returnHistory,.99);
  assert.equal(adaptedLoss.evidence.secondBallSupport.opponentAdaptation.status,"closed_window");
  returnHistory.push(entry(4,adaptedLoss));
  const originalPlan=plans.find(p=>p.id==="patient_build_up");
  const centralAlternatives=shapeFirst.evidence.meetingForward.alternatives;
  const returnCue={basis:"authored_scenario",evidence:"supported",period:5,
    planId:"patient_build_up",carrierId:shapeFirst.evidence.meetingForward.forwardId,
    orientation:"forward",pressure:"light",releaseSeconds:1,
    windows:centralAlternatives.map(a=>({choice:a.choice,receiverId:a.receiverId,
      lane:a.choice==="central_layoff"?"open":"covered",arrivalSeconds:2,deadlineSeconds:4}))};
  const returnInput={...planInput,...shapeFlag,events:[{},{},{},{},{},{}],timeline:returnHistory,
    selectedTacticId:nextPlan.id,activePlanSnapshot:nextPlan,
    planChanges:[{...autoChange,evaluation:evaluateAutonomousPressEscapePlan(autoChange,returnHistory)}],
    autonomousPlanScenario:{...planInput.autonomousPlanScenario,
      returnPolicy:{basis:"authored_controlled_build_up_return",returnPlan:originalPlan}},
    opponent:{...planInput.opponent,tacticalBehaviour:{...planInput.opponent.tacticalBehaviour,
      ownOpponentReaction:undefined,ownSpaceChoice:returnCue,ownSecondBallSupport:responsePolicy}}};
  const returned=advanceMatchClock(returnInput);
  assert.equal(returned.activePlanSnapshot.id,"patient_build_up");
  assert.equal(returned.planChanges.length,2);
  assert.equal(returned.planChanges[1].trigger.basis,"adapted_direct_outlet_and_reopened_central_window");
  assert.equal(returned.planChanges[1].trigger.preview.choice,"central_layoff");
  assert.deepEqual(returned.timeline.slice(0,5),returnHistory);
  assert.equal(returned.timeline[5].tacticalPhase.evidence.meetingForward.spatialChoice.selectedChoice,"central_layoff");
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(returnInput))).planChanges,returned.planChanges);
  assert.equal(advanceMatchClock(returned).planChanges.length,2);
  const returnWithCue=cue=>({...returnInput,opponent:{...returnInput.opponent,tacticalBehaviour:{
    ...returnInput.opponent.tacticalBehaviour,ownSpaceChoice:cue}}});
  for(const input of [
    {...returnInput,autonomousPlanScenario:{...returnInput.autonomousPlanScenario,returnPolicy:undefined}},
    {...returnInput,planChanges:[...returnInput.planChanges,{toPlanId:"direct_second_balls"}]},
    {...returnInput,timeline:[...returnHistory.slice(0,4),entry(4,{...adaptedLoss,status:"breakthrough"})]},
    returnWithCue(undefined),returnWithCue({...returnCue,period:4}),
    returnWithCue({...returnCue,windows:returnCue.windows.map(w=>({...w,lane:"covered"}))})
  ]) assert.equal(advanceMatchClock(input).activePlanSnapshot.id,"direct_second_balls");
  console.log("OK: controlled return after adapted loss, current central window, manual precedence and save replay");

  const homeBrann = {...brannOpponent, isClubProfile:true, homeAway:"home", matchId:"league-brann-home"};
  const patient = planInput.activePlanSnapshot;
  const policy = createLeaguePressEscapePolicy(homeBrann, patient, nextPlan);
  assert.equal(policy?.basis, "league_home_press_escape");
  for (const patch of [{homeAway:"away"}, {id:"molde"}, {isPlayoff:true}, {matchId:null},
    {isClubProfile:false}, {tacticalBehaviour:{...homeBrann.tacticalBehaviour,passingLaneCover:"wide"}}]) {
    assert.equal(createLeaguePressEscapePolicy({...homeBrann,...patch}, patient, nextPlan), null);
  }
  const seedFor = (wanted) => Array.from({length:100}, (_,index) => "brann-league-regression-"+index)
    .find(id => [0,1].every(period => wanted(highPressPhaseRoll({id},period))));
  const ordinary = {...meetingSession, activePlanSnapshot:patient, opponent:homeBrann,
    autonomousPlanScenario:policy, id:seedFor(roll => roll > .8), events:[{},{}]};
  const first = advanceMatchClock(ordinary);
  const second = advanceMatchClock(first);
  assert.deepEqual(second.timeline.map(period => period.tacticalPhase.status), ["turnover","turnover"]);
  assert.equal(second.planChanges.length, 0);
  const third = advanceMatchClock(second);
  assert.equal(third.timeline[2].tacticalPhase.route, "direct_outlet");
  assert.equal(third.planChanges[0].trigger.basis, "repeated_league_build_up_losses");
  assert.match(finalizeMatchdaySession(third).planChanges[0].feedback, /mot Brann under samordnet press/);

  const kept = advanceMatchClock(advanceMatchClock(advanceMatchClock({
    ...ordinary, id:seedFor(roll => roll < .2)
  })));
  assert.equal(kept.planChanges.length, 0);
  assert.match(finalizeMatchdaySession(kept).pressEscapeReview, /beholdt kampplanen/);
  const manuallyChanged = advanceMatchClock(applyMatchPlanChange(second, plans.find(plan => plan.id === "wide_fast_433")));
  assert.equal(manuallyChanged.activePlanSnapshot.id, "wide_fast_433");
  assert.equal(manuallyChanged.planChanges.length, 1);
  assert.match(finalizeMatchdaySession(manuallyChanged).pressEscapeReview, /manuelle kampplanvalget fikk forrang/);
  const rosenborg = leagueProfiles.find(profile => profile.clubId === "rosenborg");
  const homeRosenborg = {...homeBrann, ...rosenborg, id:"rosenborg", name:"Rosenborg", matchId:"league-rosenborg-home"};
  const rosePolicy = createLeaguePressEscapePolicy(homeRosenborg, patient, nextPlan);
  assert.equal(rosePolicy?.basis, "league_home_press_escape");
  assert.equal(createLeaguePressEscapePolicy({...homeRosenborg, matchupStyles:[]}, patient, nextPlan), null);
  assert.equal(createLeaguePressEscapePolicy({...homeRosenborg, homeAway:"away"}, patient, nextPlan), null);
  const roseMatch = {...ordinary, opponent:homeRosenborg, autonomousPlanScenario:rosePolicy};
  const roseResult = advanceMatchClock(advanceMatchClock(advanceMatchClock(roseMatch)));
  assert.equal(roseResult.timeline[2].tacticalPhase.route, "direct_outlet");
  assert.match(finalizeMatchdaySession(roseResult).planChanges[0].feedback, /mot Rosenborg under samordnet press/);
  const legacyPilot = {...second, autonomousPlanScenario:{...policy, basis:"league_brann_home_press_escape"}};
  assert.equal(advanceMatchClock(legacyPilot).planChanges[0].trigger.basis, "repeated_league_build_up_losses");
  assert.equal(third.planChanges[0].evaluation.status,"insufficient_evidence");
  assert.equal(third.planChanges[0].evaluation.observations.length,1);
  assert.match(finalizeMatchdaySession(third).pressEscapeReview,/For få sammenlignbare/);
  assert.equal(roseResult.planChanges[0].evaluation.status,"insufficient_evidence");
  assert.match(finalizeMatchdaySession(roseResult).pressEscapeReview,/simulerte utfall/);
  const leagueLong = {...ordinary,events:[{},{},{}]};
  const leaguePending = advanceMatchClock(advanceMatchClock(advanceMatchClock(leagueLong)));
  assert.equal(leaguePending.planChanges[0].evaluation.status,"pending");
  const leagueFinal = advanceMatchClock(leaguePending);
  const leagueEvaluation = leagueFinal.planChanges[0].evaluation;
  assert.equal(leagueEvaluation.observations.length,2);
  assert.notEqual(leagueEvaluation.status,"pending");
  assert.deepEqual(leagueEvaluation,evaluateAutonomousPressEscapePlan(leagueFinal.planChanges[0],leagueFinal.timeline,true));
  assert.deepEqual(advanceMatchClock(JSON.parse(JSON.stringify(leaguePending))).planChanges,leagueFinal.planChanges);
  assert.deepEqual(advanceMatchClock(leagueFinal),leagueFinal);
  assert.equal(leagueFinal.planChanges.length,1);
  assert.match(finalizeMatchdaySession(leagueFinal).pressEscapeReview,/ikke en måling av vunne andreballer/);
  const leagueInterrupted = applyMatchPlanChange(leaguePending,patient);
  assert.equal(leagueInterrupted.planChanges[0].evaluation.status,"interrupted");
  assert.deepEqual(advanceMatchClock(leagueInterrupted).planChanges[0],leagueInterrupted.planChanges[0]);
  assert.match(finalizeMatchdaySession(advanceMatchClock(leagueInterrupted)).pressEscapeReview,/avbrutt/);
  const leagueEval = (a,b) => evaluateAutonomousPressEscapePlan(leagueFinal.planChanges[0],[...second.timeline,a,b]);
  assert.equal(leagueEval(direct(2,"breakthrough"),direct(3,"retained")).status,"improvement_observed");
  assert.equal(leagueEval(direct(2,"turnover"),direct(3,"turnover")).status,"no_improvement_observed");
  assert.equal(leagueEval(direct(2,"retained"),direct(3,"turnover")).status,"mixed_observed");
  assert.equal(leagueEval(direct(2,"breakthrough"),direct(3,"breakthrough",{route:"third_man"})).status,"insufficient_evidence");
  // V12 uses a controlled history of resolved direct phases; no authored geometry.
  const directPilot={...third,events:[{},{},{},{},{}],timeline:second.timeline,
    activePlanSnapshot:nextPlan,selectedTacticId:nextPlan.id};
  const leagueSuccess=resolveHighPressBuildUp(directPilot,{rng:()=>.01});
  assert.equal(leagueSuccess.route,"direct_outlet");
  assert.equal(leagueSuccess.status,"breakthrough");
  assert.equal(leagueSuccess.evidence.directFlick,undefined);
  const leagueHistory=[...second.timeline,
    {segment:2,tacticalPhase:leagueSuccess},{segment:3,tacticalPhase:leagueSuccess}];
  const leagueChange={...third.planChanges[0],
    evaluation:evaluateAutonomousPressEscapePlan(third.planChanges[0],leagueHistory)};
  const v12Input={...directPilot,timeline:leagueHistory,planChanges:[leagueChange]};
  const legacyInput={...v12Input,autonomousPlanScenario:{...policy,directResponseVersion:undefined}};
  const legacyDirect=resolveHighPressBuildUp(legacyInput,{rng:()=>.01});
  let v12Draws=0;
  const v12Response=resolveHighPressBuildUp(v12Input,{rng:()=>{v12Draws++;return .01;}});
  assert.equal(v12Draws,1);
  assert.deepEqual(v12Response.evidence.leagueDirectResponse.observedSegments,[2,3]);
  assert.deepEqual(v12Response.evidence.leagueDirectResponse.playerIds,leagueSuccess.evidence.support.map(p=>p.playerId));
  assert.equal(v12Response.evidence.leagueDirectResponse.extraRandomDraws,0);
  assert.ok(v12Response.probability<legacyDirect.probability);
  assert.equal(v12Response.xgDeltaFor,legacyDirect.xgDeltaFor);
  assert.equal(v12Response.xgDeltaAgainst,legacyDirect.xgDeltaAgainst);
  assert.deepEqual(resolveHighPressBuildUp(JSON.parse(JSON.stringify(v12Input)),{rng:()=>.01}),v12Response);
  const clockV12=advanceMatchClock(v12Input);
  assert.deepEqual(clockV12.timeline.slice(0,4),leagueHistory);
  assert.deepEqual(clockV12.timeline[4].tacticalPhase.evidence.leagueDirectResponse,v12Response.evidence.leagueDirectResponse);
  assert.equal(clockV12.planChanges.length,1);
  const boundary=(v12Response.probability+legacyDirect.probability)/2;
  assert.equal(resolveHighPressBuildUp(v12Input,{rng:()=>boundary}).status,"turnover");
  assert.equal(resolveHighPressBuildUp(legacyInput,{rng:()=>boundary}).status,"breakthrough");
  const changeHistory=(phase)=>[...leagueHistory.slice(0,3),{segment:3,tacticalPhase:phase}];
  for (const input of [
    legacyInput,
    {...v12Input,planChanges:[leagueChange,{toPlanId:"direct_second_balls"}]},
    {...v12Input,timeline:changeHistory({...leagueSuccess,status:"turnover"})},
    {...v12Input,timeline:changeHistory({...leagueSuccess,evidence:{...leagueSuccess.evidence,
      support:leagueSuccess.evidence.support.map((p,i)=>i===1?{...p,playerId:"other"}:p)}})},
    {...v12Input,opponent:{...homeBrann,homeAway:"away"}},
    {...v12Input,opponent:{...homeBrann,tacticalBehaviour:{...homeBrann.tacticalBehaviour,ownSecondBallSupport:{}}}},
    {...v12Input,planChanges:[{...leagueChange,evaluation:{...leagueChange.evaluation,status:"mixed_observed"}}]}
  ]) assert.equal(resolveHighPressBuildUp(input,{rng:()=>.01}).evidence.leagueDirectResponse,undefined);
  // Ordinary match clock has at most four periods. A direct plan chosen at
  // kickoff can be anticipated within this clock; a V11 switch cannot yet.
  const kickoffPolicy=createLeaguePressEscapePolicy(homeBrann,nextPlan,nextPlan);
  assert.equal(kickoffPolicy.directResponseVersion,1);
  const kickoff={...directPilot,tacticSnapshot:nextPlan,activePlanSnapshot:nextPlan,
    autonomousPlanScenario:kickoffPolicy,events:[{},{},{}],planChanges:[],
    timeline:[{segment:0,tacticalPhase:leagueSuccess},{segment:1,tacticalPhase:leagueSuccess}]};
  const kickoffResponse=resolveHighPressBuildUp(kickoff,{rng:()=>.01});
  assert.deepEqual(kickoffResponse.evidence.leagueDirectResponse.observedSegments,[0,1]);
  const kickoffClock=advanceMatchClock(kickoff);
  assert.deepEqual(kickoffClock.timeline[2].tacticalPhase.evidence.leagueDirectResponse.observedSegments,[0,1]);
  assert.equal(kickoffClock.planChanges.length,0);
  assert.equal(finalizeMatchdaySession(kickoffClock).pressEscapeReview,undefined);
  assert.equal(resolveHighPressBuildUp({...kickoff,tacticSnapshot:patient},{rng:()=>.01}).evidence.leagueDirectResponse,undefined);
  assert.equal(resolveHighPressBuildUp({...kickoff,planChanges:[{toPlanId:"direct_second_balls"}]},{rng:()=>.01}).evidence.leagueDirectResponse,undefined);
  console.log("OK: V12 league route anticipation, same actors, single roll, causal boundary, replay and exclusions");
  console.log("OK: V11 league evaluation, limited evidence, replay, reporting and manual interruption");
  console.log("OK: home league pilot with Brann profile, actual match periods, reporting and manual precedence");







}


 // Clock V2 scheduling foundation. No live simulation path is activated here.
{
  const legacy=buildMatchClockSchedule(3);
  assert.deepEqual(legacy.map(p=>p.range),[{from:1,to:23},{from:24,to:45},{from:46,to:68},{from:69,to:90}]);
  const schedule=buildMatchClockSchedule(3,2);
  assert.equal(schedule.length,18);
  assert.deepEqual(schedule.filter(p=>p.endsBlock).map(p=>p.range.to),[20,45,70,90]);
  assert.deepEqual(schedule.filter(p=>p.managerEventIndex!==null).map(p=>p.managerEventIndex),[0,1,2]);
  assert.equal(schedule.filter(p=>p.fullTime).length,1);
  assert.ok(schedule.every(p=>p.durationMinutes===5));
  assert.equal(schedule.reduce((sum,p)=>sum+p.durationMinutes,0),90);
  assert.ok(Math.abs(schedule.reduce((sum,p)=>sum+p.durationShare,0)-1)<1e-12);
  assert.deepEqual(schedule.map(p=>p.range.from),Array.from({length:18},(_,i)=>5*i+1));
  assert.deepEqual(schedule.map(p=>p.range.to),Array.from({length:18},(_,i)=>5*i+5));
  assert.deepEqual([0,4,9,14].map(i=>nextMatchClockBlock(schedule,schedule.slice(0,i)).length),[4,5,5,4]);
  assert.deepEqual(nextMatchClockBlock(schedule,schedule.slice(0,2)).map(p=>p.segment),[2,3]);
  assert.equal(nextMatchClockBlock(schedule,schedule),null);
  assert.equal(nextMatchClockBlock(schedule,[{segment:1,range:{from:1,to:5}}]),null);
  assert.equal(nextMatchClockBlock(schedule,[{segment:0,range:{from:1,to:6}}]),null);
  assert.deepEqual(nextMatchClockBlock(schedule,JSON.parse(JSON.stringify(schedule.slice(0,9)))),schedule.slice(9,14));
  for(const n of [0,1,2,4,-1,NaN]) assert.equal(buildMatchClockSchedule(n,2),null);
  assert.equal(buildMatchClockSchedule(3,99),null);
  for(const n of [0,1,2,3]) assert.equal(buildMatchClockSchedule(n).length,n+1);
  console.log("OK: clock V2 schedule, manager boundaries, exact 90 minutes, save cursor and legacy compatibility");
}

{
  const baseline={for:1.62,against:1.08},delta={for:.12,against:-.03};
  const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10);
  const allocate=s=>s.map(p=>allocateOpenPlayXg(p.durationMinutes,baseline,delta));
  const old=allocate(buildMatchClockSchedule(3)),next=allocate(buildMatchClockSchedule(3,2));
  for(const side of ["for","against"]) {
    close(old.reduce((n,p)=>n+p.baseline[side],0),baseline[side]);
    close(next.reduce((n,p)=>n+p.baseline[side],0),baseline[side]);
    close(next.reduce((n,p)=>n+p.requestedDelta[side],0),4*delta[side]);
    close(old.reduce((n,p)=>n+p.expectedGoals[side],0),next.reduce((n,p)=>n+p.expectedGoals[side],0));
  }
  const report=reportClockXg(next);
  assert.deepEqual(report.total,{for:2.10,against:.96});
  for(const side of ["for","against"]) close(report.entries.reduce((n,p)=>n+p[side],0),report.total[side]);
  const low=allocateOpenPlayXg(5,{for:0,against:.1},{for:-.12,against:-.2});
  assert.deepEqual(low.expectedGoals,{for:0,against:0});
  close(low.appliedDelta.against,-low.baseline.against);
  const varied=next.map((p,i)=>i<4?p:allocateOpenPlayXg(5,{for:2,against:1},delta));
  close(varied.reduce((n,p)=>n+p.baseline.for,0),1.62*20/90+2*70/90);
  assert.deepEqual(reportClockXg(JSON.parse(JSON.stringify(next))),report);
  for(const n of [0,-1,91,2.5,NaN]) assert.equal(allocateOpenPlayXg(n,baseline,delta),null);
  assert.equal(allocateOpenPlayXg(5,{for:-1,against:1},delta),null);
  assert.equal(allocateOpenPlayXg(5,baseline,{for:NaN,against:0}),null);
  assert.equal(reportClockXg([{expectedGoals:{for:-1,against:0}}]),null);
  console.log("OK: clock V2 open-play xG conservation, changing rates, signed clamp and additive rounding");
}

{
  const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10);
  const zero=openPlayChanceBudget(0,{from:1,to:5},0);
  assert.equal(zero.count,0);
  assert.equal(openPlayChanceBudget(.05,{from:1,to:5},.9).count,0);
  assert.equal(openPlayChanceBudget(.05,{from:1,to:5},.1).count,1);
  // Integrate over an evenly spaced grid of count draws; not random test noise.
  for(const version of [1,2]) {
    const schedule=buildMatchClockSchedule(3,version);
    let expected=0, observed=0, expectedShotXg=0, sampledXg=0;
    for(const period of schedule) {
      const budget=2.1*period.durationShare;
      const sample=openPlayChanceBudget(budget,period.range,.5);
      expected+=sample.expectedCount;
      expectedShotXg+=sample.budgetXg;
      for(let k=0;k<3000;k++) {
        const s=openPlayChanceBudget(budget,period.range,(k+.5)/3000);
        observed+=s.count/3000;
        sampledXg+=s.sampledXg/3000;
        assert.ok(s.chances.every(c=>c.minute>=period.range.from && c.minute<=period.range.to && c.quality===1/3));
      }
    }
    close(expected,6.3);
    close(expectedShotXg,2.1);
    assert.ok(Math.abs(observed-6.3)<.004);
    assert.ok(Math.abs(sampledXg-2.1)<.002);
  }
  const schedule=buildMatchClockSchedule(3,2);
  for(let minute=1;minute<=90;minute++) assert.equal(dedicatedShotPeriod(schedule,minute),Math.floor((minute-1)/5));
  assert.equal(dedicatedShotPeriod(schedule,45),8);
  assert.equal(dedicatedShotPeriod(schedule,46),9);
  assert.equal(dedicatedShotPeriod([...schedule,schedule[0]],3),null);
  assert.equal(dedicatedShotPeriod(schedule,0),null);
  assert.equal(openPlayChanceBudget(-.1,{from:1,to:5},.5),null);
  assert.equal(openPlayChanceBudget(.1,{from:5,to:1},.5),null);
  assert.equal(openPlayChanceBudget(.1,{from:1,to:5},1),null);
  assert.deepEqual(openPlayChanceBudget(.55,{from:6,to:10},.2),openPlayChanceBudget(.55,{from:6,to:10},.2));
  console.log("OK: clock V2 candidate shot frequency, expected xG and single-period dedicated shot mapping");
}

{
  const schedule=buildMatchClockSchedule(3,2);
  const legacySchedule=buildMatchClockSchedule(3);
  const high={situation:"high_press_vs_build_up",status:"breakthrough",evidence:{coordination:"collective"}};
  const counter={situation:"our_press_vs_opponent_build_up",status:"regain",evidence:{regainCounterpress:{mechanism:"ball_near_collective",status:"released"}}};
  const entry=(p,phase=high)=>({segment:p.segment,range:p.range,expectedGoals:{for:.1,against:.1},tacticalPhase:phase});
  const base={causalOpponentPressWorkloadVersion:1,events:[{},{},{}],opponent:{tacticalBehaviour:{counterpressAfterLoss:"ball_near_collective",pressCoordination:"collective"}}};
  const make=(n)=>({...base,matchClockVersion:2,timeline:schedule.slice(0,n).map(p=>entry(p))});
  const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-12);
  for(let i=0;i<=18;i++){
    const result=opponentPressWorkload(make(i));
    assert.equal(result.highPress,i);
    assert.equal(result.qualifyingMinutes,i*5);
    close(result.adjustment,.08*i*5/90);
  }
  close(opponentPressWorkload({...base,timeline:legacySchedule.map(p=>entry(p))}).adjustment,.08);
  close(opponentPressWorkload(make(18)).adjustment,.08);
  close(opponentPressWorkload(make(4)).adjustment,.08*20/90);
  const mixed={...make(3),timeline:[entry(schedule[0]),entry(schedule[1],counter),entry(schedule[2],null)]};
  const result=opponentPressWorkload(mixed);
  assert.equal(result.highPress,1);
  assert.equal(result.counterpress,1);
  assert.equal(result.qualifyingMinutes,10);
  close(result.adjustment,.08*10/90);
  assert.deepEqual(opponentPressWorkload(JSON.parse(JSON.stringify(mixed))),result);
  assert.equal(opponentPressWorkload({...make(1),events:[]}),null);
  assert.equal(opponentPressWorkload({...make(1),timeline:[{...entry(schedule[0]),range:{from:1,to:90}}]}),null);
  assert.equal(opponentPressWorkload({...make(2),timeline:[entry(schedule[0]),entry(schedule[0])]}),null);
  assert.equal(opponentPressWorkload({...make(1),causalOpponentPressWorkloadVersion:undefined}),null);
  assert.equal(opponentPressWorkload({...make(1),opponent:{tacticalBehaviour:{pressCoordination:"individual"}}}),null);
  assert.equal(opponentPressWorkload({...make(1),timeline:[{...entry(schedule[0]),expectedGoals:null}]}).qualifyingMinutes,0);
  console.log("OK: fine clock workload by qualifying elapsed minutes, old saves, mixed phases and corrupt history");
}

{
  // Actual engine, isolated open-play pilot. No app flag or migration.
  const events=[{id:"pilot_1"},{id:"pilot_2"},{id:"pilot_3"}];
  const initial=session({id:"fine-clock-test",phase:"event_1",matchClockVersion:2,events});
  const before=JSON.stringify(initial);
  const oldRandom=Math.random;
  let played=initial;
  try {
    Math.random=()=>.42;
    for(const [block,end,count] of [[0,20,4],[1,45,9],[2,70,14],[3,90,18]]) {
      if(block>0)played={...played,phase:`event_${Math.min(block+1,3)}`,decisions:[...played.decisions,{effects:{}}]};
      const start=played.timeline.length;
      played=advanceMatchClockBlock(played);
      assert.equal(played.timeline.length,count);
      assert.equal(currentMatchMinute(played),end);
      assert.equal(played.timeline.at(-1).endsManagerBlock,true);
      assert.ok(played.timeline.slice(start).every(p=>p.clockBlock===block && p.range.to-p.range.from===4));
      assert.equal(advanceMatchClock(played),played,"must stop at manager boundary");
      assert.equal(advanceMatchClockBlock(played),played);
      if(block<3)assert.equal(finalizeMatchdaySession(played),null);
      played=JSON.parse(JSON.stringify(played));
    }
    const result=finalizeMatchdaySession(played);
    assert.ok(result);
    assert.equal(result.matchClockVersion,2);
    assert.deepEqual(result.score,played.score);
    assert.equal(result.timeline.length,18);
    for(const side of ["for","against"]){
      const budget=played.timeline.reduce((n,p)=>n+p.expectedGoals[side],0);
      const sampled=played.minuteLog.filter(e=>e.side===side&&["goal","chance"].includes(e.type)).reduce((n,e)=>n+e.quality,0);
      assert.ok(Math.abs(result.expectedGoals[side]-budget)<.006);
      assert.ok(Math.abs(result.sampledShotXg[side]-sampled)<.006);
      assert.equal(result.score[side],played.minuteLog.filter(e=>e.side===side&&e.type==="goal").length);
    }
    assert.equal(JSON.stringify(initial),before);
    const first=advanceMatchClock(initial);
    assert.equal(currentMatchMinute(first),5);
    const logged=logMatchMoment(logMatchMoment(first,{detail:"a"}),{detail:"b"});
    assert.equal(logged.minuteLog.at(-1).minute,5);
    assert.equal(advanceMatchClockBlock(first).timeline.length,4);
    const malformed={...first,timeline:[{...first.timeline[0],range:{from:1,to:6}}]};
    assert.equal(advanceMatchClockBlock(malformed),malformed);
    const specialist={...initial,events:[{id:"penalty_scenario"},...events.slice(1)]};
    assert.equal(advanceMatchClockBlock(specialist),specialist);
    const premature={...initial,decisions:[{}]};
    assert.equal(advanceMatchClockBlock(premature),premature);
    const legacy={...initial,matchClockVersion:undefined};
    assert.equal(advanceMatchClockBlock(legacy).timeline.length,1);
  }finally{Math.random=oldRandom;}
  console.log("OK: fine clock actual engine open-play pilot, three decision boundaries, 90 minutes, saved resume and separate xG ledgers");
}

{
  const penalty=(period,side,extra={})=>({lawVersion:"2026/27",basis:"authored_scenario",evidence:"supported",
    context:"in_match",side,otherOffencesExcluded:true,refereeSignal:true,penaltyAwarded:true,
    case:"legal_shot",procedureConfirmed:true,period,actorPlayerId:side==="for"?"st":"gk",...extra});
  const event=c=>({id:"penalty_scenario",penaltyScenario:c});
  const run=events=>{
    let played=session({id:"fine-specialists",phase:"event_1",matchClockVersion:2,fineClockSpecialistsVersion:1,
      causalPenaltyVersion:1,causalFinishingDuelVersion:1,events,
      lineupSnapshot:[...lineup,player("rw","RW"),player("lw","LW"),player("cb2","CB")]});
    for(let block=0;block<4;block++){
      if(block)played={...played,phase:`event_${Math.min(block+1,3)}`,decisions:[...played.decisions,{effects:{}}]};
      played=advanceMatchClockBlock(played);
      assert.equal(played.timeline.length,[4,9,14,18][block]);
      played=JSON.parse(JSON.stringify(played));
    }
    return played;
  };
  const oldRandom=Math.random;
  try{
    Math.random=()=>.42;
    const played=run([event(penalty(0,"for")),{id:"pilot_2"},event(penalty(2,"against"))]);
    const result=finalizeMatchdaySession(played);
    assert.ok(result);
    const shots=played.minuteLog.filter(x=>x.penaltyShot);
    assert.equal(shots.length,2);
    assert.deepEqual(shots.map(x=>x.side),["for","against"]);
    assert.deepEqual(shots.map(x=>x.quality),[.75,.75]);
    assert.ok(shots[0].minute>=16&&shots[0].minute<=20);
    assert.ok(shots[1].minute>=66&&shots[1].minute<=70);
    assert.deepEqual(result.dedicatedShotXg,{for:.75,against:.75});
    for(const side of ["for","against"]){
      assert.ok(Math.abs(result.expectedGoals[side]-result.nonDedicatedBudgetXg[side]-.75)<.011);
      for(const p of played.timeline)assert.ok(Math.abs(p.expectedGoals[side]-p.nonDedicatedBudgetXg[side]-p.dedicatedShotXg[side])<1e-9);
    }
    assert.deepEqual(played.timeline.filter(p=>p.tacticalPhase?.situation==="penalty_kick").map(p=>p.segment),[3,13]);
    const retake=run([event(penalty(0,"for",{case:"accidental_double_touch",kickResult:"entered",advantageApplied:false})),
      {id:"pilot_2"},{id:"pilot_3"}]);
    assert.equal(retake.timeline[3].tacticalPhase?.status,"retake");
    assert.equal(retake.minuteLog.filter(x=>x.penaltyShot).length,0);
    assert.deepEqual(finalizeMatchdaySession(retake).dedicatedShotXg,{for:0,against:0});
    const duel={basis:"authored_scenario",evidence:"supported",period:0,side:"for",openPlay:true,
      ballControl:"controlled",angle:"central",distance:"near",defenderPressure:"none",keeperState:"set",
      shotAccess:"open",lobAccess:"closed",roundAccess:"closed",passAccess:"closed",retentionAccess:"closed",
      actorPlayerId:"st",supportPlayerId:null,defenderPlayerId:null};
    const finish=run([{id:"finishing_duel_scenario",finishingScenario:duel},{id:"pilot_2"},{id:"pilot_3"}]);
    const duelShots=finish.minuteLog.filter(x=>x.duelShot);
    assert.equal(duelShots.length,1);
    assert.equal(duelShots[0].quality,finish.timeline[3].tacticalPhase.evidence.duelShot.quality);
    assert.equal(finalizeMatchdaySession(finish).dedicatedShotXg.for,duelShots[0].quality);
    const wrong={...played, timeline:played.timeline.map((p,i)=>i===3?{...p,dedicatedShotXg:{for:1,against:0}}:p)};
    assert.equal(finalizeMatchdaySession(wrong),null);
  }finally{Math.random=oldRandom;}
  console.log("OK: fine clock penalty/duel integration, once-only dedicated shots, retake, full-time ledger, save and corruption checks");
}

{
  // A sourced collective-cover profile qualifies a generic model, not a
  // claim about observed timings. Actual lineup IDs are used each period.
  const baseline={...meetingSession,causalAutonomousSpaceChoiceVersion:1,
    causalOpponentReactionWindowsVersion:1,causalCollectiveOpponentCoverVersion:1,
    timeline:[],opponent:{...meetingSession.opponent,id:"rosenborg",isClubProfile:true,
      tacticalBehaviourEvidence:{sources:[{url:"https://example.invalid/model-test"}]}}};
  const pilot={...baseline,causalLeagueReactionPilotVersion:1};
  const run=(s,roll=.01)=>resolveHighPressBuildUp(s,{rng:()=>roll});
  const legacy=run(baseline),played=run(pilot);
  const spatial=played.evidence.meetingForward.spatialChoice;
  const reaction=spatial.opponentReaction;
  assert.equal(reaction.version,2);
  assert.equal(reaction.scenarioOrigin.basis,"simulated_league_collective_cover_v1_not_tracking");
  assert.equal(reaction.scenarioOrigin.timingBasis,"provisional_model_constants_not_observed");
  assert.equal(reaction.options.find(o=>o.choice==="central_layoff").laneState,"covered");
  assert.equal(reaction.options.find(o=>o.choice==="wide_layoff").laneState,"open");
  assert.equal(spatial.selectedChoice,"wide_layoff");
  assert.equal(played.evidence.meetingForward.choice,"wide_layoff");
  assert.equal(reaction.extraRandomDraws,0);
  assert.equal(legacy.evidence.meetingForward.spatialChoice,undefined);
  let draws=0;
  assert.deepEqual(resolveHighPressBuildUp(pilot,{rng:()=>{draws++;return .01}}),played);
  assert.equal(draws,1);
  assert.deepEqual(run(JSON.parse(JSON.stringify(pilot))),played);
  const forward=pilot.lineupSnapshot.find(p=>p.playerId===played.evidence.meetingForward.forwardId);
  const alternatives=played.evidence.meetingForward.alternatives.map(a=>({choice:a.choice,
    receiver:pilot.lineupSnapshot.find(p=>p.playerId===a.receiverId)}));
  const authored=createLeagueOpponentReactionCue(pilot,forward,alternatives);
  assert.ok(authored);
  const withHistory={...pilot,timeline:[{segment:0}]};
  assert.equal(createLeagueOpponentReactionCue(withHistory,forward,alternatives).cue.period,1);
  const malformed=[{...pilot,causalLeagueReactionPilotVersion:undefined},
    {...pilot,causalCollectiveOpponentCoverVersion:undefined},
    {...pilot,opponent:{...pilot.opponent,isClubProfile:false}},
    {...pilot,opponent:{...pilot.opponent,isPlayoff:true}},
    {...pilot,opponent:{...pilot.opponent,tacticalBehaviourEvidence:undefined}},
    {...pilot,opponent:{...pilot.opponent,tacticalBehaviour:{...pilot.opponent.tacticalBehaviour,passingLaneCover:"wide"}}},
    {...pilot,opponent:{...pilot.opponent,tacticalBehaviour:{...pilot.opponent.tacticalBehaviour,ownOpponentReaction:{bad:true}}}},
    {...pilot,lineupSnapshot:pilot.lineupSnapshot.slice(0,10)}];
  for(const s of malformed)assert.equal(createLeagueOpponentReactionCue(s,forward,alternatives),null);
  const explicit={...pilot,opponent:{...pilot.opponent,tacticalBehaviour:{
    ...pilot.opponent.tacticalBehaviour,ownOpponentReaction:authored.cue}}};
  const explicitReaction=run(explicit).evidence.meetingForward.spatialChoice.opponentReaction;
  assert.equal(explicitReaction.scenarioOrigin,undefined);
  assert.deepEqual(explicitReaction.options,reaction.options);
  const late={...explicit,opponent:{...explicit.opponent,tacticalBehaviour:{
    ...explicit.opponent.tacticalBehaviour,ownOpponentReaction:{...authored.cue,
      movements:authored.cue.movements.map(m=>m.choice==="wide_layoff"?{...m,readySeconds:4}:m)}}}};
  const lateSpatial=run(late).evidence.meetingForward.spatialChoice;
  assert.equal(lateSpatial.opponentReaction.options.find(o=>o.choice==="wide_layoff").laneState,"covered");
  assert.equal(lateSpatial.status,"no_supported_option");
  assert.equal(lateSpatial.selectedChoice,null);
  console.log("OK: league collective reaction pilot, actual actors, explicit provenance, legacy and one draw");
}

{
  // V2 learns only from two consecutive successful, explicitly open exits.
  // Same random draw; no retroactive edits or independent outcome bonus.
  const base={...meetingSession,causalAutonomousSpaceChoiceVersion:1,
    causalOpponentReactionWindowsVersion:1,causalCollectiveOpponentCoverVersion:1,
    causalLeagueReactionPilotVersion:2,timeline:[],
    opponent:{...meetingSession.opponent,id:"brann",isClubProfile:true,
      tacticalBehaviourEvidence:{sources:[{url:"https://example.invalid/model-test"}]}}};
  const run=(timeline=[],extra={},roll=.01)=>resolveHighPressBuildUp({...base,timeline,...extra},{rng:()=>roll});
  const spatial=p=>p.evidence.meetingForward.spatialChoice;
  const reaction=p=>spatial(p).opponentReaction;
  const entry=(segment,tacticalPhase)=>({segment,tacticalPhase,expectedGoals:{for:.2,against:.1}});
  const first=run(),second=run([entry(0,first)]);
  assert.equal(first.status,"breakthrough");
  assert.equal(second.status,"breakthrough");
  assert.equal(reaction(first).scenarioOrigin.memory,null);
  assert.equal(reaction(second).scenarioOrigin.memory,null);
  const history=[entry(0,first),entry(1,second)],snapshot=JSON.stringify(history);
  const adapted=run(history),r=reaction(adapted),memory=r.scenarioOrigin.memory;
  assert.equal(r.scenarioOrigin.version,2);
  assert.equal(memory.lane,"left_wide");
  assert.deepEqual(memory.observations.map(o=>o.segment),[0,1]);
  assert.equal(memory.baselineReactionSeconds,3);
  assert.equal(memory.adjustedReactionSeconds,1);
  assert.equal(r.scenarioOrigin.timing.reactionSeconds,1);
  assert.equal(r.options.find(o=>o.choice==="wide_layoff").laneState,"covered");
  assert.equal(spatial(adapted).status,"no_supported_option");
  assert.equal(spatial(adapted).selectedChoice,null);
  const legacy=run(history,{causalLeagueReactionPilotVersion:1});
  assert.equal(reaction(legacy).scenarioOrigin.version,1);
  assert.equal(reaction(legacy).scenarioOrigin.timing.reactionSeconds,3);
  assert.equal(reaction(legacy).options.find(o=>o.choice==="wide_layoff").laneState,"open");
  assert.equal(reaction(run([...history,entry(2,adapted)])).scenarioOrigin.memory,null);
  for(const bad of [
    [history[0],{...history[1],segment:0}],
    [history[0],{...history[1],expectedGoals:null}],
    [history[0],entry(1,{...second,status:"turnover"})],
    [history[0],entry(1,{...second,planId:"other"})],
    [history[0],entry(1,run([entry(0,first)],{},.99999))],
    [history[0],entry(1,run([entry(0,first)],{causalLeagueReactionPilotVersion:1}))]
  ])assert.equal(reaction(run(bad)).scenarioOrigin.memory,null);
  const mirrored=base.lineupSnapshot.map(p=>p.playerId==="lw"?{...p,position:"RW"}:
    p.playerId==="rw"?{...p,position:"LW"}:p);
  const opposite=run(history,{lineupSnapshot:mirrored});
  assert.equal(reaction(opposite).scenarioOrigin.wideLane,"right_wide");
  assert.equal(reaction(opposite).scenarioOrigin.memory,null);
  assert.deepEqual(run(JSON.parse(snapshot)),adapted);
  assert.equal(JSON.stringify(history),snapshot);
  let draws=0;
  assert.deepEqual(resolveHighPressBuildUp({...base,timeline:history},{rng:()=>{draws++;return .01}}),adapted);
  assert.equal(draws,1);
  console.log("OK: league reaction V2 bounded memory, successful same-lane exits, explicit fallback, legacy and one draw");
}

{
  // V3 is a generated local geometric model, not a full tracking engine.
  // Mirror the lane, use the actual receiver IDs and retain earlier versions.
  const base={...meetingSession,causalAutonomousSpaceChoiceVersion:1,
    causalOpponentReactionWindowsVersion:1,causalCollectiveOpponentCoverVersion:1,
    causalOpponentFormationGeometryVersion:1,causalLeagueReactionPilotVersion:3,timeline:[],
    opponent:{...meetingSession.opponent,id:"brann",isClubProfile:true,
      tacticalBehaviourEvidence:{sources:[{url:"https://example.invalid/model-test"}]}}};
  const run=(timeline=[],extra={},roll=.01)=>resolveHighPressBuildUp({...base,timeline,...extra},{rng:()=>roll});
  const r=p=>p.evidence.meetingForward.spatialChoice.opponentReaction;
  const wide=p=>r(p).options.find(o=>o.choice==="wide_layoff");
  const shape=p=>r(p).formationGeometry;
  const entry=(segment,tacticalPhase)=>({segment,tacticalPhase,expectedGoals:{for:.2,against:.1}});
  const first=run(),second=run([entry(0,first)]);
  assert.equal(first.status,"breakthrough");
  assert.equal(second.status,"breakthrough");
  assert.equal(r(first).version,3);
  assert.equal(r(first).scenarioOrigin.version,3);
  assert.equal(r(first).scenarioOrigin.geometryBasis,"nominal_lane_targets_and_aggregate_bands_not_tracking");
  assert.equal(shape(first).start.midfieldCentreX,33);
  assert.equal(shape(first).end.midfieldCentreX,31);
  assert.equal(wide(first).laneState,"open");
  assert.equal(wide(first).formationScreened,false);
  assert.equal(first.evidence.meetingForward.choice,"wide_layoff");
  const history=[entry(0,first),entry(1,second)],snapshot=JSON.stringify(history);
  const adapted=run(history);
  assert.equal(r(adapted).scenarioOrigin.memory.adjustedReactionSeconds,1);
  assert.equal(shape(adapted).end.midfieldCentreX,25);
  assert.equal(shape(adapted).end.lineGap,shape(first).end.lineGap-2);
  assert.equal(wide(adapted).formationScreened,true);
  assert.ok(wide(adapted).screeningLineIds.includes("midfield"));
  assert.equal(wide(adapted).laneState,"covered");
  assert.equal(adapted.evidence.meetingForward.spatialChoice.selectedChoice,null);
  assert.equal(r(run(history,{causalLeagueReactionPilotVersion:2})).formationGeometry,undefined);
  const mirrored=base.lineupSnapshot.map(p=>p.playerId==="lw"?{...p,position:"RW"}:
    p.playerId==="rw"?{...p,position:"LW"}:p);
  const opposite=run([],{lineupSnapshot:mirrored});
  assert.equal(r(opposite).scenarioOrigin.wideLane,"right_wide");
  assert.equal(shape(opposite).end.midfieldCentreX,35);
  assert.equal(wide(opposite).formationScreened,false);
  assert.equal(shape(opposite).options.find(o=>o.choice==="wide_layoff").target.x,59);
  const compact=run([],{opponent:{...base.opponent,styleTraits:{...base.opponent.styleTraits,defensiveCompactness:100}}});
  assert.equal(shape(compact).start.midfieldWidth,14);
  const high=run([],{opponent:{...base.opponent,styleTraits:{...base.opponent.styleTraits,highLine:100}}});
  assert.equal(shape(high).start.lineGap,15);
  for(const invalid of [
    {causalOpponentFormationGeometryVersion:undefined},
    {opponent:{...base.opponent,styleTraits:{...base.opponent.styleTraits,defensiveCompactness:undefined}}},
    {opponent:{...base.opponent,styleTraits:{...base.opponent.styleTraits,highLine:101}}}
  ])assert.equal(run([],invalid).evidence.meetingForward.spatialChoice,undefined);
  assert.deepEqual(run(JSON.parse(snapshot)),adapted);
  assert.equal(JSON.stringify(history),snapshot);
  let draws=0;
  assert.deepEqual(resolveHighPressBuildUp({...base,timeline:history},{rng:()=>{draws++;return .01}}),adapted);
  assert.equal(draws,1);
  console.log("OK: league reaction V3 mirrored aggregate geometry, compactness, line height, causal closure and one draw");
}

{
  // V4: a short wide support angle is only tried after two qualified exits
  // have been closed. Both timing and the same screening geometry must pass.
  const base={...meetingSession,causalAutonomousSpaceChoiceVersion:1,
    causalOpponentReactionWindowsVersion:1,causalCollectiveOpponentCoverVersion:1,
    causalOpponentFormationGeometryVersion:1,causalLeagueReactionPilotVersion:4,timeline:[],
    opponent:{...meetingSession.opponent,id:"brann",isClubProfile:true,
      tacticalBehaviourEvidence:{sources:[{url:"https://example.invalid/model-test"}]}}};
  const spatial=p=>p.evidence.meetingForward.spatialChoice;
  const run=(s,roll=.01)=>resolveHighPressBuildUp(s,{rng:()=>roll});
  const entry=(segment,tacticalPhase)=>({segment,tacticalPhase,expectedGoals:{for:.2,against:.1}});
  for(const mirrored of [false,true]){
    const lineupSnapshot=mirrored?base.lineupSnapshot.map(p=>p.playerId==="lw"?{...p,position:"RW"}:
      p.playerId==="rw"?{...p,position:"LW"}:p):base.lineupSnapshot;
    const session={...base,lineupSnapshot};
    const first=run(session),second=run({...session,timeline:[entry(0,first)]});
    assert.equal(spatial(first).opponentReaction.ownLeagueCounter,undefined);
    assert.equal(spatial(second).opponentReaction.ownLeagueCounter,undefined);
    const history=[entry(0,first),entry(1,second)],snapshot=JSON.stringify(history);
    const state={...session,timeline:history};
    const adapted=run(state),s=spatial(adapted),r=s.opponentReaction,c=r.ownLeagueCounter;
    assert.equal(r.scenarioOrigin.version,4);
    assert.equal(c.action,"short_wide_support_and_late_check");
    assert.equal(c.baselineOptions.find(o=>o.choice==="wide_layoff").laneState,"covered");
    const wide=r.options.find(o=>o.choice==="wide_layoff");
    assert.equal(wide.laneState,"open");
    assert.equal(wide.formationScreened,false);
    assert.equal(s.selectedChoice,"wide_layoff");
    assert.equal(c.receiverId,adapted.evidence.meetingForward.receiverId);
    assert.ok(c.receptionSeconds<r.units.find(u=>u.policy==="follow").responseStart);
    assert.ok(Math.abs(c.target.x-(mirrored?53:13))<1e-9);
    assert.equal(adapted.xgDeltaFor,first.xgDeltaFor);
    assert.equal(run(state,.99999).status,"turnover");
    let draws=0;
    assert.deepEqual(resolveHighPressBuildUp(state,{rng:()=>{draws++;return .01}}),adapted);
    assert.equal(draws,1);
    assert.deepEqual(run({...state,timeline:JSON.parse(snapshot)}),adapted);
    assert.equal(JSON.stringify(history),snapshot);
    assert.equal(spatial(run({...state,causalLeagueReactionPilotVersion:3})).opponentReaction.ownLeagueCounter,undefined);
    assert.equal(spatial(run({...state,timeline:[entry(0,first),entry(1,{...second,status:"turnover"})]})).opponentReaction.ownLeagueCounter,undefined);
  }
  console.log("OK: league reaction V4 short support counter, mirror, actual receiver, no free success and one draw");
}

{
  const base={...meetingSession,causalMeetingForwardDecisionVersion:3,
    causalAutonomousSpaceChoiceVersion:1,causalOpponentReactionWindowsVersion:1,
    causalCollectiveOpponentCoverVersion:1,causalOpponentFormationGeometryVersion:1,
    causalLeagueReactionPilotVersion:6,timeline:[],
    lineupSnapshot:meetingXI.map(p=>p.playerId==="cm"?{...p,matchScore:99}:p),
    opponent:{...meetingSession.opponent,id:"brann",isClubProfile:true,
      tacticalBehaviourEvidence:{sources:[{url:"https://example.invalid/model-test"}]}}};
  const run=(state,roll=.01)=>resolveHighPressBuildUp(state,{rng:()=>roll});
  const spatial=p=>p.evidence.meetingForward.spatialChoice;
  const entry=(segment,tacticalPhase)=>({segment,tacticalPhase,expectedGoals:{for:.2,against:.1}});
  const historyFor=state=>{
    const timeline=[];
    for(let i=0;i<4;i++)timeline.push(entry(i,run({...state,timeline})));
    return timeline;
  };
  for(const mirrored of [false,true]){
    const state={...base,lineupSnapshot:mirrored?base.lineupSnapshot.map(p=>p.playerId==="lw"?{...p,position:"RW"}:
      p.playerId==="rw"?{...p,position:"LW"}:p):base.lineupSnapshot};
    const timeline=historyFor(state);
    for(const i of [2,3])assert.equal(spatial(timeline[i].tacticalPhase).opponentReaction.ownLeagueCounter.action,
      "short_wide_support_and_late_check");
    const current={...state,timeline},snapshot=JSON.stringify(current);
    const phase=run(current),s=spatial(phase),r=s.opponentReaction,c=r.ownLeagueCounter;
    assert.equal(r.scenarioOrigin.shortAnticipated,true);
    assert.equal(c.action,"wide_decoy_and_central_release");
    assert.equal(s.selectedChoice,"central_layoff");
    assert.equal(phase.evidence.meetingForward.receiverId,"cm");
    assert.equal(c.centralScreenResponse.targetLane,mirrored?"right_wide":"left_wide");
    assert.equal(c.baselineOptions.find(o=>o.choice==="central_layoff").laneState,"covered");
    assert.equal(r.options.find(o=>o.choice==="central_layoff").laneState,"open");
    assert.equal(run(current,.99999).status,"turnover");
    assert.deepEqual(run(JSON.parse(snapshot)),phase);
    assert.equal(JSON.stringify(current),snapshot);
    let draws=0;assert.deepEqual(resolveHighPressBuildUp(current,{rng:()=>{draws++;return .01}}),phase);assert.equal(draws,1);
    const failed={...current,timeline:[...timeline.slice(0,3),entry(3,{...timeline[3].tacticalPhase,status:"turnover"})]};
    assert.equal(spatial(run(failed)).opponentReaction.scenarioOrigin.shortAnticipated,false);
  }
  const holding={...base,causalLeagueReactionPilotVersion:7,
    lineupSnapshot:base.lineupSnapshot.map(p=>p.playerId==="dm"?{...p,matchScore:100}:
      p.playerId==="cm"?{...p,matchScore:70}:p)};
  const timeline=historyFor(holding);
  const state={...holding,timeline,lineupSnapshot:holding.lineupSnapshot.map(p=>
    p.playerId==="st"?{...p,sourcedHoldUpSkills:["hold_up_play"]}:p),
    score:{for:0,against:1}};
  const retained=run(state),s=spatial(retained);
  assert.equal(s.opponentReaction.scenarioOrigin.shortAnticipated,true);
  assert.equal(s.selectedChoice,"shield_and_recycle");
  assert.equal(s.dynamicLeagueRecycle.scoring,"existing_retention_only");
  assert.equal(retained.xgDeltaFor,0);
  assert.equal(run(state,.99999).status,"turnover");
  assert.deepEqual(run(JSON.parse(JSON.stringify(state))),retained);
  console.log("OK: league V6 second-order wide decoy and V7 closed-window recycling");
}

{
  const base={...meetingSession,causalMeetingForwardDecisionVersion:3,
    causalAutonomousSpaceChoiceVersion:1,causalOpponentReactionWindowsVersion:1,
    causalCollectiveOpponentCoverVersion:1,causalOpponentFormationGeometryVersion:1,
    causalLeagueReactionPilotVersion:8,timeline:[],
    lineupSnapshot:meetingXI.map(p=>p.playerId==="dm"?{...p,matchScore:100}:
      p.playerId==="cm"?{...p,matchScore:70}:p),
    opponent:{...meetingSession.opponent,id:"brann",isClubProfile:true,
      tacticalBehaviourEvidence:{sources:[{url:"https://example.invalid/model-test"}]}}};
  const run=(state,roll=.01)=>resolveHighPressBuildUp(state,{rng:()=>roll});
  const spatial=p=>p.evidence.meetingForward.spatialChoice;
  const entry=(segment,tacticalPhase)=>({segment,tacticalPhase,expectedGoals:{for:.2,against:.1}});
  const timeline=[];
  for(let i=0;i<4;i++)timeline.push(entry(i,run({...base,timeline})));
  const state={...base,timeline},snapshot=JSON.stringify(state);
  const blocked=run(state,0),s=spatial(blocked);
  assert.equal(s.status,"no_supported_option");
  assert.equal(s.executionGate.status,"blocked");
  assert.equal(s.executionGate.executionProbability,0);
  assert.ok(s.executionGate.baselineProbability>0);
  assert.equal(blocked.probability,0);
  assert.equal(blocked.status,"turnover");
  assert.equal(blocked.xgDeltaFor,0);
  assert.equal(previewHighPressBuildUp(state).probability,0);
  assert.equal(previewHighPressBuildUp(state).choice,null);
  for(const roll of [0,.01,.5,.99999])assert.deepEqual(run(state,roll),blocked);
  let draws=0;
  assert.deepEqual(resolveHighPressBuildUp(state,{rng:()=>{draws++;return 0}}),blocked);
  assert.equal(draws,1);
  assert.deepEqual(run(JSON.parse(snapshot),0),blocked);
  assert.equal(JSON.stringify(state),snapshot);
  assert.equal(confirmedLeagueWindowClosure({...state,causalLeagueReactionPilotVersion:7},s),false);
  assert.equal(confirmedLeagueWindowClosure(state,{...s,basis:"unknown"}),false);
  assert.equal(confirmedLeagueWindowClosure(state,{...s,considered:[]}),false);
  assert.equal(confirmedLeagueWindowClosure(state,{...s,considered:s.considered.map((o,i)=>i?o:{...o,available:true})}),false);
  const unqualified=run({...state,causalOpponentFormationGeometryVersion:undefined});
  assert.equal(unqualified.evidence.meetingForward.spatialChoice?.executionGate,undefined);
  const retained=run({...state,score:{for:0,against:1},lineupSnapshot:state.lineupSnapshot.map(p=>
    p.playerId==="st"?{...p,sourcedHoldUpSkills:["hold_up_play"]}:p)});
  assert.equal(retained.status,"retained");
  assert.equal(spatial(retained).selectedChoice,"shield_and_recycle");
  assert.equal(spatial(retained).executionGate,undefined);
  assert.equal(retained.xgDeltaFor,0);
  console.log("OK: league V8 blocks unqualified execution, keeps one draw, valid recycle and unknown legacy fallback");
}

{
  const base={...meetingSession,causalMeetingForwardDecisionVersion:3,
    causalAutonomousSpaceChoiceVersion:1,causalOpponentReactionWindowsVersion:1,
    causalCollectiveOpponentCoverVersion:1,causalOpponentFormationGeometryVersion:1,
    causalLeagueReactionPilotVersion:8,causalLeagueRetainedRestartVersion:1,matchClockVersion:2,timeline:[],
    lineupSnapshot:meetingXI.map(p=>p.playerId==="dm"?{...p,matchScore:100}:
      p.playerId==="cm"?{...p,matchScore:70}:p),
    opponent:{...meetingSession.opponent,id:"brann",isClubProfile:true,
      tacticalBehaviourEvidence:{sources:[{url:"https://example.invalid/model-test"}]}}};
  const run=(s,roll=.01)=>resolveHighPressBuildUp(s,{rng:()=>roll});
  const entry=(segment,tacticalPhase)=>({segment,tacticalPhase,expectedGoals:{for:.2,against:.1}});
  const timeline=[];
  for(let i=0;i<4;i++)timeline.push(entry(i,run({...base,timeline})));
  const score={for:0,against:1},state={...base,timeline,score,lineupSnapshot:base.lineupSnapshot.map(p=>
    p.playerId==="st"?{...p,sourcedHoldUpSkills:["hold_up_play"]}:p)};
  const retained=run(state);
  assert.equal(retained.status,"retained");
  const last={...entry(4,retained),endsManagerBlock:false,chances:0,goalsFor:0,goalsAgainst:0,scoreAfter:score};
  const next={...state,timeline:[...timeline,last]},snapshot=JSON.stringify(next);
  const phase=run(next),e=phase.evidence.meetingForward.retainedRestart;
  assert.equal(e.returnReceiverId,retained.evidence.meetingForward.receiverId);
  assert.equal(e.fromSegment,4);assert.equal(e.toSegment,5);
  assert.equal(e.continuousPossessionKnown,false);
  assert.equal(phase.evidence.support[0].playerId,e.returnReceiverId);
  assert.equal(new Set(e.participantIds).size,e.participantIds.length);
  assert.equal(phase.evidence.support.some(p=>p.position==="GK"),false);
  assert.equal(run(next,.99999).status,"turnover");
  let draws=0;
  assert.deepEqual(resolveHighPressBuildUp(next,{rng:()=>{draws++;return .01}}),phase);assert.equal(draws,1);
  assert.deepEqual(run(JSON.parse(snapshot)),phase);assert.equal(JSON.stringify(next),snapshot);
  for(const invalid of [{chances:1},{endsManagerBlock:true},{goalsAgainst:1},{scoreAfter:{for:1,against:1}},
    {tacticalPhase:{...retained,status:"turnover"}}]){
    const changed={...next,timeline:[...timeline,{...last,...invalid}]};
    assert.equal(run(changed).evidence.meetingForward.retainedRestart,undefined);
  }
  assert.equal(run({...next,causalLeagueRetainedRestartVersion:undefined}).evidence.meetingForward.retainedRestart,undefined);
  assert.equal(resolveLeagueRetainedRestart({...next,planChanges:[{atSegment:5}]},next.lineupSnapshot.find(p=>p.playerId==="st")),null);
  console.log("OK: league V9 retained restart, actual passer, invalidation, parity and one draw");
}

{
  const base={...meetingSession,causalMeetingForwardDecisionVersion:3,
    causalAutonomousSpaceChoiceVersion:1,causalOpponentReactionWindowsVersion:1,
    causalCollectiveOpponentCoverVersion:1,causalOpponentFormationGeometryVersion:1,
    causalLeagueReactionPilotVersion:8,causalLeaguePassSequenceVersion:1,timeline:[],
    opponent:{...meetingSession.opponent,id:"brann",isClubProfile:true,
      tacticalBehaviourEvidence:{sources:[{url:"https://example.invalid/model-test"}]}}};
  const run=(state,roll)=>resolveHighPressBuildUp(state,{rng:()=>roll});
  const pass=run(base,0),seq=pass.evidence.meetingForward.passSequence;
  assert.ok(seq);
  assert.equal(seq.legs[0].fromId,pass.evidence.support.find(p=>p.position==="CB").playerId);
  assert.equal(seq.legs[0].toId,pass.evidence.meetingForward.forwardId);
  assert.equal(seq.legs[1].fromId,seq.legs[0].toId);
  assert.equal(seq.legs[1].toId,pass.evidence.meetingForward.receiverId);
  assert.ok(seq.legs.every(l=>l.result==="completed"));
  assert.equal(seq.failedLeg,null);
  assert.ok(Math.abs(seq.feedProbability*seq.exitGivenFeed-seq.sequenceProbability)<1e-12);
  assert.equal(previewHighPressBuildUp(base).passSequence.sequenceProbability,seq.sequenceProbability);
  const fail=run(base,.99999);
  assert.equal(fail.status,"turnover");
  assert.equal(fail.evidence.meetingForward.passSequence.failedLeg,1);
  assert.equal(fail.evidence.meetingForward.passSequence.legs[1].result,"not_attempted");
  assert.equal(fail.xgDeltaFor,0);
  const artificial={...seq,feedProbability:.8,sequenceProbability:.4,exitGivenFeed:.5};
  const second=resolveLeaguePassSequence(artificial,.6);
  assert.equal(second.failedLeg,2);
  assert.deepEqual(second.legs.map(l=>l.result),["completed","failed"]);
  for(const roll of [0,.1,.25,.4,.6,.8,.99999]){
    let draws=0;
    const a=resolveHighPressBuildUp(base,{rng:()=>{draws++;return roll}});
    const b=run({...base,causalLeaguePassSequenceVersion:undefined},roll);
    assert.equal(draws,1);
    for(const k of ["status","side","probability","xgDeltaFor","xgDeltaAgainst"])assert.equal(a[k],b[k]);
    assert.deepEqual(a,run(JSON.parse(JSON.stringify(base)),roll));
    assert.equal(b.evidence.meetingForward.passSequence,undefined);
  }
  console.log("OK: league V10 conditional passing chain, no phantom second pass, parity and unchanged scoring");
}

{
  const slots={gk:"gk",cb:"cb1",cb2:"cb2",lb:"lb1",rb:"rb1",dm:"cm2",cm:"cm1",am:"cm3",lw:"lw1",rw:"rw1",st:"st1"};
  const base={...meetingSession,selectedFormationId:"modern_433",causalMeetingForwardDecisionVersion:3,
    causalAutonomousSpaceChoiceVersion:1,causalOpponentReactionWindowsVersion:1,
    causalCollectiveOpponentCoverVersion:1,causalOpponentFormationGeometryVersion:1,
    causalLeagueReactionPilotVersion:8,causalLeaguePassSequenceVersion:1,causalLeagueFirstFeedGeometryVersion:1,timeline:[],
    lineupSnapshot:meetingXI.map(p=>({...p,slotId:slots[p.playerId],matchScore:p.playerId==="cb"?90:74})),
    opponent:{...meetingSession.opponent,id:"brann",isClubProfile:true,
      tacticalBehaviourEvidence:{sources:[{url:"https://example.invalid/model-test"}]}}};
  const run=(s,roll)=>resolveHighPressBuildUp(s,{rng:()=>roll});
  const blocked=run(base,0),seq=blocked.evidence.meetingForward.passSequence;
  assert.equal(seq.firstFeedGeometry.laneState,"covered");
  assert.equal(seq.firstPassWindowKnown,true);
  assert.equal(seq.firstFeedGeometry.fromId,"cb");
  assert.equal(seq.failedLeg,1);
  assert.equal(seq.legs[1].result,"not_attempted");
  assert.equal(blocked.probability,0);assert.equal(blocked.status,"turnover");assert.equal(blocked.xgDeltaFor,0);
  assert.equal(previewHighPressBuildUp(base).choice,null);
  assert.equal(previewHighPressBuildUp(base).probability,0);
  const openState={...base,lineupSnapshot:base.lineupSnapshot.map(p=>p.playerId==="cb"?{...p,slotId:"cb2"}:
    p.playerId==="cb2"?{...p,slotId:"cb1"}:p)};
  const open=run(openState,0),old=run({...openState,causalLeagueFirstFeedGeometryVersion:undefined},0);
  assert.equal(open.evidence.meetingForward.passSequence.firstFeedGeometry.laneState,"open");
  assert.equal(open.status,"breakthrough");assert.equal(open.probability,old.probability);
  assert.equal(open.xgDeltaFor,old.xgDeltaFor);
  const unknown=run({...base,lineupSnapshot:base.lineupSnapshot.map(p=>({...p,slotId:undefined}))},0);
  assert.equal(unknown.evidence.meetingForward.passSequence.firstPassWindowKnown,false);
  assert.equal(unknown.status,"breakthrough");
  let draws=0;assert.deepEqual(resolveHighPressBuildUp(base,{rng:()=>{draws++;return 0}}),blocked);assert.equal(draws,1);
  assert.deepEqual(run(JSON.parse(JSON.stringify(base)),0),blocked);
  const band={start:{left:10,right:20,y:20},end:{left:10,right:20,y:20},halfDepth:1};
  assert.equal(intersectsMovingFeedBand({x:15,y:10},{x:15,y:30},band),true);
  assert.equal(intersectsMovingFeedBand({x:30,y:10},{x:30,y:30},band),false);
  assert.equal(intersectsMovingFeedBand({x:20,y:10},{x:20,y:30},band),true);
  console.log("OK: league V11 first feed geometry, blocked exit, open probability parity and unknown fallback");
}



// Fotballboka V13/V14: compare identical shots and player snapshots.
{
  const xi=[...lineup,player("rw","RW"),player("lw","LW"),player("cb2","CB")];
  const keeper={version:1,basis:"authored_scenario",evidence:"supported",keeperId:"gk",
    contact:"catchable",technique:"hold",parryZone:"dangerous",keeperRecoverySeconds:2,
    defenderArrivalSeconds:3,attackerArrivalSeconds:4,releaseSeconds:3,outletArrivalSeconds:2,
    outletLane:"open",outletId:"dm"};
  const duel={basis:"authored_scenario",evidence:"supported",period:0,side:"against",openPlay:true,
    ballControl:"controlled",angle:"central",distance:"near",defenderPressure:"none",keeperState:"set",
    shotAccess:"open",lobAccess:"closed",roundAccess:"closed",passAccess:"closed",retentionAccess:"closed",
    actorPlayerId:"gk",supportPlayerId:null,defenderPlayerId:"cb"};
  const fixture=c=>session({causalFinishingDuelVersion:1,lineupSnapshot:xi,events:[{id:"finishing_duel_scenario",finishingScenario:c}]});
  const run=(patch={},roll=.5)=>resolveFinishingDuel(fixture({...duel,keeperContinuation:{...keeper,...patch}}),{rng:()=>roll});
  const k=p=>p.evidence.keeperContinuation;
  const held=run(),parry=run({contact:"parry_only"});
  assert.equal(held.status,"saved");
  assert.equal(k(held).saveType,"held");
  assert.equal(k(held).nextState,"own_outlet_control");
  assert.equal(k(parry).saveType,"parried");
  assert.equal(k(parry).nextState,"own_outlet_control");
  assert.equal(k(run({contact:"parry_only",attackerArrivalSeconds:1})).nextState,"opponent_rebound_control");
  assert.equal(k(run({contact:"parry_only",defenderArrivalSeconds:1})).nextState,"own_defender_control");
  assert.equal(k(run({contact:"parry_only",attackerArrivalSeconds:2})).nextState,"loose_ball");
  assert.equal(k(run({outletLane:"closed"})).nextState,"keeper_holds");
  assert.equal(k(run({outletArrivalSeconds:4})).nextState,"keeper_holds");
  assert.equal(k(run({contact:"parry_only",releaseSeconds:1})).nextState,"keeper_holds");
  assert.equal(k(run({},0)),undefined);
  assert.equal(k(run({},.99)),undefined);
  assert.equal(k(run({outletId:"unknown"})),undefined);
  assert.equal(k(run({evidence:"unknown"})),undefined);
  const legacy=resolveFinishingDuel(fixture(duel),{rng:()=>.5});
  assert.equal(k(legacy),undefined);
  assert.deepEqual(held.evidence.duelShot,legacy.evidence.duelShot);
  assert.equal(held.xgDeltaAgainst,legacy.xgDeltaAgainst);
  assert.equal(k(held).additionalShot,false);
  let draws=0;
  assert.deepEqual(resolveFinishingDuel(fixture({...duel,keeperContinuation:keeper}),{rng:()=>{draws++;return .5}}),held);
  assert.equal(draws,1);
  assert.deepEqual(resolveFinishingDuel(JSON.parse(JSON.stringify(fixture({...duel,keeperContinuation:keeper}))),{rng:()=>.5}),held);
  assert.equal(createDuelChance(held,{from:1,to:5}).quality,legacy.probability);

  const penalty={lawVersion:"2026/27",basis:"authored_scenario",evidence:"supported",
    context:"in_match",side:"for",otherOffencesExcluded:true,refereeSignal:true,penaltyAwarded:true,
    case:"legal_shot",procedureConfirmed:true,period:0,actorPlayerId:"st"};
  const strategy={version:1,basis:"authored_scenario",evidence:"supported",target:"left",keeperChoice:"left",
    technique:"placement",keeperTiming:"early",execution:"accurate"};
  const pf=c=>session({causalPenaltyVersion:1,lineupSnapshot:xi,events:[{id:"penalty_scenario",penaltyScenario:c}]});
  const pk=(patch={},roll=.70,extra={})=>resolvePenaltyPhase(pf({...penalty,...extra,strategy:{...strategy,...patch}}),{rng:()=>roll});
  const matched=pk(),wrong=pk({keeperChoice:"right"}),late=pk({keeperTiming:"late"});
  assert.equal(matched.status,"saved");
  assert.equal(wrong.status,"goal");
  assert.equal(matched.probability,.62);
  assert.equal(wrong.probability,.82);
  assert.equal(late.probability,.68);
  assert.equal(pk({technique:"power"}).probability,.64);
  assert.equal(pk({execution:"off_target_risk"}).probability,.53);
  assert.equal(pk({keeperChoice:"right"},.99).status,"missed");
  const old=resolvePenaltyPhase(pf(penalty),{rng:()=>.70});
  assert.equal(old.probability,.75);
  assert.equal(old.evidence.strategy,undefined);
  assert.deepEqual(pk({evidence:"unknown"}),old);
  const invalid=pk({},.70,{case:"backwards"});
  assert.equal(invalid.status,"award_restart");
  assert.equal(invalid.evidence.strategy,undefined);
  assert.equal(invalid.evidence.randomDraws,0);
  assert.equal(createPenaltyChance(invalid,{from:1,to:5}),null);
  const against=pk({},.70,{side:"against",actorPlayerId:"gk"});
  assert.equal(against.xgDeltaAgainst,.62);
  assert.equal(against.xgDeltaFor,0);
  assert.equal(createPenaltyChance(matched,{from:1,to:5}).quality,.62);
  let penaltyDraws=0;
  assert.deepEqual(resolvePenaltyPhase(pf({...penalty,strategy}),{rng:()=>{penaltyDraws++;return .70}}),matched);
  assert.equal(penaltyDraws,1);
  assert.deepEqual(resolvePenaltyPhase(JSON.parse(JSON.stringify(pf({...penalty,strategy}))),{rng:()=>.70}),matched);
  console.log("OK: Fotballboka V13/V14 keeper recovery/distribution, penalty strategy, law gate and dedicated shots");
}

{
  const slots={gk:"gk",cb:"cb1",cb2:"cb2",lb:"lb1",rb:"rb1",dm:"cm2",cm:"cm1",am:"cm3",lw:"lw1",rw:"rw1",st:"st1"};
  const base={...meetingSession,selectedFormationId:"modern_433",causalMeetingForwardDecisionVersion:3,
    causalAutonomousSpaceChoiceVersion:1,causalOpponentReactionWindowsVersion:1,
    causalCollectiveOpponentCoverVersion:1,causalOpponentFormationGeometryVersion:1,
    causalLeagueReactionPilotVersion:8,causalLeaguePassSequenceVersion:1,causalLeagueFirstFeedGeometryVersion:1,
    causalLeagueAlternateFeedVersion:1,timeline:[],
    lineupSnapshot:meetingXI.map(p=>({...p,slotId:slots[p.playerId],matchScore:p.playerId==="cb"?90:p.playerId==="cb2"?60:74})),
    opponent:{...meetingSession.opponent,id:"brann",isClubProfile:true,
      tacticalBehaviourEvidence:{sources:[{url:"https://example.invalid/model-test"}]}}};
  const run=(s,roll)=>resolveHighPressBuildUp(s,{rng:()=>roll});
  const old=run({...base,causalLeagueAlternateFeedVersion:undefined},0);
  assert.equal(old.status,"turnover");assert.equal(old.probability,0);
  const phase=run(base,0),m=phase.evidence.meetingForward,seq=m.passSequence,e=seq.alternateFeed;
  assert.equal(phase.status,"breakthrough");assert.ok(phase.probability>0);
  assert.equal(e.previousPasserId,"cb");assert.equal(e.selectedPasserId,"cb2");
  assert.equal(e.previousGeometry.screened,true);assert.equal(e.selectedGeometry.screened,false);
  assert.equal(seq.legs[0].fromId,"cb2");assert.equal(seq.legs[1].toId,m.receiverId);
  assert.equal(e.additionalPasses,0);assert.equal(e.extraRandomDraws,0);
  assert.ok(phase.evidence.support.some(p=>p.playerId==="cb2"));
  assert.ok(!phase.evidence.support.some(p=>p.playerId==="cb"));
  assert.equal(previewHighPressBuildUp(base).passSequence.fromId,"cb2");
  assert.equal(previewHighPressBuildUp(base).probability,phase.probability);
  const fail=run(base,.99999);assert.equal(fail.status,"turnover");assert.equal(fail.xgDeltaFor,0);
  assert.equal(fail.evidence.meetingForward.passSequence.alternateFeed.selectedPasserId,"cb2");
  let draws=0;assert.deepEqual(resolveHighPressBuildUp(base,{rng:()=>{draws++;return 0}}),phase);assert.equal(draws,1);
  assert.deepEqual(run(JSON.parse(JSON.stringify(base)),0),phase);
  for(const p of [{roleId:"invalid"},{matchFitKnown:false},{slotId:"unknown"}]){
    const invalid={...base,lineupSnapshot:base.lineupSnapshot.map(a=>a.playerId==="cb2"?{...a,...p}:a)};
    assert.equal(run(invalid,0)?.evidence?.meetingForward?.passSequence?.alternateFeed,undefined);
  }
  const mirrored={...base,lineupSnapshot:base.lineupSnapshot.map(p=>p.playerId==="cb"?{...p,slotId:"cb2"}:
    p.playerId==="cb2"?{...p,slotId:"cb1"}:p.playerId==="lw"?{...p,position:"RW",slotId:"rw1"}:
    p.playerId==="rw"?{...p,position:"LW",slotId:"lw1"}:p)};
  assert.equal(run(mirrored,0).evidence.meetingForward.passSequence.alternateFeed.selectedSlot,"cb1");
  console.log("OK: league V12 alternate initial centre-back, real actor probability, mirror and save parity");
}

{
const slots={gk:"gk",cb:"cb1",cb2:"cb2",lb:"lb1",rb:"rb1",dm:"cm2",cm:"cm1",am:"cm3",lw:"lw1",rw:"rw1",st:"st1"};
const base={...meetingSession,selectedFormationId:"modern_433",causalMeetingForwardDecisionVersion:3,
causalAutonomousSpaceChoiceVersion:1,causalOpponentReactionWindowsVersion:1,causalCollectiveOpponentCoverVersion:1,
causalOpponentFormationGeometryVersion:1,causalLeagueReactionPilotVersion:8,causalLeaguePassSequenceVersion:1,causalLeagueFirstFeedGeometryVersion:1,
causalLeagueAlternateFeedVersion:1,causalLeagueLinkMovementVersion:1,timeline:[],
lineupSnapshot:meetingXI.map(p=>({...p,slotId:slots[p.playerId],matchScore:p.playerId==="cb"?90:p.playerId==="cb2"?60:74})),
opponent:{...meetingSession.opponent,id:"brann",isClubProfile:true,tacticalBehaviourEvidence:{sources:[{url:"https://example.invalid/model-test"}]}}};
const run=(s,roll)=>resolveHighPressBuildUp(s,{rng:()=>roll});
const phase=run(base,0),m=phase.evidence.meetingForward,s=m.passSequence,e=s.linkMovement;
assert.ok(e);assert.equal(phase.status,"breakthrough");
assert.equal(s.fromId,"cb");assert.equal(s.linkId,"st");
assert.equal(e.previousGeometry.screened,true);assert.equal(e.selectedGeometry.screened,false);
assert.equal(e.secondPassRequalified,true);
assert.deepEqual(m.spatialChoice.opponentReaction.scenarioOrigin.geometryConvention.carrier,e.to);
assert.equal(m.spatialChoice.considered.find(o=>o.choice===m.choice).available,true);
assert.equal(s.legs[1].toId,m.receiverId);assert.equal(s.alternateFeed,undefined);
const old=run({...base,causalLeagueLinkMovementVersion:undefined},0);
assert.equal(old.evidence.meetingForward.passSequence.alternateFeed.selectedPasserId,"cb2");
assert.ok(phase.probability>old.probability);
assert.equal(run(base,.99999).status,"turnover");assert.equal(run(base,.99999).xgDeltaFor,0);
assert.equal(previewHighPressBuildUp(base).passSequence.fromId,"cb");
assert.equal(previewHighPressBuildUp(base).probability,phase.probability);
let draws=0;assert.deepEqual(resolveHighPressBuildUp(base,{rng:()=>{draws++;return 0}}),phase);assert.equal(draws,1);
assert.deepEqual(run(JSON.parse(JSON.stringify(base)),0),phase);
const mirror={...base,lineupSnapshot:base.lineupSnapshot.map(p=>p.playerId==="cb"?{...p,slotId:"cb2"}:
p.playerId==="cb2"?{...p,slotId:"cb1"}:p.playerId==="lw"?{...p,position:"RW",slotId:"rw1"}:
p.playerId==="rw"?{...p,position:"LW",slotId:"lw1"}:p)};
assert.equal(run(mirror,0).evidence.meetingForward.passSequence.linkMovement.to.x,43);
const invalid={...base,lineupSnapshot:base.lineupSnapshot.map(p=>p.playerId==="st"?{...p,slotId:"unknown"}:p)};
assert.equal(run(invalid,0).evidence.meetingForward.passSequence.linkMovement,undefined);
console.log("OK: league V13 linking-striker movement requalifies both passes and preserves one draw");
// V14: use genuine successful resolver output for each historical period,
// then isolate the first-pass geometry from the independent V8 wide memory.
const record=(state,segment)=>({segment,tacticalPhase:run(state,0)});
const p0=record(base,0),p1=record({...base,timeline:[p0]},1);
assert.ok(p0.tacticalPhase.evidence.meetingForward.passSequence.linkMovement);
assert.ok(p1.tacticalPhase.evidence.meetingForward.passSequence.linkMovement);
const history=[p0,p1],state={...base,timeline:history,causalLeagueLinkReactionVersion:1};
const origin=m.spatialChoice.opponentReaction.scenarioOrigin;
const trialMeeting={players:base.lineupSnapshot,forward:base.lineupSnapshot.find(p=>p.playerId==="st"),
  spatialChoice:{...m.spatialChoice,opponentReaction:{...m.spatialChoice.opponentReaction,
    scenarioOrigin:{...origin,linkReception:{...origin.linkReception,period:2}}}}};
const trialSequence={...s,firstPassWindowKnown:false};
const qualify=(st,meeting=trialMeeting,seq=trialSequence)=>qualifyLeagueFirstFeed(st,meeting,seq);
const adapted=qualify(state),legacy=qualify({...state,causalLeagueLinkReactionVersion:undefined});
assert.ok(adapted?.linkMovementReaction);assert.equal(adapted.linkMovementReaction.appliedToMovementTrial,true);
assert.equal(adapted.linkMovementReaction.shiftMeters,-10);
assert.equal(adapted.screened,true);assert.equal(legacy.screened,false);
assert.equal(adapted.linkMovementReaction.observations.length,2);
assert.deepEqual(qualify(JSON.parse(JSON.stringify(state))),adapted);
const broken=JSON.parse(JSON.stringify(history));broken[1].tacticalPhase.status="turnover";
assert.equal(qualify({...state,timeline:broken}).linkMovementReaction,undefined);
const wrong=JSON.parse(JSON.stringify(history));wrong[1].tacticalPhase.evidence.meetingForward.passSequence.legs[1].result="failed";
assert.equal(qualify({...state,timeline:wrong}).linkMovementReaction,undefined);
const stale=JSON.parse(JSON.stringify(history));stale[1].segment=0;
assert.equal(qualify({...state,timeline:stale}).linkMovementReaction,undefined);
const different=JSON.parse(JSON.stringify(history));different[1].tacticalPhase.planId="other";
assert.equal(qualify({...state,timeline:different}).linkMovementReaction,undefined);
const next=run(state,0);assert.equal(next.evidence.meetingForward.passSequence.linkMovement,undefined);
let reactionDraws=0;assert.deepEqual(resolveHighPressBuildUp(state,{rng:()=>{reactionDraws++;return 0}}),next);
assert.equal(reactionDraws,1);
assert.deepEqual(run(JSON.parse(JSON.stringify(state)),0),next);
assert.equal(previewHighPressBuildUp(state).probability,next.probability);
console.log("OK: league V14 repeated completed link movement, adaptive first-pass screening, reset and save parity");
// V15: conditional response must use actual actors and qualify both legs.
// Vary lawful fixture fit values only; no invented catalogue player data.
let positive=null;
for(const wideFit of [10,20,30,40,50,60]){
  const candidate={...base,lineupSnapshot:base.lineupSnapshot.map(p=>p.playerId==="cm"?{...p,slotId:"cm3",matchScore:100}:
    p.playerId==="am"?{...p,slotId:"cm1"}:p.playerId==="lw"?{...p,matchScore:wideFit}:p)};
  const a=record(candidate,0),b=record({...candidate,timeline:[a]},1);
  if(![a,b].every(p=>p.tacticalPhase?.evidence?.meetingForward?.passSequence?.linkMovement))continue;
  const st={...candidate,timeline:[a,b],causalLeagueLinkReactionVersion:1,causalLeagueLinkCounterVersion:1};
  const result=run(st,0),counter=result.evidence.meetingForward.passSequence?.linkCounter;
  if(counter){positive={st,result,counter};break;}
}
assert.ok(positive,"V15 needs a real resolver activation, not only a geometry fixture");
const {st,result,counter}=positive,chain=result.evidence.meetingForward.passSequence;
assert.equal(counter.receiverId,"cm");assert.equal(counter.decoyId,"lw");
assert.equal(chain.fromId,"cb2");assert.equal(chain.linkId,"st");assert.equal(chain.toId,"cm");
assert.equal(counter.selectedGeometry.screened,false);
assert.equal(counter.selectedGeometry.counterReaction.appliedToAlternateFeed,true);
assert.ok(counter.selectedProbability>counter.baselineProbability);
assert.equal(result.status,"breakthrough");assert.equal(counter.additionalPasses,0);
assert.equal(run({...st,causalLeagueLinkCounterVersion:undefined},0).evidence.meetingForward.passSequence.linkCounter,undefined);
const failed=run(st,.99999);assert.equal(failed.status,"turnover");assert.equal(failed.xgDeltaFor,0);
let counterDraws=0;assert.deepEqual(resolveHighPressBuildUp(st,{rng:()=>{counterDraws++;return 0}}),result);assert.equal(counterDraws,1);
assert.deepEqual(run(JSON.parse(JSON.stringify(st)),0),result);
assert.equal(previewHighPressBuildUp(st).probability,result.probability);
const noRun={...st,lineupSnapshot:st.lineupSnapshot.map(p=>p.playerId==="cm"?{...p,roleId:"holding_midfielder"}:p)};
assert.equal(run(noRun,0)?.evidence?.meetingForward?.passSequence?.linkCounter,undefined);
console.log("OK: league V15 actual opposite halfspace receiver, decoy, both windows and no bonus");
// V16: named simulated fixture, explicit local timings; same prior
// attacking action, contrasting defender duties and back availability.
const opponent={...st.opponent,matchId:"local-v16-test",homeAway:"home",round:1};
const opponentIdentity={version:1,basis:"simulated_catalogue_xi_not_historical_lineup",
  formationBasis:"leading_token_in_club_style_description",clubId:opponent.id,
  fixtureId:opponent.matchId,homeAway:"home",round:1,formationId:"4-3-3",
  lineup:meetingXI.map((p,i)=>({playerId:"opp-"+p.playerId,name:"Fixture "+i,
    slotId:slots[p.playerId],position:p.position,affiliationSource:"belagt",fit:"natural"}))};
const markingScenario={basis:"authored_local_link_marking",evidence:"supported",fixtureId:opponent.matchId,
  period:st.timeline.length,planId:"patient_build_up",side:"left_wide",linkId:"st",receiverId:"cm",decoyId:"lw",
  markerId:"opp-cm",replacementId:"opp-lb",handoffSeconds:.9,recoverTravelSeconds:.5,
  nextDuty:"recover_central",backId:"lb",backStartSeconds:.2,backReadySeconds:1.8,followTravelSeconds:.6};
const marked={...st,opponent,opponentIdentity,causalLeagueLinkMarkingVersion:1,leagueLinkMarkingScenario:markingScenario};
const args={linkId:"st",receiverId:"cm",decoyId:"lw",side:"left_wide",releaseSeconds:2,receptionSeconds:3};
const inspect=(patch={})=>resolveLeagueLinkMarking({...marked,leagueLinkMarkingScenario:{...markingScenario,...patch}},args);
assert.equal(inspect().centralCovered,true);
assert.equal(inspect().centralRecoverySeconds,1.4);
assert.equal(inspect({recoverTravelSeconds:3}).centralCovered,false);
const overlap=inspect({nextDuty:"follow_back"});
assert.equal(overlap.centralCovered,false);assert.equal(overlap.backMovement.playerId,"lb");
assert.equal(overlap.backMovement.distanceMeters,8);assert.equal(overlap.extraRandomDraws,0);
for(const patch of [{replacementId:"opp-cm"},{markerId:"opp-gk"},{period:0},{fixtureId:"wrong"},
  {nextDuty:"follow_back",backId:"rb"},{nextDuty:"follow_back",backReadySeconds:.3},
  {nextDuty:"follow_back",followTravelSeconds:4},{handoffSeconds:4}]){
  assert.equal(inspect(patch),null);
}
const noBack={...marked,lineupSnapshot:marked.lineupSnapshot.map(p=>p.playerId==="lb"?{...p,roleId:"invalid"}:p),
  leagueLinkMarkingScenario:{...markingScenario,nextDuty:"follow_back"}};
assert.equal(resolveLeagueLinkMarking(noBack,args),null);
assert.deepEqual(resolveLeagueLinkMarking(JSON.parse(JSON.stringify(marked)),args),inspect());
assert.equal(run(marked,0).evidence.meetingForward.passSequence?.linkCounter,undefined);
const freed={...marked,leagueLinkMarkingScenario:{...markingScenario,nextDuty:"follow_back"}};
const v16=run(freed,0),v16counter=v16.evidence.meetingForward.passSequence?.linkCounter;
assert.ok(v16counter?.markingHandoff?.backMovement);
assert.equal(v16counter.markingHandoff.receiverId,"cm");
assert.equal(v16.probability,result.probability);
assert.equal(v16.xgDeltaFor,result.xgDeltaFor);
assert.equal(run({...marked,leagueLinkMarkingScenario:undefined},0).evidence.meetingForward.passSequence?.linkCounter,undefined);
assert.deepEqual(run(JSON.parse(JSON.stringify(freed)),0),v16);
let v16draws=0;assert.deepEqual(resolveHighPressBuildUp(freed,{rng:()=>{v16draws++;return 0}}),v16);assert.equal(v16draws,1);
assert.equal(previewHighPressBuildUp(freed).probability,v16.probability);
console.log("OK: league V16 named local marking handoff, central recovery versus fullback follow, no extra draw");
// V17 uses the actual selected counter and failed pass, not a new phase.
// Keep the same attack and vary only the local cover arrival time.
const duty=(id)=>{const p=freed.lineupSnapshot.find(p=>p.playerId===id);return {slotId:p.slotId,roleId:p.roleId};};
const phasePlan={basis:"authored_phase_plan",evidence:"supported",planId:"patient_build_up",phases:{
 in_possession:{depth_cover:duty("cb"),screen:duty("dm"),forward_outlet:duty("cm")},
 defensive_transition:{depth_cover:duty("cb"),screen:duty("dm"),first_pressure:duty("st")},
 out_of_possession:{depth_cover:duty("cb"),screen:duty("dm"),first_pressure:duty("st")},
 offensive_transition:{depth_cover:duty("cb"),screen:duty("dm"),forward_outlet:duty("cm")}
}};
const restScenario={basis:"authored_local_link_rest_defence",evidence:"supported",fixtureId:opponent.matchId,
 period:freed.timeline.length,planId:"patient_build_up",backId:"lb",linkId:"st",receiverId:"cm",
 backReturnSeconds:5,outletDelaySeconds:1,
 coverArrivals:[{playerId:"cb",corridor:"central",arrivalSeconds:.1},{playerId:"dm",corridor:"left",arrivalSeconds:.8}]};
const restState={...freed,causalTransitionsVersion:1,causalPhaseResponsibilitiesVersion:1,
 causalLeagueLinkRestDefenceVersion:1,phaseResponsibilityPlan:phasePlan,leagueLinkRestDefenceScenario:restScenario};
const v16seq=v16.evidence.meetingForward.passSequence;
const qualifyRest=(s)=>qualifyLinkRestDefence(s,v16seq,v16seq.firstFeedGeometry,v16seq.linkCounter.markingHandoff);
const rest=qualifyRest(restState);assert.ok(rest,"live XI fit, not the reduced duty descriptor, must qualify V17");assert.equal(rest.assignments[1].playerId,"dm");
assert.equal(qualifyRest({...restState,lineupSnapshot:restState.lineupSnapshot.map(p=>p.playerId==="dm"?{...p,matchFitKnown:false}:p)}),null);
const loss=run(freed,.99999);assert.equal(loss.status,"turnover");assert.ok(loss.evidence.meetingForward.passSequence.linkCounter);
const fixture=(scenario)=>{
 const s={...restState,leagueLinkRestDefenceScenario:scenario};
 const local=qualifyRest(s);assert.ok(local);
 const m=loss.evidence.meetingForward,p=m.passSequence;
 return {s,phase:{...loss,evidence:{...loss.evidence,meetingForward:{...m,passSequence:{...p,linkCounter:{...p.linkCounter,restDefence:local}}}}}};
};
const transition=(f,first=0,cover=()=>0)=>resolveTurnoverTransition(f.s,f.phase,{firstPassRoll:()=>first,coverRoll:cover});
const early=fixture(restScenario),late=fixture({...restScenario,coverArrivals:[
 restScenario.coverArrivals[0],{...restScenario.coverArrivals[1],arrivalSeconds:2}]});
const earlyResult=transition(early),lateResult=transition(late,0,()=>{throw Error("no cover draw with uncovered flank")});
assert.equal(earlyResult.outcome,"contained");assert.equal(earlyResult.xgDeltaAgainst,.02);
assert.equal(lateResult.outcome,"counterattack");assert.equal(lateResult.xgDeltaAgainst,.14);
assert.deepEqual(lateResult.evidence.dynamicRestDefence.exposedAtOutlet,["left"]);
assert.equal(lateResult.evidence.dynamicRestDefence.exactLossTimeKnown,false);
assert.equal(transition(late,.99,()=>{throw Error("regain ends chain")}).outcome,"regained");
assert.deepEqual(transition(JSON.parse(JSON.stringify(early))),earlyResult);
assert.equal(qualifyRest({...restState,leagueLinkRestDefenceScenario:{...restScenario,period:0}}),null);
assert.equal(qualifyRest({...restState,leagueLinkRestDefenceScenario:{...restScenario,coverArrivals:[
 restScenario.coverArrivals[0],{...restScenario.coverArrivals[1],playerId:"lb"}]}}),null);
console.log("OK: league V17 selected-link loss, local cover deadlines, terminal xG replacement and no extra draw");
// V18: explicit local reach bounds, identical failed pass and existing
// two-gate transition. Long first-pass segments cannot grant immediate
// pressure merely because one endpoint is close.
const secondFailure=()=>{
 const p=early.phase.evidence.meetingForward.passSequence;
 const m=early.phase.evidence.meetingForward;
 return {...early.phase,evidence:{...early.phase.evidence,meetingForward:{...m,passSequence:{...p,failedLeg:2,
  legs:[{...p.legs[0],result:"completed"},{...p.legs[1],result:"failed"}]}}}};
};
const second=secondFailure(),q=second.evidence.meetingForward.passSequence;
const mid={x:(q.firstFeedGeometry.end.x+q.linkCounter.target.x)/2,y:(q.firstFeedGeometry.end.y+q.linkCounter.target.y)/2};
// A longer authored outlet interval allows the bounded reach test to be
// exercised without treating the actual loss as a known point.
const longScenario={...restScenario,outletDelaySeconds:2.5,backReturnSeconds:5.5};
const localFixture=fixture(longScenario);
const localSecond={...second,evidence:{...second.evidence,meetingForward:{...second.evidence.meetingForward,
 passSequence:{...second.evidence.meetingForward.passSequence,linkCounter:{...q.linkCounter,
 restDefence:localFixture.phase.evidence.meetingForward.passSequence.linkCounter.restDefence}}}}};
const reach={basis:"authored_local_loss_reach",evidence:"supported",fixtureId:opponent.matchId,period:freed.timeline.length,
 planId:"patient_build_up",failedLeg:2,firstDefenderId:"st",supportId:"lw",outletId:"opp-am",
 firstPosition:mid,supportPosition:{x:12,y:50},outletPosition:{x:12,y:51},
 assumedSpeedMetersPerSecond:7,reactionSeconds:.1};
const local=(patch={},extra={})=>({...localFixture.s,causalLeagueLinkTransitionChoiceVersion:1,
 leagueLinkTransitionScenario:{...reach,...patch},...extra});
const evalChoice=(state,first=0,cover=()=>0)=>resolveTurnoverTransition(state,localSecond,{firstPassRoll:()=>first,coverRoll:cover});
const press18=evalChoice(local(),.99,()=>{throw Error("regain ends chain")});
assert.equal(press18.evidence.defensiveTransitionChoice.choice,"counterpress");
assert.equal(press18.outcome,"regained");
assert.equal(press18.evidence.defensiveTransitionChoice.randomDraws,1);
const delay18=resolveTurnoverTransition(local({supportPosition:{x:60,y:100}}),localSecond,
 {firstPassRoll:()=>{throw Error("delay must not draw interception")},coverRoll:()=>0});
assert.equal(delay18.evidence.defensiveTransitionChoice.choice,"delay");
assert.equal(delay18.outcome,"contained");assert.equal(delay18.xgDeltaAgainst,.02);
const fall18=resolveTurnoverTransition(local({firstPosition:{x:0,y:0}}),localSecond,
 {firstPassRoll:()=>{throw Error("fall must not draw interception")},coverRoll:()=>.99});
assert.equal(fall18.evidence.defensiveTransitionChoice.choice,"fall");
assert.equal(fall18.outcome,"counterattack");assert.equal(fall18.xgDeltaAgainst,.14);
for(const patch of [{failedLeg:1},{supportId:"dm"},{supportId:"st"},{outletId:"unknown"},{assumedSpeedMetersPerSecond:20},{fixtureId:"wrong"}]){
 assert.equal(evalChoice(local(patch)).evidence.defensiveTransitionChoice,undefined);
}
assert.deepEqual(evalChoice(JSON.parse(JSON.stringify(local())),.99),press18);
assert.equal(evalChoice(local({}, {causalLeagueLinkTransitionChoiceVersion:undefined})).evidence.defensiveTransitionChoice,undefined);
console.log("OK: league V18 bounded local reach, counterpress/delay/fall, existing draws and terminal risk");
// V19: after the same intercepted outlet, qualify a prospective next
// pass only. Synthetic local test positions, not catalogue tracking.
const regainCue={basis:"authored_local_regain_control",evidence:"supported",fixtureId:opponent.matchId,
 period:freed.timeline.length,planId:"patient_build_up",failedLeg:2,controllerId:"st",control:"controlled",
 ballPosition:{x:33,y:45},controlSeconds:3,windowSeconds:3,ballSpeed:25,opponentReachSpeed:1,
 opponents:opponentIdentity.lineup.map((p,i)=>({playerId:p.playerId,position:{x:5+i,y:90}})),
 options:[{kind:"forward",receiverId:"cm",origin:{x:33,y:55},target:{x:33,y:55},readySeconds:.2,movementSpeed:5},
 {kind:"retain",receiverId:"dm",origin:{x:33,y:35},target:{x:33,y:35},readySeconds:.2,movementSpeed:5}]};
const regainState=(patch={})=>local({}, {causalLeagueLinkRegainVersion:1,leagueLinkRegainScenario:{...regainCue,...patch}});
const regainRun=(patch={})=>evalChoice(regainState(patch),.99,()=>{throw Error("regain ends old chain")});
const forward19=regainRun();
assert.equal(forward19.evidence.linkRegainAction.decision,"counterattack_candidate");
assert.equal(forward19.evidence.linkRegainAction.receiverId,"cm");
assert.equal(forward19.evidence.linkRegainAction.executed,false);
assert.equal(forward19.xgDeltaFor,0);assert.equal(forward19.xgDeltaAgainst,0);
const blocked=regainCue.opponents.map((p,i)=>i===0?{...p,position:{x:33,y:53}}:p);
const retained19=regainRun({opponents:blocked});
assert.equal(retained19.evidence.linkRegainAction.decision,"retain_candidate");
const both=blocked.map((p,i)=>i===1?{...p,position:{x:33,y:36}}:p);
assert.equal(regainRun({opponents:both}).evidence.linkRegainAction.decision,"no_qualified_outlet");
assert.equal(regainRun({control:"loose"}).evidence.linkRegainAction.decision,"unresolved_control");
for(const patch of [{fixtureId:"wrong"},{controllerId:"lw"},{failedLeg:1},{opponents:blocked.slice(1)}])
 assert.equal(regainRun(patch).evidence.linkRegainAction,undefined);
assert.equal(evalChoice(regainState(),0).evidence.linkRegainAction,undefined);
assert.deepEqual(evalChoice(JSON.parse(JSON.stringify(regainState())),.99),forward19);
console.log("OK: league V19 controlled regain versus loose ball, qualified forward/retention options and no new shot");
// V20: the actual shared two-sided solver chooses and executes actions.
// The supplied local snapshot is synthetic, not a catalogue position claim.
const ownPositions=freed.lineupSnapshot.map((p,i)=>({playerId:p.playerId,position:
 p.playerId==="st"?regainCue.ballPosition:p.playerId==="cm"?regainCue.options[0].origin:
 p.playerId==="dm"?regainCue.options[1].origin:{x:5+i*4,y:20}}));
const exchangeState={...regainState({ownPositions}),causalLeagueLinkRegainExchangeVersion:1};
const exchangeResult=evalChoice(exchangeState,.99);
const ex=exchangeResult.evidence.linkRegainExchange;
assert.ok(ex);assert.ok(ex.actions.length>0);
assert.equal(ex.initial.playerId,"st");assert.equal(ex.initial.seconds,regainCue.controlSeconds);
assert.equal(ex.nextBucketControl,"unknown");assert.equal(ex.randomDraws,0);
assert.equal(exchangeResult.xgDeltaFor,0);assert.equal(exchangeResult.xgDeltaAgainst,0);
for(let i=1;i<ex.actions.length;i++)assert.deepEqual(ex.actions[i].before,ex.actions[i-1].after);
assert.deepEqual(evalChoice(JSON.parse(JSON.stringify(exchangeState)),.99),exchangeResult);
assert.equal(evalChoice({...exchangeState,leagueLinkRegainScenario:{...exchangeState.leagueLinkRegainScenario,
 ownPositions:ownPositions.slice(1)}},.99).evidence.linkRegainExchange,undefined);
assert.equal(evalChoice({...exchangeState,causalLeagueLinkRegainExchangeVersion:undefined},.99).evidence.linkRegainExchange,undefined);
console.log("OK: V20 shared two-sided engine after controlled regain, same clock and no extra shot");
}
