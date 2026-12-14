// HG Football Manager — Inbox Event Integration v1
//
// Dette laget kobler den eksisterende Innboksen («Klubbens puls») til
// kontekstmotorene vi allerede har: off-pitch-parametrene (slitasje, moral,
// press, garderobe, taktisk klarhet …), treningsprogrammene, kampdagen og
// beslutningene. Innboksen var fra før en statisk UI-avdeling; her gjør vi
// trådene LEVENDE: assistenttrener, medisinsk apparat, styret, presse,
// spillergruppe, trening, kampdag og scouting sender signaler som dramatiserer
// konteksten og peker mot konkrete handlinger.
//
// Designprinsipp (CLAUDE.md): «Alle spillere er gode nok. Spørsmålet er om
// treneren forstår dem.» Innboksen forteller derfor ikke spilleren hva som er
// riktig. Den gir bekymringer, observasjoner og press som manageren må TOLKE.
// Noen tråder har tydelige råd, men det skal fremdeles være mulig å ta et bedre
// kontekstuelt valg enn standardforslaget. Meldingene lekker aldri rå
// hidden-tall — bare lesbare signaler.
//
// Modulen er ren ESM: ingen DOM, ingen fetch, ingen localStorage, ingen
// app-state, ingen sideeffekter. Alle funksjoner er deterministiske: lik input
// gir byte-identisk output. State muteres aldri — funksjonene returnerer ny.

import { personalityDialogue, getSimulatedPersonality } from "./football-player-personality.js";
import { normalizePlayerPromises, openPlayerPromise, advancePlayerPromises, promiseTrustAdjustment } from "./football-player-promises.js";
import { getPlayerTrust } from "./football-player-trust.js";
import { normalizeMotivationHistory, observeMotivationHistory, getPlayerMotivation } from "./football-player-motivation.js";
import { normalizeRelationHistory, observeRelationHistory, normalizeRelationContext, getRelationContext } from "./football-player-relations.js";
import { getGroupDynamics, groupReport } from "./football-group-dynamics.js";
import { getLeadershipContext, leadershipReport } from "./football-leadership-context.js";
import { normalizeCompetitionHistory, observeCompetitionHistory, getPositionCompetition, competitionReport } from "./football-position-competition.js";
import { normalizeIntegration, observeIntegration, integrationReport, integrationLines } from "./football-player-integration.js";
import { summarizeCollectiveMotivation, collectiveReport } from "./football-collective-motivation.js";

import { isInjured, describeCondition, workloadReaction } from "./football-player-condition.js";

import { normalizeDevelopmentTarget, completedDevelopmentPlans } from "./football-player-development.js";

import { obsoletePlayerChoices, playerCareerMemory, careerMemoryLines } from "./football-career-memory.js";

const VERSION = "historygo-football-manager.inbox.v1";

const HISTORY_LIMIT = 24; // hvor mange valg vi tar vare på i history.
// Levert korrespondanse beholdes gjennom karrieren; ingen rullerende 40-tråders grense.

// Lovlige enum-verdier — brukes av normaliseringen så korrupt state ikke lekker.
const THREAD_TYPES = new Set([
  "assistant",
  "medical",
  "board",
  "media",
  "squad",
  "training",
  "matchday",
  "scouting",
  "admin"
]);
const PRIORITIES = new Set(["low", "medium", "high", "urgent"]);
const STATUSES = new Set(["unread", "read", "resolved", "archived"]);
const TONES = new Set(["safe", "balanced", "risky", "assertive", "defensive"]);
const LINKED_ACTION_KINDS = new Set([
  "training_program",
  "training_focus",
  "match_plan",
  "formation",
  "rest",
  "board",
  "none"
]);

// De eneste off-pitch-parametrene et valg får lov å nudge. Holdes synk med
// choice-skjemaet og med off-pitch-motorens parametre (alle finnes i dens
// DEFAULTS), slik at applyOffPitchEvent kan route hver delta riktig.
const CHOICE_EFFECT_KEYS = [
  "fatigue",
  "wear",
  "injuryRisk",
  "morale",
  "confidence",
  "cohesion",
  "autonomy",
  "pressure",
  "mediaPressure",
  "boardPressure",
  "expectationPressure",
  "tacticalClarity",
  "roleFrustration",
  "hiddenStress"
];

// Off-pitch event-typer (jf. applyOffPitchEvent) per trådtype.
const THREAD_TYPE_TO_EVENT_TYPE = {
  assistant: "training",
  medical: "training",
  board: "board",
  media: "media",
  squad: "squad",
  training: "training",
  matchday: "matchday",
  scouting: "private",
  admin: "private"
};

// ----------------------------------------------------------------------------
// Hjelpere
// ----------------------------------------------------------------------------
function isObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.length > 0;
}

function str(value, fallback = "") {
  return isNonEmptyString(value) ? value : fallback;
}

function strArray(value) {
  return asArray(value).filter(isNonEmptyString);
}

