import { buildMailSenderProfile, buildMailReportAttachments, buildPriorMailContext } from "../src/football-mail-report-presentation.js";
import assert from "node:assert/strict";
import { createManagerWeekCalendar } from "../src/football-manager-calendar.js";
import { classifyClubMessage, createClubCommunicationTimeline, normalizeClubMailSignal } from "../src/football-club-communication.js";
import { recordCommunicationHistory, updateCommunicationHistory, communicationHistoryForWeek, buildMailboxIndex, normalizeInboxState, recordStaticMailDates, listCommunicationWeeks } from "../src/football-inbox-events.js";

const checks = [];
const check = (label, ok) => checks.push([label, Boolean(ok)]);

const context = {
  week: 8,
  clubWeekState: { week: 8, phase: "review", mediaPressure: 72 },
  opponent: { id: "viking", name: "Viking" },
  lastMatch: { opponent: { name: "Brann" }, outcome: "win", score: { for: 2, against: 1 } },
  training: { label: "Kampforberedende · Restforsvar", programLabel: "Kampforberedende", focusLabel: "Restforsvar" },
  analysisPlan: {
    hypothesis: "Viking spiller gjennom første pressledd.",
    countermeasureLabel: "Sikre før balltapet",
    risk: "For mange bak ballen kan svekke angrepet.",
    watch: "Se de tre sikringsspillerne idet angrepet pågår."
  },
  playerConditions: [{ playerId: "ada", name: "Ada Hegerberg", load: 64, consecutiveFullMatches: 4, injury: null }],
  staff: [
    { id: "assistant", name: "Ingvild Stensland", staffType: "assistant_coach", roleLabel: "Assistenttrener" },
    { id: "physio", name: "Eli Landsem", staffType: "physio", roleLabel: "Fysio" }
  ],
  inboxSignals: [{
    id: "legacy-signal",
    senderName: "Lagkapteinen",
    subject: "Én tydelig beskjed",
    preview: "Garderoben trenger en prioritet.",
    body: ["Gi oss én oppgave."],
    dayIndex: 2
  }]
};

const before = JSON.stringify(context);
const first = createClubCommunicationTimeline(context);
const second = createClubCommunicationTimeline(context);
const curated = first.messages.filter((message) => message.id.startsWith("club-mail:"));
const legacy = first.messages.find((message) => message.id === "legacy-signal");
const medical = first.messages.find((message) => message.id.endsWith(":medical"));
const opponent = first.messages.find((message) => message.id.endsWith(":opponent-plan"));
const missingPlan = createClubCommunicationTimeline({ ...context, analysisPlan: null });
const missingOpponent = missingPlan.messages.find((message) => message.id.endsWith(":opponent-plan"));

check("v3-versjon brukes", first.version.endsWith(".v3"));
check("samme input gir samme mailer", JSON.stringify(first) === JSON.stringify(second));
check("input muteres ikke", JSON.stringify(context) === before);
check("alle kuraterte mailer har situasjon", curated.every((message) => message.guidance?.situation));
check("alle kuraterte mailer forklarer betydning", curated.every((message) => message.guidance?.meaning));
check("alle kuraterte mailer har managerspørsmål", curated.every((message) => message.guidance?.question));
check("alle kuraterte mailer har observasjonspunkt", curated.every((message) => message.guidance?.watch));
check("kuraterte mailer har minst to arbeidslenker", curated.every((message) => message.links.length >= 2));
check("arbeidslenkene har faktiske mål", curated.every((message) => message.links.every((link) => link.target && link.label)));
check("arbeidslenkene er deduplisert", curated.every((message) => new Set(message.links.map((link) => `${link.target}:${link.focusId}`)).size === message.links.length));
check("medisinsk mail peker presist til synlig individuell oppfølging", medical.links.some((link) => link.focusId === "trainingDayChangeIndividual"));
check("motstanderbrief peker presist til synlig kampforberedelse", opponent.links.some((link) => link.focusId === "teamTacticsSelectedState"));
check("manglende motstanderplan peker til analyseverkstedet", missingOpponent.links.some((link) => link.target === "club_analysis"));
check("eldre signal får samme veiledningsstruktur", Object.values(legacy.guidance).every(Boolean));
check("veiledning eller lenker flytter ingen fase", context.clubWeekState.phase === "review");

