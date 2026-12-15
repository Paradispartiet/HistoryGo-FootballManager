import { canUseLeagueAbandonmentPilot, leagueInjuryPilotOptions, prepareLeagueAbandonmentSnapshot, persistLeagueAbandonmentSnapshot } from "../src/football-abandonment-league-pilot.js";
import { settleAbandonedMatch } from "../src/football-abandoned-match-settlement.js";
import { resolveAbandonmentByPolicy } from "../src/football-match-adjudication.js";
import { applyMatchToConditions as rc6ApplyConditions, applyAbandonedMatchToConditions } from "../src/football-player-condition.js";
import { individualInjuryRisk, injuryChanceFor as individualChance, liveLoadAdvice as individualAdvice, createCondition as individualCondition } from "../src/football-player-condition.js";
import { completeContactExposure, contactInjuryChance, liveContactInjuryCandidate, CONTACT_INJURY_RATE_PER_90 } from "../src/football-contact-injuries.js";
import { normalizeLeagueSeason as reloadAwardLeague, LEAGUE_SEASON_VERSION as awardLeagueVersion } from "../src/football-league-season.js";
import { normalizeLeaguePlayoff as reloadAwardPlayoff, LEAGUE_PLAYOFF_VERSION as awardPlayoffVersion } from "../src/football-league-playoff.js";
import { normalizeTournamentState as reloadAwardTournament, TOURNAMENT_VERSION as awardTournamentVersion } from "../src/football-tournament.js";
import { createAdministrativeMatchResult as createAward, allowsCompetitionResult as allowsAward } from "../src/football-match-adjudication.js";
import { completeLeagueRound as awardLeagueRound, createLeagueTable as awardLeagueTable } from "../src/football-league-season.js";
import { completePlayoffLeg as awardPlayoffLeg } from "../src/football-league-playoff.js";
import { applyTournamentMatchResult as awardTournament } from "../src/football-tournament.js";
import { applyMiniSeasonMatchResult as awardMiniSeason } from "../src/football-mini-season.js";
import { validateAbandonedMatchSave } from "../src/football-match-clock-save.js";
import { individualMarkingChoiceEvent, stageIndividualMarkingChoice, commitIndividualMarkingChoice } from "../src/football-manager-choice-register.js";
import { resolveOpponentRunSequence } from "../src/football-matchday-sequence-v8.js";
import { activeIndividualMarking, applyIndividualMarking, individualMarkingOptions, discardInvalidIndividualMarking, summarizeIndividualMarkingReview, individualMarkingPeriodAudit, summarizeIndividualMarkingInstructions } from "../src/football-individual-marking.js";
import { applyMatchMarkingSystem } from "../src/football-matchday-engine.js";
import { createOpponentFixtureIdentity, readOpponentFixtureIdentity } from "../src/football-opponent-identity.js";
import { normalizeChoiceRegister, choiceDecision, recordChoice, completeChoiceMatch, editChoice, planChoiceEvent, markingChoiceEvent, substitutionChoiceEvent, trainingFocusChoiceEvent } from "../src/football-manager-choice-register.js";
// scripts/simulate-matchday-v02.mjs
//
// Read-only simulering av Kampdag v0.2 (src/football-matchday-engine.js).
//
// Verifiserer hele sesjonsløkken uten DOM/localStorage:
//   - kampstart med gyldig (syntetisk) teamFit lager en pre_match-sesjon,
//   - sesjonen får nøyaktig 3 hendelser med 2-4 valg hver,
//   - alle valg kan vurderes (resolveMatchdayDecision) og gir tone + effekter,
//   - decisionEffects summeres inn i sluttresultatet (finalizeMatchdaySession),
//   - sluttrapporten har v0.2-feltene (beste/svakeste grep, systemdom, råd),
//   - ulike formasjonsfamilier gir ulike hendelser,
//   - sterke vs. svake forutsetninger gir flere positive vs. negative toner,
//   - Kampdag ↔ Club Week-porten krever en kamp spilt i gjeldende uke,
//   - v1-simulateMatchday er fortsatt intakt.
//
// Rent Node-script (standardbibliotek + prosjektets egne ESM-moduler). Skriver
// ingen filer. Exit code 1 hvis en sjekk feiler, ellers 0.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { adaptHgFormations } from "../src/hg-football-formation-adapter.js";
import {
  simulateMatchday,
  applyConfirmedMatchInjuryWithdrawal,
  abandonMatchForInjury,
  createAbandonedMatchRecord,
  advanceMatchClockBlock,
  resolveLateMatchOverload,
  resolveEmergencyKeeper,
  applyEmergencyVacancySubstitution,
  applyMatchdaySubstitution,
  createMatchReport,
  OPPONENT_PROFILES,
  pickOpponentProfile,
  getFormationFamily,
  generateMatchdayEvents,
  createMatchdaySession,
  advanceMatchClock,
  resolveMatchdayDecision,
  finalizeMatchdaySession,
  getSessionEventIndex
} from "../src/football-matchday-engine.js";
import { buildMatchExplanation } from "../src/football-match-explanation-engine.js";
import { getHistoricalOpponentProfile } from "../src/football-historical-opponent-profiles.js";
import {
  computeMatchdayConsequences,
  evaluateClubWeekMatchdayGate
} from "../src/football-match-consequences.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

function readJson(relPath) {
  return JSON.parse(readFileSync(join(ROOT, relPath), "utf8"));
}

const formationsData = readJson("data/hgFootball/formations.json");
const erasData = readJson("data/hgFootball/formationEras.json");
const formations = adaptHgFormations(formationsData, erasData);

let failures = 0;

function check(label, condition) {
  if (condition) {
    console.log(`  ok   ${label}`);
  } else {
    failures += 1;
    console.error(`  FEIL ${label}`);
  }
}

function getFormationById(id) {
  return formations.find((formation) => formation.id === id);
}

// Syntetisk teamFit med samme felter som kampmotoren leser. level styrer om
// laget har sterke eller svake forutsetninger.
function buildTeamFit(level) {
  const strong = level === "strong";
  const metricValue = strong ? 74 : 42;
  return {
    teamScore: strong ? 76 : 40,
    completeCount: 11,
    totalSlots: 11,
    metrics: {
      balanceScore: metricValue,
      widthScore: metricValue,
      depthScore: metricValue,
      buildUpScore: metricValue,
      pressScore: metricValue,
      restDefenseScore: metricValue,
      roleFitAverage: metricValue
    },
    relationships: { relationshipScore: metricValue },
    historicalFormationFit: {
      historicalScore: strong ? 74 : 42,
      historicalBonus: strong ? 2 : 0,
      historicalPenalty: strong ? 0 : 2
    },
    badgeEffects: {}
  };
}

const strongCoach = {
  coachUnderstanding: 68,
  formationFamiliarity: 66,
  tacticalLearningSpeed: 60,
  roleFitClarity: 62
};
const weakCoach = {
  coachUnderstanding: 38,
  formationFamiliarity: 36,
  tacticalLearningSpeed: 35,
  roleFitClarity: 35
};

const tactic = { id: "central_possession_4231", name: "Sentralt possession-spill", pressing: "medium", tempo: "controlled", width: "medium", buildUp: "structured_build_up" };

console.log("Kampdag v0.2-simulering");

// --- 1) Motstanderprofiler ---------------------------------------------------
console.log("\nMotstanderprofiler:");
check("5 motstanderprofiler finnes", OPPONENT_PROFILES.length === 5);
check(
  "alle profiler har id/name/style/strengths/weaknesses/pressurePoints",
  OPPONENT_PROFILES.every(
    (profile) =>
      profile.id &&
      profile.name &&
      profile.style &&
      Array.isArray(profile.strengths) &&
      Array.isArray(profile.weaknesses) &&
      Array.isArray(profile.pressurePoints)
  )
);
check("pickOpponentProfile(2) er deterministisk", pickOpponentProfile(2).id === OPPONENT_PROFILES[2].id);

// --- 2) Formasjonsfamilier og hendelsesgenerering ---------------------------
console.log("\nFormasjonsfamilier og hendelser:");
const familyExpectations = [
  ["wm_3223", "wm"],
  ["catenaccio_1432", "catenaccio"],
  ["total_433", "total"],
  ["brazil_424", "brazil"],
  ["scottish_combination_235", "pyramid"],
  ["gegen_4222", "press"],
  ["positional_325", "rest"],
  ["classic_442", "modern"]
];
familyExpectations.forEach(([id, family]) => {
  const formation = getFormationById(id);
  check(`${id} → familie ${family}`, formation && getFormationFamily(formation) === family);
});

const strongFit = buildTeamFit("strong");
const opponent = pickOpponentProfile(0);

const eventSets = new Map();
familyExpectations.forEach(([id]) => {
  const formation = getFormationById(id);
  const events = generateMatchdayEvents({
    formation,
    tacticalProfile: { ...strongFit.metrics, relationshipScore: 74 },
    opponent
  });
  eventSets.set(id, events);
  check(`${id}: 3 hendelser med 2-4 valg`, events.length === 3 && events.every((event) => event.options.length >= 2 && event.options.length <= 4));
  check(
    `${id}: motstanderhendelsen er med`,
    events.some((event) => event.id.startsWith("opp_"))
  );
});

const wmIds = eventSets.get("wm_3223").map((event) => event.id).sort().join(",");
const catIds = eventSets.get("catenaccio_1432").map((event) => event.id).sort().join(",");
const totalIds = eventSets.get("total_433").map((event) => event.id).sort().join(",");
check("WM, catenaccio og totalfotball gir ulike hendelser", wmIds !== catIds && catIds !== totalIds && wmIds !== totalIds);

// Sesongdybde: samme input er stabil, men fem motstanderstiler og ulike
// lagtilstander skal eksponere mer enn det gamle tre-hendelsesbiblioteket.
familyExpectations.forEach(([id]) => {
  const formation = getFormationById(id);
  const first = generateMatchdayEvents({
    formation,
    tacticalProfile: { ...strongFit.metrics, relationshipScore: 74 },
    opponent: OPPONENT_PROFILES[0]
  }).map((event) => event.id);
  const again = generateMatchdayEvents({
    formation,
    tacticalProfile: { ...strongFit.metrics, relationshipScore: 74 },
    opponent: OPPONENT_PROFILES[0]
  }).map((event) => event.id);
  check(`${id}: samme kampinput gir samme hendelsesrekkefølge`, JSON.stringify(first) === JSON.stringify(again));

  const familyEventIds = new Set();
  [42, 57, 74].forEach((value) => {
    OPPONENT_PROFILES.forEach((seasonOpponent) => {
      const tacticalProfile = {
        balanceScore: value,
        widthScore: value,
        depthScore: value,
        buildUpScore: value,
        pressScore: value,
        restDefenseScore: value,
        roleFitAverage: value,
        relationshipScore: value
      };
      generateMatchdayEvents({ formation, tacticalProfile, opponent: seasonOpponent })
        .filter((event) => !event.id.startsWith("opp_"))
        .forEach((event) => familyEventIds.add(event.id));
    });
  });
  check(`${id}: familiehendelser har sesongdybde utover gamle tre`, familyEventIds.size >= 4);
});

// Returkamper: dokumentert kampkontekst velger nye situasjoner uten ny motor,
// og den konkrete motstanderstilen får en egen bortekampsituasjon.
const returnFormation = getFormationById("classic_442");
const returnMetrics = {
  balanceScore: 50, widthScore: 50, depthScore: 50, buildUpScore: 50,
  pressScore: 50, restDefenseScore: 50, roleFitAverage: 50, relationshipScore: 50
};
const returnOpponent = { ...OPPONENT_PROFILES[0], id: "club_example", baseStyleId: "high_press_opponent" };
const fixtureSequences = new Set();
for (let round = 1; round <= 30; round += 1) {
  const fixture = { ...returnOpponent, round, homeAway: round <= 15 ? "home" : "away" };
  const events = generateMatchdayEvents({
    formation: returnFormation, tacticalProfile: returnMetrics, opponent: fixture
  });
  fixtureSequences.add(events.map((event) => event.id).join("|"));
  const repeat = generateMatchdayEvents({
    formation: returnFormation, tacticalProfile: returnMetrics, opponent: fixture
  });
  check(`runde ${round}: hendelser er stabile ved identisk terminlistekontekst`,
    JSON.stringify(events) === JSON.stringify(repeat));
  check(`runde ${round}: tre konkrete valgsituasjoner`,
    events.length === 3 && events.every((event) => event.options.length >= 2));
  check(`runde ${round}: klubbens pressprofil beholdes`,
    events[1].id === (round <= 15 ? "opp_high_press" : "opp_press_second_balls"));
}
check("30 runder mot samme stil kan gi minst tre ulike beslutningsrekker", fixtureSequences.size >= 3,
  String(fixtureSequences.size));
const oldStyleEvents = generateMatchdayEvents({
  formation: returnFormation, tacticalProfile: returnMetrics, opponent: OPPONENT_PROFILES[0]
});
check("eldre kall uten kampkontekst bruker original situasjon", oldStyleEvents[1]?.id === "opp_high_press");

// Ekte ligaflyt må sende terminlistens identifikator videre til kampmotoren.
// Uten denne koblingen ville den syntetiske rundevariasjonen ikke nå brukeren.
const appSource = readFileSync(join(ROOT, "src/app.js"), "utf8");
const opponentAdapter = appSource.split("function getMiniSeasonNextOpponent()")[1]?.split("function registerMatchInMiniSeason(")[0] || "";
check("ligakampen sender faktisk runde til beslutningsmotoren",
  opponentAdapter.includes("round: opponent.round,"));
check("ligakampen sender faktisk terminliste-ID til beslutningsmotoren",
  opponentAdapter.includes("matchId: opponent.matchId || null,"));
check("kvalifiseringskampen beholder sin egen terminliste-ID",
  opponentAdapter.includes("matchId: playoffOpponent.matchId || null,"));

// Analyseplan: fokus skal endre HVA kampen løfter fram, aldri option-impact.
console.log("\nMotstanderanalyse → kampsituasjon:");
const neutralProfile = {
  balanceScore: 60,
  widthScore: 60,
  depthScore: 60,
  buildUpScore: 60,
  pressScore: 60,
  restDefenseScore: 60,
  roleFitAverage: 60,
  relationshipScore: 60
};
const wmForAnalysis = getFormationById("wm_3223");
const analysisPlan = {
  focusId: "build_up",
  focusLabel: "Oppbyggingen deres",
  countermeasureLabel: "Styr første pasning",
  watch: "Se hvilken spiller som får motta den andre pasningen."
};
const unpreparedEvents = generateMatchdayEvents({
  formation: wmForAnalysis,
  tacticalProfile: neutralProfile,
  opponent: OPPONENT_PROFILES[0]
});
const preparedEvents = generateMatchdayEvents({
  formation: wmForAnalysis,
  tacticalProfile: neutralProfile,
  opponent: OPPONENT_PROFILES[0],
  opponentAnalysisPlan: analysisPlan
});
const unpreparedFamilyIds = unpreparedEvents.filter((event) => !event.id.startsWith("opp_")).map((event) => event.id).join(",");
const preparedFamilyIds = preparedEvents.filter((event) => !event.id.startsWith("opp_")).map((event) => event.id).join(",");
check("analysefokus endrer hvilke familiehendelser som prioriteres", unpreparedFamilyIds !== preparedFamilyIds);
check("nøyaktig én valgt hendelse er eksplisitt analyseforberedt", preparedEvents.filter((event) => event.analysisPrepared).length === 1);
check(
  "analyseforberedelsen er forklarbar og bærer valgt motgrep",
  preparedEvents.some((event) =>
    event.analysisPreparation?.focusId === analysisPlan.focusId &&
    event.analysisPreparation?.countermeasureLabel === analysisPlan.countermeasureLabel
  )
);

const preparedSession = createMatchdaySession({
  teamFit: strongFit,
  formation: wmForAnalysis,
  tactic,
  activeClassifications: [],
  coachContext: strongCoach,
  opponent: OPPONENT_PROFILES[0],
  opponentAnalysisPlan: analysisPlan
});
check("kampsesjonen bærer analyseplanen", preparedSession.opponentAnalysisPlan?.focusId === "build_up");
check("kampsesjonen har nøyaktig én forberedt situasjon", preparedSession.events.filter((event) => event.analysisPrepared).length === 1);
check(
  "analyseplanen endrer ikke option-impact direkte",
  preparedSession.events.every((event) =>
    event.options.every((option) =>
      Number.isFinite(option.impact?.xgFor) &&
      Number.isFinite(option.impact?.xgAgainst) &&
      Number.isFinite(option.impact?.momentum)
    )
  )
);

// --- 3) Full sesjonsløkke ----------------------------------------------------
console.log("\nSesjonsløkke (sterkt lag, sterk stab):");
const wmFormation = getFormationById("wm_3223");
const session = createMatchdaySession({
  teamFit: strongFit,
  formation: wmFormation,
  tactic,
  activeClassifications: [],
  coachContext: strongCoach,
  opponent: pickOpponentProfile(1)
});

check("sesjonen starter i pre_match", session.phase === "pre_match");
check("sesjonen har motstander, formasjon og taktikk", Boolean(session.opponent?.id && session.formationSnapshot?.name && session.tacticSnapshot?.name));
check("teamFitSnapshot har tacticalProfile med roleFitAverage", Number.isFinite(session.teamFitSnapshot?.tacticalProfile?.roleFitAverage));
check("3 hendelser generert", session.events.length === 3);

session.phase = "event_1";
const tones = [];
while (getSessionEventIndex(session) !== null) {
  const index = getSessionEventIndex(session);
  const event = session.events[index];
  const option = event.options[0];
  const resolution = resolveMatchdayDecision({
    event,
    option,
    tacticalProfile: session.teamFitSnapshot.tacticalProfile,
    matchEngineEffects: session.matchEngineEffects,
    coachSnapshot: session.coachSnapshot
  });
  check(
    `hendelse ${index + 1}: beslutning gir tone og effekter`,
    resolution && ["positive", "neutral", "negative"].includes(resolution.tone) && typeof resolution.effects.xgDeltaFor === "number"
  );
  tones.push(resolution.tone);
  session.decisions.push({
    eventId: event.id,
    eventTitle: event.title,
    optionId: option.id,
    optionLabel: option.label,
    tone: resolution.tone,
    effects: resolution.effects,
    feedback: resolution.feedback
  });
  session.phase = index + 1 < session.events.length ? `event_${index + 2}` : "resolved";
}

check("alle 3 beslutninger registrert", session.decisions.length === 3);

session.trainingExerciseHypothesis = {
  archetypeId: "rest_defence",
  title: "Restforsvar",
  setup: "Stort område · Overtall med ball · Omstilling ved balltap · Maks 3 touch",
  hypothesis: "Kontroller større kontringsrom.",
  watch: "Er sikringen organisert før balltapet?"
};

const result = finalizeMatchdaySession(session);
check("sluttresultat har score og utfall", result && Number.isInteger(result.score.for) && ["win", "draw", "loss"].includes(result.outcome));
check(
  "decisionTotals er summert",
  result.decisionTotals &&
    Math.abs(
      result.decisionTotals.xgDeltaFor -
        session.decisions.reduce((sum, decision) => sum + decision.effects.xgDeltaFor, 0)
    ) < 0.001
);
check("beste grep finnes i rapporten", Boolean(result.bestDecision?.label));
check("systemdom finnes", typeof result.formationVerdict === "string" && result.formationVerdict.length > 0);
check("avgjørende lagdel finnes", typeof result.decisiveUnit === "string" && result.decisiveUnit.length > 0);
check("råd for neste uke finnes", typeof result.nextWeekAdvice === "string" && result.nextWeekAdvice.length > 0);
check("History Go-hint finnes", typeof result.historyGoHint === "string" && result.historyGoHint.length > 0);
check("taktisk profil er ikke presentert som dokumentert kampårsak",
  /i lagets taktiske profil/.test(result.decisiveUnit)
  && !/var avgjørende|var lagets største problem/.test(result.decisiveUnit));

// A catalogue weakness can be present even when no tactical event was played.
// The finished report must not assert an observed effect without such evidence.
const unobservedRiskSession = createMatchdaySession({
  teamFit: strongFit, formation: wmFormation, tactic,
  activeClassifications: [], coachContext: strongCoach,
  opponent: pickOpponentProfile(1)
});
unobservedRiskSession.formationSnapshot = {
  ...unobservedRiskSession.formationSnapshot,
  weaknesses: ["Sårbar for raske overganger"]
};
const unobservedRiskResult = finalizeMatchdaySession(unobservedRiskSession);
const unobservedRiskReport = createMatchReport(unobservedRiskResult);
check("formasjonens katalogsvakhet presenteres som mulig risiko",
  unobservedRiskResult.analysis.some((line) =>
    line === "Mulig systemrisiko ved valgt formasjon: Sårbar for raske overganger."));
check("katalogsvakhet påstås ikke å ha preget en uspilt kamphendelse",
  !unobservedRiskResult.analysis.some((line) => /Systemsvakhet som preget kampen/.test(line)));
check("presiseringen følger samme resultat til rapportadapteren",
  unobservedRiskReport.analysis.some((line) =>
    line === "Mulig systemrisiko ved valgt formasjon: Sårbar for raske overganger.")
  && /i lagets taktiske profil/.test(unobservedRiskResult.decisiveUnit));

const report = createMatchReport(result);
check("createMatchReport tar med v0.2-feltene", report.decisions.length === 3 && Boolean(report.formationVerdict) && Boolean(report.opponentStyle));
check("treningshypotesen følger urørt til resultat og rapport", result.trainingExerciseHypothesis?.setup === session.trainingExerciseHypothesis.setup && report.trainingExerciseHypothesis === result.trainingExerciseHypothesis);

// --- 3a) Live match: substitutions must affect the actual next period -----
console.log("\nLive bytter og xG som stemmer med kampforløpet:");
const liveBaseline = createMatchdaySession({
  teamFit: strongFit, formation: wmFormation, tactic,
  activeClassifications: [], coachContext: strongCoach, opponent: pickOpponentProfile(1)
});
const firstPeriod = advanceMatchClock(liveBaseline);
const goodSubEffect = {
  xgDeltaFor: 1.2, xgDeltaAgainst: -0.4,
  momentumDelta: 1, riskDelta: 0, tacticalClarityDelta: 0
};
const badSubEffect = {
  xgDeltaFor: -0.8, xgDeltaAgainst: 0.8,
  momentumDelta: -1, riskDelta: 2, tacticalClarityDelta: -1
};
const withGoodSub = {
  ...firstPeriod, substitutions: [{ inPlayerId: "reserve_a", effects: goodSubEffect }]
};
const withBadSub = {
  ...firstPeriod, substitutions: [{ inPlayerId: "reserve_a", effects: badSubEffect }]
};
const goodNextPeriod = advanceMatchClock(withGoodSub);
const badNextPeriod = advanceMatchClock(withBadSub);
const normalNextPeriod = advanceMatchClock(firstPeriod);
const nextIndex = firstPeriod.timeline.length;
check("positivt innbytte øker xG i neste spilte periode",
  goodNextPeriod.timeline[nextIndex].expectedGoals.for > normalNextPeriod.timeline[nextIndex].expectedGoals.for);
check("negativt innbytte senker xG i neste spilte periode",
  badNextPeriod.timeline[nextIndex].expectedGoals.for < normalNextPeriod.timeline[nextIndex].expectedGoals.for);
check("risikabelt innbytte øker xG imot i neste spilte periode",
  badNextPeriod.timeline[nextIndex].expectedGoals.against > normalNextPeriod.timeline[nextIndex].expectedGoals.against);
check("innbytte før neste periode endrer ikke xG allerede spilt",
  goodNextPeriod.timeline[0].expectedGoals.for === firstPeriod.timeline[0].expectedGoals.for);

