import { test, expect, type Page } from "@playwright/test";

type Feed = { sol: number; solQuality: "fresh" | "stale"; perpHealth: "fresh" | "gap"; mark: number; funding: number };

async function feeds(page: Page, feed: Feed) {
  const seen: { url: string; method: string; body: string | null }[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/")) seen.push({ url: request.url(), method: request.method(), body: request.postData() });
  });
  await page.route("**/api/sol", (route) =>
    route.fulfill({
      json: { observation: { value: String(feed.sol), observedAt: new Date().toISOString(), quality: feed.solQuality } },
    }),
  );
  await page.route("**/api/research/perp", (route) =>
    route.fulfill({
      json: {
        health: { status: feed.perpHealth },
        market: { markPrice: feed.mark, statsAt: new Date().toISOString() },
        funding: { eightHourPct: feed.funding },
      },
    }),
  );
  return seen;
}

const fresh = (over: Partial<Feed> = {}): Feed => ({ sol: 140, solQuality: "fresh", perpHealth: "fresh", mark: 190, funding: 0.002, ...over });

async function addSol(page: Page, direction: string, threshold: string) {
  const rules = page.getByRole("region", { name: "Alert rules" });
  await rules.getByLabel("When it goes").selectOption(direction);
  await rules.getByLabel(/Threshold/).fill(threshold);
  await rules.getByRole("button", { name: "Add alert" }).click();
}

test("one inbox message per crossing, repeats inside the quiet period are held back, and rules survive a reload", async ({ page }) => {
  const feed = fresh();
  await feeds(page, feed);
  await page.goto("/alerts");
  const inbox = page.getByRole("region", { name: "Alert inbox" });
  await expect(page.getByRole("region", { name: "Latest readings" })).toContainText("140.00 USD");
  await addSol(page, "above", "150");
  const rules = page.getByRole("region", { name: "Alert rules" });
  await expect(rules).toContainText("SOL / USD above 150.00 USD");
  await expect(rules).toContainText("Condition is not met");
  await expect(inbox).toContainText("Nothing has crossed yet.");

  const check = page.getByRole("button", { name: "Check now" });
  feed.sol = 151.236;
  await check.click();
  await expect(inbox.getByRole("listitem")).toHaveCount(1);
  await expect(inbox).toContainText("SOL / USD is above 150.00. Last read 151.24.");
  await expect(inbox).toContainText("1 new");

  feed.sol = 149;
  await check.click();
  await expect(rules).toContainText("Condition is not met");
  feed.sol = 152;
  await check.click();
  await expect(rules).toContainText("1 repeat crossing held back");
  await expect(inbox.getByRole("listitem")).toHaveCount(1);

  await page.reload();
  await expect(page.getByRole("region", { name: "Alert rules" })).toContainText("SOL / USD above 150.00 USD");
  await expect(inbox.getByRole("listitem")).toHaveCount(1);
  await inbox.getByRole("button", { name: "Mark all read" }).click();
  await expect(inbox).not.toContainText("new");
  await inbox.getByRole("button", { name: "Clear" }).click();
  await expect(inbox).toContainText("Nothing has crossed yet.");
});

test("a stale or gapped reading is withheld and never counts as a crossing", async ({ page }) => {
  const feed = fresh();
  await feeds(page, feed);
  await page.goto("/alerts");
  await addSol(page, "above", "150");
  const check = page.getByRole("button", { name: "Check now" });
  feed.sol = 200;
  feed.solQuality = "stale";
  await check.click();
  await expect(page.getByRole("region", { name: "Latest readings" })).toContainText("No fresh reading");
  await expect(page.getByRole("region", { name: "Alert rules" })).toContainText("no fresh reading is available");
  await expect(page.getByRole("region", { name: "Alert inbox" })).toContainText("Nothing has crossed yet.");
  feed.solQuality = "fresh";
  await check.click();
  await expect(page.getByRole("region", { name: "Alert inbox" }).getByRole("listitem")).toHaveCount(1);

  const rules = page.getByRole("region", { name: "Alert rules" });
  await rules.getByLabel("Reading").selectOption("nvda-perp-mark");
  await rules.getByLabel("When it goes").selectOption("above");
  await rules.getByLabel(/Threshold/).fill("195");
  await rules.getByRole("button", { name: "Add alert" }).click();
  feed.mark = 250;
  feed.perpHealth = "gap";
  await check.click();
  await expect(page.getByRole("region", { name: "Alert inbox" }).getByRole("listitem")).toHaveCount(1);
});

