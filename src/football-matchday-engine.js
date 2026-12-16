import { liveContactInjuryCandidate } from "./football-contact-injuries.js";
import { discardInvalidIndividualMarking, summarizeIndividualMarkingReview, individualMarkingPeriodAudit, summarizeIndividualMarkingInstructions } from "./football-individual-marking.js";
export { activeIndividualMarking, applyIndividualMarking, individualMarkingOptions } from "./football-individual-marking.js";
import { createOpponentFixtureIdentity, readOpponentFixtureIdentity } from "./football-opponent-identity.js";
import { buildMatchClockSchedule, nextMatchClockBlock } from "./football-match-clock-schedule.js";
import { allocateOpenPlayXg } from "./football-match-clock-xg.js";
import { openPlayChanceBudget } from "./football-match-clock-chances.js";
import { resolvePhaseResponsibilities } from "./football-matchday-phase-responsibilities.js";
export { applyPhaseResponsibilityPlan, resolveActivePhaseResponsibilities } from "./football-matchday-phase-responsibilities.js";
import { validFinishingDuel, resolveFinishingDuel, createDuelChance } from "./football-matchday-finishing-duel.js";
import { validPenaltyScenario, resolvePenaltyPhase, createPenaltyChance } from "./football-matchday-penalty.js";
import { validOwnFreeKickScenario, resolveOwnFreeKick, annotateOwnFreeKickChances } from "./football-matchday-own-free-kick.js";
import { validRestartScenario, resolveRestartPhase } from "./football-matchday-restart-rules.js";
import { validOwnCornerScenario, resolveOwnCorner, annotateOwnCornerChances } from "./football-matchday-own-corner.js";
import { createLineupSnapshot, attributeGoal, createMatchPlayerStats, sourcedRecoverySkillsForPlayer, sourcedDefensiveReactionSkillsForPlayer, sourcedCreativeSkillsForPlayer, sourcedAerialSkillsForPlayer, sourcedHoldUpSkillsForPlayer, sourcedReceivingSkillsForPlayer } from "./football-player-stats.js";
import { liveInjuryCandidate, conditionFor } from "./football-player-condition.js";
import { applySubstitution, availableSubstitutions, rankSubstitutionsForSlot, applyUnreplacedInjuryWithdrawal, fillEmergencyVacancy, aggregateSourcedMetricBonuses, createBenchSnapshot, playedPlayersFor, sourcedMetricBonusesForAssignment } from "./football-substitutions.js";
import { evaluateTrainingDecisionSupport } from "./football-training-week.js";
import { buildMatchExplanation } from "./football-match-explanation-engine.js";
import { evaluateHistoricalOpponentMatchup } from "./football-historical-opponent-profiles.js";
import { annotatePeriodTacticalChances } from "./football-tactical-match-moments.js";
import { previewHighPressBuildUp, resolveHighPressBuildUp, annotateHighPressBuildUpChances, highPressPhaseRoll, previewLeagueReturn, previewCentralBuildUpWindow } from "./football-matchday-high-press-v6.js";
import { resolveTurnoverTransition } from "./football-matchday-turnover-v6.js";
import { resolveCompactBlockAttack, annotateCompactBlockChances } from "./football-matchday-compact-block-v6.js";
import { resolveOwnPressAgainstOpponent, annotateOwnPressChances, getManagerPressCounterOptions } from "./football-matchday-own-press-v6.js";
import { resolveGameControlPhase, annotateGameControlChances } from "./football-matchday-control-v6.js";
import { resolveAuthoredSequencePeriod, annotateAuthoredSequenceChances, resolveOpponentRunSequence, resolveOpponentSwitchCrossSequence, annotateOpponentRunChances, resolveOpponentZonalShift, annotateOpponentZonalShiftChances, resolveOpponentRehearsedOutlet, annotateOpponentRehearsedOutletChances, resolveOpponentDirectSecondBall, annotateOpponentDirectSecondBallChances, resolveOpponentSetPiece, annotateOpponentSetPieceChances, annotateOpponentCreativeAttackChances, resolveOpponentFullbackOverlap, annotateOpponentFullbackOverlapChances, annotateOpponentShortCombinationChances, resolveOpponentThreeSpaceCombination, annotateOpponentThreeSpaceChances, resolveOpponentSelectiveTransition, annotateOpponentSelectiveTransitionChances, resolveOpponentWingbackPin, annotateOpponentWingbackPinChances } from "./football-matchday-sequence-v8.js";
import {
  applyOpponentAdjustment,
  createPlanChange,
  deriveOpponentAdjustment,
  evaluatePlanVsOpponent,
  readGameState
} from "./football-match-plan.js";
import { buildTacticalKnowledgeFeedback } from "./football-tactical-knowledge.js";
import { resolveTacticalPossession, summarizeTacticalPossessions, resolveTacticalSpace } from "./football-matchday-tactical-possession.js";
import { resolvePeriodSpaceRegister } from "./football-matchday-space-register.js";
import { resolvePeriodSpaceEvaluation } from "./football-matchday-space-evaluation.js";
import { resolveLocalBallEpisode } from "./football-matchday-ball-handoff.js";
import { resolveLeagueLocalPilot } from "./football-matchday-league-local-pilot.js";

// HG Football Manager — Matchday Engine (v1)
//
// Enkel Kampdag v1 som tester det valgte HISTORISKE systemet, ikke bare en
// generisk lagscore. Motoren tar lagets teamFit (med historisk formasjonsfit og
// badgeeffekter allerede innbakt), den valgte hgFootball-formasjonen og en enkel
// standardmotstander, og produserer ett kampresultat med xG, utfall og analyse.
//
// Designprinsipper:
//   - Ren modul: ingen DOM, ingen fetch, ingen localStorage, ingen app-state.
//     Alt utledes fra inn-argumentene. app.js gjør all lasting/lagring/visning.
//   - Bygger PÅ eksisterende motorer i stedet for å duplisere dem: teamFit er
//     allerede justert av fitmotor → historisk formasjonsfit → badgeeffekter.
//     Kampmotoren legger kun et tynt kamplag oppå (xG, terningkast, utfall).
//   - Historisk formasjonsfit og matchEngineEffects brukes som SMÅ tendenser, ikke
//     som hovedscore. Lagets teamScore er fortsatt grunnlaget.
//   - Endrer ikke unlocks, spillerfilter, badgeeffektmotor, fitmotor eller
//     KFUM/Bislett-regler. Ingen serie, tabell, sesong, livekamp, skader osv.

function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
}

function clampRange(value, min, max) {
  return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
}

