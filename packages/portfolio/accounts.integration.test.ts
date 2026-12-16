import { afterAll, beforeAll, expect, it } from "vitest";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { connect } from "./db";
import { hashToken, openAccounts } from "./accounts";
import { addRule, emptyStore } from "./alerts";

process.loadEnvFile("../../.env.local");
const target = new URL(process.env.DATABASE_URL!);
if (target.hostname !== "127.0.0.1" || target.pathname !== "/fathom") throw Error("Integration requires local Docker");
target.pathname = "/fathom_test";
const url = target.href;

let now = Date.parse("2026-12-16T10:00:00Z");
let accounts: ReturnType<typeof openAccounts>;
const alice = "alice-" + crypto.randomUUID();
const bob = "bob-" + crypto.randomUUID();
const nonce = () => crypto.randomUUID().replaceAll("-", "");

beforeAll(async () => {
  const { db, close } = connect(url);
  try {
    await migrate(db, { migrationsFolder: "./drizzle" });
  } finally {
    await close();
  }
  accounts = openAccounts(url, () => now);
});
afterAll(async () => {
  await accounts.close();
});

it("a challenge works once, only for its address, and not after it expires", async () => {
  const a = nonce();
  await accounts.issueChallenge({ nonce: a, address: alice, message: "text-a", expiresAt: now + 300_000 });
  expect(await accounts.consumeChallenge(a, bob)).toBeNull();
  expect(await accounts.consumeChallenge(a, alice)).toBe("text-a");
  expect(await accounts.consumeChallenge(a, alice)).toBeNull();

  const b = nonce();
  await accounts.issueChallenge({ nonce: b, address: alice, message: "text-b", expiresAt: now + 300_000 });
  now += 300_001;
  expect(await accounts.consumeChallenge(b, alice)).toBeNull();
  now -= 300_001;
});

it("keeps only the newest pending challenges per address", async () => {
  const ids = [nonce(), nonce(), nonce(), nonce()];
  for (const [i, id] of ids.entries()) {
    await accounts.issueChallenge({ nonce: id, address: bob, message: "m" + i, expiresAt: now + 300_000 + i });
  }
  expect(await accounts.consumeChallenge(ids[0], bob)).toBeNull();
  expect(await accounts.consumeChallenge(ids[3], bob)).toBe("m3");
});

it("sessions resolve to their address until expiry or logout, and only the hash is stored", async () => {
  const token = "token-" + nonce();
  await accounts.createSession(alice, hashToken(token), 3_600_000);
  expect(await accounts.resolveSession(hashToken(token))).toBe(alice);
  expect(await accounts.resolveSession(token)).toBeNull();
  now += 3_600_001;
  expect(await accounts.resolveSession(hashToken(token))).toBeNull();
  now -= 3_600_001;
  await accounts.revokeSession(hashToken(token));
  expect(await accounts.resolveSession(hashToken(token))).toBeNull();
});

it("alert stores are private per owner and writes are compare and set", async () => {
  const added = addRule(emptyStore(), { metric: "sol-usd", op: "above", threshold: 150, cooldownMs: 3_600_000 }, now);
  if (!added.ok) throw new Error("setup");
  expect(await accounts.alerts.load(alice)).toBeNull();
  expect(await accounts.alerts.save(alice, -1, added.store)).toBe(0);
  expect(await accounts.alerts.save(alice, -1, added.store)).toBeNull();
  expect(await accounts.alerts.save(alice, 0, { ...added.store, consent: "off" })).toBe(1);
  expect(await accounts.alerts.save(alice, 0, added.store)).toBeNull();
  expect((await accounts.alerts.load(alice))?.store.consent).toBe("off");
  expect(await accounts.alerts.load(bob)).toBeNull();
});

it("lists only owners with rules and alerts on, in stable pages", async () => {
  const withRule = addRule(emptyStore(), { metric: "sol-usd", op: "below", threshold: 100, cooldownMs: 3_600_000 }, now);
  if (!withRule.ok) throw new Error("setup");
  const on = "on-" + crypto.randomUUID();
  const off = "off-" + crypto.randomUUID();
  const empty = "empty-" + crypto.randomUUID();
  await accounts.alerts.save(on, -1, withRule.store);
  await accounts.alerts.save(off, -1, { ...withRule.store, consent: "off" });
  await accounts.alerts.save(empty, -1, emptyStore());
  const seen: string[] = [];
  let after: string | null = null;
  for (;;) {
    const page: string[] = await accounts.alerts.activeOwners(after, 2);
    seen.push(...page);
    if (page.length < 2) break;
    after = page[page.length - 1];
  }
  expect(seen).toContain(on);
  expect(seen).not.toContain(off);
  expect(seen).not.toContain(empty);
  expect([...seen].sort()).toEqual(seen);
  await accounts.alerts.remove(on);
  expect(await accounts.alerts.load(on)).toBeNull();
});

it("push subscriptions are per owner, capped, movable between wallets and removable only by their owner", async () => {
  const owner = "push-" + crypto.randomUUID();
  const other = "push-" + crypto.randomUUID();
  const sub = (n: number, detail = false) => ({ endpoint: `https://push.example/${owner}/${n}`, p256dh: "k" + n, auth: "a" + n, detail });

  for (let n = 0; n < 7; n++) {
    now += 1000;
    await accounts.push.save(owner, sub(n));
  }
  const kept = await accounts.push.list(owner);
  expect(kept.map((s) => s.p256dh)).toEqual(["k2", "k3", "k4", "k5", "k6"]);
  expect(await accounts.push.list(other)).toEqual([]);

  await accounts.push.save(owner, sub(6, true));
  expect(await accounts.push.get(owner, sub(6).endpoint)).toMatchObject({ detail: true });
  expect(await accounts.push.get(other, sub(6).endpoint)).toBeNull();

  expect(await accounts.push.remove(other, sub(6).endpoint)).toBe(false);
  expect(await accounts.push.get(owner, sub(6).endpoint)).not.toBeNull();

  await accounts.push.save(other, sub(6));
  expect(await accounts.push.get(owner, sub(6).endpoint)).toBeNull();
  expect((await accounts.push.get(other, sub(6).endpoint))?.detail).toBe(false);

  expect(await accounts.push.remove(owner, sub(2).endpoint)).toBe(true);
  expect(await accounts.push.remove(owner, sub(2).endpoint)).toBe(false);
  await accounts.push.removeGone(sub(3).endpoint);
  expect((await accounts.push.list(owner)).map((s) => s.p256dh)).toEqual(["k4", "k5"]);
  for (const s of await accounts.push.list(owner)) await accounts.push.remove(owner, s.endpoint);
  await accounts.push.remove(other, sub(6).endpoint);
});
