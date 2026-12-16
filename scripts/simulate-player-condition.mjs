import { returnToPlayAdvice } from "../src/football-player-condition.js";
// Spillerform og slitasje v1 — simulering
//
// Kjører den rene motoren (`src/football-player-condition.js`) med injisert rng,
// og sjekker at bruk faktisk får konsekvenser: at det koster å spille en mann
// 90 minutter hver uke, at hvile hjelper, og at skader kommer av belastning som
// har fått stå — ikke ut av intet.
//
// Det viktigste den vokter: **dette sier ingenting om hvor god spilleren er.**
// Motoren leser aldri `overall`, og forklaringene peker på bruken.

import {
  applyMatchForm,
  applyMatchLoad,
  applyMatchToConditions,
  applyWeeklyRecovery,
  conditionFor,
  createCondition,
  describeCondition,
  fatigueFactorFor,
  formLabelFor,
  freshnessFor,
  injuredPlayerIds,
  injuryChanceFor,
  injuryHistorySummary,
  injuryHistoryRiskFactor,
  workloadReaction,
  trainingInjuryChanceFor,
  applyTrainingInjuries,
  liveLoadAdvice,
  liveInjuryCandidate,
  applyIndividualTrainingEffects,
  applySummerBreak,
  isInjured,
  playersNeedingRest,
  rollInjuries,
  summarizeSquadCondition
} from "../src/football-player-condition.js";
import { readFileSync } from "node:fs";

let failed = 0;
let passed = 0;
function check(label, ok, detail = "") {
  if (ok) {
    passed += 1;
    console.log(`  ok   ${label}`);
  } else {
    failed += 1;
    console.log(`  FEIL ${label}${detail ? ` (${detail})` : ""}`);
  }
}

