import "./simulate-career-management-v79.mjs";
import { obsoletePlayerChoices, playerCareerMemory, careerMemoryLines } from "../src/football-career-memory.js";
import { completedDevelopmentPlans } from "../src/football-player-development.js";
import { summarizeCollectiveMotivation, collectiveReport } from "../src/football-collective-motivation.js";
import { normalizeIntegration, observeIntegration, integrationReport, integrationLines } from "../src/football-player-integration.js";
import { normalizeCompetitionHistory, observeCompetitionHistory, getPositionCompetition, competitionReport } from "../src/football-position-competition.js";
import { getLeadershipContext, leadershipReport } from "../src/football-leadership-context.js";
import { getGroupDynamics, groupReport } from "../src/football-group-dynamics.js";
import { observeRelationHistory, normalizeRelationHistory, getPlayerRelations, getRelationContext } from "../src/football-player-relations.js";
import { getPlayerMotivation, observeMotivationHistory, normalizeMotivationHistory } from "../src/football-player-motivation.js";
import { promiseTrustAdjustment } from "../src/football-player-promises.js";
import { getPlayerTrust } from "../src/football-player-trust.js";
import { getSimulatedPersonality, personalityDialogue } from "../src/football-player-personality.js";
// scripts/simulate-inbox-events.mjs
//
// Deterministisk simulering + validering av Inbox Event Integration v1
// (src/football-inbox-events.js). Rent Node-script (standardbibliotek + de
// plain-ESM .js-motorene) — ingen DOM, localStorage eller bygg kreves.
//
// Verifiserer:
//   - createInboxState gir gyldig schema
//   - normalizeInboxState tåler tomt/ufullstendig input
//   - høy fatigue genererer medisinsk tråd
//   - høy boardPressure genererer styretråd
//   - høy mediaPressure genererer pressetråd
//   - lav morale/cohesion genererer garderobetråd
//   - lav tacticalClarity genererer assistent-/treningstråd
//   - manglende 15-spillerkrav genererer scouting/History Go-tråd
//   - valg i tråd gir offPitchEvent/effects
//   - applyInboxChoice markerer tråd som resolved/read
//   - archiveInboxThread flytter tråd til arkiv
//   - getUnreadInboxCount teller korrekt
//   - samme kontekst genererer deterministisk samme threads
//   - ingen duplisering av samme tråd ved samme context hash
//   - integrasjon med off-pitch / training programs / suggested setups
//
// Exit code 1 hvis en sjekk feiler, ellers 0.

import {
  createInboxState,
  getPlayerDialogue,
  normalizeInboxState,
  createInboxThreads,
  buildSquadMedicalThread,
  createInboxThreadFromOffPitchSignal,
  createInboxThreadFromTrainingProgram,
  createInboxThreadFromMatchday,
  integrateInboxThreads,
  recordStaffTrainingMail,
  buildMailboxIndex,
  filterMailboxIndex,
  applyInboxChoice,
  archiveInboxThread,
  markInboxThreadRead,
  getActiveInboxThreads,
  getArchivedInboxThreads,
  getUnreadInboxCount,
  summarizeInboxPulse
} from "../src/football-inbox-events.js";
import {
  createDefaultOffPitchState,
  normalizeOffPitchState,
  applyOffPitchEvent,
  getVisibleOffPitchSignals
} from "../src/football-off-pitch-parameters.js";
import { createTrainingProgramCompositions } from "../src/football-training-program-compositions.js";
import { createSuggestedSetups } from "../src/football-suggested-setups.js";

let failures = 0;
function check(label, condition) {
  if (condition) {
    console.log(`  ok   ${label}`);
  } else {
    failures += 1;
    console.error(`  FEIL ${label}`);
  }
}

function findThread(threads, type) {
  return threads.find((t) => t.type === type) || null;
}

console.log("Inbox Event Integration v1 — simulering\n");

// === 1. Default-state schema =================================================
console.log("Default-state:");
const def = createInboxState();
check("version er inbox.v1", def.version === "historygo-football-manager.inbox.v1");
check("threads/archived/read/resolved/history er arrays",
  Array.isArray(def.threads) &&
    Array.isArray(def.archivedThreadIds) &&
    Array.isArray(def.readThreadIds) &&
    Array.isArray(def.resolvedThreadIds) &&
    Array.isArray(def.history));
check("lastGeneratedContextHash starter som null", def.lastGeneratedContextHash === null);
check("createInboxState er deterministisk", JSON.stringify(createInboxState()) === JSON.stringify(createInboxState()));

// === 2. normalizeInboxState — robusthet =====================================
console.log("\nNormalisering:");
check("normalizeInboxState(undefined) kaster ikke", (() => { try { normalizeInboxState(undefined); return true; } catch { return false; } })());
check("tomt input gir samme som default", JSON.stringify(normalizeInboxState({})) === JSON.stringify(createInboxState()));
const messy = normalizeInboxState({
  threads: [
    { id: "a", type: "tøys", priority: "EKSTREM", choices: [{ id: "x", effects: { fatigue: 5, ukjent: 99 } }] },
    { id: "a", type: "medical" }, // duplikat-id skal forsvinne
    { foo: "bar" } // mangler id → droppes
  ],
  archivedThreadIds: ["a"],
  history: "ikke en array"
});
check("ukjent type faller til admin", messy.threads[0].type === "admin");
check("ugyldig priority faller til medium", messy.threads[0].priority === "medium");
check("duplikat-id fjernes", messy.threads.filter((t) => t.id === "a").length === 1);
check("tråd uten id droppes", messy.threads.every((t) => t.id.length > 0));
check("ukjente effekt-nøkler strippes fra valg", !("ukjent" in messy.threads[0].choices[0].effects) && messy.threads[0].choices[0].effects.fatigue === 5);
check("arkivert id setter status=archived", messy.threads[0].status === "archived");
check("history-feiltype gir tom array", Array.isArray(messy.history) && messy.history.length === 0);

// === 3. Kontekstgenerering — trådtyper ======================================
console.log("\nTrådgenerering fra kontekst:");

const tiredCtx = { offPitchState: normalizeOffPitchState({ team: { fatigue: 82, wear: 78, injuryRisk: 60 } }) };
const tiredThreads = createInboxThreads(tiredCtx);
check("høy fatigue genererer medisinsk tråd", Boolean(findThread(tiredThreads, "medical")));
check("medisinsk tråd peker mot recovery-program", findThread(tiredThreads, "medical")?.linkedAction.id === "recovery_prevention");
check("medisinsk tråd har valg med effekter", findThread(tiredThreads, "medical")?.choices.some((c) => Object.keys(c.effects).length > 0));

const boardThreads = createInboxThreads({ offPitchState: normalizeOffPitchState({ team: { boardPressure: 75 } }) });
check("høy boardPressure genererer styretråd", Boolean(findThread(boardThreads, "board")));

const mediaThreads = createInboxThreads({ offPitchState: normalizeOffPitchState({ team: { mediaPressure: 72 } }) });
check("høy mediaPressure genererer pressetråd", Boolean(findThread(mediaThreads, "media")));

const squadThreads = createInboxThreads({ offPitchState: normalizeOffPitchState({ team: { morale: 30, cohesion: 34 }, squad: { roleFrustration: 64 } }) });
check("lav morale/cohesion genererer garderobetråd", Boolean(findThread(squadThreads, "squad")));
check("garderobetråd gir halvskjult signal (ingen rå tall)", (() => {
  const t = findThread(squadThreads, "squad");
  return Boolean(t) && t.summary.length > 0 && !/\d/.test(t.summary);
})());

const clarityThreads = createInboxThreads({ offPitchState: normalizeOffPitchState({ squad: { tacticalClarity: 30 } }), formation: { name: "4-3-3" } });
check("lav tacticalClarity genererer assistent-/treningstråd", Boolean(findThread(clarityThreads, "assistant")));

const scoutingCtx = { availability: { rosterReadiness: { unlockedCount: 9, hasEnoughUnlocked: false, missingUnlocked: 6 } } };
const scoutingThreads = createInboxThreads(scoutingCtx);
check("manglende 15-spillerkrav genererer scouting/History Go-tråd", Boolean(findThread(scoutingThreads, "scouting")));
check("scouting-tråd har ingen valg (muterer ikke History Go)", findThread(scoutingThreads, "scouting")?.choices.length === 0);

const calmThreads = createInboxThreads({ offPitchState: createDefaultOffPitchState() });
check("rolig standardkontekst gir ingen bekymringstråder", calmThreads.length === 0);

// Kampdag-tråd
const lossThread = createInboxThreadFromMatchday({ outcome: "loss", opponentName: "Rival FK", matchId: "m1" });
check("tap genererer kampdagstråd med valg", lossThread?.type === "matchday" && lossThread.choices.length > 0);
const winThread = createInboxThreadFromMatchday({ goalsFor: 3, goalsAgainst: 1, matchId: "m2" });
check("seier utledes fra mål og gir kampdagstråd", winThread?.type === "matchday");

// Signal-inngang
const sigThread = createInboxThreadFromOffPitchSignal({ category: "physical" }, tiredCtx);
check("createInboxThreadFromOffPitchSignal gir medisinsk tråd fra physical-signal", sigThread?.type === "medical");

// === 4. Determinisme + ingen duplisering ====================================
console.log("\nDeterminisme:");
check("samme kontekst gir byte-identiske threads",
  JSON.stringify(createInboxThreads(tiredCtx)) === JSON.stringify(createInboxThreads(tiredCtx)));

let st = integrateInboxThreads(createInboxState(), tiredCtx);
const countAfterFirst = st.threads.length;
check("integrate legger til tråder", countAfterFirst > 0);
const st2 = integrateInboxThreads(st, tiredCtx);
check("samme context hash gir ingen nye tråder", st2.threads.length === countAfterFirst);
check("lastGeneratedContextHash settes", typeof st2.lastGeneratedContextHash === "string" && st2.lastGeneratedContextHash.length > 0);
const stWorse = integrateInboxThreads(st2, { offPitchState: normalizeOffPitchState({ team: { fatigue: 82, wear: 78, injuryRisk: 60, boardPressure: 75 } }) });
check("ny kontekst (styrepress) gir en ny tråd", stWorse.threads.length > countAfterFirst);

// === 5. Valg → offPitchEvent + status =======================================
console.log("\nValg og status:");
const seeded = integrateInboxThreads(createInboxState(), tiredCtx);
const medicalId = getActiveInboxThreads(seeded).find((t) => t.type === "medical").id;
const choiceResult = applyInboxChoice(seeded, medicalId, "ease_load", tiredCtx);
check("applyInboxChoice gir offPitchEvent med effects", Boolean(choiceResult.offPitchEvent) && Object.keys(choiceResult.offPitchEvent.effects).length > 0);
check("offPitchEvent har gyldig type", ["training", "board", "media", "squad", "matchday", "private"].includes(choiceResult.offPitchEvent.type));
check("valgt tråd markeres resolved", choiceResult.inboxState.threads.find((t) => t.id === medicalId)?.status === "resolved");
check("valgt tråd markeres read", choiceResult.inboxState.readThreadIds.includes(medicalId));
check("valg legges i history", choiceResult.inboxState.history.some((h) => h.threadId === medicalId && h.choiceId === "ease_load"));
check("applyInboxChoice muterer ikke input", seeded.threads.find((t) => t.id === medicalId)?.status === "unread");
check("ugyldig choiceId gir null offPitchEvent", applyInboxChoice(seeded, medicalId, "finnes_ikke", tiredCtx).offPitchEvent === null);
check("applyInboxChoice er deterministisk",
  JSON.stringify(applyInboxChoice(seeded, medicalId, "ease_load", tiredCtx).inboxState) ===
    JSON.stringify(applyInboxChoice(seeded, medicalId, "ease_load", tiredCtx).inboxState));

// === 6. Off-pitch-integrasjon: event kan anvendes ===========================
console.log("\nOff-pitch-integrasjon:");
let opThrew = false;
let appliedOffPitch;
try {
  appliedOffPitch = applyOffPitchEvent(tiredCtx.offPitchState, choiceResult.offPitchEvent);
} catch (e) {
  opThrew = true;
  console.error("    kastet:", e.message);
}
check("offPitchEvent fra inbox kan sendes til applyOffPitchEvent", !opThrew && Boolean(appliedOffPitch));
check("ease_load senker fatigue i off-pitch-staten", appliedOffPitch.team.fatigue < tiredCtx.offPitchState.team.fatigue);

// === 7. Arkiv + telling =====================================================
console.log("\nArkiv og telling:");
const archived = archiveInboxThread(seeded, medicalId);
check("archiveInboxThread flytter tråd til arkiv", getArchivedInboxThreads(archived).some((t) => t.id === medicalId));
check("arkivert tråd er ikke lenger aktiv", !getActiveInboxThreads(archived).some((t) => t.id === medicalId));
const unreadBefore = getUnreadInboxCount(seeded);
const afterRead = markInboxThreadRead(seeded, medicalId);
check("markInboxThreadRead reduserer ulest-telling", getUnreadInboxCount(afterRead) === unreadBefore - 1);
check("getUnreadInboxCount teller bare uleste aktive", getUnreadInboxCount(seeded) === getActiveInboxThreads(seeded).filter((t) => t.status === "unread").length);
const pulse = summarizeInboxPulse(seeded);
check("summarizeInboxPulse gir unread/active/headline", typeof pulse.unread === "number" && typeof pulse.active === "number" && typeof pulse.headline === "string");

// === 8. Integrasjon: training program compositions ==========================
console.log("\nIntegrasjon — training program compositions:");
let tpThrew = false;
let trainingThread;
try {
  const programs = createTrainingProgramCompositions({
    offPitchState: normalizeOffPitchState({ team: { fatigue: 85, wear: 80, injuryRisk: 60 } }),
    limit: 6
  });
  trainingThread = createInboxThreadFromTrainingProgram(
    programs.find((p) => p.id === "recovery_prevention"),
    {}
  );
  // Full kontekst-vei: treningsprogrammer kan lenkes fra inbox uten runtime-feil.
  createInboxThreads({
    offPitchState: normalizeOffPitchState({ team: { fatigue: 85, wear: 80, injuryRisk: 60 } }),
    trainingPrograms: programs
  });
} catch (e) {
  tpThrew = true;
  console.error("    kastet:", e.message);
}
check("training program compositions kobles uten runtime-feil", !tpThrew);
check("off-pitch-relevant program gir treningstråd", Boolean(trainingThread) && trainingThread.type === "training");
check("treningstråd peker på programmet via linkedAction", trainingThread?.linkedAction.id === "recovery_prevention");
check("irrelevant program gir ingen tråd", createInboxThreadFromTrainingProgram({ id: "x", scoring: { contextBonus: 0 } }, {}) === null);

// === 9. Integrasjon: suggested setups =======================================
console.log("\nIntegrasjon — suggested setups:");
let ssThrew = false;
try {
  const bundle = createSuggestedSetups({
    teamFit: { teamScore: 68, metrics: { buildUpScore: 48, restDefenseScore: 52, pressScore: 64, roleFitAverage: 61 } },
    formation: { id: "x", name: "Testformasjon", tacticalDifficulty: "medium" },
    offPitchState: normalizeOffPitchState({ squad: { tacticalClarity: 30 } }),
    limit: 4
  });
  createInboxThreads({
    offPitchState: normalizeOffPitchState({ squad: { tacticalClarity: 30 } }),
    suggestedSetups: bundle,
    formation: { name: "Testformasjon" }
  });
} catch (e) {
  ssThrew = true;
  console.error("    kastet:", e.message);
}
check("suggested setups kobles uten runtime-feil", !ssThrew);