function num(value) {
  return Number.isFinite(Number(value)) ? Number(value) : 0;
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

// 0-100-metrikk normalisert til -1..1 rundt midten (50). Brukes til å la sterke
// metrikker gi en liten xG-bonus og svake metrikker en liten reduksjon.
function metricBalance(score) {
  return (clamp(score) - 50) / 50;
}

// Gjennomsnitt av en formasjons matchEngineEffects (0-10). Returnerer null hvis
// formasjonen ikke har effekter, slik at de ikke teller med som tendens.
function averageEffects(effects) {
  if (!effects || typeof effects !== "object") {
    return null;
  }

  const values = Object.values(effects)
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value));

  if (values.length === 0) {
    return null;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

// Har laget noen aktive badgeeffekter? badgeEffects er et flatt objekt
// metric -> bonus der positive verdier betyr en aktiv effekt.
function hasBadgeAdvantage(badgeEffects) {
  return Boolean(
    badgeEffects &&
      typeof badgeEffects === "object" &&
      Object.values(badgeEffects).some((amount) => Number(amount) > 0)
  );
}

// Standardmotstander for Kampdag v1. En balansert «gjennomsnittsmotstander» slik
// at kampbildet i hovedsak avhenger av lagets eget system og oppsett.
export function createDefaultOpponent() {
  return {
    id: "balanced_opponent_v1",
    name: "Balansert motstander",
    strength: 72,
    style: "balanced",
    pressResistance: 70,
    defensiveStructure: 70,
    transitionThreat: 70,
    chanceConversion: 70
  };
}

// Beregner lagets samlede kampstyrke (0-100) for det valgte systemet.
//
// Grunnlaget er teamFit.teamScore (som allerede inkluderer historisk
// formasjonsfit og badgeeffekter). Oppå det:
//   - ufullstendig lag gir tydelig penalty,
//   - historisk formasjonsfit gir en liten bonus/penalty,
//   - matchEngineEffects gir kun en liten tendens,
//   - aktive lagklasser gir en liten bonus.
export function calculateMatchStrength({ teamFit, formation, activeClassifications, formationMatchup, roleFamiliarityBonus, conditionPenalty, weaknessWorkBonus, motivationModifier } = {}) {
  const fit = teamFit || {};
  const metrics = fit.metrics || {};
  const completeCount = num(fit.completeCount);
  const totalSlots = num(fit.totalSlots) || 11;
  const baseTeamScore = clamp(num(fit.teamScore));

  const historical = fit.historicalFormationFit || {};
  const effects = formation?.matchEngineEffects;

  // Aggregert metrikkbilde som kampsimuleringen leser. Henter de badge-/historisk
  // justerte metrikkene fra teamFit, ikke rå rolleverdier.
  const tacticalProfile = {
    teamScore: baseTeamScore,
    completeCount,
    totalSlots,
    balanceScore: clamp(num(metrics.balanceScore)),
    widthScore: clamp(num(metrics.widthScore)),
    depthScore: clamp(num(metrics.depthScore)),
    buildUpScore: clamp(num(metrics.buildUpScore)),
    pressScore: clamp(num(metrics.pressScore)),
    restDefenseScore: clamp(num(metrics.restDefenseScore)),
    relationshipScore: clamp(num(fit.relationships?.relationshipScore))
  };

  // Historisk identitet, kun for visning/analyse i kampbildet.
  const formationProfile = {
    id: formation?.id || null,
    name: formation?.name || "Ukjent formasjon",
    baseShape: formation?.baseShape || "",
    eraName: formation?.eraName || "",
    tacticalSchool: formation?.tacticalSchool || "",
    tacticalDifficulty: formation?.tacticalDifficulty || "",
    principles: asArray(formation?.principles),
    strengths: asArray(formation?.strengths),
    weaknesses: asArray(formation?.weaknesses)
  };

  const missing = Math.max(0, totalSlots - completeCount);

  // Uten en eneste komplett spiller finnes det ikke noe lag å spille med.
  if (completeCount === 0) {
    return {
      finalStrength: 0,
      baseTeamScore,
      tacticalProfile,
      formationProfile,
      modifiers: {
        incompletePenalty: 0,
        historicalModifier: 0,
        matchEngineTendency: 0,
        matchupTendency: 0,
        classificationBonus: 0,
        roleFamiliarityBonus: 0,
        weaknessWorkBonus: 0,
        fatiguePenalty: 0,
        missing
      }
    };
  }

  // Ufullstendig lag gir tydelig penalty, skalert med antall tomme plasser.
  const incompletePenalty = missing > 0 ? Math.min(45, 6 + missing * 5) : 0;

  // Liten historisk modifier: bonus/penalty fra historisk formasjonsfit pluss et
  // forsiktig dytt fra historicalScore rundt nøytrale 60.
  const historicalBonus = num(historical.historicalBonus);
  const historicalPenalty = num(historical.historicalPenalty);
  const historicalScore = num(historical.historicalScore);
  const historicalModifier = clampRange(
    historicalBonus - historicalPenalty + (historicalScore - 60) * 0.06,
    -10,
    10
  );

  // matchEngineEffects (0-10) gir kun en liten tendens, aldri hovedscore.
  const effectAverage = averageEffects(effects);
  const matchEngineTendency =
    effectAverage === null ? 0 : clampRange((effectAverage - 5) * 0.8, -4, 4);

  // Aktive lagklasser gir en liten identitetsbonus (maks +4).
  const classificationBonus = Math.min(4, asArray(activeClassifications).length);

  // Formasjons-matchup mot motstanderens spillestil gir KUN en liten tendens
  // (aldri hovedscore): gunstig matchup løfter litt, risikabel trekker litt ned.
  // Dette belønner å lese den konkrete matchupen – ikke en universelt «beste»
  // formasjon. Skala holdes på linje med de andre tendensene (±5).
  const matchupScore = formationMatchup ? num(formationMatchup.score) : 0;
  const matchupTendency = clampRange(matchupScore * 1.5, -5, 5);

  // Rolle-fortrolighet (Role Familiarity Engine v1): kontinuitet i rollene gir en
  // liten, klampet identitetsbonus (maks +5), på linje med lagklassebonusen.
  // Beregnes utenfor fit-motoren og mates inn additivt — den avgjør aldri et
  // utfall alene.
  const familiarityBonus = clampRange(num(roleFamiliarityBonus), 0, 5);

  // Slitasje (Player Condition v1): en tropp som er kjørt hardt leverer mindre.
  // Trekket er lite og klampet (maks −6) — det avgjør aldri en kamp alene, men
  // det gjør rotasjon til en ekte avveining i stedet for noe du kan la være.
  // Dette sier ingenting om spillerne: det sier hvordan de er brukt.
  const fatiguePenalty = clampRange(num(conditionPenalty), 0, 6);

  // Svake sider (Player Weaknesses v1): alle spillere har dem. Har manageren
  // jobbet med en av dem OG satt spilleren i rollen som krever nettopp det,
  // betaler arbeidet — lite og klampet (maks +4). Har han trent noe han ikke
  // bruker, er dette null. Bonusen sier ingenting om spillerens klasse; den
  // sier at treneren har åpnet en dør og gått gjennom den.
  const weaknessBonus = clampRange(num(weaknessWorkBonus), 0, 4);

  const motivation = missing === 0 && completeCount === 11 && totalSlots === 11 && Number.isFinite(motivationModifier)
    ? clampRange(Math.round(motivationModifier), -2, fatiguePenalty > 0 ? 0 : 2) : 0;
  let finalStrength = baseTeamScore;
  finalStrength -= fatiguePenalty;
  finalStrength -= incompletePenalty;
  finalStrength += historicalModifier;
  finalStrength += matchEngineTendency;
  finalStrength += matchupTendency;
  finalStrength += classificationBonus;
  finalStrength += familiarityBonus;
  finalStrength += weaknessBonus;
  finalStrength += motivation;
  finalStrength = clamp(Math.round(finalStrength));

  return {
    finalStrength,
    baseTeamScore,
    tacticalProfile,
    formationProfile,
    modifiers: {
      incompletePenalty: Math.round(incompletePenalty),
      historicalModifier: Math.round(historicalModifier * 10) / 10,
      matchEngineTendency: Math.round(matchEngineTendency * 10) / 10,
      matchupTendency: Math.round(matchupTendency * 10) / 10,
      classificationBonus,
      roleFamiliarityBonus: familiarityBonus,
      weaknessWorkBonus: weaknessBonus,
      ...(motivation !== 0 ? { motivationModifier: motivation } : {}),
      fatiguePenalty,
      missing
    }
  };
}

// Enkel terningkast-modell for mål ut fra forventede mål (xG).
//   - bunnen er heltallsdelen av xG,
//   - desimaldelen er sjansen for +1 mål,
//   - litt ekstra sjanse for et bonusmål når xG er høy (> 1.6),
//   - klampes til 0-6 for å holde resultatene realistiske.
function rollGoals(xg, rng = Math.random) {
  const safeXg = clampRange(num(xg), 0, 6);
  let goals = Math.floor(safeXg);
  const fractional = safeXg - goals;

  if (rng() < fractional) {
    goals += 1;
  }

  if (safeXg > 1.6 && rng() < 0.18) {
    goals += 1;
  }

  return Math.max(0, Math.min(6, goals));
}

// Bygger inntil 6 analysepunkter for kampen, basert på lagets system og oppsett.
function buildMatchAnalysis({ teamFit, formation, tacticalProfile, isIncomplete, missing }) {
  const analysis = [];
  const tp = tacticalProfile;
  const historical = teamFit?.historicalFormationFit || {};
  const badgeEffects = teamFit?.badgeEffects;
  const formationName = formation?.name || "systemet";

  if (isIncomplete) {
    analysis.push(
      `Laget er ufullstendig: ${missing} plass${missing === 1 ? "" : "er"} står tom${
        missing === 1 ? "" : "me"
      } og svekker kampbildet.`
    );
  }

  const historicalScore = num(historical.historicalScore);
  if (historicalScore >= 70) {
    analysis.push(`Det historiske systemet (${formationName}) passer laget godt.`);
  } else if (historicalScore > 0 && historicalScore < 50) {
    analysis.push(`Det historiske systemet (${formationName}) passer laget dårlig akkurat nå.`);
  }

  if (tp.pressScore >= 70) {
    analysis.push("Godt press setter motstanderen under hardt trykk.");
  }

  if (tp.restDefenseScore < 50) {
    analysis.push("Svakt restforsvar gjør laget sårbart for kontringer.");
  }

  if (tp.buildUpScore >= 70) {
    analysis.push("God oppbygging gir kontroll og rene angrep.");
  }

  if (tp.depthScore >= 70) {
    analysis.push("God dybde truer bakrommet bak motstanderforsvaret.");
  }

  if (tp.widthScore >= 70) {
    analysis.push("God bredde strekker motstanderen og skaper rom ute.");
  }

  if (hasBadgeAdvantage(badgeEffects)) {
    analysis.push("Badgeeffekter ga laget små fordeler i de taktiske metrikkene.");
  }

  const weakness = asArray(formation?.weaknesses)[0];
  if (weakness) {
    analysis.push(`Systemsvakhet å være obs på: ${weakness}.`);
  }

  return analysis.slice(0, 6);
}

// De viktigste faktorene bak resultatet, kort oppsummert (maks 4).
function buildKeyFactors({ tacticalProfile, strengthGap, isIncomplete }) {
  const tp = tacticalProfile;
  const factors = [];

  if (isIncomplete) {
    factors.push("Ufullstendig lag");
  }

  if (strengthGap >= 8) {
    factors.push("Lagstyrke over motstanderen");
  } else if (strengthGap <= -8) {
    factors.push("Lagstyrke under motstanderen");
  } else {
    factors.push("Jevn styrke mot motstanderen");
  }

  if (tp.pressScore >= 70) {
    factors.push("Sterkt press");
  }

  if (tp.restDefenseScore >= 70) {
    factors.push("Solid restforsvar");
  } else if (tp.restDefenseScore < 50) {
    factors.push("Skjørt restforsvar");
  }

  if (tp.buildUpScore >= 70) {
    factors.push("Trygg oppbygging");
  }

  return factors.slice(0, 4);
}

// Felles xG-grunnlag for kampdag v1 og v0.2-sesjoner. Samme modell som før:
// styrkeforskjell + offensive metrikker styrer xG for, restforsvar/balanse/
// relasjoner demper xG mot. Returnerer urundede basisverdier slik at v0.2 kan
// legge beslutningsdeltaer oppå før klamping.
function computeBaseExpectedGoals({ tp, historicalScore, opponent, teamStrength, isIncomplete, missing, planEdge = 0 }) {
  const strengthGap = teamStrength - num(opponent.strength);

  let expectedGoalsFor = 1.15;
  expectedGoalsFor += strengthGap * 0.012;
  expectedGoalsFor += metricBalance(tp.depthScore) * 0.5;
  expectedGoalsFor += metricBalance(tp.widthScore) * 0.3;
  expectedGoalsFor += metricBalance(tp.buildUpScore) * 0.4;
  expectedGoalsFor += metricBalance(tp.pressScore) * 0.25;
  if (historicalScore > 65) {
    expectedGoalsFor += (historicalScore - 65) * 0.006;
  }
  // Motstanderens defensive struktur demper litt.
  expectedGoalsFor -= (num(opponent.defensiveStructure) - 70) * 0.006;
  if (isIncomplete) {
    expectedGoalsFor -= 0.3;
  }
  // Kampplanen mot motstanderens stil. Merkbar, men aldri avgjørende alene:
  // en plan som treffer dem hjelper deg, den vinner ikke kampen for deg.
  expectedGoalsFor += num(planEdge) * 0.09;

  let expectedGoalsAgainst = 1.15;
  expectedGoalsAgainst -= strengthGap * 0.01;
  expectedGoalsAgainst -= metricBalance(tp.restDefenseScore) * 0.45;
  expectedGoalsAgainst -= metricBalance(tp.balanceScore) * 0.3;
  expectedGoalsAgainst -= metricBalance(tp.relationshipScore) * 0.25;
  // Motstanderens overgangstrussel øker presset bakover.
  expectedGoalsAgainst += (num(opponent.transitionThreat) - 70) * 0.006;
  if (tp.restDefenseScore < 50) {
    expectedGoalsAgainst += (50 - tp.restDefenseScore) * 0.012;
  }
  if (isIncomplete) {
    expectedGoalsAgainst += 0.4 + missing * 0.05;
  }
  expectedGoalsAgainst -= num(planEdge) * 0.06;

  return { expectedGoalsFor, expectedGoalsAgainst, strengthGap };
}

// Simulerer én kampdag for det valgte systemet og returnerer ett resultat.
export function simulateMatchday({ teamFit, formation, activeClassifications, opponent, conditionPenalty, motivationModifier, rngFor = Math.random, rngAgainst = Math.random } = {}) {
  const matchOpponent = opponent || createDefaultOpponent();
  const strength = calculateMatchStrength({ teamFit, formation, activeClassifications, conditionPenalty, motivationModifier });
  const tp = strength.tacticalProfile;
  const formationProfile = strength.formationProfile;

  const teamStrength = strength.finalStrength;
  const completeCount = tp.completeCount;
  const isIncomplete = completeCount < tp.totalSlots;
  const missing = strength.modifiers.missing;

  const historical = teamFit?.historicalFormationFit || {};
  const historicalScore = num(historical.historicalScore);

  const baseXg = computeBaseExpectedGoals({
    tp,
    historicalScore,
    opponent: matchOpponent,
    teamStrength,
    isIncomplete,
    missing
  });
  const strengthGap = baseXg.strengthGap;
  const expectedGoalsFor = clampRange(round2(baseXg.expectedGoalsFor), 0.2, 4.0);
  const expectedGoalsAgainst = clampRange(round2(baseXg.expectedGoalsAgainst), 0.1, 4.0);

  const goalsFor = rollGoals(expectedGoalsFor, rngFor);
  const goalsAgainst = rollGoals(expectedGoalsAgainst, rngAgainst);

  let outcome = "draw";
  if (goalsFor > goalsAgainst) {
    outcome = "win";
  } else if (goalsFor < goalsAgainst) {
    outcome = "loss";
  }

  const analysis = buildMatchAnalysis({
    teamFit,
    formation,
    tacticalProfile: tp,
    isIncomplete,
    missing
  });

  const keyFactors = buildKeyFactors({ tacticalProfile: tp, strengthGap, isIncomplete });

  return {
    id: `matchday-${Date.now()}`,
    playedAt: new Date().toISOString(),
    opponent: { ...matchOpponent },
    formationSnapshot: formationProfile,
    teamStrength,
    score: { for: goalsFor, against: goalsAgainst },
    expectedGoals: { for: expectedGoalsFor, against: expectedGoalsAgainst },
    outcome,
    keyFactors,
    analysis
  };
}

// Norsk utfallstekst for visning.
const OUTCOME_LABELS = {
  win: "Seier",
  draw: "Uavgjort",
  loss: "Tap"
};

// Read completed period evidence, not the final tactic or an assumed run.
// Each period contributes at most once per mechanism. Unknown geometry
// remains unknown; a stopped first pass never tests the cover gate.
export function summarizePhaseResponsibilityReview(timeline){
  const stats={turnovers:0,regained:0,contained:0,counterattack:0,
    pressPeriods:0,releasePeriods:0,released:0,regainLost:0,
    timingReached:0,late:0,wrongCorridor:0,screenFailure:0,spacingFailure:0};
  for(const entry of asArray(timeline)){
    const phase=entry?.tacticalPhase;
    const transition=phase?.transition;
    if(transition?.situation==="turnover_to_defensive_transition"&&
      transition.evidence?.phaseResponsibility?.basis==="authored_phase_duties_not_observed"){
      const outcome=transition.outcome;
      if(["regained","contained","counterattack"].includes(outcome)){
        stats.turnovers++;
        stats[outcome]++;
      }
      const timing=transition.evidence.timedCoverHandover;
      if(timing?.basis==="authored_cover_handover_timing_not_observed"&&timing.gateReached===true){
        stats.timingReached++;
        // One diagnostic cause per reached gate, in dependency order.
        if(timing.arrivalSeconds>=timing.outletDeadlineSeconds)stats.late++;
        else if(timing.corridor?.correctCorridor===false)stats.wrongCorridor++;
        else if(timing.collective?.screenReady===false)stats.screenFailure++;
        else if(timing.collective?.spacing?.compact===false)stats.spacingFailure++;
      }
    }
    if(phase?.situation==="our_press_vs_opponent_build_up"){
      if(phase.evidence?.phaseResponsibility?.basis==="authored_phase_duties_not_observed")stats.pressPeriods++;
      const release=phase.evidence?.regainCounterpress;
      if(release?.phaseResponsibility?.basis==="authored_phase_duties_not_observed"&&
        ["released","regain_lost"].includes(release.status)){
        stats.releasePeriods++;
        if(release.status==="released")stats.released++;
        else stats.regainLost++;
      }
    }
  }
  const lines=[];
  const count=(n,singular,plural)=>`${n} ${n===1?singular:plural}`;
  if(stats.turnovers)lines.push("Faseansvar ved balltap: "+count(stats.turnovers,"periode","perioder")+
    " med avtalt sikring; "+count(stats.regained,"gjenvinning","gjenvinninger")+", "+
    count(stats.contained,"avverget kontringsvindu","avvergete kontringsvinduer")+" og "+
    count(stats.counterattack,"åpent kontringsvindu","åpne kontringsvinduer")+".");
  if(stats.pressPeriods)lines.push("Faseansvar i press: "+count(stats.pressPeriods,"periode","perioder")+
    " med managerens valgte pressenhet.");
  if(stats.releasePeriods)lines.push("Faseansvar ved ballvinning: "+stats.released+" av "+stats.releasePeriods+
    " gjenvinningsutløp beholdt ballen; "+stats.regainLost+" mistet den igjen.");
  if(stats.timingReached)lines.push("Scenariobasert sikring: "+stats.timingReached+" nådde sikringsporten; "+
    stats.late+" sen dybdesikring, "+stats.wrongCorridor+" feil dybdekorridor, "+
    stats.screenFailure+" svikt i midtbaneskjerm, "+stats.spacingFailure+" brudd på avstandsavtalen. Ikke målte løp.");
  return lines;
}

// Bygger en lett rapportstruktur fra et kampresultat for visning i UI. Ren
// transformasjon – ingen ny logikk eller tilfeldighet.
export function createMatchReport(matchResult) {
  if (!matchResult || typeof matchResult !== "object") {
    return null;
  }

  const score = matchResult.score || { for: 0, against: 0 };
  const expectedGoals = matchResult.expectedGoals || { for: 0, against: 0 };
  const opponent = matchResult.opponent || {};
  const formationSnapshot = matchResult.formationSnapshot || {};
  const phaseResponsibilityReview = summarizePhaseResponsibilityReview(matchResult.timeline);

  return {
    id: matchResult.id || null,
    playedAt: matchResult.playedAt || null,
    opponentName: opponent.name || "Ukjent motstander",
    formationName: formationSnapshot.name || "Ukjent formasjon",
    baseShape: formationSnapshot.baseShape || "",
    eraName: formationSnapshot.eraName || "",
    tacticalSchool: formationSnapshot.tacticalSchool || "",
    scoreLine: `${num(score.for)}–${num(score.against)}`,
    outcome: matchResult.outcome || "draw",
    outcomeLabel: OUTCOME_LABELS[matchResult.outcome] || "Uavgjort",
    teamStrength: num(matchResult.teamStrength),
    expectedGoalsLine: `${round2(num(expectedGoals.for))} – ${round2(num(expectedGoals.against))}`,
    keyFactors: asArray(matchResult.keyFactors),
    analysis: [...asArray(matchResult.analysis), ...phaseResponsibilityReview],
    phaseResponsibilityReview,
    individualMarkingReview: summarizeIndividualMarkingReview(matchResult),
    individualMarkingInstructions: summarizeIndividualMarkingInstructions(matchResult),
    // Kampdag v0.2-felter (tomme/null for v1-resultater — rent additivt).
    opponentStyle: opponent.style || "",
    // Historical Opponent Archetypes v1: historisk arketyp-kontekst (null for
    // generiske motstandere).
    opponentArchetype: opponent.archetypeName || "",
    opponentEra: opponent.era || "",
    opponentTacticalSchool: opponent.tacticalSchool || "",
    historicalMatchup: matchResult.historicalMatchup || null,
    tacticName: matchResult.tacticSnapshot?.name || "",
    decisions: asArray(matchResult.decisions),
    bestDecision: matchResult.bestDecision || null,
    worstDecision: matchResult.worstDecision || null,
    formationVerdict: matchResult.formationVerdict || "",
    trainingFocus: matchResult.trainingFocus || null,
    trainingExerciseHypothesis: matchResult.trainingExerciseHypothesis || null,
    opponentAnalysisPlan: matchResult.opponentAnalysisPlan || null,
    decisiveUnit: matchResult.decisiveUnit || "",
    nextWeekAdvice: matchResult.nextWeekAdvice || "",
    historyGoHint: matchResult.historyGoHint || "",
    // Match Explanation v1.5: strukturert kampforklaring (null for v1-resultater).
    explanation: matchResult.explanation || null
  };
}

// ============================================================================
// Kampdag v0.2 — managerbeslutninger og formasjonsspesifikke kamp-hendelser
//
// Bygger PÅ Kampdag v1 uten å endre den: samme styrkeberegning
// (calculateMatchStrength) og samme xG-grunnlag (computeBaseExpectedGoals).
// v0.2 legger et tynt beslutningslag oppå:
//   laguttak → kampplan (pre_match) → 3 hendelser (event_1..3) →
//   managergrep per hendelse → summerte beslutningseffekter → resultat →
//   forklarende sluttrapport (resolved).
//
// Fortsatt ren modul: ingen DOM, fetch, localStorage eller app-state. app.js
// eier sesjonen (lagring/visning); motoren lager, vurderer og avslutter den.
// Ingen liga, tabell, sesong, økonomi, livekamp eller ny unlockmotor.
// ============================================================================

// ----------------------------------------------------------------------------
// B. Enkle motstanderprofiler. Samme numeriske felter som v1-motstanderen
// (strength, defensiveStructure, transitionThreat ...) slik at xG-modellen kan
// lese dem direkte, pluss style/strengths/weaknesses/pressurePoints for UI og
// hendelsesvalg.
// ----------------------------------------------------------------------------
export const OPPONENT_PROFILES = [
  {
    id: "high_press_opponent",
    name: "Pressmaskinen",
    style: "Høyt press og rask gjenvinning",
    strength: 74,
    pressResistance: 62,
    defensiveStructure: 66,
    transitionThreat: 76,
    chanceConversion: 70,
    strengths: ["jager ballfører høyt", "vinner ballen i din oppbygging"],
    weaknesses: ["rom bak presslinjen", "sårbar når presset brytes"],
    pressurePoints: ["oppbygging under press", "keeper og stoppere med ball"],
    matchupStyles: ["high_press", "aggressive_man_press"]
  },
  {
    id: "low_block_opponent",
    name: "Lavblokklaget",
    style: "Lav blokk og tette rom",
    strength: 70,
    pressResistance: 74,
    defensiveStructure: 82,
    transitionThreat: 62,
    chanceConversion: 66,
    strengths: ["kompakt femmer/firer bak ballen", "vinner boksdueller"],
    weaknesses: ["lite egen ballbesittelse", "sliter mot rask sideforflytning"],
    pressurePoints: ["tålmodighet i angrep", "bredde og innlegg"],
    matchupStyles: ["deep_low_block", "compact_532"]
  },
  {
    id: "direct_counter_opponent",
    name: "Kontringslaget",
    style: "Direkte kontringer i bakrom",
    strength: 72,
    pressResistance: 66,
    defensiveStructure: 70,
    transitionThreat: 84,
    chanceConversion: 74,
    strengths: ["lynraske overganger", "spisser som lever i bakrommet"],
    weaknesses: ["lite kontroll med ball", "kan presses lavt"],
    pressurePoints: ["restforsvaret ditt", "balansen ved balltap"],
    matchupStyles: ["direct_counter", "fast_transition", "fast_runners_in_behind"]
  },
  {
    id: "possession_opponent",
    name: "Ballbesitterne",
    style: "Rolig possession og posisjonsspill",
    strength: 76,
    pressResistance: 80,
    defensiveStructure: 72,
    transitionThreat: 66,
    chanceConversion: 70,
    strengths: ["holder ballen i lange perioder", "flytter blokken din"],
    weaknesses: ["sårbar for målrettet press", "lav egen dybdetrussel"],
    pressurePoints: ["pressdisiplinen din", "tålmodighet uten ball"],
    matchupStyles: ["possession_positional", "build_from_back", "switching_play"]
  },
  {
    id: "physical_set_piece_opponent",
    name: "Duellaget",
    style: "Fysisk spill og dødballer",
    strength: 71,
    pressResistance: 68,
    defensiveStructure: 74,
    transitionThreat: 64,
    chanceConversion: 72,
    strengths: ["dominerer i lufta", "farlige på alle dødballer"],
    weaknesses: ["lavt tempo i eget angrepsspill", "sliter mot teknisk kombinasjonsspill"],
    pressurePoints: ["disiplin nær egen boks", "markering ved dødball"],
    matchupStyles: ["target_man_direct", "two_striker_press"]
  }
];

// ---------------------------------------------------------------------------
// Formasjons-matchup (Formation Knowledge Engine, kampmotor-siden).
//
// Trofast .js-motstykke til evaluateFormationVsOpponentStyles i
// src/engine/evaluateFormationMatchup.ts: veier DITT systems authored
// strongAgainst/weakAgainst (fra formationKnowledge.json) mot motstanderprofilens
// matchupStyles. Holdes i synk med TS-versjonen (parity-testet i
// sim:formation-matchup). app.js gjør all datalasting.
// ---------------------------------------------------------------------------
function uniqueStrings(values) {
  return [...new Set(asArray(values).filter((v) => typeof v === "string" && v.length > 0))];
}

function matchupLeanFromScore(score) {
  if (score >= 2) return "favourable";
  if (score <= -2) return "risky";
  return "balanced";
}

// Risiko-token → konkret kontekstuell justering. Trofast kopi av RISK_ADJUSTMENTS
// i src/engine/evaluateFormationMatchup.ts (parity-testet i sim:formation-matchup).
const MATCHUP_RISK_ADJUSTMENTS = {
  high_press: "Senk tempoet og bygg tryggere ut – eller spill mer direkte forbi presset.",
  aggressive_man_press: "Bruk bevegelse og rotasjoner for å bryte manndekningen; tilby flere pasningsvinkler.",
  direct_counter: "Styrk restforsvaret og hold én back-side lavere ved angrep.",
  fast_transition: "Reduser risikoen høyt og sørg for tydelig sikring bak ballen.",
  fast_runners_in_behind: "Senk forsvarslinjen litt for å ta bort bakrommet.",
  deep_low_block: "Vær tålmodig; bruk bredde, sideskift og overtall for å åpne blokken.",
  switching_play: "Hold laget kompakt sideveis og vær rask til å forflytte blokken.",
  possession_positional: "Velg pressutløsere bevisst; ikke jag ballen ukoordinert.",
  build_from_back: "Press oppspillet målrettet for å tvinge frem feil.",
  wide_overload: "Doble opp i bredden og sørg for at backen får støtte.",
  target_man_direct: "Vinn førsteballene og sikre andreballene rundt targetspissen.",
  compact_532: "Skap overtall sentralt og bruk indreløp i halvrommene.",
  narrow_442: "Bruk bredden; strekk den flate midtbanen med kant og overlapp.",
  two_striker_press: "Sikre overtall i oppbyggingen mot de to spissene (en ekstra mann bak).",
  three_at_back: "Angrip kantrommene utenfor de tre stopperne.",
  passive_mid_block: "Tør å holde ballen og dra blokken ut av posisjon."
};

// formationKnowledge: { strongAgainst, weakAgainst } for valgt formasjon.
// opponentStyles: motstanderprofilens matchupStyles. Returnerer null hvis det
// ikke finnes kunnskap for formasjonen (graceful – ikke alle formasjoner dekkes).
export function evaluateFormationMatchupVsOpponent(formationKnowledge, opponentStyles, opponentName) {
  if (!formationKnowledge || typeof formationKnowledge !== "object") {
    return null;
  }
  const strong = uniqueStrings(formationKnowledge.strongAgainst);
  const weak = uniqueStrings(formationKnowledge.weakAgainst);
  const opponentTokens = uniqueStrings(opponentStyles);

  const advantages = strong
    .filter((token) => opponentTokens.includes(token))
    .map((token) => ({
      token,
      source: "own_strength",
      text: `Ditt system er sterkt mot «${token}» – slik motstanderen spiller.`
    }));
  const risks = weak
    .filter((token) => opponentTokens.includes(token))
    .map((token) => ({
      token,
      source: "own_weakness",
      text: `Ditt system sliter mot «${token}» – slik motstanderen spiller.`
    }));

  const suggestions = [
    ...new Set(risks.map((r) => MATCHUP_RISK_ADJUSTMENTS[r.token]).filter(Boolean))
  ];

  const score = advantages.length - risks.length;
  const lean = matchupLeanFromScore(score);
  const name = opponentName || "motstanderen";

  let summary;
  if (lean === "favourable") {
    summary = `Gunstig matchup mot ${name}: systemet passer godt mot denne spillestilen.`;
  } else if (lean === "risky") {
    summary = `Risikabel matchup mot ${name}: spillestilen treffer systemets svakheter. Vurder kontekstuelle justeringer.`;
  } else {
    summary = `Balansert matchup mot ${name}: ingen tydelig taktisk overvekt mot denne spillestilen.`;
  }

  return { opponentTokens, advantages, risks, suggestions, score, lean, summary };
}

// Enkel tilfeldig motstander ved kampstart. Egen funksjon slik at app/test kan
// styre valget deterministisk via index om ønskelig.
export function pickOpponentProfile(index = null) {
  const pool = OPPONENT_PROFILES;
  const i = Number.isInteger(index) && index >= 0 && index < pool.length
    ? index
    : Math.floor(Math.random() * pool.length);
  return { ...pool[i] };
}

// ----------------------------------------------------------------------------
// C. Formasjonsfamilier og hendelsesbibliotek.
//
// Hver hgFootball-formasjon mappes til en taktisk familie via id-mønster, og
// hver familie har et bredere bibliotek av korte, fotballfaglige hendelser.
// I tillegg gir hver motstanderprofil én egen hendelse. En kamp = 2
// familiehendelser + 1 motstanderhendelse.
// ----------------------------------------------------------------------------
const FORMATION_FAMILY_PATTERNS = [
  { family: "wm", pattern: /^(wm_|metodo|danubian|hungarian_mm)/ },
  { family: "catenaccio", pattern: /^(catenaccio|verrou|low_block|defensive_|libero_)/ },
  { family: "total", pattern: /^(total_|ajax_diamond|possession_433)/ },
  { family: "brazil", pattern: /^(brazil_424|early_433|attacking_343|rush_|creator_3412)/ },
  { family: "pyramid", pattern: /^(pyramid|scottish|direct_english|early_balance|early_false_nine)/ },
  { family: "press", pattern: /^(gegen|pressing_|modern_442_press|narrow_4312_press)/ },
  { family: "rest", pattern: /^(positional_325|modern_rest_235|box_midfield|modern_3241|inverted_fullback|conte_343|modern_3421|alonso_3421)/ }
];

export function getFormationFamily(formation) {
  const id = String(formation?.id || "");
  const match = FORMATION_FAMILY_PATTERNS.find((entry) => entry.pattern.test(id));
  return match ? match.family : "modern";
}

// Sjekk-hjelpere for kompakte hendelsesdefinisjoner.
//   m  = teamFit-metrikk (0-100) må være >= min
//   mw = teamFit-metrikk (0-100) må være <= max ("weak"-sjekk)
//   e  = formation.matchEngineEffects-dimensjon (0-10) må være >= min
//   c  = coachContext-verdi (0-100) må være >= min
function m(key, min) {
  return { type: "metric", key, min };
}
function mw(key, max) {
  return { type: "metric", key, max };
}
function e(key, min) {
  return { type: "effect", key, min };
}
function c(key, min) {
  return { type: "coach", key, min };
}

// Standard effektprofiler for managervalg. Verdiene er taket ved positivt
// utfall; negativt utfall inverteres/skaleres i resolveMatchdayDecision.
const IMPACTS = {
  aggressive: { xgFor: 0.35, xgAgainst: 0.05, momentum: 2, clarity: 0 },
  balanced: { xgFor: 0.2, xgAgainst: -0.1, momentum: 1, clarity: 1 },
  defensive: { xgFor: -0.05, xgAgainst: -0.3, momentum: 0, clarity: 1 },
  holdPlan: { xgFor: 0.1, xgAgainst: -0.1, momentum: 1, clarity: 1 }
};

function opt(id, label, checks, impact, risk = 0) {
  return { id, label, checks, impact, risk };
}

// Hendelser per formasjonsfamilie. relevantWhen gjør at hendelser som treffer
// lagets faktiske svakheter/styrker prioriteres ved utvalg.
const FAMILY_EVENTS = {
  wm: [
    {
      id: "wm_space_behind_halfbacks",
      title: "Rom bak half-back-linjen",
      text: "Motstanderen drar half-backene dine ut og finner rom bak dem.",
      pressure: "high",
      relevantWhen: { metric: "balanceScore", below: 60 },
      options: [
        opt("hold_plan", "Behold planen", [m("balanceScore", 62), e("defensiveSecurity", 5)], IMPACTS.holdPlan, 0),
        opt("drop_off", "Senk presset og fall av", [e("defensiveSecurity", 4), m("restDefenseScore", 50)], IMPACTS.defensive, 0),
        opt("press_higher", "Press høyere for å vinne ballen tidlig", [m("pressScore", 65), c("coachUnderstanding", 55)], IMPACTS.aggressive, 2)
      ]
    },
    {
      id: "wm_inside_forward_pockets",
      title: "Inside forwards finner lommer",
      text: "Indreløperne dine får rom mellom motstanderens ledd.",
      pressure: "medium",
      relevantWhen: { metric: "buildUpScore", above: 60 },
      options: [
        opt("attack_central", "Angrip mer sentralt gjennom lommene", [m("buildUpScore", 60), e("centralControl", 5)], IMPACTS.balanced, 1),
        opt("attack_wide", "Angrip bredere og strekk leddene", [m("widthScore", 60)], IMPACTS.balanced, 1),
        opt("hold_plan", "Behold planen", [m("balanceScore", 55)], IMPACTS.holdPlan, 0)
      ]
    },
    {
      id: "wm_midfield_imbalance",
      title: "Midten mister balansen",
      text: "WM-ens midtfirkant brukes feil og laget mister grepet sentralt.",
      pressure: "high",
      relevantWhen: { metric: "balanceScore", below: 58 },
      options: [
        opt("conservative_halfbacks", "Bruk half-backene mer konservativt", [e("defensiveSecurity", 4), m("balanceScore", 55)], IMPACTS.defensive, 0),
        opt("go_direct", "Spill mer direkte forbi midten", [m("depthScore", 60)], IMPACTS.aggressive, 1),
        opt("free_creator", "Gi frihet til den kreative indreløperen", [m("roleFitAverage", 62), c("roleFitClarity", 55)], IMPACTS.balanced, 1)
      ]
    },
    {
      id: "wm_wide_release",
      title: "Ytterløperen får backen alene",
      text: "WM-strukturen har flyttet motstanderen inn og åpnet en ren én-mot-én ute.",
      pressure: "medium",
      relevantWhen: { metric: "widthScore", above: 56 },
      options: [
        opt("attack_wide", "Isoler ytterløperen og angrip utsiden", [m("widthScore", 60)], IMPACTS.aggressive, 1),
        opt("inside_support", "Send en inside forward i støtte", [m("roleFitAverage", 58), m("buildUpScore", 56)], IMPACTS.balanced, 0),
        opt("keep_balance", "Behold half-back-balansen bak angrepet", [m("balanceScore", 56)], IMPACTS.holdPlan, 0)
      ]
    },
    {
      id: "wm_center_forward_link",
      title: "Center forward trekker stopperen ut",
      text: "Spissen faller av og åpner løpsrommet for inside forwards bak seg.",
      pressure: "medium",
      relevantWhen: { metric: "depthScore", above: 56 },
      options: [
        opt("attack_depth", "Send inside forwards inn i bakrommet", [m("depthScore", 60)], IMPACTS.aggressive, 1),
        opt("combine_central", "Kombiner rundt den møtende spissen", [m("buildUpScore", 58)], IMPACTS.balanced, 0),
        opt("hold_shape", "Behold posisjonene og vent på neste åpning", [m("balanceScore", 55)], IMPACTS.holdPlan, 0)
      ]
    }
  ],
  catenaccio: [
    {
      id: "cat_counter_window",
      title: "Lav blokk gir kontringsmulighet",
      text: "Laget forsvarer lavt og motstanderen blottlegger bakrommet.",
      pressure: "medium",
      relevantWhen: { metric: "depthScore", above: 55 },
      options: [
        opt("seek_depth", "Be laget søke bakrom umiddelbart", [m("depthScore", 60), e("transitionThreat", 5)], IMPACTS.aggressive, 1),
        opt("hold_plan", "Behold den rolige planen", [m("balanceScore", 55)], IMPACTS.holdPlan, 0),
        opt("press_higher", "Press høyere etter brudd", [m("pressScore", 65), e("pressingIntensity", 5)], IMPACTS.aggressive, 2)
      ]
    },
    {
      id: "cat_libero_pressed",
      title: "Libero-en utfordres av press",
      text: "Motstanderen presser sisteleddet, og markering/libero avgjør om laget tåler det.",
      pressure: "high",
      relevantWhen: { metric: "restDefenseScore", below: 60 },
      options: [
        opt("conservative_libero", "Bruk libero/stopper mer konservativt", [e("defensiveSecurity", 6)], IMPACTS.defensive, 0),
        opt("go_direct", "Spill mer direkte over presset", [m("depthScore", 55)], IMPACTS.balanced, 1),
        opt("calm_buildup", "Bygg roligere bakfra gjennom presset", [m("buildUpScore", 62), c("coachUnderstanding", 55)], IMPACTS.balanced, 2)
      ]
    },
    {
      id: "cat_high_press_against",
      title: "Høyt press mot systemet",
      text: "Motstanderens høye press straffer laget hvis oppspillet er feil satt opp.",
      pressure: "high",
      relevantWhen: { metric: "buildUpScore", below: 58 },
      options: [
        opt("go_direct", "Slå direkte og hopp over presset", [m("depthScore", 58)], IMPACTS.balanced, 1),
        opt("calm_buildup", "Hold fast på rolig oppbygging", [m("buildUpScore", 65), e("centralControl", 5)], IMPACTS.balanced, 2),
        opt("protect_box", "Senk laget og beskytt boksen", [m("restDefenseScore", 55), e("restDefenceSecurity", 5)], IMPACTS.defensive, 0)
      ]
    },
    {
      id: "cat_second_ball_pressure",
      title: "Andreballene faller foran boksen",
      text: "Det direkte spillet blir klarert, men motstanderen samler andreballene og angriper på nytt.",
      pressure: "high",
      relevantWhen: { metric: "balanceScore", below: 60 },
      options: [
        opt("step_midfield", "Skyv midtbanen frem på andreballen", [m("balanceScore", 58), m("pressScore", 55)], IMPACTS.balanced, 1),
        opt("protect_box", "Hold blokka og beskytt boksen", [m("restDefenseScore", 58)], IMPACTS.defensive, 0),
        opt("counter_release", "La én bli igjen for kontringen", [m("depthScore", 58)], IMPACTS.aggressive, 1)
      ]
    },
    {
      id: "cat_wingback_escape",
      title: "Flanken åpner en vei ut av presset",
      text: "Motstanderens sentrale press gir backen rom til å føre laget frem langs siden.",
      pressure: "medium",
      relevantWhen: { metric: "widthScore", above: 54 },
      options: [
        opt("release_wide", "Spill tidlig ut på flanken", [m("widthScore", 58), m("buildUpScore", 54)], IMPACTS.balanced, 0),
        opt("direct_channel", "Slå kanalen bak deres back", [m("depthScore", 58)], IMPACTS.aggressive, 1),
        opt("stay_low", "Behold den lave strukturen", [m("restDefenseScore", 56)], IMPACTS.holdPlan, 0)
      ]
    }
  ],
  total: [
    {
      id: "total_position_swaps",
      title: "Posisjonsbytter skaper overtall",
      text: "Rotasjonene gir overtall, men krever at alle leser byttene riktig.",
      pressure: "medium",
      relevantWhen: { metric: "roleFitAverage", above: 60 },
      options: [
        opt("free_rotation", "Gi rotasjonene fulle tøyler", [m("roleFitAverage", 62), c("coachUnderstanding", 58)], IMPACTS.aggressive, 1),
        opt("keep_structure", "Behold strukturen, bytt kontrollert", [m("balanceScore", 58)], IMPACTS.holdPlan, 0),
        opt("attack_wide", "Angrip bredere med kantene", [m("widthScore", 60)], IMPACTS.balanced, 1)
      ]
    },
    {
      id: "total_structure_risk",
      title: "Strukturen slår sprekker",
      text: "Med lav rolleforståelse mister laget strukturen i posisjonsbyttene.",
      pressure: "high",
      relevantWhen: { metric: "roleFitAverage", below: 60 },
      options: [
        opt("simplify_direct", "Forenkle: spill mer direkte", [m("depthScore", 55)], IMPACTS.balanced, 1),
        opt("trust_system", "Stol på totalfotballen", [m("roleFitAverage", 65), c("formationFamiliarity", 58)], IMPACTS.aggressive, 2),
        opt("protect_rest", "Beskytt restforsvaret", [m("restDefenseScore", 55)], IMPACTS.defensive, 0)
      ]
    },
    {
      id: "total_technical_control",
      title: "Teknisk fleksibilitet gir kontroll",
      text: "Lagets tekniske trygghet kan kvele kampen — hvis tempoet styres riktig.",
      pressure: "low",
      relevantWhen: { metric: "buildUpScore", above: 60 },
      options: [
        opt("calm_buildup", "Bygg roligere og styr tempoet", [m("buildUpScore", 62)], IMPACTS.balanced, 0),
        opt("counterpress", "Press høyere ved balltap", [m("pressScore", 62), e("pressingIntensity", 6)], IMPACTS.aggressive, 1),
        opt("hold_plan", "Behold planen", [m("balanceScore", 55)], IMPACTS.holdPlan, 0)
      ]
    },
    {
      id: "total_false_nine_pull",
      title: "Den falske nierens bevegelse åpner sisteleddet",
      text: "Spissen trekker en stopper ut, og rommet bak må angripes før det lukkes.",
      pressure: "medium",
      relevantWhen: { metric: "depthScore", above: 56 },
      options: [
        opt("run_beyond", "Angrip rommet med neste spiller", [m("depthScore", 60), m("roleFitAverage", 58)], IMPACTS.aggressive, 1),
        opt("third_man", "Bruk tredjemannskombinasjonen sentralt", [m("buildUpScore", 60)], IMPACTS.balanced, 0),
        opt("keep_rotation", "La rotasjonen fortsette uten å tvinge frem pasningen", [m("balanceScore", 56)], IMPACTS.holdPlan, 0)
      ]
    },
    {
      id: "total_counterpress_spacing",
      title: "Rotasjonen etterlater et åpent balltap",
      text: "Flere spillere har byttet plass, og første reaksjon etter balltap avgjør om strukturen tåler det.",
      pressure: "high",
      relevantWhen: { metric: "restDefenseScore", below: 62 },
      options: [
        opt("counterpress", "Lås ballfører med umiddelbart motpress", [m("pressScore", 62), m("restDefenseScore", 54)], IMPACTS.aggressive, 1),
        opt("recover_shape", "Fall tilbake i referanseposisjonene", [m("balanceScore", 58)], IMPACTS.defensive, 0),
        opt("delay_transition", "Forsink overgangen og kjøp tid", [m("restDefenseScore", 58)], IMPACTS.balanced, 0)
      ]
    }
  ],
  brazil: [
    {
      id: "brazil_wing_chaos",
      title: "Vingene skaper kaos",
      text: "Vingene og angriperne dine lager uorden i motstanderens backlinje.",
      pressure: "medium",
      relevantWhen: { metric: "widthScore", above: 58 },
      options: [
        opt("attack_wide", "Angrip enda bredere", [m("widthScore", 62), e("attackingWidth", 6)], IMPACTS.aggressive, 1),
        opt("early_box", "Spill tidligere inn i boksen", [m("depthScore", 58)], IMPACTS.balanced, 1),
        opt("hold_plan", "Behold planen", [m("balanceScore", 55)], IMPACTS.holdPlan, 0)
      ]
    },
    {
      id: "brazil_midfield_overrun",
      title: "Midtbanen blir overkjørt",
      text: "Tomannsmidtbanen tappes for krefter og mister kontrollen.",
      pressure: "high",
      relevantWhen: { metric: "balanceScore", below: 58 },
      options: [
        opt("compact_middle", "Senk presset og gjør midten kompakt", [m("balanceScore", 55)], IMPACTS.defensive, 0),
        opt("striker_helps", "Trekk en angriper hjem i forsvar", [m("restDefenseScore", 52), c("coachUnderstanding", 55)], IMPACTS.defensive, 0),
        opt("trust_talent", "Stol på individuell klasse", [m("roleFitAverage", 68)], IMPACTS.aggressive, 2)
      ]
    },
    {
      id: "brazil_individual_moment",
      title: "Individuell ferdighet kan vippe kampen",
      text: "Den kreative spilleren din ber om friere rolle i avgjørende fase.",
      pressure: "medium",
      relevantWhen: { metric: "roleFitAverage", above: 60 },
      options: [
        opt("free_creator", "Gi frihet til den kreative spilleren", [m("roleFitAverage", 63)], IMPACTS.aggressive, 1),
        opt("combine_central", "Kombiner sentralt rundt ham", [m("buildUpScore", 60), e("centralControl", 4)], IMPACTS.balanced, 0),
        opt("hold_plan", "Behold planen", [m("balanceScore", 55)], IMPACTS.holdPlan, 0)
      ]
    },
    {
      id: "brazil_fullback_overlap",
      title: "Backen kommer på utsiden",
      text: "Kantspilleren binder backen inne, og overlappen gir et nytt angrepspunkt.",
      pressure: "medium",
      relevantWhen: { metric: "widthScore", above: 56 },
      options: [
        opt("release_overlap", "Slipp backen rundt på utsiden", [m("widthScore", 60)], IMPACTS.aggressive, 1),
        opt("underlap", "Bruk løpet som lokk og spill inn i mellomrommet", [m("buildUpScore", 58)], IMPACTS.balanced, 0),
        opt("protect_rest", "Hold backen igjen og sikre balltapet", [m("restDefenseScore", 56)], IMPACTS.defensive, 0)
      ]
    },
    {
      id: "brazil_box_spacing",
      title: "For mange angripere søker samme rom",
      text: "Frontrekka samler seg i boksen og gjør det lett å forsvare innlegg og andreball.",
      pressure: "medium",
      relevantWhen: { metric: "balanceScore", below: 60 },
      options: [
        opt("stretch_front", "Trekk én angriper ut og strekk sisteleddet", [m("widthScore", 58)], IMPACTS.balanced, 0),
        opt("late_runner", "Hold én igjen for et sent løp", [m("balanceScore", 58), m("depthScore", 56)], IMPACTS.balanced, 0),
        opt("force_box", "Fyll boksen enda hardere", [m("roleFitAverage", 64)], IMPACTS.aggressive, 2)
      ]
    }
  ],
  pyramid: [
    {
      id: "pyramid_width_pressure",
      title: "Femmannsangrepet gir trykk",
      text: "Bredden i femmannsrekka strekker motstanderen fra side til side.",
      pressure: "medium",
      relevantWhen: { metric: "widthScore", above: 58 },
      options: [
        opt("attack_wide", "Angrip bredere med ytterløperne", [m("widthScore", 60)], IMPACTS.aggressive, 1),
        opt("go_direct", "Spill mer direkte mot lengste", [m("depthScore", 58)], IMPACTS.balanced, 1),
        opt("keep_passing", "Hold på pasningsmønsteret", [m("buildUpScore", 62)], IMPACTS.balanced, 0)
      ]
    },
    {
      id: "pyramid_halfback_balance",
      title: "Half-backene avgjør balansen",
      text: "Motstanderen angriper rommene half-backene etterlater.",
      pressure: "high",
      relevantWhen: { metric: "balanceScore", below: 60 },
      options: [
        opt("conservative_halfbacks", "Bruk half-backene konservativt", [m("balanceScore", 56), e("defensiveSecurity", 4)], IMPACTS.defensive, 0),
        opt("halfbacks_support", "La half-backene støtte angrepet", [m("buildUpScore", 60), m("restDefenseScore", 55)], IMPACTS.balanced, 1),
        opt("drop_off", "Senk presset og sikre midten", [e("defensiveSecurity", 4)], IMPACTS.defensive, 0)
      ]
    },
    {
      id: "pyramid_passing_vs_direct",
      title: "Pasningskultur mot direkte spill",
      text: "Kampen står mellom kortpasningskulturen din og det direkte spillet.",
      pressure: "medium",
      relevantWhen: { metric: "buildUpScore", above: 58 },
      options: [
        opt("calm_buildup", "Bygg roligere gjennom leddene", [m("buildUpScore", 62)], IMPACTS.balanced, 0),
        opt("go_direct", "Slå direkte bak backlinjen", [m("depthScore", 60)], IMPACTS.aggressive, 1),
        opt("hold_plan", "Behold planen", [m("balanceScore", 55)], IMPACTS.holdPlan, 0)
      ]
    },
    {
      id: "pyramid_inside_channel",
      title: "Innerne finner kanalen mellom back og stopper",
      text: "Femmannsfronten binder bredden, og innerløpet åpner en diagonal pasningslinje.",
      pressure: "medium",
      relevantWhen: { metric: "buildUpScore", above: 56 },
      options: [
        opt("feed_inside", "Spill tidlig inn i innerkanalen", [m("buildUpScore", 60), m("depthScore", 56)], IMPACTS.aggressive, 1),
        opt("switch_wide", "Flytt ballen ut før diagonalpasningen", [m("widthScore", 58)], IMPACTS.balanced, 0),
        opt("hold_pattern", "Behold pasningsmønsteret", [m("balanceScore", 55)], IMPACTS.holdPlan, 0)
      ]
    },
    {
      id: "pyramid_second_ball",
      title: "Det direkte oppspillet skaper en andreballkamp",
      text: "Første duell avgjør lite; laget som står best rundt nedfallsrommet tar kontroll.",
      pressure: "high",
      relevantWhen: { metric: "balanceScore", below: 62 },
      options: [
        opt("collapse_second", "Samle half-backene rundt andreballen", [m("balanceScore", 58)], IMPACTS.balanced, 0),
        opt("stay_stretched", "Behold femmannsfronten for neste angrep", [m("depthScore", 60)], IMPACTS.aggressive, 1),
        opt("drop_off", "Sikre bakrommet før duellen", [m("restDefenseScore", 56)], IMPACTS.defensive, 0)
      ]
    }
  ],
  press: [
    {
      id: "press_winback_high",
      title: "Gjenvinning høyt gir overganger",
      text: "Presset ditt vinner ballen høyt — overgangene kan avgjøre kampen.",
      pressure: "medium",
      relevantWhen: { metric: "pressScore", above: 62 },
      options: [
        opt("press_higher", "Press enda høyere", [m("pressScore", 66), e("pressingIntensity", 7)], IMPACTS.aggressive, 1),
        opt("hold_press", "Hold pressnivået", [m("pressScore", 58)], IMPACTS.holdPlan, 0),
        opt("save_energy", "Senk presset og spar krefter", [m("balanceScore", 55)], IMPACTS.defensive, 0)
      ]
    },
    {
      id: "press_space_behind",
      title: "Rom bak den høye linjen",
      text: "Motstanderen slår tidlige baller bak den høye linjen din.",
      pressure: "high",
      relevantWhen: { metric: "restDefenseScore", below: 60 },
      options: [
        opt("protect_rest", "Beskytt restforsvaret", [m("restDefenseScore", 56), e("restDefenceSecurity", 5)], IMPACTS.defensive, 0),
        opt("keep_high", "Behold det høye presset", [m("pressScore", 68)], IMPACTS.aggressive, 2),
        opt("drop_line", "Senk linjen noen meter", [m("balanceScore", 55)], IMPACTS.defensive, 0)
      ]
    },
    {
      id: "press_baited",
      title: "Motstanderen lokker presset",
      text: "Oppspillene deres er rigget for å spille seg gjennom presset ditt.",
      pressure: "high",
      relevantWhen: { metric: "pressScore", below: 62 },
      options: [
        opt("smart_zones", "Press smartere i soner", [c("coachUnderstanding", 58), m("pressScore", 60)], IMPACTS.balanced, 1),
        opt("direct_after_win", "Spill direkte etter gjenvinning", [m("depthScore", 58)], IMPACTS.balanced, 1),
        opt("hold_plan", "Behold planen", [m("balanceScore", 55)], IMPACTS.holdPlan, 0)
      ]
    },
    {
      id: "press_first_line_broken",
      title: "Første pressledd blir spilt av",
      text: "Motstanderen finner en fri spiller bak første bølge og vender opp mot midtbanen.",
      pressure: "high",
      relevantWhen: { metric: "balanceScore", below: 62 },
      options: [
        opt("collapse_center", "Klem inn sentralt og steng neste pasning", [m("balanceScore", 58), m("pressScore", 58)], IMPACTS.balanced, 0),
        opt("press_again", "Jag videre med neste ledd", [m("pressScore", 64)], IMPACTS.aggressive, 2),
        opt("drop_line", "Bryt presset og reorganiser laget", [m("restDefenseScore", 56)], IMPACTS.defensive, 0)
      ]
    },
    {
      id: "press_weak_side_switch",
      title: "Motstanderen vender ut av pressfellen",
      text: "Presset låser én side, men en lang vending finner den svake siden åpen.",
      pressure: "medium",
      relevantWhen: { metric: "widthScore", below: 60 },
      options: [
        opt("shift_faster", "Flytt blokka raskere over", [m("pressScore", 60), m("balanceScore", 56)], IMPACTS.balanced, 0),
        opt("trap_again", "La dem vende og bygg en ny pressfelle", [c("coachUnderstanding", 58), m("pressScore", 60)], IMPACTS.holdPlan, 1),
        opt("protect_far_side", "Hold motsatt kant dypere", [m("restDefenseScore", 56)], IMPACTS.defensive, 0)
      ]
    }
  ],
  rest: [
    {
      id: "rest_counter_test",
      title: "Restforsvaret testes av kontringer",
      text: "Treer-toer-sikringen bak ballen må håndtere motstanderens overganger.",
      pressure: "high",
      relevantWhen: { metric: "restDefenseScore", below: 62 },
      options: [
        opt("protect_rest", "Beskytt restforsvaret strengt", [m("restDefenseScore", 58), e("restDefenceSecurity", 6)], IMPACTS.defensive, 0),
        opt("keep_structure", "Behold strukturen", [m("balanceScore", 58)], IMPACTS.holdPlan, 0),
        opt("counterpress", "Press høyere ved balltap", [m("pressScore", 62)], IMPACTS.aggressive, 1)
      ]
    },
    {
      id: "rest_width_overload",
      title: "Breddeholderne skaper press",
      text: "De fem i front pinner motstanderen lavt — rommene åpner seg.",
      pressure: "medium",
      relevantWhen: { metric: "widthScore", above: 58 },
      options: [
        opt("attack_wide", "Angrip bredere via breddeholderne", [m("widthScore", 62), e("attackingWidth", 6)], IMPACTS.aggressive, 1),
        opt("attack_central", "Angrip sentralt gjennom boksmidten", [m("buildUpScore", 60), e("centralControl", 6)], IMPACTS.balanced, 0),
        opt("hold_plan", "Behold planen", [m("balanceScore", 55)], IMPACTS.holdPlan, 0)
      ]
    },
    {
      id: "rest_role_misuse",
      title: "Feil rollebruk gir rom bak ball",
      text: "En feilplassert rolle åpner rom bak ballen når laget angriper.",
      pressure: "high",
      relevantWhen: { metric: "roleFitAverage", below: 62 },
      options: [
        opt("adjust_roles", "Juster rollene konservativt", [c("roleFitClarity", 55), m("balanceScore", 55)], IMPACTS.defensive, 0),
        opt("go_direct", "Spill mer direkte og unngå balltap", [m("depthScore", 56)], IMPACTS.balanced, 1),
        opt("trust_roles", "Behold rollene som planlagt", [m("roleFitAverage", 64)], IMPACTS.holdPlan, 1)
      ]
    },
    {
      id: "rest_inverted_build",
      title: "Den inverterte backen åpner sentral oppbygging",
      text: "Backen går inn ved siden av midtbanen og skaper et ekstra pasningspunkt bak presset.",
      pressure: "medium",
      relevantWhen: { metric: "buildUpScore", above: 56 },
      options: [
        opt("use_inversion", "Bygg gjennom overtallet sentralt", [m("buildUpScore", 60), m("balanceScore", 56)], IMPACTS.balanced, 0),
        opt("release_width", "Bruk overtallet til å frigjøre breddeholderen", [m("widthScore", 60)], IMPACTS.aggressive, 1),
        opt("keep_rest", "Hold backen i sikringen", [m("restDefenseScore", 58)], IMPACTS.defensive, 0)
      ]
    },
    {
      id: "rest_counterpress_gap",
      title: "Motpresset åpner rom bak boksmidten",
      text: "Første press etter balltap går frem, men dekningen bak presset er et øyeblikk sen.",
      pressure: "high",
      relevantWhen: { metric: "restDefenseScore", below: 64 },
      options: [
        opt("delay_press", "Forsink presset til sikringen er på plass", [m("restDefenseScore", 60)], IMPACTS.defensive, 0),
        opt("swarm_ball", "Overbelast ballområdet og vinn den tilbake", [m("pressScore", 64)], IMPACTS.aggressive, 1),
        opt("screen_center", "La boksmidten skjerme kontringslinjen", [m("balanceScore", 58)], IMPACTS.balanced, 0)
      ]
    }
  ],
  modern: [
    {
      id: "modern_midfield_battle",
      title: "Midtbanekampen er jevn",
      text: "Ingen av lagene eier midten — neste grep kan tippe den.",
      pressure: "medium",
      options: [
        opt("attack_central", "Angrip mer sentralt", [m("buildUpScore", 60)], IMPACTS.balanced, 1),
        opt("attack_wide", "Angrip bredere", [m("widthScore", 60)], IMPACTS.balanced, 1),
        opt("hold_plan", "Behold planen", [m("balanceScore", 55)], IMPACTS.holdPlan, 0)
      ]
    },
    {
      id: "modern_transition_threat",
      title: "Overganger truer begge veier",
      text: "Kampen åpner seg og begge lag får kontringsrom.",
      pressure: "high",
      relevantWhen: { metric: "restDefenseScore", below: 60 },
      options: [
        opt("protect_rest", "Beskytt restforsvaret", [m("restDefenseScore", 55)], IMPACTS.defensive, 0),
        opt("seek_depth", "Be laget søke bakrom", [m("depthScore", 58)], IMPACTS.aggressive, 1),
        opt("hold_plan", "Behold planen", [m("balanceScore", 55)], IMPACTS.holdPlan, 0)
      ]
    },
    {
      id: "modern_tempo_call",
      title: "Tempoet må styres",
      text: "Kampen trenger en tydelig beskjed om tempo.",
      pressure: "low",
      options: [
        opt("calm_buildup", "Bygg roligere bakfra", [m("buildUpScore", 60)], IMPACTS.balanced, 0),
        opt("raise_tempo", "Øk tempoet og spill direkte", [m("depthScore", 58), m("pressScore", 58)], IMPACTS.aggressive, 1),
        opt("hold_plan", "Behold planen", [c("coachUnderstanding", 55)], IMPACTS.holdPlan, 0)
      ]
    },
    {
      id: "modern_halfspace_overload",
      title: "Overtall i mellomrommet",
      text: "En kant, back og tier kombinerer rundt motstanderens sideledd.",
      pressure: "medium",
      relevantWhen: { metric: "buildUpScore", above: 56 },
      options: [
        opt("combine_halfspace", "Kombiner videre i mellomrommet", [m("buildUpScore", 60), m("roleFitAverage", 56)], IMPACTS.balanced, 0),
        opt("release_overlap", "Spill backen fri på utsiden", [m("widthScore", 60)], IMPACTS.aggressive, 1),
        opt("recycle", "Spill ut og bygg angrepet på nytt", [m("balanceScore", 56)], IMPACTS.holdPlan, 0)
      ]
    },
    {
      id: "modern_late_game_control",
      title: "Kampen trenger kontroll før sluttfasen",
      text: "Tempoet er høyt og neste balltap kan bli viktigere enn neste angrep.",
      pressure: "high",
      relevantWhen: { metric: "balanceScore", below: 62 },
      options: [
        opt("slow_game", "Ta ned tempoet og sikre pasningene", [m("buildUpScore", 58), m("balanceScore", 58)], IMPACTS.defensive, 0),
        opt("push_winner", "Fortsett å jage avgjørelsen", [m("depthScore", 62), m("pressScore", 58)], IMPACTS.aggressive, 2),
        opt("hold_plan", "Behold kampplanen", [c("coachUnderstanding", 55)], IMPACTS.holdPlan, 0)
      ]
    }
  ]
};

// Én hendelse per motstanderprofil, slik at motstanderen alltid setter sitt
// preg på kampen uavhengig av egen formasjon.
const OPPONENT_EVENTS = {
  high_press_opponent: {
    id: "opp_high_press",
    title: "Oppspillet ditt presses høyt",
    text: "Pressmaskinen jager keeper og stoppere i hver eneste oppbygging.",
    pressure: "high",
    options: [
      opt("calm_buildup", "Bygg roligere gjennom presset", [m("buildUpScore", 64), e("centralControl", 5)], IMPACTS.aggressive, 2),
      opt("go_direct", "Slå direkte over presset", [m("depthScore", 58)], IMPACTS.balanced, 1),
      opt("safe_long", "La keeper slå langt og trygt", [m("balanceScore", 50)], IMPACTS.defensive, 0)
    ]
  },
  low_block_opponent: {
    id: "opp_low_block",
    title: "Lav blokk stenger rommene",
    text: "Lavblokklaget parkerer bussen og gir deg ballen uten rom.",
    pressure: "medium",
    options: [
      opt("attack_wide", "Angrip bredere og flytt blokken", [m("widthScore", 62)], IMPACTS.balanced, 1),
      opt("quick_central", "Flytt ballen raskere sentralt", [m("buildUpScore", 62), e("centralControl", 5)], IMPACTS.balanced, 1),
      opt("patient", "Vær tålmodig og vent på feilen", [m("roleFitAverage", 60)], IMPACTS.holdPlan, 0)
    ]
  },
  direct_counter_opponent: {
    id: "opp_counter_threat",
    title: "Hvert balltap blir en kontring",
    text: "Kontringslaget venter bare på at du mister ballen på feil sted.",
    pressure: "high",
    options: [
      opt("protect_rest", "Beskytt restforsvaret", [m("restDefenseScore", 56), e("restDefenceSecurity", 5)], IMPACTS.defensive, 0),
      opt("safe_buildup", "Ta færre sjanser i oppbyggingen", [m("buildUpScore", 58)], IMPACTS.balanced, 0),
      opt("keep_attacking", "Fortsett å angripe med mange", [m("depthScore", 62)], IMPACTS.aggressive, 2)
    ]
  },
  possession_opponent: {
    id: "opp_possession_grind",
    title: "Motstanderen holder ballen i ro",
    text: "Ballbesitterne ruller laget ditt rundt og venter på åpningen.",
    pressure: "medium",
    options: [
      opt("press_higher", "Press høyere og bryt rytmen", [m("pressScore", 64), e("pressingIntensity", 6)], IMPACTS.aggressive, 1),
      opt("stay_compact", "Stå kompakt og vent", [m("balanceScore", 58)], IMPACTS.defensive, 0),
      opt("steer_wide", "Styr presset mot sidene", [c("coachUnderstanding", 56), m("pressScore", 56)], IMPACTS.balanced, 1)
    ]
  },
  physical_set_piece_opponent: {
    id: "opp_set_piece_threat",
    title: "Dødballer og dueller truer",
    text: "Duellaget lever på frispark, innkast og corner nær boksen din.",
    pressure: "medium",
    options: [
      opt("stay_disciplined", "Unngå unødige frispark", [m("balanceScore", 56)], IMPACTS.defensive, 0),
      opt("tight_marking", "Marker tett ved dødball", [e("defensiveSecurity", 5), m("restDefenseScore", 54)], IMPACTS.defensive, 0),
      opt("match_physical", "Svar med fysisk press", [m("pressScore", 60)], IMPACTS.aggressive, 1)
    ]
  }
};

// Alternative, style-based situations for return fixtures away from home.
// These still use the established decision checks and IMPACTS; they do not
// pretend that a real club used this tactic in a particular historical match.
const OPPONENT_AWAY_EVENTS = {
  high_press_opponent: {
    id: "opp_press_second_balls",
    title: "Andreballene etter høyt press",
    text: "Motstanderen stenger oppspillene. En lang ball frigjør presset, men midtbanen må vinne andreballen.",
    pressure: "high",
    options: [
      opt("play_out", "Spill gjennom første pressledd", [m("buildUpScore", 64), m("roleFitAverage", 58)], IMPACTS.aggressive, 2),
      opt("attack_second_ball", "Slå over presset og samle laget rundt andreballen", [m("balanceScore", 58), m("depthScore", 56)], IMPACTS.balanced, 1),
      opt("secure_shape", "Hold flere spillere bak ballen", [m("restDefenseScore", 55)], IMPACTS.defensive, 0)
    ]
  },
  low_block_opponent: {
    id: "opp_low_block_recycling",
    title: "Angrepet går på tvers av blokken",
    text: "Motstanderen samler seg foran eget felt. Du har ballen, men få åpne pasningslinjer.",
    pressure: "medium",
    options: [
      opt("switch_play", "Vend spillet raskt mot motsatt kant", [m("widthScore", 60), m("buildUpScore", 57)], IMPACTS.balanced, 1),
      opt("attack_pockets", "La en spiller søke rommet mellom leddene", [m("roleFitAverage", 60)], IMPACTS.aggressive, 1),
      opt("stay_patient", "La laget beholde kontroll og tålmodighet", [m("balanceScore", 56)], IMPACTS.holdPlan, 0)
    ]
  },
  direct_counter_opponent: {
    id: "opp_counter_second_wave",
    title: "Ny kontringsbølge etter klarering",
    text: "Laget får først ryddet unna, men motstanderen plukker opp andreballen og vender raskt opp.",
    pressure: "high",
    options: [
      opt("close_middle", "Sikre området foran stopperne", [m("restDefenseScore", 58), m("balanceScore", 54)], IMPACTS.defensive, 0),
      opt("press_receiver", "Jakt ballføreren før kontringen får fart", [m("pressScore", 63)], IMPACTS.aggressive, 2),
      opt("hold_lines", "Hold avstandene mellom lagdelene", [m("balanceScore", 58)], IMPACTS.holdPlan, 0)
    ]
  },
  possession_opponent: {
    id: "opp_possession_switch",
    title: "Motstanderen vender spillet bort fra presset",
    text: "Ballbesitterne lokker laget mot én side og skifter raskt til den andre.",
    pressure: "medium",
    options: [
      opt("shift_together", "Flytt hele laget samlet mot ballen", [m("balanceScore", 60)], IMPACTS.defensive, 0),
      opt("trap_receiver", "Press mottakeren umiddelbart etter vendingen", [m("pressScore", 62), m("widthScore", 56)], IMPACTS.aggressive, 1),
      opt("protect_center", "Gi bort kanten, men beskytt midten", [m("restDefenseScore", 56)], IMPACTS.balanced, 0)
    ]
  },
  physical_set_piece_opponent: {
    id: "opp_set_piece_second_ball",
    title: "Andreballen etter dødballen",
    text: "Første duell blir avklart, men motstanderen stiller opp for å skyte eller legge inn på nytt.",
    pressure: "high",
    options: [
      opt("clear_zone", "Press laget raskt ut etter klareringen", [m("pressScore", 60), m("balanceScore", 54)], IMPACTS.balanced, 1),
      opt("shield_box", "Bli kompakt og beskytt boksen", [m("restDefenseScore", 58)], IMPACTS.defensive, 0),
      opt("counter_fast", "Søk overgangen mens motstanderen står høyt", [m("depthScore", 62)], IMPACTS.aggressive, 2)
    ]
  }
};

// Analyseplanen gir ingen skjult kampbonus. Den gjør i stedet managerens valgte
// observasjonsfokus reelt ved å prioritere en EKSISTERENDE kampsituasjon som
// treffer det fokuset. Det er fortsatt valget i situasjonen som avgjør xG,
// momentum og risiko.
//
// Fokusene beskriver MOTSTANDEREN, derfor peker de på hvilke av våre etablerte
// lagmetrikker som blir satt på prøve når vi ser etter akkurat dette.
const ANALYSIS_FOCUS_EVENT_METRICS = Object.freeze({
  build_up: Object.freeze(["pressScore", "restDefenseScore", "balanceScore"]),
  press: Object.freeze(["buildUpScore", "depthScore", "roleFitAverage", "widthScore"]),
  transition: Object.freeze(["restDefenseScore", "depthScore", "balanceScore"]),
  spaces: Object.freeze(["widthScore", "balanceScore", "roleFitAverage"])
});

function eventMatchesOpponentAnalysis(event, opponentAnalysisPlan) {
  const focusId = opponentAnalysisPlan?.focusId || "";
  const metrics = ANALYSIS_FOCUS_EVENT_METRICS[focusId] || [];
  return Boolean(event?.relevantWhen?.metric && metrics.includes(event.relevantWhen.metric));
}

// Hvor relevant en hendelse er for lagets faktiske tilstand. Treff på
// relevantWhen gir +1. Like relevante kandidater fordeles deterministisk etter
// motstander, slik at en lang sesong får variasjon uten Math.random-flakiness.
//
// Analysefokus håndteres ETTER denne rangeringen: det garanterer én relevant
// situasjon, men får ikke omsortere resten av kampen eller påvirke noen tall.
function stableVariationScore(value) {
  let hash = 2166136261;
  for (const char of String(value || "")) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967295;
}

function scoreEventRelevance(event, tp, variationKey = "") {
  let score = stableVariationScore(`${variationKey}:${event?.id || ""}`) * 0.5;
  const rule = event.relevantWhen;
  if (rule && rule.metric) {
    const value = num(tp[rule.metric]);
    if (Number.isFinite(rule.below) && value < rule.below) score += 1;
    if (Number.isFinite(rule.above) && value > rule.above) score += 1;
  }
  return score;
}

// Genererer kampens 3 hendelser: to fra formasjonsfamilien (mest relevante
// først) og én fra motstanderprofilen i midten.
export function generateMatchdayEvents({ formation, tacticalProfile, opponent, opponentAnalysisPlan = null, ownCornerScenario = null, restartScenario = null, ownFreeKickScenario = null, penaltyScenario = null, finishingScenario = null } = {}) {
  const family = getFormationFamily(formation);
  const pool = FAMILY_EVENTS[family] || FAMILY_EVENTS.modern;
  const tp = tacticalProfile || {};

  // Return fixtures should not be an identical decision script. Match context
  // changes selection, but not the underlying tactical checks or outcomes.
  const variationKey = [
    opponent?.id || opponent?.baseStyleId || "opponent",
    opponent?.matchId || opponent?.fixtureId || opponent?.round || "",
    opponent?.homeAway || ""
  ].filter(Boolean).join(":");
  const rankedFamily = pool
    .map((event) => ({ event, score: scoreEventRelevance(event, tp, variationKey) }))
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.event);

  // Analyseplanen skal forme kampen, ikke skrive den. Velg derfor den høyest
  // rangerte hendelsen som matcher analysefokuset som ÉN garantert situasjon.
  // Den andre familiehendelsen følger den vanlige rangeringen uavhengig av om
  // den tilfeldigvis også er faglig relevant for samme brede analysefokus.
  const preparedEvent = opponentAnalysisPlan
    ? rankedFamily.find((event) => eventMatchesOpponentAnalysis(event, opponentAnalysisPlan)) || null
    : null;
  // Preserve the most relevant situation. Let the other situation vary among
  // the three strongest remaining candidates for distinct fixtures; with no
  // fixture context, keep the original top-two selection for old callers.
  const firstEvent = preparedEvent || rankedFamily[0] || null;
  const alternatives = rankedFamily.filter((event) => event.id !== firstEvent?.id);
  const hasFixtureContext = Boolean(
    opponent?.matchId || opponent?.fixtureId || opponent?.round || opponent?.homeAway
  );
  const companionIndex = hasFixtureContext && alternatives.length > 1
    ? Math.floor(stableVariationScore(`${variationKey}:companion`) * Math.min(3, alternatives.length))
    : 0;
  const companionEvent = alternatives[companionIndex] || alternatives[0] || null;
  const familyPicked = [firstEvent, companionEvent]
    .filter(Boolean)
    .sort((a, b) => rankedFamily.indexOf(a) - rankedFamily.indexOf(b));

  // Historiske stil-motstandere har egne id-er; de peker på en generisk
  // stil-familie via baseStyleId for å gjenbruke hendelsesbiblioteket.
  const opponentStyle = opponent?.baseStyleId || opponent?.id;
  const defaultOpponentEvent = (opponent?.homeAway === "away" && OPPONENT_AWAY_EVENTS[opponentStyle])
    || OPPONENT_EVENTS[opponent?.id] || OPPONENT_EVENTS[opponentStyle]
    || (opponent?.historicalExhibitionDecision === true ? {
      id: "opp_exhibition_balance",
      title: "Balansen i kampen",
      text: "Vurder om laget skal beholde kampplanen, øke angrepstrykket eller sikre rommene bak ballen. Dette er en generell spillsituasjon, ikke en historisk observert hendelse.",
      pressure: "medium",
      options: [
        opt("exhibition_hold", "Behold kampplanen", [m("roleFitAverage", 60)], IMPACTS.holdPlan, 0),
        opt("exhibition_attack", "Øk angrepstrykket", [m("depthScore", 62)], IMPACTS.aggressive, 1),
        opt("exhibition_protect", "Sikre restforsvaret", [m("restDefenseScore", 56)], IMPACTS.defensive, 0)
      ]
    } : null);
  // A documented set-piece focus can replace, not add to, the normal
  // opponent scenario. Fixture selection is a game assumption, not a rate
  // of historical corners/free kicks; no extra events or historical formation.
  const useSetPieceAlternative = hasFixtureContext &&
    opponent?.tacticalBehaviour?.setPiecePattern === "historical_set_piece_focus" &&
    stableVariationScore(variationKey + ":set-piece-focus") < 0.5;
  const alternativeSetPiece = opponent?.homeAway === "away"
    ? OPPONENT_AWAY_EVENTS.physical_set_piece_opponent
    : OPPONENT_EVENTS.physical_set_piece_opponent;
  const opponentEvent = useSetPieceAlternative
    ? { ...alternativeSetPiece,
        ...(opponent?.homeAway !== "away" ? {
          title:"Dødball mot boksen",
          text:"Motstanderen får en dødball nær boksen. Sikre første kontakt og rommet etter en eventuell klarering."
        } : {}) }
    : defaultOpponentEvent;

  const picked = [familyPicked[0], opponentEvent, familyPicked[1]].filter(Boolean).slice(0, 3);
  // An explicitly supplied scenario replaces only a non-prepared family slot.
  // No extra event, inferred corner frequency or changed opponent profile.
  if(picked.length===3&&opponentEvent&&validOwnCornerScenario(ownCornerScenario)&&
    picked[ownCornerScenario.period]?.id!==preparedEvent?.id){
    picked[ownCornerScenario.period]={id:"own_corner_scenario",title:"Egen corner",
      text:"Avtalt corner med leveringsmål, nedfallsansvar og sikring. Utfallet løses av kampmotoren.",
      pressure:"medium",cornerScenario:JSON.parse(JSON.stringify(ownCornerScenario)),
      options:[opt("confirm_corner_plan","Behold avtalt cornerplan",[],{xgFor:0,xgAgainst:0,momentum:0,clarity:0},0)]};
  }

  // One explicitly authored restart may replace an unused family slot.
  if(picked.length===3&&opponentEvent&&validRestartScenario(restartScenario)&&
    picked[restartScenario.period]?.id!==preparedEvent?.id&&picked[restartScenario.period]?.id!=="own_corner_scenario"){
    picked[restartScenario.period]={id:"restart_rule_scenario",title:"Regelstyrt igangsetting",
      text:"Dommerens beslutning avgjøres av det beskrevne regelforløpet, før taktisk spill.",pressure:"medium",
      restartScenario:JSON.parse(JSON.stringify(restartScenario)),
      options:[opt("confirm_restart_rule","Bekreft igangsettingssituasjon",[],{xgFor:0,xgAgainst:0,momentum:0,clarity:0},0)]};
  }

  // Explicit own free-kick routine, lower priority than corner or rule case.
  if(picked.length===3&&opponentEvent&&validOwnFreeKickScenario(ownFreeKickScenario)&&
    picked[ownFreeKickScenario.period]?.id!==preparedEvent?.id&&
    !["own_corner_scenario","restart_rule_scenario"].includes(picked[ownFreeKickScenario.period]?.id)){
    picked[ownFreeKickScenario.period]={id:"own_free_kick_scenario",title:"Eget frispark",
      text:"Avtalt frispark med regelkontroll, leveringsvei og sikring. Kampmotoren avgjør utfallet.",pressure:"medium",
      freeKickScenario:JSON.parse(JSON.stringify(ownFreeKickScenario)),
      options:[opt("confirm_free_kick_plan","Behold avtalt frisparkplan",[],{xgFor:0,xgAgainst:0,momentum:0,clarity:0},0)]};
  }

  if(picked.length===3&&opponentEvent&&validPenaltyScenario(penaltyScenario)&&
    picked[penaltyScenario.period]?.id!==preparedEvent?.id&&
    !["own_corner_scenario","restart_rule_scenario","own_free_kick_scenario"].includes(picked[penaltyScenario.period]?.id)){
    picked[penaltyScenario.period]={id:"penalty_scenario",title:"Straffespark",
      text:"Dommerens avgjørelse og det eventuelle straffesparkskuddet løses av kampmotoren.",pressure:"medium",
      penaltyScenario:JSON.parse(JSON.stringify(penaltyScenario)),
      options:[opt("confirm_penalty","Bekreft straffesparksituasjon",[],{xgFor:0,xgAgainst:0,momentum:0,clarity:0},0)]};
  }

  // An explicit open-play duel occupies one unprepared family slot.
  if(picked.length===3&&opponentEvent&&validFinishingDuel(finishingScenario)&&
    picked[finishingScenario.period]?.id!==preparedEvent?.id&&
    !["own_corner_scenario","restart_rule_scenario","own_free_kick_scenario","penalty_scenario"].includes(picked[finishingScenario.period]?.id)){
    picked[finishingScenario.period]={id:"finishing_duel_scenario",title:"Avslutningsduell",
      text:"Angriperens valg avhenger av ballkontroll, forsvarer og keeper. Kampmotoren avgjør utfallet.",pressure:"medium",
      finishingScenario:JSON.parse(JSON.stringify(finishingScenario)),
      options:[opt("confirm_finishing_duel","Bekreft avslutningssituasjon",[],{xgFor:0,xgAgainst:0,momentum:0,clarity:0},0)]};
  }

  // Dypkopi slik at sesjonen kan persisteres trygt i localStorage.
  return picked.map((event, index) => {
    const analysisPrepared = Boolean(preparedEvent && event.id === preparedEvent.id);
    return {
      sequence: index + 1,
      id: event.id,
      title: event.title,
      text: event.text,
      pressure: event.pressure || "medium",
      ...(event.cornerScenario?{cornerScenario:event.cornerScenario}:{}),
      ...(event.restartScenario?{restartScenario:event.restartScenario}:{}),
      ...(event.freeKickScenario?{freeKickScenario:event.freeKickScenario}:{}),
      ...(event.penaltyScenario?{penaltyScenario:event.penaltyScenario}:{}),
      ...(event.finishingScenario?{finishingScenario:event.finishingScenario}:{}),
      analysisPrepared,
      analysisPreparation: analysisPrepared
        ? {
            focusId: opponentAnalysisPlan.focusId,
            focusLabel: opponentAnalysisPlan.focusLabel || opponentAnalysisPlan.focusId,
            countermeasureLabel: opponentAnalysisPlan.countermeasureLabel || "",
            watch: opponentAnalysisPlan.watch || ""
          }
        : null,
      options: event.options.map((option) => ({
        id: option.id,
        label: option.label,
        checks: option.checks.map((check) => ({ ...check })),
        impact: { ...option.impact },
        risk: num(option.risk)
      }))
    };
  });
}

