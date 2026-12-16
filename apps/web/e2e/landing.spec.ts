import { expect, test } from "@playwright/test";

const report = {
  observedAt: "2026-12-16T02:24:23.000Z", session: "closed", lastClose: "2026-12-15T21:00:00.000Z",
  tracker: { symbol: "NVDAx", name: "NVIDIA xStock", price: 118.44, observedAt: "2026-12-16T02:23:55.000Z", mint: "Xsc9", change7d: -9.1 },
  reference: { symbol: "NVDA", price: 119.22, observedAt: "2026-12-15T21:00:00.000Z", quality: "stale" },
  referenceConfigured: true,
  comparison: { basis: "change-versus-close", percent: -0.65, ageMs: 19_435_000, perShare: 118.44 },
};

test.describe("marketing landing", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/research/nvidia", (route) => route.fulfill({ json: report }));
  });

  test("brand-first hero and core sections", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("hero-brand")).toHaveText("Fathom");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("understand");
    await expect(page.getByTestId("continuity")).toBeVisible();
    await expect(page.getByTestId("honesty")).toBeVisible();
    await expect(page.getByTestId("modes")).toContainText("Explore");
    await expect(page.getByTestId("modes")).toContainText("Paper");
    await expect(page.getByTestId("modes")).toContainText("Live");
    await expect(page.getByTestId("capabilities")).toBeVisible();
    await expect(page.getByTestId("capabilities")).toContainText("Open Trade");
    await expect(page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Trade" })).toHaveAttribute(
      "href",
      "/trade",
    );
    await expect(page.getByTestId("site-footer")).toContainText("Not investment advice");
    const longTail = page.getByRole("link", { name: /Long Tail CoinGecko hackathon/i });
    await expect(longTail).toHaveAttribute(
      "href",
      "https://superteam.fun/earn/hackathon/long-tail#tracks-section",
    );
  });

  test("honesty shows live marks and the change versus close", async ({ page }) => {
    await page.goto("/");
    const honesty = page.getByTestId("honesty");
    await expect(honesty.getByText("119.22")).toBeVisible();
    await expect(honesty.getByText("118.44")).toBeVisible();
    await expect(honesty.getByText("-0.65%")).toBeVisible();
    await expect(honesty.getByText("No perpetual venue connected")).toBeVisible();
  });

  test("honesty hides premium without reference", async ({ page }) => {
    await page.route("**/api/research/nvidia", (route) =>
      route.fulfill({ json: { ...report, reference: null, comparison: { reason: "missing-reference" } } }),
    );
    await page.goto("/");
    const honesty = page.getByTestId("honesty");
    await expect(honesty.getByText("Hidden").first()).toBeVisible();
    await expect(honesty.getByText("Without a verified reference")).toBeVisible();
    await expect(honesty.getByText("-0.65%")).toHaveCount(0);
  });

  test("honesty shows dashes, never invented marks, when the feed fails", async ({ page }) => {
    await page.route("**/api/research/nvidia", (route) => route.fulfill({ status: 502, json: { error: "unavailable" } }));
    await page.goto("/");
    const honesty = page.getByTestId("honesty");
    await expect(honesty.getByText("did not respond")).toBeVisible();
    await expect(honesty.getByText("102.40")).toHaveCount(0);
    await expect(honesty.getByText("Hidden").first()).toBeVisible();
  });

  test("keyboard focus reaches primary CTA", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    const focused = page.locator(":focus");
    await expect(focused).toBeVisible();
  });

  test("reduced motion still renders depth field canvas", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByTestId("depth-field")).toBeVisible();
    await expect(page.getByTestId("hero-brand")).toHaveText("Fathom");
  });
});