// === 10. Visible signals → tråd =============================================
console.log("\nSynlige signaler → tråd:");
const signals = getVisibleOffPitchSignals(normalizeOffPitchState({ team: { fatigue: 80, wear: 78 } }));
const physicalSignal = signals.find((s) => s.category === "physical");
check("synlig physical-signal kan bli en medisinsk tråd",
  createInboxThreadFromOffPitchSignal(physicalSignal, { offPitchState: normalizeOffPitchState({ team: { fatigue: 80, wear: 78 } }) })?.type === "medical");

// === 11. Hendelser som opphører og kommer tilbake =============================
console.log("\nHendelsesforløp:");
const steady = integrateInboxThreads(st2, tiredCtx);
check("vedvarende belastning gir ikke en ny mail", steady.threads.length === st2.threads.length);
const recovered = integrateInboxThreads(steady, { offPitchState: createDefaultOffPitchState() });
check("frisk kontekst oppretter ingen ny bekymring", recovered.threads.length === steady.threads.length);
const savedRecovered = normalizeInboxState(JSON.parse(JSON.stringify(recovered)));
const relapse = integrateInboxThreads(savedRecovered, tiredCtx);
check("ny belastning etter restitusjon gir ny episode", relapse.threads.some(t => t.id === medicalId + ":episode:2"));
check("ny episode bevarer opprinnelig melding", relapse.threads.some(t => t.id === medicalId));
check("ny episode dupliseres ikke ved ny rendering", integrateInboxThreads(relapse, tiredCtx).threads.length === relapse.threads.length);
const secondChoice = applyInboxChoice(choiceResult.inboxState, medicalId, "take_risk", tiredCtx);
check("løst sak kan ikke gi dobbel spilleffekt", secondChoice.offPitchEvent === null && JSON.stringify(secondChoice.inboxState) === JSON.stringify(choiceResult.inboxState));
check("arkivert sak kan ikke gi spilleffekt", applyInboxChoice(archived, medicalId, "ease_load", tiredCtx).offPitchEvent === null);
const resultContext = { matchdayResult: { matchId: "test-kamp", opponentName: "Test FK", goalsFor: 1, goalsAgainst: 2 } };
const oneMatch = integrateInboxThreads(createInboxState(), resultContext);
const gap = integrateInboxThreads(oneMatch, {});
check("samme kamp gir ikke ny mail etter avbrudd", integrateInboxThreads(gap, resultContext).threads.length === oneMatch.threads.length);
check("ny kamp gir egen mail", integrateInboxThreads(oneMatch, { matchdayResult: { ...resultContext.matchdayResult, matchId: "test-kamp-2" } }).threads.length === oneMatch.threads.length + 1);
check("kampmail nevner faktiske mål", oneMatch.threads[0].body.join(" ").includes("1–2"));
check("medisinsk mail inneholder fullstendig forespørsel", seeded.threads.find(t => t.id === medicalId).body.length >= 3);

const delivered = integrateInboxThreads(createInboxState(), { ...tiredCtx, week: 9, phase: "matchday" });
const reloaded = normalizeInboxState(JSON.parse(JSON.stringify(delivered)));
const later = integrateInboxThreads(reloaded, { ...tiredCtx, week: 9, phase: "review" });
check("mail får faktisk uke og dag ved levering", delivered.threads[0].deliveredWeek === 9 && delivered.threads[0].deliveredDay === 6);
check("lesing og fasebytte flytter ikke leveringsdagen", later.threads[0].deliveredDay === 6 && later.threads.length === delivered.threads.length);

// === 12. Individuelle spillerhendelser og sammenhengende skadeforløp ========
const condition = (overrides = {}) => ({ playerId: "p1", name: "Testspiller", load: 20, form: 0, matchesPlayed: 4, injury: null, ...overrides });
const stepPlayer = (inbox, playerConditions, week = 4, phase = "review") => integrateInboxThreads(inbox, { playerConditions, week, phase });
const playerEvents = (inbox) => inbox.threads.filter(t => t.playerId === "p1");
const baseline = stepPlayer(createInboxState(), [condition()]);
check("normal spillerstatus gir ingen mail", playerEvents(baseline).length === 0);
const injured = stepPlayer(baseline, [condition({ injury: { weeksOut: 3, reason: "Registrert kampbelastning" }, load: 90 })]);
check("faktisk skade gir navngitt mail med korrekt estimat", playerEvents(injured).length === 1 && playerEvents(injured)[0].body.join(" ").includes("3 uker"));
check("uendret skade gir ingen duplikat", playerEvents(stepPlayer(injured, [condition({ injury: { weeksOut: 3 }, load: 90 })])).length === 1);
const missingPlayer = stepPlayer(injured, []);
check("manglende spiller er ikke friskmeldt", playerEvents(missingPlayer).length === 1);
const incomplete = stepPlayer(missingPlayer, [{ playerId: "p1", name: "Testspiller" }]);
check("manglende skadedata er ikke friskmelding", playerEvents(incomplete).length === 1);
const progress = stepPlayer(normalizeInboxState(JSON.parse(JSON.stringify(incomplete))), [condition({ injury: { weeksOut: 2 } })], 5, "analysis");
check("reell nedtelling gir rehabiliteringsmail", playerEvents(progress).at(-1).eventKind === "rehab_progress");
const extended = stepPlayer(progress, [condition({ injury: { weeksOut: 4 } })], 5, "training");
check("forlenget skade gir eget varsel", playerEvents(extended).at(-1).eventKind === "injury_extended");
const cleared = stepPlayer(extended, [condition({ load: 60 })], 6, "analysis");
check("avsluttet skade gir oppfølging uten påstått kampklarhet", playerEvents(cleared).at(-1).eventKind === "injury_cleared" && playerEvents(cleared).length === 4);
check("hele skadeepisoden har samme samtale-ID", new Set(playerEvents(cleared).map(t => t.conversationId)).size === 1);
const reinjured = stepPlayer(cleared, [condition({ injury: { weeksOut: 1 } })], 7);
check("ny skade gir separat samtale", new Set(playerEvents(reinjured).map(t => t.conversationId)).size === 2);
const highLoad = stepPlayer(baseline, [condition({ load: 55, consecutiveFullMatches: 4 })]);
const criticalLoad = stepPlayer(highLoad, [condition({ load: 75 })]);
const lowLoad = stepPlayer(criticalLoad, [condition({ load: 25 })]);
check("belastning varsles ved nivåendring", playerEvents(lowLoad).map(t => t.eventKind).join(",") === "load_high,load_critical,load_recovered");
const goodForm = stepPlayer(baseline, [condition({ form: 2.2, matchesPlayed: 5 })]);
const badForm = stepPlayer(goodForm, [condition({ form: -2.1, matchesPlayed: 6 })]);
check("formmail følger faktisk kampdeltakelse", playerEvents(badForm).map(t => t.eventKind).join(",") === "form_improved,form_declined");
check("formendring uten ny kamp gir ikke kamprelatert mail", playerEvents(stepPlayer(baseline, [condition({ form: 2.2 })])).length === 0);
let longCareer = createInboxState();
for (let i = 1; i <= 45; i++) longCareer = integrateInboxThreads(longCareer, { week: i, phase: "review", matchdayResult: { matchId: "career-" + i, outcome: "draw", opponentName: "Test FK" } });
check("historikken bevarer alle 45 kamper etter lagring", normalizeInboxState(JSON.parse(JSON.stringify(longCareer))).threads.length === 45);
check("arkivering bevarer første mail i lang karriere", getArchivedInboxThreads(archiveInboxThread(longCareer, "inbox:matchday:career-1")).length === 1);

// === 13. Kampbasert garderobe og prestasjonsoppfølging =====================
const selection = (overrides = {}) => [
  { playerId: "p1", name: "Spiller A", started: true, available: true, roleId: "old-role", roleName: "Gammel rolle", ...overrides },
  { playerId: "p2", name: "Spiller B", started: true, available: true, roleId: "keeper", roleName: "Keeper" }
];
const selectionMatch = (id, overrides = {}, minutes = 90, goals = []) => ({
  week: 4, phase: "review",
  matchdayResult: {
    matchId: id, opponentName: "Test FK", outcome: "win",
    selectionSnapshot: selection(overrides),
    appearances: [{ playerId: "p2", minutes: 90 }, ...(minutes > 0 ? [{ playerId: "p1", minutes }] : [])],
    goals
  }
});
const selectEvents = inbox => inbox.threads.filter(t => t.id.startsWith("inbox:selection:"));
const firstStart = integrateInboxThreads(createInboxState(), selectionMatch("select-1"));
check("første start lager ingen vilkårlig garderobemail", selectEvents(firstStart).length === 0);
const secondStart = integrateInboxThreads(firstStart, selectionMatch("select-2"));
let established = secondStart;
for (let i = 3; i <= 6; i++) established = integrateInboxThreads(established, selectionMatch("select-start-" + i));
const firstBench = integrateInboxThreads(established, selectionMatch("select-bench-1", { started: false }, 0));
check("én kamp uten spilletid utløser ingen klage", selectEvents(firstBench).length === 0);
let fiveBench = firstBench;
for (let i = 2; i <= 5; i++) fiveBench = integrateInboxThreads(fiveBench, selectionMatch("select-bench-" + i, { started: false }, 0));
check("fem kamper uten spilletid er fortsatt ikke mailgrunnlag", selectEvents(fiveBench).length === 0);
const sixthBench = integrateInboxThreads(fiveBench, selectionMatch("select-bench-6", { started: false }, 0));
check("seks kamper uten spilletid etter seks starter gir sjeldent råd", selectEvents(sixthBench).length === 1 && selectEvents(sixthBench)[0].eventKind === "unused_regular" && selectEvents(sixthBench)[0].priority === "low");
check("rådet finner ikke på spillerens misnøye", selectEvents(sixthBench)[0].body.join(" ").includes("Vi vet ikke om spilleren er misfornøyd"));
const sameGame = integrateInboxThreads(normalizeInboxState(JSON.parse(JSON.stringify(sixthBench))), selectionMatch("select-bench-6", { started: false }, 0));
check("samme oppgjør etter reload gir ingen ny spillerhenvendelse", selectEvents(sameGame).length === 1);
const seventhBench = integrateInboxThreads(sameGame, selectionMatch("select-bench-7", { started: false }, 0));
check("vedvarende benking gir ikke gjentatt klage hver kamp", selectEvents(seventhBench).length === 1);
const cameo = integrateInboxThreads(seventhBench, selectionMatch("select-cameo", { started: false }, 5));
check("kort innhopp utløser ikke returmail", selectEvents(cameo).length === 1);
const back = integrateInboxThreads(seventhBench, selectionMatch("select-return", { started: false }, 35));
check("vesentlig retur etter sendt varsel gir oppfølging med minutter", selectEvents(back).at(-1).eventKind === "playing_return" && selectEvents(back).at(-1).body.join(" ").includes("35 minutter"));
check("spilletidskorrespondansen bruker felles samtale-ID", new Set(selectEvents(back).map(t => t.conversationId)).size === 1);
let quickRepeat = back;
for (let i = 1; i <= 6; i++) quickRepeat = integrateInboxThreads(quickRepeat, selectionMatch("quick-start-" + i));
for (let i = 1; i <= 6; i++) quickRepeat = integrateInboxThreads(quickRepeat, selectionMatch("quick-bench-" + i, { started: false }, 0));
check("ny benkeperiode innen 20 kamper gir ikke nytt varsel", selectEvents(quickRepeat).filter(t => t.eventKind === "unused_regular").length === 1);
const normalReturn = integrateInboxThreads(fiveBench, selectionMatch("select-normal-return", { started: false }, 35));
check("ordinær rotasjon gir ingen returmail", selectEvents(normalReturn).length === 0);
let nonRegular = secondStart;
for (let i = 1; i <= 7; i++) nonRegular = integrateInboxThreads(nonRegular, selectionMatch("select-nonregular-" + i, { started: false }, 0));
check("to starter etablerer ikke fast spillerstatus", selectEvents(nonRegular).length === 0);
const injuredBench = integrateInboxThreads(fiveBench, selectionMatch("select-injury", { started: false, available: false }, 0));
check("skadefravær utløser ikke benkemail", selectEvents(injuredBench).length === 0);
const changedRole = integrateInboxThreads(secondStart, selectionMatch("select-role", { roleId: "new-role", roleName: "Ny rolle" }));
check("faktisk spilt ny rolle gir navngitt råd", selectEvents(changedRole).at(-1).eventKind === "role_changed" && selectEvents(changedRole).at(-1).summary.includes("Gammel rolle"));
const goal = { scorerId: "p1" };
const brace = integrateInboxThreads(secondStart, selectionMatch("select-brace", {}, 90, [goal, goal]));
check("to faktiske mål gir egen prestasjonsmail", selectEvents(brace).at(-1).eventKind === "scoring_two");
const hatTrick = integrateInboxThreads(secondStart, selectionMatch("select-hat", {}, 90, [goal, goal, goal]));
check("tre faktiske mål gir egen variant", selectEvents(hatTrick).at(-1).eventKind === "scoring_three");
const subGoal = integrateInboxThreads(secondStart, selectionMatch("select-sub", { started: false }, 20, [goal]));
check("innbyttermål identifiseres fra startstatus og mål", selectEvents(subGoal).at(-1).eventKind === "substitute_goal");
const assist = { scorerId: "p2", assistId: "p1" };
const assists = integrateInboxThreads(secondStart, selectionMatch("select-assist", {}, 90, [assist, assist]));
check("to målgivende gir korrekt prestasjonsmail", selectEvents(assists).some(t => t.playerId === "p1" && t.eventKind === "multiple_assists") && selectEvents(assists).some(t => t.playerId === "p2" && t.eventKind === "scoring_two"));
const incompleteSelection = selectionMatch("select-bad", {}, 0, [goal]);
check("mangelfull rapport gir ikke fiktiv spillerhendelse", selectEvents(integrateInboxThreads(secondStart, incompleteSelection)).length === 0);

const unknownGame = integrateInboxThreads(firstBench, { matchdayResult: { matchId: "unknown-selection", outcome: "draw" } });
check("ukjent oppgjør bryter spilletidsrekken", selectEvents(integrateInboxThreads(unknownGame, selectionMatch("select-after-gap", { started: false }, 0))).length === 0);
const noSnapshot = integrateInboxThreads(createInboxState(), { matchdayResult: { matchId: "legacy-selection", outcome: "win", goals: [goal, goal, goal] } });
check("gammel kamp uten utvalgssnapshot gir ingen prestasjonsmail", selectEvents(noSnapshot).length === 0);

