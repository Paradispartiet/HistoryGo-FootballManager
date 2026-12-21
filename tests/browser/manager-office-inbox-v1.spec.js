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
    localStorage.setItem("hgfm.teamMerits.v1", JSON.stringify({ inbox: { threads: [
      {id:"fixture-mail-a",conversationId:"fixture-injury",type:"medical",sender:"Fysioterapeuten",title:"Skade hos testspiller",body:["Testspilleren har registrert skadefravær."],deliveredSeason:1,deliveredWeek:1,deliveredDay:6,status:"read"},
      {id:"fixture-mail-b",conversationId:"fixture-injury",type:"medical",sender:"Fysioterapeuten",title:"Rehabilitering av testspiller",body:["Oppdatert fraværsstatus."],deliveredSeason:1,deliveredWeek:2,deliveredDay:1,status:"unread"},
      {id:"fixture-mail-c",type:"admin",sender:"Klubbkontoret",title:"Arkivert prøvemelding",body:["Tidligere korrespondanse."],status:"archived",deliveredWeek:1,deliveredDay:2}
    ], archivedThreadIds:["fixture-mail-c"],readThreadIds:["fixture-mail-a"] } }));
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
  await expect(page.locator("#inboxQueueList .fm-mail-row").first()).toBeAttached();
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
  await page.locator("#inboxQueueList .fm-mail-row").filter({hasText:"Rehabilitering av testspiller"}).click();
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
  expect(styles.borderColor).toMatch(/^rgba?\(/);
  expect(styles.textColor).toMatch(/^rgb\(/);
  await page.locator('.app-subtab[data-tab-target="calendar"]').click();
  await expect(page.locator('[data-tab-section="calendar"]')).toBeVisible();
  await page.locator('.app-subtab[data-tab-target="inbox"]').click();
  await expect(page.locator('[data-tab-section="inbox"]')).toBeVisible();
});


test("320–430px har kompakt meldingsliste, leseflate og fungerende tilbakeknapp", async ({ page }) => {
  for (const width of [320,390,430]) {
    await page.setViewportSize({width,height:844});
    await openOffice(page);
    await page.locator('[data-mail-folder="inbox"]').click();
    const row=page.locator("#inboxQueueList .fm-mail-row").filter({hasText:"Rehabilitering av testspiller"});
    await expect(row).toBeVisible();
    expect(await row.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    await expect(page.locator(".inbox-focus-panel")).toBeHidden();
    await expectNoHorizontalOverflow(page);
    await row.click();
    await expect(page.locator("#inboxThreadList")).toBeVisible();
    await expect(page.locator("#inboxThreadList .inbox-event-card")).toHaveCount(2);
    await expect(page.locator("#inboxQueuePanel")).toBeHidden();
    await expectNoHorizontalOverflow(page);
    await page.locator("#inboxMailboxBack").click();
    await expect(row).toBeVisible();
    await expect(page.locator("#inboxGoTraining")).toBeVisible();
  }
  await page.setViewportSize({width:768,height:1024});
  await expect(page.locator("#inboxQueuePanel")).toBeVisible();
  await expect(page.locator(".inbox-focus-panel")).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test("Innboks søker i eldre korrespondanse og skiller lesing fra arkiv", async ({page})=>{
  await openOffice(page);
  await page.locator('[data-mail-folder="unread"]').click();
  const row=page.locator("#inboxQueueList .fm-mail-row").filter({hasText:"Rehabilitering av testspiller"});
  await expect(row).toBeVisible();
  await row.click();
  await expect(page.locator("#inboxThreadList .inbox-event-card")).toHaveCount(2);
  await expect(row).toHaveCount(0);
  await page.locator('[data-mail-folder="all"]').click();
  await page.locator("#inboxMailboxToolbar input").fill("registrert skadefravær");
  await expect(row).toBeVisible();
  await row.click();
  await expect(page.locator("#inboxThreadList")).toContainText("Oppdatert fraværsstatus");
  await page.locator("#inboxMailboxToolbar input").fill("");
  await page.locator('[data-mail-folder="archive"]').click();
  await expect(page.locator("#inboxQueueList .fm-mail-row").filter({hasText:"Arkivert prøvemelding"})).toBeVisible();
  await expect(row).toHaveCount(0);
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


test("Kalenderens eksakte meldings-ID åpner riktig korrespondanse i innboksen", async ({page}) => {
  await openOffice(page);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("hgfm:open-mailbox-message", {detail:{messageId:"fixture-mail-a",source:{kind:"event"}}})));
  await expect(page.locator('[data-mail-folder="all"]')).toHaveAttribute("aria-pressed","true");
  await expect(page.locator('#inboxQueueList [data-mail-row-id="event:fixture-injury"]')).toHaveAttribute("aria-current","true");
  await expect(page.locator('#inboxThreadList [data-message-id="fixture-mail-a"]')).toContainText("Testspilleren har registrert skadefravær.");
  await expect(page.locator('#inboxThreadList [data-message-id="fixture-mail-b"]')).toContainText("Oppdatert fraværsstatus.");
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("hgfm:open-mailbox-message", {detail:{messageId:"fixture-mail-c",source:{kind:"event"}}})));
  await expect(page.locator('#inboxThreadList [data-message-id="fixture-mail-c"]')).toContainText("Tidligere korrespondanse.");
  await expect(page.locator('#inboxThreadList .inbox-choice-button')).toHaveCount(0);
});


test("Kalender og innboks bruker samme rapportleser og arkivstatus",async({page})=>{
  await openCalendarMessage(page);
  const drawer=page.locator("#managerCalendarDrawerBody .manager-club-mail");
  const id=await drawer.getAttribute("data-message-id");
  const content=await drawer.locator(".manager-club-mail-copy").innerText();
  await drawer.getByRole("button",{name:"Åpne i innboksen"}).click();
  const inbox=page.locator("#inboxThreadList .manager-club-mail").filter({has:page.locator(".manager-club-mail-copy")});
  const exact=page.locator("#inboxThreadList [data-message-id="+JSON.stringify(id)+"]");
  await expect(exact).toBeVisible();
  await expect(exact.locator(".manager-club-mail-copy")).toHaveText(content);
  await expect(exact).toHaveAttribute("data-read","true");
  await exact.getByRole("button",{name:"Arkiver",exact:true}).click();
  await expect(exact).toHaveAttribute("data-archived","true");
  await expect(exact.getByRole("button",{name:"Arkiver",exact:true})).toHaveCount(0);
});


test("Direkte åpning markerer bare den valgte hendelsesmailen som lest",async({page})=>{
  await openOffice(page);
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent("hgfm:open-mailbox-message",{detail:{messageId:"fixture-mail-a",source:{kind:"event"}}})));
  await expect(page.locator('#inboxThreadList [data-message-id="fixture-mail-b"]')).toHaveAttribute("data-read","false");
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent("hgfm:open-mailbox-message",{detail:{messageId:"fixture-mail-b",source:{kind:"event"}}})));
  await expect(page.locator('#inboxThreadList [data-message-id="fixture-mail-b"]')).toHaveAttribute("data-read","true");
  await expect(page.locator('#inboxQueueList [data-mail-row-id="event:fixture-injury"]')).toHaveAttribute("data-unread","false");
});

