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
  normalizeInboxState,
  createInboxThreads,
  createInboxThreadFromOffPitchSignal,
  createInboxThreadFromTrainingProgram,
  createInboxThreadFromMatchday,
  integrateInboxThreads,
  recordStaffTrainingMail,
  buildMailboxIndex,
  summarizePlayerDialogue,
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


// === 21. Decision memory: observed changes, no repeated choice effects ===
const memoryContext=(week,fatigue,wear,injuryRisk,season=1,phase="review")=>({season,week,phase,mailEconomy:true,
  offPitchState:normalizeOffPitchState({team:{fatigue,wear,injuryRisk}})});
const memoryStart=integrateInboxThreads(createInboxState(),memoryContext(2,80,74,70,1,"inbox"));
const original=memoryStart.threads.find(t=>t.type==="medical"&&t.choices.length);
const memoryResult=applyInboxChoice(memoryStart,original.id,original.choices[0].id,memoryContext(2,80,74,70));
const remembered=memoryResult.inboxState;
const savedMemory=normalizeInboxState(JSON.parse(JSON.stringify(remembered)));
const followups=state=>state.threads.filter(t=>t.eventKind==="decision_followup");
check("beslutning lagrer observasjon før effekten",savedMemory.threads.find(t=>t.id===original.id)?.decisionMemory?.score===80);
check("samme beslutning kan ikke gjentas",applyInboxChoice(savedMemory,original.id,original.choices[0].id,memoryContext(2,80,74,70)).offPitchEvent===null);
check("ingen oppfølging samme uke",followups(integrateInboxThreads(savedMemory,memoryContext(2,35,30,20))).length===0);
check("ingen oppfølging ved uendret situasjon",followups(integrateInboxThreads(savedMemory,memoryContext(4,80,74,70))).length===0);
check("ingen oppfølging før forsinkelse",followups(integrateInboxThreads(savedMemory,memoryContext(3,35,30,20))).length===0);
check("ingen oppfølging i annen sesong",followups(integrateInboxThreads(savedMemory,memoryContext(4,35,30,20,2))).length===0);
check("ingen oppfølging utenfor ukereview",followups(integrateInboxThreads(savedMemory,memoryContext(4,35,30,20,1,"training"))).length===0);
const followed=integrateInboxThreads(savedMemory,memoryContext(4,35,30,20));
const note=followups(followed)[0];
check("faktisk bedring gir ett oppfølgingsbrev",followups(followed).length===1&&note.summary.includes("bedret"));
check("oppfølging viser tidligere svar",note.body.some(p=>p.includes(original.choices[0].label)));
check("oppfølging skiller observasjon fra årsak",note.body.some(p=>p.includes("ikke bevis")));
check("oppfølgingsbrev har ingen nye svarvalg",note.choices.length===0);
check("oppfølging grupperes med opprinnelig brev",note.conversationId===(original.conversationId||original.id));
check("gjentatt evaluering gir ingen ny oppfølging",followups(integrateInboxThreads(followed,memoryContext(5,35,30,20))).length===1);
check("oppfølging overlever lagring",followups(normalizeInboxState(JSON.parse(JSON.stringify(followed)))).length===1);
check("ingen oppfølging fra en udatert eldre beslutning",followups(integrateInboxThreads(applyInboxChoice(memoryStart,original.id,original.choices[0].id,{}).inboxState,memoryContext(4,35,30,20))).length===0);


// === 22. Career correspondence: player role, tactical comparison, board promises ===
const roleContext=(n,roleId,roleName,started=true)=>({...selectionMatch("role-memory-"+n,{roleId,roleName,started},started?90:0),mailEconomy:true,season:1,week:n,
  matchdayResult:{...selectionMatch("role-memory-"+n,{roleId,roleName,started},started?90:0).matchdayResult,leagueSeasonKey:"role-season",leagueRound:n,week:n}});
