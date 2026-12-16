import { test, expect, type Page } from "@playwright/test";
import { installWallet, newIdentity } from "./mock-wallet";

/**
 * The browser's push service cannot be reached from a test, so PushManager and the permission prompt are replaced by stand-ins that behave like
 * a granted (or denied) browser. This proves the page and the server contract. A real push to a real browser is covered by the owner runbook.
 */
async function pretendPush(page: Page, permission: "granted" | "denied" = "granted") {
  await page.addInitScript((choice) => {
    const store = () => JSON.parse(sessionStorage.getItem("fake-push") ?? "null") as { endpoint: string; keys: { p256dh: string; auth: string } } | null;
    const random = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"[b % 64]).join("");
    const wrap = (sub: NonNullable<ReturnType<typeof store>>) => ({
      endpoint: sub.endpoint,
      toJSON: () => ({ endpoint: sub.endpoint, expirationTime: null, keys: sub.keys }),
      unsubscribe: async () => (sessionStorage.removeItem("fake-push"), true),
    });
    PushManager.prototype.subscribe = async function () {
      const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/" + random(60), keys: { p256dh: random(87), auth: random(22) } };
      sessionStorage.setItem("fake-push", JSON.stringify(sub));
      return wrap(sub) as unknown as PushSubscription;
    };
    PushManager.prototype.getSubscription = async function () {
      const sub = store();
      return sub ? (wrap(sub) as unknown as PushSubscription) : null;
    };
    let current: NotificationPermission = choice === "denied" ? "default" : "granted";
    Object.defineProperty(Notification, "permission", { get: () => current });
    Notification.requestPermission = async () => (current = choice);
  }, permission);
}

async function open(page: Page, permission: "granted" | "denied" = "granted") {
  const identity = newIdentity();
  await installWallet(page, identity);
  await pretendPush(page, permission);
  await page.route("**/api/sol", (route) => route.fulfill({ json: { observation: { value: "140", observedAt: new Date().toISOString(), quality: "fresh" } } }));
  await page.route("**/api/research/perp", (route) => route.fulfill({ json: { health: { status: "fresh" }, market: { markPrice: 190, statsAt: new Date().toISOString() }, funding: { eightHourPct: 0.002 } } }));
  await page.route("**/api/alerts/check", (route) => route.fulfill({ json: { store: { v: 1, revision: 0, rules: [], inbox: [] }, skipped: [] } }).catch(() => undefined));
  await page.goto("/alerts");
  await page.getByRole("region", { name: "Alert account" }).getByRole("button", { name: "Sign in with Mock" }).click();
  await expect(page.getByRole("region", { name: "Alert account" })).toContainText(`${identity.address.slice(0, 4)}…`);
  return identity;
}