// Hendelsesstyrt innboks: en stille klubb skal ikke motta konstruerte hendelser.
const quiet = createClubCommunicationTimeline({ week: 8, clubWeekState: { phase: "review" } });
const calm = createClubCommunicationTimeline({ ...context, playerConditions: [], clubWeekState: { phase: "review", mediaPressure: 20 } });
const injury = createClubCommunicationTimeline({ ...context, playerConditions: [{ playerId: "p", name: "Testspiller", injury: { weeksOut: 3 } }] });
const many = createClubCommunicationTimeline({ ...context, inboxSignals: Array.from({ length: 5 }, (_, i) => ({ id: "event-" + i, category: "decision", priority: "urgent", body: ["Registrert hendelse"], choices: [{ id: "confirm", label: "Bekreft" }] })) });
const played = createClubCommunicationTimeline({ ...context, lastMatch: { ...context.lastMatch, playedInClubWeek: 8 } });
if (quiet.messages.length ||
    calm.messages.some(m => m.id.endsWith(":medical") || m.id.endsWith(":press-brief") || m.id.endsWith(":post-match")) ||
    !injury.messages.some(m => m.trigger?.kind === "injury" && m.subject.includes("Testspiller") && m.category === "advice") ||
    many.messages.filter(m => m.id.startsWith("event-") && m.category === "decision").length !== 5 ||
    !played.messages.some(m => m.trigger?.kind === "completed_match" && m.category === "info") ||
    played.messages.some(m => m.trigger?.kind === "previous_match") ||
    !first.messages.every(m => m.trigger?.kind && ["advice", "decision", "info"].includes(m.category))) {
  throw new Error("Hendelsesstyrt klubbkommunikasjon: scenariofeil");
}
console.log("✓ Hendelsesstyrte scenarioer: 7 kontroller bestått");

// Calendar contract: phase changes are not mail triggers, and work appointments
// remain stable whether the club has zero or many recorded messages.
const phaseDays = {analysis:1,inbox:2,training:3,match_prep:5,matchday:6,review:7};
for (const [phase, day] of Object.entries(phaseDays)) {
  const clubWeekState = {week:8, phase};
  const quietTimeline = createClubCommunicationTimeline({week:8,clubWeekState});
  check("stille klubb uten fasebasert mail: "+phase, quietTimeline.messages.length===0);
  const activeTimeline = createClubCommunicationTimeline({...context,clubWeekState:{...context.clubWeekState,phase}});
  check("ingen fremtidige eller doble meldinger: "+phase, activeTimeline.messages.every(m=>m.dayIndex<=day) && new Set(activeTimeline.messages.map(m=>m.id)).size===activeTimeline.messages.length);
  const blankCalendar=createManagerWeekCalendar({clubWeekState});
  const activeCalendar=createManagerWeekCalendar({clubWeekState,communications:activeTimeline.messages});
  check("arbeidsavtaler uendret av mail: "+phase, activeCalendar.days.every((d,i)=>JSON.stringify(d.events.filter(e=>e.kind==="work"))===JSON.stringify(blankCalendar.days[i].events)));
  check("kalenderhendelser unike og kronologiske: "+phase, activeCalendar.days.every(d=>new Set(d.events.map(e=>e.id)).size===d.events.length && d.events.every((e,i)=>!i||d.events[i-1].time.localeCompare(e.time)<=0)));
}

