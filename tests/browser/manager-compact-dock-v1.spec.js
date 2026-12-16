import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    localStorage.setItem("hgfm.onboarded.v1", "1");
    localStorage.setItem("hgfm.gameStartState.v1", JSON.stringify({
      selectedMode: "league",
      activeLeagueSaveId: "manager_compact_dock_v1",
      clubName: "Rosenborg",
      takeoverClubId: "rosenborg",
      managerName: "Manager",
      leagueName: "HG Liga",
      leagueSeasonStatus: "active"
    }));
  });
  await page.goto("/");
  await expect(page.locator("#formationSelect option").first()).toBeAttached();
  await expect(page.locator("#onboardingScreen")).toBeHidden();
  await expect(page.locator("html")).toHaveAttribute("data-manager-compact-dock", "mobile");
});

test("mobilen har én integrert hovedmeny i klubbheaderen", async ({ page }) => {
  const nav = page.locator(".main-nav");
  const footer = page.locator("manager-next-action .site-footer");
  await expect(footer.locator(".main-nav")).toHaveCount(0);
  await expect(page.locator("#clubIdentityHeader .main-nav")).toHaveCount(1);
  await expect(page.locator("body > .main-nav")).toHaveCount(0);

  const tabs = nav.locator('.nav-tab[data-nav-modes~="league"]:visible');
  await expect(tabs).toHaveCount(5);
  await expect(tabs).toHaveText(["Kontor", "Lag", "Speiding", "Kamp", "Stats"]);

  const geometry = await page.evaluate(() => {
    const box = (selector) => document.querySelector(selector).getBoundingClientRect();
    const dock = box("manager-next-action .site-footer");
    const app = box("#app");
    const breadcrumb = box("#managerLocationBar");
    return {
      dockHeight: dock.height,
      appBottom: app.bottom,
      dockTop: dock.top,
      breadcrumbWidth: breadcrumb.width,
      breadcrumbHeight: breadcrumb.height,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
    };
  });
  expect(geometry.dockHeight).toBeLessThanOrEqual(125);
  expect(geometry.appBottom).toBeLessThanOrEqual(geometry.dockTop + 1);
  expect(geometry.breadcrumbWidth).toBeLessThanOrEqual(1);
  expect(geometry.breadcrumbHeight).toBeLessThanOrEqual(1);
  expect(geometry.overflow).toBeLessThanOrEqual(1);
  await expect(page.locator("#fmuvHome")).toBeVisible();
  await expect(page.locator("#managerLocationText")).toHaveText("Hjem · Portal");
  await page.locator('.main-nav [data-tab-target="dashboard"]').click();
  await expect(page.locator('[data-tab-section="inbox"]')).toBeVisible();
  await page.locator('.app-subtab[data-tab-target="calendar"]').click();
  await expect(page.locator('[data-tab-section="calendar"]')).toBeVisible();
  await expect(page.locator("#managerLocationText")).toHaveText("Kontor · Kalender");
});

test("dock-faner og dagens neste handling fungerer etter flytting", async ({ page }) => {
  await page.locator('.main-nav [data-tab-target="tactics"]').click();
  await expect(page.locator('[data-tab-section="tactics"]')).toBeVisible();

  await page.locator("#nextActionPrimary").click();
  await expect(page.locator('[data-tab-section="calendar"]')).toBeVisible();

  await page.locator('.main-nav [data-tab-target="kamp"]').click();
  await expect(page.locator('[data-tab-section="kamp"]')).toBeVisible();

  await page.locator('.main-nav [data-tab-target="dashboard"]').click();
  await expect(page.locator('[data-tab-section="inbox"]')).toBeVisible();
  await page.locator('.app-subtab[data-tab-target="calendar"]').click();
  await expect(page.locator('[data-tab-section="calendar"]')).toBeVisible();
});