// Optional individual planning replies record a real decision without
// altering selection, player morale or minutes. Only actual later games
// may trigger follow-up, with dated evidence in the same player thread.
const rolePlanContext=(id,overrides={},minutes=90,week=5)=>({...selectionMatch(id,overrides,minutes),season:1,week});
const datedBench=integrateInboxThreads(fiveBench,rolePlanContext("dated-bench",{started:false},0));
const datedWarning=selectEvents(datedBench).at(-1);
check("spilletidsråd har tre frivillige planvalg",datedWarning.choices.length===3&&datedWarning.priority==="low");
const recordedPlan=applyInboxChoice(datedBench,datedWarning.id,"review_minutes",{decisionDate:{season:1,week:5,day:7}});
check("individuelt planvalg gir ingen kunstig effekt",recordedPlan.offPitchEvent===null);
const reloadedPlan=normalizeInboxState(JSON.parse(JSON.stringify(recordedPlan.inboxState)));
check("individuelt planvalg lagres",reloadedPlan.threads.find(t=>t.id===datedWarning.id)?.resolvedChoiceId==="review_minutes");
const planReturn=integrateInboxThreads(reloadedPlan,rolePlanContext("dated-return",{started:false},35,6));
const planFollow=selectEvents(planReturn).at(-1);
check("reell returmail følger opp samme spillers valg",planFollow.eventKind==="playing_return"&&planFollow.body.some(p=>p.includes("Vurder spilletid etter kampanalysen")));
check("oppfølging refererer eksakt melding",planFollow.sourceSignals.includes("prior-decision:"+datedWarning.id));
check("ingen antatt spillermisnøye eller kausalitet",planFollow.body.some(p=>p.includes("viser ikke hva spilleren tenker")));
check("ny kamp uten spilletid gir ikke ekstra oppfølging",selectEvents(integrateInboxThreads(reloadedPlan,rolePlanContext("still-benched",{started:false},0,6))).length===1);
check("samme kamp etter reload gir ikke ekstra mail",selectEvents(integrateInboxThreads(planReturn,rolePlanContext("dated-return",{started:false},35,6))).length===2);
check("samme dato gir ikke antatt svarrekkefølge",!selectEvents(integrateInboxThreads(reloadedPlan,rolePlanContext("same-day-return",{started:false},35,5))).at(-1).sourceSignals.some(s=>s.startsWith("prior-decision:")));
check("ingen oppfølgingsreferanse fra annen sesong",!selectEvents(integrateInboxThreads(reloadedPlan,{...rolePlanContext("season-return",{started:false},35,6),season:2})).at(-1).sourceSignals.some(s=>s.startsWith("prior-decision:")));
check("valg kan ikke gjentas med nye effekter",applyInboxChoice(reloadedPlan,datedWarning.id,"retain_selection",{}).choice===null);
check("ny rolle gir tre planvalg",selectEvents(changedRole).at(-1).choices.length===3);

// Direct dialogue is explicitly fictional and confined to the existing
// evidence-based player reports. It uses the same single-use reply path.
const openingDialogue=getPlayerDialogue(datedWarning);
check("spilleridentitet fra kamputvalget",openingDialogue?.playerId==="p1"&&openingDialogue.name==="Spiller A");
check("spillersamtalen er merket simulert",openingDialogue?.simulated===true);
check("ingen spillerrespons før managersvar",openingDialogue?.response===null);
const savedDialogue=getPlayerDialogue(reloadedPlan.threads.find(t=>t.id===datedWarning.id));
check("simulert respons følger faktisk valgt svar",savedDialogue?.response?.includes("kampanalysen"));
check("ny rolle har egen dialog",getPlayerDialogue(selectEvents(changedRole).at(-1))?.opening.includes("nye rollen"));
check("retur har eget spørsmål og to valg",getPlayerDialogue(planFollow)?.opening.includes("spilletiden")&&planFollow.choices.length===2);
const returnAnswer=applyInboxChoice(planReturn,planFollow.id,"review_return",{decisionDate:{season:1,week:6,day:7}});
check("retursamtale gir ingen ny spilleffekt",returnAnswer.offPitchEvent===null);
check("retursvar lagres og gir riktig respons",getPlayerDialogue(normalizeInboxState(JSON.parse(JSON.stringify(returnAnswer.inboxState))).threads.find(t=>t.id===planFollow.id))?.response.includes("kampminuttene"));
check("prestasjon får ikke vilkårlig direkte samtale",getPlayerDialogue(selectEvents(brace).at(-1))===null);
check("ukjent spilleridentitet gir ingen direkte samtale",getPlayerDialogue({...datedWarning,playerName:null})===null);
check("generelt stabsvarsel blir ikke spillerreplikk",getPlayerDialogue({...datedWarning,id:"inbox:medical:load:watch"})===null);
check("avvist nytt svar endrer ikke samtalen",applyInboxChoice(returnAnswer.inboxState,planFollow.id,"retain_return_plan",{}).choice===null);

// Consolidated dialogue: preserve choice IDs and retire only dated stale choices.
const extraPlan=applyInboxChoice(datedBench,datedWarning.id,"clarify_squad_role",{decisionDate:{season:1,week:5,day:7}});
check("tredje spilletidsvalg gir simulert svar uten spilleffekt",extraPlan.offPitchEvent===null&&getPlayerDialogue(extraPlan.inboxState.threads.find(t=>t.id===datedWarning.id))?.response.includes("oppgaver"));
const roleExtra=applyInboxChoice(changedRole,selectEvents(changedRole).at(-1).id,"keep_options_open",{});
check("tredje rollevalg gir eget svar uten spilleffekt",roleExtra.offPitchEvent===null&&getPlayerDialogue(roleExtra.inboxState.threads.find(t=>t.id===selectEvents(changedRole).at(-1).id))?.response.includes("rollealternativene"));
const stalePlan=integrateInboxThreads(datedBench,rolePlanContext("stale-return",{started:false},35,6));
check("ubesvart gammel plan arkiveres ved senere reell retur",stalePlan.threads.find(t=>t.id===datedWarning.id)?.status==="archived");
check("arkivert plan kan ikke besvares",applyInboxChoice(stalePlan,datedWarning.id,"review_minutes",{}).choice===null);
check("arkivering lagres etter reload",normalizeInboxState(JSON.parse(JSON.stringify(stalePlan))).archivedThreadIds.includes(datedWarning.id));
check("besvart plan bevares ved retur",planReturn.threads.find(t=>t.id===datedWarning.id)?.status==="resolved");
const sameDayStale=integrateInboxThreads(datedBench,rolePlanContext("same-day-stale",{started:false},35,5));
check("samme dato arkiverer ikke på antatt tidsrekkefølge",sameDayStale.threads.find(t=>t.id===datedWarning.id)?.status!=="archived");
const crossSeasonStale=integrateInboxThreads(datedBench,{...rolePlanContext("other-season-stale",{started:false},35,6),season:2});
check("ny sesong arkiverer ikke gammel plan automatisk",crossSeasonStale.threads.find(t=>t.id===datedWarning.id)?.status!=="archived");
const undatedStale=integrateInboxThreads(sixthBench,rolePlanContext("undated-stale",{started:false},35,6));
check("udatert plan får ikke oppdiktet tidsrekkefølge",undatedStale.threads.find(t=>t.id===selectEvents(sixthBench)[0].id)?.status!=="archived");
const otherPlayerPlan={...datedWarning,id:datedWarning.id+":other",playerId:"other"};
const otherPlayerState=normalizeInboxState({...datedBench,threads:[...datedBench.threads,otherPlayerPlan]});
const otherPlayerReturn=integrateInboxThreads(otherPlayerState,rolePlanContext("other-player-return",{started:false},35,6));
check("retur arkiverer ikke en annen spillers plan",otherPlayerReturn.threads.find(t=>t.id===otherPlayerPlan.id)?.status!=="archived");

// FM 6.9: stable fictional personality, only for newly generated dialogue.
const profile=getSimulatedPersonality("p1");
check("personlighetsprofil har åtte simulerte egenskaper",profile?.source==="simulation"&&Object.keys(profile.traits).length===8);
check("personlighetsprofil er deterministisk",JSON.stringify(profile)===JSON.stringify(getSimulatedPersonality("p1")));
check("forskjellige spillere får forskjellige profiler",JSON.stringify(profile)!==JSON.stringify(getSimulatedPersonality("p2")));
check("tom identitet gir ingen personlighetsprofil",getSimulatedPersonality("")===null);
check("personlighetsverdier holder seg innenfor modellens intervall",Array.from({length:100},(_,i)=>getSimulatedPersonality("test-"+i)).every(p=>Object.values(p.traits).every(v=>Number.isInteger(v)&&v>=25&&v<=75)));
check("ulike spillere gir variert dialog i alle tre situasjoner",["unused_regular","role_changed","playing_return"].every(kind=>new Set(Array.from({length:100},(_,i)=>personalityDialogue("test-"+i,kind).opening)).size>1));
check("prestasjon utløser ingen personlighetsdialog",personalityDialogue("p1","scoring_two")===null);
check("nye samtaler får versjonert stemme",datedWarning.personalityVersion===1&&openingDialogue.opening.includes(personalityDialogue("p1","unused_regular").opening));
const legacyDialogue=getPlayerDialogue({...datedWarning,personalityVersion:null});
check("gamle samtaler beholder tidligere ordlyd",legacyDialogue.opening==="Kan vi snakke om hvordan du ser på rollen min i laget fremover?");
check("ukjent personlighetsversjon faller tilbake",getPlayerDialogue({...datedWarning,personalityVersion:99}).opening===legacyDialogue.opening);
check("versjon bevares etter lagring",reloadedPlan.threads.find(t=>t.id===datedWarning.id)?.personalityVersion===1);
check("samme replikk etter lagring",JSON.stringify(getPlayerDialogue(recordedPlan.inboxState.threads.find(t=>t.id===datedWarning.id)))===JSON.stringify(savedDialogue));
check("personlighet gir ikke svar før managerens valg",openingDialogue.response===null);
check("personlighet endrer ikke spilleffekt",recordedPlan.offPitchEvent===null&&returnAnswer.offPitchEvent===null);
check("personlighetstall eksponeres ikke i dialogen",!Object.hasOwn(openingDialogue,"traits")&&openingDialogue.simulated===true);

// FM 7.0: a completed communication cycle, never a promised starting place.
const trustDate={season:1,week:7,day:1};
const trustHistory=returnAnswer.inboxState.threads;
const trustProfile=getPlayerTrust(trustHistory,"p1",trustDate);
check("tillit begynner nøytralt",getPlayerTrust(datedBench.threads,"p1",trustDate).score===50);
check("ett managersvar alene øker ikke tilliten",getPlayerTrust(reloadedPlan.threads,"p1",trustDate).score===50);
check("faktisk retur alene øker ikke tilliten",getPlayerTrust(planReturn.threads,"p1",trustDate).score===50);
check("fullført datert oppfølgingsdialog øker simulert tillit",trustProfile.score===55&&trustProfile.completed===1&&trustProfile.band==="developing");
check("samme dag kan ikke regnes som tidligere",getPlayerTrust(trustHistory,"p1",{season:1,week:6,day:7}).score===50);
check("annen spiller arver ikke tilliten",getPlayerTrust(trustHistory,"p2",trustDate).score===50);
check("annen sesong arver ikke denne sesongens tillit",getPlayerTrust(trustHistory,"p1",{...trustDate,season:2}).score===50);
check("lagring bevarer tillitsgrunnlag",JSON.stringify(getPlayerTrust(normalizeInboxState(JSON.parse(JSON.stringify(returnAnswer.inboxState))).threads,"p1",trustDate))===JSON.stringify(trustProfile));
check("samme oppfølgingsgrunnlag kan ikke telles to ganger",getPlayerTrust([...trustHistory,{...trustHistory.find(t=>t.id===planFollow.id),id:planFollow.id+":copy"}],"p1",trustDate).completed===1);
check("manglende referanse gir ikke tillit",getPlayerTrust(trustHistory.map(t=>t.id===planFollow.id?{...t,sourceSignals:[]}:t),"p1",trustDate).score===50);
check("udatert oppfølging gir ikke tillit",getPlayerTrust(trustHistory.map(t=>t.id===planFollow.id?{...t,resolvedAt:null}:t),"p1",trustDate).score===50);
check("gammel dialog endres ikke etter senere oppfølging",getPlayerDialogue(trustHistory.find(t=>t.id===datedWarning.id)).opening===savedDialogue.opening);
check("nytt tillitsnivå gir egen simulert ordlyd",getPlayerDialogue({...datedWarning,trustBand:"developing"}).opening.includes("fulgt opp en tidligere samtale"));
check("tillitsnivå lekker ikke råverdier i dialogen",!Object.hasOwn(getPlayerDialogue({...datedWarning,trustBand:"developing"}),"score"));
let trustLater=returnAnswer.inboxState;
for(let n=7;n<=9;n++)trustLater=integrateInboxThreads(trustLater,rolePlanContext("trust-start-"+n,{},90,n));
trustLater=integrateInboxThreads(trustLater,rolePlanContext("trust-role-change",{roleId:"new-role",roleName:"Ny rolle"},90,10));
const trustLaterMail=selectEvents(trustLater).find(t=>t.id.includes("trust-role-change")&&t.eventKind==="role_changed");
check("senere faktisk rolleendring får lagret tillitsnivå",trustLaterMail?.trustBand==="developing");
check("senere samtale bevarer nivå ved reload",normalizeInboxState(JSON.parse(JSON.stringify(trustLater))).threads.find(t=>t.id===trustLaterMail?.id)?.trustBand==="developing");

// FM 7.1: explicit promises are optional and depend on real match evidence.
const promiseCtx=(id,minutes,week,available=true)=>({...rolePlanContext(id,{started:false,available},minutes,week),mailEconomy:true});
const promiseOffer=integrateInboxThreads(fiveBench,promiseCtx("promise-offer",0,5));
const promiseMail=selectEvents(promiseOffer).find(t=>t.eventKind==="unused_regular");
check("datert ligasamtale tilbyr eksplisitt spilletidsløfte",promiseMail?.choices.some(c=>c.id==="promise_minutes_30"));
check("udatert eller annen modus tilbyr ikke løfte",!datedWarning.choices.some(c=>c.id==="promise_minutes_30"));
check("løfte uten beslutningsdato avvises",applyInboxChoice(promiseOffer,promiseMail.id,"promise_minutes_30",{}).choice===null);
const promiseAnswer=applyInboxChoice(promiseOffer,promiseMail.id,"promise_minutes_30",{decisionDate:{season:1,week:5,day:7}});
check("løfte registreres uten automatisk laguttak",promiseAnswer.offPitchEvent===null&&promiseAnswer.inboxState.playerPromises[0]?.status==="active");
check("løftet kan ikke velges to ganger",applyInboxChoice(promiseAnswer.inboxState,promiseMail.id,"promise_minutes_30",{}).choice===null);
check("løftet gir konkret simulert svar",getPlayerDialogue(promiseAnswer.inboxState.threads.find(t=>t.id===promiseMail.id))?.response.includes("30 minutter"));
const promiseOne=integrateInboxThreads(promiseAnswer.inboxState,promiseCtx("promise-one",10,6));
check("første tilgjengelige kamp teller faktiske minutter",promiseOne.playerPromises[0]?.observations[0]?.minutes===10);
const promiseReplay=integrateInboxThreads(promiseOne,promiseCtx("promise-one",10,7));
check("samme kamp telles ikke to ganger",promiseReplay.playerPromises[0]?.observations.length===1);
const promiseInjury=integrateInboxThreads(promiseOne,promiseCtx("promise-injury",0,7,false));
check("skadefravær teller ikke mot fristen",promiseInjury.playerPromises[0]?.observations.length===1);
const promiseUnknown=integrateInboxThreads(promiseOne,{season:1,week:7,phase:"review",matchdayResult:{matchId:"promise-unknown"}});
check("manglende kampsnapshot teller ikke mot fristen",promiseUnknown.playerPromises[0]?.observations.length===1);
const promiseReload=normalizeInboxState(JSON.parse(JSON.stringify(promiseOne)));
check("løfter og kampminutter overlever lagring",JSON.stringify(promiseReload.playerPromises)===JSON.stringify(promiseOne.playerPromises));
const promiseKept=integrateInboxThreads(promiseReload,promiseCtx("promise-kept",20,8));
check("30 minutter samlet oppfyller løftet tidlig",promiseKept.playerPromises[0]?.status==="fulfilled");
check("oppfylt løfte gir nøyaktig én melding",promiseKept.threads.filter(t=>t.eventKind==="promise_fulfilled").length===1);
let promiseBroken=promiseAnswer.inboxState;
for(let w=6;w<=8;w++)promiseBroken=integrateInboxThreads(promiseBroken,promiseCtx("promise-broken-"+w,0,w));
check("tre tilgjengelige kamper uten minutter bryter løftet",promiseBroken.playerPromises[0]?.status==="broken");
check("brutt løfte gir nøyaktig én melding",promiseBroken.threads.filter(t=>t.eventKind==="promise_broken").length===1);
check("brudd gir ulik tillitsreduksjon etter simulert tålmodighet",promiseTrustAdjustment(promiseBroken.playerPromises,"p1",{season:1,week:9,day:1},40)===-8&&promiseTrustAdjustment(promiseBroken.playerPromises,"p1",{season:1,week:9,day:1},60)===-5);
check("oppfylt løfte gir tillitsøkning",promiseTrustAdjustment(promiseKept.playerPromises,"p1",{season:1,week:9,day:1})===3);
check("andre spillere får ikke tillitsendring",promiseTrustAdjustment(promiseBroken.playerPromises,"p2",{season:1,week:9,day:1})===0);
const promiseExpired=integrateInboxThreads(promiseAnswer.inboxState,{season:2,week:1,phase:"review"});
check("sesongskifte avslutter uavklart løfte uten brudd",promiseExpired.playerPromises[0]?.status==="expired"&&!promiseExpired.threads.some(t=>t.eventKind==="promise_broken"));