// Permanent generated-mail ledger: no regeneration or cross-season collisions.
const delivered = recordCommunicationHistory([], first, 1);
check("historikk inneholder bare genererte rapporter", delivered.length === curated.length && delivered.every(m=>m.source.kind==="generated"));
check("gjentatt rendering gir ingen dubletter", JSON.stringify(recordCommunicationHistory(delivered,first,1))===JSON.stringify(delivered));
const changedTimeline={...first,messages:first.messages.map(m=>({...m,subject:"Ny tekst"}))};
check("levert tekst endres ikke", JSON.stringify(recordCommunicationHistory(delivered,changedTimeline,1))===JSON.stringify(delivered));
const mailId=delivered[0]?.id;
const read=updateCommunicationHistory(delivered,mailId,"read");
const archived=updateCommunicationHistory(read,mailId,"archive");
const restored=normalizeInboxState(JSON.parse(JSON.stringify({communicationHistory:archived})));
check("lesestatus og arkiv bevares ved save/reload",restored.communicationHistory.find(m=>m.id===mailId)?.isRead && restored.communicationHistory.find(m=>m.id===mailId)?.archived);
check("arkivert rapport blir i kalenderens leveringsuke",communicationHistoryForWeek(restored.communicationHistory,1,first.week).some(m=>m.id===mailId));
const nextSeason=recordCommunicationHistory(archived,first,2);
check("ny sesong får egne meldingsidentiteter",nextSeason.length===delivered.length*2 && new Set(nextSeason.map(m=>m.id)).size===nextSeason.length);
check("rapporter vises uten nye svarvalg i innboks",buildMailboxIndex({communicationHistory:nextSeason}).every(r=>r.kind==="generated" && r.pending===0));

const dates=recordStaticMailDates({},["static-one"],{season:1,week:3,day:2});
check("statiske mailer beholder første leveringsdato",recordStaticMailDates(dates,["static-one"],{season:2,week:1,day:1})["static-one"].week===3);
check("eldre udaterte mailer får ikke oppdiktet dato",Object.keys(recordStaticMailDates({},[],{season:1,week:1,day:1})).length===0);
check("datoer overlever lagring",normalizeInboxState(JSON.parse(JSON.stringify({staticMailDates:dates}))).staticMailDates["static-one"].day===2);
check("kalenderperioder skilles på sesong og uke",listCommunicationWeeks(nextSeason).length===2 && listCommunicationWeeks(nextSeason)[0].season===2);
const sharedSignal={id:"shared-test",senderName:"Styret",subject:"Status",body:["Faktisk melding."],source:{kind:"static",messageId:"shared-test"},dayIndex:2,season:1,deliveredWeek:8,archived:true,isRead:true};
const sharedNormalized=normalizeClubMailSignal(sharedSignal,{week:8});
const sharedCalendar=createClubCommunicationTimeline({week:8,clubWeekState:{phase:"review"},inboxSignals:[sharedSignal]}).messages.find(m=>m.id==="shared-test");
check("felles signaltekst og identitet",sharedNormalized.id===sharedCalendar.id&&JSON.stringify(sharedNormalized.body)===JSON.stringify(sharedCalendar.body));
check("felles arkiv- og lesestatus",sharedNormalized.archived&&sharedCalendar.archived&&sharedNormalized.isRead&&sharedCalendar.isRead);
check("statiske arkiv-ID-er overlever lagring",normalizeInboxState(JSON.parse(JSON.stringify({archivedStaticMailIds:["shared-test","shared-test"]}))).archivedStaticMailIds.length===1);
checks.forEach(([label, ok]) => console.log(`${ok ? "✓" : "✗"} ${label}`));
check("medisinsk avsender har autentisk stab-ID",buildMailSenderProfile(medical.sender).staffId==="physio");
check("avdeling blir ikke oppdiktet person",buildMailSenderProfile({name:"Styret",role:"Klubb"}).kind==="department");
check("kompetanse kan bare følge identifisert medarbeider",buildMailSenderProfile({name:"Styret",expertise:["Fysio"]}).expertise.length===0);
check("medisinsk rapport har faktisk spillerreferanse",buildMailReportAttachments(medical)[0]?.reference.playerId==="ada");
check("kampanalyse får rapportvedlegg",buildMailReportAttachments(first.messages.find(m=>m.id.endsWith(":match-review")))[0]?.type==="match");
check("trening får rapportvedlegg",buildMailReportAttachments(first.messages.find(m=>m.id.endsWith(":training-follow-up")))[0]?.type==="training");
check("ordinær beskjed får ikke falskt rapportvedlegg",buildMailReportAttachments(legacy).length===0);
check("rapport etter arkivering bevarer opprinnelige fakta",JSON.stringify(buildMailReportAttachments(restored.communicationHistory.find(m=>m.id===mailId)))===JSON.stringify(buildMailReportAttachments(delivered.find(m=>m.id===mailId))));
checks.forEach(([label, ok])=>{if(!ok)console.error("Ikke bestått: "+label);});
const failed = checks.filter(([, ok]) => !ok);
if (failed.length) {
  console.error(`\n✗ Klubbkommunikasjon v3 feilet: ${failed.length}/${checks.length}`);
  process.exit(1);
}
console.log(`\n✓ Klubbkommunikasjon v3: ${checks.length}/${checks.length}`);