let completeLive = goodNextPeriod;
while (completeLive.timeline.length < completeLive.events.length + 1) {
  completeLive = advanceMatchClock(completeLive);
}
const completeResult = finalizeMatchdaySession(completeLive);
const summedPeriodXg = completeLive.timeline.reduce((a, period) => ({
  for: a.for + period.expectedGoals.for,
  against: a.against + period.expectedGoals.against
}), { for: 0, against: 0 });
check("sluttrapportens xG er summen av de faktiske kampperiodene",
  Math.abs(completeResult.expectedGoals.for - Math.round(summedPeriodXg.for * 100) / 100) < 0.001
  && Math.abs(completeResult.expectedGoals.against - Math.round(summedPeriodXg.against * 100) / 100) < 0.001);
check("sluttrapporten inkluderer innbytteeffekt nøyaktig én gang",
  Math.abs(completeResult.decisionTotals.xgDeltaFor - goodSubEffect.xgDeltaFor) < 0.001);
check("direkte sluttberegning uten kampklokke er fortsatt støttet",
  Number.isFinite(result.expectedGoals.for) && result.expectedGoals.for > 0);

// --- 3b) Match Explanation v1.5 ---------------------------------------------
console.log("\nKampforklaring (Match Explanation v1.5):");
const explanation = result.explanation;
check("kampresultatet har en explanation", Boolean(explanation) && typeof explanation === "object");
check(
  "explanation har alle forventede felter",
  explanation &&
    typeof explanation.headline === "string" &&
    typeof explanation.resultSummary === "string" &&
    Array.isArray(explanation.decisiveFactors) &&
    Array.isArray(explanation.tacticalFactors) &&
    Array.isArray(explanation.trainingFactors) &&
    Array.isArray(explanation.offPitchFactors) &&
    Array.isArray(explanation.relationshipFactors) &&
    Array.isArray(explanation.learningPoints) &&
    Array.isArray(explanation.nextWeekSuggestions)
);
check("headline og resultSummary er ikke tomme", explanation.headline.length > 0 && explanation.resultSummary.length > 0);
check("decisiveFactors er ikke tom", explanation.decisiveFactors.length > 0);
check("learningPoints er ikke tom", explanation.learningPoints.length > 0);
check("createMatchReport tar med explanation", Boolean(report.explanation) && report.explanation === result.explanation);

// Determinisme: samme sesjon → samme forklaring (ingen tilfeldighet i motoren).
const explanationAgain = buildMatchExplanation({ result, session });
check(
  "buildMatchExplanation er deterministisk",
  JSON.stringify(explanationAgain) === JSON.stringify(buildMatchExplanation({ result, session }))
);

// Off-pitch, relasjoner og trening dukker opp NÅR input tilsier det: en sesjon
// med lav moral/høyt medietrykk/høy slitasje, klare relasjoner og en pressuke.
const richSession = createMatchdaySession({
  teamFit: {
    ...buildTeamFit("strong"),
    relationships: {
      relationshipScore: 78,
      positiveRelations: [
        { type: "positive", points: 12, title: "Bred dribler får støtte", explanation: "Backen gir overlapp og frigjør driblefoten.", roleIds: ["winger", "overlapping_fullback"] }
      ],
      negativeRelations: [
        { type: "negative", points: 11, title: "Møtende spiss uten løp rundt seg", explanation: "Targetspissen får ingen som angriper bakrommet.", roleIds: ["target_striker"] }
      ]
    }
  },
  formation: getFormationById("gegen_4222"),
  tactic,
  activeClassifications: [],
  coachContext: strongCoach,
  opponent: pickOpponentProfile(0),
  trainingFocus: {
    focusId: "pressing",
    name: "Pressing",
    week: 3,
    effectHint: "Kan styrke grep som presser høyere.",
    affectedMetrics: ["pressScore"],
    staffSupport: { level: "medium", label: "Medium" },
    opponentFit: true,
    contextRelevant: true,
    metricBonuses: { pressScore: 3 }
  },
  relationships: {
    relationshipScore: 78,
    positiveRelations: [
      { type: "positive", points: 12, title: "Bred dribler får støtte", explanation: "Backen gir overlapp og frigjør driblefoten.", roleIds: ["winger", "overlapping_fullback"] }
    ],
    negativeRelations: [
      { type: "negative", points: 11, title: "Møtende spiss uten løp rundt seg", explanation: "Targetspissen får ingen som angriper bakrommet.", roleIds: ["target_striker"] }
    ]
  },
  offPitchContext: {
    morale: 34,
    confidence: 36,
    cohesion: 38,
    fatigue: 72,
    wear: 68,
    injuryRisk: 64,
    mediaPressure: 70,
    boardPressure: 68,
    tacticalClarity: 40,
    recentTrainingProgramIds: ["press_week"],
    hiddenHint: "Det ligger en uro under overflaten som tallene ikke fullt ut forklarer.",
    topConcerns: ["Forventningspresset rundt laget er høyt."],
    positives: []
  }
});
check("sesjonen lagrer relationshipSnapshot", Boolean(richSession.relationshipSnapshot));
check("sesjonen lagrer offPitchSnapshot", Boolean(richSession.offPitchSnapshot));

// Spill gjennom med et tap-aktig forløp: velg første valg i hver hendelse.
richSession.phase = "event_1";
while (getSessionEventIndex(richSession) !== null) {
  const idx = getSessionEventIndex(richSession);
  const ev = richSession.events[idx];
  const opt = ev.options[0];
  const res = resolveMatchdayDecision({
    event: ev,
    option: opt,
    tacticalProfile: richSession.teamFitSnapshot.tacticalProfile,
    matchEngineEffects: richSession.matchEngineEffects,
    coachSnapshot: richSession.coachSnapshot,
    trainingFocus: richSession.trainingFocus
  });
  richSession.decisions.push({
    eventId: ev.id,
    eventTitle: ev.title,
    optionId: opt.id,
    optionLabel: opt.label,
    tone: res.tone,
    effects: res.effects,
    feedback: res.feedback,
    trainingImpact: res.trainingImpact
  });
  richSession.phase = idx + 1 < richSession.events.length ? `event_${idx + 2}` : "resolved";
}
const richResult = finalizeMatchdaySession(richSession);
const richExplanation = richResult.explanation;
check("rik sesjon: offPitchFactors dukker opp", richExplanation.offPitchFactors.length > 0);
check("rik sesjon: relationshipFactors dukker opp", richExplanation.relationshipFactors.length > 0);
check("rik sesjon: trainingFactors dukker opp", richExplanation.trainingFactors.length > 0);
check(
  "rik sesjon: tynn-input gir færre off-pitch-faktorer enn rik input",
  buildMatchExplanation({ result }).offPitchFactors.length < richExplanation.offPitchFactors.length
);

// --- 4) Forutsetninger påvirker tonene --------------------------------------
console.log("\nForutsetninger (sterkt vs. svakt lag):");
function countTones(teamFit, coach) {
  const counts = { positive: 0, neutral: 0, negative: 0 };
  // Kjør over alle familier og alle valg for et stabilt bilde.
  familyExpectations.forEach(([id]) => {
    const formation = getFormationById(id);
    const trial = createMatchdaySession({
      teamFit,
      formation,
      tactic,
      activeClassifications: [],
      coachContext: coach,
      opponent: pickOpponentProfile(0)
    });
    trial.events.forEach((event) => {
      event.options.forEach((option) => {
        const resolution = resolveMatchdayDecision({
          event,
          option,
          tacticalProfile: trial.teamFitSnapshot.tacticalProfile,
          matchEngineEffects: trial.matchEngineEffects,
          coachSnapshot: trial.coachSnapshot
        });
        counts[resolution.tone] += 1;
      });
    });
  });
  return counts;
}

const strongTones = countTones(buildTeamFit("strong"), strongCoach);
const weakTones = countTones(buildTeamFit("weak"), weakCoach);
check(
  `sterkt lag får flere positive grep (${strongTones.positive} vs ${weakTones.positive})`,
  strongTones.positive > weakTones.positive
);
check(
  `svakt lag får flere negative grep (${weakTones.negative} vs ${strongTones.negative})`,
  weakTones.negative > strongTones.negative
);

const weakNoCoach = countTones(buildTeamFit("weak"), weakCoach);
const weakWithCoach = countTones(buildTeamFit("weak"), strongCoach);
check(
  `sterk stab mildner svakt lag (${weakWithCoach.negative} < ${weakNoCoach.negative} negative)`,
  weakWithCoach.negative < weakNoCoach.negative
);

// --- 5) Club Week Consequence Loop v1 ----------------------------------------
console.log("\nKampkonsekvenser (Club Week Consequence Loop v1):");

// Konsekvens fra et ekte fullført v0.2-resultat.
const liveConsequences = computeMatchdayConsequences({
  lastMatch: result,
  coachSnapshot: session.coachSnapshot,
  historicalScore: session.teamFitSnapshot.historicalScore
});
check("fullført kamp gir konsekvens", Boolean(liveConsequences));
check(
  "konsekvensen peker på brukt formationId",
  liveConsequences?.formationId === "wm_3223"
);
check(
  "formationFamiliarity-økningen er 1-6",
  Number.isInteger(liveConsequences?.familiarityGain) &&
    liveConsequences.familiarityGain >= 1 &&
    liveConsequences.familiarityGain <= 6
);
check(
  "alle klubbeffekter er små (maks ±4)",
  Object.values(liveConsequences?.clubEffects || {}).every(
    (delta) => Number.isInteger(delta) && Math.abs(delta) <= 4 && delta !== 0
  )
);

// Syntetiske resultater med kontrollert utfall.
function buildSyntheticResult(overrides = {}) {
  return {
    id: "synthetic-match",
    version: 2,
    outcome: "win",
    teamStrength: 60,
    opponent: { id: "opp", name: "Testlaget", strength: 60 },
    expectedGoals: { for: 1.4, against: 1.0 },
    formationSnapshot: { id: "wm_3223", name: "WM" },
    decisions: [],
    decisionTotals: { eventScoreDelta: 0, xgDeltaFor: 0, xgDeltaAgainst: 0, momentumDelta: 0, riskDelta: 0, tacticalClarityDelta: 0 },
    ...overrides
  };
}

const winConsequences = computeMatchdayConsequences({ lastMatch: buildSyntheticResult() });
check(
  "seier gir positiv moral og styretillit og lavere medietrykk",
  winConsequences.clubEffects.playerMorale > 0 &&
    winConsequences.clubEffects.boardTrust > 0 &&
    winConsequences.clubEffects.mediaPressure < 0
);

const lossConsequences = computeMatchdayConsequences({
  lastMatch: buildSyntheticResult({ outcome: "loss", expectedGoals: { for: 0.8, against: 1.9 } })
});
check(
  "tap gir negativ moral/styretillit og økt medietrykk",
  lossConsequences.clubEffects.playerMorale < 0 &&
    lossConsequences.clubEffects.boardTrust < 0 &&
    lossConsequences.clubEffects.mediaPressure > 0
);

const clarityConsequences = computeMatchdayConsequences({
  lastMatch: buildSyntheticResult({
    outcome: "draw",
    decisionTotals: { eventScoreDelta: 3, xgDeltaFor: 0.3, xgDeltaAgainst: 0, momentumDelta: 2, riskDelta: 0, tacticalClarityDelta: 3 }
  })
});
check(
  "god beslutningsrekke gir taktisk klarhet",
  clarityConsequences.clubEffects.tacticalClarity > 0
);

const riskyLoss = computeMatchdayConsequences({
  lastMatch: buildSyntheticResult({
    outcome: "loss",
    decisionTotals: { eventScoreDelta: -2, xgDeltaFor: 0, xgDeltaAgainst: 0.4, momentumDelta: -2, riskDelta: 5, tacticalClarityDelta: -2 }
  })
});
check(
  "høy risiko som feiler gir ekstra medietrykk",
  riskyLoss.clubEffects.mediaPressure > lossConsequences.clubEffects.mediaPressure
);

const goodMatchGain = computeMatchdayConsequences({
  lastMatch: buildSyntheticResult({
    decisionTotals: { eventScoreDelta: 3, xgDeltaFor: 0.4, xgDeltaAgainst: 0, momentumDelta: 2, riskDelta: 0, tacticalClarityDelta: 3 }
  }),
  coachSnapshot: strongCoach,
  historicalScore: 74
}).familiarityGain;
const badMatchGain = computeMatchdayConsequences({
  lastMatch: buildSyntheticResult({
    outcome: "loss",
    decisions: [{ tone: "negative" }, { tone: "negative" }, { tone: "neutral" }],
    decisionTotals: { eventScoreDelta: -3, xgDeltaFor: 0, xgDeltaAgainst: 0.5, momentumDelta: -2, riskDelta: 4, tacticalClarityDelta: -2 }
  }),
  coachSnapshot: weakCoach,
  historicalScore: 40
}).familiarityGain;
check(
  `god kamp gir mer formasjonstilvenning enn dårlig (${goodMatchGain} > ${badMatchGain})`,
  goodMatchGain > badMatchGain && badMatchGain >= 1
);

// Engangsbruk og bakoverkompatibilitet.
check(
  "resultat med consequencesApplied gir ingen ny konsekvens",
  computeMatchdayConsequences({ lastMatch: buildSyntheticResult({ consequencesApplied: true }) }) === null
);
check(
  "gammelt v1-resultat (uten version 2) gir ingen konsekvens",
  computeMatchdayConsequences({ lastMatch: buildSyntheticResult({ version: undefined }) }) === null
);
check("manglende resultat gir ingen konsekvens", computeMatchdayConsequences({ lastMatch: null }) === null);

// --- 6) Kampdag ↔ Club Week-porten -------------------------------------------
console.log("\nKampdag ↔ Club Week-port (kampdagfasen krever spilt kamp):");

const matchDayWeek = { week: 3, phase: "matchday" };
check(
  "uten Club Week-state er porten åpen",
  evaluateClubWeekMatchdayGate({}).isBlocked === false
);
check(
  "utenfor kampdagfasen er porten åpen",
  evaluateClubWeekMatchdayGate({ clubWeekState: { week: 3, phase: "training" } }).isBlocked === false
);
check(
  "kampdagfase uten spilt kamp stenger porten",
  evaluateClubWeekMatchdayGate({ clubWeekState: matchDayWeek }).isBlocked === true
);
check(
  "pågående kampsesjon stenger porten",
  evaluateClubWeekMatchdayGate({
    clubWeekState: matchDayWeek,
    lastMatch: { playedInClubWeek: 3 },
    hasActiveSession: true
  }).isBlocked === true
);
check(
  "kamp fra en tidligere uke teller ikke som ukens kamp",
  evaluateClubWeekMatchdayGate({
    clubWeekState: matchDayWeek,
    lastMatch: { playedInClubWeek: 2 }
  }).isBlocked === true
);
check(
  "gammelt resultat uten ukemerke teller ikke som ukens kamp",
  evaluateClubWeekMatchdayGate({
    clubWeekState: matchDayWeek,
    lastMatch: buildSyntheticResult()
  }).isBlocked === true
);
check(
  "kamp spilt denne uka åpner porten",
  evaluateClubWeekMatchdayGate({
    clubWeekState: matchDayWeek,
    lastMatch: { playedInClubWeek: 3 }
  }).isBlocked === false
);
check(
  "stengt port har en norsk begrunnelse",
  evaluateClubWeekMatchdayGate({ clubWeekState: matchDayWeek }).reason.length > 0 &&
    evaluateClubWeekMatchdayGate({ clubWeekState: matchDayWeek, lastMatch: { playedInClubWeek: 3 } }).reason === ""
);

// --- 6b) Historical Opponent Archetypes v1 -----------------------------------
console.log("\nHistoriske stil-motstandere:");
const histAjax = getHistoricalOpponentProfile("ajax_1971_73_total_football");
check("historisk profil kan hentes", Boolean(histAjax?.id && histAjax.styleTraits));

const histSession = createMatchdaySession({
  teamFit: strongFit,
  formation: wmFormation,
  tactic,
  activeClassifications: [],
  coachContext: strongCoach,
  opponent: histAjax,
  offPitchContext: { team: { fatigue: 30, wear: 30 }, squad: { tacticalClarity: 60 } }
});
check("kampdag kan bruke en historisk motstander", histSession.opponent?.id === "ajax_1971_73_total_football");
check("sesjonen bærer en historisk stil-matchup", Boolean(histSession.historicalMatchup?.matchupScore >= 0));
check(
  "historisk matchup har advantages/vulnerabilities og læringspunkt",
  Array.isArray(histSession.historicalMatchup?.advantages) &&
    Array.isArray(histSession.historicalMatchup?.vulnerabilities) &&
    typeof histSession.historicalMatchup?.historicalLearningPoint === "string"
);
check(
  "historisk motstander gir likevel en motstanderhendelse (via baseStyleId)",
  histSession.events.some((event) => event.id.startsWith("opp_"))
);

histSession.phase = "event_1";
while (getSessionEventIndex(histSession) !== null) {
  const idx = getSessionEventIndex(histSession);
  const ev = histSession.events[idx];
  const res = resolveMatchdayDecision({
    event: ev,
    option: ev.options[0],
    tacticalProfile: histSession.teamFitSnapshot.tacticalProfile,
    matchEngineEffects: histSession.matchEngineEffects,
    coachSnapshot: histSession.coachSnapshot
  });
  histSession.decisions.push(res);
  histSession.phase = idx + 1 < histSession.events.length ? `event_${idx + 2}` : "resolved";
}
const histResult = finalizeMatchdaySession(histSession);
check("historisk resultat bærer historicalMatchup", Boolean(histResult.historicalMatchup));
check(
  "kampforklaringen får en historisk stil-faktor",
  Array.isArray(histResult.explanation?.historicalFactors) && histResult.explanation.historicalFactors.length > 0
);
const histReport = createMatchReport(histResult);
check(
  "rapporten eksponerer arketyp/epoke/skole",
  Boolean(histReport.opponentArchetype && histReport.opponentEra && histReport.opponentTacticalSchool)
);

// --- 7) v1-motoren er intakt -------------------------------------------------
console.log("\nKampdag v1 (regresjon):");
const v1Result = simulateMatchday({
  teamFit: buildTeamFit("strong"),
  formation: wmFormation,
  activeClassifications: []
});
check(
  "simulateMatchday gir fortsatt gyldig resultat",
  v1Result && Number.isInteger(v1Result.score.for) && ["win", "draw", "loss"].includes(v1Result.outcome) && Array.isArray(v1Result.analysis)
);
const v1Report = createMatchReport(v1Result);
check("v1-resultat gir fortsatt gyldig rapport (uten v0.2-felter)", v1Report.scoreLine.includes("–") && v1Report.decisions.length === 0);

// Choice register: first, confirmation, later review, automatic replay.
{
  const event={id:"test",title:"Test",options:[{id:"a",label:"A"},{id:"b",label:"B"}]};
  let r=normalizeChoiceRegister(null);
  const d=()=>choiceDecision(r,event,"level");
  const take=(matchId,optionId="a",automatic=false)=>{r=recordChoice(r,{event,standing:"level",optionId,matchId,eventIndex:0,automatic});};
  check("valgregister starter manuelt",d().stage==="first");
  take("m1");r=completeChoiceMatch(r,"m1");
  check("valgregister bekrefter neste gang",d().stage==="confirm");
  take("m2","b");r=completeChoiceMatch(r,"m2");
  check("valgregister gjenbruker bekreftet valg",d().mode==="automatic"&&d().optionId==="b");
  const snapshot=JSON.stringify(r);
  take("m2","b",true);
  check("valgregister teller ikke samme hendelse dobbelt",JSON.stringify(r)===snapshot);
  check("valgregister skiller stillingsstatus",choiceDecision(r,event,"behind").stage==="first");
  check("valgregister avviser endret svarsett",choiceDecision(r,{...event,options:[...event.options,{id:"c",label:"C"}]},"level").stage==="first");
  for(const id of ["m3","m4","m5"]){take(id,"b",true);r=completeChoiceMatch(r,id);}
  check("valgregister tredje repetisjon etter tre mellomliggende kamper",d().stage==="review");
  take("m6","a");r=completeChoiceMatch(r,"m6");
  check("valgregister innlært etter tre manuelle valg",d().stage==="learned"&&d().optionId==="a");
  const history=r.history.length,key=d().key;
  r=editChoice(r,key,{optionId:"b"});
  check("valgregister redigerer uten tap av historikk",d().optionId==="b"&&r.history.length===history);
  r=editChoice(r,key,{manualOnly:true});
  check("valgregister kan låses til manuelt",d().mode==="manual");
  r=editChoice(r,key,{manualOnly:false});r={...r,enabled:false};
  check("valgregister global avbryter",d().mode==="manual");
  r={...r,enabled:true};
  check("valgregister tåler lagring og omlasting",JSON.stringify(normalizeChoiceRegister(JSON.parse(JSON.stringify(r))))===JSON.stringify(r));
  check("valgregister avviser ikke-lagret automatisk valg",JSON.stringify(recordChoice(r,{event,standing:"level",optionId:"a",matchId:"m7",eventIndex:0,automatic:true}))===JSON.stringify(r));
}

