import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    localStorage.setItem("hgfm.onboarded.v1", "1");
    localStorage.setItem("hgfm.gameStartState.v1", JSON.stringify({
      selectedMode: "league",
      activeLeagueSaveId: "responsive_tactics_ui_v1",
      clubName: "Rosenborg",
      takeoverClubId: "rosenborg",
      managerName: "Manager",
      leagueName: "Eliteserien",
      leagueSeasonStatus: "active",
      boardExpectation: "Øvre halvdel"
    }));
  });
  await page.goto("/");
  await expect(page.locator("#onboardingScreen")).toBeHidden();
  await page.locator('.main-nav [data-tab-target="tactics"]').click();
  await expect(page.locator("#fmResponsiveTacticsGrid")).toBeVisible();
});

test("landskap på iPad viser to formasjonstavler, spillerliste og original benk", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(page.locator("#lineupSlots")).toBeVisible();
  await expect(page.locator("#fmPhasePitch")).toBeVisible();
  await expect(page.locator("#fmTacticsSquad")).toBeVisible();
  await expect(page.locator("#benchPlayersList")).toBeAttached();

  await expect.poll(async () => page.locator("#lineupSlots .player-chip").count()).toBe(11);
  await expect.poll(async () => page.locator("#fmPhasePitch .fm-phase-player").count()).toBe(11);
  await expect.poll(async () => page.locator("#fmTacticsSquadRows .fm-squad-row").count()).toBe(11);

  const ownership = await page.evaluate(() => ({
    benchParent: document.querySelector("#benchPlayersList")?.closest(".fm-tactics-bench")?.classList.contains("pitch-bench"),
    lineupParent: document.querySelector("#lineupSlots")?.closest(".pitch-stage")?.classList.contains("pitch-stage")
  }));
  expect(ownership).toEqual({ benchParent: true, lineupParent: true });
});

