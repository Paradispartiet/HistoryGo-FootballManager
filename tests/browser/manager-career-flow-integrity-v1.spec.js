import { expect, test } from "@playwright/test";

test("preseason følger onboarding og kan ikke konsumere Club Week", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("#formationSelect option").first()).toBeAttached();
  await expect(page.locator("#onboardingScreen")).toBeVisible();
  const leagueStart = page.locator('[data-start-mode="league"]');
  await expect(leagueStart).toBeVisible();

  await leagueStart.click();
  await expect(page.locator("#onboardingClubStep")).toBeVisible();
  await expect(page.locator("#onboardingClubModeTakeover")).toBeVisible();
  await page.locator("#onboardingClubModeTakeover").click();
  await page.locator('.club-takeover-option[data-club-id="rosenborg"]').click();
  await page.locator("#onboardingCreateClub").click();

  // Klubb + grunntropp er klare, men staben mangler. Den canonicale
  // onboarding-rekkefølgen skal derfor sende manageren til Stab før Trening.
  await expect(page.locator('[data-tab-section="admin"]')).toBeVisible();
  await expect(page.locator("#managerStaffRosterV1")).toBeVisible();
  await expect(page.locator("#managerStaffRosterV1")).toHaveAttribute("data-complete", "false");
  await expect(page.locator("#availableStaffList")).toBeVisible();
  await expect(page.locator("#nextActionPrimaryTitle")).toHaveText("Velg stab");
  await expect(page.locator("#availableStaffList")).toContainText("Jonathan Hartmann");
  await expect(page.locator("#availableStaffList")).toContainText("Alexander Tettey");
  await expect(page.locator("#availableStaffList")).toContainText("Alexander Lund Hansen");
  await expect(page.locator("#availableStaffList")).not.toContainText("Prototypeprofil");

  const before = await page.evaluate(() => {
    const merits = JSON.parse(localStorage.getItem("hgfm.teamMerits.v1") || "{}");
    return {
      week: merits.clubWeekState?.week ?? null,
      phase: merits.clubWeekState?.phase ?? null,
      offPitch: merits.offPitch ?? null
    };
  });
  expect(before.week).toBe(1);
  expect(before.phase).toBe("analysis");

  // Gå frivillig til Trening før seriestart. Valget skal kunne lagres som en
  // preseason-plan, men må ikke flytte manageruka eller bruke ukeeffekten.
  await page.locator('.main-nav [role="tab"][data-tab-target="tactics"]').click();
  await page.locator('.app-subtab[data-tab-target="trening"]').click();
  await expect(page.locator('[data-tab-section="trening"]')).toBeVisible();

  await expect(page.locator("#managerTrainingDay")).toBeVisible();
  await page.locator("#trainingDayChangeProgram").click();
  await expect(page.locator("#managerTeamChoiceDrawer")).toBeVisible();
  const programButton = page.locator("#managerTeamChoiceDrawerBody .training-program-select:not([disabled])").first();
  await expect(programButton).toBeVisible();
  await programButton.click();
  await page.locator("#managerTeamChoiceDrawer .manager-team-choice-done").click();
  await expect(page.locator("#managerTeamChoiceDrawer")).toBeHidden();
  await expect(page.locator("#trainingDayProgramTitle")).not.toHaveText("Ikke valgt");

  const after = await page.evaluate(() => {
    const merits = JSON.parse(localStorage.getItem("hgfm.teamMerits.v1") || "{}");
    const program = JSON.parse(localStorage.getItem("hgfm.weeklyTrainingProgram.v1") || "null");
    return {
      week: merits.clubWeekState?.week ?? null,
      phase: merits.clubWeekState?.phase ?? null,
      offPitch: merits.offPitch ?? null,
      program
    };
  });

  expect(after.week).toBe(before.week);
  expect(after.phase).toBe(before.phase);
  expect(after.offPitch).toEqual(before.offPitch);
  expect(after.program?.programId).toBeTruthy();
  expect(after.program?.applied).toBe(false);
});