// ----------------------------------------------------------------------------
// D/E. Managerbeslutninger: vurdering og effekt.
// ----------------------------------------------------------------------------

// Norske navn på sjekk-kilder, til kort konsekvens-/forklaringstekst.
const CHECK_LABELS = {
  balanceScore: "balansen",
  restDefenseScore: "restforsvaret",
  pressScore: "presset",
  buildUpScore: "oppbyggingen",
  widthScore: "bredden",
  depthScore: "dybdetrusselen",
  relationshipScore: "rollerelasjonene",
  roleFitAverage: "rolleforståelsen",
  teamScore: "lagkvaliteten",
  attackingWidth: "systemets angrepsbredde",
  centralControl: "systemets sentrale kontroll",
  defensiveSecurity: "systemets defensive sikkerhet",
  transitionThreat: "systemets overgangstrussel",
  pressingIntensity: "systemets pressintensitet",
  restDefenceSecurity: "systemets restforsvar",
  coachUnderstanding: "trenerteamets systemforståelse",
  formationFamiliarity: "formasjonstilvenningen",
  roleFitClarity: "stabens rolletydelighet",
  tacticalLearningSpeed: "lagets taktiske læring"
};

function describeCheck(check) {
  return CHECK_LABELS[check?.key] || "lagets forutsetninger";
}