const panel = (page: Page) => page.getByRole("group", { name: "Notifications" });
const status = (page: Page, endpoint: string) =>
  page.evaluate(async (e) => (await fetch("/api/push/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: e }) })).json(), endpoint);
const fakeEndpoint = (page: Page) => page.evaluate(() => (JSON.parse(sessionStorage.getItem("fake-push") ?? "null") as { endpoint: string } | null)?.endpoint ?? null);

test("notifications are off until turned on, then survive reload, keep the detail choice, and turn off cleanly", async ({ page }) => {
  await open(page);
  await expect(panel(page)).toContainText("The browser asks for permission first");
  expect(await fakeEndpoint(page)).toBeNull();

  await panel(page).getByRole("button", { name: "Turn on notifications" }).click();
  await expect(panel(page)).toContainText("Notifications are on for this browser");
  const endpoint = await fakeEndpoint(page);
  expect(endpoint).toMatch(/^https:\/\/fcm\.googleapis\.com\//);
  expect(await status(page, endpoint!)).toEqual({ subscribed: true, detail: false });

  const detail = panel(page).getByLabel(/Show the alert text/);
  await expect(detail).not.toBeChecked();
  await detail.check();
  await expect.poll(async () => (await status(page, endpoint!)).detail).toBe(true);

  await page.reload();
  await expect(panel(page)).toContainText("Notifications are on for this browser");
  await expect(panel(page).getByLabel(/Show the alert text/)).toBeChecked();

  await panel(page).getByRole("button", { name: "Turn off notifications" }).click();
  await expect(panel(page).getByRole("button", { name: "Turn on notifications" })).toBeVisible();
  expect(await status(page, endpoint!)).toEqual({ subscribed: false, detail: false });
  expect(await fakeEndpoint(page)).toBeNull();
});

test("a refused permission saves nothing and explains how to change it", async ({ page }) => {
  const saves: string[] = [];
  page.on("request", (r) => r.url().includes("/api/push/subscribe") && saves.push(r.method()));
  await open(page, "denied");
  await panel(page).getByRole("button", { name: "Turn on notifications" }).click();
  await expect(panel(page)).toContainText("blocked for this site");
  expect(saves).toEqual([]);
  expect(await fakeEndpoint(page)).toBeNull();
});

test("a server without push keys says so instead of offering a button that cannot work", async ({ page }) => {
  await page.route("**/api/push/key", (route) => route.fulfill({ status: 503, json: { error: "unconfigured" } }));
  await open(page);
  await expect(panel(page)).toContainText("not set up on this server");
  await expect(panel(page).getByRole("button")).toHaveCount(0);
});

test("the server refuses endpoints outside the browser push services and anonymous callers", async ({ page, browser, baseURL }) => {
  await open(page);
  const post = (target: Page, path: string, body: unknown, method = "POST") =>
    target.evaluate(async ({ path, body, method }) => (await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).status, { path, body, method });
  const keys = { p256dh: "B".repeat(87), auth: "a".repeat(22) };
  for (const endpoint of ["https://evil.example/push", "http://fcm.googleapis.com/fcm/send/x", "https://127.0.0.1/x", "https://fcm.googleapis.com:8443/x", "https://user:pw@fcm.googleapis.com/x"]) {
    expect(await post(page, "/api/push/subscribe", { subscription: { endpoint, keys }, detail: false })).toBe(400);
  }
  expect(await post(page, "/api/push/subscribe", { subscription: { endpoint: "https://fcm.googleapis.com/fcm/send/ok", keys }, detail: "yes" })).toBe(400);

  const guest = await browser.newContext({ baseURL });
  const anon = await guest.newPage();
  await anon.goto("/alerts");
  expect(await post(anon, "/api/push/subscribe", { subscription: { endpoint: "https://fcm.googleapis.com/fcm/send/ok", keys }, detail: false })).toBe(401);
  expect(await post(anon, "/api/push/status", { endpoint: "https://fcm.googleapis.com/fcm/send/ok" })).toBe(401);
  expect(await post(anon, "/api/push/test", {})).toBe(401);
  expect(await post(anon, "/api/push/subscribe", { endpoint: "https://fcm.googleapis.com/fcm/send/ok" }, "DELETE")).toBe(401);
  await guest.close();
});

test("another wallet cannot remove or see my subscription", async ({ page, browser, baseURL }) => {
  await open(page);
  await panel(page).getByRole("button", { name: "Turn on notifications" }).click();
  await expect(panel(page)).toContainText("Notifications are on");
  const endpoint = (await fakeEndpoint(page))!;

  const other = await browser.newContext({ baseURL });
  const second = await other.newPage();
  await open(second);
  const result = await second.evaluate(async (e) => {
    const headers = { "Content-Type": "application/json" };
    const removed = await fetch("/api/push/subscribe", { method: "DELETE", headers, body: JSON.stringify({ endpoint: e }) });
    const seen = await (await fetch("/api/push/status", { method: "POST", headers, body: JSON.stringify({ endpoint: e }) })).json();
    return { removed: removed.status, seen };
  }, endpoint);
  expect(result.seen).toEqual({ subscribed: false, detail: false });
  expect(await status(page, endpoint)).toEqual({ subscribed: true, detail: false });
  await other.close();
});
