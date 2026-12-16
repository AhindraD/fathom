import { test, expect, type Page } from "@playwright/test";

const base = {
  observedAt: "2026-12-16T02:24:23.000Z",
  session: "closed",
  lastClose: "2026-12-15T21:00:00.000Z",
  tracker: { symbol: "NVDAx", name: "NVIDIA xStock", price: 118.44, observedAt: "2026-12-16T02:23:55.000Z", mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", change7d: -9.1 },
  reference: { symbol: "NVDA", price: 119.22, observedAt: "2026-12-15T21:00:00.000Z", quality: "stale" },
  referenceConfigured: true,
  comparison: { basis: "change-versus-close", percent: -0.65, ageMs: 19_435_000, perShare: 118.44 },
};

const tracker = {
  observedAt: "2026-12-16T03:30:00.000Z",
  network: "mainnet",
  mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
  symbol: "NVDAx",
  verdict: "verified",
  executable: false,
  checks: [
    { id: "identity", label: "Mint identity", status: "pass", detail: "Xsc9…9qEh is a spl-token-2022 mint named NVIDIA xStock (NVDAx), 8 decimals." },
    { id: "scaling", label: "Scaled amounts", status: "info", detail: "Wallets show raw units times 1.00282." },
    { id: "issuer", label: "Issuer powers", status: "warn", detail: "The issuer keys can freeze any account." },
    { id: "route-sell", label: "Sell NVDAx for USDC", status: "pass", detail: "Selling 0.1 NVDAx returns 12.05 USDC via metis." },
    { id: "route-buy", label: "Buy NVDAx with USDC", status: "unavailable", detail: "No route was returned for this direction." },
    { id: "execution", label: "Fathom execution", status: "unavailable", detail: "Unavailable. Fathom executes on devnet only." },
  ],
  sources: ["CoinGecko (mint address)", "Solana mainnet account read", "Jupiter indicative quotes"],
};

const impact = (average: number, slippageBps: number) => ({ filled: true, average, slippageBps, notionalFilled: 1000 });
const perp = {
  observedAt: "2026-12-16T03:58:55.006Z",
  network: "mainnet",
  symbol: "NVDA",
  unit: "USD per contract. One contract tracks one NVDA share, as the venue states.",
  session: "closed",
  lastClose: "2026-12-15T21:00:00.000Z",
  health: { status: "fresh", ageMs: 6, reason: null },
  market: {
    status: "active", afterHours: false, nextTransition: "2026-12-19T01:00:00Z",
    exchange: { running: "active", gated: true, withdrawals: true },
    markPrice: 120.12, oraclePrice: 119.97, openInterest: 10920.754, openInterestCap: 31975.443, dayVolumeUsd: 983355,
    takerFee: 0.00035, makerFee: 0.00005, maxLeverage: 20, maxLeverageSize: 31975.443, lotSize: 0.001, isolatedOnly: false,
    statsAt: "2026-12-16T03:58:55.000Z",
  },
  funding: {
    hourlyPct: 0.00417753542754, eightHourPct: 0.0334202834203, annualizedPct: 36.5952103452,
    carry: { payer: "longs", perDayPctOfNotional: 0.10026085026096, per1000Usd: 1.0026085026096 },
    recent: [
      { at: "2026-12-16T02:00:00.000Z", ratePct: 0.004224 },
      { at: "2026-12-16T03:00:00.000Z", ratePct: -0.001 },
    ],
  },
  book: {
    bestBid: 120.16, bestAsk: 120.18,
    impact: { buy1000: impact(120.18, 0.8), sell1000: impact(120.16, 0.8), buy10000: impact(120.2, 2.6), sell10000: { filled: false, average: 120.0, slippageBps: 9.9, notionalFilled: 6000 } },
  },
  reference: { price: 119.22, observedAt: "2026-12-15T21:00:00.000Z", quality: "stale" },
  referenceConfigured: true,
  comparison: { ok: true, vsReferencePct: 0.755, vsIndexPct: 0.125, basis: "closed" },
  executable: false,
};

test.beforeEach(async ({ page }) => {
  await page.route("**/api/research/tracker", (route) => route.fulfill({ json: tracker }));
  await page.route("**/api/research/perp", (route) => route.fulfill({ json: perp }));
});

function watch(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/status of (5|4)\d\d/.test(m.text())) errors.push(m.text());
  });
  return errors;
}