// Evaluerer én sjekk mot sesjonens snapshots: +1 oppfylt, -1 ikke oppfylt,
// 0 når kilden mangler (teller ikke mot spilleren).
function evaluateCheck(check, { tacticalProfile, matchEngineEffects, coachSnapshot }) {
  let value = null;

  if (check.type === "metric") {
    value = tacticalProfile ? Number(tacticalProfile[check.key]) : null;
  } else if (check.type === "effect") {
    value = matchEngineEffects ? Number(matchEngineEffects[check.key]) : null;
  } else if (check.type === "coach") {
    value = coachSnapshot ? Number(coachSnapshot[check.key]) : null;
  }

  if (!Number.isFinite(value)) {
    return 0;
  }

  if (Number.isFinite(check.min)) {
    return value >= check.min ? 1 : -1;
  }
  if (Number.isFinite(check.max)) {
    return value <= check.max ? 1 : -1;
  }
  return 0;
}

// Vurderer ett managervalg mot teamFit-snapshot, formasjonens
// matchEngineEffects og coachContext. Returnerer tone (positiv/nøytral/
// negativ), summerbare effekter og en kort konsekvenstekst.
export function resolveMatchdayDecision({ event, option, tacticalProfile, matchEngineEffects, coachSnapshot, trainingFocus } = {}) {
  if (!event || !option) {
    return null;
  }

  // The scripted corner owns its outcome before chance generation. The
  // subsequent acknowledgement must never add a second tactical effect.
  if((event.id==="own_corner_scenario"&&option.id==="confirm_corner_plan")||
    (event.id==="restart_rule_scenario"&&option.id==="confirm_restart_rule")||
    (event.id==="own_free_kick_scenario"&&option.id==="confirm_free_kick_plan")||
    (event.id==="penalty_scenario"&&option.id==="confirm_penalty")||
    (event.id==="finishing_duel_scenario"&&option.id==="confirm_finishing_duel"))return {
    tone:"neutral",effects:{eventScoreDelta:0,xgDeltaFor:0,xgDeltaAgainst:0,momentumDelta:0,riskDelta:0,tacticalClarityDelta:0},
    feedback:event.id==="finishing_duel_scenario"?"Avslutningssituasjonen er registrert; kampfasen avgjør utfallet.":event.id==="penalty_scenario"?"Straffesparksituasjonen er registrert; kampfasen avgjør utfallet.":event.id==="own_free_kick_scenario"?"Frisparkplanen er registrert; kampfasen avgjør utfallet.":event.id==="own_corner_scenario"?"Cornerplanen er registrert; kampfasen avgjør utfallet.":"Igangsettingssituasjonen er registrert; regelmotoren avgjør beslutningen.",tacticalPossession:null,
    metKeys:[],failedKeys:[],coachSoftened:false,trainingImpact:null};
  const ctx = { tacticalProfile, matchEngineEffects, coachSnapshot };
  const met = [];
  const failed = [];
  let score = 0;

  asArray(option.checks).forEach((check) => {
    const outcome = evaluateCheck(check, ctx);
    score += outcome;
    if (outcome > 0) met.push(check);
    if (outcome < 0) failed.push(check);
  });

  // Ukens treningsfokus er et lite tillegg, aldri hovedgrunnlaget. Relevante
  // grep kan vippe en marginal vurdering, mens restforsvar/dødball kan dempe
  // skaden i en hendelse laget faktisk trente på.
  const trainingSupport = evaluateTrainingDecisionSupport({ event, option, trainingFocus });
  score += trainingSupport.scoreBonus;

  // CoachContext mildner vanskelige valg: god systemforståelse eller
  // formasjonstilvenning redder ett feilet krav.
  const coachSupport =
    num(coachSnapshot?.coachUnderstanding) >= 60 || num(coachSnapshot?.formationFamiliarity) >= 60;
  let coachSoftened = false;
  if (score < 0 && coachSupport) {
    score += 1;
    coachSoftened = true;
  }

  // Høyt hendelsestrykk straffer risikofylte grep som ikke har dekning.
  if (event.pressure === "high" && num(option.risk) >= 2 && score <= 0) {
    score -= 1;
  }

  const tone = score > 0 ? "positive" : score === 0 ? "neutral" : "negative";

  const impact = option.impact || IMPACTS.holdPlan;
  const risk = num(option.risk);
  let effects;

  if (tone === "positive") {
    effects = {
      eventScoreDelta: 1,
      xgDeltaFor: impact.xgFor,
      xgDeltaAgainst: impact.xgAgainst,
      momentumDelta: impact.momentum,
      riskDelta: risk,
      tacticalClarityDelta: impact.clarity
    };
  } else if (tone === "neutral") {
    effects = {
      eventScoreDelta: 0,
      xgDeltaFor: impact.xgFor * 0.2,
      xgDeltaAgainst: impact.xgAgainst * 0.2,
      momentumDelta: 0,
      riskDelta: risk,
      tacticalClarityDelta: 0
    };
  } else {
    // Negativt utfall: grepet koster — mindre trussel fremover, mer trykk mot,
    // og risiko forsterker skaden. Stab med systemforståelse demper.
    const coachDamping = coachSupport ? 0.7 : 1;
    const trainingDamping = trainingSupport.eventMitigation ? 0.82 : 1;
    const damping = coachDamping * trainingDamping;
    effects = {
      eventScoreDelta: -1,
      xgDeltaFor: -Math.abs(impact.xgFor) * 0.6 * damping,
      xgDeltaAgainst: (Math.abs(impact.xgAgainst) * 0.8 + risk * 0.1) * damping,
      momentumDelta: -Math.max(1, Math.abs(impact.momentum)) * damping,
      riskDelta: risk + 1,
      tacticalClarityDelta: -1
    };
  }

  effects = Object.fromEntries(
    Object.entries(effects).map(([key, value]) => [key, round2(num(value))])
  );

  let feedback;
  if (tone === "positive") {
    const reason = met[0] ? ` Sterk ${describeCheck(met[0])} gjorde grepet trygt.` : "";
    feedback = `Grepet satt: laget tok kontroll på situasjonen.${reason}`;
  } else if (tone === "neutral") {
    feedback = "Grepet endret lite — kampbildet fortsatte omtrent som før.";
  } else {
    const reason = failed[0] ? ` Svak ${describeCheck(failed[0])} gjorde laget sårbart.` : "";
    const softened = coachSoftened || coachSupport ? " Trenerteamet dempet skaden noe." : "";
    const trained = trainingSupport.eventMitigation ? ` Ukens ${trainingFocus?.name?.toLowerCase() || "trening"} dempet risikoen.` : "";
    feedback = `Grepet slo feil: motstanderen utnyttet situasjonen.${reason}${softened}${trained}`;
  }

  return {
    tone,
    effects,
    feedback,
    // The authoritative engine owns tactical decisions AND their linked
    // possession account, so UI and headless simulations cannot disagree.
    tacticalPossession: resolveTacticalPossession({
      event, decision: { optionId: option.id, tone, effects }
    }),
    metKeys: met.map((check) => check.key),
    failedKeys: failed.map((check) => check.key),
    coachSoftened,
    trainingImpact: trainingSupport.relevant
      ? {
          focusId: trainingFocus?.focusId || null,
          focusName: trainingFocus?.name || "Treningsfokus",
          scoreBonus: trainingSupport.scoreBonus,
          mitigatedRisk: trainingSupport.eventMitigation
        }
      : null
  };
}

// ----------------------------------------------------------------------------
// A. Sesjonsmodell: én kampdag med faser pre_match → event_1..3 → resolved.
// ----------------------------------------------------------------------------

// Oppretter en ny kampdagsesjon med motstander, snapshots og genererte
// hendelser. app.js eier lagringen (localStorage) og faseflyten.
export const MATCH_MARKING_SYSTEMS=Object.freeze(["zonal","man_oriented","hybrid"]);

export function applyMatchMarkingSystem(session,system) {
  if(session?.abandonment||session?.causalDefensiveMarkingSystemVersion!==1||session.phase==="resolved"||
    !MATCH_MARKING_SYSTEMS.includes(system)||session.markingSystem===system)return session;
  return discardInvalidIndividualMarking({...session,markingSystem:system,markingSystemChanges:[...asArray(session.markingSystemChanges),
    {from:session.markingSystem??null,to:system,afterSegments:asArray(session.timeline).length}]});
}

const leaguePressEscapeOpponents = new Map([["brann", "Brann"], ["rosenborg", "Rosenborg"]]);

function isEvaluatedPressEscapeTrigger(trigger) {
  return ["repeated_central_build_up_block", "repeated_league_build_up_losses"].includes(trigger?.basis);
}

function isLeaguePressEscapePolicy(policy) {
  return ["league_home_press_escape", "league_brann_home_press_escape"].includes(policy?.basis);
}

export function createLeaguePressEscapePolicy(opponent, initialPlan, nextPlan, catalogue) {
  if (!leaguePressEscapeOpponents.has(opponent?.id) || opponent.isClubProfile !== true || opponent.isPlayoff ||
      opponent.homeAway !== "home" || !opponent.matchId || !opponent.matchupStyles?.includes("high_press") ||
      opponent.tacticalBehaviour?.pressCoordination !== "collective" ||
      opponent.tacticalBehaviour?.passingLaneCover !== "central" ||
      !["patient_build_up","direct_second_balls"].includes(initialPlan?.id) || nextPlan?.id !== "direct_second_balls") return null;
  const ids=["patient_build_up","direct_second_balls","wide_fast_433"];
  const plans=ids.map(id=>asArray(catalogue).find(p=>p?.id===id));
  const complete=plans.every(p=>p?.name && Array.isArray(p.gameStates));
  const decisionPlans=complete?plans.map(({id,name,family,intent,gameStates,pressing,tempo,width,buildUp,defensiveLine})=>
    ({id,name,family,intent,gameStates:[...gameStates],pressing,tempo,width,buildUp,defensiveLine})):null;
  return {basis:"league_home_press_escape", ...(decisionPlans?{decisionPlans,wingVersion:1}:{}), nextPlan, directResponseVersion:1, returnVersion:1, rotationVersion:1};
}

export function createMatchdaySession({ teamFit, formation, tactic, activeClassifications, coachContext, opponent, trainingFocus, formationKnowledge, offPitchContext, relationships, staffIdentity, roleFamiliarityBonus, weaknessWorkBonus, benchPlayers, roles, conditionPenalty, conditionByPlayerId, motivationModifier, opponentAnalysisPlan, ownCornerScenario, restartScenario, ownFreeKickScenario, penaltyScenario, finishingScenario, phaseResponsibilityPlan, autonomousPlanScenario, opponentIdentityContext } = {}) {
  const matchOpponent = opponent || pickOpponentProfile();

  // Formasjons-matchup mot motstanderens spillestil (Formation Knowledge Engine).
  // Krever at app.js sender inn valgt formasjons kunnskapsoppslag; null ellers.
  const formationMatchup = formationKnowledge
    ? evaluateFormationMatchupVsOpponent(formationKnowledge, matchOpponent.matchupStyles, matchOpponent.name)
    : null;

  // Historical Opponent Archetypes v1: når motstanderen er en historisk stil-
  // profil (har styleTraits), beregn en forklarende matchup-vurdering mot lagets
  // ledd. Null for de generiske profilene (trygg degradering).
  const historicalMatchup = matchOpponent.styleTraits
    ? evaluateHistoricalOpponentMatchup({
        teamFit,
        formation,
        tactic,
        trainingFocus,
        opponentProfile: matchOpponent,
        relationships: relationships || teamFit?.relationships || null,
        offPitchContext
      })
    : null;

  const strength = calculateMatchStrength({ teamFit, formation, activeClassifications, formationMatchup, roleFamiliarityBonus, weaknessWorkBonus, conditionPenalty, motivationModifier });
  const tp = strength.tacticalProfile;

  // roleFitAverage trengs av flere hendelses-sjekker, men er ikke del av v1-
  // profilen. Legges til additivt i sesjonens snapshot.
  const tacticalProfile = {
    ...tp,
    roleFitAverage: clamp(num(teamFit?.metrics?.roleFitAverage))
  };
  Object.entries(trainingFocus?.metricBonuses || {}).forEach(([metric, bonus]) => {
    if (Number.isFinite(Number(tacticalProfile[metric]))) {
      tacticalProfile[metric] = clamp(num(tacticalProfile[metric]) + num(bonus));
    }
  });

  const historical = teamFit?.historicalFormationFit || {};


  // Forklaringsgrunnlag (Match Explanation v1.5): snapshot av relasjoner og
  // off-pitch-kontekst SLIK DE VAR FØR KAMPEN. Lagres på sesjonen så
  // finalizeMatchdaySession kan forklare hvorfor utfallet ble som det ble — og
  // så forklaringen overlever en reload (den persisteres på resultatet, ikke på
  // den flyktige app-staten). Begge er valgfrie; mangler de, blir forklaringen
  // tynnere men fortsatt gyldig. app.js eier all lasting/normalisering.
  const relationshipSource = relationships || teamFit?.relationships || null;
  const relationshipSnapshot = relationshipSource
    ? {
        relationshipScore: clamp(num(relationshipSource.relationshipScore)),
        positiveRelations: asArray(relationshipSource.positiveRelations).map((relation) => ({
          title: relation?.title || "",
          explanation: relation?.explanation || "",
          points: num(relation?.points),
          roleIds: asArray(relation?.roleIds)
        })),
        negativeRelations: asArray(relationshipSource.negativeRelations).map((relation) => ({
          title: relation?.title || "",
          explanation: relation?.explanation || "",
          points: num(relation?.points),
          roleIds: asArray(relation?.roleIds)
        }))
      }
    : null;
  const offPitchSnapshot = offPitchContext && typeof offPitchContext === "object" ? { ...offPitchContext } : null;
  // Keep role- and tactic-specific source evidence per starter so replacements
  // can alter only FUTURE match periods, without recomputing the whole team.
  const sourcedBySlot = new Map(asArray(teamFit?.assignments)
    .filter((assignment) => assignment?.player?.id && assignment?.slot?.slotId)
    .map((assignment) => [assignment.slot.slotId,
      sourcedMetricBonusesForAssignment(assignment, tactic)]));
  const sourcedLineupSnapshot = createLineupSnapshot(teamFit, {
    freshnessByPlayerId: conditionByPlayerId || {}
  }).map((entry) => ({
    ...entry,
    sourcedMetricBonuses: sourcedBySlot.get(entry.slotId) || {}
  }));
  const events = generateMatchdayEvents({formation,tacticalProfile,opponent:matchOpponent,opponentAnalysisPlan,
    ownCornerScenario:validOwnCornerScenario(ownCornerScenario,sourcedLineupSnapshot)?ownCornerScenario:null,restartScenario,
    ownFreeKickScenario:validOwnFreeKickScenario(ownFreeKickScenario,sourcedLineupSnapshot)?ownFreeKickScenario:null,
    penaltyScenario:validPenaltyScenario(penaltyScenario,sourcedLineupSnapshot)?penaltyScenario:null,
    finishingScenario:validFinishingDuel(finishingScenario,sourcedLineupSnapshot)?finishingScenario:null});
  // The opponent XI is an identity snapshot only. No rating or match effects.
  const opponentIdentity = opponentIdentityContext
    ? createOpponentFixtureIdentity({opponent:matchOpponent,
        formations:opponentIdentityContext.formations,players:opponentIdentityContext.players,
        ownPlayerIds:[...sourcedLineupSnapshot.map(p=>p.playerId),...asArray(benchPlayers).map(p=>p?.id)]})
    : null;
  const kickoffSourcedBonuses = aggregateSourcedMetricBonuses(sourcedLineupSnapshot);
  const sourcedSubstitutionBaseline = {
    tacticalProfile: Object.fromEntries(Object.keys(kickoffSourcedBonuses)
      .map((metric) => [metric, clamp(num(tacticalProfile[metric]))])),
    bonuses: kickoffSourcedBonuses
  };

  return {
    version: 2,
    // Explicit opt-in for NEW matches. Existing in-progress saves keep their
    // original v6 build-up model until their match is completed.
    causalTransitionsVersion: 1,
    // Explicit ball-loss scenarios can choose counterpress, delay or fall.
    causalDefensiveTransitionChoiceVersion: 1,
    causalDynamicRestDefenceVersion: 1,
    causalTeamLineSpacingVersion: 1,
    causalPhaseResponsibilitiesVersion: 1,
    phaseResponsibilityPlan:resolvePhaseResponsibilities(phaseResponsibilityPlan,sourcedLineupSnapshot,tactic?.id)
      ?JSON.parse(JSON.stringify(phaseResponsibilityPlan)):null,
    // New matches only: compare documented support roles before the same high-press phase.
    causalMeetingForwardDecisionVersion: 4,
    causalDirectFlickVersion: 1,
    // Activate causal compact-block actions only for newly started matches.
    causalCompactBlockVersion: 1,
    // New matches can respond to a prior simulated central attack with a compatible width unit.
    causalWidthRestorationVersion: 1,
    causalHalfspaceResponseVersion: 1,
    causalTacticalSpaceVersion: 1,
    causalPeriodSpaceRegisterVersion: 1,
    causalPeriodSpaceEvaluationVersion: 1,
    causalAutonomousSpaceChoiceVersion: 1,
    causalOpponentReactionWindowsVersion: 1,
    causalCollectiveOpponentCoverVersion: 1,
    causalOpponentFormationGeometryVersion: 1,
    causalOpponentTacticalMemoryVersion: 1,
    causalOwnCounterTimingVersion: 1,
    causalOwnCounterRunsVersion: 1,
    causalOwnCounterPathsVersion: 1,
    causalOwnCounterTempoVersion: 1,
    causalCollectiveAttackShapeVersion: 1,
    causalLocalSpaceVersion: 1,
    causalLocalPassVersion: 1,
    // Only new matches opt in to pre-chance pressing/escape sequences.
    causalPressingVersion: 1,
    causalFirstDefenderDecisionVersion: 1,
    causalFirstDefenderSteeringVersion: 1,
    causalDefensiveTriangleVersion: 1,
    causalFirstDefenderDuelVersion: 1,
    causalCollectivePressTriggerVersion: 1,
    causalCollectiveRestPressVersion: 1,
    causalFalsePressVersion: 1,
    // v7.1: new matches can adapt a KNOWN switch-play route after an
    // evidenced opponent reaction; existing saves retain their prior logic.
    causalOpponentFlankAdaptationVersion: 1,
    // v7.2: prefer a VERIFIED weak outlet only when multiple routes
    // were explicitly authored, never from missing scouting evidence.
    causalOpponentRouteAdaptationVersion: 1,
    // v7.3: new games can compare each executed escape with prior
    // simulated press phases, without changing the v7.2 choice or xG.
    causalOpponentSequenceVersion: 1,
    // v7.4: the manager can deliberately reallocate verified route cover
    // after watching a completed, played press sequence.
    causalManagerPressCounterVersion: 1,
    // v7.5: once a documented press escape passes our rest defence, price
    // the SINGLE resulting chance by its named route. Existing saves stay
    // route-neutral; unknown outlets cannot acquire inferred chance quality.
    causalRouteChanceQualityVersion: 1,
    // v7.6: direct outlets reuse the SAME protection draw for the first
    // duel and second ball. Explicit authored support may contest an
    // existing specialist cover term; old saves retain v7.5 behaviour.
    causalDirectSecondBallVersion: 1,
    // v7.7: only NEW matches can convert verified second-ball recovery
    // into one bounded offensive phase contribution through known roles.
    // Older saves have no release flag and preserve earlier xG.
    causalSecondBallReleaseVersion: 1,
    // v7.8: verified, explicitly authored opponent counterpress can stop
    // the central rebound release or route it through known wide support.
    // Older saved matches keep the original central-release calculation.
    causalSecondBallCounterpressVersion: 1,
    // New matches may lose a newly won ball to a sourced immediate counterpress.
    causalRegainCounterpressVersion: 1,
    // New matches may choose to retain after a simulated controlled regain,
    // only with explicit period-scoped evidence. No separate chance phase.
    causalOwnRegainTransitionVersion: 1,
    // Local overload choices reuse the existing controlled-regain phase.
    causalLocalCounterOverloadVersion: 1,
    // Only completed collective press phases affect subsequent press effort.
    causalOpponentPressWorkloadVersion: 1,
    // v7.9: explicitly authored terminal third-man/box continuations
    // replace only the existing v7.5 route-specific xG price. Old saves,
    // missing role evidence and other routes retain previous behaviour.
    causalRouteFinishVersion: 1,
    // v8.0: only new matches can resolve a supported canonical four-step
    // sequence as a directional period event, when specialised v6 phases do
    // not apply. Old saved matches keep their scalar matchup projection.
    causalDirectionalSequenceVersion: 1,
    // Only new matches can resolve a sourced opponent off-ball run pattern.
    causalOpponentRunVersion: 1,
    causalRunMarkingSystemVersion: 1,
    causalNamedMarkingHoldingMidfielderVersion: 1,
    causalDynamicDefensiveLineVersion: 1,
    // New matches can resolve a sourced switch-to-cross attack pattern.
    causalOpponentSwitchCrossVersion: 1,
    causalCollectiveSideShiftVersion: 1,
    causalCollectiveShiftGeometryVersion: 1,
    causalDefensiveRunnerHandoffVersion: 1,
    causalDefensiveMarkingSystemVersion: 1,
    causalLeagueMarkingSystemVersion: 1,
    markingSystem: MATCH_MARKING_SYSTEMS.includes(tactic?.markingSystem)?tactic.markingSystem:null,
    markingSystemChanges: [],
    causalOpponentZonalShiftVersion: 1,
    causalOpponentRehearsedOutletVersion: 1,
    causalOpponentDirectSecondBallVersion: 1,
    causalSecondBallMarkingVersion: 1,
    causalOpponentSetPieceVersion: 1,
    causalCornerDefenceVersion: 1,
    causalOwnCornerVersion: 1,
    causalRestartRulesVersion: 1,
    causalOwnFreeKickVersion: 1,
    causalPenaltyVersion: 1,
    causalFinishingDuelVersion: 1,
    causalSourcedCreativeBreakthroughVersion: 1,
    causalOpponentCreativeAlternativeVersion: 1,
    causalOpponentFullbackOverlapVersion: 1,
    causalOverlapMarkingVersion: 1,
    causalOpponentShortCombinationVersion: 1,
    causalOpponentAttackAdaptationVersion: 1,
    causalOpponentThreeSpaceVersion: 1,
    causalThreeSpaceMarkingVersion: 1,
    causalOpponentDribbleDisplacementVersion: 1,
    causalOpponentSupportStrikerVersion: 1,
    causalOpponentSelectiveTransitionVersion: 1,
    causalDoubleMidfieldScreenVersion: 1,
    causalOpponentKeeperBuildUpVersion: 1,
    causalOpponentWingbackPinVersion: 1,
    causalWingbackPinMarkingVersion: 1,
    // New matches can release a counterattack after a sourced cross exposure.
    causalOpponentCrossRecoveryVersion: 1,
    // In-match fatigue uses the current match clock and existing freshness model.
    causalOpponentRunFatigueVersion: 1,
    // Four remaining plans opt in only on new match sessions.
    causalGameControlVersion: 1,
    sourcedSubstitutionVersion: 2,
    sourcedSubstitutionBaseline,
    id: `matchday-session-${Date.now()}`,
    createdAt: new Date().toISOString(),
    phase: "pre_match",
    opponent: { ...matchOpponent },
    ...(opponentIdentity?{opponentIdentity}:{}),
    formationKnowledge: formationKnowledge ? { ...formationKnowledge } : null,
    formationMatchup,
    historicalMatchup,
    selectedFormationId: formation?.id || null,
    selectedTacticId: tactic?.id || null,
    tacticSnapshot: tactic
      ? {
          id: tactic.id || null,
          name: tactic.name || "",
          family: tactic.family || "",
          intent: tactic.intent || "",
          gameStates: asArray(tactic.gameStates).slice(),
          pressing: tactic.pressing || "",
          tempo: tactic.tempo || "",
          width: tactic.width || "",
          buildUp: tactic.buildUp || "",
          defensiveLine: tactic.defensiveLine || ""
        }
      : null,
    formationSnapshot: strength.formationProfile,
    matchEngineEffects:
      formation?.matchEngineEffects && typeof formation.matchEngineEffects === "object"
        ? { ...formation.matchEngineEffects }
        : null,
    teamFitSnapshot: {
      tacticalProfile,
      historicalScore: num(historical.historicalScore)
    },
    // Kildebelagte individuelle bidrag VED AVSPARK. Ved et senere innbytte
    // kan ikke originalspilleren krediteres alle 90 minuttene.
    sourcedStartersSnapshot: Object.fromEntries(
      Object.entries(teamFit?.sourcedSkillTendencies || {})
        .filter(([, contribution]) => Number(contribution?.bonus) > 0)
        .map(([metric, contribution]) => [metric, {
          bonus: Math.min(6, Math.max(0, num(contribution.bonus))),
          players: asArray(contribution.players).filter((name) => typeof name === "string").slice(0, 3)
        }])
    ),
    // Elleveren slik den står ved avspark. Uten den tilhørte målene ingen, og
    // sesongen kunne ikke fortelle hvem som faktisk leverte.
    lineupSnapshot: sourcedLineupSnapshot,
    // Benken, med hvor godt hver spiller ville passet på hver av de elleve
    // plassene. Regnet én gang her, slik at et innbytte kan vurderes uten at
    // sesjonen må bære roller og taktikk videre.
    benchSnapshot: createBenchSnapshot({ benchPlayers, teamFit, tactic, roles,
      freshnessByPlayerId: conditionByPlayerId || {} }),
    substitutions: [],
    playedPlayers: [],
    strengthSnapshot: {
      finalStrength: strength.finalStrength,
      baseTeamScore: strength.baseTeamScore,
      modifiers: strength.modifiers
    },
    coachSnapshot: coachContext
      ? {
          coachUnderstanding: clamp(num(coachContext.coachUnderstanding) + num(trainingFocus?.coachBonuses?.coachUnderstanding)),
          formationFamiliarity: clamp(num(coachContext.formationFamiliarity) + num(trainingFocus?.coachBonuses?.formationFamiliarity)),
          tacticalLearningSpeed: num(coachContext.tacticalLearningSpeed),
          roleFitClarity: clamp(num(coachContext.roleFitClarity) + num(trainingFocus?.coachBonuses?.roleFitClarity))
        }
      : null,
    trainingFocus: trainingFocus ? { ...trainingFocus } : null,
    // Analyseplanen påvirker bare hvilke eksisterende situasjoner som prioriteres
    // over. Den endrer aldri styrke, checks, impact eller xG direkte.
    opponentAnalysisPlan: opponentAnalysisPlan ? { ...opponentAnalysisPlan } : null,
    staffIdentitySnapshot: staffIdentity && typeof staffIdentity === "object" ? { ...staffIdentity } : null,
    relationshipSnapshot,
    offPitchSnapshot,
    events,
    decisions: [],
    // Kampplanen kan byttes underveis. Byttene ligger her og summeres sammen
    // med managergrepene — de er beslutninger på lik linje, med en pris.
    planChanges: [],
    ...((autonomousPlanScenario?.basis === "authored_press_escape_plan" || isLeaguePressEscapePolicy(autonomousPlanScenario)) && autonomousPlanScenario.nextPlan
      ? {autonomousPlanScenario:{basis:autonomousPlanScenario.basis,
        ...(["modern_433","4-3-3"].includes(formation?.id) && Array.isArray(autonomousPlanScenario.decisionPlans)
          ?{...(autonomousPlanScenario.wingVersion===1?{wingVersion:1}:{}),decisionPlans:JSON.parse(JSON.stringify(autonomousPlanScenario.decisionPlans))}:{}),
        ...(autonomousPlanScenario.rotationVersion===1 ? {rotationVersion:1} : {}),
        ...(autonomousPlanScenario.returnVersion===1 ? {returnVersion:1} : {}),
        nextPlan:{...autonomousPlanScenario.nextPlan,
          gameStates:asArray(autonomousPlanScenario.nextPlan.gameStates).slice()},
        ...(isLeaguePressEscapePolicy(autonomousPlanScenario) && autonomousPlanScenario.directResponseVersion===1
          ? {directResponseVersion:1} : {}),
        ...(autonomousPlanScenario.basis === "authored_press_escape_plan" && autonomousPlanScenario.returnPolicy?.basis==="authored_controlled_build_up_return" &&
          autonomousPlanScenario.returnPolicy.returnPlan?.id==="patient_build_up"
          ? {returnPolicy:{basis:autonomousPlanScenario.returnPolicy.basis,
              returnPlan:{...autonomousPlanScenario.returnPolicy.returnPlan,
                gameStates:asArray(autonomousPlanScenario.returnPolicy.returnPlan.gameStates).slice()}}}
          : {})}}
      : {}),
    // Planen du VELGER skal telle mot denne motstanderen fra avspark, ikke bare
    // hvis du tilfeldigvis bytter underveis. Uten dette var kampplanvalget
    // gratis så lenge du lot det stå.
    planMatchup: evaluatePlanVsOpponent(tactic, matchOpponent, { tacticalProfile }),
    // Motstanderens egne justeringer gjennom kampen.
    opponentAdjustments: [],
    // Målene laget scorer, med scorer og målgivende. Fylles av kampklokka.
    goalCredits: [],
    // Løpende stilling og periodevis tidslinje. Kampen har en resultattavle nå.
    score: { for: 0, against: 0 },
    timeline: [],
    // Minutt for minutt: hver sjanse og hvert mål, med minutt og stilling.
    minuteLog: [],
    // Live-avspilling: hvor langt kampklokka er SETT av manageren. Perioden er
    // ferdig avgjort i motoren; dette er bare hvor mye som er avdekket.
    liveMinute: 0
  };
}

