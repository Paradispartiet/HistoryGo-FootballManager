import {test,expect} from "@playwright/test";

// Real browser module + DOM integration, isolated from the app's onboarding
// and save store. Explicit fixture inputs are not a real stadium visit.
async function mount(page,visited){
  await page.goto("/data/football_clubs.json");
  await page.evaluate(async visited=>{
    const load=async path=>(await fetch("/data/"+path)).json();
    const [playersData,clubsData,rolesData,attributesData,formationsData,tacticsData]=await Promise.all(
      ["football_players.json","football_clubs.json","football_roles.json","football_attributes.json","football_formations.json","football_tactics.json"].map(load));
    const attr=await import("/src/football-player-attributes.js");
    const squad=await import("/src/football-club-squad.js");
    const ui=await import("/src/football-glimt-historical-preview.js");
    const players=playersData.players,club=clubsData.clubs.find(c=>c.id==="bodo_glimt"),roles=rolesData.roles;
    const catalogue=attr.normalizeAttributeCatalogue(attributesData);
    const {scaling}=attr.derivePlayerAttributeIndex(players,{catalogue,roles});
    const unlockedPlaceIds=visited?[club.homePlaceId]:[];
    const ordinaryAccess=squad.resolveClubSquadAccess({club,players,unlockedPlaceIds});
    const model=ui.buildGlimtHistoricalPreview({club,players,unlockedPlaceIds,ordinaryAccess});
    if(!model)throw new Error("Historical preview unavailable");
    document.body.replaceChildren();
    const root=document.createElement("main");root.id="historical-test-root";document.body.append(root);
    ui.renderGlimtHistoricalPreview(root,model,{players,formations:formationsData.formations,tactics:tacticsData.tactics,roles,catalogue,scaling});
  },visited);
  await page.locator('[data-historical-preview="glimt"] summary').click();
}

test("@glimt-pilot historical exhibition respects stadium access",async({page})=>{
  await mount(page,false);
  const root=page.locator("#historical-test-root");
  await expect(root.getByText(/spillere krever tilgang/).first()).toBeVisible();
  await expect(root.getByRole("button",{name:"Start kamp",exact:true})).toHaveCount(0);
});

const years=[1975,1993,2020];
const plans=["wide_fast_433","patient_build_up","direct_second_balls"];
const matrix=years.flatMap(manager=>years.filter(opponent=>opponent!==manager)
  .flatMap(opponent=>plans.map((tactic,index)=>[manager,opponent,tactic,index])));
for(const [manager,opponent,tactic,index] of matrix){
  test("@glimt-pilot historical exhibition "+manager+" vs "+opponent+" "+tactic,async({page})=>{
    test.setTimeout(60_000);
    await mount(page,true);
    const root=page.locator("#historical-test-root");
    const before=await page.evaluate(()=>({local:JSON.stringify(localStorage),session:JSON.stringify(sessionStorage)}));
    const selects=root.locator("select");
    await expect(selects).toHaveCount(3);
    await selects.nth(0).selectOption(String(manager));
    await selects.nth(1).selectOption(String(manager));
    await root.getByRole("button",{name:"Start kamp",exact:true}).click();
    await expect(root.getByText("Velg to forskjellige tilgjengelige lag og en gyldig kampplan.")).toBeVisible();
    await selects.nth(1).selectOption(String(opponent));
    await selects.nth(2).selectOption(tactic);
    await root.getByRole("button",{name:"Start kamp",exact:true}).click();
    const output=root.locator('[aria-live="polite"]');
    await expect(output.getByRole("heading")).toContainText("0 min");
    for(const minute of [20,45,70,90]){
      await output.getByRole("button",{name:"Spill neste periode"}).click();
      await expect(output.getByRole("heading")).toContainText(minute+" min");
      if(minute!==90){
        await expect(output.getByRole("button").first()).toBeVisible();
        if(minute===45)await expect(output.getByText("Balansen i kampen",{exact:true})).toBeVisible();
        await expect(output.getByRole("button",{name:"Spill neste periode"})).toHaveCount(0);
        const choices=output.getByRole("button");
        const count=await choices.count();
        expect(count).toBeGreaterThan(1);
        const choiceIndex=(index+[20,45,70].indexOf(minute))%count;
        await choices.nth(choiceIndex).click();
        await expect(output.getByRole("heading")).toContainText(minute+" min");
        await expect(output.getByRole("button",{name:"Spill neste periode"})).toBeVisible();
      }
    }
    await expect(output.getByText(/Full tid · xG/)).toBeVisible();
    await expect(output.getByRole("button")).toHaveCount(0);
    await expect(output.getByRole("heading")).toContainText("90 min");
    await root.getByRole("button",{name:"Start kamp",exact:true}).click();
    await expect(output.getByRole("heading")).toContainText("0 min");
    await expect(output.getByText(/Full tid · xG/)).toHaveCount(0);
    const after=await page.evaluate(()=>({local:JSON.stringify(localStorage),session:JSON.stringify(sessionStorage)}));
    expect(after).toEqual(before);
  });
}