test("closed market compares the tracker with the last close and keeps the perp honest", async ({ page }) => {
  const errors = watch(page);
  await page.route("**/api/research/nvidia", (route) => route.fulfill({ json: base }));
  await page.goto("/research");
  await expect(page.getByRole("heading", { name: "Change versus last regular close" })).toBeVisible();
  await expect(page.getByText("-0.65%")).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(3);
  await expect(page.getByText("$119.22")).toBeVisible();
  await expect(page.getByText("$118.44")).toBeVisible();
  await expect(page.getByText("20.12").first()).toBeVisible();
  await expect(page.getByText("Venue mark, read-only")).toBeVisible();
  await expect(page.getByText(/Paired observations: 1/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Trading unavailable/ })).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("a missing share price withholds the comparison instead of guessing", async ({ page }) => {
  await page.route("**/api/research/nvidia", (route) =>
    route.fulfill({ json: { ...base, reference: null, referenceConfigured: false, comparison: { reason: "missing-reference" } } }),
  );
  await page.goto("/research");
  await expect(page.getByRole("heading", { name: "Comparison withheld" })).toBeVisible();
  await expect(page.getByText(/Paired observations: 0/)).toBeVisible();
  await expect(page.getByText(/not configured/)).toBeVisible();
  await expect(page.getByText("-0.65%")).toHaveCount(0);
});

test("a provider failure shows a retryable error with no numbers", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/research/nvidia", (route) => {
    calls += 1;
    return calls === 1 ? route.fulfill({ status: 502, json: { error: "unavailable" } }) : route.fulfill({ json: base });
  });
  await page.goto("/research");
  await expect(page.getByRole("alert").filter({ hasText: "did not respond" })).toBeVisible();
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("-0.65%")).toBeVisible();
});

test("tracker verification lists each check with a text status and keeps execution unavailable", async ({ page }) => {
  const errors = watch(page);
  await page.route("**/api/research/nvidia", (route) => route.fulfill({ json: base }));
  await page.goto("/research");
  const panel = page.getByRole("region", { name: "Tracker verification" });
  await expect(panel.getByRole("status")).toContainText("NVDAx · Verified for research · Execution unavailable");
  await expect(panel.getByRole("listitem")).toHaveCount(6);
  await expect(panel.getByRole("listitem").filter({ hasText: "Mint identity" })).toContainText("Pass");
  await expect(panel.getByRole("listitem").filter({ hasText: "Issuer powers" })).toContainText("Warning");
  await expect(panel.getByRole("listitem").filter({ hasText: "Buy NVDAx with USDC" })).toContainText("No route was returned");
  await expect(panel.getByRole("listitem").filter({ hasText: "Fathom execution" })).toContainText("Unavailable");
  await expect(panel).toContainText("Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("a verification failure shows a retryable message and no verdict", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/research/nvidia", (route) => route.fulfill({ json: base }));
  await page.route("**/api/research/tracker", (route) => {
    calls += 1;
    return calls === 1 ? route.fulfill({ status: 429, json: { error: "limited" } }) : route.fulfill({ json: tracker });
  });
  await page.goto("/research");
  const panel = page.getByRole("region", { name: "Tracker verification" });
  await expect(panel.getByRole("alert")).toContainText("rate limiting");
  await expect(panel).not.toContainText("Verified for research");
  await panel.getByRole("button", { name: "Retry" }).click();
  await expect(panel.getByRole("status")).toContainText("Verified for research");
});