function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function roundDelta(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

function uniqueStrings(values) {
  return [...new Set(strArray(values))];
}

// Trygg lesing av en off-pitch-state. Vi importerer bevisst IKKE off-pitch-
// motoren her — innboksen skal bare lese tallene den får, ikke eie dem. Verdier
// leses defensivt med fornuftige standardverdier (en rolig, fersk tropp).
function readOffPitch(context) {
  const ctx = isObject(context) ? context : {};
  const stateInput = isObject(ctx.offPitchState) ? ctx.offPitchState : {};
  const team = isObject(stateInput.team) ? stateInput.team : {};
  const squad = isObject(stateInput.squad) ? stateInput.squad : {};
  return {
    fatigue: num(team.fatigue, 22),
    wear: num(team.wear, 18),
    injuryRisk: num(team.injuryRisk, 15),
    morale: num(team.morale, 58),
    confidence: num(team.confidence, 55),
    cohesion: num(team.cohesion, 52),
    autonomy: num(team.autonomy, 50),
    pressure: num(team.pressure, 35),
    mediaPressure: num(team.mediaPressure, 30),
    boardPressure: num(team.boardPressure, 35),
    expectationPressure: num(team.expectationPressure, 40),
    roleFrustration: num(squad.roleFrustration, 20),
    tacticalClarity: num(squad.tacticalClarity, 50),
    hiddenStress: num(squad.hiddenStress, 22)
  };
}

// ----------------------------------------------------------------------------
// State
// ----------------------------------------------------------------------------
// Persistent snapshots of calendar-generated reports. Event and static mail retain
// their original stores; this ledger deliberately never duplicates those messages.
export function normalizeCommunicationHistory(value) {
  const seen = new Set();
  return (Array.isArray(value) ? value : []).filter(m => {
    if (!m || typeof m.id !== "string" || !m.id.startsWith("club-mail:") ||
        typeof m.subject !== "string" || !Array.isArray(m.body) ||
        !Number.isSafeInteger(m.deliveredWeek) || m.deliveredWeek < 1 ||
        !Number.isSafeInteger(m.season) || m.season < 1 || seen.has(m.id)) return false;
    seen.add(m.id);
    return true;
  }).map(m => ({...m, source:{kind:"generated"}, choices:[], isRead:Boolean(m.isRead), archived:Boolean(m.archived)}));
}
export function recordCommunicationHistory(history, timeline, season = 1) {
  const saved = normalizeCommunicationHistory(history);
  const known = new Set(saved.map(m => m.id));
  const safeSeason = Number.isSafeInteger(season) && season > 0 ? season : 1;
  for (const message of timeline?.messages || []) {
    if (message.source || !message.id?.startsWith("club-mail:")) continue;
    const id = safeSeason === 1 ? message.id : message.id.replace("club-mail:", "club-mail:s"+safeSeason+":");
    if (known.has(id)) continue;
    known.add(id);
    saved.push({...message, id, threadId:id, season:safeSeason, deliveredWeek:timeline.week,
      source:{kind:"generated"}, choices:[], isRead:false, archived:false});
  }
  return normalizeCommunicationHistory(saved);
}
export function updateCommunicationHistory(history, id, action) {
  return normalizeCommunicationHistory(history).map(m => m.id !== id ? m :
    action === "read" ? {...m,isRead:true} : action === "archive" ? {...m,archived:true} : m);
}
export function communicationHistoryForWeek(history, season, week) {
  return normalizeCommunicationHistory(history).filter(m => m.season === season && m.deliveredWeek === week);
}

// Unknown legacy delivery dates remain unknown; never invent a date on migration.
export function normalizeStaticMailDates(value) {
  return Object.fromEntries(Object.entries(value && typeof value==="object" && !Array.isArray(value) ? value : {}).filter(([id,d])=>id && Number.isSafeInteger(d?.season) && d.season>0 && Number.isSafeInteger(d?.week) && d.week>0 && Number.isSafeInteger(d?.day) && d.day>=1 && d.day<=7));
}
export function recordStaticMailDates(value, ids, date) {
  const dates=normalizeStaticMailDates(value);
  if(!Number.isSafeInteger(date?.season)||date.season<1||!Number.isSafeInteger(date?.week)||date.week<1||!Number.isSafeInteger(date?.day)||date.day<1||date.day>7)return dates;
  for(const id of ids||[])if(typeof id==="string"&&id&&!Object.hasOwn(dates,id))Object.defineProperty(dates,id,{value:{season:date.season,week:date.week,day:date.day},enumerable:true,configurable:true,writable:true});
  return dates;
}
export function listCommunicationWeeks(messages) {
  const periods=new Map();
  for(const m of messages||[]){
    if(!Number.isSafeInteger(m.season)||m.season<1||!Number.isSafeInteger(m.deliveredWeek)||m.deliveredWeek<1)continue;
    const key=m.season+":"+m.deliveredWeek;
    periods.set(key,{key,season:m.season,week:m.deliveredWeek});
  }
  return [...periods.values()].sort((a,b)=>b.season-a.season||b.week-a.week);
}
export function createInboxState() {
  return {
    version: VERSION,
    threads: [],
    archivedThreadIds: [],
    readThreadIds: [],
    resolvedThreadIds: [],
    lastGeneratedContextHash: null,
    signalEpisodes: {},
    playerMailObservations: [],
    selectionMailObservations: [],
    selectionObservationSeason: null,
    selectionMailMatchIds: [],
    playerPromises: [],
    motivationHistory: [],
    relationHistory: [],
    competitionHistory: [],
    playerIntegration: null,
    recruitmentMail: null,
    tacticalMail: null,
    deliveryEconomy: {},
    communicationHistory: [],
    staticMailDates: {},
    archivedStaticMailIds: [],
    history: []
  };
}

// Normaliser ett valg til fast choice-skjema. Effekter clampes til de lovlige
// nøklene og rundes til heltall.
function normalizeChoice(choice) {
  const c = isObject(choice) ? choice : {};
  const effects = {};
  const src = isObject(c.effects) ? c.effects : {};
  for (const key of CHOICE_EFFECT_KEYS) {
    const d = roundDelta(src[key]);
    if (d !== 0) effects[key] = d;
  }
  return {
    id: str(c.id, "choice"),
    label: str(c.label, "Svar"),
    description: str(c.description, ""),
    tone: TONES.has(c.tone) ? c.tone : "balanced",
    effects,
    resultText: strArray(c.resultText)
  };
}

// Normaliser linkedAction til fast skjema.
function normalizeLinkedAction(action) {
  const a = isObject(action) ? action : {};
  return {
    kind: LINKED_ACTION_KINDS.has(a.kind) ? a.kind : "none",
    id: isNonEmptyString(a.id) ? a.id : null,
    label: str(a.label, "")
  };
}

// Only known game dates are persisted; older saves remain undated.
function normalizeMailDate(date) {
  return Number.isSafeInteger(date?.season)&&date.season>0&&Number.isSafeInteger(date?.week)&&date.week>0&&Number.isSafeInteger(date?.day)&&date.day>=1&&date.day<=7
    ? {season:date.season,week:date.week,day:date.day}:null;
}
function mailDateBefore(a,b) {
  return Boolean(a&&b&&a.season===b.season&&(a.week<b.week||(a.week===b.week&&a.day<b.day)));
}
function followupFamily(thread) {
  const match=/^inbox:(medical:load|board:direction|media:pressure):(watch|critical)(?::episode:\d+)?$/.exec(thread.id);
  return match&&thread.type===match[1].split(":")[0]&&!thread.playerId?match[1]:null;
}
// Attach only the actual earlier decision to a new, independently triggered
// mail. A renewed warning does not prove the previous choice caused it.
const PLAYER_DIALOGUE = Object.freeze({
  unused_regular:{opening:"Kan vi snakke om hvordan du ser på rollen min i laget fremover?",responses:{
    review_minutes:"Takk for avklaringen. Vi kan ta en ny prat når du har vurdert kampanalysen.",
    retain_selection:"Jeg har fått med meg planen. Vi kan ta opp rollen igjen når det er nye kampobservasjoner.",
    clarify_squad_role:"Da kan vi avklare hvilke oppgaver jeg skal forberede meg på.",
    promise_minutes_30:"Da regner jeg med minst 30 minutter til sammen i løpet av de neste tre kampene der jeg er tilgjengelig."
  }},
  role_changed:{opening:"Hva vil du at vi skal vurdere etter kampen i den nye rollen?",responses:{
    review_new_role:"Da bruker vi kampobservasjonene til å snakke om den nye rollen.",
    compare_roles:"Da sammenligner vi oppgavene i de to rollene før neste avklaring.",
    keep_options_open:"Da forbereder jeg meg på begge rollealternativene.",
    plan_role_training:"Da har vi et konkret treningsmål. Vi kan vurdere fremgangen når treningen er gjennomført."
  }},
  playing_return:{opening:"Hvordan ønsker du å følge opp spilletiden etter denne kampen?",responses:{
    review_return:"Da vurderer vi kampminuttene og formen før neste avklaring.",
    retain_return_plan:"Jeg har fått med meg at vi foreløpig beholder planen."
  }}
});
function playerRoleChoices(kind) {
  if(kind==="unused_regular")return [
    {id:"review_minutes",label:"Vurder spilletid etter kampanalysen",resultText:["Plan registrert: vurder ny spilletid ut fra form, rolle og kampbehov."]},
    {id:"retain_selection",label:"Behold dagens sportslige prioritering",resultText:["Plan registrert: behold gjeldende prioritering, og vurder nye kampdata."]},
    {id:"clarify_squad_role",label:"Avklar oppgavene i troppen",resultText:["Plan registrert: tydeliggjør arbeidsoppgaver uten å love spilletid."]}
  ];
  if(kind==="role_changed")return [
    {id:"review_new_role",label:"Evaluer den nye rollen",resultText:["Plan registrert: vurder den nye rollen ut fra faktiske kampobservasjoner."]},
    {id:"compare_roles",label:"Sammenlign med tidligere rolle",resultText:["Plan registrert: sammenlign tidligere og ny rolle før et nytt valg."]},
    {id:"keep_options_open",label:"Hold flere rollealternativer åpne",resultText:["Plan registrert: vurder flere roller uten å love en bestemt plass."]}
  ];
  if(kind==="playing_return")return [
    {id:"review_return",label:"Vurder videre spilletid",resultText:["Plan registrert: vurder minutter og form før neste kamp."]},
    {id:"retain_return_plan",label:"Behold gjeldende plan foreløpig",resultText:["Plan registrert: behold planen frem til nye observasjoner."]}
  ];
  return [];
}
// Dialogue belongs to the simulation, not historical quotations or inferred
// emotions. Derive only from an actual player-specific selection report.
export function getPlayerDialogue(thread) {
  if(!thread?.playerId||!thread.playerName||thread.type!=="assistant"||
     !thread.id?.startsWith("inbox:selection:"))return null;
  const script=PLAYER_DIALOGUE[thread.eventKind];
  if(!script)return null;
  const selected=thread.choices?.find(c=>c.id===thread.resolvedChoiceId);
  const voice=thread.personalityVersion===1?personalityDialogue(thread.playerId,thread.eventKind):null;
  const response=selected&&Object.hasOwn(script.responses,selected.id)?script.responses[selected.id]:null;
  const trustLine=thread.trustBand==="strained"?" Jeg vil gjerne se at det vi avtaler faktisk blir fulgt opp.":thread.trustBand==="established"?" Vi har fulgt opp flere slike samtaler tidligere.":thread.trustBand==="developing"?" Vi har fulgt opp en tidligere samtale, og jeg vil gjerne fortsette dialogen.":"";
  const motivationLine=thread.motivationBand==="concerned"?" Jeg vil gjerne finne en vei videre som fungerer for oss begge.":thread.motivationBand==="content"?" Jeg ønsker å bygge videre på den gode perioden.":"";
  const relation=normalizeRelationContext(thread.relationContext);
  const relationLine=relation&&relation.playerId!==thread.playerId?" Jeg har startet flere kamper sammen med "+relation.name+". Det kan være nyttig å vurdere samspillet.":"";
  return {playerId:thread.playerId,name:thread.playerName,opening:script.opening+(voice?" "+voice.opening:"")+trustLine+motivationLine+relationLine,
    response:response&&voice?response+" "+voice.response:response,
    simulated:true};
}
function withPlayerRoleFollowup(candidate,state) {
  if(candidate.type!=="assistant"||!candidate.playerId||!candidate.conversationId||
     !["playing_return","role_changed"].includes(candidate.eventKind))return candidate;
  const date=normalizeMailDate({season:candidate.deliveredSeason,week:candidate.deliveredWeek,day:candidate.deliveredDay});
  if(!date)return candidate;
  const prior=state.threads.filter(t=>t.id!==candidate.id&&t.playerId===candidate.playerId&&
    t.conversationId===candidate.conversationId&&t.type==="assistant"&&t.deliveredSeason===date.season&&
    t.eventKind===(candidate.eventKind==="playing_return"?"unused_regular":"role_changed")&&
    t.resolvedChoiceId&&mailDateBefore(t.resolvedAt,date))
    .sort((a,b)=>b.resolvedAt.week-a.resolvedAt.week||b.resolvedAt.day-a.resolvedAt.day);
  const latest=prior[0];
  if(!latest||prior.some((t,i)=>i>0&&t.resolvedAt.week===latest.resolvedAt.week&&t.resolvedAt.day===latest.resolvedAt.day))return candidate;
  const choice=latest.choices.find(c=>c.id===latest.resolvedChoiceId&&playerRoleChoices(latest.eventKind).some(p=>p.id===c.id));
  if(!choice)return candidate;
  return {...candidate,body:[...candidate.body,"Tidligere valgte du: "+choice.label+". Den nye kampobservasjonen gir grunnlag for å vurdere planen på nytt; den viser ikke hva spilleren tenker om den."],
    sourceSignals:uniqueStrings([...candidate.sourceSignals,"prior-decision:"+latest.id])};
}
function withDecisionFollowup(candidate,state) {
  const family=followupFamily(candidate);
  const date=normalizeMailDate({season:candidate.deliveredSeason,week:candidate.deliveredWeek,day:candidate.deliveredDay});
  if(!family||!date)return candidate;
  const earlier=state.threads.filter(t=>followupFamily(t)===family&&t.resolvedChoiceId&&mailDateBefore(t.resolvedAt,date)&&t.deliveredSeason===date.season)
    .sort((a,b)=>b.resolvedAt.week-a.resolvedAt.week||b.resolvedAt.day-a.resolvedAt.day);
  const prior=earlier[0];
  if(!prior||earlier.some((t,i)=>i>0&&t.resolvedAt.week===prior.resolvedAt.week&&t.resolvedAt.day===prior.resolvedAt.day))return candidate;
  const choice=prior.choices.find(c=>c.id===prior.resolvedChoiceId);
  if(!choice)return candidate;
  return {...candidate,body:[...candidate.body,"Ved forrige avklaring (uke "+prior.resolvedAt.week+", dag "+prior.resolvedAt.day+") valgte du: "+choice.label+". Det nye signalet er registrert uavhengig av dette valget; vurder om planen fortsatt passer."],
    sourceSignals:uniqueStrings([...candidate.sourceSignals,"prior-decision:"+prior.id])};
}

// Normaliser én tråd til fast skjema. Tåler delvis/korrupt input.
function normalizeThread(thread) {
  const t = isObject(thread) ? thread : {};
  return {
    id: str(t.id, ""),
    type: THREAD_TYPES.has(t.type) ? t.type : "admin",
    priority: PRIORITIES.has(t.priority) ? t.priority : "medium",
    title: str(t.title, "Melding"),
    sender: str(t.sender, "Klubbkontoret"),
    summary: str(t.summary, ""),
    body: strArray(t.body),
    createdAtLabel: str(t.createdAtLabel, ""),
    playerId: str(t.playerId, "") || null,
    playerName: str(t.playerName, "") || null,
    personalityVersion: t.personalityVersion === 1 ? 1 : null,
    trustBand: ["strained","neutral","developing","established"].includes(t.trustBand) ? t.trustBand : null,
    motivationBand: ["unknown","concerned","steady","content"].includes(t.motivationBand) ? t.motivationBand : null,
    relationContext: normalizeRelationContext(t.relationContext?.playerId===t.playerId?null:t.relationContext),
    developmentTarget: normalizeDevelopmentTarget(t.developmentTarget),
    conversationId: str(t.conversationId, "") || null,
    eventKind: str(t.eventKind, "") || null,
    milestoneIds: uniqueStrings(t.milestoneIds),
    boardPlayed: Number.isSafeInteger(t.boardPlayed) && t.boardPlayed > 0 ? t.boardPlayed : null,
    deliveredSeason: Number.isSafeInteger(t.deliveredSeason) && t.deliveredSeason > 0 ? t.deliveredSeason : null,
    deliveredWeek: Number.isSafeInteger(t.deliveredWeek) && t.deliveredWeek > 0 ? t.deliveredWeek : null,
    deliveredDay: Number.isSafeInteger(t.deliveredDay) && t.deliveredDay >= 1 && t.deliveredDay <= 7 ? t.deliveredDay : null,
    status: STATUSES.has(t.status) ? t.status : "unread",
    tags: uniqueStrings(t.tags),
    sourceSignals: uniqueStrings(t.sourceSignals),
    linkedAction: normalizeLinkedAction(t.linkedAction),
    choices: asArray(t.choices).map(normalizeChoice),
    effectsPreview: strArray(t.effectsPreview),
    hiddenContextNote: isNonEmptyString(t.hiddenContextNote) ? t.hiddenContextNote : null,
    resolvedChoiceId: isNonEmptyString(t.resolvedChoiceId) ? t.resolvedChoiceId : null,
    resolvedAt: normalizeMailDate(t.resolvedAt)
  };
}

function normalizeHistoryEntry(entry) {
  const e = isObject(entry) ? entry : {};
  return {
    threadId: str(e.threadId, ""),
    choiceId: str(e.choiceId, ""),
    type: str(e.type, ""),
    label: str(e.label, "")
  };
}

// Normaliser en (muligens tom/ufullstendig/korrupt) inbox-state til full v1-form.
// Statuser holdes konsistente med id-listene (arkivert/lest/løst). Trådene
// dedupliseres på id (siste vinner). Deterministisk.
export function normalizeInboxState(state) {
  const src = isObject(state) ? state : {};

  const seenIds = new Set();
  const threads = [];
  for (const raw of asArray(src.threads)) {
    const thread = normalizeThread(raw);
    if (!thread.id || seenIds.has(thread.id)) continue;
    seenIds.add(thread.id);
    threads.push(thread);
  }

  const archivedThreadIds = uniqueStrings(src.archivedThreadIds);
  const readThreadIds = uniqueStrings(src.readThreadIds);
  const resolvedThreadIds = uniqueStrings(src.resolvedThreadIds);

  const archivedSet = new Set(archivedThreadIds);
  const readSet = new Set(readThreadIds);
  const resolvedSet = new Set(resolvedThreadIds);

  // Hold trådstatus konsistent med id-listene. Prioritet: arkivert > løst > lest.
  for (const thread of threads) {
    if (archivedSet.has(thread.id)) thread.status = "archived";
    else if (resolvedSet.has(thread.id)) thread.status = "resolved";
    else if (readSet.has(thread.id) && thread.status === "unread") thread.status = "read";
  }

  return {
    version: VERSION,
    threads,
    archivedThreadIds,
    readThreadIds,
    resolvedThreadIds,
    lastGeneratedContextHash: typeof src.lastGeneratedContextHash === "string"
      ? src.lastGeneratedContextHash
      : null,
    signalEpisodes: Object.fromEntries(Object.entries(isObject(src.signalEpisodes) ? src.signalEpisodes : {}).filter(([id, count]) => id.startsWith("inbox:") && Number.isSafeInteger(count) && count > 0)),
    playerMailObservations: normalizePlayerMailObservations(src.playerMailObservations),
    selectionMailObservations: normalizeSelectionMailObservations(src.selectionMailObservations),
    selectionObservationSeason: Number.isSafeInteger(src.selectionObservationSeason)&&src.selectionObservationSeason>0?src.selectionObservationSeason:null,
    selectionMailMatchIds: uniqueStrings(src.selectionMailMatchIds),
    playerPromises: normalizePlayerPromises(src.playerPromises),
    motivationHistory: normalizeMotivationHistory(src.motivationHistory),
    relationHistory: normalizeRelationHistory(src.relationHistory),
    competitionHistory: normalizeCompetitionHistory(src.competitionHistory),
    playerIntegration: normalizeIntegration(src.playerIntegration),
    recruitmentMail: normalizeRecruitmentMail(src.recruitmentMail),
    tacticalMail: normalizeTacticalMail(src.tacticalMail),
    deliveryEconomy: normalizeDeliveryEconomy(src.deliveryEconomy),
    communicationHistory: normalizeCommunicationHistory(src.communicationHistory),
    staticMailDates: normalizeStaticMailDates(src.staticMailDates),
    archivedStaticMailIds: uniqueStrings(src.archivedStaticMailIds),
    history: asArray(src.history).slice(-HISTORY_LIMIT).map(normalizeHistoryEntry)
  };
}

// ----------------------------------------------------------------------------
// Trådbyggere — fast skjema via makeThread. Hver builder leser konteksten og
// returnerer en lesbar tråd som peker mot en konkret handling.
// ----------------------------------------------------------------------------
function makeThread(partial) {
  return normalizeThread({
    createdAtLabel: "Nå",
    status: "unread",
    ...partial
  });
}

// 2) Medisinsk apparat — reagerer på fatigue/wear/injuryRisk.
export function createInboxThreadFromOffPitchSignal(signal, context) {
  // Generell inngang for et synlig off-pitch-signal. Vi router på kategori til
  // den riktige avsenderen. Returnerer null når signalet ikke gir en tråd.
  const sig = isObject(signal) ? signal : {};
  const op = readOffPitch(context);
  switch (sig.category) {
    case "physical":
    case "injury":
      return buildMedicalThread(op);
    case "boardMedia":
      return buildBoardThread(op) || buildMediaThread(op);
    case "dressingRoom":
    case "mental":
      return buildSquadThread(op);
    case "tacticalClarity":
      return buildAssistantThread(op, context);
    case "pressure":
      return buildMediaThread(op);
    default:
      return null;
  }
}

// Real squad condition, not an inference from global off-pitch fatigue.
// One consolidated report per distinct actionable situation; no hidden stats.
export function buildSquadMedicalThread(context={}) {
  if(!Array.isArray(context.playerConditions) || !Array.isArray(context.activePlayerIds))return null;
  const active=new Set(context.activePlayerIds);
  const players=new Map();
  for(const c of context.playerConditions)if(c?.playerId && active.has(c.playerId))players.set(c.playerId,c);
  const cases=[...players.values()].map(c=>{
    const injured=isInjured(c);
    const returning=!injured && num(c.returnWeeks)>0;
    const overloaded=!injured && num(c.load)>=70;
    const reaction=workloadReaction(c);
    if(!injured&&!returning&&!overloaded&&!reaction.requestsRest)return null;
    const level=injured?"injured":returning?"returning":overloaded?"overloaded":"rest-request";
    return {c,level,reaction,urgent:injured||num(c.load)>=90,
      signature:JSON.stringify([c.playerId,level,injured?num(c.injury.weeksOut):returning?num(c.returnWeeks):num(c.load)>=90?2:1,reaction.requestsRest])};
  }).filter(Boolean).sort((a,b)=>a.c.playerId.localeCompare(b.c.playerId));
  if(!cases.length)return null;
  const week=Math.max(1,Math.trunc(num(context.clubWeek ?? context.week,1)));
  const id="inbox:medical:squad:"+week+":"+(Number.isSafeInteger(context.season)&&context.season>0?"s"+context.season+":":"")+cases.map(c=>encodeURIComponent(c.signature)).join(";");
  const sorted=[...cases].sort((a,b)=>Number(b.urgent)-Number(a.urgent)||Number(isInjured(b.c))-Number(isInjured(a.c))||num(b.c.load)-num(a.c.load)||a.c.playerId.localeCompare(b.c.playerId));
  const injured=cases.filter(x=>x.level==="injured").length;
  const returning=cases.filter(x=>x.level==="returning").length;
  const overloaded=cases.filter(x=>x.level==="overloaded").length;
  const requests=cases.filter(x=>x.reaction.requestsRest).length;
  const summary=[injured?injured+" ute med skade":null,returning?returning+" nylig tilbake":null,overloaded?overloaded+" med høy belastning":null,requests?requests+" ber om avlastning":null].filter(Boolean).join(" · ");
  return makeThread({
    id,type:"medical",priority:cases.some(x=>x.urgent)?"urgent":"high",
    title:"Medisinsk rapport – troppen",sender:"Medisinsk apparat",
    summary,createdAtLabel:"Uke "+week,
    body:[...sorted.map(({c,level,reaction})=>(c.name||c.playerId)+": "+(level==="injured"?
      "Ute i "+num(c.injury.weeksOut)+" uker. "+(c.injury.reason||"Skade")+".":describeCondition(c))+(reaction.requestsRest?" Spilleren ber om avlastning.":"")),
      "Vurder individuell restitusjon, opptrening og rotasjon før neste kamp. Å lese rapporten endrer ikke belastningen."],
    tags:["Medisinsk","Spilleroppfølging"],sourceSignals:["physical"],
    linkedAction:{kind:"rest",label:"Åpne trening"},choices:[]
  });
}

function buildMedicalThread(op) {
  const load = Math.max(op.fatigue, op.wear);
  const critical = load >= 70 || op.injuryRisk >= 65;
  const watch = load >= 52 || op.injuryRisk >= 45;
  if (!critical && !watch) return null;

  const level = critical ? "critical" : "watch";
  const body = critical
    ? [
        "Hei. Belastningsbildet i spillergruppen har nå passert grensen der vi anbefaler en ny vurdering av treningsuka.",
        "Det betyr ikke at en bestemt spiller er skadet. Men høy intensitet og liten restitusjon kan øke risikoen før neste kamp.",
        "Jeg anbefaler at vi beholder de taktiske målene, men vurderer mindre fysisk belastning. Gi meg beskjed om hvilken retning du vil prioritere."
      ]
    : [
        "Hei. Belastningsbildet i troppen er høyere enn vi ønsker før neste økt.",
        "Vi trenger ikke legge om hele programmet ennå. Vurder om vi kan beholde den taktiske delen og redusere belastningen der det er mulig.",
        "Jeg ønsker en avklaring om intensiteten før vi går videre med ukas arbeid."
      ];

  return makeThread({
    id: `inbox:medical:load:${level}`,
    type: "medical",
    priority: critical ? "urgent" : "high",
    title: critical ? "Faresignal fra medisinsk" : "Belastningen krever et valg",
    sender: "Medisinsk apparat",
    summary: critical
      ? "Skadefaren er forhøyet — en pressuke kan bli dyr."
      : "Slitasjen stiger. Hvordan vil du legge opp uka?",
    body,
    tags: ["belastning", "skadefare"],
    sourceSignals: ["physical", "injury"],
    linkedAction: {
      kind: "training_program",
      id: "recovery_prevention",
      label: "Vurder restitusjons- og skadeforebyggingsuke"
    },
    effectsPreview: ["Lett belastning senker slitasje og skadefare, men koster utvikling."],
    choices: [
      {
        id: "ease_load",
        label: "Lett belastningen denne uka",
        description: "Prioriter restitusjon foran intensitet.",
        tone: "safe",
        effects: { fatigue: -12, wear: -10, injuryRisk: -10, morale: 2 },
        resultText: ["Det medisinske apparatet puster lettet ut. Beina blir ferskere til kamp."]
      },
      {
        id: "reduce_intensity",
        label: "Hold planen, men reduser intensitet",
        description: "Behold strukturen, demp belastningen.",
        tone: "balanced",
        effects: { fatigue: -5, wear: -4, injuryRisk: -4 },
        resultText: ["En forsiktig mellomløsning. Slitasjen flater litt ut."]
      },
      {
        id: "take_risk",
        label: "Ta risikoen og kjør hardt",
        description: "Du tror gruppa tåler det.",
        tone: "risky",
        effects: { fatigue: 6, wear: 5, injuryRisk: 8, confidence: 2, hiddenStress: 3 },
        resultText: ["Du satser. Tåler kroppene det, kan det gi en skarpere uke — ellers blir det dyrt."]
      }
    ]
  });
}

// 3) Styret — reagerer på boardPressure/expectationPressure.
function buildBoardThread(op) {
  const critical = op.boardPressure >= 68 || op.expectationPressure >= 72;
  const watch = op.boardPressure >= 58;
  if (!critical && !watch) return null;

  const level = critical ? "critical" : "watch";
  return makeThread({
    id: `inbox:board:direction:${level}`,
    type: "board",
    priority: critical ? "urgent" : "high",
    title: critical ? "Styret vil ha en tydelig retning" : "Styret følger med",
    sender: "Styret",
    summary: critical
      ? "Styret forventer synlig sportslig retning. Hva svarer du?"
      : "Styret ber om et tydelig sportslig bilde.",
    body: critical
      ? [
          "Vi ønsker en avklaring av den sportslige retningen. Forventningspresset rundt klubben er blitt betydelig, og styret trenger en plan det kan stille seg bak.",
          "Vi ber ikke nødvendigvis om et systemskifte. Vi vil vite hva du mener er viktigst å forbedre, og om du trenger tid eller vil prioritere en rask reaksjon.",
          "Gi oss et tydelig svar på hvordan du ønsker å håndtere situasjonen."
        ]
      : ["Styret ønsker en kort sportslig status. Det er registrert økt press på klubben, og vi vil forstå hvordan du vurderer situasjonen.", "Vi ber deg velge hvilken retning du vil kommunisere til styret. Vi forventer ikke en garanti om et bestemt kampresultat."],
    tags: ["styret", "retning"],
    sourceSignals: ["boardMedia", "pressure"],
    linkedAction: { kind: "board", id: null, label: "Møt styret om retningen" },
    effectsPreview: ["Et tydelig svar kan lette styrepresset, men noen svar koster ro senere."],
    choices: [
      {
        id: "explain_plan",
        label: "Forklar langsiktig sportslig plan",
        description: "Stå for retningen og be om tid til å bygge.",
        tone: "balanced",
        effects: { boardPressure: -8, autonomy: 4, expectationPressure: -3 },
        resultText: ["Styret nikker. De gir deg rom så lenge planen er tydelig."]
      },
      {
        id: "promise_reaction",
        label: "Lov umiddelbar reaksjon",
        description: "Du lover rask bedring.",
        tone: "assertive",
        effects: { boardPressure: -12, pressure: 6, expectationPressure: 7, hiddenStress: 5, autonomy: -5 },
        resultText: ["Styret roer seg for nå, men forventningene strammes til. Presset flyttes til neste kamp."]
      },
      {
        id: "ask_for_calm",
        label: "Be om arbeidsro",
        description: "Du ber styret holde igjen.",
        tone: "defensive",
        effects: { boardPressure: -4, autonomy: 6, mediaPressure: 2 },
        resultText: ["Du får litt mer ro internt, men noe av presset siver ut i media."]
      }
    ]
  });
}

// 4) Presse — reagerer på mediaPressure/pressure.
function buildMediaThread(op) {
  const critical = op.mediaPressure >= 64;
  const watch = op.mediaPressure >= 54 || op.pressure >= 64;
  if (!critical && !watch) return null;

  const level = critical ? "critical" : "watch";
  return makeThread({
    id: `inbox:media:pressure:${level}`,
    type: "media",
    priority: critical ? "high" : "medium",
    title: critical ? "Mediepresset rundt laget er høyt" : "Vurdering av mediepresset",
    sender: "Presseansvarlig",
    summary: critical
      ? "Medietrykket er høyt. Hvordan vil du håndtere det?"
      : "Mediepresset gir grunnlag for å vurdere kommunikasjonen.",
    body: critical
      ? [
          "Hei. Mediepresset rundt laget er nå høyt. Jeg vil gjerne avklare hvordan vi håndterer kommunikasjonen før neste offentlige uttalelse.",
          "Vi kan legge ansvaret hos deg, skjerme spillergruppen eller kommunisere tydelige krav til laget. De tre linjene kan påvirke både presset og stemningen internt.",
          "Hvilken kommunikasjonslinje ønsker du at vi følger?"
        ]
      : ["Hei. Mediepresset er merkbart, og jeg anbefaler at vi avklarer klubbens budskap før neste kamp.", "Vi trenger ikke love et resultat. Velg hvem som skal bære ansvaret i kommunikasjonen."],
    tags: ["media", "press"],
    sourceSignals: ["boardMedia", "pressure"],
    linkedAction: { kind: "none", id: null, label: "Håndter mediebildet" },
    effectsPreview: ["Hvor du legger presset, avgjør om gruppa skjermes eller belastes."],
    choices: [
      {
        id: "take_pressure",
        label: "Ta presset selv",
        description: "Du legger trykket på deg som manager.",
        tone: "assertive",
        effects: { mediaPressure: -8, pressure: -4, confidence: 2, hiddenStress: 4 },
        resultText: ["Gruppa skjermes. Du bærer en større mental last selv."]
      },
      {
        id: "shield_squad",
        label: "Skjerme spillergruppen",
        description: "Du verner spillerne for kritikk.",
        tone: "defensive",
        effects: { mediaPressure: -4, cohesion: 4, morale: 3, autonomy: 2 },
        resultText: ["Spillerne kjenner at du står foran dem. Samholdet styrkes."]
      },
      {
        id: "pressure_team",
        label: "Legge press på laget",
        description: "Du krever en reaksjon offentlig.",
        tone: "risky",
        effects: { pressure: 6, roleFrustration: 4, confidence: 3, mediaPressure: -2 },
        resultText: ["Noen tenner på presset, andre kjenner det tungt. Det er et sjansespill."]
      }
    ]
  });
}

// 5) Spillergruppe / garderobe — reagerer på morale/cohesion/roleFrustration/
// hiddenStress.
function buildSquadThread(op) {
  const trigger =
    op.morale <= 40 || op.cohesion <= 40 || op.roleFrustration >= 55 || op.hiddenStress >= 55;
  if (!trigger) return null;

  const severe = op.morale <= 32 || op.roleFrustration >= 62 || op.cohesion <= 32;
  const level = severe ? "strained" : "uneasy";

  // Halvskjult signal — vi sier hva som merkes, ikke det eksakte tallet.
  let summary;
  if (op.roleFrustration >= 55) summary = "Flere virker usikre på rollene sine.";
  else if (op.cohesion <= 40) summary = "Garderoben virker litt splittet for tiden.";
  else summary = "Stemningen i gruppa er flat om dagen.";

  return makeThread({
    id: `inbox:squad:mood:${level}`,
    type: "squad",
    priority: severe ? "high" : "medium",
    title: "Signaler fra garderoben",
    sender: "Lagkaptein",
    summary,
    body: [
      "Hei. Jeg tar kontakt på vegne av spillergruppen. " + summary,
      "Jeg tror vi trenger en tydelig beskjed om hva du forventer av oss. Vi kan snakke om rollene, vurdere et annet system eller fortsette arbeidet med den nåværende planen.",
      "Hva ønsker du at jeg skal formidle til gruppen?"
    ],
    tags: ["garderobe", "roller"],
    sourceSignals: ["dressingRoom", "mental"],
    linkedAction: { kind: "training_focus", id: null, label: "Tydeliggjør roller på trening" },
    effectsPreview: ["En tydelig rolleplan samler gruppa; et brått systemskifte kan forvirre den."],
    hiddenContextNote:
      op.hiddenStress >= 55
        ? "Noe ligger under overflaten som tallene ikke fullt ut forklarer."
        : null,
    choices: [
      {
        id: "clarify_roles",
        label: "Samle gruppa rundt tydelig rolleplan",
        description: "Du forklarer hver spillers oppgave.",
        tone: "balanced",
        effects: { cohesion: 6, roleFrustration: -8, tacticalClarity: 4, morale: 3 },
        resultText: ["Spillerne vet hva som forventes. Roen senker seg i garderoben."]
      },
      {
        id: "switch_system",
        label: "Bytte system raskt",
        description: "Du endrer opplegget for å riste løs.",
        tone: "risky",
        effects: { tacticalClarity: -6, cohesion: -3, roleFrustration: -2, confidence: 2 },
        resultText: ["Et friskt pust for noen, men systemet sitter dårligere en stund."]
      },
      {
        id: "hold_and_train",
        label: "Holde fast og trene mer",
        description: "Du stoler på at arbeid løser det.",
        tone: "safe",
        effects: { cohesion: 3, tacticalClarity: 3, roleFrustration: -3, fatigue: 4 },
        resultText: ["Gruppa graver dypere. Det koster litt friskhet, men gir grep."]
      }
    ]
  });
}

// 1) Assistenttrener — taktisk observasjon, kobler mot oppsett/formasjon/trening.
function buildAssistantThread(op, context) {
  if (op.tacticalClarity > 45) return null;

  const ctx = isObject(context) ? context : {};
  const formationName = str(ctx.formation?.name, "systemet");
  const level = op.tacticalClarity <= 35 ? "low" : "soft";

  return makeThread({
    id: `inbox:assistant:clarity:${level}`,
    type: "assistant",
    priority: level === "low" ? "high" : "medium",
    title: "Assistenttreneren har en observasjon",
    sender: "Assistenttrener",
    summary: `Den taktiske klarheten i ${formationName} trenger oppfølging.`,
    body: [
      `Hei. Den taktiske klarheten i ${formationName} er lavere enn vi ønsker. Vi bør prioritere et konkret rolle- eller samhandlingsproblem i stedet for å endre alt samtidig.`,
      "Jeg foreslår å repetere systemets grunnmønstre. Alternativt kan vi gi spillerne større ansvar, men da må vi akseptere at enkelte relasjoner fortsatt kan være uklare.",
      "Hvordan vil du at vi legger opp arbeidet?"
    ],
    tags: ["taktikk", "klarhet"],
    sourceSignals: ["tacticalClarity"],
    linkedAction: {
      kind: "training_program",
      id: "formation_familiarisation",
      label: "Prioriter formasjonstilvenning"
    },
    effectsPreview: ["Stegvis oppbygging gir klarhet; å stole på spillerne nå gir frihet, men risiko."],
    choices: [
      {
        id: "build_stepwise",
        label: "Bygg opp systemet stegvis",
        description: "Du følger assistentens råd.",
        tone: "balanced",
        effects: { tacticalClarity: 6, cohesion: 3, fatigue: 3 },
        resultText: ["Mønstrene begynner å sitte. Spillerne nøler mindre."]
      },
      {
        id: "trust_players",
        label: "Stol på spillerne nå",
        description: "Du gir gruppa frihet til å løse det selv.",
        tone: "risky",
        effects: { autonomy: 5, tacticalClarity: 2, hiddenStress: 2 },
        resultText: ["Du gir ansvar. Noen vokser på det — andre trenger tydeligere rammer."]
      }
    ]
  });
}

// 6) Trening — peker mot et relevant treningsprogram (gjør programmene spillbare
// gjennom innboksen). Informativ tråd uten valg: handlingen tas i trenings-UI-et.
export function createInboxThreadFromTrainingProgram(program, context) {
  const p = isObject(program) ? program : {};
  const id = str(p.id);
  if (!id) return null;

  const contextBonus = num(p.scoring?.contextBonus, 0);
  const carriesOffPitch = strArray(p.sourceSignals).includes("offPitch");
  // Bare program der off-pitch-konteksten faktisk peker mot dem blir en tråd.
  if (contextBonus <= 0 && !carriesOffPitch) return null;

  const why = strArray(p.recommendedBecause)[0] || str(p.summary, "Konteksten peker mot dette programmet.");

  return makeThread({
    id: `inbox:training:${id}`,
    type: "training",
    priority: "medium",
    title: `Treningsforslag: ${str(p.title, "Ukeprogram")}`,
    sender: "Trenerteamet",
    summary: "Konteksten denne uka peker mot et bestemt treningsprogram.",
    body: [why, "Forslaget er et faglig utgangspunkt — du kan fortsatt lese situasjonen bedre selv."],
    tags: ["trening", "program"],
    sourceSignals: ["offPitch", "training"],
    linkedAction: { kind: "training_program", id, label: `Sett opp uka: ${str(p.title, id)}` },
    effectsPreview: [],
    choices: []
  });
}

// 7) Kampdag — konsekvenstråd etter siste kamp. Knyttes til
// applyMatchdayOffPitchEffects på app-siden; her dramatiseres etterspillet.
export function createInboxThreadFromMatchday(matchdayResult, context) {
  const r = isObject(matchdayResult) ? matchdayResult : {};
  const outcome =
    r.outcome === "win" || r.outcome === "loss" || r.outcome === "draw"
      ? r.outcome
      : (() => {
          const gf = num(r.goalsFor, NaN);
          const ga = num(r.goalsAgainst, NaN);
          if (Number.isFinite(gf) && Number.isFinite(ga)) {
            if (gf > ga) return "win";
            if (gf < ga) return "loss";
            return "draw";
          }
          return null;
        })();
  if (!outcome) return null;

  // Stabil, men kamp-unik nøkkel: lar en ny kamp gi en ny tråd, mens samme kamp
  // ikke dupliseres. Faller tilbake på resultatprofil når ingen id finnes.
  const matchKey = str(r.matchId) || str(r.id) || `${outcome}-${num(r.goalsFor)}-${num(r.goalsAgainst)}-${num(r.week)}`;
  const opponent = str(r.opponentName, str(r.opponent?.name, "motstanderen"));
  const gf = num(r.goalsFor, NaN), ga = num(r.goalsAgainst, NaN);
  const score = Number.isFinite(gf) && Number.isFinite(ga) ? ` (${gf}–${ga})` : "";

  if (outcome === "win") {
    return makeThread({
      id: `inbox:matchday:${matchKey}`,
      type: "matchday",
      priority: "low",
      title: `Etter seieren mot ${opponent}`,
      sender: "Assistenttrener",
      summary: "Seieren løftet stemningen. Hvordan følger du den opp?",
      body: [`Hei. Vi vant mot ${opponent}${score}. Jeg anbefaler at vi anerkjenner resultatet før vi går videre til kampanalysen.`, "Vi kan enten gi spillerne rom til å feire eller allerede nå understreke at vi må holde fast ved arbeidsvanene. Begge tilnærminger har en plass, avhengig av situasjonen i gruppa.", "Hvordan ønsker du å følge opp seieren?"],
      tags: ["kampdag", "seier"],
      sourceSignals: ["matchday"],
      linkedAction: { kind: "match_plan", id: null, label: "Bygg videre på kampplanen" },
      effectsPreview: [],
      choices: [
        {
          id: "stay_humble",
          label: "Hold beina på jorda",
          description: "Du roser, men holder fokus.",
          tone: "balanced",
          effects: { cohesion: 3, tacticalClarity: 2 },
          resultText: ["Gruppa tar med seg seieren uten å miste skjerpingen."]
        },
        {
          id: "celebrate",
          label: "La gruppa nyte det",
          description: "Du gir rom for å feire.",
          tone: "safe",
          effects: { morale: 4, confidence: 3, hiddenStress: -3 },
          resultText: ["Stemningen er på topp. Litt overskudd inn i neste uke."]
        }
      ]
    });
  }

  if (outcome === "loss") {
    return makeThread({
      id: `inbox:matchday:${matchKey}`,
      type: "matchday",
      priority: "high",
      title: `Etter tapet mot ${opponent}`,
      sender: "Assistenttrener",
      summary: "Tapet sitter i gruppa. Hvordan svarer du?",
      body: [
        `Hei. Vi tapte mot ${opponent}${score}. Før vi trekker en sportslig konklusjon bør vi gjennomgå kampanalysen.`,
        "Jeg vil gjerne avklare budskapet til spillergruppen. Du kan ta ansvaret utad, støtte spillerne internt eller stille tydeligere krav.",
        "Det er ikke nødvendig å endre taktikken bare fordi vi tapte. La oss først avgjøre hvordan vi følger opp resultatet."
      ],
      tags: ["kampdag", "tap"],
      sourceSignals: ["matchday"],
      linkedAction: { kind: "match_plan", id: null, label: "Juster kampplanen" },
      effectsPreview: ["Å verne spillerne samler gruppa; å kreve mer kan tenne eller belaste."],
      choices: [
        {
          id: "take_responsibility",
          label: "Ta ansvaret offentlig",
          description: "Du tar støyten utad.",
          tone: "assertive",
          effects: { mediaPressure: -4, boardPressure: -3, confidence: 2, hiddenStress: 4 },
          resultText: ["Du skjermer spillerne, men bærer mer selv."]
        },
        {
          id: "protect_players",
          label: "Verne om spillerne",
          description: "Du samler gruppa internt.",
          tone: "defensive",
          effects: { cohesion: 5, morale: 4, mediaPressure: 1 },
          resultText: ["Spillerne kjenner støtte. Samholdet tåler tapet."]
        },
        {
          id: "demand_more",
          label: "Kreve mer av gruppa",
          description: "Du setter høyere krav.",
          tone: "risky",
          effects: { roleFrustration: 5, confidence: 3, hiddenStress: 3, morale: -2 },
          resultText: ["Et tydelig krav. Noen reiser seg, andre kjenner presset tungt."]
        }
      ]
    });
  }

  // draw
  return makeThread({
    id: `inbox:matchday:${matchKey}`,
    type: "matchday",
    priority: "low",
    title: `Etter uavgjort mot ${opponent}`,
    sender: "Assistenttrener",
    summary: "Kampen endte uavgjort. Kampanalysen gir grunnlag for videre arbeid.",
    body: [`Hei. Kampen mot ${opponent} endte uavgjort${score}. Vi bør se på hvilke situasjoner som ga oss muligheter, og hvor vi eventuelt kunne endret kampbildet.`, "Jeg har ingen beslutning jeg trenger fra deg nå. Bruk kampanalysen før du velger om vi skal justere planen."],
    tags: ["kampdag", "uavgjort"],
    sourceSignals: ["matchday"],
    linkedAction: { kind: "match_plan", id: null, label: "Finjuster kampplanen" },
    effectsPreview: [],
    choices: []
  });
}


function buildStaffIdentityThreads(op, context) {
  const staffIdentity = isObject(context?.staffIdentity) ? context.staffIdentity : null;
  if (!staffIdentity) return [];
  const voices = staffIdentity.staffVoices || {};
  const threads = [];
  if (voices.physio && Math.max(op.fatigue, op.wear, op.injuryRisk) >= 62) {
    threads.push(makeThread({
      id: "inbox:staff:physio:load",
      type: "medical",
      priority: "high",
      title: "Fysio: kroppen tåler ikke alt nå",
      sender: "Fysio",
      summary: "Belastningssignaler gjør harde pressuker mer risikable.",
      body: ["Flere spillere ser tunge ut i bevegelsene.", "Restitusjon er ikke fasit, men risikoen bør veies før en høyintensiv uke."],
      tags: ["stab", "fysio", "slitasje"],
      sourceSignals: ["staff", "fatigue", "injuryRisk"],
      linkedAction: { kind: "training_program", id: "recovery_prevention", label: "Vurder restitusjon" },
      effectsPreview: [],
      choices: []
    }));
  }
  if (!voices.goalkeeperCoach && /build|possession|short/i.test(`${context?.tactic?.buildUp || ""} ${context?.tactic?.tempo || ""}`)) {
    threads.push(makeThread({
      id: "inbox:staff:gk:distribution_gap",
      type: "training",
      priority: "medium",
      title: "Keeperrollen mangler fagstøtte",
      sender: "Trenerteamet",
      summary: "Oppbygging bakfra krever tydelig keeperdistribusjon.",
      body: ["Vi kan bruke keeper som oppspillspunkt, men uten keepertrener blir detaljene mindre presise.", "Se etter History Go-kompetanse som keepertrening eller keeperdistribusjon."],
      tags: ["stab", "keeper", "oppbygging"],
      sourceSignals: ["staff", "tactic"],
      linkedAction: { kind: "training_program", id: "build_from_back", label: "Tren oppbygging bakfra" },
      effectsPreview: [],
      choices: []
    }));
  }
  if (voices.assistant && (num(context?.coachContext?.formationFamiliarity, 50) < 55 || op.tacticalClarity < 48)) {
    threads.push(makeThread({
      id: "inbox:staff:assistant:formation",
      type: "assistant",
      priority: "medium",
      title: "Assistent: systemet trenger repetisjon",
      sender: "Assistenttrener",
      summary: "Formasjon og roller forstås ikke helt likt i gruppa ennå.",
      body: ["Det er ikke sikkert vi skal endre alt.", "En uke med formasjonstilvenning kan gjøre valgene dine tydeligere for spillerne."],
      tags: ["stab", "formasjon", "rollefit"],
      sourceSignals: ["staff", "tacticalClarity"],
      linkedAction: { kind: "training_program", id: "formation_familiarisation", label: "Vurder formasjonstilvenning" },
      effectsPreview: [],
      choices: []
    }));
  }
  return threads.slice(0, 1);
}

// 8) Scouting / History Go — minner om at flere spillere må samles. Muterer
// ALDRI History Go-progresjon og låser ikke opp noe; ren melding.
function buildScoutingThread(context) {
  const ctx = isObject(context) ? context : {};
  const readiness = ctx.availability?.rosterReadiness;
  if (!isObject(readiness)) return null;

  const unlockedCount = num(readiness.unlockedCount, NaN);
  const missing = num(readiness.missingUnlocked, NaN);
  const lacking =
    readiness.hasEnoughUnlocked === false ||
    (Number.isFinite(missing) && missing > 0) ||
    (Number.isFinite(unlockedCount) && unlockedCount < 15);
  if (!lacking) return null;

  return makeThread({
    id: "inbox:scouting:squad_depth",
    type: "scouting",
    priority: "medium",
    title: "Scouting: troppen er for tynn",
    sender: "Scout",
    summary: "Vi mangler spillere for å fylle en komplett tropp.",
    body: [
      "Skal vi tåle en sesong, trenger vi flere spillere i stallen.",
      "Besøk flere sportssteder i History Go for å låse opp nye spillere og stab."
    ],
    tags: ["scouting", "history go"],
    sourceSignals: ["roster"],
    linkedAction: { kind: "none", id: null, label: "Samle flere spillere via History Go" },
    effectsPreview: [],
    choices: []
  });
}

// ----------------------------------------------------------------------------
// Individuelle hendelser er observasjoner av den eksisterende condition-motoren.
// Ikke en ny skade-, form- eller spilletidsmotor. Manglende spillerdata betyr
// aldri friskmelding. En lagret observasjon er bare et leveringsvaktpunkt.
function normalizePlayerMailObservations(value) {
  const seen = new Set();
  return asArray(value).filter(entry => isNonEmptyString(entry?.playerId)).flatMap(entry => {
    if (seen.has(entry.playerId)) return [];
    seen.add(entry.playerId);
    return [{
      playerId: entry.playerId,
      weeksOut: Math.max(0, Math.floor(num(entry.weeksOut))),
      loadBand: ["normal", "high", "critical"].includes(entry.loadBand) ? entry.loadBand : "normal",
      formBand: ["normal", "strong", "weak"].includes(entry.formBand) ? entry.formBand : "normal",
      matchesPlayed: Math.max(0, Math.floor(num(entry.matchesPlayed))),
      sequence: Math.max(0, Math.floor(num(entry.sequence))),
      injurySequence: Math.max(0, Math.floor(num(entry.injurySequence)))
    }];
  });
}

function observePlayerMail(state, context) {
  const prior = new Map(state.playerMailObservations.map(entry => [entry.playerId, entry]));
  const observations = new Map(prior);
  const fresh = [];
  if (!Array.isArray(context?.playerConditions)) return { observations: [...observations.values()], fresh };
  for (const player of context.playerConditions) {
    const id = str(player?.playerId);
    if (!id || !isNonEmptyString(player?.name)) continue;
    const old = observations.get(id);
    // En ufullstendig record kan ikke bevise at en skade er borte.
    const injuryKnown = Object.prototype.hasOwnProperty.call(player, "injury") &&
      (player.injury === null || (isObject(player.injury) && Number.isFinite(player.injury.weeksOut)));
    const weeksOut = injuryKnown ? Math.max(0, Math.floor(num(player.injury?.weeksOut))) : old?.weeksOut || 0;
    const loadKnown = typeof player.load === "number" && Number.isFinite(player.load);
    const loadBand = loadKnown ? (player.load >= 70 ? "critical" : player.load >= 50 ? "high" : "normal") : old?.loadBand || "normal";
    const formKnown = typeof player.form === "number" && Number.isFinite(player.form);
    const formBand = formKnown ? (player.form >= 2 ? "strong" : player.form <= -2 ? "weak" : "normal") : old?.formBand || "normal";
    const matchesPlayed = Math.max(0, Math.floor(num(player.matchesPlayed, old?.matchesPlayed || 0)));
    const next = { playerId: id, weeksOut, loadBand, formBand, matchesPlayed, sequence: old?.sequence || 0, injurySequence: old?.injurySequence || 0 };
    const name = player.name;
    const duration = n => n + (n === 1 ? " uke" : " uker");
    function send(eventKind, title, summary, body, { medical = true, priority = "medium", conversation = "condition" } = {}) {
      next.sequence++;
      const key = "inbox:player:" + encodeURIComponent(id);
      fresh.push(makeThread({
        id: key + ":" + next.sequence,
        playerId: id,
        conversationId: key + ":" + conversation,
        eventKind,
        type: medical ? "medical" : "assistant",
        priority, title, summary, body,
        sender: medical ? "Medisinsk apparat" : "Assistenttrener",
        tags: [medical ? "Spillertilstand" : "Form"],
        sourceSignals: [eventKind],
        linkedAction: { kind: medical ? "training_focus" : "match_plan", id: null, label: medical ? "Se individuell oppfølging" : "Vurder laguttaket" }
      }));
    }
    if (injuryKnown && weeksOut > 0 && (!old || old.weeksOut === 0)) {
      next.injurySequence++;
      send("injury_registered", name + " – registrert skade", "Spilleren har registrert skadefravær på " + duration(weeksOut) + ".", [
        "Hei. " + name + " er registrert skadet i spillerstatusen. Nåværende fraværsestimat er " + duration(weeksOut) + ".",
        player.injury?.reason ? "Registrert grunnlag: " + player.injury.reason + "." : "Det foreligger ingen nærmere registrert skadebeskrivelse.",
        "Jeg anbefaler at du vurderer individuell oppfølging og finner et alternativ i oppstillingen. Ny beskjed kommer dersom fraværsstatusen endrer seg."
      ], { priority: "urgent", conversation: "injury:" + next.injurySequence });
    } else if (injuryKnown && old?.weeksOut > 0 && weeksOut === 0) {
      send("injury_cleared", name + " – skadefraværet er avsluttet", "Spilleren er ikke lenger registrert skadet.", [
        "Hei. Skadefraværet til " + name + " er nå avsluttet i spillerstatusen.",
        "Det betyr at den registrerte skadesperren er borte, men ikke at full kampbelastning automatisk er riktig.",
        "Vurder spillerens nåværende belastning og rollekrav før du bestemmer treningsmengde og kampminutter."
      ], { conversation: "injury:" + next.injurySequence });
    } else if (injuryKnown && old?.weeksOut > 0 && weeksOut > 0 && weeksOut !== old.weeksOut) {
      send(weeksOut < old.weeksOut ? "rehab_progress" : "injury_extended", name + " – oppdatert skadefravær", "Fraværsestimatet er endret til " + duration(weeksOut) + ".", [
        "Hei. Status for " + name + " er endret fra " + duration(old.weeksOut) + " til " + duration(weeksOut) + " registrert fravær.",
        weeksOut < old.weeksOut ? "Fraværsperioden er blitt kortere. Spilleren er fortsatt registrert skadet." : "Fraværsperioden er blitt lengre. Vi må fortsatt planlegge uten spilleren.",
        "Vurder den individuelle planen på nytt. Dette er et oppdatert estimat, ikke en garanti om retur på en bestemt dag."
      ], { priority: weeksOut > old.weeksOut ? "high" : "medium", conversation: "injury:" + next.injurySequence });
    }
    // Belastningsråd og formbrev under aktiv skade undertrykkes.
    if (weeksOut === 0 && !old?.weeksOut && loadKnown && loadBand !== (old?.loadBand || "normal")) {
      const normal = loadBand === "normal";
      if (!normal || old) send(normal ? "load_recovered" : loadBand === "critical" ? "load_critical" : "load_high", name + (normal ? " – belastningen har avtatt" : " – vurder kampminutter"), normal ? "Belastningen er tilbake under varselgrensen." : "Spillerens belastning har passert en varselgrense.", [
        "Hei. Belastningsstatusen til " + name + " har endret seg.",
        normal ? "Spilleren er tilbake under belastningsgrensen. Det gir et bedre utgangspunkt for trening." : "Spilleren har nå et " + (loadBand === "critical" ? "kritisk" : "forhøyet") + " belastningssignal. " + (num(player.consecutiveFullMatches) > 0 ? "Registrert rekke: " + player.consecutiveFullMatches + " fulle kamper." : "Ingen bestemt årsak kan fastslås fra denne statusen alene."),
        "Vurder belastning og planlagte minutter før neste kamp. Dette er et råd, ikke en ny skadebeskjed."
      ], { priority: loadBand === "critical" ? "high" : "medium", conversation: "load" });
    }
    if (weeksOut === 0 && !old?.weeksOut && formKnown && old && matchesPlayed > old.matchesPlayed && formBand !== old.formBand && formBand !== "normal") {
      const strong = formBand === "strong";
      send(strong ? "form_improved" : "form_declined", name + (strong ? " – i storform" : " – svak formutvikling"), "Den registrerte formen har endret seg etter kamp.", [
        "Hei. " + name + " har " + (strong ? "nå kommet i storform" : "nå et tydelig svakt formsignal") + " etter registrert kampdeltakelse.",
        "Formen er midlertidig. Den sier ikke at spillerens underliggende ferdigheter har endret seg.",
        "Vurder rolle, samhandling og kampminutter før du tar stilling til laguttaket."
      ], { medical: false, conversation: "form" });
    }
    observations.set(id, next);
  }
  return { observations: [...observations.values()], fresh };
}

// Utvalgsbrev er avledet fra et ferdigspilt, identifiserbart oppgjør.
// Ingen påstand om at en navngitt spiller er misfornøyd uten individuell evidens.
const REGULAR_STARTS_FOR_MINUTES_MAIL = 6;
const UNUSED_MATCHES_FOR_MINUTES_MAIL = 6;
const MINUTES_MAIL_COOLDOWN_MATCHES = 20;

function normalizeSelectionMailObservations(value) {
  const seen = new Set();
  return asArray(value).filter(row => isNonEmptyString(row?.playerId)).flatMap(row => {
    if (seen.has(row.playerId)) return [];
    seen.add(row.playerId);
    return [{
      playerId: row.playerId,
      startStreak: Math.max(0, Math.floor(num(row.startStreak))),
      unusedStreak: Math.max(0, Math.floor(num(row.unusedStreak))),
      previouslyRegular: row.previouslyRegular === true,
      minutesMailSent: row.minutesMailSent === true,
      lastMinutesMailMatch: Number.isSafeInteger(row.lastMinutesMailMatch) && row.lastMinutesMailMatch > 0 ? row.lastMinutesMailMatch : 0,
      lastRoleId: str(row.lastRoleId),
      lastRoleName: str(row.lastRoleName)
    }];
  });
}

function observeSelectionMail(state, context) {
  const match = context?.matchdayResult;
  const matchId = str(match?.matchId);
  const selection = match?.selectionSnapshot;
  const appearances = match?.appearances;
  const done = state.selectionMailMatchIds;
  const old = state.selectionMailObservations;
  if (!matchId || done.includes(matchId)) return { observations: old, matchIds: done, fresh: [] };
  // Et registrert oppgjør uten fullstendig utvalgsdata bryter rekken. Det kan
  // ikke telle som verken start eller benking, og kan heller ikke knytte
  // sammen to perioder på hver side av et hull i kamphistorikken.
  const unknownMatch = { observations: [], matchIds: [...done, matchId], fresh: [] };
  if (!Array.isArray(selection) || !Array.isArray(appearances) || appearances.length === 0)
    return unknownMatch;
  const prior = new Map(old.map(row => [row.playerId, row]));
  const byPlayer = new Map();
  for (const entry of appearances) {
    if (!isNonEmptyString(entry?.playerId) || typeof entry.minutes !== "number" || !Number.isFinite(entry.minutes) || entry.minutes < 0) continue;
    byPlayer.set(entry.playerId, (byPlayer.get(entry.playerId) || 0) + entry.minutes);
  }
  // En mangelfull kamprapport skal ikke lage benkebrev.
  if (!byPlayer.size || selection.some(row => row?.started === true && !byPlayer.has(row.playerId)))
    return unknownMatch;
  const goals = Array.isArray(match.goals) ? match.goals : [];
  const opponent = str(match.opponentName, "motstanderen");
  const fresh = [], observations = [], seen = new Set();
  for (const p of selection) {
    const id = str(p?.playerId), name = str(p?.name);
    if (!id || !name || seen.has(id) || typeof p.started !== "boolean") continue;
    seen.add(id);
    const prev = prior.get(id);
    const eligible = p.available === true;
    const minutes = byPlayer.get(id) || 0;
    const row = { playerId: id, startStreak: 0, unusedStreak: 0, previouslyRegular: false, minutesMailSent: false, lastMinutesMailMatch: prev?.lastMinutesMailMatch || 0, lastRoleId: "", lastRoleName: "" };
    const role = str(p.roleId), roleName = str(p.roleName);
    if (eligible && p.started && minutes > 0) {
      row.startStreak = (prev?.startStreak || 0) + 1;
      row.previouslyRegular = row.startStreak >= REGULAR_STARTS_FOR_MINUTES_MAIL;
      row.lastRoleId = role;
      row.lastRoleName = roleName;
    } else if (eligible && !p.started) {
      row.previouslyRegular = prev?.previouslyRegular === true;
      row.unusedStreak = minutes === 0 ? (prev?.unusedStreak || 0) + 1 : 0;
      row.minutesMailSent = minutes === 0 && prev?.minutesMailSent === true;
    }
    observations.push(row);
    function send(kind, subject, summary, body, type = "assistant", priority = "medium") {
      const key = "inbox:selection:" + encodeURIComponent(id);
      fresh.push(makeThread({
        id: key + ":" + encodeURIComponent(matchId) + ":" + kind,
        playerId: id, playerName: name, personalityVersion: Object.hasOwn(PLAYER_DIALOGUE,kind) ? 1 : null, conversationId: key + ":" + (["unused_regular", "playing_return"].includes(kind) ? "minutes" : kind === "role_changed" ? "roles" : "performance"),
        developmentTarget:kind==="role_changed"?{roleId:role,roleName}:null,
        eventKind: kind, type, priority, title: subject, summary, body,
        sender: "Assistenttrener",
        tags: ["Kampoppfølging"], sourceSignals: ["matchday", kind],
        choices: playerRoleChoices(kind),
        linkedAction: { kind: "match_plan", id: null, label: "Vurder oppstilling og kampanalyse" }
      }));
    }
    const currentMatchNumber = done.length + 1;
    if (eligible && row.previouslyRegular && row.unusedStreak === UNUSED_MATCHES_FOR_MINUTES_MAIL &&
        (!row.lastMinutesMailMatch || currentMatchNumber - row.lastMinutesMailMatch >= MINUTES_MAIL_COOLDOWN_MATCHES)) {
      row.minutesMailSent = true;
      row.lastMinutesMailMatch = currentMatchNumber;
      send("unused_regular", name + " – spilletid bør avklares", row.unusedStreak + " kamper uten spilletid etter en etablert periode i startelleveren.",
        ["Hei. " + name + " har tidligere vært fast i startelleveren, men har nå vært tilgjengelig uten å få spilletid i " + row.unusedStreak + " registrerte kamper.",
         "Det kan være en riktig sportslig prioritering. Vi vet ikke om spilleren er misfornøyd; jeg anbefaler at vi vurderer hvordan rollen i troppen skal forklares.",
         "Se på alternativer i oppstillingen når det passer. Det er ikke nødvendig å endre laget bare på grunn av denne meldingen."], "assistant", "low");
    }
    if (eligible && minutes >= 30 && prev?.minutesMailSent && prev.unusedStreak >= UNUSED_MATCHES_FOR_MINUTES_MAIL) {
      send("playing_return", name + " – tilbake på banen", "Spilte " + minutes + " minutter mot " + opponent + ".",
        ["Hei. Etter " + prev.unusedStreak + " registrerte kamper uten spilletid fikk " + name + " " + minutes + " minutter mot " + opponent + ".",
         "Det gir oss et nytt grunnlag for å vurdere spillerens rolle i laget, uten at én kamp avgjør alt.",
         "Jeg anbefaler at vi vurderer videre bruk ut fra kampanalysen og spillerens tilstand."], "assistant", "low");
    }
    if (eligible && p.started && minutes > 0 && prev?.startStreak >= 2 && role && roleName && prev.lastRoleId && prev.lastRoleName && role !== prev.lastRoleId) {
      send("role_changed", name + " – ny rolle i kamp", "Registrert rolleendring fra " + prev.lastRoleName + " til " + roleName + ".",
        ["Hei. Mot " + opponent + " startet " + name + " i rollen " + roleName + ", etter å ha startet i " + prev.lastRoleName + " i forrige registrerte kamp.",
         "Det er en reell endring i arbeidsoppgavene. Vi bør vurdere hvordan den nye rollen fungerer sammen med spillerne rundt.",
         "Se kampanalysen før vi velger om rollen skal beholdes. Vi har ikke grunnlag for å anta at spilleren er misfornøyd."]);
    }
    if (minutes <= 0) continue;
    const scored = goals.filter(g => g?.scorerId === id).length;
    const assisted = goals.filter(g => g?.assistId === id).length;
    if (scored >= 2) {
      const hat = scored >= 3;
      send(hat ? "scoring_three" : "scoring_two", name + " – " + scored + " mål mot " + opponent,
        "Registrert målbidrag: " + scored + " mål.",
        ["Hei. " + name + " scoret " + scored + " mål mot " + opponent + " i løpet av " + minutes + " registrerte kampminutter.",
         "Vi bør bruke de faktiske målsituasjonene til å forstå hvordan rollen og lagets samhandling skapte mulighetene.",
         "Resultatet er positivt, men betyr ikke automatisk at vi bør endre spillerens langsiktige rolle."], "assistant", "low");
    } else if (!p.started && scored === 1) {
      send("substitute_goal", name + " – scoring etter innbytte", "Spilleren scoret etter å ha startet utenfor elleveren.",
        ["Hei. " + name + " kom inn mot " + opponent + " og scoret i løpet av " + minutes + " kampminutter.",
         "Det er verdt å vurdere hvilke muligheter som åpnet seg da spilleren kom inn.",
         "Jeg anbefaler å se på innbyttet i kampanalysen før vi vurderer neste laguttak."], "assistant", "low");
    } else if (assisted >= 2) {
      send("multiple_assists", name + " – " + assisted + " målgivende", "Registrerte målgivende mot " + opponent + ": " + assisted + ".",
        ["Hei. " + name + " sto for " + assisted + " registrerte målgivende pasninger mot " + opponent + ".",
         "Se på hvilke bevegelser og relasjoner som gjorde det mulig å skape sjansene.",
         "Det er en god anledning til å evaluere hvordan vi bruker spilleren, uten å trekke konklusjoner fra ett resultat."], "assistant", "low");
    }
  }
  return { observations, matchIds: [...done, matchId], fresh };
}

// Styrets resultatbrev er avledet fra terminlisten og den eksisterende
// sesongdommen. Mailen innfører ingen ny tillits-, kontrakts- eller sparkemotor.
function buildBoardSeasonMail(state, context) {
  const season = context?.boardSeason;
  const key = str(season?.key);
  if (!key) return [];
  const row = season.row;
  const target = season.target;
  const review = season.review;
  const fresh = [];
  const known = new Set(state.threads.map(t => t.id));
  const prefix = "inbox:board:season:" + encodeURIComponent(key) + ":";
  const conversationId = prefix + "correspondence";
  function send(kind, title, summary, body, priority = "medium") {
    const id = prefix + kind;
    if (known.has(id)) return;
    fresh.push(makeThread({ id, conversationId, eventKind: kind, type: "board", sender: "Styret",
      priority, title, summary, body, tags: ["Sesongoppfølging"],
      sourceSignals: ["league", kind], linkedAction: { kind: "board", id: null, label: "Se klubbens sportslige status" }
    }));
  }
  if (review && ["triumph","exceeded","met","below","failed"].includes(review.verdict) &&
      Number.isInteger(review.position) && Number.isInteger(review.target?.targetPosition) &&
      typeof review.points === "number" && Number.isFinite(review.points)) {
    const kind = review.sacked ? "dismissed" : review.warning ? "warning" : review.verdict;
    const titles = { dismissed: "Styrets beslutning om managerstillingen", warning: "Sesongevaluering – formell advarsel",
      triumph: "Gratulerer med seriegullet", exceeded: "Sesongen overgår forventningene",
      met: "Sesongmålet er innfridd", below: "Sesongen endte under forventning", failed: "Sesongmålet er ikke nådd" };
    const closing = { dismissed: "Den registrerte sesongdommen innebærer at samarbeidet avsluttes. Se sesongrapporten for status.",
      warning: "Sesongdommen inneholder en advarsel. Vi forventer en bedring neste sesong.",
      triumph: "Styret takker for arbeidet denne sesongen. Vi tar den videre sportslige planleggingen i forbindelse med neste sesong.",
      exceeded: "Styret er tilfreds med resultatet. Bruk sesongrapporten som grunnlag for videre planlegging.",
      met: "Styret er tilfreds med at det avtalte sportslige målet ble innfridd.",
      below: "Styret ønsker at erfaringene fra sesongrapporten brukes i videre sportslig planlegging.",
      failed: "Styret konstaterer at målet ikke er nådd. Se den registrerte sesongdommen for videre status." };
    send("final-" + kind, titles[kind], review.position + ". plass, " + review.points + " poeng.",
      ["Til manageren.", "Sesongen er avsluttet. Laget endte på " + review.position + ". plass med " + review.points +
       " poeng. Det registrerte målet var topp " + review.target.targetPosition + ".",
       closing[kind], "Med hilsen styret."], review.sacked || review.warning ? "urgent" : "medium");
    return fresh;
  }
  if (season.status !== "active" || !Number.isInteger(row?.played) || row.played < 8 ||
      !Number.isInteger(row.position) || !Number.isInteger(target?.targetPosition) ||
      !Number.isInteger(season.totalMatches) || season.totalMatches < row.played ||
      !Number.isInteger(season.clubCount) || season.clubCount < 2 ||
      !Number.isFinite(row.points) || !Array.isArray(season.results) || season.results.length !== row.played) return fresh;
  const played = row.played;
  // Bare én løpende styremail per åtte spilte kamper, og bare én av hver type
  // per sesong. Sluttdommen omfattes ikke av denne sperren.
  const latest = state.threads.filter(t => t.id.startsWith(prefix) && !t.id.includes(":final-"))
     .reduce((n,t) => Math.max(n, num(t.boardPlayed)), 0);
  if (latest && played - latest < 8) return fresh;
  const recent = season.results.slice(-6);
  const losses = recent.filter(r => r === "loss").length;
  const wins = recent.filter(r => r === "win").length;
  const gap = row.position - target.targetPosition;
  const tableLine = "Etter " + played + " kamper står laget med " + row.points + " poeng på " + row.position + ". plass. Sesongmålet er topp " + target.targetPosition + ".";
  if (gap >= 2 && losses >= 5) {
    send("sustained-setback", "Styret ønsker en sportslig gjennomgang", "Fem eller flere tap i de siste seks kampene, og laget ligger bak målet.",
      ["Til manageren.", tableLine, "Resultatene de siste seks kampene gir grunn til bekymring. Vi ønsker en gjennomgang av den sportslige planen og hvilke tiltak du vurderer.",
       "Vi ber ikke om et løfte om neste kampresultat. Dette er en statusforespørsel, ikke en formell advarsel eller en beslutning om managerstillingen.", "Med hilsen styret."], "high");
  } else if (played >= Math.ceil(season.totalMatches / 2) && gap >= Math.max(3, Math.ceil(season.clubCount / 4))) {
    send("midseason-gap", "Sportslig status mot sesongmålet", "Tabellplasseringen er betydelig bak det registrerte målet.",
      ["Til manageren.", tableLine, "En betydelig del av sesongen er spilt. Avstanden til målet gjør det naturlig å vurdere prioriteringene for resten av sesongen.",
       "Vi ønsker at den videre planen tar utgangspunkt i faktiske kampresultater og troppens situasjon. Sesongen er ennå ikke avgjort.", "Med hilsen styret."], "high");
  } else if (wins >= 5 && gap <= 0) {
    send("strong-run", "Positiv sportslig utvikling", "Minst fem seire i de siste seks kampene, og laget er innenfor målet.",
      ["Til manageren.", tableLine, "Resultatrekken den siste tiden er positiv, med " + wins + " seire i de siste seks kampene.",
       "Styret vil anerkjenne arbeidet. Vi forventer ikke at hver kamp vinnes; fortsett å vurdere laget ut fra situasjonen.", "Med hilsen styret."], "low");
  } else if (known.has(prefix + "sustained-setback") || known.has(prefix + "midseason-gap")) {
    if (gap <= 0 && wins >= 3) send("back-on-target", "Laget er tilbake på målsettingen", "Tabellplasseringen er igjen innenfor sesongmålet.",
      ["Til manageren.", tableLine, "Etter tidligere bekymring er laget nå tilbake innenfor målsettingen. Resultatene de siste kampene viser en bedring.",
       "Vi tar den endelige vurderingen når sesongen er ferdig. Det er ikke nødvendig å svare på denne oppdateringen.", "Med hilsen styret."], "low");
  }
  return fresh.map(t => ({ ...t, boardPlayed: played }));
}

// Ekstern kommunikasjon: resultatbaserte presseråd, ikke konstruerte
// avisartikler, supporterreaksjoner, intervjuer eller tilskuertall.
function buildPublicCommunicationMail(state, context) {
  const season = context?.boardSeason;
  const key = str(season?.key);
  const row = season?.row;
  const results = season?.results;
  const match = context?.matchdayResult;
  if (!key || season.status !== "active" || !Number.isSafeInteger(row?.played) || row.played < 1 ||
      !Array.isArray(results) || results.length !== row.played ||
      !results.every(result => ["win","draw","loss"].includes(result))) return [];
  const prefix = "inbox:public:" + encodeURIComponent(key) + ":";
  const known = state.threads.filter(t => t.id.startsWith(prefix));
  const existingKinds = new Set(known.map(t => t.eventKind));
  const latest = known.reduce((max,t) => Math.max(max, num(t.boardPlayed)), 0);
  const played = row.played;
  if (latest && played - latest < 6) return [];
  const boardPrefix = "inbox:board:season:" + encodeURIComponent(key) + ":";
  if (state.threads.some(t => t.id.startsWith(boardPrefix) && t.boardPlayed === played)) return [];
  // Ved sportslig krise prioriteres styrets statusbrev fremfor parallelle
  // presseråd. Ved reelt høyt mediepress finnes allerede en responsmotor.
  const op = readOffPitch(context);
  if (op.mediaPressure >= 64) return [];
  const last = results.at(-1);
  const recent = results.slice(-6);
  const winCount = recent.filter(result => result === "win").length;
  const lossCount = recent.filter(result => result === "loss").length;
  const opponent = str(match?.opponentName);
  const gf = match?.goalsFor, ga = match?.goalsAgainst;
  // Kun ligakampen som faktisk hører til den observerte serierunden.
  const scoreKnown = match?.leagueRound === played && match?.leagueSeasonKey === key &&
    Boolean(opponent) && Number.isInteger(gf) && gf >= 0 && Number.isInteger(ga) && ga >= 0 &&
    (gf > ga ? "win" : gf < ga ? "loss" : "draw") === last;
  function make(kind, title, summary, body, fanFacing = false) {
    if (existingKinds.has(kind)) return null;
    return makeThread({
      id: prefix + kind, conversationId: prefix + "correspondence", eventKind: kind,
      type: "media", sender: "Presseansvarlig", priority: "low", title, summary,
      boardPlayed: played, body, tags: [fanFacing ? "Supporterkommunikasjon" : "Presse"],
      sourceSignals: ["league", kind], linkedAction: { kind: "none", id: null, label: "" }
    });
  }
  const candidates = [];
  if (scoreKnown && gf - ga >= 4) candidates.push(make("big-win", "Kommunikasjon etter storseieren",
    "Seier " + gf + "–" + ga + " mot " + opponent + ".",
    ["Hei. Kampen mot " + opponent + " endte " + gf + "–" + ga + " til oss.",
     "Det er et resultat som egner seg for en kort klubboppdatering. Vi kan fremheve lagets prestasjon uten å love at slike resultater blir normalen.",
     "Jeg anbefaler en nøktern, positiv omtale. Du trenger ikke svare på denne mailen."], true));
  if (scoreKnown && ga - gf >= 4) candidates.push(make("big-loss", "Kommunikasjon etter et klart tap",
    "Tap " + gf + "–" + ga + " mot " + opponent + ".",
    ["Hei. Vi tapte " + gf + "–" + ga + " mot " + opponent + ".",
     "Hvis klubben omtaler kampen, bør vi anerkjenne resultatet og unngå å utpeke enkeltspillere som ansvarlige.",
     "En kort status er tilstrekkelig. Det foreligger ingen registrert presseforespørsel som krever et svar fra deg."]));
  if (played >= 6 && winCount === 6) candidates.push(make("six-wins", "Seks seire på rad",
    "Laget har vunnet seks seriekamper på rad.",
    ["Hei. Terminlisten viser nå seks seire på rad.",
     "Det gir oss et konkret sportslig holdepunkt i kommunikasjonen med supporterne. Vi bør likevel være forsiktige med å love et bestemt sluttresultat.",
     "Jeg anbefaler å fremheve arbeidet som er gjort, fremfor å skape nye forventninger."], true));
  if (played >= 8 && results.slice(-8).every(result => result !== "loss")) candidates.push(make("eight-unbeaten", "Åtte seriekamper uten tap",
    "Laget har spilt åtte seriekamper uten å tape.",
    ["Hei. Laget har nå åtte registrerte seriekamper uten tap.",
     "Dette kan være verdt å nevne i klubbens kommunikasjon. En ubeseiret rekke betyr ikke nødvendigvis at alle kampene har vært gode.",
     "Hold den sportslige vurderingen adskilt fra den positive resultatstatistikken."], true));
  if (played >= 6 && recent.every(result => result !== "win") && lossCount >= 3 &&
      op.mediaPressure < 54 && (!Number.isFinite(season.target?.targetPosition) || row.position <= season.target.targetPosition + 1)) candidates.push(make("winless-run", "Kommunikasjon i en resultatmessig motbakke",
    "Seks seriekamper uten seier.",
    ["Hei. Vi har ikke vunnet noen av de siste seks seriekampene.",
     "Hvis vi skal omtale utviklingen utad, bør vi være tydelige på resultatene og samtidig forklare hva klubben arbeider med.",
     "Unngå garantier om neste kamp. Jeg foreslår at vi holder kommunikasjonen rolig."]));
  if (last === "win" && played >= 7 && results.slice(-7,-1).every(result => result !== "win")) candidates.push(make("winless-ended", "Første seier etter en lengre periode",
    "Laget vant etter minst seks seriekamper uten seier.",
    ["Hei. Den siste seriekampen endte med seier etter seks kamper uten seier.",
     "Dette er et faktisk vendepunkt i resultatrekken, men det er for tidlig å konkludere med at alle problemene er løst.",
     "Vi kan anerkjenne resultatet i en kort klubboppdatering uten å overdrive betydningen."], true));
  const selected = candidates.find(Boolean);
  return selected ? [selected] : [];
}

// Speiding leser faktisk tilgang og valgt tropp, ikke legacy-signeringer.
// Første observasjon etablerer bare en baseline. Ingen retroaktiv masseutsending.
function normalizeRecruitmentMail(value) {
  if (!isObject(value) || !isNonEmptyString(value.key)) return null;
  return {
    key: value.key, sequence: Math.max(0, Math.floor(num(value.sequence))),
    poolIds: uniqueStrings(value.poolIds), seenPoolIds: uniqueStrings(value.seenPoolIds),
    squadIds: uniqueStrings(value.squadIds), keeperCount: Math.max(0, Math.floor(num(value.keeperCount))),
    keeperAlert: value.keeperAlert === true, depthAlert: value.depthAlert === true,
    lastPoolWeek: Math.max(0, Math.floor(num(value.lastPoolWeek))),
    lastDepthWeek: Math.max(0, Math.floor(num(value.lastDepthWeek))),
    lastKeeperWeek: Math.max(0, Math.floor(num(value.lastKeeperWeek)))
  };
}

function observeRecruitmentMail(state, context) {
  const input = context?.recruitment;
  const old = state.recruitmentMail;
  if (!isObject(input) || !isNonEmptyString(input.key) ||
      !Array.isArray(input.pool) || !Array.isArray(input.squad) ||
      !Number.isSafeInteger(input.minSquad) || input.minSquad < 1 ||
      !Number.isSafeInteger(context?.week) || context.week < 1)
    return { snapshot: old, fresh: [] };
  const valid = p => isNonEmptyString(p?.id) && isNonEmptyString(p?.name) && Array.isArray(p.naturalPositions);
  if (!input.pool.every(valid) || !input.squad.every(valid)) return { snapshot: old, fresh: [] };
  const pool = new Map(input.pool.map(p => [p.id, p]));
  const squad = new Map(input.squad.map(p => [p.id, p]));
  if ([...squad.keys()].some(id => !pool.has(id))) return { snapshot: old, fresh: [] };
  const keeperCount = [...squad.values()].filter(p => p.naturalPositions.includes("GK")).length;
  const next = {
    key: input.key, sequence: old?.key === input.key ? old.sequence : 0,
    poolIds: [...pool.keys()].sort(), seenPoolIds: [...pool.keys()].sort(),
    squadIds: [...squad.keys()].sort(), keeperCount, keeperAlert: false, depthAlert: false,
    lastPoolWeek: 0, lastDepthWeek: 0, lastKeeperWeek: 0
  };
  if (!old || old.key !== input.key) return { snapshot: next, fresh: [] };
  next.seenPoolIds = uniqueStrings([...old.seenPoolIds, ...next.poolIds]).sort();
  next.keeperAlert = old.keeperAlert;
  next.depthAlert = old.depthAlert;
  next.lastPoolWeek = old.lastPoolWeek;
  next.lastDepthWeek = old.lastDepthWeek;
  next.lastKeeperWeek = old.lastKeeperWeek;
  const fresh = [];
  const prefix = "inbox:recruitment:" + encodeURIComponent(input.key) + ":";
  function send(kind, title, summary, body, priority = "low", type = "scouting") {
    next.sequence++;
    fresh.push(makeThread({ id: prefix + next.sequence, conversationId: prefix + "correspondence",
      eventKind: kind, title, summary, body, priority, type, sender: type === "admin" ? "Klubbadministrasjonen" : "Speideransvarlig",
      tags: ["Tropp og spillerpool"], sourceSignals: [kind], linkedAction: { kind: "none", id: null, label: "" }
    }));
  }
  const added = [...pool.values()].filter(p => !old.seenPoolIds.includes(p.id) && !squad.has(p.id));
  const week = context.week;
  if (added.length && (!old.lastPoolWeek || week - old.lastPoolWeek >= 2)) {
    const names = added.slice(0, 5).map(p => p.name).join(", ");
    const availableKeepers = added.filter(p => p.naturalPositions.includes("GK"));
    const detail = availableKeepers.length && keeperCount < 2
      ? "Blant de nye spillerne finnes en naturlig keeper. Det kan være verdt å vurdere med dagens keeperdekning."
      : "Spillerne er tilgjengelige for vurdering, men er ikke automatisk tatt inn i troppen.";
    send(availableKeepers.length && keeperCount < 2 ? "pool-keeper-option" : "pool-expanded",
      "Nye spillere tilgjengelig for vurdering", added.length + " nye spillere utenfor valgt tropp.",
      ["Hei. Spillerpoolen har fått " + added.length + " nye tilgjengelige spillere: " + names + (added.length > 5 ? " og flere." : "."),
       detail, "Se spillerprofilene hvis du ønsker å gjøre endringer. Ingen kontrakt, overgang eller signering er registrert gjennom denne meldingen."]);
    next.lastPoolWeek = week;
  }
  // Bare et reelt tap av keeperdekning utløser råd. En eksisterende mangel
  // ved oppstart eller et vanlig bytte mellom to spillere lager ingen mail.
  if (old.keeperCount >= 2 && keeperCount < 2 && (!old.lastKeeperWeek || week - old.lastKeeperWeek >= 2)) {
    send("keeper-cover-lost", "Keeperdekningen er redusert",
      keeperCount === 0 ? "Troppen har ingen registrerte naturlige keepere." : "Troppen har én registrert naturlig keeper.",
      ["Hei. Etter endringen i den valgte troppen har vi " + keeperCount + " spillere med keeper som naturlig posisjon.",
       "Jeg anbefaler å vurdere dekning for keeperrollen før neste kamp. Dette sier ikke at andre spillere er ute av stand til å spille der.",
       "Se hvilke alternativer som faktisk er tilgjengelige i spillerpoolen."], keeperCount === 0 ? "high" : "medium");
    next.keeperAlert = true;
    next.lastKeeperWeek = week;
  } else if (old.keeperAlert && keeperCount >= 2) {
    if (week > old.lastKeeperWeek) send("keeper-cover-restored", "Keeperdekningen er gjenopprettet", "Minst to naturlige keepere er nå i troppen.",
      ["Hei. Etter endringen i troppen er keeperdekningen igjen på minst to naturlige keepere.",
       "Det gir flere alternativer ved rotasjon og fravær. Det er fortsatt du som velger hvem som starter."], "low");
    next.keeperAlert = false;
  }
  const fellBelow = old.squadIds.length >= input.minSquad && squad.size < input.minSquad;
  const restored = old.depthAlert && squad.size >= input.minSquad;
  if (fellBelow && (!old.lastDepthWeek || week - old.lastDepthWeek >= 2)) {
    send("squad-below-minimum", "Troppen er under minimumskravet", squad.size + " av " + input.minSquad + " spillere.",
      ["Hei. Den valgte troppen er nå redusert til " + squad.size + " spillere. Spillets registrerte minimum er " + input.minSquad + ".",
       "Se om det finnes aktuelle alternativer i spillerpoolen før neste kamp. Dette er en statusbeskjed, ikke et forslag om å hente en bestemt spiller."], "high", "admin");
    next.depthAlert = true;
    next.lastDepthWeek = week;
  } else if (restored) {
    if (week > old.lastDepthWeek) send("squad-minimum-restored", "Troppen oppfyller antallskravet igjen", squad.size + " spillere i valgt tropp.",
      ["Hei. Den valgte troppen oppfyller igjen minimumskravet på " + input.minSquad + " spillere.",
       "Det betyr ikke nødvendigvis at alle kampklarhetskrav er oppfylt. Oppstilling, roller og benk må fortsatt kontrolleres."], "low", "admin");
    next.depthAlert = false;
  }
  return { snapshot: next, fresh };
}

// Direkte kvittering fra fullført trening eller faktisk stabsansettelse.
// Dette kalles fra handlingen som skriver den sportslige tilstanden, ikke
// fra en render eller fra valg av en fremtidig økt.
export function recordStaffTrainingMail(inboxState, event) {
  const state = normalizeInboxState(inboxState);
  if (!isObject(event) || !isNonEmptyString(event.scope) ||
      !Number.isSafeInteger(event.week) || event.week < 1) return state;
  const prefix = "inbox:staff-training:" + encodeURIComponent(event.scope) + ":";
  const known = new Set(state.threads.map(t => t.id));
  const fresh = [];
  const day = event.day >= 1 && event.day <= 7 && Number.isSafeInteger(event.day) ? event.day : null;
  function send(id, kind, title, summary, body, type = "training", sender = "Trenerteamet", tags = []) {
    if (known.has(id)) return;
    known.add(id);
    fresh.push(makeThread({ id, conversationId: prefix + kind, eventKind: kind, type, sender,
      priority: "low", title, summary, body, tags: type === "training" ? ["Individuell trening"] : [], milestoneIds: tags, sourceSignals: [kind],
      linkedAction: { kind: "none", id: null, label: "" },
      deliveredWeek: event.week, deliveredDay: day,
      createdAtLabel: day ? "Uke " + event.week + ", dag " + day : "Uke " + event.week }));
  }
  if (event.kind === "staff_hired") {
    if (!isNonEmptyString(event.staffId) || !isNonEmptyString(event.staffName)) return state;
    send(prefix + "hire:" + encodeURIComponent(event.staffId), "staff-hired",
      event.staffName + " er lagt til i trenerstaben", "Stabsendringen er registrert.",
      ["Hei. " + event.staffName + " er nå registrert i klubbens ansatte stab.",
       event.roleLabel ? "Registrert rolle: " + event.roleLabel + "." : "Den aktuelle rollefordelingen finner du i stabsoversikten.",
       "Du kan se hvilken faglig kompetanse som er tilgjengelig i klubben. Eventuelle effekter på treningen følger den eksisterende treningsmotoren."],
      "admin", "Klubbadministrasjonen");
  } else if (event.kind === "training_completed") {
    const labels = { role_established: "Etablert i rollen", role_mastered: "Svært godt kjent med rollen",
      weakness_improved: "Merkbar fremgang i målrettet arbeid", weakness_resolved: "Arbeidet har nådd øvre milepæl" };
    const achievements = [];
    const seen = new Set();
    for (const m of asArray(event.milestones)) {
      if (!["role","weakness"].includes(m?.type) || !isNonEmptyString(m.playerId) ||
          !isNonEmptyString(m.playerName) || !isNonEmptyString(m.targetId) ||
          !isNonEmptyString(m.targetName) || !Number.isFinite(m.before) || !Number.isFinite(m.after) ||
          m.before < 0 || m.after > 100 || m.after <= m.before) continue;
      const threshold = m.type === "role" ? 55 : 50;
      const upper = m.before < 80 && m.after >= 80;
      if (!upper && !(m.before < threshold && m.after >= threshold)) continue;
      const kind = m.type === "role" ? (upper ? "role_mastered" : "role_established") : (upper ? "weakness_resolved" : "weakness_improved");
      const key = "milestone:" + encodeURIComponent(m.playerId) + ":" + m.type + ":" + encodeURIComponent(m.targetId) + ":" + kind;
      if (seen.has(key) || state.threads.some(t => t.id.startsWith(prefix) && t.milestoneIds.includes(key))) continue;
      seen.add(key);
      achievements.push({ ...m, kind, key });
    }
    // Alle milepæler fra samme fullførte uke samles i én rapport.
    if (achievements.length) {
      const first = achievements[0];
      const title = achievements.length === 1 ? first.playerName + " – " + labels[first.kind].toLowerCase() : "Individuell trening – nye milepæler";
      const body = ["Hei. Den gjennomførte individuelle treningen har nå gitt følgende registrerte milepæler:",
        ...achievements.map(m => m.playerName + ": " + m.targetName + " – " + labels[m.kind].toLowerCase() + "."),
        "Dette er fremgang i det konkrete treningsarbeidet, ikke en generell økning av spillerens ferdighetsnivå. Vurder hvordan arbeidet kan tas i bruk i kamp.",
        "Du trenger ikke svare på denne rapporten."];
      send(prefix + "week:" + encodeURIComponent(str(event.season, "legacy")) + ":" + event.week, achievements.length === 1 ? first.kind : "training-milestones",
        title, achievements.length + " registrerte treningsmilepæler.", body, "training", "Trenerteamet", achievements.map(m => m.key));
    }
  }
  for(const plan of completedDevelopmentPlans(state.threads,event)){
    const id=prefix+"development:"+encodeURIComponent(plan.planId);
    if(known.has(id))continue;
    known.add(id);
    fresh.push(makeThread({id,type:"training",priority:"low",sender:"Trenerteamet",playerId:plan.playerId,playerName:plan.playerName,conversationId:"inbox:selection:"+encodeURIComponent(plan.playerId)+":roles",eventKind:"development-followup",title:plan.playerName+" – avtalt rolletrening fulgt opp",summary:"Registrert fremgang i "+plan.roleName+".",body:["Det avtalte utviklingsmålet er fulgt opp gjennom individuell rolletrening.","Rollefortrolighet: "+plan.before+" → "+plan.after+".","Vurder den videre bruken i kamp. Dette er ikke en generell ferdighetsøkning."],sourceSignals:["development-plan:"+plan.planId],tags:["Individuell trening"],deliveredSeason:plan.date.season,deliveredWeek:plan.date.week,deliveredDay:plan.date.day,createdAtLabel:"Uke "+plan.date.week+", dag "+plan.date.day}));
  }
  return fresh.length ? normalizeInboxState({ ...state, threads: [...state.threads, ...fresh] }) : state;
}

// Taktiske rapporter leser kun sluttført, registrert ligakamp. De er et
// faglig tillegg til kampanalysen, ikke en ny beregning av kampens utfall.
function normalizeTacticalMail(value) {
  if (!isObject(value) || !isNonEmptyString(value.key)) return null;
  return { key: value.key, lastRound: Math.max(0, Math.floor(num(value.lastRound))),
    lastMailRound: Math.max(0, Math.floor(num(value.lastMailRound))),
    weakMetric: str(value.weakMetric), weakStreak: Math.max(0, Math.floor(num(value.weakStreak))),
    weakFormation: str(value.weakFormation), sentKinds: uniqueStrings(value.sentKinds) };
}

function observeTacticalMail(state, context) {
  const old = state.tacticalMail;
  const season = context?.boardSeason, match = context?.matchdayResult;
  const key = str(season?.key);
  const round = season?.row?.played;
  if (!key || !Number.isSafeInteger(round) || round < 1 || !isNonEmptyString(match?.matchId) ||
      match.leagueSeasonKey !== key || match.leagueRound !== round ||
      !Number.isSafeInteger(context?.week) || match.week !== context.week ||
      !isNonEmptyString(match.opponentName) || !isObject(match.tacticalEvidence))
    return { snapshot: old, fresh: [] };
  const previous = old?.key === key ? old : null;
  if (previous && round <= previous.lastRound) return { snapshot: old, fresh: [] };
  const e = match.tacticalEvidence;
  const dimensions = { balanceScore: "balansen mellom lagdelene", restDefenseScore: "restforsvaret",
    pressScore: "presset", buildUpScore: "oppbyggingsspillet", widthScore: "breddespillet",
    depthScore: "bakromsspillet", relationshipScore: "rollerelasjonene", roleFitAverage: "rolleforståelsen" };
  const metric = Object.hasOwn(dimensions, e.weakMetric) && Number.isFinite(e.weakMetricValue) && e.weakMetricValue >= 0 && e.weakMetricValue < 50 ? e.weakMetric : "";
  const formation = str(e.formationId);
  const consecutive = previous?.lastRound === round - 1;
  const sameWeakness = consecutive && metric && formation && metric === previous.weakMetric && formation === previous.weakFormation;
  const next = { key, lastRound: round, lastMailRound: previous?.lastMailRound || 0,
    weakMetric: metric, weakFormation: formation, weakStreak: metric && formation ? (sameWeakness ? previous.weakStreak + 1 : 1) : 0,
    sentKinds: previous?.sentKinds || [] };
  const fresh = [];
  if (next.lastMailRound && round - next.lastMailRound < 5) return { snapshot: next, fresh };
  // Prioriter eksisterende krisehenvendelser. Ikke gi en ny valgbasert mail.
  if (readOffPitch(context).mediaPressure >= 64) return { snapshot: next, fresh };
  const opponent = match.opponentName;
  const prefix = "inbox:tactical:" + encodeURIComponent(key) + ":";
  function send(kind, title, summary, body) {
    if (next.sentKinds.includes(kind)) return false;
    next.sentKinds = [...next.sentKinds, kind];
    next.lastMailRound = round;
    fresh.push(makeThread({ id: prefix + kind, conversationId: prefix + "analysis", eventKind: kind,
      type: "assistant", sender: "Assistenttrener", priority: "low", title, summary, body,
      tags: ["Kampanalyse"], sourceSignals: ["completed_match", kind],
      linkedAction: { kind: "match_plan", id: null, label: "Se kampanalyse" } }));
    return true;
  }
  const xg = e.shotXg;
  // Bare summen av faktisk simulerte skudd; opportunity budget er ikke skudd-xG.
  const xgKnown = Number.isFinite(xg?.for) && xg.for >= 0 && Number.isFinite(xg?.against) && xg.against >= 0;
  const gf = match.goalsFor, ga = match.goalsAgainst;
  const scoreKnown = Number.isInteger(gf) && gf >= 0 && Number.isInteger(ga) && ga >= 0;
  const decisions = asArray(e.decisions).filter(d => isNonEmptyString(d?.optionLabel) && ["positive","negative","neutral"].includes(d.tone));
  const pos = decisions.filter(d => d.tone === "positive");
  const neg = decisions.filter(d => d.tone === "negative");
  const changes = asArray(e.planChanges).filter(c => isNonEmptyString(c?.fromPlanName) && isNonEmptyString(c?.toPlanName) && Number.isFinite(c.improvement));
  const strongChange = changes.find(c => c.improvement >= 0.35 && c.tone === "positive");
  const weakChange = changes.find(c => c.improvement <= -0.35 && c.tone === "negative");
  if (next.weakStreak >= 3 && send("recurring-" + metric, "Gjentakende taktisk vurdering: " + dimensions[metric],
    "Samme svakeste profilområde i " + next.weakStreak + " kamper med samme formasjon.",
    ["Hei. Kampanalysens taktiske profil har pekt ut " + dimensions[metric] + " som det svakeste området i " + next.weakStreak + " registrerte kamper med samme formasjon.",
     "Det er en modellvurdering, ikke dokumentasjon på at dette området forårsaket tap eller bestemte enkelthendelser.",
     "Jeg anbefaler å sammenholde profilen med kampforløpet før du velger et eventuelt treningsfokus."])) return { snapshot: next, fresh };
  if (strongChange && send("plan-improved", "Planendringen mot " + opponent,
    "Kampmotoren vurderte den nye planen som klart bedre tilpasset.",
    ["Hei. Mot " + opponent + " endret du kampplanen fra " + strongChange.fromPlanName + " til " + strongChange.toPlanName + ".",
     "Den registrerte modellvurderingen er positiv: den nye planen passet situasjonen bedre. Det betyr ikke nødvendigvis at planendringen alene avgjorde resultatet.",
     "Jeg anbefaler at vi tar vare på begrunnelsen for grepet til lignende kampsituasjoner."])) return { snapshot: next, fresh };
  if (weakChange && send("plan-weakened", "Vurdering av omleggingen mot " + opponent,
    "Kampmotoren vurderte den nye planen som klart dårligere tilpasset.",
    ["Hei. Mot " + opponent + " la du om fra " + weakChange.fromPlanName + " til " + weakChange.toPlanName + ".",
     "Kampmotorens vurdering av tilpasningen var negativ. Det er verdt å se på situasjonen da du byttet, fremfor å trekke en generell konklusjon om systemet.",
     "Se kampanalysen før du bestemmer om grepet bør brukes igjen."])) return { snapshot: next, fresh };
  if (xgKnown && scoreKnown && gf < ga && xg.for - xg.against >= 1.5 && send("shot-quality-loss", "Resultatet og sjansekvaliteten spriker",
    "Tap til tross for klart høyere registrert skudd-xG.",
    ["Hei. Vi tapte mot " + opponent + ", men summen av de registrerte skuddenes forventede mål var klart høyere for oss.",
     "Det gir grunn til å skille mellom kampresultatet og kvaliteten på skuddmulighetene. Tallene alene forteller ikke hvorfor vi tapte.",
     "Se gjennom avslutningene før du vurderer store taktiske endringer."])) return { snapshot: next, fresh };
  if (xgKnown && scoreKnown && gf > ga && xg.against - xg.for >= 1.5 && send("shot-quality-win", "Seieren bør vurderes i lys av sjansene",
    "Seier til tross for klart lavere registrert skudd-xG.",
    ["Hei. Vi vant mot " + opponent + ", men motstanderen hadde klart høyere samlet skudd-xG.",
     "Resultatet er positivt. Samtidig bør vi undersøke hvilke skuddmuligheter motstanderen fikk, uten å anta at én bestemt taktisk svakhet var årsaken.",
     "Jeg anbefaler en gjennomgang av kampanalysen før neste oppgjør."])) return { snapshot: next, fresh };
  if (decisions.length >= 3 && pos.length >= 3 && send("decisions-positive", "Managergrepene mot " + opponent,
    "Minst tre managergrep fikk positiv vurdering i kampmotoren.",
    ["Hei. Kampmotoren vurderte disse grepene positivt: " + pos.map(d => d.optionLabel).join(", ") + ".",
     "Det er verdt å sammenligne situasjonene som utløste grepene. En positiv modellvurdering er ikke en garanti for samme effekt neste gang.",
     "Bruk dette som faglig grunnlag, ikke som en fast oppskrift."])) return { snapshot: next, fresh };
  if (decisions.length >= 3 && neg.length >= 3 && send("decisions-negative", "Gjennomgang av managergrepene",
    "Minst tre managergrep fikk negativ vurdering i kampmotoren.",
    ["Hei. Mot " + opponent + " fikk følgende grep negativ vurdering: " + neg.map(d => d.optionLabel).join(", ") + ".",
     "Jeg anbefaler å se på kampbildet ved hvert valg. Vi bør ikke anta at grepene alene forklarer sluttresultatet.",
     "Det er ikke nødvendig å svare på denne rapporten."])) return { snapshot: next, fresh };
  if (e.trainingHelped === true && isNonEmptyString(e.trainingName)) send("training-transfer", "Treningsfokuset ble relevant i kamp",
    "Kampmotoren registrerte støtte fra valgt treningsfokus.",
    ["Hei. Det valgte treningsfokuset «" + e.trainingName + "» ga registrert støtte i en relevant kamphendelse mot " + opponent + ".",
     "Dette er en konkret kobling mellom treningen og kampmotorens vurdering. Det betyr ikke at hele kampresultatet kan tilskrives treningen.",
     "Vi kan ta med erfaringen når vi velger neste treningsfokus."]);
  return { snapshot: next, fresh };
}

// Kontekstgenerering — bygger alle relevante tråder for gjeldende kontekst.
// Deterministisk: lik kontekst gir byte-identiske tråder i fast rekkefølge.
// ----------------------------------------------------------------------------
export function createInboxThreads(context) {
  const ctx = isObject(context) ? context : {};
  const op = readOffPitch(ctx);
  const threads = [];
  const push = (thread) => {
    if (thread) threads.push(thread);
  };

  // Fast rekkefølge → determinisme. Kampdag først (ferskt etterspill), så de
  // kontekstuelle bekymringene, så de informative trådene.
  if (isObject(ctx.matchdayResult)) push(createInboxThreadFromMatchday(ctx.matchdayResult, ctx));
  push(buildSquadMedicalThread(ctx));
  push(buildMedicalThread(op));
  push(buildBoardThread(op));
  push(buildMediaThread(op));
  push(buildSquadThread(op));
  push(buildAssistantThread(op, ctx));
  buildStaffIdentityThreads(op, ctx).forEach(push);

  // Treningsforslag: ta den mest off-pitch-relevante (om noen) som tråd.
  const programs = asArray(ctx.trainingPrograms);
  for (const program of programs) {
    const thread = createInboxThreadFromTrainingProgram(program, ctx);
    if (thread) {
      push(thread);
      break; // én treningstråd per kontekst — ikke spam.
    }
  }

  if (!ctx.recruitment) push(buildScoutingThread(ctx));

  return threads;
}

// Deterministisk kontekst-hash fra trådkandidatene (type + trigger + nivå via
// id-ene). Brukes til å unngå unødig regenerering når ingenting vesentlig endres.
function computeContextHash(candidates) {
  return asArray(candidates)
    .map((t) => t.id)
    .sort()
    .join("|");
}

// Slå sammen ferske kandidater inn i en eksisterende inbox-state uten å
// duplisere. En tråd legges bare til hvis id-en ikke allerede er kjent (aktiv,
// lest, løst eller arkivert). Arkiverte/leste/løste tråder bevares. Returnerer
// ny, normalisert state. Deterministisk.
// Den aktive ligainnboksen bruker en sparsom leveringspolicy. De rene
// scenariobyggerne beholdes for andre spillmoduser og faglige arbeidsflater.
function normalizeDeliveryEconomy(value) {
  const entries = Object.entries(isObject(value) ? value : {});
  return Object.fromEntries(entries.filter(([key,v]) =>
    ["medical","board","media","squad","assistant","matchday"].includes(key) && isObject(v))
    .map(([key,v]) => [key,{ active: v.active === true, lastWeek: Math.max(0,Math.floor(num(v.lastWeek))),
      severity: Math.max(0,Math.min(2,Math.floor(num(v.severity)))), lastRound: Math.max(0,Math.floor(num(v.lastRound))),
      seasonKey: str(v.seasonKey) }]));
}

function selectEconomicalCandidates(state, context, candidates) {
  const week = context?.week;
  if (context?.mailEconomy !== true || !Number.isSafeInteger(week) || week < 1)
    return { candidates, economy: state.deliveryEconomy, superseded: [] };
  const economy = normalizeDeliveryEconomy(state.deliveryEconomy);
  const output = candidates.filter(t=>t.id.startsWith("inbox:medical:squad:")), superseded = [];
  const families = ["medical","board","media","squad","assistant"];
  for (const family of families) {
    const candidate = candidates.find(t => t.type === family && t.choices.length > 0);
    const old = economy[family] || { active:false,lastWeek:0,severity:0,lastRound:0,seasonKey:"" };
    if (!candidate) {
      economy[family] = { ...old, active:false, severity:0 };
      continue;
    }
    const severity = candidate.priority === "urgent" || /:critical$|:strained$|:low$/.test(candidate.id) ? 2 : 1;
    const priorOpen = state.threads.filter(t => t.type === family && t.choices.length &&
      (t.status === "unread" || t.status === "read") && t.id.startsWith("inbox:" + family + ":"));
    const escalation = severity === 2 && old.severity < 2;
    const cooldown = family === "medical" ? 2 : 4;
    const urgentEscalation = escalation && candidate.priority === "urgent" && !priorOpen.some(t => t.priority === "urgent");
    const allowed = (!old.active && (!old.lastWeek || week - old.lastWeek >= cooldown) && !priorOpen.length)
      || urgentEscalation || (escalation && (!old.lastWeek || week > old.lastWeek) && !priorOpen.length);
    if (urgentEscalation) superseded.push(...priorOpen.map(t => t.id));
    economy[family] = { ...old, active:true, severity: Math.max(old.active ? old.severity : 0,severity),
      lastWeek: allowed ? week : old.lastWeek };
    if (allowed) output.push(candidate);
  }
  // Rutineoppfølgingen finnes allerede i kampanalysen. Behold et faktisk
  // valg om reaksjon kun ved et særlig resultat eller vedvarende motgang.
  const match = context.matchdayResult, season = context.boardSeason;
  const round = season?.row?.played, key = str(season?.key);
  const candidate = candidates.find(t => t.type === "matchday");
  if (candidate && key && Number.isSafeInteger(round) && round > 0 &&
      match?.leagueSeasonKey === key && match.leagueRound === round && match.week === week &&
      Number.isInteger(match.goalsFor) && Number.isInteger(match.goalsAgainst)) {
    const old = economy.matchday?.seasonKey === key ? economy.matchday : {lastRound:0};
    const recent = asArray(season.results).slice(-3);
    const exceptional = Math.abs(match.goalsFor-match.goalsAgainst)>=4 ||
      (recent.length===3 && recent.every(r=>r==="loss"));
    if (exceptional && candidate.choices.length && (!old.lastRound || round-old.lastRound>=6)) {
      output.push(candidate);
      economy.matchday = {active:false,lastWeek:week,severity:0,lastRound:round,seasonKey:key};
    }
  }
  // Forslag til treningsprogram og stabsråd er allerede synlige i sine
  // arbeidsflater. Ingen parallell mail om samme generelle tilstand.
  return { candidates:output, economy, superseded };
}

export function integrateInboxThreads(inboxState, context) {
  const state = normalizeInboxState(inboxState);
  const rawCandidates = createInboxThreads({ ...context, existingInboxState: state });
  const delivery = selectEconomicalCandidates(state, context, rawCandidates);
  const candidates = delivery.candidates;
  const contextHash = computeContextHash(rawCandidates);

  const known = new Set([
    ...state.threads.map((t) => t.id),
    ...state.archivedThreadIds,
    ...state.resolvedThreadIds,
    ...state.readThreadIds
  ]);

  // En vedvarende bekymring er én episode. Etter at den har opphørt kan en
  // ny terskelpassering gi ny mail; samme kamp-ID er derimot aldri en ny kamp.
  const previous = new Set((state.lastGeneratedContextHash || "").split("|").filter(Boolean));
  const signalEpisodes = { ...state.signalEpisodes };
  const playerMail = observePlayerMail(state, context);
  const selectionSeason=context?.mailEconomy===true&&Number.isSafeInteger(context?.season)&&context.season>0?context.season:null;
  const newSelectionSeason=selectionSeason!==null&&state.selectionObservationSeason!==null&&selectionSeason>state.selectionObservationSeason;
  const oldSelectionSeason=selectionSeason!==null&&state.selectionObservationSeason!==null&&selectionSeason<state.selectionObservationSeason;
  const selectionMail=oldSelectionSeason?{observations:state.selectionMailObservations,matchIds:state.selectionMailMatchIds,fresh:[]}:observeSelectionMail(newSelectionSeason?{...state,selectionMailObservations:[]}:state,context);
  const recruitmentMail = observeRecruitmentMail(state, context);
  const tacticalMail = observeTacticalMail(state, context);
  const fresh = [];
  const deliveredWeek = Number.isSafeInteger(context?.week) && context.week > 0 ? context.week : null;
  const deliveredDay = { analysis: 1, inbox: 2, training: 3, match_prep: 5, matchday: 6, review: 7 }[context?.phase] || null;
  const promiseDate=normalizeMailDate({season:context?.season,week:deliveredWeek,day:deliveredDay});
  const promiseUpdate=advancePlayerPromises(state.playerPromises, state.selectionMailMatchIds.includes(context?.matchdayResult?.matchId)?null:context?.matchdayResult,promiseDate);
  const motivationHistory=observeMotivationHistory(state.motivationHistory,state.selectionMailMatchIds.includes(context?.matchdayResult?.matchId)?null:context?.matchdayResult,promiseDate);
  const relationHistory=observeRelationHistory(state.relationHistory,state.selectionMailMatchIds.includes(context?.matchdayResult?.matchId)?null:context?.matchdayResult,promiseDate);
  const competitionHistory=observeCompetitionHistory(state.competitionHistory,state.selectionMailMatchIds.includes(context?.matchdayResult?.matchId)?null:context?.matchdayResult,promiseDate);
  const playerIntegration=observeIntegration(state.playerIntegration,context?.recruitment,promiseDate);
  const currentSquad=context?.recruitment?.squad;
  const validCurrentSquad=Boolean(playerIntegration&&promiseDate&&playerIntegration.key===context?.recruitment?.key&&Array.isArray(currentSquad)&&Array.isArray(context.recruitment.pool)&&currentSquad.every(p=>isNonEmptyString(p?.id)&&isNonEmptyString(p?.name)&&context.recruitment.pool.some(q=>q?.id===p.id))&&new Set(currentSquad.map(p=>p.id)).size===currentSquad.length&&currentSquad.length===playerIntegration.squadIds.length&&currentSquad.every(p=>playerIntegration.squadIds.includes(p.id))&&playerIntegration.date.season===promiseDate.season&&playerIntegration.date.week===promiseDate.week&&playerIntegration.date.day===promiseDate.day);
  const integration=validCurrentSquad?integrationLines(integrationReport(playerIntegration,competitionHistory,promiseDate)):[];
  const stamp = (candidate) => ({ ...candidate, deliveredSeason: Number.isSafeInteger(context?.season) && context.season > 0 ? context.season : null, deliveredWeek, deliveredDay, createdAtLabel: deliveredWeek && deliveredDay ? `Uke ${deliveredWeek}, dag ${deliveredDay}` : candidate.createdAtLabel });
  for (const candidate of candidates) {
    const baseId = candidate.id;
    if (!baseId) continue;
    // The actual squad medical report is a factual, read-only snapshot.
    // Keep existing decision-mail economy and episode rules for other threads.
    if(baseId.startsWith("inbox:medical:squad:")){
      if(!known.has(baseId))fresh.push(stamp(candidate));
      continue;
    }
    let count = signalEpisodes[baseId] || (known.has(baseId) ? 1 : 0);
    if (candidate.type === "matchday") {
      if (count || known.has(baseId)) {
        signalEpisodes[baseId] = 1;
        continue;
      }
      signalEpisodes[baseId] = 1;
      fresh.push(stamp(candidate));
      continue;
    }
    if (context?.mailEconomy !== true && count && (previous.has(baseId) || state.lastGeneratedContextHash === null)) {
      signalEpisodes[baseId] = count;
      continue;
    }
    count += 1;
    signalEpisodes[baseId] = count;
    const id = count === 1 ? baseId : baseId + ":episode:" + count;
    if (!known.has(id)) {
      const report=withDecisionFollowup(stamp({ ...candidate, id }),state);
      const group=report.type==="squad"&&report.id.startsWith("inbox:squad:mood:")?getGroupDynamics(relationHistory,promiseDate):null;
      const leadership=group?leadershipReport(getLeadershipContext(relationHistory,promiseDate,context?.captainId)):[];
      const onboarding=report.type==="squad"&&report.id.startsWith("inbox:squad:mood:")?integration:[];
      const collective=report.type==="squad"&&report.id.startsWith("inbox:squad:mood:")&&validCurrentSquad?collectiveReport(summarizeCollectiveMotivation(currentSquad,motivationHistory,state.threads,promiseUpdate.promises,promiseDate)):[];
      fresh.push(group||onboarding.length||collective.length?{...report,body:[...report.body,...groupReport(group),...leadership,...onboarding,...collective],sourceSignals:uniqueStrings([...report.sourceSignals,...(group?["observed-lineup-continuity"]:[]),...(leadership.length?["observed-leadership-context"]:[]),...(onboarding.length?["observed-squad-integration"]:[]),...(collective.length?["simulated-collective-motivation"]:[])])}:report);
    }
  }

  fresh.push(...playerMail.fresh.filter(candidate => !known.has(candidate.id)).map(stamp));
  fresh.push(...selectionMail.fresh.filter(candidate => !known.has(candidate.id)).map(candidate=>{
    const stamped=withPlayerRoleFollowup(stamp(candidate),state);
    if(stamped.personalityVersion!==1)return stamped;
    const date={season:stamped.deliveredSeason,week:stamped.deliveredWeek,day:stamped.deliveredDay};
    const trust=getPlayerTrust(state.threads,stamped.playerId,date);
    const adjustment=promiseTrustAdjustment(promiseUpdate.promises,stamped.playerId,date,getSimulatedPersonality(stamped.playerId)?.traits.patience);
    const score=(trust?.score??50)+adjustment;
    const band=!trust?null:score<50?"strained":score>=65?"established":score>50?"developing":"neutral";
    const canPromise=stamped.eventKind==="unused_regular"&&context?.mailEconomy===true&&promiseDate&&!promiseUpdate.promises.some(p=>p.playerId===stamped.playerId&&p.status==="active"&&p.opened.season===promiseDate.season);
    const choices=canPromise?[...stamped.choices,normalizeChoice({id:"promise_minutes_30",label:"Lov minst 30 minutter totalt i de neste tre tilgjengelige kampene",resultText:["Spilletidsløfte registrert. Skadefravær teller ikke."]})]:[...stamped.choices];
    if(stamped.eventKind==="role_changed"&&context?.mailEconomy===true&&promiseDate&&stamped.developmentTarget)choices.push(normalizeChoice({id:"plan_role_training",label:"Avtal individuell rolletrening: "+stamped.developmentTarget.roleName,resultText:["Utviklingsmål registrert. Velg og gjennomfør rolletreningen i den ordinære treningsplanen."]}));
    const motivation=getPlayerMotivation(motivationHistory,stamped.playerId,date,getSimulatedPersonality(stamped.playerId)?.traits,score);
    const relationContext=stamped.eventKind==="role_changed"?getRelationContext(relationHistory,stamped.playerId,date):null;
    const competition=stamped.eventKind==="unused_regular"?competitionReport(getPositionCompetition(competitionHistory,stamped.playerId,date)):[];
    const career=context?.mailEconomy===true?careerMemoryLines(playerCareerMemory(state.threads,promiseUpdate.promises,stamped.playerId,date)):[];
    return {...stamped,choices,trustBand:band,motivationBand:motivation?.band || null,relationContext,body:[...stamped.body,...competition,...career],sourceSignals:uniqueStrings([...stamped.sourceSignals,...(competition.length?["observed-role-competition"]:[]),...(career.length?["player-career-memory"]:[])])};
  }));
  for(const p of promiseUpdate.settled){
    const id="inbox:promise:"+p.id;
    if(known.has(id))continue;
    const minutes=p.observations.reduce((sum,o)=>sum+o.minutes,0);
    const fulfilled=p.status==="fulfilled";
    fresh.push(stamp(makeThread({id,type:"assistant",sender:"Assistenttrener",priority:"medium",playerId:p.playerId,playerName:p.playerName,conversationId:"inbox:selection:"+encodeURIComponent(p.playerId)+":minutes",eventKind:fulfilled?"promise_fulfilled":"promise_broken",title:p.playerName+(fulfilled?" – spilletidsløftet er oppfylt":" – spilletidsløftet er brutt"),summary:"Registrert "+minutes+" av 30 lovede minutter.",body:["Løftet gjaldt de neste tre tilgjengelige kampene.","Registrert "+minutes+" minutter i "+p.observations.length+" tellende kamper.",fulfilled?"Løftet er oppfylt.":"Fristen er utløpt uten at løftet ble oppfylt."],sourceSignals:["player-promise:"+p.id]})));
  }
  fresh.push(...recruitmentMail.fresh.filter(candidate => !known.has(candidate.id)).map(stamp));
  const boardMail = buildBoardSeasonMail(state, context);
  fresh.push(...boardMail.map(stamp));
  // Ikke send en ekstra kommunikasjonsmail samtidig med styrets nye brev.
  const publicMail = boardMail.length ? [] : buildPublicCommunicationMail(state, context);
  fresh.push(...publicMail.map(stamp));
  // Velg én ekstra rapport per runde fra styre, presse og analyse.
  if (!boardMail.length && !publicMail.length) fresh.push(...tacticalMail.fresh.map(stamp));
  // Retire unanswered player plans only on a later dated observation in the same season and conversation.
  const retired = state.threads.filter(t => t.type === "assistant" && t.playerId && t.conversationId &&
    t.choices.length && !t.resolvedChoiceId && ["unread","read"].includes(t.status) &&
    fresh.some(m => m.type === "assistant" && m.playerId === t.playerId && m.conversationId === t.conversationId &&
      mailDateBefore(normalizeMailDate({season:t.deliveredSeason,week:t.deliveredWeek,day:t.deliveredDay}),
        normalizeMailDate({season:m.deliveredSeason,week:m.deliveredWeek,day:m.deliveredDay})) &&
      ((t.eventKind === "unused_regular" && m.eventKind === "playing_return") ||
       (t.eventKind === "role_changed" && m.eventKind === "role_changed")))).map(t => t.id);
  const currentMedical=new Set(rawCandidates.filter(t=>t.id.startsWith("inbox:medical:squad:")).map(t=>t.id));
  const obsoleteMedical=Array.isArray(context?.playerConditions)&&Array.isArray(context?.activePlayerIds)
    ? state.threads.filter(t=>t.id.startsWith("inbox:medical:squad:")&&!currentMedical.has(t.id)).map(t=>t.id):[];
  const expiredChoices=context?.mailEconomy===true?obsoletePlayerChoices(state.threads,promiseDate):[];
  const superseded = uniqueStrings([...delivery.superseded, ...retired,...obsoleteMedical,...expiredChoices]);
  return {
    ...state,
    threads: [...state.threads.map(t => superseded.includes(t.id) ? { ...t, status: "archived" } : t), ...fresh],
    archivedThreadIds: uniqueStrings([...state.archivedThreadIds, ...superseded]),
    playerMailObservations: playerMail.observations,
    selectionMailObservations: selectionMail.observations,
    selectionObservationSeason: oldSelectionSeason?state.selectionObservationSeason:selectionSeason??state.selectionObservationSeason,
    selectionMailMatchIds: selectionMail.matchIds,
    playerPromises: promiseUpdate.promises,
    motivationHistory,
    relationHistory,
    competitionHistory,
    playerIntegration,
    recruitmentMail: recruitmentMail.snapshot,
    tacticalMail: (boardMail.length || publicMail.length) && tacticalMail.fresh.length ? { ...tacticalMail.snapshot, lastMailRound: state.tacticalMail?.key === tacticalMail.snapshot.key ? state.tacticalMail.lastMailRound : 0, sentKinds: state.tacticalMail?.key === tacticalMail.snapshot.key ? state.tacticalMail.sentKinds : [] } : tacticalMail.snapshot,
    signalEpisodes,
    deliveryEconomy: delivery.economy,
    lastGeneratedContextHash: contextHash
  };
}

// ----------------------------------------------------------------------------
// Valg & statusendringer — alle returnerer ny, normalisert state.
// ----------------------------------------------------------------------------

// Ta et valg i en tråd. Returnerer { inboxState, offPitchEvent, thread, choice }.
// offPitchEvent er klar til å sendes til off-pitch-motorens applyOffPitchEvent
// (eller null hvis valget ikke fantes / ikke har effekt). Tråden markeres som
// lest og løst, og valget legges i history. Deterministisk; input muteres ikke.
export function applyInboxChoice(inboxState, threadId, choiceId, context) {
  const state = normalizeInboxState(inboxState);
  const thread = state.threads.find((t) => t.id === threadId) || null;
  const choice = thread ? thread.choices.find((c) => c.id === choiceId) || null : null;

  if (!thread || !choice || thread.status === "resolved" || thread.status === "archived" || state.resolvedThreadIds.includes(threadId)) {
    return { inboxState: state, offPitchEvent: null, thread: null, choice: null };
  }

  if(obsoletePlayerChoices([thread],context?.decisionDate).length)return {inboxState:state,offPitchEvent:null,thread:null,choice:null};
  if(choice.id==="plan_role_training"){
    const date=normalizeMailDate(context?.decisionDate),delivered=normalizeMailDate({season:thread.deliveredSeason,week:thread.deliveredWeek,day:thread.deliveredDay});
    if(!date||!delivered||date.season!==delivered.season||mailDateBefore(date,delivered)||!thread.developmentTarget)return {inboxState:state,offPitchEvent:null,thread:null,choice:null};
  }
  const promises=choice.id==="promise_minutes_30"?openPlayerPromise(state.playerPromises,thread,context?.decisionDate):state.playerPromises;
  if(!promises)return {inboxState:state,offPitchEvent:null,thread:null,choice:null};
  const hasEffects = Object.keys(choice.effects).length > 0;
  const offPitchEvent = hasEffects
    ? {
        id: `inbox:${thread.id}:${choice.id}`,
        type: THREAD_TYPE_TO_EVENT_TYPE[thread.type] || "private",
        title: thread.title,
        description: choice.label,
        effects: { ...choice.effects }
      }
    : null;

  const threads = state.threads.map((t) =>
    t.id === thread.id ? { ...t, status: "resolved", resolvedChoiceId: choice.id, resolvedAt:normalizeMailDate(context?.decisionDate) } : t
  );

  const readThreadIds = uniqueStrings([...state.readThreadIds, thread.id]);
  const resolvedThreadIds = uniqueStrings([...state.resolvedThreadIds, thread.id]);
  const history = [
    ...state.history,
    { threadId: thread.id, choiceId: choice.id, type: thread.type, label: choice.label }
  ].slice(-HISTORY_LIMIT);

  return {
    inboxState: normalizeInboxState({ ...state, threads, readThreadIds, resolvedThreadIds, history, playerPromises:promises }),
    offPitchEvent,
    thread,
    choice
  };
}

// Arkiver en tråd (flytt til arkivet). Tråden beholdes i state.threads, men
// markeres arkivert via archivedThreadIds. Returnerer ny state.
export function archiveInboxThread(inboxState, threadId) {
  const state = normalizeInboxState(inboxState);
  if (!isNonEmptyString(threadId) || !state.threads.some((t) => t.id === threadId)) {
    return state;
  }
  return normalizeInboxState({
    ...state,
    archivedThreadIds: uniqueStrings([...state.archivedThreadIds, threadId])
  });
}

// Marker en tråd som lest. Returnerer ny state.
export function markInboxThreadRead(inboxState, threadId) {
  const state = normalizeInboxState(inboxState);
  if (!isNonEmptyString(threadId) || !state.threads.some((t) => t.id === threadId)) {
    return state;
  }
  return normalizeInboxState({
    ...state,
    readThreadIds: uniqueStrings([...state.readThreadIds, threadId])
  });
}

// Read-only mail index. An explicit archive is different from simply reading.
export function buildMailboxIndex(inboxState, staticRows = []) {
  const state = normalizeInboxState(inboxState);
  const groups = new Map();
  for (const [index, message] of state.threads.entries()) {
    const id = message.conversationId || message.id;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push({ message, index });
  }
  const rows = [...groups.entries()].map(([id, entries]) => {
    entries.sort((a,b) => (a.message.deliveredSeason || 0) - (b.message.deliveredSeason || 0) || (a.message.deliveredWeek || 0) - (b.message.deliveredWeek || 0) ||
      (a.message.deliveredDay || 0) - (b.message.deliveredDay || 0) || a.index-b.index);
    const messages = entries.map(e=>e.message);
    const latest = messages.at(-1);
    const active = messages.filter(m=>m.status!=="archived");
    const unread = active.filter(m=>m.status==="unread").length;
    const pending = active.filter(m=>m.status!=="resolved" && m.choices.length>0).length;
    return { id:"event:"+id, kind:"event", messageIds:messages.map(m=>m.id), sender:latest.sender,
      subject:latest.title, preview:latest.summary, week:latest.deliveredWeek, day:latest.deliveredDay, season:latest.deliveredSeason,
      unread,pending, archived:active.length===0, order:entries.at(-1).index,
      searchText:messages.flatMap(m=>[m.sender,m.title,m.summary,...m.body]).join(" ") };
  });
  for (const [order,m] of state.communicationHistory.entries()) {
    rows.push({id:"generated:"+m.id,kind:"generated",messageIds:[m.id],sender:m.sender?.name||"Klubbkontoret",subject:m.subject,preview:m.preview,week:m.deliveredWeek,day:m.dayIndex,season:m.season,unread:m.isRead?0:1,pending:0,archived:m.archived,order,searchText:[m.subject,m.preview,...m.body].join(" ")});
  }
  for (const [order,row] of asArray(staticRows).entries()) {
    if (!isNonEmptyString(row?.id)) continue;
    rows.push({...row,id:"static:"+row.id,kind:"static",order,week:row.week||null,day:row.day||null});
  }
  return rows.sort((a,b)=>(b.season||0)-(a.season||0)||(b.week||0)-(a.week||0)||(b.day||0)-(a.day||0)||b.order-a.order||a.id.localeCompare(b.id));
}
export function filterMailboxIndex(rows, folder="inbox", query="") {
  const fold = value=>String(value||"").normalize("NFKC").toLocaleLowerCase("nb-NO");
  const terms=fold(query).trim().split(/\s+/).filter(Boolean);
  return asArray(rows).filter(row=>{
    if (folder==="inbox" && row.archived) return false;
    if (folder==="archive" && !row.archived) return false;
    if (folder==="unread" && (row.archived||!row.unread)) return false;
    if (folder==="reply" && (row.archived||!row.pending)) return false;
    const haystack=fold([row.sender,row.subject,row.preview,row.searchText].join(" "));
    return terms.every(term=>haystack.includes(term));
  });
}

// ----------------------------------------------------------------------------
// Lesere
// ----------------------------------------------------------------------------

// Aktive tråder: alt som ikke er arkivert. Sortert etter prioritet (urgent
// først), deretter trådens egen rekkefølge — deterministisk.
const PRIORITY_RANK = { urgent: 3, high: 2, medium: 1, low: 0 };

export function getActiveInboxThreads(inboxState) {
  const state = normalizeInboxState(inboxState);
  const archived = new Set(state.archivedThreadIds);
  return state.threads
    .map((thread, index) => ({ thread, index }))
    .filter(({ thread }) => !archived.has(thread.id))
    .sort((a, b) => {
      const pr = (PRIORITY_RANK[b.thread.priority] || 0) - (PRIORITY_RANK[a.thread.priority] || 0);
      return pr !== 0 ? pr : a.index - b.index;
    })
    .map(({ thread }) => thread);
}

export function getArchivedInboxThreads(inboxState) {
  const state = normalizeInboxState(inboxState);
  const archived = new Set(state.archivedThreadIds);
  return state.threads.filter((thread) => archived.has(thread.id));
}

// Antall uleste aktive tråder (verken lest, løst eller arkivert).
export function getUnreadInboxCount(inboxState) {
  return getActiveInboxThreads(inboxState).filter((thread) => thread.status === "unread").length;
}

// Kort sammendrag av innboksens puls — for «Klubbens puls»-tellere og rapport.
export function summarizeInboxPulse(inboxState) {
  const state = normalizeInboxState(inboxState);
  const active = getActiveInboxThreads(state);
  const archived = getArchivedInboxThreads(state);
  const unread = active.filter((t) => t.status === "unread");

  const byType = {};
  for (const thread of active) {
    byType[thread.type] = (byType[thread.type] || 0) + 1;
  }

  const top =
    unread
      .slice()
      .sort((a, b) => (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0))[0] || null;

  let headline;
  if (unread.length === 0) {
    headline = "Innboksen er rolig akkurat nå.";
  } else if (top && (top.priority === "urgent" || top.priority === "high")) {
    headline = top.summary || top.title;
  } else {
    headline = `${unread.length} ${unread.length === 1 ? "tråd venter" : "tråder venter"} på et svar.`;
  }

  return {
    unread: unread.length,
    active: active.length,
    archived: archived.length,
    byType,
    topPriority: top ? top.priority : null,
    headline
  };
}