let roleMemory=createInboxState();
for(let n=1;n<=3;n++)roleMemory=integrateInboxThreads(roleMemory,roleContext(n,"old","Gammel rolle"));
roleMemory=integrateInboxThreads(roleMemory,roleContext(4,"new","Ny rolle"));
check("rollebytte etablerer et konkret minne",roleMemory.selectionMailObservations.find(p=>p.playerId==="p1")?.roleEpisodeId?.length>0);
const roleChanged=roleMemory;
for(let n=5;n<=6;n++)roleMemory=integrateInboxThreads(roleMemory,roleContext(n,"new","Ny rolle"));
check("tre starter gir ennå ikke ny rollemail",!selectEvents(roleMemory).some(t=>t.eventKind==="role_continuity"));
roleMemory=integrateInboxThreads(normalizeInboxState(JSON.parse(JSON.stringify(roleMemory))),roleContext(7,"new","Ny rolle"));
const roleNote=selectEvents(roleMemory).find(t=>t.eventKind==="role_continuity");
check("fire starter i ny rolle gir oppfølging",Boolean(roleNote));
check("rolleoppfølging bruker eksisterende samtale",roleNote?.conversationId===selectEvents(roleMemory).find(t=>t.eventKind==="role_changed")?.conversationId);
check("rolleoppfølging gir ikke kunstig misnøye eller effekt",roleNote?.choices.length===0&&roleNote?.body.join(" ").includes("Vi vet ikke"));
check("samme kamp gir ikke dobbelt rollemelding",selectEvents(integrateInboxThreads(roleMemory,roleContext(7,"new","Ny rolle"))).length===selectEvents(roleMemory).length);
let interrupted=integrateInboxThreads(roleChanged,roleContext(5,"new","Ny rolle",false));
for(let n=6;n<=10;n++)interrupted=integrateInboxThreads(interrupted,roleContext(n,"new","Ny rolle"));
check("avbrutt startrekke gir ikke gammel rolleoppfølging",!selectEvents(interrupted).some(t=>t.eventKind==="role_continuity"));
const memoryTac=(round,change)=>({...tacticalContext(round,{planChanges:[change]}),mailEconomy:true,season:1});
const rememberedPlan=integrateInboxThreads(createInboxState(),memoryTac(1,betterPlan));
check("planbrev lagrer dokumentert overgang",tacticalEvents(rememberedPlan)[0]?.planObservation?.to==="Plan B");
check("planoppfølging respekterer fem kampers sperre",!tacticalEvents(integrateInboxThreads(rememberedPlan,memoryTac(5,worsePlan))).some(t=>t.eventKind==="plan-followup"));
const planContrast=integrateInboxThreads(normalizeInboxState(JSON.parse(JSON.stringify(rememberedPlan))),memoryTac(6,worsePlan));
const planNote=tacticalEvents(planContrast).find(t=>t.eventKind==="plan-followup");
check("samme planovergang kan sammenlignes etter fem kamper",planNote?.summary.includes("annen modellvurdering"));
check("planoppfølging er råd uten valg",planNote?.choices.length===0);
check("planoppfølging beholder samtalen",planNote?.conversationId===tacticalEvents(rememberedPlan)[0]?.conversationId);
check("en annen planovergang er ikke samme historiske grep",!tacticalEvents(integrateInboxThreads(rememberedPlan,memoryTac(6,{...worsePlan,toPlanName:"Plan C"}))).some(t=>t.eventKind==="plan-followup"));
const promiseCtx=(round,results,pressure=35,key="promise-season")=>({season:1,week:round+1,phase:"review",mailEconomy:true,
  offPitchState:normalizeOffPitchState({team:{boardPressure:pressure}}),
  boardSeason:{key,status:"active",row:{played:round,position:6,points:results.filter(r=>r==="win").length*3+results.filter(r=>r==="draw").length},target:{targetPosition:6},clubCount:16,totalMatches:30,results}});
const promiseStart=integrateInboxThreads(createInboxState(),promiseCtx(1,["draw"],75));
const promiseThread=promiseStart.threads.find(t=>t.type==="board"&&t.choices.some(c=>c.id==="promise_reaction"));
const promised=applyInboxChoice(promiseStart,promiseThread.id,"promise_reaction",promiseCtx(1,["draw"],75)).inboxState;
const promiseNotes=s=>s.threads.filter(t=>t.eventKind==="board_promise_followup");
check("styreløfte lagrer faktisk kampnummer",promised.threads.find(t=>t.id===promiseThread.id)?.boardPromise?.round===1);
check("ingen løfteoppfølging før fire kamper",promiseNotes(integrateInboxThreads(promised,promiseCtx(4,["draw","win","loss","draw"]))).length===0);
const promiseAfter=integrateInboxThreads(normalizeInboxState(JSON.parse(JSON.stringify(promised))),promiseCtx(5,["draw","win","loss","draw","win"]));
const promiseNote=promiseNotes(promiseAfter)[0];
check("løfteoppfølging teller bare kamper etter løftet",promiseNote?.summary.includes("2 seire, 1 uavgjorte og 1 tap på 4 kamper"));
check("løfteoppfølging lager ingen ny formell dom",promiseNote?.choices.length===0&&promiseNote?.body.join(" ").includes("ikke en ny formell advarsel"));
check("løfteoppfølging gjentas ikke",promiseNotes(integrateInboxThreads(promiseAfter,promiseCtx(6,["draw","win","loss","draw","win","draw"]))).length===1);
check("ny sesong arver ikke gammel resultatforpliktelse",promiseNotes(integrateInboxThreads(promised,promiseCtx(5,["draw","win","loss","draw","win"],35,"new-season"))).length===0);


