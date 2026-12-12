import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

function seededSeason() {
  const clubs = [
    { id: "rosenborg", name: "Rosenborg", isManager: true, ground: "Lerkendal", strength: 82 },
    { id: "brann", name: "Brann", isManager: false, ground: "Brann stadion", strength: 80 },
    { id: "viking", name: "Viking", isManager: false, ground: "Lyse Arena", strength: 79 },
    { id: "molde", name: "Molde", isManager: false, ground: "Aker stadion", strength: 78 }
  ];
  const round = (number, matches, completed = false) => ({
    round: number,
    status: completed ? "completed" : "scheduled",
    matches: matches.map((match, index) => ({
      id: `office-r${number}-${index}`,
      round: number,
      status: completed ? "completed" : "scheduled",
      result: completed ? match.result : null,
      homeClubId: match.home,
      awayClubId: match.away
    }))
  });

  return {
    version: "historygo-football-manager.league-season.v3",
    competition: {
      id: "hg-eliteserien",
      mode: "league",
      tierId: "eliteserien",
      tierName: "Eliteserien",
      tierLevel: 1,
      clubCount: 4,
      rounds: 6,
      homeAndAway: true,
      points: { win: 3, draw: 1, loss: 0 },
      version: 3
    },
    tier: { id: "eliteserien", name: "Eliteserien", level: 1, clubCount: 4, groupSize: 4, rounds: 6 },
    seed: "manager-office-inbox-scene",
    seasonNumber: 1,
    managerClubId: "rosenborg",
    clubs,
    currentRound: 2,
    status: "active",
    fixtures: [
      round(1, [
        { home: "rosenborg", away: "brann", result: { homeGoals: 2, awayGoals: 0 } },
        { home: "viking", away: "molde", result: { homeGoals: 1, awayGoals: 1 } }
      ], true),
      round(2, [{ home: "viking", away: "rosenborg" }, { home: "brann", away: "molde" }]),
      round(3, [{ home: "rosenborg", away: "molde" }, { home: "brann", away: "viking" }]),
      round(4, [{ home: "brann", away: "rosenborg" }, { home: "molde", away: "viking" }]),
      round(5, [{ home: "rosenborg", away: "viking" }, { home: "molde", away: "brann" }]),
      round(6, [{ home: "molde", away: "rosenborg" }, { home: "viking", away: "brann" }])
    ],
    completedMatchIds: ["office-r1-0", "office-r1-1"],
    createdFrom: "browser office and inbox scene"
  };
}

async function openOffice(page) {
  await page.locator('.main-nav [role="tab"][data-tab-target="dashboard"]').click();
  await expect(page.locator('[data-tab-section="inbox"]')).toBeVisible();
  await expect(page.locator("#managerLocationText")).toHaveText("Kontor · Innboks");
}

async function openCalendarMessage(page) {
  await openOffice(page);
  await page.locator('.app-subtab[data-tab-target="calendar"]').click();
  await expect(page.locator('[data-tab-section="calendar"]')).toBeVisible();
  await page.locator('#managerCalendarDays .manager-calendar-day-button[data-day="1"]').click();
  await expect(page.locator("#managerCalendarSelectedDay")).toContainText("Mandag");
  const message = page.locator('#managerCalendarTimeline [data-event-kind="message"]').first();
  await expect(message).toBeVisible();
  await message.click();
  await expect(page.locator("#managerCalendarMessageDrawer")).toBeVisible();
}

async function expectNoHorizontalOverflow(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((season) => {
    localStorage.setItem("hgfm.onboarded.v1", "1");
    localStorage.setItem("hgfm.gameStartState.v1", JSON.stringify({
      selectedMode: "league",
      activeLeagueSaveId: "office_inbox_scene_v1",
      clubName: "Rosenborg",
      takeoverClubId: "rosenborg",
      managerName: "Manager",
      leagueName: "Eliteserien",
      leagueSeasonStatus: "active",
      boardExpectation: "Øvre halvdel"
    }));
    localStorage.setItem("historygo-football-manager.league-season.v3", JSON.stringify(season));
  }, seededSeason());
  await page.goto("/");
  await expect(page.locator("#formationSelect option").first()).toBeAttached();
  await expect(page.locator("#onboardingScreen")).toBeHidden();
  await expect(page.locator('.app-subtab[data-tab-target="calendar"]')).toBeAttached();
});

