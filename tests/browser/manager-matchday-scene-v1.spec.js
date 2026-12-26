import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

function seededSeason(isBrannPilot) {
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
      id: `matchday-r${number}-${index}`,
      round: number,
      status: completed ? "completed" : "scheduled",
      result: completed ? match.result : null,
      homeClubId: match.home,
      awayClubId: match.away
    }))
  });
  return {
    version: "historygo-football-manager.league-season.v3",
    competition: { id: "hg-eliteserien", mode: "league", tierId: "eliteserien", tierName: "Eliteserien", tierLevel: 1, clubCount: 4, rounds: 6, homeAndAway: true, points: { win: 3, draw: 1, loss: 0 }, version: 3 },
    tier: { id: "eliteserien", name: "Eliteserien", level: 1, clubCount: 4, groupSize: 4, rounds: 6 },
    seed: "manager-matchday-scene-v1",
    seasonNumber: 1,
    managerClubId: "rosenborg",
    clubs,
    currentRound: 2,
    status: "active",
    fixtures: [
      isBrannPilot
        ? round(1, [{ home: "viking", away: "rosenborg", result: { homeGoals: 0, awayGoals: 2 } }, { home: "brann", away: "molde", result: { homeGoals: 1, awayGoals: 1 } }], true)
        : round(1, [{ home: "rosenborg", away: "brann", result: { homeGoals: 2, awayGoals: 0 } }, { home: "viking", away: "molde", result: { homeGoals: 1, awayGoals: 1 } }], true),
      isBrannPilot
        ? round(2, [{ home: "rosenborg", away: "brann" }, { home: "viking", away: "molde" }])
        : round(2, [{ home: "viking", away: "rosenborg" }, { home: "brann", away: "molde" }]),
      round(3, [{ home: "rosenborg", away: "molde" }, { home: "brann", away: "viking" }]),
      round(4, [{ home: "brann", away: "rosenborg" }, { home: "molde", away: "viking" }]),
      round(5, [{ home: "rosenborg", away: "viking" }, { home: "molde", away: "brann" }]),
      round(6, [{ home: "molde", away: "rosenborg" }, { home: "viking", away: "brann" }])
    ],
    completedMatchIds: ["matchday-r1-0", "matchday-r1-1"],
    createdFrom: "browser matchday scene v1"
  };
}

async function openMatchday(page) {
  await page.locator('.main-nav [role="tab"][data-tab-target="kamp"]').click();
  await expect(page.locator('[data-tab-section="kamp"]')).toBeVisible();
  await expect(page.locator("#matchdayCommandPanel")).toBeVisible();
}