// === 23. Optional player conversations and follow-up ===
const playerTalkContext=(n,started,minutes)=>{const ctx=selectionMatch("talk-"+n,{started},minutes);return {...ctx,season:1,week:n,mailEconomy:true,matchdayResult:{...ctx.matchdayResult,leagueSeasonKey:"talk-season",leagueRound:n,week:n}};};
let talk=createInboxState();
for(let n=1;n<=6;n++)talk=integrateInboxThreads(talk,playerTalkContext(n,true,90));
for(let n=7;n<=12;n++)talk=integrateInboxThreads(talk,playerTalkContext(n,false,0));
const talkMail=selectEvents(talk).find(t=>t.eventKind==="unused_regular");
check("spilletidssamtalen gir tre frivillige svar",talkMail?.choices.length===3);
check("spillersamtalen lover ingen kampminutter eller effekter",talkMail?.choices.every(c=>Object.keys(c.effects).length===0));
const talkAnswer=applyInboxChoice(talk,talkMail.id,"review_minutes",playerTalkContext(12,false,0));
check("managerens avklaring registreres uten spilleffekt",talkAnswer.offPitchEvent===null&&talkAnswer.inboxState.threads.find(t=>t.id===talkMail.id)?.resolvedChoiceId==="review_minutes");
check("samme avklaring kan ikke velges på nytt",applyInboxChoice(talkAnswer.inboxState,talkMail.id,"explain_competition",{}).choice===null);
const talkReturn=integrateInboxThreads(normalizeInboxState(JSON.parse(JSON.stringify(talkAnswer.inboxState))),playerTalkContext(13,false,35));
const returnMail=selectEvents(talkReturn).find(t=>t.eventKind==="playing_return");
check("senere spilletid viser faktisk tidligere avklaring",returnMail?.body.join(" ").includes("Vi vurderer spilletiden på nytt"));
check("oppfølging bruker samme spillersamtale",returnMail?.conversationId===talkMail.conversationId&&returnMail?.playerId===talkMail.playerId);
const unansweredReturn=integrateInboxThreads(talk,playerTalkContext(13,false,35));
check("gammel ubesvart spilletidsavklaring arkiveres ved retur",unansweredReturn.threads.find(t=>t.id===talkMail.id)?.status==="archived");
check("ingen oppdiktet avklaring ved ubesvart samtale",!selectEvents(unansweredReturn).find(t=>t.eventKind==="playing_return")?.body.join(" ").includes("Din tidligere avklaring"));
const roleTalk=selectEvents(roleChanged).find(t=>t.eventKind==="role_changed");
check("rolleendring har tre egne avklaringer",roleTalk?.choices.length===3);
let resolvedRole=applyInboxChoice(roleChanged,roleTalk.id,"review_role_fit",{}).inboxState;
for(let n=5;n<=7;n++)resolvedRole=integrateInboxThreads(resolvedRole,roleContext(n,"new","Ny rolle"));
check("rolleoppfølging husker managerens faglige valg",selectEvents(resolvedRole).find(t=>t.eventKind==="role_continuity")?.body.join(" ").includes("Vurder rollefortrolighet og samhandling"));
check("utdatert rolleavklaring arkiveres etter bekreftet rolle",roleMemory.threads.find(t=>t.id===roleTalk.id)?.status==="archived");
const crossSeasonTalk=integrateInboxThreads(talkAnswer.inboxState,{...playerTalkContext(13,false,35),season:2});
check("gammelt sesongvalg presenteres ikke som ny avklaring",!selectEvents(crossSeasonTalk).find(t=>t.eventKind==="playing_return")?.body.join(" ").includes("Din tidligere avklaring"));