test("Kontor åpner Innboks som første fane, deretter Kalender", async ({ page }) => {
  await openOffice(page);
  await expect(page.locator('.app-subtab[data-tab-target="dashboard"]')).toBeHidden();
  await expect(page.locator('.app-subtab[data-tab-target="inbox"]')).toBeVisible();
  await expect(page.locator('.app-subtab[data-tab-target="officeHelp"]')).toBeHidden();
  await expect(page.locator('.app-subtab[data-tab-target="board"]')).toHaveText("Klubben");
  const officeTabs = page.locator('.app-subnav .app-subtab[data-subnav-parent="dashboard"]:visible');
  await expect(officeTabs.nth(0)).toHaveAttribute("data-tab-target", "inbox");
  await expect(officeTabs.nth(1)).toHaveAttribute("data-tab-target", "calendar");
  await expect(page.locator("#officeCommandPanel")).toBeHidden();
});

test("innboksmotoren beholder fokus og kø som intern meldingskilde", async ({ page }) => {
  await openOffice(page);
  await expect(page.locator("#inboxFocusTitle")).not.toBeEmpty();
  await expect(page.locator("#inboxThreadList")).toBeAttached();
  await expect(page.locator("#inboxQueueList")).toBeAttached();
  await expect(page.locator("#inboxSignalUnread")).toBeAttached();
  await expect(page.locator("#inboxSignalReplies")).toBeAttached();
  await expect(page.locator('[data-tab-section="inbox"]')).toBeVisible();
});

test("melding åpnes fra kalenderen i drawer med eksakt klubbmail", async ({ page }) => {
  await expect(page.locator("#inboxThreadList .inbox-thread-card, #inboxQueueList .inbox-thread-card").first()).toBeAttached();
  await openCalendarMessage(page);
  await expect(page.locator("#managerLocationText")).toHaveText("Kontor · Kalender");
  await expect(page.locator("#managerCalendarDrawerBody .manager-club-mail")).toHaveCount(1);
  const eventId = await page.locator('#managerCalendarTimeline [data-event-kind="message"]').first().getAttribute("data-event-id");
  await expect(page.locator("#managerCalendarDrawerBody .manager-club-mail")).toHaveAttribute("data-message-id", eventId || "");
  await expect(page.locator("#managerCalendarDrawerTitle")).not.toBeEmpty();
});

test("lukking av melding returnerer til samme kalenderdag", async ({ page }) => {
  await openCalendarMessage(page);
  await page.locator("#managerCalendarMessageDrawer .manager-calendar-drawer-close").click();
  await expect(page.locator("#managerCalendarMessageDrawer")).toBeHidden();
  await expect(page.locator('[data-tab-section="calendar"]')).toBeVisible();
  await expect(page.locator("#managerCalendarSelectedDay")).toContainText("Mandag");
  await expect(page.locator("#managerLocationText")).toHaveText("Kontor · Kalender");
});

test("kalenderens treningshendelse går direkte til trening", async ({ page }) => {
  await openOffice(page);
  await page.locator('.app-subtab[data-tab-target="calendar"]').click();
  await page.locator('#managerCalendarDays .manager-calendar-day-button[data-day="3"]').click();
  await page.locator('#managerCalendarTimeline [data-event-id="team-training"]').click();
  await expect(page.locator('[data-tab-section="trening"]')).toBeVisible();
});

test("Kontor, Kalender og meldingsdrawer har ingen mobil overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openOffice(page);
  await expectNoHorizontalOverflow(page);
  await openCalendarMessage(page);
  await expectNoHorizontalOverflow(page);
});

test("Kalender og meldingsdrawer har ingen alvorlige tilgjengelighetsbrudd", async ({ page }) => {
  await openCalendarMessage(page);
  const results = await new AxeBuilder({ page })
    .include('[data-tab-section="calendar"]')
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const serious = results.violations.filter((violation) => ["serious", "critical"].includes(violation.impact));
  expect(serious, serious.map((violation) => `${violation.id}: ${violation.help}`).join("\n")).toEqual([]);
});