test("Rosenborg kan engasjere hele kildekorrekte 1+3+1+1-staben", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("#formationSelect option").first()).toBeAttached();
  await expect(page.locator("#onboardingScreen")).toBeVisible();
  const leagueStart = page.locator('[data-start-mode="league"]');
  await expect(leagueStart).toBeVisible();
  await leagueStart.click();
  await expect(page.locator("#onboardingClubStep")).toBeVisible();
  await expect(page.locator("#onboardingClubModeTakeover")).toBeVisible();
  await page.locator("#onboardingClubModeTakeover").click();
  await page.locator('.club-takeover-option[data-club-id="rosenborg"]').click();
  await page.locator("#onboardingCreateClub").click();

  await expect(page.locator("#availableStaffList")).toBeVisible();
  const names = [
    "Jonathan Hartmann",
    "Alexander Tettey",
    "Roger Naustan",
    "Vetle Veierød",
    "Ole Næss",
    "Alexander Lund Hansen"
  ];
  for (const name of names) {
    const picker = page.locator("#staffCandidateSelect");
    const option = picker.locator("option").filter({ hasText: name });
    await expect(option).toHaveCount(1);
    await picker.selectOption({ label: name });
    await page.locator("#availableStaffList .staff-picker-hire").click();
    await expect(picker.locator("option").filter({ hasText: name })).toHaveCount(0);
  }

  await expect(page.locator("#managerStaffRosterV1")).toHaveAttribute("data-complete", "true");
  await expect(page.locator("#managerStaffRosterV1 .staff-roster-total")).toHaveText("6/6 starterstab");
  const metric = page.locator("#adminDriftMetrics .admin-metric").filter({ hasText: "Stab engasjert" });
  await expect(metric.locator(".admin-metric-value")).toHaveText("6/6");

  const state = await page.evaluate(() => {
    const merits = JSON.parse(localStorage.getItem("hgfm.teamMerits.v1") || "{}");
    return {
      hired: merits.hiredStaffIds || [],
      week: merits.clubWeekState?.week ?? null,
      phase: merits.clubWeekState?.phase ?? null
    };
  });
  expect(state.hired).toHaveLength(6);
  expect(state.week).toBe(1);
  expect(state.phase).toBe("analysis");
});

test("Aalesund kan starte med dokumentert 5-personers starterstab", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("#formationSelect option").first()).toBeAttached();
  await expect(page.locator("#onboardingScreen")).toBeVisible();

  await page.locator('[data-start-mode="league"]').click();
  await expect(page.locator("#onboardingClubStep")).toBeVisible();
  await page.locator("#onboardingClubModeTakeover").click();
  await page.locator('.club-takeover-option[data-club-id="aalesund"]').click();
  await page.locator("#onboardingCreateClub").click();

  await expect(page.locator("#availableStaffList")).toBeVisible();
  const names = [
    "Geir Frigård",
    "Tor Hogne Aarøy",
    "Sindre Eid",
    "Fredrick Pettersen",
    "Odd Einar Hatløy"
  ];

  await expect(page.locator("#availableStaffList")).not.toContainText("Prototypeprofil");
  for (const name of names) {
    const picker = page.locator("#staffCandidateSelect");
    const option = picker.locator("option").filter({ hasText: name });
    await expect(option).toHaveCount(1);
    await picker.selectOption({ label: name });
    await page.locator("#availableStaffList .staff-picker-hire").click();
    await expect(picker.locator("option").filter({ hasText: name })).toHaveCount(0);
  }

  await expect(page.locator("#managerStaffRosterV1")).toHaveAttribute("data-complete", "true");
  await expect(page.locator("#managerStaffRosterV1 .staff-roster-total")).toHaveText("5/5 starterstab");
  await expect(page.locator("#managerStaffRosterV1")).toContainText("2/3");

  const metric = page.locator("#adminDriftMetrics .admin-metric").filter({ hasText: "Stab engasjert" });
  await expect(metric.locator(".admin-metric-value")).toHaveText("5/5");

  const state = await page.evaluate(() => {
    const merits = JSON.parse(localStorage.getItem("hgfm.teamMerits.v1") || "{}");
    return {
      hired: merits.hiredStaffIds || [],
      week: merits.clubWeekState?.week ?? null,
      phase: merits.clubWeekState?.phase ?? null
    };
  });
  expect(state.hired).toHaveLength(5);
  expect(state.week).toBe(1);
  expect(state.phase).toBe("analysis");
});

