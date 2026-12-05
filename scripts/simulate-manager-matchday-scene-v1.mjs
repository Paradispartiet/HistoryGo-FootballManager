import assert from "node:assert/strict";
import { visibleMatchLog, visibleMatchScore, createMatchPitchHighlights, createMatchPitchHighlight, createPlayedTacticalPeriods, createLatestPlayedTacticalPeriods } from "../src/ui/manager-matchday-presentation.js";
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

const highlights = Object.freeze([
  Object.freeze({ minute: 4, type: "chance", side: "against", detail: "Redning" }),
  Object.freeze({ minute: 7, type: "goal", side: "for", scorer: "Carlo Holse", quality: .31, scoreAfter: { for: 1, against: 0 },
    tacticalMoment: { label: "Gjennombrudd", side: "for", cause: "Kantspill åpnet rom.", steps: [
      { action: "Snu spillet", result: "available" }, { action: "Innlegg", result: "blocked" },
      { action: "Oppfølging", result: "not_reached" }
    ] } }),
  Object.freeze({ minute: 9, type: "decision", side: "for", detail: "Angrip bredere" }),
  Object.freeze({ minute: 12, type: "chance", side: "against", detail: "Utenfor" })
]);
const pitchAt = (liveMinute) => createMatchPitchHighlight({ phase: "event_1", liveMinute, minuteLog: highlights });
assert.equal(pitchAt(3), null, "Ikke vis fremtidige sjanser");
assert.deepEqual(pitchAt(4), { minute: 4, type: "chance", side: "against", label: "Sjanse imot", detail: "Redning", xg: null, score: "", tacticalLabel: "", tacticalCause: "", tacticalSteps: [] });
assert.deepEqual(pitchAt(7), { minute: 7, type: "goal", side: "for", label: "Mål for oss", detail: "Carlo Holse", xg: .31, score: "1–0",
  tacticalLabel: "Gjennombrudd", tacticalCause: "Kantspill åpnet rom.",
  tacticalSteps: [{ action: "Snu spillet", stopped: false }, { action: "Innlegg", stopped: true }] });
assert.deepEqual(pitchAt(11), pitchAt(7), "Beslutning er ikke et nytt skudd");
assert.equal(pitchAt(12).side, "against");
const sameMinute = { minute: 7, type: "chance", side: "against", detail: "Stolpeskudd",
  tacticalMoment: { label: "Ikke samme side", side: "for" } };
const allHighlights = createMatchPitchHighlights({ phase: "resolved", minuteLog: [...highlights, sameMinute] });
assert.deepEqual(allHighlights.map(e => e.minute), [4, 7, 7, 12]);
assert.equal(allHighlights[2].detail, "Stolpeskudd");
assert.equal(allHighlights[2].tacticalLabel, "");
assert.deepEqual(createMatchPitchHighlights({ phase: "event_1", liveMinute: 7, minuteLog: highlights }),
  allHighlights.slice(0, 2));
assert.equal(createMatchPitchHighlight({ liveMinute: 90 }), null, "Eldre lagringer uten logg får ingen oppdiktede hendelser");

const tacticalTimeline = [
  { range: { from: 1, to: 22 }, tacticalPhase: { situation: "opponent_set_piece", side: null,
    cause: "Motstanderens dødball er klarert." }, chances: 0 },
  { range: { from: 23, to: 45 }, tacticalPhase: { situation: "high_press_vs_build_up",
    cause: "Press før balltap.", transition: { cause: "Restforsvaret stanser kontringen." } }, chances: 0 }
];
assert.deepEqual(createPlayedTacticalPeriods({ timeline: tacticalTimeline, liveMinute: 21 }), []);
assert.deepEqual(createPlayedTacticalPeriods({ timeline: tacticalTimeline, liveMinute: 22 }),
  [{ from: 1, to: 22, label: "Dødball imot", cause: "Motstanderens dødball er klarert." }]);
assert.equal(createPlayedTacticalPeriods({ timeline: tacticalTimeline, liveMinute: 44 }).length, 1);
assert.deepEqual(createPlayedTacticalPeriods({ timeline: tacticalTimeline, phase: "resolved" }).at(-1),
  { from: 23, to: 45, label: "Omstilling etter balltap", cause: "Restforsvaret stanser kontringen." });
assert.deepEqual(createPlayedTacticalPeriods({ timeline: [null], phase: "resolved" }), []);
const latest = (minute) => createLatestPlayedTacticalPeriods({ timeline: tacticalTimeline, liveMinute: minute });
assert.deepEqual(latest(21), []);
assert.deepEqual(latest(23), latest(22));
assert.deepEqual(latest(44), latest(22));
assert.equal(latest(45).length, 1);
assert.equal(latest(45)[0].label, "Omstilling etter balltap");
assert.deepEqual(latest(46), latest(45));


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

const noOpponentAnalysis = createMatchdaySceneModel({
  ...common,
  readiness: { blockers: [{ code: "opponent_analysis_missing", target: "board" }] }
});
assert.equal(noOpponentAnalysis.primaryTarget, "opponent_analysis");
assert.equal(noOpponentAnalysis.primaryAction, "Åpne motstanderanalysen");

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
