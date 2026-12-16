import { test, expect, type Page } from "@playwright/test";
import { installWallet, newIdentity, type Identity } from "./mock-wallet";

async function publicFeeds(page: Page) {
  await page.route("**/api/sol", (route) =>
    route.fulfill({ json: { observation: { value: "140", observedAt: new Date().toISOString(), quality: "fresh" } } }));
  await page.route("**/api/research/perp", (route) =>
    route.fulfill({ json: { health: { status: "fresh" }, market: { markPrice: 190, statsAt: new Date().toISOString() }, funding: { eightHourPct: 0.002 } } }));
  // The server's own readings would reach live providers, so the check shows the stored account state without evaluating anything.
  await page.route("**/api/alerts/check", async (route) => {
    try {
      const current = await route.fetch({ url: new URL("/api/alerts", route.request().url()).href, method: "GET", headers: {} });
      const status = current.status();
      const body = await current.json().catch(() => null);
      await route.fulfill(status === 200 ? { json: { ...body, skipped: [] } } : { status, json: body });
    } catch {
      await route.abort().catch(() => undefined);
    }
  });
}

async function open(page: Page, identity: Identity, asked: string[] = []) {
  await installWallet(page, identity, asked);
  await publicFeeds(page);
  await page.goto("/alerts");
}

const account = (page: Page) => page.getByRole("region", { name: "Alert account" });
const rules = (page: Page) => page.getByRole("region", { name: "Alert rules" });

async function addSol(page: Page, threshold: string) {
  await rules(page).getByLabel("When it goes").selectOption("above");
  await rules(page).getByLabel(/Threshold/).fill(threshold);
  await rules(page).getByRole("button", { name: "Add alert" }).click();
}

async function signIn(page: Page, address: string) {
  await account(page).getByRole("button", { name: "Sign in with Mock" }).click();
  await expect(account(page)).toContainText(`${address.slice(0, 4)}…${address.slice(-4)}`);
}

test("signing in with a wallet keeps alerts on the account across reloads and sign out", async ({ page, context }) => {
  const identity = newIdentity();
  const asked: string[] = [];
  await open(page, identity, asked);
  await expect(account(page)).toContainText("kept in this browser");
  await signIn(page, identity.address);
  expect(asked).toHaveLength(1);
  expect(asked[0]).toContain("does not authorize any transaction");
  expect(asked[0]).toContain(identity.address);

  await addSol(page, "150");
  await expect(rules(page)).toContainText("SOL / USD above 150.00 USD");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("fathom.alerts.v1"))).toBeNull();

  const cookie = (await context.cookies()).find((c) => c.name === "fathom_session");
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Strict");
  expect(await page.evaluate(() => document.cookie)).not.toContain("fathom_session");

  await page.reload();
  await expect(account(page)).toContainText("Signed in as");
  await expect(rules(page)).toContainText("SOL / USD above 150.00 USD");

  await account(page).getByRole("button", { name: "Sign out" }).click();
  await expect(account(page)).toContainText("kept in this browser");
  await expect(rules(page)).toContainText("No alerts yet");
  await signIn(page, identity.address);
  await expect(rules(page)).toContainText("SOL / USD above 150.00 USD");

  await page.getByRole("button", { name: "Delete all alert data" }).click();
  await expect(rules(page)).toContainText("No alerts yet");
  await page.reload();
  await expect(rules(page)).toContainText("No alerts yet");
});

