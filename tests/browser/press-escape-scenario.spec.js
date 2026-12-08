import { expect, test } from "@playwright/test";

test("scenarioet på iPad viser bredde, automatisk bytte og manuell overstyring", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/");
  const card = page.locator("#scenarioList article").filter({ hasText: "Spill deg ut av høyt press" });
  await expect(card).toBeAttached();
  await page.locator('[data-start-mode="scenario"]').click();
  const next = card.getByRole("button", { name: "Spill neste periode" });
  await card.getByRole("button", { name: "Finn indreløperen" }).click();
  for (let period = 0; period < 3; period++) await next.click();
  await expect(card.getByRole("list")).toContainText("mottar avlegget i halvkorridoren");
  await expect(next).toBeHidden();

  await page.setViewportSize({ width: 1180, height: 820 });
  const switchPlan = card.getByRole("button", { name: "Bytt kampplan" });
  await switchPlan.click();
  for (let period = 0; period < 3; period++) await next.click();
  await expect(card.getByRole("list")).toContainText("to perioder på rad");
  await expect(card.locator("[data-plan]")).toContainText("Direkte spill og andreballer");

  await switchPlan.click();
  await next.click();
  await next.click();
  await card.getByRole("button", { name: "Velg raskt kantspill selv" }).click();
  await next.click();
  await expect(card.locator("[data-plan]")).toContainText("Bredt og hurtig");
  await expect(card.getByRole("list")).not.toContainText("to perioder på rad");
});
