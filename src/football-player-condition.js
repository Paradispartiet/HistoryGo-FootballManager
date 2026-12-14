// Spillerform og slitasje — troppen mellom kampene (overbelastning og gradvis retur v2)
//
// Innbytte gjorde benken til en mulighet. Men det var fortsatt gratis å la
// stjernen stå 90 minutter hver eneste kamp: ingen ble sliten, ingen ble skadet,
// ingen mistet form. Da er ikke rotasjon en avveining — den er bare noe du kan
// gjøre.
//
// Her bærer spillerne konsekvensen av bruken sin videre:
//
//   BELASTNING  minutter du har spilt dem, minus hvile og restitusjonstrening
//   FRISKHET    hva belastningen gjør med dem akkurat nå
//   FORM        hvordan det har gått i kampene de faktisk spilte
//   SKADE       når belastningen får lov til å bli stående for lenge
//
// Kjerneprinsippet holder: **dette sier ingenting om hvor god spilleren er.**
// En sliten spiller er ikke en dårlig spiller — han er en spiller manageren har
// brukt for hardt. Forklaringene skal alltid peke på bruken, aldri på mannen.
// Derfor leser motoren aldri `overall`, og form er tydelig midlertidig.
//
// Motoren er ren: ingen DOM, ingen lagring, ingen `Date.now`, ingen
// `Math.random` uten injisert rng.

export const CONDITION_VERSION = "player-condition.v1";

// Balansen her er viktigere enn den ser ut. Første forsøk ga FIRE skader etter
// to kamper — det straffer deg for å spille spillet, ikke for å bruke en mann
// for hardt. Tallene under er satt slik at:
//
//   · å spille en mann hver uke med normal trening er trygt en hel sesong,
//     men belastningen kryper sakte oppover
//   · restitusjonsuker henter inn mer enn en kamp koster
//   · pressuker på toppen av full spilletid er det som faktisk brenner ham ut
//   · skader er SJELDNE selv da — ~3 på en hel sesong i verste fall, ~0,2 ved
//     normal drift. De er en risiko, ikke en avgift.
//
// Hvor mye belastning en full kamp gir. 90 minutter i en høyintens kampplan
// koster mer enn 90 rolige.
const LOAD_PER_FULL_MATCH = 22;

// Hvor mye en uke uten kamp tar bort. Restitusjonstrening tar mer, en pressuke
// mindre — treningsuka bestemmer selv.
const BASE_WEEKLY_RECOVERY = 18;

// Over dette begynner belastningen å koste på banen.
const TIRED_THRESHOLD = 50;

// Over dette blir skaderisikoen reell.
const INJURY_THRESHOLD = 70;
// Gameplay calibration, not a medical probability or diagnosis.
const RETURN_WINDOW_WEEKS = 2;
const RETURN_RISK_THRESHOLD = 55;
const INJURY_HISTORY_LIMIT = 24;

