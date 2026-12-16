import { test, expect, type Page } from "@playwright/test";

// Deterministic CoinGecko-shaped payloads. They only exist inside this spec: the app itself has no fixtures.
const day = 86_400_000;
const start = Date.UTC(2026, 11, 2);
const asset = (id: string, symbol: string, name: string, price: number, marketCap: number, change7: number | null) =>
  ({ id, symbol, name, image: null, price, marketCap, rank: 1, change: change7 });

function markets(days: number) {
  const c = (a: number | null, b: number | null) => (days === 7 ? a : b);
  return {
    source: "coingecko", days, hiddenStablecoins: 2, observedAt: "2026-12-16T02:00:00.000Z",
    assets: [
      asset("bitcoin", "BTC", "Bitcoin", 44576, 896e9, c(-5.88, -9.1)),
      asset("solana", "SOL", "Solana", 55.08, 32.8e9, c(-12.4, -20.2)),
      asset("jupiter-exchange-solana", "JUP", "Jupiter", 0.42, 1.2e9, c(6.5, 11.2)),
      asset("nodata", "NODATA", "No Data", null as unknown as number, null as unknown as number, null),
    ],
  };
}
function chart(id: string, days: number) {
  const gap = id === "jupiter-exchange-solana";
  const points = Array.from({ length: days + 1 }, (_, i) => ({ t: start + i * day, usd: 100 + i })).filter((_, i) => !(gap && i === 3));
  return {
    source: "coingecko", id, days, points, first: points[0].usd, last: points.at(-1)!.usd,
    change: 100 * (points.at(-1)!.usd / points[0].usd - 1), partial: points.length < days + 1,
  };
}
/** The asset table is the first table. Trending pools render a second table with its own rows. */
const table = (page: Page) => page.getByRole("table").first();
const pool = (over: Record<string, unknown>) => ({
  address: "P", name: "AAA / SOL", symbol: "AAA", tokenName: "Aaa", tokenAddress: "T", dex: "orca", price: 0.0044,
  change24h: 49.6, volume24h: 2_800_000, liquidity: 187_000, valuation: 4e6, valuationKind: "fdv",
  createdAt: "2026-12-09T12:10:13Z", ...over,
});
const trending = {
  source: "coingecko-onchain", network: "solana", observedAt: "2026-12-16T03:00:00.000Z",
  pools: [
    pool({ address: "P1", symbol: "DEEP", name: "DEEP / SOL", liquidity: 5_000_000, createdAt: "2026-01-01T00:00:00Z" }),
    pool({ address: "P2", symbol: "THIN", name: "THIN / SOL", liquidity: 8_000, change24h: -30.2, createdAt: "2026-12-15T22:00:00Z" }),
    pool({ address: "P3", symbol: "BLANK", name: "BLANK / SOL", price: null, liquidity: null, change24h: null, createdAt: null }),
  ],
};
async function mockTrending(page: Page) {
  await page.route("**/api/onchain/trending", (r) => r.fulfill({ json: trending }));
}
async function mock(page: Page) {
  await mockTrending(page);
  await page.route("**/api/markets?*", (r) => r.fulfill({ json: markets(Number(new URL(r.request().url()).searchParams.get("days"))) }));
  await page.route("**/api/markets/chart?*", (r) => {
    const q = new URL(r.request().url()).searchParams;
    return r.fulfill({ json: chart(q.get("id")!, Number(q.get("days"))) });
  });
}

test("heatmap, table and evidence preserve range and missing observations", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await mock(page);
  await page.goto("/discover");
  const heatmap = page.getByRole("region", { name: "Return heatmap" });
  await expect(heatmap.getByRole("button", { name: /SOL -12.40% over 7 days/ })).toBeVisible();
  await expect(table(page).getByRole("row", { name: /SOL/ })).toContainText("-12.40%");
  await page.getByRole("button", { name: "14D" }).click();
  await expect(table(page).getByRole("row", { name: /SOL/ })).toContainText("-20.20%");
  await heatmap.getByRole("button", { name: /JUP/ }).press("Enter");
  await expect(page.getByText(/Partial history/)).toBeVisible();
  const evidence = page.getByRole("button", { name: "View evidence" });
  await evidence.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("JUP · 14D");
  await expect(dialog.getByRole("row")).toHaveCount(15); // header + 14 observed days, the gap is not filled
  await expect(dialog.getByRole("row", { name: /Dec 5/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(evidence).toBeFocused();
  await page.getByRole("searchbox").fill("No Data");
  await expect(table(page).getByRole("row", { name: /NODATA/ })).toContainText("—");
  await expect(heatmap.getByRole("button", { name: /NODATA/ })).toHaveCount(0);
  await page.getByRole("searchbox").fill("zzz");
  await expect(page.getByText("No matching assets")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("trending pools carry liquidity and age warnings, and unknowns stay blank", async ({ page }) => {
  await mock(page);
  await page.goto("/discover");
  const section = page.getByRole("region", { name: "Trending on Solana right now" });
  await expect(section).toContainText("not vetted");
  const row = (name: RegExp) => section.getByRole("row", { name });
  await expect(row(/DEEP/)).not.toContainText("Low liquidity");
  await expect(row(/DEEP/)).not.toContainText("New pool");
  await expect(row(/THIN/)).toContainText("Low liquidity");
  await expect(row(/THIN/)).toContainText("New pool");
  await expect(row(/THIN/)).toContainText("-30.2%");
  await expect(row(/BLANK/)).toContainText("Liquidity unknown");
  await expect(row(/BLANK/)).not.toContainText("$0");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("trending failure is isolated from the heatmap and retryable", async ({ page }) => {
  await mock(page);
  let calls = 0;
  await page.route("**/api/onchain/trending", (r) => (++calls === 1 ? r.fulfill({ status: 502, json: { error: "unavailable" } }) : r.fulfill({ json: trending })));
  await page.goto("/discover");
  await expect(page.getByRole("region", { name: "Return heatmap" })).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "Onchain trending data is unavailable" })).toBeVisible();
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("row", { name: /THIN/ })).toBeVisible();
});

test("provider failure withholds prices instead of showing sample data", async ({ page }) => {
  await mockTrending(page);
  await page.route("**/api/markets?*", (r) => r.fulfill({ status: 429, json: { error: "limited" } }));
  await page.goto("/discover");
  const alert = page.getByRole("alert").filter({ hasText: "CoinGecko" });
  await expect(alert).toContainText("rate limit");
  await expect(alert).toContainText("No prices are shown");
  await expect(page.getByRole("region", { name: "Return heatmap" })).toHaveCount(0);
  let second = false;
  await page.route("**/api/markets?*", (r) => { second = true; return r.fulfill({ json: markets(7) }); });
  await page.route("**/api/markets/chart?*", (r) => r.fulfill({ json: chart("solana", 7) }));
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("region", { name: "Return heatmap" })).toBeVisible();
  expect(second).toBe(true);
});

test("stale quotes never replace chart prices", async ({ page }) => {
  await mock(page);
  await page.route("**/api/sol", (route) => route.fulfill({ json: { observation: { quality: "stale", value: "100.21", observedAt: "2026-01-01T00:00:00Z" } } }));
  await page.goto("/discover");
  await page.getByRole("button", { name: "Check SOL/USD" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Stale" })).toContainText("Stale · $100.21");
  await expect(page.getByRole("region", { name: "Asset detail" })).toContainText("$55.08");
  await expect(table(page).getByRole("row", { name: /SOL /})).toContainText("-12.40%");
});