test("mobil stående bruker store faner uten å duplisere den spillbare banen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("#lineupSlots")).toBeVisible();
  await expect(page.locator("#fmPhasePitch")).toBeHidden();
  await page.locator('[data-fm-view="phase"]').click();
  await expect(page.locator("#fmPhasePitch")).toBeVisible();
  await expect(page.locator("#lineupSlots")).toBeHidden();
  await page.locator('[data-fm-view="squad"]').click();
  await expect(page.locator("#fmTacticsSquad")).toBeVisible();
  await expect(page.locator("#fmPhasePitch")).toBeHidden();
  await page.locator('[data-fm-view="pitch"]').click();
  await expect(page.locator("#lineupSlots")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("320–430px viser en tettere bane- og benkflate uten å redusere spillebrikkene", async ({ page }) => {
  for (const width of [320, 360, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    const pitch = page.locator("#lineupSlots");
    await expect(pitch).toBeVisible();
    await expect(pitch.locator(".player-chip")).toHaveCount(11);
    await expect.poll(() => page.locator(".fm-tactics-grid > .pitch-stage").evaluate(
      (stage) => parseFloat(getComputedStyle(stage).paddingTop)
    )).toBe(8);

    const m = await page.evaluate(() => {
      const stage = document.querySelector(".fm-tactics-grid > .pitch-stage");
      const pitch = stage.querySelector("#lineupSlots");
      const hint = stage.querySelector(".pitch-hint");
      const hintButton = hint.querySelector(".shortcut-button");
      const chips = [...pitch.querySelectorAll(".player-chip")];
      const bench = document.querySelector(".fm-tactics-bench");
      const benchCard = bench.querySelector(".bench-player-card");
      const rect = pitch.getBoundingClientRect();
      return {
        stageGap: parseFloat(getComputedStyle(stage).rowGap),
        pitchRatio: rect.height / rect.width,
        pitchWidth: rect.width,
        chipCount: chips.length,
        chipHeights: chips.map((chip) => chip.getBoundingClientRect().height),
        chipButtons: chips.every((chip) => chip.tagName === "BUTTON"),
        hintWrap: getComputedStyle(hint).flexWrap,
        hintButtonHeight: hintButton.getBoundingClientRect().height,
        benchPadding: parseFloat(getComputedStyle(bench).paddingTop),
        benchCardPadding: benchCard ? parseFloat(getComputedStyle(benchCard).paddingTop) : null,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    });
    expect(m.stageGap, "pitch card gap at " + width).toBeLessThanOrEqual(7);
    expect(m.pitchRatio, "original 4:5 pitch ratio at " + width).toBeGreaterThan(1.23);
    expect(m.pitchRatio, "original 4:5 pitch ratio at " + width).toBeLessThan(1.27);
    expect(m.pitchWidth, "usable width at " + width).toBeGreaterThan(250);
    expect(m.chipCount).toBe(11);
    expect(m.chipButtons).toBe(true);
    expect(m.chipHeights.every((height) => height >= 40), "playable chips at " + width).toBe(true);
    expect(m.hintWrap).toBe("nowrap");
    expect(m.hintButtonHeight, "system action at " + width).toBeGreaterThanOrEqual(44);
    expect(m.benchPadding).toBeLessThanOrEqual(9);
    if (m.benchCardPadding !== null) {
      expect(m.benchCardPadding).toBeLessThanOrEqual(7);
    }
    expect(m.overflow, "no page overflow at " + width).toBeLessThanOrEqual(1);
  }
  await page.locator(".fm-tactics-grid > .pitch-stage .pitch-hint .shortcut-button").click();
  await expect(page.locator('[data-tab-section="system"]')).toBeVisible();
});

test("reservebenken viser flere kort uten dekorativ etikett på smale mobiler", async ({ page }) => {
  for (const width of [320, 360, 390, 430, 500]) {
    await page.setViewportSize({ width, height: 844 });
    const list = page.locator(".fm-tactics-bench #benchPlayersList");
    await expect(list).toBeAttached();

    // The reserve bench may legitimately be empty in a newly created save.
    // In that case, use a disposable display-only card to verify the CSS.
    const metrics = await list.evaluate((element) => {
      const existing = element.querySelector(".bench-player-card");
      const card = existing || document.createElement("button");
      if (!existing) {
        card.type = "button";
        card.className = "bench-player-card";
        card.innerHTML = "<strong>Testspiller</strong><span>Reserve</span>";
        element.appendChild(card);
      }
      const computed = getComputedStyle(card);
      const pseudo = getComputedStyle(card, "::before").content;
      const name = card.querySelector("strong");
      const result = {
        label: pseudo,
        basis: parseFloat(computed.flexBasis),
        height: card.getBoundingClientRect().height,
        namePresent: Boolean(name && name.textContent.trim()),
        listScrollable: getComputedStyle(element).overflowX === "auto",
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
      if (!existing) card.remove();
      return result;
    });

    if (width <= 430) {
      expect(metrics.label, "decorative label at " + width).toBe("none");
      expect(metrics.basis, "reserve card width at " + width).toBeGreaterThanOrEqual(138);
      expect(metrics.basis, "reserve card width at " + width).toBeLessThanOrEqual(146);
      expect(metrics.height, "reserve tap target at " + width).toBeGreaterThanOrEqual(44);
    } else {
      // Above the narrow-phone breakpoint, the prior appearance is preserved.
      expect(metrics.label, "desktop/medium label at " + width).not.toBe("none");
      expect(metrics.basis, "prior medium-width card at " + width).toBe(150);
    }
    expect(metrics.namePresent, "player name at " + width).toBe(true);
    expect(metrics.listScrollable, "horizontal reserve list at " + width).toBe(true);
    expect(metrics.overflow, "no page overflow at " + width).toBeLessThanOrEqual(1);
  }
});

test("mobil liggende har taktikkvisning og spillerliste samtidig", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator("#lineupSlots")).toBeVisible();
  await expect(page.locator("#fmTacticsSquad")).toBeVisible();
  await page.locator('[data-fm-view="phase"]').click();
  await expect(page.locator("#fmPhasePitch")).toBeVisible();
  await expect(page.locator("#fmTacticsSquad")).toBeVisible();
});

test("spillerprofil åpnes fra reell spiller-ID, ikke en ny score eller kopi av laguttaket", async ({ page }) => {
  await expect.poll(async () => page.locator("#fmTacticsSquadRows .fm-squad-row").count()).toBe(11);
  const player = page.locator("#fmTacticsSquadRows .fm-player-profile").first();
  if (await player.count()) {
    await player.click();
    await expect(page.locator("#managerPlayerProfileDialog")).toBeVisible();
  } else {
    await expect(page.locator("#fmTacticsSquadRows")).toContainText("Tom plass");
  }
});

test("fasebanen leser faktisk med/uten-ball-form fra valgt system, uten å endre elleveren", async ({ page }) => {
  await expect.poll(async () => page.locator("#lineupSlots .player-chip").count()).toBe(11);
  const formation = await page.evaluate(async () => {
    const formationId = document.querySelector("#formationSelect")?.value;
    const response = await fetch("data/hgFootball/formations.json");
    const data = await response.json();
    return data.formations.find((item) => item.id === formationId);
  });
  expect(formation).toBeTruthy();

  const lineupIdsBefore = await page.locator("#lineupSlots .player-chip").evaluateAll(
    (items) => items.map((chip) => chip.dataset.playerId)
  );
  const pitch = page.locator("#fmPhasePitch");
  await expect(pitch).toHaveAttribute("data-phase", "out");
  await expect(pitch).toHaveAttribute("data-shape", formation.outOfPossessionShape);
  await expect(page.locator("#fmPhaseHeading")).toContainText(formation.outOfPossessionShape);
  await expect(page.locator('[data-fm-phase="out"]')).toHaveAttribute("aria-pressed", "true");
  const outPositions = await pitch.locator(".fm-phase-player").evaluateAll(
    (items) => items.map((item) => `${item.style.left}|${item.style.top}`).sort()
  );

  await page.locator('[data-fm-phase="in"]').click();
  await expect(pitch).toHaveAttribute("data-phase", "in");
  await expect(pitch).toHaveAttribute("data-shape", formation.inPossessionShape);
  await expect(page.locator("#fmPhaseHeading")).toContainText(formation.inPossessionShape);
  await expect(pitch.locator(".fm-phase-player")).toHaveCount(11);
  const inPositions = await pitch.locator(".fm-phase-player").evaluateAll(
    (items) => items.map((item) => `${item.style.left}|${item.style.top}`).sort()
  );
  if (formation.inPossessionShape !== formation.outOfPossessionShape) {
    expect(inPositions).not.toEqual(outPositions);
  }

  const lineupIdsAfter = await page.locator("#lineupSlots .player-chip").evaluateAll(
    (items) => items.map((chip) => chip.dataset.playerId)
  );
  expect(lineupIdsAfter).toEqual(lineupIdsBefore);
  await expect(page.locator("#benchPlayersList")).toBeAttached();
});

test("faseformasjon følger nytt systemvalg uten egen lagring", async ({ page }) => {
  const choices = await page.locator("#formationSelect option:not([disabled])").evaluateAll(
    (nodes) => nodes.map((node) => node.value).filter(Boolean)
  );
  if (choices.length < 2) return;
  // Appen eier originalvelgeren i en endringsskuff. Ikke prøv å
  // manipulere det skjulte skjemaet direkte som om det var synlig.
  const select = page.locator("#formationSelect");
  const original = await select.inputValue();
  const alternative = choices.find((id) => id !== original);
  await page.locator("#teamChangeFormation").click();
  await expect(page.locator("#managerTeamChoiceDrawer")).toBeVisible();
  await expect(select).toBeVisible();
  await select.selectOption(alternative);
  await expect(page.locator("#fmPhasePitch")).toHaveAttribute("data-formation-id", alternative);
  await expect(page.locator("#fmPhasePitch .fm-phase-player")).toHaveCount(11);
  await page.locator("#managerTeamChoiceDrawer .manager-team-choice-done").click();
  await expect(page.locator("#managerTeamChoiceDrawer")).toBeHidden();
});

test("alle 46 formasjonskildene gir 11 entydige brikker i begge faser", async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { projectFormationPhase } = await import("/src/ui/manager-tactics-phase-projection.js");
    const { buildFormationSlots } = await import("/src/hg-football-formation-adapter.js");
    const formations = (await (await fetch("data/hgFootball/formations.json")).json()).formations;
    const starting = buildFormationSlots("4-2-3-1").map((slot, index) => ({
      id: "starting_" + index, position: slot.position, x: slot.x, y: slot.y
    }));
    const errors = [];
    for (const formation of formations) {
      for (const phase of ["in", "out"]) {
        const result = projectFormationPhase(starting, formation, phase);
        if (!result || result.players.length !== 11 ||
            new Set(result.players.map((player) => player.id)).size !== 11 ||
            result.players.filter((player) => player.position === "GK").length !== 1) {
          errors.push(formation.id + ":" + phase);
        }
      }
    }
    return { count: formations.length, errors };
  });
  expect(result.count).toBe(46);
  expect(result.errors).toEqual([]);
});