// FM 7.2: separate motivation and satisfaction, using actual available-match minutes.
const motivationDate=w=>({season:1,week:w,day:7});
const motivationTraits={playingTimeNeed:75,patience:25,professionalism:50,ambition:50,resilience:50};
const motivationMatch=(n,min,available=true)=>({matchId:"motivation-"+n,selectionSnapshot:[{playerId:"p1",started:false,available},{playerId:"p2",started:true,available:true}],appearances:[{playerId:"p2",minutes:90},...(min?[{playerId:"p1",minutes:min}]:[])]});
check("ukjent spilletid gir ingen antatt misnøye",getPlayerMotivation([],"p1",motivationDate(1),motivationTraits).band==="unknown");
let motivationRows=[];
for(let w=1;w<=6;w++)motivationRows=observeMotivationHistory(motivationRows,motivationMatch(w,0),motivationDate(w));
const motivationLow=getPlayerMotivation(motivationRows,"p1",motivationDate(6),motivationTraits);
check("fem siste tilgjengelige kamper beholdes per spiller",motivationRows.filter(r=>r.playerId==="p1").length===5);
check("langvarig benking kan gi simulert misnøye",motivationLow.band==="concerned");
check("andre spillere får egen vurdering",getPlayerMotivation(motivationRows,"p2",motivationDate(6),motivationTraits).satisfaction>motivationLow.satisfaction);
check("tålmodighet demper misnøye ved benking",getPlayerMotivation(motivationRows,"p1",motivationDate(6),{...motivationTraits,patience:75}).satisfaction>motivationLow.satisfaction);
check("lavere tillit kan øke misnøye",getPlayerMotivation(motivationRows,"p1",motivationDate(6),motivationTraits,30).satisfaction<motivationLow.satisfaction);
check("profesjonalitet skiller motivasjon fra tilfredshet",getPlayerMotivation(motivationRows,"p1",motivationDate(6),{...motivationTraits,professionalism:90}).motivation>motivationLow.motivation);
check("utilgjengelig spiller får ikke ny benkeobservasjon",observeMotivationHistory(motivationRows,motivationMatch(7,0,false),motivationDate(7)).filter(r=>r.playerId==="p1").at(-1).matchId==="motivation-6");
check("ukjent kampgrunnlag endrer ikke motivasjonshistorikk",JSON.stringify(observeMotivationHistory(motivationRows,{matchId:"unknown-motivation"},motivationDate(7)))===JSON.stringify(motivationRows));
check("duplikatkamp endrer ikke historikk",JSON.stringify(observeMotivationHistory(motivationRows,motivationMatch(6,0),motivationDate(7)))===JSON.stringify(motivationRows));
check("motivasjonshistorikk overlever lagring",JSON.stringify(normalizeMotivationHistory(JSON.parse(JSON.stringify(motivationRows))))===JSON.stringify(motivationRows));
check("ny sesong arver ikke tidligere minutthistorikk",getPlayerMotivation(motivationRows,"p1",{season:2,week:1,day:7},motivationTraits).band==="unknown");
let motivationInbox=createInboxState();
for(let w=1;w<=6;w++)motivationInbox=integrateInboxThreads(motivationInbox,rolePlanContext("motivation-start-"+w,{},90,w));
for(let w=7;w<=12;w++)motivationInbox=integrateInboxThreads(motivationInbox,rolePlanContext("motivation-bench-"+w,{started:false},0,w));
const motivationMail=selectEvents(motivationInbox).find(t=>t.eventKind==="unused_regular");
const motivationExpected=getPlayerMotivation(motivationInbox.motivationHistory,"p1",motivationDate(12),getSimulatedPersonality("p1").traits,50);
check("ny spillersamtale lagrer simulert motivasjonsbånd",motivationMail?.motivationBand===motivationExpected.band);
check("lagring bevarer motivasjonsbånd",normalizeInboxState(JSON.parse(JSON.stringify(motivationInbox))).threads.find(t=>t.id===motivationMail?.id)?.motivationBand===motivationMail?.motivationBand);
check("bekymret spiller får en egen simulert replikk",getPlayerDialogue({...motivationMail,motivationBand:"concerned"})?.opening.includes("vei videre"));
check("gamle samtaler endres ikke av senere motivasjonsdata",!getPlayerDialogue({...motivationMail,motivationBand:null})?.opening.includes("vei videre"));

// FM 7.3: shared starts are evidence of joint experience, not friendship.
const relationDate=w=>({season:1,week:w,day:7});
const relationMatch=(n,ids)=>({matchId:"relation-"+n,selectionSnapshot:ids.map(id=>({playerId:id,name:"Spiller "+id,started:true,available:true})),appearances:ids.map(id=>({playerId:id,minutes:90}))});
let relationRows=[];
for(let w=1;w<=12;w++)relationRows=observeRelationHistory(relationRows,relationMatch(w,["a",w%2?"b":"c"]),relationDate(w));
check("relasjonshistorikken begrenses til ti kamper",relationRows.length===10);
check("felles starter telles per spillerpar",getPlayerRelations(relationRows,"a",relationDate(12)).every(p=>p.sharedStarts===5));
check("felles starter er symmetriske",getPlayerRelations(relationRows,"b",relationDate(12)).find(p=>p.playerId==="a")?.sharedStarts===5);
check("ingen relasjon til seg selv",!getPlayerRelations(relationRows,"a",relationDate(12)).some(p=>p.playerId==="a"));
check("felles starter gir ikke påstand om vennskap",!Object.hasOwn(getPlayerRelations(relationRows,"a",relationDate(12))[0],"friendship"));
check("duplikatkamp kan ikke øke relasjonen",JSON.stringify(observeRelationHistory(relationRows,relationMatch(12,["a","b"]),relationDate(13)))===JSON.stringify(relationRows));
check("mangelfull kamprapport endrer ikke relasjoner",JSON.stringify(observeRelationHistory(relationRows,{...relationMatch(13,["a","b"]),appearances:[{playerId:"a",minutes:90}]},relationDate(13)))===JSON.stringify(relationRows));
check("ny sesong gir ikke oppdiktet samspill",getRelationContext(relationRows,"a",{season:2,week:1,day:7})===null);
check("en felles start er ikke nok til dialogkontekst",getRelationContext(observeRelationHistory([],relationMatch(1,["a","b"]),relationDate(1)),"a",relationDate(1))===null);
check("relasjonshistorikk overlever lagring",JSON.stringify(normalizeRelationHistory(JSON.parse(JSON.stringify(relationRows))))===JSON.stringify(relationRows));
let relationInbox=createInboxState();
for(let w=1;w<=4;w++)relationInbox=integrateInboxThreads(relationInbox,rolePlanContext("relation-start-"+w,{},90,w));
relationInbox=integrateInboxThreads(relationInbox,rolePlanContext("relation-role",{roleId:"new-role",roleName:"Ny rolle"},90,5));
const relationMail=selectEvents(relationInbox).find(t=>t.id.includes("relation-role")&&t.eventKind==="role_changed");
const relationExpected=getRelationContext(relationInbox.relationHistory,"p1",relationDate(5));
check("rolleendring lagrer faktisk relasjonskontekst",Boolean(relationExpected)&&JSON.stringify(relationMail?.relationContext)===JSON.stringify(relationExpected));
check("spillersamtalen omtaler dokumentert samspill",Boolean(relationExpected)&&getPlayerDialogue(relationMail)?.opening.includes(relationExpected.name));
check("ingen relasjonsordlyd uten lagret grunnlag",!getPlayerDialogue({...relationMail,relationContext:null})?.opening.includes("Det kan være nyttig å vurdere samspillet"));
check("egen identitet kan ikke brukes som lagkamerat",!getPlayerDialogue({...relationMail,relationContext:{playerId:"p1",name:"Spiller A",sharedStarts:5}})?.opening.includes("Det kan være nyttig å vurdere samspillet"));
check("lagring bevarer relasjonskontekst",JSON.stringify(normalizeInboxState(JSON.parse(JSON.stringify(relationInbox))).threads.find(t=>t.id===relationMail?.id)?.relationContext)===JSON.stringify(relationExpected));

// FM 7.4: team-level reports describe observed continuity, never imagined cliques.
const groupEleven=Array.from({length:11},(_,i)=>"group-"+i);
const groupMatch=(w,ids=groupEleven)=>relationMatch("group-"+w,ids);
let groupRows=[];
for(let w=1;w<=3;w++)groupRows=observeRelationHistory(groupRows,groupMatch(w),relationDate(w));
const groupStable=getGroupDynamics(groupRows,relationDate(3));
check("tre komplette startellevere gir laggrunnlag",groupStable?.observations===3);
check("stabil startellever har 55 erfarne spillerpar",groupStable?.familiarPairs===55&&groupStable?.band==="stable");
check("stabil startellever har elleve etablerte spillere",groupStable?.established===11&&groupStable?.newToLineup===0);
const groupChanged=observeRelationHistory(groupRows,groupMatch(4,[...groupEleven.slice(0,5),...Array.from({length:6},(_,i)=>"other-"+i)]),relationDate(4));
const groupMixed=getGroupDynamics(groupChanged,relationDate(4));
check("seks endrede spillere registreres uten å anta klubbnykommere",groupMixed?.newToLineup===6&&groupMixed?.established===5);
check("fem gjenværende spillere har ti felles etablerte par",groupMixed?.familiarPairs===10&&groupMixed?.band==="changing");
check("rapporten skiller laguttak fra vennskap og konflikt",groupReport(groupMixed).some(s=>s.includes("ikke vennskap, konflikt")));
check("to komplette startellevere gir ikke gruppediagnose",getGroupDynamics(groupRows.slice(0,2),relationDate(3))===null);
check("annen sesong gir ikke falsk kontinuitet",getGroupDynamics(groupRows,{season:2,week:1,day:7})===null);
check("fremtidige kamper påvirker ikke rapport",getGroupDynamics(groupRows,relationDate(2))===null);
let groupInbox=createInboxState();
for(let w=1;w<=3;w++)groupInbox=integrateInboxThreads(groupInbox,{season:1,week:w,phase:"review",matchdayResult:groupMatch(w)});
check("laguttak alene utløser ingen ekstra garderobemelding",!groupInbox.threads.some(t=>t.type==="squad"));
const groupMood=normalizeOffPitchState({team:{morale:30,cohesion:34},squad:{roleFrustration:64}});
const groupReportInbox=integrateInboxThreads(groupInbox,{season:1,week:4,phase:"review",offPitchState:groupMood});
const groupMail=groupReportInbox.threads.find(t=>t.type==="squad");
check("eksisterende garderobemelding får dokumentert lagkontekst",groupMail?.sourceSignals.includes("observed-lineup-continuity"));
check("garderobemelding bevarer ordinære svarvalg",JSON.stringify(groupMail?.choices)===JSON.stringify(squadThreads.find(t=>t.type==="squad")?.choices));
check("garderobemelding uten kamphistorikk beholder standardtekst",!integrateInboxThreads(createInboxState(),{season:1,week:4,phase:"review",offPitchState:groupMood}).threads.find(t=>t.type==="squad")?.sourceSignals.includes("observed-lineup-continuity"));
check("lagret garderobemelding beholder rapporten",JSON.stringify(normalizeInboxState(JSON.parse(JSON.stringify(groupReportInbox))).threads.find(t=>t.id===groupMail?.id)?.body)===JSON.stringify(groupMail?.body));

// FM 7.4.1: distinguish explicit captain identity from experienced contacts.
const leaderContext=getLeadershipContext(groupRows,relationDate(3));
check("uten kapteins-ID tillegges ingen spiller kapteinsrolle",leaderContext?.captain===null);
check("tre erfarne samtalepartnere foreslås",leaderContext?.candidates.length===3&&leaderContext.candidates.every(p=>p.starts===3));
const recordedCaptain=getLeadershipContext(groupRows,relationDate(3),groupEleven[0]);
check("eksplisitt kapteins-ID knyttes til faktisk spiller",recordedCaptain?.captain?.playerId===groupEleven[0]);
check("kaptein gjentas ikke som alternativ samtalepartner",!recordedCaptain?.candidates.some(p=>p.playerId===groupEleven[0]));
check("ukjent kaptein får ingen oppdiktet identitet",getLeadershipContext(groupRows,relationDate(3),"unknown")?.captain===null);
check("utilstrekkelig historikk gir ingen kontaktforslag",getLeadershipContext(groupRows.slice(0,2),relationDate(3))===null);
check("annen sesong gir ingen kontaktforslag",getLeadershipContext(groupRows,{season:2,week:1,day:7})===null);
check("endret startellever gir ikke forslag om spillere uten gjentatt erfaring",getLeadershipContext(groupChanged,relationDate(4))?.candidates.every(p=>p.starts>=3));
check("kontaktforslag hevder ikke sosial autoritet",leadershipReport(leaderContext).some(s=>s.includes("ikke dokumentasjon på sosial autoritet")));
check("eksisterende garderobemelding inneholder kontaktforslag",groupMail?.sourceSignals.includes("observed-leadership-context"));
check("kapteinsnavn vises bare når eksplisitt identitet er gitt",!groupMail?.body.some(s=>s.startsWith("Registrert kaptein")));
const captainInbox=integrateInboxThreads(groupInbox,{season:1,week:4,phase:"review",offPitchState:groupMood,captainId:groupEleven[0]});
check("registrert kaptein kan vises i garderobemelding",captainInbox.threads.find(t=>t.type==="squad")?.body.some(s=>s.startsWith("Registrert kaptein")));
check("kapteinsgrunnlag skaper ikke ekstra melding",captainInbox.threads.length===groupReportInbox.threads.length);
check("lagret melding beholder kapteinskontekst",JSON.stringify(normalizeInboxState(JSON.parse(JSON.stringify(captainInbox))).threads)===JSON.stringify(captainInbox.threads));

