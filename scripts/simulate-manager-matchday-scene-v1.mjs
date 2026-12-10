import assert from "node:assert/strict";
import { visibleMatchLog, visibleMatchScore, visibleMatchPlanState } from "../src/ui/manager-matchday-presentation.js";
import { createMatchdaySceneModel } from "../src/ui/manager-matchday-presentation.js";

let failures = 0;
let checks = 0;
function check(label, condition, detail = "") {
  checks += 1;
  if (condition) console.log(`  ok   ${label}${detail ? ` (${detail})` : ""}`);
  else {
    failures += 1;
    console.error(`  FEIL ${label}${detail ? ` (${detail})` : ""}`);
  }
}

const replay = {
  phase: "event_1", liveMinute: 0, score: { for: 2, against: 1 },
  minuteLog: [
    { minute: 5, scoreAfter: { for: 1, against: 0 } },
    { minute: 15, scoreAfter: { for: 1, against: 1 } },
    { minute: 22, scoreAfter: { for: 2, against: 1 } }
  ]
};
const originalReplay = JSON.stringify(replay);
for (const [minute, score] of [[0, [0, 0]], [4, [0, 0]], [5, [1, 0]], [14, [1, 0]], [15, [1, 1]], [22, [2, 1]]]) {
  assert.deepEqual(visibleMatchScore({ ...replay, liveMinute: minute }), { for: score[0], against: score[1] });
  assert.ok(visibleMatchLog({ ...replay, liveMinute: minute }).every((entry) => entry.minute <= minute));
}
assert.deepEqual(visibleMatchScore({ phase: "resolved", score: replay.score }), replay.score);
assert.deepEqual(visibleMatchScore({ outcome: "win", score: replay.score }), replay.score);
assert.equal(JSON.stringify(replay), originalReplay, "Replayvisningen endrer ikke motorens fasit");

// Fine-clock precomputed state must not reveal future tactical decisions.
{
  const timeline=Array.from({length:9},(_,i)=>({segment:i,range:{from:i*5+1,to:(i+1)*5},endsManagerBlock:[3,8].includes(i)}));
  const change1={fromPlanId:"patient_build_up",toPlanId:"direct_second_balls",atPhase:"event_1",
    trigger:{basis:"repeated_league_build_up_losses",observedSegments:[0,1]}};
  const change2={fromPlanId:"direct_second_balls",toPlanId:"balanced",atPhase:"event_1"};
  const s={matchClockVersion:2,phase:"event_2",timeline,tacticSnapshot:{id:"patient_build_up"},
    activePlanSnapshot:{id:"balanced"},planChanges:[change1,change2],liveMinute:0};
  const before=JSON.stringify(s);
  for(let minute=0;minute<=45;minute++){
    const expected=minute<10?"patient_build_up":minute<20?"direct_second_balls":"balanced";
    const projected=visibleMatchPlanState({...s,liveMinute:minute});
    assert.equal(projected.planId,expected);
    assert.equal(projected.latestChange?.toPlanId??null,minute<10?null:expected);
  }
  assert.deepEqual(visibleMatchPlanState(JSON.parse(JSON.stringify({...s,liveMinute:15}))),
    {planId:"direct_second_balls",latestChange:change1});
  assert.equal(visibleMatchPlanState({...s,matchClockVersion:undefined}).planId,"balanced");
  assert.equal(visibleMatchPlanState({...s,phase:"resolved"}).planId,"balanced");
  assert.equal(visibleMatchPlanState({...s,phase:"pre_match"}).planId,"balanced");
  assert.equal(visibleMatchPlanState({...s,liveMinute:45,planChanges:[{...change1,trigger:{observedSegments:[18]}},change2]}).planId,"patient_build_up");
  assert.equal(visibleMatchPlanState({...s,liveMinute:45,planChanges:[change1,{...change2,atPhase:"event_3"}]}).planId,"direct_second_balls");
  assert.equal(JSON.stringify(s),before);
  console.log("OK: 46 fine-clock minutes, no future plan disclosure, save replay, legacy and invalid history");
}
const common = {
  teamName: "Bislett FK",
  opponentBrief: "Viking · Eliteserien · Runde 4",
  opponent: { name: "Viking", style: "høyt press", era: "moderne" },
  competitionLabel: "Eliteserien",
  roundLabel: "Runde 4",
  venueLabel: "Borte",
  formationName: "Modern 4-2-3-1",
  tacticName: "Balansert",
  trainingLabel: "Kampforberedelse · Pressmotstand",
  lastSignal: "Assistenten advarer mot presset i første fase."
};

