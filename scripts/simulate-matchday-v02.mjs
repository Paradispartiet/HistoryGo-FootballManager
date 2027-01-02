import { canUseLeagueAbandonmentPilot, leagueInjuryPilotOptions, prepareLeagueAbandonmentSnapshot, persistLeagueAbandonmentSnapshot } from "../src/football-abandonment-league-pilot.js";
import { settleAbandonedMatch } from "../src/football-abandoned-match-settlement.js";
import { resolveAbandonmentByPolicy } from "../src/football-match-adjudication.js";
import { applyMatchToConditions as rc6ApplyConditions, applyAbandonedMatchToConditions } from "../src/football-player-condition.js";
import { individualInjuryRisk, injuryChanceFor as individualChance, liveLoadAdvice as individualAdvice, createCondition as individualCondition } from "../src/football-player-condition.js";
import { completeContactExposure, contactInjuryChance, liveContactInjuryCandidate, CONTACT_INJURY_RATE_PER_90 } from "../src/football-contact-injuries.js";
import "./simulate-career-sporting-v792.mjs";
import { summarizeMatchMotivation } from "../src/football-match-motivation.js";
import { calculateMatchStrength } from "../src/football-matchday-engine.js";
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
import { publishPairedEvidence } from "./matchday-paired-evidence.mjs";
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
    // V29: verify the kickoff itself before activating the full match adapter.
    {
      const cfg29={"basis":"authored_local_initial_state","evidence":"supported","twoSided":true,"width":68,"length":105,"contactRadius":1,"receiveRadius":0.75,"looseBallPolicy":"bounded_ground_roll_v1","shotPolicy":"ground_shot_v1","keeperPolicy":"reactive_ground_keeper_v1","shotLedgerPolicy":"ordered_local_shots_v1","organizationPolicy":"complementary_targets_v1","carryPolicy":"controlled_ground_carry_v1","duelPolicy":"pressure_and_ball_access_v1","transitionPolicy":"loss_reaction_v1","transition":{"windowSeconds":3,"pressSeconds":1.2,"supportSeconds":2,"fallDepth":8},"organization":{"spacing":4,"supportDepth":6,"coverDepth":5,"shiftLimit":8},"capacityPolicy":"individual_task_capacity_v1","continuationPolicy":"resumable_live_play_v1","restartPolicy":"goal_kickoff_v1","kickoff":{"setupSeconds":3,"passSpeed":12,"for":{"kickerId":"bh5","receiverId":"bh4"},"against":{"kickerId":"d2","receiverId":"d3"}},"model":{"ownSpeed":3,"defenderSpeed":2,"reactionSeconds":0.1,"ballSpeed":12,"controlBallSpeed":5,"contestRadius":1.5,"residualBallSpeed":3,"rollSeconds":1,"contestSeconds":0.12,"shotSpeed":24,"shotRange":22,"keeperReach":0.7,"keeperReactionSeconds":1,"keeperMoveSpeed":9,"keeperCatchSpeed":28,"carrySpeed":3,"carryDistance":5,"tackleRadius":0.45,"shieldSpeed":2,"shieldSeconds":0.5},"players":[{"id":"bh5","side":"for","attackDuty":"hold","defendDuty":"press","x":34,"y":90,"restartPosition":{"x":20,"y":40},"capacity":{"basis":"nominal_task_capacity","evidence":"supported","speedCap":4,"acceleration":4,"reactionSeconds":0.15,"readiness":1}},{"id":"bh4","side":"for","attackDuty":"hold","defendDuty":"screen","x":24,"y":86,"restartPosition":{"x":34,"y":40},"kickoffReceivePosition":{"x":34,"y":47.5},"capacity":{"basis":"nominal_task_capacity","evidence":"supported","speedCap":4,"acceleration":4,"reactionSeconds":0.15,"readiness":1}},{"id":"bh0","side":"for","attackDuty":"hold","defendDuty":"screen","isKeeper":true,"x":34,"y":2,"restartPosition":{"x":34,"y":2},"capacity":{"basis":"nominal_task_capacity","evidence":"supported","speedCap":4,"acceleration":4,"reactionSeconds":0.15,"readiness":1}},{"id":"d1","side":"against","attackDuty":"hold","defendDuty":"screen","isKeeper":true,"x":34,"y":103,"restartPosition":{"x":34,"y":103},"capacity":{"basis":"nominal_task_capacity","evidence":"supported","speedCap":4,"acceleration":4,"reactionSeconds":0.15,"readiness":1}},{"id":"d2","side":"against","attackDuty":"hold","defendDuty":"screen","x":52,"y":97,"restartPosition":{"x":48,"y":65},"capacity":{"basis":"nominal_task_capacity","evidence":"supported","speedCap":4,"acceleration":4,"reactionSeconds":0.15,"readiness":1}},{"id":"d3","side":"against","attackDuty":"hold","defendDuty":"screen","x":60,"y":95,"restartPosition":{"x":34,"y":65},"kickoffReceivePosition":{"x":34,"y":57.5},"capacity":{"basis":"nominal_task_capacity","evidence":"supported","speedCap":4,"acceleration":4,"reactionSeconds":0.15,"readiness":1}}]};
      const {validGoalRestart,resolveGoalKickoff}=await import("../src/football-matchday-local-restart.js");
      assert.ok(validGoalRestart(cfg29));
      const shot29={status:"goal",side:"for",resolvedSeconds:5};
      const dead29={control:"unknown",playerId:null,seconds:5};
      const snapshot29={pos:id=>cfg29.players.find(p=>p.id===id)};
      const kick29=resolveGoalKickoff(cfg29,snapshot29,dead29,shot29,90);
      assert.equal(kick29.terminal.control,"against");
      assert.equal(kick29.terminal.playerId,"d3");
      assert.equal(kick29.geometry.randomDraws,0);
      assert.ok(kick29.geometry.assignments.every(p=>p.readySeconds<=kick29.geometry.releaseSeconds));
      assert.ok(kick29.geometry.clearance.every(p=>p.margin>0));
      assert.equal(resolveGoalKickoff(cfg29,snapshot29,dead29,{...shot29,status:"missed"},90),null);
      assert.equal(resolveGoalKickoff(cfg29,snapshot29,dead29,shot29,6),null);
      const invalid29={...cfg29,players:cfg29.players.map(p=>p.id==="bh0"?{...p,restartPosition:{x:34,y:50}}:p)};
      assert.equal(validGoalRestart(invalid29),false);
      const {resolveContinuousPlay}=await import("../src/football-matchday-local-space.js");
      const init29={control:"for",playerId:"bh5",seconds:4};
      let live29,seed29;
      for(let i=0;i<200;i++){
        seed29={...ctx,continuitySeed:"v29-"+i};
        live29=resolveReactiveExchange(cfg29,xi,init29,90,{...seed29,actionBudget:120});
        if(live29?.actions.some(a=>a.kind==="restart"))break;
      }
      const actual29=live29?.actions.find(a=>a.kind==="restart");
      assert.ok(actual29);
      assert.equal(actual29.after.control,"against");
      assert.equal(actual29.after.playerId,"d3");
      assert.deepEqual(resolveContinuousPlay(cfg29,xi,init29,90,{...seed29,actionBudget:1}),live29);
      const start29=kickoff({id:"restart_rule_scenario",restartScenario:{...restart,
        openPlayEpisode:{version:16,basis:"authored_scenario",evidence:"supported",endSeconds:40,geometry:cfg29}}});
      const match29=advanceMatchClockBlock(start29);
      assert.equal(get(match29.timeline[3]).policyVersion,16);
      assert.ok(validateFineClockSave({...match29,liveMinute:20}));
      // V30: the same actual first-reach race may recover only after
      // exclusive access; a simultaneous challenge stays unowned.
      const cfg30={...cfg29,contestPolicy:"exclusive_ground_access_v1"};
      const {resolveLooseBallRace}=await import("../src/football-matchday-local-space.js");
      const {validContestContinuation}=await import("../src/football-matchday-local-contest.js");
      assert.ok(validContestContinuation(cfg30));
      const ball30={x:34,y:52.5},loose30={control:"loose",playerId:null,seconds:4};
      const raceSnapshot=(offset)=>({pos:id=>id==="d3"?ball30:id==="bh5"?{x:34+offset,y:52.5}:cfg30.players.find(p=>p.id===id)});
      const original30=resolveLooseBallRace(cfg29,xi,raceSnapshot(.7),loose30,ball30,{x:0,y:0},8);
      assert.equal(original30?.result,"contested_recovery");
      const recovered30=resolveLooseBallRace(cfg30,xi,raceSnapshot(.7),loose30,ball30,{x:0,y:0},8);
      assert.equal(recovered30?.result,"controlled_after_contest");
      assert.equal(recovered30.terminal.playerId,"d3");
      assert.ok(recovered30.terminal.seconds>original30.terminal.seconds);
      assert.equal(recovered30.contestResolution.randomDraws,0);
      assert.deepEqual(recovered30.space.pos("d3",recovered30.terminal.seconds),ball30);
      const tied30=resolveLooseBallRace(cfg30,xi,raceSnapshot(0),loose30,ball30,{x:0,y:0},8);
      assert.equal(tied30?.terminal.control,"loose");
      assert.equal(tied30?.contestResolution,undefined);
      const live30=resolveContinuousPlay(cfg30,xi,init29,90,{...seed29,actionBudget:120});
      assert.deepEqual(resolveContinuousPlay(cfg30,xi,init29,90,{...seed29,actionBudget:1}),live30);
      const start30=kickoff({id:"restart_rule_scenario",restartScenario:{...restart,
        openPlayEpisode:{version:17,basis:"authored_scenario",evidence:"supported",endSeconds:40,geometry:cfg30}}});
      const match30=advanceMatchClockBlock(start30);
      assert.equal(get(match30.timeline[3]).policyVersion,17);
      assert.ok(validateFineClockSave({...match30,liveMinute:20}));
      // V31: whole-ball clearance, last-touch side and a short legal restart.
      const cfg31={...cfg30,throwPolicy:"whole_ball_short_throw_v1"};
      const {witnessTouchline,resolveShortThrow}=await import("../src/football-matchday-local-throw.js");
      const edge31={x:1,y:52.5},velocity31={x:-1,y:0},touch31={id:"bh5",side:"for"};
      const snap31={pos:id=>cfg31.players.find(p=>p.id===id)};
      const out31=resolveLooseBallRace(cfg31,xi,snap31,loose30,edge31,velocity31,90,touch31);
      assert.equal(out31?.boundary?.basis,"whole_ball_touchline_clear_roll");
      assert.ok(out31.boundary.outside.x<-.11);
      assert.ok(out31.terminal.seconds>4+1/3);
      assert.deepEqual(out31.boundary.crossing,{x:0,y:52.5});
      const thrown31=resolveShortThrow(cfg31,xi,out31,90);
      assert.equal(thrown31?.terminal.control,"against");
      assert.equal(thrown31.geometry.randomDraws,0);
      assert.ok(thrown31.geometry.releaseSeconds>out31.terminal.seconds);
      assert.equal(witnessTouchline(cfg31,xi,snap31,loose30,edge31,velocity31,90,null),null);
      assert.equal(witnessTouchline(cfg31,xi,snap31,loose30,edge31,velocity31,90,{id:"bh5",side:"against"}),null);
      assert.equal(witnessTouchline(cfg31,xi,snap31,loose30,{x:1,y:.01},velocity31,90,touch31),null);
      assert.equal(witnessTouchline(cfg31,xi,{pos:id=>id==="d3"?edge31:snap31.pos(id)},loose30,edge31,velocity31,90,touch31),null);
      assert.equal(resolveShortThrow(cfg31,xi,out31,out31.terminal.seconds+1),null);
      const start31=kickoff({id:"restart_rule_scenario",restartScenario:{...restart,
        openPlayEpisode:{version:18,basis:"authored_scenario",evidence:"supported",endSeconds:40,geometry:cfg31}}});
      const match31=advanceMatchClockBlock(start31);
      assert.equal(get(match31.timeline[3]).policyVersion,18);
      assert.ok(validateFineClockSave({...match31,liveMinute:20}));
      // V32: same goal-line exit, different last touch determines restart.
      const cfg32={...cfg31,goalLinePolicy:"whole_ball_goal_line_v1"};
      const {witnessGoalLine,resolveGoalLineRestart}=await import("../src/football-matchday-local-throw.js");
      const edge32={x:10,y:104},velocity32={x:0,y:1};
      const snap32={pos:id=>({
        bh5:{x:24,y:85},bh4:{x:20,y:84},bh0:{x:34,y:2},
        d1:{x:34,y:103},d2:{x:50,y:90},d3:{x:48,y:91}
      })[id]};
      const goal32=resolveLooseBallRace(cfg32,xi,snap32,loose30,edge32,velocity32,90,{id:"bh5",side:"for"});
      assert.equal(goal32?.boundary?.defendingSide,"against");
      assert.ok(goal32.boundary.outside.y>105.11);
      const gk32=resolveGoalLineRestart(cfg32,xi,goal32,90);
      assert.equal(gk32?.kind,"goal_kick");
      assert.equal(gk32.terminal.control,"against");
      const corner32=resolveLooseBallRace(cfg32,xi,snap32,loose30,edge32,velocity32,90,{id:"d2",side:"against"});
      const ck32=resolveGoalLineRestart(cfg32,xi,corner32,90);
      assert.equal(ck32?.kind,"corner_kick");
      assert.equal(ck32.terminal.control,"for");
      assert.equal(ck32.geometry.randomDraws,0);
      assert.equal(witnessGoalLine(cfg32,xi,snap32,loose30,{x:34,y:104},velocity32,90,{id:"bh5",side:"for"}),null);
      assert.equal(witnessGoalLine(cfg32,xi,snap32,loose30,edge32,velocity32,90,null),null);
      assert.equal(witnessGoalLine(cfg31,xi,snap32,loose30,edge32,velocity32,90,{id:"bh5",side:"for"}),null);
      assert.equal(resolveGoalLineRestart(cfg32,xi,goal32,goal32.terminal.seconds+1),null);
      const start32=kickoff({id:"restart_rule_scenario",restartScenario:{...restart,
        openPlayEpisode:{version:19,basis:"authored_scenario",evidence:"supported",endSeconds:40,geometry:cfg32}}});
      const match32=advanceMatchClockBlock(start32);
      assert.equal(get(match32.timeline[3]).policyVersion,19);
      assert.ok(validateFineClockSave({...match32,liveMinute:20}));
      // V33: explicit holding action with real reach, before ball contact.
      const cfg33={...cfg32,foulPolicy:"explicit_holding_v1",model:{...cfg32.model,holdReach:.7},
        players:cfg32.players.map(p=>p.id==="d2"?{...p,challengeIntent:"hold_when_beaten"}:p)};
      const {classifyHolding,resolveHoldingRestart}=await import("../src/football-matchday-local-foul.js");
      const victim33={control:"for",playerId:"bh5",seconds:4},hold33={seconds:4.2,unitIds:["d2"]};
      const point33={x:34,y:50};
      const foul33=classifyHolding(cfg33,victim33,hold33,null,point33);
      assert.equal(foul33?.kind,"direct_free_kick");
      assert.equal(classifyHolding(cfg33,victim33,hold33,{seconds:4.1},point33),null);
      assert.equal(classifyHolding(cfg33,victim33,{...hold33,unitIds:["d3"]},null,point33),null);
      assert.equal(classifyHolding(cfg33,victim33,{...hold33,unitIds:["d2","d3"]},null,point33),null);
      assert.equal(classifyHolding(cfg33,victim33,hold33,null,{x:34,y:95})?.kind,"penalty_awarded");
      assert.equal(classifyHolding(cfg33,victim33,hold33,null,{x:34,y:10})?.kind,"direct_free_kick");
      const snap33={pos:id=>({bh5:point33,bh4:{x:34,y:44},bh0:{x:34,y:2},
        d1:{x:34,y:103},d2:{x:34,y:50.7},d3:{x:50,y:65}})[id]};
      const dead33={control:"unknown",playerId:null,seconds:foul33.seconds};
      const fk33=resolveHoldingRestart(cfg33,xi,snap33,dead33,foul33,90);
      assert.equal(fk33?.terminal.control,"for");
      assert.equal(fk33.terminal.playerId,"bh4");
      assert.ok(fk33.geometry.assignments.filter(p=>p.side==="against").every(p=>Math.hypot(p.target.x-34,p.target.y-50)>=9.15));
      assert.equal(resolveHoldingRestart(cfg33,xi,snap33,dead33,foul33,5),null);
      // Exercise the real duel path, with separate holding and ball reach.
      const {resolveLocalDefensiveDuel}=await import("../src/football-matchday-local-duel.js");
      const duelSpace33={pos:snap33.pos,traceBall:(side,a,b,t0,t1,exclude,r)=>r===.7?{seconds:t0,unitIds:["d2"]}:null};
      const move33={contact:{seconds:4,unitIds:["d2"]},terminal:{seconds:4},point:point33};
      const duel33=resolveLocalDefensiveDuel(duelSpace33,cfg33,move33,victim33,6);
      assert.equal(duel33?.result,"holding_foul");
      assert.equal(duel33.terminal.control,"unknown");
      const start33=kickoff({id:"restart_rule_scenario",restartScenario:{...restart,
        openPlayEpisode:{version:20,basis:"authored_scenario",evidence:"supported",endSeconds:40,geometry:cfg33}}});
      const match33=advanceMatchClockBlock(start33);
      assert.equal(get(match33.timeline[3]).policyVersion,20);
      assert.ok(validateFineClockSave({...match33,liveMinute:20}));
      // V34: lawful setup and the same single shot resolver for both teams.
      const cfg34={...cfg33,penaltyPolicy:"law14_ground_penalty_v1"};
      const {prepareLocalPenalty}=await import("../src/football-matchday-local-penalty.js");
      const {resolveLocalShot:resolvePenaltyShot34}=await import("../src/football-matchday-local-shot.js");
      const award34=classifyHolding(cfg34,victim33,hold33,null,{x:34,y:95});
      const penalty34=prepareLocalPenalty(cfg34,xi,snap33,dead33,award34,90);
      assert.ok(penalty34);
      assert.deepEqual(penalty34.shot.origin,{x:34,y:94});
      assert.deepEqual(penalty34.space.pos("d1",penalty34.shot.releaseSeconds),{x:34,y:105});
      assert.ok(penalty34.geometry.assignments.filter(p=>!["bh5","d1"].includes(p.id)).every(p=>
        p.target.y<94&&Math.hypot(p.target.x-34,p.target.y-94)>=9.15));
      assert.equal(prepareLocalPenalty(cfg34,xi,snap33,dead33,foul33,90),null);
      assert.equal(prepareLocalPenalty(cfg34,xi,snap33,dead33,award34,5),null);
      const goal34=resolvePenaltyShot34(penalty34.space,cfg34,penalty34.shot,{...ctx,rng:()=>.1});
      assert.equal(goal34?.status,"goal");
      assert.equal(goal34.evidence.randomDraws,1);
      assert.equal(goal34.evidence.duelShot.quality,.75);
      const miss34=resolvePenaltyShot34(penalty34.space,cfg34,penalty34.shot,{...ctx,rng:()=>.99});
      assert.equal(miss34?.status,"missed");
      const fast34={...cfg34,model:{...cfg34.model,keeperReactionSeconds:.05,keeperMoveSpeed:10}};
      const held34=resolvePenaltyShot34(penalty34.space,fast34,penalty34.shot,{...ctx,rng:()=>{throw Error("save must not draw");}});
      assert.equal(held34?.status,"saved");
      assert.equal(held34.evidence.geometry.keeperResponse.control,"controlled");
      const parry34=resolvePenaltyShot34(penalty34.space,{...fast34,model:{...fast34.model,keeperCatchSpeed:10}},
        penalty34.shot,{...ctx,rng:()=>{throw Error("parry must not draw");}});
      assert.equal(parry34?.evidence.geometry.keeperResponse.control,"loose");
      const start34=kickoff({id:"restart_rule_scenario",restartScenario:{...restart,
        openPlayEpisode:{version:21,basis:"authored_scenario",evidence:"supported",endSeconds:40,geometry:cfg34}}});
      const match34=advanceMatchClockBlock(start34);
      assert.equal(get(match34.timeline[3]).policyVersion,21);
      assert.ok(validateFineClockSave({...match34,liveMinute:20}));
      // V35: differential load, recovery, unknown intervals and replay.
      const cfg35={...cfg34,fatiguePolicy:"action_displacement_load_v1"};
      const {initialFatigue,fatigueStep,applyFatigue,validateFatigueSummary}=await import("../src/football-matchday-local-fatigue.js");
      const {localCapacity:capacity35}=await import("../src/football-matchday-local-capacity.js");
      const fresh35=initialFatigue(cfg35);
      const work35=fresh35.players.map(p=>({id:p.id,meters:p.id==="bh5"?100:p.id==="bh4"?20:0}));
      const tired35=fatigueStep(fresh35,work35,25);
      assert.ok(tired35.players[0].load>tired35.players[1].load);
      assert.ok(capacity35(applyFatigue(cfg35,tired35),"bh5").speed<capacity35(cfg35,"bh5").speed);
      const rest35=fatigueStep(tired35,fresh35.players.map(p=>({id:p.id,meters:p.id==="bh4"?null:0})),20);
      assert.ok(rest35.players[0].readiness>tired35.players[0].readiness);
      assert.equal(rest35.players[1].readiness,tired35.players[1].readiness);
      assert.equal(rest35.players[1].unknownSeconds,20);
      assert.equal(fatigueStep(fresh35,work35,1),null);
      const live35=resolveContinuousPlay(cfg35,xi,init29,90,{...seed29,actionBudget:120});
      assert.ok(live35?.fatigue);
      assert.ok(live35.fatigue.players.some(p=>p.meters>0&&p.load>0));
      assert.ok(validateFatigueSummary(live35.fatigue,live35.actions,init29.seconds,live35.terminal.seconds,cfg35));
      assert.deepEqual(resolveContinuousPlay(cfg35,xi,init29,90,{...seed29,actionBudget:1}),live35);
      const tampered35=JSON.parse(JSON.stringify(live35.fatigue));
      tampered35.players[0].meters+=1;
      assert.equal(validateFatigueSummary(tampered35,live35.actions,init29.seconds,live35.terminal.seconds,cfg35),false);
      const start35=kickoff({id:"restart_rule_scenario",restartScenario:{...restart,
        openPlayEpisode:{version:22,basis:"authored_scenario",evidence:"supported",endSeconds:40,geometry:cfg35}}});
      const match35=advanceMatchClockBlock(start35);
      assert.equal(get(match35.timeline[3]).policyVersion,22);
      assert.ok(validateFineClockSave({...match35,liveMinute:20}));
      // V36: preserve the same absolute time, load and shot ordinals;
      // a short prefix may never masquerade as a complete match.
      const cfg36={...cfg35,fullMatchPolicy:"audited_half_prefix_v1"};
      const {continuityLimits}=await import("../src/football-matchday-local-continuity.js");
      const {auditFirstHalf,summarizeFirstHalf}=await import("../src/football-matchday-full-match-audit.js");
      assert.equal(continuityLimits(cfg35).steps,120);
      assert.equal(continuityLimits(cfg36).steps,4096);
      const prefix36=resolveContinuousPlay(cfg36,xi,init29,90,{...seed29,actionBudget:120});
      assert.ok(prefix36?.terminalPositions);
      assert.deepEqual(resolveContinuousPlay(cfg36,xi,init29,90,{...seed29,actionBudget:1}),prefix36);
      assert.equal(auditFirstHalf(cfg36,xi,{...init29,seconds:0},seed29),null);
      // 22 explicit players, legal authored kickoff positions, nominal
      // capacities. Audit actual prefix and stop reason; no forced coverage.
      const ownExtra=[1,2,3,6,7,8,9,10].map((n,i)=>({
        ...cfg36.players[0],id:"bh"+n,attackDuty:"hold",defendDuty:"screen",
        x:[6,14,46,54][i%4],y:i<4?14:26,
        restartPosition:{x:[6,14,46,54][i%4],y:i<4?14:26}
      }));
      const otherExtra=Array.from({length:8},(_,i)=>({
        ...cfg36.players[4],id:"d"+(i+4),attackDuty:"hold",defendDuty:"screen",
        challengeIntent:undefined,x:[6,14,46,62][i%4],y:i<4?78:90,
        restartPosition:{x:[6,14,46,62][i%4],y:i<4?78:90}
      }));
      const fullCfg36={...cfg36,players:[...cfg36.players.map(p=>({
        ...p,...(p.id==="bh5"?{x:34,y:52.5}:p.id==="bh4"?{x:34,y:47.5}:p.restartPosition)
      })),...ownExtra,...otherExtra]};
      const fullXi36=fullCfg36.players.filter(p=>p.side==="for").map(p=>({playerId:p.id,matchFitKnown:true,matchScore:70}));
      const fullInit36={control:"for",playerId:"bh5",seconds:0};
      const audit36=auditFirstHalf(fullCfg36,fullXi36,fullInit36,{...ctx,continuitySeed:"v36-22-player"});
      assert.ok(audit36);
      assert.equal(audit36.fullMatchComplete,false);
      assert.equal(audit36.coveredSeconds+audit36.unmodeledSeconds,5400);
      assert.ok(audit36.coveredSeconds<=2700);
      assert.equal(audit36.result.terminalPositions.length,22);
      assert.equal(audit36.shotCount,audit36.result.shots.length);
      const forged36={...audit36.result,terminal:{...audit36.result.terminal,seconds:2700}};
      if(audit36.coveredSeconds<2700)assert.equal(summarizeFirstHalf(fullCfg36,fullInit36,forged36),null);
      console.log("V36 22-player prefix:",audit36.coveredSeconds,"seconds,",audit36.result.actions.length,"actions,",audit36.blocker);
      // V37: the actual wide ray has a known whole-ball crossing,
      // and the same single shot draw owns its accounting.
      const direct37={...ctx,continuitySeed:"v36-22-player",planId:"test",eventId:"test",period:0};
      const audit37=auditFirstHalf(fullCfg36,fullXi36,fullInit36,direct37);
      assert.ok(audit37);
      const miss37=audit37.result.actions.find(a=>a.kind==="finish"&&a.geometry?.exit);
      assert.ok(miss37);
      assert.equal(miss37.result,"missed");
      assert.ok(Math.abs(miss37.geometry.exit.outside.y-miss37.geometry.exit.crossing.y)>.11);
      assert.equal(miss37.geometry.exit.lastTouch.id,miss37.before.playerId);
      assert.deepEqual(auditFirstHalf(fullCfg36,fullXi36,fullInit36,{...direct37,actionBudget:1}),audit37);
      console.log("V37+ prefix:",audit37.coveredSeconds,"seconds,",audit37.blocker);
      // V38: exact stationary acceleration travel agrees with the actual
      // path. The prior linear-radius solution could stop just outside.
      const exact38={...fullCfg36,players:fullCfg36.players.map(p=>({...p,capacity:{...p.capacity,readiness:1}}))};
      const ball38={x:34,y:52.5},state38={control:"loose",playerId:null,seconds:1};
      const snapshot38={pos:id=>id==="bh4"?{x:35,y:52.5}:id==="d2"?{x:36,y:52.5}:id==="bh5"?{x:24,y:52.5}:exact38.players.find(p=>p.id===id)};
      const race38=resolveLooseBallRace(exact38,fullXi36,snapshot38,state38,ball38,{x:0,y:0},10);
      assert.equal(race38.result,"controlled_recovery");
      assert.equal(race38.terminal.playerId,"bh4");
      const {capacityArrival:arrival38}=await import("../src/football-matchday-local-capacity.js");
      assert.ok(Math.abs(race38.terminal.seconds-1-arrival38(capacity35(exact38,"bh4"),.25))<1e-8);
      const tied38=resolveLooseBallRace(exact38,fullXi36,{pos:id=>id==="d2"?{x:33,y:52.5}:snapshot38.pos(id)},state38,ball38,{x:0,y:0},10);
      assert.equal(tied38.terminal.control,"loose");
      assert.equal(tied38.result,"contested_recovery");
      console.log("V39 audited prefix:",audit37.coveredSeconds,"seconds,",audit37.result.actions.length,"actions,",audit37.blocker);
      const {allocateLocalOrganization:allocate39}=await import("../src/football-matchday-local-organization.js");
      const actors39=fullCfg36.players.map(p=>({...p,at:{x:p.x,y:p.y}}));
      actors39.find(p=>p.id==="bh4").at={x:34,y:52.5};
      actors39.find(p=>p.id==="bh5").at={x:33.5,y:52.5};
      const shape39=allocate39(fullCfg36,actors39,"bh4",null);
      assert.ok(shape39.relocated.includes("bh5"));
      const moved39=shape39.targets.find(p=>p.id==="bh5");
      assert.deepEqual(moved39.from,{x:33.5,y:52.5});
      assert.ok(Math.hypot(moved39.target.x-34,moved39.target.y-52.5)>=shape39.spacing-1e-8);
      assert.deepEqual(shape39.targets.find(p=>p.id==="bh4").target,{x:34,y:52.5});
      assert.equal(new Set(shape39.targets.map(p=>p.id)).size,22);
      assert.equal(allocate39({...fullCfg36,fullMatchPolicy:undefined},actors39,"bh4",null),null);
      // V39 fixed the specific replan at the first recovery. Later
      // distinct formation conflicts must not invalidate that regression.
      assert.ok(audit37.coveredSeconds>70.68312453535347);
      assert.ok(audit37.result.actions.some(a=>a.before.seconds>=70.68312453535347&&a.kind==="carry"));
      assert.ok(audit37.result.actions.some(a=>a.geometry?.basis==="simulated_stationary_ball_protection"));
      assert.ok(audit37.result.actions.some(a=>a.movement?.organization?.relocated?.length));
      // V40: an actual contested touch moves the ball but does not award
      // possession. The subsequent race uses the attained positions.
      const poke40=audit37.result.actions.find(a=>a.contestPoke);
      assert.ok(poke40);
      assert.equal(poke40.contestPoke.randomDraws,0);
      assert.ok(poke40.contestPoke.endSeconds>poke40.priorContest.seconds);
      assert.ok(poke40.after.seconds>=poke40.contestPoke.endSeconds);
      assert.ok(poke40.contestPoke.clearance.every(p=>p.margin>0));
      assert.ok(Math.abs(Math.hypot(poke40.contestPoke.target.x-poke40.contestPoke.origin.x,
        poke40.contestPoke.target.y-poke40.contestPoke.origin.y)-1.5)<1e-8);
      console.log("V41 audited prefix:",audit37.coveredSeconds,"seconds,",audit37.blocker);
      const adaptive41=audit37.result.actions.find(a=>a.pressureAdaptation);
      assert.ok(adaptive41);
      assert.equal(adaptive41.kind,"pass");
      assert.ok(adaptive41.pressureAdaptation.count>=2);
      assert.ok(Math.abs(adaptive41.geometry.releaseSeconds-adaptive41.before.seconds-.1)<1e-8);
      assert.ok(adaptive41.geometry.releaseSeconds<adaptive41.pressureSeconds);
      assert.ok(audit37.result.actions.some(a=>a.movement?.organization?.pressSupport));
      // V42: bounded screen relocation after the original candidate
      // grid is exhausted. Do not relax separation or teleport actors.
      const reorganized42=audit37.result.actions.find(a=>a.movement?.targets?.some(p=>p.slot==="screen_reorganization"));
      assert.ok(reorganized42);
      assert.ok(audit37.coveredSeconds>236.83054945371515);
      const rows42=reorganized42.movement.targets;
      assert.equal(new Set(rows42.map(p=>p.id)).size,22);
      assert.ok(rows42.every((p,i)=>rows42.every((q,j)=>i===j||p.side!==q.side||
        Math.hypot(p.target.x-q.target.x,p.target.y-q.target.y)>=fullCfg36.organization.spacing-1e-8)));
      assert.ok(rows42.filter(p=>p.slot==="screen_reorganization").every(p=>
        Math.hypot(p.from.x-p.target.x,p.from.y-p.target.y)<=fullCfg36.organization.spacing*3+1e-8));
      console.log("V42+ audited prefix:",audit37.coveredSeconds,"seconds,",audit37.blocker);
      const restart43=audit37.result.actions.find(a=>a.geometry?.selection?.basis==="nominal_legal_goal_kick_options");
      assert.ok(restart43);
      assert.equal(restart43.kind,"goal_kick");
      assert.ok(restart43.geometry.selection.feasibleCount>0);
      const line43=restart43.geometry.boundary.crossing.y;
      assert.ok(restart43.geometry.assignments.filter(p=>p.side!==restart43.geometry.restartSide).every(p=>
        Math.abs(p.target.x-fullCfg36.width/2)>20.16||Math.abs(p.target.y-line43)>16.5));
      assert.ok(restart43.geometry.clearance.every(p=>p.margin>0));
      assert.ok(restart43.geometry.assignments.every(p=>p.readySeconds<=restart43.geometry.releaseSeconds));
      assert.ok(audit37.coveredSeconds>250.5023818563233);
      console.log("V43+ audited prefix:",audit37.coveredSeconds,"seconds,",audit37.blocker);
      const edge44=audit37.result.actions.find(a=>a.contestPoke?.boundary);
      assert.ok(edge44);
      assert.equal(edge44.result,"out_of_play");
      assert.equal(edge44.after.control,"loose");
      assert.equal(edge44.boundary.lastTouch.id,edge44.contestPoke.actorId);
      const axis44=edge44.boundary.basis.includes("goal_line")?"y":"x";
      assert.ok(Math.abs(edge44.boundary.outside[axis44]-edge44.boundary.crossing[axis44])>.11);
      assert.equal(edge44.boundary.seconds,edge44.after.seconds);
      assert.ok(edge44.contestPoke.clearance.every(p=>p.margin>0));
      assert.ok(audit37.coveredSeconds>1086.6485155777757);
      console.log("V44+ audited prefix:",audit37.coveredSeconds,"seconds,",audit37.blocker);
      const snapshot45=[["bh5",0.7238720058923434,104.46665317375144],["bh4",45.626535795393075,72.25636318732975],["bh0",24.523320723932866,17.391408054184712],["d1",31.100226317900873,98.60620496252946],["d2",34.610330668475,100.14217396069846],["d3",0.18838272579180648,69.80315181373997],["bh1",13.495304002418985,77.16272534045608],["bh2",19.074645055869176,77.17958887902861],["bh3",43.80958728262211,68.69016398470116],["bh6",32.13927212136561,83.70380852188076],["bh7",6.744320460080998,104.45574752105722],["bh8",45.95513555808279,77.1213784279077],["bh9",64.03712045297621,75.08272989991552],["bh10",67.75990772058874,79.00621221561258],["d4",0.2499120836675267,100.3708414842161],["d5",4.360907215324613,100.11562054127978],["d6",10.708283390537142,102.39627283119414],["d7",35.377824634416115,64.05857176935966],["d8",0.24366826972419056,91.7486177933376],["d9",17.275386859400513,103.08752195659045],["d10",22.373570341975103,101.73455089289936],["d11",60.78731253291623,100.21544536433447]];
      const actors45=snapshot45.map(([id,x,y])=>({...fullCfg36.players.find(p=>p.id===id),at:{x,y}}));
      const shape45=allocate39(fullCfg36,actors45,"d2",null);
      assert.equal(shape45.targets.length,22);
      assert.equal(shape45.targets.find(p=>p.id==="d1").slot,"keeper_reorganization");
      assert.equal(allocate39({...fullCfg36,fullMatchPolicy:undefined},actors45,"d2",null),null);
      const keeper45=audit37.result.actions.find(a=>a.movement?.targets?.some(p=>p.slot==="keeper_reorganization"));
      assert.ok(keeper45);
      const row45=keeper45.movement.targets.find(p=>p.slot==="keeper_reorganization");
      const carrier45=keeper45.movement.targets.find(p=>p.slot==="ball");
      const goal45=row45.side==="for"?0:fullCfg36.length;
      assert.equal(row45.duty,"keeper");
      assert.ok(Math.abs(row45.target.x-fullCfg36.width/2)<=20.16);
      assert.ok(Math.abs(row45.target.y-goal45)<=16.5);
      assert.ok(Math.abs(row45.target.y-goal45)<=Math.abs(carrier45.target.y-goal45));
      assert.ok(Math.hypot(row45.target.x-row45.from.x,row45.target.y-row45.from.y)<=fullCfg36.organization.spacing*1.5+1e-8);
      assert.ok(keeper45.movement.targets.every((p,i,rows)=>rows.every((q,j)=>i===j||p.side!==q.side||
        Math.hypot(p.target.x-q.target.x,p.target.y-q.target.y)>=fullCfg36.organization.spacing-1e-8)));
      assert.ok(audit37.coveredSeconds>1121.7977994448274);
      console.log("V45+ audited prefix:",audit37.coveredSeconds,"seconds,",audit37.blocker);
      const {resolveContestPoke:poke46}=await import("../src/football-matchday-local-contest.js");
      const ball46={x:67.98263251777848,y:0},state46={control:"loose",playerId:null,seconds:1434.2958772114168};
      const cfg46={...cfg36,players:cfg36.players.map(p=>({...p,capacity:{...p.capacity,readiness:1}}))};
      const positions46=Object.fromEntries(cfg46.players.map((p,i)=>[p.id,{x:10+i*5,y:30}]));
      positions46.d3=ball46;positions46.bh5={x:67.99999975748736,y:.44966474065121714};
      const race46={result:"contested_recovery",contestId:"d3",terminal:state46,ballPosition:ball46,space:{pos:id=>positions46[id]}};
      const out46=poke46(cfg46,xi,race46,2700);
      assert.equal(out46.boundary.basis,"whole_ball_goal_line_clear_poke");
      assert.equal(out46.boundary.lastTouch.id,"d3");
      assert.ok(out46.boundary.outside.y<-.11);
      assert.ok(out46.boundary.adjacentLineWitness.minimum>=0);
      assert.ok(out46.boundary.adjacentLineWitness.maximum<=cfg46.width);
      assert.ok(out46.evidence.clearance.every(p=>p.margin>0));
      // Actual full-team corner incident must also pass the new witness.
      const fullEdge46=audit37.result.actions.find(a=>a.boundary?.adjacentLineWitness);
      assert.ok(fullEdge46);
      assert.equal(fullEdge46.result,"out_of_play");
      assert.ok(audit37.coveredSeconds>1434.2958772114168);
      console.log("V46+ audited prefix:",audit37.coveredSeconds,"seconds,",audit37.blocker);
      const throw47=audit37.result.actions.find(a=>a.geometry?.selection?.basis==="nominal_legal_throw_options");
      assert.ok(throw47);
      assert.equal(throw47.kind,"throw_in");
      assert.equal(throw47.geometry.restartSide,"for");
      assert.ok(throw47.geometry.selection.retreatedIds.includes("d8"));
      assert.ok(throw47.geometry.assignments.filter(p=>p.side!==throw47.geometry.restartSide).every(p=>
        Math.hypot(p.target.x-throw47.geometry.ball.x,p.target.y-throw47.geometry.ball.y)>=2-1e-8));
      assert.ok(throw47.geometry.clearance.every(p=>p.margin>0));
      assert.ok(throw47.geometry.assignments.every(p=>p.readySeconds<=throw47.geometry.releaseSeconds));
      assert.ok(audit37.coveredSeconds>1497.6916798902012);
      console.log("V47+ audited prefix:",audit37.coveredSeconds,"seconds,",audit37.result.actions.length,"actions,",audit37.blocker);
      const angled48=audit37.result.actions.find(a=>a.contestPoke?.directionChoice);
      assert.ok(angled48);
      assert.equal(angled48.contestPoke.directionChoice.directBlocked,true);
      assert.ok(Math.abs(angled48.contestPoke.directionChoice.angleDegrees)===45);
      // Both legacy angled options must use the nominal .25 s duration;
      // Array.map's index must never become the flight duration.
      assert.ok(Math.abs(angled48.contestPoke.endSeconds-angled48.contestPoke.startSeconds-.25)<1e-8);
      assert.ok(angled48.contestPoke.directionChoice.radialSeparationSpeed>angled48.contestPoke.directionChoice.rivalSpeedCap);
      assert.ok(angled48.contestPoke.clearance.every(p=>p.margin>0));
      assert.ok(audit37.coveredSeconds>1712.2978104522235);
      console.log("V48+ audited prefix:",audit37.coveredSeconds,"seconds,",audit37.result.actions.length,"actions,",audit37.blocker);
      const receipt49=audit37.result.actions.find(a=>a.contestResolution?.basis==="nominal_exclusive_poke_receipt");
      assert.ok(receipt49);
      assert.equal(receipt49.result,"controlled_after_contest");
      assert.equal(receipt49.after.playerId,receipt49.contestResolution.winnerId);
      assert.ok(receipt49.contestPoke.directionChoice);
      assert.ok(receipt49.contestResolution.receiverDistance<=fullCfg36.receiveRadius+1e-8);
      assert.ok(receipt49.contestResolution.clearance.every(p=>p.margin>0));
      assert.equal(receipt49.contestResolution.randomDraws,0);
      const {resolveExclusivePokeReceipt:receive49}=await import("../src/football-matchday-local-contest.js");
      const coords49=[["bh5",27.660422985495853,31.607699094610737,0.8798526516056118],["bh4",40.47846051668248,27.191807111611624,1],["bh0",27.977499691053914,7.783369971131157,1],["d1",27.99198328397721,97.21608392142929,1],["d2",56.00814890108872,84.09737149601482,1],["d3",24.052362099500822,83.24080204410069,1],["bh1",52.95343054155554,26.927383172118752,1],["bh2",11.1039556162508,27.073091990319543,1],["bh3",35.400763347718105,32.795737914071694,0.9849993050149964],["bh6",18.496357180956874,30.272269109481563,1],["bh7",2.2831640873308676,31.192603844959947,1],["bh8",27.69294482655652,30.196196804419763,0.9988101341741139],["bh9",54.805175334848805,53.855731644163214,0.9944048765996981],["bh10",48.849361757630845,26.98442901234774,1],["d4",0.9698229471612764,87.7360383568479,1],["d5",27.990876342070198,89.2161071434469,1],["d6",33.059981282353824,80.16340521678497,1],["d7",27.59420071021032,30.53296993545734,0.9851402656017023],["d8",66.5853047353268,79.82636514992483,1],["d9",24.67012012785771,76.84540784958602,1],["d10",30.607708621771003,83.81206427341344,1],["d11",66.65953412964255,84.27971084292061,1]];
      const cfg49={...fullCfg36,players:coords49.map(([id,x,y,readiness])=>({...fullCfg36.players.find(p=>p.id===id),x,y,capacity:{...fullCfg36.players.find(p=>p.id===id).capacity,readiness}}))};
      const ball49={x:27.049079365032537,y:31.048084213099912};
      const race49={result:"contested_recovery",contestId:"bh5",terminal:{control:"loose",playerId:null,seconds:1713.30665969617},ballPosition:ball49,space:{pos:id=>cfg49.players.find(p=>p.id===id)}};
      assert.equal(receive49(cfg49,fullXi36,race49,2700).terminal.playerId,"d7");
      for(const d of [.75,.76])assert.equal(receive49(cfg49,fullXi36,{...race49,space:{pos:id=>id==="bh5"?{x:ball49.x+d,y:ball49.y}:race49.space.pos(id)}},2700),null);
      assert.ok(audit37.coveredSeconds>1713.32665969617);
      console.log("V49+ audited prefix:",audit37.coveredSeconds,"seconds,",audit37.result.actions.length,"actions,",audit37.blocker);
      const escape50=audit37.result.actions.find(a=>a.contestPoke?.repeatEscape);
      assert.ok(escape50);
      assert.ok(escape50.contestPoke.repeatEscape.lead>escape50.contestPoke.repeatEscape.threshold);
      const grid51=escape50.contestPoke.repeatEscape;
      assert.equal(grid51.candidateGridSize,35);
      assert.ok(grid51.candidates>0&&grid51.candidates<=grid51.clearCandidates&&grid51.clearCandidates<=35);
      assert.ok(Number.isFinite(grid51.ownArrival)&&Number.isFinite(grid51.opponentArrival));
      assert.ok(escape50.contestPoke.endSeconds+grid51.ownArrival<2700);
      assert.ok([.15,.25,.35,.45,.55].some(t=>Math.abs(escape50.contestPoke.endSeconds-escape50.contestPoke.startSeconds-t)<1e-8));
      assert.ok(escape50.contestPoke.clearance.every(p=>p.margin>0));
      assert.equal(escape50.contestPoke.randomDraws,0);
      assert.equal(escape50.result,"controlled_recovery");
      assert.ok(audit37.coveredSeconds>1714.4854737250978);
      console.log("V50 audited prefix:",audit37.coveredSeconds,"seconds,",audit37.result.actions.length,"actions,",audit37.blocker);
      const {hasRepeatPressRecovery:repeat52}=await import("../src/football-matchday-local-contest.js");
      const receipt52={kind:"loose_ball",result:"controlled_recovery",after:{playerId:"d7",control:"against",seconds:10},
        contestPoke:{repeatEscape:{lead:.15}}};
      const challenge52=[receipt52,{kind:"carry"},{kind:"defensive_duel"}];
      assert.equal(repeat52(challenge52,"d7",11),true);
      assert.equal(repeat52(challenge52,"d7",12),true);
      assert.equal(repeat52(challenge52,"d7",12.01),false);
      assert.equal(repeat52(challenge52,"d7",9),false);
      assert.equal(repeat52(challenge52,"d8",11),false);
      assert.equal(repeat52([...challenge52,{kind:"pass"}],"d7",11),false);
      assert.equal(repeat52([...challenge52,{kind:"loose_ball",after:{control:"loose",seconds:11}}],"d7",11),false);
      assert.equal(repeat52([{...receipt52,contestPoke:undefined}],"d7",11),false);
      assert.ok(audit37.coveredSeconds>=1715.2113460954672-1e-8);
      // Log the actual next blocker and its full position/load context, not a synthetic guess.
      console.log("V52 audited prefix:",audit37.coveredSeconds,"seconds,",audit37.result.actions.length,"actions,",audit37.blocker);
      const {secondaryPressClearance:secondary53}=await import("../src/football-matchday-local-contest.js");
      // Actual second presser geometry from V52, with nominal from-rest
      // capacity. Check the entire short ray and both exclusion radii.
      const ball53={x:27.18553492133677,y:30.719493909850904};
      const presser53={id:"bh5",from:{x:27.31871933296757,y:31.39820949955273},
        cap:{speed:3.5213644238000596,acceleration:3.5,reaction:.15}};
      const west53={x:-1,y:0};
      const clear53=secondary53(ball53,west53,6,.15,presser53,.45,.75);
      assert.ok(clear53?.margin>0);
      assert.ok(clear53.earlyMargin>0&&clear53.reactionMargin>0);
      const len53=Math.hypot(presser53.from.x-ball53.x,presser53.from.y-ball53.y);
      const toward53={x:(presser53.from.x-ball53.x)/len53,y:(presser53.from.y-ball53.y)/len53};
      assert.equal(secondary53(ball53,toward53,6,.15,presser53,.45,.75),null);
      assert.equal(secondary53(ball53,west53,6,.005,presser53,.45,.75),null);
      assert.equal(secondary53(ball53,west53,6,.15,{...presser53,from:{x:ball53.x+.1,y:ball53.y}},.45,.75),null);
      assert.equal(secondary53({x:0,y:0},{x:-1,y:0},1,.8,
        {id:"fast",from:{x:.7,y:0},cap:{speed:8,acceleration:10,reaction:.15}},.45,.75),null);
      const double53=audit37.result.actions.find(a=>a.contestPoke?.clearance.some(p=>p.basis==="nominal_secondary_press_reach_envelope"));
      if(double53){
        assert.ok(double53.contestPoke.clearance.every(p=>p.margin>0));
        assert.ok(double53.after.seconds>=double53.contestPoke.endSeconds);
        assert.equal(double53.contestPoke.randomDraws,0);
      }
      console.log("V53 audited prefix:",audit37.coveredSeconds,"seconds,",audit37.result.actions.length,"actions,",audit37.blocker,"secondary press witnessed:",!!double53);
      const {repeatPressGrid:grid54,resolveContestPoke:poke54}=await import("../src/football-matchday-local-contest.js");
      const coarse54=grid54(),refined54=grid54(true);
      assert.equal(coarse54.length,35);
      assert.equal(refined54.length,30);
      assert.equal(new Set([...coarse54,...refined54].map(q=>q.duration+":"+q.degrees)).size,65);
      const coords54=[["bh5",27.31871933296757,31.39820949955273,.8803411059500149],["bh4",40.03791345517637,27.312260758944237,1],["bh0",27.951249247549402,8.239325894747639,1],["d1",27.982685348012343,96.75946114568544,1],["d2",55.78719673344488,83.69765787246925,1],["d3",24.07497209338401,82.78464515261301,1],["bh1",52.502022209115346,26.996824511845855,1],["bh2",11.54691740817257,27.18433609325518,1],["bh3",34.96024959111818,32.704158815023625,.9854759943091043],["bh6",18.951381989800215,30.31155001310895,1],["bh7",2.7398641604361567,31.18852115266925,1],["bh8",27.325454387458972,30.46486032495783,.9992852781494275],["bh9",54.45263672245629,53.5693032179641,.9948805134872941],["bh10",48.39984333688022,27.065204676494734,1],["d4",1.1580396352842104,87.31990691657329,1],["d5",27.980310036041196,88.75951222442063,1],["d6",33.00090037611633,79.7105259688795,1],["d7",27.18553492133677,30.719493909850904,.9856169391234737],["d8",66.29621300946137,79.47278768982615,1],["d9",24.689744244764654,76.38911318893072,1],["d10",30.57353476284331,83.35662768151091,1],["d11",66.38533900281645,83.91446009561791,1]];
      const cfg54={...fullCfg36,players:coords54.map(([id,x,y,readiness])=>{const p=fullCfg36.players.find(p=>p.id===id);return {...p,x,y,capacity:{...p.capacity,readiness}};})};
      const race54={result:"contested_recovery",contestId:"bh5",terminal:{control:"loose",playerId:null,seconds:1715.6543537832558},ballPosition:ball53,space:{pos:id=>cfg54.players.find(p=>p.id===id)}};
      const escape54=poke54(cfg54,fullXi36,race54,2700,true);
      assert.ok(escape54?.evidence.repeatEscape);
      assert.equal(escape54.evidence.repeatEscape.candidateGridSize,35);
      assert.ok(escape54.evidence.clearance.some(p=>p.basis==="nominal_secondary_press_reach_envelope"));
      assert.ok(escape54.evidence.clearance.every(p=>p.margin>0));
      assert.equal(escape54.terminal.control,"loose");
      const actual54=resolveLooseBallRace(cfg54,fullXi36,escape54.space,escape54.terminal,escape54.ballPosition,{x:0,y:0},2700,{disableContestPoke:true});
      assert.equal(actual54?.result,"controlled_recovery");
      assert.equal(actual54.terminal.playerId,"d7");
      assert.ok(actual54.terminal.seconds>escape54.terminal.seconds);
      assert.equal(poke54(cfg54,fullXi36,race54,2700,false),null);
      console.log("V54 exact V52 incident:",JSON.stringify({selection:escape54.evidence.repeatEscape,terminal:actual54.terminal}));
      console.log("V54 audited prefix:",audit37.coveredSeconds,"seconds,",audit37.result.actions.length,"actions,",audit37.blocker);
      const {repeatedPressSupport:memory55}=await import("../src/football-matchday-local-contest.js");
      const recovery55=(seconds,rivalId,secondary=false)=>({kind:"loose_ball",result:"controlled_recovery",
        after:{seconds,playerId:"d7",control:"against"},contestPoke:{actorId:"d7",rivalId,
          ...(secondary?{repeatEscape:{lead:.15},clearance:[{id:"bh5",basis:"nominal_secondary_press_reach_envelope"}]}:{})}});
      const pair55=[recovery55(10,"bh5"),recovery55(11,"bh8",true)];
      const memoryState55={seconds:11,playerId:"d7",control:"against"};
      const support55=memory55(pair55,memoryState55);
      assert.equal(support55.count,2);
      assert.deepEqual(new Set(support55.rivalIds),new Set(["bh5","bh8"]));
      assert.equal(memory55([pair55[0],{after:{seconds:10.5,playerId:"bh5",control:"for"}},pair55[1]],memoryState55),null);
      assert.equal(memory55(pair55,{...memoryState55,seconds:20}),null);
      assert.equal(memory55([pair55[0],recovery55(11,"bh8")],memoryState55),null);
      assert.deepEqual(memory55([pair55[0],recovery55(11,"bh5")],memoryState55),{carrierId:"d7",rivalId:"bh5",count:2});
      const actors55=cfg54.players.map(p=>({...p,at:{x:p.x,y:p.y}}));
      const shape55=allocate39(cfg54,actors55,"d7",null,null,support55);
      assert.ok(shape55);
      assert.equal(shape55.targets.length,22);
      if(shape55.pressSupport){
        assert.deepEqual(new Set(shape55.pressSupport.rivalIds),new Set(["bh5","bh8"]));
        const outlet=shape55.targets.find(p=>p.id===shape55.pressSupport.id).target;
        assert.ok(support55.rivalIds.every(id=>Math.hypot(outlet.x-actors55.find(p=>p.id===id).at.x,outlet.y-actors55.find(p=>p.id===id).at.y)>Math.hypot(outlet.x-ball53.x,outlet.y-ball53.y)));
      }
      console.log("V55 audited prefix:",audit37.coveredSeconds,"seconds,",audit37.result.actions.length,"actions,",audit37.blocker);
      const {createLocalSpace:space56,chooseReactivePassWindow:window56}=await import("../src/football-matchday-local-space.js");
      const static56=[["d7","against",34,52],["d6","against",23,52],["bh5","for",34.2,52]];
      const geometry56={...cfg54,basis:"authored_local_trajectories",players:static56.map(([id,side,x,y])=>({
        id,side,path:[{seconds:10,x,y},{seconds:20,x,y}]}))};
      const scene56={...space56(geometry56,fullXi36,10,20),model:cfg54.model};
      const received56={x:33.3,y:52},state56={seconds:10,playerId:"d7",control:"against"};
      const cfgPass56={...cfg54,players:geometry56.players};
      assert.equal(scene56.observe("d7",{x:23,y:52},10,.45),"covered");
      assert.equal(scene56.observe("d7",{x:23,y:52},10,.45,received56),"open");
      assert.equal(scene56.traceBall("against",received56,received56,10,10.1,[],.45),null);
      assert.equal(window56(scene56,cfgPass56,fullXi36,state56,20,true),null);
      const choice56=window56(scene56,cfgPass56,fullXi36,state56,20,true,received56);
      assert.equal(choice56?.support?.receiverId,"d6");
      const p56=choice56.support,pass56=scene56.evaluatePass("d7","d6",p56.target,p56.releaseSeconds,p56.releaseSeconds+p56.flightSeconds,.45,received56);
      assert.deepEqual(pass56.start,received56);
      assert.equal(pass56.firstContact,null);
      assert.equal(pass56.receiverReady,true);
      assert.equal(scene56.evaluatePass("d7","d6",p56.target,10.1,11,.45,{x:32,y:52}),null);
      assert.equal(scene56.observe("d7",p56.target,10,.45,{x:32,y:52}),null);
      const actual56=audit37.result.actions.filter(a=>a.pressureAdaptation?.basis==="nominal_witnessed_receipt_quick_release");
      for(const p of actual56){
        assert.deepEqual(p.geometry.start,p.pressureAdaptation.receiptOrigin);
        assert.ok(Math.hypot(p.geometry.start.x-p.pressureAdaptation.carrierOrigin.x,p.geometry.start.y-p.pressureAdaptation.carrierOrigin.y)<=fullCfg36.receiveRadius+1e-8);
        assert.ok(p.geometry.releaseSeconds<p.pressureSeconds);
      }
      console.log("V56 audited prefix:",audit37.coveredSeconds,"seconds,",audit37.result.actions.length,"actions,",audit37.blocker,"receipt releases:",actual56.length);
      const coords57=[["bh5",26.81182054668277,31.232727415316415,.8809356307355772],["bh4",39.4493262807374,27.467203343502874,1],["bh0",27.901672642733597,8.84593320614696,1],["d1",27.965212733413054,96.1510689789615,1],["d2",55.48848587135703,83.16735815334049,1],["d3",24.09866908111771,82.17646469505692,1],["bh1",51.90019654882785,27.087667924836033,1],["bh2",12.135780258140166,27.338197924197278,1],["bh3",34.37134207127946,32.589928797395196,.9860548424669692],["bh6",19.55728330655341,30.3688223188164,1],["bh7",3.3484828428403137,31.18318170526203,1],["bh8",26.76507449971726,30.698527800483415,.9998620672096425],["bh9",53.978892860655804,53.19199862183545,.9954579593404804],["bh10",47.80037706397066,27.170495344865206,1],["d4",1.40438145025241,86.76334381268282,1],["d5",27.96044419313401,88.15119406578937,1],["d6",32.91547433139234,79.10790937215687,1],["d7",26.603887528681785,30.860351361792958,.986195766265105],["d8",65.90774386019534,79.00423868786972,1],["d9",24.708547632692955,75.78076268598426,1],["d10",30.52166006477945,82.75020047232962,1],["d11",66.01669057623377,83.43016169015932,1]];
      const cfg57={...fullCfg36,players:coords57.map(([id,x,y,readiness])=>{const p=fullCfg36.players.find(p=>p.id===id);return {...p,x,y,capacity:{...p.capacity,readiness}};})};
      const ball57={x:26.603887528681785,y:30.860351361792958};
      const race57={result:"contested_recovery",contestId:"bh5",terminal:{control:"loose",playerId:null,seconds:1718.5576623497807},
        ballPosition:ball57,space:{pos:id=>cfg57.players.find(p=>p.id===id)}};
      const touch57=poke54(cfg57,fullXi36,race57,2700,true);
      assert.ok(touch57?.evidence.dualPressure);
      assert.deepEqual(new Set(touch57.evidence.dualPressure.rivalIds),new Set(["bh5","bh8"]));
      assert.equal(touch57.terminal.control,"loose");
      assert.equal(touch57.evidence.repeatEscape.candidateGridSize,85);
      assert.ok(touch57.evidence.clearance.every(p=>p.margin>0));
      assert.ok(touch57.evidence.clearance.filter(p=>p.basis==="nominal_dual_tackle_separation").every(p=>p.radialSpeed>p.maxRunningSpeed));
      const received57=resolveLooseBallRace(cfg57,fullXi36,touch57.space,touch57.terminal,touch57.ballPosition,{x:0,y:0},2700,{disableContestPoke:true});
      assert.equal(received57?.result,"controlled_recovery");
      assert.equal(received57.terminal.playerId,"d7");
      assert.equal(poke54(cfg57,fullXi36,race57,2700,false),null);
      assert.equal(poke54(cfg57,fullXi36,{...race57,space:{pos:id=>id==="bh5"?ball57:race57.space.pos(id)}},2700,true),null);
      assert.equal(poke54(cfg57,fullXi36,race57,race57.terminal.seconds+.14,true),null);
      const dual57=audit37.result.actions.filter(a=>a.contestPoke?.dualPressure);
      for(const a of dual57){
        assert.ok(a.contestPoke.clearance.every(p=>p.margin>0));
        assert.ok(a.after.seconds>=a.contestPoke.endSeconds);
      }
      console.log("V57 exact V53 incident:",JSON.stringify({selection:touch57.evidence.repeatEscape,terminal:received57.terminal}));
      console.log("V57 audited prefix:",audit37.coveredSeconds,"seconds,",audit37.result.actions.length,"actions,",audit37.blocker,"dual releases:",dual57.length);
      const {recentDirectPokeReceipt:direct58,resolveExclusivePokeReceipt:receive58}=await import("../src/football-matchday-local-contest.js");
      const prior58={kind:"loose_ball",result:"controlled_recovery",after:{control:"for",playerId:"bh5",seconds:1945.586081071273},
        contestPoke:{actorId:"bh5",rivalId:"d7"},candidates:[{id:"bh5",side:"for",time:.7880254737100844},{id:"d7",side:"against",time:.9203141621133383}]};
      const seq58=[prior58,{kind:"carry"},{kind:"defensive_duel"}],context58=direct58(seq58,"bh5",1945.736081071273,.12);
      assert.equal(context58.carrierId,"bh5");assert.equal(context58.rivalId,"d7");
      assert.ok(context58.priorLead>.12&&context58.priorLead<.24);
      assert.equal(direct58(seq58,"bh5",1948,.12),null);
      assert.equal(direct58(seq58,"d7",1945.736081071273,.12),null);
      assert.equal(direct58([...seq58,{kind:"pass"}],"bh5",1945.736081071273,.12),null);
      assert.equal(direct58([{...prior58,contestPoke:{...prior58.contestPoke,directionChoice:{}}}],"bh5",1945.736081071273,.12),null);
      const coords58=[["bh5",29.00198115960533,25.72249302819971,.8993514792504825],["bh4",40.673775163641665,17.362935079085887,.9998635164066246],["bh0",28.27504084925371,7.218528605564257,1],["d1",39.731445600312675,97.60178468420477,1],["d2",59.61558829372061,77.71151417286966,1],["d3",23.909967565619898,78.97089246398741,1],["bh1",34.736770466993974,7.861730946431594,1],["bh2",1.6155828377255386,6.801250693544364,1],["bh3",33.61892904187447,17.24061062340343,.9997246088081013],["bh6",7.58683986117126,9.288117336830265,1],["bh7",8.200263712395602,17.247342679107227,1],["bh8",28.67541484422544,20.16242709191923,.9806137599053574],["bh9",40.76507903344298,9.195346618421116,1],["bh10",37.09293995720533,13.628953409466215,1],["d4",.7507241661417707,81.04306029071908,1],["d5",40.11981985346551,89.6087656735078,1],["d6",51.33372249602344,75.81731751619544,1],["d7",29.29327654948417,25.71048352893176,.9940306114649716],["d8",66.96690473503945,74.35033887006054,1],["d9",.9969183742136303,62.79682818706497,1],["d10",30.186943376037906,77.39612795837334,1],["d11",67.02162417152714,78.76569546489816,1]];
      const cfg58={...fullCfg36,players:coords58.map(([id,x,y,readiness])=>{const p=fullCfg36.players.find(p=>p.id===id);return {...p,x,y,capacity:{...p.capacity,readiness}};})};
      const ball58={x:28.252617750811446,y:25.753387713189685};
      const race58={result:"contested_recovery",contestId:"d7",terminal:{control:"loose",playerId:null,seconds:1946.7740619760457},ballPosition:ball58,space:{pos:id=>cfg58.players.find(p=>p.id===id)}};
      const receipt58=receive58(cfg58,fullXi36,race58,2700);
      assert.equal(receipt58?.terminal.playerId,"bh5");
      assert.ok(receipt58.evidence.clearance.every(p=>p.margin>0));
      assert.equal(receive58(cfg58,fullXi36,{...race58,space:{pos:id=>id==="d7"?{x:ball58.x+.76,y:ball58.y}:race58.space.pos(id)}},2700),null);
      const actual58=audit37.result.actions.filter(a=>a.contestResolution?.directRechallenge);
      for(const a of actual58){assert.equal(a.result,"controlled_after_contest");assert.ok(a.contestResolution.clearance.every(p=>p.margin>0));}
      console.log("V58 exact V57 incident:",JSON.stringify({terminal:receipt58.terminal,minClearance:Math.min(...receipt58.evidence.clearance.map(p=>p.margin))}));
      console.log("V58 audited prefix:",audit37.coveredSeconds,"seconds,",audit37.result.actions.length,"actions,",audit37.blocker,"direct receipts:",actual58.length);
      const {witnessedPressureReceipt:witness59}=await import("../src/football-matchday-local-contest.js");
      const state59=receipt58.terminal;
      const action59={kind:"loose_ball",result:"controlled_after_contest",after:state59,
        ballPosition:{x:0,y:0},contestPoke:{actorId:"bh5",rivalId:"d7"},
        contestResolution:{...receipt58.evidence,directRechallenge:context58}};
      assert.deepEqual(witness59(action59,state59,null),ball58);
      assert.equal(witness59(action59,{...state59,seconds:state59.seconds+.01},null),null);
      assert.equal(witness59(action59,{...state59,control:"against"},null),null);
      assert.equal(witness59({...action59,contestPoke:{actorId:"bh5",rivalId:"d8"}},state59,null),null);
      assert.equal(witness59({...action59,contestResolution:{...action59.contestResolution,clearance:[{id:"d7",margin:0}]}},state59,null),null);
      assert.equal(witness59({...action59,contestResolution:{...action59.contestResolution,directRechallenge:undefined}},state59,null),null);
      const old59={kind:"loose_ball",result:"controlled_recovery",after:state59,ballPosition:ball58,contestPoke:{repeatEscape:{lead:.15}}};
      assert.deepEqual(witness59(old59,state59,{rivalIds:["d7","d8"]}),ball58);
      assert.equal(witness59(old59,state59,null),null);
      const direct59=audit37.result.actions.filter(a=>a.pressureAdaptation?.directRechallenge);
      for(const p of direct59){
        assert.equal(p.pressureAdaptation.basis,"nominal_witnessed_receipt_quick_release");
        assert.deepEqual(p.geometry.start,p.pressureAdaptation.receiptOrigin);
        assert.ok(p.geometry.releaseSeconds<p.pressureSeconds);
      }
      console.log("V59 audited prefix:",audit37.coveredSeconds,"seconds,",audit37.result.actions.length,"actions,",audit37.blocker,"direct receipt passes:",direct59.length);
      const prior60={kind:"loose_ball",result:"controlled_recovery",after:{control:"for",playerId:"bh5",seconds:1951.965012244455},
        contestPoke:{actorId:"bh5",rivalId:"d7",repeatEscape:{lead:.12887002108782053}},
        candidates:[{id:"bh5",side:"for",time:.43863600176285344},{id:"d7",side:"against",time:.567506022850674}]};
      const seq60=[action59,prior60,{kind:"carry",after:prior60.after},{kind:"defensive_duel",after:{control:"loose",playerId:null,seconds:prior60.after.seconds}}];
      const context60=direct58(seq60,"bh5",prior60.after.seconds,.12);
      assert.equal(context60?.episodeReceiptSeconds,state59.seconds);
      assert.ok(context60.priorLead>.12);
      assert.equal(direct58(seq60.slice(1),"bh5",prior60.after.seconds,.12),null);
      assert.equal(direct58([action59,{kind:"pass",after:{control:"against",playerId:"d7",seconds:1950}},...seq60.slice(1)],"bh5",prior60.after.seconds,.12),null);
      assert.equal(direct58([action59,{kind:"pass",after:{control:"for",playerId:"bh8",seconds:1950}},...seq60.slice(1)],"bh5",prior60.after.seconds,.12),null);
      assert.equal(direct58([{...action59,after:{...state59,seconds:1940}},...seq60.slice(1)],"bh5",prior60.after.seconds,.12),null);
      // V61: an episode may not borrow evidence from a later action,
      // another opponent, a completed pass or an invalid receipt record.
      const sameHolder60={control:"for",playerId:"bh5",seconds:1950};
      const interrupted60=event=>[action59,event,...seq60.slice(1)];
      assert.equal(direct58(interrupted60({kind:"pass",after:sameHolder60}),"bh5",prior60.after.seconds,.12),null);
      assert.equal(direct58(interrupted60({kind:"loose_ball",after:sameHolder60,contestPoke:{rivalId:"d8"}}),"bh5",prior60.after.seconds,.12),null);
      assert.equal(direct58([{...action59,result:"contested_recovery"},...seq60.slice(1)],"bh5",prior60.after.seconds,.12),null);
      assert.equal(direct58([{...action59,contestResolution:{...action59.contestResolution,clearance:[]}},...seq60.slice(1)],"bh5",prior60.after.seconds,.12),null);
      assert.equal(direct58([{...action59,contestResolution:{...action59.contestResolution,clearance:[{id:"d7",margin:0}]}},...seq60.slice(1)],"bh5",prior60.after.seconds,.12),null);
      assert.equal(direct58([{...action59,contestPoke:{...action59.contestPoke,rivalId:"d8"}},...seq60.slice(1)],"bh5",prior60.after.seconds,.12),null);
      assert.equal(direct58([...seq60.slice(1),{...action59,kind:"carry"}],"bh5",prior60.after.seconds,.12),null);
      assert.equal(direct58([{...action59,after:{...state59,seconds:1952},contestResolution:{...action59.contestResolution,endSeconds:1952}},...seq60.slice(1)],"bh5",prior60.after.seconds,.12),null);
      const coords60=[["bh5",27.20350897849923,25.796640272175704,.9005051073128207],["bh4",38.97668609863247,18.420119869725788,1],["bh0",28.150681653791494,9.213277403431068,1],["d1",39.38615299592993,95.63199975821625,1],["d2",58.55510756225764,76.01604042693367,1],["d3",24.03121067081165,76.9748204506682,1],["bh1",33.95597078827766,9.701869100306137,1],["bh2",3.21929094460161,7.995836790592481,1],["bh3",32.40979233245241,18.83036969390215,1],["bh6",9.113699194148769,10.579269364062494,1],["bh7",10.022073161338604,18.07182387740455,1],["bh8",28.133244972437144,22.033417304219807,.9817275791018557],["bh9",39.4963837051193,10.740619619925356,1],["bh10",35.82639128096819,15.175342794102486,1],["d4",1.612687172410092,79.23854954494193,1],["d5",39.721309449237346,87.64907347233195,1],["d6",50.46306173129403,74.01701736926735,1],["d7",27.305652688950907,25.792429100771976,.9951378579977518],["d8",65.69869390484365,72.80406661087395,1],["d9",2.1507369326470633,61.16349580977774,1],["d10",30.069064548183928,75.39986526425943,1],["d11",65.81883088219952,77.16800397817819,1]];
      const cfg60={...fullCfg36,players:coords60.map(([id,x,y,readiness])=>{const p=fullCfg36.players.find(p=>p.id===id);return {...p,x,y,capacity:{...p.capacity,readiness}};})};
      const ball60={x:26.454145569705364,y:25.82753495716569};
      const race60={result:"contested_recovery",contestId:"d7",terminal:{control:"loose",playerId:null,seconds:1953.152574225399},ballPosition:ball60,space:{pos:id=>cfg60.players.find(p=>p.id===id)}};
      const receipt60=receive58(cfg60,fullXi36,race60,2700);
      assert.equal(receipt60?.terminal.playerId,"bh5");
      assert.ok(receipt60.evidence.clearance.every(q=>q.margin>0));
      const episode60=audit37.result.actions.filter(a=>a.contestResolution?.directRechallenge?.episodeReceiptSeconds!==undefined);
      for(const a of episode60){
        assert.ok(a.contestResolution.endSeconds-a.contestResolution.directRechallenge.episodeReceiptSeconds<10);
        assert.ok(a.contestResolution.clearance.every(q=>q.margin>0));
      }
      console.log("V60 exact V58 incident:",JSON.stringify({terminal:receipt60.terminal,minClearance:Math.min(...receipt60.evidence.clearance.map(q=>q.margin))}));
      console.log("V60 audited prefix:",audit37.coveredSeconds,"seconds,",audit37.result.actions.length,"actions,",audit37.blocker,"continued direct episodes:",episode60.length);








      // V62: reproduce the 44:59.0529 controlled receipt with all
      // observed terminal players; check continuous contact, not a clock snap.
      const {chooseClosingProtection:closing62,executeLocalCarry:execute62}=await import("../src/football-matchday-local-carry.js");
      const coords62=[["bh5",.1726096218850336,102.70481817659454],["bh4",29.588638670221044,79.47058257668826],["bh0",28.05313404987345,6.500084683681339],["d1",33.726032242238404,98.84555098142516],["d2",32.03747511182426,92.22524181997358],["d3",26.038350931066784,95.8999234253875],["bh1",10.415682818496201,100.04449468199009],["bh2",19.529091303536713,92.64154731792118],["bh3",49.78755618500708,82.66364320969892],["bh6",61.159063987095706,82.61981598197863],["bh7",5.965493931808212,102.51133392528058],["bh8",.8889077725805709,98.0158680953058],["bh9",29.228069286594565,102.02050200793322],["bh10",56.809951501127706,82.63440523574026],["d4",2.346702091320174,101.12821082668445],["d5",5.943733874790959,104.95668555383432],["d6",56.57406614248226,95.73350126755402],["d7",52.67286989361999,92.59311661639629],["d8",8.823494394132606,100.44560519654348],["d9",29.386968366602837,101.07024053133787],["d10",67.75217191926397,95.77432699951831],["d11",61.26267129063591,95.53558204341381]];
      const state62={control:"against",playerId:"d2",seconds:2699.0529237130386};
      const ball62={x:32.03747511182426,y:92.22524181997358};
      const cfg62={...fullCfg36,players:coords62.map(([id,x,y])=>({...fullCfg36.players.find(p=>p.id===id),x,y}))};
      const path62=(cross=false)=>createLocalSpace({...cfg62,basis:"authored_local_trajectories",players:cfg62.players.map(p=>({id:p.id,side:p.side,
        path:cross&&p.id==="bh4"?[{seconds:state62.seconds,x:ball62.x-2,y:ball62.y},{seconds:2700,x:ball62.x+2,y:ball62.y}]:
          [{seconds:state62.seconds,x:p.x,y:p.y},{seconds:2700,x:p.x,y:p.y}]}))},fullXi36,state62.seconds,2700);
      const space62=path62(),hold62=closing62(space62,cfg62,fullXi36,state62,2700);
      assert.equal(hold62?.arrivalSeconds,2700);
      assert.deepEqual(hold62.origin,ball62);
      assert.deepEqual(hold62.target,ball62);
      const done62=execute62(space62,cfg62,hold62);
      assert.deepEqual(done62.terminal,{...state62,seconds:2700});
      assert.equal(done62.contact,null);
      assert.equal(closing62(path62(true),cfg62,fullXi36,state62,2700),null);
      assert.equal(closing62(space62,cfg62,fullXi36,{...state62,seconds:2698},2700),null);
      assert.equal(closing62(space62,cfg62,fullXi36,{...state62,control:"loose"},2700),null);
      assert.equal(closing62(space62,{...cfg62,fullMatchPolicy:undefined},fullXi36,state62,2700),null);
      assert.equal(closing62(space62,cfg62,fullXi36,state62,2699.9),null);
      const actual62=audit37.result.actions.filter(a=>a.geometry?.basis==="simulated_verified_closing_protection");
      for(const a of actual62){
        assert.equal(a.after.seconds,2700);
        assert.equal(a.after.playerId,a.before.playerId);
        assert.equal(a.geometry.firstContact,null);
        assert.deepEqual(a.geometry.origin,a.geometry.actualPoint);
      }
      assert.equal(audit37.firstHalfComplete,true);
      assert.equal(audit37.fullMatchComplete,false);
      assert.equal(audit37.blocker,"halftime_restart_not_modeled");
      console.log("V62 audited first half:",audit37.coveredSeconds,"seconds,",audit37.result.actions.length,"actions,",audit37.blocker,"closing protections:",actual62.length);
      // V63: prepare an explicit opposite-side kickoff from the audited
      // first half; retain the load ledger and the two shot namespaces.
      const {prepareSecondHalf:prepare63,auditSecondHalf:audit63}=await import("../src/football-matchday-full-match-audit.js");
      const {initialFatigue:initial63}=await import("../src/football-matchday-local-fatigue.js");
      const ready63=prepare63(fullCfg36,fullXi36,fullInit36,audit37.result);
      assert.ok(ready63);
      assert.deepEqual(ready63.secondInitial,{control:"against",playerId:fullCfg36.kickoff.against.kickerId,seconds:2700});
      assert.equal(ready63.halftime.assignments.length,22);
      assert.equal(ready63.halftime.clockAdvanceSeconds,0);
      assert.equal(ready63.halftime.physicalPitchRotationDegrees,180);
      assert.deepEqual(initial63(ready63.secondConfig),audit37.result.fatigue);
      assert.deepEqual(prepare63(fullCfg36,fullXi36,fullInit36,JSON.parse(JSON.stringify(audit37.result))),ready63);
      assert.equal(prepare63(fullCfg36,fullXi36,fullInit36,{...audit37.result,stop:"no_known_pass_window"}),null);
      assert.equal(prepare63(fullCfg36,fullXi36,fullInit36,{...audit37.result,terminal:{...audit37.result.terminal,seconds:2699}}),null);
      const tampered63=JSON.parse(JSON.stringify(audit37.result));
      tampered63.fatigue.players[0].meters+=1;
      assert.equal(prepare63(fullCfg36,fullXi36,fullInit36,tampered63),null);
      assert.equal(auditFirstHalf(ready63.secondConfig,fullXi36,fullInit36,direct37),null);
      const match63=audit63(fullCfg36,fullXi36,fullInit36,audit37.result,direct37);
      assert.ok(match63);
      assert.equal(match63.first.coveredSeconds,2700);
      assert.ok(match63.coveredSeconds>2700&&match63.coveredSeconds<=5400);
      assert.equal(match63.coveredSeconds+match63.unmodeledSeconds,5400);
      assert.equal(match63.fullMatchComplete,match63.coveredSeconds===5400);
      assert.deepEqual(match63.second.result.actions[0].before,ready63.secondInitial);
      assert.equal(match63.shotCount,match63.first.shotCount+match63.second.shotCount);
      for(const side of ["for","against"]){
        assert.equal(match63.score[side],match63.first.score[side]+match63.second.score[side]);
        assert.equal(match63.xg[side],match63.first.xg[side]+match63.second.xg[side]);
      }
      for(let i=0;i<22;i++){
        const p=match63.fatigue.players[i],prior=audit37.result.fatigue.players[i];
        assert.equal(p.id,prior.id);
        assert.ok(p.meters>=prior.meters);
        assert.ok(Math.abs(p.knownSeconds+p.unknownSeconds-match63.coveredSeconds)<1e-7);
      }
      // V64: global journal preserves every action and local shot ID
      // while separating periods and the explicit zero-clock interval.
      const {buildMatchJournal:journal64}=await import("../src/football-matchday-full-match-audit.js");
      const journal=match63.journal;
      assert.ok(journal);
      assert.equal(journal.events.length,match63.first.result.actions.length+match63.second.result.actions.length+1);
      assert.equal(new Set(journal.events.map(e=>e.id)).size,journal.events.length);
      assert.equal(new Set(journal.shots.map(e=>e.id)).size,match63.shotCount);
      assert.deepEqual(journal.score,match63.score);
      assert.equal(journal.coveredSeconds,match63.coveredSeconds);
      assert.ok(journal.events.every((e,i)=>e.ordinal===i+1&&(!i||e.seconds>=journal.events[i-1].seconds)));
      const pause64=journal.events.findIndex(e=>e.kind==="halftime");
      assert.equal(pause64,match63.first.result.actions.length);
      assert.equal(journal.events[pause64].seconds,2700);
      assert.deepEqual(journal.events[pause64].score,match63.first.score);
      assert.equal(journal.events[pause64+1].half,2);
      assert.deepEqual(journal64(fullCfg36,match63.first,match63.second,match63.halftime),journal);
      assert.equal(journal64(fullCfg36,match63.first,match63.second,{...match63.halftime,clockAdvanceSeconds:900}),null);
      const wrongShot64=JSON.parse(JSON.stringify(match63.first));
      wrongShot64.result.shots[0].localShotOrdinal=999;
      assert.equal(journal64(fullCfg36,wrongShot64,match63.second,match63.halftime),null);
      assert.equal(journal64(fullCfg36,match63.first,match63.second,{...match63.halftime,secondInitial:{...match63.halftime.secondInitial,playerId:"bad"}}),null);
      const invalidCarry64={...ready63.secondConfig,halftimeCarryover:{...ready63.secondConfig.halftimeCarryover,players:[]}};
      assert.equal(resolveReactiveExchange(invalidCarry64,fullXi36,ready63.secondInitial,5400,{...direct37,period:1}),null);
      assert.equal(resolveReactiveExchange(ready63.secondConfig,fullXi36,ready63.secondInitial,5400,{...direct37,period:0}),null);
      console.log("V64 journal:",journal.events.length,"events,",journal.shots.length,"globally identified shots");
      // V65: actual V64 terminal three-player contest. A teammate
      // inside the reception radius must not be treated as a free ray.
      const coords65=[["bh5",33.90211870801914,65.78209898592354,.8621571704429137],["bh4",34,69.66121164246223,.9996517900473352],["bh0",34,19.30395820969342,1],["d1",34,85.69604179030665,1],["d2",34,65.5642102673756,.9848912822377142],["d3",34,70.08461335459845,.9981568533604275],["bh1",15.092367938476523,32.68690434656577,1],["bh2",20.98665461170241,33.80730305372061,1],["bh3",41.59307680414691,34.62124397682353,.9956238352460934],["bh6",47.0133453882976,33.80730305372061,1],["bh7",16.674592227869315,41.726200828832006,.9934792255334122],["bh8",22.53661735600432,43.35182197232,1],["bh9",40.42024955842375,44.71103341020504,1],["bh10",45.46338264399568,43.35182197232,1],["d4",21.411313847096633,70.96333761904435,1],["d5",28.35154933466132,69.81352292420897,1],["d6",34.45575880470784,69.82683183347157,1],["d7",46.588686152903385,70.96333761904435,1],["d8",18.76385900747569,78.53011387889346,1],["d9",24.844380365135574,76.73495202961917,1],["d10",38.18353642035766,74.74050281777426,1],["d11",49.2361409925243,78.53011387889345,1]];
      const cfg65={...fullCfg36,players:coords65.map(([id,x,y,readiness])=>{const p=fullCfg36.players.find(p=>p.id===id);return {...p,x,y,capacity:{...p.capacity,readiness}};})};
      const ball65={x:34,y:70.08461335459845},state65={control:"loose",playerId:null,seconds:3805.7005014094643};
      const race65={result:"contested_recovery",terminal:state65,ballPosition:ball65,contestId:"d3",space:{pos:id=>cfg65.players.find(p=>p.id===id)}};
      const prior65={kind:"loose_ball",result:"controlled_recovery",after:{control:"against",playerId:"d3",seconds:3805.5505014094642},
        contestPoke:{actorId:"d3",rivalId:"bh4"},
        candidates:[{id:"d3",side:"against",time:.7547694414219414},{id:"d6",side:"against",time:.8874072912081544},{id:"bh4",side:"for",time:.9099676292538409}]};
      const ctx65=direct58([prior65,{kind:"carry"},{kind:"defensive_duel"}],"d3",prior65.after.seconds,.12);
      assert.equal(ctx65?.rivalId,"bh4");
      const poke65=poke46(cfg65,fullXi36,race65,5400,false,ctx65);
      assert.ok(poke65);
      assert.equal(poke65.terminal.control,"loose");
      const clear65=poke65.evidence.clearance.find(q=>q.id==="d6");
      assert.equal(clear65?.basis,"nominal_teammate_release_reach_envelope");
      assert.ok(clear65.margin>0&&clear65.earlyMargin>0&&clear65.reactionMargin>0);
      assert.ok(poke65.evidence.clearance.every(q=>q.margin>0));
      assert.equal(poke46(cfg65,fullXi36,race65,5400,false,null),null);
      assert.equal(poke46(cfg65,fullXi36,race65,5400,false,{...ctx65,rivalId:"bh5"}),null);
      assert.equal(poke46(cfg65,fullXi36,race65,5400,false,{...ctx65,priorLead:.1}),null);
      assert.equal(poke46(cfg65,fullXi36,{...race65,space:{pos:id=>id==="d6"?{x:ball65.x+.2,y:ball65.y}:race65.space.pos(id)}},5400,false,ctx65),null);
      const next65=resolveLooseBallRace(cfg65,fullXi36,poke65.space,poke65.terminal,poke65.ballPosition,{x:0,y:0},5400,{disableContestPoke:true});
      assert.ok(next65);
      assert.ok(next65.terminal.seconds>state65.seconds);
      const used65=match63.second.result.actions.filter(a=>a.contestPoke?.clearance?.some(q=>q.basis==="nominal_teammate_release_reach_envelope"));
      for(const a of used65){assert.ok(a.contestPoke.clearance.every(q=>q.margin>0));assert.ok(a.after.seconds>=a.contestPoke.endSeconds);}
      console.log("V65 exact V64 incident:",JSON.stringify({terminal:next65.terminal,clearance:clear65}));
      console.log("V65 two-half prefix:",match63.coveredSeconds,"seconds,",match63.blocker,"teammate release witnesses:",used65.length);
      // V66: keep the actual receipt point after a qualified teammate
      // release. Use independent race evidence, not the proposed touch.
      const {witnessedTeammateRecovery:witness66}=await import("../src/football-matchday-local-contest.js");
      const valid66={kind:"loose_ball",result:"controlled_recovery",after:{control:"against",playerId:"d3",seconds:poke65.terminal.seconds+.75},
        ballPosition:poke65.ballPosition,contestPoke:poke65.evidence,candidates:[
          {id:"d3",side:"against",time:.75,target:poke65.ballPosition},
          {id:"d6",side:"against",time:.88,target:poke65.ballPosition},
          {id:"bh4",side:"for",time:.91,target:poke65.ballPosition}]};
      assert.deepEqual(witness66(valid66,valid66.after,cfg65),poke65.ballPosition);
      assert.deepEqual(witness59(valid66,valid66.after,null,cfg65),poke65.ballPosition);
      assert.equal(witness66({...valid66,result:"contested_recovery"},valid66.after,cfg65),null);
      assert.equal(witness66({...valid66,ballPosition:ball65},valid66.after,cfg65),null);
      assert.equal(witness66({...valid66,candidates:valid66.candidates.map(q=>q.id==="bh4"?{...q,time:.8}:q)},valid66.after,cfg65),null);
      assert.equal(witness66({...valid66,candidates:valid66.candidates.map(q=>q.id==="d6"?{...q,time:.74}:q)},valid66.after,cfg65),null);
      assert.equal(witness66({...valid66,contestPoke:{...valid66.contestPoke,clearance:valid66.contestPoke.clearance.slice(1)}},valid66.after,cfg65),null);
      assert.equal(witness66({...valid66,contestPoke:{...valid66.contestPoke,clearance:valid66.contestPoke.clearance.map(q=>q.id==="d6"?{...q,earlyMargin:0}:q)}},valid66.after,cfg65),null);
      assert.equal(witness66(valid66,{...valid66.after,seconds:valid66.after.seconds+.01},cfg65),null);
      assert.equal(witness66(valid66,valid66.after,{...cfg65,fullMatchPolicy:undefined}),null);
      const actual66={kind:"loose_ball",...next65,after:next65.terminal,contestPoke:poke65.evidence};
      if(next65.result==="controlled_recovery"&&next65.terminal.playerId==="d3"){
        assert.deepEqual(witness66(actual66,actual66.after,cfg65),next65.ballPosition);
      }
      console.log("V66 receipt regression:",JSON.stringify({actualRace:next65.result,terminal:next65.terminal,
        witnessed:!!witness66(actual66,actual66.after,cfg65)}));
      // V67: use actual V65 runtime evidence, not the synthetic V66
      // positive control. The final race advanced .15 s without movement;
      // these terminal positions are the attained receipt positions.
      const observed67={"kind":"loose_ball","result":"controlled_recovery","after":{"control":"against","playerId":"d3","seconds":3806.7052381879894},"ballPosition":{"x":34,"y":71.58461335459845},"contestPoke":{"basis":"nominal_contested_toe_poke_not_tracking","actorId":"d3","rivalId":"bh4","startSeconds":3805.7005014094643,"endSeconds":3805.9505014094643,"origin":{"x":34,"y":70.08461335459845},"target":{"x":34,"y":71.58461335459845},"speed":6,"clearance":[{"id":"bh5","margin":3.5363852205900423},{"id":"bh0","margin":50.01065514490502},{"id":"d1","margin":13.341428435708206},{"id":"d2","margin":3.7507060115780915},{"id":"bh1","margin":41.13569399524889},{"id":"bh2","margin":37.77076284742303},{"id":"bh3","margin":35.49722743505111},{"id":"bh6","margin":37.77076284742303},{"id":"bh7","margin":32.462183696925806},{"id":"bh8","margin":28.316960596306416},{"id":"bh9","margin":25.403233724302456},{"id":"bh10","margin":28.316960596306416},{"id":"d4","margin":11.818686152903368},{"id":"d5","margin":4.884952249154162},{"id":"d6","margin":0.07360997001891062,"earlyMargin":0.07360997001891062,"reactionMargin":0.4940564601928288,"reactionSeconds":0.15,"basis":"nominal_teammate_release_reach_envelope"},{"id":"d7","margin":11.818686152903386},{"id":"d8","margin":15.974550453119424},{"id":"d9","margin":9.734825527619638},{"id":"d10","margin":4.470383123803364},{"id":"d11","margin":15.97455045311941}],"positions":[{"id":"bh5","x":33.902409524648704,"y":65.79933892664715},{"id":"bh4","x":34,"y":69.68120392826319},{"id":"bh0","x":34,"y":19.32395820969342},{"id":"d1","x":34,"y":85.67604179030666},{"id":"d2","x":34,"y":65.58390734302036},{"id":"d3","x":34,"y":70.10457574166566},{"id":"bh1","x":15.101111427364472,"y":32.70489188119579},{"id":"bh2","x":20.99316846921157,"y":33.82621256615087},{"id":"bh3","x":41.589070166815226,"y":34.64074843061398},{"id":"bh6","x":47.00683153078844,"y":33.82621256615087},{"id":"bh7","x":16.684564023756714,"y":41.74338610949868},{"id":"bh8","x":22.544141410155405,"y":43.370352719987906},{"id":"bh9","x":40.41560223074814,"y":44.73048597675744},{"id":"bh10","x":45.455858589844595,"y":43.370352719987906},{"id":"d4","x":21.431289535385517,"y":70.96432345746182},{"id":"d5","x":28.370633202641418,"y":69.81950673427599},{"id":"d6","x":34.450739172778384,"y":69.84619167064271},{"id":"d7","x":46.568710464614504,"y":70.96432345746182},{"id":"d8","x":18.782057335385637,"y":78.521818044922},{"id":"d9","x":24.861811629673557,"y":76.72514636714247},{"id":"d10","x":38.16756989149318,"y":74.72845831878013},{"id":"d11","x":49.217942664614355,"y":78.52181804492199}],"randomDraws":0},"candidates":[{"id":"d3","side":"against","time":0.7547367785249889,"target":{"x":34,"y":71.58461335459845}},{"id":"d6","side":"against","time":0.8731546425157789,"target":{"x":34,"y":71.58461335459845}},{"id":"bh4","side":"for","time":0.9095572656133063,"target":{"x":34,"y":71.58461335459845}},{"id":"d10","side":"against","time":1.7675957809508416,"target":{"x":34,"y":71.58461335459845}},{"id":"d5","side":"against","time":1.9374019442048804,"target":{"x":34,"y":71.58461335459845}},{"id":"d2","side":"against","time":1.9828643566885154,"target":{"x":34,"y":71.58461335459845}},{"id":"bh5","side":"for","time":2.110382374339175,"target":{"x":34,"y":71.58461335459845}},{"id":"d9","side":"against","time":3.0837063819049093,"target":{"x":34,"y":71.58461335459845}},{"id":"d4","side":"against","time":3.6085018505616717,"target":{"x":34,"y":71.58461335459845}},{"id":"d7","side":"against","time":3.608501850561677,"target":{"x":34,"y":71.58461335459845}},{"id":"d1","side":"against","time":3.9853571089270523,"target":{"x":34,"y":71.58461335459845}},{"id":"d11","side":"against","time":4.6436376132798545,"target":{"x":34,"y":71.58461335459845}},{"id":"d8","side":"against","time":4.643637613279857,"target":{"x":34,"y":71.58461335459845}},{"id":"bh9","side":"for","time":7.36496382283389,"target":{"x":34,"y":71.58461335459845}},{"id":"bh10","side":"for","time":8.075323060420203,"target":{"x":34,"y":71.58461335459845}},{"id":"bh8","side":"for","time":8.075323060420203,"target":{"x":34,"y":71.58461335459845}},{"id":"bh7","side":"for","time":9.14346758367625,"target":{"x":34,"y":71.58461335459845}},{"id":"bh3","side":"for","time":9.932291561420534,"target":{"x":34,"y":71.58461335459845}},{"id":"bh2","side":"for","time":10.446469953666197,"target":{"x":34,"y":71.58461335459845}},{"id":"bh6","side":"for","time":10.446469953666199,"target":{"x":34,"y":71.58461335459845}},{"id":"bh1","side":"for","time":11.269906982974284,"target":{"x":34,"y":71.58461335459845}},{"id":"bh0","side":"for","time":13.527663786226258,"target":{"x":34,"y":71.58461335459845}}]};
      const coords67=[["bh5",33.913044879896255,66.42981488779354,0.8622871416650828],["bh4",34,70.4123349575363,0.9997564490297733],["bh0",34,20.055371352295147,1],["d1",34,84.94462864770493,1],["d2",34,66.30424234289003,0.9849986585738445],["d3",34,70.83461335459862,0.9982617875550587],["bh1",15.420866561606374,33.36270784276596,1],["bh2",21.231384518773396,34.51774586173518,1],["bh3",41.44254480671359,35.35403912269419,0.9957292357597846],["bh6",46.76861548122662,34.51774586173518,1],["bh7",17.049239152125942,42.37186311644396,0.9935850208616447],["bh8",22.8193010147429,44.048034339314995,1],["bh9",40.24564640375231,45.44187911844543,1],["bh10",45.180698985257095,44.048034339314995,1],["d4",22.16181358273578,71.0003762162124,1],["d5",29.068542795257343,70.03833860056884,1],["d6",34.267167934567055,70.55419363792254,1],["d7",45.83818641726424,71.0003762162124,1],["d8",19.44758214572112,78.21843394514343,1],["d9",25.499284428435946,76.36654684677389,1],["d10",37.583663438832566,74.28798307576206,1],["d11",48.55241785427887,78.21843394514342,1]];
      const cfg67={...fullCfg36,players:coords67.map(([id,x,y,readiness])=>{const p=fullCfg36.players.find(p=>p.id===id);return {...p,x,y,capacity:{...p.capacity,readiness}};})};
      const point67=witness66(observed67,observed67.after,cfg67);
      assert.deepEqual(point67,observed67.ballPosition);
      const {repeatedPressSupport:press67}=await import("../src/football-matchday-local-contest.js");
      const space67=createReactiveLocalSpace(cfg67,fullXi36,observed67.after.seconds,5400,"d3",null,null,
        {carrierId:"d3",rivalId:"bh4",count:7});
      assert.ok(space67);
      assert.equal(space67.traceBall("against",point67,point67,observed67.after.seconds,observed67.after.seconds+.1,[],cfg67.model.tackleRadius),null);
      const window67=chooseReactivePassWindow(space67,cfg67,fullXi36,observed67.after,5400,true,point67);
      assert.ok(window67);
      const option67=window67.forward??window67.support;
      const geometry67=space67.evaluatePass("d3",option67.receiverId,option67.target,option67.releaseSeconds,
        option67.releaseSeconds+option67.flightSeconds,cfg67.model.tackleRadius,point67);
      assert.ok(geometry67);
      assert.deepEqual(geometry67.start,point67);
      assert.equal(press67([observed67],observed67.after),null);
      const proven67=match63.second.result.actions.filter(a=>a.pressureAdaptation?.teammateRelease);
      for(const a of proven67){
        const p=a.pressureAdaptation.teammateRelease;
        assert.equal(p.actorId,a.before.playerId);
        assert.equal(p.receiptSeconds,a.before.seconds);
        assert.ok(p.releaseEndSeconds<p.receiptSeconds);
        assert.ok(p.witnessIds.length>0);
        assert.deepEqual(a.geometry.start,a.pressureAdaptation.receiptOrigin);
      }
      console.log("V67 actual V65 receipt:",JSON.stringify({receiver:option67.receiverId,firstContact:geometry67.firstContact,
        receiverReady:geometry67.receiverReady,actualMatchPasses:proven67.length}));
      // V68: observed V66 replan failure, with keeper inside the
      // nominal press destination's same-team spacing radius.
      const coords68=[["bh5",37.158879538330815,24.97359459074119,0.8470672499511362],["bh4",56.9405907171392,42.96648818973124,0.997065411666678],["bh0",34.101055370143435,20.047417944832436,1],["d1",33.83088462239682,88.79548342848514,1],["d2",29.437276263427254,25.340148618742155,1],["d3",25.64106066614998,89.46099756952373,1],["bh1",32.53084587632177,42.0732033166992,0.9954870196180927],["bh2",62.842991584497724,39.95000500986361,0.9992458040200423],["bh3",29.158879538330815,19.97359459074119,0.9915617133240741],["bh6",50.46719978986322,44.04184865522664,0.9945976681434553],["bh7",28.795333253068364,44.62061165475491,0.9782936650262273],["bh8",22.21682904531721,45.1841485832323,0.9836404913633344],["bh9",62.842991584497724,45.663032415419835,0.9941111158046689],["bh10",68,42.66216651470396,0.9990465925972862],["d4",14.175176131381562,89.98560726234292,1],["d5",20.8509647165902,89.6465883344556,1],["d6",47.94675970819474,88.25223599551651,1],["d7",37.40059778046276,94.72241809845627,1],["d8",7.554926449220039,91.36697781881067,1],["d9",17.565909178165455,95.34494508713162,1],["d10",37.158879538330815,19.97359459074119,0.9913460469897263],["d11",44.07359760171773,91.30986078384302,1]];
      const cfg68={...fullCfg36,players:coords68.map(([id,x,y,readiness])=>{const p=fullCfg36.players.find(p=>p.id===id);return {...p,x,y,capacity:{...p.capacity,readiness}};})};
      const at68=4084.7309760305347;
      const space68=createReactiveLocalSpace(cfg68,fullXi36,at68,5400,"d10");
      assert.ok(space68);
      assert.equal(space68.targets.length,22);
      const press68=space68.targets.find(p=>p.id==="bh5"),keeper68=space68.targets.find(p=>p.id==="bh0");
      assert.equal(press68.slot,"keeper_clearance_pressure");
      assert.deepEqual(keeper68.target,keeper68.from);
      assert.ok(Math.hypot(press68.target.x-keeper68.target.x,press68.target.y-keeper68.target.y)>=cfg68.organization.spacing-1e-8);
      for(const p of cfg68.players){
        const q=space68.pos(p.id,at68);
        assert.deepEqual({x:q.x,y:q.y},{x:p.x,y:p.y});
      }
      for(const a of space68.targets)for(const b of space68.targets){
        if(a.id!==b.id&&a.side===b.side)assert.ok(Math.hypot(a.target.x-b.target.x,a.target.y-b.target.y)>=cfg68.organization.spacing-1e-8);
      }
      assert.equal(createReactiveLocalSpace({...cfg68,fullMatchPolicy:undefined},fullXi36,at68,5400,"d10"),null);
      assert.ok(proven67.length>0);
      const relocated68=match63.second.result.actions.filter(a=>a.movement?.targets?.some(p=>p.slot==="keeper_clearance_pressure"));
      assert.equal(match63.coveredSeconds,5400,"V68 must cover both complete halves");
      assert.equal(match63.blocker,null,"V68 must not end at a motor blocker");
      assert.ok(relocated68.length>0,"V68 keeper clearance must occur in the audited match");
      console.log("V68 keeper clearance pressure:",JSON.stringify({target:press68.target,keeper:keeper68.target,actualMatchActions:relocated68.length,coveredSeconds:match63.coveredSeconds,blocker:match63.blocker}));

      // V69: diagnose static reciprocal passing separately from clock coverage.
      const {reciprocalPassRuns:runs69,auditMatchDynamics:dynamics69}=await import("../src/football-matchday-full-match-audit.js");
      const pass69=(i,x= i%2===0?67.5:61.5)=>({kind:"pass",result:"received",
        before:{control:"for",playerId:i%2===0?"a":"b",seconds:i},
        after:{control:"for",playerId:i%2===0?"b":"a",seconds:i+1},ballPosition:{x,y:104.5}});
      const fixed69=Array.from({length:8},(_,i)=>pass69(i));
      const repeated69=runs69(fixed69);
      assert.equal(repeated69.length,1);
      assert.equal(repeated69[0].passes,8);
      assert.equal(repeated69[0].durationSeconds,8);
      assert.deepEqual(runs69(fixed69.slice(0,3)),[]);
      assert.deepEqual(runs69(Array.from({length:8},(_,i)=>pass69(i,i*2))),[]);
      assert.deepEqual(runs69(fixed69.map((a,i)=>i%3===2?{...a,kind:"carry"}:a)),[]);
      assert.deepEqual(runs69(fixed69.map((a,i)=>i%3===2?{...a,before:{...a.before,seconds:i+.1}}:a)),[]);
      const quality69=dynamics69(match63);
      assert.ok(quality69);
      const firstQuality71=dynamics69(match63.first);
      assert.ok(firstQuality71);
      assert.equal(firstQuality71.coveredSeconds,2700);
      assert.equal(firstQuality71.actions,match63.first.result.actions.length);
      assert.equal(firstQuality71.shots,match63.first.shotCount);
      assert.equal(firstQuality71.bins.slice(3).reduce((n,b)=>n+b.coveredSeconds+b.actions+b.shots,0),0);
      assert.equal(dynamics69({...match63.first,coveredSeconds:2699}),null);
      assert.equal(quality69.coveredSeconds,5400);
      assert.equal(quality69.actions,match63.first.result.actions.length+match63.second.result.actions.length);
      assert.equal(quality69.bins.reduce((n,b)=>n+b.coveredSeconds,0),5400);
      assert.equal(quality69.bins.reduce((n,b)=>n+b.actions,0),quality69.actions);
      assert.equal(quality69.bins.reduce((n,b)=>n+b.shots,0),match63.shotCount);
      assert.ok(quality69.reciprocalSeconds<=quality69.coveredSeconds);
      console.log("V69 actual match dynamics:",JSON.stringify(quality69));
      // V70: replay the actual stagnant sequence, starting from its
      // observed 22-player positions. Keep V68's full-match gate intact.
      const {reciprocalPressureCue:cue70}=await import("../src/football-matchday-local-space.js");
      const loop70=quality69.longestReciprocalRun;
      assert.ok(loop70&&loop70.passes>=4);
      const actions70=match63.second.result.actions;
      const index70=actions70.findIndex(a=>a.before.seconds===loop70.startSeconds);
      assert.ok(index70>=0);
      const history70=actions70.slice(index70,index70+4);
      const next70=actions70[index70+4],state70=history70.at(-1).after;
      const trigger70=cue70(history70,state70);
      assert.ok(trigger70);assert.equal(trigger70.passes,4);
      assert.equal(cue70(history70.slice(1),state70),null);
      assert.equal(cue70(history70.map((a,i)=>i===3?{...a,ballPosition:{...a.ballPosition,x:a.ballPosition.x+2}}:a),state70),null);
      assert.equal(cue70(history70,{...state70,seconds:state70.seconds+.01}),null);
      const observed70=new Map(next70.movement.targets.map(p=>[p.id,p.from]));
      const base70={...fullCfg36,players:fullCfg36.players.map(p=>({...p,...observed70.get(p.id)}))};
      const config70={...base70,recyclePressurePolicy:"static_reciprocal_press_v1"};
      const adapt70={recyclePressure:trigger70};
      const old70=createReactiveLocalSpace(base70,fullXi36,state70.seconds,5400,state70.playerId,null,null,adapt70);
      const revised70=createReactiveLocalSpace(config70,fullXi36,state70.seconds,5400,state70.playerId,null,null,adapt70);
      assert.ok(old70&&revised70);
      assert.equal(old70.presser,null);
      assert.ok(revised70.recyclePressure&&revised70.presser);
      assert.equal(revised70.presser,revised70.recyclePressure.presserId);
      const p70=config70.players.find(p=>p.id===revised70.presser);
      assert.ok(p70&&!p70.isKeeper&&p70.side!==state70.control);
      assert.equal(p70.defendDuty,"screen");
      for(const p of config70.players)assert.deepEqual(revised70.pos(p.id,state70.seconds),{x:p.x,y:p.y});
      const press70=revised70.targets.find(p=>p.id===p70.id);
      assert.equal(press70.duty,"press");
      assert.ok(Math.hypot(revised70.pos(p70.id,state70.seconds+1).x-p70.x,revised70.pos(p70.id,state70.seconds+1).y-p70.y)>0);
      assert.equal(createReactiveLocalSpace(config70,fullXi36,state70.seconds,5400,state70.playerId).recyclePressure,undefined);
      console.log("V70 observed recycle press:",JSON.stringify({seconds:state70.seconds,presser:p70.id,from:press70.from,target:press70.target,players:trigger70.players}));
      // Opt-in complete run: report honest partial coverage if the changed
      // configuration reaches a new blocker. No change to the V68 fixture.
      const experiment70={...fullCfg36,recyclePressurePolicy:"static_reciprocal_press_v1"};
      const first70=auditFirstHalf(experiment70,fullXi36,fullInit36,direct37);
      const second70=first70?.firstHalfComplete?audit63(experiment70,fullXi36,fullInit36,first70.result,direct37):null;
      const covered70=second70?.coveredSeconds??first70?.coveredSeconds??0;
      assert.ok(Number.isFinite(covered70)&&covered70>=0&&covered70<=5400);
      const actual70=[...(first70?.result?.actions??[]),...(second70?.second?.result?.actions??[])].filter(a=>a.movement?.recyclePressure);
      console.log("V70 experimental match:",JSON.stringify({coveredSeconds:covered70,blocker:second70?second70.blocker:first70?.blocker??"first_half_not_audited",pressActions:actual70.length,quality:dynamics69(second70??first70)}));
      // V71: preserve coverage, and expose the exact terminal evidence for
      // partial matches rather than comparing a short run to 90 minutes.
      function report71(first,second){
        const audit=second??first,result=second?.second?.result??first?.result;
        const quality=dynamics69(audit);
        assert.ok(quality,"V71 requires an auditable prefix");
        assert.equal(quality.bins.reduce((n,b)=>n+b.coveredSeconds,0),audit.coveredSeconds);
        assert.equal(quality.bins.reduce((n,b)=>n+b.actions,0),quality.actions);
        assert.equal(quality.shots,audit.shotCount);
        const actions=[...(first?.result?.actions??[]),...(second?.second?.result?.actions??[])];
        return {quality,blocker:audit.blocker,complete:audit.fullMatchComplete,
          pressActions:actions.filter(a=>a.movement?.recyclePressure).length,
          terminal:result.terminal,positions:result.terminalPositions,
          tail:result.actions.slice(-3).map(a=>({kind:a.kind,before:a.before,after:a.after,result:a.result,geometry:a.geometry,
            pressureSeconds:a.pressureSeconds,ballPosition:a.ballPosition,boundary:a.boundary,candidates:a.candidates,
            contestId:a.contestId,contestPoke:a.contestPoke,contestResolution:a.contestResolution}))};
      }
      console.log("V71 main comparison:",JSON.stringify({baseline:report71(match63.first,match63),experiment:report71(first70,second70)}));
      // V72: distinguish a matched first-half shot stream from the
      // previous config-key experiment; preserve old runs and assertions.
      const {continuityKey:key72,continuousShotKey:shotKey72,continuousShotRoll:roll72}=await import("../src/football-matchday-local-continuity.js");
      const {choosePressureEscapeCarry:escape72,executeLocalCarry:execute72}=await import("../src/football-matchday-local-carry.js");
      const experiment72={...experiment70,escapeCarryPolicy:"lateral_retreat_v1"};
      const context72={...direct37,pairedRecyclePressureRolls:true};
      const baseKey72=key72(fullCfg36,fullXi36,fullInit36,2700,direct37);
      assert.equal(shotKey72(experiment72,fullXi36,fullInit36,2700,context72),baseKey72);
      assert.notEqual(key72(experiment72,fullXi36,fullInit36,2700,context72),baseKey72);
      assert.notEqual(key72(experiment72,fullXi36,fullInit36,2700,context72),key72(experiment72,fullXi36,fullInit36,2700,direct37));
      assert.equal(roll72(shotKey72(experiment72,fullXi36,fullInit36,2700,context72),1),roll72(baseKey72,1));
      const escapeState72={control:"for",playerId:"bh7",seconds:482.9447789348649};
      const observed72=first70?.result?.terminalPositions??[];
      if(first70?.result?.terminal?.playerId===escapeState72.playerId&&first70.coveredSeconds===escapeState72.seconds){
        const cfg72={...experiment72,players:experiment72.players.map(p=>({...p,...observed72.find(q=>q.id===p.id)}))};
        const local72=createReactiveLocalSpace(cfg72,fullXi36,escapeState72.seconds,2700,escapeState72.playerId);
        assert.ok(local72);
        const cue72=escape72(local72,cfg72,fullXi36,escapeState72,2700);
        assert.equal(escape72(local72,{...cfg72,escapeCarryPolicy:undefined},fullXi36,escapeState72,2700),null);
        if(cue72){
          assert.ok(cue72.progress<=1e-8&&cue72.arrivalSeconds>cue72.startSeconds);
          const move72=execute72(local72,cfg72,cue72);
          assert.ok(move72.terminal.seconds>=cue72.startSeconds&&move72.terminal.seconds<=cue72.arrivalSeconds);
          assert.equal(move72.terminal.control,move72.contact?"loose":"for");
        }
        console.log("V72 observed escape:",JSON.stringify(cue72));
      }
      // V73: a verified corner boundary, then a synthetic crowded
      // dead-ball setup (not claimed to be a replay of the V71 exit).
      const experiment73={...experiment72,cornerRestartPolicy:"bounded_corner_retreat_v1"};
      const cornerPositions73=Object.fromEntries(fullCfg36.players.map(p=>[p.id,{x:p.x,y:p.y}]));
      Object.assign(cornerPositions73,{bh5:{x:1,y:104},bh4:{x:5,y:100},d2:{x:2,y:104}});
      const race73={...corner32,space:{pos:id=>cornerPositions73[id]}};
      assert.equal(resolveGoalLineRestart(fullCfg36,fullXi36,race73,2700),null);
      const corner73=resolveGoalLineRestart(experiment73,fullXi36,race73,2700);
      assert.ok(corner73,"V73 crowded corner must find a lawful setup");
      assert.equal(corner73.kind,"corner_kick");
      assert.equal(corner73.terminal.control,"for");
      assert.equal(corner73.geometry.selection.basis,"nominal_legal_corner_options");
      assert.ok(corner73.geometry.selection.retreatedIds.includes("d2"));
      assert.equal(corner73.geometry.assignments.length,22);
      assert.ok(corner73.geometry.clearance.every(q=>q.margin>0));
      for(const p of corner73.geometry.assignments.filter(q=>q.side==="against")){
        assert.ok(Math.hypot(p.target.x,p.target.y-105)>=10.15-1e-8);
        assert.ok(Math.hypot(p.target.x-corner73.geometry.ball.x,p.target.y-corner73.geometry.ball.y)>=9.15-1e-8);
      }
      assert.ok(corner73.geometry.releaseSeconds>=Math.max(...corner73.geometry.assignments.map(p=>p.readySeconds))+2);
      assert.equal(resolveGoalLineRestart(experiment73,fullXi36,race73,race73.terminal.seconds+.1),null);
      assert.equal(resolveGoalLineRestart(experiment73,fullXi36,{...race73,boundary:null},2700),null);
      assert.equal(shotKey72(experiment73,fullXi36,fullInit36,2700,context72),baseKey72);
      console.log("V73 crowded corner:",JSON.stringify(corner73.geometry));
      function run72(context,configuration=experiment72){
        const first=auditFirstHalf(configuration,fullXi36,fullInit36,{...context,pairedRecyclePressureRolls:true});
        const second=first?.firstHalfComplete?audit63(configuration,fullXi36,fullInit36,first.result,{...context,pairedRecyclePressureRolls:true}):null;
        return report71(first,second);
      }
      console.log("V72 paired main:",JSON.stringify(run72(direct37)));
      const experiment74={...experiment73,contestEscapePolicy:"observed_secondary_press_v1"};
      assert.equal(shotKey72(experiment74,fullXi36,fullInit36,2700,context72),baseKey72);
      console.log("V74 paired main:",JSON.stringify(run72(direct37,experiment74)));
      const experiment75={...experiment74,contestEscapePolicy:"reachable_secondary_press_v1"};
      assert.equal(shotKey72(experiment75,fullXi36,fullInit36,2700,context72),baseKey72);
      console.log("V75 paired main:",JSON.stringify(run72(direct37,experiment75)));
      const experiment76={...experiment75,contestEscapePolicy:"stationary_contest_approach_v1"};
      assert.equal(shotKey72(experiment76,fullXi36,fullInit36,2700,context72),baseKey72);
      console.log("V76 paired main:",JSON.stringify(run72(direct37,experiment76)));
      const experiment77={...experiment76,contestEscapePolicy:"bounded_contest_chain_v1"};
      assert.equal(shotKey72(experiment77,fullXi36,fullInit36,2700,context72),baseKey72);
      function run77(context){
        const ctx={...context,pairedRecyclePressureRolls:true};
        const first=auditFirstHalf(experiment77,fullXi36,fullInit36,ctx);
        const second=first?.firstHalfComplete?audit63(experiment77,fullXi36,fullInit36,first.result,ctx):null;
        const actions=[...(first?.result?.actions??[]),...(second?.second?.result?.actions??[])];
        const chains=actions.filter(a=>a.contestPoke?.contestChain);
        for(const action of chains){
          const journal=action.contestPoke.contestChain,steps=journal.contacts;
          assert.ok(steps.length>=2&&steps.length<=journal.maxContacts);
          assert.ok(steps.at(-1).terminal.seconds-steps[0].prior.seconds<=journal.maxSeconds+1e-8);
          for(let i=0;i<steps.length;i++){
            const p=steps[i];
            assert.ok(p.poke.startSeconds>=p.prior.seconds&&p.poke.endSeconds>p.poke.startSeconds);
            assert.ok(p.terminal.seconds>=p.poke.endSeconds&&p.poke.clearance.every(q=>q.margin>0));
            if(i){assert.equal(p.prior.seconds,steps[i-1].terminal.seconds);
              assert.equal(steps[i-1].terminal.control,"loose");
              assert.deepEqual(p.prior.ballPosition,steps[i-1].ballPosition);}
          }
          assert.deepEqual(steps.at(-1).terminal,action.after);
        }
        return {...report71(first,second),chains:chains.length,contacts:chains.reduce((n,a)=>n+a.contestPoke.contestChain.contacts.length,0)};
      }
      console.log("V77 paired main:",JSON.stringify(run77(direct37)));
      const experiment78={...experiment77,passWindowPolicy:"bounded_support_run_v1"};
      assert.equal(shotKey72(experiment78,fullXi36,fullInit36,2700,context72),baseKey72);
      function run78(context){
        const ctx={...context,pairedRecyclePressureRolls:true};
        const first=auditFirstHalf(experiment78,fullXi36,fullInit36,ctx);
        const second=first?.firstHalfComplete?audit63(experiment78,fullXi36,fullInit36,first.result,ctx):null;
        const actions=[...(first?.result?.actions??[]),...(second?.second?.result?.actions??[])];
        const opened=actions.filter(a=>a.openedWindow);
        for(const a of opened){
          const w=a.openedWindow;
          assert.equal(a.kind,"pass");
          assert.equal(w.startSeconds,a.before.seconds);
          assert.equal(w.carrierId,a.before.playerId);
          assert.ok(w.delaySeconds>0&&w.delaySeconds<=3);
          assert.ok(w.scanSeconds>w.startSeconds&&a.geometry.releaseSeconds>w.scanSeconds);
          assert.ok(a.geometry.releaseSeconds<a.pressureSeconds);
          if(w.runner){assert.ok(w.runner.arrival<=3&&w.runner.d>=2);}
        }
        return {...report71(first,second),openedWindows:opened.length,alternateRuns:opened.filter(a=>a.openedWindow.runner).length,
          openedReceipts:opened.filter(a=>a.result==="received").length};
      }
      console.log("V78 paired main:",JSON.stringify(run78(direct37)));
      const experiment79={...experiment78,keeperOutletPolicy:"bounded_keeper_ground_outlet_v1"};
      assert.equal(shotKey72(experiment79,fullXi36,fullInit36,2700,context72),baseKey72);
      function run79(context){
        const ctx={...context,pairedRecyclePressureRolls:true};
        const first=auditFirstHalf(experiment79,fullXi36,fullInit36,ctx);
        const second=first?.firstHalfComplete?audit63(experiment79,fullXi36,fullInit36,first.result,ctx):null;
        const actions=[...(first?.result?.actions??[]),...(second?.second?.result?.actions??[])];
        const outlets=actions.filter(a=>a.geometry?.keeperOutlet);
        for(const a of outlets){
          assert.equal(a.kind,"carry");
          assert.ok(experiment79.players.some(p=>p.id===a.before.playerId&&p.isKeeper));
          assert.ok(a.geometry.progress>=2&&a.geometry.observedClearance>experiment79.contactRadius+.3);
          assert.ok(a.after.seconds>=a.before.seconds&&a.after.seconds<=a.geometry.arrivalSeconds);
          if(a.result==="carry_retained")assert.equal(a.after.playerId,a.before.playerId);
        }
        return {...report71(first,second),keeperOutlets:outlets.length,retained:outlets.filter(a=>a.result==="carry_retained").length};
      }
      console.log("V79 paired main:",JSON.stringify(run79(direct37)));
      const experiment80={...experiment79,contestEscapePolicy:"observed_dual_contest_v1"};
      assert.equal(shotKey72(experiment80,fullXi36,fullInit36,2700,context72),baseKey72);
      // Recorded V57 geometry, without the repeated-recovery cue.
      const firstDual80=poke54({...cfg57,contestEscapePolicy:"observed_dual_contest_v1"},fullXi36,race57,2700,false);
      assert.ok(firstDual80?.evidence.observedDualPressure);
      assert.equal(firstDual80.evidence.repeatEscape,undefined);
      assert.equal(firstDual80.terminal.control,"loose");
      assert.deepEqual(new Set(firstDual80.evidence.observedDualPressure.rivalIds),new Set(["bh5","bh8"]));
      assert.ok(firstDual80.evidence.clearance.every(q=>q.margin>0));
      assert.deepEqual(firstDual80.ballPosition,touch57.ballPosition);
      assert.equal(poke54({...cfg57,contestEscapePolicy:"observed_dual_contest_v1"},fullXi36,{...race57,space:{pos:id=>id==="bh5"?ball57:race57.space.pos(id)}},2700,false),null);
      function run80(context){
        const ctx={...context,pairedRecyclePressureRolls:true};
        const first=auditFirstHalf(experiment80,fullXi36,fullInit36,ctx);
        const second=first?.firstHalfComplete?audit63(experiment80,fullXi36,fullInit36,first.result,ctx):null;
        const actions=[...(first?.result?.actions??[]),...(second?.second?.result?.actions??[])];
        const proofs=actions.flatMap(a=>a.contestPoke?.contestChain?.contacts.map(q=>q.poke)??(a.contestPoke?[a.contestPoke]:[])).filter(p=>p.observedDualPressure);
        for(const p of proofs){
          assert.equal(p.repeatEscape,undefined);
          assert.equal(p.observedDualPressure.rivalIds.length,2);
          assert.ok(p.endSeconds>p.startSeconds);
          assert.ok(p.clearance.every(q=>q.margin>0));
          assert.ok(p.observedDualPressure.lead>experiment80.model.contestSeconds);
        }
        return {...report71(first,second),observedDualReleases:proofs.length};
      }
      console.log("V80 paired main:",JSON.stringify(run80(direct37)));
      const experiment81={...experiment80,keeperRecoveryPolicy:"bounded_goalward_recovery_v1"};
      assert.equal(shotKey72(experiment81,fullXi36,fullInit36,2700,context72),baseKey72);
      // Actual terminal geometry of V80 alternative B, 2277.670661 s.
      const snapshot81=[["bh5",24.34984723019638,20.14061144001741],["bh4",25.300419706361943,15.615151293517222],["bh0",29.835486404968428,31.77721028064397],["d1",26.69209507047933,25.884661551257324],["d2",17.73731737478842,68.98279622027738],["d3",41.90563129861262,70.52776699768415],["bh1",44.0923970719246,7.7659416039176055],["bh2",39.95642688107665,8.660601873011016],["bh3",36.44209665316448,9.632072385502262],["bh6",29.834232384880206,12.237404977677317],["bh7",24.39012317473332,20.213631317425953],["bh8",19.97057276535431,14.854958721440287],["bh9",25.52416473604463,22.09907028606584],["bh10",32.88032398660116,10.841992684449135],["d4",11.89981083586405,69.28956614580504],["d5",54.829471922619504,72.58803086401505],["d6",55.401079535193766,77.19725141904783],["d7",25.701382262053457,22.394619537268984],["d8",6.565241847194019,69.76484428282944],["d9",15.145566135184415,67.61193445065742],["d10",30.986204046091807,66.98797757080239],["d11",36.989389814764074,69.01174050170653]];
      const actors81=snapshot81.map(([id,x,y])=>({...fullCfg36.players.find(p=>p.id===id),at:{x,y}}));
      assert.equal(allocate39(experiment80,actors81,"d7",null),null);
      const shape81=allocate39(experiment81,actors81,"d7",null);
      assert.ok(shape81);
      const keeper81=shape81.targets.find(p=>p.id==="d1");
      assert.equal(keeper81.slot,"keeper_goalward_recovery");
      assert.deepEqual(keeper81.from,actors81.find(p=>p.id==="d1").at);
      assert.ok(keeper81.target.y>keeper81.from.y);
      assert.ok(Math.hypot(keeper81.target.x-keeper81.from.x,keeper81.target.y-keeper81.from.y)<=experiment81.organization.spacing*1.5+1e-8);
      assert.ok(shape81.targets.every((p,i,rows)=>rows.every((q,j)=>i===j||p.side!==q.side||
        Math.hypot(p.target.x-q.target.x,p.target.y-q.target.y)>=experiment81.organization.spacing-1e-8)));
      function run81(context){
        const ctx={...context,pairedRecyclePressureRolls:true};
        const first=auditFirstHalf(experiment81,fullXi36,fullInit36,ctx);
        const second=first?.firstHalfComplete?audit63(experiment81,fullXi36,fullInit36,first.result,ctx):null;
        const actions=[...(first?.result?.actions??[]),...(second?.second?.result?.actions??[])];
        const recoveries=actions.flatMap(a=>(a.movement?.targets??[]).filter(p=>p.slot==="keeper_goalward_recovery"));
        for(const p of recoveries){
          const goal=p.side==="for"?0:experiment81.length;
          assert.ok(Math.abs(p.target.y-goal)<Math.abs(p.from.y-goal));
          assert.ok(Math.hypot(p.target.x-p.from.x,p.target.y-p.from.y)<=experiment81.organization.spacing*1.5+1e-8);
        }
        return {...report71(first,second),keeperShapeRecoveries:recoveries.length};
      }
      console.log("V81 paired main:",JSON.stringify(run81(direct37)));
      const experiment82={...experiment81,contestSelectionPolicy:"bounded_first_release_choice_v1"};
      assert.equal(shotKey72(experiment82,fullXi36,fullInit36,2700,context72),baseKey72);
      function run82(context){
        const ctx={...context,pairedRecyclePressureRolls:true};
        const first=auditFirstHalf(experiment82,fullXi36,fullInit36,ctx);
        const second=first?.firstHalfComplete?audit63(experiment82,fullXi36,fullInit36,first.result,ctx):null;
        const actions=[...(first?.result?.actions??[]),...(second?.second?.result?.actions??[])];
        const choices=actions.flatMap(a=>a.contestPoke?.contestChain?.contacts.map(q=>q.poke)??(a.contestPoke?[a.contestPoke]:[]))
          .filter(p=>p.firstReleaseChoice);
        for(const p of choices){
          const q=p.firstReleaseChoice;
          assert.equal(p.repeatEscape,undefined);
          assert.ok(Math.abs(q.ordinaryLead)<=q.threshold+1e-8);
          assert.ok(q.lead>q.threshold&&q.qualified>0&&q.qualified<=q.candidateGridSize);
          assert.ok(Math.abs(q.opponentArrival-q.ownArrival-q.lead)<1e-8);
          assert.ok(p.clearance.every(r=>r.margin>0));
          assert.ok(p.endSeconds>p.startSeconds);
        }
        return {...report71(first,second),firstReleaseChoices:choices.length};
      }
      const evidence86=[];
      function record86(version,name,report){
        evidence86.push({version,name,report});
        console.log("V"+version+" paired "+(name==="main"?"main":"alternative")+":",JSON.stringify(name==="main"?report:{name,...report}));
      }
      record86(82,"main",run82(direct37));
      const experiment83={...experiment82,passWindowPolicy:"bounded_hold_outlet_v1"};
      assert.equal(shotKey72(experiment83,fullXi36,fullInit36,2700,context72),baseKey72);
      function run83(context){
        const ctx={...context,pairedRecyclePressureRolls:true};
        const first=auditFirstHalf(experiment83,fullXi36,fullInit36,ctx);
        const second=first?.firstHalfComplete?audit63(experiment83,fullXi36,fullInit36,first.result,ctx):null;
        const actions=[...(first?.result?.actions??[]),...(second?.second?.result?.actions??[])];
        const opened=actions.filter(a=>a.openedWindow);
        for(const a of opened){
          const w=a.openedWindow;
          assert.equal(w.startSeconds,a.before.seconds);
          assert.ok(w.delaySeconds>0&&w.delaySeconds<=5);
          assert.ok(a.geometry.releaseSeconds>w.scanSeconds&&a.geometry.releaseSeconds<a.pressureSeconds);
          if(w.runner){
            assert.ok(w.runner.arrival<=5&&w.runner.d<=12+1e-8);
            if(w.runner.duty==="hold"){
              const dir=a.before.control==="for"?1:-1;
              assert.ok(dir*(a.geometry.start.y-w.runner.target.y)>=1.5-1e-8);
            }
          }
        }
        return {...report71(first,second),openedWindows:opened.length,holdOutlets:opened.filter(a=>a.openedWindow.runner?.duty==="hold").length};
      }
      record86(83,"main",run83(direct37));
      const experiment84={...experiment83,touchlineContestPolicy:"bounded_touchline_release_v1"};
      assert.equal(shotKey72(experiment84,fullXi36,fullInit36,2700,context72),baseKey72);
      // Reproduce the partial crossing geometry at the V82 B stop.
      // Other players retain the nominal kickoff fixture and capacities.
      const ball84={x:67.65211637094626,y:26.06294199968128};
      const cfg84={...experiment84,players:experiment84.players.map(p=>p.id==="bh8"?{...p,...ball84}:
        p.id==="d6"?{...p,x:ball84.x-.08,y:ball84.y-.39}:p)};
      const race84={result:"contested_recovery",contestId:"d6",terminal:{control:"loose",playerId:null,seconds:2973.857691194415},
        ballPosition:ball84,space:{pos:id=>cfg84.players.find(p=>p.id===id)}};
      assert.equal(poke54({...cfg84,touchlineContestPolicy:undefined},fullXi36,race84,5400,false),null);
      const touch84=poke54(cfg84,fullXi36,race84,5400,false);
      assert.ok(touch84?.evidence.touchlineRelease);
      assert.equal(touch84.terminal.control,"loose");
      assert.equal(touch84.boundary.lastTouch.id,"bh8");
      assert.equal(touch84.boundary.crossing.x,cfg84.width);
      assert.ok(touch84.boundary.outside.x>cfg84.width+.11);
      assert.ok(touch84.evidence.clearance.every(q=>q.margin>0));
      assert.equal(poke54(cfg84,fullXi36,{...race84,space:{pos:id=>id==="d6"?ball84:race84.space.pos(id)}},5400,false),null);
      function run84(context){
        const ctx={...context,pairedRecyclePressureRolls:true};
        const first=auditFirstHalf(experiment84,fullXi36,fullInit36,ctx);
        const second=first?.firstHalfComplete?audit63(experiment84,fullXi36,fullInit36,first.result,ctx):null;
        const actions=[...(first?.result?.actions??[]),...(second?.second?.result?.actions??[])];
        const releases=actions.flatMap(a=>a.contestPoke?.contestChain?.contacts.map(q=>q.poke)??(a.contestPoke?[a.contestPoke]:[]))
          .filter(p=>p.touchlineRelease);
        for(const p of releases){
          assert.equal(p.boundary.basis,"whole_ball_touchline_clear_poke");
          assert.equal(p.boundary.lastTouch.id,p.actorId);
          assert.ok(p.touchlineRelease.distanceToLine<=1);
          assert.ok(Math.abs(p.boundary.outside.x-p.boundary.crossing.x)>.11);
          assert.ok(p.clearance.every(q=>q.margin>0));
        }
        return {...report71(first,second),touchlineReleases:releases.length};
      }
      record86(84,"main",run84(direct37));
      const experiment85={...experiment84,touchlineContestPolicy:"bounded_touchline_continuation_v1"};
      assert.equal(shotKey72(experiment85,fullXi36,fullInit36,2700,context72),baseKey72);
      // Synthetic, mirrored narrow-strip geometry: no complete crossing
      // is possible, but a shorter release can remain fully in play.
      const cap85=speedCap=>({basis:"nominal_task_capacity",evidence:"supported",speedCap,acceleration:3,reactionSeconds:.1,readiness:1});
      for(const mirror of [false,true]){
        const x=67.71,y=30,flip=v=>mirror?68-v:v;
        const mk=(id,side,px,py,speed)=>({id,side,x:flip(px),y:py,capacity:cap85(speed)});
        const ball={x:flip(x),y};
        const players=[mk("a","for",x,y,5.5),mk("b","against",x-.4*.12,y-.4*Math.sqrt(1-.12*.12),5.95),
          mk("c","for",40,50,5),mk("d","against",30,60,5)];
        const xi=[{playerId:"a",matchFitKnown:true,matchScore:80},{playerId:"c",matchFitKnown:true,matchScore:80}];
        const cfg={...experiment85,width:68,length:105,players,receiveRadius:.65,
          model:{...experiment85.model,tackleRadius:.45,contestSeconds:.08}};
        const race={result:"contested_recovery",contestId:"b",terminal:{control:"loose",playerId:null,seconds:12},
          ballPosition:ball,space:{pos:id=>players.find(p=>p.id===id)}};
        assert.equal(poke54({...cfg,touchlineContestPolicy:"bounded_touchline_release_v1"},xi,race,5400,false),null);
        const touch=poke54(cfg,xi,race,5400,false);
        assert.ok(touch?.evidence.touchlineContinuation);
        assert.equal(touch.terminal.control,"loose");
        assert.equal(touch.terminal.playerId,null);
        assert.equal(touch.boundary,undefined);
        assert.ok(touch.ballPosition.x>.11&&touch.ballPosition.x<67.89);
        assert.ok(touch.evidence.clearance.every(q=>q.margin>0));
        assert.ok(touch.evidence.touchlineContinuation.lead>cfg.model.contestSeconds);
        assert.equal(poke54({...cfg,model:{...cfg.model,contestSeconds:.4}},xi,race,5400,false),null);
        assert.equal(poke54(cfg,xi,{...race,space:{pos:id=>id==="b"?ball:race.space.pos(id)}},5400,false),null);
      }
      function run85(context){
        const ctx={...context,pairedRecyclePressureRolls:true};
        const first=auditFirstHalf(experiment85,fullXi36,fullInit36,ctx);
        const second=first?.firstHalfComplete?audit63(experiment85,fullXi36,fullInit36,first.result,ctx):null;
        const actions=[...(first?.result?.actions??[]),...(second?.second?.result?.actions??[])];
        const releases=actions.flatMap(a=>a.contestPoke?.contestChain?.contacts.map(q=>q.poke)??(a.contestPoke?[a.contestPoke]:[]))
          .filter(p=>p.touchlineContinuation);
        for(const p of releases){
          assert.equal(p.boundary,undefined);
          assert.ok(p.clearance.every(q=>q.margin>0));
          assert.ok(p.touchlineContinuation.lead>p.touchlineContinuation.threshold);
          assert.ok(p.target.x>.11&&p.target.x<experiment85.width-.11);
        }
        return {...report71(first,second),touchlineContinuations:releases.length};
      }
      record86(85,"main",run85(direct37));
      const experiment87={...experiment85,passWindowPolicy:"bounded_full_shape_outlet_v1"};
      assert.equal(shotKey72(experiment87,fullXi36,fullInit36,2700,context72),baseKey72);
      const {witnessFullShapeOnside:witness87}=await import("../src/football-matchday-local-offside.js");
      // Full 22-player nominal geometry, mirrored in the other direction.
      for(const side of ["for","against"]){
        const other=side==="for"?"against":"for",flip=y=>side==="for"?y:105-y;
        const at=(x,y)=>({x,y:flip(y)}),cap=cap85(5);
        const players=[{id:"c",side,...at(10,65),capacity:cap},{id:"r",side,...at(10,80),capacity:cap},
          ...Array.from({length:9},(_,i)=>({id:"t"+i,side,...at(45+i,66),capacity:cap})),
          ...Array.from({length:11},(_,i)=>({id:"o"+i,side:other,...at(50+i*.5,i===0?96:i===1?92:68+i*.1),capacity:cap}))];
        const cfg={...experiment87,width:68,length:105,players};
        const snapshot={pos:id=>players.find(p=>p.id===id)};
        const state={control:side,playerId:"c",seconds:12},ball=at(10,65);
        const witness=witness87(snapshot,cfg,state,"r",12.5,ball);
        assert.ok(witness&&witness.opponentCount===11&&witness.margin>0);
        assert.equal(witness.receiverId,"r");
        assert.equal(witness87(snapshot,{...cfg,players:players.slice(0,-1)},state,"r",12.5,ball),null);
        assert.equal(witness87(snapshot,cfg,state,"r",12.6,ball),null);
        assert.equal(witness87(snapshot,cfg,state,"o0",12.5,ball),null);
        assert.equal(witness87({pos:id=>id==="r"?at(10,95):snapshot.pos(id)},cfg,state,"r",12.5,ball),null);
        assert.equal(witness87({pos:id=>id==="r"?at(10,91):snapshot.pos(id)},cfg,state,"r",12.5,ball),null);
        assert.equal(witness87({pos:(id,t)=>id==="o1"&&t>12?at(50,70):snapshot.pos(id)},cfg,state,"r",12.5,ball),null);
        assert.equal(witness87({pos:id=>id==="o1"?null:snapshot.pos(id)},cfg,state,"r",12.5,ball),null);
      }
      // A known forward receiver behind the full observed defender line,
      // but ahead of the ball: old conservative pilot cannot select it.
      const lane87Players=[{id:"a",side:"for",x:10,y:65,capacity:cap85(5)},{id:"b",side:"for",x:10,y:80,capacity:cap85(5)},
        ...Array.from({length:9},(_,i)=>({id:"t"+i,side:"for",x:40+i,y:66,capacity:cap85(5)})),
        ...Array.from({length:11},(_,i)=>({id:"o"+i,side:"against",x:50+i*.5,y:i===0?96:i===1?92:68+i*.1,capacity:cap85(5)}))];
      const lane87Xi=lane87Players.filter(p=>p.side==="for").map(p=>({playerId:p.id,matchFitKnown:p.id==="a"||p.id==="b",matchScore:70}));
      const lane87Cfg={...experiment87,players:lane87Players};
      const lane87Space=space56({...lane87Cfg,basis:"authored_local_trajectories",players:lane87Players.map(p=>({...p,path:[{x:p.x,y:p.y,seconds:12},{x:p.x,y:p.y,seconds:20}]}))},lane87Xi,12,20);
      assert.ok(lane87Space);
      lane87Space.model=lane87Cfg.model;
      const lane87State={control:"for",playerId:"a",seconds:12};
      assert.equal(window56(lane87Space,lane87Cfg,lane87Xi,lane87State,20),null);
      const opened87=window56(lane87Space,lane87Cfg,lane87Xi,lane87State,20,false,null,true);
      assert.ok(opened87?.forward?.onsideWitness);
      assert.equal(opened87.forward.receiverId,"b");
      const physical87=lane87Space.evaluatePass("a","b",opened87.forward.target,opened87.forward.releaseSeconds,opened87.forward.releaseSeconds+opened87.forward.flightSeconds);
      assert.ok(physical87?.receiverReady&&physical87.firstContact===null);
      function run87(context){
        const ctx={...context,pairedRecyclePressureRolls:true};
        const first=auditFirstHalf(experiment87,fullXi36,fullInit36,ctx);
        const second=first?.firstHalfComplete?audit63(experiment87,fullXi36,fullInit36,first.result,ctx):null;
        const actions=[...(first?.result?.actions??[]),...(second?.second?.result?.actions??[])];
        const windows=actions.filter(a=>a.onsideWitness);
        for(const a of windows){
          const w=a.onsideWitness;
          assert.ok(a.openedWindow&&w.opponentCount===11&&w.margin>=-1e-8);
          assert.equal(w.scanSeconds,a.openedWindow.scanSeconds);
          assert.equal(w.releaseSeconds,a.geometry.releaseSeconds);
          assert.ok(w.releaseSeconds<a.pressureSeconds);
          assert.ok(w.direction*w.receiverAtRelease.y<=w.actualLine+1e-8);
        }
        return {...report71(first,second),fullShapeWindows:windows.length};
      }
      record86(87,"main",run87(direct37));
      const experiment88={...experiment87,passWindowPolicy:"bounded_replan_outlet_v1"};
      assert.equal(shotKey72(experiment88,fullXi36,fullInit36,2700,context72),baseKey72);
      function run88(context,name){
        const ctx={...context,pairedRecyclePressureRolls:true};
        const first=auditFirstHalf(experiment88,fullXi36,fullInit36,ctx);
        const second=first?.firstHalfComplete?audit63(experiment88,fullXi36,fullInit36,first.result,ctx):null;
        const actions=[...(first?.result?.actions??[]),...(second?.second?.result?.actions??[])];
        const windows=actions.filter(a=>a.onsideWitness),replans=actions.filter(a=>a.geometry?.basis==="simulated_verified_support_replan");
        for(const a of replans){
          const g=a.geometry,r=g.runner;
          assert.equal(a.kind,"carry");assert.equal(a.result,"carry_retained");
          assert.equal(a.before.playerId,a.after.playerId);assert.equal(a.before.control,a.after.control);
          assert.ok(a.after.seconds-a.before.seconds>=1&&a.after.seconds-a.before.seconds<=5+1e-8);
          assert.equal(g.firstContact,null);assert.deepEqual(g.origin,g.actualPoint);
          assert.ok(g.observedClearance>experiment88.contactRadius);
          assert.ok(r.moved>=2&&r.moved<=r.d+1e-8);
          assert.ok(Math.abs(r.moved-Math.hypot(r.actualPoint.x-r.from.x,r.actualPoint.y-r.from.y))<1e-8);
        }
        const result={...report71(first,second),fullShapeWindows:windows.length,supportReplans:replans.length};
        if(name==="v69-variation-b"){
          assert.ok((result.quality.longestReciprocalRun?.durationSeconds??0)<40,"Avoid prolonged two-player loops");
          assert.ok(result.quality.reciprocalSeconds<320,"Avoid splitting a loop into many shorter runs");
        }
        if(name==="v69-variation-b"){
          assert.ok(result.quality.longestReciprocalRun.durationSeconds<25);
          assert.ok(result.quality.reciprocalSeconds<150);
          const last=actions.at(-1),g=last.geometry;
          assert.equal(g.basis,"simulated_verified_scan_and_protection");
          assert.equal(last.after.seconds,5400);
          assert.equal(last.before.playerId,last.after.playerId);
          assert.equal(last.before.control,last.after.control);
          assert.equal(g.firstContact,null);
          assert.deepEqual(g.origin,g.actualPoint);
          assert.equal(g.scanSeconds,last.before.seconds+.5);
          assert.ok(last.after.seconds-g.scanSeconds>0&&last.after.seconds-g.scanSeconds<=1);
          assert.ok(g.runner.moved>0&&g.runner.moved<=g.runner.d+1e-8);
          assert.ok(Math.abs(g.runner.moved-Math.hypot(g.runner.actualPoint.x-g.runner.from.x,g.runner.actualPoint.y-g.runner.from.y))<1e-8);
        }
        const baseline=evidence86.find(r=>r.version===87&&r.name===name).report;
        assert.ok(result.quality.coveredSeconds>=baseline.quality.coveredSeconds-1e-8,"V88 must preserve V87 coverage");
        console.log("Replan shots by half",name,first.result.shots.length,second?.second?.result.shots.length);
        if(name==="main"){
          assert.equal(result.complete,true);
          assert.equal(result.quality.coveredSeconds,5400);
          assert.ok(replans.length>0);
          const index=actions.findIndex(a=>a.contestPoke?.goalLineRelease);
          assert.ok(index>=0);
          const poke=actions[index].contestPoke,b=poke.boundary;
          assert.equal(b.basis,"whole_ball_goal_line_clear_poke");
          assert.ok(poke.endSeconds-poke.startSeconds>.25&&poke.endSeconds-poke.startSeconds<=.35);
          assert.ok(poke.clearance.every(q=>Number.isFinite(q.margin)&&q.margin>0));
          assert.ok(Math.abs(b.outside.y-b.crossing.y)>b.ballRadius);
          assert.ok(Math.abs(b.crossing.x-experiment88.width/2)>3.9);
          assert.notEqual(b.lastTouch.side,b.defendingSide);
          assert.equal(actions[index+1].kind,"goal_kick");
        }
        else {assert.equal(result.complete,true);assert.equal(result.quality.coveredSeconds,5400);}
        return result;
      }
      record86(88,"main",run88(direct37,"main"));
      const experiment92={...experiment88,shotSelectionPolicy:"prefer_clear_advance_v1"};
      assert.equal(shotKey72(experiment92,fullXi36,fullInit36,2700,context72),baseKey72);
      function run92(context,name){
        const ctx={...context,pairedRecyclePressureRolls:true};
        const first=auditFirstHalf(experiment92,fullXi36,fullInit36,ctx);
        assert.equal(first.firstHalfComplete,true);
        const second=audit63(experiment92,fullXi36,fullInit36,first.result,ctx);
        const result=report71(first,second);
        assert.equal(result.complete,true);
        assert.equal(result.quality.coveredSeconds,5400);
        const actions=[...first.result.actions,...second.second.result.actions];
        const advances=actions.filter(a=>a.geometry?.deferredShotQuality!==undefined);
        for(const a of advances){
          assert.equal(a.kind,"carry");
          assert.ok(a.geometry.deferredShotQuality>=0&&a.geometry.deferredShotQuality<.20);
          assert.ok(a.geometry.progress>=2&&a.geometry.observedClearance>experiment92.contactRadius+.3);
        }
        const before=evidence86.find(r=>r.version===88&&r.name===name).report.quality;
        if(name==="v69-variation-b"){
          assert.ok(advances.length>0);
          assert.ok(result.quality.shots<before.shots);
          assert.ok(second.second.result.shots.length<30);
          assert.ok(result.quality.reciprocalSeconds<=before.reciprocalSeconds);
        }
        console.log("V92",name,{advances:advances.length,baseline:before.shots,
          first:first.result.shots.length,second:second.second.result.shots.length});
      }
      run92(direct37,"main");


      // Two changed deterministic match contexts; keep partial outcomes visible.
      for(const name of ["v69-variation-a","v69-variation-b"]){
        const alternative={...direct37,eventId:name,continuitySeed:name};
        const first69=auditFirstHalf(fullCfg36,fullXi36,fullInit36,alternative);
        const second69=first69?.firstHalfComplete?audit63(fullCfg36,fullXi36,fullInit36,first69.result,alternative):null;
        const covered69=second69?.coveredSeconds??first69?.coveredSeconds??0;
        assert.ok(Number.isFinite(covered69)&&covered69>=0&&covered69<=5400);
        if(second69)assert.equal(second69.fullMatchComplete,covered69===5400);
        console.log("V69 variation:",JSON.stringify({name,coveredSeconds:covered69,
          blocker:second69?second69.blocker:first69?.blocker??"first_half_not_audited",
          secondHalfAudited:!!second69,quality:dynamics69(second69??first69)}));
        const first71=auditFirstHalf(experiment70,fullXi36,fullInit36,alternative);
        const second71=first71?.firstHalfComplete?audit63(experiment70,fullXi36,fullInit36,first71.result,alternative):null;
        console.log("V71 alternative comparison:",JSON.stringify({name,baseline:report71(first69,second69),experiment:report71(first71,second71)}));
        console.log("V72 paired alternative:",JSON.stringify({name,...run72(alternative)}));
        if(name==="v69-variation-b"){
          console.log("V73 corner experiment:",JSON.stringify({name,...run72(alternative,experiment73)}));
          const last=first69.result.actions.at(-1);
          assert.equal(last.result,"contested_recovery");
          const {applyFatigue:apply74}=await import("../src/football-matchday-local-fatigue.js");
          const config74=apply74(experiment74,first69.result.fatigue);
          const snapshot74=first69.result.terminalPositions;
          const race74={result:last.result,contestId:last.contestId,terminal:last.after,ballPosition:last.ballPosition,
            space:{pos:id=>snapshot74.find(p=>p.id===id)??null}};
          const {resolveContestPoke:poke74}=await import("../src/football-matchday-local-contest.js");
          const old74=poke74({...config74,contestEscapePolicy:undefined},fullXi36,race74,2700);
          const released74=poke74(config74,fullXi36,race74,2700);
          if(old74)assert.deepEqual(released74?.evidence,old74.evidence);
          if(released74&&!old74){
            assert.equal(released74.terminal.control,"loose");
            assert.equal(released74.terminal.playerId,null);
            assert.ok(released74.evidence.firstContestEscape);
            assert.ok(released74.evidence.clearance.every(q=>q.margin>0));
            assert.ok(released74.evidence.firstContestEscape.lead>config74.model.contestSeconds);
          }
          assert.equal(poke74(config74,fullXi36,race74,race74.terminal.seconds),null);
          console.log("V74 observed first contest:",JSON.stringify({seconds:race74.terminal.seconds,
            ball:race74.ballPosition,oldRelease:old74?.evidence??null,release:released74?.evidence??null}));
          // Replay the actual V74 B terminal, including the fatigue state.
          const stopped74=auditFirstHalf(experiment74,fullXi36,fullInit36,{...alternative,pairedRecyclePressureRolls:true});
          const stop=stopped74.result.actions.at(-1);
          assert.equal(stop.result,"contested_recovery");
          const at74=apply74(experiment74,stopped74.result.fatigue);
          const positions74=stopped74.result.terminalPositions;
          const actual75={result:stop.result,contestId:stop.contestId,terminal:stop.after,ballPosition:stop.ballPosition,
            space:{pos:id=>positions74.find(p=>p.id===id)??null}};
          const before75=poke74(at74,fullXi36,actual75,2700);
          const after75=poke74({...at74,contestEscapePolicy:experiment75.contestEscapePolicy},fullXi36,actual75,2700);
          if(before75)assert.deepEqual(after75?.terminal,before75.terminal);
          if(after75&&!before75){
            assert.equal(after75.terminal.control,"loose");
            assert.equal(after75.terminal.playerId,null);
            assert.ok(after75.evidence.clearance.every(q=>q.margin>0));
            const proof=after75.evidence.firstContestEscape;
            assert.ok(proof?.reachAware&&proof.lead>at74.model.contestSeconds);
            assert.ok(proof.secondaryReach.some(q=>q.distance>q.receptionRadius&&q.distance<=q.receptionRadius+q.maximumTravel));
          }
          assert.equal(poke74({...at74,contestEscapePolicy:experiment75.contestEscapePolicy},fullXi36,actual75,actual75.terminal.seconds),null);
          console.log("V75 observed V74 stop:",JSON.stringify({seconds:actual75.terminal.seconds,
            before:before75?.evidence??null,after:after75?.evidence??null}));
          const stopped75=auditFirstHalf(experiment75,fullXi36,fullInit36,{...alternative,pairedRecyclePressureRolls:true});
          const stop75=stopped75.result.actions.at(-1);
          assert.equal(stop75.result,"contested_recovery");
          const previous75=stopped75.result.actions.at(-2);
          assert.equal(previous75.result,"deflected_or_contested");
          const cfg76=apply74(experiment76,stopped75.result.fatigue);
          const actual76={result:stop75.result,contestId:stop75.contestId,terminal:stop75.after,ballPosition:stop75.ballPosition,
            space:{pos:id=>stopped75.result.terminalPositions.find(p=>p.id===id)??null}};
          const old76=poke74(cfg76,fullXi36,actual76,2700,false,null,false);
          const new76=poke74(cfg76,fullXi36,actual76,2700,false,null,true);
          assert.equal(old76,null);
          if(new76){
            const proof=new76.evidence.contestApproach;
            assert.ok(proof&&proof.endSeconds>proof.startSeconds&&proof.endSeconds<=new76.evidence.startSeconds);
            assert.equal(new76.terminal.control,"loose");
            assert.equal(new76.terminal.playerId,null);
            assert.ok(new76.evidence.clearance.every(q=>q.margin>0));
            assert.equal(proof.positions.length,22);
            for(const q of proof.arrivals){
              const at=proof.positions.find(p=>p.id===q.id);
              assert.ok(Math.hypot(at.x-q.from.x,at.y-q.from.y)<=q.travelBudget+1e-8);
            }
          }
          assert.equal(poke74(cfg76,fullXi36,actual76,actual76.terminal.seconds,false,null,true),null);
          console.log("V76 actual V75 stop:",JSON.stringify({seconds:actual76.terminal.seconds,approach:new76?.evidence??null}));
        }
        console.log("V74 paired alternative:",JSON.stringify({name,...run72(alternative,experiment74)}));
        console.log("V75 paired alternative:",JSON.stringify({name,...run72(alternative,experiment75)}));
        console.log("V76 paired alternative:",JSON.stringify({name,...run72(alternative,experiment76)}));
        console.log("V77 paired alternative:",JSON.stringify({name,...run77(alternative)}));
        console.log("V78 paired alternative:",JSON.stringify({name,...run78(alternative)}));
        console.log("V79 paired alternative:",JSON.stringify({name,...run79(alternative)}));
        console.log("V80 paired alternative:",JSON.stringify({name,...run80(alternative)}));
        console.log("V81 paired alternative:",JSON.stringify({name,...run81(alternative)}));
        record86(82,name,run82(alternative));
        record86(83,name,run83(alternative));
        record86(84,name,run84(alternative));
        record86(85,name,run85(alternative));
        record86(87,name,run87(alternative));
        record86(88,name,run88(alternative,name));
        run92(alternative,name);
      }
      publishPairedEvidence(evidence86);

      // V93: additional fixed contexts, including incomplete prefixes.
      // Coverage floors protect observed play without claiming completion.
      const floors93=[5400,5400,5400,5400,5400,5400];
      const rows93=floors93.map((floor,i)=>{
        const name="v93-paired-"+(i+1);
        const ctx={...direct37,eventId:name,continuitySeed:name,pairedRecyclePressureRolls:true};
        const first=auditFirstHalf(experiment92,fullXi36,fullInit36,ctx);
        const second=first.firstHalfComplete?audit63(experiment92,fullXi36,fullInit36,first.result,ctx):null;
        const audit=second??first,quality=dynamics69(audit);
        assert.ok(quality.coveredSeconds>=floor&&quality.coveredSeconds<=5400,name);
        assert.equal(quality.shots,audit.shotCount);
        assert.equal(audit.fullMatchComplete,quality.coveredSeconds===5400);
        if(!audit.fullMatchComplete)assert.ok(audit.blocker);
        if(i===3){
          const actions=second.second.result.actions;
          const poke=actions.find(a=>a.contestPoke?.lineClearance)?.contestPoke;
          assert.ok(poke&&!poke.boundary&&poke.origin.y>experiment92.length-.11);
          const proof=poke.lineClearance;
          assert.ok(proof.projection>0&&proof.reaction>0&&proof.reaction<poke.endSeconds-poke.startSeconds);
          assert.ok(proof.rate>proof.rivalSpeedCap&&proof.rivalDistance>=experiment92.model.tackleRadius-1e-8);
          assert.ok(poke.target.y<experiment92.length-.11&&poke.target.y>0);
          assert.ok(poke.clearance.length===20&&poke.clearance.every(q=>q.margin>0&&Number.isFinite(q.margin)));
          const setup=actions.at(-1);
          assert.equal(setup.kind,"goal_kick_setup");
          assert.equal(actions.at(-2).result,"missed");
          assert.equal(setup.after.seconds,5400);
          assert.equal(setup.after.control,"unknown");
          assert.ok(setup.geometry.plannedReleaseSeconds>5400);
          assert.equal(setup.geometry.positions.length,22);
          assert.equal(setup.geometry.randomDraws,0);
        }
        if(i===0||i===5){
          const poke=second.second.result.actions.find(a=>a.contestPoke?.contestApproach?.brakingRivalId)?.contestPoke;
          assert.ok(poke);
          const approach=poke.contestApproach,[actor,rival]=approach.arrivals;
          assert.equal(actor.id,poke.actorId);
          assert.equal(rival.id,approach.brakingRivalId);
          assert.equal(rival.id,poke.rivalId);
          assert.notEqual(actor.side,rival.side);
          assert.ok(rival.time-actor.time>1e-8);
          assert.equal(approach.standOff,experiment92.model.tackleRadius);
          const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
          assert.ok(distance(rival.from,approach.ball)-rival.travelBudget<=.05);
          for(const q of approach.arrivals){
            const at=approach.positions.find(p=>p.id===q.id);
            assert.ok(distance(q.from,at)<=q.travelBudget+1e-8);
            if(q===actor)assert.ok(distance(at,approach.ball)<1e-8);
            if(q===rival)assert.ok(Math.abs(distance(at,approach.ball)-approach.standOff)<1e-8);
          }
          assert.equal(approach.randomDraws,0);
          assert.ok(poke.clearance.length===20&&poke.clearance.every(q=>Number.isFinite(q.margin)&&q.margin>0));
        }
        if(i===2){
          const shield=first.result.actions.at(-1);
          assert.equal(shield.kind,"defensive_duel");
          assert.equal(shield.result,"shielded_retained");
          assert.equal(shield.geometry.ballContact,null);
          assert.equal(shield.after.seconds,2700);
          assert.ok(shield.before.seconds>2699.5);
          const actions=second.second.result.actions;
          const k=actions.findIndex(a=>a.contestPoke?.cornerExit);
          assert.ok(k>=0);
          const poke=actions[k].contestPoke,b=poke.boundary,w=b.adjacentLineWitness;
          assert.equal(b.basis,"whole_ball_goal_line_clear_poke");
          assert.equal(w.axis,"x");
          assert.ok(w.minimum>=0&&w.maximum<=w.limit);
          assert.ok(b.outside.y < -b.ballRadius);
          assert.ok(poke.clearance.every(q=>Number.isFinite(q.margin)&&q.margin>0));
          assert.notEqual(b.lastTouch.side,b.defendingSide);
          assert.equal(actions[k+1].kind,"goal_kick");
        }
        if(i===1){
          const actions=[...first.result.actions,...second.second.result.actions];
          const chain=actions.find(a=>a.contestPoke?.contestChain?.contacts.some(q=>q.poke.repeatedContestPush))
            ?.contestPoke.contestChain;
          assert.ok(chain&&chain.contacts.length<=4);
          const steps=chain.contacts,k=steps.findIndex(q=>q.poke.repeatedContestPush);
          assert.ok(k>=2);
          const p=steps[k].poke;
          for(const q of steps.slice(0,k)){
            assert.equal(q.poke.actorId,p.actorId);
            assert.equal(q.poke.rivalId,p.rivalId);
            assert.equal(q.terminal.control,"loose");
          }
          assert.ok(p.clearance.length===20&&p.clearance.every(q=>Number.isFinite(q.margin)&&q.margin>0));
          assert.ok(Math.abs(Math.hypot(p.target.x-p.origin.x,p.target.y-p.origin.y)-6)<1e-8);
          assert.equal(p.endSeconds-p.startSeconds,1);
          assert.ok(steps.at(-1).terminal.seconds-steps[0].prior.seconds<=8);
          assert.equal(steps[k].terminal.control,"against");
        }
        if(i===0){
          const receipt=first.result.actions.at(-2),hold=first.result.actions.at(-1);
          assert.equal(receipt.kind,"pass");
          assert.equal(receipt.result,"received");
          assert.equal(hold.geometry.basis,"simulated_verified_scan_and_protection");
          assert.equal(receipt.after.playerId,hold.after.playerId);
          assert.deepEqual(receipt.ballPosition,hold.geometry.origin);
          assert.deepEqual(hold.geometry.actualPoint,hold.geometry.origin);
          assert.equal(hold.geometry.firstContact,null);
          assert.ok(hold.geometry.runner.moved>0);
          assert.equal(hold.after.seconds,2700);
        }
        return [name,quality.coveredSeconds.toFixed(6),quality.shots,audit.blocker??"complete"].join(" | ");
      });
      console.log("V93 additional contexts",rows93);
      // A faster challenger can reach the center from outside reception range.
      {
        const {resolveContestPoke:poke98}=await import("../src/football-matchday-local-contest.js");
        const c={...experiment92,players:experiment92.players.map(p=>p.id==="bh5"?
          {...p,capacity:{...p.capacity,readiness:.79}}:p)};
        const ball={x:34,y:52};
        const positions=c.players.map((p,i)=>({id:p.id,...(p.id==="bh5"?{x:33.25,y:52}:
          p.id==="d6"?{x:34.94,y:52}:{x:5+i%5*3,y:10+Math.floor(i/5)*3})}));
        const race={result:"contested_recovery",contestId:"bh5",terminal:{control:"loose",playerId:null,seconds:100},
          ballPosition:ball,space:{pos:id=>positions.find(p=>p.id===id)}};
        const released=poke98(c,fullXi36,race,102,false,null,true);
        assert.ok(released);
        assert.equal(released.terminal.control,"loose");
        assert.equal(released.terminal.playerId,null);
        const proof=released.evidence.contestApproach,[first,second]=proof.arrivals;
        assert.equal(proof.actorId,"d6");
        assert.equal(proof.brakingRivalId,"bh5");
        assert.ok(first.time<second.time&&first.travelBudget>c.receiveRadius);
        assert.ok(Math.abs(Math.hypot(second.from.x-ball.x,second.from.y-ball.y)-c.receiveRadius)<1e-8);
        assert.ok(released.evidence.clearance.every(q=>q.margin>0));
        assert.equal(poke98({...c,shotSelectionPolicy:undefined},fullXi36,race,102,false,null,true),null);
        assert.equal(poke98(c,fullXi36,race,100.5,false,null,true),null);
      }
      // V110: one challenger just outside tackle reach must not prevent
      // a physically witnessed whole-ball clearance. This reproduces the
      // three-player local geometry of a stopped active-press experiment;
      // the other actors occupy synthetic distant positions.
      {
        const {resolveContestPoke:poke110}=await import("../src/football-matchday-local-contest.js");
        const ball={x:11.596441619262698,y:1.4284834464095502};
        const positions=experiment92.players.map((p,i)=>({id:p.id,...(p.id==="d4"?ball:
          p.id==="bh2"?{x:11.712739986560928,y:1.863218343729995}:
          p.id==="bh5"?{x:11.712734318166678,y:1.863197154706882}:{x:10+i*2,y:20+i*2})}));
        const start=817.8238437255233;
        const race={result:"contested_recovery",contestId:"d4",terminal:{control:"loose",playerId:null,seconds:start},
          ballPosition:ball,space:{pos:id=>positions.find(p=>p.id===id)}};
        const release=poke110(experiment92,fullXi36,race,820,false,null,true);
        assert.ok(release?.evidence.dualBoundaryRelease?.receptionGap);
        const proof=release.evidence,contacts=proof.dualBoundaryRelease.contacts;
        assert.equal(contacts.length,2);
        assert.ok(contacts.some(q=>q.distance<=experiment92.model.tackleRadius+1e-8));
        assert.ok(contacts.some(q=>q.distance>experiment92.model.tackleRadius&&q.distance<=experiment92.receiveRadius));
        assert.equal(release.terminal.control,"loose");
        assert.equal(release.terminal.playerId,null);
        assert.equal(release.boundary.basis,"whole_ball_goal_line_clear_poke");
        assert.equal(release.boundary.lastTouch.id,"d4");
        assert.ok(release.boundary.outside.y < -release.boundary.ballRadius);
        assert.ok(release.terminal.seconds>start&&release.terminal.seconds-start<=.55);
        assert.equal(proof.randomDraws,0);
        assert.equal(proof.clearance.length,experiment92.players.length-1);
        assert.ok(proof.clearance.every(q=>Number.isFinite(q.margin)&&q.margin>0));
        assert.equal(poke110(experiment92,fullXi36,race,start+.15,false,null,true),null);
        assert.equal(poke110({...experiment92,shotSelectionPolicy:undefined},fullXi36,race,820,false,null,true)?.evidence.dualBoundaryRelease?.receptionGap,undefined);
        const obstructed={...race,space:{pos:id=>id==="d5"?{x:ball.x,y:ball.y-.3}:race.space.pos(id)}};
        assert.equal(poke110(experiment92,fullXi36,obstructed,820,false,null,true)?.evidence.dualBoundaryRelease?.receptionGap,undefined);
        const goalBall={x:34,y:ball.y},goalRace={...race,ballPosition:goalBall,space:{pos:id=>{
          const p=race.space.pos(id);return ["d4","bh2","bh5"].includes(id)?{x:p.x+34-ball.x,y:p.y}:p;
        }}};
        assert.equal(poke110(experiment92,fullXi36,goalRace,820,false,null,true)?.evidence.dualBoundaryRelease?.receptionGap,undefined);
        console.log("V110 dual-pressure reception gap: lawful whole-ball release, no forced possession");
      }
      // V111: an actual stationary midfield duel from the active
      // pressure experiment. Clearance must not imply retained possession.
      {
        const {resolveContestPoke:poke111}=await import("../src/football-matchday-local-contest.js");
        const {resolveLooseBallRace:race111}=await import("../src/football-matchday-local-space.js");
        const coordinates={
          bh5:[18.660468414721418,38.348572355539346,0.9778786308314567],
          bh4:[18.215655919967578,38.12742718788759,1],
          bh0:[27.259187543256353,22.725864099054206,1],
          d1:[25.21741410066612,81.1924308674559,1],
          d2:[48.72701131733913,74.82938274631042,1],
          d3:[42.99655861081324,75.740460432426,1],
          bh1:[15.223169793007118,39.29717586085713,1],
          bh2:[14.160071751728076,36.21211806963674,1],
          bh3:[25.20296395774823,35.60187651708933,1],
          bh6:[16.585522149500306,37.116590399334314,1],
          bh7:[10.196880851945055,60.56909100461621,1],
          bh8:[13.251309681350103,59.40689151080569,1],
          bh9:[16.91363717478622,58.13718858738401,1],
          bh10:[19.060969492574547,40.921226612276506,0.9904071939663202],
          d4:[24.832013358736717,72.31796443713858,1],
          d5:[37.09277915856887,74.49010583441026,1],
          d6:[22.930336148674613,68.1248189534731,1],
          d7:[39.548256747998245,69.33556994770024,1],
          d8:[19.051257383914066,69.1279621141545,1],
          d9:[18.375107570877347,38.89114352184827,1],
          d10:[54.009980297666594,77.89672928701063,1],
          d11:[53.13506557736681,73.99516927571966,1],
        };
        const c={...experiment92,players:experiment92.players.map(p=>({...p,capacity:{...p.capacity,readiness:coordinates[p.id][2]}}))};
        const ball={x:17.640804171419273,y:38.738505002645404},start=2070.2760290620254;
        const race={result:"contested_recovery",contestId:"bh4",terminal:{control:"loose",playerId:null,seconds:start},
          ballPosition:ball,space:{pos:id=>({x:coordinates[id][0],y:coordinates[id][1]})}};
        const release=poke111(c,fullXi36,race,2700,false,null,true);
        assert.ok(release?.evidence.observedDualRelinquishment);
        const proof=release.evidence,decision=proof.observedDualRelinquishment;
        assert.equal(proof.contestApproach.actorId,"d9");
        assert.equal(proof.actorId,"d9");
        assert.equal(release.terminal.control,"loose");
        assert.equal(release.terminal.playerId,null);
        assert.equal(proof.randomDraws,0);
        assert.equal(proof.repeatEscape,undefined);
        assert.equal(proof.observedDualPressure,undefined);
        assert.ok(decision.opponentLead>c.model.contestSeconds);
        assert.ok(Math.abs(decision.ownArrival-decision.opponentArrival-decision.opponentLead)<1e-8);
        assert.equal(proof.clearance.length,c.players.length-1);
        assert.ok(proof.clearance.every(q=>Number.isFinite(q.margin)&&q.margin>0));
        const recovered=race111(c,fullXi36,release.space,release.terminal,release.ballPosition,{x:0,y:0},2700,{disableContestPoke:true});
        assert.equal(recovered.result,"controlled_recovery");
        assert.equal(recovered.terminal.control,"for");
        assert.equal(recovered.terminal.playerId,"bh1");
        assert.ok(recovered.terminal.seconds>release.terminal.seconds);
        assert.equal(poke111(c,fullXi36,race,2700,false,null,false),null);
        assert.equal(poke111({...c,shotSelectionPolicy:undefined},fullXi36,race,2700,false,null,true)?.evidence.observedDualRelinquishment,undefined);
        assert.equal(poke111(c,fullXi36,race,start+.2,false,null,true),null);
        console.log("V111 dual-pressure clearance: independent opponent recovery, no forced possession");
      }
      // V112: actual touchline holding restart from the active pressure replay.
      // Keep the foul and full retreat distance, rather than move the ball.
      {
        const {classifyHolding:hold112,resolveHoldingRestart:restart112}=await import("../src/football-matchday-local-foul.js");
        const coordinates={
          bh5:[66.76571752090764,38.223328743198465,0.95729797613889],
          bh4:[61.70979152215438,36.56377283807788,0.928816518399298],
          bh0:[38.065560825515874,9.04143101786836,1],
          d1:[31.30622790938938,95.20470200569538,1],
          d2:[66.93734214802338,37.544694093798576,0.9911634407382891],
          d3:[46.70968439306242,90.62758995327724,1],
          bh1:[20.402983374273383,26.963082790071983,1],
          bh2:[27.810829848211043,26.99382325050884,1],
          bh3:[67.90041275742053,28.057310378785452,1],
          bh6:[67.96670613195015,17.703274746859623,1],
          bh7:[32.68888802263299,27.062288165782853,1],
          bh8:[40.17955409777728,26.634605187242233,1],
          bh9:[63.218987861888095,16.780115168033262,1],
          bh10:[60.745232499103714,27.138845009457757,0.9952237210374498],
          d4:[31.487741202002056,91.18437971006568,1],
          d5:[42.250007052224476,90.68672668029058,1],
          d6:[62.50578293758697,90.92121564466834,1],
          d7:[57.828791484811504,90.88437560268014,1],
          d8:[21.49016838024061,91.32495532764985,1],
          d9:[67.95233855441158,47.77518115273236,0.9761440223592773],
          d10:[67.12596349160033,90.8287044625356,1],
          d11:[51.5835127024204,90.57507443012264,1],
        };
        const c={...experiment92,players:experiment92.players.map(p=>({...p,capacity:{...p.capacity,readiness:coordinates[p.id][2]}}))};
        const ball={x:66.76571752090764,y:38.223328743198465},start=4450.159542198816;
        const victim={control:"for",playerId:"bh5",seconds:4450.064901602604};
        const foul=hold112(c,victim,{seconds:start,unitIds:["d2"]},{seconds:4450.236930192744},ball);
        assert.equal(foul.kind,"direct_free_kick");
        const state={control:"unknown",playerId:null,seconds:start};
        const space={pos:id=>({x:coordinates[id][0],y:coordinates[id][1]})};
        const result=restart112(c,fullXi36,space,state,foul,5400);
        assert.ok(result);
        const g=result.geometry;
        assert.equal(g.selection.basis,"nominal_in_field_free_kick_retreat");
        assert.deepEqual(g.selection.repairedIds,["d2"]);
        assert.deepEqual(g.ball,ball);
        assert.equal(g.kickerId,"bh5");
        assert.equal(result.terminal.control,"for");
        assert.equal(result.terminal.playerId,"bh3");
        assert.equal(g.receiverId,result.terminal.playerId);
        assert.equal(g.randomDraws,0);
        assert.equal(g.assignments.length,c.players.length);
        assert.ok(g.assignments.every(q=>q.target.x>=0&&q.target.x<=c.width&&q.target.y>=0&&q.target.y<=c.length));
        assert.ok(g.assignments.filter(q=>q.side==="against").every(q=>Math.hypot(q.target.x-ball.x,q.target.y-ball.y)>=9.15));
        assert.ok(g.releaseSeconds>=Math.max(...g.assignments.map(q=>q.readySeconds))+2);
        assert.equal(g.arrivalSeconds,g.releaseSeconds+.5);
        assert.ok(g.clearance.every(q=>Number.isFinite(q.margin)&&q.margin>0));
        const d2=g.assignments.find(q=>q.id==="d2");
        assert.ok(g.assignments.filter(q=>q!==d2).every(q=>Math.hypot(q.target.x-d2.target.x,q.target.y-d2.target.y)>=c.contactRadius));
        assert.equal(restart112({...c,shotSelectionPolicy:undefined},fullXi36,space,state,foul,5400),null);
        assert.equal(restart112(c,fullXi36,space,state,foul,start+2),null);
        assert.equal(restart112(c,fullXi36,space,{...state,control:"for"},foul,5400),null);
        console.log("V112 touchline free kick: in-field retreat, full legal distance, actual short receipt");
      }
      // V113: two tacklers and one opponent in reception reach at a
      // witnessed stationary midfield contest. Each gets a separate proof.
      {
        const {resolveContestPoke:poke113}=await import("../src/football-matchday-local-contest.js");
        const {resolveLooseBallRace:race113}=await import("../src/football-matchday-local-space.js");
        const coordinates={
          bh5:[34.99617675236966,67.56045354766026,1],
          bh4:[33.73980391956169,52.25076050388053,1],
          bh0:[35.99900216956273,27.287263543355685,1],
          d1:[34.9137965380539,87.08619997174354,1],
          d2:[36.560770858276726,73.93478517361648,1],
          d3:[34.8820159862242,67.14323945120233,1],
          bh1:[41.44988961986373,55.908922120270375,1],
          bh2:[39.88104113011619,64.16367272287168,1],
          bh3:[48.90013298660361,77.32194316045808,1],
          bh6:[34.9990973051248,67.56915041610677,1],
          bh7:[33.96695265197226,60.86222655034351,1],
          bh8:[38.766441779100916,61.39752729072178,1],
          bh9:[35.61252009248392,67.2396663727609,1],
          bh10:[48.952640083138455,51.61979866096228,1],
          d4:[41.93227126302496,77.11327894251055,1],
          d5:[33.34491273412497,76.66064623348854,1],
          d6:[31.458911571080005,80.20694019873781,1],
          d7:[37.81357322448276,74.7078768414026,1],
          d8:[26.402855112628785,82.53662240573489,1],
          d9:[40.17300979835049,79.28962850410736,1],
          d10:[29.284251666364778,77.52504900968162,1],
          d11:[35.200486962420136,79.13996581907034,1],
        };
        const c={...experiment92,players:experiment92.players.map(p=>({...p,capacity:{...p.capacity,readiness:coordinates[p.id][2]}}))};
        const ball={x:34.8820159862242,y:67.14323945120233},start=4971.400393811145;
        const race={result:"contested_recovery",contestId:"d3",terminal:{control:"loose",playerId:null,seconds:start},
          ballPosition:ball,space:{pos:id=>({x:coordinates[id][0],y:coordinates[id][1]})}};
        const release=poke113(c,fullXi36,race,5400,false,null,true);
        assert.ok(release);
        const proof=release.evidence,third=proof.observedThirdPressure;
        assert.equal(third.basis,"nominal_dual_tackle_and_third_reach_clearance");
        assert.equal(third.thirdId,"bh9");
        assert.deepEqual(third.tackleIds,["bh5","bh6"]);
        assert.ok(third.thirdDistance>c.model.tackleRadius&&third.thirdDistance<=c.receiveRadius);
        assert.equal(release.terminal.control,"loose");
        assert.equal(release.terminal.playerId,null);
        assert.equal(proof.randomDraws,0);
        assert.equal(proof.repeatEscape,undefined);
        assert.equal(proof.clearance.length,c.players.length-1);
        assert.ok(proof.clearance.every(q=>Number.isFinite(q.margin)&&q.margin>0));
        const witness=proof.clearance.find(q=>q.id==="bh9");
        assert.equal(witness.basis,"nominal_secondary_press_reach_envelope");
        assert.ok(witness.earlyMargin>0&&witness.reactionMargin>0);
        const receipt=race113(c,fullXi36,release.space,release.terminal,release.ballPosition,{x:0,y:0},5400,{disableContestPoke:true});
        assert.equal(receipt.result,"controlled_recovery");
        assert.equal(receipt.terminal.playerId,"d3");
        assert.ok(receipt.terminal.seconds>release.terminal.seconds);
        assert.equal(poke113(c,fullXi36,race,5400,false,null,false),null);
        assert.equal(poke113({...c,shotSelectionPolicy:undefined},fullXi36,race,5400,false,null,true)?.evidence.observedThirdPressure,undefined);
        assert.equal(poke113(c,fullXi36,race,start+.1,false,null,true),null);
        // Synthetic companion: the third challenger advances radially
        // into tackle reach. Three separate monotone separation proofs.
        const p=race.space.pos("bh9"),d=Math.hypot(p.x-ball.x,p.y-ball.y);
        const tripleRace={...race,space:{pos:id=>id==="bh9"?{x:ball.x+(p.x-ball.x)*.44/d,y:ball.y+(p.y-ball.y)*.44/d}:race.space.pos(id)}};
        const triple=poke113(c,fullXi36,tripleRace,5400,false,null,true);
        assert.equal(triple?.evidence.observedThirdPressure.basis,"nominal_triple_tackle_clearance");
        assert.equal(triple.terminal.control,"loose");
        assert.equal(triple.evidence.clearance.filter(q=>q.basis==="nominal_triple_tackle_separation").length,3);
        assert.ok(triple.evidence.clearance.every(q=>Number.isFinite(q.margin)&&q.margin>0));
        const fourth={...tripleRace,space:{pos:id=>id==="bh7"?{x:ball.x+.65,y:ball.y}:tripleRace.space.pos(id)}};
        const collective=poke113(c,fullXi36,fourth,5400,false,null,true);
        assert.equal(collective?.evidence.observedCollectivePressure?.rivalIds.length,4);
        assert.equal(collective.terminal.control,"loose");
        assert.equal(collective.evidence.observedThirdPressure,undefined);
        assert.ok(collective.evidence.clearance.every(q=>q.margin>0));
        console.log("V113 three challengers: individual clearance proof, independent race");
      }
      // V114: a cluster is checked as a set, with no count-specific
      // increase in reach or assignment of possession.
      {
        const {resolveContestPoke:poke114}=await import("../src/football-matchday-local-contest.js");
        const {resolveLooseBallRace:race114}=await import("../src/football-matchday-local-space.js");
        const coordinates={
          bh5:[32.91719528397381,64.84398668841752,1],
          bh4:[33.5749414517677,55.83714968442103,1],
          bh0:[35.738330214795454,30.876958939462195,1],
          d1:[34.64877252994552,83.49832772033226,1],
          d2:[35.3262264625434,70.56557603667419,1],
          d3:[32.65545324640576,64.64256483270164,1],
          bh1:[38.99651857340026,58.5304523927463,1],
          bh2:[36.30282375841054,64.44393874364131,1],
          bh3:[46.0954711917209,75.06581121102175,1],
          bh6:[32.92267580545587,64.84906589184197,1],
          bh7:[32.84568667265213,63.999432950763406,1],
          bh8:[35.67656876851439,63.1820960299111,1],
          bh9:[33.048580993988324,64.85395502412959,1],
          bh10:[46.19328865992035,53.9279127881546,1],
          d4:[39.86539466710471,74.16867374261135,1],
          d5:[33.30010748038729,73.07155096921132,1],
          d6:[31.86650363151379,76.6362259951543,1],
          d7:[36.308042399322915,71.44622601750747,1],
          d8:[27.691800201147306,79.17964475397659,1],
          d9:[38.62720108925636,76.04171946476059,1],
          d10:[30.333573001268586,74.09099834880202,1],
          d11:[34.71296087612098,75.57911412528574,1],
        };
        const c={...experiment92,players:experiment92.players.map(p=>({...p,capacity:{...p.capacity,readiness:coordinates[p.id][2]}}))};
        const ball={x:32.65545324640576,y:64.64256483270164},start=4978.774873674785;
        const race={result:"contested_recovery",contestId:"d3",terminal:{control:"loose",playerId:null,seconds:start},
          ballPosition:ball,space:{pos:id=>({x:coordinates[id][0],y:coordinates[id][1]})}};
        const release=poke114(c,fullXi36,race,5400,false,null,true);
        assert.ok(release);
        const proof=release.evidence,cluster=proof.observedCollectivePressure;
        assert.equal(cluster.basis,"nominal_all_challenger_ground_clearance");
        assert.deepEqual(cluster.rivalIds,["bh5","bh6","bh7","bh9"]);
        assert.equal(proof.speed,c.model.ballSpeed);
        assert.equal(cluster.candidateGridSize,288);
        assert.ok(Math.abs(cluster.lead)>c.model.contestSeconds);
        assert.equal(release.terminal.control,"loose");
        assert.equal(release.terminal.playerId,null);
        assert.equal(proof.randomDraws,0);
        assert.equal(proof.clearance.length,c.players.length-1);
        assert.ok(proof.clearance.every(q=>Number.isFinite(q.margin)&&q.margin>0));
        const witnessed=proof.clearance.filter(q=>q.basis==="nominal_collective_clearance_reaction_envelope");
        assert.equal(witnessed.length,4);
        assert.ok(witnessed.every(q=>q.projection>0&&q.rate>q.speedCap&&q.reactionSeconds>0));
        assert.ok(proof.endSeconds-proof.startSeconds<=1);
        const receipt=race114(c,fullXi36,release.space,release.terminal,release.ballPosition,{x:0,y:0},5400,{disableContestPoke:true});
        assert.equal(receipt.result,"controlled_recovery");
        assert.equal(receipt.terminal.playerId,"d10");
        assert.equal(receipt.terminal.control,"against");
        assert.ok(receipt.terminal.seconds>release.terminal.seconds);
        assert.equal(poke114(c,fullXi36,race,5400,false,null,false),null);
        assert.equal(poke114({...c,shotSelectionPolicy:undefined},fullXi36,race,5400,false,null,true),null);
        assert.equal(poke114(c,fullXi36,race,start+.1,false,null,true),null);
        // Synthetic fifth challenger in the same pressure cone.
        const p=race.space.pos("bh7"),d=Math.hypot(p.x-ball.x,p.y-ball.y);
        const five={...race,space:{pos:id=>id==="bh8"?{x:ball.x+(p.x-ball.x)*.62/d,y:ball.y+(p.y-ball.y)*.62/d}:race.space.pos(id)}};
        const fifth=poke114(c,fullXi36,five,5400,false,null,true);
        assert.equal(fifth?.evidence.observedCollectivePressure.rivalIds.length,5);
        assert.equal(fifth.evidence.clearance.filter(q=>q.basis==="nominal_collective_clearance_reaction_envelope").length,5);
        assert.ok(fifth.evidence.clearance.every(q=>q.margin>0));
        // Diametrically opposed challengers leave no separating ray.
        const t=race.space.pos("bh5"),D=Math.hypot(t.x-ball.x,t.y-ball.y);
        const opposed={...race,space:{pos:id=>id==="bh7"?{x:ball.x-(t.x-ball.x)*.65/D,y:ball.y-(t.y-ball.y)*.65/D}:race.space.pos(id)}};
        assert.equal(poke114(c,fullXi36,opposed,5400,false,null,true),null);
        console.log("V114 collective release: all challengers independently cleared; no forced receipt");
      }
      // V115: exact touchline contest from the additional n1 replay.
      {
        const {resolveContestPoke:poke115}=await import("../src/football-matchday-local-contest.js");
        const coordinates={
          bh5:[33.57609123816948,30.070342039131774,0.9497097143434168],
          bh4:[43.34991733623718,35.886417660971986,1],
          bh0:[20.731587745459123,32.532922428510076,1],
          d1:[17.285752067383747,77.1894726458824,1],
          d2:[41.09518121443886,60.37559660682832,1],
          d3:[30.564036243813035,69.92511089570412,1],
          bh1:[5.1177807766837065,43.435209749352076,1],
          bh2:[1.4649103961342353,64.58659374016825,1],
          bh3:[37.030080031024035,26.979698778624087,1],
          bh6:[43.66552344672801,32.36492361732852,1],
          bh7:[28.743405710730244,37.86271525787712,1],
          bh8:[29.078468542509967,32.26750355696363,0.9894022046411087],
          bh9:[38.75388937264427,38.11082763727504,1],
          bh10:[48.062222169438385,32.927371704971215,1],
          d4:[5.276204954136159,66.0809368459388,1],
          d5:[24.647839687299403,69.56130325984356,1],
          d6:[36.458742595299896,60.765581167122676,0.9987862499760497],
          d7:[38.06982133084017,62.66910268024363,1],
          d8:[1.7543275726918113,64.7019162170429,1],
          d9:[24.525128407939093,72.85487792019269,1],
          d10:[38.315812700212064,70.51638781577323,1],
          d11:[40.10110163467967,73.66760106177851,1],
        };
        const c={...experiment92,players:experiment92.players.map(p=>({...p,capacity:{...p.capacity,readiness:coordinates[p.id][2]}}))};
        const ball={x:1.4649103961342353,y:64.58659374016825},start=859.983838773775;
        const race={result:"contested_recovery",contestId:"d8",terminal:{control:"loose",playerId:null,seconds:start},
          ballPosition:ball,space:{pos:id=>({x:coordinates[id][0],y:coordinates[id][1]})}};
        const prior={carrierId:"bh2",rivalId:"d8",priorLead:.2065276617364471};
        const release=poke115(c,fullXi36,race,2700,false,prior,true);
        assert.equal(release?.evidence.touchlineRelease.basis,"verified_straight_touchline_extension");
        assert.equal(release.boundary.basis,"whole_ball_touchline_clear_poke");
        assert.equal(release.boundary.lastTouch.id,"bh2");
        assert.ok(release.boundary.outside.x<-release.boundary.ballRadius);
        assert.equal(release.terminal.control,"loose");
        assert.equal(release.terminal.playerId,null);
        assert.ok(release.terminal.seconds>start+.25&&release.terminal.seconds<=start+.35);
        assert.ok(release.evidence.clearance.every(q=>Number.isFinite(q.margin)&&q.margin>0));
        assert.equal(release.evidence.randomDraws,0);
        assert.equal(poke115(c,fullXi36,race,start+.25,false,prior,true),null);
        assert.equal(poke115({...c,touchlineContestPolicy:undefined},fullXi36,race,2700,false,prior,true)?.evidence.touchlineRelease?.basis,undefined);
        console.log("V115 straight touchline extension: whole-ball crossing, no artificial control");
      }
      // V115: recorded start/end positions from the n2 closing receipt.
      // Use linear fixture trajectories; the full replay verifies the
      // actual capacity paths. Carrier center and ball are distinct.
      {
        const {chooseClosingReceiptProtection:close115,executeLocalCarry:execute115}=await import("../src/football-matchday-local-carry.js");
        const {createLocalSpace:space115}=await import("../src/football-matchday-local-space.js");
        const coordinates={
          bh5:[6.416460747771382,42.30425740989526,6.405419760940322,42.23927196917833],
          bh4:[5.959955811932956,61.57804182556329,5.959955811932956,61.51058239141607],
          bh0:[25.992713426604144,18.863993887925016,25.992713426604144,18.796507034257036],
          d1:[25.294490130730274,92.75807173269857,25.294490130730274,92.75807173269857],
          d2:[20.079164624220127,85.41945050994549,20.079164624220127,85.41945050994549],
          d3:[2.7738977992414746,84.66423929387383,2.770067898841625,84.59686120187851],
          bh1:[19.345331708308553,25.60066107118985,19.345331708308553,25.53317421752187],
          bh2:[2.198328865374955,28.57942030856118,2.198328865374955,28.5119334548932],
          bh3:[6.515202932010873,42.2841994216474,6.513071806111029,42.21792279977016],
          bh6:[38.062763381242576,27.783681092169484,38.062763381242576,27.716194238501505],
          bh7:[2.8114309322076214,61.902595204064546,2.77148160913772,61.851328077146206],
          bh8:[5.800870528197022,26.48411780084686,5.800870528197022,26.55160465451484],
          bh9:[11.240041306488095,16.75148230295139,11.240041306488095,16.81896915661937],
          bh10:[21.411928195185837,29.591420598521083,21.411928195185837,29.658907452189062],
          d4:[15.591173034789776,84.9793410183401,15.591173034789776,84.9793410183401],
          d5:[1.0735505920393373,89.604186849012,1.0735505920393373,89.604186849012],
          d6:[41.65382669656777,86.6264999850765,41.65382669656777,86.6264999850765],
          d7:[11.658485491871703,85.35503254667027,11.61076508000213,85.3073121348007],
          d8:[7.936078228314381,85.18682332558633,7.888357816444809,85.23454373745591],
          d9:[6.340742425832811,41.858591764530885,6.340742425832811,41.858591764530885],
          d10:[25.372140463665534,85.72634550913827,25.372140463665534,85.72634550913827],
          d11:[32.29535845191275,86.0746433243732,32.29535845191275,86.0746433243732],
        };
        const c=experiment92,start=2699.6663061600543,end=2700;
        const state={control:"against",playerId:"d9",seconds:start};
        const ball={x:6.215118106867839,y:41.11918759191327};
        const latest={kind:"loose_ball",result:"controlled_recovery",after:state,ballPosition:ball,contestPoke:{target:ball}};
        const makeSpace=(blocked=false,moving=false)=>{
          const players=c.players.map(p=>{
            const [x,y,X,Y]=coordinates[p.id],target=blocked&&p.id==="bh5"?ball:
              moving&&p.id==="d9"?{x:X+.1,y:Y}:{x:X,y:Y};
            return {id:p.id,side:p.side,path:[{seconds:start,x,y},{seconds:end,...target}]};
          });
          const local=space115({...c,basis:"authored_local_trajectories",players},fullXi36,start,end);
          return {...local,targets:players.map(p=>({id:p.id,from:p.path[0],target:p.path[1]}))};
        };
        const space=makeSpace(),origin=space.pos("d9",start);
        assert.ok(space.traceBall("against",origin,origin,start,end));
        assert.equal(space.traceBall("against",ball,ball,start,end),null);
        const cue=close115(space,c,fullXi36,state,end,latest);
        assert.ok(cue);
        assert.deepEqual(cue.origin,ball);
        assert.deepEqual(cue.carrierPoint,origin);
        const held=execute115(space,c,cue);
        assert.equal(held.result,"carry_retained");
        assert.equal(held.terminal.seconds,end);
        assert.deepEqual(held.point,ball);
        assert.deepEqual(held.space.pos("d9",end),origin);
        assert.equal(held.contact,null);
        assert.equal(close115(makeSpace(true),c,fullXi36,state,end,latest),null);
        assert.equal(close115(makeSpace(false,true),c,fullXi36,state,end,latest),null);
        assert.equal(close115(space,c,fullXi36,state,end,{...latest,ballPosition:origin}),null);
        assert.equal(close115(space,{...c,shotSelectionPolicy:undefined},fullXi36,state,end,latest),null);
        console.log("V115 witnessed closing receipt: ball point preserved through period end");
      }
      // V116: replay the observed shield endpoint with the same authored
      // shape and nominal capacity policy. A quick outlet is a proposal;
      // actual receiver and swept ball path still determine reception.
      {
        const {chooseShieldedQuickWindow:shield116,chooseReactivePassWindow:window116,createReactiveLocalSpace:react116}=await import("../src/football-matchday-local-space.js");
        const coordinates={
          d5:[67.10322023033179,31.969362845887556],
          d1:[29.137516493550724,97.54466953830864],
          d10:[29.246791844439265,89.61247944209425],
          d11:[67.91874333322471,82.6718246913893],
          d2:[63.2260716314431,82.96083536964228],
          d3:[27.260400707320883,81.78138684958516],
          d4:[1.7771351936825126,83.81696962957832],
          d6:[57.837793214362335,85.79301131856693],
          d7:[54.921323100291616,81.88477411390157],
          d8:[23.240755058451644,83.74124330249651],
          d9:[17.789217883677523,82.90919528605943],
          bh0:[35.48816679042623,6.913649770251733],
          bh5:[66.9399801608937,36.00586430164301],
          bh10:[67.83728607477765,23.012132656619556],
          bh1:[25.507866892076354,12.204086008744968],
          bh2:[25.93025834011853,55.862909099441104],
          bh3:[62.64209655461657,22.83920718804579],
          bh4:[42.749198603344816,20.5188991678815],
          bh6:[66.47580659462993,32.82493230539785],
          bh7:[16.63632454274748,58.23640267360155],
          bh8:[27.270696538804216,19.417779237590867],
          bh9:[34.29000821627644,56.169210374137236],
        };
        const c={...experiment92,players:experiment92.players.map(p=>({...p,x:coordinates[p.id][0],y:coordinates[p.id][1]}))};
        const state={"control":"against","playerId":"d5","seconds":2333.8860663850055},end=2700;
        const latest={"kind":"defensive_duel","result":"shielded_retained","after":{"control":"against","playerId":"d5","seconds":2333.8860663850055},"geometry":{"basis":"simulated_pressure_shield_ball_access_not_tracking","challengerId":"bh6","pressureUnitIds":["bh6"],"startSeconds":2333.3860663850055,"plannedEndSeconds":2333.8860663850055,"origin":{"x":67.01381653118433,"y":32.19615404103718},"target":{"x":67.10322023033179,"y":31.969362845887556},"point":{"x":67.10322023033179,"y":31.969362845887556},"pressureDistance":0.7514530223331767,"tackleRadius":0.45,"ballContact":null}};
        const shape={keeperShapeRecovery:true,defenceTriangle:true,pressTriggerRequired:true,pressShapeAudit:true};
        const space=react116(c,fullXi36,state.seconds,end,state.playerId,null,null,shape);
        assert.ok(space);
        assert.equal(window116(space,c,fullXi36,state,end),null);
        const window=shield116(space,c,fullXi36,state,end,latest);
        assert.equal(window?.support?.receiverId,"d6");
        assert.equal(window.support.releaseSeconds,state.seconds+.10);
        const g=space.evaluatePass(state.playerId,window.support.receiverId,window.support.target,
          window.support.releaseSeconds,window.support.releaseSeconds+window.support.flightSeconds,c.model.tackleRadius,latest.geometry.point);
        assert.ok(g?.receiverReady&&g.firstContact===null);
        assert.deepEqual(g.start,latest.geometry.point);
        assert.equal(shield116(space,c,fullXi36,state,state.seconds+.05,latest),null);
        assert.equal(shield116(space,c,fullXi36,state,end,{...latest,after:{...state,seconds:state.seconds-.01}}),null);
        assert.equal(shield116(space,c,fullXi36,state,end,{...latest,geometry:{...latest.geometry,ballContact:{seconds:state.seconds}}}),null);
        assert.equal(shield116(space,c,fullXi36,state,end,{...latest,geometry:{...latest.geometry,point:{x:0,y:0}}}),null);
        assert.equal(shield116(space,{...c,shotSelectionPolicy:undefined},fullXi36,state,end,latest),null);
        // The real trace rejects an opponent already at the ball point.
        const blocked={...c,players:c.players.map(p=>p.id==="bh6"?{...p,...latest.geometry.point}:p)};
        const blockedSpace=react116(blocked,fullXi36,state.seconds,end,state.playerId,null,null,shape);
        assert.ok(blockedSpace);
        assert.equal(shield116(blockedSpace,blocked,fullXi36,state,end,latest),null);
        console.log("V116 retained shield: witnessed quick outlet, no forced reception");
      }
      // V116: exact second-half formation conflict with keeper outside
      // the box width. A bounded goal-side inward target preserves starts.
      {
        const {allocateLocalOrganization:org116}=await import("../src/football-matchday-local-organization.js");
        const coordinates={
          bh2:[0.9999999999999999,13.398434240289287],
          bh0:[3.634307389008243,11.880189986533706],
          bh1:[12.283879052054735,10.312423515710744],
          bh10:[11.32246739435534,3.3453599350120813],
          bh3:[19.993900305682804,97.47106388606704],
          bh4:[8.351776495148163,0],
          bh5:[2.6576754562423672,1.1941896672638057],
          bh6:[18.126573413417944,104],
          bh7:[1,104],
          bh8:[6.727567804816065,7.324798480390672],
          bh9:[17.72061044853454,8.60227966400345],
          d1:[17.68995581588299,93.55867080572864],
          d10:[21.889252582518083,96.36349249206708],
          d11:[11.378430796821538,96.36107618348552],
          d2:[0,96.22481130019321],
          d3:[7.476605261263668,97.31158178110766],
          d4:[16.044313266345824,103],
          d5:[10.669285190040975,90.38311682761383],
          d6:[33.40587332536411,97.59383235396778],
          d7:[53.60507084432809,96.42875058685692],
          d8:[23.371360421274375,88.92244559518946],
          d9:[3.1300398205250177,93.61066136129661],
        };
        const c={...experiment92,players:experiment92.players.map(p=>({...p,x:coordinates[p.id][0],y:coordinates[p.id][1]}))};
        const actors=c.players.map(p=>({...p,at:{x:p.x,y:p.y}}));
        assert.equal(org116(c,actors,"bh2",null),null);
        const shape=org116(c,actors,"bh2",null,null,{keeperShapeRecovery:true});
        assert.ok(shape);
        const keeper=shape.targets.find(p=>p.id==="bh0"),carrier=shape.targets.find(p=>p.id==="bh2");
        assert.equal(keeper.slot,"keeper_lateral_recovery");
        assert.deepEqual(keeper.from,actors.find(p=>p.id==="bh0").at);
        assert.deepEqual(carrier.from,carrier.target);
        assert.ok(Math.abs(keeper.target.x-c.width/2)<Math.abs(keeper.from.x-c.width/2));
        assert.ok(keeper.target.y<=keeper.from.y&&keeper.target.y<=carrier.target.y);
        assert.ok(Math.hypot(keeper.target.x-keeper.from.x,keeper.target.y-keeper.from.y)<=c.organization.spacing*1.5+1e-8);
        assert.ok(shape.targets.filter(p=>p.side==="for"&&p.id!=="bh0").every(p=>
          Math.hypot(p.target.x-keeper.target.x,p.target.y-keeper.target.y)>=c.organization.spacing-1e-8));
        assert.equal(shape.targets.length,22);
        assert.equal(org116({...c,keeperRecoveryPolicy:undefined},actors,"bh2",null,null,{keeperShapeRecovery:true}),null);
        const space=createReactiveLocalSpace(c,fullXi36,3986.371027486344,5400,"bh2",null,null,{keeperShapeRecovery:true});
        assert.deepEqual(space.pos("bh0",3986.371027486344),keeper.from);
        assert.deepEqual(space.pos("bh2",3986.371027486344),carrier.from);
        console.log("V116 keeper lateral recovery: continuous bounded goal-side target");
      }
      // V117: exact whole-ball touchline exit from the diagnostic n2
      // replay. Ordinary throw options are too crowded near the corner.
      {
        const {resolveShortThrow:throw117}=await import("../src/football-matchday-local-throw.js");
        const {localCapacity:cap117,capacityArrival:arrival117,capacityDistance:reach117}=await import("../src/football-matchday-local-capacity.js");
        const coordinates={
          bh5:[0.5092651990338273,4.175408819885463,0.9988656636468001],
          bh4:[7.493988624047001,3.7147843710664175,1],
          bh0:[5.104001126730925,13.080324617069248,1],
          d1:[17.250474446065105,91.08726488772373,1],
          d2:[0.16463302810547945,44.77543149236277,1],
          d3:[8.187767245879003,43.13321933261959,1],
          bh1:[14.901869134728841,82.4066830172838,0.9970610130816178],
          bh2:[3.948430621792128,80.77602101433196,0.9970610130816178],
          bh3:[19.469294540846924,80.90421334325289,0.9970610130816178],
          bh6:[9.196280898506396,83.46367408722112,0.9970610130816178],
          bh7:[0.06808716934503856,95.3798877700153,0.9994903382812328],
          bh8:[10.900367516003099,0.4047076408484167,0.9992481401431617],
          bh9:[15.357938798465117,3.4982051678452155,0.9993085516065846],
          bh10:[3.480446981061018,1.3748722639914648,0.9988656636468003],
          d4:[4.731544158166499,46.48870951891205,1],
          d5:[0.3884805786847426,3.749572040589303,0.9941060660434934],
          d6:[29.689817290759233,47.21501951175119,1],
          d7:[56.65571002125992,45.81536881977029,1],
          d8:[4.8954149066048,39.18637453800512,1],
          d9:[10.949046615618917,19.359197423652528,0.9972378896363631],
          d10:[25.676665561828592,45.129420266014904,1],
          d11:[11.873421322324841,44.83796199599118,1],
        };
        const c={...experiment92,players:experiment92.players.map(p=>({...p,capacity:{...p.capacity,readiness:coordinates[p.id][2]}}))};
        const pos=id=>({x:coordinates[id][0],y:coordinates[id][1]});
        const boundary={"basis":"whole_ball_touchline_clear_poke","lastTouch":{"id":"d5","side":"against"},"crossing":{"x":0,"y":3.5327732849721607},"outside":{"x":-0.11000100000000002,"y":3.471385197059549},"ballRadius":0.11,"seconds":4185.071232090782,"centerSeconds":4185.0502369079095};
        const race={result:"out_of_play",terminal:{control:"loose",playerId:null,seconds:boundary.seconds},
          boundary,space:{pos}};
        assert.equal(throw117({...c,shotSelectionPolicy:undefined},fullXi36,race,5400),null);
        const next=throw117(c,fullXi36,race,5400);
        assert.ok(next);
        assert.equal(next.terminal.control,"for");
        assert.equal(next.geometry.throwerId,"bh5");
        assert.equal(next.geometry.receiverId,"bh10");
        assert.equal(next.terminal.playerId,next.geometry.receiverId);
        assert.equal(next.geometry.selection.compactCornerOutlet,true);
        assert.deepEqual(next.geometry.ball,boundary.crossing);
        assert.ok(next.geometry.target.x>=1.5&&next.geometry.target.x<=2.5);
        assert.ok(next.geometry.target.y>=.11&&next.geometry.target.y<=c.length-.11);
        assert.equal(next.geometry.assignments.length,22);
        const flight=next.geometry.arrivalSeconds-next.geometry.releaseSeconds;
        assert.ok(Math.abs(flight-Math.hypot(next.geometry.target.x-boundary.crossing.x,next.geometry.target.y-boundary.crossing.y)/10)<1e-8);
        const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
        const margin=(p,from,to)=>{
          const dx=to.x-from.x,dy=to.y-from.y;
          const u=Math.min(1,Math.max(0,((p.x-from.x)*dx+(p.y-from.y)*dy)/(dx*dx+dy*dy)));
          return distance(p,{x:from.x+u*dx,y:from.y+u*dy});
        };
        for(const p of next.geometry.assignments){
          assert.deepEqual(p.from,pos(p.id));
          assert.ok(Math.abs(p.readySeconds-boundary.seconds-arrival117(cap117(c,p.id),distance(p.from,p.target)))<1e-8);
          assert.ok(p.readySeconds+2<=next.geometry.releaseSeconds+1e-8);
          assert.deepEqual(next.space.pos(p.id),p.target);
          if(p.side!=="for")assert.ok(distance(p.target,boundary.crossing)>=2);
          if([next.geometry.throwerId,next.geometry.receiverId].includes(p.id))continue;
          const clearance=next.geometry.clearance.find(q=>q.id===p.id);
          assert.ok(clearance.margin>0);
          assert.ok(Math.abs(clearance.margin-(margin(p.target,next.geometry.ball,next.geometry.target)-reach117(cap117(c,p.id),flight)-c.contactRadius))<1e-8);
        }
        assert.equal(next.geometry.randomDraws,0);
        assert.equal(throw117(c,fullXi36,race,boundary.seconds+.5),null);
        assert.equal(throw117({...c,touchlineContestPolicy:undefined},fullXi36,race,5400),null);
        // Reflect the same evidence to the opposite touchline.
        const mirror=p=>({x:c.width-p.x,y:p.y});
        const mirrored={...race,boundary:{...boundary,crossing:mirror(boundary.crossing),outside:mirror(boundary.outside)},
          space:{pos:id=>mirror(pos(id))}};
        const other=throw117(c,fullXi36,mirrored,5400);
        assert.ok(other?.geometry.selection.compactCornerOutlet);
        assert.equal(other.geometry.receiverId,next.geometry.receiverId);
        assert.ok(Math.abs(other.geometry.target.x-(c.width-next.geometry.target.x))<1e-8);
        assert.ok(Math.abs(other.geometry.target.y-next.geometry.target.y)<1e-8);
        console.log("V117 compact touchline outlet: whole-ball exit, legal retreat, verified clearance and actual receipt");
      }
      // V117: pressure reaches the witnessed ball before the whistle,
      // but the holder remains between the opponent and ball. The exact
      // tackler sweep and hold-reach sweep stay clear. Use recorded
      // endpoints as a linear fixture; the replay uses capacity paths.
      {
        const {chooseClosingReceiptProtection:close117,executeLocalCarry:execute117}=await import("../src/football-matchday-local-carry.js");
        const {createLocalSpace:space117}=await import("../src/football-matchday-local-space.js");
        const coordinates={
          bh5:[59.78759549387773,69.78363405840074,59.946145902048215,69.90117693739072],
          bh4:[59.65653560026786,69.6864715379105,59.853900191503726,69.68780512652016],
          bh0:[40.33190815445743,38.685595809673956,40.33190815445743,38.488226712973685],
          d1:[50.04438680717445,71.45309360145278,50.04438680717445,71.65046269815305],
          d2:[43.279958583993746,71.53599513940829,43.41951961066717,71.39643411273487],
          d3:[34.42805157165757,76.69478444182414,34.28849054498414,76.83434546849756],
          bh1:[43.75850844318187,50.158792649531286,43.75850844318187,49.961423552831015],
          bh2:[42.2295120641566,56.9553460237426,42.42279179023313,56.91537718813206],
          bh3:[58.81620072840626,69.06369134618892,58.873862629494226,68.87493312651306],
          bh6:[31.593373394933014,52.58962928615213,31.593373394933014,52.39226018945186],
          bh7:[54.51160467251627,65.51546035576033,54.51160467251627,65.7128294524606],
          bh8:[49.328112606113876,61.04619644459477,49.328112606113876,61.24356554129504],
          bh9:[35.25178193034227,43.14738105900556,35.25178193034227,43.34475015570583],
          bh10:[45.148778707698476,58.61845565374247,45.148778707698476,58.4210865570422],
          d4:[28.177986633853298,78.00268715368738,28.038425607179875,78.1422481803608],
          d5:[44.17685930229093,73.1031552365577,44.10132941892287,73.28550050534932],
          d6:[60.06161593479104,69.98678176327716,60.06161593479104,69.98678176327716],
          d7:[55.36971950775223,68.30303244593213,55.43182474789115,68.49037571236988],
          d8:[48.60488564304545,69.02997228107536,48.744446669718876,68.89041125440194],
          d9:[49.89699190348154,69.47996594525534,50.03655293015497,69.61952697192876],
          d10:[40.44456534709341,72.16015813304064,40.44456534709341,72.16015813304064],
          d11:[33.408062109556745,74.14766651390549,33.408062109556745,74.14766651390549],
        };
        const c={...experiment92,halftimeCarryover:{}},state={"control":"against","playerId":"d6","seconds":5399.535859031086},start=state.seconds,end=5400;
        const latest={"kind":"loose_ball","result":"controlled_recovery","after":{"control":"against","playerId":"d6","seconds":5399.535859031086},"ballPosition":{"x":60.66410542334822,"y":70.43344317439168},"contestPoke":{"basis":"nominal_contested_toe_poke_not_tracking","actorId":"d6","rivalId":"bh5","endSeconds":5399.111997752334,"target":{"x":60.66410542334822,"y":70.43344317439168},"clearance":[{"id":"bh4","margin":0.054258176807467084,"earlyMargin":0.054258176807467084,"reactionMargin":0.6542581768074662,"reactionSeconds":0.15,"basis":"nominal_secondary_press_reach_envelope"},{"id":"bh0","margin":36.2605548982083},{"id":"d1","margin":9.417981599662406},{"id":"d2","margin":16.14144769671456},{"id":"d3","margin":25.802985426350066},{"id":"bh1","margin":24.924324949680702},{"id":"bh2","margin":21.336249173406788},{"id":"bh3","margin":0.8002112620547455},{"id":"bh6","margin":32.61378085108419},{"id":"bh7","margin":6.37720728515613},{"id":"bh8","margin":13.219570888662801},{"id":"bh9","margin":35.80232640787914},{"id":"bh10","margin":18.00185484079772},{"id":"d4","margin":32.18092814463767},{"id":"d5","margin":15.486782212187673},{"id":"d7","margin":4.241311391642165},{"id":"d8","margin":10.769259320099541},{"id":"d9","margin":9.452637020986424},{"id":"d10","margin":19.027346392719224},{"id":"d11","margin":26.27127103733936}],"firstContestEscape":{"basis":"nominal_observed_secondary_press_access_choice","candidateGridSize":65,"candidates":20,"secondaryIds":["bh4"],"reachAware":true,"secondaryReach":[{"id":"bh4","distance":0.5042581768074671,"receptionRadius":0.75,"maximumTravel":0.32000000000000006}],"ownArrival":0.4238612787525824,"opponentArrival":0.6455351826222462,"lead":0.2216739038696638,"threshold":0.12}}};
        const ball=latest.ballPosition;
        const makeSpace=mode=>{
          const players=c.players.map(p=>{
            const [x,y,X,Y]=coordinates[p.id];
            const from=mode==="front"&&p.id==="bh5"?{x:ball.x+.95,y:ball.y}: {x,y};
            const to=mode==="tackle"&&p.id==="bh5"?ball:mode==="front"&&p.id==="bh5"?from:{x:X,y:Y};
            return {id:p.id,side:p.side,path:[{seconds:start,...from},{seconds:end,...to}]};
          });
          const local=space117({...c,basis:"authored_local_trajectories",players},fullXi36,start,end);
          return {...local,targets:players.map(p=>({id:p.id,from:p.path[0],target:p.path[1]}))};
        };
        const space=makeSpace(),carrier=space.pos(state.playerId,start);
        assert.ok(space.traceBall(state.control,ball,ball,start,end));
        assert.equal(space.traceBall(state.control,ball,ball,start,end,[],c.model.tackleRadius),null);
        assert.equal(space.traceBall(state.control,ball,ball,start,end,[],c.model.holdReach),null);
        const cue=close117(space,c,fullXi36,state,end,latest);
        assert.equal(cue?.basis,"simulated_verified_shielded_receipt_closing_protection");
        assert.deepEqual(cue.pressureContact.unitIds,["bh5"]);
        assert.ok(cue.shieldWitness.opponents.every(q=>q.minimumProjection>=cue.shieldWitness.carrierProjection));
        assert.deepEqual(cue.origin,ball);
        assert.deepEqual(cue.carrierPoint,carrier);
        const held=execute117(space,c,cue);
        assert.equal(held.result,"carry_retained");
        assert.equal(held.terminal.seconds,end);
        assert.deepEqual(held.space.pos(state.playerId,end),carrier);
        assert.deepEqual(held.point,ball);
        assert.equal(held.contact,null);
        assert.equal(close117(makeSpace("tackle"),c,fullXi36,state,end,latest),null);
        assert.equal(close117(makeSpace("front"),c,fullXi36,state,end,latest),null);
        assert.equal(close117(space,{...c,duelPolicy:undefined},fullXi36,state,end,latest),null);
        assert.equal(close117(space,c,fullXi36,state,end,{...latest,contestPoke:{...latest.contestPoke,firstContestEscape:undefined}}),null);
        assert.equal(close117(space,c,fullXi36,state,end,{...latest,contestPoke:{...latest.contestPoke,clearance:latest.contestPoke.clearance.slice(1)}}),null);
        console.log("V117 closing receipt: proximity pressure distinguished from actual tackle, position preserved");
      }
      const {auditTacticalVariation:variation99}=await import("../src/football-matchday-full-match-audit.js");
      // Separate opt-in sample. Never compare a partial count to a full match total.
      for(const n of [3,5]){
        const name="v93-paired-"+n;
        const ctx={...direct37,eventId:name,continuitySeed:name,pairedRecyclePressureRolls:true,mixedShotRolls:true};
        const args=[experiment92,fullXi36,fullInit36,2700];
        assert.notEqual(key72(...args,ctx),key72(...args,{...ctx,mixedShotRolls:false}));
        const key=shotKey72(...args,ctx);
        const rolls=Array.from({length:128},(_,k)=>roll72(key,k+1,true));
        assert.ok(rolls.every((r,k)=>r>=0&&r<1&&r===roll72(key,k+1,true)));
        assert.ok(rolls.filter((r,k)=>k&&Math.abs(r-rolls[k-1])>.1).length>75);
        const first=auditFirstHalf(experiment92,fullXi36,fullInit36,ctx);
        assert.ok(first.firstHalfComplete);
        const audit=audit63(experiment92,fullXi36,fullInit36,first.result,ctx);
        assert.equal(audit.coveredSeconds,5400);
        assert.equal(audit.fullMatchComplete,true);
        assert.equal(audit.blocker,null);
        assert.ok(audit.shotCount<(n===3?69:71));
        const actions=[...first.result.actions,...audit.second.result.actions];
        if(n===3){
          const escape=actions.find(a=>a.geometry?.basis==="simulated_observed_pressure_escape_carry"&&a.before.playerId==="bh0");
          assert.ok(escape&&escape.geometry.progress<=0&&escape.geometry.observedClearance>0);
          assert.equal(escape.kind,"carry");
          assert.ok(escape.after.seconds>escape.before.seconds);
        }else{
          const closing=actions.at(-1);
          assert.equal(closing.kind,"carry");
          assert.equal(closing.geometry.basis,"simulated_verified_closing_protection");
          assert.equal(closing.before.playerId,"d1");
          assert.equal(closing.after.seconds,5400);
          assert.equal(closing.geometry.firstContact,null);
          assert.deepEqual(closing.geometry.target,closing.geometry.origin);
        }
        const baseline99=variation99(experiment92,audit);
        assert.ok(baseline99.complete&&baseline99.coveredSeconds===5400);
        assert.equal(baseline99.sides.for.shots+baseline99.sides.against.shots,audit.shotCount);
        assert.ok(baseline99.sides.for.maximumObservedKeeperDepth>100);
        const shapeCtx={...ctx,keeperShapeRecovery:true};
        assert.notEqual(key72(...args,shapeCtx),key72(...args,ctx));
        assert.equal(shotKey72(...args,shapeCtx),key);
        const shapeFirst=auditFirstHalf(experiment92,fullXi36,fullInit36,shapeCtx);
        const shapeSecond=shapeFirst.firstHalfComplete?audit63(experiment92,fullXi36,fullInit36,shapeFirst.result,shapeCtx):null;
        const shapeAudit=shapeSecond??shapeFirst,variation=variation99(experiment92,shapeAudit);
        assert.ok(variation&&variation.coveredSeconds===5400&&variation.complete);
        assert.equal(variation.complete,shapeAudit.fullMatchComplete);
        assert.equal(variation.sides.for.shots+variation.sides.against.shots,shapeAudit.shotCount);
        if(!variation.complete)assert.ok(shapeAudit.blocker);
        const observed=[...shapeFirst.result.actions,...(shapeSecond?.second.result.actions??[])];
        const recoveries=observed.flatMap(a=>(a.movement?.targets??[]).filter(t=>t.slot==="keeper_shape_recovery").map(t=>({a,t})));
        assert.ok(recoveries.length>0);
        for(const {a,t} of recoveries){
          const player=experiment92.players.find(p=>p.id===t.id);
          assert.ok(player.isKeeper&&a.before.playerId!==t.id);
          const goal=player.side==="for"?0:experiment92.length;
          assert.ok(Math.abs(t.from.y-goal)>16.5&&Math.abs(t.target.y-goal)<Math.abs(t.from.y-goal));
          assert.ok(Math.hypot(t.target.x-t.from.x,t.target.y-t.from.y)<=experiment92.organization.spacing*1.5+1e-8);
          for(const peer of a.movement.targets.filter(q=>q.side===t.side&&q.id!==t.id)){
            assert.ok(Math.hypot(t.target.x-peer.target.x,t.target.y-peer.target.y)>=experiment92.organization.spacing-1e-8);
          }
        }
        for(const side of ["for","against"]){
          const row=variation.sides[side];
          // Preserve the prior bound through the previously audited interval.
          const prefixEnd=n===3?5400:2453.295284951561;
          const prefixDepth=observed.filter(a=>a.before.seconds<prefixEnd).flatMap(a=>(a.movement?.targets??[])
            .filter(t=>t.side===side&&experiment92.players.find(p=>p.id===t.id)?.isKeeper)
            .map(t=>Math.abs(t.from.y-(side==="for"?0:experiment92.length))));
          assert.ok(prefixDepth.length&&Math.max(...prefixDepth)<25);
          assert.ok(row.maximumObservedKeeperDepth<(n===3?25:33)&&row.maximumObservedKeeperDepth<baseline99.sides[side].maximumObservedKeeperDepth);
          assert.ok(row.keeperRecoveryObservations>0&&row.advancedKeeperReceipts<=row.keeperReceipts&&row.keeperReceipts<=row.completedPasses);
          assert.ok(row.longestWithinHalfShotGapSeconds<=2700);
        }
        if(n===5){
          const releases=observed.filter(a=>a.contestPoke?.observedTeammateRelease);
          assert.ok(releases.length>0);
          for(const action of releases){
            const poke=action.contestPoke;
            assert.ok(poke.clearance.length===20&&poke.clearance.every(q=>Number.isFinite(q.margin)&&q.margin>0));
            const witnesses=poke.clearance.filter(q=>q.basis==="nominal_observed_teammate_reach_envelope");
            assert.ok(witnesses.length>0);
            for(const q of witnesses){
              assert.equal(experiment92.players.find(p=>p.id===q.id).side,experiment92.players.find(p=>p.id===poke.actorId).side);
              assert.ok(q.earlyMargin>0&&q.reactionMargin>0&&q.reactionSeconds>0);
            }
            assert.equal(poke.randomDraws,0);
          }
        }
        if(n===3){
          const {createReactiveLocalSpace:space104}=await import("../src/football-matchday-local-space.js");
          const {allocateLocalOrganization:org104}=await import("../src/football-matchday-local-organization.js");
          const {localCapacity:cap104,capacityArrival:arrival104}=await import("../src/football-matchday-local-capacity.js");
          const cfg104={...experiment92,players:experiment92.players.map(p=>p.id==="bh5"?{...p,x:34,y:92}:
            p.id==="d3"?{...p,x:35.4,y:96.1}:p)};
          const enabled={keeperShapeRecovery:true,boxScreenRecovery:true};
          const normal={keeperShapeRecovery:true};
          const current=cfg104.players.map(p=>({...p,at:{x:p.x,y:p.y}}));
          const org=org104(cfg104,current,"bh5",null,null,enabled);
          const witness=org.boxScreen;
          assert.equal(witness.id,"d3");
          assert.equal(witness.basis,"observed_goal_side_screen_target_not_contact");
          assert.equal(org.targets.length,22);
          assert.equal(new Set(org.targets.map(p=>p.id)).size,22);
          const target=org.targets.find(p=>p.id===witness.id);
          assert.equal(target.slot,"box_shot_screen");
          assert.deepEqual(target.from,{x:35.4,y:96.1});
          assert.deepEqual(target.target,{x:34,y:96});
          assert.ok(witness.arrival<=1.5&&Math.abs(witness.arrival-arrival104(cap104(cfg104,target.id),witness.travel))<1e-8);
          assert.ok(org.targets.filter(p=>p.side===target.side&&p.id!==target.id).every(p=>
            Math.hypot(p.target.x-target.target.x,p.target.y-target.target.y)>=org.spacing-1e-8));
          const normalSpace=space104(cfg104,fullXi36,0,6,"bh5",null,null,normal);
          const screenSpace=space104(cfg104,fullXi36,0,6,"bh5",null,null,enabled);
          assert.deepEqual(screenSpace.organization.boxScreen,witness);
          assert.deepEqual(screenSpace.pos("d3",0),target.from);
          assert.deepEqual(screenSpace.pos("d3",2),target.target);
          // An identical later ray is intercepted only after physical motion.
          const from={x:34,y:92},to={x:34,y:105},arrival=2+13/cfg104.model.shotSpeed;
          assert.equal(normalSpace.traceBall("for",from,to,2,arrival,["d1"]),null);
          const hit=screenSpace.traceBall("for",from,to,2,arrival,["d1"]);
          assert.deepEqual(hit.unitIds,["d3"]);
          assert.ok(hit.seconds>2&&hit.seconds<arrival);
          assert.equal(org104(cfg104,current,"bh5",null,null,normal).boxScreen,undefined);
          assert.equal(org104(cfg104,current,"bh5",null,null,{boxScreenRecovery:true}).boxScreen,undefined);
          const mirrored=cfg104.players.map(p=>({...p,side:p.side==="for"?"against":"for",y:cfg104.length-p.y}));
          const mirror=org104({...cfg104,players:mirrored},mirrored.map(p=>({...p,at:{x:p.x,y:p.y}})),"bh5",null,null,enabled);
          assert.equal(mirror.boxScreen.id,witness.id);
          assert.deepEqual(mirror.targets.find(p=>p.id===witness.id).target,{x:34,y:cfg104.length-96});
          const experimentCtx={...shapeCtx,boxScreenRecovery:true};
          assert.notEqual(key72(...args,experimentCtx),key72(...args,shapeCtx));
          assert.equal(shotKey72(...args,experimentCtx),key);
          console.log("V104 opt-in box screen: verified physical interception",hit.seconds);
          // Fotballboka, press_cover_shift/cover: actual 1F–2F–3F roles,
          // two simultaneous reachable support targets, no new draw.
          const positions105={d2:[34,35],d4:[44,30],bh5:[34,37],bh4:[30,30.5],bh3:[39,30.2]};
          const cfg105={...experiment92,players:experiment92.players.map(p=>positions105[p.id]?
            {...p,x:positions105[p.id][0],y:positions105[p.id][1]}:p)};
          const current105=cfg105.players.map(p=>({...p,at:{x:p.x,y:p.y}}));
          const enabled105={keeperShapeRecovery:true,defenceTriangle:true};
          const org105=org104(cfg105,current105,"d2","bh5",null,enabled105);
          const w105=org105.defenceTriangle;
          assert.equal(w105.sourceDetailId,"cover");
          assert.equal(w105.basis,"observed_1f_2f_3f_targets_not_contact");
          assert.deepEqual([w105.first.id,w105.second.id,w105.third.id],["bh5","bh4","bh3"]);
          assert.deepEqual(w105.outlet,{id:"d4",point:{x:44,y:30}});
          assert.equal(org105.targets.length,22);
          assert.equal(new Set(org105.targets.map(p=>p.id)).size,22);
          const three=[w105.first,w105.second,w105.third].map(r=>{
            const q=org105.targets.find(p=>p.id===r.id);
            assert.ok(Math.abs(r.arrival-arrival104(cap104(cfg105,r.id),Math.hypot(q.target.x-q.from.x,q.target.y-q.from.y)))<1e-8);
            return q;
          });
          assert.ok(w105.first.arrival<=2&&Math.max(w105.second.arrival,w105.third.arrival)<=Math.min(2.5,w105.first.arrival+.5));
          assert.equal(three[1].slot,"triangle_cover");assert.equal(three[2].slot,"triangle_outlet_screen");
          assert.ok(three[1].target.x<w105.ball.x&&three[2].target.x>w105.ball.x);
          assert.ok(three.slice(1).every(q=>q.target.y<w105.ball.y));
          for(const q of three)assert.ok(org105.targets.filter(p=>p.side===q.side&&p.id!==q.id)
            .every(p=>Math.hypot(p.target.x-q.target.x,p.target.y-q.target.y)>=org105.spacing-1e-8));
          const normal105=space104(cfg105,fullXi36,0,6,"d2",null,null,normal);
          const space105=space104(cfg105,fullXi36,0,6,"d2",null,null,enabled105);
          assert.deepEqual(space105.organization.defenceTriangle,w105);
          for(const q of three){
            assert.deepEqual(space105.pos(q.id,0),q.from);
            assert.deepEqual(space105.pos(q.id,2),q.target);
          }
          // Isolated passing-lane test excludes 1F, so his contact cannot
          // hide whether 3F's new position closes the observed outlet.
          const passFrom=w105.ball,passTo=w105.outlet.point,passEnd=2+Math.hypot(10,5)/cfg105.model.ballSpeed;
          assert.equal(normal105.traceBall("against",passFrom,passTo,2,passEnd,["bh5"]),null);
          const stopped=space105.traceBall("against",passFrom,passTo,2,passEnd,["bh5"]);
          assert.deepEqual(stopped.unitIds,["bh3"]);
          assert.ok(stopped.seconds>2&&stopped.seconds<passEnd);
          const switched105={...cfg105,players:cfg105.players.map(p=>p.id==="bh5"?{...p,y:33,defendDuty:"screen"}:p)};
          const reassigned=space104(switched105,fullXi36,0,6,"d2",null,null,enabled105);
          assert.equal(reassigned.presser,"bh5");
          assert.equal(reassigned.organization.defenceTriangle.first.id,"bh5");
          assert.equal(space104(switched105,fullXi36,0,6,"d2",null,null,normal).presser,null);
          const noCover105={...switched105,players:switched105.players.map(p=>p.id==="bh3"?{...p,x:54,y:14}:p)};
          const noCoverSpace=space104(noCover105,fullXi36,0,6,"d2",null,null,enabled105);
          assert.equal(noCoverSpace.presser,null);
          assert.equal(noCoverSpace.organization.defenceTriangle,undefined);
          const transition105={choice:"delay",pressId:"bh5",coverId:"bh4"};
          assert.deepEqual(org104(cfg105,current105,"d2","bh5",transition105,enabled105),
            org104(cfg105,current105,"d2","bh5",transition105,normal));
          assert.deepEqual(org104(cfg105,current105.slice().reverse(),"d2","bh5",null,enabled105),org105);
          const mirrored105=cfg105.players.map(p=>({...p,side:p.side==="for"?"against":"for",y:cfg105.length-p.y}));
          const mirror105=org104({...cfg105,players:mirrored105},mirrored105.map(p=>({...p,at:{x:p.x,y:p.y}})),"d2","bh5",null,enabled105);
          assert.equal(mirror105.defenceTriangle.third.id,"bh3");
          assert.deepEqual(mirror105.targets.find(p=>p.id==="bh3").target,{x:39,y:cfg105.length-32.5});
          const triangleCtx={...shapeCtx,defenceTriangle:true};
          assert.notEqual(key72(...args,triangleCtx),key72(...args,shapeCtx));
          assert.equal(shotKey72(...args,triangleCtx),key);
          console.log("V105 Fotballboka cover: verified 1F–2F–3F physical interception",stopped.seconds);
          // Fotballboka: a completed backward or touchline receipt is a
          // signal, never a guarantee of a successful press.
          const {collectivePressCue:cue106,createLocalSpace:static106}=await import("../src/football-matchday-local-space.js");
          const stationary106=cfg=>static106({...cfg,basis:"authored_local_trajectories",players:cfg.players.map(p=>({...p,
            path:[{x:p.x,y:p.y,seconds:0},{x:p.x,y:p.y,seconds:6}]}))},fullXi36,0,6);
          const observed106=stationary106(switched105),receipt106={control:"against",playerId:"d2",seconds:2};
          const pass106=(space,passer,receiver,side,target)=>{
            const geometry=space.evaluatePass(passer,receiver,target,1,2);
            assert.ok(geometry?.receiverReady&&geometry.firstContact===null);
            return {kind:"pass",result:"received",before:{control:side,playerId:passer,seconds:0},
              after:{control:side,playerId:receiver,seconds:2},ballPosition:geometry.target,geometry};
          };
          const back106=pass106(observed106,"d4","d2","against",{x:34,y:35});
          const cue=cue106(switched105,[back106],receipt106);
          assert.equal(cue.sourceDetailId,"v2_collective_trigger");
          assert.deepEqual(cue.signals,["backward_receipt"]);
          assert.equal(cue.passerId,"d4");
          const gated106={...enabled105,pressTriggerRequired:true,collectivePressCue:cue};
          const active106=space104(switched105,fullXi36,2,6,"d2",observed106,null,gated106);
          assert.equal(active106.presser,"bh5");
          assert.equal(active106.organization.defenceTriangle.pressTrigger.returnOutlet,true);
          assert.equal(active106.organization.defenceTriangle.third.id,"bh3");
          const inactive106=space104(switched105,fullXi36,2,6,"d2",observed106,null,{...gated106,collectivePressCue:null});
          assert.equal(inactive106.presser,null);
          assert.equal(inactive106.organization.defenceTriangle,undefined);
          assert.equal(space104(switched105,fullXi36,3,6,"d2",observed106,null,gated106).presser,null);
          const wrongPoint={...cue,receipt:{x:5,y:5}};
          assert.equal(space104(switched105,fullXi36,2,6,"d2",observed106,null,{...gated106,collectivePressCue:wrongPoint}).presser,null);
          const noCoverObserved=stationary106(noCover105);
          assert.equal(space104(noCover105,fullXi36,2,6,"d2",noCoverObserved,null,gated106).presser,null);
          const forward106=pass106(observed106,"d2","d4","against",{x:44,y:30});
          assert.equal(cue106(switched105,[forward106],forward106.after),null);
          assert.equal(cue106(switched105,[{...back106,result:"intercepted_controlled"}],receipt106),null);
          assert.equal(cue106(switched105,[{...back106,geometry:{...back106.geometry,firstContact:{seconds:1.9}}}],receipt106),null);
          assert.equal(cue106(switched105,[back106],{...receipt106,seconds:3}),null);
          assert.equal(cue106(switched105,[back106,{kind:"carry"}],receipt106),null);
          // A separately authored lateral pass ends close to the touchline.
          const wide106={...switched105,players:switched105.players.map(p=>p.id==="d4"?{...p,x:17,y:50}:
            p.id==="d2"?{...p,x:5,y:50}:p)};
          const widePass=pass106(stationary106(wide106),"d4","d2","against",{x:5,y:50});
          assert.deepEqual(cue106(wide106,[widePass],widePass.after).signals,["touchline_receipt"]);
          const triggerCtx={...triangleCtx,collectivePressTriggers:true};
          assert.notEqual(key72(...args,triggerCtx),key72(...args,triangleCtx));
          assert.equal(shotKey72(...args,triggerCtx),key);
          console.log("V106 Fotballboka press triggers: actual receipt, return outlet and readiness gates verified");
          const prepCfg={...switched105,players:switched105.players.map(p=>p.id==="bh5"?{...p,x:20,y:30}:p.id==="bh4"?{...p,x:25,y:29}:p.id==="bh3"?{...p,x:42,y:22}:p)};
          const prepCurrent=prepCfg.players.map(p=>({...p,at:{x:p.x,y:p.y}}));
          const prepAdapt={...gated106,pressShapeAudit:true};
          const prep=org104(prepCfg,prepCurrent,"d2",null,null,prepAdapt);
          const prepNormal=org104(prepCfg,prepCurrent,"d2",null,null,gated106);
          const {pressReadiness:report107,...unchanged107}=prep;
          assert.deepEqual(unchanged107,prepNormal);
          assert.equal(report107.reason,"first_too_far");
          assert.ok(report107.firstArrival>2);
          assert.equal(report107.proposal.basis,"proposed_goal_side_screen_pair_not_executed");
          const pair107=[report107.proposal.near,report107.proposal.depth];
          assert.equal(new Set(pair107.map(q=>q.id)).size,2);
          for(const q of pair107){
            assert.ok(q.arrival<=2+1e-8);
            assert.ok(Math.hypot(q.target.x-q.from.x,q.target.y-q.from.y)<=prep.spacing+1e-8);
            assert.ok(q.target.y<=report107.cue.receipt.y);
          }
          assert.ok(Math.hypot(pair107[0].target.x-pair107[1].target.x,pair107[0].target.y-pair107[1].target.y)>=prep.spacing-1e-8);
          const ready107=space104(switched105,fullXi36,2,6,"d2",observed106,null,prepAdapt);
          assert.equal(ready107.organization.pressReadiness.reason,"ready");
          assert.ok(ready107.organization.pressReadiness.reachablePairCount>0);
          assert.deepEqual(ready107.targets,active106.targets);
          assert.equal(space104(switched105,fullXi36,3,6,"d2",observed106,null,prepAdapt).organization.pressReadiness,undefined);
          const tr107=org104(prepCfg,prepCurrent,"d2","bh5",transition105,prepAdapt);
          assert.equal(tr107.pressReadiness.reason,"transition_priority");
          assert.equal(tr107.pressReadiness.proposal,undefined);
          assert.deepEqual(tr107.targets,org104(prepCfg,prepCurrent,"d2","bh5",transition105,gated106).targets);
          const auditCtx107={...triggerCtx,pressShapeAudit:true};
          assert.notEqual(key72(...args,auditCtx107),key72(...args,triggerCtx));
          assert.equal(shotKey72(...args,auditCtx107),key);
          console.log("V107 press readiness: observed blockers and bounded non-executed proposals, unchanged movement");
          // V108: diagnostics must not change the random stream even outside
          // paired trials. The checkpoint still binds the audit policy.
          for(const paired of [false,true])for(const mixed of [false,true]){
            const noAudit={...triggerCtx,pairedRecyclePressureRolls:paired,mixedShotRolls:mixed};
            const auditOn={...noAudit,pressShapeAudit:true};
            assert.notEqual(key72(...args,auditOn),key72(...args,noAudit));
            const baseShotKey=shotKey72(...args,noAudit),auditShotKey=shotKey72(...args,auditOn);
            assert.equal(auditShotKey,baseShotKey);
            for(let ordinal=1;ordinal<=128;ordinal++){
              assert.equal(roll72(auditShotKey,ordinal,mixed),roll72(baseShotKey,ordinal,mixed));
            }
          }
          console.log("V108 press diagnostic shot stream neutrality in all four RNG modes");
          // V109: pre-cue pair is a diagnosis only; active experiments failed.
          const coords109={d2:[20,36],bh4:[12,32],bh3:[28,27]};
          const cfg109={...experiment92,players:experiment92.players.map(p=>coords109[p.id]?
            {...p,x:coords109[p.id][0],y:coords109[p.id][1]}:p)};
          const current109=cfg109.players.map(p=>({...p,at:{x:p.x,y:p.y}}));
          const audit109={...enabled105,pressTriggerRequired:true,collectivePressCue:null,pressShapeAudit:true,preCuePreparationAudit:true};
          const diagnosed109=org104(cfg109,current109,"d2",null,null,audit109);
          const ordinary109=org104(cfg109,current109,"d2",null,null,{...audit109,preCuePreparationAudit:false});
          const {compactPair:pair109,...unchanged109}=diagnosed109;
          assert.deepEqual(unchanged109,ordinary109);
          assert.equal(pair109.basis,"proposed_bounded_pre_cue_screen_pair_not_executed");
          assert.notEqual(pair109.near.id,pair109.depth.id);
          for(const w of [pair109.near,pair109.depth]){
            assert.deepEqual(w.ordinaryTarget,ordinary109.targets.find(t=>t.id===w.id).target);
            assert.ok(w.gain>=.5&&w.arrival<=2+1e-8);
            const d=Math.hypot(w.from.x-w.proposedTarget.x,w.from.y-w.proposedTarget.y);
            assert.ok(d<=ordinary109.spacing/2+1e-8);
            assert.ok(Math.abs(w.arrival-arrival104(cap104(cfg109,w.id),d))<1e-8);
            assert.ok(w.proposedTarget.y<=pair109.ball.y&&Math.hypot(w.from.x-pair109.ball.x,w.from.y-pair109.ball.y)<=24+1e-8);
            assert.ok(ordinary109.targets.filter(t=>t.side==="for"&&t.id!==pair109.near.id&&t.id!==pair109.depth.id)
              .every(t=>Math.hypot(t.target.x-w.proposedTarget.x,t.target.y-w.proposedTarget.y)>=ordinary109.spacing-1e-8));
          }
          assert.ok(Math.hypot(pair109.near.proposedTarget.x-pair109.depth.proposedTarget.x,pair109.near.proposedTarget.y-pair109.depth.proposedTarget.y)>=ordinary109.spacing-1e-8);
          assert.equal(org104(cfg109,current109,"d2",null,null,{...audit109,pressShapeAudit:false}).compactPair,undefined);
          assert.equal(org104(cfg109,current109,"d2","bh5",transition105,audit109).compactPair,undefined);
          assert.equal(org104(cfg109,current109,"d2",null,null,{...audit109,collectivePressCue:cue}).compactPair,undefined);
          console.log("V109 pre-cue compactness: bounded joint proposal, existing allocation unchanged");




        }
        const weightedCtx={...shapeCtx,distanceWeightedShots:true};
        assert.notEqual(key72(...args,weightedCtx),key72(...args,shapeCtx));
        assert.equal(shotKey72(...args,weightedCtx),key);
        const weightedFirst=auditFirstHalf(experiment92,fullXi36,fullInit36,weightedCtx);
        const weightedSecond=weightedFirst.firstHalfComplete?audit63(experiment92,fullXi36,fullInit36,weightedFirst.result,weightedCtx):null;
        const weighted=weightedSecond??weightedFirst;
        assert.equal(weighted.coveredSeconds,5400);
        assert.equal(weighted.fullMatchComplete,true);
        assert.equal(weighted.blocker,null);
        const shots=[...weightedFirst.result.shots,...(weightedSecond?.second.result.shots??[])];
        assert.equal(shots.length,weighted.shotCount);
        const {auditShotQuality:shotAudit103}=await import("../src/football-matchday-full-match-audit.js");
        const quality103=shotAudit103(experiment92,weighted);
        assert.ok(quality103?.complete&&quality103.coveredSeconds===5400);
        const totals103=Object.values(quality103.sides);
        assert.equal(totals103.reduce((sum,r)=>sum+r.all.shots,0),weighted.shotCount);
        for(const side of ["for","against"]){
          const row=quality103.sides[side],source=shots.filter(s=>s.side===side);
          assert.equal(row.all.goals,weighted.score[side]);
          assert.equal(row.all.shots,row.openPlay.shots+row.penalty.shots);
          assert.equal(row.openPlay.shots,Object.values(row.distance).reduce((sum,r)=>sum+r.shots,0));
          assert.equal(row.all.shots,row.all.goals+row.all.saved+row.all.blocked+row.all.missed);
          assert.equal(row.all.shots,row.all.executionDraws+row.all.initialRayContacts);
          assert.equal(row.all.saved+row.all.blocked,row.all.initialRayContacts+row.all.missRayContacts);
          assert.equal(row.all.executionDraws,source.filter(s=>s.evidence.randomDraws===1).length);
          assert.ok(Math.abs(row.all.drawPriorSum-source.filter(s=>s.evidence.randomDraws===1).reduce((sum,s)=>sum+s.probability,0))<1e-8);
          assert.equal(row.openPlay.unpressuredShots,source.filter(s=>!s.evidence.geometry.penaltyAward&&s.evidence.geometry.nearestDefenderDistance>=4).length);
          assert.equal(row.penalty.shots,0);
          assert.equal(row.distance.from8to14.shots,row.openPlay.shots);
          assert.equal(row.all.initialRayContacts,0);
        }
        assert.equal(shotAudit103(experiment92,{...weighted,score:{...weighted.score,for:weighted.score.for+1}}),null);
        const prefix103=shotAudit103(experiment92,weightedFirst);
        assert.ok(prefix103&&!prefix103.complete&&prefix103.coveredSeconds===2700);
        if(n===3){
          // Small authored ledger exercises contact and penalty categories,
          // including a second trace after a wide miss execution draw.
          const testShot=(i,side,outcome,draw,penalty=false)=>{
            const geometry=penalty?{basis:"nominal_law14_ground_penalty_not_calibrated",
              origin:{x:experiment92.width/2,y:11},penaltyAward:{kind:"penalty_awarded"}}:
              {basis:"simulated_ground_shot_geometry_not_calibrated",origin:{x:experiment92.width/2,y:experiment92.length-18},
                goalDistance:18,openRays:2,totalRays:7,nearestDefenderDistance:3};
            const contacted=["saved","blocked"].includes(outcome);
            geometry.firstContact=contacted?{seconds:i}:null;
            if(contacted&&draw===1)geometry.execution="nominal_wide_miss_ray";
            return {side,status:outcome,resolvedSeconds:i,localShotOrdinal:i,
              evidence:{randomDraws:draw,geometry,duelShot:{side,outcome,quality:penalty ? .75 : .15,scored:outcome==="goal"}}};
          };
          const unitShots=[testShot(1,"for","blocked",0),testShot(2,"for","saved",1),testShot(3,"against","goal",1,true)];
          const unit={basis:"audited_first_half_prefix_not_authoritative_match",coveredSeconds:3,
            firstHalfComplete:false,fullMatchComplete:false,shotCount:3,score:{for:0,against:1},
            result:{terminal:{seconds:3},shots:unitShots,actions:unitShots.map(f=>({kind:"finish",result:f.status,
              localShotOrdinal:f.localShotOrdinal,before:{control:f.side,seconds:f.resolvedSeconds-1},after:{seconds:f.resolvedSeconds}}))}};
          const measured=shotAudit103(experiment92,unit);
          assert.equal(measured.sides.for.all.initialRayContacts,1);
          assert.equal(measured.sides.for.all.missRayContacts,1);
          assert.equal(measured.sides.for.distance.from14to20.shots,2);
          assert.equal(measured.sides.against.penalty.goals,1);
          assert.equal(measured.sides.against.penalty.drawPriorSum,.75);
          assert.equal(measured.sides.against.openPlay.conversion,null);
          unitShots[2].evidence.randomDraws=0;
          assert.equal(shotAudit103(experiment92,unit),null);
        }
        console.log("V103 shot quality diagnostic",name,JSON.stringify(quality103));
        const {collectivePressCue:actualCue106}=await import("../src/football-matchday-local-space.js");
        const acts106=[...weightedFirst.result.actions,...(weightedSecond?.second.result.actions??[])];
        const actualCues106=acts106.map(a=>actualCue106(experiment92,[a],a.after)).filter(Boolean);
        assert.ok(actualCues106.length>0);
        assert.ok(actualCues106.some(c=>c.signals.includes("backward_receipt")));
        assert.ok(actualCues106.some(c=>c.signals.includes("touchline_receipt")));
        assert.ok(acts106.every(a=>!a.movement?.organization?.defenceTriangle?.pressTrigger));
        console.log("V106 completed-pass signals in unchanged baseline",name,actualCues106.length);
        const weightedShots=shots.filter(s=>s.evidence.geometry.distancePrior);
        assert.ok(weightedShots.length>0);
        for(const shot of weightedShots){
          const g=shot.evidence.geometry,p=g.distancePrior;
          assert.ok(p.weight>0&&p.weight<=1&&Math.abs(p.weight-1/(1+(g.goalDistance/14)**2))<1e-8);
          assert.equal(g.quality,Math.round(Math.max(.03,Math.min(.65,p.baseQuality*p.weight))*100)/100);
          assert.ok(g.quality<=p.baseQuality);
        }
        if(n===3){
          assert.equal(weighted.fullMatchComplete,true);
          assert.ok(weighted.shotCount<shapeAudit.shotCount);
        }
        if(n===5){
          const actions=[...weightedFirst.result.actions,...(weightedSecond?.second.result.actions??[])];
          const crowded=actions.flatMap(a=>(a.movement?.targets??[]).filter(t=>t.slot==="screen_crowd_recovery").map(t=>({a,t})));
          assert.ok(crowded.length>0);
          for(const {a,t} of crowded){
            assert.equal(t.duty,"screen");
            assert.ok(Math.hypot(t.target.x-t.from.x,t.target.y-t.from.y)<=5*experiment92.organization.spacing+1e-8);
            assert.ok(t.target.x>=0&&t.target.x<=experiment92.width&&t.target.y>=0&&t.target.y<=experiment92.length);
            for(const peer of a.movement.targets.filter(q=>q.id!==t.id&&q.side===t.side)){
              assert.ok(Math.hypot(peer.target.x-t.target.x,peer.target.y-t.target.y)>=experiment92.organization.spacing-1e-8);
            }
          }
          const k=actions.findIndex(a=>a.contestPoke?.dualBoundaryRelease);
          assert.ok(k>=0);
          const a=actions[k],p=a.contestPoke,b=a.boundary;
          assert.equal(a.after.control,"loose");
          assert.equal(b.basis,"whole_ball_goal_line_clear_poke");
          assert.ok(b.outside.y < -b.ballRadius);
          assert.equal(b.lastTouch.id,p.actorId);
          assert.equal(b.seconds,a.after.seconds);
          assert.equal(p.randomDraws,0);
          assert.ok(p.clearance.length===21&&p.clearance.every(q=>Number.isFinite(q.margin)&&q.margin>0));
          const close=p.clearance.filter(q=>q.basis==="nominal_dual_tackle_separation");
          assert.equal(close.length,2);
          for(const q of close){
            assert.ok(p.dualBoundaryRelease.rivalIds.includes(q.id)&&q.radialSpeed>q.maxRunningSpeed);
          }
          const w=b.adjacentLineWitness;
          assert.ok(w.minimum>=0&&w.maximum<=w.limit);
          assert.equal(actions[k+1].kind,"goal_kick");
          assert.equal(actions[k+1].after.control,b.defendingSide);
          assert.ok(actions[k+1].geometry.clearance.every(q=>q.margin>0));
          const release=actions.find(a=>a.contestPoke?.opposedGroundClearance);
          assert.ok(release);
          const ground=release.contestPoke,e=ground.opposedGroundClearance;
          assert.equal(ground.randomDraws,0);
          assert.equal(ground.speed,experiment92.model.ballSpeed);
          const dt=ground.endSeconds-ground.startSeconds;
          const dx=ground.target.x-ground.origin.x,dy=ground.target.y-ground.origin.y,D=Math.hypot(dx,dy);
          assert.ok(dt>0&&dt<=1&&Math.abs(D-ground.speed*dt)<1e-8);
          assert.ok(ground.target.x>.11&&ground.target.x<experiment92.width-.11&&ground.target.y>.11&&ground.target.y<experiment92.length-.11);
          assert.equal(ground.clearance.length,21);
          assert.ok(ground.clearance.every(q=>Number.isFinite(q.margin)&&q.margin>0));
          const rivals=ground.clearance.filter(q=>q.basis==="nominal_opposed_clearance_reaction_envelope");
          assert.equal(rivals.length,2);
          const rad=e.approaches.map(q=>({x:(ground.origin.x-q.from.x)/q.distance,y:(ground.origin.y-q.from.y)/q.distance}));
          assert.ok(rad[0].x*rad[1].x+rad[0].y*rad[1].y<-.7);
          for(const q of rivals){
            const approach=e.approaches.find(p=>p.id===q.id);
            assert.ok(approach.distance>.05&&approach.distance<=experiment92.receiveRadius+1e-8);
            assert.ok(q.projection>0&&q.reactionSeconds>0&&q.reactionSeconds<=dt&&q.rate>q.speedCap);
            const x=ground.origin.x+dx/D*ground.speed*q.reactionSeconds-approach.from.x;
            const y=ground.origin.y+dy/D*ground.speed*q.reactionSeconds-approach.from.y;
            assert.ok(Math.abs(Math.hypot(x,y)-experiment92.receiveRadius-q.margin)<1e-8);
          }
          // The original touch remains a loose release. The subsequent
          // independent race can award control to the opposite side.
          assert.equal(release.result,"controlled_recovery");
          assert.ok(release.after.seconds>ground.endSeconds);
          assert.notEqual(release.after.control,experiment92.players.find(p=>p.id===ground.actorId).side);
          assert.ok(release.candidates.some(q=>q.id===release.after.playerId));
        }
        if(!weighted.fullMatchComplete)assert.ok(weighted.blocker);
        console.log("V102 distance weighted experiment",name,weighted.coveredSeconds,weighted.shotCount,weighted.score,weighted.blocker);
        console.log("V99 keeper recovery experiment",name,JSON.stringify({baseline:baseline99,trial:variation,blocker:shapeAudit.blocker}));
        console.log("V98 mixed shot sample",name,audit.coveredSeconds,audit.shotCount,audit.score,audit.blocker);
      }
      // V117: broaden the press-readiness regression beyond the two
      // earlier weighted samples. This is a deterministic diagnostic
      // matrix, never an activation of the proposed movement targets.
      const pressMatrix117=[];
      for(const n of [1,2,3,4,5,6,7,8]){
        const name="v93-paired-"+n;
        const context={...direct37,eventId:name,continuitySeed:name,pairedRecyclePressureRolls:true,mixedShotRolls:true,
          keeperShapeRecovery:true,defenceTriangle:true,collectivePressTriggers:true,pressShapeAudit:true,distanceWeightedShots:true};
        const first=auditFirstHalf(experiment92,fullXi36,fullInit36,context);
        assert.ok(first);
        const match=first.firstHalfComplete?audit63(experiment92,fullXi36,fullInit36,first.result,context):null;
        if(first.firstHalfComplete)assert.ok(match);
        const audit=match??first,result=match?.second.result??first.result;
        const actions=[...first.result.actions,...(match?.second.result.actions??[])];
        const complete=audit.fullMatchComplete===true;
        assert.equal(audit.coveredSeconds,result.terminal.seconds);
        assert.equal(complete,audit.coveredSeconds===5400);
        assert.equal(audit.shotCount,(first.result.shots?.length??0)+(match?.second.result.shots?.length??0));
        if([1,2,3,5,6].includes(n))assert.ok(complete,"previously completed press diagnostic "+name);
        if(!complete)assert.ok(audit.blocker,"partial result must retain its blocker");
        if(n===1)assert.ok(actions.some(a=>a.pressureAdaptation?.basis==="nominal_witnessed_shield_quick_release"));
        if(n===2){
          assert.ok(actions.some(a=>a.geometry?.selection?.compactCornerOutlet));
          assert.equal(actions.at(-1).geometry?.basis,"simulated_verified_shielded_receipt_closing_protection");
        }
        const pairs=actions.filter(a=>a.movement?.organization?.compactPair);
        assert.ok(pairs.every(a=>a.movement.organization.compactPair.basis==="proposed_bounded_pre_cue_screen_pair_not_executed"));
        const traps=actions.filter(a=>a.movement?.organization?.defenceTriangle?.pressTrigger);
        pressMatrix117.push({name,complete,coveredSeconds:audit.coveredSeconds,actions:actions.length,shots:audit.shotCount,
          proposals:pairs.length,observedPressTriggers:traps.length,blocker:complete?null:audit.blocker});
      }
      console.log("V117 eight-seed press diagnostic matrix",JSON.stringify(pressMatrix117));
      if(process.env.GITHUB_STEP_SUMMARY){
        const {appendFileSync}=await import("node:fs");
        appendFileSync(process.env.GITHUB_STEP_SUMMARY,
          "\n### V93 additional contexts\n\nMatch | Played (s) | Shots in played interval | Stop\n---|---:|---:|---\n"+rows93.join("\n")+"\n"+
          "\n### V117 press-readiness diagnostics (no active pre-cue movements)\n\nSample | Played (s) | Shots | Proposals | Observed press triggers | Stop\n---|---:|---:|---:|---:|---\n"+
          pressMatrix117.map(q=>[q.name,q.coveredSeconds,q.shots,q.proposals,q.observedPressTriggers,q.blocker??"complete"].join(" | ")).join("\n")+"\n");
      }




      console.log("V63 audited two-half prefix:",match63.coveredSeconds,"seconds,",match63.first.result.actions.length+match63.second.result.actions.length,"actions,",match63.blocker,JSON.stringify({score:match63.score,xg:match63.xg,shotCount:match63.shotCount,secondTerminal:match63.second.result.terminal,positions:match63.second.result.terminalPositions,fatigue:match63.fatigue.players,actions:match63.second.result.actions.slice(-4)}));

      console.log("V52 terminal diagnostic:",JSON.stringify({terminal:audit37.result.terminal,positions:audit37.result.terminalPositions,
        fatigue:audit37.result.fatigue?.players,actions:audit37.result.actions.slice(-4).map(a=>({kind:a.kind,before:a.before,after:a.after,
        result:a.result,ballPosition:a.ballPosition,candidates:a.candidates,contestPoke:a.contestPoke,contestResolution:a.contestResolution,geometry:a.geometry}))}));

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
// FM 7.7: pre-match simulated motivation never changes the tactical profile.
{
 const lineup=Array.from({length:11},(_,i)=>({playerId:"mot-"+i}));
 const conditions=lineup.map(p=>({...p,load:20,injury:null}));
 const history=(minutes,count=3)=>lineup.flatMap(p=>Array.from({length:count},(_,i)=>({playerId:p.playerId,matchId:"mot-match-"+i,date:{season:1,week:i+1,day:7},minutes})));
 const low={motivationHistory:history(0),threads:[],playerPromises:[]};
 const high={...low,motivationHistory:history(90)};
 const a=summarizeMatchMotivation(low,lineup,conditions,1,4),b=summarizeMatchMotivation(high,lineup,conditions,1,4);
 check("motivasjonsgrunnlag krever seks observerte startere",summarizeMatchMotivation({...low,motivationHistory:low.motivationHistory.filter(r=>lineup.slice(0,5).some(p=>p.playerId===r.playerId))},lineup,conditions,1,4).modifier===0);
 check("udokumentert motivasjon er nøytral",summarizeMatchMotivation({},lineup,conditions,1,4).modifier===0);
 check("tre tidligere kamper kreves per spiller",summarizeMatchMotivation({...low,motivationHistory:history(0,2)},lineup,conditions,1,4).observed===0);
 check("ufullstendig lag gir ingen motivasjonsfaktor",summarizeMatchMotivation(high,lineup.slice(0,10),conditions,1,4).modifier===0);
 check("duplikat spiller avvises",summarizeMatchMotivation(high,[...lineup.slice(0,10),lineup[0]],conditions,1,4).modifier===0);
 check("høyere spilletid kan forbedre arbeidsmotivasjonen",a.observed===11&&b.observed===11&&a.modifier<=b.modifier);
 check("motivasjonsfaktor begrenses til to styrkepoeng",Math.abs(a.modifier)<=2&&Math.abs(b.modifier)<=2);
 const lowTrust=conditions.map(p=>({...p,workloadTrust:0}));
 const neutralTrust=conditions.map(p=>({...p,workloadTrust:75}));
 const highTrust=conditions.map(p=>({...p,workloadTrust:100}));
 check("eldre lagring uten belastningstillit er nøytral",JSON.stringify(summarizeMatchMotivation(high,lineup,neutralTrust,1,4))===JSON.stringify(b));
 check("samme fysiske tilstand men lav tillit gir svakere motivasjon",summarizeMatchMotivation(high,lineup,lowTrust,1,4).modifier < b.modifier);
 check("høy tillit gir ikke dårligere motivasjon enn nøytral",summarizeMatchMotivation(high,lineup,highTrust,1,4).modifier>=b.modifier);
 check("arbeidstillit uten kamphistorikk gir ingen bonus",summarizeMatchMotivation({},lineup,highTrust,1,4).modifier===0);
 check("sterk tillit omgår ikke fysisk belastning",summarizeMatchMotivation(high,lineup,[{...highTrust[0],load:70},...highTrust.slice(1)],1,4).modifier<=0);
 check("arbeidstillit er begrenset ved korrupte tall",JSON.stringify(summarizeMatchMotivation(high,lineup,lowTrust.map(p=>({...p,workloadTrust:-999})),1,4))===JSON.stringify(summarizeMatchMotivation(high,lineup,lowTrust,1,4)));
 check("arbeidstillit erstatter ikke oppdatert sesonggrunnlag",summarizeMatchMotivation(high,lineup,lowTrust,2,4).modifier===0);
 check("ingen fysisk tilstand eller historikk muteres",JSON.stringify(conditions)===JSON.stringify(lineup.map(p=>({...p,load:20,injury:null}))));
 check("høy belastning blokkerer positiv faktor",summarizeMatchMotivation(high,lineup,[{...conditions[0],load:70},...conditions.slice(1)],1,4).modifier<=0);
 check("skade blokkerer positiv faktor",summarizeMatchMotivation(high,lineup,[{...conditions[0],injury:{weeksOut:2}},...conditions.slice(1)],1,4).modifier<=0);
 check("manglende fysisk tilstand blokkerer positiv faktor",summarizeMatchMotivation(high,lineup,conditions.slice(1),1,4).modifier<=0);
 check("annen sesong gir ikke historisk motivasjonsbonus",summarizeMatchMotivation(high,lineup,conditions,2,4).modifier===0);
 check("fremtidig kamp gir ikke tilbakevirkende motivasjon",JSON.stringify(summarizeMatchMotivation({...low,motivationHistory:[...low.motivationHistory,...history(90).map(r=>({...r,matchId:r.matchId+"future",date:{...r.date,week:4}}))]},lineup,conditions,1,4))===JSON.stringify(a));
 const input={teamFit:strongFit,formation:wmFormation,activeClassifications:[]};
 const base=calculateMatchStrength(input),plus=calculateMatchStrength({...input,motivationModifier:100}),minus=calculateMatchStrength({...input,motivationModifier:-100});
 check("kampstyrkemotoren klamper positiv og negativ faktor",plus.finalStrength===base.finalStrength+2&&minus.finalStrength===base.finalStrength-2);
 check("taktisk profil forblir identisk",JSON.stringify(base.tacticalProfile)===JSON.stringify(plus.tacticalProfile)&&JSON.stringify(base.tacticalProfile)===JSON.stringify(minus.tacticalProfile));
 check("nøytral faktor bevarer tidligere snapshot",JSON.stringify(calculateMatchStrength({...input,motivationModifier:0}))===JSON.stringify(base));
 check("slitasjestraff kan ikke kompenseres med motivasjonsbonus",JSON.stringify(calculateMatchStrength({...input,conditionPenalty:3,motivationModifier:2}))===JSON.stringify(calculateMatchStrength({...input,conditionPenalty:3})));
 check("ufullstendig lag får ikke motivasjonsbonus i kampstyrkemotoren",JSON.stringify(calculateMatchStrength({...input,teamFit:{...strongFit,completeCount:10},motivationModifier:2}))===JSON.stringify(calculateMatchStrength({...input,teamFit:{...strongFit,completeCount:10}})));
 const sessionInput={...input,tactic,coachContext:strongCoach,opponent:pickOpponentProfile(1)};
 const motNeutralSession=createMatchdaySession(sessionInput),motBoostedSession=createMatchdaySession({...sessionInput,motivationModifier:2});
 check("kampstart fryser motivasjonsfaktoren i eksisterende snapshot",motBoostedSession.strengthSnapshot.modifiers.motivationModifier===2&&motBoostedSession.strengthSnapshot.finalStrength===motNeutralSession.strengthSnapshot.finalStrength+2);
 check("motivasjonssnapshot bevares ved JSON-lagring",JSON.parse(JSON.stringify(motBoostedSession)).strengthSnapshot.modifiers.motivationModifier===2);
}
// FM 7.9.2: full generic clock regression; paired phase-specific random streams.
{
 const baseInput={teamFit:strongFit,formation:wmFormation,tactic,coachContext:strongCoach,activeClassifications:[]};
 const withRng=(seed,fn)=>{const original=Math.random;let x=seed>>>0;Math.random=()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296};try{return fn()}finally{Math.random=original}};
 const play=(round,modifier)=>{
  let session=withRng(round,()=>createMatchdaySession({...baseInput,opponent:pickOpponentProfile((round-1)%5),motivationModifier:modifier}));
  session.id="sporting-calibration-"+round;
  for(let segment=0;segment<session.events.length+1;segment++){
   const previous=session.timeline.length;
   session=withRng(round*1000+segment,()=>advanceMatchClock(session));
   if(session.timeline.length!==previous+1)throw Error("Clock did not advance");
  }
  const result=withRng(round+100,()=>finalizeMatchdaySession(session));
  return {score:result.score,xg:result.expectedGoals,periods:session.timeline.length,observedScore:session.score};
 };
 let wins=0,neutralWins=0;
 for(let round=1;round<=30;round++){
  const a=play(round,0),repeat=play(round,0),b=play(round,-2);
  check("kalibreringsrunde "+round+" reproduserer hele generiske kampklokken",JSON.stringify(a)===JSON.stringify(repeat));
  check("kalibreringsrunde "+round+" beholder faktisk sluttstilling",JSON.stringify(b.score)===JSON.stringify(b.observedScore)&&b.periods===4);
  wins+=b.score.for>b.score.against?1:0;neutralWins+=a.score.for>a.score.against?1:0;
 }
 console.log("FM 7.9.2 generic clock wins "+JSON.stringify({neutralWins,wins}));
}
process.exit(failures === 0 ? 0 : 1);
