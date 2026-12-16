import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

type Feed = { sol: number | null; solAgeMs: number; perp: boolean; nvidia: boolean };

async function feeds(page: Page, feed: Feed) {
  const requested: string[] = [];
  const observedAt = new Date(Date.now() - 30_000).toISOString();
  page.on("request", (r) => r.url().includes("/api/") && requested.push(new URL(r.url()).pathname));
  await page.route("**/api/sol", (route) =>
    feed.sol === null
      ? route.fulfill({ status: 502, json: { error: "unavailable" } })
      : route.fulfill({ json: { observation: { value: String(feed.sol), observedAt: new Date(Date.parse(observedAt) - feed.solAgeMs).toISOString(), quality: "fresh" } } }),
  );
  await page.route("**/api/research/perp", (route) =>
    feed.perp
      ? route.fulfill({ json: { health: { status: "fresh" }, market: { markPrice: 190.5, statsAt: observedAt }, funding: { eightHourPct: 0.002 } } })
      : route.fulfill({ status: 502, json: { error: "unavailable" } }),
  );
  await page.route("**/api/research/nvidia", (route) =>
    feed.nvidia
      ? route.fulfill({
          json: {
            tracker: { price: 191.2, observedAt },
            reference: { price: 190, observedAt, quality: "fresh" },
            comparison: { basis: "premium-discount", percent: 0.63, ageMs: 1000, perShare: 1.2 },
          },
        })
      : route.fulfill({ status: 503, json: { error: "unconfigured" } }),
  );
  return requested;
}

const fresh = (over: Partial<Feed> = {}): Feed => ({ sol: 140.12, solAgeMs: 0, perp: true, nvidia: true, ...over });
const build = (page: Page) => page.getByRole("button", { name: "Build a report from current readings" }).click();
const report = (page: Page) => page.getByRole("region", { name: "Report" });

test("nothing is read until a report is built, and every claim links to a dated reading", async ({ page }) => {
  const requested = await feeds(page, fresh());
  await page.goto("/reports");
  await expect(page.getByText("No report yet")).toBeVisible();
  expect(requested.filter((p) => p !== "/api/auth/session")).toEqual([]);

  await build(page);
  await expect(report(page)).toContainText("SOL traded at 140.12 USD.");
  await expect(report(page)).toContainText("The NVDA-PERP funding rate was 0.0020% per eight-hour period. Longs pay shorts at this rate.");
  await expect(report(page)).toContainText("0.63% above the NVDA share reference of 190.00 USD");
  const evidence = report(page).getByRole("group", { name: "Evidence" });
  await expect(evidence).toContainText("SOL / USD: 140.12 USD");
  await expect(evidence).toContainText("coingecko, observed");
  await expect(evidence).toContainText("phoenix, observed");
  await expect(evidence).toContainText("fmp, observed");

  await report(page).getByRole("link", { name: "Evidence 1" }).first().click();
  await expect(page).toHaveURL(/#evidence-sol-usd$/);

  await page.reload();
  await expect(report(page)).toContainText("SOL traded at 140.12 USD.");
});

test("an unchanged reading is not saved again and a changed one shows what moved", async ({ page }) => {
  const feed = fresh();
  await feeds(page, feed);
  await page.goto("/reports");
  await build(page);
  await expect(page.getByRole("region", { name: "Versions" }).getByRole("button")).toHaveCount(1);

  await build(page);
  await expect(page.getByRole("status")).toContainText("no new version was saved");
  await expect(page.getByRole("region", { name: "Versions" }).getByRole("button")).toHaveCount(1);

  await page.unroute("**/api/sol");
  await page.route("**/api/sol", (route) => route.fulfill({ json: { observation: { value: "150", observedAt: new Date(Date.now() - 10_000).toISOString(), quality: "fresh" } } }));
  await build(page);
  await expect(page.getByRole("region", { name: "Versions" }).getByRole("button")).toHaveCount(2);
  await expect(report(page)).toContainText("SOL traded at 150.00 USD.");
  await expect(report(page).getByRole("group", { name: "Changes since the previous version" })).toContainText("SOL / USD: 140.12 USD to 150.00 USD");

  await page.getByRole("region", { name: "Versions" }).getByRole("button").nth(1).click();
  await expect(report(page)).toContainText("SOL traded at 140.12 USD.");
  await expect(report(page).getByRole("group", { name: "Changes since the previous version" })).toHaveCount(0);
});

test("a stale or missing reading becomes a limitation, never a number", async ({ page }) => {
  await feeds(page, fresh({ solAgeMs: 20 * 60_000, perp: false }));
  await page.goto("/reports");
  await build(page);
  await expect(report(page)).not.toContainText("SOL traded at");
  await expect(report(page)).not.toContainText("NVDA-PERP mark price");
  const limits = report(page).getByRole("group", { name: "Limitations" });
  await expect(limits).toContainText("SOL / USD reading was older than 15 minutes");
  await expect(limits).toContainText("NVDA-PERP mark reading was not available");
  await expect(report(page)).toContainText("0.63% above the NVDA share reference");
});

test("with every source down the report says it makes no claims", async ({ page }) => {
  await feeds(page, fresh({ sol: null, perp: false, nvidia: false }));
  await page.goto("/reports");
  await build(page);
  await expect(report(page)).toContainText("This report makes no claims.");
  await expect(report(page)).toContainText("No reading was fresh enough to cite.");
  await expect(report(page).getByRole("group", { name: "Limitations" })).toContainText("No reading was fresh enough, so this report makes no claims.");
});

test("a downloaded copy carries the claims with their numbered evidence", async ({ page }) => {
  await feeds(page, fresh());
  await page.goto("/reports");
  await build(page);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download Markdown" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^fathom-report-[a-f0-9]{8}\.md$/);
  const text = readFileSync((await file.path())!, "utf8");
  expect(text).toContain("- SOL traded at 140.12 USD. [1]");
  expect(text).toContain("1. SOL / USD: 140.12 USD (coingecko, observed ");
});

test("a saved history whose claim no longer matches its evidence is refused, not shown or overwritten", async ({ page }) => {
  await feeds(page, fresh());
  await page.goto("/reports");
  await build(page);
  await expect(report(page)).toContainText("SOL traded at 140.12 USD.");
  const tampered = await page.evaluate(() => {
    const store = JSON.parse(localStorage.getItem("fathom.reports.v1")!);
    store.versions[0].report.claims[0].text = "SOL traded at 999.00 USD.";
    localStorage.setItem("fathom.reports.v1", JSON.stringify(store));
    return localStorage.getItem("fathom.reports.v1");
  });
  await page.reload();
  await expect(page.getByRole("alert").filter({ hasText: "could not be read" })).toBeVisible();
  await expect(page.getByText("999.00")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Build a report from current readings" })).toBeDisabled();
  expect(await page.evaluate(() => localStorage.getItem("fathom.reports.v1"))).toBe(tampered);

  await page.getByRole("button", { name: "Discard unreadable versions" }).click();
  await expect(page.getByText("No report yet")).toBeVisible();
  await build(page);
  await expect(report(page)).toContainText("SOL traded at 140.12 USD.");
});