function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function str(value) {
  return typeof value === "string" ? value : "";
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function round1(value) {
  return Math.round(num(value) * 10) / 10;
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

export function createCondition(playerId, name = "") {
  return {
    playerId: str(playerId),
    name: str(name),
    load: 0,
    form: 0,
    matchesPlayed: 0,
    minutesPlayed: 0,
    // Kamper på rad med full spilletid. Det er DETTE som forklarer slitasjen
    // for manageren — ikke et abstrakt tall.
    consecutiveFullMatches: 0,
    injury: null,
    returnWeeks: 0,
    injuryHistory: [],
    injuryCount: 0,
    relapseCount: 0,
    workloadTrust: 75,
    overloadDecisions: 0
  };
}

function ensure(map, playerId, name) {
  if (!map.has(playerId)) map.set(playerId, createCondition(playerId, name));
  const entry = map.get(playerId);
  if (name && !entry.name) entry.name = name;
  return entry;
}

// History describes simulated events only. Older saves without a ledger
// receive no invented diagnoses or retrospective injury count.
export function injuryHistorySummary(condition) {
  const entries=asArray(condition?.injuryHistory).filter(e=>e && Number.isInteger(e.weeksOut) && e.weeksOut>0);
  const total=Math.max(entries.length,Math.trunc(num(condition?.injuryCount)));
  const relapses=Math.min(total,Math.max(entries.filter(e=>e.kind==="relapse").length,Math.trunc(num(condition?.relapseCount))));
  return {total,relapses,recent:entries.slice(-INJURY_HISTORY_LIMIT).map(e=>({...e}))};
}

// A small bounded game modifier, and only where load already gives risk.
// No persistent penalty on rested players; no attribution to real-world traits.
export function injuryHistoryRiskFactor(condition) {
  const history=injuryHistorySummary(condition);
  return 1+Math.min(0.25,Math.max(0,history.total-1)*0.05+history.relapses*0.05);
}

function recordInjury(condition, source, context={}) {
  if(!isInjured(condition))return;
  const history=injuryHistorySummary(condition);
  const injury=condition.injury;
  condition.injuryCount=history.total+1;
  condition.relapseCount=history.relapses+(injury.kind==="relapse"?1:0);
  condition.injuryHistory=[...history.recent,{
    source,kind:str(injury.kind)||"overload",weeksOut:injury.weeksOut,
    reason:str(injury.reason),load:round1(num(condition.load)),
    ...(Number.isInteger(context.week)&&context.week>0?{week:context.week}:{}),
    ...(Number.isFinite(context.minute)&&context.minute>0?{minute:context.minute}:{})
  }].slice(-INJURY_HISTORY_LIMIT);
}

// Trust concerns physical workload decisions only. It is not player skill,
 // general morale, or a claim about the real person.
export function workloadReaction(condition) {
  const trust=clamp(num(condition?.workloadTrust,75),0,100);
  return {trust,overloadDecisions:Math.max(0,Math.trunc(num(condition?.overloadDecisions))),
    requestsRest:trust<=55 && !isInjured(condition) && (num(condition?.load)>=55||num(condition?.returnWeeks)>0),
    label:trust<=35?"Lav tillit til belastningsstyringen":trust<=55?"Bekymret for belastningen":trust>=85?"God tillit til belastningsstyringen":"Normal tillit til belastningsstyringen"};
}
function changeWorkloadTrust(condition,delta) {
  const before=workloadReaction(condition);
  condition.workloadTrust=clamp(before.trust+delta,0,100);
  condition.overloadDecisions=before.overloadDecisions+(delta<0?1:0);
}
// Simulated return-to-play guidance, not a real medical clearance.
// Limit is a recommendation, not a forced substitution or new injury draw.
export function returnToPlayAdvice(condition,{intensity=1}={}){
  const weeks=Math.max(0,Math.trunc(num(condition?.returnWeeks)));
  if(isInjured(condition))return {stage:"injured",recommendedMinutes:0,weeksOut:num(condition.injury.weeksOut)};
  if(!weeks)return {stage:"normal",recommendedMinutes:90};
  const stageLimit=weeks>=2?30:60;
  const factor=clamp(num(intensity,1),0.6,1.6);
  const load=clamp(num(condition?.load),0,100);
  const budget=Math.max(0,Math.floor(((75-load)*90/(LOAD_PER_FULL_MATCH*factor))/5)*5);
  return {stage:weeks>=2?"limited_return":"progressive_return",weeksRemaining:weeks,
    stageLimit,recommendedMinutes:Math.min(stageLimit,budget),load};
}
export function applyMatchWorkloadReactions(before,after,{played=[],activePlayerIds=[],intensity=1}={}) {
  const map=toMap(after);
  const minutes=new Map(asArray(played).filter(e=>e?.playerId).map(e=>[e.playerId,clamp(num(e.minutes),0,120)]));
  const eligible=new Set([...asArray(activePlayerIds),...minutes.keys()]);
  for(const [id,condition] of map){
    if(!eligible.has(id))continue;
    const prior=conditionFor(before,id);
    if(isInjured(prior))continue;
    const playedMinutes=minutes.get(id)||0;
    const returning=num(prior.returnWeeks)>0;
    const warned=num(prior.load)>=70||returning;
    if(!warned)continue;
    if(returning){
      const advice=returnToPlayAdvice(prior,{intensity});
      condition.lastReturnExposure={stage:advice.stage,recommendedMinutes:advice.recommendedMinutes,
        actualMinutes:playedMinutes,exceeded:playedMinutes>advice.recommendedMinutes};
      if(playedMinutes>advice.recommendedMinutes){
        changeWorkloadTrust(condition,-9);
      }else if(playedMinutes<=30){
        changeWorkloadTrust(condition,4);
      }
      continue;
    }
    if(playedMinutes>=60 && num(condition.load)>=80){
      changeWorkloadTrust(condition,-6);
    }else if(playedMinutes<=30){
      changeWorkloadTrust(condition,4);
    }
  }
  return [...map.values()];
}

function toMap(conditions) {
  const map = new Map();
  asArray(conditions).forEach((entry) => {
    if (entry?.playerId) map.set(entry.playerId, { ...entry, injury: entry.injury ? { ...entry.injury } : null });
  });
  return map;
}

// ---------------------------------------------------------------------------
// Lesninger
// ---------------------------------------------------------------------------

// Friskhet: 100 er uthvilt, 0 er kjørt i senk. Dette er tallet som faktisk
// virker inn på banen.
export function freshnessFor(condition) {
  return clamp(Math.round(100 - num(condition?.load)), 0, 100);
}

// Er spilleren skadet akkurat nå?
export function isInjured(condition) {
  return num(condition?.injury?.weeksOut) > 0;
}

// Hva slitasjen gjør med bidraget på banen. Under terskelen er den null — en
// spiller som har hvilt skal ikke straffes for å ha spilt i det hele tatt.
// Over terskelen faller den jevnt, aldri under 0.78: en sliten spiller er
// fortsatt en spiller, ikke en passasjer.
export function fatigueFactorFor(condition) {
  const load = num(condition?.load);
  if (load <= TIRED_THRESHOLD) return 1;
  return round2(clamp(1 - ((load - TIRED_THRESHOLD) / 55) * 0.22, 0.78, 1));
}

function round2(value) {
  return Math.round(num(value) * 100) / 100;
}

// Formen er midlertidig og forklares som det. −3 til +3.
export function formLabelFor(condition) {
  const form = num(condition?.form);
  if (form >= 2) return "i storform";
  if (form >= 0.8) return "i god form";
  if (form <= -2) return "i formkrise";
  if (form <= -0.8) return "i svak form";
  return "i normal form";
}

// Én lesbar setning. Peker alltid på BRUKEN, aldri på spilleren.
export function describeCondition(condition) {
  if (isInjured(condition)) {
    const weeks = num(condition.injury.weeksOut);
    return `Skadet — ute ${weeks} ${weeks === 1 ? "uke" : "uker"} (${condition.injury.reason}).`;
  }
  const fresh = freshnessFor(condition);
  const runs = num(condition?.consecutiveFullMatches);
  if (num(condition?.returnWeeks) > 0) {
    return `Nylig tilbake fra skade — friskhet ${fresh}. Gradvis kampbruk anbefales de neste ${num(condition.returnWeeks)} ukene; høy belastning øker faren for tilbakefall. Anbefalt kampbruk nå: opptil ${returnToPlayAdvice(condition).recommendedMinutes} minutter.`;
  }
  if (num(condition?.load) >= INJURY_THRESHOLD) {
    return `Skadefare: ${runs} fulle kamper på rad, friskhet ${fresh}. Avlast spilleren før neste kamp.`;
  }
  if (fresh < 45) {
    return `Kjørt hardt: ${runs} fulle kamper på rad. Friskhet ${fresh} — han trenger avlastning, ikke en ny 90-er.`;
  }
  if (fresh < 70) {
    return `Begynner å kjenne det: friskhet ${fresh}, ${formLabelFor(condition)}.`;
  }
  return `Frisk (${fresh}), ${formLabelFor(condition)}.`;
}

// ---------------------------------------------------------------------------
// Etter kampen: belastning, form og skaderisiko
// ---------------------------------------------------------------------------

// `played` er alle som var på banen, med minuttene sine (fra
// `playedPlayersFor`). Intensiteten kommer fra kampplanen: et høyt press koster
// mer enn en lav blokk.
export function applyMatchLoad(conditions, { played, intensity = 1 } = {}) {
  const map = toMap(conditions);
  const factor = clamp(num(intensity, 1), 0.6, 1.6);
  const playedIds = new Set(asArray(played).map((entry) => entry?.playerId).filter(Boolean));

  // «Fulle kamper på rad» er en faktisk rekke. Å stå over én kamp bryter den,
  // også når spilleren allerede finnes i condition-state fra tidligere uker.
  // Uten dette kunne en benket spiller fortsatt stå med f.eks. 20 fulle kamper
  // på rad når han kom tilbake, og UI-et ga manageren et falskt slitasjesignal.
  map.forEach((condition, playerId) => {
    if (!playedIds.has(playerId)) condition.consecutiveFullMatches = 0;
  });

  asArray(played).forEach((entry) => {
    if (!entry?.playerId) return;
    const condition = ensure(map, entry.playerId, entry.name);
    const minutes = clamp(num(entry.minutes), 0, 120);
    const share = minutes / 90;
    condition.load = round1(clamp(condition.load + share * LOAD_PER_FULL_MATCH * factor, 0, 100));
    condition.matchesPlayed += 1;
    condition.minutesPlayed += minutes;
    condition.consecutiveFullMatches = minutes >= 80 ? condition.consecutiveFullMatches + 1 : 0;
  });

  return [...map.values()];
}

// Formen følger kampene spilleren FAKTISK spilte: laget vant eller tapte, og
// bidro han selv? Den beveger seg tregt og trekkes alltid mot null, slik at et
// blaff verken lager en helt eller en fiasko.
export function applyMatchForm(conditions, { played, goals = [], outcome = "draw" } = {}) {
  const map = toMap(conditions);
  const scorers = new Map();
  asArray(goals).forEach((goal) => {
    if (goal?.scorerId) scorers.set(goal.scorerId, (scorers.get(goal.scorerId) || 0) + 1);
    if (goal?.assistId) scorers.set(goal.assistId, (scorers.get(goal.assistId) || 0) + 0.6);
  });

  const teamSwing = outcome === "win" ? 0.45 : outcome === "loss" ? -0.4 : 0;

  asArray(played).forEach((entry) => {
    if (!entry?.playerId) return;
    const condition = ensure(map, entry.playerId, entry.name);
    // Spilte han lite, teller kampen mindre for formen hans.
    const weight = clamp(num(entry.minutes) / 90, 0.2, 1);
    const own = clamp(num(scorers.get(entry.playerId)) * 0.7, 0, 1.6);
    // Trekk mot null: form er midlertidig, ikke en egenskap.
    const decayed = condition.form * 0.82;
    condition.form = round2(clamp(decayed + (teamSwing + own) * weight, -3, 3));
  });

  return [...map.values()];
}

// Skader kommer ikke ut av intet: de kommer når belastningen har fått stå. Jo
// høyere belastning og jo flere fulle kamper på rad, jo større sjanse.
// Deterministisk med injisert rng, så simuleringene kan kjøre den.
//
// Bare spillere som nettopp spilte kan pådra seg en skade — ingen blir skadet
// på benken.
// Same baseline curve as v1; recently injured players need a gradual return.
// The same risk calculation serves both the engine and the manager advisory.
// All individual inputs come from the simulated career, never real-life
// medical assumptions, identity, age, reputation or overall player ability.
export function individualInjuryRisk(condition,minutes=90){
  const load=clamp(num(condition?.load),0,100);
  const streak=clamp(num(condition?.consecutiveFullMatches)/8,0,1);
  const history=injuryHistorySummary(condition);
  const historyFactor=injuryHistoryRiskFactor(condition);
  const returning=num(condition?.returnWeeks)>0;
  const eligible=!isInjured(condition)&&num(minutes)>0;
  const over=Math.max(0,(load-INJURY_THRESHOLD)/(100-INJURY_THRESHOLD));
  const base=eligible&&load>=INJURY_THRESHOLD?clamp(over*over*0.05+streak*0.01,0,0.025):0;
  const adjusted=clamp(base*historyFactor,0,0.025);
  const returnOver=Math.max(0,(load-RETURN_RISK_THRESHOLD)/(100-RETURN_RISK_THRESHOLD));
  const relapseRisk=eligible&&returning?0.025*returnOver*clamp(num(minutes)/90,0,1):0;
  return {eligible,load,fullMatchStreak:Math.max(0,Math.trunc(num(condition?.consecutiveFullMatches))),
    simulatedInjuryCount:history.total,simulatedRelapseCount:history.relapses,historyFactor,
    overloadRisk:base,historyExtra:Math.max(0,adjusted-base),relapseRisk,
    total:adjusted+relapseRisk,returning,
    reasons:[...(base>0?["Høy belastning"]:[]),...(base>0&&streak>0?["Flere fulle kamper på rad"]:[]),
      ...(adjusted>base?["Tidligere skader i denne karrieren"]:[]),
      ...(relapseRisk>0?["Belastning kort tid etter skade"]:[])]};
}
export function injuryChanceFor(condition, minutes = 90) {
  return individualInjuryRisk(condition,minutes).total;
}

// Read-only advisory: project load with the same match-load formula. Never
// roll an injury or mutate season state merely because the manager opens a view.
export function liveLoadAdvice(conditions, { lineup = [], minute, intensity = 1 } = {}) {
  if (!Number.isFinite(minute) || minute <= 0 || minute >= 90) return [];
  const result = [];
  for (const entry of asArray(lineup)) {
    if (!entry?.playerId) continue;
    const start = clamp(num(entry.onFrom), 0, 90);
    if (start > minute) continue;
    const original = conditionFor(conditions, entry.playerId);
    if (isInjured(original)) continue;
    const elapsed = minute - start;
    const full = 90 - start;
    const estimate = (minutes) => conditionFor(applyMatchLoad([original], {
      played: [{ playerId: entry.playerId, minutes }], intensity
    }), entry.playerId);
    const current = estimate(elapsed);
    const finish = estimate(full);
    const returnAdvice=returnToPlayAdvice(original,{intensity});
    const riskProfile = individualInjuryRisk(finish, full);
    const risk = riskProfile.total;
    const riskIfOff = injuryChanceFor(current, elapsed);
    if (risk <= 0 && finish.load <= TIRED_THRESHOLD && num(original.returnWeeks) <= 0) continue;
    result.push({
      playerId: entry.playerId, name: entry.name || original.name || entry.playerId,
      minutes: elapsed, loadNow: current.load, loadAtFullTime: finish.load,
      riskIfOff, riskIfStays: risk, recentlyInjured: num(original.returnWeeks) > 0,
      riskReasons:riskProfile.reasons, simulatedInjuryCount:riskProfile.simulatedInjuryCount,
      ...(returnAdvice.stage!=="normal"?{returnAdvice:{...returnAdvice,remainingMinutes:Math.max(0,returnAdvice.recommendedMinutes-elapsed)}}:{}),
      recommendation: returnAdvice.stage!=="normal"&&elapsed>=returnAdvice.recommendedMinutes?"Anbefalt returtid nådd – vurder innbytte"
        : risk > riskIfOff && risk > 0 ? "Vurder å bytte nå" : "Følg belastningen"
    });
  }
  return result.sort((a,b) => b.riskIfStays - a.riskIfStays || b.loadAtFullTime - a.loadAtFullTime || a.playerId.localeCompare(b.playerId));
}

// Reserve a fraction of the existing match injury risk for a revealed pause.
export function liveInjuryCandidate(condition, {playerId, minutes, intensity=1, rng=Math.random, reserved=0, fraction=0.5} = {}) {
  if (!playerId || !Number.isFinite(minutes) || minutes <= 0 || isInjured(condition)) return null;
  const projected = conditionFor(applyMatchLoad([condition || createCondition(playerId)], {
    played:[{playerId,minutes}], intensity
  }),playerId);
  const prior=clamp(num(reserved),0,0.025);
  const target=Math.max(prior,injuryChanceFor(projected,minutes)*clamp(num(fraction,0.5),0,0.5));
  const chance=(target-prior)/(1-prior);
  if (chance <= 0) return null;
  const draw = rng();
  const relapse = num(projected.returnWeeks)>0;
  const severe = !relapse && projected.load>=98 && projected.consecutiveFullMatches>=8 && draw<chance*0.15;
  return {playerId, chance:target, injury:draw<chance ? {
    weeksOut:relapse ? (projected.load>=80?4:2) : severe?6:projected.load>=90?3:projected.load>=80?2:1,
    kind:relapse?"relapse":severe?"severe-overload":"overload",
    reason:relapse?"Tilbakefall under kamp etter skade":"Belastningsskade under kamp"
  }:null};
}

export function rollInjuries(conditions, { played, rng = Math.random, liveExposure = [] } = {}) {
  const map = toMap(conditions);
  const playedMinutes = new Map(asArray(played).filter((entry) => entry?.playerId)
    .map((entry) => [entry.playerId, num(entry.minutes)]));

  const exposure = new Map(asArray(liveExposure).filter(entry=>entry?.playerId && Number.isFinite(entry.chance))
    .map(entry=>[entry.playerId,clamp(entry.chance,0,0.025)]));
  map.forEach((condition) => {
    const minutes = playedMinutes.get(condition.playerId) || 0;
    const reserved = exposure.get(condition.playerId) || 0;
    // Conditional remaining probability: p + (1-p)*q = original risk.
    const chance = Math.max(0,(injuryChanceFor(condition, minutes)-reserved)/(1-reserved));
    if (chance <= 0) return;
    const draw = rng();
    if (draw >= chance) return;

    const load = num(condition.load);
    const runs = num(condition.consecutiveFullMatches);
    const relapse = num(condition.returnWeeks) > 0;
    // Same draw, no additional RNG. Severe outcomes require prolonged overload.
    const severe = !relapse && load >= 98 && runs >= 8 && draw < chance * 0.15;
    const weeksOut = relapse ? (load >= 80 ? 4 : 2)
      : severe ? 6 : load >= 90 ? 3 : load >= 80 ? 2 : 1;
    const kind = relapse ? "relapse" : severe ? "severe-overload" : "overload";
    condition.injury = {
      weeksOut,
      kind,
      reason: relapse ? "Tilbakefall etter høy belastning kort tid etter skade"
        : runs > 0 ? `${runs} fulle kamper på rad uten avlastning`
          : "Opparbeidet belastning uten tilstrekkelig avlastning"
    };
    condition.returnWeeks = 0;
    recordInjury(condition,"post-match");
  });

  return [...map.values()];
}

// Training does not add a second load charge: weekly recovery already accounts
// for the chosen program. Only observed carried load and actual training intensity
// determine this additional, deliberately bounded gameplay injury opportunity.
export function trainingInjuryChanceFor(condition, intensity = 1) {
  if (isInjured(condition)) return 0;
  const effort = clamp((num(intensity, 1) - 1.15) / 0.45, 0, 1);
  const threshold = num(condition?.returnWeeks) > 0 ? 55 : 70;
  const over = clamp((num(condition?.load) - threshold) / (100 - threshold), 0, 1);
  return Math.min(0.012,0.012 * effort * over * over * injuryHistoryRiskFactor(condition));
}

export function applyTrainingInjuries(conditions, { week, playerIds = [], restedIds = [], intensity = 1, rng = Math.random } = {}) {
  const map = toMap(conditions);
  if (!Number.isInteger(week) || week < 1) return [...map.values()];
  const eligible = new Set(asArray(playerIds));
  const rested = new Set(asArray(restedIds));
  map.forEach((condition) => {
    if (!eligible.has(condition.playerId) || condition.lastTrainingInjuryWeek === week) return;
    condition.lastTrainingInjuryWeek = week;
    if (isInjured(condition)) return;
    const warned=num(condition.load)>=70||num(condition.returnWeeks)>0;
    if (rested.has(condition.playerId)) {
      if(warned)changeWorkloadTrust(condition,4);
      return;
    }
    if(warned&&num(intensity,1)>1.32)changeWorkloadTrust(condition,-5);
    else if(warned&&num(intensity,1)<=0.9)changeWorkloadTrust(condition,3);
    const chance = trainingInjuryChanceFor(condition, intensity);
    if (chance <= 0 || rng() >= chance) return;
    const relapse = num(condition.returnWeeks) > 0;
    condition.injury = {
      weeksOut: relapse ? 3 : num(condition.load) >= 90 ? 3 : 2,
      kind: relapse ? "relapse" : "training-overload",
      reason: relapse ? "Tilbakefall under hard trening" : "Overbelastning under hard treningsuke"
    };
    condition.returnWeeks = 0;
    recordInjury(condition,"training",{week});
  });
  return [...map.values()];
}

// Hele etterkamp-steget i ett: belastning, form og skaderisiko, i den
// rekkefølgen. Skaderisikoen leser belastningen kampen nettopp la på.
export function applyMatchToConditions(conditions, { played, goals, outcome, intensity, rng, liveExposure=[], injuryWithdrawals=[], postMatchContactInjuries=[], activePlayerIds=[] } = {}) {
  let next = applyMatchLoad(conditions, { played, intensity });
  next = applyMatchForm(next, { played, goals, outcome });
  next = applyMatchWorkloadReactions(conditions,next,{played,activePlayerIds,intensity});
  const map=toMap(next);
  for (const event of asArray(injuryWithdrawals)) {
    const condition=map.get(event?.playerId);
    const appearance=asArray(played).find(entry=>entry?.playerId===event?.playerId && num(entry.minutes)>0);
    if (!condition || !appearance || isInjured(condition) || !Number.isInteger(event?.injury?.weeksOut) || event.injury.weeksOut<1 || event.injury.weeksOut>6) continue;
    condition.injury={...event.injury};
    condition.returnWeeks=0;
    recordInjury(condition,"live-match",{minute:event.minute});
  }
  for(const event of asArray(postMatchContactInjuries)){
    const c=map.get(event?.playerId);
    if(!c||isInjured(c)||!asArray(played).some(p=>p?.playerId===event.playerId&&num(p.minutes)>0)||
      !["contact","tackle"].includes(event?.injury?.kind)||!Number.isInteger(event.injury.weeksOut)||event.injury.weeksOut<1||event.injury.weeksOut>4)continue;
    c.injury={...event.injury};c.returnWeeks=0;
    recordInjury(c,"post-match-contact");
  }
  return rollInjuries([...map.values()], { played, rng, liveExposure });
}

// Medical accounting of a stopped match is separate from competition points.
// Apply actual minutes and confirmed injuries; no invented win/loss morale or
// additional post-match injury draw. Caller must persist an idempotency key.
export function applyAbandonedMatchToConditions(conditions,record,{intensity=1}={}){
  const played=record?.playerStats?.appearances;
  const minute=record?.playedMinutes;
  if(record?.status!=="abandoned"||record.abandonment?.reason!=="below_minimum_players"||
    !Number.isInteger(minute)||minute<=0||minute>=90||!Array.isArray(played)||played.length===0||
    new Set(played.map(p=>p?.playerId)).size!==played.length||
    played.some(p=>!p?.playerId||!Number.isInteger(p.minutes)||p.minutes<=0||p.minutes>minute)||
    !Array.isArray(record.injuryWithdrawals))return conditions;
  // Older or partially initialized condition rows may lack counters.
  // Repair only this accounting input; never add time to a missing/NaN counter.
  const normalized=asArray(conditions).filter(c=>c?.playerId).map(c=>({
    ...createCondition(c.playerId,c.name),...c,
    load:clamp(num(c.load),0,100),
    matchesPlayed:Math.max(0,Math.trunc(num(c.matchesPlayed))),
    minutesPlayed:Math.max(0,num(c.minutesPlayed)),
    consecutiveFullMatches:Math.max(0,Math.trunc(num(c.consecutiveFullMatches)))
  }));
  const map=toMap(applyMatchLoad(normalized,{played,intensity}));
  for(const event of record.injuryWithdrawals){
    const c=map.get(event?.playerId);
    const appearance=played.find(p=>p.playerId===event?.playerId);
    if(!c||!appearance||isInjured(c)||!Number.isInteger(event?.minute)||event.minute<=0||event.minute>minute||
      !Number.isInteger(event.injury?.weeksOut)||event.injury.weeksOut<1||event.injury.weeksOut>6)continue;
    c.injury={...event.injury};
    c.returnWeeks=0;
    recordInjury(c,"live-match",{minute:event.minute});
  }
  return [...map.values()];
}

// ---------------------------------------------------------------------------
// Uka etter: hvile
// ---------------------------------------------------------------------------

// En uke uten kamp tar belastning bort — hvor mye avhenger av treningsuka du
// valgte. Restitusjon henter mer, en pressuke mindre. Skader teller ned her, og
// bare her: tid går i uker, ikke i kamper.
export function applyWeeklyRecovery(conditions, { trainingIntensity = 1 } = {}) {
  const map = toMap(conditions);
  const factor = clamp(2 - clamp(num(trainingIntensity, 1), 0.5, 1.6), 0.4, 1.5);

  map.forEach((condition) => {
    condition.load = round1(clamp(condition.load - BASE_WEEKLY_RECOVERY * factor, 0, 100));
    if (isInjured(condition)) {
      const weeksOut = num(condition.injury.weeksOut) - 1;
      condition.injury = weeksOut > 0 ? { ...condition.injury, weeksOut } : null;
      // Tilbake fra skade betyr ikke tilbake i toppform.
      if (!condition.injury) {
        condition.form = round2(clamp(condition.form - 0.4, -3, 3));
        condition.returnWeeks = RETURN_WINDOW_WEEKS;
      }
    } else if (num(condition.returnWeeks) > 0) {
      condition.returnWeeks = Math.max(0, num(condition.returnWeeks) - 1);
    }
  });

  return [...map.values()];
}

// Individuell trening (football-individual-training.js) treffer ÉN spiller om
// gangen, ved siden av lagsøkta. Motoren der regner ut hva uka ga; her anvendes
// det på tilstanden, fordi det er denne modulen som eier belastning, form og
// skade. Effektene kommer inn som rene oppslag playerId → tall.
//
// Merk rekkefølgen i app.js: dette kjøres ETTER `applyWeeklyRecovery`, slik at
// egen restitusjon legger seg oppå lagets hvile i stedet for å bli spist av den.
export function applyIndividualTrainingEffects(conditions, { loadDeltas = {}, formDeltas = {}, rehabWeeks = {} } = {}) {
  const map = toMap(conditions);

  map.forEach((condition) => {
    const id = condition.playerId;

    const loadDelta = num(loadDeltas?.[id]);
    if (loadDelta !== 0) {
      condition.load = round1(clamp(condition.load + loadDelta, 0, 100));
    }

    const formDelta = num(formDeltas?.[id]);
    if (formDelta !== 0) {
      condition.form = round2(clamp(condition.form + formDelta, -3, 3));
    }

    const weeks = Math.trunc(num(rehabWeeks?.[id]));
    if (weeks > 0 && isInjured(condition)) {
      const weeksOut = num(condition.injury.weeksOut) - weeks;
      condition.injury = weeksOut > 0 ? { ...condition.injury, weeksOut } : null;
      // Samme regel som ellers: tilbake fra skade er ikke tilbake i toppform.
      if (!condition.injury) {
        condition.form = round2(clamp(condition.form - 0.4, -3, 3));
        condition.returnWeeks = RETURN_WINDOW_WEEKS;
      }
    }
  });

  return [...map.values()];
}

// Sommerferie: mellom to sesonger hviler laget ordentlig. Belastningen nulles,
// skader gror ferdig, og formen faller tilbake mot normalen — en ny sesong
// starter ikke der forrige sluttet.
//
// Uten dette startet sesong 2 med den samme utkjørte troppen som avsluttet
// sesong 1, som om sommeren ikke fantes.
export function applySummerBreak(conditions) {
  return asArray(conditions).map((entry) => ({
    ...entry,
    load: 0,
    consecutiveFullMatches: 0,
    // Formen er midlertidig og skal ikke bæres over et helt opphold — men den
    // nulles heller ikke helt: en spiller i storform kommer tilbake med noe.
    form: round2(num(entry?.form) * 0.35),
    matchesPlayed: 0,
    minutesPlayed: 0,
    injury: null,
    returnWeeks: 0,
    lastTrainingInjuryWeek: null,
    lastReturnExposure: null
  }));
}

// ---------------------------------------------------------------------------
// Oppslag for resten av spillet
// ---------------------------------------------------------------------------

export function conditionFor(conditions, playerId) {
  return asArray(conditions).find((entry) => entry?.playerId === playerId) || createCondition(playerId);
}

export function injuredPlayerIds(conditions) {
  return new Set(asArray(conditions).filter((entry) => isInjured(entry)).map((entry) => entry.playerId));
}

// Hvem bør hviles? Rådgiving, ikke automatikk — manageren velger fortsatt selv.
// Sorteres på hvem som har mest å tjene på hvile.
export function playersNeedingRest(conditions, { threshold = TIRED_THRESHOLD } = {}) {
  return asArray(conditions)
    .filter((entry) => !isInjured(entry) && (num(entry.load) > threshold || num(entry.returnWeeks) > 0))
    .sort((a, b) => num(b.load) - num(a.load))
    .map((entry) => ({
      playerId: entry.playerId,
      name: entry.name,
      freshness: freshnessFor(entry),
      consecutiveFullMatches: num(entry.consecutiveFullMatches),
      advice: describeCondition(entry)
    }));
}

// Kort sammendrag til troppsflata.
export function summarizeSquadCondition(conditions) {
  const list = asArray(conditions);
  const injured = list.filter((entry) => isInjured(entry));
  const tired = list.filter((entry) => !isInjured(entry) && num(entry.load) > TIRED_THRESHOLD);
  const freshest = [...list].filter((entry) => !isInjured(entry)).sort((a, b) => num(a.load) - num(b.load))[0] || null;
  return {
    tracked: list.length,
    injuredCount: injured.length,
    tiredCount: tired.length,
    injured: injured.map((entry) => ({ playerId: entry.playerId, name: entry.name, weeksOut: num(entry.injury.weeksOut) })),
    freshest: freshest ? { playerId: freshest.playerId, name: freshest.name, freshness: freshnessFor(freshest) } : null
  };
}