// One shared tactical-profile projection for a REAL midmatch change and its
// read-only manager preview. Delta carries forward training and substitutions
// already present in session snapshot, without overwriting played periods.
// Unknown input => unchanged snapshot; never invent individual skills.
export function projectMatchPlanTacticalProfile(tacticalProfile, currentTeamFit, nextTeamFit) {
  if (!tacticalProfile || !currentTeamFit?.metrics || !nextTeamFit?.metrics) {
    return tacticalProfile;
  }
  const shifted = { ...tacticalProfile };
  const keys = ["balanceScore", "widthScore", "depthScore",
    "buildUpScore", "pressScore", "restDefenseScore"];
  keys.forEach((key) => {
    const before = currentTeamFit.metrics[key];
    const after = nextTeamFit.metrics[key];
    if (Number.isFinite(before) && Number.isFinite(after) &&
        Number.isFinite(tacticalProfile[key])) {
      shifted[key] = clamp(tacticalProfile[key] + after - before);
    }
  });
  return shifted;
}

// Bytt kampplan midt i kampen. Returnerer en NY sesjon (motoren muterer ikke),
// eller den samme sesjonen når byttet ikke gir mening (ferdig kamp, samme plan).
export function applyMatchPlanChange(session, nextPlan, { opponent, currentTeamFit, nextTeamFit, currentPlanData, players, roles } = {}) {
  if (!session || typeof session !== "object") return session;
  if (session.phase === "resolved" || session.abandonment) return session;

  const storedPlan = session.activePlanSnapshot || session.tacticSnapshot || null;
  // Resolve the complete canonical plan when available. Older saved matches
  // stored only the tactical axes and NOT gameStates, which falsely made every
  // old plan look unfit and gifted 0.9 "improvement" at the next switch.
  const currentPlan = currentPlanData?.id === storedPlan?.id ? currentPlanData : storedPlan;
  const eventIndex = getSessionEventIndex(session);
  const totalEvents = asArray(session.events).length;
  const eventsRemaining = eventIndex === null
    ? totalEvents
    : Math.max(0, totalEvents - (eventIndex + 1));

  // Recalculate the SIX live tactical dimensions for the same selected XI
  // and roles under the new tactic. The delta preserves prior training
  // improvements and substitutions in the active match snapshot and changes
  // only upcoming periods. Without both inputs (old saves/test callers),
  // preserve the original snapshot instead of inventing a team rating.
  const previousProfile = session.teamFitSnapshot?.tacticalProfile;
  let nextTacticalProfile = projectMatchPlanTacticalProfile(
    previousProfile, currentTeamFit, nextTeamFit
  );

  // After a tactical switch the substitution baseline MUST describe the new
  // tactical profile, not kick-off's original plan. Otherwise any later
  // substitution restores the old pressing/width/rest-defence values.
  // When real roster records are available, rebuild source-confirmed player
  // contributions and bench fit for the NEW plan. No guessed attributes.
  let updatedLineup = session.lineupSnapshot;
  let updatedBench = session.benchSnapshot;
  let updatedBaseline = session.sourcedSubstitutionBaseline;
  if (nextTacticalProfile !== previousProfile
      && session.sourcedSubstitutionVersion === 2
      && session.sourcedSubstitutionBaseline) {
    const allPlayers = Array.isArray(players) ? players : [];
    const allRoles = Array.isArray(roles) ? roles : [];
    const playerById = new Map(allPlayers.filter((p) => p?.id).map((p) => [p.id, p]));
    const roleById = new Map(allRoles.filter((r) => r?.id).map((r) => [r.id, r]));
    const currentEntries = asArray(session.lineupSnapshot);
    const canRecompute = currentEntries.length > 0 && allPlayers.length > 0 && allRoles.length > 0
      && currentEntries.every((entry) => playerById.has(entry.playerId)
        && roleById.has(entry.roleId) && entry.slotId && entry.position);
    if (canRecompute) {
      const assignments = currentEntries.map((entry) => ({
        player: playerById.get(entry.playerId),
        role: roleById.get(entry.roleId),
        slot: { slotId: entry.slotId, position: entry.position }
      }));
      const previousBonuses = aggregateSourcedMetricBonuses(currentEntries);
      updatedLineup = currentEntries.map((entry, i) => ({
        ...entry,
        sourcedRecoverySkills: sourcedRecoverySkillsForPlayer(assignments[i].player),
        sourcedDefensiveReactionSkills: sourcedDefensiveReactionSkillsForPlayer(assignments[i].player),
        sourcedCreativeSkills: sourcedCreativeSkillsForPlayer(assignments[i].player),
        sourcedAerialSkills: sourcedAerialSkillsForPlayer(assignments[i].player),
        sourcedHoldUpSkills: sourcedHoldUpSkillsForPlayer(assignments[i].player),
        sourcedReceivingSkills: sourcedReceivingSkillsForPlayer(assignments[i].player),
        sourcedMetricBonuses: sourcedMetricBonusesForAssignment(assignments[i], nextPlan)
      }));
      const activeBonuses = aggregateSourcedMetricBonuses(updatedLineup);
      const newBenchPlayers = asArray(session.benchSnapshot)
        .map((entry) => playerById.get(entry.playerId)).filter(Boolean);
      if (newBenchPlayers.length === asArray(session.benchSnapshot).length) {
        updatedBench = createBenchSnapshot({
          benchPlayers: newBenchPlayers, teamFit: { assignments }, tactic: nextPlan, roles: allRoles,
          ...(session.causalOpponentRunFatigueVersion === 1 ? {
            freshnessByPlayerId: Object.fromEntries(asArray(session.benchSnapshot)
              .filter(entry => Number.isFinite(entry.startFreshness))
              .map(entry => [entry.playerId, entry.startFreshness]))
          } : {})
        });
      }
      // The full-XI teamFit delta already contains its sourced contribution.
      // Replace just that part with contributions from players who are
      // ACTUALLY on the pitch (which may include earlier substitutes).
      const adjusted = { ...nextTacticalProfile };
      for (const key of Object.keys(activeBonuses)) {
        const oldXI = currentTeamFit?.sourcedSkillTendencies?.[key]?.bonus;
        const newXI = nextTeamFit?.sourcedSkillTendencies?.[key]?.bonus;
        if (Number.isFinite(oldXI) && Number.isFinite(newXI)) {
          const correction = (activeBonuses[key] - previousBonuses[key]) - (newXI - oldXI);
          adjusted[key] = clamp(adjusted[key] + correction);
        }
      }
      nextTacticalProfile = adjusted;
    }
    updatedBaseline = {
      tacticalProfile: { ...nextTacticalProfile },
      bonuses: aggregateSourcedMetricBonuses(updatedLineup)
    };
  }
  const change = createPlanChange({
    fromPlan: currentPlan,
    toPlan: nextPlan,
    session,
    opponent: opponent || session.opponent,
    eventsRemaining,
    nextTacticalProfile
  });
  if (!change) return session;

  const next = { ...session };
  const previousChanges = asArray(session.planChanges).map(previous =>
    (isEvaluatedPressEscapeTrigger(previous.trigger) || ["league_controlled_return","league_route_choice"].includes(previous.trigger?.basis)) &&
      previous.evaluation?.status === "pending"
      ? {...previous, evaluation:{...previous.evaluation, status:"interrupted"}}
      : previous);
  // Older or synthetic sessions may have no phase. Keep the log JSON-stable.
  next.planChanges = [...previousChanges, {
    ...change, ...(session.matchClockVersion===2?{atSegment:asArray(session.timeline).length}:{}),
    ...(session.phase !== undefined ? { atPhase: session.phase } : {})
  }];
  next.selectedTacticId = nextPlan?.id || next.selectedTacticId;
  if (updatedBaseline !== session.sourcedSubstitutionBaseline) {
    next.lineupSnapshot = updatedLineup;
    next.benchSnapshot = updatedBench;
    next.sourcedSubstitutionBaseline = updatedBaseline;
  }
  if (nextTacticalProfile !== previousProfile) {
    next.teamFitSnapshot = {
      ...session.teamFitSnapshot,
      tacticalProfile: nextTacticalProfile
    };
  }
  next.planMatchup = evaluatePlanVsOpponent(nextPlan, next.opponent, {
    tacticalProfile: nextTacticalProfile
  });
  next.minuteLog = logMatchMoment(next, {
    type: "plan",
    side: "for",
    detail: `Kampplan: ${change.fromPlanName || "start"} → ${change.toPlanName}`
  }).minuteLog;
  next.activePlanSnapshot = {
    id: nextPlan?.id || null,
    name: nextPlan?.name || "",
    family: nextPlan?.family || "",
    intent: nextPlan?.intent || "",
    gameStates: asArray(nextPlan?.gameStates).slice(),
    pressing: nextPlan?.pressing || "",
    tempo: nextPlan?.tempo || "",
    width: nextPlan?.width || "",
    buildUp: nextPlan?.buildUp || "",
    defensiveLine: nextPlan?.defensiveLine || ""
  };
  return discardInvalidIndividualMarking(next);
}

// ----------------------------------------------------------------------------
// Kampklokka. Kampen deles i perioder rundt hendelsene: én før første hendelse,
// én mellom hver, og én etter den siste. Hver periode avgjør sine egne mål fra
// xG-raten SLIK DEN ER AKKURAT DA — så grep og planbytter tidlig i kampen
// påvirker flere perioder enn de sene. Det gir en ekte løpende stilling, og
// «du er under» betyr endelig at du faktisk ligger under.
// ----------------------------------------------------------------------------
const SEGMENT_MINUTES = [18, 39, 62, 84];

function segmentMinute(index, total) {
  if (index < SEGMENT_MINUTES.length) return SEGMENT_MINUTES[index];
  return Math.min(90, 18 + Math.round((72 * index) / Math.max(1, total - 1)));
}

// Minuttspennet en periode dekker. Fire perioder over 90 minutter gir
// 1-23, 24-45, 46-68, 69-90.
function segmentRange(index, total) {
  const per = 90 / Math.max(1, total);
  const from = Math.max(1, Math.round(index * per) + 1);
  const to = Math.min(90, Math.round((index + 1) * per));
  return { from, to: Math.max(from, to) };
}

// Hva slags sjanse ble det? Utfallet henger på kvaliteten, ikke på flaks alene:
// en stor sjanse som ikke går inn blir reddet eller treffer stolpen, en halv
// sjanse blir blokkert eller går utenfor.
const CHANCE_MISS_HIGH = ["reddet av keeper", "i stolpen", "reddet på streken"];
const CHANCE_MISS_LOW = ["blokkert", "utenfor", "for svakt avslutta", "avblåst for offside"];

function describeChance(quality, seed) {
  const pool = quality >= 0.22 ? CHANCE_MISS_HIGH : CHANCE_MISS_LOW;
  return pool[Math.floor(seed * pool.length) % pool.length];
}

// Gjør en xG-mengde om til enkeltsjanser. Mer xG = flere OG bedre sjanser, slik
// at et lag som dominerer både kommer oftere til og kommer nærmere.
function buildChances(xg, { from, to, side }) {
  const total = clampRange(num(xg), 0, 4);
  if (total <= 0.02) return [];
  const count = Math.max(1, Math.min(6, Math.round(total * 3)));
  const quality = total / count;
  const span = Math.max(1, to - from);
  const chances = [];
  for (let i = 0; i < count; i += 1) {
    // Sjansene spres jevnt i perioden, med en liten forskyvning så de to
    // lagenes sjanser ikke havner på nøyaktig samme minutt.
    const offset = side === "for" ? 0.28 : 0.68;
    const minute = Math.min(to, Math.max(from, from + Math.round(span * ((i + offset) / count))));
    const roll = Math.random();
    const scored = roll < quality;
    chances.push({
      minute,
      side,
      quality: round2(quality),
      scored,
      detail: scored ? "MÅL" : describeChance(quality, Math.random())
    });
  }
  return chances;
}

// A scoreboard-dependent plan must not earn the legacy static matchup xG
// if its v6 causal route is ineligible. This applies to new v6 sessions only;
// older saves retain their original accounting.
function ineligibleReactivePlan(session) {
  const planId = session.activePlanSnapshot?.id ||
    session.tacticSnapshot?.id || session.selectedTacticId;
  const score = session.score;
  const known = Number.isFinite(score?.for) && Number.isFinite(score?.against);
  if (session.causalCompactBlockVersion === 1 &&
      (planId === "chase_the_equaliser" || planId === "all_out_attack")) {
    return !known || score.for >= score.against;
  }
  if (session.causalGameControlVersion === 1 && planId === "see_out_the_game") {
    return !known || score.for <= score.against;
  }
  return false;
}

function periodPlanMatchupEdge(session) {
  return ineligibleReactivePlan(session) ? 0 : num(session.planMatchup?.edge);
}

// xG-raten akkurat nå: basis pluss alt som er bestemt så langt i kampen.
function currentExpectedGoalRate(session) {
  const tp = session.teamFitSnapshot?.tacticalProfile || {};
  const opponent = session.opponent || createDefaultOpponent();
  const missing = num(session.strengthSnapshot?.modifiers?.missing);
  const base = computeBaseExpectedGoals({
    tp,
    historicalScore: num(session.teamFitSnapshot?.historicalScore),
    opponent,
    teamStrength: num(session.strengthSnapshot?.finalStrength),
    isIncomplete: missing > 0,
    missing,
    planEdge: periodPlanMatchupEdge(session)
  });
  // Only decisions already made can affect the NEXT period. Substitutions
  // belong here as much as plan changes and tactical calls: without them,
  // the live chances ignore the substitute's evaluated gain or cost.
  const totals = sumDecisionEffects([
    ...asArray(session.decisions),
    ...asArray(session.planChanges),
    ...asArray(session.substitutions)
  ]);
  return {
    for: base.expectedGoalsFor + totals.xgDeltaFor + totals.momentumDelta * 0.04,
    against:
      base.expectedGoalsAgainst + totals.xgDeltaAgainst + totals.riskDelta * 0.05 - totals.tacticalClarityDelta * 0.04
      + (asArray(session.lineupSnapshot).some(p=>p.position==="GK"&&p.emergencyKeeper===true)?0.35:0)
  };
}

// Spill ferdig neste periode. Returnerer en NY sesjon med stillingen oppdatert.
// Samme oppspillsmodell for vurdering og utførelse. Ingen informasjon fra
// kommende trekk, skudd eller senere managerpauser går inn i beslutningen.
function analyseBuildUp(session,played) {
  const policy=session.autonomousPlanScenario;
  const current=session.activePlanSnapshot||session.tacticSnapshot;
  const plans=policy?.decisionPlans;
  if (session.matchClockVersion!==2 || policy?.basis!=="league_home_press_escape" ||
      !Array.isArray(plans) || plans.length!==3 || !plans.some(p=>p?.id===current?.id)) return null;
  const history=asArray(session.timeline), changes=asArray(session.planChanges);
  const pair=history.slice(-2);
  const observations=pair.map(p=>({segment:p.segment,plan:p.tacticalPhase?.planId||null,
    route:p.tacticalPhase?.route||null,outcome:p.tacticalPhase?.status||null}));
  const state=session.score.for===session.score.against?"level":session.score.for>session.score.against?"leading":"behind";
  const report={period:played,state,remaining:90-5*played,observations,current:current.id,
    selected:current.id,options:[],reason:"observing"};
  const stop=reason=>({...report,reason});
  const last=changes.at(-1);
  if (!["patient_build_up","direct_second_balls","wide_fast_433"].every(id=>plans.some(p=>
      p?.id===id && p.name && Array.isArray(p.gameStates)))) return stop("unsupported");
  if (session.managerPlanLock || session.managerPlanPreference || session.managerMarkingPreference || session.individualMarking ||
      changes.some(c=>!c.trigger)) return stop("manager_control");
  if (played>16 || changes.length>=3) return stop("limit");
  if (last && (!Number.isInteger(last.atSegment)||played-last.atSegment<3)) return stop("settling");
  const shape=session.opponent?.tacticalBehaviour;
  if (shape?.pressCoordination!=="collective" || !["central","wide"].includes(shape.passingLaneCover) ||
      !session.opponent.matchupStyles?.includes("high_press")) return stop("press_changed");
  if (pair.length!==2) return report;
  const prior=pair[0].tacticalPhase;
  if (!pair.every((entry,i)=>{
    const p=entry.tacticalPhase,e=p?.evidence;
    return entry.segment===played-2+i && p?.situation==="high_press_vs_build_up" &&
      p.planId===current.id && p.route===prior.route && p.status==="turnover" &&
      e?.coordination==="collective" && e.laneCover===shape.passingLaneCover &&
      Number.isFinite(e.pressIntensity) && e.pressIntensity===prior.evidence.pressIntensity &&
      !e.wingSwitch && !e.supportRotation && !e.leagueFlankCover && !e.leagueDirectResponse &&
      Array.isArray(e.support) && e.support.length>=3 && e.support.length===prior.evidence.support.length &&
      e.support.every((a,j)=>a?.playerId && a.roleId && a.playerId===prior.evidence.support[j].playerId &&
        a.roleId===prior.evidence.support[j].roleId && session.lineupSnapshot.some(p=>
          p.playerId===a.playerId && p.roleId===a.roleId && p.position===a.position));
  })) return report;
  report.weakness=prior.route;
  const options=[];
  for (const plan of plans) {
    if (!plan?.id || !Array.isArray(plan.gameStates)) continue;
    const keep=plan.id===current.id;
    if (!keep && (!plan.gameStates.includes(state) || plan.id===last?.fromPlanId)) continue;
    const input=keep?session:applyMatchPlanChange(session,plan);
    if (!keep && input===session) continue;
    const option=previewHighPressBuildUp(input);
    if (!option || option.pressure!==prior.evidence.pressIntensity || option.cover!==shape.passingLaneCover) continue;
    if (!keep && option.route==="third_man" && option.cover==="central" &&
        option.choice!=="wide_layoff") continue;
    if (!keep && option.route==="switch_play" && option.cover==="wide") continue;
    options.push({...option,planId:plan.id,pressing:plan.pressing});
  }
  report.options=options;
  const baseline=options.find(o=>o.planId===current.id);
  if (!baseline) return stop("unsupported");
  const best=options.reduce((a,b)=>b.probability>a.probability?b:a,baseline);
  // Tre prosentpoeng er en stabilitetsgrense i simuleringen, ikke et
  // tillegg i sjanseberegningen. Unngå marginale bytter.
  if (best.probability-baseline.probability<0.03) return stop("keep");
  // Ved jevn kamp og nesten like gode alternativer unngår vi å
  // forplikte laget til høyt press hvis middels press er tilstrekkelig.
  const moderate=state==="level" && best.pressing==="high" && options.find(o=>
    o.pressing==="medium" && best.probability-o.probability<0.03 && o.probability-baseline.probability>=0.03);
  return {...report,selected:moderate?moderate.planId:best.planId,reason:"repeated_losses",
    preferModeratePress:!!moderate};
}

function applyBuildUpDecision(session,decision) {
  if (decision.reason!=="repeated_losses") return session;
  const plan=session.autonomousPlanScenario.decisionPlans.find(p=>p.id===decision.selected);
  const next=applyMatchPlanChange(session,plan);
  if (next===session) return session;
  const change=next.planChanges.at(-1);
  const expected={direct_second_balls:"Spille forbi presset med støtte rundt spissen.",
    wide_fast_433:"Vende spillet til en bred mottaker utenfor sentral dekning.",
    patient_build_up:"Frigjøre en tredjemann gjennom et kontrollert oppspill."}[plan.id];
  const explanation=`To balltap på rad med samme oppspillsrute. Laget velger ${plan.name}.`+
    (decision.preferModeratePress?" Jevne alternativer ved uavgjort gjør at laget foretrekker middels press.":"");
  const trigger={basis:plan.id==="direct_second_balls"?"repeated_league_build_up_losses":"league_route_choice",
    observedSegments:decision.observations.map(o=>o.segment),explanation,expected,
    route:decision.options.find(o=>o.planId===plan.id).route};
  return {...next,planChanges:[...next.planChanges.slice(0,-1),
    {...change,trigger,feedback:explanation+" "+expected+" "+change.feedback}]};
}

function applyAutonomousPressEscapePlan(session, played) {
  const scenario = session.autonomousPlanScenario;
  const currentPlan = session.activePlanSnapshot || session.tacticSnapshot;
  const leaguePilot = isLeaguePressEscapePolicy(scenario);
  if (session.managerPlanLock || (!leaguePilot && scenario?.basis !== "authored_press_escape_plan") ||
      scenario.nextPlan?.id !== "direct_second_balls" || currentPlan?.id !== "patient_build_up" ||
      played < 2 || asArray(session.planChanges).length > 0) return session;

  const observedSegments = [played - 2, played - 1];
  const repeatedBlock = observedSegments.every(index => {
    const period = session.timeline[index];
    const phase = period?.tacticalPhase;
    const spatial = phase?.evidence?.meetingForward?.spatialChoice;
    if (period?.segment !== index || phase?.status !== "turnover" ||
        phase.situation !== "high_press_vs_build_up" || phase.planId !== currentPlan.id) return false;
    if (leaguePilot) {
      return phase.route === "third_man" && phase.evidence?.coordination === "collective" &&
        phase.evidence?.laneCover === "central";
    }
    return spatial?.period === index && spatial.status === "no_supported_option" &&
      spatial.opponentReaction?.basis === "simulated_collective_cover_reaction_not_tracking" &&
      asArray(spatial.considered).some(option =>
        option.choice === "central_layoff" && option.reason === "covered_lane");
  });
  if (!repeatedBlock) return session;

  const next = applyMatchPlanChange(session, scenario.nextPlan);
  if (next === session) return session;
  const planChanges = next.planChanges.slice();
  const change = planChanges.at(-1);
  const explanation = leaguePilot
    ? `Laget mistet ballen i to oppspillsperioder på rad mot ${leaguePressEscapeOpponents.get(session.opponent?.id) || "motstanderen"} under samordnet press med sentral pasningsdekning. Derfor prøver laget direkte spill med støtte rundt andreballen.`
    : "Det sentrale oppspillet ble stengt i to perioder på rad. Laget bytter til direkte spill med støtte rundt andreballen.";
  planChanges[planChanges.length - 1] = {...change, feedback:`${explanation} ${change.feedback}`,
    trigger:{basis:leaguePilot ? "repeated_league_build_up_losses" : "repeated_central_build_up_block", observedSegments, explanation}};
  return {...next, planChanges};
}

// Observe two periods after a supported automatic switch; this is reporting, not a
// causal estimate or a second simulation. Never infer a second-ball win.
export function evaluateAutonomousPressEscapePlan(change, timeline, complete = false) {
  const trigger = change?.trigger;
  const observed = trigger?.observedSegments;
  if (!isEvaluatedPressEscapeTrigger(trigger) ||
      change.toPlanId !== "direct_second_balls" ||
      !Array.isArray(observed) || observed.length !== 2 ||
      !Number.isInteger(observed[0]) || observed[0] < 0 ||
      observed[1] !== observed[0] + 1) return null;
  const start = observed[1] + 1;
  const history = asArray(timeline);
  const periods = [start, start + 1].filter(index => index < history.length);
  const observations = periods.map(index => {
    const entry = history[index];
    const phase = entry?.tacticalPhase;
    const comparable = entry?.segment === index &&
      phase?.situation === "high_press_vs_build_up" &&
      phase.planId === "direct_second_balls" && phase.route === "direct_outlet" &&
      ["breakthrough", "retained", "turnover"].includes(phase.status);
    return {segment:index, outcome:comparable ? phase.status : "not_comparable"};
  });
  const comparable = observations.filter(entry => entry.outcome !== "not_comparable");
  const breakthroughs = comparable.filter(entry => entry.outcome === "breakthrough").length;
  const retained = comparable.filter(entry => entry.outcome === "retained").length;
  const turnovers = comparable.filter(entry => entry.outcome === "turnover").length;
  let status = "pending";
  if (periods.length === 2 || complete) {
    status = comparable.length < 2 ? "insufficient_evidence" :
      turnovers === 2 ? "no_improvement_observed" :
      turnovers === 1 ? "mixed_observed" : "improvement_observed";
  }
  return {basis:"observed_direct_outlet_after_switch", status,
    requiredPeriods:2, observations, breakthroughs, retained, turnovers};
}

function leagueBuildUpReview(session,changes) {
  if (!isLeaguePressEscapePolicy(session.autonomousPlanScenario)) return null;
  const decisions=changes.filter(c=>c.trigger?.basis==="league_route_choice");
  const held=asArray(session.timeline).some(p=>p.buildUpAnalysis?.reason==="keep");
  const analysed=asArray(session.timeline).some(p=>p.buildUpAnalysis);
  const plan=analysed && !changes.length && !held?"Ingen automatisk endring av kampplanen.":held && !changes.length?"Laget beholdt planen etter to balltap. Ingen tilgjengelig rute ga minst tre prosentpoeng bedre beregnet sjanse for gjennombrudd.":decisions.length?changes.filter(c=>c.trigger).map(c=>{
    const e=c.evaluation;
    const result=e && e.breakthroughs+e.turnovers===2?
      `${e.breakthroughs} gjennombrudd og ${e.turnovers} balltap.`:"For få sammenlignbare perioder.";
    return c.toPlanName+" – "+result;
  }).join(" "):session.tacticSnapshot?.id!=="direct_second_balls"?leaguePressEscapeReview(changes):null;
  const attempts=asArray(session.timeline).filter(p=>
    p?.tacticalPhase?.evidence?.supportRotation?.basis==="simulated_opposite_midfielder");
  if (!attempts.length) return plan;
  const name=attempts[0].tacticalPhase.evidence.supportRotation.supportName;
  const wins=attempts.filter(p=>p.tacticalPhase.status==="breakthrough").length;
  const reply=attempts.some(p=>p.tacticalPhase.evidence.leagueDirectResponse)
    ?" Motstanderen fulgte den nye støttespilleren etter to gjennombrudd.":"";
  return [plan,`Etter balltapet overtok motsatt indreløper (${name}) støtten til spissen. ${wins} av ${attempts.length} direkte oppspill ga gjennombrudd.${reply}`].filter(Boolean).join(" ");
}