test("Oppfølgingsmail viser bare dokumentert tidligere korrespondanse",async({page})=>{
  await openOffice(page);
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent("hgfm:open-mailbox-message",{detail:{messageId:"fixture-mail-b",source:{kind:"event"}}})));
  const previous=page.locator('#inboxThreadList [data-message-id="fixture-mail-b"] .manager-club-mail-prior');
  await expect(previous).toHaveCount(1);
  await previous.locator("summary").click();
  await expect(previous).toContainText("Skade hos testspiller");
  await expect(previous.locator('[data-prior-message-id="fixture-mail-a"]')).toBeVisible();
  await expect(previous).not.toContainText("Arkivert prøvemelding");
  await expect(page.locator('#inboxThreadList [data-message-id="fixture-mail-a"] .manager-club-mail-prior')).toHaveCount(0);
});

 test("AHA FM-rådgivning er tilgjengelig i aktiv Innboks og kan filtreres", async ({page})=>{
  await openOffice(page);
  const brief=page.locator("#managerEvidenceHost > details");
  await expect(brief).toBeVisible();
  await brief.locator(":scope > summary").click();
  const topic=brief.getByLabel("Spør AHA FM om");
  const player=brief.getByLabel("Velg spiller");
  await expect(topic).toBeVisible();
  await topic.selectOption("tactics");
  await expect(player).toBeDisabled();
  await expect(brief.locator('[data-manager-evidence-results]')).not.toBeEmpty();
  await topic.selectOption("physical");
  await expect(player).toBeEnabled();
  await expectNoHorizontalOverflow(page);
  await page.setViewportSize({width:390,height:844});
  await expectNoHorizontalOverflow(page);
});

 test("AHA FM svarer på avgrensede fritekstspørsmål uten handling", async ({page})=>{
  await openOffice(page);
  const brief=page.locator("#managerEvidenceHost > details");
  await brief.locator(":scope > summary").click();
  const question=brief.getByLabel("Skriv spørsmål til AHA FM");
  await question.fill("Hvem bør hvile?");
  await brief.getByRole("button",{name:"Spør",exact:true}).click();
  await expect(brief.locator('[data-manager-question-results]')).toContainText("Hvem bør hvile");
  await question.fill("Vinner vi neste kamp?");
  await brief.getByRole("button",{name:"Spør",exact:true}).click();
  await expect(brief.locator('[data-manager-question-results]')).toContainText("ikke utføre handlinger");
  await expectNoHorizontalOverflow(page);
});

 test("AHA FM sammenligner hypotetisk spilletid i aktiv tropp", async ({page})=>{
  await openOffice(page);
  const brief=page.locator("#managerEvidenceHost > details");
  await brief.locator(":scope > summary").click();
  const compare=brief.locator("[data-manager-minute-comparison]");
  await compare.locator("summary").click();
  const select=compare.getByLabel("Spiller for sammenligning");
  await expect(select).toBeVisible();
  await expect(compare.locator("[data-manager-comparison-results]")).toContainText("Velg en spiller");
  const options=await select.locator("option").count();
  if(options>1){await select.selectOption({index:1});await expect(compare.locator("[data-manager-comparison-results]")).not.toBeEmpty();}
  await page.setViewportSize({width:390,height:844});
  await expectNoHorizontalOverflow(page);
});

 test("AHA FM viser beslutningshistorikk uten å endre karrieren", async ({page})=>{
  await openOffice(page);
  const brief=page.locator("#managerEvidenceHost > details");
  await brief.locator(":scope > summary").click();
  const review=brief.locator("[data-manager-decision-review]");
  await review.locator("summary").click();
  const select=review.getByLabel("Spiller for beslutningshistorikk");
  await expect(select).toBeVisible();
  await expect(review.locator("[data-manager-review-results]")).toContainText("Velg en spiller");
  const before=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
  if(await select.locator("option").count()>1){await select.selectOption({index:1});await expect(review.locator("[data-manager-review-results]")).not.toBeEmpty();}
  expect(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()))).toBe(before);
  await page.setViewportSize({width:390,height:844});await expectNoHorizontalOverflow(page);
});

 test("AHA FM helhetlig vurdering og lokal eksport endrer ikke karrieren",async({page})=>{
  await openOffice(page);
  const brief=page.locator("#managerEvidenceHost > details");await brief.locator(":scope > summary").click();
  const consult=brief.locator("[data-manager-consultation]");await consult.locator(":scope > summary").click();
  const select=consult.getByLabel("Spiller for helhetlig vurdering");
  const exportButton=consult.getByRole("button",{name:"Eksporter analysegrunnlag til lokal AHA"});
  await expect(exportButton).toBeDisabled();
  if(await select.locator("option").count()>1){
    const before=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
    await select.selectOption({index:1});
    await consult.getByLabel("Kampdose for helhetlig vurdering").selectOption("30");
    await expect(consult.locator("[data-manager-consultation-results]")).not.toBeEmpty();
    await expect(exportButton).toBeEnabled();
    const downloadPromise=page.waitForEvent("download");await exportButton.click();
    const download=await downloadPromise;expect(download.suggestedFilename()).toBe("fm-aha-consultation.json");
    expect(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()))).toBe(before);
  }
  await page.setViewportSize({width:390,height:844});await expectNoHorizontalOverflow(page);
});

 test("AHA FM lokal tilkobling krever uttrykkelig handling og nøkkel",async({page})=>{
  let attempts=0;await page.route("http://127.0.0.1:8766/**",async route=>{attempts++;await route.abort();});
  await openOffice(page);
  const brief=page.locator("#managerEvidenceHost > details");await brief.locator(":scope > summary").click();
  const consult=brief.locator("[data-manager-consultation]");await consult.locator(":scope > summary").click();
  const connection=consult.locator("[data-manager-aha-connection]");await connection.locator("summary").click();
  const send=connection.getByRole("button",{name:"Analyser lokalt"});
  await expect(send).toBeDisabled();
  const select=consult.getByLabel("Spiller for helhetlig vurdering");
  if(await select.locator("option").count()>1){
    await select.selectOption({index:1});
    await expect(send).toBeDisabled();
    const before=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
    await connection.getByLabel("Midlertidig AHA-nøkkel").fill("a".repeat(64));
    await expect(send).toBeEnabled();expect(attempts).toBe(0);
    await send.click();
    await expect(connection.locator("[data-manager-aha-results]")).toContainText("Kunne ikke bekrefte lokal AHA",{timeout:12000});
    expect(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()))).toBe(before);
  }
  await page.setViewportSize({width:390,height:844});await expectNoHorizontalOverflow(page);
});

 test("AHA FM lokal modell kan lastes og fjernes uten nettverk eller karriereendringer",async({page})=>{
  await openOffice(page);
  const brief=page.locator("#managerEvidenceHost > details");await brief.locator(":scope > summary").click();
  const consult=brief.locator("[data-manager-consultation]");await consult.locator(":scope > summary").click();
  const portable=consult.locator("[data-manager-aha-portable]");await portable.locator("summary").click();
  await expect(portable.locator("[data-manager-aha-portable-results]")).toContainText("Innebygd AHA-forskningsmodell");
  const before=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
  const weights=Buffer.alloc(2324*4);
  const fixture={format:"aha-fm-promise-portable.v1",mode:"synthetic-only",sourceCommit:"9ccec38ee72acfe50ff98f91ee3bb9138a6ebb37",arm:"relations",seed:42,steps:240,labels:["fulfilled","broken","active","expired"],architecture:[12,48,32,4],encoding:"float32-le-base64",parameters:2324,weights:weights.toString("base64")};
  await portable.getByLabel("Lokal AHA-modellfil").setInputFiles({name:"fixture.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(fixture))});
  await expect(portable.locator("[data-manager-aha-portable-results]")).toContainText("2324 parametere");
  await expect(portable.locator("[data-manager-aha-portable-results]")).toContainText("Importert forskningsmodell");
  await portable.getByRole("button",{name:"Slå av lokal modell"}).click();
  await expect(portable.locator("[data-manager-aha-portable-results]")).toContainText("Ingen lokal modell");
  await portable.getByRole("button",{name:"Bruk innebygd AHA-modell"}).click();
  await expect(portable.locator("[data-manager-aha-portable-results]")).toContainText("Innebygd AHA-forskningsmodell");
  expect(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()))).toBe(before);
  await page.setViewportSize({width:390,height:844});await expectNoHorizontalOverflow(page);
});

 test("AHA FM samtalen husker spørsmål og kan nullstilles uten lagringsendringer",async({page})=>{
  await openOffice(page);
  const brief=page.locator("#managerEvidenceHost > details");await brief.locator(":scope > summary").click();
  const question=brief.getByLabel("Skriv spørsmål til AHA FM"),submit=brief.getByRole("button",{name:"Spør",exact:true});
  const before=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
  await question.fill("Hvem bør hvile?");await submit.click();
  await question.fill("Hva bør jeg undersøke taktisk?");await submit.click();
  const turns=brief.locator("[data-manager-conversation-turn]");
  await expect(turns).toHaveCount(2);await expect(turns.first()).toContainText("Hvem bør hvile?");
  await expect(turns.last()).toContainText("Hva bør jeg undersøke taktisk?");
  await brief.getByRole("button",{name:"Ny managersamtale"}).click();
  await expect(turns).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()))).toBe(before);
  await page.setViewportSize({width:390,height:844});await expectNoHorizontalOverflow(page);
});

 test("AHA FM alternative laguttak er lesebasert og avgrenset til aktiv tropp",async({page})=>{
  await openOffice(page);
  const brief=page.locator("#managerEvidenceHost > details");await brief.locator(":scope > summary").click();
  const advisor=brief.locator("[data-manager-lineup-advisor]");await advisor.locator(":scope > summary").click();
  const slots=advisor.getByLabel("Plass for laguttakssammenligning"),candidates=advisor.getByLabel("Alternativ spiller i laguttak");
  const button=advisor.getByRole("button",{name:"Beregn alternativt laguttak"});
  await expect(button).toBeDisabled();
  const before=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
  if(await slots.locator("option").count()>1&&await candidates.locator("option").count()>1){
    await slots.selectOption({index:1});await candidates.selectOption({index:1});await expect(button).toBeEnabled();await button.click();
    await expect(advisor.locator("[data-manager-lineup-results]")).toContainText(/Lagfit|laggrunnlaget har endret seg/);
  }else await expect(advisor.locator("[data-manager-lineup-results]")).toContainText(/gyldig startellever|Ingen andre spillere/);
  expect(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()))).toBe(before);
  await page.setViewportSize({width:390,height:844});await expectNoHorizontalOverflow(page);
});