test("navigasjonen forblir i headeren ved alle skjermbredder", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await expect(page.locator("html")).toHaveAttribute("data-manager-compact-dock", "desktop");
  await expect(page.locator("#clubIdentityHeader .main-nav")).toHaveCount(1);
  await expect(page.locator("manager-next-action .main-nav")).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("html")).toHaveAttribute("data-manager-compact-dock", "mobile");
  await expect(page.locator("#clubIdentityHeader .main-nav")).toHaveCount(1);
  await expect(page.locator("manager-next-action .main-nav")).toHaveCount(0);
  await page.locator('.main-nav [data-tab-target="tactics"]').click();
  await expect(page.locator('[data-tab-section="tactics"]')).toBeVisible();
});


test("tynn footer på mobil og iPad beholder 44px trykkflater", async ({ page }) => {
  for (const viewport of [
    { width: 390, height: 844, mobile: true },
    { width: 760, height: 1024, mobile: true },
    { width: 768, height: 1024, mobile: false },
    { width: 1194, height: 834, mobile: false },
    { width: 1280, height: 900, mobile: false }
  ]) {
    await page.setViewportSize(viewport);
    const action = page.locator("#nextActionPrimary");
    await expect(action).toBeVisible();
    const measurements = await page.evaluate(() => {
      const footer = document.querySelector("manager-next-action .site-footer");
      const primary = document.querySelector("#nextActionPrimary");
      const tabs = [...document.querySelectorAll('.main-nav .nav-tab[data-nav-modes~="league"]:not([hidden])')];
      return {
        height: footer.getBoundingClientRect().height,
        primaryHeight: primary.getBoundingClientRect().height,
        tabHeights: tabs.filter((tab) => getComputedStyle(tab).display !== "none").map((tab) => tab.getBoundingClientRect().height),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    });
    expect(measurements.height, `footer at ${viewport.width}px`).toBeLessThanOrEqual(viewport.mobile ? 108 : 64);
    expect(measurements.primaryHeight).toBeGreaterThanOrEqual(44);
    expect(measurements.tabHeights).toHaveLength(5);
    expect(measurements.tabHeights.every((height) => height >= 44)).toBe(true);
    expect(measurements.overflow).toBeLessThanOrEqual(1);
  }
  await page.locator("#nextActionPrimary").click();
  await expect(page.locator('[data-tab-section="calendar"]')).toBeVisible();
});


test("360–430px viser kompakt header og arbeidskort uten å krympe handlingene", async ({ page }) => {
  for (const width of [360, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await page.locator("#fmuvOpenHome").click();
    await expect(page.locator("#fmuvHome")).toBeVisible();

    const layout = await page.evaluate(() => {
      const rect = (selector) => document.querySelector(selector).getBoundingClientRect();
      const header = rect("#clubIdentityHeader");
      const homeButton = rect("#fmuvOpenHome");
      const inboxButton = rect("#fmuvOpenInbox");
      const settings = rect("#settingsButton");
      const match = rect("#fmuvHome .fmuv-match");
      const week = rect("#fmuvHome .fmuv-week");
      const season = rect("#fmuvHome .fmuv-season");
      const headerTitle = document.querySelector("#fmuvHome .fmuv-screen-heading h2");
      return {
        headerHeight: header.height,
        buttonsSameRow: Math.abs(homeButton.top - inboxButton.top) < 3
          && Math.abs(homeButton.top - settings.top) < 5,
        buttonHeights: [homeButton.height, inboxButton.height, settings.height],
        matchMinHeight: parseFloat(getComputedStyle(document.querySelector("#fmuvHome .fmuv-match")).minHeight),
        matchHeight: match.height,
        weekBeforeSeason: week.top >= match.bottom - 1 && season.top >= week.bottom - 1,
        titleSize: parseFloat(getComputedStyle(headerTitle).fontSize),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    });

    expect(layout.headerHeight, `header med hovedmeny ${width}px`).toBeLessThanOrEqual(126);
    expect(layout.buttonsSameRow, `header controls ${width}px`).toBe(true);
    expect(layout.buttonHeights.every((height) => height >= 44)).toBe(true);
    expect(layout.matchMinHeight).toBeLessThanOrEqual(1);
    expect(layout.matchHeight).toBeLessThan(285);
    expect(layout.weekBeforeSeason).toBe(true);
    expect(layout.titleSize).toBeGreaterThanOrEqual(18);
    expect(layout.titleSize).toBeLessThanOrEqual(24);
    expect(layout.overflow).toBeLessThanOrEqual(1);

    for (const [selector, active] of [
      ["#fmuvOpenInbox", "#fmuvInbox"],
      ['.main-nav [data-tab-target="tactics"]', '[data-tab-section="tactics"]'],
      ['.main-nav [data-tab-target="kamp"]', '[data-tab-section="kamp"]']
    ]) {
      await page.locator(selector).click();
      await expect(page.locator(active)).toBeVisible();
      const overflow = await page.evaluate(() =>
        document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(overflow, `${active} at ${width}px`).toBeLessThanOrEqual(1);
    }
  }
});


test("v1: hovedflyt er uten sidelekkasje og har tilgjengelige handlinger på fem skjermbredder", async ({ page }) => {
  const viewports = [
    { width: 360, height: 844, dock: "mobile" },
    { width: 390, height: 844, dock: "mobile" },
    { width: 430, height: 932, dock: "mobile" },
    { width: 768, height: 1024, dock: "desktop" },
    { width: 1194, height: 834, dock: "desktop" }
  ];
  const screens = [
    { label: "Hjem", trigger: "#fmuvOpenHome", target: "#fmuvHome" },
    { label: "Innboks", trigger: "#fmuvOpenInbox", target: "#fmuvInbox" },
    { label: "Taktikk", trigger: '.main-nav [data-tab-target="tactics"]', target: '[data-tab-section="tactics"]' },
    { label: "Kamp", trigger: '.main-nav [data-tab-target="kamp"]', target: '[data-tab-section="kamp"]' }
  ];

  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await expect(page.locator("html")).toHaveAttribute("data-manager-compact-dock", viewport.dock);

    for (const screen of screens) {
      await page.locator(screen.trigger).click();
      await expect(page.locator(screen.target)).toBeVisible();
      await expect(page.locator("#nextActionPrimary")).toBeVisible();

      const metrics = await page.evaluate(() => {
        const primary = document.querySelector("#nextActionPrimary").getBoundingClientRect();
        const tabs = [...document.querySelectorAll('.main-nav .nav-tab[data-nav-modes~="league"]')]
          .filter((tab) => getComputedStyle(tab).display !== "none")
          .map((tab) => tab.getBoundingClientRect());
        return {
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          primaryHeight: primary.height,
          primaryWidth: primary.width,
          primaryLeft: primary.left,
          primaryRight: primary.right,
          viewportWidth: document.documentElement.clientWidth,
          tabHeights: tabs.map((tab) => tab.height)
        };
      });

      const context = screen.label + " ved " + viewport.width + "px";
      expect(metrics.overflow, context + " – horisontal scrolling").toBeLessThanOrEqual(1);
      expect(metrics.primaryHeight, context + " – primærhandling").toBeGreaterThanOrEqual(44);
      expect(metrics.primaryWidth, context + " – trykkflate").toBeGreaterThanOrEqual(44);
      expect(metrics.primaryLeft, context + " – venstre kant").toBeGreaterThanOrEqual(-1);
      expect(metrics.primaryRight, context + " – høyre kant").toBeLessThanOrEqual(metrics.viewportWidth + 1);
      expect(metrics.tabHeights, context + " – navigasjonsfaner").toHaveLength(5);
      expect(metrics.tabHeights.every((height) => height >= 44), context + " – fanestørrelse").toBe(true);
    }
  }
});
