import fs from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { createMatchReport } from "../../src/football-matchday-engine.js";
import { expect, test } from "@playwright/test";

const moduleSource = fs.readFileSync(new URL("../../src/ui/manager-post-match-analysis-v1.js", import.meta.url), "utf8");
const postMatchCss = fs.readFileSync(new URL("../../src/ui/manager-post-match-analysis-v1.css", import.meta.url), "utf8");
const moduleUrl = `data:text/javascript;base64,${Buffer.from(moduleSource).toString("base64")}`;
const snapshotBase64 = fs.readFileSync(new URL("./manager-post-match-analysis-v1.spec.js-snapshots/post-match-analysis-768-chromium-linux.png.base64", import.meta.url), "utf8");
const snapshotPath = new URL("./manager-post-match-analysis-v1.spec.js-snapshots/post-match-analysis-768-chromium-linux.png", import.meta.url);
fs.writeFileSync(snapshotPath, Buffer.from(snapshotBase64.replace(/\s/g, ""), "base64"));

function reportFixture() {
  const lastMatch = {
    id: "browser-post-match",
    version: 2,
    outcome: "win",
    score: { for: 2, against: 1 },
    expectedGoals: { for: 1.86, against: 0.94 },
    formationSnapshot: { id: "4-2-3-1", name: "4-2-3-1" },
    tacticSnapshot: { id: "press", name: "Kontrollert press" },
    activePlanSnapshot: { id: "low_block", name: "Lavere blokk" },
    playerStats: {
      goals: [
        { minute: 24, scorerName: "Ada Angriper", assistName: "Mina Midtbane" },
        { minute: 78, scorerName: "Ada Angriper", assistName: null }
      ]
    },
    substitutions: [{ minute: 66, playerOutName: "Kari Kant", playerInName: "Sara Hurtig", tone: "positive", reasons: ["Innbytteren kom inn med friske bein."] }],
    planChanges: [{ fromPlanName: "Høyt press", toPlanName: "Lavere blokk", tone: "negative", feedback: "Omstillingen ga større mellomrom." }],
    decisions: [
      {
        eventTitle: "Etter pause", optionLabel: "Press høyere",
        tone: "positive", feedback: "Grepet satt: laget tok kontroll på situasjonen.",
        analysisObservation: { explanation: "Grep vurdert i lys av ukas motstanderanalyse." }
      },
      {
        eventTitle: "Sluttminuttene", optionLabel: "Sats alt offensivt",
        tone: "negative", feedback: "Grepet slo feil: motstanderen utnyttet situasjonen."
      }
    ],
    clubConsequences: {
      effects: { playerMorale: 3, boardTrust: 2, mediaPressure: -1 },
      familiarity: 3
    },
    trainingFocus: { focusId: "rest_defence", name: "Restforsvar", helped: false, summary: "Ukens restforsvar ga liten effekt i denne kampen." },
    trainingExerciseHypothesis: {
      archetypeId: "rest_defence",
      title: "Restforsvar",
      setup: "Stort område · Overtall med ball · Omstilling ved balltap · Maks 3 touch",
      hypothesis: "Laget må kontrollere større kontringsrom og organisere sikringen før balltapet.",
      watch: "Har laget nok spillere bak ballen før balltapet?"
    },
    exposedWeaknessMetric: "restDefenseScore"
  };
  const report = {
    outcome: "win",
    outcomeLabel: "Seier",
    scoreLine: "2–1",
    expectedGoalsLine: "1.86 – 0.94",
    keyFactors: ["Presset skapte brudd høyt i banen"],
    analysis: ["Laget kontrollerte store deler av andre omgang."],
    bestDecision: { label: "Høyere press etter pause", eventTitle: "Grep ved 60 minutter" },
    worstDecision: { label: "For stor risiko i restforsvaret", eventTitle: "Grep ved 72 minutter" },
    formationVerdict: "4-2-3-1 ga gode presshøyder, men krevde bedre sikring.",
    decisiveUnit: "Midtbanepresset avgjorde kampbildet.",
    nextWeekAdvice: "Prioriter restforsvar og restitusjon i neste treningsuke.",
    historyGoHint: "Studer lag som kombinerte høyt press med sterk sikring.",
    explanation: {
      headline: "Seier 2–1: presset skapte kampens tydeligste fordel.",
      resultSummary: "Seier 2–1. Sjansebildet forklarer både kontrollen og risikoen.",
      decisiveFactors: ["Høy lagfit og gode relasjoner ga kontroll i oppbyggingen.", "Høyt press ga flere brudd."],
      tacticalFactors: ["Presset traff motstanderens svake første fase."],
      relationshipFactors: ["Tier og spiss fant hverandre mellom leddene."],
      trainingFactors: ["Ukens pressfokus ga laget et tydelig felles signal."],
      offPitchFactors: ["Troppen hadde nok overskudd til å opprettholde intensiteten."],
      learningPoints: ["Sikre bak presset før begge backene går samtidig."],
      nextWeekSuggestions: ["Tren restforsvar og legg inn restitusjon tidlig i uka."]
    }
  };
  return {
    teamName: "Rosenborg",
    opponent: { name: "Viking", style: "høyt press" },
    competitionLabel: "Eliteserien",
    roundLabel: "Runde 8",
    venueLabel: "Borte",
    formationName: "4-2-3-1",
    tacticName: "Kontrollert press",
    trainingLabel: "Press og restforsvar",
    lastSignal: "Assistenten ber laget sikre bak presset.",
    readiness: { canStartMatch: true, blockers: [] },
    lastMatch,
    report
  };
}