test("Innboks har diskrete skillelinjer uten innrammede kort", async ({ page }) => {
  await openOffice(page);
  const card = page.locator("#inboxThreadList .inbox-thread-card, #inboxThreadList .message-card").first();
  await expect(card).toBeVisible();
  const styles = await card.evaluate((node) => {
    const border = getComputedStyle(node);
    const title = node.querySelector(".inbox-thread-latest-title, .inbox-event-title, h3") || node;
    return {
      topWidth: border.borderTopWidth,
      bottomWidth: border.borderBottomWidth,
      borderColor: border.borderBottomColor,
      textColor: getComputedStyle(title).color
    };
  });
  expect(styles.topWidth).toBe("0px");
  expect(styles.bottomWidth).toBe("1px");
  expect(styles.borderColor).toMatch(/^rgba?\\(/);
  expect(styles.textColor).toMatch(/^rgb\\(/);
  await page.locator('.app-subtab[data-tab-target="calendar"]').click();
  await expect(page.locator('[data-tab-section="calendar"]')).toBeVisible();
  await page.locator('.app-subtab[data-tab-target="inbox"]').click();
  await expect(page.locator('[data-tab-section="inbox"]')).toBeVisible();
});


test("320–430px gir tettere Kontor-kort uten å skjule innboks, valg eller navigasjon", async ({ page }) => {
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await openOffice(page);
    const hero = page.locator(".dept-inbox .inbox-command-hero");
    const focus = page.locator(".dept-inbox .inbox-focus-panel");
    const briefing = page.locator(".dept-inbox .inbox-briefing-panel");
    const actions = briefing.locator(".inbox-briefing-actions button");
    await expect(hero).toBeVisible();
    await expect(focus).toBeVisible();
    await expect(briefing).toBeVisible();
    await expect(actions).toHaveCount(2);
    await expect(page.locator("#inboxThreadList .inbox-thread-card, #inboxThreadList .message-card").first()).toBeVisible();

    const metrics = await page.evaluate(() => {
      const root = document.querySelector(".dept-inbox");
      const hero = root.querySelector(".inbox-command-hero");
      const focus = root.querySelector(".inbox-focus-panel");
      const briefing = root.querySelector(".inbox-briefing-panel");
      const toggles = [...root.querySelectorAll(".inbox-thread-toggle")];
      const actions = [...briefing.querySelectorAll(".inbox-briefing-actions button")];
      const queue = root.querySelector(".inbox-queue-panel");
      const queueToggle = queue.querySelector(".inbox-thread-toggle");
      return {
        heroDisplay: getComputedStyle(hero).display,
        heroPadding: parseFloat(getComputedStyle(hero).paddingTop),
        focusPadding: parseFloat(getComputedStyle(focus).paddingTop),
        focusGap: parseFloat(getComputedStyle(focus).rowGap),
        briefingPadding: parseFloat(getComputedStyle(briefing).paddingTop),
        statColumns: getComputedStyle(briefing.querySelector(".inbox-inline-stats")).gridTemplateColumns,
        metricCount: briefing.querySelectorAll(".inbox-inline-stats > div").length,
        actionHeights: actions.map((button) => button.getBoundingClientRect().height),
        actionWidths: actions.map((button) => button.getBoundingClientRect().width),
        threadButtons: toggles.filter((button) => button.getClientRects().length > 0).map((button) => ({ height: button.getBoundingClientRect().height, label: button.textContent.trim() })),
        queueMinHeight: queueToggle ? parseFloat(getComputedStyle(queueToggle).minHeight) : null,
        ledeVisible: hero.querySelector(".dept-hero-lede").getBoundingClientRect().height > 0,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    });
    expect(metrics.heroDisplay, `header grid at ${width}px`).toBe("grid");
    // 10–12 px is still substantially tighter than the original 16 px mobile padding.
    expect(metrics.heroPadding, `header padding at ${width}px`).toBeLessThanOrEqual(12);
    expect(metrics.focusPadding, `focus padding at ${width}px`).toBeLessThanOrEqual(12);
    expect(metrics.briefingPadding, `briefing padding at ${width}px`).toBeLessThanOrEqual(12);
    expect(metrics.focusGap, `focus spacing at ${width}px`).toBeLessThanOrEqual(10);
    expect(metrics.metricCount).toBe(2);
    expect(metrics.actionHeights.every((height) => height >= 44), `touch targets at ${width}px`).toBe(true);
    expect(metrics.actionWidths.every((buttonWidth) => buttonWidth >= 100), `button readability at ${width}px`).toBe(true);
    expect(metrics.threadButtons.length, `visible threads at ${width}px`).toBeGreaterThan(0);
    expect(metrics.threadButtons.every((button) => button.height >= 44 && button.label.length > 0)).toBe(true);
    if (metrics.queueMinHeight !== null) expect(metrics.queueMinHeight).toBeLessThanOrEqual(44);
    expect(metrics.ledeVisible, `description is not hidden at ${width}px`).toBe(true);
    expect(metrics.overflow, `no horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);

    // The existing real navigation remains actionable, not just visible.
    await actions.first().click();
    await expect(page.locator('[data-tab-section="trening"]')).toBeVisible();
  }

  await page.setViewportSize({ width: 768, height: 1024 });
  await openOffice(page);
  const desktopPadding = await page.locator(".dept-inbox .inbox-focus-panel")
    .evaluate((node) => parseFloat(getComputedStyle(node).paddingTop));
  expect(desktopPadding, "tablet layout retains its original room").toBeGreaterThanOrEqual(16);
  await expectNoHorizontalOverflow(page);
});


test("320–430px beholder kompakt Kalender og todelt Stab med synlige valg", async ({ page }) => {
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await openOffice(page);
    await page.locator('.app-subtab[data-tab-target="calendar"]').click();
    await expect(page.locator('[data-tab-section="calendar"]')).toBeVisible();
    await expect(page.locator(".manager-calendar-head")).toBeVisible();
    await expect(page.locator("#managerCalendarDays .manager-calendar-day-button")).toHaveCount(7);

    const calendar = await page.evaluate(() => {
      const head = document.querySelector(".manager-calendar-head");
      const days = [...document.querySelectorAll("#managerCalendarDays .manager-calendar-day-button")];
      const now = head.querySelector(".manager-calendar-now");
      return {
        display: getComputedStyle(head).display,
        topPadding: parseFloat(getComputedStyle(head).paddingTop),
        nowVisible: now.getBoundingClientRect().height > 0,
        dayHeights: days.map((day) => day.getBoundingClientRect().height),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    });
    expect(calendar.display, `calendar header at ${width}px`).toBe("grid");
    expect(calendar.topPadding, `calendar header padding at ${width}px`).toBeLessThanOrEqual(12);
    expect(calendar.nowVisible, `current week visible at ${width}px`).toBe(true);
    expect(calendar.dayHeights.every((height) => height >= 44), `calendar day touch targets at ${width}px`).toBe(true);
    expect(calendar.overflow, `calendar horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);

    await page.locator('#managerCalendarDays .manager-calendar-day-button[data-day="1"]').click();
    await expect(page.locator("#managerCalendarSelectedDay")).toContainText("Mandag");
    await page.locator('#managerCalendarTimeline [data-event-kind="message"]').first().click();
    const close = page.locator("#managerCalendarMessageDrawer .manager-calendar-drawer-close");
    await expect(close).toBeVisible();
    const closeHeight = await close.evaluate((button) => button.getBoundingClientRect().height);
    expect(closeHeight, `drawer close touch target at ${width}px`).toBeGreaterThanOrEqual(44);
    await expectNoHorizontalOverflow(page);
    await close.click();
    await expect(page.locator("#managerCalendarMessageDrawer")).toBeHidden();

    await page.locator('.app-subtab[data-tab-target="admin"]').click();
    await expect(page.locator('[data-tab-section="admin"]')).toBeVisible();
    await expect(page.locator(".staff-workspace-header")).toBeVisible();
    await expect(page.locator(".staff-role-grid")).toBeVisible();
    const staff = await page.evaluate(() => {
      const header = document.querySelector(".staff-workspace-header");
      const roles = document.querySelector(".staff-role-grid");
      const roster = document.querySelector(".manager-staff-roster-v1");
      const summaries = [...document.querySelectorAll(".staff-workspace-fold > summary")];
      const actions = [...document.querySelectorAll(".staff-candidate-list .unlock-card-action")];
      return {
        headerWrap: getComputedStyle(header).flexWrap,
        roleColumns: getComputedStyle(roles).gridTemplateColumns.split(" ").length,
        rosterPadding: parseFloat(getComputedStyle(roster).paddingTop),
        summaryHeights: summaries.map((summary) => summary.getBoundingClientRect().height),
        actionHeights: actions.map((button) => button.getBoundingClientRect().height),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    });
    expect(staff.headerWrap, `staff header wrap at ${width}px`).toBe("nowrap");
    expect(staff.roleColumns, `two staff roles per row at ${width}px`).toBe(2);
    expect(staff.rosterPadding, `staff roster padding at ${width}px`).toBeLessThanOrEqual(10);
    expect(staff.summaryHeights.every((height) => height >= 44), `staff details targets at ${width}px`).toBe(true);
    expect(staff.actionHeights.every((height) => height >= 44), `recruitment targets at ${width}px`).toBe(true);
    expect(staff.overflow, `staff horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);
  }

  await page.setViewportSize({ width: 1024, height: 900 });
  await openOffice(page);
  await page.locator('.app-subtab[data-tab-target="admin"]').click();
  await expect(page.locator('[data-tab-section="admin"]')).toBeVisible();
  const wideRoles = await page.locator(".staff-role-grid")
    .evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(" ").length);
  expect(wideRoles, "desktop retains four staff roles per row").toBe(4);
  await expectNoHorizontalOverflow(page);
});


test("mobilflyt Kontor → Trening → Oppstilling → Kampdag uten bortgjemte handlinger", async ({ page }) => {
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await openOffice(page);
    await expectNoHorizontalOverflow(page);

    // The actionable recommendation in the office goes directly to Training.
    await page.locator("#inboxGoTraining").click();
    await expect(page.locator('[data-tab-section="trening"]')).toBeVisible();
    const trainingHead = page.locator(".manager-training-day .training-day-head");
    await expect(trainingHead).toBeVisible();
    const trainingMetrics = await trainingHead.evaluate((head) => {
      const week = head.querySelector(".training-day-clock");
      const back = head.querySelector(".training-day-calendar-link");
      return {
        layout: getComputedStyle(head).display,
        topPadding: parseFloat(getComputedStyle(head).paddingTop),
        weekVisible: Boolean(week && week.getBoundingClientRect().height > 0),
        calendarLinkHeight: back ? back.getBoundingClientRect().height : 0
      };
    });
    expect(trainingMetrics.layout, `training header layout at ${width}px`).toBe("grid");
    expect(trainingMetrics.topPadding, `training header padding at ${width}px`).toBeLessThanOrEqual(12);
    expect(trainingMetrics.weekVisible, `training week at ${width}px`).toBe(true);
    expect(trainingMetrics.calendarLinkHeight, `training calendar target at ${width}px`).toBeGreaterThanOrEqual(44);
    await expectNoHorizontalOverflow(page);

    // Tactics stays in Lag and must not silently reset the selected mode.
    const lineupTab = page.locator('.app-subtab[data-tab-target="tactics"]');
    await expect(lineupTab).toBeVisible();
    expect(await lineupTab.evaluate((node) => node.getBoundingClientRect().height),
      `lineup tab target at ${width}px`).toBeGreaterThanOrEqual(44);
    await lineupTab.click();
    await expect(page.locator('[data-tab-section="tactics"]')).toBeVisible();
    await expect(page.locator("#formationSelect option").first()).toBeAttached();
    await expectNoHorizontalOverflow(page);

    // Kampdag is a direct primary-navigation destination, not an extra modal.
    const matchTab = page.locator('.main-nav [role="tab"][data-tab-target="kamp"]');
    await expect(matchTab).toBeVisible();
    await matchTab.click();
    await expect(page.locator('[data-tab-section="kamp"]')).toBeVisible();
    const sceneHead = page.locator(".matchday-scene-head");
    await expect(sceneHead).toBeVisible();
    const matchMetrics = await page.evaluate(() => {
      const head = document.querySelector(".matchday-scene-head");
      const status = head.querySelector(".matchday-scene-status");
      const action = document.querySelector(".matchday-scene-action");
      return {
        layout: getComputedStyle(head).display,
        statusVisible: Boolean(status && status.getBoundingClientRect().height > 0),
        actionHeight: action ? action.getBoundingClientRect().height : null
      };
    });
    expect(matchMetrics.layout, `matchday header layout at ${width}px`).toBe("grid");
    expect(matchMetrics.statusVisible, `matchday status at ${width}px`).toBe(true);
    if (matchMetrics.actionHeight !== null) {
      expect(matchMetrics.actionHeight, `matchday action at ${width}px`).toBeGreaterThanOrEqual(44);
    }
    await expectNoHorizontalOverflow(page);

    await openOffice(page);
    await expect(page.locator('[data-tab-section="inbox"]')).toBeVisible();
    await expectNoHorizontalOverflow(page);
  }
});