test("the perpetual panel shows units, funding direction and depth, and can only be read", async ({ page }) => {
  const errors = watch(page);
  await page.route("**/api/research/nvidia", (route) => route.fulfill({ json: base }));
  await page.goto("/research");
  const panel = page.getByRole("region", { name: "Perpetual market" });
  await expect(panel.getByRole("status")).toContainText("NVDA-PERP · Active · Execution unavailable");
  await expect(panel).toContainText("USD per contract");
  await expect(panel).toContainText("+0.13%");
  await expect(panel).toContainText("+0.76%");
  await expect(panel).toContainText("change versus the last regular close and not a basis");
  await expect(panel).toContainText("Longs pay shorts");
  await expect(panel).toContainText("$1.00 paid by longs");
  await expect(panel).toContainText("20x");
  await expect(panel.getByRole("row", { name: /Sell [$]10,000/ })).toContainText("(partial)");
  await expect(panel.getByRole("row", { name: /03:00/ })).toContainText("-0.00100%");
  await expect(panel).toContainText("A positive funding rate means longs pay shorts");
  await expect(panel.getByRole("button")).toHaveCount(1);
  await expect(panel.getByRole("button", { name: "Simulate" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("a feed gap warns and withholds every comparison", async ({ page }) => {
  await page.route("**/api/research/nvidia", (route) => route.fulfill({ json: base }));
  await page.route("**/api/research/perp", (route) =>
    route.fulfill({
      json: {
        ...perp,
        health: { status: "gap", ageMs: 3000, reason: "The order book and the mark price come from different moments." },
        comparison: { ok: false, reason: "feed-gap" },
      },
    }),
  );
  await page.goto("/research");
  const panel = page.getByRole("region", { name: "Perpetual market" });
  await expect(panel.getByRole("alert")).toContainText("different moments");
  await expect(panel).toContainText("Withheld: the venue feed is stale or out of sync");
  await expect(panel).not.toContainText("+0.76%");
  await expect(page.getByText("Venue feed out of sync")).toBeVisible();
});

test("a venue failure shows a retryable card and keeps the rest of the page", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/research/nvidia", (route) => route.fulfill({ json: base }));
  await page.route("**/api/research/perp", (route) => {
    calls += 1;
    return calls === 1 ? route.fulfill({ status: 502, json: { error: "unavailable" } }) : route.fulfill({ json: perp });
  });
  await page.goto("/research");
  await expect(page.getByText("Perpetual venue unavailable")).toBeVisible();
  await expect(page.getByRole("region", { name: "Perpetual market" })).toHaveCount(0);
  await expect(page.getByText("-0.65%")).toBeVisible();
  await page.getByRole("article").filter({ hasText: "NVDA-PERP" }).getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("region", { name: "Perpetual market" })).toBeVisible();
});

const simulation = {
  ok: true, side: "long", contracts: 8.299, filledUsd: 1000, requestedUsd: 1000, partial: false, entry: 120.49, fee: 0.35,
  initialMargin: 49.96, maintenanceMargin: 24.98, freeCollateral: 149.69, accepted: true, liquidationPrice: 98.91,
  uniformLiquidationMove: -0.1784, fundingPerDay: -0.996, mark: 120.39, slippageBps: 0.8, maxLeverage: 20,
  health: { equity: 198.82, usagePct: 12.6 }, observedAt: "2026-12-16T04:19:16.690Z", executable: false,
  stress: [
    { shock: -0.2, equity: -1.01, buffer: -21, belowMaintenance: true },
    { shock: 0, equity: 198.82, buffer: 173.84, belowMaintenance: false },
    { shock: 0.2, equity: 398.65, buffer: 368.68, belowMaintenance: false },
  ],
};

test("a paper perpetual simulation sends only the entered terms and shows the modeled margin and stress", async ({ page }) => {
  const errors = watch(page);
  const sent: unknown[] = [];
  await page.route("**/api/research/nvidia", (route) => route.fulfill({ json: base }));
  await page.route("**/api/simulate/perp", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: simulation });
  });
  await page.goto("/research");
  const form = page.getByRole("region", { name: "Paper perpetual simulation" });
  await form.getByLabel("Side").selectOption("long");
  await form.getByLabel("Order size · USD").fill("1000");
  await form.getByLabel("Collateral · USD").fill("200");
  await form.getByRole("button", { name: "Simulate" }).click();
  await expect(form.getByRole("status")).toContainText("passes the initial margin check");
  expect(sent).toEqual([{ side: "long", notionalUsd: 1000, collateralUsd: 200 }]);
  await expect(form).toContainText("8.299 contracts");
  await expect(form).toContainText("$98.91");
  await expect(form).toContainText("-17.8%");
  await expect(form).toContainText("-$1.00");
  await expect(form.getByRole("row", { name: /-20%/ })).toContainText("At or below maintenance");
  await expect(form.getByRole("row", { name: /\+20%/ })).toContainText("Above maintenance");
  await expect(form).toContainText("venue's own figures govern");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("a short collateral or partial fill is reported as modeled, not hidden", async ({ page }) => {
  await page.route("**/api/research/nvidia", (route) => route.fulfill({ json: base }));
  await page.route("**/api/simulate/perp", (route) =>
    route.fulfill({ json: { ...simulation, side: "short", accepted: false, freeCollateral: -44.2, partial: true, filledUsd: 6000, requestedUsd: 10000 } }));
  await page.goto("/research");
  const form = page.getByRole("region", { name: "Paper perpetual simulation" });
  await form.getByRole("button", { name: "Simulate" }).click();
  await expect(form.getByRole("status")).toContainText("Modeled refusal");
  await expect(form.getByRole("status")).toContainText("$44.20 short of initial margin");
  await expect(form).toContainText("Partial fill");
  await expect(form).toContainText("$6,000.00 of the $10,000.00 requested");
});

test("a stale feed, an unmodelable order and an outage show no figures", async ({ page }) => {
  await page.route("**/api/research/nvidia", (route) => route.fulfill({ json: base }));
  const replies = [
    { status: 409, json: { error: "stale-feed", reason: "Venue statistics are more than a minute old." } },
    { status: 200, json: { ok: false, reason: "beyond-first-tier" } },
    { status: 502, json: { error: "unavailable" } },
  ];
  let call = 0;
  await page.route("**/api/simulate/perp", (route) => route.fulfill(replies[call++]));
  await page.goto("/research");
  const form = page.getByRole("region", { name: "Paper perpetual simulation" });
  const run = () => form.getByRole("button", { name: "Simulate" }).click();
  await run();
  await expect(form.getByRole("alert")).toContainText("stale or out of sync");
  await run();
  await expect(form.getByRole("alert")).toContainText("beyond the first leverage tier");
  await run();
  await expect(form.getByRole("alert")).toContainText("unavailable right now");
  await expect(form.getByRole("status")).toHaveCount(0);
  await expect(form).not.toContainText("Modeled");
});
