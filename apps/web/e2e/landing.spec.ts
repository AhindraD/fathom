import { expect, test } from "@playwright/test";

test.describe("marketing landing", () => {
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

  test("honesty hides premium without reference", async ({ page }) => {
    await page.goto("/");
    const honesty = page.getByTestId("honesty");
    await expect(honesty.getByText("Hidden").first()).toBeVisible();
    await expect(honesty.getByText("Without a verified reference")).toBeVisible();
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