// Full application journey: do not mount a substitute DOM or change app state.
// A seeded History Go visit is test data, not a real-world visit.
async function openGlimtClubChoice(page,visited){
  if(visited)await page.addInitScript(()=>{
    localStorage.setItem("visited_places",JSON.stringify({aspmyra_stadion:true}));
  });
  await page.goto("/");
  await expect(page.locator("#formationSelect option").first()).toBeAttached();
  await expect(page.locator("#onboardingScreen")).toBeVisible();
  await page.locator('[data-start-mode="league"]').click();
  await expect(page.locator("#onboardingClubStep")).toBeVisible();
  await page.locator("#onboardingClubModeTakeover").click();
  await page.locator('.club-takeover-option[data-club-id="bodo_glimt"]').click();
  const preview=page.locator('#onboardingClubSummary [data-historical-preview="glimt"]');
  await expect(preview).toBeVisible();
  await preview.locator("summary").click();
  return preview;
}

test("@glimt-pilot actual onboarding without stadium access",async({page})=>{
  test.setTimeout(90_000);
  const preview=await openGlimtClubChoice(page,false);
  await expect(preview.getByText(/spillere krever tilgang/).first()).toBeVisible();
  await expect(preview.getByRole("button",{name:"Start kamp",exact:true})).toHaveCount(0);
  await expect(page.locator("#onboardingCreateClub")).toBeEnabled();
});

test("@glimt-pilot actual onboarding plays historical match and returns to club selection",async({page})=>{
  test.setTimeout(90_000);
  const preview=await openGlimtClubChoice(page,true);
  await expect(preview.getByText(/alle 11 spillerne tilgjengelige/)).toHaveCount(3);
  const capture=()=>page.evaluate(()=>({
    local:Object.entries(localStorage).sort(([a],[b])=>a.localeCompare(b)),
    session:Object.entries(sessionStorage).sort(([a],[b])=>a.localeCompare(b))
  }));
  const before=await capture();
  await preview.getByLabel("Ditt lag",{exact:true}).selectOption("1975");
  await preview.getByLabel("Motstander",{exact:true}).selectOption("2020");
  await preview.getByLabel("Kampplan",{exact:true}).selectOption("direct_second_balls");
  await preview.getByRole("button",{name:"Start kamp",exact:true}).click();
  const output=preview.locator('[aria-live="polite"]');
  await expect(output.getByRole("heading")).toContainText("0 min");
  for(const minute of [20,45,70,90]){
    await output.getByRole("button",{name:"Spill neste periode"}).click();
    await expect(output.getByRole("heading")).toContainText(minute+" min");
    if(minute!==90)await output.getByRole("button").last().click();
  }
  await expect(output.getByText(/Full tid · xG/)).toBeVisible();
  expect(await capture()).toEqual(before);
  await page.locator('.club-takeover-option[data-club-id="rosenborg"]').click();
  await expect(preview).toHaveCount(0);
  await page.locator('.club-takeover-option[data-club-id="bodo_glimt"]').click();
  await expect(preview).toBeVisible();
  await preview.locator("summary").click();
  await expect(preview.getByText(/Full tid · xG/)).toHaveCount(0);
  await expect(page.locator("#onboardingCreateClub")).toBeEnabled();
  expect(await capture()).toEqual(before);
});