// FM 7.4.2: only observed alternatives in a uniquely occupied starting role.
const competitionDate=w=>({season:1,week:w,day:7});
const competitionMatch=(w,aStart,bStart,available=true,otherRole=false)=>({matchId:"competition-"+w,selectionSnapshot:[{playerId:"p1",name:"Spiller A",started:aStart,available,roleId:"striker",roleName:"Spiss"},{playerId:"p2",name:"Spiller B",started:bStart,available:true,roleId:otherRole?"wing":"striker",roleName:otherRole?"Kant":"Spiss"},{playerId:"p3",name:"Spiller C",started:true,available:true,roleId:"keeper",roleName:"Keeper"}],appearances:[{playerId:"p3",minutes:90},...(aStart?[{playerId:"p1",minutes:90}]:[]),...(bStart?[{playerId:"p2",minutes:90}]:[])]});
let competitionRows=[];
for(let w=1;w<=4;w++)competitionRows=observeCompetitionHistory(competitionRows,competitionMatch(w,w<=2,w>2),competitionDate(w));
const positionEvidence=getPositionCompetition(competitionRows,"p1",competitionDate(4));
check("to starter hver i samme entydige rolle gir sportslig alternativ",positionEvidence?.ownStarts===2&&positionEvidence?.rival.starts===2&&positionEvidence?.rival.playerId==="p2");
check("rollen identifiseres fra faktisk start",positionEvidence?.roleName==="Spiss");
check("rapporten påstår ikke personlig rivalisering",competitionReport(positionEvidence).some(s=>s.includes("ikke personlig rivalisering")));
check("ukjent spiller får ikke oppdiktet konkurranse",getPositionCompetition(competitionRows,"unknown",competitionDate(4))===null);
check("ny sesong gir ikke tidligere konkurransegrunnlag",getPositionCompetition(competitionRows,"p1",{season:2,week:1,day:7})===null);
check("én tidligere alternativ start er utilstrekkelig",getPositionCompetition(competitionRows,"p1",competitionDate(3))===null);
check("samme kamp telles ikke to ganger",JSON.stringify(observeCompetitionHistory(competitionRows,competitionMatch(4,false,true),competitionDate(5)))===JSON.stringify(competitionRows));
check("manglende kamprapport endrer ikke konkurransegrunnlag",JSON.stringify(observeCompetitionHistory(competitionRows,{matchId:"missing"},competitionDate(5)))===JSON.stringify(competitionRows));
check("konkurransegrunnlag overlever lagring",JSON.stringify(normalizeCompetitionHistory(JSON.parse(JSON.stringify(competitionRows))))===JSON.stringify(competitionRows));
let injuryCompetition=competitionRows.slice(0,2);
for(let w=3;w<=4;w++)injuryCompetition=observeCompetitionHistory(injuryCompetition,competitionMatch(w,false,true,false),competitionDate(w));
check("skadefravær er ikke konkurranse om plassen",getPositionCompetition(injuryCompetition,"p1",competitionDate(4))===null);
let otherRoleCompetition=competitionRows.slice(0,2);
for(let w=3;w<=4;w++)otherRoleCompetition=observeCompetitionHistory(otherRoleCompetition,competitionMatch(w,false,true,true,true),competitionDate(w));
check("annen rolle er ikke alternativ i samme rolle",getPositionCompetition(otherRoleCompetition,"p1",competitionDate(4))===null);
let sameRoleCompetition=competitionRows.slice(0,2);
for(let w=3;w<=4;w++)sameRoleCompetition=observeCompetitionHistory(sameRoleCompetition,competitionMatch(w,true,true),competitionDate(w));
check("samtidige starter i samme rolletype er ikke entydig konkurranse",getPositionCompetition(sameRoleCompetition,"p1",competitionDate(4))===null);
let competitionInbox=createInboxState();
for(let w=1;w<=12;w++)competitionInbox=integrateInboxThreads(competitionInbox,{season:1,week:w,phase:"review",matchdayResult:competitionMatch(w,w<=6,w>6)});
const competitionMail=competitionInbox.threads.find(t=>t.playerId==="p1"&&t.eventKind==="unused_regular");
check("eksisterende spilletidsmelding får faktisk konkurransekontekst",competitionMail?.sourceSignals.includes("observed-role-competition"));
check("konkurransekontekst navngir faktisk alternativ",competitionMail?.body.some(s=>s.includes("Spiller B")&&s.includes("Spiss")));
check("konkurransekontekst overlever lagring",JSON.stringify(normalizeInboxState(JSON.parse(JSON.stringify(competitionInbox))).threads.find(t=>t.id===competitionMail?.id)?.body)===JSON.stringify(competitionMail?.body));

// FM 7.4.3: actual selected-squad additions, not transfers inferred from the pool.
const onboardingDate=(week,day=7,season=1)=>({season,week,day});
const onboardingPool=["p1","p2","p3","p4"].map(id=>({id,name:"Spiller "+id,naturalPositions:[id==="p3"?"GK":"ST"]}));
const onboardingCtx=(ids,key="onboarding-season-1")=>({key,pool:onboardingPool,squad:onboardingPool.filter(p=>ids.includes(p.id)),minSquad:2});
const onboardingBase=observeIntegration(null,onboardingCtx(["p1","p3"]),onboardingDate(1));
check("oppstart etablerer grunnlinje uten nykommerpåstand",onboardingBase.players.length===0);
check("spillerpool alene registreres ikke som troppstilgang",observeIntegration(onboardingBase,{...onboardingCtx(["p1","p3"]),pool:[...onboardingPool,{id:"extra",name:"Extra",naturalPositions:["ST"]}]},onboardingDate(2)).players.length===0);
const onboardingNew=observeIntegration(onboardingBase,onboardingCtx(["p1","p2","p3"]),onboardingDate(2));
check("faktisk troppstilgang registreres med dato",onboardingNew.players.length===1&&onboardingNew.players[0].playerId==="p2"&&onboardingNew.players[0].joined.week===2);
check("identisk tropp gjentar ikke nykommerregistrering",observeIntegration(onboardingNew,onboardingCtx(["p1","p2","p3"]),onboardingDate(3)).players[0].joined.week===2);
check("ny sesongs nøkkel etablerer ny grunnlinje",observeIntegration(onboardingNew,onboardingCtx(["p1","p2","p3"],"onboarding-season-2"),onboardingDate(1,7,2)).players.length===0);
check("fjernet spiller inngår ikke i aktiv oppfølging",observeIntegration(onboardingNew,onboardingCtx(["p1","p3"]),onboardingDate(3)).players.length===0);
check("ufullstendig troppsgrunnlag endrer ikke status",JSON.stringify(observeIntegration(onboardingNew,{key:onboardingNew.key,squad:[]},onboardingDate(3)))===JSON.stringify(onboardingNew));
check("tidligere dato kan ikke omskrive troppshistorikk",JSON.stringify(observeIntegration(onboardingNew,onboardingCtx(["p1","p3"]),onboardingDate(1)))===JSON.stringify(onboardingNew));
check("troppstilgang overlever lagring",JSON.stringify(normalizeIntegration(JSON.parse(JSON.stringify(onboardingNew))))===JSON.stringify(onboardingNew));
let onboardingMatches=[];
for(let w=1;w<=5;w++)onboardingMatches=observeCompetitionHistory(onboardingMatches,competitionMatch(w,false,true),onboardingDate(w));
const onboardingProgress=integrationReport(onboardingNew,onboardingMatches,onboardingDate(5))[0];
check("kun kamper strengt etter registrert troppstilgang teller",onboardingProgress?.starts===3);
check("gjentatte starter er dokumentert sportslig fremgang",onboardingProgress?.stage==="repeated-starts");
check("tidligere kamper gir ikke feilaktig integreringsstatus",integrationReport(onboardingNew,onboardingMatches,onboardingDate(2))[0]?.stage==="awaiting-evidence");
check("oppfølging er avgrenset til fire uker etter troppsendringen",integrationReport(onboardingNew,onboardingMatches,onboardingDate(7)).length===0);
check("rapporten omtaler ikke troppsendring som faktisk overgang",integrationLines([onboardingProgress]).some(l=>l.includes("ikke i seg selv en dokumentert overgang")));
const onboardingInbox=integrateInboxThreads(createInboxState(),{season:1,week:1,phase:"review",recruitment:onboardingCtx(["p1","p3"])});
const onboardingNext=integrateInboxThreads(onboardingInbox,{season:1,week:2,phase:"review",recruitment:onboardingCtx(["p1","p2","p3"]),offPitchState:groupMood});
const onboardingMail=onboardingNext.threads.find(t=>t.type==="squad");
check("eksisterende garderobemelding får troppstilgangskontekst",onboardingMail?.sourceSignals.includes("observed-squad-integration")&&onboardingMail.body.some(s=>s.includes("Spiller p2")));
check("troppstilgang alene lager ingen ekstra garderobemelding",!integrateInboxThreads(onboardingInbox,{season:1,week:2,phase:"review",recruitment:onboardingCtx(["p1","p2","p3"])}).threads.some(t=>t.type==="squad"));
check("lagring bevarer integreringsstatus i innboksen",JSON.stringify(normalizeInboxState(JSON.parse(JSON.stringify(onboardingNext))).playerIntegration)===JSON.stringify(onboardingNext.playerIntegration));

// FM 7.4.4: aggregated simulated signals require enough current squad observations.
const collectiveDate=w=>({season:1,week:w,day:7});
const collectiveSquad=Array.from({length:10},(_,i)=>({id:"collective-"+i,name:"Spiller "+i,naturalPositions:[i===0?"GK":"ST"]}));
const collectiveRows=(squad,minutes,games=3)=>squad.flatMap(p=>Array.from({length:games},(_,i)=>({playerId:p.id,matchId:"collective-"+i,date:collectiveDate(i+1),minutes})));
const collectiveLow=collectiveRows(collectiveSquad,0);
const collectiveHigh=collectiveRows(collectiveSquad,90);
const collectiveA=summarizeCollectiveMotivation(collectiveSquad,collectiveLow,[],[],collectiveDate(4));
const collectiveB=summarizeCollectiveMotivation(collectiveSquad,collectiveHigh,[],[],collectiveDate(4));
check("kollektiv modell krever minst fem observerte spillere",summarizeCollectiveMotivation(collectiveSquad,collectiveRows(collectiveSquad.slice(0,4),0),[],[],collectiveDate(4))===null);
check("kollektiv modell krever minst halvparten av troppen",summarizeCollectiveMotivation([...collectiveSquad,{id:"extra"}],collectiveRows(collectiveSquad.slice(0,5),0),[],[],collectiveDate(4))===null);
check("tre registrerte kamper kreves per spiller",summarizeCollectiveMotivation(collectiveSquad,collectiveRows(collectiveSquad,0,2),[],[],collectiveDate(4))===null);
check("minst halvparten av troppen gir eksplisitt dekningsgrunnlag",summarizeCollectiveMotivation(collectiveSquad,collectiveRows(collectiveSquad.slice(0,5),0),[],[],collectiveDate(4))?.observed===5);
check("mer spilletid kan redusere kollektivt bekymringssignal",collectiveA?.concerned>collectiveB?.concerned);
check("modellen skiller arbeidsmotivasjon fra misnøye",collectiveB?.motivated>=collectiveA?.motivated&&collectiveA?.source==="simulation");
check("ikke-valgte spillere påvirker ikke aggregatet",JSON.stringify(summarizeCollectiveMotivation(collectiveSquad,[...collectiveLow,...collectiveRows([{id:"outside"}],90)],[],[],collectiveDate(4)))===JSON.stringify(collectiveA));
check("duplisert troppsidentitet avvises",summarizeCollectiveMotivation([...collectiveSquad,collectiveSquad[0]],collectiveLow,[],[],collectiveDate(4))===null);
check("annen sesong gir ikke falsk gruppemotivasjon",summarizeCollectiveMotivation(collectiveSquad,collectiveLow,[],[],{season:2,week:1,day:7})===null);
check("rapporten skiller simulerte signaler fra dokumentert konflikt",collectiveReport(collectiveA).some(l=>l.includes("ikke bevis på konflikt")));
check("uten grunnlag opprettes ikke kollektiv rapport",collectiveReport(null).length===0);
let collectiveInbox=createInboxState();
const collectiveRecruitment={key:"collective-season",squad:collectiveSquad,pool:collectiveSquad,minSquad:2};
for(let w=1;w<=3;w++){
 const players=collectiveSquad.map(p=>({playerId:p.id,name:p.name,started:true,available:true}));
 collectiveInbox=integrateInboxThreads(collectiveInbox,{season:1,week:w,phase:"review",recruitment:collectiveRecruitment,matchdayResult:{matchId:"collective-match-"+w,selectionSnapshot:players,appearances:players.map(p=>({playerId:p.playerId,minutes:90}))}});
}
check("kollektiv modell alene utløser ikke ekstra garderobemelding",!collectiveInbox.threads.some(t=>t.type==="squad"));
const collectiveReportInbox=integrateInboxThreads(collectiveInbox,{season:1,week:4,phase:"review",recruitment:collectiveRecruitment,offPitchState:groupMood});
const collectiveMail=collectiveReportInbox.threads.find(t=>t.type==="squad");
check("eksisterende garderobemelding får kollektivt signal",collectiveMail?.sourceSignals.includes("simulated-collective-motivation"));
check("eksisterende svarvalg og spilleffekter er uendret",JSON.stringify(collectiveMail?.choices)===JSON.stringify(squadThreads.find(t=>t.type==="squad")?.choices));
check("kollektiv rapport overlever lagring",JSON.stringify(normalizeInboxState(JSON.parse(JSON.stringify(collectiveReportInbox))).threads.find(t=>t.id===collectiveMail?.id)?.body)===JSON.stringify(collectiveMail?.body));
check("manglende aktuell tropp gir ikke kollektiv rapport",!integrateInboxThreads(collectiveInbox,{season:1,week:4,phase:"review",offPitchState:groupMood}).threads.find(t=>t.type==="squad")?.sourceSignals.includes("simulated-collective-motivation"));
check("ugyldig spillerpool kan ikke gjenbruke gammelt troppsgrunnlag",!integrateInboxThreads(collectiveInbox,{season:1,week:4,phase:"review",recruitment:{...collectiveRecruitment,pool:[]},offPitchState:groupMood}).threads.find(t=>t.type==="squad")?.sourceSignals.includes("simulated-collective-motivation"));