function leaguePressEscapeReview(changes) {
  const change = changes.find(entry => entry.trigger?.basis === "repeated_league_build_up_losses");
  if (!change) return changes.length
    ? "Det manuelle kampplanvalget fikk forrang."
    : "Laget beholdt kampplanen. Kampmotoren registrerte ikke to slike balltap på rad med en ny periode igjen.";
  const evaluation = change.evaluation;
  const labels = {
    improvement_observed: "Bedre utfall i de to sammenlignbare oppspillsperiodene.",
    mixed_observed: "Blandet utfall etter planbyttet.",
    no_improvement_observed: "Ingen observert bedring i de to sammenlignbare periodene.",
    insufficient_evidence: "For få sammenlignbare oppspillsperioder til å vurdere planbyttet.",
    interrupted: "Evalueringen ble avbrutt av managerens manuelle kampplanvalg.",
    pending: "Evalueringen er ikke fullført."
  };
  if (!evaluation || !Object.hasOwn(labels, evaluation.status)) return null;
  const back=changes.find(c=>c.trigger?.basis==="league_controlled_return");
  const summary=back ? " Retur til tålmodig oppbygging. "+(labels[back.evaluation?.status]||labels.insufficient_evidence) : "";
  return `${labels[evaluation.status]} ${evaluation.breakthroughs} gjennombrudd, ${evaluation.retained} beholdt ballen, ${evaluation.turnovers} balltap. Dette er simulerte utfall, ikke en måling av vunne andreballer eller bevis på årsak.${summary}`;
}

// At most one automatic return, after a completed adapted direct-play loss.
// A new supported central window is required; a closed direct window alone
// never proves that central play is available.
function applyControlledBuildUpReturn(session,played) {
  const scenario=session.autonomousPlanScenario;
  const policy=scenario?.returnPolicy;
  const changes=asArray(session.planChanges);
  const initial=changes[0];
  const current=session.activePlanSnapshot || session.tacticSnapshot;
  if (session.managerPlanLock) return session;
  if (isLeaguePressEscapePolicy(scenario)) {
    if (changes.length!==1 || initial.trigger?.basis!=="repeated_league_build_up_losses" ||
        session.tacticSnapshot?.id!=="patient_build_up" || current?.id!=="direct_second_balls" ||
        (played>=14 && session.score?.for<session.score?.against)) return session;
    const preview=previewLeagueReturn(session);
    if (!preview) return session;
    const next=applyMatchPlanChange(session,session.tacticSnapshot);
    if (next===session) return session;
    const explanation="Etter to gjennombrudd dekket motstanderen det direkte oppspillet. Vi mistet ballen og prøver tredjemann mens presset er flyttet.";
    const trigger={basis:"league_controlled_return",observedSegments:[played-3,played-2,played-1],
      preview,explanation,expected:"Spille fri tredjemann bak presset."};
    const change=next.planChanges.at(-1);
    return {...next,planChanges:[initial,{...change,trigger,feedback:explanation+" "+change.feedback}]};
  }
  if (scenario?.basis!=="authored_press_escape_plan" ||
      policy?.basis!=="authored_controlled_build_up_return" ||
      policy.returnPlan?.id!=="patient_build_up" || current?.id!=="direct_second_balls" ||
      changes.length!==1 || initial?.fromPlanId!=="patient_build_up" ||
      initial.toPlanId!=="direct_second_balls" ||
      initial.trigger?.basis!=="repeated_central_build_up_block" ||
      initial.evaluation?.status!=="improvement_observed" || played<5) return session;
  const history=asArray(session.timeline);
  const last=history[played-1],phase=last?.tacticalPhase;
  const support=phase?.evidence?.secondBallSupport, response=support?.opponentAdaptation;
  const originalSegments=initial.trigger.observedSegments;
  if (!Array.isArray(originalSegments)||originalSegments.length!==2 ||
      !Number.isInteger(originalSegments[1])||originalSegments[1]>=played-3 ||
      last?.segment!==played-1 || phase?.situation!=="high_press_vs_build_up" ||
      phase.planId!=="direct_second_balls" || phase.route!=="direct_outlet" ||
      phase.status!=="turnover" || support?.basis!=="simulated_second_ball_arrival_not_tracking" ||
      support.status!=="no_supported_support" || response?.basis!=="simulated_repeated_direct_outlet_cover" ||
      response.status!=="closed_window" || response.observedSegments?.[0]!==played-3 ||
      response.observedSegments?.[1]!==played-2 ||
      ![played-3,played-2].every(i=>history[i]?.segment===i &&
        history[i]?.tacticalPhase?.status==="breakthrough" &&
        history[i]?.tacticalPhase?.planId==="direct_second_balls" &&
        history[i]?.tacticalPhase?.route==="direct_outlet")) return session;
  const preview=previewCentralBuildUpWindow({...session,activePlanSnapshot:policy.returnPlan,
    selectedTacticId:policy.returnPlan.id});
  if (!preview || preview.period!==played) return session;
  const next=applyMatchPlanChange(session,policy.returnPlan);
  if (next===session) return session;
  const planChanges=next.planChanges.slice();
  const explanation="Motstanderen stengte nedfallsrommet. Et nytt sentralt pasningsvindu er validert, og laget går tilbake til tålmodig oppbygging.";
  const change=planChanges.at(-1);
  planChanges[planChanges.length-1]={...change,feedback:explanation+" "+change.feedback,
    trigger:{basis:"adapted_direct_outlet_and_reopened_central_window",
      observedSegments:[played-3,played-2,played-1],preview,explanation}};
  return {...next,planChanges};
}

// Opt-in open-play engine pilot. No app activation.
function fineClockSchedule(session) {
  if(session?.matchClockVersion!==2 || !Array.isArray(session.events))return null;
  const specialists=session.fineClockSpecialistsVersion===1;
  const keys={penalty_scenario:"penaltyScenario",finishing_duel_scenario:"finishingScenario",
    restart_rule_scenario:"restartScenario",own_corner_scenario:"cornerScenario",own_free_kick_scenario:"freeKickScenario"};
  if(session.events.some((e,i)=>{
    if(!e || typeof e.id!=="string")return true;
    const key=Object.hasOwn(keys,e.id)?keys[e.id]:null;
    const present=Object.values(keys).filter(k=>e[k]!=null);
    if(key)return !specialists||present.length!==1||present[0]!==key||e[key]?.period!==i;
    if(["opp_set_piece_threat","opp_set_piece_second_ball"].includes(e.id))return !specialists||present.length!==0;
    return /scenario|opp_set_piece/.test(e.id)||present.length!==0;
  }))return null;
  return buildMatchClockSchedule(session.events.length,2);
}
function fineClockNextBlock(session) {
  const block=nextMatchClockBlock(fineClockSchedule(session),session.timeline);
  if(!block?.length) return null;
  const index=block[0].block;
  if(session.phase!==`event_${Math.min(index+1,3)}` ||
      asArray(session.decisions).length!==index) return null;
  return block;
}
export function advanceMatchClockBlock(session) {
  if(session?.pendingMatchInjury||session?.abandonment)return session;
  if(session?.matchClockVersion!==2) return advanceMatchClock(session);
  const block=fineClockNextBlock(session);
  if(!block) return session;
  let next=session;
  for(const period of block) {
    const advanced=advanceMatchClock(next);
    if(advanced===next || advanced.timeline?.at(-1)?.segment!==period.segment) return session;
    next=advanced;
  }
  return next;
}
function buildFineClockChances(xg,range,side) {
  const budget=openPlayChanceBudget(xg,range,Math.random());
  return (budget?.chances||[]).map(chance=>{
    const scored=Math.random()<chance.quality;
    return {...chance,side,scored,detail:scored?"MÅL":describeChance(chance.quality,Math.random())};
  });
}
export function advanceMatchClock(session) {
  if(session?.pendingMatchInjury||session?.abandonment)return session;
  if (!session || typeof session !== "object") return session;
  const fineClock=session.matchClockVersion===2;
  const finePeriod=fineClock?fineClockNextBlock(session)?.[0]:null;
  if(fineClock&&!finePeriod)return session;
  const totalSegments = fineClock?18:asArray(session.events).length + 1;
  const played = asArray(session.timeline).length;
  if (played >= totalSegments) return session;
  const analysis=analyseBuildUp(session,played);
  if (analysis) {
    session=applyBuildUpDecision(session,analysis);
    if (["observing","keep"].includes(analysis.reason))
      session=applyControlledBuildUpReturn(session,played);
  } else {
    session=applyAutonomousPressEscapePlan(session,played);
    session=applyControlledBuildUpReturn(session,played);
  }

  // v6 resolves the high-press/build-up chain BEFORE producing chances.
  // While v6 owns this situation, remove the old static plan-edge projection
  // for this period; otherwise the same tactical advantage is paid twice.
  // Sessions without sufficient role/opponent evidence retain the v5 path.
  // A scheduled, sourced dead-ball scenario owns this period before open-play phases.
  const setPiecePhase = resolvePenaltyPhase(session,{rng:()=>highPressPhaseRoll(session,played+":penalty")}) || resolveRestartPhase(session) || resolveOwnCorner(session,{rng:()=>highPressPhaseRoll(session,played+":own-corner")}) ||
    resolveOwnFreeKick(session,{rng:()=>highPressPhaseRoll(session,played+":own-free-kick")}) ||
    resolveOpponentSetPiece(session, { rng: () => highPressPhaseRoll(session, played + ":opponent-set-piece") });
  const duelPhase=!setPiecePhase?resolveFinishingDuel(session,{rng:()=>highPressPhaseRoll(session,played+":finishing-duel")}):null;
  // Resolve the immediate local continuation inside the source event,
  // never by importing possession from the previous five-minute bucket.
  const episode=resolveLocalBallEpisode(session,setPiecePhase||duelPhase,
    {rng:ordinal=>highPressPhaseRoll(session,played+":local-episode-finish"+(ordinal>1?":"+ordinal:""))});
  const buildUpPhase = !setPiecePhase && !duelPhase ? resolveHighPressBuildUp(session, { rng: () => highPressPhaseRoll(session, played) }) : null;
  // Mutually exclusive phase per period: opponent press vs compact low block.
  // Existing saves never acquire the new low-block model on restore.
  const compactPhase = !setPiecePhase && !duelPhase && !buildUpPhase
    ? resolveCompactBlockAttack(session, { rng: () => highPressPhaseRoll(session, played + ":compact-block") })
    : null;
  // Different plan ids: attacking phases and defensive press are exclusive.
  // A known escape and our actual pressing unit decide BEFORE any shot roll.
  const pressingPhase = !setPiecePhase && !duelPhase && !buildUpPhase && !compactPhase
    ? resolveOwnPressAgainstOpponent(session, {
        pressureRoll: () => highPressPhaseRoll(session, played + ":own-pressure"),
        protectionRoll: () => highPressPhaseRoll(session, played + ":press-protection")
      })
    : null;
  // Four previously unsupported plans are resolved using their OWN linked
  // defensive-control/release chain; earlier v6 phases take priority.
  const controlPhase = !setPiecePhase && !duelPhase && !buildUpPhase && !compactPhase && !pressingPhase
    ? resolveGameControlPhase(session, {
        rng: () => highPressPhaseRoll(session, played + ":game-control")
      })
    : null;
  const transition = resolveTurnoverTransition(session, buildUpPhase, {
    firstPassRoll: () => highPressPhaseRoll(session, played + ":forward-pass"),
    coverRoll: () => highPressPhaseRoll(session, played + ":rest-defence")
  });
  // The terminal outcome REPLACES the preliminary risk from the build-up
  // loss; it is never added on top. A completed build-up has no transition.
  // v8.0 is a FALLBACK on the same clock, never a competing simulation.
  // An executed specialist phase owns all xG attribution. If none fires,
  // use the canonical authored chain only when XI and counter evidence exist.
  // Unknown / unsupported patterns retain the prior neutral/fallback path.
  const authoredSequencePhase = !setPiecePhase && !duelPhase && !buildUpPhase && !compactPhase &&
    !pressingPhase && !controlPhase && !ineligibleReactivePlan(session)
    ? resolveAuthoredSequencePeriod(session) : null;
  // Opponent off-ball patterns are a fallback, never added to another phase.
  const opponentRunPhase = !setPiecePhase && !duelPhase && !buildUpPhase && !compactPhase && !pressingPhase &&
    !controlPhase && !authoredSequencePhase && !ineligibleReactivePlan(session)
    ? resolveOpponentRunSequence(session, {
        minute: (finePeriod?.range||segmentRange(played, totalSegments)).from - 1,
        rng: () => highPressPhaseRoll(session, played + ":opponent-runs")
      }) || resolveOpponentSwitchCrossSequence(session, {
        rng: () => highPressPhaseRoll(session, played + ":opponent-switch-cross")
      }) || resolveOpponentZonalShift(session, {
        rng: () => highPressPhaseRoll(session, played + ":opponent-zonal-shift")
      }) || resolveOpponentRehearsedOutlet(session, {
        rng: () => highPressPhaseRoll(session, played + ":opponent-rehearsed-outlet")
      }) || (played % 2 === 0 ? resolveOpponentWingbackPin(session, {
        rng: () => highPressPhaseRoll(session, played + ":opponent-wingback-pin")
      }) : null) || resolveOpponentSelectiveTransition(session, {
        rng: () => highPressPhaseRoll(session, played + ":opponent-selective-transition")
      }) || resolveOpponentThreeSpaceCombination(session, {
        rng: () => highPressPhaseRoll(session, played + ":opponent-three-space")
      }) || resolveOpponentFullbackOverlap(session, {
        rng: () => highPressPhaseRoll(session, played + ":opponent-fullback-overlap")
      }) || resolveOpponentDirectSecondBall(session, {
        rng: () => highPressPhaseRoll(session, played + ":opponent-direct-second-ball")
      }) : null;
  const selectedPhase = transition ? {
    ...buildUpPhase, transition, xgDeltaAgainst: transition.xgDeltaAgainst
  } : setPiecePhase || duelPhase || buildUpPhase || compactPhase || pressingPhase || controlPhase ||
    authoredSequencePhase || opponentRunPhase;
  // The authoritative event and the diagnostic league sample are mutually
  // exclusive. Only the authoritative event owns shots, xG and RNG.
  const localFinishes=[10,11,12,13,14,15,16,17,18,19,20,21,22].includes(episode?.policyVersion)?episode.shots:
    episode?.finish?.evidence.duelShot?[episode.finish]:[];
  const localXg=side=>localFinishes.reduce((sum,f)=>sum+(f.evidence.duelShot.side===side?f.evidence.duelShot.quality:0),0);
  const localPilot=!episode&&buildUpPhase?resolveLeagueLocalPilot(session,buildUpPhase):null;
  const phase=episode?{...selectedPhase,
    xgDeltaFor:(selectedPhase.xgDeltaFor||0)+localXg("for"),
    xgDeltaAgainst:(selectedPhase.xgDeltaAgainst||0)+localXg("against"),
    evidence:{...selectedPhase.evidence,localBallEpisode:episode}}:localPilot?{...selectedPhase,evidence:{...selectedPhase.evidence,leagueLocalPilot:localPilot}}:selectedPhase;
  const rate = currentExpectedGoalRate(session);
  const share = finePeriod?.durationShare ?? 1 / totalSegments;
  const staticEdge = periodPlanMatchupEdge(session);
  const neutralRateFor = phase ? rate.for - staticEdge * 0.09 : rate.for;
  const neutralRateAgainst = phase ? rate.against + staticEdge * 0.06 : rate.against;
  // Specialist deltas describe one event, not a recurring exposure rate.
  // Preserve the dedicated shot quality, but never feed it into the
  // ordinary open-play chance sampler a second time.
  const specialist=Boolean(setPiecePhase||duelPhase);
  if(fineClock&&specialist&&session.fineClockSpecialistsVersion!==1)return session;
  // Reserve the final minute of this bucket for the explicit <=45s
  // episode and its source event. Background opportunities sample only
  // the other four minutes, not the same modeled action sequence.
  const backgroundMinutes=finePeriod?.durationMinutes-(episode?1:0);
  const fineBudget=fineClock?allocateOpenPlayXg(backgroundMinutes,
    {for:Math.max(0,neutralRateFor),against:Math.max(0,neutralRateAgainst)},
    {for:specialist?0:phase?.xgDeltaFor||0,against:specialist?0:phase?.xgDeltaAgainst||0}):null;
  if(fineClock&&!fineBudget)return session;
  const baselineForPhase = fineBudget?.baseline.for ?? clampRange(round2(neutralRateFor * share), 0, 3);
  const baselineAgainstPhase = fineBudget?.baseline.against ?? clampRange(round2(neutralRateAgainst * share), 0, 3);
  // A valid penalty is its own shot. Keep the ordinary period cap on
  // open play and add the penalty quality exactly once on its own side.
  const penaltyShot=phase?.situation==="penalty_kick"?phase.evidence.penaltyShot:null;
  const duelShot=phase?.situation==="finishing_duel"?phase.evidence.duelShot:null;
  const dedicatedShot=penaltyShot||duelShot;
  const dedicatedFor=(dedicatedShot?.side==="for"?dedicatedShot.quality:0)+localXg("for");
  const dedicatedAgainst=(dedicatedShot?.side==="against"?dedicatedShot.quality:0)+localXg("against");
  const fineOpenFor=fineClock?Math.max(0,fineBudget.expectedGoals.for+
    (specialist?(phase?.xgDeltaFor||0)-dedicatedFor:0)):null;
  const fineOpenAgainst=fineClock?Math.max(0,fineBudget.expectedGoals.against+
    (specialist?(phase?.xgDeltaAgainst||0)-dedicatedAgainst:0)):null;
  const segmentXgFor = fineClock?fineOpenFor+dedicatedFor:clampRange(round2(baselineForPhase + (phase?.xgDeltaFor || 0)), 0, 3+dedicatedFor);
  const segmentXgAgainst = fineClock?fineOpenAgainst+dedicatedAgainst:clampRange(round2(baselineAgainstPhase + (phase?.xgDeltaAgainst || 0)), 0, 3+dedicatedAgainst);
  if(fineClock&&(fineOpenFor>4||fineOpenAgainst>4))return session;
  // Report actual post-clamp contributions; this is attribution, not new xG.
  const tacticalPhase = phase ? {
    ...phase,
    xgDeltaFor: round2(segmentXgFor - baselineForPhase),
    xgDeltaAgainst: round2(segmentXgAgainst - baselineAgainstPhase)
  } : null;

  // Disclose the REAL contribution already included in the rate, without
  // adding it again. Compare with the SAME rate with only the matchup-edge
  // component removed; apply the SAME rounding and caps for an honest
  // per-period attribution. This is the WHOLE plan matchup, not just the
  // newer sequence heuristic. Preserve each historical period on switching.
  const matchupEdge = staticEdge;
  const baselineFor = clampRange(round2((rate.for - matchupEdge * 0.09) * share), 0, 3);
  const baselineAgainst = clampRange(round2((rate.against + matchupEdge * 0.06) * share), 0, 3);
  const tacticalXg = !phase && !ineligibleReactivePlan(session) &&
    session.planMatchup && Number.isFinite(session.planMatchup.edge)
    ? {
        planId: session.activePlanSnapshot?.id || session.selectedTacticId || null,
        planName: session.activePlanSnapshot?.name || "",
        edge: matchupEdge,
        addedFor: round2(segmentXgFor - baselineFor),
        preventedAgainst: round2(baselineAgainst - segmentXgAgainst),
        // Honest provenance: edge also includes ordinary plan style factors.
        sequenceStatus: session.planMatchup.sequences?.[0]?.status || null,
        basis: "existing_plan_matchup"
      }
    : null;

  // Minutt for minutt: xG-en blir til enkeltsjanser, og MÅLENE FALLER UT AV
  // SJANSENE. Før ble målene rullet direkte fra xG, og «kampen» var fire tall.
  // Nå ser manageren de samme tallene som fotball: hvem som kom til, når, og
  // hva som skjedde.
  const range = finePeriod?.range || segmentRange(played, totalSegments);
  const penaltyChance=createPenaltyChance(tacticalPhase,range);
  const eventRange=episode?{from:range.to,to:range.to}:range;
  const backgroundRange=episode?{from:range.from,to:range.to-1}:range;
  const duelChance=createDuelChance(tacticalPhase,eventRange);
  const episodeChances=localFinishes.map((f,i)=>{
    const chance=createDuelChance(f,eventRange);
    return [10,11,12,13,14,15,16,17,18,19,20,21,22].includes(episode?.policyVersion)?{...chance,localShotOrdinal:i+1,
      localShotSeconds:f.evidence.geometry.releaseSeconds,localResolvedSeconds:f.resolvedSeconds}:chance;
  });
  const generatedChances = [
    ...(fineClock?buildFineClockChances(fineOpenFor,backgroundRange,"for"):buildChances(round2(segmentXgFor-dedicatedFor), { ...range, side: "for" })),
    ...(fineClock?buildFineClockChances(fineOpenAgainst,backgroundRange,"against"):buildChances(round2(segmentXgAgainst-dedicatedAgainst), { ...range, side: "against" })),
    ...(penaltyChance?[penaltyChance]:[]),
    ...(duelChance?[duelChance]:[]),
    ...episodeChances
  ].sort((a, b) => a.minute - b.minute || (episode&&a.duelShot&&b.duelShot?0:(a.side === "for" ? -1 : 1)));
  const chances = tacticalPhase?.situation === "compact_block_vs_attack"
    ? annotateCompactBlockChances(generatedChances, tacticalPhase)
    : tacticalPhase?.situation === "our_press_vs_opponent_build_up"
      ? annotateOwnPressChances(generatedChances, tacticalPhase)
      : tacticalPhase?.situation === "finishing_duel" || tacticalPhase?.situation === "penalty_kick"
        ? generatedChances
      : tacticalPhase?.situation === "own_free_kick"
        ? annotateOwnFreeKickChances(generatedChances,tacticalPhase)
      : tacticalPhase?.situation === "restart_rule"
        ? generatedChances
      : tacticalPhase?.situation === "own_corner"
        ? annotateOwnCornerChances(generatedChances,tacticalPhase)
      : tacticalPhase?.situation === "opponent_set_piece"
        ? annotateOpponentSetPieceChances(generatedChances, tacticalPhase)
      : tacticalPhase?.situation === "opponent_wingback_pin"
        ? annotateOpponentWingbackPinChances(generatedChances, tacticalPhase)
      : tacticalPhase?.situation === "opponent_selective_transition"
        ? annotateOpponentSelectiveTransitionChances(generatedChances, tacticalPhase)
      : tacticalPhase?.situation === "opponent_three_space_combination"
        ? annotateOpponentThreeSpaceChances(generatedChances, tacticalPhase)
      : tacticalPhase?.situation === "opponent_short_combination"
        ? annotateOpponentShortCombinationChances(generatedChances, tacticalPhase)
      : tacticalPhase?.situation === "opponent_fullback_overlap"
        ? annotateOpponentFullbackOverlapChances(generatedChances, tacticalPhase)
      : tacticalPhase?.situation === "opponent_creative_attack"
        ? annotateOpponentCreativeAttackChances(generatedChances, tacticalPhase)
      : tacticalPhase?.situation === "opponent_direct_second_ball"
        ? annotateOpponentDirectSecondBallChances(generatedChances, tacticalPhase)
      : tacticalPhase?.situation === "opponent_rehearsed_outlet"
        ? annotateOpponentRehearsedOutletChances(generatedChances, tacticalPhase)
      : tacticalPhase?.situation === "opponent_zonal_shift"
        ? annotateOpponentZonalShiftChances(generatedChances, tacticalPhase)
      : ["opponent_coordinated_runs", "opponent_switch_cross"].includes(tacticalPhase?.situation)
        ? annotateOpponentRunChances(generatedChances, tacticalPhase)
      : tacticalPhase?.situation === "authored_four_step_sequence"
        ? annotateAuthoredSequenceChances(generatedChances, tacticalPhase)
        : tacticalPhase?.situation === "game_control_and_release"
        ? annotateGameControlChances(generatedChances, tacticalPhase)
        : tacticalPhase
          ? annotateHighPressBuildUpChances(generatedChances, tacticalPhase)
          : annotatePeriodTacticalChances(session, generatedChances);

  const goalsFor = chances.filter((c) => c.side === "for" && c.scored).length;
  const goalsAgainst = chances.filter((c) => c.side === "against" && c.scored).length;

  const before = session.score || { for: 0, against: 0 };
  const score = { for: num(before.for) + goalsFor, against: num(before.against) + goalsAgainst };

  // Bygg minuttloggen med løpende stilling på hvert mål. Egne mål får en scorer
  // og som regel en målgivende, vektet av posisjon, rolle og passform — ikke av
  // `overall`. Motstanderens mål attribueres ikke: vi kjenner ikke deres tropp.
  const lineup = asArray(session.lineupSnapshot);
  let running = { ...before };
  const goalCredits = [];
  const minutes = chances.map((chance) => {
    let credit = null;
    if (chance.scored) {
      running = chance.side === "for"
        ? { for: running.for + 1, against: running.against }
        : { for: running.for, against: running.against + 1 };
      if (chance.side === "for") {
        const dedicatedScorer=chance.penaltyShot||chance.duelShot?lineup.find(p=>p.playerId===(chance.penaltyTakerId||chance.duelShooterId)):null;
        credit=chance.penaltyShot||chance.duelShot?(dedicatedScorer?{scorer:dedicatedScorer,assist:null}:null):attributeGoal(lineup);
        if (credit) goalCredits.push({ minute: chance.minute, ...credit });
      }
    }
    return {
      minute: chance.minute,
      side: chance.side,
      type: chance.scored ? "goal" : "chance",
      quality: chance.quality,
      detail: chance.detail,
      ...(chance.penaltyShot?{penaltyShot:true,penaltyTakerId:chance.penaltyTakerId}:{}),
      ...(chance.duelShot?{duelShot:true,duelShooterId:chance.duelShooterId}:{}),
      ...(chance.localShotOrdinal?{localShotOrdinal:chance.localShotOrdinal,localShotSeconds:chance.localShotSeconds,localResolvedSeconds:chance.localResolvedSeconds}:{}),
      // Tied to THIS actual simulated chance; never a second scoring event.
      ...(chance.tacticalMoment ? { tacticalMoment: chance.tacticalMoment } : {}),
      scorer: credit?.scorer?.name || null,
      assist: credit?.assist?.name || null,
      scoreAfter: { ...running }
    };
  });

  const tacticalSpace=resolveTacticalSpace(session,tacticalPhase);
  const spaceRegister=resolvePeriodSpaceRegister(session,tacticalSpace);
  const spaceEvaluation=resolvePeriodSpaceEvaluation(session,tacticalPhase);
  const note = goalsFor > 0 && goalsAgainst > 0
    ? "Mål i begge ender."
    : goalsFor > 0
      ? goalsFor > 1 ? `${goalsFor} mål for laget.` : "Mål for laget."
      : goalsAgainst > 0
        ? goalsAgainst > 1 ? `${goalsAgainst} mål imot.` : "Mål imot."
        : chances.length
          ? "Sjanser, men ingen mål."
          : "Rolig periode.";

  const nextSession = {
    ...session,
    score,
    // Målene laget har scoret, med scorer og målgivende.
    goalCredits: [...asArray(session.goalCredits), ...goalCredits],
    // Flat minutt-for-minutt-logg for hele kampen.
    minuteLog: [...asArray(session.minuteLog), ...minutes],
    timeline: [
      ...asArray(session.timeline),
      {
        segment: played,
        ...individualMarkingPeriodAudit(session),
        minute: finePeriod?.range.to ?? segmentMinute(played, totalSegments),
        range,
        goalsFor,
        goalsAgainst,
        chances: chances.length,
        scoreAfter: { ...score },
        expectedGoals: { for: segmentXgFor, against: segmentXgAgainst },
        ...(fineClock?{clockBlock:finePeriod.block,endsManagerBlock:finePeriod.endsBlock,
          xgBasis:session.fineClockSpecialistsVersion===1?"opportunity_budget_plus_dedicated_shot_xg":"open_play_opportunity_budget_not_sampled_shot_xg",
          ...(session.fineClockSpecialistsVersion===1?{
            nonDedicatedBudgetXg:{for:fineOpenFor,against:fineOpenAgainst},
            dedicatedShotXg:{for:dedicatedFor,against:dedicatedAgainst}}:{}),
          sampledShotXg:{for:chances.filter(c=>c.side==="for").reduce((n,c)=>n+c.quality,0),
            against:chances.filter(c=>c.side==="against").reduce((n,c)=>n+c.quality,0)}}:{}),
        ...(tacticalXg ? { tacticalXg } : {}),
        ...(analysis?{buildUpAnalysis:{...analysis,selected:session.activePlanSnapshot?.id||analysis.current,
          ...(session.planChanges?.at(-1)?.atSegment===played && session.planChanges.at(-1)?.trigger?.basis==="league_controlled_return"
            ?{reason:"validated_return"}:{})}}:{}),
        ...(tacticalSpace?{tacticalSpace}:{}),
        ...(spaceRegister?{spaceRegister}:{}),
        ...(spaceEvaluation?{spaceEvaluation}:{}),
        ...(tacticalPhase ? {
          tacticalPhase,
          baselineExpectedGoals: { for: baselineForPhase, against: baselineAgainstPhase }
        } : {}),
        note
      }
    ]
  };
  const rotation=buildUpPhase?.evidence?.supportRotation;
  if (rotation && (rotation.start===played || buildUpPhase.evidence.leagueDirectResponse)) {
    const name=session.lineupSnapshot.find(p=>p.playerId===rotation.supportId)?.name||"Indreløperen";
    const follows=Boolean(buildUpPhase.evidence.leagueDirectResponse);
    nextSession.minuteLog=logMatchMoment(nextSession,{type:follows?"opponent":"plan",side:follows?"against":"for",
      detail:follows?"Motstanderen følger den nye støttespilleren etter to gjennombrudd.":
        name+" går fram fra motsatt side etter balltapet. Laget fortsetter med direkte oppspill."}).minuteLog;
  }
  const flank=buildUpPhase?.evidence?.leagueFlankCover;
  if (flank && flank.observedSegments[1]===played-1) {
    nextSession.minuteLog=logMatchMoment(nextSession,{type:"opponent",side:"against",
      detail:"Etter to gjennombrudd går backen tettere på kanten. Stopperen sikrer, og det blir mer plass sentralt."}).minuteLog;
  }
  const changes = asArray(nextSession.planChanges);
  const last = changes.at(-1);
  const routeChoice=last?.trigger?.basis==="league_route_choice";
  if ((routeChoice || last?.trigger?.basis==="league_controlled_return") &&
      (!last.evaluation || last.evaluation.status==="pending")) {
    const start=routeChoice?last.atSegment:last.trigger.preview.period;
    const observations=nextSession.timeline.slice(start,start+2).map((entry,i)=>{
      const phase=entry.tacticalPhase;
      const comparable=entry.segment===start+i && phase?.situation==="high_press_vs_build_up" &&
        phase.planId===last.toPlanId && phase.route===(routeChoice?last.trigger.route:"third_man") &&
        (routeChoice?phase.evidence?.coordination==="collective":phase.evidence?.laneCover==="direct_outlet") && ["breakthrough","turnover"].includes(phase.status);
      return {segment:start+i,outcome:comparable?phase.status:"not_comparable"};
    });
    const breakthroughs=observations.filter(o=>o.outcome==="breakthrough").length;
    const turnovers=observations.filter(o=>o.outcome==="turnover").length;
    const status=observations.length<2?"pending":breakthroughs+turnovers!==2?"insufficient_evidence":
      breakthroughs===2?"improvement_observed":turnovers===2?"no_improvement_observed":"mixed_observed";
    const evaluation={basis:routeChoice?"observed_route_choice":"observed_third_man_after_return",observations,status,breakthroughs,turnovers,retained:0};
    nextSession.planChanges=[...changes.slice(0,-1),{...last,evaluation}];
  }
  if (isEvaluatedPressEscapeTrigger(last?.trigger) &&
      (!last.evaluation || last.evaluation.status === "pending") &&
      nextSession.activePlanSnapshot?.id === "direct_second_balls") {
    const evaluation = evaluateAutonomousPressEscapePlan(last, nextSession.timeline,
      nextSession.timeline.length >= totalSegments);
    if (evaluation) nextSession.planChanges = [...changes.slice(0,-1), {...last,evaluation}];
  }
  return nextSession;
}