test("taktikkbrikkene viser draktmarkør uten å skjule spillerknapper", async ({ page }) => {
  await expect(page.locator("#lineupSlots .player-chip")).toHaveCount(11);
  await expect(page.locator("#fmPhasePitch .fm-phase-player")).toHaveCount(11);
  // Stylesheet is injected as a separate link and may finish loading a tick
  // after the source chips render. Poll for actual CSS rather than racing it.
  await expect.poll(() => page.locator("#lineupSlots .player-chip").first().evaluate(
    (item) => getComputedStyle(item, "::after").content
  )).not.toBe("none");
  await expect.poll(() => page.locator("#fmPhasePitch .fm-phase-player").first().evaluate(
    (item) => getComputedStyle(item, "::before").content
  )).not.toBe("none");
  const visuals = await page.evaluate(() => {
    const source = document.querySelector("#lineupSlots .player-chip");
    const phase = document.querySelector("#fmPhasePitch .fm-phase-player");
    return { interactive: source.tagName === "BUTTON", phaseReadOnly: phase.tagName !== "BUTTON" };
  });
  expect(visuals.interactive).toBe(true);
  expect(visuals.phaseReadOnly).toBe(true);
});

test("kildebaserte spillerbidrag finnes fortsatt i en utvidbar seksjon", async ({ page }) => {
  const disclosure = page.locator(".fm-tactics-insights");
  await expect(disclosure).toBeAttached();
  await expect(page.locator("#sourcedLineupImpact")).toBeAttached();
  const ownership = await page.evaluate(() => {
    const panel = document.querySelector(".fm-tactics-insights");
    return {
      tag: document.querySelector("#sourcedLineupImpact")?.closest(".fm-tactics-insights")?.tagName,
      isBelowGrid: panel?.previousElementSibling?.id === "fmResponsiveTacticsGrid"
    };
  });
  expect(ownership).toEqual({ tag: "DETAILS", isBelowGrid: true });
  await disclosure.locator("summary").click();
  await expect(disclosure).toHaveAttribute("open", "");
  await expect(page.locator("#sourcedLineupImpact")).toBeVisible();
});

