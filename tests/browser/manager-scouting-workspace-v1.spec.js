import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

async function openScouting(page) {
  await page.locator('.main-nav [role="tab"][data-tab-target="historygo"]').click();
  await expect(page.locator('[data-tab-section="historygo"]')).toBeVisible();
  await expect(page.locator("#managerScoutingRecruitable")).toBeVisible();
}

async function expectNoHorizontalOverflow(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    localStorage.setItem("hgfm.onboarded.v1", "1");
    localStorage.setItem("hgfm.gameStartState.v1", JSON.stringify({
      selectedMode: "league",
      activeLeagueSaveId: "scouting_v1",
      clubName: "Rosenborg",
      takeoverClubId: "rosenborg",
      managerName: "Manager",
      leagueName: "Eliteserien",
      leagueSeasonStatus: "active"
    }));
    localStorage.setItem("hgfm.teamMerits.v1", JSON.stringify({
      unlockedPlaceIds: ["kfum_arena"],
      hiredStaffIds: [],
      roleFamiliarity: {},
      localStart: { enabled: false, playerIds: [] }
    }));
  });
  await page.goto("/");
  await expect(page.locator("#formationSelect option").first()).toBeAttached();
  await expect(page.locator("#onboardingScreen")).toBeHidden();
});

test("Min spillerpool er en tett liste og bruker den delte spillerprofilen", async ({ page }) => {
  await openScouting(page);
  await expect(page.locator("#managerLocationText")).toHaveText("Speiding · Min spillerpool");
  await expect.poll(async () => page.locator("#scoutingRecruitableBody tr").count()).toBeGreaterThan(3);
  await expect(page.locator(".scouting-player-table thead")).toContainText("Samlet fra");
  await expect(page.locator(".scouting-player-table thead")).not.toContainText("Overall");

  const firstName = await page.locator("#scoutingRecruitableBody .scouting-player-link strong").first().innerText();
  await page.locator("#scoutingRecruitableSearch").fill(firstName);
  await expect(page.locator("#scoutingRecruitableBody tr")).toHaveCount(1);
  await page.locator("#scoutingRecruitableBody .scouting-player-link").first().click();
  await expect(page.locator("#managerPlayerProfileDialog")).toBeVisible();
  await expect(page.locator(".manager-player-profile-identity h2")).toHaveText(firstName);
  const values = page.locator("#managerPlayerProfileDialog .manager-attribute-value");
  await expect(values.first()).toBeVisible();
  const indicators = await values.evaluateAll(nodes => nodes.map(node => ({
    text: node.textContent,
    fill: node.style.getPropertyValue("--attribute-fill"),
    level: node.dataset.level
  })));
  for (const entry of indicators) {
    if (entry.text === "–") { expect(entry.fill).toBe(""); continue; }
    const value = Number(entry.text);
    expect(value).toBeGreaterThanOrEqual(1);
    expect(value).toBeLessThanOrEqual(20);
    expect(entry.fill).toBe(value * 5 + "%");
    expect(entry.level).toBe(value >= 16 ? "strong" : value >= 10 ? "mid" : "low");
  }
  await expect(page.locator("#managerPlayerProfileDialog .manager-player-section-head")).toContainText("ikke faktiske målinger");
  const profileNav = await page.locator("#managerPlayerProfileDialog .manager-player-profile-tabs button.is-active").evaluate(node => ({
    border: getComputedStyle(node).borderRightWidth,
    height: node.getBoundingClientRect().height
  }));
  expect(profileNav.border).toBe("0px");
  expect(profileNav.height).toBeGreaterThanOrEqual(44);

});

test("Andre klubber viser hele ligapyramiden unntatt egen klubb og HG-kandidater", async ({ page }) => {
  await openScouting(page);
  await page.locator('.app-subtab[data-tab-target="scoutingClubs"]').click();
  await expect(page.locator('[data-tab-section="scoutingClubs"]')).toBeVisible();
  await expect(page.locator("#managerLocationText")).toHaveText("Speiding · Andre klubber");
  await expect.poll(async () => page.locator("#scoutingClubBody tr").count()).toBeGreaterThan(30);
  await expect(page.locator("#scoutingClubBody")).not.toContainText("Rosenborg");

  const valenga = page.locator(".scouting-club-button", { hasText: "Vålerenga" });
  await expect(valenga).toBeVisible();
  await valenga.click();
  await expect(page.locator("#scoutingClubDetail h3")).toHaveText("Vålerenga");
  await expect.poll(async () => page.locator("#scoutingClubDetail .scouting-club-player-row").count()).toBeGreaterThan(0);
  await page.locator("#scoutingClubDetail .scouting-player-link").first().click();
  await expect(page.locator("#managerPlayerProfileDialog")).toBeVisible();
});

