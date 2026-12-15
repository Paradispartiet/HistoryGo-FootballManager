#!/usr/bin/env node
import assert from "node:assert/strict";
import { createOfficeSceneModel, createManagerEvidenceBrief } from "../src/ui/manager-office-presentation.js";

let checks = 0;
const check = (condition, message) => { assert.ok(condition, message); checks += 1; };

const ready = createOfficeSceneModel({
  clubName: "Rosenborg",
  clubWeekState: { week: 4, phase: "matchday" },
  phaseLabel: "Kampdag",
  nextActions: [{ tag: "Kamp", title: "Spill neste kamp", hint: "Laget er klart for avspark." }],
  nextMatch: { round: 4, opponent: "Viking", venue: "Hjemme", ground: "Lerkendal" },
  lineupCount: 11,
  rosterCount: 18,
  trainingSelected: true,
  inboxAttentionCount: 0,
  readiness: { canStartMatch: true, summary: "Kampklar" },
  teamStatus: "God balanse i laget",
  assistantSignal: "Vær tålmodig i oppbyggingen.",
  standing: { position: 2, points: 8, goalDifference: 4 },
  lastMatch: { outcome: "win", score: { for: 2, against: 0 }, opponent: { name: "Brann" } },
  boardTrust: 72,
  playerMorale: 68,
  mediaPressure: 31
});

check(ready.clubName === "Rosenborg", "klubbnavn beholdes");
check(ready.week === 4 && ready.phaseLabel === "Kampdag", "uke og fase beholdes");
check(ready.mainIssue.title === "Spill neste kamp", "neste handling blir ukas hovedsak");
check(ready.nextMatch.label === "Viking", "neste motstander vises");
check(ready.nextMatch.meta.includes("Lerkendal"), "stadion vises");
check(ready.statuses.length === 4, "fire operative statuser");
check(ready.statuses.find((item) => item.id === "lineup")?.value === "11/11", "lagstatus er konkret");
check(ready.statuses.find((item) => item.id === "training")?.value === "Valgt", "trening er valgt");
check(ready.statuses.find((item) => item.id === "inbox")?.value === "Håndtert", "inboks er håbndtert");
check(ready.statuses.find((item) => item.id === "readiness")?.value === "Kampklar", "kampklarhet er autoritativ");
check(ready.seasonLine.includes("2. plass") && ready.seasonLine.includes("8 poeng"), "sesongstatus vises");
check(ready.lastResult === "Seier 2–0 mot Brann", "siste resultat formateres");
check(ready.board.tone === "positive" && ready.media.tone === "positive", "klubbpuls er kvalitativ");

const incomplete = createOfficeSceneModel({
  clubWeekState: { week: 1, phase: "analysis" },
  nextActions: [{ tag: "Innboks", title: "Les assistentråden", hint: "Fysio venter på svar." }],
  lineupCount: 8,
  rosterCount: 12,
  trainingSelected: false,
  inboxAttentionCount: 1,
  inboxFocusTitle: "Belastningen er for høy",
  readiness: { canStartMatch: false, reason: "Tre plasser og trening gjenstår." }
});

check(incomplete.mainIssue.tag === "Innboks", "hovedsak kan komme fra innboksen");
check(incomplete.statuses.find((item) => item.id === "lineup")?.tone === "negative", "ufullstendig lag markeres");
check(incomplete.statuses.find((item) => item.id === "inbox")?.detail === "Belastningen er for høy", "fokussak følger kontoret");
check(incomplete.statuses.find((item) => item.id === "readiness")?.detail.includes("Tre plasser"), "blokkeringsgrunn vises");
check(incomplete.nextMatch.available === false, "manglende terminliste gir deaktivert kampkort");

const snapshot={version:"fm-ai-evidence.v1",asOf:{season:2,week:4,day:5},
  evidence:[{playerId:"p",name:"Testspiller"},{playerId:"q",name:"Ukjent"}],
  tactics:{weakest:{key:"widthScore",value:42}},
  recommendations:[{playerId:"p",action:"exclude_from_selection",priority:0,source:"condition",reason:"Skadet"},
    {playerId:"q",action:"verify_condition",priority:1,source:"condition",reason:"Mangler"},
    {playerId:null,action:"review_tactical_dimension",priority:5,source:"tactics",reason:"Bredde"}],
  limitations:["Simulert"]};
const before=JSON.stringify(snapshot),brief=createManagerEvidenceBrief(snapshot);
check(brief.rosterCount===2,"bare aktiv tropp");
check(brief.missing===1,"manglende tilstand telles separat");
check(brief.advice.length===2,"manglende data blir ikke et skaderåd");
check(brief.advice[0].title.includes("Testspiller"),"spilleridentitet bevart");
check(brief.advice[0].priority===0,"medisinsk prioritet bevart");
check(brief.advice[0].source==="condition","kilde bevart");
check(brief.advice[1].reason.includes("Bredde: 42/100"),"taktisk dimensjon oversatt");
check(brief.date.includes("Sesong 2"),"tidspunkt synlig");
check(brief.limitations[0]==="Simulert","begrensning synlig");
check(JSON.stringify(snapshot)===before,"kontormodell muterer ikke data");
check(createManagerEvidenceBrief(null)===null,"ingen ny flate uten snapshot");
check(createManagerEvidenceBrief({version:"unknown"})===null,"ukjent versjon avvises");
console.log(`Manager Office & Inbox v1: ${checks}/${checks} kontroller bestått.`);