test("liggende iPad kan sammenligne to faktiske faser og returnere til redigerbart laguttak", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(page.locator("#lineupSlots .player-chip")).toHaveCount(11);
  await expect(page.locator("#fmAttackPitch")).toBeHidden();
  const before = await page.locator("#lineupSlots .player-chip").evaluateAll(
    (items) => items.map((item) => ({ slot: item.dataset.slotId, player: item.dataset.playerId }))
  );
  const formation = await page.evaluate(async () => {
    const data = await (await fetch("data/hgFootball/formations.json")).json();
    return data.formations.find((item) => item.id === document.querySelector("#formationSelect")?.value);
  });
  expect(formation).toBeTruthy();

  await page.locator("#fmComparePhases").click();
  await expect(page.locator("#fmComparePhases")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#lineupSlots")).toBeHidden();
  const attack = page.locator("#fmAttackPitch");
  const defense = page.locator("#fmPhasePitch");
  await expect(attack).toBeVisible();
  await expect(defense).toBeVisible();
  await expect(attack).toHaveAttribute("data-shape", formation.inPossessionShape);
  await expect(defense).toHaveAttribute("data-shape", formation.outOfPossessionShape);
  await expect(attack.locator(".fm-phase-player")).toHaveCount(11);
  await expect(defense.locator(".fm-phase-player")).toHaveCount(11);
  await expect(page.locator("#fmTacticsSquadRows .fm-squad-row")).toHaveCount(11);

  await page.locator("#fmComparePhases").click();
  await expect(page.locator("#fmComparePhases")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#lineupSlots")).toBeVisible();
  await expect(attack).toBeHidden();
  const after = await page.locator("#lineupSlots .player-chip").evaluateAll(
    (items) => items.map((item) => ({ slot: item.dataset.slotId, player: item.dataset.playerId }))
  );
  expect(after).toEqual(before);
});

test("iPad-rotasjon beholder samme startellever mellom sammenligning og redigering", async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  const compare = page.locator("#fmComparePhases");
  const lineup = page.locator("#lineupSlots");
  const attack = page.locator("#fmAttackPitch");
  const before = await lineup.locator(".player-chip").evaluateAll(
    (chips) => chips.map((chip) => ({ slot: chip.dataset.slotId, player: chip.dataset.playerId }))
  );
  expect(before).toHaveLength(11);

  await compare.click();
  await expect(compare).toHaveAttribute("aria-pressed", "true");
  await expect(attack).toBeVisible();
  await expect(lineup).toBeHidden();

  // Portrait mode restores the single active, editable pitch and hides comparison.
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect(compare).toBeHidden();
  await expect(attack).toBeHidden();
  await expect(lineup).toBeVisible();

  // Returning to landscape retains the user's mode until they explicitly edit.
  await page.setViewportSize({ width: 1180, height: 820 });
  await expect(compare).toBeVisible();
  await expect(attack).toBeVisible();
  await compare.click();
  await expect(lineup).toBeVisible();
  await expect(compare).toHaveAttribute("aria-pressed", "false");

  const after = await lineup.locator(".player-chip").evaluateAll(
    (chips) => chips.map((chip) => ({ slot: chip.dataset.slotId, player: chip.dataset.playerId }))
  );
  expect(after).toEqual(before);
});