// === 24. Career dialogue dossier and sender identity ===
const dossier=summarizePlayerDialogue(talkReturn,"p1");
check("samtaleregister teller faktisk dialog og oppfølging",dossier?.dialogueCount===1&&dossier.answeredCount===1&&dossier.followupCount===1&&dossier.pendingCount===0);
check("samtaleregister har faktisk svardato",dossier?.answers[0]?.date?.season===1&&dossier.answers[0].date.week===12);
check("samtaleregister blander ikke spillere",summarizePlayerDialogue(talkReturn,"p2")===null);
check("samtaleregister overlever lagring",JSON.stringify(summarizePlayerDialogue(normalizeInboxState(JSON.parse(JSON.stringify(talkReturn))),"p1"))===JSON.stringify(dossier));
const rolledTalk=integrateInboxThreads(talk,{...playerTalkContext(13,false,0),season:2});
check("ubesvart avklaring fra avsluttet sesong blir historikk",rolledTalk.threads.find(t=>t.id===talkMail.id)?.status==="archived");
check("gammelt spørsmål kan ikke besvares i ny sesong",applyInboxChoice(talk,talkMail.id,"review_minutes",{season:2,week:1}).choice===null);
const staffA={id:"physio-a",name:"Testfysio A",staffType:"physio",roleLabel:"Fysioterapeut"};
const staffB={id:"physio-b",name:"Testfysio B",staffType:"physio",roleLabel:"Fysioterapeut"};
const withStaff=(week,staff,load=80)=>({...memoryContext(week,load,load,load,1,"inbox"),staffIdentity:{activeStaff:staff}});
const namedMedical=integrateInboxThreads(createInboxState(),withStaff(2,[staffA]));
const namedThread=namedMedical.threads.find(t=>t.type==="medical");
check("entydig medisinsk avsender får registrert identitet",namedThread?.senderIdentity?.id==="physio-a");
check("to mulige avsendere forblir avdelingsbrev",integrateInboxThreads(createInboxState(),withStaff(2,[staffA,staffB])).threads.find(t=>t.type==="medical")?.senderIdentity===null);
check("avsenderidentitet bevares ved lagring og bytte av stab",integrateInboxThreads(normalizeInboxState(JSON.parse(JSON.stringify(namedMedical))),withStaff(3,[staffB])).threads.find(t=>t.id===namedThread.id)?.senderIdentity?.id==="physio-a");
// Three seasons, distinct match IDs, repeatable replay; 90 completed synthetic matches.
let career=createInboxState(),careerChecks=0;
for(let season=1;season<=3;season++){
 for(let round=1;round<=30;round++){
  const started=round<=6||round>=13;
  const ctx=selectionMatch("career-"+season+"-"+round,{started},started?90:0);
  const input={...ctx,season,week:round,mailEconomy:true,matchdayResult:{...ctx.matchdayResult,leagueSeasonKey:"career-"+season,leagueRound:round,week:round}};
  career=integrateInboxThreads(career,input);
  for(const t of career.threads.filter(t=>t.playerId==="p1"&&t.choices.length&&["unread","read"].includes(t.status)&&t.deliveredSeason===season)){
   career=applyInboxChoice(career,t.id,t.choices[0].id,input).inboxState;
  }
  const saved=normalizeInboxState(JSON.parse(JSON.stringify(career)));
  const replay=integrateInboxThreads(saved,input);
  if(new Set(replay.threads.map(t=>t.id)).size===replay.threads.length&&replay.threads.length===saved.threads.length)careerChecks++;
  career=saved;
 }
}
const careerDossier=summarizePlayerDialogue(career,"p1");
check("90 kampers replay og save/reload uten dubletter",careerChecks===90);
check("karrierehistorikken inneholder flere sesonger",careerDossier?.seasons.length>=2);
check("karrierehistorikken beholder alle registrerte svar",careerDossier?.answeredCount===career.threads.filter(t=>t.playerId==="p1"&&["unused_regular","role_changed"].includes(t.eventKind)&&t.resolvedChoiceId).length);
console.log("Karriere: "+careerChecks+"/90 kampreplaykontroller, "+careerDossier?.dialogueCount+" samtaler, "+careerDossier?.answeredCount+" svar, "+careerDossier?.followupCount+" oppfølginger.");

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