// FM 7.5: explicit individual role development goals, followed by real applied training.
const developmentDate=w=>({season:1,week:w,day:7});
const developmentMatch=(w,roleId)=>({matchId:"development-"+w,selectionSnapshot:[{playerId:"dev-p1",name:"Spiller A",started:true,available:true,roleId,roleName:roleId==="new"?"Ny rolle":"Tidligere rolle"},{playerId:"dev-p2",name:"Spiller B",started:true,available:true,roleId:"keeper",roleName:"Keeper"}],appearances:[{playerId:"dev-p1",minutes:90},{playerId:"dev-p2",minutes:90}]});
let developmentInbox=createInboxState();
for(let w=1;w<=4;w++)developmentInbox=integrateInboxThreads(developmentInbox,{season:1,week:w,phase:"review",mailEconomy:true,matchdayResult:developmentMatch(w,w===4?"new":"old")});
const developmentMail=developmentInbox.threads.find(t=>t.playerId==="dev-p1"&&t.eventKind==="role_changed");
check("reell rolleendring gir eksplisitt utviklingsmål",developmentMail?.developmentTarget?.roleId==="new"&&developmentMail?.choices.some(c=>c.id==="plan_role_training"));
check("utviklingsmål krever beslutningsdato",applyInboxChoice(developmentInbox,developmentMail?.id,"plan_role_training",{}).choice===null);
check("utviklingsmål kan ikke tilbakedateres",applyInboxChoice(developmentInbox,developmentMail?.id,"plan_role_training",{decisionDate:developmentDate(3)}).choice===null);
const developmentAnswer=applyInboxChoice(developmentInbox,developmentMail?.id,"plan_role_training",{decisionDate:developmentDate(4)});
check("valg registrerer mål uten automatisk treningseffekt",developmentAnswer.choice?.id==="plan_role_training"&&developmentAnswer.offPitchEvent===null);
check("utviklingsmålet får simulert svar",getPlayerDialogue(developmentAnswer.inboxState.threads.find(t=>t.id===developmentMail?.id))?.response.includes("treningsmål"));
const developmentEvent={kind:"training_completed",scope:"development-career",season:"1",week:5,day:7,milestones:[{type:"role",playerId:"dev-p1",playerName:"Spiller A",targetId:"new",targetName:"Ny rolle",before:21,after:27}]};
const developmentSource=developmentAnswer.inboxState;
check("liten dokumentert treningsfremgang under milepæl teller",completedDevelopmentPlans(developmentSource.threads,developmentEvent).length===1);
check("ubesvart utviklingsmål gir ingen oppfølging",completedDevelopmentPlans(developmentInbox.threads,developmentEvent).length===0);
check("annen rolle gir ingen oppfølging",completedDevelopmentPlans(developmentSource.threads,{...developmentEvent,milestones:[{...developmentEvent.milestones[0],targetId:"old"}]}).length===0);
check("annen spiller gir ingen oppfølging",completedDevelopmentPlans(developmentSource.threads,{...developmentEvent,milestones:[{...developmentEvent.milestones[0],playerId:"dev-p2"}]}).length===0);
check("ingen fremgang gir ingen oppfylt oppfølging",completedDevelopmentPlans(developmentSource.threads,{...developmentEvent,milestones:[{...developmentEvent.milestones[0],after:21}]}).length===0);
check("samme dato gir ikke sikker tidsrekkefølge",completedDevelopmentPlans(developmentSource.threads,{...developmentEvent,week:4}).length===0);
check("annen sesong gir ingen oppfølging",completedDevelopmentPlans(developmentSource.threads,{...developmentEvent,season:"2"}).length===0);
const developmentDone=recordStaffTrainingMail(developmentSource,developmentEvent);
const developmentFollow=developmentDone.threads.find(t=>t.eventKind==="development-followup");
check("trenerteamet sender én oppfølgingsmelding med faktisk fremgang",developmentFollow?.body.some(s=>s.includes("21 → 27"))&&developmentFollow?.sourceSignals.includes("development-plan:"+developmentMail.id));
check("oppfølging er datert og knyttet til riktig spiller",developmentFollow?.deliveredSeason===1&&developmentFollow?.deliveredWeek===5&&developmentFollow?.playerId==="dev-p1");
check("gjentatt treningsoppgjør gir ingen ny oppfølging",JSON.stringify(recordStaffTrainingMail(developmentDone,developmentEvent))===JSON.stringify(developmentDone));
check("oppfølgingsmelding og mål overlever lagring",JSON.stringify(normalizeInboxState(JSON.parse(JSON.stringify(developmentDone))).threads)===JSON.stringify(developmentDone.threads));
const developmentOlder={...developmentSource.threads.find(t=>t.id===developmentMail.id),id:developmentMail.id+":older",deliveredWeek:2,resolvedAt:developmentDate(3)};
check("eldre mål overtar ikke etter at nyeste er fulgt opp",completedDevelopmentPlans([...developmentDone.threads,developmentOlder],developmentEvent).length===0);
const developmentDuplicate={...developmentSource.threads.find(t=>t.id===developmentMail.id),id:developmentMail.id+":same-date"};
check("tvetydige samtidige mål gir ingen oppdiktet oppfølging",completedDevelopmentPlans([...developmentSource.threads,developmentDuplicate],developmentEvent).length===0);

// FM 7.8: prior-season decisions are retained as evidence, not live trust.
const careerDate={season:2,week:1,day:7};
const careerA=playerCareerMemory(returnAnswer.inboxState.threads,[],"p1",careerDate);
check("to tidligere managersvar beholdes i karrierehistorikken",careerA?.decisions===2&&careerA.seasons.join(",")==="1");
check("historikken skiller ulike spilleridentiteter",playerCareerMemory(returnAnswer.inboxState.threads,[],"p2",careerDate)===null);
check("inneværende sesong er ikke tidligere karriere",playerCareerMemory(returnAnswer.inboxState.threads,[],"p1",{...careerDate,season:1})===null);
check("oppfylt spilletidsløfte beholdes",playerCareerMemory(promiseKept.threads,promiseKept.playerPromises,"p1",careerDate)?.fulfilled===1);
check("brutt løfte beholdes separat",playerCareerMemory(promiseBroken.threads,promiseBroken.playerPromises,"p1",careerDate)?.broken===1);
check("utløpt løfte regnes ikke som løftebrudd",playerCareerMemory(promiseExpired.threads,promiseExpired.playerPromises,"p1",careerDate)?.expired===1&&playerCareerMemory(promiseExpired.threads,promiseExpired.playerPromises,"p1",careerDate)?.broken===0);
check("utviklingsarbeid knyttes til konkret tidligere mål",playerCareerMemory(developmentDone.threads,[],"dev-p1",careerDate)?.developmentCompleted===1);
check("ubesvart utviklingsmål gir ingen gjennomført utvikling",playerCareerMemory(developmentInbox.threads,[],"dev-p1",careerDate)===null);
check("duplisert beslutningsidentitet gir ikke ekstra historikk",playerCareerMemory([...returnAnswer.inboxState.threads,returnAnswer.inboxState.threads.find(t=>t.id===datedWarning.id)],[],"p1",careerDate)?.decisions===1);
check("ugyldig dato gir ingen karrierepåstand",playerCareerMemory(returnAnswer.inboxState.threads,[],"p1",{season:2})===null);
check("historisk rapport påstår ikke nåværende tillit",careerMemoryLines(careerA).some(s=>s.includes("ikke spillerens nåværende form eller tillit")));
check("gammel ubesvart spillerplan identifiseres",obsoletePlayerChoices(datedBench.threads,careerDate).includes(datedWarning.id));
check("besvart plan arkiveres ikke på grunn av sesongskifte",!obsoletePlayerChoices(reloadedPlan.threads,careerDate).includes(datedWarning.id));
check("ubesvart plan fra samme sesong bevares",obsoletePlayerChoices(datedBench.threads,{...careerDate,season:1}).length===0);
const careerArchived=integrateInboxThreads(datedBench,{season:2,week:1,phase:"review",mailEconomy:true});
check("ligamodus arkiverer utløpt spillerplan",careerArchived.threads.find(t=>t.id===datedWarning.id)?.status==="archived");
check("utløpt plan kan ikke besvares før neste innboksoppdatering",applyInboxChoice(datedBench,datedWarning.id,"review_minutes",{decisionDate:careerDate}).choice===null);
check("arkivering bevarer opprinnelig tekst",JSON.stringify(careerArchived.threads.find(t=>t.id===datedWarning.id)?.body)===JSON.stringify(datedWarning.body));
let careerNew=integrateInboxThreads(developmentDone,{season:2,week:1,phase:"review",mailEconomy:true});
for(let w=1;w<=3;w++)careerNew=integrateInboxThreads(careerNew,{season:2,week:w,phase:"review",mailEconomy:true,matchdayResult:developmentMatch(w+20,w===3?"old":"new")});
const careerMail=careerNew.threads.find(t=>t.deliveredSeason===2&&t.playerId==="dev-p1"&&t.eventKind==="role_changed");
check("ny spillersamtale henter tidligere dokumentert utvikling",careerMail?.sourceSignals.includes("player-career-memory")&&careerMail?.body.some(s=>s.includes("Tidligere utviklingsmål")));
check("karrierehukommelse endrer ikke tidligere levert melding",JSON.stringify(careerNew.threads.find(t=>t.id===developmentMail.id)?.body)===JSON.stringify(developmentDone.threads.find(t=>t.id===developmentMail.id)?.body));
check("historisk kontekst overlever lagring",JSON.stringify(normalizeInboxState(JSON.parse(JSON.stringify(careerNew))).threads.find(t=>t.id===careerMail?.id)?.body)===JSON.stringify(careerMail?.body));
check("tidligere karriere gir ikke automatisk ny tillitsbonus",getPlayerTrust(careerNew.threads,"dev-p1",{season:2,week:4,day:7}).score===50);

// FM 7.9: the current selection streak must not cross a known league season boundary.
let seasonBoundary=createInboxState();
for(let w=1;w<=6;w++)seasonBoundary=integrateInboxThreads(seasonBoundary,{...rolePlanContext("boundary-"+w,{},90,w),mailEconomy:true});
const boundaryNext=integrateInboxThreads(seasonBoundary,{season:2,week:1,phase:"review",mailEconomy:true});
check("bekreftet ny sesong nullstiller startrekken",boundaryNext.selectionObservationSeason===2&&boundaryNext.selectionMailObservations.length===0);
let boundaryBench=boundaryNext;
for(let w=1;w<=6;w++)boundaryBench=integrateInboxThreads(boundaryBench,{...rolePlanContext("boundary-bench-"+w,{started:false},0,w),season:2,mailEconomy:true});
check("forrige sesongs startrekke utløser ikke ny spilletidsklage",!selectEvents(boundaryBench).some(t=>t.deliveredSeason===2&&t.eventKind==="unused_regular"));
check("sesonggrense beholdes ved lagring",normalizeInboxState(JSON.parse(JSON.stringify(boundaryBench))).selectionObservationSeason===2);
const boundaryReplay=integrateInboxThreads(boundaryBench,{...rolePlanContext("boundary-replay",{},90,7),mailEconomy:true});
check("eldre sesong omskriver ikke nåværende startrekke",JSON.stringify(boundaryReplay.selectionMailObservations)===JSON.stringify(boundaryBench.selectionMailObservations)&&boundaryReplay.selectionObservationSeason===2);

// === 14. Styrets faktiske sesongoppfølging ================================
const boardContext = (played, position, results, extra = {}) => ({
  week: played, phase: "review", boardSeason: { key: "test:season:1", status: "active",
    row: { played, position, points: played }, target: { targetPosition: 3 },
    clubCount: 16, totalMatches: 30, results, ...extra }
});
const boardEvents = inbox => inbox.threads.filter(t => t.id.startsWith("inbox:board:season:"));
const losses = n => Array(n).fill("loss");
const earlyBoard = integrateInboxThreads(createInboxState(), boardContext(7, 10, losses(7)));
check("tidlig tabellplassering utløser ikke styremail", boardEvents(earlyBoard).length === 0);
const concern = integrateInboxThreads(earlyBoard, boardContext(8, 10, losses(8)));
check("vedvarende resultatkrise bak mål gir styrehenvendelse", boardEvents(concern).length === 1 && boardEvents(concern)[0].eventKind === "sustained-setback");
check("styremail har ingen oppdiktet formell advarsel", boardEvents(concern)[0].choices.length === 0);
const stillConcern = integrateInboxThreads(concern, boardContext(9, 10, losses(9)));
check("samme krise gir ikke mail hver serierunde", boardEvents(stillConcern).length === 1);
const earlyRecovery = integrateInboxThreads(concern, boardContext(13, 3, [...losses(8), ...Array(5).fill("win")]));
check("åtte kampers sperre undertrykker ny styremail", boardEvents(earlyRecovery).length === 1);
const restored = integrateInboxThreads(normalizeInboxState(JSON.parse(JSON.stringify(concern))), boardContext(16, 3, [...losses(10), "win","draw","win","draw","win","draw"]));
check("reell bedring etter tidligere krise gir oppfølging", boardEvents(restored).at(-1).eventKind === "back-on-target");
const strong = integrateInboxThreads(createInboxState(), boardContext(8, 2, Array(8).fill("win")));
check("sterk resultatrekke innenfor mål gir positiv mail", boardEvents(strong)[0].eventKind === "strong-run");
const gapBoard = integrateInboxThreads(createInboxState(), boardContext(15, 10, Array(15).fill("draw")));
check("betydelig avvik halvveis gir statusbrev", boardEvents(gapBoard)[0].eventKind === "midseason-gap");
check("mangelfull resultathistorikk gir ingen styremail", boardEvents(integrateInboxThreads(createInboxState(), boardContext(15, 10, losses(5)))).length === 0);
for (const [kind, verdict, warning, sacked] of [
  ["triumph","triumph",false,false], ["exceeded","exceeded",false,false], ["met","met",false,false],
  ["below","below",false,false], ["warning","failed",true,false], ["dismissed","failed",false,true]
]) {
  const final = boardContext(30, 7, losses(30), { status: "completed", review: { verdict, warning, sacked, position: 7, points: 31, target: { targetPosition: 3 } } });
  const result = integrateInboxThreads(concern, final);
  check("sesongdom gir korrekt styrebrev: " + kind, boardEvents(result).at(-1).eventKind === "final-" + kind);
  check("sesongdom dupliseres ikke: " + kind, boardEvents(integrateInboxThreads(result, final)).length === boardEvents(result).length);
}

// === 15. Presse og supporterkommunikasjon =================================
const publicEvents = inbox => inbox.threads.filter(t => t.id.startsWith("inbox:public:"));
const publicContext = (played, results, gf, ga, options = {}) => ({
  ...boardContext(played, 3, results),
  matchdayResult: { matchId: "public-" + played, leagueRound: played, leagueSeasonKey: "test:season:1",
    opponentName: "Test FK", goalsFor: gf, goalsAgainst: ga, ...options }
});
const normalPublic = integrateInboxThreads(createInboxState(), publicContext(1, ["win"], 2, 1));
check("ordinær seier gir ingen pressemail", publicEvents(normalPublic).length === 0);
const bigWin = integrateInboxThreads(normalPublic, publicContext(2, ["win","win"], 5, 0));
check("klar storseier gir nøktern supporterkommunikasjon", publicEvents(bigWin).length === 1 && publicEvents(bigWin)[0].eventKind === "big-win");
const bigLoss = integrateInboxThreads(createInboxState(), publicContext(2, ["win","loss"], 0, 4));
check("stort tap gir presseråd uten krav om svar", publicEvents(bigLoss)[0]?.eventKind === "big-loss" && publicEvents(bigLoss)[0].choices.length === 0);
check("gammel kamp fra annen sesong gir ingen resultatmail", publicEvents(integrateInboxThreads(createInboxState(), publicContext(2, ["win","win"], 5, 0, { leagueSeasonKey: "old" }))).length === 0);
check("kamp fra annen runde gir ingen resultatmail", publicEvents(integrateInboxThreads(createInboxState(), publicContext(2, ["win","win"], 5, 0, { leagueRound: 1 }))).length === 0);
const sixWins = integrateInboxThreads(createInboxState(), publicContext(6, Array(6).fill("win"), 2, 0));
check("seks seire på rad gir eget presseråd", publicEvents(sixWins)[0]?.eventKind === "six-wins");
const unbeaten = integrateInboxThreads(createInboxState(), publicContext(8, ["draw","win","draw","win","draw","win","draw","win"], 1, 0));
check("åtte ubeseirede gir egen mail", publicEvents(unbeaten)[0]?.eventKind === "eight-unbeaten");
const winless = ["loss","draw","loss","draw","loss","draw"];
const dry = integrateInboxThreads(createInboxState(), publicContext(6, winless, 0, 0));
check("lang periode uten seier gir rolig kommunikasjonsråd", publicEvents(dry)[0]?.eventKind === "winless-run");
const turn = integrateInboxThreads(createInboxState(), publicContext(7, [...winless,"win"], 1, 0));
check("første seier etter lang motbakke gir oppfølging", publicEvents(turn)[0]?.eventKind === "winless-ended");
const restoredPublic = normalizeInboxState(JSON.parse(JSON.stringify(bigWin)));
check("gjenåpning av kamp gir ikke ny pressemail", publicEvents(integrateInboxThreads(restoredPublic, publicContext(2, ["win","win"], 5, 0))).length === 1);
check("seks kampers sperre hindrer parallelle resultatbrev", publicEvents(integrateInboxThreads(bigWin, publicContext(6, Array(6).fill("win"), 2, 0))).length === 1);
const boardAndPublic = publicContext(8, Array(8).fill("win"), 5, 0);
const boardFirst = integrateInboxThreads(createInboxState(), boardAndPublic);
check("styremail prioriteres og blokkerer ekstra pressemail også etter reload", boardEvents(boardFirst).length === 1 && publicEvents(integrateInboxThreads(boardFirst, boardAndPublic)).length === 0);
check("høyt mediepress bruker eksisterende responsmotor fremfor ekstra mail", publicEvents(integrateInboxThreads(createInboxState(), { ...publicContext(2, ["win","win"], 5, 0), offPitchState: { team: { mediaPressure: 70 } } })).length === 0);

