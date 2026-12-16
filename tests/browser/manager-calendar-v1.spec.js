import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

async function openOfficeCalendar(page) {
  await page.locator('.main-nav [role="tab"][data-tab-target="dashboard"]').click();
  await expect(page.locator('[data-tab-section="inbox"]')).toBeVisible();
  await page.locator('.app-subtab[data-tab-target="calendar"]').click();
  await expect(page.locator('[data-tab-section="calendar"]')).toBeVisible();
  await expect(page.locator("#managerLocationText")).toHaveText("Kontor · Kalender");
}

async function expectNoHorizontalOverflow(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test.beforeEach(async ({ page }, testInfo) => {
  const initialPhase = testInfo.title === "kalenderens klubbmail kan åpnes og lukkes gjentatte ganger i inbox-fasen"
    ? "inbox"
    : "training";
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((phase) => {
    localStorage.setItem("hgfm.onboarded.v1", "1");
    localStorage.setItem("hgfm.gameStartState.v1", JSON.stringify({
      selectedMode: "league",
      activeLeagueSaveId: "manager_calendar_v1",
      clubName: "Rosenborg",
      takeoverClubId: "rosenborg",
      managerName: "Manager",
      leagueName: "Eliteserien",
      leagueSeasonStatus: "active"
    }));
    localStorage.setItem("hgfm.teamMerits.v1", JSON.stringify({
      unlockedPlaceIds: [],
      hiredStaffIds: [],
      earnedBadgeIds: [],
      roleFamiliarity: {},
      localStart: { enabled: false, playerIds: [] },
      ...(phase === "inbox" ? { inbox: { threads: [{
        id: "calendar-fixture-medical", conversationId: "calendar-fixture-medical",
        type: "medical", sender: "Fysioterapeuten", title: "Registrert belastning hos testspiller",
        summary: "Belastningsoppfølging", body: ["Testspilleren har registrert forhøyet belastning."],
        deliveredSeason: 1, deliveredWeek: 3, deliveredDay: 2, status: "unread", priority: "high"
      }] } } : {}),
      clubWeekState: {
        week: 3,
        phase,
        boardTrust: 50,
        playerMorale: 50,
        tacticalClarity: 50,
        trainingCulture: 50,
        mediaPressure: 50
      }
    }));
  }, initialPhase);
  await page.goto("/");
  await expect(page.locator("#formationSelect option").first()).toBeAttached();
  await expect(page.locator("#onboardingScreen")).toBeHidden();
  await expect(page.locator('.app-subtab[data-tab-target="calendar"]')).toBeAttached();
});

test("aktiv ligasave åpner Hjem, mens managerkalenderen er initialisert", async ({ page }) => {
  await expect(page.locator("#fmuvHome")).toBeVisible();
  await expect(page.locator('[data-tab-section="calendar"]')).toBeHidden();
  await expect(page.locator("#managerLocationText")).toHaveText("Hjem · Portal");
  await expect(page.locator("#managerCalendarNow")).toHaveText("Uke 3 · Onsdag");
  await openOfficeCalendar(page);
  await expect(page.locator("#managerCalendarNow")).toHaveText("Uke 3 · Onsdag");
});

test("Kontor åpner Innboks; Kalender er neste valg uten omdirigering", async ({ page }) => {
  await page.locator('.main-nav [role="tab"][data-tab-target="dashboard"]').click();
  await expect(page.locator('[data-tab-section="inbox"]')).toBeVisible();
  await expect(page.locator('.app-subtab[data-subnav-parent="dashboard"][data-tab-target="inbox"]')).toBeVisible();
  await expect(page.locator('.app-subtab[data-subnav-parent="dashboard"][data-tab-target="calendar"]')).toBeVisible();
  await expect(page.locator('.app-subtab[data-subnav-parent="dashboard"][data-tab-target="board"]')).toHaveText("Klubben");
  await expect(page.locator('.app-subtab[data-subnav-parent="dashboard"][data-tab-target="officeHelp"]')).toBeHidden();
  await page.locator('.app-subtab[data-tab-target="calendar"]').click();
  await expect(page.locator('[data-tab-section="calendar"]')).toBeVisible();
});

test("Kalender viser syv valgbare dager og den faktiske arbeidsdagen", async ({ page }) => {
  await openOfficeCalendar(page);
  await expect(page.locator("#managerCalendarNow")).toHaveText("Uke 3 · Onsdag");
  const days = page.locator("#managerCalendarDays .manager-calendar-day-button");
  await expect(days).toHaveCount(7);
  await expect(days.nth(0)).toContainText("MAN");
  await expect(days.nth(6)).toContainText("SØN");
  await expect(page.locator('#managerCalendarDays [aria-current="date"]')).toHaveCount(1);
  await expect(page.locator('#managerCalendarDays [aria-current="date"]')).toHaveAttribute("data-day", "3");
  await expect(page.locator('#managerCalendarDays [aria-selected="true"]')).toHaveAttribute("data-day", "3");
  await expect(page.locator("#managerCalendarSelectedDay")).toContainText("Onsdag");
});

test("onsdag viser kronologisk trening og manglende program der arbeidet skjer", async ({ page }) => {
  await openOfficeCalendar(page);
  const events = page.locator("#managerCalendarTimeline .manager-calendar-event-button");
  await expect(events.filter({ has: page.locator("time") }).first()).toBeVisible();
  const work = page.locator('#managerCalendarTimeline [data-event-kind="work"]');
  await expect(work).toHaveCount(3);
  await expect(work.nth(0)).toHaveAttribute("data-event-id", "training-meeting");
  await expect(work.nth(1)).toHaveAttribute("data-event-id", "team-training");
  await expect(work.nth(2)).toHaveAttribute("data-event-id", "training-feedback");
  const timeline = await events.evaluateAll(nodes => nodes.map(node => ({id: node.dataset.eventId, time: node.querySelector("time")?.textContent, kind: node.dataset.eventKind})));
  expect(new Set(timeline.map(event => event.id)).size).toBe(timeline.length);
  // Delivered legacy/event mail may have a known day but no recorded time.
  // Never fabricate a timestamp just to satisfy the calendar test.
  expect(timeline.every(event => ["work", "message"].includes(event.kind) && (/^\d{2}:\d{2}$/.test(event.time) || (event.kind === "message" && event.time === "")))).toBe(true);
  expect(timeline.map(event => event.time)).toEqual(timeline.map(event => event.time).sort());
  await expect(page.locator('[data-event-id="training-meeting"]')).toContainText("09:30");
  await expect(page.locator('[data-event-id="training-meeting"]')).toContainText("Trenermøte");
  await expect(page.locator('[data-event-id="team-training"]')).toContainText("11:00");
  await expect(page.locator('[data-event-id="team-training"]')).toContainText("Treningsprogram mangler");
  await expect(page.locator('[data-event-id="team-training"]')).toContainText("Velg program");
});

test("fredag inneholder både kampforberedelse og pressearbeid", async ({ page }) => {
  await openOfficeCalendar(page);
  await page.locator('#managerCalendarDays .manager-calendar-day-button[data-day="5"]').click();
  await expect(page.locator("#managerCalendarSelectedDay")).toContainText("Fredag");
  const events = page.locator("#managerCalendarTimeline .manager-calendar-event-button");
  await expect(events).toHaveCount(2);
  await expect(events.nth(0)).toContainText("10:00");
  await expect(events.nth(0)).toContainText("Kampforberedelse");
  await expect(events.nth(1)).toContainText("13:00");
  await expect(events.nth(1)).toContainText("Pressebrief før kamp");
  await expect(page.locator('#managerCalendarTimeline [data-event-id="press-brief"]')).toContainText("Presseansvarlig");
});

test("melding åpnes i drawer og kalenderdagen blir stående", async ({ page }) => {
  await openOfficeCalendar(page);
  await page.locator('#managerCalendarDays .manager-calendar-day-button[data-day="3"]').click();
  await expect(page.locator("#managerCalendarSelectedDay")).toContainText("Onsdag");
  const message = page.locator('#managerCalendarTimeline [data-event-kind="message"]').first();
  await expect(message).toBeVisible();
  await expect(message).toContainText("Les mail");
  await message.click();
  await expect(page.locator("#managerCalendarMessageDrawer")).toBeVisible();
  await expect(page.locator("#managerLocationText")).toHaveText("Kontor · Kalender");
  await page.locator("#managerCalendarMessageDrawer .manager-calendar-drawer-close").click();
  await expect(page.locator("#managerCalendarMessageDrawer")).toBeHidden();
  await expect(page.locator('[data-tab-section="calendar"]')).toBeVisible();
  await expect(page.locator("#managerCalendarSelectedDay")).toContainText("Onsdag");
});

test("kalenderens klubbmail kan åpnes og lukkes gjentatte ganger i inbox-fasen", async ({ page }) => {
  // Seed the inbox phase before bootstrap and mode-session hydration.
  // Mutating only localStorage after startup can be overwritten by the active
  // league session, so it does not establish a valid inbox test precondition.
  await openOfficeCalendar(page);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("hgfm.teamMerits.v1") || "{}")?.clubWeekState?.phase)).toBe("inbox");
  await expect(page.locator("#managerCalendarNow")).toHaveText("Uke 3 · Tirsdag");

  await page.locator('#managerCalendarDays [data-day="2"]').click();
  const message = page.locator('#managerCalendarTimeline [data-event-id="calendar-fixture-medical"]');
  await expect(message).toBeVisible();
  await expect(message).toContainText("Registrert belastning hos testspiller");
  const drawer = page.locator("#managerCalendarMessageDrawer");
  for (let repeat = 0; repeat < 3; repeat += 1) {
    await message.click();
    await expect(drawer).toBeVisible();
    await expect(drawer.locator(".manager-club-mail")).toHaveAttribute("data-message-id", "calendar-fixture-medical");
    await expect(drawer.locator(".manager-club-mail")).toContainText("Testspilleren har registrert forhøyet belastning.");
    await drawer.locator(".manager-calendar-drawer-close").click();
    await expect(drawer).toBeHidden();
    await expect(page.locator('[data-tab-section="calendar"]')).toBeVisible();
    await expect(page.locator("#managerCalendarSelectedDay")).toContainText("Tirsdag");
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("hgfm.teamMerits.v1") || "{}")?.clubWeekState?.phase)).toBe("inbox");
  }
});