test("turning alerts off stops checking and turning them on starts from a fresh baseline", async ({ page }) => {
  const feed = fresh();
  await feeds(page, feed);
  await page.goto("/alerts");
  await addSol(page, "above", "150");
  await page.getByRole("button", { name: /Turn off/ }).click();
  await expect(page.getByRole("region", { name: "Alert rules" })).toContainText("Alerts are off");
  feed.sol = 160;
  await page.getByRole("button", { name: "Check now" }).click();
  await expect(page.getByRole("region", { name: "Alert inbox" })).toContainText("Nothing has crossed yet.");
  await page.getByRole("button", { name: /Turn on/ }).click();
  await page.getByRole("button", { name: "Check now" }).click();
  await expect(page.getByRole("region", { name: "Alert rules" })).toContainText("Condition is met now");
  await expect(page.getByRole("region", { name: "Alert inbox" })).toContainText("Nothing has crossed yet.");
});

test("rules never leave the browser, and push or wallet access is never requested", async ({ page }) => {
  const feed = fresh();
  const seen = await feeds(page, feed);
  await page.goto("/alerts");
  await addSol(page, "below", "123.45");
  await page.getByRole("button", { name: "Check now" }).click();
  await expect(page.getByRole("region", { name: "Alert rules" })).toContainText("123.45");
  expect(seen.length).toBeGreaterThan(0);
  for (const request of seen) {
    expect(request.method).toBe("GET");
    expect(request.body).toBeNull();
    expect(request.url).not.toContain("123");
    expect(new URL(request.url).search).toBe("");
  }
  expect(new Set(seen.map((r) => new URL(r.url).pathname))).toEqual(new Set(["/api/auth/session", "/api/sol", "/api/research/perp"]));
  expect(await page.evaluate(() => "Notification" in window && Notification.permission)).not.toBe("granted");
  await expect(page.getByRole("button", { name: /connect|sign|swap/i })).toHaveCount(0);
});

test("invalid and duplicate alerts are refused, and unreadable saved data is never overwritten", async ({ page }) => {
  await feeds(page, fresh());
  await page.goto("/alerts");
  const rules = page.getByRole("region", { name: "Alert rules" });
  await rules.getByRole("button", { name: "Add alert" }).click();
  await expect(rules.getByRole("alert")).toContainText("not valid");
  await addSol(page, "above", "150");
  await addSol(page, "above", "150");
  await expect(rules.getByRole("alert")).toContainText("already have this alert");
  await addSol(page, "above", "-5");
  await expect(rules.getByRole("alert")).toContainText("not valid");

  await page.evaluate(() => localStorage.setItem("fathom.alerts.v1", '{"version":1,"consent":"maybe"}'));
  await page.reload();
  await expect(page.getByRole("region", { name: "Alert storage problem" })).toContainText("could not be read");
  expect(await page.evaluate(() => localStorage.getItem("fathom.alerts.v1"))).toContain("maybe");
  await page.getByRole("button", { name: "Delete the unreadable alert data" }).click();
  await expect(page.getByRole("region", { name: "Alert rules" })).toContainText("No alerts yet");
  expect(await page.evaluate(() => localStorage.getItem("fathom.alerts.v1"))).toBeNull();
});

test("delete all removes rules and inbox, and the page fits a narrow screen", async ({ page }) => {
  const feed = fresh();
  await feeds(page, feed);
  await page.goto("/alerts");
  await addSol(page, "above", "150");
  await page.getByRole("button", { name: "Delete all alert data" }).click();
  await expect(page.getByRole("region", { name: "Alert rules" })).toContainText("No alerts yet");
  expect(await page.evaluate(() => localStorage.getItem("fathom.alerts.v1"))).toBeNull();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