{
  const plans=[{id:"a",name:"A"},{id:"b",name:"B"}];
  const session={events:[{id:"press",title:"Press",options:[{id:"x",label:"X"},{id:"y",label:"Y"}]}],
    activePlanSnapshot:{id:"a"},selectedFormationId:"433",opponent:{matchupStyles:["high_press"]}};
  const plan=planChoiceEvent(session,plans,0);
  check("planregister har eksplisitt behold-alternativ",plan.options[0].label==="Behold A");
  check("planregister skiller tidligere kampplan",plan.id!==planChoiceEvent({...session,activePlanSnapshot:{id:"b"}},plans,0).id);
  check("planregister skiller motstanderstil",plan.id!==planChoiceEvent({...session,opponent:{matchupStyles:["low_block"]}},plans,0).id);
  check("planregister avviser ukjent kontekst",planChoiceEvent({...session,opponent:{}},plans,0)===null);
  let r=recordChoice(null,{event:session.events[0],standing:"level",optionId:"x",matchId:"m",eventIndex:0});
  r=recordChoice(r,{event:plan,standing:"level",optionId:"a",matchId:"m",eventIndex:0,domain:"plan"});
  check("planvalg og hendelsesvalg lagres separat ved samme pause",r.entries.length===2&&r.history.length===2);
  check("planregister teller ikke duplikat",recordChoice(r,{event:plan,standing:"level",optionId:"a",matchId:"m",eventIndex:0,domain:"plan"}).history.length===2);
  r=completeChoiceMatch(r,"m");
  r=recordChoice(r,{event:plan,standing:"level",optionId:"b",matchId:"m2",eventIndex:0,domain:"plan"});
  check("planregister lærer sist bekreftede plan",choiceDecision(r,plan,"level").optionId==="b");
  check("planregister påvirker ikke hendelsespreferanse",choiceDecision(r,session.events[0],"level").stage==="confirm");
}
{
  const systems=[{id:"zonal",label:"Soneforsvar"},{id:"hybrid",label:"Kombinert"},{id:"man_oriented",label:"Mannsorientert"}];
  const session={causalDefensiveMarkingSystemVersion:1,phase:"event_1",events:[{id:"press",title:"Press",options:[{id:"a",label:"A"},{id:"b",label:"B"}]}],
    activePlanSnapshot:{id:"a"},selectedFormationId:"433",markingSystem:"zonal",opponent:{matchupStyles:["high_press"]}};
  const event=markingChoiceEvent(session,systems,0);
  check("markeringsregister har tre gyldige systemer",event.options.length===3);
  check("markeringsregister skiller kampplan",event.id!==markingChoiceEvent({...session,activePlanSnapshot:{id:"b"}},systems,0).id);
  check("markeringsregister skiller formasjon",event.id!==markingChoiceEvent({...session,selectedFormationId:"442"},systems,0).id);
  check("markeringsregister skiller opprinnelig system",event.id!==markingChoiceEvent({...session,markingSystem:"hybrid"},systems,0).id);
  check("markeringsregister avviser ukjent motstanderstil",markingChoiceEvent({...session,opponent:{}},systems,0)===null);
  check("markeringsregister avviser deaktivert motor",markingChoiceEvent({...session,causalDefensiveMarkingSystemVersion:0},systems,0)===null);
  check("markeringsregister avviser ferdig kamp",markingChoiceEvent({...session,phase:"resolved"},systems,0)===null);
  let r=recordChoice(null,{event,standing:"level",optionId:"hybrid",matchId:"m1",eventIndex:0,domain:"marking"});
  r=recordChoice(r,{event:session.events[0],standing:"level",optionId:"a",matchId:"m1",eventIndex:0});
  check("markeringsvalg og hendelsesvalg er separate",r.entries.length===2&&r.history.length===2);
  r=completeChoiceMatch(r,"m1");
  r=recordChoice(r,{event,standing:"level",optionId:"hybrid",matchId:"m2",eventIndex:0,domain:"marking"});
  check("markeringsvalg læres etter to valg",choiceDecision(r,event,"level").optionId==="hybrid");
  check("markeringsvalg kan fortsatt overstyres",choiceDecision(editChoice(r,choiceDecision(r,event,"level").key,{manualOnly:true}),event,"level").mode==="manual");
}
{
  const session={phase:"event_1",events:[{id:"press",title:"Press"}],activePlanSnapshot:{id:"a"},selectedFormationId:"433",markingSystem:"zonal",opponent:{matchupStyles:["high_press"]}};
  const out={playerId:"p1",slotId:"s1",roleId:"r1",position:"CM",name:"Player One"};
  const ranked=[{outPlayerId:"p1",slotId:"s1",inPlayerId:"p2",inName:"Player Two",tiredness:0.6},{outPlayerId:"p1",slotId:"s1",inPlayerId:"p3",inName:"Player Three",tiredness:0.6}];
  const bands={p2:4,p3:4};
  const make=(s=session,o=out,r=ranked,m=60,q=3,b=bands)=>substitutionChoiceEvent(s,o,r,m,q,0,b);
  const event=make();
  check("bytteregister har to gyldige kandidater",event?.options.length===2);
  check("bytteregister avviser brukt kvote",make(session,out,ranked,60,0)===null);
  check("bytteregister avviser manglende eller skadet kandidat",make(session,out,ranked,60,3,{p2:4})===null);
  check("bytteregister skiller minutt",event.id!==make(session,out,ranked,70).id);
  check("bytteregister skiller kvote",event.id!==make(session,out,ranked,60,2).id);
  check("bytteregister skiller rolle",event.id!==make(session,{...out,roleId:"r2"}).id);
  check("bytteregister skiller friskhet",event.id!==make(session,out,ranked,60,3,{p2:2,p3:4}).id);
  check("bytteregister skiller belastning",event.id!==make(session,out,ranked.map(o=>({...o,tiredness:0.1}))).id);
  check("bytteregister skiller stilling",choiceDecision(recordChoice(null,{event,standing:"level",optionId:"p2",matchId:"m1",eventIndex:0,domain:"substitution:s1"}),event,"behind").stage==="first");
  let r=recordChoice(null,{event,standing:"level",optionId:"p2",matchId:"m1",eventIndex:0,domain:"substitution:s1"});
  r=recordChoice(r,{event,standing:"level",optionId:"p2",matchId:"m2",eventIndex:0,domain:"substitution:s1"});
  check("bytteregister gjenbruker bekreftet spiller",choiceDecision(r,event,"level").optionId==="p2");
  check("bytteregister avviser feil automatisk spiller",JSON.stringify(recordChoice(r,{event,standing:"level",optionId:"p3",matchId:"m3",eventIndex:0,domain:"substitution:s1",automatic:true}))===JSON.stringify(r));
}
{
  const focuses=[{id:"pressing",name:"Press"},{id:"build_up",name:"Oppbygging"}];
  const context={formationId:"433",planId:"a",opponent:{isClubProfile:true,homeAway:"home",matchupStyles:["high_press"]},programId:"p",weakness:"balanceScore",fatigueBand:1};
  const event=trainingFocusChoiceEvent(context,focuses);
  check("treningsregister har gyldige fokus",event?.options.length===2);
  check("treningsregister avviser ukjent motstander",trainingFocusChoiceEvent({...context,opponent:{...context.opponent,isClubProfile:false}},focuses)===null);
  check("treningsregister skiller hjemme og borte",event.id!==trainingFocusChoiceEvent({...context,opponent:{...context.opponent,homeAway:"away"}},focuses).id);
  check("treningsregister skiller treningsprogram",event.id!==trainingFocusChoiceEvent({...context,programId:"q"},focuses).id);
  check("treningsregister skiller belastning",event.id!==trainingFocusChoiceEvent({...context,fatigueBand:2},focuses).id);
  check("treningsregister skiller svakhet",event.id!==trainingFocusChoiceEvent({...context,weakness:"pressScore"},focuses).id);
  let r=recordChoice(null,{event,standing:"level",optionId:"pressing",matchId:"m1",eventIndex:0,domain:"training_focus"});
  r=recordChoice(r,{event,standing:"level",optionId:"build_up",matchId:"m2",eventIndex:0,domain:"training_focus"});
  check("treningsregister husker bekreftet fokus",choiceDecision(r,event,"level").optionId==="build_up");
  check("treningsregister teller ikke samme kamp to ganger",recordChoice(r,{event,standing:"level",optionId:"build_up",matchId:"m2",eventIndex:0,domain:"training_focus",automatic:true}).history.length===2);
}
{
  const players=readJson("data/football_players.json").players;
  const legacy=readJson("data/football_formations.json").formations;
  const profiles=readJson("data/football_league_club_profiles.json").profiles;
  const fixture={...profiles.find(p=>p.clubId==="rosenborg"),id:"rosenborg",name:"Rosenborg",
    isClubProfile:true,matchId:"identity-test-fixture",homeAway:"home",round:1};
  const context={formations:legacy,players};
  const baseArgs={teamFit:strongFit,formation:getFormationById("classic_442"),tactic,opponent:fixture};
  const withIdentity=createMatchdaySession({...baseArgs,opponentIdentityContext:context});
  const withoutIdentity=createMatchdaySession(baseArgs);
  const identity=readOpponentFixtureIdentity(withIdentity);
  check("motstanderidentitet: komplett ellever ved avspark",identity?.lineup.length===11);
  check("motstanderidentitet: eldre sesjoner forblir uten identitet",!readOpponentFixtureIdentity(withoutIdentity));
  check("motstanderidentitet: overlever JSON/reload",JSON.stringify(readOpponentFixtureIdentity(JSON.parse(JSON.stringify(withIdentity))))===JSON.stringify(identity));
  check("motstanderidentitet: kampstyrke uendret",JSON.stringify(withIdentity.strengthSnapshot)===JSON.stringify(withoutIdentity.strengthSnapshot));
  check("motstanderidentitet: kampvalg uendret",JSON.stringify(withIdentity.events)===JSON.stringify(withoutIdentity.events));
  check("motstanderidentitet: avviser feil fixture",!readOpponentFixtureIdentity({...withIdentity,opponent:{...fixture,matchId:"other"}}));
  check("motstanderidentitet: avviser duplisert spiller",!readOpponentFixtureIdentity({...withIdentity,opponentIdentity:{...identity,lineup:identity?.lineup.map((p,i)=>i===1?{...p,playerId:identity.lineup[0].playerId}:p)}}));
  check("motstanderidentitet: avviser spiller på egen benk",!readOpponentFixtureIdentity({...withIdentity,benchSnapshot:[{playerId:identity?.lineup[0].playerId}]}));
  check("motstanderidentitet: kvalifisering utelatt",!createOpponentFixtureIdentity({...context,opponent:{...fixture,isPlayoff:true}}));
  check("motstanderidentitet: ukjent formasjon utelatt",!createOpponentFixtureIdentity({...context,opponent:{...fixture,inPossessionShape:"3-5-2"}}));
  check("motstanderidentitet: ukjent klubb utelatt",!createOpponentFixtureIdentity({...context,opponent:{...fixture,id:"unknown"}}));
  check("motstanderidentitet: egne spillere ekskludert",!createOpponentFixtureIdentity({...context,opponent:fixture,ownPlayerIds:players.map(p=>p.id)}));
  const run=session=>{
    const original=Math.random;
    let seed=42;
    try{
      Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
      // Stabilise session id as it participates in deterministic phase selection.
      let next={...session,id:"identity-parity-session"};
      for(let i=0;i<next.events.length+1;i++)next=advanceMatchClock(next);
      return {session:next,result:finalizeMatchdaySession(next)};
    }finally{Math.random=original;}
  };
  const a=run(withIdentity),b=run(withoutIdentity);
  check("motstanderidentitet: tidslinjen er uendret",JSON.stringify(a.session.timeline)===JSON.stringify(b.session.timeline));
  check("motstanderidentitet: sluttresultat uendret",JSON.stringify(a.result.score)===JSON.stringify(b.result.score));
  check("motstanderidentitet: xG uendret",JSON.stringify(a.result.expectedGoals)===JSON.stringify(b.result.expectedGoals));
  check("motstanderidentitet: sluttresultat bevarer identiteten",JSON.stringify(a.result.opponentIdentity)===JSON.stringify(identity));
  check("motstanderidentitet: eldre resultat får ikke påfunnet identitet",!Object.hasOwn(b.result,"opponentIdentity"));
  // Opponent XI is real catalogue data; own players below are explicit test fixtures only.
  const ownMarker={playerId:"__test_marker__",name:"Test marker",slotId:"cb",roleId:"stopper",position:"CB"};
  const ownOther={playerId:"__test_other__",name:"Test other",slotId:"st",roleId:"channel_runner",position:"ST"};
  const marking={...withIdentity,markingSystem:"man_oriented",lineupSnapshot:[ownMarker,ownOther],benchSnapshot:[]};
  const options=individualMarkingOptions(marking),target=options.targets.find(p=>p.position==="ST");
  check("individuell markering: bare aktuelle egne markører",options.markers.length===1&&options.markers[0].playerId===ownMarker.playerId);
  check("individuell markering: ti utespillere kan være mål",options.targets.length===10&&Boolean(target));
  const request={markerId:ownMarker.playerId,targetId:target?.playerId};
  const assigned=applyIndividualMarking(marking,request);
  check("individuell markering: eksplisitt valg lagres",activeIndividualMarking(assigned)?.target.playerId===target?.playerId&&Boolean(target));
  check("individuell markering: opprinnelig sesjon er uendret",!Object.hasOwn(marking,"individualMarking"));
  check("individuell markering: samme valg er idempotent",applyIndividualMarking(assigned,request)===assigned);
  check("individuell markering: reload bevarer oppgaven",Boolean(activeIndividualMarking(JSON.parse(JSON.stringify(assigned)))));
  check("individuell markering: avviser ukjent motspiller",applyIndividualMarking(marking,{...request,targetId:"unknown"})===marking);
  check("individuell markering: avviser spiss som markør",applyIndividualMarking(marking,{...request,markerId:ownOther.playerId})===marking);
  check("individuell markering: avviser keeper som mål",applyIndividualMarking(marking,{...request,targetId:identity?.lineup.find(p=>p.position==="GK")?.playerId})===marking);
  check("individuell markering: avviser soneforsvar",individualMarkingOptions({...marking,markingSystem:"zonal"}).markers.length===0);
  check("individuell markering: systembytte fjerner oppgave",!Object.hasOwn(applyMatchMarkingSystem(assigned,"zonal"),"individualMarking"));
  check("individuell markering: markør ut av banen fjerner oppgave",!Object.hasOwn(discardInvalidIndividualMarking({...assigned,lineupSnapshot:[ownOther]}),"individualMarking"));
  check("individuell markering: ny rolle fjerner oppgave",!activeIndividualMarking({...assigned,lineupSnapshot:[{...ownMarker,roleId:"libero"},ownOther]}));
  check("individuell markering: nytt planvalg fjerner oppgave",!activeIndividualMarking({...assigned,activePlanSnapshot:{id:"different"}}));
  check("individuell markering: annen kamp avviser oppgave",!activeIndividualMarking({...assigned,opponent:{...fixture,matchId:"different"}}));
  check("individuell markering: avsluttet kamp avviser oppgave",!activeIndividualMarking({...assigned,phase:"resolved"}));
  check("individuell markering: eksplisitt nullstilling",!Object.hasOwn(applyIndividualMarking(assigned,{clear:true}),"individualMarking"));
  check("individuell markering: uten identitet ingen alternativer",individualMarkingOptions(withoutIdentity).targets.length===0);
  // Controlled own-role fixtures; names/positions of opponent XI come from the
  // real catalogue. Model hypothesis, not observed individual performance.
  const entry=(id,position,roleId,matchScore,skills=[])=>({playerId:id,name:id,slotId:id,
    position,roleId,matchScore,matchFitKnown:true,sourcedDefensiveReactionSkills:skills});
  const defenders=[
    entry("pilot_cb_high","CB","stopper",80,["marking"]),
    entry("pilot_cb_low","CB","stopper",60,["marking"]),
    entry("pilot_dm","DM","balancing_six",70),
    entry("pilot_lb","LB","support_fullback",70),
    entry("pilot_rb","RB","support_fullback",70)
  ];
  const others=["GK","CM","CM","LW","RW","ST"].map((pos,i)=>entry("pilot_other_"+i,pos,"fixture_role",70));
  const pilot={...withIdentity,markingSystem:"man_oriented",lineupSnapshot:[...defenders,...others],
    benchSnapshot:[],activePlanSnapshot:{id:tactic.id,defensiveLine:"medium"},
    teamFitSnapshot:{tacticalProfile:{balanceScore:70,restDefenseScore:70}}};
  const choose=(markerId,targetId=target?.playerId)=>applyIndividualMarking(pilot,{markerId,targetId});
  const high=choose("pilot_cb_high"),low=choose("pilot_cb_low");
  const phase=(session,roll=.01)=>{let draws=0;const result=resolveOpponentRunSequence(session,{rng:()=>{draws++;return roll;}});
    return {result,draws};};
  const original=phase(pilot),h=phase(high),l=phase(low);
  const eh=h.result?.evidence?.runMarking?.individualMarking,el=l.result?.evidence?.runMarking?.individualMarking;
  check("individuell markering V4: navngitt spiss aktiverer eksisterende fase",Boolean(eh&&el&&eh.targetId===target?.playerId));
  check("individuell markering V4: svakere markør gir større ubalanse",Boolean(eh&&el&&el.probability>eh.probability));
  check("individuell markering V4: samme fem forsvarere fordeles",Boolean(eh&&eh.coverIds.length===4&&new Set([eh.markerId,...eh.coverIds]).size===5));
  check("individuell markering V4: eksisterende risiko erstattes, ikke stables",Boolean(el&&Math.abs(el.probability-Math.min(.82,l.result.evidence.runMarking.baseline+el.penalty))<1e-9&&el.penalty<=.06));
  check("individuell markering V4: ett tilfeldig trekk",original.draws===1&&h.draws===1&&l.draws===1);
  check("individuell markering V4: kontrast kan endre faktisk gjennombrudd",Boolean(eh&&el&&phase(high,(eh.probability+el.probability)/2).result?.status==="contained"&&phase(low,(eh.probability+el.probability)/2).result?.status==="breakthrough"));
  const wingTarget=identity?.lineup.find(p=>p.position==="LW");
  check("individuell markering V4: annet mål endrer ikke denne fasen",JSON.stringify(phase(choose("pilot_cb_low",wingTarget?.playerId)))===JSON.stringify(original));
  check("individuell markering V4: annen egen rolle endrer ikke denne fasen",JSON.stringify(phase(choose("pilot_dm")))===JSON.stringify(original));
  const unverified={...pilot,lineupSnapshot:pilot.lineupSnapshot.map(p=>p.playerId==="pilot_cb_low"?{...p,sourcedDefensiveReactionSkills:[]}:p)};
  check("individuell markering V4: ukjent markeringsferdighet gir ingen effekt",
    JSON.stringify(phase(applyIndividualMarking(unverified,{markerId:"pilot_cb_low",targetId:target?.playerId})))===JSON.stringify(phase(unverified)));
  check("individuell markering V4: soneforsvar får ingen individuell effekt",
    JSON.stringify(phase({...low,markingSystem:"zonal"}))===JSON.stringify(phase({...pilot,markingSystem:"zonal"})));
  check("individuell markering V4: utløpt oppgave gir ingen effekt",
    JSON.stringify(phase({...low,opponent:{...fixture,matchId:"other"}}))===JSON.stringify(phase({...pilot,opponent:{...fixture,matchId:"other"}})));
  check("individuell markering V4: gjenopptak gir samme fase",JSON.stringify(phase(JSON.parse(JSON.stringify(low))))===JSON.stringify(l));
  const pref=individualMarkingChoiceEvent(pilot,-1);
  const id="pilot_cb_high",other="pilot_cb_low";
  const staged=stageIndividualMarkingChoice(pilot,null,-1,"level",id);
  check("individuell markering V5: to relevante alternativer",pref?.options.length===2&&pref.targetId===target?.playerId);
  check("individuell markering V5: eksplisitt oppgave før avspark",activeIndividualMarking(staged)?.marker.playerId===id&&Boolean(staged.managerIndividualMarkingPreference));
  const revised=stageIndividualMarkingChoice(staged,null,-1,"level",other);
  const committed=commitIndividualMarkingChoice(JSON.parse(JSON.stringify(revised)),null,-1,"level");
  check("individuell markering V5: siste eksplisitte valg registreres ved avspark",committed.register?.history.length===1&&committed.register.history[0].optionId===other);
  check("individuell markering V5: avspark fjerner ventende registrering",!Object.hasOwn(committed.session,"managerIndividualMarkingPreference"));
  check("individuell markering V5: ny avsparkregistrering dupliseres ikke",commitIndividualMarkingChoice(revised,committed.register,-1,"level").register.history.length===1);
  check("individuell markering V5: avbrutt oppgave registreres ikke",!commitIndividualMarkingChoice(applyIndividualMarking(staged,{clear:true}),null,-1,"level").register);
  check("individuell markering V5: feil kampfase registreres ikke",!commitIndividualMarkingChoice(staged,null,0,"level").register);
  check("individuell markering V5: ny kampplan avviser ventende valg",!commitIndividualMarkingChoice({...staged,activePlanSnapshot:{...pilot.activePlanSnapshot,id:"changed"}},null,-1,"level").register);
  let learned=recordChoice(null,{event:pref,standing:"level",optionId:id,matchId:"past-1",eventIndex:0,domain:"individual_marking:kickoff"});
  learned=recordChoice(learned,{event:pref,standing:"level",optionId:id,matchId:"past-2",eventIndex:0,domain:"individual_marking:kickoff"});
  const action=choiceDecision(learned,pref,"level");
  check("individuell markering V5: innlært valg påfører ingen oppgave av seg selv",action.mode==="automatic"&&!activeIndividualMarking(pilot));
  check("individuell markering V5: feil gjenbruksnøkkel avvises",stageIndividualMarkingChoice(pilot,learned,-1,"level",id,"wrong")===pilot);
  check("individuell markering V5: avslått læring avviser gjenbruk",stageIndividualMarkingChoice(pilot,{...learned,enabled:false},-1,"level",id,action.key)===pilot);
  const reused=stageIndividualMarkingChoice(pilot,learned,-1,"level",id,action.key);
  const used=commitIndividualMarkingChoice(reused,learned,-1,"level");
  check("individuell markering V5: bekreftet gjenbruk registreres én gang",used.register.history.length===3&&used.register.history.at(-1).source==="automatic");
  const paused={...pilot,phase:"event_1"};
  const pausePref=individualMarkingChoiceEvent(paused,0);
  check("individuell markering V5: avspark og managerpause har separate nøkler",Boolean(pausePref&&pausePref.id!==pref?.id));
  const pauseStage=stageIndividualMarkingChoice(paused,committed.register,0,"behind",id);
  check("individuell markering V5: managerpause har separat historikk",commitIndividualMarkingChoice(pauseStage,committed.register,0,"behind").register.history.length===2);
  check("individuell markering V5: feil stilling avviser registrering",commitIndividualMarkingChoice(pauseStage,committed.register,0,"level").register.history.length===1);
  check("individuell markering V5: manglende ferdighetsbelegg skjuler tilbudet",!individualMarkingChoiceEvent(unverified,-1));
  check("individuell markering V5: soneforsvar skjuler tilbudet",!individualMarkingChoiceEvent({...pilot,markingSystem:"zonal"},-1));
  check("individuell markering V5: annen motstanderfase skjuler tilbudet",!individualMarkingChoiceEvent({...pilot,opponent:{...fixture,tacticalBehaviour:{}}},-1));
  const reportFixture={timeline:[
    {segment:0,range:{from:1,to:20},tacticalPhase:phase(high,.99).result},
    {segment:1,range:{from:21,to:45},tacticalPhase:phase(low,.01).result},
    {segment:2,range:{from:46,to:70},tacticalPhase:original.result},
    {segment:3,range:{from:71,to:90},tacticalPhase:null}
  ],playerStats:{appearances:pilot.lineupSnapshot},markingSystem:"zonal"};
  const frozen=JSON.stringify(reportFixture);
  const review=summarizeIndividualMarkingReview(reportFixture);
  check("individuell markering V9: kun to faktisk gjennomførte faser",review?.periods.length===2);
  check("individuell markering V9: ett avverget og ett gjennombrudd",review?.contained===1&&review?.breakthroughs===1);
  check("individuell markering V9: historiske markører uavhengig av sluttvalg",review?.periods.map(p=>p.markerId).join(",")===id+","+other);
  check("individuell markering V9: fire navngitte sikringsspillere fra kampens snapshot",review?.periods.every(p=>p.cover.length===4&&p.cover.every(c=>c.name===c.playerId)));
  check("individuell markering V9: tidsintervaller bevares",review?.periods[0].from===1&&review?.periods[1].to===45);
  check("individuell markering V9: rapport leser samme historikk",JSON.stringify(createMatchReport(reportFixture).individualMarkingReview)===JSON.stringify(review));
  check("individuell markering V9: JSON-gjenopptak er identisk",JSON.stringify(summarizeIndividualMarkingReview(JSON.parse(frozen)))===JSON.stringify(review));
  check("individuell markering V9: ingen mutasjon",JSON.stringify(reportFixture)===frozen);
  check("individuell markering V9: eldre rapport uten spor",summarizeIndividualMarkingReview({})===null);
  check("individuell markering V9: valgt men ikke spilt oppgave",summarizeIndividualMarkingReview(high)===null);
  check("individuell markering V9: duplikate segmenter avvises",summarizeIndividualMarkingReview({timeline:[reportFixture.timeline[0],reportFixture.timeline[0]]})===null);
  check("individuell markering V9: ugyldig tidsintervall avvises",summarizeIndividualMarkingReview({timeline:[{...reportFixture.timeline[0],range:{from:0,to:99}}]})===null);
  const a10=individualMarkingPeriodAudit(high),b10=individualMarkingPeriodAudit(low);
  check("individuell markering V10: gyldig oppgave snapshot",a10.individualMarkingInstruction?.markerId===id);
  check("individuell markering V10: ingen oppgave uten historikk",!Object.hasOwn(individualMarkingPeriodAudit(pilot),"individualMarkingInstruction"));
  const recorded=[{...reportFixture.timeline[0],...a10},{...reportFixture.timeline[1],...b10},
    {...reportFixture.timeline[2],...b10},{...reportFixture.timeline[3],individualMarkingInstruction:null}];
  const cleared={...pilot,markingSystem:"zonal",timeline:recorded.slice(0,3)};
  check("individuell markering V10: fjernet oppgave er eksplisitt null",individualMarkingPeriodAudit(cleared).individualMarkingInstruction===null);
  const history={...reportFixture,timeline:recorded};
  const instructions=summarizeIndividualMarkingInstructions(history);
  check("individuell markering V10: oppgave skilt fra gjennomført fase",instructions?.assigned===3&&instructions.executed===2&&instructions.notExecuted===1&&instructions.unassigned===1);
  check("individuell markering V10: historisk valgskifte",instructions?.intervals[0].markerName===id&&instructions.intervals[1].markerName===other);
  check("individuell markering V10: fjernet oppgave ikke feil",instructions?.intervals.at(-1).status==="unassigned");
  check("individuell markering V10: eldre perioder ikke rekonstruert",summarizeIndividualMarkingInstructions(reportFixture)===null);
  check("individuell markering V10: rapport identisk etter lagring",JSON.stringify(createMatchReport(JSON.parse(JSON.stringify(history))).individualMarkingInstructions)===JSON.stringify(instructions));
  check("individuell markering V10: motstridende snapshot utelates",summarizeIndividualMarkingInstructions({timeline:[{...recorded[0],...b10}]})===null);
  const consecutive={timeline:[{...recorded[2],segment:0,range:{from:1,to:5}},{...recorded[2],segment:1,range:{from:6,to:10}}]};
  check("individuell markering V10: sammenhengende intervaller grupperes",summarizeIndividualMarkingInstructions(consecutive)?.intervals[0]?.periods===2);
  check("individuell markering V10: hull grupperes ikke",summarizeIndividualMarkingInstructions({timeline:[consecutive.timeline[0],{...consecutive.timeline[1],segment:2,range:{from:11,to:15}}]})?.intervals.length===2);
  const cm433={...pilot,selectedFormationId:"modern_433",causalNamedMarkingHoldingMidfielderVersion:1,
    lineupSnapshot:pilot.lineupSnapshot.map(p=>p.playerId==="pilot_dm"?
      {...p,position:"CM",roleId:"holding_midfielder",matchScore:78}:p)};
  const cmLegacy={...cm433,causalNamedMarkingHoldingMidfielderVersion:undefined};
  const cmUnassigned=phase(cm433);
  check("individuell markering V11: moderne 4-3-3 tilbyr eksplisitt valg",individualMarkingChoiceEvent(cm433,-1)?.options.length===2);
  check("individuell markering V11: gammel lagring får ikke nytt tilbud",!individualMarkingChoiceEvent(cmLegacy,-1));
  check("individuell markering V11: uten oppgave er motorfasen uendret",JSON.stringify(cmUnassigned)===JSON.stringify(phase(cmLegacy)));
  const cmChosen=applyIndividualMarking(cm433,{markerId:id,targetId:target?.playerId});
  const cmPhase=phase(cmChosen);
  const cmEvidence=cmPhase.result?.evidence?.runMarking?.individualMarking;
  check("individuell markering V11: holdende CM sikrer navngitt markør",cmEvidence?.markerId===id&&cmEvidence.coverIds.includes("pilot_dm"));
  check("individuell markering V11: eldre lagring med oppgave uendret",JSON.stringify(phase({...cmChosen,causalNamedMarkingHoldingMidfielderVersion:undefined}))===JSON.stringify(cmUnassigned));
  check("individuell markering V11: fortsatt ett trekk og avgrenset ubalanse",cmPhase.draws===1&&cmEvidence?.penalty<=.06);
  check("individuell markering V11: annen formasjon får ikke CM-unntak",!individualMarkingChoiceEvent({...cm433,selectedFormationId:"total_433"},-1));
  const cmBox={...cm433,lineupSnapshot:cm433.lineupSnapshot.map(p=>p.playerId==="pilot_dm"?{...p,roleId:"box_to_box"}:p)};
  check("individuell markering V11: boks-til-boks er ikke holdende sekser",!individualMarkingChoiceEvent(cmBox,-1));
  check("individuell markering V11: uvalidert stopper avvises",!individualMarkingChoiceEvent({...cm433,lineupSnapshot:cm433.lineupSnapshot.map(p=>p.playerId===id?{...p,sourcedDefensiveReactionSkills:[]}:p)},-1));
  check("individuell markering V11: JSON-gjenopptak er identisk",JSON.stringify(phase(JSON.parse(JSON.stringify(cmChosen))))===JSON.stringify(cmPhase));
  const strongerCM={...cm433,lineupSnapshot:cm433.lineupSnapshot.map(p=>p.playerId==="pilot_other_1"?{...p,matchScore:95,roleId:"box_to_box"}:p)};
  const strongerChosen=applyIndividualMarking(strongerCM,{markerId:id,targetId:target?.playerId});
  const strongerPhase=phase(strongerChosen);
  const strongerNamed=strongerPhase.result?.evidence?.runMarking?.individualMarking;
  check("individuell markering V11.1: eksplisitt sekser velges foran høyere CM-fit",individualMarkingChoiceEvent(strongerCM,-1)?.options.length===2&&strongerNamed?.coverIds.includes("pilot_dm")&&!strongerNamed.coverIds.includes("pilot_other_1"));
  check("individuell markering V11.1: rapportens sikringsenhet samsvarer",strongerPhase.result?.evidence?.supportingPlayers.some(p=>p.playerId==="pilot_dm")&&!strongerPhase.result?.evidence?.supportingPlayers.some(p=>p.playerId==="pilot_other_1"));
  check("individuell markering V11.1: generisk fase uten oppgave er identisk",JSON.stringify(phase(strongerCM))===JSON.stringify(phase({...strongerCM,causalNamedMarkingHoldingMidfielderVersion:undefined})));
  const ambiguous={...strongerCM,lineupSnapshot:strongerCM.lineupSnapshot.map(p=>p.playerId==="pilot_other_1"?{...p,roleId:"holding_midfielder"}:p)};
  check("individuell markering V11.1: to holdende CM gir ikke entydig oppgave",!individualMarkingChoiceEvent(ambiguous,-1)&&JSON.stringify(phase(applyIndividualMarking(ambiguous,{markerId:id,targetId:target?.playerId})))===JSON.stringify(phase(ambiguous)));
  const weakHolding={...strongerCM,lineupSnapshot:strongerCM.lineupSnapshot.map(p=>p.playerId==="pilot_dm"?{...p,matchScore:54}:p)};
  check("individuell markering V11.1: krav til rollefit beholdes",!individualMarkingChoiceEvent(weakHolding,-1)&&JSON.stringify(phase(applyIndividualMarking(weakHolding,{markerId:id,targetId:target?.playerId})))===JSON.stringify(phase(weakHolding)));
  check("individuell markering V11.1: ugyldig mål beholder generisk fase",JSON.stringify(phase(applyIndividualMarking(strongerCM,{markerId:id,targetId:wingTarget?.playerId})))===JSON.stringify(phase(strongerCM)));
  check("individuell markering V11.1: ett trekk og identisk JSON-gjenopptak",strongerPhase.draws===1&&JSON.stringify(phase(JSON.parse(JSON.stringify(strongerChosen))))===JSON.stringify(strongerPhase));





}