test("Speiding har ingen mobil overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openScouting(page);
  await expectNoHorizontalOverflow(page);
  await page.locator('.app-subtab[data-tab-target="scoutingClubs"]').click();
  await expectNoHorizontalOverflow(page);
  await page.locator(".scouting-club-button").first().click();
  await expectNoHorizontalOverflow(page);
});

test("Speiding har ingen alvorlige tilgjengelighetsbrudd", async ({ page }) => {
  await openScouting(page);
  for (const target of ["historygo", "scoutingClubs"]) {
    if (target === "scoutingClubs") await page.locator('.app-subtab[data-tab-target="scoutingClubs"]').click();
    const results = await new AxeBuilder({ page })
      .include(`[data-tab-section="${target}"]`)
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const serious = results.violations.filter((violation) => ["serious", "critical"].includes(violation.impact));
    expect(serious, serious.map((violation) => `${violation.id}: ${violation.help}`).join("\n")).toEqual([]);
  }
});

test("speiderrommet viser valgt spillers eksisterende profilgrunnlag uten å blokkere listen", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 1024 });
  await openScouting(page);
  const rows = page.locator("#scoutingRecruitableBody tr");
  await expect.poll(() => rows.count()).toBeGreaterThan(3);
  const preview = page.locator("#scoutingPlayerPreview");
  const first = rows.nth(0);
  const second = rows.nth(1);
  const firstId = await first.getAttribute("data-player-id");
  const secondId = await second.getAttribute("data-player-id");
  const name = await second.locator(".scouting-player-link strong").innerText();
  await first.locator(".scouting-preview-button").click();
  await expect(preview).toHaveAttribute("data-player-id", firstId);
  await second.locator(".scouting-preview-button").click();
  await expect(preview).toHaveAttribute("data-player-id", secondId);
  await expect(preview.locator("h3")).toHaveText(name);
  await expect(preview).toContainText("beregnede spillverdier, ikke faktiske målinger");
  await expect(second.locator(".scouting-preview-button")).toHaveAttribute("aria-pressed", "true");
  await expect(first.locator(".scouting-preview-button")).toHaveAttribute("aria-pressed", "false");
  const metrics = await preview.locator(".scouting-preview-attribute").evaluateAll(nodes => nodes.map(n => ({
    name: n.querySelector("dt").textContent,
    value: n.querySelector("dd").textContent
  })));
  expect(metrics.length).toBeGreaterThan(0);
  expect(metrics.length).toBeLessThanOrEqual(5);
  await preview.locator(".scouting-preview-full").click();
  const dialog = page.locator("#managerPlayerProfileDialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".manager-player-profile-identity h2")).toHaveText(name);
  const profileMetrics = await dialog.locator(".manager-player-attribute-line").evaluateAll(nodes => nodes.map(n => ({
    name: n.querySelector("span").textContent,
    value: n.querySelector(".manager-attribute-value").textContent
  })));
  for (const metric of metrics) expect(profileMetrics).toContainEqual(metric);
  await dialog.locator(".manager-player-profile-close").click();
  await page.locator("#scoutingRecruitableSearch").fill("__no_matching_player__");
  await expect(rows).toHaveCount(0);
  await expect(preview).not.toHaveAttribute("data-player-id", secondId);
  await expect(preview.locator("h3")).toHaveText("Spillervurdering");
  await expectNoHorizontalOverflow(page);
});

test("stående mobil bruker den opprinnelige fullprofilen uten ekstra speiderpanel", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openScouting(page);
  await expect.poll(() => page.locator("#scoutingRecruitableBody tr").count()).toBeGreaterThan(3);
  await expect(page.locator("#scoutingPlayerPreview")).toBeHidden();
  await expect(page.locator(".scouting-preview-button").first()).toBeHidden();
  await page.locator("#scoutingRecruitableBody .scouting-player-link").first().click();
  await expect(page.locator("#managerPlayerProfileDialog")).toBeVisible();
  await expectNoHorizontalOverflow(page);
});