async function renderFixture(page, width = 1280, height = 1100, fixture = reportFixture()) {
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setContent(`<!doctype html><html lang="no"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style id="manager-post-match-analysis-v1-style">
    * { box-sizing: border-box; }
    html { background: #05080b; color: #fff; font-family: Arial, sans-serif; }
    body { margin: 0; padding: 18px; background: #05080b; color: #fff; }
    button { font: inherit; cursor: pointer; }
    .eyebrow { margin: 0; color: rgba(255,255,255,.62); font-size: .72rem; font-weight: 850; letter-spacing: .08em; text-transform: uppercase; }
    ${postMatchCss}
  </style></head><body><main id="mount" aria-label="Kampdag"></main></body></html>`);
  await page.evaluate(async ({ url, fixture }) => {
    const module = await import(url);
    const model = module.createPostMatchAnalysisModel(fixture);
    window.__postMatchTargets = [];
    document.querySelector("#mount").append(module.renderPostMatchAnalysis(model, (target) => window.__postMatchTargets.push(target)));
  }, { url: moduleUrl, fixture });
}

async function expectNoHorizontalOverflow(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test("etterkampen viser resultat, forklaring, managergrep, spillerbidrag og konsekvenser", async ({ page }) => {
  await renderFixture(page);
  await expect(page.locator(".matchday-post-match")).toBeVisible();
  await expect(page.locator("#postMatchAnalysisTitle")).toContainText("presset");
  await expect(page.locator(".matchday-post-match-card")).toHaveCount(3);
  const tacticalCard = page.locator(".matchday-post-match-card").nth(1);
  await expect(tacticalCard.locator(".matchday-post-match-kickoff"))
    .toHaveText("Ved avspark: 4-2-3-1 · Kontrollert press");
  await expect(tacticalCard).not.toContainText("Ved avspark: Lavere blokk");
  await expect(page.locator(".matchday-post-match-decision")).toHaveCount(2);
  await expect(page.locator(".matchday-post-match-decision-step")).toHaveCount(2);
  await expect(page.locator(".matchday-post-match-decision-step").first()).toContainText("Press høyere");
  await expect(page.locator(".matchday-post-match-decision-step").last()).toContainText("Grepet slo feil");
  await expect(page.locator(".matchday-post-match-adjustment")).toHaveCount(2);
  await expect(page.locator(".matchday-post-match-adjustment").first()).toContainText("Lavere blokk");
  await expect(page.locator(".matchday-post-match-adjustment").last()).toContainText("friske bein");
  await expect(page.locator(".matchday-post-match-panel")).toHaveCount(2);
  await expect(page.locator(".matchday-post-match-event")).toHaveCount(2);
  await expect(page.locator(".matchday-post-match-effect")).toHaveCount(3);
});

test("etterkampen kan ta problemet videre til neste manageruke uten å velge trening automatisk", async ({ page }) => {
  await renderFixture(page);
  const carry = page.locator('.matchday-post-match-primary[data-matchday-target="carry_training_problem_next_week"]');
  await expect(carry).toContainText("Ta med overgangsproblemet");
  await carry.click();
  await page.locator('.matchday-post-match-secondary[data-matchday-target="analyse"]').click();
  await expect.poll(() => page.evaluate(() => window.__postMatchTargets)).toEqual(["carry_training_problem_next_week", "analyse"]);
});

test("etterkampen har ingen mobil overflow", async ({ page }) => {
  await renderFixture(page, 390, 1000);
  await expectNoHorizontalOverflow(page);
  await expect(page.locator(".matchday-post-match-primary")).toBeVisible();
  await expect(page.locator(".matchday-post-match-decision-step")).toHaveCount(2);
  await expect(page.locator(".matchday-post-match-adjustment")).toHaveCount(2);
});

test("etterkampen har ingen alvorlige tilgjengelighetsbrudd", async ({ page }) => {
  await renderFixture(page);
  const results = await new AxeBuilder({ page })
    .include(".matchday-post-match")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const serious = results.violations.filter((violation) => ["serious", "critical"].includes(violation.impact));
  expect(serious, serious.map((violation) => `${violation.id}: ${violation.help}`).join("\n")).toEqual([]);
});

test("etterkampen har en låst visuell baseline på nettbrett", async ({ page }) => {
  await renderFixture(page, 768, 1180);
  await expect(page.locator(".matchday-post-match-score")).toHaveScreenshot("post-match-analysis-768.png", {
    animations: "disabled",
    maxDiffPixelRatio: 0.04
  });
});

test("etterkampens hovedforklaring beholder bredden mens støttekortene samles på mellomstore mobiler", async ({ page }) => {
  await renderFixture(page, 390, 844);
  const overview = page.locator(".matchday-post-match-overview");
  const cards = overview.locator(".matchday-post-match-card");
  await expect(cards).toHaveCount(3);

  for (const width of [360, 390, 430, 500, 600]) {
    await page.setViewportSize({ width, height: 844 });
    const metrics = await overview.evaluate((container) => {
      const cards = [...container.querySelectorAll(".matchday-post-match-card")];
      const boxes = cards.map((item) => item.getBoundingClientRect());
      const style = getComputedStyle(container);
      return {
        columns: style.gridTemplateColumns.split(" ").length,
        firstTop: boxes[0].top,
        secondTop: boxes[1].top,
        thirdTop: boxes[2].top,
        mainFullWidth: Math.abs(boxes[0].width - container.getBoundingClientRect().width) <= 2,
        sideBySide: Math.abs(boxes[1].top - boxes[2].top) <= 2,
        cardPadding: parseFloat(getComputedStyle(cards[0]).paddingTop),
        pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    });
    const label = "etterkamp " + width + "px";
    expect(metrics.cardPadding, label).toBeLessThanOrEqual(12);
    expect(metrics.pageOverflow, label).toBeLessThanOrEqual(1);
    expect(metrics.mainFullWidth, label).toBe(true);
    if (width <= 430) {
      expect(metrics.columns, label).toBe(1);
      expect(metrics.secondTop, label).toBeGreaterThan(metrics.firstTop);
      expect(metrics.thirdTop, label).toBeGreaterThan(metrics.secondTop);
    } else {
      expect(metrics.columns, label).toBe(2);
      expect(metrics.sideBySide, label).toBe(true);
      expect(metrics.secondTop, label).toBeGreaterThan(metrics.firstTop);
    }
  }

  await expect(overview.getByText("Hvorfor kampen endte slik")).toBeVisible();
  await expect(overview.getByText("Taktisk evaluering")).toBeVisible();
  await expect(overview.getByText("Trening, belastning og relasjoner")).toBeVisible();
  await page.locator('.matchday-post-match-primary[data-matchday-target="carry_training_problem_next_week"]').click();
  await expect.poll(() => page.evaluate(() => window.__postMatchTargets))
    .toContain("carry_training_problem_next_week");
});

test("etterkampens resultat og hovedforklaring deler mobilrad uten overlapp", async ({ page }) => {
  await renderFixture(page, 320, 844);
  for (const width of [320, 360, 390, 430, 600]) {
    await page.setViewportSize({ width, height: 844 });
    const metrics = await page.locator(".matchday-post-match-hero").evaluate((hero) => {
      const score = hero.querySelector(".matchday-post-match-score").getBoundingClientRect();
      const explanation = hero.querySelector(".matchday-post-match-hero-copy").getBoundingClientRect();
      return {
        score: { top: score.top, right: score.right, bottom: score.bottom },
        explanation: { top: explanation.top, left: explanation.left },
        pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    });
    expect(metrics.pageOverflow, `etterkamp ${width}px`).toBeLessThanOrEqual(1);
    if (width < 360) {
      expect(metrics.explanation.top, `etterkamp ${width}px`)
        .toBeGreaterThanOrEqual(metrics.score.bottom - 1);
    } else {
      expect(Math.abs(metrics.score.top - metrics.explanation.top), `etterkamp ${width}px`)
        .toBeLessThanOrEqual(2);
      expect(metrics.score.right, `etterkamp ${width}px`)
        .toBeLessThanOrEqual(metrics.explanation.left + 2);
    }
  }
});

test("faseansvar vises i vanlig etterkamp bare når tidslinjen har belegg", async ({page}) => {
  const fixture = reportFixture();
  const panel = page.locator(".matchday-post-match-phase-review");
  await renderFixture(page, 390, 844, fixture);
  await expect(panel).toHaveCount(0);

  const match = {
    ...fixture.lastMatch,
    timeline: [{ tacticalPhase: { transition: {
      situation: "turnover_to_defensive_transition",
      outcome: "contained",
      evidence: { phaseResponsibility: { basis: "authored_phase_duties_not_observed" } }
    } } }]
  };
  const phaseResponsibilityReview = createMatchReport(match).phaseResponsibilityReview;
  const score = page.locator(".matchday-post-match-score");
  for (const [width, height] of [[390, 844], [810, 1080], [1080, 810]]) {
    await renderFixture(page, width, height, { ...fixture, lastMatch: match,
      report: { ...fixture.report, phaseResponsibilityReview } });
    await expect(panel.getByRole("heading", { name: "Slik slo faseansvaret ut" })).toBeVisible();
    await expect(panel.getByRole("listitem")).toHaveText([
      "Faseansvar ved balltap: 1 periode med avtalt sikring; 0 gjenvinninger, 1 avverget kontringsvindu og 0 åpne kontringsvinduer."
    ]);
    await expect(panel).not.toContainText("Scenariobasert sikring");
    await expect(score).toContainText("2–1");
    await expect(score).toContainText("xG 1.86 – 0.94");
    await expectNoHorizontalOverflow(page);
  }
});