test("another wallet and a signed-out visitor cannot read or change someone else's alerts", async ({ page, browser }) => {
  const alice = newIdentity();
  await open(page, alice);
  await signIn(page, alice.address);
  await addSol(page, "151");
  await expect(rules(page)).toContainText("151.00");

  const other = await browser.newContext();
  const bobPage = await other.newPage();
  const bob = newIdentity();
  await open(bobPage, bob);
  await signIn(bobPage, bob.address);
  await expect(rules(bobPage)).toContainText("No alerts yet");

  const attempt = (target: Page, method: string, body?: unknown) =>
    target.evaluate(
      async ({ method, body }) => {
        const response = await fetch("/api/alerts", { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
        return response.status;
      },
      { method, body },
    );
  const forged = { store: { version: 1, consent: "on", rules: [], state: {}, inbox: [] }, revision: -1, owner: alice.address };
  expect(await attempt(bobPage, "PUT", forged)).toBe(200);
  await bobPage.reload();
  await expect(rules(bobPage)).toContainText("No alerts yet");
  await page.reload();
  await expect(rules(page)).toContainText("SOL / USD above 151.00 USD");

  const anonymous = await browser.newContext();
  const anonPage = await anonymous.newPage();
  await anonPage.goto("/alerts");
  expect(await attempt(anonPage, "GET")).toBe(401);
  expect(await attempt(anonPage, "PUT", forged)).toBe(401);
  expect(await attempt(anonPage, "DELETE")).toBe(401);
  expect(await anonPage.evaluate(async () => (await fetch("/api/alerts/check", { method: "POST" })).status)).toBe(401);
  expect(await anonPage.evaluate(async () => (await fetch("/api/auth/session")).status)).toBe(401);
  await other.close();
  await anonymous.close();
});

test("the server refuses replayed, borrowed, cross-site and malformed sign-ins", async ({ page, request }) => {
  const identity = newIdentity();
  const stranger = newIdentity();
  await page.goto("/alerts");
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    page.evaluate(
      async ({ path, body, headers }) => {
        const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
        return { status: response.status, body: await response.json().catch(() => null) };
      },
      { path, body, headers },
    );
  const challenge = async (address: string) => (await post("/api/auth/challenge", { address })).body as { nonce: string; message: string };

  const one = await challenge(identity.address);
  expect((await post("/api/auth/verify", { address: identity.address, nonce: one.nonce, signature: stranger.signBase64(one.message) })).status).toBe(401);
  expect((await post("/api/auth/verify", { address: identity.address, nonce: one.nonce, signature: identity.signBase64(one.message) })).status).toBe(401);

  const two = await challenge(identity.address);
  expect((await post("/api/auth/verify", { address: stranger.address, nonce: two.nonce, signature: stranger.signBase64(two.message) })).status).toBe(401);
  expect((await post("/api/auth/verify", { address: identity.address, nonce: two.nonce, signature: identity.signBase64(two.message) })).status).toBe(200);

  const three = await challenge(identity.address);
  expect((await post("/api/auth/verify", { address: identity.address, nonce: three.nonce, signature: identity.signBase64(three.message + " ") })).status).toBe(401);

  const four = await challenge(identity.address);
  const good = await post("/api/auth/verify", { address: identity.address, nonce: four.nonce, signature: identity.signBase64(four.message) });
  expect(good.status).toBe(200);
  expect((await post("/api/auth/verify", { address: identity.address, nonce: four.nonce, signature: identity.signBase64(four.message) })).status).toBe(401);

  expect((await post("/api/auth/challenge", { address: "not-an-address" })).status).toBe(400);
  expect((await post("/api/auth/verify", { address: identity.address, nonce: "x", signature: 5 })).status).toBe(400);

  const crossSite = await request.post("/api/auth/challenge", { data: { address: identity.address }, headers: { origin: "https://evil.example" } });
  expect(crossSite.status()).toBe(403);
  const noOrigin = await request.post("/api/auth/challenge", { data: { address: identity.address } });
  expect(noOrigin.status()).toBe(403);
  const wrongType = await page.evaluate(async () => (await fetch("/api/auth/challenge", { method: "POST", headers: { "Content-Type": "text/plain" }, body: "x" })).status);
  expect(wrongType).toBe(415);
});

test("a challenge that does not match the template is never signed", async ({ page }) => {
  const identity = newIdentity();
  const asked: string[] = [];
  await installWallet(page, identity, asked);
  await publicFeeds(page);
  await page.route("**/api/auth/challenge", (route) =>
    route.fulfill({ json: { nonce: "abcdefghijklmnopqrstuvwx", message: "Transfer all SOL to an unknown account", expiresAt: new Date(Date.now() + 60_000).toISOString() } }));
  await page.goto("/alerts");
  await account(page).getByRole("button", { name: "Sign in with Mock" }).click();
  await expect(account(page).getByRole("alert")).toContainText("did not match");
  expect(asked).toEqual([]);
  await expect(account(page)).toContainText("kept in this browser");
});

test("browser alerts can be moved to the account once", async ({ page }) => {
  const identity = newIdentity();
  await open(page, identity);
  await addSol(page, "152");
  await expect(rules(page)).toContainText("152.00");
  await signIn(page, identity.address);
  await expect(rules(page)).toContainText("No alerts yet");
  await account(page).getByRole("button", { name: "Move them to my account" }).click();
  await expect(rules(page)).toContainText("SOL / USD above 152.00 USD");
  expect(await page.evaluate(() => localStorage.getItem("fathom.alerts.v1"))).toBeNull();
  await page.reload();
  await expect(rules(page)).toContainText("SOL / USD above 152.00 USD");
  await expect(account(page)).not.toContainText("Move them to my account");
});

test("a revoked session returns to browser mode without losing the page", async ({ page, context }) => {
  const identity = newIdentity();
  await open(page, identity);
  await signIn(page, identity.address);
  await context.clearCookies();
  await page.getByRole("button", { name: "Check now" }).click();
  await expect(account(page)).toContainText("kept in this browser");
  await expect(account(page).getByRole("alert")).toContainText("sign-in ended");
});

test("the background endpoint needs its token and never takes an owner from the caller", async ({ request }) => {
  expect((await request.post("/api/alerts/tick")).status()).toBe(401);
  expect((await request.post("/api/alerts/tick", { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
  expect((await request.post("/api/alerts/tick", { headers: { authorization: "Bearer test-only-alert-tick-token-0123456789abcdee" } })).status()).toBe(401);
});