// Legg en managerhendelse inn i minuttloggen — et grep, et planbytte eller
// motstanderens justering. Da leser feeden som en ekte kamp: hva som skjedde,
// og hva DU gjorde med det, i samme spor.
export function logMatchMoment(session, moment) {
  if (!session || typeof session !== "object" || !moment) return session;
  const log = asArray(session.minuteLog);
  // Minuttet er «nå»: der perioden som nettopp ble spilt sluttet. Skjer flere
  // ting rundt samme pause (grep, planbytte, motstanderens svar), forskyves de
  // ett minutt hver — ellers klumpet hele pausen seg på samme minutt og
  // rekkefølgen ble uleselig.
  const totalSegments = asArray(session.events).length + 1;
  const played = asArray(session.timeline).length;
  const range = session.matchClockVersion===2?{to:currentMatchMinute(session)}:segmentRange(Math.max(0, played - 1), totalSegments);
  const lastMinute = log.length ? num(log[log.length - 1].minute) : 0;
  const taken = new Set(log.map((entry) => num(entry.minute)));
  let minute = Math.min(90, Math.max(lastMinute, range.to));
  if(session.matchClockVersion!==2)while (taken.has(minute) && minute < 90) minute += 1;

  return {
    ...session,
    minuteLog: [
      ...log,
      {
        minute,
        side: moment.side || "manager",
        type: moment.type || "manager",
        detail: moment.detail || "",
        scoreAfter: { ...(session.score || { for: 0, against: 0 }) }
      }
    ]
  };
}

// Kampbildet slik det leses akkurat nå. Stillingen er fasit når kampen er i
// gang; momentum avgjør bare når det står likt.
export function getMatchdayGameState(session) {
  return readGameState(session);
}

// v7.4: manager instruction in an already played match event.
// An earlier executed opponent escape is needed. The instruction only
// redistributes a verified specialist cover term in the NEXT period;
// generic decision-xG and earlier periods remain untouched.
export function applyMatchPressCounter(session, route) {
  if (!session || typeof session !== "object" ||
    session.phase === "resolved" || typeof route !== "string") return session;
  const observation = getManagerPressCounterOptions(session);
  const last = Array.isArray(session.timeline) ? session.timeline.at(-1) : null;
  // Do not allow a counter based on tactical outcomes the player has not
  // seen yet while the match clock is revealing the current period.
  if (!observation || !observation.routes.includes(route) ||
    !Number.isFinite(session.liveMinute) ||
    !Number.isFinite(last?.range?.to) ||
    session.liveMinute < last.range.to) return session;
  const names = {
    third_man: "tredjemann gjennom midtbanen",
    switch_play: "sideskift",
    direct: "direkte utspill"
  };
  const next = {
    ...session,
    managerPressCounter: {
      route, observedRoute: observation.observedRoute,
      sourceSegment: observation.sourceSegment,
      basis: "manager_choice_after_verified_executed_press"
    }
  };
  return logMatchMoment(next, {
    type: "counter", side: "manager",
    detail: "Motgrep: prioriter sikring mot " + names[route] +
      ". Dekningen tas fra en annen verifisert korridor; ingen ekstra xG."
  });
}

// Motstanderen svarer. Ser de at kampen glipper, skyver de laget opp; leder de,
// trekker de seg ned. Da er ikke planen din like god lenger — og planens
// matchup regnes om mot den justerte motstanderen.
//
// Dette er det som gjør at kampen må LESES på nytt i stedet for å velges riktig
// én gang. Justeringen er deterministisk og forklart, ikke skjult intelligens.
// Returnerer samme sesjon når bildet ikke gir grunn til å justere.
// React to two consecutive observed-in-game failures of the same route.
// This is a gameplay policy, not historical evidence of Knapp's decision rule.
// No new formation, positional assignments, or opponent player identities.
function flexibleAttackPatterns(session) {
  const b=session?.opponent?.tacticalBehaviour;
  return session?.causalOpponentAttackAdaptationVersion===1 &&
    session.causalOpponentFullbackOverlapVersion===1 &&
    session.causalOpponentShortCombinationVersion===1 &&
    b?.attackingRunPattern==="rehearsed_fullback_overlap" &&
    b.shortCombinationPattern==="rehearsed_short_pass_support";
}

function deriveFlexibleAttackAdjustment(session,done){
  if(!flexibleAttackPatterns(session)||done.includes("vary_attack_route"))return null;
  const timeline=asArray(session.timeline);
  if(timeline.length<2||timeline.length>=(session.matchClockVersion===2?18:asArray(session.events).length+1))return null;
  const recent=timeline.slice(-2).map(period=>period?.tacticalPhase);
  const blockedOverlap=recent.every(p=>p?.route==="rehearsed_fullback_overlap"&&
    ["overlap_contained","box_contained"].includes(p.status)&&p.evidence?.eventCount===1);
  const blockedShort=recent.every(p=>p?.route==="rehearsed_short_pass_support"&&
    ["support_pass_contained","third_man_contained"].includes(p.status)&&p.evidence?.eventCount===1);
  if(!blockedOverlap&&!blockedShort)return null;
  return {id:"vary_attack_route",
    label:blockedOverlap?"De søker mer gjennom midten":"De søker mer rundt kantene",
    note:blockedOverlap?"To overlappingsangrep ble avverget. Motstanderen prioriterer nå kortpasningsalternativet.":
      "To kortpasningsangrep ble avverget. Motstanderen prioriterer nå overlapping.",
    routePreference:blockedOverlap?"short_combination":"fullback_overlap",
    observedPeriods:timeline.length,traitShift:{}};
}

// Ved lik stilling kan to gjennombrudd etter omleggingen utløse
// mellompress. Bruk halve lagforskyvningen fra den eksisterende lave
// blokken. Kampstillingen har prioritet, og forsøket gjøres bare én gang.
function regroupAfterReturn(session,done) {
  const history=asArray(session.timeline), change=asArray(session.planChanges).at(-1);
  if(session.matchClockVersion!==2 || session.autonomousPlanScenario?.returnVersion!==1 ||
      ![9,14].includes(history.length) || done.length || session.score?.for!==session.score?.against ||
      change?.trigger?.basis!=="league_controlled_return" || change.evaluation?.status!=="improvement_observed" ||
      history.length-change.atSegment>4 || session.opponent?.tacticalBehaviour?.pressCoordination!=="collective" ||
      !history.slice(-2).every(p=>p?.tacticalPhase?.route==="third_man" &&
        p.tacticalPhase.planId==="patient_build_up" && p.tacticalPhase.status==="breakthrough")) return null;
  const low=deriveOpponentAdjustment("behind");
  const traits=session.opponent.styleTraits;
  if(!Object.keys(low.traitShift).every(k=>Number.isFinite(traits?.[k])))return null;
  return {id:"regroup_midfield",label:"De samler presset på midtbanen",
    note:"Tredjemann kom fri to ganger. De trekker pressleddet ned og reduserer bakrommet.",
    traitShift:Object.fromEntries(Object.entries(low.traitShift).map(([key,value])=>[key,value/2]))};
}

export function applyOpponentAdaptation(session) {
  if (!session || typeof session !== "object") return session;
  if (session.phase === "resolved") return session;

  const done = asArray(session.opponentAdjustments).map((entry) => entry.id);
  const adjustment = deriveOpponentAdjustment(readGameState(session), { alreadyAdjusted: done }) ||
    regroupAfterReturn(session,done) || deriveFlexibleAttackAdjustment(session,done);
  if (!adjustment) return session;

  // Route variation changes only priority. Existing numerical traits and
  // defensive behaviour remain unchanged. No extra decision/xG modifier.
  if(adjustment.id==="vary_attack_route"){
    const varied={...session,opponentAttackRoutePreference:adjustment.routePreference,
      opponentAdjustments:[...asArray(session.opponentAdjustments),
        {id:adjustment.id,label:adjustment.label,note:adjustment.note,atPhase:session.phase,
          routePreference:adjustment.routePreference,observedPeriods:adjustment.observedPeriods}]};
    return logMatchMoment(varied,{type:"opponent",side:"against",detail:adjustment.label});
  }

  const adjustedOpponent = applyOpponentAdjustment(session.opponent, adjustment);
  const priorBehaviour = session.opponent?.tacticalBehaviour;
  // Preserve an already-authored SWITCH route only if the NEW opponent
  // adjustment confirms an available press escape. No route is invented
  // from generic possession scores, and old in-progress saves are unchanged.
  const sourceConfirmed = session.causalOpponentFlankAdaptationVersion === 1 &&
    priorBehaviour?.pressEscapeRoute === "switch_play" &&
    adjustedOpponent?.tacticalBehaviour?.pressEscape === "supported" &&
    !Object.prototype.hasOwnProperty.call(priorBehaviour, "pressEscapeTargetFlank") &&
    priorBehaviour.pressEscapeTiming == null &&
    priorBehaviour.pressEscapeActionSequence == null;
  const flankAdaptedOpponent = sourceConfirmed ? {
    ...adjustedOpponent,
    tacticalBehaviour: {
      ...adjustedOpponent.tacticalBehaviour,
      pressEscapeRoute: "switch_play",
      pressEscapeTargetPolicy: "weakest_verified_flank"
    }
  } : adjustedOpponent;
  // v7.2 keeps an authored LIST of alternate available outlets across a
  // legitimate opponent adjustment, but only when the new behaviour proves
  // an escape is supported. No route is fabricated from possession strength.
  // An older in-progress match without the opt-in flag is unchanged.
  const knownAlternatives = session.causalOpponentRouteAdaptationVersion === 1 &&
    priorBehaviour?.pressEscapeRoutePolicy === "weakest_verified_cover" &&
    !Object.prototype.hasOwnProperty.call(priorBehaviour, "pressEscapeRoute") &&
    !Object.prototype.hasOwnProperty.call(priorBehaviour, "pressEscapeTargetFlank") &&
    priorBehaviour.pressEscapeTiming == null &&
    priorBehaviour.pressEscapeActionSequence == null &&
    Array.isArray(priorBehaviour.pressEscapeCandidateRoutes) &&
    priorBehaviour.pressEscapeCandidateRoutes.length >= 2 &&
    adjustedOpponent?.tacticalBehaviour?.pressEscape === "supported";
  const routeAdaptedOpponent = knownAlternatives ? {
    ...flankAdaptedOpponent,
    tacticalBehaviour: {
      ...flankAdaptedOpponent.tacticalBehaviour,
      pressEscapeCandidateRoutes: [...priorBehaviour.pressEscapeCandidateRoutes],
      pressEscapeRoutePolicy: "weakest_verified_cover"
    }
  } : flankAdaptedOpponent;
  // Dynamic defence/press behaviour replaces stale defensive evidence. A
  // documented repertoire of attack patterns remains available, separately.
  const opponent=flexibleAttackPatterns(session)?{
    ...routeAdaptedOpponent,tacticalBehaviour:{
      ...routeAdaptedOpponent.tacticalBehaviour,
      attackingRunPattern:priorBehaviour.attackingRunPattern,
      shortCombinationPattern:priorBehaviour.shortCombinationPattern,
      ...(priorBehaviour.setPiecePattern==="historical_set_piece_focus"
        ?{setPiecePattern:priorBehaviour.setPiecePattern}:{})
    }
  }:routeAdaptedOpponent;
  const activePlan = session.activePlanSnapshot || session.tacticSnapshot || null;

  const adapted = {
    ...session,
    opponent,
    // Planen din måles nå mot det de faktisk gjør, ikke mot det de gjorde.
    planMatchup: evaluatePlanVsOpponent(activePlan, opponent, {
      tacticalProfile: session.teamFitSnapshot?.tacticalProfile
    }),
    opponentAdjustments: [
      ...asArray(session.opponentAdjustments),
      { id: adjustment.id, label: adjustment.label, note: adjustment.note, atPhase: session.phase }
    ]
  };
  return logMatchMoment(adapted, { type: "opponent", side: "against", detail: adjustment.label });
}

// Hvilket hendelsesindeks (0-basert) en event-fase peker på, ellers null.
export function getSessionEventIndex(session) {
  const match = /^event_(\d+)$/.exec(String(session?.phase || ""));
  if (!match) {
    return null;
  }
  const index = Number(match[1]) - 1;
  return Number.isInteger(index) && index >= 0 && index < asArray(session?.events).length
    ? index
    : null;
}

// ----------------------------------------------------------------------------
// E/H. Sluttberegning: summerte beslutningseffekter oppå v1-xG-modellen, pluss
// forklarende rapportfelter (beste/svakeste grep, systemdom, avgjørende lagdel,
// råd for neste uke og et History Go-hint).
// ----------------------------------------------------------------------------

function sumDecisionEffects(decisions) {
  const totals = {
    eventScoreDelta: 0,
    xgDeltaFor: 0,
    xgDeltaAgainst: 0,
    momentumDelta: 0,
    riskDelta: 0,
    tacticalClarityDelta: 0
  };

  asArray(decisions).forEach((decision) => {
    const effects = decision?.effects || {};
    Object.keys(totals).forEach((key) => {
      totals[key] += num(effects[key]);
    });
  });

  Object.keys(totals).forEach((key) => {
    totals[key] = round2(totals[key]);
  });

  return totals;
}

// Enkel samlescore per beslutning for å rangere beste/svakeste grep.
function decisionImpactScore(decision) {
  const effects = decision?.effects || {};
  return (
    num(effects.eventScoreDelta) +
    num(effects.xgDeltaFor) -
    num(effects.xgDeltaAgainst) +
    num(effects.momentumDelta) * 0.1
  );
}

const UNIT_LABELS = {
  balanceScore: "midtbanebalansen",
  restDefenseScore: "restforsvaret",
  pressScore: "presslinjen",
  buildUpScore: "oppbyggingsspillet",
  widthScore: "kantspillet",
  depthScore: "bakromstruslene",
  relationshipScore: "rollerelasjonene",
  roleFitAverage: "rolleforståelsen"
};

const NEXT_WEEK_ADVICE = {
  balanceScore: "Tren på balansen mellom lagdelene før neste kamp.",
  restDefenseScore: "Jobb med sikringen bak ballen — restforsvaret må stå støere.",
  pressScore: "Tren pressmønsteret slik at laget kan jage mer samlet.",
  buildUpScore: "Tren oppbyggingsspillet slik at laget tåler press med ball.",
  widthScore: "Jobb med å bruke bredden bedre i angrep.",
  depthScore: "Tren bakromsløp og dybdetiming i angrepsspillet.",
  relationshipScore: "Bygg bedre rollerelasjoner mellom nøkkelspillerne.",
  roleFitAverage: "Vurder rollebyttene: flere spillere står i feil rolle."
};

const HISTORY_GO_HINTS = {
  balanceScore: "Et History Go-sted med taktisk stab kan gi systemet bedre balanseforståelse.",
  restDefenseScore: "En defensiv trener eller stopperprofil fra et History Go-sted kan styrke restforsvaret.",
  pressScore: "En pressorientert trener fra et History Go-sted kan løfte gjenvinningsspillet.",
  buildUpScore: "En spillende midtbaneprofil fra et History Go-sted kan trygge oppbyggingen.",
  widthScore: "En kantspiller- eller vingprofil fra et History Go-sted kan gi mer bredde.",
  depthScore: "En hurtig spissprofil fra et History Go-sted kan gi mer bakromstrussel.",
  relationshipScore: "Et History Go-sted med spillere fra samme skole kan styrke relasjonene.",
  roleFitAverage: "En assistenttrener fra et History Go-sted kan gi rollene tydeligere innhold."
};

// Finn metrikken lengst unna «greit nivå» (60) — den avgjørende lagdelen.
function findDecisiveMetric(tacticalProfile) {
  const keys = Object.keys(UNIT_LABELS);
  let bestKey = null;
  let bestDistance = -1;

  keys.forEach((key) => {
    const value = Number(tacticalProfile?.[key]);
    if (!Number.isFinite(value)) {
      return;
    }
    const distance = Math.abs(value - 60);
    if (distance > bestDistance) {
      bestDistance = distance;
      bestKey = key;
    }
  });

  if (!bestKey) {
    return null;
  }
  return { key: bestKey, value: num(tacticalProfile[bestKey]), isStrong: num(tacticalProfile[bestKey]) >= 60 };
}

// Finn lagets svakeste metrikk — grunnlag for treningsråd og History Go-hint.
function findWeakestMetric(tacticalProfile) {
  const keys = Object.keys(UNIT_LABELS);
  let weakestKey = null;
  let weakestValue = Infinity;

  keys.forEach((key) => {
    const value = Number(tacticalProfile?.[key]);
    if (Number.isFinite(value) && value < weakestValue) {
      weakestValue = value;
      weakestKey = key;
    }
  });

  return weakestKey ? { key: weakestKey, value: weakestValue } : null;
}

// Kort dom over hvorfor systemet fungerte eller ikke i denne kampen.
function buildFormationVerdict({ session, totals, positiveCount, negativeCount }) {
  const formationName = session?.formationSnapshot?.name || "Systemet";
  const historicalScore = num(session?.teamFitSnapshot?.historicalScore);
  const coach = session?.coachSnapshot || {};
  const opponentStyle = session?.opponent?.style || "motstanderen";

  const parts = [];

  if (historicalScore >= 70 && positiveCount >= 2) {
    parts.push(`${formationName} ga kontroll: høy historisk fit og riktige grep traff mot ${opponentStyle.toLowerCase()}.`);
  } else if (historicalScore >= 70) {
    parts.push(`${formationName} passet laget godt, men grepene underveis hentet ikke ut alt.`);
  } else if (historicalScore > 0 && historicalScore < 50) {
    parts.push(`${formationName} passet laget dårlig — systemkravene matchet ikke spillerne.`);
  } else {
    parts.push(`${formationName} fungerte greit uten å dominere kampbildet.`);
  }

  if (num(coach.coachUnderstanding) >= 62) {
    parts.push("Trenerteamets systemforståelse styrket gjennomføringen.");
  } else if (num(coach.coachUnderstanding) > 0 && num(coach.coachUnderstanding) < 50) {
    parts.push("Lav trenerstøtte gjorde systemet vanskeligere å styre.");
  }

  if (negativeCount >= 2) {
    parts.push("Flere feilslåtte grep gjorde laget sårbart underveis.");
  } else if (num(totals.riskDelta) >= 4) {
    parts.push("Den høye risikoprofilen åpnet kampen mer enn planlagt.");
  }

  return parts.join(" ");
}

// Avslutter en kampdagsesjon: base-xG fra v1-modellen + summerte
// beslutningseffekter → mål, utfall og forklarende sluttrapport.
// Hvor langt er kampen kommet? Slutten av siste spilte periode — det samme
// minuttet manageren ser på tavla når han tar grepet.
export function currentMatchMinute(session) {
  const totalSegments = asArray(session?.events).length + 1;
  const played = asArray(session?.timeline).length;
  if (played <= 0) return 0;
  if(session?.matchClockVersion===2)return session.timeline.at(-1)?.range?.to??0;
  return segmentRange(Math.max(0, played - 1), totalSegments).to;
}

// Gjør et innbytte OG legg det i minuttloggen, slik at kampen leses som én
// fortelling: sjanser, mål, grep, planbytter, motstanderens svar og byttene dine
// i samme spor.
// Explicit confirmed injury at an already revealed decision pause. Not a
// stochastic live trigger. Keeper replacement and abandonment remain separate.
export function applyConfirmedMatchInjuryWithdrawal(session, {playerId, injury, emergencyKeeperId} = {}) {
  if(session?.abandonment)return session;
  if (getSessionEventIndex(session) === null || !Array.isArray(session.timeline)) return session;
  const minute = currentMatchMinute(session);
  if (session.liveMinute !== minute || minute <= 0 || minute >= 90) return session;
  const player = asArray(session.lineupSnapshot).find(entry => entry.playerId === playerId);
  if (!player || !player.position || (player.position === "GK"&&!emergencyKeeperId)) return session;
  const next = applyUnreplacedInjuryWithdrawal(session, {playerId, minute, injury, emergencyKeeperId});
  if (next === session) return session;

  // Reuse the established missing-slot penalty, rather than adding a second
  // independent injury xG bonus. Only future periods read the updated snapshot.
  const strength = session.strengthSnapshot;
  if (!Number.isFinite(strength?.finalStrength) || !Number.isInteger(strength?.modifiers?.missing)) return session;
  const missing = strength.modifiers.missing + 1;
  const previousPenalty = num(strength.modifiers.incompletePenalty);
  const incompletePenalty = Math.min(45, 6 + missing * 5);
  const oldBonuses = aggregateSourcedMetricBonuses(session.lineupSnapshot);
  const newBonuses = aggregateSourcedMetricBonuses(next.lineupSnapshot);
  const oldProfile = session.teamFitSnapshot?.tacticalProfile;
  let tacticalProfile = oldProfile;
  if (oldProfile && session.sourcedSubstitutionVersion >= 1) {
    const baseline = session.sourcedSubstitutionVersion === 2 ? session.sourcedSubstitutionBaseline : null;
    tacticalProfile = {...oldProfile};
    for (const key of Object.keys(newBonuses)) {
      tacticalProfile[key] = baseline?.tacticalProfile && baseline?.bonuses
        ? clamp(num(baseline.tacticalProfile[key]) + newBonuses[key] - num(baseline.bonuses[key]))
        : clamp(num(oldProfile[key]) + newBonuses[key] - oldBonuses[key]);
    }
  }
  const updated = {
    ...next,
    strengthSnapshot: {...strength, finalStrength: clamp(strength.finalStrength - (incompletePenalty - previousPenalty)),
      modifiers: {...strength.modifiers, missing, incompletePenalty}},
    teamFitSnapshot: {...session.teamFitSnapshot, tacticalProfile}
  };
  if (tacticalProfile && session.planMatchup) {
    updated.planMatchup = evaluatePlanVsOpponent(session.activePlanSnapshot || session.tacticSnapshot, session.opponent, {tacticalProfile});
  }
  return logMatchMoment(discardInvalidIndividualMarking(updated), {
    type:"injury", side:"for", detail:`${player.name || playerId} må ut med skade. Laget fortsetter med ${next.lineupSnapshot.length} spillere.${emergencyKeeperId?" "+(next.lineupSnapshot.find(p=>p.playerId===emergencyKeeperId)?.name||emergencyKeeperId)+" overtar som nødkeeper.":""}`
  });
}

// Pilot: one automatic opportunity at the final revealed manager pause,
// for outfield players, with mandatory replacement where available. Preserve the risk ledger
// in the session so reloads never create additional injury opportunities.
export function resolveLateMatchOverload(session, {conditions=[],intensity=1,rng=Math.random,multiPause=false,emergencyKeeper=false,allowAbandonment=false,contactInjuries=false,contactRng=rng,tackleInjuries=false,tackleRng=contactRng}={}) {
  const index=getSessionEventIndex(session);
  if (!session || session.abandonment || session.lateInjuryChecked || session.pendingMatchInjury || index===null ||
      (!multiPause && index!==asArray(session.events).length-1) ||
      asArray(session.injuryPauseChecks).includes(index) ||
      session.liveMinute!==currentMatchMinute(session) || session.liveMinute<=0 || session.liveMinute>=90) return session;
  const available=availableSubstitutions(session);
  const canReplace=available.remaining>0 && available.bench.length>0;
  const onPitchCount=available.onPitch.length;
  // Only opt-in callers may enter the new terminal state. With an unused
  // bench at seven, defer until the atomic replacement policy is integrated.
  const terminalCandidate=allowAbandonment&&onPitchCount===7&&!canReplace;
  if(onPitchCount<=7&&!terminalCandidate)return session;
  const exposure=new Map(asArray(session.liveInjuryExposure).map(e=>[e.playerId,e.chance]));
  const contactExposure=new Map(asArray(session.liveContactExposure).map(e=>[e.playerId,e.checkedMinutes]));
  const fraction=multiPause?Math.min(0.5,0.5*session.liveMinute/70):0.5;
  let next=session;
  for(const player of available.onPitch) {
    if (!player.position || (player.position==="GK"&&!multiPause&&!terminalCandidate)) continue;
    const ranked=canReplace?rankSubstitutionsForSlot({session,outPlayerId:player.playerId,minute:session.liveMinute}):[];
    const eligible=player.position==="GK"?ranked.filter(e=>available.bench.some(b=>b.playerId===e.inPlayerId&&asArray(b.naturalPositions).includes("GK"))):ranked;
    const emergencyIds=player.position==="GK"&&!eligible.length&&emergencyKeeper
      ?available.onPitch.filter(p=>p.playerId!==player.playerId&&p.position&&p.position!=="GK").map(p=>p.playerId):[];
    if(player.position==="GK"&&!eligible.length&&!emergencyIds.length&&!terminalCandidate)continue;
    if(canReplace&&!eligible.length&&!emergencyIds.length)continue;
    const condition=conditionFor(conditions,player.playerId);
    const overload=liveInjuryCandidate(condition,{
      playerId:player.playerId,minutes:session.liveMinute-num(player.onFrom),intensity,rng,
      reserved:exposure.get(player.playerId)||0,fraction
    });
    // Separate draw and exposure; overload retains priority if both could
    // trigger at a pause. A contact hit uses the same forced withdrawal path.
    const contact=contactInjuries&&!overload?.injury?liveContactInjuryCandidate({
      playerId:player.playerId,playedMinutes:session.liveMinute-num(player.onFrom),
      checkedMinutes:contactExposure.get(player.playerId)||0,
      alreadyInjured:num(condition?.injury?.weeksOut)>0,rng:contactRng,tackleInjuries,mechanismRng:tackleRng
    }):null;
    const candidate=overload?.injury?overload:contact?.injury?contact:overload||contact;
    if(!candidate)continue;
    if(candidate.injury){
      if(terminalCandidate){
        const stopped=abandonMatchForInjury(next,candidate);
        if(stopped===next)continue;
        next=stopped;
      }else if(emergencyIds.length){
        next=logMatchMoment({...next,pendingMatchInjury:{playerId:player.playerId,name:player.name,slotId:player.slotId,minute:session.liveMinute,injury:{...candidate.injury},allowedEmergencyKeeperIds:emergencyIds}},{
          type:"injury",side:"for",detail:`${player.name||player.playerId} må ut. Velg en utespiller som nødkeeper.`
        });
      }else if(canReplace){
        next=logMatchMoment({...next,pendingMatchInjury:{playerId:player.playerId,name:player.name,slotId:player.slotId,minute:session.liveMinute,injury:{...candidate.injury},...(player.position==="GK"?{allowedReplacementIds:eligible.map(e=>e.inPlayerId)}:{})}},{
          type:"injury",side:"for",detail:`${player.name || player.playerId} må erstattes på grunn av skade.`
        });
      }else{
        const withdrawn=applyConfirmedMatchInjuryWithdrawal(next,candidate);
        if(withdrawn===next)continue;
        next=withdrawn;
      }
    }
    if(overload)exposure.set(overload.playerId,overload.chance);
    if(contact)contactExposure.set(contact.playerId,contact.checkedMinutes);
    if(candidate.injury)break;
  }
  return {...next,lateInjuryChecked:index===asArray(session.events).length-1,
    ...(multiPause?{injuryPauseChecks:[...asArray(session.injuryPauseChecks),index]}:{}),
    liveInjuryExposure:[...exposure].map(([playerId,chance])=>({playerId,chance})),
    ...(contactInjuries?{liveContactExposure:[...contactExposure].map(([playerId,checkedMinutes])=>({playerId,checkedMinutes}))}:{})};
}