// === 16. Speiding og valgte troppsendringer =================================
const recruitPlayer = (id, positions = ["CM"]) => ({ id, name: "Spiller " + id, naturalPositions: positions });
const recruitRoster = [recruitPlayer("gk1", ["GK"]), recruitPlayer("gk2", ["GK"]), ...Array.from({length:13}, (_,i) => recruitPlayer("p" + i))];
const reserve = recruitPlayer("reserve");
const recruitContext = (week, pool, squad, key = "test-recruitment") => ({
  week, phase: "analysis", recruitment: { key, pool, squad, minSquad: 15 }
});
const recruitEvents = inbox => inbox.threads.filter(t => t.id.startsWith("inbox:recruitment:"));
const initialRecruit = integrateInboxThreads(createInboxState(), recruitContext(1, recruitRoster, recruitRoster));
check("eksisterende spillerpool gir ingen retroaktive mailer", recruitEvents(initialRecruit).length === 0);
const expanded = integrateInboxThreads(initialRecruit, recruitContext(2, [...recruitRoster, reserve], recruitRoster));
check("faktisk nytt tilgjengelig navn gir speidermail", recruitEvents(expanded).length === 1 && recruitEvents(expanded)[0].eventKind === "pool-expanded" && recruitEvents(expanded)[0].body.join(" ").includes(reserve.name));
const reloadRecruit = normalizeInboxState(JSON.parse(JSON.stringify(expanded)));
check("samme spillerpool etter reload gir ingen ny mail", recruitEvents(integrateInboxThreads(reloadRecruit, recruitContext(2,[...recruitRoster,reserve],recruitRoster))).length === 1);
const ordinarySwap = recruitRoster.map(p => p.id === "p0" ? reserve : p);
check("ordinært troppsbytte gir ingen ekstra mail", recruitEvents(integrateInboxThreads(expanded,recruitContext(2,[...recruitRoster,reserve],ordinarySwap))).length === 1);
const extra = recruitPlayer("extra");
const rapid = integrateInboxThreads(expanded,recruitContext(3,[...recruitRoster,reserve,extra],recruitRoster));
check("nye poolfunn innen to uker begrenses", recruitEvents(rapid).length === 1);
const noCover = recruitRoster.filter(p => p.id !== "gk2");
const lost = integrateInboxThreads(initialRecruit,recruitContext(2,recruitRoster,noCover));
check("reell reduksjon i keeperdekning gir råd", recruitEvents(lost).some(t => t.eventKind === "keeper-cover-lost"));
check("tropp under registrert minimum gir administrativ status", recruitEvents(lost).some(t => t.eventKind === "squad-below-minimum"));
check("uendret tropp gir ikke gjentatte varsler", recruitEvents(integrateInboxThreads(lost,recruitContext(3,recruitRoster,noCover))).length === recruitEvents(lost).length);
const keeper = recruitPlayer("gk3",["GK"]);
const keeperOption = integrateInboxThreads(lost,recruitContext(3,[...recruitRoster,keeper],noCover));
check("ny naturlig keeper kobles til faktisk troppsbehov", recruitEvents(keeperOption).some(t => t.eventKind === "pool-keeper-option"));
const restoredRecruit = integrateInboxThreads(lost,recruitContext(4,recruitRoster,recruitRoster));
check("gjenopprettet keeperdekning og troppskrav følges opp", recruitEvents(restoredRecruit).some(t => t.eventKind === "keeper-cover-restored") && recruitEvents(restoredRecruit).some(t => t.eventKind === "squad-minimum-restored"));
check("ny klubb/sesong etablerer baseline uten å sende gamle funn", recruitEvents(integrateInboxThreads(expanded,recruitContext(1,recruitRoster,recruitRoster,"new-scope"))).length === 1);
check("ukjent spiller utenfor pool gir ikke feilaktig troppsrapport", recruitEvents(integrateInboxThreads(initialRecruit,recruitContext(2,recruitRoster,[...recruitRoster,reserve]))).length === 0);
const returnPool = integrateInboxThreads(integrateInboxThreads(expanded,recruitContext(4,recruitRoster,recruitRoster)),recruitContext(6,[...recruitRoster,reserve],recruitRoster));
check("tidligere kjent kandidat gir ingen ny oppdagelsesmail", recruitEvents(returnPool).length === 1);
check("speiding og administrasjon endrer ikke spillets tropp", JSON.stringify(recruitRoster) === JSON.stringify(recruitContext(1,recruitRoster,recruitRoster).recruitment.squad) && recruitEvents(lost).every(t => t.choices.length === 0));

const editUndo = integrateInboxThreads(lost,recruitContext(2,recruitRoster,recruitRoster));
check("umiddelbar omgjøring av troppsvalg gir ikke ekstra returmailer", recruitEvents(editUndo).length === recruitEvents(lost).length);
const editAgain = integrateInboxThreads(editUndo,recruitContext(2,recruitRoster,noCover));
check("gjentatte troppsendringer samme uke gir ikke nye varsler", recruitEvents(editAgain).length === recruitEvents(lost).length);

// === 17. Faktisk stabsansettelse og treningsmilepæler =======================
const staffEvent = { kind:"staff_hired", scope:"career-test", week: 4, day:3, staffId:"coach-1", staffName:"Testtrener", roleLabel:"Assistenttrener" };
const staffMail = recordStaffTrainingMail(createInboxState(),staffEvent);
check("faktisk ansettelse gir administrativ bekreftelse", staffMail.threads.length === 1 && staffMail.threads[0].eventKind === "staff-hired" && staffMail.threads[0].body.join(" ").includes("Testtrener"));
check("samme ansettelse etter reload dupliseres ikke", recordStaffTrainingMail(normalizeInboxState(JSON.parse(JSON.stringify(staffMail))),staffEvent).threads.length === 1);
check("ufullstendig ansettelse gir ingen melding", recordStaffTrainingMail(createInboxState(),{...staffEvent,staffId:null}).threads.length === 0);
const roleMilestone = { type:"role",playerId:"p1",playerName:"Testspiller",targetId:"role1",targetName:"Indreløper",before:52,after:57 };
const weakMilestone = { type:"weakness",playerId:"p2",playerName:"Testspiller 2",targetId:"attr1",targetName:"Posisjonering",before:47,after:51 };
const trainingEvent = { kind:"training_completed",scope:"career-test",week:5,day:7,milestones:[roleMilestone] };
check("planlagt trening utløser ikke resultatmail", recordStaffTrainingMail(staffMail,{...trainingEvent,kind:"training_planned"}).threads.length === 1);
check("små treningsfremskritt gir ikke mail", recordStaffTrainingMail(staffMail,{...trainingEvent,milestones:[{...roleMilestone,before:40,after:44}]}).threads.length === 1);
const establishedRoleMail = recordStaffTrainingMail(staffMail,trainingEvent);
check("rolletrening passerer etablert terskel", establishedRoleMail.threads.at(-1).eventKind === "role_established");
check("ny rendering eller replay av fullført trening gir ingen ny mail", recordStaffTrainingMail(establishedRoleMail,trainingEvent).threads.length === 2);
const masterMail = recordStaffTrainingMail(establishedRoleMail,{...trainingEvent,week:9,milestones:[{...roleMilestone,before:77,after:81}]});
check("øvre rolleterskel gir særskilt mail", masterMail.threads.at(-1).eventKind === "role_mastered");
const improvedMail = recordStaffTrainingMail(staffMail,{...trainingEvent,milestones:[weakMilestone]});
check("svakhetsarbeid passerer faktisk fremgangsterskel", improvedMail.threads.at(-1).eventKind === "weakness_improved");
const resolvedMail = recordStaffTrainingMail(improvedMail,{...trainingEvent,week:12,milestones:[{...weakMilestone,before:78,after:82}]});
check("øvre svakhetsmilepæl gir egen melding", resolvedMail.threads.at(-1).eventKind === "weakness_resolved");
const digest = recordStaffTrainingMail(staffMail,{...trainingEvent,milestones:[roleMilestone,weakMilestone]});
check("flere milepæler samme uke samles i én mail", digest.threads.length === 2 && digest.threads.at(-1).eventKind === "training-milestones" && digest.threads.at(-1).body.join(" ").includes("Posisjonering"));
check("tidligere milepæl sendes ikke på nytt etter tilbakegang", recordStaffTrainingMail(digest,{...trainingEvent,week:14}).threads.length === 2);
check("treningsmail lagrer riktig leveringstid og krever ikke svar", digest.threads.at(-1).deliveredWeek === 5 && digest.threads.at(-1).deliveredDay === 7 && digest.threads.at(-1).choices.length === 0);

// === 18. Taktiske rapporter fra fullførte kamper ============================
const tacticalEvents = inbox => inbox.threads.filter(t => t.id.startsWith("inbox:tactical:"));
const tacticalContext = (round, evidence, overrides = {}) => ({
  week: round, phase:"review",
  boardSeason:{key:"tactical-season",status:"active",row:{played:round,position:3,points:round},target:{targetPosition:3},clubCount:16,totalMatches:30,results:Array(round).fill("draw")},
  matchdayResult:{matchId:"tactical-match-"+round, leagueSeasonKey:"tactical-season",leagueRound:round,week:round,opponentName:"Test FK",goalsFor:1,goalsAgainst:1,tacticalEvidence:evidence,...overrides}
});
const tacticalBase = {formationId:"433",weakMetric:"buildUpScore",weakMetricValue:43};
let tac = integrateInboxThreads(createInboxState(),tacticalContext(1,tacticalBase));
tac = integrateInboxThreads(tac,tacticalContext(2,tacticalBase));
check("to svake profilvurderinger gir ikke ekstra mail",tacticalEvents(tac).length===0);
const repeated = integrateInboxThreads(tac,tacticalContext(3,tacticalBase));
check("tre sammenhengende profilvurderinger gir nøkternt råd",tacticalEvents(repeated)[0]?.eventKind==="recurring-buildUpScore" && tacticalEvents(repeated)[0].body.join(" ").includes("modellvurdering"));
check("ny formasjon bryter observasjonsrekken",tacticalEvents(integrateInboxThreads(tac,tacticalContext(3,{...tacticalBase,formationId:"442"}))).length===0);
check("manglende kamp bryter observasjonsrekken",tacticalEvents(integrateInboxThreads(tac,tacticalContext(4,tacticalBase))).length===0);
const goodProfile = { ...tacticalBase, weakMetricValue:75 };
let strongProfile = createInboxState();
for (let i=1;i<=4;i++) strongProfile = integrateInboxThreads(strongProfile,tacticalContext(i,goodProfile));
check("laveste verdi i en sterk profil er ikke en faktisk svakhet",tacticalEvents(strongProfile).length===0);
const betterPlan = {fromPlanName:"Plan A",toPlanName:"Plan B",improvement:0.4,tone:"positive"};
const worsePlan = {...betterPlan,improvement:-0.4,tone:"negative"};
const planMail = integrateInboxThreads(createInboxState(),tacticalContext(1,{planChanges:[betterPlan]}));
check("betydelig faktisk planendring gir råd med plannavn",tacticalEvents(planMail)[0]?.eventKind==="plan-improved" && tacticalEvents(planMail)[0].body.join(" ").includes("Plan B"));
check("negativ planendring gir egen variant",tacticalEvents(integrateInboxThreads(createInboxState(),tacticalContext(1,{planChanges:[worsePlan]})))[0]?.eventKind==="plan-weakened");
check("små planendringer gir ingen mail",tacticalEvents(integrateInboxThreads(createInboxState(),tacticalContext(1,{planChanges:[{...betterPlan,improvement:0.1}]}))).length===0);
check("tap med klart bedre registrerte skudd gir særskilt råd",tacticalEvents(integrateInboxThreads(createInboxState(),tacticalContext(1,{shotXg:{for:2.6,against:0.8}},{goalsFor:0,goalsAgainst:1})))[0]?.eventKind==="shot-quality-loss");
check("seier med svakere registrerte skudd gir særskilt råd",tacticalEvents(integrateInboxThreads(createInboxState(),tacticalContext(1,{shotXg:{for:0.5,against:2.2}},{goalsFor:1,goalsAgainst:0})))[0]?.eventKind==="shot-quality-win");
check("beregnet sjansebudsjett er ikke skudd-xG",tacticalEvents(integrateInboxThreads(createInboxState(),tacticalContext(1,{expectedGoals:{for:3,against:0.1}},{goalsFor:0,goalsAgainst:1}))).length===0);
const tacDecisions = tone => ["A","B","C"].map(optionLabel=>({optionLabel,tone}));
check("tre positive registrerte grep gir råd",tacticalEvents(integrateInboxThreads(createInboxState(),tacticalContext(1,{decisions:tacDecisions("positive")})))[0]?.eventKind==="decisions-positive");
check("tre negative registrerte grep gir råd",tacticalEvents(integrateInboxThreads(createInboxState(),tacticalContext(1,{decisions:tacDecisions("negative")})))[0]?.eventKind==="decisions-negative");
const helped={trainingHelped:true,trainingName:"Pressøvelse"};
check("trening med registrert kampstøtte gir mail",tacticalEvents(integrateInboxThreads(createInboxState(),tacticalContext(1,helped)))[0]?.eventKind==="training-transfer");
check("valgt trening uten registrert kampstøtte gir ingen mail",tacticalEvents(integrateInboxThreads(createInboxState(),tacticalContext(1,{...helped,trainingHelped:false}))).length===0);
check("gammel kamp eller kamp i annen sesong gir ingen mail",tacticalEvents(integrateInboxThreads(createInboxState(),tacticalContext(1,helped,{leagueSeasonKey:"old"}))).length===0 && tacticalEvents(integrateInboxThreads(createInboxState(),tacticalContext(1,helped,{week:0}))).length===0);
check("fem kampers sperre på taktiske ekstramailer",tacticalEvents(integrateInboxThreads(planMail,tacticalContext(5,helped))).length===1);
check("ny variant etter sperren kan sendes",tacticalEvents(integrateInboxThreads(planMail,tacticalContext(6,helped))).length===2);
check("samme kamp etter reload gir ikke ny analyse",tacticalEvents(integrateInboxThreads(normalizeInboxState(JSON.parse(JSON.stringify(planMail))),tacticalContext(1,{planChanges:[betterPlan]}))).length===1);
check("samme variant gjentas ikke samme sesong",tacticalEvents(integrateInboxThreads(planMail,tacticalContext(7,{planChanges:[betterPlan]}))).length===1);