async function expectNoHorizontalOverflow(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

// A period may reach its pause while Playwright is interacting with the live UI.
 // Never skip a manager decision; only use the skip control when the period is still playing.
async function reachManagerPause(result) {
  const choice=result.locator(".matchday-event-card .matchday-decision-button").first();
  const skip=result.getByRole("button",{name:"Hopp til pausen",exact:true});
  await expect.poll(async()=>await choice.isEnabled()||await skip.isVisible()).toBe(true);
  if(!(await choice.isEnabled())){
    try{await skip.click({timeout:4000});}
    catch(error){if(!(await choice.isEnabled()))throw error;}
  }
  await expect(choice).toBeEnabled();
}
async function prepareAndOpenPreMatch(page) {
  await openMatchday(page);
  const play = page.locator("#playMatchdayButton");
  await expect(play).toBeEnabled();
  const scene = page.locator("#matchdayCommand .matchday-scene");
  await expect(scene).toHaveAttribute("data-phase", "ready");
  const sceneAction = page.locator("#matchdayCommand .matchday-scene-action");
  await expect(sceneAction).toBeVisible();
  await sceneAction.click();
  await expect(page.locator(".matchday-kickoff-button")).toBeVisible();
}

test.beforeEach(async ({ page }, testInfo) => {
  const isExpandedClock = testInfo.tags.includes("@fine-clock-expanded");
  const isFineClock = isExpandedClock || testInfo.tags.includes("@fine-clock-pilot");
  const isBrannPilot = !isExpandedClock && (isFineClock || testInfo.tags.includes("@brann-pilot"));
  const season=seededSeason(isBrannPilot);
  if(isExpandedClock){
    const swap=id=>id==="viking"?"molde":id==="molde"?"viking":id;
    for(const round of season.fixtures) for(const match of round.matches){
      match.homeClubId=swap(match.homeClubId);
      match.awayClubId=swap(match.awayClubId);
    }
  }
  page.on("pageerror", (error) => console.error(`[pageerror] ${error.stack || error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") console.error(`[browser-console] ${message.text()}`);
  });
  await page.setViewportSize(isBrannPilot || isExpandedClock ? { width: 820, height: 1180 } : { width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(({ season, isBrannPilot, isFineClock, isExpandedClock }) => {
    // Init scripts run on every reload. Seed only the first navigation so
    // reload tests can verify actual persistence rather than reset the save.
    if (localStorage.getItem("hgfm.matchdaySceneFixtureSeeded.v1") === "1") return;
    const clubWeekState = {
      week: 1,
      phase: "matchday",
      boardTrust: 50,
      playerMorale: 50,
      tacticalClarity: 50,
      trainingCulture: 50,
      mediaPressure: 50
    };
    localStorage.setItem("hgfm.onboarded.v1", "1");
    localStorage.setItem("hgfm.gameStartState.v1", JSON.stringify({
      selectedMode: "league",
      activeLeagueSaveId: "matchday_scene_v1",
      clubName: "Rosenborg",
      takeoverClubId: "rosenborg",
      managerName: "Manager",
      leagueName: "Eliteserien",
      leagueSeasonStatus: "active",
      boardExpectation: "Øvre halvdel"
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
          ...(isBrannPilot || isExpandedClock ? { selectedTacticId: "patient_build_up" } : {}),
          ...(isFineClock ? { selectedFormationId: "modern_433" } : {}),
          opponentAnalysisPlan: {
            version: "opponent-analysis.v1",
            fixtureId: "matchday-r2-0",
            opponentId: isExpandedClock ? "molde" : isBrannPilot ? "brann" : "viking",
            opponentName: isExpandedClock ? "Molde" : isBrannPilot ? "Brann" : "Viking",
            round: 2,
            week: 1,
            focusId: "press",
            focusLabel: "Presset deres",
            question: "Hvor starter presset, og hvilken pasning forsøker de å tvinge fram?",
            hypothesis: "Behold en fri spiller bak første pressledd.",
            evidence: [isExpandedClock ? "Molde har en oppbyggingsprofil" : isBrannPilot ? "Brann presser høyt" : "Viking presser høyt"],
            countermeasureId: "free_player",
            countermeasureLabel: "Skap en fri spiller",
            target: "system",
            targetLabel: "Systemet",
            why: "Happy-path-fixturen har registrert forberedelsen.",
            risk: "Å lokke presset inn krever presisjon nær eget mål.",
            watch: "Se hvem som blir fri når første pressledd går mot ballfører."
          }
        },
        scenario: null,
        training: null,
        national: null
      }
    }));
    localStorage.setItem("hgfm.matchdaySceneFixtureSeeded.v1", "1");
  }, { season, isBrannPilot, isFineClock, isExpandedClock });
  await page.goto(isExpandedClock ? "/?clock=2" : isBrannPilot && !isFineClock ? "/?clock=1" : "/");
  await expect(page.locator("#formationSelect option").first()).toBeAttached();
  await expect(page.locator("#onboardingScreen")).toBeHidden();
});

test("kampdagen viser én scene med tre faser og fire operative statuser", async ({ page }) => {
  await openMatchday(page);
  await expect(page.locator("#matchdayCommand h2")).toHaveText("Kampdagen");
  await expect(page.locator(".matchday-stage")).toHaveCount(3);
  await expect(page.locator('.matchday-stage[data-state="active"]')).toHaveCount(1);
  await expect(page.locator(".matchday-scene-team")).toHaveCount(2);
  await expect(page.locator(".matchday-scene-context-card")).toHaveCount(3);
  await expect(page.locator(".matchday-scene-status-card")).toHaveCount(4);
  await expect(page.locator(".matchday-scene-action")).toBeVisible();
  expect(await page.locator("#matchdayDepth").getAttribute("open")).toBeNull();
});

test("statuskort åpner eksisterende kampdetaljer og arbeidsflater", async ({ page }) => {
  await openMatchday(page);
  await page.locator('.matchday-scene-status-card[data-matchday-target="details"]').first().click();
  await expect(page.locator("#matchdayDepth")).toHaveAttribute("open", "");

  await page.getByRole("button", { name: /^Formasjon og kampplan/ }).click();
  await expect(page.locator('[data-tab-section="tactics"]')).toBeVisible();

  await openMatchday(page);
  await page.getByRole("button", { name: /^Treningsuka:/ }).click();
  await expect(page.locator('[data-tab-section="trening"]')).toBeVisible();
});

test("kampforberedelsen går videre til eksisterende avspark", async ({ page }) => {
  await prepareAndOpenPreMatch(page);
  await expect(page.locator("#matchdayCommand .matchday-scene")).toHaveAttribute("data-phase", "pre_match");
  await expect(page.locator("#matchdayCommand .matchday-scene-action")).toHaveText("Start kampen");
  // Advance the actual live timer across multiple ticks. The controls must
  // remain the same connected DOM nodes, not merely look identical.
  await page.clock.install();
  await page.locator("#matchdayCommand .matchday-scene-action").click();
  await expect(page.locator("#matchdayCommand .matchday-scene")).toHaveAttribute("data-phase", "live");
  const result = page.locator("#matchdayResult");
  const pause = await result.getByRole("button", {name:"Pause", exact:true}).elementHandle();
  const skip = await result.getByRole("button", {name:"Hopp til pausen"}).elementHandle();
  const clock = result.locator(".matchday-live-view .matchday-clock");
  const before = await clock.textContent();
  await page.clock.runFor(390);
  await expect(clock).not.toHaveText(before);
  expect(await pause.evaluate(node => node.isConnected)).toBe(true);
  expect(await skip.evaluate(node => node.isConnected)).toBe(true);
  await result.getByRole("button", {name:"Pause", exact:true}).click();
  await expect(result.getByRole("button", {name:"Spill av", exact:true})).toBeVisible();
  await result.getByRole("button", {name:"Hopp til pausen"}).click();
  await expect(result.locator(".matchday-event-card .matchday-decision-button").first()).toBeEnabled();
});

test("hel kamp på mobil bevarer grep, rapport og neste manageruke", async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await prepareAndOpenPreMatch(page);
  // Freeze playback before kick-off so focus/viewport checks cannot race the timer.
  const now=Date.now();
  await page.clock.install({time:new Date(now-10000)});
  await page.clock.pauseAt(new Date(now));
  await page.locator("#matchdayCommand .matchday-scene-action").click();
  const result = page.locator("#matchdayResult");
  await result.getByRole("button", { name: "Pause", exact: true }).click();
  const history = result.locator(".matchday-decision-history");
  const latest = result.getByRole("complementary", { name: "Siste managergrep" });
  const primary = page.locator("#matchdayCommand .matchday-scene-action");
  await expect(history).toHaveCount(0);
  await expect(latest).toHaveCount(0);
  await expect(primary).toHaveText("Gå til kampbildet");
  await expect(result.locator(".matchday-event-card .matchday-decision-button").first()).toBeDisabled();
  await reachManagerPause(result);
  const choice = result.locator(".matchday-event-card .matchday-decision-button").first();
  await expect(primary).toHaveText("Velg managergrep");
  await primary.click();
  await page.clock.runFor(32); // Let the application's requestAnimationFrame focus callback run.
  await expect(choice).toBeFocused();
  await expect(choice).toBeInViewport();
  const chosenLabel = await choice.textContent();
  await choice.click();
  await reachManagerPause(result);
  await expect(history.locator(":scope > summary")).toHaveText("Se tidligere managergrep (1)");
  const saved = await page.evaluate(() => localStorage.getItem("hgfm.matchday.v1"));
  const recorded = JSON.parse(saved).session.decisions.at(-1);
  await expect(latest).toHaveCount(1);
  await expect(latest.locator(".matchday-decision-title")).toHaveText(chosenLabel);
  await expect(latest.locator(".matchday-decision-feedback")).toHaveText(recorded.feedback);

  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(history).not.toHaveAttribute("open", "");
    await expect(history.locator(".matchday-decision-entry")).toBeHidden();
    const bounds = await result.evaluate((root) => ({
      eventBottom: root.querySelector(".matchday-event-card").getBoundingClientRect().bottom,
      historyTop: root.querySelector(".matchday-decision-history").getBoundingClientRect().top,
      summaryHeight: root.querySelector(".matchday-decision-history > summary").getBoundingClientRect().height
    }));
    expect(bounds.eventBottom).toBeLessThan(bounds.historyTop);
    expect(bounds.summaryHeight).toBeGreaterThanOrEqual(44);
    await expect(latest).toBeVisible();
    await primary.click();
    await page.clock.runFor(32); // Let the application's requestAnimationFrame focus callback run.
    await expect(choice).toBeFocused();
    await expect(choice).toBeInViewport();
    await history.locator(":scope > summary").focus();
    await page.keyboard.press("Enter");
    await expect(history.locator(".matchday-decision-entry")).toBeVisible();
    await expect(history.locator(".matchday-decision-title")).toContainText(chosenLabel);
    await expectNoHorizontalOverflow(page);
    await page.keyboard.press("Enter");
  }
  expect(await page.evaluate(() => localStorage.getItem("hgfm.matchday.v1"))).toBe(saved);
  await expect(choice).toBeEnabled();
  await page.reload();
  await openMatchday(page);
  await expect(primary).toHaveText("Velg managergrep");
  await primary.click();
  await page.clock.runFor(32); // Let the application's requestAnimationFrame focus callback run.
  await expect(choice).toBeFocused();
  await expect(latest.locator(".matchday-decision-feedback")).toHaveText(recorded.feedback);
  await choice.click();
  const nextRecorded = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("hgfm.matchday.v1")).session.decisions.at(-1)
  );
  await expect(latest).toHaveCount(1);
  await expect(latest.locator(".matchday-decision-title")).toHaveText(nextRecorded.optionLabel);
  await expect(latest.locator(".matchday-decision-feedback")).toHaveText(nextRecorded.feedback);
  await expect(history.locator(".matchday-decision-entry")).toHaveCount(2);

  // Finish the actual third decision rather than injecting a completed report.
  await reachManagerPause(result);
  await primary.click();
  await page.clock.runFor(32); // Let the application's requestAnimationFrame focus callback run.
  await choice.click();
  // The current default clock can require explicit 70–90 minute playback.
  const finalSkip=result.getByRole("button",{name:"Hopp til full tid",exact:true});
  const openReport=result.getByRole("button",{name:"Åpne kamprapport",exact:true});
  const scene = page.locator("#matchdayCommand .matchday-scene");
  await expect.poll(async()=>await scene.getAttribute("data-phase")==="report"||await finalSkip.isVisible()||await openReport.isVisible()).toBe(true);
  if(await finalSkip.isVisible())await finalSkip.click();
  if(await openReport.isVisible())await openReport.click();
  await expect(scene).toHaveAttribute("data-phase", "report");
  await page.clock.runFor(32);
  const reportHeading = scene.locator("#postMatchAnalysisTitle");
  await expect(reportHeading).toBeFocused();
  await expect(reportHeading).toBeInViewport();
  await expect(scene.locator(".matchday-post-match-decision-step")).toHaveCount(3);
  await expect(scene).toContainText("Viking");
  await expect(scene).toContainText("Runde 2");
  await expectNoHorizontalOverflow(page);

  const readProgress = () => page.evaluate(() => {
    const active = JSON.parse(localStorage.getItem("hgfm.modeSessions.v1")).sessions.league;
    return {
      matchday: { session: active.matchday.session, lastMatch: active.matchday.lastMatch },
      week: active.clubWeekState.week,
      phase: active.clubWeekState.phase,
      round: active.leagueSeason.currentRound,
      completed: active.leagueSeason.completedMatchIds
    };
  });
  const finished = await readProgress();
  expect(finished.matchday.session).toBeNull();
  expect(finished.matchday.lastMatch.decisions).toHaveLength(3);
  expect(finished.matchday.lastMatch.leagueContext).toMatchObject({
    fixtureId: "matchday-r2-0", round: 2, opponentId: "viking"
  });
  expect(finished.week).toBe(1);
  expect(finished.phase).toBe("review");
  expect(finished.round).toBe(3);
  expect(new Set(finished.completed).size).toBe(finished.completed.length);

  await page.reload();
  await openMatchday(page);
  await expect(scene).toHaveAttribute("data-phase", "report");
  expect(await readProgress()).toEqual(finished);
  await scene.locator(".matchday-post-match-primary").click();
  await expect(page.locator('[data-tab-section="calendar"]')).toBeVisible();
  const nextWeek = await readProgress();
  expect(nextWeek.week).toBe(2);
  expect(nextWeek.phase).toBe("analysis");
  expect(nextWeek.matchday.lastMatch).toEqual(finished.matchday.lastMatch);
  expect(nextWeek.round).toBe(finished.round);
  expect(nextWeek.completed).toEqual(finished.completed);
  await page.reload();
  await expect(page.locator("#formationSelect option").first()).toBeAttached();
  expect(await readProgress()).toEqual(nextWeek);
});

test("rapportscenen blander ikke forrige motstander med neste fixtures metadata", async ({ page }) => {
  await page.evaluate(() => {
    const lastMatch = {
      id: "completed-r1-brann",
      version: 2,
      outcome: "draw",
      score: { for: 0, against: 0 },
      expectedGoals: { for: 1.2, against: 0.8 },
      opponent: { id: "brann", name: "Brann", style: "høyt press" },
      formationSnapshot: { name: "Modern 4-2-3-1", baseShape: "4-2-3-1" },
      tacticSnapshot: { name: "Balansert" },
      decisions: [],
      playerStats: { goals: [] },
      clubConsequences: { effects: {} },
      playedInClubWeek: 1,
      leagueContext: {
        fixtureId: "matchday-r1-0",
        round: 1,
        homeAway: "home",
        opponentId: "brann",
        opponentName: "Brann",
        ground: "Lerkendal",
        competitionLabel: "Eliteserien"
      }
    };
    const matchday = { lastMatch, session: null, lastSeenMatchId: null };
    localStorage.setItem("hgfm.matchday.v1", JSON.stringify(matchday));

    const merits = JSON.parse(localStorage.getItem("hgfm.teamMerits.v1") || "{}");
    merits.clubWeekState = { ...(merits.clubWeekState || {}), week: 1, phase: "review" };
    localStorage.setItem("hgfm.teamMerits.v1", JSON.stringify(merits));

    const envelope = JSON.parse(localStorage.getItem("hgfm.modeSessions.v1") || "{}");
    if (envelope.sessions?.league) {
      envelope.sessions.league.matchday = matchday;
      envelope.sessions.league.clubWeekState = merits.clubWeekState;
    }
    localStorage.setItem("hgfm.modeSessions.v1", JSON.stringify(envelope));
  });
  await page.reload();
  await expect(page.locator("#onboardingScreen")).toBeHidden();

  await openMatchday(page);
  const scene = page.locator("#matchdayCommand .matchday-scene");
  await expect(scene).toHaveAttribute("data-phase", "report");
  await expect(scene).toContainText("Brann");
  await expect(scene).toContainText("Runde 1");
  await expect(scene).toContainText("Hjemme");
  await expect(scene).not.toContainText("Runde 2");
  await expect(scene).not.toContainText("Borte");
});

test("kampdagen har ingen mobil overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openMatchday(page);
  await expectNoHorizontalOverflow(page);
  await page.locator('.matchday-scene-status-card[data-matchday-target="details"]').first().click();
  await expectNoHorizontalOverflow(page);
});

test("kampdagen har ingen alvorlige tilgjengelighetsbrudd", async ({ page }) => {
  await openMatchday(page);
  const results = await new AxeBuilder({ page })
    .include('[data-tab-section="kamp"]')
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const serious = results.violations.filter((violation) => ["serious", "critical"].includes(violation.impact));
  expect(serious, serious.map((violation) => `${violation.id}: ${violation.help}`).join("\n")).toEqual([]);
});


test("spill og motspill forklarer sikringsbytte uten å endre sjanser eller eldre hendelser", async ({ page }) => {
  await page.evaluate(() => {
    const moment = (kind, label, description) => ({
      label: "Motstander spiller av press",
      description: "Et modellert pressforløp.",
      cause: "Sikringen blir utfordret.",
      steps: [{ action: "Følge tredjemann", outcome: "blocked" }],
      counterplay: kind === null ? null : {
        defensiveReply: {
          coverTimingExplanation: { kind, label, description }
        }
      }
    });
    const lastMatch = {
      id: "completed-r1-brann", version: 2, outcome: "draw",
      score: { for: 0, against: 0 },
      expectedGoals: { for: 1.2, against: 0.8 },
      opponent: { id: "brann", name: "Brann", style: "høyt press" },
      formationSnapshot: { name: "4-2-3-1", baseShape: "4-2-3-1" },
      tacticSnapshot: { name: "Balansert" },
      decisions: [], playerStats: { goals: [] },
      clubConsequences: { effects: {} },
      playedInClubWeek: 1,
      minuteLog: [
        {
          minute: 12, type: "chance", side: "against", detail: "Pressutspill",
          tacticalMoment: moment("late_handoff", "For sent sikringsbytte",
            "Avløseren nådde sikringskorridoren etter at første forsvarer startet sin neste oppgave.")
        },
        {
          minute: 22, type: "chance", side: "against", detail: "Uavklart angrep",
          tacticalMoment: moment("unknown", "Uavklart sikringsforløp",
            "Sikringsdataene er ufullstendige. Det er ikke påvist en defensiv tidsfeil.")
        },
        {
          minute: 33, type: "chance", side: "for", detail: "Eldre simulering",
          tacticalMoment: moment(null)
        }
      ]
    };
    const matchday = { lastMatch, session: null, lastSeenMatchId: null };
    localStorage.setItem("hgfm.matchday.v1", JSON.stringify(matchday));
    const merits = JSON.parse(localStorage.getItem("hgfm.teamMerits.v1") || "{}");
    merits.clubWeekState = { ...(merits.clubWeekState || {}), week: 1, phase: "review" };
    localStorage.setItem("hgfm.teamMerits.v1", JSON.stringify(merits));
    const envelope = JSON.parse(localStorage.getItem("hgfm.modeSessions.v1") || "{}");
    if (envelope.sessions?.league) {
      envelope.sessions.league.matchday = matchday;
      envelope.sessions.league.clubWeekState = merits.clubWeekState;
    }
    localStorage.setItem("hgfm.modeSessions.v1", JSON.stringify(envelope));
  });
  await page.reload();
  await openMatchday(page);
  const report = page.locator("#matchdayResult .matchday-report-card");
  await expect(report).toBeVisible();
  await expect(report.locator(".matchday-defensive-cover")).toHaveCount(2);
  const drawer = report.locator(".matchday-detail-drawer");
  await expect(drawer).not.toHaveAttribute("open", "");
  await drawer.locator("summary").first().click();
  const traces = drawer.locator(".matchday-tactical-moment");
  await expect(traces).toHaveCount(3);
  await traces.nth(0).locator("summary").click();
  await expect(traces.nth(0).locator('.matchday-defensive-cover[data-kind="late_handoff"]'))
    .toContainText("Avløseren nådde sikringskorridoren");
  await traces.nth(1).locator("summary").click();
  await expect(traces.nth(1).locator('.matchday-defensive-cover[data-kind="unknown"]'))
    .toContainText("Det er ikke påvist en defensiv tidsfeil");
  await traces.nth(2).locator("summary").click();
  await expect(traces.nth(2).locator(".matchday-defensive-cover")).toHaveCount(0);
  await expect(drawer.locator(".matchday-minute.is-chance")).toHaveCount(3);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoHorizontalOverflow(page);
  await expect(traces.nth(0).locator(".matchday-defensive-cover")).toBeVisible();
});


test("v7.4: sett pressfase gir spillbart motgrep, lagring og forklarbart replay", async ({ page }) => {
  // This end-to-end journey includes three reloads of the full manager app.
  // Keep every assertion and locator timeout unchanged.
  test.setTimeout(60_000);
  // Bruk v7.4-motorens egen kildebaserte testscenario. Ordinære klubbprofiler
  // får IKKE oppdiktede utveier bare for å gjøre knappen tilgjengelig.
  const {
    resolveOwnPressAgainstOpponent, getManagerPressCounterOptions,
    annotateOwnPressChances
  } = await import("../../src/football-matchday-own-press-v6.js");
  const { applyMatchPressCounter, advanceMatchClock } =
    await import("../../src/football-matchday-engine.js");
  const positions = ["GK", "CB", "DM", "CM", "AM", "ST", "LW", "RW", "LB", "RB", "CB"];
  const roles = {
    CB: "ball_playing_centre_back", DM: "balancing_six",
    CM: "pressing_midfielder", LB: "support_fullback", RB: "support_fullback"
  };
  const lineup = positions.map((position, index) => ({
    playerId: "v74-browser-" + index,
    position, roleId: roles[position] || "role_" + position,
    matchFitKnown: true,
    matchScore: position === "DM" ? 84 : position === "CM" ? 64 :
      position === "CB" ? 83 : 75
  }));
  const tacticalProfile = {
    pressScore: 78, balanceScore: 74, restDefenseScore: 71,
    buildUpScore: 69, depthScore: 71, widthScore: 69,
    relationshipScore: 72, teamScore: 75
  };
  const opponent = {
    id: "v74-verified-outlets", name: "Motstander med verifiserte utveier",
    strength: 72, pressResistance: 85,
    defensiveStructure: 69, transitionThreat: 78,
    styleTraits: { shortBuildUp: 82, possessionControl: 80, transitionThreat: 78 },
    tacticalBehaviour: {
      pressEscape: "supported",
      pressEscapeRoutePolicy: "weakest_verified_cover",
      pressEscapeCandidateRoutes: ["third_man", "direct"]
    }
  };
  const known = {
    id: "v74-browser-first", version: 2,
    causalPressingVersion: 1, causalOpponentRouteAdaptationVersion: 1,
    causalOpponentSequenceVersion: 1, causalManagerPressCounterVersion: 1,
    selectedTacticId: "midfield_press_trap",
    activePlanSnapshot: { id: "midfield_press_trap" },
    tacticSnapshot: { id: "midfield_press_trap" },
    lineupSnapshot: lineup, opponent,
    teamFitSnapshot: { tacticalProfile, historicalScore: 70 },
    strengthSnapshot: { finalStrength: 74, modifiers: { missing: 0 } },
    planMatchup: { edge: 1.5 }, timeline: [], minuteLog: [],
    events: [], decisions: [], substitutions: [], planChanges: [],
    score: { for: 0, against: 0 }
  };
  const firstPhase = resolveOwnPressAgainstOpponent(known, {
    pressureRoll: () => 0.99, protectionRoll: () => 0.99
  });
  expect(firstPhase.status).toBe("escaped");
  expect(firstPhase.evidence.opponentRouteAdaptation.selectedRoute).toBe("third_man");

  // Gå via appens virkelige kampdag, ikke en egen test-UI eller en engine-only test.
  await prepareAndOpenPreMatch(page);
  await page.locator("#matchdayCommand .matchday-scene-action").click();
  await expect(page.locator("#matchdayCommand .matchday-scene")).toHaveAttribute("data-phase", "live");
  const liveSession = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("hgfm.matchday.v1") || "{}").session
  );
  expect(liveSession?.events?.length).toBeGreaterThan(1);

  const openingChance = annotateOwnPressChances([{
    minute: 12, side: "against", quality: 0.06, scored: false,
    detail: "Motstanderen spiller seg ut av presset"
  }], firstPhase)[0];
  const seed = {
    ...liveSession, ...known,
    events: liveSession.events, phase: "event_1", liveMinute: 23,
    minuteLog: [{ ...openingChance, type: "chance" }],
    timeline: [{
      segment: 0, range: { from: 1, to: 23 },
      tacticalPhase: firstPhase
    }]
  };
  expect(getManagerPressCounterOptions(seed)?.routes).toContain("third_man");

  // Finn en deterministisk kamp der neste ekte motorperiode viser omfordelingen
  // også i en eksisterende sjanses replay (ikke generer ekstra sjanse/xG).
  let fixture = null;
  for (let attempt = 0; attempt < 150; attempt += 1) {
    const candidate = { ...seed, id: "v74-browser-" + attempt };
    const preview = advanceMatchClock(applyMatchPressCounter(candidate, "third_man"));
    const next = preview.timeline.at(-1)?.tacticalPhase;
    if (next?.status === "escaped" &&
        next.evidence?.opponentRouteAdaptation?.managerCounter?.status === "redistributed" &&
        preview.minuteLog.some((entry) =>
          entry.tacticalMoment?.counterplay?.opponentRouteAdaptation?.managerCounter?.status === "redistributed")) {
      fixture = candidate;
      break;
    }
  }
  expect(fixture, "Deterministisk v7.4-scenario med synlig neste periode").not.toBeNull();

  async function persistSession(session) {
    await page.evaluate((savedSession) => {
      const matchday = JSON.parse(localStorage.getItem("hgfm.matchday.v1") || "{}");
      matchday.session = savedSession;
      localStorage.setItem("hgfm.matchday.v1", JSON.stringify(matchday));
      const envelope = JSON.parse(localStorage.getItem("hgfm.modeSessions.v1") || "{}");
      if (envelope.sessions?.league) {
        envelope.sessions.league.matchday = matchday;
        localStorage.setItem("hgfm.modeSessions.v1", JSON.stringify(envelope));
      }
    }, session);
  }

  // Usett kampfase kan ikke avdekke knappen.
  await persistSession({ ...fixture, liveMinute: 22 });
  await page.reload();
  await openMatchday(page);
  const counter = page.locator("#matchdayResult details.match-plan-switcher")
    .filter({ has: page.locator("summary", { hasText: "Motgrep mot utspill" }) });
  await expect(counter).toHaveCount(0);

  await persistSession(fixture);
  await page.reload();
  await openMatchday(page);
  await expect(counter).toHaveCount(1);
  await counter.locator("summary").click();
  await expect(counter.getByRole("button", { name: "Sikre Tredjemann sentralt" })).toBeVisible();
  await counter.getByRole("button", { name: "Sikre Tredjemann sentralt" }).click();

  const afterChoice = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("hgfm.matchday.v1")).session
  );
  expect(afterChoice.managerPressCounter).toMatchObject({
    route: "third_man", observedRoute: "third_man", sourceSegment: 0
  });
  expect(afterChoice.minuteLog.filter((entry) => entry.type === "counter")).toHaveLength(1);
  expect(afterChoice.timeline[0]).toEqual(fixture.timeline[0]);
  await expect(counter).toContainText("Gjeldende prioritet");
  await expect(counter.getByRole("button", { name: "Sikre Tredjemann sentralt" })).toHaveCount(0);

  // Kontroller persistert grep, ikke bare tilstand i minnet.
  await page.reload();
  await openMatchday(page);
  await expect(counter).toContainText("Motgrep mot utspill · Tredjemann sentralt");
  const restored = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("hgfm.matchday.v1")).session
  );
  expect(restored.managerPressCounter).toEqual(afterChoice.managerPressCounter);

  await page.locator("#matchdayResult .matchday-event-card .matchday-decision-button").first().click();
  const progressed = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("hgfm.matchday.v1")).session
  );
  const next = progressed.timeline[1].tacticalPhase;
  expect(next.evidence.opponentRouteAdaptation.managerCounter).toMatchObject({
    status: "redistributed", prioritisedRoute: "third_man", exposedRoute: "direct"
  });
  expect(next.evidence.opponentRouteAdaptation.selectedRoute).toBe("direct");
  expect(next.cause).toMatch(/omfordelt kjent sikring/);
  expect(progressed.timeline[0]).toEqual(fixture.timeline[0]);

  const skip = page.locator("#matchdayResult .matchday-live-button.is-secondary");
  if (await skip.isVisible()) await skip.click();
  const replay = page.locator("#matchdayResult .matchday-tactical-moment")
    .filter({ hasText: "omfordelt kjent sikring" }).first();
  await expect(replay).toHaveCount(1);
  await replay.locator("summary").click();
  await expect(replay.locator("p").first()).toContainText("omfordelt kjent sikring");
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test("Kampdagen har kompakte statusvalg og spillbar primærhandling på mobil", async ({ page }) => {
  await openMatchday(page);
  const scene = page.locator("#matchdayCommand .matchday-scene");
  const cards = scene.locator(".matchday-scene-status-card");
  await expect(cards).toHaveCount(4);

  for (const width of [360, 390, 430, 600]) {
    await page.setViewportSize({ width, height: 844 });
    const layout = await scene.evaluate((root) => {
      const rect = (selector) => root.querySelector(selector).getBoundingClientRect();
      const statusGrid = root.querySelector(".matchday-scene-status-grid");
      const buttons = [...statusGrid.querySelectorAll(".matchday-scene-status-card")];
      return {
        columnCount: getComputedStyle(statusGrid).gridTemplateColumns.split(" ").length,
        cardHeights: buttons.map((item) => item.getBoundingClientRect().height),
        cardOverflow: buttons.map((item) => item.scrollWidth - item.clientWidth),
        firstRowSameTop: Math.abs(buttons[0].getBoundingClientRect().top - buttons[1].getBoundingClientRect().top) < 2,
        secondRowBelow: buttons[2].getBoundingClientRect().top >= buttons[0].getBoundingClientRect().bottom - 1,
        primaryHeight: rect(".matchday-scene-action").height,
        versusHeight: rect(".matchday-scene-versus").height,
        versusTeamMinHeight: parseFloat(getComputedStyle(root.querySelector(".matchday-scene-team")).minHeight),
        sceneRight: root.getBoundingClientRect().right,
        pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    });
    const label = "Kampdagen ved " + width + "px";
    expect(layout.columnCount, label).toBe(2);
    expect(layout.firstRowSameTop, label).toBe(true);
    expect(layout.secondRowBelow, label).toBe(true);
    expect(layout.cardHeights.every((height) => height >= 44), label).toBe(true);
    expect(layout.cardOverflow.every((overflow) => overflow <= 1), label).toBe(true);
    expect(layout.primaryHeight, label).toBeGreaterThanOrEqual(44);
    // Long opponent names/context must wrap; measure compact baseline, not a fixed short text height.
    expect(layout.versusTeamMinHeight, label).toBeLessThanOrEqual(85);
    expect(layout.versusHeight, label).toBeLessThanOrEqual(220);
    expect(layout.sceneRight, label).toBeLessThanOrEqual(width + 1);
    expect(layout.pageOverflow, label).toBeLessThanOrEqual(1);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await scene.locator('.matchday-scene-status-card[data-matchday-target="details"]').first().click();
  await expect(page.locator("#matchdayDepth")).toHaveAttribute("open", "");
});


test("v1: mobilflyten Hjem → Taktikk → Kamp → Etterkamp bruker samme lag og kampsesjon", async ({ page }) => {
  const scene = page.locator("#matchdayCommand .matchday-scene");
  const noOverflow = async (stage, width) => {
    const horizontal = await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(horizontal, stage + " ved " + width + "px").toBeLessThanOrEqual(1);
  };

  for (const width of [360, 390, 430, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await page.locator("#fmuvOpenHome").click();
    await expect(page.locator("#fmuvHome")).toBeVisible();
    await noOverflow("Hjem", width);

    await page.locator('.main-nav [data-tab-target="tactics"]').click();
    await expect(page.locator('[data-tab-section="tactics"]')).toBeVisible();
    await expect(page.locator("#lineupSlots .player-chip")).toHaveCount(11);
    await noOverflow("Taktikk", width);

    await openMatchday(page);
    await expect(scene).toHaveAttribute("data-phase", "ready");
    await expect(scene.locator(".matchday-scene-status-card")).toHaveCount(4);
    const primaryHeight = await scene.locator(".matchday-scene-action")
      .evaluate((button) => button.getBoundingClientRect().height);
    expect(primaryHeight, "Kampknapp ved " + width + "px").toBeGreaterThanOrEqual(44);
    await noOverflow("Kamp", width);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await scene.locator(".matchday-scene-action").click();
  await expect(scene).toHaveAttribute("data-phase", "pre_match");
  await scene.locator(".matchday-scene-action").click();
  await expect(scene).toHaveAttribute("data-phase", "live");
  const activeSession = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("hgfm.matchday.v1") || "{}").session
  );
  expect(activeSession).toBeTruthy();
  await noOverflow("Live", 390);

  // Render an existing completed-match snapshot through the real app after
  // exercising pre-match and kickoff. This does not pretend to simulate the
  // complete engine or manufacture a real final score.
  await page.evaluate(() => {
    const lastMatch = {
      id: "v1-mobile-journey-finished",
      version: 2,
      outcome: "draw",
      score: { for: 0, against: 0 },
      expectedGoals: { for: 1.2, against: 0.8 },
      opponent: { id: "brann", name: "Brann", style: "høyt press" },
      formationSnapshot: { name: "Modern 4-2-3-1", baseShape: "4-2-3-1" },
      tacticSnapshot: { name: "Balansert" },
      decisions: [
        { eventTitle: "Presset mot Brann", optionLabel: "Press høyere", tone: "positive", feedback: "Laget vant ballen høyt." },
        { eventTitle: "Siste kvarter", optionLabel: "Sikre rommet", tone: "neutral", feedback: "Laget holdt strukturen." }
      ], playerStats: { goals: [] },
      clubConsequences: { effects: {} },
      playedInClubWeek: 1,
      leagueContext: {
        fixtureId: "matchday-r1-0", round: 1, homeAway: "home",
        opponentId: "brann", opponentName: "Brann",
        ground: "Lerkendal", competitionLabel: "Eliteserien"
      }
    };
    const matchday = { lastMatch, session: null, lastSeenMatchId: null };
    localStorage.setItem("hgfm.matchday.v1", JSON.stringify(matchday));

    const merits = JSON.parse(localStorage.getItem("hgfm.teamMerits.v1") || "{}");
    merits.clubWeekState = { ...(merits.clubWeekState || {}), week: 1, phase: "review" };
    localStorage.setItem("hgfm.teamMerits.v1", JSON.stringify(merits));

    const envelope = JSON.parse(localStorage.getItem("hgfm.modeSessions.v1") || "{}");
    if (envelope.sessions?.league) {
      envelope.sessions.league.matchday = matchday;
      envelope.sessions.league.clubWeekState = merits.clubWeekState;
      localStorage.setItem("hgfm.modeSessions.v1", JSON.stringify(envelope));
    }
  });

  await page.reload();
  await expect(page.locator("#onboardingScreen")).toBeHidden();
  await openMatchday(page);
  await expect(scene).toHaveAttribute("data-phase", "report");
  await expect(scene).toContainText("Brann");
  await expect(scene).toContainText("Runde 1");
  await expect(scene.locator(".matchday-scene-report")).toBeVisible();
  await expect(scene.locator(".matchday-post-match")).toBeVisible();

  // Report and the recorded choices come before the old preparation cards.
  const support = scene.locator(".matchday-scene-support");
  await expect(support).toBeVisible();
  await expect(support).not.toHaveAttribute("open", "");
  await expect(support.locator(".matchday-scene-status-card")).toHaveCount(4);
  const order = await scene.evaluate((root) => ({
    report: [...root.children].indexOf(root.querySelector(".matchday-scene-report")),
    analysis: [...root.children].indexOf(root.querySelector(".matchday-post-match")),
    support: [...root.children].indexOf(root.querySelector(".matchday-scene-support"))
  }));
  expect(order.report).toBeLessThan(order.analysis);
  expect(order.analysis).toBeLessThan(order.support);

  const jump = scene.getByRole("button", { name: "Se managergrep" });
  await expect(jump).toBeVisible();
  expect(await jump.evaluate((button) => button.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  await jump.click();
  await expect(scene.locator(".matchday-post-match-decisions .matchday-post-match-section-head")).toBeFocused();
  await expect(scene.locator(".matchday-post-match-decision-step")).toHaveCount(2);

  await support.locator("summary").click();
  await expect(support).toHaveAttribute("open", "");
  await expect(support.locator(".matchday-scene-context-card")).toHaveCount(3);
  await expect(support.locator(".matchday-scene-status-card").first()).toBeVisible();
  await noOverflow("Etterkamp", 390);
});


test("fase 2: etterkampforslag lagres først ved ny uke, vises kun den uka og velges ikke automatisk", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    const lastMatch = {
      id: "report-to-week2-training",
      version: 2,
      outcome: "draw",
      score: { for: 0, against: 0 },
      expectedGoals: { for: 1.1, against: 0.9 },
      opponent: { id: "brann", name: "Brann", style: "høyt press" },
      formationSnapshot: { name: "4-2-3-1", baseShape: "4-2-3-1" },
      tacticSnapshot: { name: "Balansert" },
      playerStats: { goals: [] }, decisions: [],
      clubConsequences: { effects: {} },
      playedInClubWeek: 1,
      trainingFocus: {
        focusId: "rest_defence", name: "Restforsvar",
        summary: "Kontringsrommet var for åpent etter balltap."
      },
      trainingExerciseHypothesis: {
        archetypeId: "rest_defence",
        week: 1,
        title: "Restforsvar",
        hypothesis: "Sikringen må stå igjen ved balltap.",
        watch: "Hvem sikrer midtrommet når backene går fram?"
      },
      leagueContext: {
        fixtureId: "matchday-r1-0", round: 1, homeAway: "home",
        opponentId: "brann", opponentName: "Brann",
        ground: "Lerkendal", competitionLabel: "Eliteserien"
      }
    };
    const matchday = { lastMatch, session: null, lastSeenMatchId: null };
    localStorage.setItem("hgfm.matchday.v1", JSON.stringify(matchday));
    const merits = JSON.parse(localStorage.getItem("hgfm.teamMerits.v1") || "{}");
    merits.clubWeekState = {
      ...(merits.clubWeekState || {}), week: 1, phase: "review"
    };
    localStorage.setItem("hgfm.teamMerits.v1", JSON.stringify(merits));
    localStorage.setItem("hgfm.clubWeekState.v1", JSON.stringify(merits.clubWeekState));
    const envelope = JSON.parse(localStorage.getItem("hgfm.modeSessions.v1") || "{}");
    if (envelope.sessions?.league) {
      envelope.sessions.league.matchday = matchday;
      envelope.sessions.league.clubWeekState = merits.clubWeekState;
      envelope.sessions.league.trainingProblemSuggestion = null;
      localStorage.setItem("hgfm.modeSessions.v1", JSON.stringify(envelope));
    }
  });
  await page.reload();
  await openMatchday(page);
  const scene = page.locator("#matchdayCommand .matchday-scene");
  await expect(scene).toHaveAttribute("data-phase", "report");
  const carry = scene.locator('.matchday-post-match-primary[data-matchday-target="carry_training_problem_next_week"]');
  await expect(carry).toBeVisible();

  await carry.click();
  await expect(page.locator('[data-tab-section="calendar"]')).toBeVisible();
  const after = await page.evaluate(() => {
    const envelope = JSON.parse(localStorage.getItem("hgfm.modeSessions.v1") || "{}");
    const session = envelope.sessions?.league || {};
    return {
      week: session.clubWeekState?.week,
      phase: session.clubWeekState?.phase,
      suggestion: session.trainingProblemSuggestion,
      focus: session.weeklyTrainingFocus,
      program: session.weeklyTrainingProgram
    };
  });
  expect(after.week).toBe(2);
  expect(after.phase).toBe("analysis");
  expect(after.suggestion).toMatchObject({
    sourceMatchId: "report-to-week2-training",
    sourceWeek: 1,
    targetWeek: 2,
    archetypeId: "rest_defence"
  });
  expect(after.focus).toBeNull();
  expect(after.program).toBeNull();

  // Wait until startup has hydrated the saved mode session and rendered the
  // football controls, not merely until the static training section exists.
  await page.reload();
  await expect(page.locator("#formationSelect option").first()).toBeAttached({ timeout: 30000 });
  const restored = await page.evaluate(() => {
    const envelope = JSON.parse(localStorage.getItem("hgfm.modeSessions.v1") || "{}");
    const active = envelope.sessions?.[envelope.activeMode];
    return {
      activeMode: envelope.activeMode,
      week: active?.clubWeekState?.week,
      targetWeek: active?.trainingProblemSuggestion?.targetWeek,
      sourceMatchId: active?.trainingProblemSuggestion?.sourceMatchId
    };
  });
  expect(restored).toMatchObject({
    activeMode: "league",
    week: 2,
    targetWeek: 2,
    sourceMatchId: "report-to-week2-training"
  });
  await page.locator('.main-nav [data-tab-target="tactics"]').click();
  await page.locator('.app-subtab[data-tab-target="trening"]').click();
  await expect(page.locator("#managerTrainingDay")).toBeVisible();
  const suggestion = page.locator("#trainingDayProblemSuggestion");
  await expect(suggestion).toBeVisible();
  await expect(suggestion).toContainText("Overgangsproblemet fra forrige kamp");
  await expect(suggestion).toContainText("Hvem sikrer midtrommet");
  await page.locator("#trainingDayChooseSuggestedFocus").click();
  await expect(page.locator("#managerTeamChoiceDrawer")).toBeVisible();
  const chosen = await page.evaluate(() => {
    const envelope = JSON.parse(localStorage.getItem("hgfm.modeSessions.v1") || "{}");
    return envelope.sessions?.league?.weeklyTrainingFocus ?? null;
  });
  expect(chosen).toBeNull();

  // An unresolved recommendation must not appear as if it belongs to week 3.
  await page.evaluate(() => {
    const envelope = JSON.parse(localStorage.getItem("hgfm.modeSessions.v1") || "{}");
    envelope.sessions.league.clubWeekState = {
      ...envelope.sessions.league.clubWeekState, week: 3, phase: "analysis"
    };
    localStorage.setItem("hgfm.modeSessions.v1", JSON.stringify(envelope));
    const merits = JSON.parse(localStorage.getItem("hgfm.teamMerits.v1") || "{}");
    merits.clubWeekState = { ...(merits.clubWeekState || {}), week: 3, phase: "analysis" };
    localStorage.setItem("hgfm.teamMerits.v1", JSON.stringify(merits));
    localStorage.setItem("hgfm.clubWeekState.v1", JSON.stringify(merits.clubWeekState));
  });
  await page.reload();
  await expect(page.locator("#formationSelect option").first()).toBeAttached({ timeout: 30000 });
  await page.locator('.main-nav [data-tab-target="tactics"]').click();
  await page.locator('.app-subtab[data-tab-target="trening"]').click();
  await expect(page.locator("#managerTrainingDay")).toBeVisible();
  await expect(page.locator("#trainingDayProblemSuggestion")).toBeHidden();
});

test("kampplan og tavle avdekker samme stilling minutt for minutt", async ({ page }) => {
  // Full minute-by-minute replay plus three viewport checks on shared CI runners.
  // Preserve every assertion and the normal per-assertion timeout.
  test.setTimeout(60_000);
  await prepareAndOpenPreMatch(page);
  await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T12:00:01Z"));
  await page.locator("#matchdayCommand .matchday-scene-action").click();
  const result = page.locator("#matchdayResult");
  const score = result.locator(".matchday-score");
  const plan = result.locator("details.match-plan-switcher > summary").first();
  await expect(score).toContainText("0 – 0");
  await expect(plan).toContainText("0–0");
  await expect(result.locator(".matchday-clock")).toHaveText("0' · Avspark");
  const group = result.locator("details[data-contextual-book-group]");
  const reading = result.locator("details[data-scoreline-book-reading]");
  await expect(group).toHaveCount(0);
  await expect(reading).toHaveCount(0);
  const session = await page.evaluate(() => JSON.parse(localStorage.getItem("hgfm.matchday.v1")).session);
  const end = session.timeline.at(-1).range.to;
  for (let minute = 1; minute <= end; minute += 1) {
    await page.clock.runFor(130);
    const latest = session.minuteLog.filter((entry) => entry.minute <= minute && entry.scoreAfter).at(-1);
    const expected = latest?.scoreAfter || { for: 0, against: 0 };
    await expect(score).toContainText(`${expected.for} – ${expected.against}`);
    await expect(plan).toContainText(`${expected.for}–${expected.against}`);
    if (minute < end) {
      await expect(group).toHaveCount(0);
      await expect(reading).toHaveCount(0);
    }
  }
  const actual = (await score.textContent()).match(/(\d+)\s*–\s*(\d+)/);
  expect(actual).not.toBeNull();
  const home = Number(actual[1]);
  const away = Number(actual[2]);
  const expectedReading = home > away ? "v2_protect_lead"
    : home < away ? "v2_chase_goal" : "v2_draw_objective";
  await expect(reading).toHaveAttribute("data-scoreline-book-reading", expectedReading);
  await expect(group).toHaveCount(1);
  await expect(group).not.toHaveAttribute("open", "");
  await expect(reading.locator("p")).toBeHidden();
  await expect(result.locator(".matchday-event-card .matchday-decision-button").first()).toBeEnabled();
  expect(await group.evaluate(node => Boolean(node.previousElementSibling?.classList.contains("matchday-meta")))).toBe(true);
  const lessons = group.locator(".matchday-book-group-body > details");
  const count = await lessons.count();
  expect(count).toBeGreaterThan(0);
  await expect(group.locator(":scope > summary")).toContainText(String(count));
  expect(await group.locator(":scope > summary").evaluate(node => node.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  await group.locator(":scope > summary").click();
  if (count > 1) await reading.locator("summary").click();
  await expect(reading.locator("p")).toBeVisible();
  for (const viewport of [{ width: 820, height: 1180 }, { width: 1180, height: 820 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await expect(reading.locator("p")).toBeVisible();
    await expectNoHorizontalOverflow(page);
  }
  await group.locator(":scope > summary").click();
  await expect(reading.locator("p")).toBeHidden();
  await expect(result.locator(".matchday-event-card .matchday-decision-button").first()).toBeEnabled();
});


test("markeringsforsvar lagres per modus og endres i kampens beslutningspauser", async ({page})=>{
  test.setTimeout(60_000);
  await page.locator('.main-nav [data-tab-target="tactics"]').click();
  await page.locator("#teamChangeMarkingSystem").click();
  const selector=page.locator("#markingSystemSelect");
  await expect(selector).toBeVisible();
  await expect(selector).toHaveValue("");
  await selector.selectOption("zonal");
  await expect(selector).toHaveValue("zonal");
  await page.getByRole("button",{name:"Ferdig",exact:true}).click();
  await expect(page.locator("#teamSelectedMarkingSystem")).toHaveText("Soneforsvar");
  await page.reload();
  await page.locator('.main-nav [data-tab-target="tactics"]').click();
  await expect(page.locator("#teamSelectedMarkingSystem")).toHaveText("Soneforsvar");
  await page.locator("#teamChangeMarkingSystem").click();
  await expect(selector).toHaveValue("zonal");
  await page.getByRole("button",{name:"Ferdig",exact:true}).click();
  await prepareAndOpenPreMatch(page);
  const live=page.locator("#matchdayMarkingSystemSelect");
  await expect(live).toHaveValue("zonal");
  await live.selectOption("man_oriented");
  await expect(live).toHaveValue("man_oriented");
  await page.locator(".matchday-kickoff-button").click();
  const result=page.locator("#matchdayResult");
  await result.getByRole("button",{name:"Hopp til pausen"}).click();
  const summary=result.locator("details.match-plan-switcher > summary").first();
  await expect(summary).toBeVisible();
  const plan=summary.locator("..");
  if (await plan.getAttribute("open")===null) await summary.click();
  await expect(live).toHaveValue("man_oriented");
  await live.selectOption("hybrid");
  await expect(live).toHaveValue("hybrid");
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("hgfm.modeSessions.v1")).sessions.league);
  expect(saved.selectedMarkingSystem).toBe("hybrid");
  expect(saved.matchday.session.markingSystem).toBe("hybrid");
  expect(saved.matchday.session.markingSystemChanges.map(c=>c.to)).toEqual(["man_oriented","hybrid"]);
  expect(saved.matchday.session.markingSystemChanges[1].afterSegments).toBeGreaterThan(0);
  await expectNoHorizontalOverflow(page);
});

test("viser automatisk kampplanbytte mot Brann i stående og liggende visning", { tag: "@brann-pilot" }, async ({ page }) => {
  // This session seed makes Brann force a loss in each of the first two build-ups.
  // Freeze the clock between test actions, so slower WebKit interactions cannot
  // accidentally reach a decision pause (which legitimately rebuilds the card).
  const seedTime = 1796725000006;
  await page.clock.install({ time: new Date(seedTime - 10_000) });
  await page.clock.pauseAt(new Date(seedTime));
  await page.clock.setFixedTime(seedTime);
  await prepareAndOpenPreMatch(page);
  await page.locator(".matchday-kickoff-button").click();

  const notice = page.getByRole("complementary", { name: "Automatisk kampplanbytte" });
  const result = page.locator("#matchdayResult");
  for (let period = 0; period < 2; period++) {
    await reachManagerPause(result);
    await expect(notice).toHaveCount(0);
    await result.locator(".matchday-event-card .matchday-decision-button").first().click();
  }

  await expect(notice).toBeVisible();
  await expect(notice).toContainText("Direkte spill og andreballer");
  await expect(notice).toContainText("to oppspillsperioder på rad");
  const reading = notice.locator("details");
  const heading = reading.locator("summary");
  await expect(heading).toHaveText("Fotballboka – Motgrep ved låst oppspill");
  await expect(heading).toBeVisible();
  await expect(reading.locator("p")).toBeHidden();
  const originalReading = await reading.elementHandle();
  const clock = result.locator(".matchday-live-view .matchday-clock");
  const before = await clock.textContent();
  const pause = result.getByRole("button", { name: "Pause", exact: true });
  await expect(pause).toBeVisible();
  await page.clock.runFor(130);
  await expect(clock).not.toHaveText(before);
  await expect(pause).toBeVisible();
  expect(await originalReading.evaluate(node => node.isConnected)).toBe(true);
  await heading.click();
  await expect(reading.locator("p")).toContainText("mottaker og andreballstøtte");
  await expect(reading.locator("p")).toBeVisible();
  const openMinute = await clock.textContent();
  await page.clock.runFor(130);
  await expect(clock).not.toHaveText(openMinute);
  await expect(pause).toBeVisible();
  expect(await originalReading.evaluate(node => node.isConnected)).toBe(true);
  await expect(reading.locator("p")).toBeVisible();
  await pause.click();
  await expect(result.getByRole("button", { name: "Spill av", exact: true })).toBeVisible();
  await expect(reading.locator("p")).toBeVisible();
  await expectNoHorizontalOverflow(page);

  // A real decision pause can rebuild the whole card; reading must stay open.
  await reachManagerPause(result);
  await expect(result.getByRole("button",{name:"Hopp til pausen",exact:true})).toHaveCount(0);
  await expect(reading.locator("p")).toBeVisible();

  await page.setViewportSize({ width: 1180, height: 820 });
  await expect(notice).toBeVisible();
  await expect(reading.locator("p")).toBeVisible();
  await heading.click();
  await expect(reading.locator("p")).toBeHidden();
  await expectNoHorizontalOverflow(page);
});


test("Valgregister husker manuelle grep og gjenbruker innlært valg etter avspilling", async ({ page }) => {
  test.setTimeout(90000);
  await prepareAndOpenPreMatch(page);
  await page.clock.install();
  await page.locator("#matchdayCommand .matchday-scene-action").click();
  const result=page.locator("#matchdayResult");
  await result.getByRole("button",{name:"Hopp til pausen"}).click();
  await expect(result.locator("[data-choice-learning-stage]")).toHaveAttribute("data-choice-learning-stage","first");
  await result.locator(".matchday-event-card .matchday-decision-button").first().click();
  await result.getByRole("button",{name:"Pause",exact:true}).click();
  const scope="league:matchday_scene_v1";
  const recorded=await page.evaluate(scope=>{
    const envelope=JSON.parse(localStorage.getItem("hgfm.modeSessions.v1"));
    const league=envelope.sessions.league, r=league.managerChoiceRegisters[scope];
    const session=league.matchday.session,decision=session.decisions[0];
    const history=r.history.find(h=>h.encounterId===JSON.stringify([session.id,0]));
    return {entry:r.entries.find(e=>e.key===history?.key),history,decision};
  },scope);
  expect(recorded.entry.manualCount).toBe(1);
  expect(recorded.history.source).toBe("manual");
  expect(recorded.history.optionId).toBe(recorded.decision.optionId);

  await page.locator('.main-nav [data-tab-target="dashboard"]').click();
  await expect(page.locator('[data-tab-section="inbox"]')).toBeVisible();
  const register=page.locator("#managerChoiceRegisterHost .manager-choice-register");
  await expect(register.locator(":scope > summary")).toBeVisible();
  await register.locator(":scope > summary").click();
  const row=register.locator(".manager-choice-register-entry").filter({hasText:recorded.entry.title});
  await expect(row).toContainText("Læring · 1/3");
  const alternative=recorded.entry.options.find(o=>o.id!==recorded.entry.optionId);
  await row.locator("select").selectOption(alternative.id);
  await expect(row.locator("select")).toHaveValue(alternative.id);
  await row.getByLabel("Spør alltid manuelt").check();
  await page.reload();
  await expect(page.locator("#onboardingScreen")).toBeHidden();
  await page.locator('.main-nav [data-tab-target="dashboard"]').click();
  await expect(page.locator('[data-tab-section="inbox"]')).toBeVisible();
  if(!await register.locator(":scope > summary").evaluate(el=>el.parentElement.open)) {
    await register.locator(":scope > summary").click();
  }
  await expect(row.locator("select")).toHaveValue(alternative.id);
  await expect(row.getByLabel("Spør alltid manuelt")).toBeChecked();

  // Fixture: the next event was previously learned in this save. Seed all
  // three scoreline contexts; the actual revealed score selects the record.
  const learned=await page.evaluate(scope=>{
    const key="hgfm.modeSessions.v1", envelope=JSON.parse(localStorage.getItem(key));
    const league=envelope.sessions.league, session=league.matchday.session;
    const index=Number(session.phase.split("_")[1])-1, event=session.events[index];
    const option=event.options.at(-1), r=league.managerChoiceRegisters[scope];
    for(const standing of ["leading","level","behind"]){
      const id=JSON.stringify([event.id,standing,event.options.map(o=>o.id).sort()]);
      r.entries=r.entries.filter(e=>e.key!==id);
      r.entries.push({key:id,eventId:event.id,title:event.title,standing,
        options:event.options.map(o=>({id:o.id,label:o.label})),optionId:option.id,
        manualCount:3,reviewAfter:0,manualOnly:false});
    }
    // Ensure this fixture represents a plan-capable pause.
    if(!session.opponent.matchupStyles?.length)session.opponent.matchupStyles=["high_press"];
    const period=session.timeline.at(-1);
    session.liveMinute=period.range.from-1;
    localStorage.setItem(key,JSON.stringify(envelope));
    localStorage.setItem("hgfm.matchday.v1",JSON.stringify(league.matchday));
    return {index,optionId:option.id,count:session.decisions.length};
  },scope);
  await page.reload();
  await expect(page.locator("#onboardingScreen")).toBeHidden();
  await openMatchday(page);
  await expect(result.locator(".matchday-event-card .matchday-decision-button").first()).toBeDisabled();
  const before=await page.evaluate(()=>JSON.parse(localStorage.getItem("hgfm.modeSessions.v1")).sessions.league.matchday.session.decisions.length);
  expect(before).toBe(learned.count);
  await result.getByRole("button",{name:"Hopp til pausen"}).click();
  const reuse=result.locator("[data-saved-choice-continue]");
  await expect(reuse).toBeVisible();
  const plan=result.locator(".match-plan-switcher");
  if(!await plan.evaluate(el=>el.open))await plan.locator(":scope > summary").click();
  const keep=plan.getByRole("button",{name:"Behold kampplanen · husk valget"});
  await expect(keep).toBeVisible();
  await keep.click();
  await expect(reuse).toBeVisible();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("hgfm.modeSessions.v1")).sessions.league.matchday.session.decisions.length)).toBe(learned.count);
  await reuse.click();
  await expect.poll(async()=>page.evaluate(scope=>{
    const league=JSON.parse(localStorage.getItem("hgfm.modeSessions.v1")).sessions.league;
    return league.managerChoiceRegisters[scope].history.at(-1);
  },scope)).toMatchObject({source:"automatic",eventIndex:learned.index,optionId:learned.optionId});
  const planRecord=await page.evaluate(({scope,index})=>{
    const r=JSON.parse(localStorage.getItem("hgfm.modeSessions.v1")).sessions.league.managerChoiceRegisters[scope];
    return r.history.find(h=>h.eventIndex===index&&JSON.parse(h.encounterId)[2]==="plan");
  },{scope,index:learned.index});
  expect(planRecord).toMatchObject({source:"manual",eventIndex:learned.index});
  await expect(result.getByRole("complementary",{name:"Siste managergrep"})).toBeVisible();
});


// Exercise V3 through the real manager pause, including persisted learning,
// explicit override and actual application through the match marking engine.
for (const manualOverride of [false, true]) {
  test(`Valgregister V3: ${manualOverride ? "behold overstyrer innlært markeringsvalg" : "innlært markeringsvalg brukes først ved videreføring"}`, async ({ page }) => {
    test.setTimeout(90_000);
    await prepareAndOpenPreMatch(page);
    const live=page.locator("#matchdayMarkingSystemSelect");
    await live.selectOption("zonal");
    await expect(live).toHaveValue("zonal");
    await page.clock.install();
    await page.locator(".matchday-kickoff-button").click();
    const result=page.locator("#matchdayResult");
    await result.getByRole("button",{name:"Hopp til pausen"}).click();

    const scope="league:matchday_scene_v1";
    const fixture=await page.evaluate(async scope=>{
      const {markingChoiceEvent,choiceKey,normalizeChoiceRegister}=await import("/src/football-manager-choice-register.js");
      const key="hgfm.modeSessions.v1", envelope=JSON.parse(localStorage.getItem(key));
      const league=envelope.sessions.league, session=league.matchday.session;
      const index=Number(session.phase.split("_")[1])-1;
      // Make the opponent style explicit in this fixture, as in the V2 test.
      if(!session.opponent.matchupStyles?.length)session.opponent.matchupStyles=["high_press"];
      const systems=["zonal","man_oriented","hybrid"].map(id=>({id,label:id}));
      const event=markingChoiceEvent(session,systems,index);
      if(!event)throw new Error("Fixture must support marking learning");
      const r=normalizeChoiceRegister(league.managerChoiceRegisters?.[scope]);
      for(const standing of ["leading","level","behind"]){
        const id=choiceKey(event,standing);
        r.entries=r.entries.filter(e=>e.key!==id);
        r.entries.push({key:id,eventId:event.id,title:event.title,standing,options:event.options,
          optionId:"hybrid",manualCount:3,reviewAfter:0,manualOnly:false});
      }
      league.managerChoiceRegisters={...league.managerChoiceRegisters,[scope]:r};
      const period=session.timeline.at(-1);
      session.liveMinute=period.range.from-1;
      localStorage.setItem(key,JSON.stringify(envelope));
      localStorage.setItem("hgfm.matchday.v1",JSON.stringify(league.matchday));
      return {index,id:session.id,count:session.decisions.length,
        samePhasePlanChange:(session.planChanges||[]).some(c=>c.atPhase===session.phase),
        samePeriodMarkingChange:(session.markingSystemChanges||[]).some(c=>c.afterSegments===session.timeline.length)};
    },scope);
    expect(fixture.samePhasePlanChange).toBe(false);
    expect(fixture.samePeriodMarkingChange).toBe(false);

    await page.reload();
    await expect(page.locator("#onboardingScreen")).toBeHidden();
    await openMatchday(page);
    const eventButton=result.locator(".matchday-event-card .matchday-decision-button").first();
    await expect(eventButton).toBeDisabled();
    await result.getByRole("button",{name:"Hopp til pausen"}).click();
    const plan=result.locator(".match-plan-switcher");
    if(!await plan.evaluate(el=>el.open))await plan.locator(":scope > summary").click();
    await expect(live).toHaveValue("zonal");
    await expect(plan.getByText("Lagret markeringsvalg brukes ved videreføring hvis konteksten er uendret.",{exact:true})).toBeVisible();
    const read=()=>page.evaluate(({scope,fixture})=>{
      const league=JSON.parse(localStorage.getItem("hgfm.modeSessions.v1")).sessions.league;
      const session=league.matchday.session,r=league.managerChoiceRegisters[scope];
      return {system:session.markingSystem,selected:league.selectedMarkingSystem,count:session.decisions.length,
        pending:session.managerMarkingPreference||null,
        history:r.history.filter(h=>h.encounterId===JSON.stringify([fixture.id,fixture.index,"marking"]))};
    },{scope,fixture});
    expect(await read()).toMatchObject({system:"zonal",count:fixture.count,history:[]});
    if(manualOverride){
      await plan.getByRole("button",{name:"Behold markeringsforsvaret · husk valget"}).click();
      expect(await read()).toMatchObject({system:"zonal",count:fixture.count,pending:{optionId:"zonal"},history:[]});
    }
    await expect(eventButton).toBeEnabled();
    await eventButton.click();
    const expected=manualOverride?"zonal":"hybrid";
    await expect.poll(read).toMatchObject({system:expected,selected:expected,count:fixture.count+1,pending:null,
      history:[{source:manualOverride?"manual":"automatic",optionId:expected,eventIndex:fixture.index}]});
  });
}


// Seed a previously learned exact-player substitution using the live engine
// and real match snapshot. A suggestion is never an instruction to auto-sub.
test("Valgregister V4: lagret bytte krever eksplisitt klikk og bruker faktisk byttemotor", async ({page})=>{
  test.setTimeout(90_000);
  await prepareAndOpenPreMatch(page);
  await page.clock.install();
  await page.locator(".matchday-kickoff-button").click();
  const result=page.locator("#matchdayResult");
  await result.getByRole("button",{name:"Hopp til pausen"}).click();
  const scope="league:matchday_scene_v1";
  const fixture=await page.evaluate(async scope=>{
    const {availableSubstitutions,rankSubstitutionsForSlot}=await import("/src/football-substitutions.js");
    const {conditionFor,freshnessFor,isInjured}=await import("/src/football-player-condition.js");
    const {substitutionChoiceEvent,choiceKey,normalizeChoiceRegister}=await import("/src/football-manager-choice-register.js");
    const key="hgfm.modeSessions.v1", envelope=JSON.parse(localStorage.getItem(key));
    const league=envelope.sessions.league,session=league.matchday.session;
    if(!session.opponent.matchupStyles?.length)session.opponent.matchupStyles=["high_press"];
    const index=Number(session.phase.split("_")[1])-1, period=session.timeline.at(-1);
    const minute=period.range.to;
    const {onPitch,bench,remaining}=availableSubstitutions(session);
    const conditions=league.playerCondition||JSON.parse(localStorage.getItem("hgfm.playerCondition.v1")||"[]");
    const bands={};
    for(const player of bench){
      const c=conditionFor(conditions,player.playerId);
      if(!isInjured(c))bands[player.playerId]=Math.floor(freshnessFor(c)/20);
    }
    const candidate=onPitch.map(out=>({out,event:substitutionChoiceEvent(session,out,
      rankSubstitutionsForSlot({session,outPlayerId:out.playerId,minute,gameState:"level"}),
      minute,remaining,index,bands)})).find(c=>c.event);
    if(!candidate)throw new Error("Expected a real lineup and at least two eligible bench candidates");
    const {out,event}=candidate, option=event.options[0],r=normalizeChoiceRegister(league.managerChoiceRegisters?.[scope]);
    for(const standing of ["leading","level","behind"]){
      const id=choiceKey(event,standing);
      r.entries=r.entries.filter(e=>e.key!==id);
      r.entries.push({key:id,eventId:event.id,title:event.title,standing,options:event.options,
        optionId:option.id,manualCount:3,reviewAfter:0,manualOnly:false});
    }
    league.managerChoiceRegisters={...league.managerChoiceRegisters,[scope]:r};
    session.liveMinute=period.range.from-1;
    localStorage.setItem(key,JSON.stringify(envelope));
    localStorage.setItem("hgfm.matchday.v1",JSON.stringify(league.matchday));
    return {id:session.id,index,slot:out.slotId,out:out.playerId,in:option.id,
      substitutions:(session.substitutions||[]).length,decisions:session.decisions.length};
  },scope);
  await page.reload();
  await expect(page.locator("#onboardingScreen")).toBeHidden();
  await openMatchday(page);
  const read=()=>page.evaluate(({scope,fixture})=>{
    const league=JSON.parse(localStorage.getItem("hgfm.modeSessions.v1")).sessions.league;
    const s=league.matchday.session,r=league.managerChoiceRegisters[scope];
    return {count:(s.substitutions||[]).length,decisions:s.decisions.length,
      player:s.lineupSnapshot.find(p=>p.slotId===fixture.slot)?.playerId,
      last:s.substitutions?.at(-1)||null,
      history:r.history.filter(h=>h.encounterId===JSON.stringify([fixture.id,fixture.index,"substitution:"+fixture.slot]))};
  },{scope,fixture});
  expect(await read()).toMatchObject({count:fixture.substitutions,decisions:fixture.decisions,player:fixture.out,history:[]});
  await result.getByRole("button",{name:"Hopp til pausen"}).click();
  const subs=result.locator(".match-subs");
  if(!await subs.evaluate(el=>el.open))await subs.locator(":scope > summary").click();
  const saved=subs.locator("[data-saved-substitution]");
  await expect(saved).toHaveCount(1);
  await expect(saved).toBeVisible();
  expect(await read()).toMatchObject({count:fixture.substitutions,decisions:fixture.decisions,player:fixture.out,history:[]});
  await saved.click();
  await expect.poll(read).toMatchObject({count:fixture.substitutions+1,decisions:fixture.decisions,
    player:fixture.in,last:{outPlayerId:fixture.out,inPlayerId:fixture.in,slotId:fixture.slot},
    history:[{source:"automatic",optionId:fixture.in,eventIndex:fixture.index}]});
  await expect(saved).toHaveCount(0);
});


// Use an actual recorded focus context from the match reservation rather than
// inventing a key in the fixture. Revisit the same context in a fresh training
// phase and require an explicit click; recording belongs to reservation only.
test("Valgregister V6: treningsfokus velges eksplisitt og registreres én gang ved kampreservasjon", async ({page})=>{
  test.setTimeout(120_000);
  const scope="league:matchday_scene_v1";
  const snapshot=await page.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
  const read=()=>page.evaluate(scope=>{
    const league=JSON.parse(localStorage.getItem("hgfm.modeSessions.v1")).sessions.league;
    const r=league.managerChoiceRegisters?.[scope];
    return {focus:league.weeklyTrainingFocus,matchId:league.matchday?.session?.id||null,
      entries:r?.entries?.filter(e=>e.eventId.startsWith("training_focus:"))||[],
      history:r?.history?.filter(h=>JSON.parse(h.encounterId)[2]==="training_focus")||[]};
  },scope);
  expect(await read()).toMatchObject({history:[],matchId:null});
  await prepareAndOpenPreMatch(page);
  await expect.poll(async()=>(await read()).history.length).toBe(1);
  const first=await read();
  expect(first.focus.appliedSessionId).toBe(first.matchId);
  expect(first.history[0]).toMatchObject({source:"manual",optionId:first.focus.focusId,matchId:first.matchId});
  expect(first.entries).toHaveLength(1);
  expect(first.entries[0]).toMatchObject({manualCount:1,optionId:first.focus.focusId});
  await page.reload();
  await expect(page.locator("#onboardingScreen")).toBeHidden();
  expect((await read()).history).toEqual(first.history);

  // Return to the pre-reservation snapshot to simulate an already learned
  // context. The phase transitions here are fixture setup, not the feature
  // under test. Selection and reservation below use the real UI.
  await page.evaluate(({snapshot,entry,scope})=>{
    localStorage.clear();
    for(const [k,v] of Object.entries(snapshot))localStorage.setItem(k,v);
    const key="hgfm.modeSessions.v1",env=JSON.parse(localStorage.getItem(key));
    const league=env.sessions.league;
    league.clubWeekState={...league.clubWeekState,phase:"training"};
    league.teamMerits={...league.teamMerits,clubWeekState:league.clubWeekState};
    league.weeklyTrainingFocus=null;
    league.managerChoiceRegisters={...league.managerChoiceRegisters,[scope]:{
      version:1,enabled:true,completed:[],history:[],
      entries:[{...entry,manualCount:3,reviewAfter:0,manualOnly:false}]
    }};
    localStorage.setItem(key,JSON.stringify(env));
    localStorage.setItem("hgfm.teamMerits.v1",JSON.stringify(league.teamMerits));
    localStorage.setItem("hgfm.clubWeekState.v1",JSON.stringify(league.clubWeekState));
    localStorage.removeItem("hgfm.weeklyTrainingFocus.v1");
  },{snapshot,entry:first.entries[0],scope});
  await page.reload();
  await expect(page.locator("#onboardingScreen")).toBeHidden();
  await page.locator('.main-nav [role="tab"][data-tab-target="tactics"]').click();
  await page.locator('.app-subtab[data-tab-target="trening"]').click();
  await page.locator("#trainingDayChangeFocus").click();
  const saved=page.locator("#managerTeamChoiceDrawerBody [data-saved-training-focus]");
  await expect(saved).toBeVisible();
  expect(await read()).toMatchObject({focus:null,history:[],matchId:null});
  await saved.click();
  await expect.poll(read).toMatchObject({focus:{focusId:first.focus.focusId,
    choiceReuseKey:first.entries[0].key,appliedSessionId:null},history:[],matchId:null});
  await page.reload();
  await expect(page.locator("#onboardingScreen")).toBeHidden();
  expect(await read()).toMatchObject({focus:{focusId:first.focus.focusId,
    choiceReuseKey:first.entries[0].key,appliedSessionId:null},history:[],matchId:null});
  await page.evaluate(()=>{
    const key="hgfm.modeSessions.v1",env=JSON.parse(localStorage.getItem(key)),league=env.sessions.league;
    league.clubWeekState={...league.clubWeekState,phase:"matchday"};
    league.teamMerits={...league.teamMerits,clubWeekState:league.clubWeekState};
    localStorage.setItem(key,JSON.stringify(env));
    localStorage.setItem("hgfm.teamMerits.v1",JSON.stringify(league.teamMerits));
    localStorage.setItem("hgfm.clubWeekState.v1",JSON.stringify(league.clubWeekState));
  });
  await page.reload();
  await expect(page.locator("#onboardingScreen")).toBeHidden();
  await prepareAndOpenPreMatch(page);
  await expect.poll(async()=>(await read()).history.length).toBe(1);
  const reused=await read();
  expect(reused.focus.appliedSessionId).toBe(reused.matchId);
  expect(reused.history[0]).toMatchObject({source:"automatic",optionId:first.focus.focusId,matchId:reused.matchId});
  await page.reload();
  await expect(page.locator("#onboardingScreen")).toBeHidden();
  expect((await read()).history).toEqual(reused.history);
});

for(const fixture of [
  {name:"Brann hjemme, standard",tag:"@fine-clock-pilot",opponent:"brann",venue:"home"},
  {name:"Molde borte, eksplisitt pilot",tag:"@fine-clock-expanded",opponent:"molde",venue:"away"}
]){
test("femminutters ligapilot spiller 90 minutter og gjenopptar siste blokk: "+fixture.name, {tag:fixture.tag}, async ({page})=>{
  test.setTimeout(120000);
  await page.clock.install();
  await prepareAndOpenPreMatch(page);
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("hgfm.modeSessions.v1")).sessions.league.matchday);
  const pre=await read();
  expect(pre.session.formationSnapshot.id).toBe("modern_433");
  expect(pre.session.opponent.id).toBe(fixture.opponent);
  expect(pre.session.opponent.homeAway).toBe(fixture.venue);
  expect(pre.session.events).toHaveLength(3);
  expect(pre.session.events.some(e=>/scenario|opp_set_piece/.test(e.id))).toBe(false);
  await page.locator(".matchday-kickoff-button").click();
  const result=page.locator("#matchdayResult");
  for(const [i,end,count] of [[0,20,4],[1,45,9],[2,70,14]]){
    const s=(await read()).session;
    expect(s.matchClockVersion).toBe(2);
    expect(s.timeline).toHaveLength(count);
    expect(s.timeline.at(-1).range.to).toBe(end);
    expect(s.decisions).toHaveLength(i);
    await result.getByRole("button",{name:"Hopp til pausen"}).click();
    const at=(await read()).session;
    expect(at.liveMinute).toBe(end);
    const choice=result.locator(".matchday-event-card .matchday-decision-button").first();
    await expect(choice).toBeEnabled();
    await choice.click();
  }
  const pending=await read();
  expect(pending.session.phase).toBe("final_playback");
  expect(pending.session.timeline).toHaveLength(18);
  expect(pending.session.decisions).toHaveLength(3);
  expect(pending.session.timeline.at(-1).range.to).toBe(90);
  expect(pending.lastMatch?.id??null).toBe(pre.lastMatch?.id??null);
  await page.reload();
  await expect(page.locator("#onboardingScreen")).toBeHidden();
  await openMatchday(page);
  const restored=(await read()).session;
  expect(restored.id).toBe(pending.session.id);
  expect(restored.timeline).toEqual(pending.session.timeline);
  expect(restored.decisions).toEqual(pending.session.decisions);
  await result.getByRole("button",{name:"Hopp til full tid"}).click();
  await expect(result.getByRole("button",{name:"Åpne kamprapport"})).toBeVisible();
  expect((await read()).session.liveMinute).toBe(90);
  await result.getByRole("button",{name:"Åpne kamprapport"}).click();
  const done=await read();
  expect(done.session).toBeNull();
  expect(done.lastMatch.matchClockVersion).toBe(2);
  expect(done.lastMatch.score).toEqual(pending.session.score);
  expect(done.lastMatch.timeline).toHaveLength(18);
  await expectNoHorizontalOverflow(page);
});
}


// Real catalogue XI from the V7 runtime coverage matrix. The browser starts
// from an engine-created pre-match save, not from an invented skill snapshot.
// This validates the actual UI/restore/clock path; squad recruitment is separate.
test("individuell markering: Molde mot Rosenborg, valg, gjenopptak og kampfase", async ({page})=>{
  test.setTimeout(120_000);
  await page.setViewportSize({width:820,height:1180});
  await page.clock.install();
  const {readFileSync}=await import("node:fs");
  const read=name=>JSON.parse(readFileSync(new URL("../../data/"+name+".json",import.meta.url),"utf8"));
  const {calculateTeamFit}=await import("../../dist/index.js");
  const {adaptHgFormations}=await import("../../src/hg-football-formation-adapter.js");
  const {normalizeAttributeCatalogue,derivePlayerAttributeIndex}=await import("../../src/football-player-attributes.js");
  const {listPlayableClubPoolPlayers}=await import("../../src/football-club-squad.js");
  const {createMatchdaySession}=await import("../../src/football-matchday-engine.js");
  const {individualMarkingChoiceEvent,choiceKey}=await import("../../src/football-manager-choice-register.js");
  const players=read("football_players").players,roles=read("football_roles").roles;
  const attrs=derivePlayerAttributeIndex(players,{catalogue:normalizeAttributeCatalogue(read("football_attributes")),roles}).profiles;
  const roster=listPlayableClubPoolPlayers({clubId:"molde",players}).map(p=>({...p,attributes:attrs[p.id]}));
  const formation=adaptHgFormations(read("hgFootball/formations"),null).find(f=>f.id==="modern_4231");
  const tactic=read("football_tactics").tactics.find(t=>t.id==="positional_overloads");
  const lineup=Object.fromEntries([
    ["gk","eddie_gustafsson","line_keeper"],["lb1","arthur_albiston","support_fullback"],
    ["cb1","einar_sekkeseter","ball_playing_centre_back"],["cb2","age_hareide","ball_playing_centre_back"],
    ["rb1","martin_linnes","support_fullback"],["dm1","makhtar_thioune","balancing_six"],
    ["dm2","harmeet_singh","balancing_six"],["am1","jan_berg","pressing_midfielder"],
    ["am2","eirik_hestad","pressing_midfielder"],["am3","bjarki_gunnlaugsson","pressing_midfielder"],
    ["st1","david_datro_fofana","linking_striker"]
  ].map(([slot,playerId,roleId])=>[slot,{playerId,roleId}]));
  expect(Object.values(lineup).every(p=>roster.some(r=>r.id===p.playerId))).toBe(true);
  const fit=calculateTeamFit({lineup,formation,tactic,players:roster,roles});
  expect(fit.completeCount).toBe(11);
  const profile=read("football_league_club_profiles").profiles.find(p=>p.clubId==="rosenborg");
  const club=read("football_clubs").clubs.find(c=>c.id==="rosenborg");
  const opponent={...profile,id:club.id,name:club.name,strength:club.strength,isClubProfile:true,
    isPlayoff:false,homeAway:"away",round:2,matchId:"matchday-r2-0"};
  const session=createMatchdaySession({teamFit:fit,formation,tactic:{...tactic,markingSystem:"man_oriented"},
    opponent,roles,activeClassifications:[],opponentIdentityContext:{formations:read("football_formations").formations,players}});
  const event=individualMarkingChoiceEvent(session,-1);
  expect(event?.targetName).toBe("Alexander Søderlund");
  expect(event.options.map(o=>o.id).sort()).toEqual(["age_hareide","einar_sekkeseter"]);
  const scope="league:matchday_scene_v1";
  // Seed a legitimate saved preference to check that reuse still requires a click.
  const learned={version:1,enabled:true,completed:[],history:[],entries:[{
    key:choiceKey(event,"level"),eventId:event.id,title:event.title,standing:"level",options:event.options,
    optionId:"age_hareide",manualCount:3,reviewAfter:0,manualOnly:false}]};
  await page.evaluate(({session,learned,scope,lineup})=>{
    const swap=id=>id==="molde"?"rosenborg":id==="rosenborg"?"molde":id;
    const seasonKey="historygo-football-manager.league-season.v3";
    const season=JSON.parse(localStorage.getItem(seasonKey));
    season.managerClubId="molde";
    for(const club of season.clubs)club.isManager=club.id==="molde";
    for(const round of season.fixtures)for(const match of round.matches){
      match.homeClubId=swap(match.homeClubId);match.awayClubId=swap(match.awayClubId);
      if(match.id==="matchday-r2-0"){match.homeClubId="rosenborg";match.awayClubId="molde";}
      if(match.id==="matchday-r2-1"){match.homeClubId="brann";match.awayClubId="viking";}
    }
    localStorage.setItem(seasonKey,JSON.stringify(season));
    const gameKey="hgfm.gameStartState.v1",game=JSON.parse(localStorage.getItem(gameKey));
    Object.assign(game,{takeoverClubId:"molde",clubName:"Molde"});
    localStorage.setItem(gameKey,JSON.stringify(game));
    const key="hgfm.modeSessions.v1",envelope=JSON.parse(localStorage.getItem(key));
    const league=envelope.sessions.league,matchday={session,lastMatch:null,lastSeenMatchId:null};
    Object.assign(league,{matchday,selectedFormationId:"modern_4231",selectedTacticId:"positional_overloads",
      selectedMarkingSystem:"man_oriented",lineup,managerChoiceRegisters:{[scope]:learned}});
    localStorage.setItem(key,JSON.stringify(envelope));
    localStorage.setItem("hgfm.matchday.v1",JSON.stringify(matchday));
  },{session,learned,scope,lineup});
  await page.reload();
  await openMatchday(page);
  const result=page.locator("#matchdayResult"),panel=result.locator("[data-individual-marking]");
  const readSaved=()=>page.evaluate(scope=>{
    const l=JSON.parse(localStorage.getItem("hgfm.modeSessions.v1")).sessions.league;
    return {session:l.matchday.session,history:l.managerChoiceRegisters[scope].history};
  },scope);
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("Alexander Søderlund");
  await expect(panel.locator("[data-individual-marker]")).toHaveCount(2);
  expect((await readSaved()).session.individualMarking).toBeUndefined();
  await panel.locator("[data-saved-individual-marking]").click();
  await expect(panel.locator('[data-individual-marker="age_hareide"]')).toHaveAttribute("aria-pressed","true");
  expect((await readSaved()).history).toHaveLength(0);
  await page.reload();
  await openMatchday(page);
  await expect(panel.locator('[data-individual-marker="age_hareide"]')).toHaveAttribute("aria-pressed","true");
  await panel.locator('[data-individual-marker="einar_sekkeseter"]').click();
  await expect(panel.locator('[data-individual-marker="einar_sekkeseter"]')).toHaveAttribute("aria-pressed","true");
  expect((await readSaved()).history).toHaveLength(0);
  await page.locator(".matchday-kickoff-button").click();
  const started=await readSaved();
  expect(started.history.filter(h=>JSON.parse(h.encounterId)[2]==="individual_marking:kickoff")).toHaveLength(1);
  expect(started.history.find(h=>JSON.parse(h.encounterId)[2]==="individual_marking:kickoff")).toMatchObject({optionId:"einar_sekkeseter",source:"manual"});
  expect(started.session.timeline[0].tacticalPhase.evidence.runMarking.individualMarking).toMatchObject({
    markerId:"einar_sekkeseter",targetId:event.targetId});
  await expect(panel).toHaveCount(0);
  await result.getByRole("button",{name:"Hopp til pausen"}).click();
  const summary=result.locator("details.match-plan-switcher > summary").first();
  if(await summary.locator("..").getAttribute("open")===null)await summary.click();
  await expect(panel).toBeVisible();
  await result.locator("#matchdayMarkingSystemSelect").selectOption("zonal");
  await expect(panel).toHaveCount(0);
  expect((await readSaved()).session.individualMarking).toBeUndefined();
  expect((await readSaved()).session.timeline[0]).toEqual(started.session.timeline[0]);
  // Finish the real match after removing the assignment. Earlier evidence must
  // remain available in the report, but later zonal periods must not count.
  const decision=result.locator(".matchday-event-card .matchday-decision-button").first();
  for(let i=0;i<3;i++){
    if(i>0)await result.getByRole("button",{name:"Hopp til pausen"}).click();
    await decision.click();
  }
  await expect(page.locator("#matchdayCommand .matchday-scene")).toHaveAttribute("data-phase","report");
  const drawer=result.locator(".matchday-detail-drawer");
  if(await drawer.getAttribute("open")===null)await drawer.locator(":scope > summary").click();
  const review=drawer.locator("[data-individual-marking-review]");
  await expect(review).toBeVisible();
  await expect(review.locator("[data-marking-review-segment]")).toHaveCount(1);
  await expect(review).toContainText("Einar Sekkeseter");
  await expect(review).toContainText("Alexander Søderlund");
  await expect(review).toContainText("Åge Hareide");
  await expect(review).toContainText("Sikring:");
  const instructionReview=drawer.locator("[data-individual-marking-instructions]");
  await expect(instructionReview).toBeVisible();
  await expect(instructionReview).toContainText("1 perioder med oppgave");
  await expect(instructionReview).toContainText("Ingen gyldig individuell oppgave");
  const beforeInstructions=await instructionReview.textContent();
  const beforeReport=await review.textContent();
  await page.reload();
  await openMatchday(page);
  if(await drawer.getAttribute("open")===null)await drawer.locator(":scope > summary").click();
  await expect(review).toHaveText(beforeReport);
  await expect(instructionReview).toHaveText(beforeInstructions);
  await expectNoHorizontalOverflow(page);
});

test("bredt kampsenter samler kampbildet og managergrep uten dupliserte kontroller", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 1024 });
  await prepareAndOpenPreMatch(page);
  await page.clock.install();
  await page.locator("#matchdayCommand .matchday-scene-action").click();
  const result = page.locator("#matchdayResult");
  const workspace = result.locator(".matchday-live-workspace");
  const live = workspace.locator(".matchday-live-view");
  const desk = workspace.locator(".matchday-manager-desk");
  await expect(live).toHaveCount(1);
  await expect(desk).toHaveCount(1);
  await expect(live.locator(".match-flow")).toBeVisible();
  await expect(desk.locator(".matchday-event-card")).toBeVisible();
  const positions = await workspace.evaluate(el => {
    const a = el.querySelector(".matchday-live-view").getBoundingClientRect();
    const b = el.querySelector(".matchday-manager-desk").getBoundingClientRect();
    return { separate: a.right <= b.left, aligned: Math.abs(a.top-b.top) <= 2 };
  });
  expect(positions).toEqual({ separate: true, aligned: true });
  const choice = desk.locator(".matchday-event-card .matchday-decision-button").first();
  await expect(choice).toBeDisabled();
  await live.getByRole("button", { name: "Hopp til pausen" }).click();
  await expect(choice).toBeEnabled();
  await expect(desk.locator(".match-plan-switcher").first()).toBeVisible();
  await expect(desk.locator(".match-subs")).toBeVisible();
  await expectNoHorizontalOverflow(page);
  const before = await page.evaluate(() => localStorage.getItem("hgfm.matchday.v1"));
  await page.setViewportSize({ width: 390, height: 844 });
  const mobile = await workspace.evaluate(el => {
    const a = el.querySelector(".matchday-live-view").getBoundingClientRect();
    const b = el.querySelector(".matchday-manager-desk").getBoundingClientRect();
    return a.bottom <= b.top;
  });
  expect(mobile).toBe(true);
  await expect(choice).toBeEnabled();
  expect(await page.evaluate(() => localStorage.getItem("hgfm.matchday.v1"))).toBe(before);
  await expectNoHorizontalOverflow(page);
  const label = await choice.textContent();
  await choice.click();
  const recorded = await page.evaluate(() => JSON.parse(localStorage.getItem("hgfm.matchday.v1")).session.decisions.at(-1));
  expect(recorded.optionLabel).toBe(label);
  await expect(workspace.locator(".matchday-latest-decision .matchday-decision-title").first()).toHaveText(label);
});


// Only the injury draw at a revealed pause is controlled by this fixture.
// The real match engine still generates each preceding block and validates the save.
async function revealCoachPause(page,result,draw) {
  await page.evaluate(value=>{
    window.__coachPauseRandom=Math.random;
    Math.random=()=>value;
  },draw);
  try {
    await result.getByRole("button",{name:"Hopp til pausen",exact:true}).click();
  } finally {
    await page.evaluate(()=>{
      Math.random=window.__coachPauseRandom;
      delete window.__coachPauseRandom;
    });
  }
}

async function prepareHealthyCoachMatch(page) {
  await page.clock.install();
  await prepareAndOpenPreMatch(page);
  const result=page.locator("#matchdayResult");
  const select=result.locator("[data-coach-ai-select]");
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("hgfm.modeSessions.v1")).sessions.league.matchday);
  await expect(select).toHaveValue("manual");
  const pre=(await read()).session;
  await select.selectOption("knutsen-glimt");
  expect((await read()).session).toMatchObject({id:pre.id,coachAIProfile:"knutsen-glimt",lineupSnapshot:pre.lineupSnapshot});
  // Known, healthy conditions are an explicit test fixture, not defaults
  // invented by the coach when the real career lacks physical status.
  await page.evaluate(async()=>{
    const {createCondition}=await import("/src/football-player-condition.js");
    const envelope=JSON.parse(localStorage.getItem("hgfm.modeSessions.v1"));
    const league=envelope.sessions.league,s=league.matchday.session;
    league.playerCondition=[...s.lineupSnapshot,...s.benchSnapshot].map(p=>({...createCondition(p.playerId,p.name),load:10}));
    localStorage.setItem("hgfm.modeSessions.v1",JSON.stringify(envelope));
  });
  await page.reload();
  await openMatchday(page);
  await expect(select).toHaveValue("knutsen-glimt");
  return {result,select,read};
}

test("Coach AI: eksplisitt trener, synlig pause, godkjent grep og lagring", {tag:"@fine-clock-pilot"}, async ({page})=>{
  test.setTimeout(120000);
  const {result,select,read}=await prepareHealthyCoachMatch(page);
  await result.locator(".matchday-kickoff-button").click();
  await expect(result.locator("[data-coach-ai-action]")).toHaveCount(0);
  await revealCoachPause(page,result,0.99);
  const before=(await read()).session;
  expect(before.liveMinute).toBe(20);
  expect(before.decisions).toHaveLength(0);
  expect(before.pendingMatchInjury).toBeFalsy();
  const action=result.locator("[data-coach-ai-action]");
  await expect(action, await result.locator("[data-coach-ai-panel=live]").innerText()).toBeVisible();
  const kind=await action.getAttribute("data-coach-ai-action");
  await action.click();
  const after=(await read()).session;
  expect(after.coachAIHistory).toHaveLength(1);
  expect(after.coachAIHistory[0]).toMatchObject({profileId:"knutsen-glimt",minute:20,kind});
  expect(after.timeline.slice(0,4)).toEqual(before.timeline);
  if(kind==="event"){
    expect(after.decisions).toHaveLength(1);
    expect(after.decisions[0].coachAIProfile).toBe("knutsen-glimt");
    await revealCoachPause(page,result,0.99);
  }
  await select.selectOption("manual");
  await expect(action).toHaveCount(0);
  await page.reload();
  await openMatchday(page);
  expect((await read()).session.coachAIHistory).toEqual(after.coachAIHistory);
  await expect(select).toHaveValue("manual");
  // Finish via ordinary, manual manager controls; the AI report survives.
  for(let i=(await read()).session.decisions.length;i<3;i++){
    const choice=result.locator(".matchday-event-card .matchday-decision-button").first();
    if(!(await choice.isEnabled()))await revealCoachPause(page,result,0.99);
    await choice.click();
  }
  await result.getByRole("button",{name:"Hopp til full tid"}).click();
  await result.getByRole("button",{name:"Åpne kamprapport"}).click();
  const done=await read();
  expect(done.session).toBeNull();
  expect(done.lastMatch.coachAIHistory).toEqual(after.coachAIHistory);
  expect(done.lastMatch.timeline).toHaveLength(18);
  await expectNoHorizontalOverflow(page);
});

test("Coach AI: skade ved første managerpause blokkerer grepet", {tag:"@fine-clock-pilot"}, async ({page})=>{
  test.setTimeout(120000);
  const {result,select,read}=await prepareHealthyCoachMatch(page);
  await result.locator(".matchday-kickoff-button").click();
  // Force the canonical medical engine to produce its pending injury.
  await revealCoachPause(page,result,0);
  const session=(await read()).session;
  expect(session.liveMinute).toBe(20);
  expect(session.pendingMatchInjury).toMatchObject({minute:20});
  expect(session.decisions).toHaveLength(0);
  expect(session.coachAIHistory??[]).toHaveLength(0);
  await expect(result.locator("[data-coach-ai-action]")).toHaveCount(0);
  await expect(select).toBeDisabled();
});

test("Coach AI klubbuke: karrierevalg gjenopprettes og følger kampøkten", {tag:"@fine-clock-pilot"}, async ({page})=>{
  await openMatchday(page);
  const panel=page.locator("#matchdayCommand [data-coach-career]");
  const select=panel.locator("[data-coach-career-select]");
  await expect(select).toHaveValue("manual");
  await select.selectOption("eggen-rbk-1990s");
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("hgfm.modeSessions.v1")).sessions.league);
  const chosen=await read();
  expect(chosen.coachAICareer).toMatchObject({saveId:"matchday_scene_v1",profileId:"eggen-rbk-1990s",history:[]});
  expect(chosen.matchday.session).toBeNull();
  await page.reload();
  await openMatchday(page);
  await expect(select).toHaveValue("eggen-rbk-1990s");
  await page.locator("#matchdayCommand .matchday-scene-action").click();
  await expect(page.locator(".matchday-kickoff-button")).toBeVisible();
  const pre=(await read()).matchday.session;
  expect(pre.coachAIProfile).toBe("eggen-rbk-1990s");
  expect(pre.timeline).toHaveLength(0);
  await expect(page.locator("#matchdayResult [data-coach-ai-select]")).toHaveValue("eggen-rbk-1990s");
  await expectNoHorizontalOverflow(page);
});

test("Coach AI klubbuke: godkjent treningsprogram og fokus, ingen utdaterte forslag", {tag:"@fine-clock-pilot"}, async ({page})=>{
  test.setTimeout(120000);
  // Use the actual migrated squad from the existing league fixture. Supply
  // physical status explicitly, rather than inventing missing data in AI.
  await page.evaluate(async()=>{
    const {createCondition}=await import("/src/football-player-condition.js");
    const envelope=JSON.parse(localStorage.getItem("hgfm.modeSessions.v1"));
    const league=envelope.sessions.league;
    const ids=[...new Set([...(league.teamMerits?.squadPlayerIds||[]),...Object.values(league.lineup||{}).map(r=>r.playerId)].filter(Boolean))];
    if(ids.length<11)throw Error("Fixture roster missing");
    league.playerCondition=ids.map(id=>({...createCondition(id,id),load:10}));
    league.clubWeekState={...league.clubWeekState,phase:"training"};
    league.weeklyTrainingFocus=null;
    league.weeklyTrainingProgram=null;
    league.matchday={lastMatch:null,session:null};
    localStorage.setItem("hgfm.modeSessions.v1",JSON.stringify(envelope));
  });
  await page.reload();
  await openMatchday(page);
  const panel=page.locator("#matchdayCommand [data-coach-career]");
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("hgfm.modeSessions.v1")).sessions.league);
  await panel.locator("[data-coach-career-select]").selectOption("knutsen-glimt");
  await panel.locator('[data-coach-prep-kind="program"]').click();
  const accept=panel.locator('[data-coach-prep-accept="program"]');
  await expect(accept).toBeVisible();
  expect((await read()).weeklyTrainingProgram).toBeNull();
  // Simulate another tab changing the saved career while the preview is open.
  await page.evaluate(()=>{
    const envelope=JSON.parse(localStorage.getItem("hgfm.modeSessions.v1"));
    envelope.sessions.league.coachAICareer.revision++;
    localStorage.setItem("hgfm.modeSessions.v1",JSON.stringify(envelope));
  });
  await accept.click();
  await expect(accept).toBeDisabled();
  expect((await read()).weeklyTrainingProgram).toBeNull();
  await page.reload();
  await openMatchday(page);
  await panel.locator('[data-coach-prep-kind="program"]').click();
  await expect(accept).toBeVisible();
  await accept.click();
  const programmed=await read();
  expect(programmed.weeklyTrainingProgram.programId).toBeTruthy();
  expect(programmed.coachAICareer.history).toHaveLength(1);
  expect(programmed.coachAICareer.history[0].action.programId).toBe(programmed.weeklyTrainingProgram.programId);
  await expect(panel.locator('[data-coach-prep-kind="program"]')).toHaveCount(0);
  await panel.locator('[data-coach-prep-kind="focus"]').click();
  const focus=panel.locator('[data-coach-prep-accept="focus"]');
  await expect(focus).toBeVisible();
  await focus.click();
  await expect.poll(async()=>(await read()).coachAICareer.history.length).toBe(2);
  const focused=await read();
  expect(focused.weeklyTrainingFocus.focusId).toBe(focused.coachAICareer.history[1].action.focusId);
  expect(focused.weeklyTrainingFocus.coachAIProfile).toBe("knutsen-glimt");
  expect(focused.matchday.session).toBeNull();
  await page.reload();
  await openMatchday(page);
  expect((await read()).coachAICareer.history).toEqual(focused.coachAICareer.history);
  await expectNoHorizontalOverflow(page);
});


test("Coach AI Play/Pause: delegation stops before a queued step and never resumes on reload", {tag:"@fine-clock-pilot"}, async ({page})=>{
  await openMatchday(page);
  const panel=page.locator("#matchdayCommand [data-coach-career]");
  await panel.locator("[data-coach-career-select]").selectOption("knutsen-glimt");
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("hgfm.modeSessions.v1")).sessions.league);
  const before=await read();
  // Two synchronous clicks deliberately run before the scheduled coach tick.
  await panel.locator("[data-coach-auto-toggle]").evaluate(button=>{
    button.click();
    document.querySelector("#matchdayCommand [data-coach-auto-toggle]").click();
  });
  await expect(panel.locator("[data-coach-auto-toggle]")).toHaveAttribute("aria-pressed","false");
  await page.waitForTimeout(500);
  expect((await read()).coachAICareer).toEqual(before.coachAICareer);
  expect((await read()).clubWeekState).toEqual(before.clubWeekState);
  await page.reload();
  await openMatchday(page);
  await expect(panel.locator("[data-coach-auto-toggle]")).toHaveAttribute("aria-pressed","false");
});

test("Coach AI Play starts the canonical match clock and Pause preserves its cursor", {tag:"@fine-clock-pilot"}, async ({page})=>{
  await prepareAndOpenPreMatch(page);
  const result=page.locator("#matchdayResult");
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("hgfm.modeSessions.v1")).sessions.league.matchday.session);
  const initial=await read();
  await result.locator("[data-coach-ai-select]").selectOption("knutsen-glimt");
  await result.locator("[data-coach-auto-toggle]").click();
  await expect.poll(async()=>(await read()).phase).toBe("event_1");
  await expect.poll(async()=>(await read()).liveMinute).toBeGreaterThan(0);
  await result.locator("[data-coach-auto-toggle]").click();
  const paused=await read();
  expect(paused.id).toBe(initial.id);
  expect(paused.matchClockVersion).toBe(2);
  await page.waitForTimeout(500);
  expect((await read()).liveMinute).toBe(paused.liveMinute);
  await expect(result.locator("[data-coach-auto-toggle]")).toHaveAttribute("aria-pressed","false");
});

test("Coach AI season: registered full time advances exactly one week and never restarts on reload", {tag:"@fine-clock-pilot"}, async ({page})=>{
  test.setTimeout(120000);
  await page.clock.install();
  await openMatchday(page);
  const command=page.locator("#matchdayCommand");
  await command.locator("[data-coach-career-select]").selectOption("knutsen-glimt");
  await expect(command.locator("[data-coach-auto-mode]")).toHaveValue("fixture");
  await command.locator("[data-coach-auto-mode]").selectOption("season");
  await expect(command.locator("[data-coach-auto-mode]")).toHaveValue("season");
  await command.locator(".matchday-scene-action").click();
  const result=page.locator("#matchdayResult");
  await result.locator(".matchday-kickoff-button").click();
  for(let i=0;i<3;i++){
    await result.getByRole("button",{name:"Hopp til pausen"}).click();
    await result.locator(".matchday-event-card .matchday-decision-button").first().click();
  }
  await result.getByRole("button",{name:"Hopp til full tid"}).click();
  await result.getByRole("button",{name:"Åpne kamprapport"}).click();
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("hgfm.modeSessions.v1")).sessions.league);
  await expect.poll(async()=>(await read()).clubWeekState.phase).toBe("review");
  const finished=await read();
  expect(finished.leagueSeason.currentRound).toBe(3);
  expect(finished.matchday.lastMatch.leagueContext.fixtureId).toBe("matchday-r2-0");
  await command.locator("[data-coach-auto-toggle][data-review-only]").click();
  await expect.poll(async()=>(await read()).clubWeekState.week).toBe(2);
  const next=await read();
  expect(next.leagueSeason.currentRound).toBe(3);
  expect(next.leagueSeason.completedMatchIds).toEqual(finished.leagueSeason.completedMatchIds);
  expect(next.matchday.lastMatch.id).toBe(finished.matchday.lastMatch.id);
  const pause=command.locator('[data-coach-auto-toggle][aria-pressed="true"]');
  if(await pause.count())await pause.click();
  await page.reload();
  await openMatchday(page);
  await expect(command.locator("[data-coach-auto-toggle]")).toHaveAttribute("aria-pressed","false");
  expect((await read()).clubWeekState.week).toBe(2);
  expect((await read()).leagueSeason.currentRound).toBe(3);
});
