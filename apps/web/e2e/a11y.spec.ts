import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";

const PAGES = ["/", "/discover", "/research", "/portfolio", "/alerts", "/reports", "/simulator", "/trade"];
const observedAt = () => new Date(Date.now() - 30_000).toISOString();

async function scan(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return result.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.length} node(s), e.g. ${v.nodes[0].target.join(" ")}`);
}

for (const path of PAGES) {
  test(`${path} has no serious or critical accessibility violations`, async ({ page }) => {
    await page.route("**/api/sol", (route) => route.fulfill({ json: { observation: { value: "140.12", observedAt: observedAt(), quality: "fresh" } } }));
    await page.goto(path);
    await page.waitForLoadState("load");
    await page.getByRole("main").first().waitFor();
    expect(await scan(page)).toEqual([]);
  });
}

test("a built report with a summary has no serious or critical accessibility violations", async ({ page }) => {
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": "10.9.8.7" });
  await page.route("**/api/sol", (route) => route.fulfill({ json: { observation: { value: "140.12", observedAt: observedAt(), quality: "fresh" } } }));
  await page.route("**/api/research/perp", (route) =>
    route.fulfill({ json: { health: { status: "fresh" }, market: { markPrice: 190.5, statsAt: observedAt() }, funding: { eightHourPct: 0.002 } } }));
  await page.route("**/api/research/nvidia", (route) => route.fulfill({ status: 503, json: { error: "unconfigured" } }));
  await page.goto("/reports");
  await page.getByRole("button", { name: "Build a report from current readings" }).click();
  await page.getByRole("button", { name: "Write a summary with Gemini" }).click();
  await expect(page.getByText(/Written by/)).toBeVisible();
  expect(await scan(page)).toEqual([]);
});

test("keyboard users can reach the primary navigation and every page has one main landmark and one h1", async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(path);
    await page.waitForLoadState("load");
    await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  }
  await page.goto("/reports");
  await page.keyboard.press("Tab");
  const focused = await page.evaluate(() => document.activeElement?.tagName);
  expect(["A", "BUTTON"]).toContain(focused);
});