const blocked = createMatchdaySceneModel({
  ...common,
  primaryAction: "Velg treningsprogram",
  readiness: {
    status: "blocked",
    canStartMatch: false,
    summary: "Treningsuka mangler et program.",
    blockers: [{ code: "training", message: "Velg treningsprogram.", target: "trening" }]
  }
});

const ready = createMatchdaySceneModel({
  ...common,
  readiness: { status: "ready", canStartMatch: true, summary: "Laget er kampklart.", blockers: [] }
});

const preMatch = createMatchdaySceneModel({
  ...common,
  readiness: { status: "in_progress", canStartMatch: true, summary: "Kampforberedelsen er åpnet.", blockers: [] },
  session: { phase: "pre_match", opponent: common.opponent }
});

const live = createMatchdaySceneModel({
  ...common,
  readiness: { status: "in_progress", canStartMatch: true, summary: "Kampen pågår.", blockers: [] },
  session: { phase: "event_2", opponent: common.opponent }
});

const report = createMatchdaySceneModel({
  ...common,
  readiness: { status: "ready", canStartMatch: true, summary: "Neste kamp kan forberedes.", blockers: [] },
  lastMatch: { score: { for: 2, against: 1 } },
  report: {
    outcomeLabel: "Seier",
    scoreLine: "2–1",
    decisiveUnit: "Presset vant ballen høyt før vinnermålet.",
    nextWeekAdvice: "Behold pressstrukturen, men gi laget mer restitusjon.",
    keyFactors: ["Sterkt press"],
    analysis: ["Laget kontrollerte andre omgang."],
    bestDecision: { label: "Høyere press etter pause" },
    formationVerdict: "Formasjonen støttet presset godt."
  }
});

console.log("\nManager Matchday Scene v1 simulation");
check("blokkert scene har riktig fase", blocked.phase === "blocked", blocked.phase);
check("første blokkering blir primærmål", blocked.primaryTarget === "trening", blocked.primaryTarget);
check("blokkert scene viser krav", blocked.blockers.length === 1);
check("kampklar scene har ready-fase", ready.phase === "ready", ready.phase);
check("kampklar scene åpner eksisterende kampforberedelse", ready.primaryTarget === "create_session", ready.primaryTarget);
check("før avspark har pre_match-fase", preMatch.phase === "pre_match", preMatch.phase);
check("før avspark peker til eksisterende kickoff", preMatch.primaryTarget === "kickoff", preMatch.primaryTarget);
check("live scene har live-fase", live.phase === "live", live.phase);
check("live scene peker til kampbildet", live.primaryTarget === "live", live.primaryTarget);
check("rapportscene har report-fase", report.phase === "report", report.phase);
check("rapportscene peker til Analyse", report.primaryTarget === "analyse", report.primaryTarget);
check("rapportscene viser resultat", report.result.label === "Seier · 2–1", report.result.label);
check("rapportscene viser vendepunkt", report.result.turningPoint.includes("Høyere press"), report.result.turningPoint);
check("rapportscene viser læring", report.result.learningPoint.includes("restitusjon"), report.result.learningPoint);
check("alle scener har tre faser", [blocked, ready, preMatch, live, report].every((scene) => scene.stages.length === 3));
check("bare én fase er aktiv", [blocked, ready, preMatch, live, report].every((scene) => scene.stages.filter((stage) => stage.state === "active").length === 1));
check("alle scener har fire statuskort", [blocked, ready, preMatch, live, report].every((scene) => scene.statusCards.length === 4));
check("kampplan peker til Lag", ready.statusCards.find((card) => card.id === "plan")?.target === "tactics");
check("trening peker til treningsflaten", ready.statusCards.find((card) => card.id === "training")?.target === "trening");
check("motstanderstatus peker til kampdetaljer før kamp", ready.statusCards.find((card) => card.id === "opponent")?.target === "details");
check("motstanderstatus peker til analyse etter kamp", report.statusCards.find((card) => card.id === "opponent")?.target === "analyse");
const expectedContextTokens = ["Eliteserien", "Runde 4", "Borte"];
check(
  "motstander og kontekst er bevart",
  ready.opponentName === "Viking" && expectedContextTokens.every((token) => ready.opponentContext.includes(token)),
  `${ready.opponentName} · ${ready.opponentContext}`
);
check("formasjon og kampplan er samlet", ready.planLabel.includes("Modern 4-2-3-1") && ready.planLabel.includes("Balansert"));
check("treningsuka er synlig", ready.trainingLabel.includes("Pressmotstand"));
check("assistentens signal er synlig", ready.signalLabel.includes("første fase"));

console.log(`\nManager Matchday Scene v1 simulation: ${checks - failures}/${checks} bestått.`);
if (failures > 0) process.exitCode = 1;
