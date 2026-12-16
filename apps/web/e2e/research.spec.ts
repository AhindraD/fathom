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

test.beforeEach(async ({ page }) => {
  await page.route("**/api/research/tracker", (route) => route.fulfill({ json: tracker }));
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
  await expect(page.getByText("No perpetual venue connected")).toBeVisible();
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
