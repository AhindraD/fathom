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