// === 19. Meldingsøkonomi: 30 uker, seks faser per uke =======================
function simulateDeliveryEconomy(mode, policy, respond = false) {
  let inbox = createInboxState();
  const results = [], weekly = [];
  for (let week = 1; week <= 30; week++) {
    const before = inbox.threads.length;
    for (const phase of ["analysis","inbox","training","match_prep","matchday","review"]) {
      const crisis = mode === "crisis", swing = mode === "volatile";
      const high = crisis || swing && (phase === "training" || phase === "review");
      const critical = crisis && (phase === "training" || phase === "review");
      const team = high ? {fatigue:critical?78:63,wear:critical?75:58,injuryRisk:critical?68:50,boardPressure:critical?73:59,mediaPressure:critical?70:55,morale:critical?30:39} : {};
      const squad = high ? {tacticalClarity:critical?30:43,roleFrustration:critical?65:56} : {};
      if (phase === "matchday") results.push(crisis?"loss":mode==="strong"?"win":week%3===0?"draw":week%3===1?"win":"loss");
      const outcome = results.at(-1), played = results.length;
      const match = played ? {matchId:"m"+played,week:played,leagueRound:played,leagueSeasonKey:mode,opponentName:"Test FK",outcome,goalsFor:outcome==="win"?2:outcome==="draw"?1:0,goalsAgainst:outcome==="loss"?2:1} : null;
      inbox = integrateInboxThreads(inbox,{mailEconomy:policy,week,phase,matchdayResult:match,offPitchState:{team,squad},staffIdentity:{staffVoices:{assistant:true,physio:true}},formation:{name:"4-3-3"},trainingPrograms:high?[{id:"recovery_prevention",title:"Restitusjon",sourceSignals:["offPitch"]}]:[],boardSeason:{key:mode,status:"active",row:{played,position:crisis?14:mode==="strong"?1:6,points:played},target:{targetPosition:6},clubCount:16,totalMatches:30,results:[...results]}});
      if (respond) for (const t of inbox.threads.filter(t=>t.choices.length&&(t.status==="unread"||t.status==="read"))) inbox=applyInboxChoice(inbox,t.id,t.choices[0].id,{}).inboxState;
      if (phase === "review") inbox=normalizeInboxState(JSON.parse(JSON.stringify(inbox)));
    }
    weekly.push(inbox.threads.length-before);
  }
  return {total:inbox.threads.length,decisions:inbox.threads.filter(t=>t.choices.length).length,peak:Math.max(...weekly)};
}
const deliveryModes=["quiet","strong","volatile","crisis"];
const deliveryResults=deliveryModes.map(mode=>({mode,before:simulateDeliveryEconomy(mode,false),after:simulateDeliveryEconomy(mode,true),answered:simulateDeliveryEconomy(mode,true,true)}));
for (const row of deliveryResults) {
  console.log("Meldingsøkonomi",row.mode,JSON.stringify(row));
  check("sparsommelig ligapolicy reduserer meldingene: "+row.mode,row.after.total<row.before.total);
}
check("rolig sesong har ingen generiske reaksjonsmailer",deliveryResults[0].after.total===0);
check("sterk sesong har bare sjeldne milepælsbrev",deliveryResults[1].after.total<=4);
check("svingende tilstand gir ikke en ny kø hver fase",deliveryResults[2].after.total<=10);
check("besvarte svingende tilstander respekterer sperrene",deliveryResults[2].answered.total<=50);
check("vedvarende krise bevarer viktige beslutninger uten gjentakelse",deliveryResults[3].after.total<=15&&deliveryResults[3].after.decisions>=5);
const economyWatch={mailEconomy:true,week:3,phase:"training",offPitchState:{team:{fatigue:55}}};
const economyCritical={...economyWatch,offPitchState:{team:{fatigue:80}}};
const watchMail=integrateInboxThreads(createInboxState(),economyWatch);
const escalated=integrateInboxThreads(watchMail,economyCritical);
check("kritisk medisinsk eskalering leveres samme uke",escalated.threads.some(t=>t.priority==="urgent"));
check("foreldet lavere beslutning bevares, men arkiveres",escalated.threads.some(t=>t.id===watchMail.threads[0].id&&t.status==="archived"));
check("arkivert beslutning kan ikke gi nye spilleffekter",applyInboxChoice(escalated,watchMail.threads[0].id,watchMail.threads[0].choices[0].id,{}).offPitchEvent===null);
check("samme kritiske tilstand gir ikke flere varsler",integrateInboxThreads(escalated,economyCritical).threads.length===escalated.threads.length);

// Follow-up uses the recorded decision date, never the delivery date as a proxy.
const watchDated=integrateInboxThreads(createInboxState(),{...economyWatch,season:1});
const originalWatch=watchDated.threads.find(t=>t.type==="medical");
const answeredWatch=applyInboxChoice(watchDated,originalWatch.id,"ease_load",{decisionDate:{season:1,week:3,day:3}});
const answerRestored=normalizeInboxState(JSON.parse(JSON.stringify(answeredWatch.inboxState)));
const criticalLater={...economyCritical,season:1,phase:"match_prep"};
const medicalFollow=integrateInboxThreads(answerRestored,criticalLater);
const follow=medicalFollow.threads.find(t=>t.priority==="urgent"&&t.type==="medical");
check("svar har faktisk datert beslutning",JSON.stringify(answerRestored.threads.find(t=>t.id===originalWatch.id).resolvedAt)===JSON.stringify({season:1,week:3,day:3}));
check("ny medisinsk eskalering nevner eksakt tidligere svar",follow?.body.some(p=>p.includes("Lett belastningen denne uka")&&p.includes("uke 3, dag 3")));
check("oppfølging peker til opprinnelig melding",follow?.sourceSignals.includes("prior-decision:"+originalWatch.id));
check("oppfølging hevder ikke årsak",follow?.body.some(p=>p.includes("uavhengig av dette valget")));
check("tidligere svar gir ingen ekstra meldinger",medicalFollow.threads.length===integrateInboxThreads(watchDated,criticalLater).threads.length);
check("gjentatt kontekst gir ingen dublett",integrateInboxThreads(medicalFollow,criticalLater).threads.length===medicalFollow.threads.length);
check("samme dag har ingen antatt rekkefølge",!integrateInboxThreads(answerRestored,{...criticalLater,phase:"training"}).threads.some(t=>t.sourceSignals.some(s=>s.startsWith("prior-decision:"))));
check("udatert eldre svar gir ingen oppdiktet oppfølging",!integrateInboxThreads(applyInboxChoice(watchDated,originalWatch.id,"ease_load",{}).inboxState,criticalLater).threads.some(t=>t.sourceSignals.some(s=>s.startsWith("prior-decision:"))));
check("tidligere sesong gir ingen oppfølging",!integrateInboxThreads(answerRestored,{...criticalLater,season:2}).threads.some(t=>t.sourceSignals.some(s=>s.startsWith("prior-decision:"))));
check("beslutning kan fremdeles ikke dobbelteffekteres",applyInboxChoice(answerRestored,originalWatch.id,"ease_load",{}).offPitchEvent===null);

// === 20. Mailbox index and correspondence ================================
const mailboxFixture=normalizeInboxState({threads:[
  {id:"mail1",conversationId:"injury1",sender:"Fysio",title:"Skade",body:["Ola er ute i tre uker."],status:"read",deliveredWeek:2,deliveredDay:6},
  {id:"mail2",conversationId:"injury1",sender:"Fysio",title:"Rehabilitering",body:["To uker gjenstår."],status:"unread",deliveredWeek:3,deliveredDay:1},
  {id:"mail3",sender:"Styret",title:"Status",status:"read",choices:[{id:"answer",label:"Svar"}],deliveredWeek:3,deliveredDay:2},
  {id:"mail4",sender:"Trenerteamet",title:"Tidligere rapport",status:"archived",deliveredWeek:1,deliveredDay:7}
],archivedThreadIds:["mail4"]});
const mailRows=buildMailboxIndex(mailboxFixture,[{id:"welcome",sender:"Klubbkontoret",subject:"Velkommen",messageIds:["welcome"],unread:0,pending:0,archived:false}]);
check("relaterte meldinger samles i samme samtale",mailRows.length===4&&mailRows.find(r=>r.id==="event:injury1").messageIds.join(",")==="mail1,mail2");
check("nyeste melding bestemmer emne og dato",mailRows.find(r=>r.id==="event:injury1").subject==="Rehabilitering");
check("søk finner tekst fra tidligere melding i samtalen",filterMailboxIndex(mailRows,"all","OLA tre").length===1);
check("søk er uavhengig av store og små bokstaver",filterMailboxIndex(mailRows,"all","FYSIO").length===1);
check("uleste er separat fra beslutninger",filterMailboxIndex(mailRows,"unread").map(r=>r.id).join(",")==="event:injury1"&&filterMailboxIndex(mailRows,"reply").map(r=>r.id).join(",")==="event:mail3");
check("arkiv er eksplisitt, leste brev blir i innboksen",filterMailboxIndex(mailRows,"archive").length===1&&filterMailboxIndex(mailRows,"inbox").length===3);
check("nyeste samtale sorteres først",mailRows[0].id==="event:mail3");
check("arkivert del av samtalen bevares",buildMailboxIndex(archiveInboxThread(mailboxFixture,"mail1")).find(r=>r.id==="event:injury1").messageIds.length===2);
check("hele samtalen flyttes til arkiv når alle brev arkiveres",filterMailboxIndex(buildMailboxIndex(archiveInboxThread(archiveInboxThread(mailboxFixture,"mail1"),"mail2")),"archive").length===2);
check("indeksen endrer ikke spillstate",JSON.stringify(mailboxFixture)===JSON.stringify(normalizeInboxState(mailboxFixture)));
check("indeks over lang karriere beholder alle meldinger",buildMailboxIndex(normalizeInboxState({threads:Array.from({length:120},(_,i)=>({id:"history"+i,title:"Rapport "+i,deliveredWeek:i+1}))})).length===120);

// === 11. Actual squad condition medical report ============================
{
  const ctx={clubWeek:6,activePlayerIds:["a","b","c","d"],
    playerConditions:[
      {playerId:"a",name:"Anders",load:85,consecutiveFullMatches:5},
      {playerId:"b",name:"Bjørn",load:30,injury:{weeksOut:3,reason:"Belastningsskade under kamp"}},
      {playerId:"c",name:"Carl",load:40,returnWeeks:2},
      {playerId:"d",name:"David",load:10},
      {playerId:"x",name:"Utenfor troppen",load:100}
    ]};
  const before=JSON.stringify(ctx);
  const report=buildSquadMedicalThread(ctx);
  check("real injury gives urgent medical report",report.type==="medical"&&report.priority==="urgent");
  check("report names injured player and actual absence",report.body.some(line=>line.includes("Bjørn")&&line.includes("3 uker")));
  check("report names overloaded player",report.body.some(line=>line.includes("Anders")&&line.includes("Skadefare")));
  check("report identifies gradual return",report.body.some(line=>line.includes("Carl")&&line.includes("Nylig tilbake")));
  check("healthy player and inactive pool excluded",!report.body.some(line=>/David|Utenfor troppen/.test(line)));
  check("reading report cannot alter player condition",report.choices.length===0&&JSON.stringify(ctx)===before);
  check("medical report links to recovery training",report.linkedAction.kind==="rest");
  check("deterministic ID independent of player array order",buildSquadMedicalThread({...ctx,playerConditions:[...ctx.playerConditions].reverse()}).id===report.id);
  const first=integrateInboxThreads(createInboxState(),ctx);
  const second=integrateInboxThreads(first,ctx);
  check("same medical report not duplicated",second.threads.filter(t=>t.id===report.id).length===1);
  const read=markInboxThreadRead(second,report.id);
  check("reading is preserved on refresh",integrateInboxThreads(read,ctx).threads.find(t=>t.id===report.id).status==="read");
  const nextCtx={...ctx,clubWeek:7,playerConditions:ctx.playerConditions.map(c=>c.playerId==="b"?{...c,injury:{...c.injury,weeksOut:2}}:c)};
  const next=integrateInboxThreads(read,nextCtx);
  check("new week gives updated actual duration",getActiveInboxThreads(next).some(t=>t.id.startsWith("inbox:medical:squad:7:")&&t.body.some(l=>l.includes("Bjørn")&&l.includes("2 uker"))));
  check("outdated report preserved in archive",getArchivedInboxThreads(next).some(t=>t.id===report.id));
  const healthy=integrateInboxThreads(next,{...nextCtx,playerConditions:[]});
  check("no active medical report for healthy squad",!getActiveInboxThreads(healthy).some(t=>t.id.startsWith("inbox:medical:squad:")));
  check("missing context cannot falsely archive current report",!getArchivedInboxThreads(integrateInboxThreads(next,{})).some(t=>t.id.startsWith("inbox:medical:squad:7:")));
  check("no generic medical warning fabricated for unknown players",buildSquadMedicalThread({playerConditions:ctx.playerConditions})===null);
}
{
  const ctx={clubWeek:9,activePlayerIds:["a","b"],playerConditions:[
    {playerId:"a",name:"Anders",load:60,workloadTrust:49,overloadDecisions:4},
    {playerId:"b",name:"Bjørn",load:60,workloadTrust:75}
  ]};
  const report=buildSquadMedicalThread(ctx);
  check("individual rest request produces medical report below overload threshold",report?.summary.includes("1 ber om avlastning"));
  check("report names only player requesting rest",report?.body.some(l=>l.includes("Anders")&&l.includes("ber om avlastning"))&&!report.body.some(l=>l.includes("Bjørn")));
  const recovered={...ctx,playerConditions:ctx.playerConditions.map(c=>({...c,load:30}))};
  const result=integrateInboxThreads(integrateInboxThreads(createInboxState(),ctx),recovered);
  check("resolved physical concern archives rest request",!getActiveInboxThreads(result).some(t=>t.id.startsWith("inbox:medical:squad:")));
}
// Integration with the newer league mail economy and dated seasons.
{
  const context={season:2,week:6,phase:"training",mailEconomy:true,
    activePlayerIds:["actual"],playerConditions:[{playerId:"actual",name:"Aktiv",load:95}]};
  const first=integrateInboxThreads(createInboxState(),context);
  const report=first.threads.find(t=>t.id.startsWith("inbox:medical:squad:"));
  check("league economy still delivers factual medical report",report?.priority==="urgent"&&report.deliveredWeek===6&&report.deliveredSeason===2);
  check("league economy does not duplicate unchanged medical report",integrateInboxThreads(first,context).threads.filter(t=>t.id.startsWith("inbox:medical:squad:")).length===1);
  const read=markInboxThreadRead(first,report.id);
  check("medical read state preserved in league economy",integrateInboxThreads(read,context).threads.find(t=>t.id===report.id)?.status==="read");
  const next=integrateInboxThreads(read,{...context,season:3});
  check("identical medical issue next season has distinct ID",getActiveInboxThreads(next).some(t=>t.id.startsWith("inbox:medical:squad:")&&t.id!==report.id));
  check("old medical report archived across seasons",getArchivedInboxThreads(next).some(t=>t.id===report.id));
  const healed=integrateInboxThreads(next,{...context,season:3,playerConditions:[{playerId:"actual",load:30}]});
  check("healthy squad archives medical report without affecting other families",!getActiveInboxThreads(healed).some(t=>t.id.startsWith("inbox:medical:squad:")));
}
// --- Rapport ---------------------------------------------------------------
console.log("\nEksempel — aktive tråder ved tung uke + styrepress:");
const demo = integrateInboxThreads(createInboxState(), {
  offPitchState: normalizeOffPitchState({ team: { fatigue: 80, wear: 76, boardPressure: 72, mediaPressure: 66 }, squad: { tacticalClarity: 30 } }),
  matchdayResult: { outcome: "loss", opponentName: "Rival FK", matchId: "demo" },
  formation: { name: "4-3-3" }
});
for (const t of getActiveInboxThreads(demo)) {
  console.log(`  • [${t.sender}] (${t.priority}) ${t.title} — ${t.summary}`);
}
console.log("\nPuls:", summarizeInboxPulse(demo).headline);

if (failures > 0) {
  console.log(`\n${failures} sjekk(er) feilet. Result: FAIL`);
  process.exit(1);
}
console.log("\nAlle Inbox Event Integration-sjekker besto.");
process.exit(0);