test("ingen etterkampknapp eier en skjult flerfase-løkke", async ({ page }) => {
  await page.goto("/");
  const source = await page.evaluate(() => fetch("/src/app.js").then((response) => response.text()));
  const reportStart = source.indexOf("nextWeekButton.addEventListener");
  const reportEnd = source.indexOf("card.append(nextWeekButton)", reportStart);
  const reportHandler = source.slice(reportStart, reportEnd);
  expect(reportHandler).toContain('openManagerMatchdayTarget("next_week")');
  expect(reportHandler).not.toMatch(/for\s*\(let\s+i\s*=\s*0;\s*i\s*<=?\s*CLUB_WEEK_PHASE_IDS\.length/);
});

test("treningssynk kan ikke hoppe over Analyse og Innboks", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addInitScript(() => {
    localStorage.setItem("hgfm.onboarded.v1", "1");
    localStorage.setItem("hgfm.gameStartState.v1", JSON.stringify({
      selectedMode: "league",
      activeLeagueSaveId: "flow_guard",
      clubName: "Rosenborg",
      takeoverClubId: "rosenborg",
      managerName: "Manager",
      leagueName: "Eliteserien",
      leagueSeasonStatus: "active"
    }));
  });
  await page.goto("/");
  await expect(page.locator("#onboardingScreen")).toBeHidden();

  // Regression contract: kildekoden skal ikke lenger inneholde en fase-løkke
  // som kan gå fra mandag til fredag på ett treningsvalg.
  const source = await page.evaluate(() => fetch("/src/app.js").then((response) => response.text()));
  const syncStart = source.indexOf("async function syncClubWeekPhaseToProgress()");
  const syncEnd = source.indexOf("// Kort norsk effekt-fras", syncStart);
  const syncSource = source.slice(syncStart, syncEnd);
  expect(syncSource).toContain('state.clubWeekState.phase !== allowedCurrentPhase');
  expect(syncSource).not.toMatch(/for\s*\(let\s+i\s*=\s*0;\s*i\s*<\s*CLUB_WEEK_PHASE_IDS\.length/);
});


test("ferdig kampforberedelse gjør matchday canonical", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addInitScript(() => {
    const clubs = [
      { id: "rosenborg", name: "Rosenborg", isManager: true, ground: "Lerkendal", strength: 82 },
      { id: "brann", name: "Brann", isManager: false, ground: "Brann stadion", strength: 80 },
      { id: "viking", name: "Viking", isManager: false, ground: "Lyse Arena", strength: 79 },
      { id: "molde", name: "Molde", isManager: false, ground: "Aker stadion", strength: 78 }
    ];
    const match = (id, round, homeClubId, awayClubId) => ({
      id, round, status: "scheduled", result: null, homeClubId, awayClubId
    });
    const season = {
      version: "historygo-football-manager.league-season.v3",
      competition: { id: "hg-eliteserien", mode: "league", tierId: "eliteserien", tierName: "Eliteserien", tierLevel: 1, clubCount: 4, rounds: 6, homeAndAway: true, points: { win: 3, draw: 1, loss: 0 }, version: 3 },
      tier: { id: "eliteserien", name: "Eliteserien", level: 1, clubCount: 4, groupSize: 4, rounds: 6 },
      seed: "career-flow-match-prep",
      seasonNumber: 1,
      managerClubId: "rosenborg",
      clubs,
      currentRound: 1,
      status: "active",
      fixtures: [
        { round: 1, status: "scheduled", matches: [match("flow-r1-0", 1, "rosenborg", "brann"), match("flow-r1-1", 1, "viking", "molde")] },
        { round: 2, status: "scheduled", matches: [match("flow-r2-0", 2, "viking", "rosenborg"), match("flow-r2-1", 2, "brann", "molde")] }
      ],
      completedMatchIds: []
    };
    const clubWeekState = {
      week: 1,
      phase: "match_prep",
      boardTrust: 50,
      playerMorale: 50,
      tacticalClarity: 50,
      trainingCulture: 50,
      mediaPressure: 50
    };

    localStorage.setItem("hgfm.onboarded.v1", "1");
    localStorage.setItem("hgfm.gameStartState.v1", JSON.stringify({
      selectedMode: "league",
      activeLeagueSaveId: "career_flow_match_prep",
      clubName: "Rosenborg",
      takeoverClubId: "rosenborg",
      managerName: "Manager",
      leagueName: "Eliteserien",
      leagueSeasonStatus: "active"
    }));
    localStorage.setItem("historygo-football-manager.league-season.v3", JSON.stringify(season));
    localStorage.setItem("hgfm.clubWeekState.v1", JSON.stringify(clubWeekState));
    localStorage.setItem("hgfm.weeklyTrainingFocus.v1", JSON.stringify({
      focusId: "formation_familiarity",
      week: 1,
      appliedSessionId: null
    }));
    localStorage.setItem("hgfm.modeSessions.v1", JSON.stringify({
      version: "mode-sessions.v1",
      activeMode: "league",
      sessions: {
        league: {
          leagueSeason: season,
          clubWeekState,
          opponentAnalysisPlan: {
            version: "opponent-analysis.v1",
            fixtureId: "flow-r1-0",
            opponentId: "brann",
            opponentName: "Brann",
            round: 1,
            week: 1,
            focusId: "press",
            focusLabel: "Presset deres",
            question: "Hvor starter presset?",
            hypothesis: "Behold en fri spiller bak første pressledd.",
            evidence: ["Brann presser høyt"],
            countermeasureId: "free_player",
            countermeasureLabel: "Skap en fri spiller",
            target: "system",
            targetLabel: "Systemet",
            why: "Kampforberedelsen er registrert.",
            risk: "Krever presisjon nær eget mål.",
            watch: "Se hvem som blir fri når første pressledd går."
          }
        },
        scenario: null,
        training: null,
        national: null
      }
    }));
  });

  await page.goto("/");
  await expect(page.locator("#onboardingScreen")).toBeHidden();
  await page.locator('.main-nav [role="tab"][data-tab-target="kamp"]').click();
  await expect(page.locator('[data-tab-section="kamp"]')).toBeVisible();

  const action = page.locator("#matchdayCommand .matchday-scene-action");
  await expect(action).toHaveText("Fullfør forberedelsene");
  await expect(action).toHaveAttribute("data-matchday-target", "advance_matchday");
  await action.click();

  await expect.poll(async () => page.evaluate(() => {
    const merits = JSON.parse(localStorage.getItem("hgfm.teamMerits.v1") || "{}");
    const envelope = JSON.parse(localStorage.getItem("hgfm.modeSessions.v1") || "{}");
    return {
      merits: merits.clubWeekState?.phase || null,
      session: envelope.sessions?.league?.clubWeekState?.phase || null
    };
  })).toEqual({ merits: "matchday", session: "matchday" });

  await expect(page.locator("#matchdayCommand .matchday-scene")).toHaveAttribute("data-phase", "ready");
  await expect(page.locator("#matchdayCommand .matchday-scene-action")).toHaveText("Åpne kampforberedelsen");
});


test("ukeovergang bruker ukas treningsvalg før de nullstilles", async ({ page }) => {
  await page.goto("/");
  const source = await page.evaluate(() => fetch("/src/app.js").then((response) => response.text()));
  const transitionStart = source.indexOf("async function advanceClubWeekPhaseAction()");
  const transitionEnd = source.indexOf("function ", transitionStart + 30);
  const transitionSource = source.slice(transitionStart, transitionEnd);

  const recoveryIndex = transitionSource.indexOf("applyWeeklyPlayerRecovery();");
  const clearFocusIndex = transitionSource.indexOf("state.weeklyTrainingFocus = null;");
  const clearProgramIndex = transitionSource.indexOf("state.weeklyTrainingProgram = null;");

  expect(recoveryIndex).toBeGreaterThan(-1);
  expect(clearFocusIndex).toBeGreaterThan(-1);
  expect(clearProgramIndex).toBeGreaterThan(-1);
  expect(recoveryIndex).toBeLessThan(clearFocusIndex);
  expect(recoveryIndex).toBeLessThan(clearProgramIndex);
});