const cases = [
  [{type:"assistant", priority:"urgent", status:"unread", choices:[{}]}, "advice"],
  [{type:"training", priority:"high", status:"unread", choices:[{}]}, "advice"],
  [{type:"medical", priority:"high", status:"read", choices:[{}]}, "advice"],
  [{type:"medical", priority:"urgent", status:"unread", choices:[{}]}, "decision"],
  [{type:"board", priority:"urgent", status:"read", choices:[{}]}, "decision"],
  [{type:"board", priority:"urgent", status:"resolved", choices:[{}]}, "info"],
  [{type:"board", priority:"urgent", status:"archived", choices:[{}]}, "info"],
  [{type:"medical", priority:"urgent", choices:[]}, "advice"],
  [{type:"admin", priority:"normal"}, "info"],
  [{optionalReply:true}, "advice"]
];
for (const [input, expected] of cases) assert.equal(classifyClubMessage(input), expected);
assert.ok(curated.every(message => message.body.length <= 3));
assert.ok(curated.every(message => message.category === "advice" || message.category === "info"));
assert.ok(first.messages.every(message => ["decision", "advice", "info"].includes(message.category)));
const mixed = createClubCommunicationTimeline({...context, inboxSignals: [
  {id:"urgent-board", category:"decision", priority:"urgent", choices:[{id:"answer",label:"Svar"}]},
  {id:"coach-advice", category:"advice", priority:"high", choices:[{id:"review",label:"Vurder"}]},
  {id:"notice", category:"info", priority:"normal"}
]});
for (const [id, category] of [["urgent-board","decision"],["coach-advice","advice"],["notice","info"]]) {
  assert.equal(mixed.messages.find(message => message.id === id)?.category, category);
}
console.log("Managerinnboks: 16/16 klassifiserings- og meldingskontroller bestått");

// Earlier conversation context must never invent or leak later messages.
const priorBase={threadId:"injury-1",source:{kind:"event"},season:1,deliveredWeek:2,dayIndex:3};
const priorMessage={...priorBase,id:"now"};
const older={...priorBase,id:"older",dayIndex:1,subject:"Registrert skade",sender:{name:"Fysio"},body:["Fravær"],reply:{title:"Valgt: Hvile",body:"Hvile registrert"}};
const previous=[older,{...older},{...older,id:"future",dayIndex:4},{...older,id:"same-day",dayIndex:3},{...older,id:"other",threadId:"injury-2"},{...older,id:"other-season",season:2},{...older,id:"undated",deliveredWeek:null},{...older,id:"other-source",source:{kind:"static"}}];
const priorBefore=JSON.stringify(previous);
const priorContext=buildPriorMailContext(priorMessage,previous);
assert.deepEqual(priorContext.map(x=>x.id),["older"]);
assert.deepEqual(priorContext[0].reply,older.reply);
assert.equal(priorContext[0].preview,"Fravær");
assert.equal(JSON.stringify(previous),priorBefore);
assert.deepEqual(buildPriorMailContext({...priorMessage,season:null},previous),[]);
assert.deepEqual(buildPriorMailContext({...priorMessage,threadId:"unknown"},previous),[]);
assert.equal(buildPriorMailContext(priorMessage,Array.from({length:8},(_,i)=>({...older,id:"id-"+i}))).length,5);
assert.equal(buildPriorMailContext(priorMessage,[{...older,reply:null}])[0].reply,null);
console.log("FM 6.5: 8/8 kontroller for tidligere korrespondanse bestått");