console.log(failures === 0 ? "\nAlle sjekker besto." : `\n${failures} sjekk(er) feilet.`);


// Corrected V20: immediate seconds-level episode, not a five-minute
// possession claim. Exercise the real restart and keeper producers.
{
  const assert=(await import("node:assert/strict")).default;
  const {resolveBallHandoff}=await import("../src/football-matchday-ball-handoff.js");
  const {advanceMatchClockBlock}=await import("../src/football-matchday-engine.js");
  const {validateFineClockSave}=await import("../src/football-match-clock-save.js");
  const {highPressPhaseRoll}=await import("../src/football-matchday-high-press-v6.js");
  const xi=["GK","CB","DM","CM","AM","ST","LW","RW","LB","RB","CB"].map((position,i)=>({
    playerId:"bh"+i,roleId:"role_"+position,position,matchFitKnown:true,matchScore:75}));
  const continuation={version:1,basis:"authored_scenario",evidence:"supported",delivery:"short",
    takerId:"bh8",receiverId:"bh2",nextReceiverId:"bh5",deliveryLane:"open",nextLane:"open",
    directOffside:"offside",nextOffside:"clear",deliverySeconds:1,receiverArrivalSeconds:2,
    firstOpponentArrivalSeconds:5,nextReleaseSeconds:3,nextReceiverArrivalSeconds:4,nextOpponentArrivalSeconds:6};
  const restart={lawVersion:"2026/27",basis:"authored_scenario",evidence:"supported",period:0,
    side:"for",kind:"throw_in",case:"legal_play_on",ballInPlay:true,procedureConfirmed:true,
    otherOffenceExcluded:true,continuation};
  const duel={basis:"authored_scenario",evidence:"supported",side:"for",openPlay:true,
    angle:"central",distance:"near",defenderPressure:"none",keeperState:"set",
    shotAccess:"open",lobAccess:"closed",roundAccess:"closed",passAccess:"closed",retentionAccess:"closed",
    actorPlayerId:"bh7",supportPlayerId:null,defenderPlayerId:null};
  const option=(receiverId,at,patch={})=>({receiverId,lane:"open",knownLane:"open",offside:"clear",
    releaseSeconds:at+1,flightSeconds:1,receiverReadySeconds:at+2,defenderArrivalSeconds:at+3,
    defenderContact:"controlled",...patch});
  const pass=(at,carrierId,receiver,support,patch={})=>({kind:"pass",atSeconds:at,carrierId,pressureSeconds:at+2,
    forward:option(receiver,at),support:option(support,at),...patch});
  const a=pass(4,"bh5","bh4","bh2");
  const b=pass(6,"bh4","bh7","bh3");
  const shot={kind:"finish",atSeconds:8,carrierId:"bh7",contactSeconds:9,duel};
  const episode=(actions)=>({version:1,basis:"authored_scenario",evidence:"supported",endSeconds:20,actions});
  const kickoff=(event)=>({id:"ball-episode-test",version:2,phase:"event_1",liveMinute:0,
    matchClockVersion:2,fineClockSpecialistsVersion:1,causalRestartRulesVersion:1,
    causalFinishingDuelVersion:1,causalCompactBlockVersion:1,causalBallContinuationVersion:1,
    selectedTacticId:"central_possession_4231",tacticSnapshot:{id:"central_possession_4231"},
    lineupSnapshot:xi,opponent:{id:"low_block_opponent",strength:72,transitionThreat:77,
      styleTraits:{defensiveCompactness:86,highLine:28}},
    teamFitSnapshot:{historicalScore:70,tacticalProfile:{widthScore:76,buildUpScore:73,balanceScore:72,
      depthScore:73,pressScore:66,restDefenseScore:70,relationshipScore:73,teamScore:75}},
    strengthSnapshot:{finalStrength:74,modifiers:{missing:0}},planMatchup:{edge:1.5},
    timeline:[],events:[event,{id:"next_event"},{id:"last_event"}],decisions:[],substitutions:[],
    planChanges:[],minuteLog:[],score:{for:0,against:0}});
  const start=(actions,patch={})=>kickoff({id:"restart_rule_scenario",restartScenario:{...restart,...patch,openPlayEpisode:episode(actions)}});
  const old=Math.random;
  try{
    Math.random=()=>.99;
    const initial=start([a,b,shot]);
    const run=advanceMatchClockBlock(initial),p=run.timeline[3],ev=p.tacticalPhase.evidence.localBallEpisode;
    assert.equal(run.timeline.length,4);
    assert.deepEqual(ev.actions.map(x=>x.after.seconds),[6,8,9]);
    assert.deepEqual(ev.actions.slice(0,2).map(x=>x.after.playerId),["bh4","bh7"]);
    assert.equal(ev.stop,"shot");assert.equal(ev.randomDraws,1);assert.equal(ev.nextBucketControl,"unknown");
    assert.equal(p.dedicatedShotXg.for,.33);assert.equal(p.chances,1);
    assert.equal(run.minuteLog.filter(x=>x.duelShot).length,1);
    assert.ok(validateFineClockSave({...run,liveMinute:20}));
    assert.deepEqual(advanceMatchClockBlock(JSON.parse(JSON.stringify(initial))).timeline,run.timeline);
    assert.equal(resolveBallHandoff(run),null);
    const resumed={...run,liveMinute:20,phase:"event_2",decisions:[{effects:{}}]};
    const next=advanceMatchClockBlock(resumed);
    assert.equal(next.timeline.length,9);
    assert.equal(next.timeline.slice(4).some(x=>x.tacticalPhase?.evidence?.ballHandoff||x.tacticalPhase?.evidence?.localBallEpisode),false);
    const execute=(actions,patch={})=>advanceMatchClockBlock(start(actions,patch)).timeline[3];
    const intercepted=execute([a,{...b,forward:option("bh7",6,{defenderArrivalSeconds:7.5})},shot]);
    assert.equal(intercepted.tacticalPhase.evidence.localBallEpisode.terminal.control,"against");
    assert.equal(intercepted.tacticalPhase.evidence.localBallEpisode.stop,"unresolved_time_gap");
    const denied=execute([a,{...b,forward:option("bh7",6,{defenderArrivalSeconds:7.5})},
      {...shot,atSeconds:7.5}]);
    assert.equal(denied.tacticalPhase.evidence.localBallEpisode.stop,"no_confirmed_carrier");
    assert.equal(denied.dedicatedShotXg.for,0);
    assert.equal(intercepted.dedicatedShotXg.for,0);
    const support=execute([{...a,forward:option("bh4",4,{knownLane:"covered"})}]);
    assert.equal(support.tacticalPhase.evidence.localBallEpisode.actions[0].route,"support");
    const unknown=execute([{...a,forward:option("bh4",4,{receiverReadySeconds:7})}]);
    assert.equal(unknown.tacticalPhase.evidence.localBallEpisode.terminal.control,"loose");
    const regain=execute([a,{...b,forward:option("bh7",6,{defenderArrivalSeconds:7.5})},
      {kind:"regain",atSeconds:7.5,recovererId:"bh3",arrivalSeconds:8.5,opponentReleaseSeconds:9.5,recoveryContact:"controlled"},
      pass(8.5,"bh3","bh7","bh2"),{...shot,atSeconds:10.5,contactSeconds:11.5}]);
    assert.equal(regain.tacticalPhase.evidence.localBallEpisode.stop,"shot");
    assert.equal(regain.dedicatedShotXg.for,.33);
    assert.equal(execute([a,{...b,atSeconds:12},shot]).tacticalPhase.evidence.localBallEpisode.stop,"unresolved_time_gap");
    assert.equal(execute([a,b,{...shot,duel:{...duel,defenderPressure:"blocking"}}]).dedicatedShotXg.for,0);
    assert.equal(execute([a,b,shot],{continuation:{...continuation,nextOffside:"offside"}}).dedicatedShotXg.for,0);
    // The same conditional policy must branch on the actual receipt or
    // defensive contact, not replay a preselected attacking route.
    const scan=(carrierId,lane,state,seconds)=>({kind:"scan",actorId:carrierId,recipientId:carrierId,lane,state,seconds});
    const signal=(actorId,carrierId,lane,state,seconds)=>({kind:"signal",actorId,recipientId:carrierId,lane,state,seconds});
    const window=(cue,events,orientation="forward")=>({...cue,control:"for",
      decisionSeconds:cue.atSeconds+.5,orientation,information:{version:1,events}});
    const first=window(a,[scan("bh5","forward","open",4),signal("bh2","bh5","support","open",4)]);
    const follow=window(b,[scan("bh4","forward","open",6),scan("bh4","support","covered",6)]);
    const alternate=window(pass(6,"bh2","bh7","bh3"),[scan("bh2","forward","open",6),scan("bh2","support","open",6)]);
    const regainWindow={kind:"regain",control:"against",atSeconds:7.5,recovererId:"bh3",
      arrivalSeconds:8.5,opponentReleaseSeconds:9.5,recoveryContact:"controlled"};
    const recoveryPass=window(pass(8.5,"bh3","bh7","bh2"),[scan("bh3","forward","open",8.5),scan("bh3","support","open",8.5)]);
    const end={...shot,control:"for"};
    const recoveryFinish={...end,atSeconds:10.5,contactSeconds:11.5};
    const windows=[first,follow,alternate,regainWindow,recoveryPass,end,recoveryFinish];
    const policyRun=(w)=>advanceMatchClockBlock(kickoff({id:"restart_rule_scenario",restartScenario:{...restart,
      openPlayEpisode:{version:2,basis:"authored_scenario",evidence:"supported",endSeconds:20,decisionWindows:w}}})).timeline[3];
    const get=p=>p.tacticalPhase.evidence.localBallEpisode;
    const direct=policyRun(windows);
    assert.equal(direct.dedicatedShotXg.for,.33);
    assert.deepEqual(get(direct).actions.slice(0,2).map(x=>x.after.playerId),["bh4","bh7"]);
    const back=policyRun([{...first,orientation:"backwards"},...windows.slice(1)]);
    assert.deepEqual(get(back).actions.slice(0,2).map(x=>x.after.playerId),["bh2","bh7"]);
    assert.equal(back.dedicatedShotXg.for,.33);
    const late=policyRun([{...first,information:{version:1,events:[scan("bh5","forward","open",4.5),
      signal("bh2","bh5","support","open",4)]}},...windows.slice(1)]);
    assert.equal(get(late).actions[0].route,"support");
    const conflict=policyRun([{...first,information:{version:1,events:[...first.information.events,
      signal("bh4","bh5","forward","covered",4)]}},...windows.slice(1)]);
    assert.equal(get(conflict).actions[0].information.lanes.forward.conflict,true);
    assert.equal(get(conflict).actions[0].route,"support");
    const wrong=policyRun([{...first,information:{version:1,events:[signal("bh6","bh5","forward","open",4)]}},...windows.slice(1)]);
    assert.equal(get(wrong).stop,"no_known_pass_window");
    assert.equal(wrong.dedicatedShotXg.for,0);
    const loss={...follow,forward:{...follow.forward,defenderArrivalSeconds:7.5}};
    const recovered=policyRun([first,loss,...windows.slice(2)]);
    assert.deepEqual(get(recovered).actions.map(x=>x.after.seconds),[6,7.5,8.5,10.5,11.5]);
    assert.equal(recovered.dedicatedShotXg.for,.33);
    const deflect=policyRun([first,{...loss,forward:{...loss.forward,defenderContact:"deflected"}},...windows.slice(2)]);
    assert.equal(get(deflect).terminal.control,"loose");assert.equal(deflect.dedicatedShotXg.for,0);
    const uncertain=policyRun([first,loss,alternate,{...regainWindow,recoveryContact:"unknown"},...windows.slice(4)]);
    assert.equal(get(uncertain).terminal.control,"unknown");assert.equal(uncertain.dedicatedShotXg.for,0);
    assert.equal(get(policyRun([...windows,first])).stop,"ambiguous_decision");
    // V3: all players use ONE movement timeline; physical lanes are
    // derived, not supplied in the pass option. Same scenario, only the
    // defender movement changes. Observation at 4 s cannot know 5.5 s.
    const motion=(id,side,path)=>({id,side,path:path.map(([seconds,x,y])=>({seconds,x,y}))});
    const stationary=(id,side,x,y)=>motion(id,side,[[4,x,y],[20,x,y]]);
    const basePlayers=[stationary("bh5","for",30,30),stationary("bh4","for",30,40),
      stationary("bh2","for",20,30),stationary("bh7","for",30,50),stationary("bh3","for",20,40)];
    const spatialPass=(cue,targets)=>({...cue,forward:{...cue.forward,target:targets[0]},support:{...cue.support,target:targets[1]}});
    const gFirst=spatialPass(first,[{x:30,y:40},{x:20,y:30}]);
    const gFollow=spatialPass(follow,[{x:30,y:50},{x:20,y:40}]);
    const gAlternate=spatialPass(alternate,[{x:30,y:50},{x:20,y:40}]);
    const geometryRun=(defender,players=basePlayers,w=[gFirst,gFollow,gAlternate,end])=>
      advanceMatchClockBlock(kickoff({id:"restart_rule_scenario",restartScenario:{...restart,
        openPlayEpisode:{version:3,basis:"authored_scenario",evidence:"supported",endSeconds:20,
          geometry:{basis:"authored_local_trajectories",evidence:"supported",width:68,length:105,
            contactRadius:.5,receiveRadius:.75,players:[...players,defender]},decisionWindows:w}}})).timeline[3];
    const clear=geometryRun(stationary("d1","against",40,35));
    assert.equal(clear.dedicatedShotXg.for,.33);
    assert.equal(get(clear).actions[0].options[0].geometry.firstContact,null);
    const shift=geometryRun(motion("d1","against",[[4,40,35],[5.5,30,35],[20,30,35]]));
    assert.equal(get(shift).actions[0].information.lanes.forward.state,"open");
    assert.equal(get(shift).terminal.control,"against");
    assert.equal(shift.dedicatedShotXg.for,0);
    assert.ok(get(shift).actions[0].after.seconds>5&&get(shift).actions[0].after.seconds<5.5);
    const blocked=geometryRun(stationary("d1","against",30,35));
    assert.equal(get(blocked).actions[0].route,"support");
    const lateReceiver=geometryRun(stationary("d1","against",40,35),basePlayers.map(p=>p.id==="bh4"?
      motion("bh4","for",[[4,30,40],[6,33,40],[20,33,40]]):p));
    assert.equal(get(lateReceiver).terminal.control,"loose");
    assert.equal(lateReceiver.dedicatedShotXg.for,0);
    const {createLocalSpace}=await import("../src/football-matchday-local-space.js");
    const makeSpace=defender=>createLocalSpace({basis:"authored_local_trajectories",evidence:"supported",
      width:68,length:105,contactRadius:.5,receiveRadius:.75,players:[...basePlayers,defender]},xi,4,20);
    const sp=makeSpace(motion("d1","against",[[4,40,35],[5.5,30,35],[20,30,35]]));
    assert.equal(sp.observe("bh5",{x:30,y:40},4),"open");
    assert.equal(sp.observe("bh5",{x:30,y:40},5.5),"covered");
    assert.equal(makeSpace(motion("d1","against",[[4,40,35],[4.1,30,35],[20,30,35]])),null);
    assert.equal(makeSpace(stationary("bh4","against",30,35)),null);
    // V4: same initial positions, actual receipt changes the reference
    // ball and movement duties. No authored pass windows or receiver IDs.
    const {createReactiveLocalSpace,chooseReactivePassWindow}=await import("../src/football-matchday-local-space.js");
    const reactiveGeometry={basis:"authored_local_initial_state",evidence:"supported",width:68,length:105,
      contactRadius:.5,receiveRadius:.75,model:{ownSpeed:4,defenderSpeed:4,reactionSeconds:.3,ballSpeed:15},
      players:[{id:"bh5",side:"for",duty:"hold",x:30,y:25},
        {id:"bh4",side:"for",duty:"depth",x:30,y:35},
        {id:"bh2",side:"for",duty:"support",x:20,y:20},
        {id:"bh7",side:"for",duty:"width",x:60,y:30},
        {id:"d1",side:"against",duty:"press",x:50,y:45},
        {id:"d2",side:"against",duty:"press",x:55,y:55}]};
    const rs=createReactiveLocalSpace(reactiveGeometry,xi,4,20,"bh5");
    assert.ok(rs);assert.equal(rs.presser,"d1");
    const cue=chooseReactivePassWindow(rs,reactiveGeometry,xi,{control:"for",playerId:"bh5",seconds:4},20);
    assert.ok(cue.forward);
    const reactive=advanceMatchClockBlock(kickoff({id:"restart_rule_scenario",restartScenario:{...restart,
      openPlayEpisode:{version:4,basis:"authored_scenario",evidence:"supported",endSeconds:20,geometry:reactiveGeometry}}})).timeline[3];
    const actions=get(reactive).actions;
    assert.ok(actions.length>=1);
    assert.equal(actions[0].result,"received");
    assert.equal(actions[0].after.playerId,cue.forward.receiverId);
    assert.equal(actions[0].movement.presser,"d1");
    assert.equal(reactive.dedicatedShotXg.for,0);
    if(actions.length>1){
      const received=actions[0].after;
      assert.equal(actions[1].before.playerId,received.playerId);
      for(const p of actions[1].movement.targets){
        const old=rs.pos(p.id,received.seconds);
        assert.ok(Math.hypot(old.x-p.from.x,old.y-p.from.y)<1e-8);
      }
    }
    const received=actions[0].after;
    const nextSpace=createReactiveLocalSpace(reactiveGeometry,xi,received.seconds,20,received.playerId,rs);
    assert.ok(nextSpace);
    assert.notDeepEqual(nextSpace.targets,rs.targets);
    assert.equal(createReactiveLocalSpace({...reactiveGeometry,model:{...reactiveGeometry.model,ownSpeed:99}},xi,4,20,"bh5"),null);
    // V5: controlled interception switches the attacking direction and
    // both sets of duties without a new scripted event or time bucket.
    const {resolveReactiveExchange}=await import("../src/football-matchday-local-space.js");
    const exchangeConfig={basis:"authored_local_initial_state",evidence:"supported",twoSided:true,width:68,length:105,
      contactRadius:1,receiveRadius:.75,model:{ownSpeed:3,defenderSpeed:2,reactionSeconds:.1,ballSpeed:12,
        controlBallSpeed:15,contestRadius:1.5},
      players:[{id:"bh5",side:"for",attackDuty:"hold",defendDuty:"press",x:30,y:25},
        {id:"bh4",side:"for",attackDuty:"depth",defendDuty:"screen",x:30,y:36},
        {id:"bh2",side:"for",attackDuty:"support",defendDuty:"screen",x:20,y:20},
        {id:"d1",side:"against",attackDuty:"hold",defendDuty:"press",x:31.2,y:34},
        {id:"d2",side:"against",attackDuty:"depth",defendDuty:"screen",x:42,y:31}]};
    // Deterministic small geometry sweep: require an actual engine-driven
    // interception and subsequent opponent pass, not a mocked output.
    let scenario,exchange;
    for(const x of [31.2]){
      for(const y of [29,30]){
        const candidate={...exchangeConfig,players:exchangeConfig.players.map(p=>p.id==="d1"?{...p,x,y}:p)};
        const run=resolveReactiveExchange(candidate,xi,{control:"for",playerId:"bh5",seconds:4},20);
        if(run?.actions[0]?.result==="intercepted_controlled"&&run.actions[1]?.before.control==="against"){
          scenario=candidate;exchange=run;break;
        }
      }
      if(exchange)break;
    }
    assert.ok(exchange,"two-sided local model must execute an actual controlled turnover and opponent pass");
    assert.equal(exchange.actions[0].after.playerId,"d1");
    assert.equal(exchange.actions[1].before.playerId,"d1");
    assert.equal(exchange.actions[1].before.seconds,exchange.actions[0].after.seconds);
    assert.equal(exchange.actions[1].movement.side,"against");
    assert.equal(exchange.actions[1].movement.targets.find(p=>p.id==="bh5").duty,"press");
    const beforeSwap=createReactiveLocalSpace(scenario,xi,4,20,"bh5");
    for(const p of exchange.actions[1].movement.targets){
      const previous=beforeSwap.pos(p.id,exchange.actions[1].before.seconds);
      assert.ok(Math.hypot(previous.x-p.from.x,previous.y-p.from.y)<1e-8);
    }
    const unconfirmed=resolveReactiveExchange({...scenario,model:{...scenario.model,controlBallSpeed:5}},xi,
      {control:"for",playerId:"bh5",seconds:4},20);
    assert.equal(unconfirmed.actions[0].after.control,"loose");
    assert.equal(unconfirmed.actions.length,1);
    assert.equal(unconfirmed.stop,"unresolved_ball_contact");
    const twoSided=advanceMatchClockBlock(kickoff({id:"restart_rule_scenario",restartScenario:{...restart,
      openPlayEpisode:{version:5,basis:"authored_scenario",evidence:"supported",endSeconds:20,geometry:scenario}}})).timeline[3];
    assert.deepEqual(get(twoSided).actions,exchange.actions);
    assert.equal(get(twoSided).nextBucketControl,"unknown");
    assert.deepEqual(twoSided.dedicatedShotXg,{for:0,against:0});
    // V6: the same blocked ball now triggers a physical recovery race.
    const {resolveLooseBallRace}=await import("../src/football-matchday-local-space.js");
    const looseConfig={...scenario,looseBallPolicy:"bounded_ground_roll_v1",
      model:{...scenario.model,controlBallSpeed:5,residualBallSpeed:3,rollSeconds:1,contestSeconds:.12}};
    const localRace=resolveReactiveExchange(looseConfig,xi,{control:"for",playerId:"bh5",seconds:4},20);
    assert.equal(localRace.actions[0].after.control,"loose");
    assert.equal(localRace.actions[1].kind,"loose_ball");
    assert.equal(localRace.actions[1].result,"controlled_recovery");
    assert.ok(localRace.actions[1].after.seconds>localRace.actions[0].after.seconds);
    assert.equal(localRace.actions[1].after.playerId,"d1");
    const v6=advanceMatchClockBlock(kickoff({id:"restart_rule_scenario",restartScenario:{...restart,
      openPlayEpisode:{version:6,basis:"authored_scenario",evidence:"supported",endSeconds:20,geometry:looseConfig}}})).timeline[3];
    assert.deepEqual(get(v6).actions,localRace.actions);
    assert.deepEqual(v6.dedicatedShotXg,{for:0,against:0});
    const raceStart=createReactiveLocalSpace(looseConfig,xi,4,20,"bh5");
    const boundary=resolveLooseBallRace(looseConfig,xi,raceStart,{control:"loose",playerId:null,seconds:4},
      {x:67.9,y:50},{x:1,y:0},20);
    assert.equal(boundary.result,"out_of_play");
    const tie=resolveLooseBallRace({...looseConfig,model:{...looseConfig.model,contestSeconds:1}},xi,raceStart,
      {control:"loose",playerId:null,seconds:4},{x:30.6,y:27},{x:0,y:0},20);
    assert.equal(tie.result,"contested_recovery");
    assert.equal(tie.terminal.playerId,null);
    // V7: actual geometry creates one autonomous shot. Both sides
    // share the same goal geometry and the same shot accounting owner.
    const shotConfig={...looseConfig,shotPolicy:"ground_shot_v1",
      model:{...looseConfig.model,shotSpeed:24,shotRange:22,keeperReach:.7},
      players:[{id:"bh5",side:"for",attackDuty:"hold",defendDuty:"press",x:34,y:90},
        {id:"bh4",side:"for",attackDuty:"hold",defendDuty:"screen",x:24,y:86},
        {id:"bh0",side:"for",attackDuty:"hold",defendDuty:"screen",isKeeper:true,x:34,y:2},
        {id:"d1",side:"against",attackDuty:"hold",defendDuty:"screen",isKeeper:true,x:34,y:103},
        {id:"d2",side:"against",attackDuty:"hold",defendDuty:"screen",x:44,y:97}]};
    let draws=0;
    const ctx={rng:()=>{draws++;return .01;},planId:"central_possession_4231",eventId:"restart_rule_scenario",period:0};
    const shotRun=resolveReactiveExchange(shotConfig,xi,{control:"for",playerId:"bh5",seconds:4},20,ctx);
    assert.equal(shotRun.stop,"shot");assert.equal(shotRun.actions[0].kind,"finish");
    assert.equal(shotRun.finish.evidence.duelShot.side,"for");
    assert.equal(shotRun.finish.status,"goal");assert.equal(draws,1);
    const miss=resolveReactiveExchange(shotConfig,xi,{control:"for",playerId:"bh5",seconds:4},20,
      {...ctx,rng:()=>.99});
    assert.equal(miss.finish.status,"missed");
    assert.equal(miss.finish.evidence.duelShot.quality,shotRun.finish.evidence.duelShot.quality);
    assert.equal(miss.finish.evidence.geometry.firstContact,null);
    const blockedShot=resolveReactiveExchange({...shotConfig,model:{...shotConfig.model,defenderSpeed:5},
      players:shotConfig.players.map(p=>p.id==="d2"?{...p,x:30.25,y:101,defendDuty:"press"}:p)},
      xi,{control:"for",playerId:"bh5",seconds:4},20,{...ctx,rng:()=>{throw Error("blocked ray must not draw");}});
    assert.equal(blockedShot.finish.status,"blocked");
    assert.equal(blockedShot.finish.evidence.randomDraws,0);
    assert.ok(blockedShot.finish.evidence.duelShot.quality>0);
    const reverse={...shotConfig,players:shotConfig.players.map(p=>({...p,y:105-p.y,
      ...(p.id==="d1"?{isKeeper:false,x:34,y:15}:p.id==="d2"?{isKeeper:true,x:34,y:103}:
        p.id==="bh0"?{x:34,y:2}:p.id==="bh5"?{x:44,y:8}:{})}))};
    const reverseRun=resolveReactiveExchange(reverse,xi,{control:"against",playerId:"d1",seconds:4},20,ctx);
    assert.equal(reverseRun.finish?.evidence.duelShot.side,"against");
    assert.equal(reverseRun.finish.evidence.duelShot.shooterPlayerId,null);
    const noKeeper={...shotConfig,players:shotConfig.players.map(p=>p.id==="d1"?{...p,isKeeper:false}:p)};
    const noShot=resolveReactiveExchange(noKeeper,xi,{control:"for",playerId:"bh5",seconds:4},4.9,ctx);
    assert.equal(noShot.finish,undefined);
    const v7=advanceMatchClockBlock(kickoff({id:"restart_rule_scenario",restartScenario:{...restart,
      openPlayEpisode:{version:7,basis:"authored_scenario",evidence:"supported",endSeconds:20,geometry:shotConfig}}})).timeline[3];
    assert.equal(get(v7).finish.evidence.duelShot.quality,v7.dedicatedShotXg.for);
    assert.equal(v7.chances,1);
    assert.equal(get(v7).nextBucketControl,"unknown");
    // V8: allocate complementary team targets on the shared local pitch.
    const orgConfig={...shotConfig,organizationPolicy:"complementary_targets_v1",
      organization:{spacing:4,supportDepth:6,coverDepth:5,shiftLimit:8},
      players:[{id:"bh5",side:"for",attackDuty:"hold",defendDuty:"press",x:30,y:40},
        {id:"bh4",side:"for",attackDuty:"support",defendDuty:"screen",x:23,y:35},
        {id:"bh2",side:"for",attackDuty:"support",defendDuty:"screen",x:24,y:34},
        {id:"bh7",side:"for",attackDuty:"depth",defendDuty:"press",x:31,y:46},
        {id:"bh6",side:"for",attackDuty:"width",defendDuty:"screen",x:12,y:42},
        {id:"bh1",side:"for",attackDuty:"rest",defendDuty:"screen",x:30,y:23},
        {id:"bh0",side:"for",attackDuty:"hold",defendDuty:"screen",isKeeper:true,x:34,y:2},
        {id:"d1",side:"against",attackDuty:"support",defendDuty:"press",x:38,y:45},
        {id:"d2",side:"against",attackDuty:"depth",defendDuty:"press",x:40,y:49},
        {id:"d3",side:"against",attackDuty:"rest",defendDuty:"screen",x:34,y:56},
        {id:"d4",side:"against",attackDuty:"width",defendDuty:"screen",x:53,y:45},
        {id:"d0",side:"against",attackDuty:"hold",defendDuty:"screen",isKeeper:true,x:34,y:103}]};
    const orgSpace=createReactiveLocalSpace(orgConfig,xi,4,20,"bh5");
    assert.ok(orgSpace);assert.equal(orgSpace.organization.presserId,"d1");
    assert.ok(orgSpace.organization.coverId);
    const separation=sp=>{
      for(const side of ["for","against"]){
        const list=sp.targets.filter(p=>p.side===side);
        for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++)
          assert.ok(Math.hypot(list[i].target.x-list[j].target.x,list[i].target.y-list[j].target.y)>=4-1e-8);
      }
    };
    separation(orgSpace);
    const by=id=>orgSpace.targets.find(p=>p.id===id);
    assert.equal(by("bh4").slot,"support");assert.equal(by("bh2").slot,"support");
    assert.ok(by("bh1").target.y<by("bh4").target.y);
    assert.ok(by("bh7").target.y>40);
    assert.equal(by("bh6").target.x,5);
    assert.ok(by(orgSpace.organization.coverId).target.y>40);
    const reversedOrder=createReactiveLocalSpace({...orgConfig,players:[...orgConfig.players].reverse()},xi,4,20,"bh5");
    assert.deepEqual(reversedOrder.targets,orgSpace.targets);
    const switched=createReactiveLocalSpace(orgConfig,xi,5,20,"d1",orgSpace);
    assert.ok(switched);separation(switched);
    assert.equal(switched.side,"against");assert.equal(switched.organization.carrierId,"d1");
    for(const p of switched.targets)assert.deepEqual(p.from,orgSpace.pos(p.id,5));
    const v8=advanceMatchClockBlock(kickoff({id:"restart_rule_scenario",restartScenario:{...restart,
      openPlayEpisode:{version:8,basis:"authored_scenario",evidence:"supported",endSeconds:20,geometry:orgConfig}}})).timeline[3];
    assert.ok(get(v8).actions.length);
    assert.equal(get(v8).actions[0].movement.organization.coverId,orgSpace.organization.coverId);
    assert.equal(get(v8).nextBucketControl,"unknown");
    assert.equal(createReactiveLocalSpace({...orgConfig,organization:{...orgConfig.organization,spacing:99}},xi,4,20,"bh5"),null);
    // V9: one physical shot, delayed keeper reach, hold vs parry,
    // distribution and no duplicate shot in the existing ledger.
    const keeperConfig={...shotConfig,keeperPolicy:"reactive_ground_keeper_v1",
      organizationPolicy:"complementary_targets_v1",organization:{spacing:4,supportDepth:6,coverDepth:5,shiftLimit:8},
      model:{...shotConfig.model,keeperReactionSeconds:.05,keeperMoveSpeed:9,keeperCatchSpeed:28}};
    let keeperDraws=0;
    const keeperCtx={...ctx,rng:()=>{keeperDraws++;return .01;}};
    const held=resolveReactiveExchange(keeperConfig,xi,{control:"for",playerId:"bh5",seconds:4},20,keeperCtx);
    assert.equal(held.finish.status,"saved");
    assert.equal(held.actions[0].after.control,"against");
    assert.equal(held.actions[0].after.playerId,"d1");
    assert.equal(held.finish.evidence.geometry.keeperResponse.technique,"held");
    assert.equal(held.finish.evidence.randomDraws,0);
    const parried=resolveReactiveExchange({...keeperConfig,model:{...keeperConfig.model,keeperCatchSpeed:10}},
      xi,{control:"for",playerId:"bh5",seconds:4},20,keeperCtx);
    assert.equal(parried.actions[0].after.control,"loose");
    assert.equal(parried.actions[1].kind,"loose_ball");
    assert.equal(parried.actions[1].source,"keeper_parry");
    assert.equal(parried.actions.filter(a=>a.kind==="finish").length,1);
    assert.equal(keeperDraws,0);
    const lateKeeper=resolveReactiveExchange({...keeperConfig,model:{...keeperConfig.model,keeperReactionSeconds:1}},
      xi,{control:"for",playerId:"bh5",seconds:4},20,keeperCtx);
    assert.equal(lateKeeper.finish.status,"goal");assert.equal(keeperDraws,1);
    assert.equal(held.finish.probability,lateKeeper.finish.probability);
    const v9=advanceMatchClockBlock(kickoff({id:"restart_rule_scenario",restartScenario:{...restart,
      openPlayEpisode:{version:9,basis:"authored_scenario",evidence:"supported",endSeconds:20,geometry:keeperConfig}}})).timeline[3];
    assert.equal(get(v9).finish.status,"saved");
    assert.equal(v9.dedicatedShotXg.for,get(v9).finish.probability);
    assert.equal(v9.chances,1);assert.equal(get(v9).nextBucketControl,"unknown");
    // V10: the exact V9 geometry can generate another shot only after
    // subsequent genuine control. Each shot has its own ledger identity.
    const multiConfig={...keeperConfig,shotLedgerPolicy:"ordered_local_shots_v1"};
    const multi=resolveReactiveExchange(multiConfig,xi,{control:"for",playerId:"bh5",seconds:4},20,ctx);
    assert.ok(multi.shots.length>=2);
    assert.deepEqual(multi.shots.map(f=>f.localShotOrdinal),multi.shots.map((_,i)=>i+1));
    assert.equal(multi.shots[0].status,"saved");
    assert.ok(multi.shots[1].evidence.geometry.releaseSeconds>multi.shots[0].resolvedSeconds);
    assert.equal(multi.actions.filter(a=>a.kind==="finish").length,multi.shots.length);
    const multiStart=kickoff({id:"restart_rule_scenario",restartScenario:{...restart,
      openPlayEpisode:{version:10,basis:"authored_scenario",evidence:"supported",endSeconds:20,geometry:multiConfig}}});
    const multiRun=advanceMatchClockBlock(multiStart),mp=multiRun.timeline[3],me=get(mp);
    const localRows=multiRun.minuteLog.filter(a=>a.localShotOrdinal!==undefined);
    assert.equal(localRows.length,me.shots.length);
    assert.ok(localRows.length>=2);
    for(const side of ["for","against"])assert.ok(Math.abs(mp.dedicatedShotXg[side]-
      me.shots.filter(f=>f.side===side).reduce((sum,f)=>sum+f.probability,0))<1e-9);
    assert.equal(mp.chances,me.shots.length);
    assert.ok(validateFineClockSave({...multiRun,liveMinute:20}));
    // V23: enabling the league diagnostics must not cause another scoring
    // owner, another local episode, or another draw on a specialist event.
    const combined=advanceMatchClockBlock({...multiStart,causalLeagueLocalPilotVersion:1,causalLeagueLocalLooseBallVersion:1});
    assert.deepEqual(combined.timeline[3],mp);
    assert.deepEqual(combined.minuteLog.filter(a=>a.localShotOrdinal!==undefined),localRows);
    assert.equal(combined.timeline[3].tacticalPhase.evidence.leagueLocalPilot,undefined);
    assert.ok(validateFineClockSave({...combined,liveMinute:20}));
    assert.deepEqual(advanceMatchClockBlock(JSON.parse(JSON.stringify(multiStart))).timeline,multiRun.timeline);
    const corrupt=JSON.parse(JSON.stringify({...multiRun,liveMinute:20}));
    corrupt.minuteLog.find(a=>a.localShotOrdinal===2).localShotOrdinal=1;
    assert.equal(validateFineClockSave(corrupt),false);
    // V24: carry changes the actual ball position before a new shot.
    const carryConfig={...multiConfig,carryPolicy:"controlled_ground_carry_v1",
      model:{...multiConfig.model,carrySpeed:3,carryDistance:5},
      players:multiConfig.players.map(p=>p.id==="bh5"?{...p,y:73}:
        p.id==="bh4"?{...p,y:67}:p.id==="d2"?{...p,x:52,y:97}:p)};
    const carried=resolveReactiveExchange(carryConfig,xi,{control:"for",playerId:"bh5",seconds:4},20,ctx);
    assert.equal(carried.actions[0].kind,"carry");assert.equal(carried.actions[0].result,"carry_retained");
    assert.ok(carried.actions[0].geometry.actualPoint.y>73);
    const nextAction=carried.actions[1];
    assert.deepEqual(nextAction.movement.targets.find(p=>p.id==="bh5").from,carried.actions[0].geometry.actualPoint);
    assert.ok(carried.shots.length);
    const challenged=resolveReactiveExchange({...carryConfig,model:{...carryConfig.model,defenderSpeed:6},
      players:carryConfig.players.map(p=>p.id==="d2"?{...p,x:31,y:74,defendDuty:"press"}:p)},
      xi,{control:"for",playerId:"bh5",seconds:4},20,ctx);
    assert.equal(challenged.actions[0].result,"carry_challenged");
    assert.equal(challenged.actions[0].after.control,"loose");
    assert.equal(challenged.actions[1].source,"carry_challenge");
    assert.ok(challenged.actions[0].after.seconds<challenged.actions[0].geometry.arrivalSeconds);
    const carryStart=kickoff({id:"restart_rule_scenario",restartScenario:{...restart,
      openPlayEpisode:{version:11,basis:"authored_scenario",evidence:"supported",endSeconds:20,geometry:carryConfig}}});
    const carryRun=advanceMatchClockBlock(carryStart),cp=carryRun.timeline[3],ce=get(cp);
    assert.equal(ce.actions[0].kind,"carry");
    assert.ok(ce.shots.length);
    assert.ok(validateFineClockSave({...carryRun,liveMinute:20}));
    assert.equal(carryRun.minuteLog.filter(a=>a.localShotOrdinal!==undefined).length,ce.shots.length);
    // V25: pressure radius is not the radius of actual ball access.
    const duelConfig={...carryConfig,duelPolicy:"pressure_and_ball_access_v1",
      model:{...carryConfig.model,defenderSpeed:7,tackleRadius:0.35,shieldSpeed:2,shieldSeconds:.5},
      players:carryConfig.players.map(p=>p.id==="d2"?{...p,x:31,y:72,defendDuty:"press"}:p)};
    const shielded=resolveReactiveExchange(duelConfig,xi,{control:"for",playerId:"bh5",seconds:4},20,ctx);
    assert.equal(shielded.actions[0].result,"carry_under_pressure");
    assert.equal(shielded.actions[0].after.control,"for");
    assert.equal(shielded.actions[1].kind,"defensive_duel");
    assert.equal(shielded.actions[1].result,"shielded_retained");
    assert.equal(shielded.actions[1].geometry.ballContact,null);
    assert.deepEqual(shielded.actions[2].movement.targets.find(p=>p.id==="bh5").from,shielded.actions[1].geometry.point);
    const tackled=resolveReactiveExchange({...duelConfig,model:{...duelConfig.model,defenderSpeed:7,tackleRadius:0.8},
      players:duelConfig.players.map(p=>p.id==="d2"?{...p,x:31,y:73}:p)},
      xi,{control:"for",playerId:"bh5",seconds:4},20,ctx);
    assert.equal(tackled.actions[1].result,"ball_challenged");
    assert.equal(tackled.actions[1].after.control,"loose");
    assert.equal(tackled.actions[2].kind,"loose_ball");
    assert.equal(tackled.actions[2].source,"defensive_duel");
    assert.equal(resolveReactiveExchange({...duelConfig,model:{...duelConfig.model,tackleRadius:1}},
      xi,{control:"for",playerId:"bh5",seconds:4},20,ctx),null);
    const duelStart=kickoff({id:"restart_rule_scenario",restartScenario:{...restart,
      openPlayEpisode:{version:12,basis:"authored_scenario",evidence:"supported",endSeconds:20,geometry:duelConfig}}});
    const duelRun=advanceMatchClockBlock(duelStart),dp=duelRun.timeline[3],de=get(dp);
    assert.equal(de.actions[1].result,"shielded_retained");
    assert.ok(validateFineClockSave({...duelRun,liveMinute:20}));
    assert.equal(duelRun.minuteLog.filter(a=>a.localShotOrdinal!==undefined).length,de.shots.length);
    // V26: transitions are triggered by confirmed side changes, not
    // a loose touch, a clock bucket, or another roll.
    const transitionConfig={...carryConfig,duelPolicy:"pressure_and_ball_access_v1",
      transitionPolicy:"loss_reaction_v1",transition:{windowSeconds:3,pressSeconds:1.2,supportSeconds:2,fallDepth:8},
      model:{...carryConfig.model,tackleRadius:.45,shieldSpeed:2,shieldSeconds:.5}};
    const transitionRun=resolveReactiveExchange(transitionConfig,xi,{control:"for",playerId:"bh5",seconds:4},20,ctx);
    assert.ok(transitionRun.transitions.length);
    const firstTransition=transitionRun.transitions[0];
    assert.equal(firstTransition.choice,"fall");
    assert.equal(firstTransition.lossSeconds,transitionRun.actions.find(a=>a.after.control==="against").after.seconds);
    assert.ok(transitionRun.transitions.every(z=>z.decisionSeconds-z.lossSeconds<3));
    assert.ok(transitionRun.actions.some(a=>a.movement?.targets.some(p=>p.slot==="recovery_depth")));
    const {chooseLossResponse}=await import("../src/football-matchday-local-transition.js");
    const fixture={...transitionConfig,players:transitionConfig.players.map(p=>p.id==="bh5"?{...p,x:30,y:40}:p.id==="bh4"?{...p,x:30,y:35}:p.id==="d2"?{...p,x:30,y:42}:p)};
    const points=fixture.players.map(p=>({...p,at:{x:p.x,y:p.y}})),carrier=points.find(p=>p.id==="d2");
    const transitionLoss={seconds:5,winner:"against"};
    assert.equal(chooseLossResponse(fixture,points,carrier,xi,5,transitionLoss).choice,"counterpress");
    const noCover=points.map(p=>p.id==="bh4"?{...p,at:{x:55,y:60}}:p);
    assert.equal(chooseLossResponse(fixture,noCover,carrier,xi,5,transitionLoss).choice,"delay");
    const far=noCover.map(p=>p.id==="bh5"?{...p,at:{x:60,y:80}}:p);
    assert.equal(chooseLossResponse(fixture,far,carrier,xi,5,transitionLoss).choice,"fall");
    assert.equal(chooseLossResponse(fixture,points,carrier,xi,8,transitionLoss),null);
    const transitionStart=kickoff({id:"restart_rule_scenario",restartScenario:{...restart,
      openPlayEpisode:{version:13,basis:"authored_scenario",evidence:"supported",endSeconds:20,geometry:transitionConfig}}});
    const transitionMatch=advanceMatchClockBlock(transitionStart);
    assert.ok(get(transitionMatch.timeline[3]).transitions.length);
    assert.ok(validateFineClockSave({...transitionMatch,liveMinute:20}));
    // V27: identical geometry, different declared effective capacity.
    const capacityConfig={...transitionConfig,capacityPolicy:"individual_task_capacity_v1",
      players:transitionConfig.players.map(p=>({...p,capacity:{basis:"nominal_task_capacity",evidence:"supported",
        speedCap:4,acceleration:4,reactionSeconds:.15,readiness:1}}))};
    const capacityRun=resolveReactiveExchange(capacityConfig,xi,{control:"for",playerId:"bh5",seconds:4},20,ctx);
    const reduced=resolveReactiveExchange({...capacityConfig,players:capacityConfig.players.map(p=>p.id==="bh5"?
      {...p,capacity:{...p.capacity,readiness:.5}}:p)},xi,{control:"for",playerId:"bh5",seconds:4},20,ctx);
    assert.equal(capacityRun.actions[0].result,"carry_retained");
    assert.equal(reduced.actions[0].result,"carry_retained");
    assert.deepEqual(reduced.actions[0].geometry.actualPoint,capacityRun.actions[0].geometry.actualPoint);
    assert.ok(reduced.actions[0].after.seconds>capacityRun.actions[0].after.seconds);
    assert.equal(resolveReactiveExchange({...capacityConfig,players:capacityConfig.players.map(p=>p.id==="bh5"?
      {...p,capacity:undefined}:p)},xi,{control:"for",playerId:"bh5",seconds:4},20,ctx),null);
    const capacityStart=kickoff({id:"restart_rule_scenario",restartScenario:{...restart,
      openPlayEpisode:{version:14,basis:"authored_scenario",evidence:"supported",endSeconds:20,geometry:capacityConfig}}});
    const capacityMatch=advanceMatchClockBlock(capacityStart);
    assert.equal(get(capacityMatch.timeline[3]).actions[0].result,"carry_retained");
    assert.ok(validateFineClockSave({...capacityMatch,liveMinute:20}));
    // V28: serialized completed-action checkpoints reproduce the
    // uninterrupted event stream, including shot ordinals and RNG.
    {
      const cfg28={...capacityConfig,continuationPolicy:"resumable_live_play_v1"};
      const ctx28={...ctx,continuitySeed:"v28-fixture"};
      const {resolveContinuousPlay}=await import("../src/football-matchday-local-space.js");
      const init28={control:"for",playerId:"bh5",seconds:4};
      const full28=resolveReactiveExchange(cfg28,xi,init28,90,{...ctx28,actionBudget:120});
      const pause28=resolveReactiveExchange(cfg28,xi,init28,90,{...ctx28,actionBudget:1});
      assert.equal(pause28.stop,"checkpoint");
      const saved28=JSON.parse(JSON.stringify(pause28.continuity.checkpoint));
      const resumed28=resolveContinuousPlay(cfg28,xi,init28,90,{...ctx28,actionBudget:1,checkpoint:saved28});
      assert.deepEqual(resumed28,full28);
      assert.ok(full28.actions.length>12);
      const altered28=JSON.parse(JSON.stringify(saved28));altered28.positions[0].x+=1;
      assert.equal(resolveReactiveExchange(cfg28,xi,init28,90,{...ctx28,checkpoint:altered28}),null);
      assert.equal(resolveReactiveExchange(cfg28,xi,init28,90,{...ctx28,continuitySeed:"another-seed",checkpoint:saved28}),null);
      const start28=kickoff({id:"restart_rule_scenario",restartScenario:{...restart,
        openPlayEpisode:{version:15,basis:"authored_scenario",evidence:"supported",endSeconds:20,geometry:cfg28}}});
      const match28=advanceMatchClockBlock(start28);
      assert.equal(get(match28.timeline[3]).continuity.checkpoint,null);
      assert.ok(validateFineClockSave({...match28,liveMinute:20}));
    }
    // A keeper save is the first shot; an actual subsequent attack can
    // finish once, within the same local episode, with both shots booked.
    let keeperId;
    for(let i=0;i<5000;i++){const id="episode-keeper-"+i;
      const roll=highPressPhaseRoll({id},"3:finishing-duel");if(roll>.4&&roll<.7){keeperId=id;break;}}
    assert.ok(keeperId);
    const keeper={...duel,period:0,side:"against",ballControl:"controlled",actorPlayerId:"bh0",
      defenderPlayerId:"bh1",keeperContinuation:{version:1,basis:"authored_scenario",evidence:"supported",
        keeperId:"bh0",contact:"catchable",technique:"hold",parryZone:"safe",keeperRecoverySeconds:2,
        attackerArrivalSeconds:4,defenderArrivalSeconds:3,releaseSeconds:3,outletArrivalSeconds:2,
        outletLane:"closed",outletId:"bh2"},openPlayEpisode:episode([
          pass(0,"bh0","bh2","bh1"),pass(2,"bh2","bh7","bh3"),{...shot,atSeconds:4,contactSeconds:5}])};
    const saved=advanceMatchClockBlock({...kickoff({id:"finishing_duel_scenario",finishingScenario:keeper}),id:keeperId});
    const kp=saved.timeline[3];
    assert.equal(kp.tacticalPhase.status,"saved");assert.equal(kp.tacticalPhase.evidence.localBallEpisode.stop,"shot");
    assert.deepEqual(kp.dedicatedShotXg,{for:.33,against:.33});
    assert.equal(kp.chances,2);assert.equal(saved.minuteLog.filter(x=>x.duelShot).length,2);
    assert.ok(validateFineClockSave({...saved,liveMinute:20}));
  }finally{Math.random=old;}
  console.log("OK: local ball episode seconds, receipt, interception, regain, shot ownership and no cross-bucket possession");
}
// Confirmed injury injection at a revealed manager pause, not live RNG.
{
  const base=createMatchdaySession({teamFit:strongFit,formation:getFormationById("classic_442"),tactic,opponent});
  const lineup=Array.from({length:11},(_,i)=>({playerId:"inj-"+i,name:"Player "+i,slotId:"inj-slot-"+i,position:i===0?"GK":"CM",onFrom:0,matchScore:70}));
  const first=advanceMatchClock({...base,phase:"event_1",lineupSnapshot:lineup,benchSnapshot:[]});
  const pause={...first,liveMinute:first.timeline.at(-1).range.to};
  const injury={weeksOut:3,kind:"overload"};
  const original=JSON.stringify(pause);
  const withdrawn=applyConfirmedMatchInjuryWithdrawal(pause,{playerId:"inj-1",injury});
  check("confirmed injury removes one outfield player",withdrawn.lineupSnapshot.length===10);
  check("missing slot uses canonical penalty",withdrawn.strengthSnapshot.modifiers.missing===1&&withdrawn.strengthSnapshot.modifiers.incompletePenalty===11);
  check("team strength drops once",withdrawn.strengthSnapshot.finalStrength===pause.strengthSnapshot.finalStrength-11);
  check("already played timeline preserved",JSON.stringify(withdrawn.timeline)===JSON.stringify(pause.timeline));
  check("injury withdrawal does not alter previous score",JSON.stringify(withdrawn.score)===JSON.stringify(pause.score));
  check("injury appears in match log",withdrawn.minuteLog.at(-1).type==="injury");
  check("original session is not mutated",JSON.stringify(pause)===original);
  check("duplicate withdrawal rejected",applyConfirmedMatchInjuryWithdrawal(withdrawn,{playerId:"inj-1",injury})===withdrawn);
  check("keeper injury deferred to explicit keeper handling",applyConfirmedMatchInjuryWithdrawal(pause,{playerId:"inj-0",injury})===pause);
  const hidden={...pause,liveMinute:0};
  check("unrevealed pause cannot withdraw player",applyConfirmedMatchInjuryWithdrawal(hidden,{playerId:"inj-1",injury})===hidden);
  const normalNext=advanceMatchClock({...pause,phase:"event_2"});
  const reducedNext=advanceMatchClock({...withdrawn,phase:"event_2"});
  check("subsequent period has lower own xG in undertall",reducedNext.timeline.at(-1).expectedGoals.for<normalNext.timeline.at(-1).expectedGoals.for);
  check("subsequent period has higher opponent xG in undertall",reducedNext.timeline.at(-1).expectedGoals.against>normalNext.timeline.at(-1).expectedGoals.against);
  const report=finalizeMatchdaySession(reducedNext);
  check("withdrawal survives into final report",report.injuryWithdrawals?.[0]?.playerId==="inj-1");
  check("report keeps actual injury minute",report.playerStats.appearances.find(p=>p.playerId==="inj-1")?.minutes===pause.liveMinute);
}
// Automatic late-match overload: actual revealed pause, no bench, once only.
{
  const base=createMatchdaySession({teamFit:strongFit,formation:getFormationById("classic_442"),tactic,opponent});
  const lineup=Array.from({length:11},(_,i)=>({playerId:"late-"+i,name:"Player "+i,slotId:"late-slot-"+i,position:i===0?"GK":"CM",onFrom:0,matchScore:70}));
  let session={...base,lineupSnapshot:lineup,benchSnapshot:[]};
  for(let i=1;i<=3;i++)session=advanceMatchClock({...session,phase:"event_"+i});
  const pause={...session,liveMinute:session.timeline.at(-1).range.to};
  const conditions=lineup.map(p=>({playerId:p.playerId,name:p.name,load:100,form:0,matchesPlayed:8,minutesPlayed:720,consecutiveFullMatches:8,injury:null}));
  const before=JSON.stringify(pause);
  const hit=resolveLateMatchOverload(pause,{conditions,rng:()=>0});
  check("automatic injury reduces outfield lineup",hit.lineupSnapshot.length===10&&hit.injuryWithdrawals[0].playerId==="late-1");
  check("keeper is excluded in pilot",hit.lineupSnapshot.some(p=>p.position==="GK"));
  check("automatic injury preserves elapsed score",JSON.stringify(hit.score)===JSON.stringify(pause.score));
  check("only one live withdrawal opportunity",resolveLateMatchOverload(hit,{conditions,rng:()=>0})===hit);
  check("automatic injury does not mutate prior session",JSON.stringify(pause)===before);
  const miss=resolveLateMatchOverload(pause,{conditions,rng:()=>0.99});
  check("no-hit session retains exposure for eligible players",miss.liveInjuryExposure.length===10&&miss.lineupSnapshot.length===11);
  check("reload of no-hit pause does not reroll",JSON.stringify(resolveLateMatchOverload(JSON.parse(JSON.stringify(miss)),{conditions,rng:()=>0}))===JSON.stringify(miss));
  const hidden={...pause,liveMinute:0};
  check("no hidden future injury before pause",resolveLateMatchOverload(hidden,{conditions,rng:()=>0})===hidden);
  const bench={...pause,benchSnapshot:[{playerId:"bench-1"}]};
  check("bench without valid slot fit does not trigger unresolvable injury",!resolveLateMatchOverload(bench,{conditions,rng:()=>0}).pendingMatchInjury);
  const replacement={...pause,benchSnapshot:[{playerId:"bench-1",name:"Reserve",fitBySlot:{"late-slot-1":{matchScore:65}}}]};
  const forced=resolveLateMatchOverload(replacement,{conditions,rng:()=>0});
  check("injury with valid replacement requires manager action",forced.pendingMatchInjury?.playerId==="late-1");
  check("clock stops until mandatory replacement",advanceMatchClock(forced)===forced);
  check("finalization refuses unresolved injury",finalizeMatchdaySession(forced)===null);
  check("forced injury survives reload",JSON.parse(JSON.stringify(forced)).pendingMatchInjury?.minute===pause.liveMinute);
  check("reload cannot reroll pending injury",resolveLateMatchOverload(JSON.parse(JSON.stringify(forced)),{conditions,rng:()=>0.99}).pendingMatchInjury?.playerId==="late-1");
  check("unrelated substitution cannot bypass injury",applyMatchdaySubstitution(forced,{outPlayerId:"late-2",inPlayerId:"bench-1",minute:pause.liveMinute})===forced);
  check("wrong minute cannot bypass injury",applyMatchdaySubstitution(forced,{outPlayerId:"late-1",inPlayerId:"bench-1",minute:pause.liveMinute-1})===forced);
  const replaced=applyMatchdaySubstitution(forced,{outPlayerId:"late-1",inPlayerId:"bench-1",minute:pause.liveMinute,gameState:"level"});
  check("mandatory replacement clears pending injury",replaced.pendingMatchInjury===null);
  check("replacement restores eleven active players",replaced.lineupSnapshot.length===11&&!replaced.lineupSnapshot.some(p=>p.playerId==="late-1"));
  check("injury replacement consumes one normal substitution",replaced.substitutions.length===1);
  check("replacement does not apply undertall penalty",replaced.strengthSnapshot.finalStrength===pause.strengthSnapshot.finalStrength);
  check("injury ledger retains replacement and duration",replaced.injuryWithdrawals?.[0]?.replacementId==="bench-1"&&replaced.injuryWithdrawals[0].injury.weeksOut>0);
  const replacedReport=finalizeMatchdaySession(advanceMatchClock(replaced));
  check("forced substitution preserves injured player's minutes",replacedReport.playerStats.appearances.find(p=>p.playerId==="late-1")?.minutes===pause.liveMinute);
  check("replacement gets remaining minutes",replacedReport.playerStats.appearances.find(p=>p.playerId==="bench-1")?.minutes===90-pause.liveMinute);
  check("forced injury survives final report",replacedReport.injuryWithdrawals?.[0]?.replacementId==="bench-1");
  const early={...pause,phase:"event_2"};
  check("earlier decision pauses retain existing behavior",resolveLateMatchOverload(early,{conditions,rng:()=>0})===early);
  const final=advanceMatchClock(hit);
  const report=finalizeMatchdaySession(final);
  check("automatic injury survives report",report.injuryWithdrawals?.[0]?.playerId==="late-1");
  check("live risk ledger survives report",report.liveInjuryExposure?.length===1);
  check("final report has real minutes for injury",report.playerStats.appearances.find(p=>p.playerId==="late-1")?.minutes===pause.liveMinute);
}
// 3.1: three revealed pauses with cumulative exposure and reserve keeper.
{
  const base=createMatchdaySession({teamFit:strongFit,formation:getFormationById("classic_442"),tactic,opponent});
  const lineup=Array.from({length:11},(_,i)=>({playerId:"multi-"+i,name:"Player "+i,slotId:"multi-slot-"+i,position:i===0?"GK":"CM",onFrom:0,matchScore:70}));
  const conditions=lineup.map(p=>({playerId:p.playerId,name:p.name,load:100,form:0,consecutiveFullMatches:8,injury:null}));
  const first=advanceMatchClock({...base,phase:"event_1",lineupSnapshot:lineup,benchSnapshot:[]});
  const pause={...first,liveMinute:first.timeline.at(-1).range.to};
  const opts={conditions,multiPause:true,rng:()=>0.99};
  const miss=resolveLateMatchOverload(pause,opts);
  check("3.1 first revealed pause gets injury check",miss.injuryPauseChecks?.join(",")==="0");
  check("3.1 first pause reserves partial risk",miss.liveInjuryExposure.length===10&&miss.liveInjuryExposure.every(e=>e.chance>0&&e.chance<0.0125));
  const reload=JSON.parse(JSON.stringify(miss));
  check("3.1 reload cannot reroll a checked pause",resolveLateMatchOverload(reload,{...opts,rng:()=>0})===reload);
  const second=advanceMatchClock({...miss,phase:"event_2"});
  const secondPause={...second,liveMinute:second.timeline.at(-1).range.to};
  const secondMiss=resolveLateMatchOverload(secondPause,opts);
  check("3.1 second pause adds incremental exposure",secondMiss.injuryPauseChecks.join(",")==="0,1"&&secondMiss.liveInjuryExposure.every(e=>e.chance>miss.liveInjuryExposure.find(p=>p.playerId===e.playerId).chance));
  const third=advanceMatchClock({...secondMiss,phase:"event_3"});
  const thirdPause={...third,liveMinute:third.timeline.at(-1).range.to};
  const thirdMiss=resolveLateMatchOverload(thirdPause,opts);
  check("3.1 last pause retains original total risk cap",thirdMiss.injuryPauseChecks.join(",")==="0,1,2"&&thirdMiss.liveInjuryExposure.every(e=>e.chance<=0.0125));
  check("3.1 no duplicate per-player probability records",new Set(thirdMiss.liveInjuryExposure.map(e=>e.playerId)).size===thirdMiss.liveInjuryExposure.length);
  const hit=resolveLateMatchOverload(pause,{...opts,rng:()=>0});
  check("3.1 early injury changes active lineup",hit.lineupSnapshot.length===10&&hit.injuryWithdrawals[0].minute===pause.liveMinute);
  check("3.1 early injury leaves elapsed score intact",JSON.stringify(hit.score)===JSON.stringify(pause.score));
  check("3.1 early injury leaves elapsed timeline intact",JSON.stringify(hit.timeline)===JSON.stringify(pause.timeline));
  const keeperBench=[{playerId:"reserve-gk",name:"Reserve GK",naturalPositions:["GK"],fitBySlot:{"multi-slot-0":{matchScore:65}}},{playerId:"reserve-cm",name:"Reserve CM",naturalPositions:["CM"],fitBySlot:{"multi-slot-0":{matchScore:30}}}];
  const keeperPause={...pause,benchSnapshot:keeperBench};
  const keeper=resolveLateMatchOverload(keeperPause,{...opts,rng:()=>0});
  check("3.1 reserve keeper enables keeper injury",keeper.pendingMatchInjury?.playerId==="multi-0");
  check("3.1 keeper replacement is restricted to natural keeper",keeper.pendingMatchInjury?.allowedReplacementIds?.join(",")==="reserve-gk");
  check("3.1 outfield replacement of injured keeper is rejected",applyMatchdaySubstitution(keeper,{outPlayerId:"multi-0",inPlayerId:"reserve-cm",minute:pause.liveMinute})===keeper);
  const replacement=applyMatchdaySubstitution(keeper,{outPlayerId:"multi-0",inPlayerId:"reserve-gk",minute:pause.liveMinute});
  check("3.1 reserve keeper clears mandatory injury",replacement.pendingMatchInjury===null&&replacement.lineupSnapshot.some(p=>p.playerId==="reserve-gk"&&p.position==="GK"));
  check("3.1 injury keeper substitution preserves eleven players",replacement.lineupSnapshot.length===11&&replacement.substitutions.length===1);
  check("3.1 keeper injury record retains actual replacement",replacement.injuryWithdrawals[0].replacementId==="reserve-gk");
  const withoutKeeper=resolveLateMatchOverload({...pause,benchSnapshot:[keeperBench[1]]},{...opts,rng:()=>0});
  check("3.1 no reserve keeper leaves emergency case deferred",!withoutKeeper.pendingMatchInjury&&withoutKeeper.lineupSnapshot.some(p=>p.playerId==="multi-0"));
  check("3.1 unrevealed pause never changes injury state",resolveLateMatchOverload({...pause,liveMinute:0},opts).injuryPauseChecks===undefined);
}
// 3.2: goalkeeper injury with no reserve keeper. Manager chooses on-field replacement.
{
  const base=createMatchdaySession({teamFit:strongFit,formation:getFormationById("classic_442"),tactic,opponent});
  const lineup=Array.from({length:11},(_,i)=>({playerId:"em-"+i,name:"Player "+i,slotId:"em-slot-"+i,position:i===0?"GK":"CM",onFrom:0,matchScore:70}));
  const first=advanceMatchClock({...base,phase:"event_1",lineupSnapshot:lineup,benchSnapshot:[]});
  const pause={...first,liveMinute:first.timeline.at(-1).range.to};
  const conditions=lineup.map(p=>({playerId:p.playerId,name:p.name,load:100,consecutiveFullMatches:8,injury:null}));
  const opts={conditions,multiPause:true,emergencyKeeper:true,rng:()=>0};
  const pending=resolveLateMatchOverload(pause,opts);
  check("3.2 keeper injury stops match with no bench",pending.pendingMatchInjury?.playerId==="em-0"&&pending.pendingMatchInjury.allowedEmergencyKeeperIds.length===10);
  check("3.2 unresolved emergency keeper blocks clock",advanceMatchClock(pending)===pending);
  check("3.2 unresolved emergency keeper blocks finalization",finalizeMatchdaySession(pending)===null);
  check("3.2 invalid emergency choice cannot advance match",resolveEmergencyKeeper(pending,{playerId:"em-0"})===pending&&resolveEmergencyKeeper(pending,{playerId:"external"})===pending);
  const restored=JSON.parse(JSON.stringify(pending));
  check("3.2 reload does not redraw keeper injury",resolveLateMatchOverload(restored,opts)===restored);
  const chosen=resolveEmergencyKeeper(restored,{playerId:"em-2"});
  check("3.2 emergency choice resumes match",chosen.pendingMatchInjury===null);
  check("3.2 emergency keeper inherits the keeper slot only",chosen.lineupSnapshot.filter(p=>p.position==="GK").length===1&&chosen.lineupSnapshot.some(p=>p.playerId==="em-2"&&p.slotId==="em-slot-0"&&p.emergencyKeeper));
  check("3.2 previous outfield slot is vacant",!chosen.lineupSnapshot.some(p=>p.slotId==="em-slot-2"));
  check("3.2 no fabricated keeper proficiency",chosen.lineupSnapshot.find(p=>p.playerId==="em-2").matchFitKnown===false);
  check("3.2 emergency change is not an ordinary substitution",chosen.substitutions.length===0&&chosen.lineupSnapshot.length===10);
  check("3.2 canonical missing-player penalty applied once",chosen.strengthSnapshot.modifiers.missing===1&&chosen.strengthSnapshot.modifiers.incompletePenalty===11);
  check("3.2 past score and timeline stay unchanged",JSON.stringify(chosen.score)===JSON.stringify(pause.score)&&JSON.stringify(chosen.timeline)===JSON.stringify(pause.timeline));
  const later=advanceMatchClock({...chosen,phase:"event_2"});
  const normal=advanceMatchClock({...chosen,phase:"event_2",lineupSnapshot:chosen.lineupSnapshot.map(p=>({...p,emergencyKeeper:false}))});
  check("3.2 emergency keeper increases future opponent xG",later.timeline.at(-1).expectedGoals.against>normal.timeline.at(-1).expectedGoals.against);
  const report=finalizeMatchdaySession(later);
  check("3.2 keeper's original appearance ends at injury minute",report.playerStats.appearances.find(p=>p.playerId==="em-0")?.minutes===pause.liveMinute);
  check("3.2 outfielder retains all played minutes",report.playerStats.appearances.find(p=>p.playerId==="em-2")?.minutes===90);
  check("3.2 emergency keeper identity survives final injury record",report.injuryWithdrawals?.[0]?.emergencyKeeperId==="em-2");
  const reserve={playerId:"em-reserve",name:"Reserve",naturalPositions:["GK"],fitBySlot:{"em-slot-0":{matchScore:65}}};
  const withReserve=resolveLateMatchOverload({...pause,benchSnapshot:[reserve]},opts);
  check("3.2 natural reserve keeper takes precedence",withReserve.pendingMatchInjury?.allowedReplacementIds?.includes("em-reserve")&&!withReserve.pendingMatchInjury.allowedEmergencyKeeperIds);
  const outfieldReserve={playerId:"em-bench",name:"Outfield bench",naturalPositions:["CM"],fitBySlot:{"em-slot-0":{matchScore:30}}};
  const withBench=resolveLateMatchOverload({...pause,benchSnapshot:[outfieldReserve]},opts);
  check("3.2 bench without keeper still permits emergency role",withBench.pendingMatchInjury?.allowedEmergencyKeeperIds?.includes("em-2"));
  check("3.2 normal substitution cannot bypass emergency decision",applyMatchdaySubstitution(withBench,{outPlayerId:"em-0",inPlayerId:"em-bench",minute:pause.liveMinute})===withBench);
  check("3.2 emergency choice works with unused outfield bench",resolveEmergencyKeeper(withBench,{playerId:"em-2"}).pendingMatchInjury===null);
  const fitReserve={...outfieldReserve,fitBySlot:{...outfieldReserve.fitBySlot,"em-slot-2":{matchScore:65}}};
  const availablePending=resolveLateMatchOverload({...pause,benchSnapshot:[fitReserve]},opts);
  const vacancy=resolveEmergencyKeeper(availablePending,{playerId:"em-2"});
  const filled=applyEmergencyVacancySubstitution(vacancy,{inPlayerId:"em-bench"});
  check("3.2 vacancy filling restores eleven players",filled.lineupSnapshot.length===11);
  check("3.2 vacancy filling keeps emergency keeper in goal",filled.lineupSnapshot.some(p=>p.playerId==="em-2"&&p.position==="GK"&&p.emergencyKeeper));
  check("3.2 vacancy filling restores vacant slot with actual bench player",filled.lineupSnapshot.some(p=>p.playerId==="em-bench"&&p.slotId==="em-slot-2"&&p.position==="CM"));
  check("3.2 vacancy filling consumes exactly one substitution",filled.substitutions.length===1&&filled.substitutions[0].outPlayerId==="em-0");
  check("3.2 vacancy filling removes only missing-player penalty",filled.strengthSnapshot.modifiers.missing===0&&filled.strengthSnapshot.modifiers.incompletePenalty===0);
  check("3.2 no duplicate vacancy filling",applyEmergencyVacancySubstitution(filled,{inPlayerId:"em-bench"})===filled);
  check("3.2 unknown reserve rejected",applyEmergencyVacancySubstitution(vacancy,{inPlayerId:"invalid"})===vacancy);
  check("3.2 vacancy cannot be filled with exhausted quota",applyEmergencyVacancySubstitution({...vacancy,substitutions:[{inPlayerId:"used1"},{inPlayerId:"used2"},{inPlayerId:"used3"}]},{inPlayerId:"em-bench"}).lineupSnapshot.length===10);
  check("3.2 vacancy filling preserves past score and timeline",JSON.stringify(filled.timeline)===JSON.stringify(pause.timeline)&&JSON.stringify(filled.score)===JSON.stringify(pause.score));
  const filledReport=finalizeMatchdaySession(advanceMatchClock({...filled,phase:"event_2"}));
  check("3.2 filled reserve receives actual playing minutes",filledReport.playerStats.appearances.find(p=>p.playerId==="em-bench")?.minutes===90-pause.liveMinute);
  check("3.2 replacement recorded with injury",filledReport.injuryWithdrawals[0].replacementId==="em-bench");
  check("3.2 original injured keeper minutes unchanged",filledReport.playerStats.appearances.find(p=>p.playerId==="em-0")?.minutes===pause.liveMinute);
  // 3.2.3: retain a vacancy across subsequent revealed pauses and reload.
  const deferred=advanceMatchClock({...vacancy,phase:"event_2"});
  const secondMinute=deferred.timeline.at(-1).range.to;
  const secondPause=JSON.parse(JSON.stringify({...deferred,liveMinute:secondMinute}));
  check("3.2.3 no replacement before later pause is revealed",applyEmergencyVacancySubstitution({...secondPause,liveMinute:secondMinute-1},{inPlayerId:"em-bench"}).lineupSnapshot.length===10);
  check("3.2.3 no replacement outside a decision pause",applyEmergencyVacancySubstitution({...secondPause,phase:"resolved"},{inPlayerId:"em-bench"}).lineupSnapshot.length===10);
  const deferredFilled=applyEmergencyVacancySubstitution(secondPause,{inPlayerId:"em-bench"});
  check("3.2.3 later pause restores eleven after reload",secondMinute>pause.liveMinute&&deferredFilled.lineupSnapshot.length===11);
  check("3.2.3 substitution uses actual later minute",deferredFilled.substitutions.at(-1)?.minute===secondMinute);
  check("3.2.3 injury timestamp remains distinct from replacement",deferredFilled.injuryWithdrawals[0]?.minute===pause.liveMinute&&deferredFilled.injuryWithdrawals[0]?.replacementMinute===secondMinute);
  check("3.2.3 later replacement does not rewrite played periods",JSON.stringify(deferredFilled.timeline)===JSON.stringify(secondPause.timeline)&&JSON.stringify(deferredFilled.score)===JSON.stringify(secondPause.score));
  check("3.2.3 later replacement consumes one substitution",deferredFilled.substitutions.length===1);
  check("3.2.3 later replacement removes only missing-player penalty",deferredFilled.strengthSnapshot.modifiers.missing===0&&deferredFilled.lineupSnapshot.some(p=>p.playerId==="em-2"&&p.emergencyKeeper));
  check("3.2.3 later replacement cannot repeat",applyEmergencyVacancySubstitution(deferredFilled,{inPlayerId:"em-bench"})===deferredFilled);
  const deferredReport=finalizeMatchdaySession(deferredFilled);
  check("3.2.3 substitute minutes start at later pause",deferredReport.playerStats.appearances.find(p=>p.playerId==="em-bench")?.minutes===90-secondMinute);
  check("3.2.3 original keeper minutes unaffected by delayed replacement",deferredReport.playerStats.appearances.find(p=>p.playerId==="em-0")?.minutes===pause.liveMinute);
}
// 3.2.2: explicit terminal injury state, no competition result invented.
{
  const base=createMatchdaySession({teamFit:strongFit,formation:getFormationById("classic_442"),tactic,opponent});
  const lineup=Array.from({length:7},(_,i)=>({playerId:"ab-"+i,name:"Player "+i,slotId:"ab-slot-"+i,position:i===0?"GK":"CM",onFrom:0,matchScore:70}));
  const first=advanceMatchClock({...base,phase:"event_1",lineupSnapshot:lineup,benchSnapshot:[],playedPlayers:[],substitutions:[]});
  const minute=first.timeline.at(-1).range.to;
  const pause={...first,liveMinute:minute};
  const injury={weeksOut:3};
  const event={playerId:"ab-0",injury};
  const previous=JSON.stringify(pause);
  const stopped=abandonMatchForInjury(pause,event);
  check("3.2.2 seven down to six terminates match",stopped.abandonment?.playersRemaining===6&&stopped.lineupSnapshot.length===6);
  check("3.2.2 keeper injury needs no emergency selection after abandonment",stopped.pendingMatchInjury===null&&stopped.abandonment?.playerId==="ab-0");
  check("3.2.2 source session unmodified",JSON.stringify(pause)===previous);
  check("3.2.2 no score or played timeline changes",JSON.stringify(stopped.score)===JSON.stringify(pause.score)&&JSON.stringify(stopped.timeline)===JSON.stringify(pause.timeline));
  check("3.2.2 injury recorded exactly once",stopped.injuryWithdrawals?.length===1&&stopped.injuryWithdrawals[0].injury.weeksOut===3);
  check("3.2.2 all actual appearances end at abandonment minute",stopped.playedPlayers.length===7&&stopped.playedPlayers.every(p=>p.to===minute));
  check("3.2.2 no further clock movement",advanceMatchClock(stopped)===stopped&&advanceMatchClockBlock(stopped)===stopped);
  check("3.2.2 normal finalization forbidden",finalizeMatchdaySession(stopped)===null);
  check("3.2.2 reload cannot repeat terminal injury",(()=>{const restored=JSON.parse(JSON.stringify(stopped));return abandonMatchForInjury(restored,event)===restored})());
  check("3.2.2 unrevealed pause rejected",(()=>{const hidden={...pause,liveMinute:minute-1};return abandonMatchForInjury(hidden,event)===hidden})());
  check("3.2.2 eight players do not trigger abandonment",(()=>{const eight={...pause,lineupSnapshot:[...lineup,{...lineup[1],playerId:"ab-7",slotId:"ab-slot-7"}]};return abandonMatchForInjury(eight,event)===eight})());
  const reserve={playerId:"ab-res",name:"Reserve",naturalPositions:["GK"],fitBySlot:{"ab-slot-0":{matchScore:65}}};
  check("3.2.2 unused substitution defers abandonment",(()=>{const bench={...pause,benchSnapshot:[reserve]};return abandonMatchForInjury(bench,event)===bench})());
  check("3.2.2 exhausted substitution quota permits abandonment",abandonMatchForInjury({...pause,benchSnapshot:[reserve],substitutions:[{inPlayerId:"used1"},{inPlayerId:"used2"},{inPlayerId:"used3"}]},event).abandonment?.playersRemaining===6);
  check("3.2.2 outfield injury also terminates at six",abandonMatchForInjury(pause,{playerId:"ab-1",injury}).abandonment?.playerId==="ab-1");
  const record=createAbandonedMatchRecord(stopped);
  check("3.2.2 separate pending administrative record",record?.status==="abandoned"&&record.officialScore===null&&record.outcome===null&&record.abandonment.adjudication==="pending");
  check("3.2.2 observed score and actual time preserved",record?.playedMinutes===minute&&JSON.stringify(record.observedScore)===JSON.stringify(pause.score));
  check("3.2.2 no invented 90 minute appearances",record?.playerStats.appearances.length===7&&record.playerStats.appearances.every(p=>p.minutes===minute));
  check("3.2.2 stable record identity on reload",record?.id===createAbandonedMatchRecord(JSON.parse(JSON.stringify(stopped)))?.id);
  check("3.2.2 ordinary session cannot produce abandoned record",createAbandonedMatchRecord(pause)===null);
  // RC2: opt-in automatic trigger only, before the app can enable it.
  const conditions=lineup.map(p=>({playerId:p.playerId,load:100,consecutiveFullMatches:8,injury:null}));
  const opts={conditions,multiPause:true,emergencyKeeper:true,allowAbandonment:true,rng:()=>0};
  const automatic=resolveLateMatchOverload(pause,opts);
  check("3.2.2 RC2 automatic seventh player injury stops match",automatic.abandonment?.playersRemaining===6&&automatic.lineupSnapshot.length===6);
  check("3.2.2 RC2 terminal injury takes precedence over emergency keeper",automatic.abandonment?.playerId==="ab-0"&&!automatic.pendingMatchInjury);
  check("3.2.2 RC2 records actual automatic injury",automatic.injuryWithdrawals?.length===1&&automatic.injuryWithdrawals[0].injury.weeksOut>=1);
  check("3.2.2 RC2 records exposure and pause",automatic.injuryPauseChecks?.length===1&&automatic.liveInjuryExposure?.some(e=>e.playerId==="ab-0"));
  const restored=JSON.parse(JSON.stringify(automatic));
  check("3.2.2 RC2 reload never redraws injury",resolveLateMatchOverload(restored,{...opts,rng:()=>{throw Error("unexpected redraw")}})===restored);
  check("3.2.2 RC2 non-opt-in caller preserves previous behavior",resolveLateMatchOverload(pause,{...opts,allowAbandonment:false})===pause);
  const safe=resolveLateMatchOverload(pause,{...opts,rng:()=>1});
  check("3.2.2 RC2 no injury means no abandonment",!safe.abandonment&&safe.lineupSnapshot.length===7);
  check("3.2.2 RC2 available bench defers terminal policy",(()=>{const bench={...pause,benchSnapshot:[reserve]};return resolveLateMatchOverload(bench,opts)===bench})());
  check("3.2.2 RC2 exhausted quota triggers automatic abandonment",resolveLateMatchOverload({...pause,benchSnapshot:[reserve],substitutions:[{inPlayerId:"used1"},{inPlayerId:"used2"},{inPlayerId:"used3"}]},opts).abandonment?.playersRemaining===6);
  check("3.2.2 RC2 hidden pause cannot trigger",(()=>{const hidden={...pause,liveMinute:minute-1};return resolveLateMatchOverload(hidden,opts)===hidden})());
  check("3.2.2 RC2 official record remains pending",createAbandonedMatchRecord(automatic)?.officialScore===null);
  // RC3: validate actual terminal save data, including duplicate timestamps.
  const copy=value=>JSON.parse(JSON.stringify(value));
  const patch=(key,value)=>({...copy(automatic),[key]:value});
  check("3.2.2 RC3 valid terminal save survives reload",validateAbandonedMatchSave(copy(automatic)));
  check("3.2.2 RC3 ordinary match is not a terminal save",!validateAbandonedMatchSave(pause));
  check("3.2.2 RC3 changed reveal minute rejected",!validateAbandonedMatchSave(patch("liveMinute",minute+1)));
  check("3.2.2 RC3 wrong player count rejected",!validateAbandonedMatchSave(patch("lineupSnapshot",lineup)));
  check("3.2.2 RC3 duplicate player rejected",!validateAbandonedMatchSave(patch("lineupSnapshot",Array(6).fill(automatic.lineupSnapshot[0]))));
  check("3.2.2 RC3 missing injury rejected",!validateAbandonedMatchSave(patch("injuryWithdrawals",[])));
  check("3.2.2 RC3 90 minute appearance rejected",!validateAbandonedMatchSave(patch("playedPlayers",automatic.playedPlayers.map(p=>({...p,to:90})))));
  check("3.2.2 RC3 pending injury dialog rejected",!validateAbandonedMatchSave(patch("pendingMatchInjury",{playerId:"ab-0"})));
  check("3.2.2 RC3 fictitious administrative award rejected",!validateAbandonedMatchSave(patch("abandonment",{...automatic.abandonment,adjudication:"awarded"})));
  check("3.2.2 RC3 future log rejected",!validateAbandonedMatchSave(patch("minuteLog",[...automatic.minuteLog,{minute:minute+1,type:"injury",scoreAfter:automatic.score}])));
  const tied={...pause,minuteLog:[...pause.minuteLog,{minute,type:"manager",scoreAfter:pause.score}]};
  const tiedStop=abandonMatchForInjury(tied,event);
  check("3.2.2 RC3 exact log minute even with existing entry",tiedStop.minuteLog.at(-1).minute===minute&&validateAbandonedMatchSave(tiedStop));
  check("3.2.2 RC3 terminal injury cannot be changed",applyConfirmedMatchInjuryWithdrawal(automatic,event)===automatic);
  const pilotSession={...automatic,opponent:{id:"opp",name:"Opponent",isClubProfile:true,matchId:"pilot-f1"}};
  const pilotLeague={status:"active",managerClubId:"own",currentRound:1,competition:{rounds:2},completedMatchIds:[],
    clubs:[{id:"own",name:"Own"},{id:"opp",name:"Opponent"}],
    fixtures:[{round:1,matches:[{id:"pilot-f1",homeClubId:"own",awayClubId:"opp",status:"scheduled"}]},
      {round:2,matches:[{id:"pilot-f2",homeClubId:"opp",awayClubId:"own",status:"scheduled"}]}]};
  const pilotState={leagueSeason:pilotLeague,matchday:{session:pilotSession,lastMatch:null},
    playerCondition:[],playerConditionMatchIds:[],playerSeasonStats:{rows:[],matchIds:[]},clubWeekState:{week:1}};
  const args={mode:"league",season:pilotLeague,session:pilotSession};
  check("RC7 scope allows current ordinary league fixture",canUseLeagueAbandonmentPilot(args));
  check("RC7 scope blocks national and last league round",!canUseLeagueAbandonmentPilot({...args,mode:"national"})&&!canUseLeagueAbandonmentPilot({...args,season:{...pilotLeague,currentRound:2}}));
  check("RC7 scope blocks active playoff",!canUseLeagueAbandonmentPilot({...args,playoff:{status:"active"}}));
  const planned=prepareLeagueAbandonmentSnapshot(pilotState);
  check("RC7 plan settles competition and ends active session",planned?.leagueSeason.currentRound===2&&planned.matchday.session===null);
  check("RC7 plan records actual injury and one receipt",planned?.playerCondition.find(p=>p.playerId==="ab-0")?.injury&&planned.matchday.abandonmentReceipts.length===1);
  check("RC7 report separates actual and awarded score",planned?.matchday.lastMatch.status==="adjudicated_abandonment"&&planned.matchday.lastMatch.playedMinutes===minute&&JSON.stringify(planned.matchday.lastMatch.observedScore)===JSON.stringify(pilotSession.score));
  check("RC7 actual player stats credited once",planned?.playerSeasonStats.matchIds.length===1&&planned.playerSeasonStats.rows.every(p=>p.minutes===minute));
  check("RC7 original pending snapshot unchanged",pilotState.matchday.session===pilotSession&&pilotState.leagueSeason.currentRound===1);
  const envelope={activeMode:"league",sessions:{league:pilotState,national:{test:"preserved"}}};
  const writes=[];
  const persisted=persistLeagueAbandonmentSnapshot({setItem:(k,v)=>writes.push([k,v])},envelope,planned);
  check("RC7 entire settlement stored in exactly one write",writes.length===1&&persisted?.sessions.league.matchday.session===null);
  check("RC7 other mode remains unchanged",persisted?.sessions.national.test==="preserved");
  check("RC7 failed save leaves old terminal state",persistLeagueAbandonmentSnapshot({setItem:()=>{throw Error("quota")}},envelope,planned)===null&&envelope.sessions.league.matchday.session===pilotSession);
  check("RC7 completed snapshot cannot settle twice",prepareLeagueAbandonmentSnapshot(JSON.parse(writes[0][1]).sessions.league)===null);

  // 4.0 RC5: actual league activation options, terminal save and medical settlement.
  const injuryPilotSession={...pause,opponent:pilotSession.opponent};
  const injuryPilotArgs={...args,session:injuryPilotSession};
  const enabledOptions=leagueInjuryPilotOptions(injuryPilotArgs);
  check("RC5 league activation enables both contact mechanisms",enabledOptions.allowAbandonment&&enabledOptions.contactInjuries&&enabledOptions.tackleInjuries);
  check("RC5 activation excluded for national, playoff, final round and unrelated fixture",
    [{...injuryPilotArgs,mode:"national"},{...injuryPilotArgs,playoff:{status:"active"}},
      {...injuryPilotArgs,season:{...pilotLeague,currentRound:2}},
      {...injuryPilotArgs,session:{...injuryPilotSession,opponent:{...pilotSession.opponent,matchId:"wrong"}}}]
    .every(input=>Object.values(leagueInjuryPilotOptions(input)).every(value=>value===false)));
  const rc5Options={conditions:[],multiPause:true,emergencyKeeper:true,...enabledOptions,rng:()=>1,contactRng:()=>0};
  const rc5Contact=resolveLateMatchOverload(injuryPilotSession,{...rc5Options,tackleRng:()=>0.8});
  const rc5Tackle=resolveLateMatchOverload(injuryPilotSession,{...rc5Options,tackleRng:()=>0.1});
  check("RC5 contact and tackle lead to valid terminal saves",
    validateAbandonedMatchSave(rc5Contact)&&validateAbandonedMatchSave(rc5Tackle)&&
    rc5Contact.injuryWithdrawals[0]?.injury.kind==="contact"&&rc5Tackle.injuryWithdrawals[0]?.injury.kind==="tackle");
  const rc5Restored=JSON.parse(JSON.stringify(rc5Tackle));
  check("RC5 reloaded terminal tackle never rerolls",
    resolveLateMatchOverload(rc5Restored,{...rc5Options,contactRng:()=>{throw Error("contact redraw")}})===rc5Restored);
  const rc5Settled=prepareLeagueAbandonmentSnapshot({...pilotState,matchday:{...pilotState.matchday,session:rc5Restored}});
  check("RC5 tackle survives league settlement and medical accounting",
    rc5Settled?.playerCondition.find(p=>p.playerId===rc5Tackle.abandonment?.playerId)?.injury?.kind==="tackle"&&
    rc5Settled?.matchday.lastMatch.injuryWithdrawals[0]?.injury.mechanism==="simulated_tackle");
  check("RC5 disabled scope cannot draw contact",
    resolveLateMatchOverload(injuryPilotSession,{...rc5Options,...leagueInjuryPilotOptions({...injuryPilotArgs,mode:"national"}),contactRng:()=>{throw Error("disabled draw")}})===injuryPilotSession);

  // RC6: remaining exposure at full time; no retrospective withdrawal or score changes.
  const rc6Played=[{playerId:"starter",minutes:90},{playerId:"subbed",minutes:40},{playerId:"injured",minutes:20},{playerId:"checked",minutes:70}];
  const rc6Args={enabled:true,matchId:"rc6-match",played:rc6Played,liveExposure:[{playerId:"starter",checkedMinutes:70},{playerId:"subbed",checkedMinutes:20},{playerId:"checked",checkedMinutes:70}],withdrawals:[{playerId:"injured"}]};
  const rc6Calls=[];
  const rc6Result=completeContactExposure({...rc6Args,rng:id=>{rc6Calls.push(id);return 0},mechanismRng:id=>id==="starter"?0.1:0.8});
  check("RC6 remaining exposure includes late minutes and substituted player",JSON.stringify(rc6Calls)===JSON.stringify(["starter","subbed"])&&rc6Result.exposure.some(e=>e.playerId==="starter"&&e.checkedMinutes===90)&&rc6Result.exposure.some(e=>e.playerId==="subbed"&&e.checkedMinutes===40));
  check("RC6 diagnosed contact and tackle do not fabricate injury minute",rc6Result.diagnoses.length===2&&rc6Result.diagnoses[0].injury.kind==="tackle"&&rc6Result.diagnoses[1].injury.kind==="contact"&&rc6Result.diagnoses.every(e=>!Object.hasOwn(e,"minute")));
  check("RC6 completed ledger never redraws",completeContactExposure({...rc6Args,liveExposure:rc6Result.exposure,rng:()=>{throw Error("redraw")}}).diagnoses.length===0);
  check("RC6 disabled scope never draws",completeContactExposure({...rc6Args,enabled:false,rng:()=>{throw Error("disabled")}}).diagnoses.length===0);
  check("RC6 completion is deterministic across reload",JSON.stringify(completeContactExposure(rc6Args))===JSON.stringify(completeContactExposure(JSON.parse(JSON.stringify(rc6Args)))));
  const rc6Medical=rc6ApplyConditions([], {played:rc6Played,postMatchContactInjuries:rc6Result.diagnoses,rng:()=>1});
  check("RC6 diagnoses persist without changing appearance minutes",rc6Medical.find(p=>p.playerId==="starter")?.injury?.kind==="tackle"&&rc6Medical.find(p=>p.playerId==="starter")?.minutesPlayed===90&&rc6Medical.find(p=>p.playerId==="subbed")?.injury?.kind==="contact");
  check("RC6 diagnosis counted once",rc6Medical.find(p=>p.playerId==="starter")?.injuryCount===1);
  check("RC6 already injured excluded from completion",completeContactExposure({...rc6Args,conditions:[{playerId:"starter",injury:{weeksOut:2}}],rng:()=>0}).diagnoses.every(e=>e.playerId!=="starter"));

  // 3.3: independent contact risk for rested players; existing injury lifecycle.
  const chance=contactInjuryChance(90);
  check("3.3 calibrated per-90 contact probability",Math.abs(chance-CONTACT_INJURY_RATE_PER_90)<1e-12);
  check("3.3 exposure independent of number of pauses",Math.abs((1-contactInjuryChance(20))*(1-contactInjuryChance(25))*(1-contactInjuryChance(45))-(1-chance))<1e-12);
  check("3.3 no exposure for unused substitute",contactInjuryChance(0)===0&&liveContactInjuryCandidate({playerId:"x",playedMinutes:0})===null);
  check("3.3 already injured player cannot be drawn",liveContactInjuryCandidate({playerId:"x",playedMinutes:20,alreadyInjured:true})===null);
  check("3.3 duplicate checked minutes cannot reroll",liveContactInjuryCandidate({playerId:"x",playedMinutes:20,checkedMinutes:20,rng:()=>{throw Error("redraw")}})===null);
  const hit=liveContactInjuryCandidate({playerId:"x",playedMinutes:20,rng:()=>0});
  check("3.3 collision can cause independent withdrawal",hit?.injury?.kind==="contact"&&hit.injury.weeksOut===4);
  check("3.3 short absence available",liveContactInjuryCandidate({playerId:"x",playedMinutes:20,rng:()=>contactInjuryChance(20)*0.8})?.injury?.weeksOut===1);
  check("3.3 subsequent check uses only new minutes",Math.abs(liveContactInjuryCandidate({playerId:"x",playedMinutes:45,checkedMinutes:20,rng:()=>1}).chance-contactInjuryChance(25))<1e-12);
  const contactOpts={conditions:[],multiPause:true,emergencyKeeper:true,allowAbandonment:true,contactInjuries:true,rng:()=>1,contactRng:()=>0};
  const contactStop=resolveLateMatchOverload(pause,contactOpts);
  check("3.3 rested player contact injury can cause abandonment",contactStop.abandonment?.playersRemaining===6&&contactStop.injuryWithdrawals[0]?.injury.kind==="contact");
  check("3.3 contact and overload ledgers separate",contactStop.liveContactExposure?.[0]?.checkedMinutes===minute&&!contactStop.liveInjuryExposure?.length);
  check("3.3 stopped match reload cannot redraw contact",(()=>{const saved=JSON.parse(JSON.stringify(contactStop));return resolveLateMatchOverload(saved,{...contactOpts,contactRng:()=>{throw Error("redraw")}})===saved})());
  const noContact=resolveLateMatchOverload(pause,{...contactOpts,contactRng:()=>1});
  check("3.3 no-hit pause preserves all seven",!noContact.abandonment&&noContact.lineupSnapshot.length===7&&noContact.liveContactExposure?.length===7);
  check("3.3 no-hit reload cannot redraw",resolveLateMatchOverload(noContact,{...contactOpts,contactRng:()=>{throw Error("redraw")}})===noContact);
  const disabled=resolveLateMatchOverload(pause,{...contactOpts,contactInjuries:false,contactRng:()=>{throw Error("disabled")}})
  check("3.3 disabled pilot leaves existing gameplay unchanged",!disabled.abandonment&&!disabled.liveContactExposure);
  const eight={...pause,lineupSnapshot:[...lineup,{...lineup[1],playerId:"ab-7",slotId:"ab-slot-7"}]};
  const emergencyContact=resolveLateMatchOverload(eight,contactOpts);
  check("3.3 keeper contact injury uses emergency choice",emergencyContact.pendingMatchInjury?.injury.kind==="contact"&&emergencyContact.pendingMatchInjury?.allowedEmergencyKeeperIds.length===7);
  const tackleOpts={playerId:"x",playedMinutes:20,rng:()=>0,tackleInjuries:true,mechanismRng:()=>0.1};
  const tackled=liveContactInjuryCandidate(tackleOpts);
  check("3.4 tackle mechanism recorded only for actual injury",tackled.injury?.kind==="tackle"&&tackled.injury.mechanism==="simulated_tackle");
  check("3.4 tackle does not add a separate injury probability",tackled.chance===hit.chance&&tackled.injury.weeksOut===hit.injury.weeksOut);
  check("3.4 other collisions remain distinct",liveContactInjuryCandidate({...tackleOpts,mechanismRng:()=>0.8}).injury?.kind==="contact");
  check("3.4 disabled tackle option preserves contact draw",liveContactInjuryCandidate({...tackleOpts,tackleInjuries:false,mechanismRng:()=>{throw Error("disabled")}}).injury?.kind==="contact");
  check("3.4 no mechanism draw on healthy interval",!liveContactInjuryCandidate({...tackleOpts,rng:()=>1,mechanismRng:()=>{throw Error("no injury")}}).injury);
  const tackleStop=resolveLateMatchOverload(pause,{...contactOpts,tackleInjuries:true,tackleRng:()=>0.1});
  check("3.4 tackle injury uses terminal withdrawal",tackleStop.abandonment?.playersRemaining===6&&tackleStop.injuryWithdrawals[0]?.injury.kind==="tackle");
  check("3.4 tackle injury survives abandoned record",createAbandonedMatchRecord(tackleStop)?.injuryWithdrawals[0]?.injury.mechanism==="simulated_tackle");
  const tackleKeeper=resolveLateMatchOverload(eight,{...contactOpts,tackleInjuries:true,tackleRng:()=>0.1});
  check("3.4 keeper tackle injury uses emergency replacement",tackleKeeper.pendingMatchInjury?.injury.kind==="tackle");
  check("3.4 reload never draws tackle mechanism twice",(()=>{const saved=JSON.parse(JSON.stringify(tackleKeeper));return resolveLateMatchOverload(saved,{...contactOpts,tackleInjuries:true,tackleRng:()=>{throw Error("redraw")}})===saved})());
  check("3.4 no fictitious foul or card in injury metadata",!Object.hasOwn(tackled.injury,"offenderId")&&!Object.hasOwn(tackled.injury,"card"));




}
// RC4: separate administrative awards from match facts and protect all competitions.
{
  const pending={id:"abandoned-test",status:"abandoned",competition:"league",fixtureId:"f1",
    playedMinutes:70,observedScore:{for:2,against:1},officialScore:null,
    abandonment:{reason:"below_minimum_players",adjudication:"pending"},playerStats:{appearances:[],goals:[]}};
  const decision={competition:"league",fixtureId:"f1",decisionId:"decision-1",reason:"Explicit simulated competition decision",officialScore:{for:0,against:3}};
  const award=createAward(pending,decision);
  check("RC4 official result differs from observed score",award?.score.against===3&&award.observedScore.for===2&&award.outcome==="loss");
  check("RC4 awarded goals never enter player stats",award&&!Object.hasOwn(award,"playerStats")&&pending.playerStats.goals.length===0);
  check("RC4 no default administrative decision",createAward(pending)===null);
  check("RC4 wrong fixture cannot be adjudicated",createAward(pending,{...decision,fixtureId:"f2"})===null);
  check("RC4 wrong competition cannot be adjudicated",createAward(pending,{...decision,competition:"playoff"})===null);
  check("RC4 fractional or negative award rejected",createAward(pending,{...decision,officialScore:{for:0.5,against:-1}})===null);
  check("RC4 pending record blocked",!allowsAward(pending,"league","f1"));
  check("RC4 valid explicit award allowed",allowsAward(award,"league","f1"));
  check("RC4 cross-fixture replay blocked",!allowsAward(award,"league","f2"));
  check("RC4 ordinary completed matches remain allowed",allowsAward({score:{for:1,against:0}},"league","f1"));
  check("RC4 mismatched outcome rejected",!allowsAward({...award,outcome:"win"},"league","f1"));
  const season={status:"active",managerClubId:"a",currentRound:1,competition:{rounds:2},completedMatchIds:[],
    clubs:[{id:"a",name:"A"},{id:"b",name:"B"}],fixtures:[{round:1,status:"active",matches:[{id:"f1",homeClubId:"b",awayClubId:"a",status:"scheduled"}]},
    {round:2,status:"scheduled",matches:[{id:"f2",homeClubId:"a",awayClubId:"b",status:"scheduled"}]}]};
  check("RC4 league pending does not advance or award points",awardLeagueRound(season,pending)===season&&awardLeagueTable(season).every(r=>r.points===0));
  const completed=awardLeagueRound(season,award);
  check("RC4 league administrative score respects away orientation",completed.fixtures[0].matches[0].result.homeGoals===3&&completed.fixtures[0].matches[0].result.awayGoals===0);
  check("RC4 league metadata retains observed score and minutes",completed.fixtures[0].matches[0].result.administrative?.observedScore.for===2&&completed.fixtures[0].matches[0].result.administrative?.playedMinutes===70);
  check("RC4 administrative league points awarded exactly once",awardLeagueTable(completed).find(r=>r.clubId==="b").points===3&&awardLeagueRound(completed,award)===completed);
  const playoff={status:"active",seed:"p",currentRoundIndex:0,rounds:[{index:0,opponent:{id:"b"},legs:[{leg:1,homeAway:"home",status:"scheduled"},{leg:2,homeAway:"away",status:"scheduled"}]}]};
  const pRecord={...pending,competition:"playoff",fixtureId:"p-kval-r1-k1"};
  const pAward=createAward(pRecord,{...decision,competition:"playoff",fixtureId:pRecord.fixtureId});
  check("RC4 playoff pending cannot complete leg",awardPlayoffLeg(playoff,pRecord)===playoff);
  const pDone=awardPlayoffLeg(playoff,pAward);
  check("RC4 playoff explicit award stored with decision",pDone.rounds[0].legs[0].score.against===3&&pDone.rounds[0].legs[0].administrative?.decisionId==="decision-1");
  check("RC4 playoff cannot reuse first-leg decision",awardPlayoffLeg(pDone,pAward)===pDone);
  const tournament={status:"active",stage:"final",managerTeamId:"a",managerNationality:"Norge",name:"Test",seed:"t",log:[],teams:[{id:"a",nationality:"Norge"},{id:"b",nationality:"Sverige"}],fixtures:[{id:"tf",stage:"final",homeId:"a",awayId:"b",status:"scheduled"}]};
  const tRecord={...pending,competition:"tournament",fixtureId:"tf"};
  const tDecision={...decision,competition:"tournament",fixtureId:"tf"};
  const tAward=createAward(tRecord,tDecision);
  check("RC4 tournament pending cannot finish final",awardTournament(tournament,tRecord)===tournament);
  check("RC4 administrative knockout draw cannot invent penalties",awardTournament(tournament,createAward(tRecord,{...tDecision,officialScore:{for:1,against:1}}))===tournament);
  const tDone=awardTournament(tournament,tAward);
  check("RC4 tournament award determines winner and preserves metadata",tDone.fixtures[0].result.winnerId==="b"&&tDone.fixtures[0].result.administrative?.decisionId==="decision-1");
  const mini={status:"active"};
  check("RC4 mini season blocks pending record",awardMiniSeason(mini,pending)===mini);
  check("RC4 mini season blocks unsupported administrative award",awardMiniSeason(mini,award)===mini);
  // RC5: round-trip actual competition saves and reject replay/tampering.
  const roundTrip=value=>JSON.parse(JSON.stringify(value));
  const savedLeague=roundTrip({...completed,version:awardLeagueVersion});
  const loadedLeague=reloadAwardLeague(savedLeague);
  check("RC5 league administrative metadata survives reload",loadedLeague?.fixtures[0].matches[0].result.administrative?.fixtureId==="f1"&&loadedLeague.fixtures[0].matches[0].result.administrative.officialScore.against===3);
  check("RC5 league table unchanged after reload",JSON.stringify(awardLeagueTable(loadedLeague))===JSON.stringify(awardLeagueTable(completed)));
  const wrongScore=roundTrip(savedLeague);
  wrongScore.fixtures[0].matches[0].result.homeGoals=4;
  check("RC5 mismatched administrative league score rejected",reloadAwardLeague(wrongScore)===null);
  const wrongFixture=roundTrip(savedLeague);
  wrongFixture.fixtures[0].matches[0].result.administrative.fixtureId="f2";
  check("RC5 administrative fixture tampering rejected",reloadAwardLeague(wrongFixture)===null);
  const award2=createAward({...pending,id:"abandoned-second",fixtureId:"f2"},{...decision,fixtureId:"f2"});
  check("RC5 duplicate decision id cannot complete another league match",awardLeagueRound(loadedLeague,award2)===loadedLeague);
  const reusedRecord=createAward({...pending,fixtureId:"f2"},{...decision,fixtureId:"f2",decisionId:"decision-2"});
  check("RC5 duplicate record id cannot complete another league match",awardLeagueRound(loadedLeague,reusedRecord)===loadedLeague);
  const distinct=createAward({...pending,id:"abandoned-second",fixtureId:"f2"},{...decision,fixtureId:"f2",decisionId:"decision-2"});
  const second=awardLeagueRound(loadedLeague,distinct);
  check("RC5 distinct decision can complete next fixture",second.status==="completed"&&awardLeagueTable(second).find(r=>r.clubId==="b").points===6);
  const duplicate=roundTrip(second);
  duplicate.fixtures[1].matches[0].result.administrative.decisionId="decision-1";
  check("RC5 duplicate decision in persisted league rejected",reloadAwardLeague(duplicate)===null);
  const pSaved=roundTrip({...pDone,version:awardPlayoffVersion});
  const pLoaded=reloadAwardPlayoff(pSaved);
  check("RC5 playoff metadata survives reload",pLoaded?.rounds[0].legs[0].administrative?.officialScore.against===3);
  const pWrong=roundTrip(pSaved);
  pWrong.rounds[0].legs[0].score.against=2;
  check("RC5 playoff inconsistent administrative score rejected",reloadAwardPlayoff(pWrong)===null);
  const pSecond=createAward({...pRecord,id:"abandoned-p2",fixtureId:"p-kval-r1-k2"},{...decision,competition:"playoff",fixtureId:"p-kval-r1-k2"});
  check("RC5 playoff duplicate decision after reload rejected",awardPlayoffLeg(pLoaded,pSecond)===pLoaded);
  const tSaved=roundTrip({...tDone,version:awardTournamentVersion});
  const tLoaded=reloadAwardTournament(tSaved);
  check("RC5 tournament administrative result survives reload",tLoaded?.fixtures[0].result.administrative?.fixtureId==="tf"&&tLoaded.fixtures[0].result.winnerId==="b");
  const tWrong=roundTrip(tSaved);
  tWrong.fixtures[0].result.administrative.playedMinutes=90;
  check("RC5 tournament invalid administrative minutes rejected",reloadAwardTournament(tWrong)===null);
  check("RC5 ordinary legacy competition save remains compatible",reloadAwardLeague({...season,version:awardLeagueVersion})!==null&&reloadAwardPlayoff({...playoff,version:awardPlayoffVersion})!==null&&reloadAwardTournament({...tournament,version:awardTournamentVersion})!==null);

  // RC6: explicit policy selection and independent medical accounting.
  const rule={version:1,id:"league-simulation-v1",basis:"simulation_rule",competition:"league",forfeitScore:{for:0,against:3},keepWorseObservedDefeat:true};
  const responsibility={responsibleSide:"manager",decisionId:"decision-policy"};
  check("RC6 no implicit competition policy",resolveAbandonmentByPolicy(pending,null,responsibility)===null);
  check("RC6 responsibility must be explicit",resolveAbandonmentByPolicy(pending,rule,{decisionId:"d"})===null);
  check("RC6 policy is scoped to competition",resolveAbandonmentByPolicy(pending,{...rule,competition:"playoff"},responsibility)===null);
  check("RC6 explicit simulated award uses configured score",resolveAbandonmentByPolicy(pending,rule,responsibility)?.score.against===3);
  check("RC6 configured worse observed defeat can be retained",resolveAbandonmentByPolicy({...pending,observedScore:{for:1,against:5}},rule,responsibility)?.score.against===5);
  check("RC6 no automatic worse-result override without policy flag",resolveAbandonmentByPolicy({...pending,observedScore:{for:1,against:5}},{...rule,keepWorseObservedDefeat:false},responsibility)?.score.against===3);
  check("RC6 invalid winning forfeit policy rejected",resolveAbandonmentByPolicy(pending,{...rule,forfeitScore:{for:3,against:0}},responsibility)===null);
  const med={...pending,playerStats:{appearances:[{playerId:"medical-a",minutes:70},{playerId:"medical-b",minutes:25}],goals:[]},
    injuryWithdrawals:[{playerId:"medical-a",minute:70,injury:{kind:"overload",weeksOut:3,reason:"Belastning"}}]};
  const before=[{playerId:"medical-a",load:20,form:1},{playerId:"medical-b",load:20,form:1},{playerId:"medical-c",load:20,form:1}];
  const after=applyAbandonedMatchToConditions(before,med);
  const ma=after.find(p=>p.playerId==="medical-a"),mb=after.find(p=>p.playerId==="medical-b"),mc=after.find(p=>p.playerId==="medical-c");
  check("RC6 medical ledger uses actual playing minutes",ma.minutesPlayed===70&&mb.minutesPlayed===25&&mc.minutesPlayed===0);
  check("RC6 actual workload charged proportionally",ma.load>mb.load&&mb.load>mc.load);
  check("RC6 confirmed injury retained independently of award",ma.injury?.weeksOut===3&&ma.injuryHistory?.at(-1)?.minute===70);
  check("RC6 no invented win/loss form or fresh injury draw",ma.form===1&&mb.form===1&&!mb.injury);
  check("RC6 medical input unmodified",before[0].load===20&&!before[0].injury);
  check("RC6 administrative award cannot enter medical path",applyAbandonedMatchToConditions(before,award)===before);
  check("RC6 fictitious ninety-minute appearance rejected",applyAbandonedMatchToConditions(before,{...med,playerStats:{appearances:[{playerId:"medical-a",minutes:90}]}})===before);
  // RC6.2: one snapshot or no changes, including restart and rejected fixtures.
  const snapshot={competition:"league",competitionState:season,conditions:before,receipts:[]};
  const opts={...responsibility,intensity:1};
  const settled=settleAbandonedMatch(snapshot,med,rule,opts);
  check("RC6.2 complete settlement returns new snapshot",settled!==snapshot&&settled.receipts?.length===1);
  check("RC6.2 medical injury and official score committed together",settled.conditions.find(p=>p.playerId==="medical-a")?.injury?.weeksOut===3&&settled.competitionState.fixtures[0].matches[0].result?.homeGoals===3);
  check("RC6.2 original snapshot is unchanged",snapshot.receipts.length===0&&snapshot.competitionState.currentRound===1&&snapshot.conditions[0].load===20);
  check("RC6.2 receipt retains observed score and actual minutes",settled.receipts[0]?.observedScore.for===2&&settled.receipts[0]?.playedMinutes===70&&settled.receipts[0]?.officialScore.against===3);
  check("RC6.2 duplicate settlement returns same snapshot",settleAbandonedMatch(settled,med,rule,opts)===settled);
  const resumed=JSON.parse(JSON.stringify(settled));
  check("RC6.2 duplicate settlement after reload blocked",settleAbandonedMatch(resumed,med,rule,opts)===resumed);
  check("RC6.2 wrong fixture makes no medical or league change",settleAbandonedMatch(snapshot,{...med,fixtureId:"f2"},rule,opts)===snapshot);
  check("RC6.2 invalid medical minutes make no league change",settleAbandonedMatch(snapshot,{...med,playerStats:{appearances:[{playerId:"medical-a",minutes:90}]}},rule,opts)===snapshot);
  check("RC6.2 no policy leaves snapshot unchanged",settleAbandonedMatch(snapshot,med,null,opts)===snapshot);
  check("RC6.2 reusing decision ID for another match blocked",settleAbandonedMatch(resumed,{...med,id:"abandoned-other",fixtureId:"f2"},rule,opts)===resumed);
  const nextSettlement=settleAbandonedMatch(resumed,{...med,id:"abandoned-other",fixtureId:"f2"},rule,{...opts,decisionId:"policy-second"});
  check("RC6.2 distinct decision processes next match once",nextSettlement.receipts.length===2&&nextSettlement.competitionState.status==="completed"&&nextSettlement.conditions.find(p=>p.playerId==="medical-a").minutesPlayed===140);



}
// 3.5: transparent individual career risk and shared manager advice.
{
  const rested={...individualCondition("a"),load:20,injuryCount:8,relapseCount:2};
  const normal={...individualCondition("b"),load:78,consecutiveFullMatches:2};
  const recurring={...normal,injuryCount:4,relapseCount:1};
  const returning={...normal,returnWeeks:2};
  const r=individualInjuryRisk(recurring);
  check("3.5 rested history alone cannot create overload risk",individualInjuryRisk(rested).total===0);
  check("3.5 repeated simulated injury changes eligible risk",r.total>individualInjuryRisk(normal).total&&r.historyExtra>0);
  check("3.5 history multiplier capped",individualInjuryRisk({...normal,injuryCount:100,relapseCount:100}).historyFactor===1.25);
  check("3.5 comeback risk is additional and time sensitive",individualInjuryRisk(returning).relapseRisk>individualInjuryRisk(returning,45).relapseRisk);
  check("3.5 no minutes no risk",individualInjuryRisk(returning,0).total===0);
  check("3.5 already injured no new risk",individualInjuryRisk({...returning,injury:{weeksOut:2}}).total===0);
  check("3.5 no player reputation or ability input",individualInjuryRisk({...normal,overall:99,age:40,name:"Celebrity"}).total===individualInjuryRisk(normal).total);
  check("3.5 breakdown matches engine exactly",r.total===individualChance(recurring)&&Math.abs(r.total-r.overloadRisk-r.historyExtra-r.relapseRisk)<1e-12);
  check("3.5 total risk bounded",individualInjuryRisk({...returning,load:100,injuryCount:50}).total<=0.05);
  check("3.5 history explanation reflects real multiplier",r.reasons.includes("Tidligere skader i denne karrieren")&&!individualInjuryRisk(rested).reasons.length);
  const saved=JSON.stringify(returning);
  const advice=individualAdvice([returning],{lineup:[{playerId:"b",name:"B",onFrom:0}],minute:45,intensity:1});
  check("3.5 manager receives career risk explanation",advice[0]?.riskReasons.includes("Belastning kort tid etter skade"));
  check("3.5 advisory is read-only",JSON.stringify(returning)===saved);
}
process.exit(failures === 0 ? 0 : 1);
