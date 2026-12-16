import { test, expect } from "@playwright/test";

test("a quoted notional carries into the stress test and bad values are ignored", async ({ page }) => {
  await page.goto("/simulator?buy=152.40");
  await expect(page.getByRole("region", { name: "SOL stress test" })).toContainText("Buy · $150");
  await page.goto("/simulator?buy=-5e9");
  await expect(page.getByRole("region", { name: "SOL stress test" })).toContainText("Buy · $100");
});

test("stress test needs user amounts, compares outcomes and never executes", async ({ page }) => {
  await page.goto("/simulator");
  const risk = page.getByRole("region", { name: "SOL stress test" });
  await expect(risk).toContainText("Enter both amounts");
  await expect(risk).not.toContainText("$559.80");
  await risk.getByLabel("SOL held · USD").fill("292");
  await risk.getByLabel("Cash · USD").fill("297");
  await expect(risk).toContainText("$559.80");
  await expect(risk).toContainText("$549.70");
  await expect(risk).toContainText("Above your limit");
  await risk.getByRole("slider").first().press("End");
  await expect(risk.getByRole("alert")).toContainText("enough cash");
  await risk.getByRole("slider").first().press("Home");
  await expect(risk.getByText("$559.80")).toHaveCount(2);
  await expect(page.getByRole("button", { name: /sign|swap|submit/i })).toHaveCount(0);
});