test("kalenderfooteren viser dagens neste hendelse og åpner aktuell dag", async ({ page }) => {
  await openOfficeCalendar(page);
  await expect(page.locator("manager-next-action")).toBeVisible();
  await expect(page.locator("#nextActionStrip")).toHaveAttribute("data-surface", "manager-calendar");
  await expect(page.locator("#nextActionPrimaryTag")).toHaveText("Kalender");
  await expect(page.locator("#nextActionPhase")).toHaveText("Uke 3 · Onsdag");
  await expect(page.locator("#nextActionPrimaryTitle")).toContainText("Onsdag");

  await page.locator('#managerCalendarDays .manager-calendar-day-button[data-day="5"]').click();
  await expect(page.locator('#managerCalendarDays [aria-selected="true"]')).toHaveAttribute("data-day", "5");
  await page.locator("#nextActionPrimary").click();
  await expect(page.locator('[data-tab-section="calendar"]')).toBeVisible();
  await expect(page.locator('#managerCalendarDays [aria-selected="true"]')).toHaveAttribute("data-day", "3");
});

test("Kalender beholder Kontor som hovedområde", async ({ page }) => {
  await openOfficeCalendar(page);
  await expect(page.locator('.main-nav .nav-tab[data-tab-target="dashboard"]')).toHaveAttribute("aria-selected", "true");
  await expect(page.locator('.main-nav .nav-tab[data-tab-target="dashboard"]')).toHaveClass(/is-active/);
});

test("Kalender har ingen mobil overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openOfficeCalendar(page);
  await expectNoHorizontalOverflow(page);
  await expect(page.locator("#managerCalendarDays .manager-calendar-day-button")).toHaveCount(7);
  await expect(page.locator("#managerCalendarTimeline .manager-calendar-event-button").first()).toBeVisible();
});

test("Kalender har ingen alvorlige tilgjengelighetsbrudd", async ({ page }) => {
  await openOfficeCalendar(page);
  const results = await new AxeBuilder({ page })
    .include('[data-tab-section="calendar"]')
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const serious = results.violations.filter((violation) => ["serious", "critical"].includes(violation.impact));
  expect(serious, serious.map((violation) => `${violation.id}: ${violation.help}`).join("\n")).toEqual([]);
});