export function resolveEmergencyKeeper(session, {playerId}={}) {
  const pending=session?.pendingMatchInjury;
  if(!pending||!asArray(pending.allowedEmergencyKeeperIds).includes(playerId)||
      session.liveMinute!==pending.minute||currentMatchMinute(session)!==pending.minute)return session;
  const next=applyConfirmedMatchInjuryWithdrawal(session,{playerId:pending.playerId,injury:pending.injury,emergencyKeeperId:playerId});
  return next===session?session:{...next,pendingMatchInjury:null};
}

export function applyEmergencyVacancySubstitution(session,{inPlayerId}={}) {
  if(session?.abandonment)return session;
  const minute=currentMatchMinute(session);
  if(getSessionEventIndex(session)===null||session.liveMinute!==minute)return session;
  const strength=session.strengthSnapshot;
  if(!Number.isFinite(strength?.finalStrength)||!Number.isInteger(strength?.modifiers?.missing)||strength.modifiers.missing<1)return session;
  const next=fillEmergencyVacancy(session,{inPlayerId,minute});
  if(next===session)return session;
  const missing=strength.modifiers.missing-1;
  const incompletePenalty=missing?Math.min(45,6+missing*5):0;
  const oldBonuses=aggregateSourcedMetricBonuses(session.lineupSnapshot),newBonuses=aggregateSourcedMetricBonuses(next.lineupSnapshot);
  const oldProfile=session.teamFitSnapshot?.tacticalProfile;
  let tacticalProfile=oldProfile;
  if(oldProfile&&session.sourcedSubstitutionVersion>=1){
    const baseline=session.sourcedSubstitutionVersion===2?session.sourcedSubstitutionBaseline:null;
    tacticalProfile={...oldProfile};
    for(const key of Object.keys(newBonuses))tacticalProfile[key]=baseline?.tacticalProfile&&baseline?.bonuses
      ?clamp(num(baseline.tacticalProfile[key])+newBonuses[key]-num(baseline.bonuses[key]))
      :clamp(num(oldProfile[key])+newBonuses[key]-oldBonuses[key]);
  }
  const updated={...next,strengthSnapshot:{...strength,finalStrength:clamp(strength.finalStrength+num(strength.modifiers.incompletePenalty)-incompletePenalty),
    modifiers:{...strength.modifiers,missing,incompletePenalty}},teamFitSnapshot:{...session.teamFitSnapshot,tacticalProfile}};
  if(tacticalProfile&&session.planMatchup)updated.planMatchup=evaluatePlanVsOpponent(session.activePlanSnapshot||session.tacticSnapshot,session.opponent,{tacticalProfile});
  return logMatchMoment(discardInvalidIndividualMarking(updated),{minute,type:"substitution",side:"for",detail:next.substitutions.at(-1).summary});
}

export function applyMatchdaySubstitution(session, { outPlayerId, inPlayerId, minute, gameState } = {}) {
  if(session?.abandonment)return session;
  const pending=session?.pendingMatchInjury;
  if(pending && (Array.isArray(pending.allowedEmergencyKeeperIds) || outPlayerId!==pending.playerId || minute!==pending.minute ||
      session.liveMinute!==pending.minute ||
      (Array.isArray(pending.allowedReplacementIds)&&!pending.allowedReplacementIds.includes(inPlayerId)) ||
      !availableSubstitutions(session).bench.some(p=>p.playerId===inPlayerId))) return session;
  // Byttet skjer «nå»: der perioden som nettopp ble spilt sluttet. Uten det
  // ville minuttet i loggen og minuttet spilleren faktisk kom inn spriket, og
  // spilletiden hans blitt feil.
  const at = Number.isFinite(Number(minute)) ? num(minute) : currentMatchMinute(session);
  const next = applySubstitution(session, { outPlayerId, inPlayerId, minute: at, gameState });
  if (next === session) return session;
  // Innbytterens dokumenterte rolle-/ferdighetsbidrag kan endre hvilken
  // motstandersvakhet laget faktisk kan utnytte fra og med NESTE periode.
  // Ikke skriv om tidligere perioder eller eldre lagrede kamper.
  const rechecked = next.sourcedSubstitutionVersion && next.planMatchup
    ? {
        ...next,
        planMatchup: evaluatePlanVsOpponent(
          next.activePlanSnapshot || next.tacticSnapshot,
          next.opponent,
          { tacticalProfile: next.teamFitSnapshot?.tacticalProfile }
        )
      }
    : next;
  const done = asArray(rechecked.substitutions);
  const latest = done[done.length - 1];
  const resolved=pending ? {...rechecked,pendingMatchInjury:null,
    injuryWithdrawals:[...asArray(rechecked.injuryWithdrawals),{...pending,injury:{...pending.injury},replacementId:inPlayerId}]} : rechecked;
  return logMatchMoment(discardInvalidIndividualMarking(resolved), {
    minute: at,
    type: "substitution",
    side: "for",
    detail: latest ? latest.summary : "Innbytte"
  });
}

// Målene som skal krediteres i sluttrapporten. Normalt er de allerede attribuert
// minutt for minutt; faller kampen tilbake til sluttkastet, attribueres de her.
function goalCreditsForResult(session, goalsFor) {
  const credits = asArray(session.goalCredits);
  if (credits.length > 0) return credits;

  const lineup = asArray(session.lineupSnapshot);
  if (lineup.length === 0 || goalsFor <= 0) return [];
  const out = [];
  for (let i = 0; i < goalsFor; i += 1) {
    const credit = attributeGoal(lineup);
    if (credit) out.push({ minute: 0, ...credit });
  }
  return out;
}

// Explicit confirmed injury at a revealed decision pause, with no replacement
// available. Do not activate this in the app until competition adjudication
// and persistence are integrated. A stopped match is not a 90-minute result.
export function abandonMatchForInjury(session,{playerId,injury}={}) {
  const minute=currentMatchMinute(session);
  if(!session||session.abandonment||session.pendingMatchInjury||
      getSessionEventIndex(session)===null||session.liveMinute!==minute||
      !Number.isInteger(minute)||minute<=0||minute>=90||
      !Number.isInteger(injury?.weeksOut)||injury.weeksOut<1)return session;
  const lineup=asArray(session.lineupSnapshot);
  if(lineup.length!==7||new Set(lineup.map(p=>p.playerId)).size!==7)return session;
  const player=lineup.find(p=>p.playerId===playerId);
  if(!player||minute<=num(player.onFrom))return session;
  const available=availableSubstitutions(session);
  // Conservative pilot: any unused bench with quota left defers adjudication.
  if(available.remaining>0&&available.bench.length>0)return session;
  const previous=asArray(session.injuryWithdrawals);
  if(previous.some(e=>e.playerId===playerId||e.minute>minute))return session;
  const played=new Map(asArray(session.playedPlayers).map(p=>[p.playerId,{...p}]));
  for(const p of lineup)if(!played.has(p.playerId))
    played.set(p.playerId,{playerId:p.playerId,name:p.name,position:p.position,from:num(p.onFrom),to:null});
  if(lineup.some(p=>played.get(p.playerId).to!=null||num(played.get(p.playerId).from)>=minute))return session;
  for(const p of lineup)played.get(p.playerId).to=minute;
  const next={...session,lineupSnapshot:lineup.filter(p=>p.playerId!==playerId),
    playedPlayers:[...played.values()],pendingMatchInjury:null,
    injuryWithdrawals:[...previous,{playerId,name:player.name,slotId:player.slotId,minute,injury:{...injury}}],
    abandonment:{reason:"below_minimum_players",minute,playerId,playersRemaining:6,adjudication:"pending"}};
  // The terminal event is at the actual stop minute, even if another log
  // entry already exists at that minute. The legacy log helper shifts ties.
  const log=asArray(session.minuteLog);
  if(log.some(e=>!Number.isInteger(e.minute)||e.minute>minute))return session;
  return {...next,minuteLog:[...log,{minute,type:"injury",side:"for",
    detail:`${player.name||playerId} må ut. Kampen avbrytes: færre enn sju spillere.`,
    scoreAfter:{...session.score}}]};
}

// Keep the observed result separate from any awarded competition result.
// In particular, never synthesize goals or assign an official outcome here.
export function createAbandonedMatchRecord(session) {
  const a=session?.abandonment;
  if(!a||a.reason!=="below_minimum_players"||a.adjudication!=="pending"||
      a.minute!==session.liveMinute||a.minute!==currentMatchMinute(session)||
      a.playersRemaining!==6||asArray(session.lineupSnapshot).length!==6||
      typeof session.id!=="string"||!session.id||
      !["for","against"].every(k=>Number.isInteger(session.score?.[k])&&session.score[k]>=0))return null;
  const timeline=asArray(session.timeline);
  const credits=asArray(session.goalCredits).filter(g=>Number.isFinite(g.minute)&&g.minute<=a.minute);
  const opponent=session.opponent;
  const fixtureId=typeof opponent?.matchId==="string"&&opponent.matchId?opponent.matchId:null;
  const competition=fixtureId?(opponent.isPlayoff===true?"playoff":typeof opponent.tournamentStage==="string"?"tournament":opponent.isClubProfile===true?"league":null):null;
  return {id:`abandoned-${session.id}`,status:"abandoned",playedMinutes:a.minute,fixtureId,competition,
    observedScore:{...session.score},officialScore:null,outcome:null,
    abandonment:{...a},timeline:timeline.map(p=>({...p})),
    expectedGoals:Object.fromEntries(["for","against"].map(k=>[k,round2(timeline.reduce((n,p)=>n+num(p.expectedGoals?.[k]),0))])),
    playerStats:createMatchPlayerStats(playedPlayersFor(session,a.minute),credits),
    injuryWithdrawals:asArray(session.injuryWithdrawals).map(e=>({...e,injury:{...e.injury}})),
    minuteLog:asArray(session.minuteLog).map(e=>({...e}))};
}

export function finalizeMatchdaySession(session) {
  if (session?.pendingMatchInjury||session?.abandonment) return null;
  if (!session || typeof session !== "object") {
    return null;
  }

  if(session.matchClockVersion===2) {
    const schedule=fineClockSchedule(session);
    if(!schedule || asArray(session.timeline).length!==18 || asArray(session.decisions).length!==3 ||
      !session.timeline.every((p,i)=>p.segment===i && p.range?.from===schedule[i].range.from &&
        p.range?.to===schedule[i].range.to &&
        p.xgBasis===(session.fineClockSpecialistsVersion===1?"opportunity_budget_plus_dedicated_shot_xg":"open_play_opportunity_budget_not_sampled_shot_xg") &&
        (session.fineClockSpecialistsVersion!==1||["for","against"].every(side=>
          Number.isFinite(p.nonDedicatedBudgetXg?.[side])&&p.nonDedicatedBudgetXg[side]>=0&&
          Number.isFinite(p.dedicatedShotXg?.[side])&&p.dedicatedShotXg[side]>=0&&
          Math.abs(p.expectedGoals?.[side]-p.nonDedicatedBudgetXg[side]-p.dedicatedShotXg[side])<1e-9)) &&
        Number.isFinite(p.sampledShotXg?.for)&&Number.isFinite(p.sampledShotXg?.against)))return null;
  }
  const tp = session.teamFitSnapshot?.tacticalProfile || {};
  const historicalScore = num(session.teamFitSnapshot?.historicalScore);
  const opponent = session.opponent || createDefaultOpponent();
  const teamStrength = num(session.strengthSnapshot?.finalStrength);
  const missing = num(session.strengthSnapshot?.modifiers?.missing);
  const isIncomplete = missing > 0;

  const baseXg = computeBaseExpectedGoals({
    tp,
    historicalScore,
    opponent,
    teamStrength,
    isIncomplete,
    missing,
    // Kampplanen mot motstanderens stil: den valgte planen teller fra avspark.
    planEdge: num(session.planMatchup?.edge)
  });

  const decisions = asArray(session.decisions);
  // Planbytter bærer samme effektform som managergrepene, så de summeres i
  // samme regnestykke. Et bytte er en beslutning – med gevinst og pris.
  const planChanges = asArray(session.planChanges);
  const pressEscapeReview=leagueBuildUpReview(session,planChanges);
  // Innbyttene bærer samme effektform, så de summeres i samme regnestykke som
  // grepene og planbyttene. Et bytte er en beslutning, ikke en knapp ved siden
  // av spillet.
  const substitutions = asArray(session.substitutions);
  const totals = sumDecisionEffects([...decisions, ...planChanges, ...substitutions]);

  // Beslutningseffekter oppå basis-xG: momentum løfter egen trussel litt,
  // risiko og tapt taktisk klarhet øker trykket mot eget mål.
  let expectedGoalsFor = baseXg.expectedGoalsFor + totals.xgDeltaFor + totals.momentumDelta * 0.04;
  let expectedGoalsAgainst =
    baseXg.expectedGoalsAgainst + totals.xgDeltaAgainst + totals.riskDelta * 0.05 - totals.tacticalClarityDelta * 0.04;

  expectedGoalsFor = clampRange(round2(expectedGoalsFor), 0.2, 4.0);
  expectedGoalsAgainst = clampRange(round2(expectedGoalsAgainst), 0.1, 4.0);

  // The full-time xG must also be what the player watched accumulate across
  // the periods. Reusing the final (post-substitution) rate for all 90 minutes
  // would give credit for changes that only happened late in the game.
  // Keep legacy/direct-finalize sessions on their original calculation.
  const playedPeriods = asArray(session.timeline);
  if (playedPeriods.length > 0 && playedPeriods.every((period) =>
    Number.isFinite(Number(period?.expectedGoals?.for))
    && Number.isFinite(Number(period?.expectedGoals?.against))
  )) {
    expectedGoalsFor = round2(playedPeriods.reduce((total, period) => total + Number(period.expectedGoals.for), 0));
    expectedGoalsAgainst = round2(playedPeriods.reduce((total, period) => total + Number(period.expectedGoals.against), 0));
  }

  // Er kampen spilt periode for periode, ER stillingen resultatet — den ble
  // bygget underveis og manageren har sett den. Å rulle et nytt sluttresultat
  // oppå ville gjort den løpende stillingen til en løgn.
  const timeline = asArray(session.timeline);
  const playedByClock = timeline.length > 0;
  const goalsFor = playedByClock ? num(session.score?.for) : rollGoals(expectedGoalsFor);
  const goalsAgainst = playedByClock ? num(session.score?.against) : rollGoals(expectedGoalsAgainst);

  let outcome = "draw";
  if (goalsFor > goalsAgainst) {
    outcome = "win";
  } else if (goalsFor < goalsAgainst) {
    outcome = "loss";
  }

  const positiveCount = decisions.filter((decision) => decision.tone === "positive").length;
  const negativeCount = decisions.filter((decision) => decision.tone === "negative").length;

  const ranked = [...decisions].sort((a, b) => decisionImpactScore(b) - decisionImpactScore(a));
  const bestDecision = ranked[0] || null;
  const worstDecision = ranked.length > 1 ? ranked[ranked.length - 1] : null;

  const decisive = findDecisiveMetric(tp);
  const weakest = findWeakestMetric(tp);

  // A tactical metric is a modelled strength or weakness, not proof that it
  // decided an individual match. Keep the legacy result key for save readers.
  const decisiveUnit = decisive
    ? decisive.isStrong
      ? `Styrke i lagets taktiske profil: ${UNIT_LABELS[decisive.key]} (${decisive.value}).`
      : `Svakhet i lagets taktiske profil: ${UNIT_LABELS[decisive.key]} (${decisive.value}).`
    : null;

  const nextWeekAdvice = weakest ? NEXT_WEEK_ADVICE[weakest.key] : null;
  const historyGoHint = weakest ? HISTORY_GO_HINTS[weakest.key] : null;

  const formationVerdict = buildFormationVerdict({ session, totals, positiveCount, negativeCount });

  // Kampanalyse: kort beslutningsoppsummering pluss systembildet.
  const analysis = [];
  // Rapporterer hva spillerne brakte med inn i kampplanen, ikke en påstand
  // om at de avgjorde kampens faktiske hendelser. Eksisterende analyseramme.
  const skillDimensionLabels = {
    buildUpScore: "oppbyggingen",
    restDefenseScore: "restforsvaret",
    pressScore: "presset",
    depthScore: "bakromstrusselen",
    widthScore: "breddespillet",
    balanceScore: "balansen"
  };
  const kickoffEvidence = Object.entries(session.sourcedStartersSnapshot || {})
    .filter(([metric, item]) => skillDimensionLabels[metric]
      && Number(item?.bonus) > 0 && asArray(item.players).length > 0)
    .sort((a, b) => num(b[1].bonus) - num(a[1].bonus)
      || a[0].localeCompare(b[0]))
    .slice(0, 2);
  if (kickoffEvidence.length > 0) {
    const details = kickoffEvidence.map(([metric, item]) =>
      `${asArray(item.players).slice(0, 2).join(" og ")} ga dokumentert støtte til ${skillDimensionLabels[metric]}`);
    analysis.push(`Spillerprofilene ved avspark: ${details.join("; ")}.`);
  }
  if (session.opponentAnalysisPlan?.focusLabel) {
    analysis.push(
      `Analyseplanen prioriterte ${String(session.opponentAnalysisPlan.focusLabel).toLowerCase()}. Vurder kampsignalene mot observasjonspunktet: ${session.opponentAnalysisPlan.watch || "se om hypotesen stemte."}`
    );
  }
  if (positiveCount > 0) {
    analysis.push(`${positiveCount} av ${decisions.length} managergrep traff og løftet laget.`);
  }
  if (negativeCount > 0) {
    analysis.push(`${negativeCount} grep slo feil og kostet laget kontroll.`);
  }
  if (totals.momentumDelta >= 2) {
    analysis.push("Laget bygde momentum gjennom kampen.");
  } else if (totals.momentumDelta <= -2) {
    analysis.push("Laget mistet momentum etter grepene som slo feil.");
  }
  if (decisiveUnit) {
    analysis.push(decisiveUnit);
  }
  // Catalogue weaknesses describe potential risks of the selected formation;
  // without a matching logged event they must never be reported as observed.
  const weaknessHint = asArray(session.formationSnapshot?.weaknesses)[0];
  if (weaknessHint) {
    analysis.push(`Mulig systemrisiko ved valgt formasjon: ${weaknessHint}.`);
  }

  // Formasjons-matchup: lukk læringssløyfen ved å forklare at matchupen mot
  // motstanderens spillestil faktisk påvirket lagstyrken (og dermed resultatet).
  const matchup = session.formationMatchup;
  const matchupTendency = num(session.strengthSnapshot?.modifiers?.matchupTendency);
  if (matchup && matchupTendency !== 0) {
    const leanText = matchup.lean === "favourable" ? "gunstig" : matchup.lean === "risky" ? "risikabel" : "balansert";
    const sign = matchupTendency > 0 ? "+" : "";
    analysis.push(`Formasjons-matchup mot ${opponent.name || "motstanderen"} var ${leanText} (${sign}${matchupTendency} lagstyrke).`);
  }

  // Historisk stil-matchup: forklar hvordan den historiske motstanderstilen møtte
  // lagets ledd (kun når motstanderen er en historisk arketype).
  const historicalMatchup = session.historicalMatchup;
  if (historicalMatchup && typeof historicalMatchup === "object") {
    analysis.push(historicalMatchup.summary);
  }

  buildTacticalKnowledgeFeedback({
    tactic: session.tacticSnapshot,
    tacticalProfile: tp,
    xgAgainst: expectedGoalsAgainst
  }).forEach((line) => analysis.push(line));

  const keyFactors = [];
  const strengthGap = baseXg.strengthGap;
  if (strengthGap >= 8) {
    keyFactors.push("Lagstyrke over motstanderen");
  } else if (strengthGap <= -8) {
    keyFactors.push("Lagstyrke under motstanderen");
  } else {
    keyFactors.push("Jevn styrke mot motstanderen");
  }
  if (positiveCount >= 2) {
    keyFactors.push("Gode managergrep");
  } else if (negativeCount >= 2) {
    keyFactors.push("Feilslåtte managergrep");
  }
  if (num(totals.riskDelta) >= 4) {
    keyFactors.push("Høy risikoprofil");
  }
  if (num(tp.restDefenseScore) < 50) {
    keyFactors.push("Skjørt restforsvar");
  }
  if (matchup && matchupTendency >= 2) {
    keyFactors.push("Gunstig formasjons-matchup");
  } else if (matchup && matchupTendency <= -2) {
    keyFactors.push("Risikabel formasjons-matchup");
  }
  if (historicalMatchup && historicalMatchup.riskLevel === "favourable") {
    keyFactors.push(`Gunstig stil-matchup mot ${historicalMatchup.archetypeName || "historisk arketype"}`);
  } else if (historicalMatchup && historicalMatchup.riskLevel === "risky") {
    keyFactors.push(`Risikabel stil-matchup mot ${historicalMatchup.archetypeName || "historisk arketype"}`);
  }

  const trainingImpacts = decisions.map((decision) => decision.trainingImpact).filter(Boolean);
  const mitigatedTrainingEvent = trainingImpacts.find((impact) => impact.mitigatedRisk);
  const matchedTrainingDecision = trainingImpacts.find((impact) => num(impact.scoreBonus) > 0);
  let trainingReport = null;
  if (session.trainingFocus) {
    let summary = `Ukens ${String(session.trainingFocus.name || "trening").toLowerCase()} ga liten effekt i denne kampen.`;
    if (mitigatedTrainingEvent) {
      summary = `Ukens ${String(session.trainingFocus.name).toLowerCase()} dempet risikoen i en relevant hendelse.`;
    } else if (matchedTrainingDecision) {
      summary = `Ukens ${String(session.trainingFocus.name).toLowerCase()} støttet et relevant managergrep.`;
    } else if (session.trainingFocus.opponentFit) {
      summary = `Ukens ${String(session.trainingFocus.name).toLowerCase()} passet motstanderprofilen, men ble lite testet.`;
    } else {
      summary = `Ukens ${String(session.trainingFocus.name).toLowerCase()} passet kampbildet dårlig og ga liten effekt.`;
    }
    trainingReport = {
      focusId: session.trainingFocus.focusId,
      name: session.trainingFocus.name,
      week: session.trainingFocus.week,
      staffSupport: session.trainingFocus.staffSupport?.level || "weak",
      helped: Boolean(mitigatedTrainingEvent || matchedTrainingDecision),
      summary
    };
  }

  const result = {
    id: `matchday-${Date.now()}`,
    version: 2,
    playedAt: new Date().toISOString(),
    opponent: { ...opponent },
    ...(readOpponentFixtureIdentity(session)?{opponentIdentity:JSON.parse(JSON.stringify(session.opponentIdentity))}:{}),
    formationSnapshot: session.formationSnapshot || {},
    tacticSnapshot: session.tacticSnapshot || null,
    formationMatchup: session.formationMatchup || null,
    historicalMatchup: session.historicalMatchup || null,
    // Managerens valgte analysehypotese er bare et lesbart snapshot. Den har
    // ingen vei inn i styrke-, xG- eller beslutningseffektberegningene.
    opponentAnalysisPlan: session.opponentAnalysisPlan || null,
    // Øvelsesdesignet er kun et forklarende snapshot. Det leses aldri av
    // styrke-, xG-, hendelses- eller beslutningsberegningene over.
    trainingExerciseHypothesis: session.trainingExerciseHypothesis || null,
    teamStrength,
    score: { for: goalsFor, against: goalsAgainst },
    expectedGoals: { for: expectedGoalsFor, against: expectedGoalsAgainst },
    ...(session.matchClockVersion===2?{matchClockVersion:2,
      xgBasis:session.fineClockSpecialistsVersion===1?"opportunity_budget_plus_dedicated_shot_xg":"open_play_opportunity_budget_not_sampled_shot_xg",
      ...(session.fineClockSpecialistsVersion===1?{fineClockSpecialistsVersion:1,
        nonDedicatedBudgetXg:{for:round2(timeline.reduce((n,p)=>n+p.nonDedicatedBudgetXg.for,0)),against:round2(timeline.reduce((n,p)=>n+p.nonDedicatedBudgetXg.against,0))},
        dedicatedShotXg:{for:round2(timeline.reduce((n,p)=>n+p.dedicatedShotXg.for,0)),against:round2(timeline.reduce((n,p)=>n+p.dedicatedShotXg.against,0))}}:{}),
      sampledShotXg:{for:round2(timeline.reduce((n,p)=>n+p.sampledShotXg.for,0)),
        against:round2(timeline.reduce((n,p)=>n+p.sampledShotXg.against,0))}}:{}),
    outcome,
    keyFactors: keyFactors.slice(0, 4),
    analysis: analysis.slice(0, 6),
    decisions: decisions.map((decision) => ({ ...decision })),
    // Already-derived chains for simulated possession/transition decisions.
    // Never enter the xG or goal calculation twice.
    tacticalPossessionSummary: summarizeTacticalPossessions(decisions),
    // Planbyttene står for seg i rapporten: manageren skal kunne lese hva
    // omstillingen faktisk kostet og ga.
    planChanges: planChanges.map((change) => ({ ...change })),
    ...(pressEscapeReview?{pressEscapeReview}:{}),
    opponentAdjustments: asArray(session.opponentAdjustments).map((entry) => ({ ...entry })),
    // Tidslinja: når målene falt, og hva stillingen var da.
    timeline: timeline.map((entry) => ({ ...entry })),
    // Hvem spilte, hvem scoret, hvem la den fram. Er kampen avgjort uten klokka
    // (eldre lagring, motoren brukt direkte), attribueres sluttresultatets mål
    // her i stedet — ellers ville en kamp med mål gitt en tom scoringsliste.
    playerStats: createMatchPlayerStats(
      // Alle som var på banen, med minuttene sine — ikke bare de som startet.
      playedPlayersFor(session, 90),
      goalCreditsForResult(session, goalsFor)
    ),
    // Byttene står for seg i rapporten, som planbyttene: manageren skal kunne
    // lese hva omstillingen kostet og ga.
    substitutions: substitutions.map((entry) => ({ ...entry })),
    ...(asArray(session.injuryWithdrawals).length ? {injuryWithdrawals:session.injuryWithdrawals.map(entry=>({...entry,injury:{...entry.injury}}))}:{}),
    ...((session.lateInjuryChecked||asArray(session.injuryPauseChecks).length) ? {liveInjuryExposure:asArray(session.liveInjuryExposure).map(entry=>({...entry}))}:{}),
    ...(Array.isArray(session.liveContactExposure)?{liveContactExposure:session.liveContactExposure.map(entry=>({...entry}))}:{}),
    minuteLog: asArray(session.minuteLog).map((entry) => ({ ...entry })),
    activePlanSnapshot: session.activePlanSnapshot || session.tacticSnapshot || null,
    ...(session.causalDefensiveMarkingSystemVersion===1?{markingSystem:session.markingSystem??null,
      markingSystemChanges:asArray(session.markingSystemChanges).map(entry=>({...entry}))}:{}),
    decisionTotals: totals,
    bestDecision: bestDecision
      ? { label: bestDecision.optionLabel, eventTitle: bestDecision.eventTitle, tone: bestDecision.tone }
      : null,
    worstDecision: worstDecision
      ? { label: worstDecision.optionLabel, eventTitle: worstDecision.eventTitle, tone: worstDecision.tone }
      : null,
    formationVerdict,
    trainingFocus: trainingReport,
    decisiveUnit,
    nextWeekAdvice,
    historyGoHint,
    // Maskinlesbar svakhet kampen avslørte (UNIT_LABELS-nøkkel). Lar treningsuka
    // belønne å trene det som faktisk gikk galt (reaktiv kontekst-relevans).
    exposedWeaknessMetric: weakest?.key || null,
    exposedWeaknessValue: weakest?.value ?? null
  };

  // Match Explanation v1.5: bygg den forklarende, pedagogiske sluttforklaringen
  // fra resultatet og sesjonens snapshots, og persistér den på resultatet slik
  // at UI kan vise HVORFOR utfallet ble som det ble — også etter en reload.
  result.explanation = buildMatchExplanation({ result, session });

  return result;
}