test("stående mobil beholder redigerbar bane uten skrivebeskyttet sammenligning", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("#fmComparePhases")).toBeHidden();
  await expect(page.locator("#lineupSlots")).toBeVisible();
  await expect(page.locator("#fmAttackPitch")).toBeHidden();
});


test("fasevalg på mobil og sammenligning på iPad beholder 44px handlinger", async ({ page }) => {
  for (const width of [390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await page.locator('[data-fm-view="phase"]').click();
    await expect(page.locator("#fmPhasePitch")).toBeVisible();
    const heights = await page.locator(".fm-phase-controls button:visible")
      .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().height));
    expect(heights.length, "visible phase actions at " + width).toBeGreaterThanOrEqual(2);
    expect(heights.every((height) => height >= 44), "phase touch targets at " + width).toBe(true);
  }

  await page.setViewportSize({ width: 1024, height: 768 });
  const compare = page.locator("#fmComparePhases");
  await expect(compare).toBeVisible();
  expect(await compare.evaluate((button) => button.getBoundingClientRect().height))
    .toBeGreaterThanOrEqual(44);
  await compare.click();
  await expect(compare).toHaveAttribute("aria-pressed", "true");
});


test("taktikkens tropp har trygge profilknapper og åpne-tropp-handling på mobil", async ({ page }) => {
  for (const width of [360, 390, 430, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await page.locator('[data-fm-view="squad"]').click();
    await expect(page.locator("#fmTacticsSquad")).toBeVisible();
    await expect.poll(async () => page.locator("#fmTacticsSquadRows .fm-squad-row").count()).toBe(11);

    const targets = await page.evaluate(() => {
      const measure = (selector) => {
        const item = document.querySelector(selector);
        if (!item) return null;
        const b = item.getBoundingClientRect();
        return { width: b.width, height: b.height, right: b.right };
      };
      return {
        roster: measure(".fm-open-roster"),
        profile: measure("#fmTacticsSquadRows .fm-player-profile"),
        list: measure("#fmTacticsSquadRows"),
        row: measure("#fmTacticsSquadRows .fm-squad-row"),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    });
    expect(targets.roster, "roster action at " + width).not.toBeNull();
    expect(targets.roster.height, "roster action at " + width).toBeGreaterThanOrEqual(44);
    expect(targets.profile, "profile button at " + width).not.toBeNull();
    expect(targets.profile.width, "profile width at " + width).toBeGreaterThanOrEqual(44);
    expect(targets.profile.height, "profile height at " + width).toBeGreaterThanOrEqual(44);
    expect(targets.row.height, "compact row at " + width).toBeLessThanOrEqual(56);
    expect(targets.list.right, "list edge at " + width).toBeLessThanOrEqual(width + 1);
    expect(targets.overflow, "horizontal overflow at " + width).toBeLessThanOrEqual(1);
  }

  await page.locator("#fmTacticsSquadRows .fm-player-profile").first().click();
  await expect(page.locator("#managerPlayerProfileDialog")).toBeVisible();
  await page.locator(".manager-player-profile-close").click();
  await expect(page.locator("#managerPlayerProfileDialog")).toBeHidden();
  await page.locator(".fm-open-roster").click();
  await expect(page.locator("#managerRosterBody")).toBeVisible();
});

test("faseansvar er kompakt og viser bare tre oppgaver om gangen", async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  const editor=page.locator("#phaseResponsibilityEditor");
  await expect(editor.locator("summary")).toBeVisible();
  await expect(editor.locator("#phaseResponsibilityPhase")).toBeHidden();
  await editor.locator("summary").click();
  await expect(editor.locator("#phaseResponsibilityPhase")).toBeVisible();
  await expect(editor.locator("[data-phase-duty]")).toHaveCount(3);
  await expect(editor.locator("#savePhaseResponsibilities")).toBeDisabled();
  await editor.locator("#phaseResponsibilityPhase").selectOption("defensive_transition");
  await expect(editor.locator('[data-phase-duty="first_pressure"]')).toBeVisible();
  await expect(editor.locator('[data-phase-duty="forward_outlet"]')).toHaveCount(0);
  await editor.locator("#phaseResponsibilityPhase").selectOption("offensive_transition");
  await expect(editor.locator('[data-phase-duty="forward_outlet"]')).toBeVisible();
  await expect(editor.locator('[data-phase-duty="first_pressure"]')).toHaveCount(0);
  await expect(editor.locator("#savePhaseResponsibilities")).toBeDisabled();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await editor.locator("summary").click();
  await expect(editor.locator("#phaseResponsibilityPhase")).toBeHidden();
  await expect(page.locator("#lineupSlots .player-chip")).toHaveCount(11);
});


test("spillbar bane viser valgt spiller og åpner den eksisterende spillerprofilen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const pitch = page.locator("#lineupSlots");
  const chip = pitch.locator('.player-chip[data-player-id]:not([data-player-id=""]):not(.is-selected)').first();
  await expect(chip).toBeVisible();
  const name = await chip.getAttribute("data-player-name");
  const slotId = await chip.getAttribute("data-slot-id");
  const stableChip = pitch.locator(`.player-chip[data-slot-id="${slotId}"]`);
  await stableChip.focus();
  await stableChip.press("Enter");
  await expect(pitch.locator('.player-chip[aria-pressed="true"]')).toHaveCount(1);
  await expect(pitch.locator('.player-chip[aria-pressed="true"]')).toHaveAttribute("data-slot-id", slotId);
  await expect(page.locator("#lineupSelectionTitle")).toHaveText(name);
  const inspector = page.locator("#managerLineupSlotInspector");
  await expect(inspector).toBeVisible();
  await expect(inspector).toHaveAttribute("data-slot-id", slotId);
  await expect(inspector.locator("#managerLineupSlotPlayer")).toContainText(name);
  const profile = inspector.locator('[data-slot-action="profile"]');
  await expect(profile).toBeVisible();
  await expect(profile).toBeEnabled();
  expect(await profile.evaluate(node => node.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  await profile.click();
  await expect(inspector).toBeHidden();
  await expect(page.locator("#managerPlayerProfileDialog")).toBeVisible();
  await expect(page.locator("#managerPlayerProfileDialog .manager-player-profile-identity h2")).toHaveText(name);
  await page.locator(".manager-player-profile-close").click();
  await expect(page.locator("#managerPlayerProfileDialog")).toBeHidden();
  await expect(pitch.locator(".player-chip")).toHaveCount(11);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});

test("bredt taktikkrom lar spilleren velge flere plasser uten modal over banen", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 1024 });
  const pitch = page.locator("#lineupSlots");
  const inspector = page.locator("#managerLineupSlotInspector");
  const chips = pitch.locator('.player-chip[data-player-id]:not([data-player-id=""])');
  await expect(chips.first()).toBeVisible();
  const ids = await chips.evaluateAll(nodes => nodes.slice(0, 2).map(node => node.dataset.slotId));
  expect(ids).toHaveLength(2);
  for (const id of ids) {
    const chip = pitch.locator(`.player-chip[data-slot-id="${id}"]`);
    await chip.click();
    await expect(inspector).toBeVisible();
    await expect(inspector).toHaveAttribute("data-presentation", "docked");
    await expect(inspector).toHaveAttribute("role", "region");
    await expect(inspector).not.toHaveAttribute("aria-modal", "true");
    await expect(inspector).toHaveAttribute("data-slot-id", id);
    await expect(inspector.locator("#managerLineupSlotPlayer")).toHaveText(await chip.getAttribute("data-player-name"));
    await expect(inspector.locator("#managerLineupSlotRole")).toHaveText(await chip.getAttribute("data-role-name"));
    await expect(pitch.locator('.player-chip[aria-pressed="true"]')).toHaveAttribute("data-slot-id", id);
    await expect(page.locator(".fm-phase-panel")).toBeHidden();
    await expect(inspector.locator(".lineup-slot-inspector-backdrop")).toBeHidden();
    await expect(page.locator("#fmTacticsSquad")).toBeVisible();
  }
  await inspector.locator(".lineup-slot-inspector-close").click();
  await expect(inspector).toBeHidden();
  await expect(page.locator(".fm-phase-panel")).toBeVisible();
  await expect(pitch.locator(".player-chip")).toHaveCount(11);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});

test("rotasjon lukker bred inspektor og gjenbruker mobilens dialog", async ({ page }) => {
  await page.setViewportSize({ width: 1194, height: 834 });
  const pitch = page.locator("#lineupSlots");
  const inspector = page.locator("#managerLineupSlotInspector");
  const chip = pitch.locator('.player-chip[data-player-id]:not([data-player-id=""])').first();
  const id = await chip.getAttribute("data-slot-id");
  await chip.click();
  await expect(inspector).toHaveAttribute("data-presentation", "docked");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(inspector).toBeHidden();
  await expect(pitch.locator('.player-chip[aria-pressed="true"]')).toHaveAttribute("data-slot-id", id);
  await pitch.locator(`.player-chip[data-slot-id="${id}"]`).click();
  await expect(inspector).toBeVisible();
  await expect(inspector).toHaveAttribute("role", "dialog");
  await expect(inspector).toHaveAttribute("aria-modal", "true");
  await expect(inspector).toHaveAttribute("data-presentation", "modal");
  await inspector.locator(".lineup-slot-inspector-close").click();
  await expect(inspector).toBeHidden();
  await expect(pitch.locator(".player-chip")).toHaveCount(11);
});