function makeRng(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

const fullMatch = (ids, minutes = 90) => ids.map((id) => ({ playerId: id, name: id, minutes }));

console.log("Spillerform og slitasje: troppen mellom kampene\n");

// ---- 1) Belastning følger minutter ----------------------------------------
console.log("1. Belastning");
{
  let c = applyMatchLoad([], { played: [
    { playerId: "hel", name: "Hel kamp", minutes: 90 },
    { playerId: "halv", name: "Halv kamp", minutes: 45 },
    { playerId: "sluttminutt", name: "Sluttminutter", minutes: 8 }
  ] });

  const hel = conditionFor(c, "hel");
  const halv = conditionFor(c, "halv");
  const kort = conditionFor(c, "sluttminutt");

  check("en full kamp gir mest belastning", hel.load > halv.load && halv.load > kort.load, `${hel.load} / ${halv.load} / ${kort.load}`);
  check("halv kamp gir omtrent halv belastning", Math.abs(halv.load - hel.load / 2) < 0.5, `${halv.load} mot ${hel.load / 2}`);
  check("kamper telles", hel.matchesPlayed === 1 && hel.minutesPlayed === 90);
  check("full kamp teller i rekka", hel.consecutiveFullMatches === 1);
  check("kort innhopp bryter ikke inn i rekka", kort.consecutiveFullMatches === 0);

  // Intensiteten i kampplanen betyr noe.
  const rolig = applyMatchLoad([], { played: fullMatch(["a"]), intensity: 0.7 });
  const hardt = applyMatchLoad([], { played: fullMatch(["a"]), intensity: 1.5 });
  check("høy intensitet koster mer enn lav", conditionFor(hardt, "a").load > conditionFor(rolig, "a").load,
    `${conditionFor(hardt, "a").load} mot ${conditionFor(rolig, "a").load}`);

  check("belastningen tar aldri av (maks 100)", (() => {
    let x = [];
    for (let i = 0; i < 20; i += 1) x = applyMatchLoad(x, { played: fullMatch(["a"]), intensity: 1.6 });
    return conditionFor(x, "a").load === 100;
  })());
}

// ---- 2) Friskhet og hva den gjør på banen ---------------------------------
console.log("\n2. Friskhet");
{
  const frisk = createCondition("a", "A");
  check("uthvilt spiller har full friskhet", freshnessFor(frisk) === 100);
  check("uthvilt spiller straffes ikke", fatigueFactorFor(frisk) === 1);

  const litt = { ...frisk, load: 40 };
  check("moderat belastning koster ingenting ennå", fatigueFactorFor(litt) === 1, "under terskelen skal ikke straffes");

  const sliten = { ...frisk, load: 80 };
  const kjort = { ...frisk, load: 100 };
  check("høy belastning senker bidraget", fatigueFactorFor(sliten) < 1, `faktor=${fatigueFactorFor(sliten)}`);
  check("mer belastning senker mer", fatigueFactorFor(kjort) < fatigueFactorFor(sliten));
  check("selv en utkjørt spiller er fortsatt en spiller (aldri under 0.78)", fatigueFactorFor(kjort) >= 0.78,
    `faktor=${fatigueFactorFor(kjort)}`);
}

// ---- 3) Hvile hjelper ------------------------------------------------------
console.log("\n3. Hvile");
{
  let c = applyMatchLoad([], { played: fullMatch(["a"]) });
  const etterKamp = conditionFor(c, "a").load;
  c = applyWeeklyRecovery(c, { trainingIntensity: 1 });
  const etterUke = conditionFor(c, "a").load;
  check("en uke tar belastning bort", etterUke < etterKamp, `${etterUke} mot ${etterKamp}`);

  const restitusjon = applyWeeklyRecovery(applyMatchLoad([], { played: fullMatch(["a"]) }), { trainingIntensity: 0.5 });
  const pressuke = applyWeeklyRecovery(applyMatchLoad([], { played: fullMatch(["a"]) }), { trainingIntensity: 1.6 });
  check("restitusjonsuke henter mer enn en pressuke",
    conditionFor(restitusjon, "a").load < conditionFor(pressuke, "a").load,
    `${conditionFor(restitusjon, "a").load} mot ${conditionFor(pressuke, "a").load}`);
  check("belastningen går aldri under null", conditionFor(applyWeeklyRecovery([createCondition("a")], {}), "a").load === 0);
}

// ---- 4) Rotasjon mot å kjøre samme mann -----------------------------------
console.log("\n4. Rotasjon lønner seg");
{
  // To spillere. Den ene spiller alt, den andre roteres inn annenhver kamp.
  let kjort = [];
  let rotert = [];
  for (let uke = 0; uke < 6; uke += 1) {
    kjort = applyWeeklyRecovery(applyMatchLoad(kjort, { played: fullMatch(["sliter"]) }), { trainingIntensity: 1 });
    if (uke % 2 === 0) rotert = applyMatchLoad(rotert, { played: fullMatch(["rotert"]) });
    rotert = applyWeeklyRecovery(rotert, { trainingIntensity: 1 });
  }
  const a = conditionFor(kjort, "sliter");
  const b = conditionFor(rotert, "rotert");
  check("den som spiller alt bygger belastning", a.load > 0, `load=${a.load}`);
  check("den roterte er friskere", freshnessFor(b) > freshnessFor(a), `${freshnessFor(b)} mot ${freshnessFor(a)}`);
  check("rekka med fulle kamper synes", a.consecutiveFullMatches === 6, `rekke=${a.consecutiveFullMatches}`);

  let bruttRekke = applyMatchLoad([], { played: fullMatch(["starter"]) });
  bruttRekke = applyMatchLoad(bruttRekke, { played: fullMatch(["erstatter"]) });
  check(
    "å stå over én kamp bryter rekka med fulle kamper",
    conditionFor(bruttRekke, "starter").consecutiveFullMatches === 0,
    `rekke=${conditionFor(bruttRekke, "starter").consecutiveFullMatches}`
  );

  check("forklaringen peker på bruken, ikke på spilleren",
    /kamper på rad|friskhet|Frisk|kjenne/i.test(describeCondition(a)), describeCondition(a));
}

// ---- 5) Form følger kampene han spilte ------------------------------------
console.log("\n5. Form");
{
  const played = fullMatch(["scorer", "menig"]);
  let c = applyMatchForm([], { played, goals: [{ scorerId: "scorer", assistId: "menig" }], outcome: "win" });
  check("en scorer i en seier stiger i form", conditionFor(c, "scorer").form > 0);
  check("den som la den fram stiger også", conditionFor(c, "menig").form > 0);
  check("scoreren stiger mest", conditionFor(c, "scorer").form > conditionFor(c, "menig").form);

  let tap = applyMatchForm([], { played, goals: [], outcome: "loss" });
  check("et tap uten bidrag senker formen", conditionFor(tap, "menig").form < 0);

  // Form er midlertidig: den trekkes mot null.
  let høy = applyMatchForm([], { played: fullMatch(["a"]), goals: [{ scorerId: "a" }, { scorerId: "a" }], outcome: "win" });
  const topp = conditionFor(høy, "a").form;
  for (let i = 0; i < 5; i += 1) høy = applyMatchForm(høy, { played: fullMatch(["a"]), goals: [], outcome: "draw" });
  check("formen faller tilbake mot normalen uten nye bidrag", conditionFor(høy, "a").form < topp, `${conditionFor(høy, "a").form} mot ${topp}`);
  check("formen holder seg innenfor −3..+3", conditionFor(høy, "a").form >= -3 && conditionFor(høy, "a").form <= 3);

  check("en innbytter med få minutter beveger formen mindre", (() => {
    const lang = applyMatchForm([], { played: [{ playerId: "x", minutes: 90 }], goals: [], outcome: "loss" });
    const kort = applyMatchForm([], { played: [{ playerId: "x", minutes: 10 }], goals: [], outcome: "loss" });
    return conditionFor(kort, "x").form > conditionFor(lang, "x").form;
  })());

  check("formetiketten er lesbar", formLabelFor({ form: 2.4 }) === "i storform" && formLabelFor({ form: -2.2 }) === "i formkrise");
}

// ---- 6) Skader kommer av belastning, ikke av intet -------------------------
console.log("\n6. Skader");
{
  const frisk = [{ ...createCondition("a", "A"), load: 10, consecutiveFullMatches: 1 }];
  check("en uthvilt spiller blir ikke skadet", !isInjured(conditionFor(rollInjuries(frisk, { played: fullMatch(["a"]), rng: () => 0 }), "a")));

  const utkjørt = [{ ...createCondition("b", "B"), load: 95, consecutiveFullMatches: 6 }];
  check("en utkjørt spiller KAN bli skadet", isInjured(conditionFor(rollInjuries(utkjørt, { played: fullMatch(["b"]), rng: () => 0 }), "b")));
  check("men det er ikke sikkert", !isInjured(conditionFor(rollInjuries(utkjørt, { played: fullMatch(["b"]), rng: () => 0.99 }), "b")));

  check("ingen blir skadet på benken", !isInjured(conditionFor(rollInjuries(utkjørt, { played: [], rng: () => 0 }), "b")));

  const skadet = rollInjuries(utkjørt, { played: fullMatch(["b"]), rng: () => 0 });
  const injury = conditionFor(skadet, "b").injury;
  check("skaden har en varighet", injury.weeksOut > 0);
  check("skaden forklares med bruken", /kamper på rad/.test(injury.reason), injury.reason);
  check("verre belastning gir lengre fravær", injury.weeksOut === 3, `uker=${injury.weeksOut}`);

  // Skaden teller ned i uker, ikke i kamper.
  let c = skadet;
  const uker = injury.weeksOut;
  for (let i = 0; i < uker; i += 1) {
    check(`skadet i uke ${i + 1}`, isInjured(conditionFor(c, "b")));
    c = applyWeeklyRecovery(c, { trainingIntensity: 1 });
  }
  check("tilbake etter fraværet", !isInjured(conditionFor(c, "b")));
  check("tilbake fra skade er ikke tilbake i toppform", conditionFor(c, "b").form < 0, `form=${conditionFor(c, "b").form}`);

  check("skadeliste kan slås opp", injuredPlayerIds(skadet).has("b") && !injuredPlayerIds(skadet).has("a"));
}

// ---- 7) Hele etterkamp-steget ---------------------------------------------
console.log("\n7. Etter kampen");
{
  const played = fullMatch(["a", "b", "c"]);
  const after = applyMatchToConditions([], {
    played,
    goals: [{ scorerId: "a", assistId: "b" }],
    outcome: "win",
    intensity: 1.2,
    rng: makeRng(5)
  });
  check("alle som spilte er registrert", after.length === 3);
  check("belastning er lagt på", after.every((entry) => entry.load > 0));
  check("form er oppdatert", conditionFor(after, "a").form > 0);
  check("ingen blir skadet av én kamp fra frisk", after.every((entry) => !isInjured(entry)));

  // Motoren muterer ikke inndata.
  const before = [createCondition("a", "A")];
  applyMatchToConditions(before, { played: fullMatch(["a"]), rng: makeRng(1) });
  check("inndata muteres ikke", before[0].load === 0);
}

// ---- 8) Råd og sammendrag --------------------------------------------------
console.log("\n8. Råd til manageren");
{
  const squad = [
    { ...createCondition("sliten", "Sliten"), load: 80, consecutiveFullMatches: 5 },
    { ...createCondition("frisk", "Frisk"), load: 5 },
    { ...createCondition("skadet", "Skadet"), load: 70, injury: { weeksOut: 2, reason: "belastning" } }
  ];

  const rest = playersNeedingRest(squad);
  check("den slitne foreslås hvilt", rest.length === 1 && rest[0].playerId === "sliten", JSON.stringify(rest.map((r) => r.playerId)));
  check("den skadde foreslås ikke hvilt (han er allerede ute)", !rest.some((entry) => entry.playerId === "skadet"));
  check("rådet forklarer seg", rest[0].advice.length > 0);

  const summary = summarizeSquadCondition(squad);
  check("sammendraget teller skadde", summary.injuredCount === 1);
  check("sammendraget teller slitne", summary.tiredCount === 1);
  check("sammendraget finner den friskeste", summary.freshest.playerId === "frisk");
  check("sammendraget lister skadde med fravær", summary.injured[0].weeksOut === 2);

  const tom = summarizeSquadCondition([]);
  check("tom tropp krasjer ikke", tom.tracked === 0 && tom.freshest === null);
}

// ---- 9) Motoren er ren, og den dømmer ikke spilleren ----------------------
console.log("\n9. Renhet");
{
  const source = readFileSync(new URL("../src/football-player-condition.js", import.meta.url), "utf8");
  const code = source.replace(/\/\/.*$/gm, "");
  check("leser aldri overall", !/\boverall\b/.test(code));
  check("ingen DOM", !/document\.|window\./.test(code));
  check("ingen lagring", !/localStorage/.test(code));
  check("ingen skjult tilfeldighet", !/Math\.random\(\)/.test(code.replace(/rng = Math\.random/g, "")));
  check("ingen Date.now", !/Date\.now/.test(code));
  check("ukjent spiller gir en nullstilt tilstand i stedet for å krasje", conditionFor([], "finnes_ikke").load === 0);
}

// ---- 10) Balansen ----------------------------------------------------------
// Første utgave ga FIRE skader etter to kamper. Det straffer deg for å spille
// spillet, ikke for å bruke en mann for hardt — og gjør troppen uspillbar.
// Disse sjekkene låser balansen, ikke bare mekanikken.
console.log("\n10. Balansen");
{
  // En hel sesong (14 runder) der ellevern spiller hver kamp med normal trening.
  const xi = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k"];
  const rng = makeRng(99);
  let squad = [];
  for (let runde = 0; runde < 14; runde += 1) {
    squad = applyMatchToConditions(squad, { played: fullMatch(xi), outcome: "draw", intensity: 1, rng });
    squad = applyWeeklyRecovery(squad, { trainingIntensity: 1 });
  }
  const skadde = squad.filter((entry) => isInjured(entry)).length;
  const maksLoad = Math.max(...squad.map((entry) => entry.load));
  check("en full sesong med samme ellever gir ingen skadeepidemi", skadde <= 1, `skadde=${skadde}`);
  check("belastningen kryper oppover, men tar ikke av", maksLoad > 0 && maksLoad < 85, `maks load=${maksLoad}`);
  check("laget er fortsatt spillbart etter en sesong", squad.every((entry) => fatigueFactorFor(entry) >= 0.85));

  // Samme sesong, men med pressuker oppå full spilletid: DA skal det svi.
  const rng2 = makeRng(99);
  let presset = [];
  for (let runde = 0; runde < 14; runde += 1) {
    presset = applyMatchToConditions(presset, { played: fullMatch(xi), outcome: "draw", intensity: 1.5, rng: rng2 });
    presset = applyWeeklyRecovery(presset, { trainingIntensity: 1.6 });
  }
  const pressLoad = Math.max(...presset.map((entry) => entry.load));
  check("pressuker oppå full spilletid brenner laget ut", pressLoad > maksLoad + 20, `${pressLoad} mot ${maksLoad}`);
  check("den utbrente troppen leverer målbart mindre", presset.some((entry) => fatigueFactorFor(entry) < 0.95));

  // Rotasjon skal faktisk løse problemet.
  const rng3 = makeRng(99);
  let rotert = [];
  const bred = [...xi, "l", "m", "n", "o"];
  // Ekte rotasjon: vinduet på elleve går RUNDT hele troppen. Første forsøk
  // brukte en vanlig slice, og da spilte de åtte i midten hver eneste kamp —
  // testen målte ikke rotasjon i det hele tatt.
  for (let runde = 0; runde < 14; runde += 1) {
    const elleve = Array.from({ length: 11 }, (_, i) => bred[(runde * 4 + i) % bred.length]);
    rotert = applyMatchToConditions(rotert, { played: fullMatch(elleve), outcome: "draw", intensity: 1, rng: rng3 });
    rotert = applyWeeklyRecovery(rotert, { trainingIntensity: 1 });
  }
  check("rotasjon holder alle friske", rotert.every((entry) => fatigueFactorFor(entry) === 1 && !isInjured(entry)));

  // Og en enkelt spiller kjørt i senk skal fortsatt bare RISIKERE skade.
  const utkjørt = [{ ...createCondition("z", "Z"), load: 100, consecutiveFullMatches: 10 }];
  let treff = 0;
  const rng4 = makeRng(4242);
  for (let i = 0; i < 200; i += 1) {
    if (isInjured(conditionFor(rollInjuries(utkjørt, { played: fullMatch(["z"]), rng: rng4 }), "z"))) treff += 1;
  }
  check("selv en utkjørt spiller skades sjelden i én enkelt kamp (under 4 %)", treff / 200 < 0.04, `andel=${(treff / 200).toFixed(3)}`);
  check("men risikoen er reell (over 0,5 %)", treff / 200 > 0.005, `andel=${(treff / 200).toFixed(3)}`);

  // Skaderaten over en HEL sesong er det tallet som avgjør om spillet er til å
  // leve med. Den ble målt, ikke gjettet: med en lineær kurve og 10 % tak ble
  // det ~10 skader per sesong for en manager som kjørte press hver uke — hele
  // elleveren ute, flere ganger.
  const sesongSkader = (intensity, trainingIntensity, seeds = 200) => {
    let total = 0;
    for (let seed = 1; seed <= seeds; seed += 1) {
      const r = makeRng(seed * 7919);
      let squad = [];
      let skader = 0;
      for (let runde = 0; runde < 14; runde += 1) {
        const før = squad.filter((entry) => isInjured(entry)).length;
        squad = applyMatchToConditions(squad, { played: fullMatch(xi), outcome: "draw", intensity, rng: r });
        skader += squad.filter((entry) => isInjured(entry)).length - før;
        squad = applyWeeklyRecovery(squad, { trainingIntensity });
      }
      total += skader;
    }
    return total / seeds;
  };

  const normalRate = sesongSkader(1, 1);
  const verstRate = sesongSkader(1.3, 1.45);
  check("normal drift gir under én skade per sesong", normalRate < 1, `${normalRate.toFixed(2)} skader/sesong`);
  check("normal drift gir ikke null heller — risikoen finnes", normalRate > 0.02, `${normalRate.toFixed(2)}`);
  check("verste tenkelige drift gir under fem skader per sesong", verstRate < 5, `${verstRate.toFixed(2)} skader/sesong`);
  check("men den er merkbart verre enn normal drift", verstRate > normalRate * 3, `${verstRate.toFixed(2)} mot ${normalRate.toFixed(2)}`);
}

// ---- 11) Skalaene i data og kode må stemme --------------------------------
// Den verste feilen i denne motoren var ikke i motoren: kampplanenes
// `intensity` i data/football_tactics.json går fra 30 til 100, mens app.js
// klampet tallet rett inn i [0.6, 1.6]. ENHVER kampplan ble dermed maksimal
// intensitet, og skadene eksploderte. Tallene så riktige ut på begge sider.
console.log("\n11. Skalaene stemmer");
{
  const app = readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
  const tactics = JSON.parse(readFileSync(new URL("../data/football_tactics.json", import.meta.url), "utf8"));
  const intensities = (tactics.tactics || tactics.items || [])
    .map((tactic) => Number(tactic.intensity))
    .filter((value) => Number.isFinite(value));

  check("kampplanene har en intensitet", intensities.length > 0);
  check(
    "intensiteten i data ligger på 0–100-skalaen",
    Math.max(...intensities) > 10,
    `maks=${Math.max(...intensities)}`
  );

  // Les mappingen ut av app.js og kjør den på ekte data.
  const match = app.match(/1 \+ \(raw - (\d+)\) \/ (\d+) \* ([\d.]+)/);
  check("app.js mapper intensiteten eksplisitt", Boolean(match), "fant ingen mapping");
  if (match) {
    const [, midt, del, spenn] = match;
    const faktor = (raw) => Math.max(0.8, Math.min(1.3, 1 + (raw - Number(midt)) / Number(del) * Number(spenn)));
    const verdier = intensities.map(faktor);
    const unike = new Set(verdier.map((v) => v.toFixed(3)));
    check("ulike kampplaner gir ULIKE belastningsfaktorer", unike.size > 3, `${unike.size} unike av ${verdier.length}`);
    check("ingen kampplan metter faktoren på maks", verdier.filter((v) => v >= 1.3).length < verdier.length / 2,
      `${verdier.filter((v) => v >= 1.3).length} av ${verdier.length} på taket`);
    check("den roligste planen koster mindre enn den hardeste", Math.min(...verdier) < Math.max(...verdier));
  }

  // Slitasje-straffen mot lagstyrken: motoren klamper den til [0, 6], så
  // mappingen må treffe nøyaktig det området. Første forsøk regnet
  // `(1 - snitt) * 90` = opptil 18, og straffen lå da fast på taket fra og med
  // load 70 — en sliten og en utkjørt tropp ble behandlet likt.
  //
  // Regelen som fanger hele klassen: EN KLAMP SOM ALLTID BITER ER EN SKALAFEIL.
  {
    const spenn = 1 - 0.78;
    const penalty = (snitt) => Math.round(Math.min(1, (1 - snitt) / spenn) * 6 * 10) / 10;
    const verdier = [0, 50, 60, 70, 80, 90, 100].map((load) => penalty(fatigueFactorFor({ load })));
    const påTaket = verdier.filter((v) => v >= 6).length;
    check("slitasje-straffen metter ikke klampen", påTaket <= 1, `${påTaket} av ${verdier.length} på taket: ${verdier.join(", ")}`);
    check("straffen skiller sliten fra utkjørt", penalty(fatigueFactorFor({ load: 100 })) > penalty(fatigueFactorFor({ load: 70 })) + 1);
    check("uthvilt tropp gir ingen straff", penalty(fatigueFactorFor({ load: 0 })) === 0);
    check("app.js bruker den normaliserte mappingen", /\(1 - average\) \/ spenn/.test(app));
  }

  // Ukas belastning må komme fra motorene som faktisk eier tallene, ikke
  // gjenutledes i app.js. Etter at treningsuka ble til én plan er rammen
  // (programmets egne fatigueLoad) det dominerende tallet, med fokusets fatigue
  // som modulering — begge leses av football-training-plan.js.
  //
  // Vakten er skrevet mot INTENSJONEN, ikke mot et bestemt kallsted: en tidligere
  // utgave pinnet `getTrainingFocusFatigue(` til app.js og ble rød da logikken
  // flyttet dit den hørte hjemme, uten at noe var galt.
  const planEngine = readFileSync(new URL("../src/football-training-plan.js", import.meta.url), "utf8");
  check("app.js gjenutleder ikke belastningen selv", /calculateWeeklyTrainingIntensity\(\{/.test(app));
  check("planmotoren leser fokusets belastning fra treningsmotoren", /getTrainingFocusFatigue\(/.test(planEngine));
  check("planmotoren leser programmets egen belastning", /fatigueLoad/.test(planEngine));
  check("treningsmotoren eksporterer fokusets belastning", /export function getTrainingFocusFatigue/.test(
    readFileSync(new URL("../src/football-training-week.js", import.meta.url), "utf8")
  ));
}

console.log("\n12. Overbelastning og gradvis retur v2");
{
  const extreme = {...createCondition("x"), load:100, consecutiveFullMatches:10};
  const normal = {...extreme, load:95, consecutiveFullMatches:6};
  const recovered = {...extreme, returnWeeks:2};
  const roll = (c, draw, minutes=90) => conditionFor(rollInjuries([c], {played:fullMatch(["x"],minutes), rng:()=>draw}),"x");
  check("ordinær maksimal risiko beholdes", injuryChanceFor(extreme) === 0.025);
  check("sjeldent alvorlig utfall ved ekstrem langvarig belastning", roll(extreme,0).injury?.weeksOut === 6);
  check("ordinært utfall ved samme belastning", roll(extreme,0.02).injury?.weeksOut === 3);
  check("mindre ekstrem belastning gir ikke seks uker", roll(normal,0).injury?.weeksOut === 3);
  check("tilbakefall øker risikoen", injuryChanceFor(recovered) === 0.05);
  check("gradvis retur gir mindre risiko", injuryChanceFor(recovered,20) < injuryChanceFor(recovered,90));
  check("ingen skade uten spilletid", !isInjured(roll(recovered,0,0)));
  check("tilbakefall gir faktisk fravær", roll(recovered,0.03).injury?.kind === "relapse" && roll(recovered,0.03).injury?.weeksOut === 4);
  check("lav belastning ved retur gir ingen ekstra risiko", injuryChanceFor({...recovered,load:50}) === 0);
  const hurt = {...normal, injury:{weeksOut:1,reason:"belastning"}};
  const cleared = conditionFor(applyWeeklyRecovery([hurt]),"x");
  check("friskmelding starter to ukers returperiode", !isInjured(cleared) && cleared.returnWeeks === 2);
  const rehab = conditionFor(applyIndividualTrainingEffects([hurt],{rehabWeeks:{x:1}}),"x");
  check("opptrening starter samme returperiode", rehab.returnWeeks === 2);
  const one = conditionFor(applyWeeklyRecovery([cleared]),"x");
  const zero = conditionFor(applyWeeklyRecovery([one]),"x");
  check("returperioden avtar per uke", one.returnWeeks === 1 && zero.returnWeeks === 0);
  check("sommerpause nullstiller returperioden", applySummerBreak([recovered])[0].returnWeeks === 0);
  check("manager får råd også ved moderat returbelastning", playersNeedingRest([{...recovered,load:40}]).length === 1);
  check("eldre lagring uten returfelt beholder grunnrisiko", injuryChanceFor({...normal,returnWeeks:undefined}) === injuryChanceFor(normal));
}
console.log("\n13. Treningsskader før kamp");
{
  const tired = {...createCondition("a"), load:100};
  const fresh = {...createCondition("b"), load:30};
  const rested = {...tired, playerId:"c"};
  const outside = {...tired, playerId:"d"};
  const already = {...tired, playerId:"e", injury:{weeksOut:4, reason:"Tidligere skade"}};
  const input = [tired,fresh,rested,outside,already];
  const params = {week:5, playerIds:["a","b","c","e"], restedIds:["c"], intensity:1.6, rng:()=>0};
  const after = applyTrainingInjuries(input,params);
  check("hard trening kan skade en overbelastet spiller", conditionFor(after,"a").injury?.kind === "training-overload");
  check("skadefravær før kampen", injuredPlayerIds(after).has("a"));
  check("uthvilt spiller skades ikke av treningsbelastning", !isInjured(conditionFor(after,"b")));
  check("individuell hvile beskytter mot denne treningsskaden", !isInjured(conditionFor(after,"c")));
  check("spillere utenfor aktiv tropp rammes ikke", !isInjured(conditionFor(after,"d")));
  check("eksisterende skade forlenges ikke automatisk", conditionFor(after,"e").injury.weeksOut === 4);
  check("ingen skade ved normal eller lett treningsuke", trainingInjuryChanceFor(tired,1.15) === 0);
  check("hardere trening gir høyere risiko", trainingInjuryChanceFor(tired,1.6) > trainingInjuryChanceFor(tired,1.3));
  check("treningsrisiko er begrenset", trainingInjuryChanceFor(tired,1.6) <= 0.012);
  check("nylig skadet spiller har lavere belastningsgrense", trainingInjuryChanceFor({...tired,load:65,returnWeeks:2},1.6) > trainingInjuryChanceFor({...tired,load:65},1.6));
  const noHit = applyTrainingInjuries([tired], {...params,rng:()=>0.99});
  const repeated = applyTrainingInjuries(noHit,params);
  check("ingen ny trekking ved gjentatt uke", !isInjured(conditionFor(repeated,"a")));
  check("ny uke kan gi ny treningsskade", isInjured(conditionFor(applyTrainingInjuries(repeated,{...params,week:6}),"a")));
  check("trening legger ikke på belastning dobbelt", conditionFor(after,"a").load === tired.load);
  check("inndata er uendret", !tired.injury && tired.lastTrainingInjuryWeek === undefined);
  check("sommerferie nullstiller ukemarkør", applySummerBreak(after)[0].lastTrainingInjuryWeek === null);
  const app = readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
  check("treningsskader koblet til fullført trening før kampforberedelse", /previous\.phase === "training" && next\.phase === "match_prep"\) \{\s*applyCompletedTrainingInjuries\(previous\.week\)/.test(app));
}
console.log("\n14. Medisinske belastningsvarsler under kamp");
{
  const a = {...createCondition("a","A"), load:65, consecutiveFullMatches:5};
  const b = {...createCondition("b","B"), load:65};
  const c = {...createCondition("c","C"), load:5};
  const d = {...createCondition("d","D"), load:60, returnWeeks:2};
  const lineup = [{playerId:"a",onFrom:0},{playerId:"b",onFrom:55},{playerId:"c",onFrom:0},{playerId:"d",onFrom:0}];
  const conditions = [a,b,c,d];
  const before = JSON.stringify(conditions);
  const advice = liveLoadAdvice(conditions,{lineup,minute:60,intensity:1.2});
  const row = id => advice.find(e=>e.playerId===id);
  check("startspilleren har faktisk 60 minutters belastning", row("a")?.minutes === 60 && row("a").loadNow === 82.6);
  check("innbytteren har bare fem minutters belastning", row("b")?.minutes === 5 && row("b").loadNow < row("a").loadNow);
  check("frisk spiller får ikke unødvendig advarsel", !row("c"));
  check("retur fra skade blir synlig", row("d")?.recentlyInjured === true);
  check("å fortsette gir større risiko enn å gå av", row("a").riskIfStays > row("a").riskIfOff);
  check("ingen belastning registreres av å vise råd", JSON.stringify(conditions) === before);
  check("ingen advarsler før avspark eller ved fulltid", liveLoadAdvice(conditions,{lineup,minute:0}).length === 0 && liveLoadAdvice(conditions,{lineup,minute:90}).length === 0);
  check("spiller som allerede har gått av får ikke nytt råd", !liveLoadAdvice(conditions,{lineup:lineup.slice(1),minute:60}).some(e=>e.playerId==="a"));
  check("kampintensiteten påvirker anslaget", liveLoadAdvice([a],{lineup:[lineup[0]],minute:60,intensity:1.3})[0].loadAtFullTime > liveLoadAdvice([a],{lineup:[lineup[0]],minute:60,intensity:0.8})[0].loadAtFullTime);
  check("eksisterende skade gir ikke ny advarsel", liveLoadAdvice([{...a,injury:{weeksOut:2}}],{lineup:[lineup[0]],minute:60}).length === 0);
}
console.log("\n15. Live injury risk budget and season handoff");
{
  const tired={...createCondition("x","X"),load:100,consecutiveFullMatches:10};
  const candidate=liveInjuryCandidate(tired,{playerId:"x",minutes:70,rng:()=>0});
  check("live injury uses half the existing risk",candidate?.chance===0.0125);
  check("confirmed injury has a duration",candidate?.injury?.weeksOut===3);
  check("ordinary no-hit retains exposure",liveInjuryCandidate(tired,{playerId:"x",minutes:70,rng:()=>0.9})?.injury===null);
  check("rested player has no live injury opportunity",liveInjuryCandidate(createCondition("x"),{playerId:"x",minutes:70,rng:()=>0})===null);
  const hit=applyMatchToConditions([tired],{played:fullMatch(["x"],70),injuryWithdrawals:[{playerId:"x",injury:candidate.injury}],rng:()=>0});
  check("confirmed injury carries into season unchanged",conditionFor(hit,"x").injury?.weeksOut===3);
  check("actual playing minutes recorded once",conditionFor(hit,"x").minutesPlayed===70);
  check("withdrawal makes player unavailable next match",injuredPlayerIds(hit).has("x"));
  const roll=(rng,liveExposure)=>conditionFor(rollInjuries([tired],{played:fullMatch(["x"]),rng:()=>rng,liveExposure}),"x");
  check("post-match risk is reduced conditional on no live hit",!isInjured(roll(0.02,[{playerId:"x",chance:0.0125}])));
  check("remaining post-match risk is not zero",isInjured(roll(0.01,[{playerId:"x",chance:0.0125}])));
  check("old sessions retain original injury chance",isInjured(roll(0.02,[])));
  check("live exposure for another player does not change chance",isInjured(roll(0.02,[{playerId:"other",chance:0.0125}])));
  check("confirmed injury cannot be overwritten by another roll",conditionFor(hit,"x").injury?.reason===candidate.injury.reason);
  const missing=applyMatchToConditions([tired],{played:[],injuryWithdrawals:[{playerId:"x",injury:candidate.injury}],rng:()=>0});
  check("nonparticipant cannot receive confirmed match injury",!isInjured(conditionFor(missing,"x")));
}
console.log("\n16. Individual simulated injury history");
{
  const original={...createCondition("hist"),load:100,consecutiveFullMatches:8};
  const first=conditionFor(rollInjuries([original],{played:fullMatch(["hist"]),rng:()=>0.02}),"hist");
  const h=injuryHistorySummary(first);
  check("post-match injury is recorded once",h.total===1&&h.recent[0].source==="post-match");
  check("original injury duration is preserved",h.recent[0].weeksOut===first.injury.weeksOut);
  check("injury history does not mutate original player",original.injuryHistory.length===0);
  check("already injured player cannot receive duplicate history",injuryHistorySummary(rollInjuries([first],{played:fullMatch(["hist"]),rng:()=>0})[0]).total===1);
  const healed=conditionFor(applyIndividualTrainingEffects([first],{rehabWeeks:{hist:6}}),"hist");
  check("rehab preserves initial injury history",!healed.injury&&injuryHistorySummary(healed).recent[0].weeksOut===h.recent[0].weeksOut);
  const returning={...healed,load:90,returnWeeks:2};
  const relapse=conditionFor(rollInjuries([returning],{played:fullMatch(["hist"]),rng:()=>0}),"hist");
  check("relapse increases both history counters",injuryHistorySummary(relapse).total===2&&injuryHistorySummary(relapse).relapses===1);
  check("summer break preserves history",injuryHistorySummary(applySummerBreak([relapse])[0]).total===2);
  check("weekly recovery preserves history",injuryHistorySummary(applyWeeklyRecovery([relapse])[0]).total===2);
  const training=applyTrainingInjuries([original],{week:4,playerIds:["hist"],intensity:1.6,rng:()=>0})[0];
  check("training injury records source and week",injuryHistorySummary(training).recent[0].source==="training"&&injuryHistorySummary(training).recent[0].week===4);
  check("repeated training week does not duplicate injury",injuryHistorySummary(applyTrainingInjuries([training],{week:4,playerIds:["hist"],intensity:1.6,rng:()=>0})[0]).total===1);
  const live=applyMatchToConditions([original],{played:fullMatch(["hist"],70),injuryWithdrawals:[{playerId:"hist",minute:70,injury:{weeksOut:2,kind:"overload",reason:"Belastningsskade"}}],rng:()=>0})[0];
  check("live injury records actual minute exactly once",injuryHistorySummary(live).total===1&&injuryHistorySummary(live).recent[0].source==="live-match"&&injuryHistorySummary(live).recent[0].minute===70);
  const repeat={...original,load:78,injuryCount:4,relapseCount:2};
  check("recorded injuries modify existing overload risk",injuryChanceFor(repeat)>injuryChanceFor({...repeat,injuryCount:0,relapseCount:0}));
  check("history never creates injury risk at rest",injuryChanceFor({...repeat,load:30})===0);
  check("normal match risk cap preserved",injuryChanceFor({...repeat,load:100})<=0.025);
  check("return risk cap preserved",injuryChanceFor({...repeat,load:100,returnWeeks:2})<=0.05);
  check("training risk cap preserved",trainingInjuryChanceFor({...repeat,load:100},1.6)<=0.012);
  check("history multiplier is bounded",injuryHistoryRiskFactor({...repeat,injuryCount:100})===1.25);
  check("older save does not invent history",injuryHistorySummary({playerId:"old",injury:{weeksOut:2}}).total===0);
  const many={...original,injuryCount:30,injuryHistory:Array.from({length:24},()=>({...h.recent[0]}))};
  const newest=rollInjuries([many],{played:fullMatch(["hist"]),rng:()=>0.02})[0];
  check("ledger bounded while cumulative count survives",injuryHistorySummary(newest).total===31&&injuryHistorySummary(newest).recent.length===24);
  check("history survives JSON serialization",JSON.stringify(injuryHistorySummary(JSON.parse(JSON.stringify(relapse))))===JSON.stringify(injuryHistorySummary(relapse)));
}
console.log("\n17. Workload trust and player reactions");
{
  const tired={...createCondition("a"),load:85};
  const healthy={...createCondition("b"),load:10};
  const before=JSON.stringify([tired,healthy]);
  const play=(c,minutes)=>applyMatchToConditions(c,{played:fullMatch(["a"],minutes),activePlayerIds:["a","b"],rng:()=>0.99});
  const first=play([tired,healthy],90);
  check("ignoring a known high load reduces trust",workloadReaction(first[0]).trust===69);
  check("overload decisions are recorded",workloadReaction(first[0]).overloadDecisions===1);
  check("rested team mate is not arbitrarily rewarded",workloadReaction(first[1]).trust===75);
  check("reaction does not mutate prior conditions",JSON.stringify([tired,healthy])===before);
  let repeated=first;
  for(let i=0;i<3;i++)repeated=play(repeated,90);
  check("repeated overload triggers request for rest",workloadReaction(repeated[0]).requestsRest);
  const rotated=play(repeated,20);
  check("short appearance restores some trust",workloadReaction(rotated[0]).trust===workloadReaction(repeated[0]).trust+4);
  const absent=applyMatchToConditions(repeated,{played:fullMatch(["b"]),activePlayerIds:["a","b"],rng:()=>0.99});
  check("rest through rotation restores some trust",workloadReaction(absent[0]).trust===workloadReaction(repeated[0]).trust+4);
  const unknown=applyMatchToConditions(repeated,{played:fullMatch(["b"]),activePlayerIds:["b"],rng:()=>0.99});
  check("inactive players do not receive rotation credit",workloadReaction(unknown[0]).trust===workloadReaction(repeated[0]).trust);
  check("returning player resents premature full match",workloadReaction(play([{...tired,returnWeeks:2}],90)[0]).trust===66);
  check("normal use of fresh player leaves trust neutral",workloadReaction(play([{...tired,load:10}],90)[0]).trust===75);
  const hard=applyTrainingInjuries([tired],{week:8,playerIds:["a"],intensity:1.6,rng:()=>0.99})[0];
  check("hard training despite high load lowers trust",workloadReaction(hard).trust===70);
  check("repeated training call cannot duplicate reaction",workloadReaction(applyTrainingInjuries([hard],{week:8,playerIds:["a"],intensity:1.6,rng:()=>0.99})[0]).trust===70);
  check("individual rest restores trust",workloadReaction(applyTrainingInjuries([tired],{week:8,playerIds:["a"],restedIds:["a"],intensity:1.6,rng:()=>0.99})[0]).trust===79);
  check("light training helps an overloaded player",workloadReaction(applyTrainingInjuries([tired],{week:8,playerIds:["a"],intensity:0.8,rng:()=>0.99})[0]).trust===78);
  check("injured player is not treated as choosing to train",workloadReaction(applyTrainingInjuries([{...tired,injury:{weeksOut:3}}],{week:8,playerIds:["a"],intensity:1.6,rng:()=>0.99})[0]).trust===75);
  check("trust does not change injury probability directly",injuryChanceFor({...tired,workloadTrust:10})===injuryChanceFor({...tired,workloadTrust:100}));
  check("trust bounded to zero",workloadReaction(play([{...tired,workloadTrust:2}],90)[0]).trust===0);
  check("trust bounded to 100",workloadReaction(play([{...tired,workloadTrust:99}],20)[0]).trust===100);
  check("old saves start at neutral trust",workloadReaction({playerId:"old"}).trust===75);
  check("summer break preserves workload relationship",workloadReaction(applySummerBreak(repeated)[0]).trust===workloadReaction(repeated[0]).trust);
}
console.log("\n18. Full season workload policy calibration");
{
  // A paired deterministic experiment: same roster, weeks and phase/slot
  // random streams for each policy. No injured players selected for matches.
  // This is a condition-engine season experiment, not a full browser league.
  const seeds=300,weeks=30,ids=Array.from({length:18},(_,i)=>"cal-"+i);
  const policies=[
    {name:"rotation",intensity:1,training:0.85,rotate:true,rest:true},
    {name:"ordinary",intensity:1,training:1,rotate:false,rest:false},
    {name:"overload",intensity:1.24,training:1.6,rotate:false,rest:false}
  ];
  const run=(policy,seed)=>{
    let squad=ids.map(id=>createCondition(id));
    let unavailable=0,loadSum=0,shortLineups=0,playedInjured=0,minutes=0;
    for(let week=1;week<=weeks;week++){
      const rngFor=phase=>makeRng((Math.imul(seed,7919)+Math.imul(week,104729)+Math.imul(phase,65537))>>>0);
      const restedIds=policy.rest?squad.filter(p=>p.load>=55||p.returnWeeks>0).map(p=>p.playerId):[];
      squad=applyTrainingInjuries(squad,{week,playerIds:ids,restedIds,intensity:policy.training,rng:rngFor(1)});
      const eligible=squad.filter(p=>!isInjured(p));
      if(policy.rotate)eligible.sort((a,b)=>a.load-b.load||a.minutesPlayed-b.minutesPlayed||a.playerId.localeCompare(b.playerId));
      const selected=eligible.slice(0,11);
      if(selected.length<11)shortLineups++;
      const bench=eligible.slice(11).filter(p=>!p.returnWeeks).slice(0,3);
      const played=selected.map(p=>({playerId:p.playerId,minutes:90}));
      if(policy.rotate){
        for(let i=0;i<selected.length&&bench.length;i++){
          if(selected[i].returnWeeks<=0)continue;
          const replacement=bench.shift();
          played[i].minutes=30;
          played.push({playerId:replacement.playerId,minutes:60});
        }
      }
      playedInjured+=played.filter(p=>isInjured(conditionFor(squad,p.playerId))).length;
      minutes+=played.reduce((n,p)=>n+p.minutes,0);
      squad=applyMatchToConditions(squad,{played,activePlayerIds:ids,intensity:policy.intensity,rng:rngFor(2)});
      unavailable+=squad.filter(isInjured).length;
      loadSum+=squad.reduce((n,p)=>n+p.load,0)/ids.length;
      squad=applyWeeklyRecovery(squad,{trainingIntensity:policy.training});
      if(restedIds.length)squad=applyIndividualTrainingEffects(squad,{loadDeltas:Object.fromEntries(restedIds.map(id=>[id,-8]))});
    }
    return {injuries:squad.reduce((n,p)=>n+injuryHistorySummary(p).total,0),
      relapses:squad.reduce((n,p)=>n+injuryHistorySummary(p).relapses,0),
      unavailable,load:loadSum/weeks,shortLineups,playedInjured,minutes,
      trust:squad.reduce((n,p)=>n+workloadReaction(p).trust,0)/ids.length,
      warnings:squad.reduce((n,p)=>n+workloadReaction(p).overloadDecisions,0)};
  };
  const results=Object.fromEntries(policies.map(policy=>{
    const rows=Array.from({length:seeds},(_,i)=>run(policy,i+1));
    return [policy.name,Object.fromEntries(Object.keys(rows[0]).map(k=>[k,rows.reduce((n,r)=>n+r[k],0)/seeds]))];
  }));
  console.log("SEASON_CALIBRATION_JSON "+JSON.stringify({seeds,weeks,players:ids.length,results}));
  const a=results.rotation,b=results.ordinary,c=results.overload;
  check("900 simulated seasons use no injured player",Object.values(results).every(r=>r.playedInjured===0));
  check("rotation keeps a full available lineup",a.shortLineups===0);
  check("rotation preserves full team playing minutes",a.minutes===weeks*11*90);
  check("rotation lowers average carried load",a.load<b.load&&b.load<c.load);
  check("hard policy creates more injuries than ordinary",c.injuries>b.injuries);
  check("hard policy creates substantially more injuries than rotation",c.injuries>a.injuries+2);
  check("overload creates more unavailable player-weeks",c.unavailable>b.unavailable&&c.unavailable>a.unavailable);
  check("overload creates more relapse than rotation",c.relapses>a.relapses);
  check("ordinary squad retains playable injury rates",b.injuries<12);
  check("overload is not an automatic injury epidemic",c.injuries<30);
  check("rotation preserves higher workload trust",a.trust>c.trust);
  check("overload produces more ignored workload decisions",c.warnings>b.warnings&&c.warnings>a.warnings);
  check("paired experiment is reproducible",JSON.stringify(run(policies[2],17))===JSON.stringify(run(policies[2],17)));
  check("trust stays in bounds",Object.values(results).every(r=>r.trust>=0&&r.trust<=100));
}
console.log("\n19. Gradual return to play");
{
  const p={...createCondition("returning"),load:30,returnWeeks:2};
  const early=returnToPlayAdvice(p),later=returnToPlayAdvice({...p,returnWeeks:1});
  check("3.6 early return recommends maximum 30 minutes",early.stage==="limited_return"&&early.recommendedMinutes===30);
  check("3.6 second stage increases recommended time",later.stage==="progressive_return"&&later.recommendedMinutes===60);
  check("3.6 active injury is not cleared for play",returnToPlayAdvice({...p,injury:{weeksOut:1}}).recommendedMinutes===0);
  check("3.6 ordinary player not artificially restricted",returnToPlayAdvice({...p,returnWeeks:0}).recommendedMinutes===90);
  check("3.6 high load tightens recommendation",returnToPlayAdvice({...p,load:70}).recommendedMinutes===20);
  check("3.6 intensity tightens same load budget",returnToPlayAdvice({...p,load:70},{intensity:1.6}).recommendedMinutes===10);
  check("3.6 no negative minute budget",returnToPlayAdvice({...p,load:90}).recommendedMinutes===0);
  const safe=applyMatchToConditions([p],{played:fullMatch(["returning"],25),rng:()=>1})[0];
  const excess=applyMatchToConditions([p],{played:fullMatch(["returning"],45),rng:()=>1})[0];
  check("3.6 actual exposure is recorded, not projected",safe.lastReturnExposure?.actualMinutes===25&&safe.lastReturnExposure.recommendedMinutes===30&&!safe.lastReturnExposure.exceeded);
  check("3.6 exceeding recommendation affects workload trust",excess.lastReturnExposure?.exceeded&&workloadReaction(excess).trust===66);
  check("3.6 respecting recommendation supports trust",workloadReaction(safe).trust===79);
  const live=liveLoadAdvice([p],{lineup:[{playerId:p.playerId,onFrom:0}],minute:30});
  check("3.6 manager receives warning at recommended minutes",live[0]?.returnAdvice.remainingMinutes===0&&live[0].recommendation.includes("innbytte"));
  check("3.6 read-only advice leaves medical state untouched",!p.lastReturnExposure&&p.returnWeeks===2);
  const healed=applyWeeklyRecovery([{...p,injury:{weeksOut:1},returnWeeks:0}])[0];
  check("3.6 recovery begins limited return stage",returnToPlayAdvice(healed).stage==="limited_return");
  check("3.6 weekly progression reaches ordinary stage",returnToPlayAdvice(applyWeeklyRecovery(applyWeeklyRecovery([healed]))[0]).stage==="normal");
  check("3.6 exposure survives save roundtrip",JSON.parse(JSON.stringify(excess)).lastReturnExposure.exceeded===true);
  check("3.6 new season clears obsolete exposure",applySummerBreak([excess])[0].lastReturnExposure===null);
}
console.log(`\n${passed}/${passed + failed} sjekker bestått.`);
if (failed > 0) {
  console.error(`\n✗ Spillerform og slitasje feilet: ${failed} sjekk(er).`);
  process.exit(1);
}
console.log("\n✓ Spillerform og slitasje OK.");
process.exit(0);