test("AHA FM strategic XI portfolio remains read only",async({page})=>{
  await openOffice(page);
  const brief=page.locator("#managerEvidenceHost > details");await brief.locator(":scope > summary").click();
  const advisor=brief.locator("[data-manager-lineup-advisor]");await advisor.locator(":scope > summary").click();
  const button=advisor.getByRole("button",{name:"Sammenlign strategiske startellevere"});
  const before=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
  if(await button.isEnabled()){
    await button.click();
    const result=advisor.locator("[data-manager-lineup-portfolio]");
    await expect(result).toContainText(/alternative startellevere kontrollert|Laggrunnlaget har endret seg|Lagmotoren kunne ikke bekrefte/);
    for(const option of await result.locator("[data-manager-portfolio-option]").all()){
      await option.locator("summary").click();await expect(option.locator("li")).toHaveCount(11);
    }
  }else await expect(button).toBeDisabled();
  expect(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()))).toBe(before);
  await page.setViewportSize({width:390,height:844});await expectNoHorizontalOverflow(page);
});

test("AHA FM opposisjonsråd bruker verifisert kampgrunnlag og skriver ikke karrieren",async({page})=>{
  // This scenario exercises the complete 10.5–12.0 advisor chain and archive lifecycle.
  test.setTimeout(120000);
  await openOffice(page);
  const before=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
  // Use the actual browser modules and canonical catalogues with a complete, isolated XI.
  await page.evaluate(async()=>{
    const {renderManagerEvidenceBrief}=await import("/src/ui/manager-office-presentation.js");
    const {calculateTeamFit}=await import("/src/football-team-fit-engine.js");
    const {buildManagerEvidence}=await import("/src/football-manager-evidence.js");
    const {createCondition}=await import("/src/football-player-condition.js");
    const {normalizeIndividualTrainingCatalogue}=await import("/src/football-individual-training.js");
    const load=async file=>(await fetch("/data/"+file)).json();
    const formation=(await load("football_formations.json")).formations.find(f=>f.id==="4-3-3");
    const tactics=(await load("football_tactics.json")).tactics;
    const tactic=tactics.find(t=>t.id==="wide_fast_433");
    const roles=(await load("football_roles.json")).roles;
    const profile=(await load("football_league_club_profiles.json")).profiles.find(p=>p.clubId==="viking");
    const preferred={GK:"sweeperkeeper",LB:"support_fullback",RB:"support_fullback",CB:"ball_playing_centre_back",DM:"balancing_six",CM:"deep_playmaker",AM:"classic_ten",WB:"wingback",LW:"wide_dribbler",RW:"inverted_winger",ST:"channel_runner"};
    const make=(id,position)=>({id,name:id,naturalPositions:[position],usablePositions:[],poorFits:[],preferredRoles:[],needs:[],likesTactics:[],dislikesTactics:[],archetypes:[],strengths:[],classHeight:85,warningWhenMisused:"",attributes:{values:{},provenance:{}}});
    const players=formation.slots.map((s,i)=>make("test-"+i,s.position));players.push(make("test-reserve","CB"));
    const lineup=Object.fromEntries(formation.slots.map((s,i)=>[s.slotId,{playerId:players[i].id,roleId:preferred[s.position]}]));
    const evaluate=next=>calculateTeamFit({lineup:next,formation,tactic,players,roles}),teamFit=evaluate(lineup);
    const conditions=players.map(p=>createCondition(p.id));
    const snapshot=buildManagerEvidence({players:players.map(p=>({playerId:p.id,name:p.name})),conditions,asOf:{season:1,week:2,day:1},inbox:{},matchInput:{teamFit,formation}});
    const fixture={fixtureId:"office-r2-0",round:2,homeAway:"away",isCurrent:true,opponent:{...profile,id:"viking",name:"Viking",isClubProfile:true}};
    const fixtures=Array.from({length:6},(_,i)=>({...fixture,fixtureId:"office-r"+(i+2)+"-0",round:i+2,isCurrent:i===0,homeAway:i%2?"home":"away"}));
    const catalogue=normalizeIndividualTrainingCatalogue(await load("football_individual_training.json"));
    let reviewContext={careerId:"isolated-test",seasonKey:"isolated-season",asOf:{season:1,week:2,day:1},
      fixtures:fixtures.map(f=>({fixtureId:f.fixtureId,round:f.round,status:"scheduled",played:false})),matchIds:[],conditions};
    let activeCoach=null;
    const getCoachBridge=()=>activeCoach?{
      career:{saveId:"isolated-test",profileId:activeCoach,revision:0,history:[]},
      context:{active:true,mode:"league",session:null,saveId:"isolated-test",fixtureId:fixture.fixtureId,fixture,season:1,week:2,phase:"analysis",analysisReady:false},
      getInputs:()=>({strategy:{snapshot,formation,lineup,tactics,allowedPlanIds:tactics.filter(t=>t.formation===formation.id).map(t=>t.id),
        currentPlanId:tactic.id,maxIntensity:100,evaluate:plan=>calculateTeamFit({lineup,formation,tactic:plan,players,roles})}})
    }:null;
    const brief=renderManagerEvidenceBrief(snapshot,{careerId:"isolated-test",lineupContext:{teamFit,evaluate,getCoachBridge,getCareerReviewContext:()=>reviewContext,opponentPlanContext:{plans:tactics,formationId:formation.id,evaluateForPlan:(plan,next)=>calculateTeamFit({lineup:next,formation,tactic:plan,players,roles}),intensityForPlan:plan=>plan.id===tactic.id?1:Math.max(0.8,Math.min(1.3,1+(plan.intensity-60)/100*0.6))},clubContext:{clubName:"Testklubb",season:1,boardExpectation:"Bygg klubbidentitet",seasonObjective:"Stabil utvikling",standing:{position:2,clubCount:8,played:1,points:3,won:1,drawn:0,lost:0,totalRounds:14}},
      opponentContext:{fixture,plan:tactic},rotationContext:{fixtures,plan:tactic,conditions,matchIntensity:1,trainingIntensity:1},developmentContext:{players,conditions,roles,catalogue,assignments:[],staffCategories:[],roleFamiliarity:{["test-reserve::"+preferred.CB]:25},matchIntensity:1,trainingIntensity:1}}});
    const host=document.querySelector("#managerEvidenceHost");host.replaceChildren(brief);host.hidden=false;
    host.addEventListener("test:select-coach",event=>{activeCoach=event.detail;});
    // Synthetic completed-match context for the isolated UI fixture, not real career progress.
    host.addEventListener("test:complete-review-period",()=>{
      const saved=JSON.parse(localStorage.getItem("fm-ai-career-review.v1:isolated-test")||"[]")[0];
      if(!saved)return;
      reviewContext={...reviewContext,asOf:{season:1,week:5,day:1},
        fixtures:reviewContext.fixtures.map(f=>saved.fixtures.some(x=>x.fixtureId===f.fixtureId)?{...f,status:"completed",played:true}:f),
        matchIds:saved.fixtures.map(f=>"test-played-"+f.fixtureId),
        conditions:conditions.map(c=>{const p=saved.players.find(x=>x.playerId===c.playerId);return p?{...c,minutesPlayed:c.minutesPlayed+p.plannedMinutes,matchesPlayed:c.matchesPlayed+p.plannedMinutes/90}:c;})};
    },{once:true});
  });
  const brief=page.locator("#managerEvidenceHost > details");await brief.locator(":scope > summary").click();
  const advisor=brief.locator("[data-manager-lineup-advisor]");await advisor.locator(":scope > summary").click();
  const button=advisor.getByRole("button",{name:"Sammenlign strategiske startellevere"});
  await expect(button).toBeEnabled();await button.click();
  const result=advisor.locator("[data-manager-lineup-portfolio]");
  const opponent=result.locator("[data-manager-opponent-portfolio]");
  await expect(opponent.locator("summary")).toHaveText("Neste motstander: Viking · Borte");
  await opponent.locator("summary").click();
  await expect(opponent).toContainText("Kampplan: Bredt og hurtig");
  await expect(opponent).toContainText("ikke observert startellever");
  const option=result.locator("[data-manager-portfolio-option]").filter({hasText:"Motstandertilpasset lag"});
  await expect(option).toHaveCount(1);await option.locator("summary").click();
  await expect(option).toContainText("Motorpoeng, ikke mål eller vinnersjanse");
  await expect(option.locator("li")).toHaveCount(11);
  const rotation=advisor.locator("[data-manager-rotation-advisor]");await rotation.locator(":scope > summary").click();
  await rotation.getByLabel("Antall kamper i rotasjonsplan").selectOption("3");
  await rotation.getByRole("button",{name:"Beregn rotasjonsplaner"}).click();
  const rotationResults=rotation.locator("[data-manager-rotation-results]");
  await expect(rotationResults).toContainText("3/3 runder med gyldig plan");
  await expect(rotationResults).toContainText("Referanse – samme XI hver kamp");
  const rotationOption=rotationResults.locator("[data-manager-rotation-option]").first();
  await rotationOption.locator(":scope > summary").click();await expect(rotationOption).toContainText("2970 planlagte spillerminutter");
  const matches=rotationOption.locator("[data-manager-rotation-match]");await expect(matches).toHaveCount(3);
  await matches.first().locator("summary").click();await expect(matches.first().locator("li")).toHaveCount(11);
  const development=brief.locator("[data-manager-development-advisor]");await development.locator(":scope > summary").click();
  await development.getByRole("button",{name:"Vurder spillerutvikling"}).click();
  const devResults=development.locator("[data-manager-development-results]");
  await expect(devResults).toContainText("1 treningsplasser");
  await development.getByLabel("Spiller i utviklingsplan").selectOption("test-reserve");
  const player=devResults.locator("[data-manager-development-player]");
  await expect(player).toContainText("rollefortrolighet 25/100");
  await expect(player).toContainText("Betinget treukersscenario");
  await expect(player).toContainText("etter 3 sammenlignbare uker");
  const strategic=brief.locator("[data-manager-strategic-advisor]");await strategic.locator(":scope > summary").click();
  await strategic.getByRole("button",{name:"Lag helhetlig strategisk vurdering"}).click();
  const strategicResults=strategic.locator("[data-manager-strategic-results]");
  await expect(strategicResults).toContainText("2970 planlagte spillerminutter");
  const coupled=strategicResults.locator("[data-manager-coupled-campaign]");await coupled.locator(":scope > summary").click();
  await expect(coupled).toContainText("3/3 sammenlignbare runder");
  await expect(coupled).toContainText("Kun eksisterende trening");
  await expect(coupled).toContainText("Med ekstra forslag");
  const adaptive=strategicResults.locator("[data-manager-adaptive-campaign]");await adaptive.locator(":scope > summary").click();
  await adaptive.getByRole("button",{name:"Beregn dynamisk laguttak"}).click();
  const adaptiveResults=adaptive.locator("[data-manager-adaptive-results]");
  await expect(adaptiveResults).toContainText("3/3 sammenlignbare runder");
  const rounds=adaptiveResults.locator("[data-manager-adaptive-round]");await expect(rounds).toHaveCount(3);
  await rounds.first().locator(":scope > summary").click();await expect(rounds.first().locator("li")).toHaveCount(11);
  const season=strategicResults.locator("[data-manager-season-planning]");await season.locator(":scope > summary").click();
  await season.getByLabel("Sesongplanens antall runder").selectOption("6");
  await season.getByRole("button",{name:"Beregn sesongplan"}).click();
  const seasonResults=season.locator("[data-manager-season-results]");
  await expect(seasonResults).toContainText("6/6 sammenlignbare runder");
  const phases=seasonResults.locator("[data-manager-season-phase]");await expect(phases).toHaveCount(2);
  await phases.first().locator(":scope > summary").click();await expect(phases.first()).toContainText("2970 spillerminutter");
  await seasonResults.getByRole("button",{name:"Lagre råd for karriereevaluering"}).click();
  await expect(seasonResults).toContainText("Rådet er lagret lokalt");
  const careerReview=brief.locator("[data-manager-career-review]");await careerReview.locator(":scope > summary").click();
  const checkpoint=careerReview.locator("[data-manager-career-checkpoints] > details");await expect(checkpoint).toHaveCount(1);
  await checkpoint.locator(":scope > summary").click();await checkpoint.getByRole("button",{name:"Evaluer registrert kampbruk"}).click();
  await expect(checkpoint).toContainText("0/3 planlagte kamper registrert");
  const exp=brief.locator("[data-manager-experience-advisor]");await exp.locator(":scope > summary").click();
  await expect(exp).toContainText("Ingen beholdte erfaringer");
  await exp.getByRole("button",{name:"Sammenlign laguttak med og uten erfaring"}).click();
  await expect(exp).toContainText("Ingen sammenlignbar lagret erfaring");
  const unified=brief.locator("[data-manager-unified-advisor]");await unified.locator(":scope > summary").click();
  await unified.getByLabel("AI-managerens klubbprioritet").selectOption("development");
  await unified.getByLabel("AI-managerens antall runder").selectOption("4");
  await unified.getByRole("button",{name:"Beregn samlet managerplan"}).click();
  const unifiedResults=unified.locator("[data-manager-unified-results]");
  await expect(unifiedResults).toContainText("4/4 gjennomførbare runder · 3960 planlagte minutter");
  await expect(unifiedResults).toContainText("Manuell manager");
  await expect(unifiedResults.locator("[data-manager-unified-round]")).toHaveCount(4);
  await expect(unifiedResults.getByRole("button",{name:"Lagre råd for karriereevaluering"})).toHaveCount(1);
  for(const [id,name] of [["knutsen-glimt","Kjetil Knutsen AI"],["eggen-rbk-1990s","Nils Arne Eggen AI"]]){
    await page.evaluate(profile=>document.querySelector("#managerEvidenceHost").dispatchEvent(new CustomEvent("test:select-coach",{detail:profile})),id);
    await unified.getByRole("button",{name:"Beregn samlet managerplan"}).click();
    await expect(unifiedResults).toContainText(name);
    await expect(unifiedResults).toContainText("strategy · ");
    await expect(unifiedResults).not.toContainText("Trenerforslaget kunne ikke beregnes.");
    await expect(unifiedResults.locator("[data-manager-unified-round]")).toHaveCount(4);
  }
  const earlyClub=brief.locator("[data-manager-club-strategy]");await earlyClub.locator(":scope > summary").click();
  await earlyClub.getByLabel("Klubbens strategiske prioritering").selectOption("development");
  await earlyClub.getByLabel("Klubbstrategiens antall runder").selectOption("4");
  await earlyClub.getByRole("button",{name:"Beregn klubbstrategi"}).click();
  await earlyClub.getByRole("button",{name:"Behold strategisk preferanse"}).click();
  await expect(earlyClub).toContainText("Strategisk preferanse lagret.");
  const memoryPanel=brief.locator("[data-manager-career-memory]");await memoryPanel.locator(":scope > summary").click();
  await expect(memoryPanel).toContainText("1 av 32 arkivplasser brukt");
  await expect(memoryPanel).toContainText("Bredere kampbruk: 1 valgte prioriteringer");
  await earlyClub.locator(":scope > summary").click();
  await page.evaluate(()=>document.querySelector("#managerEvidenceHost").dispatchEvent(new Event("test:complete-review-period")));
  await checkpoint.getByRole("button",{name:"Evaluer registrert kampbruk"}).click();
  await expect(checkpoint).toContainText("2970 planlagte / 2970 registrerte minutter");
  await expect(exp).toContainText("Ingen beholdte erfaringer");
  await checkpoint.getByRole("button",{name:"Behold evalueringen som erfaring"}).click();
  await expect(checkpoint).toContainText("Erfaring lagret lokalt");
  await expect(exp).toContainText("1 sammenlignbare erfaringer");
  await checkpoint.getByRole("button",{name:"Fjern dette kontrollpunktet"}).click();await expect(careerReview).toContainText("Ingen lagrede kontrollpunkter");
  await expect(exp).toContainText("1 sammenlignbare erfaringer");
  await exp.getByRole("button",{name:"Arkiver erfaring i karrierehukommelsen"}).click();
  await expect(exp).toContainText("Erfaring arkivert.");
  await expect(memoryPanel).toContainText("2 av 32 arkivplasser brukt");
  const selfReview=memoryPanel.locator("[data-manager-strategic-self-review]");
  await selfReview.locator(":scope > summary").click();
  await expect(selfReview).toContainText("1 evaluerte kampperioder");
  await expect(selfReview).toContainText("Samlet absolutt avvik: 0 min");
  await expect(selfReview).toContainText("For lite aktivt grunnlag");
  await expect(selfReview.getByRole("button",{name:"Beregn ny plan for to kamper"})).toHaveCount(0);
  await exp.getByRole("button",{name:"Fjern erfaring"}).click();await expect(exp).toContainText("Ingen beholdte erfaringer");
  const club=brief.locator("[data-manager-club-strategy]");await club.locator(":scope > summary").click();
  await expect(club).toContainText("Bygg klubbidentitet");
  await club.getByLabel("Klubbens strategiske prioritering").selectOption("sustainability");
  await club.getByLabel("Klubbstrategiens antall runder").selectOption("4");
  await club.getByRole("button",{name:"Beregn klubbstrategi"}).click();
  const clubResults=club.locator("[data-manager-club-strategy-results]");
  await expect(clubResults).toContainText("Faktisk tabellstatus: 2/8 · 3 poeng etter 1 kamper.");
  await expect(clubResults).toContainText("4/4 sammenlignbare runder");
  const opponentSeason=brief.locator("[data-manager-opponent-season]");await opponentSeason.locator(":scope > summary").click();
  await opponentSeason.getByLabel("Motstanderstrategiens antall runder").selectOption("4");
  await opponentSeason.getByRole("button",{name:"Beregn motstanderstrategi"}).click();
  const opponentResults=opponentSeason.locator("[data-manager-opponent-season-results]");
  await expect(opponentResults).toContainText("4/4 sammenlignbare runder");
  await expect(opponentResults.locator("[data-manager-opponent-season-round]")).toHaveCount(4);
  await opponentResults.locator("[data-manager-opponent-season-round]").first().locator(":scope > summary").click();
  await expect(opponentResults).toContainText("Samme XI: motstanderfordel");
  const memorySeason=memoryPanel.locator("[data-manager-career-memory-season]");await memorySeason.locator(":scope > summary").click();
  await expect(memorySeason).toContainText("2970 planlagte / 2970 registrerte minutter");
  await memorySeason.getByRole("button",{name:"Fjern arkivoppføring"}).first().click();
  await expect(memoryPanel).toContainText("1 av 32 arkivplasser brukt");
  await memorySeason.locator(":scope > summary").click();
  await memorySeason.getByRole("button",{name:"Fjern arkivoppføring"}).click();
  await expect(memoryPanel).toContainText("Ingen arkiverte oppføringer.");
  expect(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()))).toBe(before);
  await page.setViewportSize({width:390,height:844});await expectNoHorizontalOverflow(page);
});
