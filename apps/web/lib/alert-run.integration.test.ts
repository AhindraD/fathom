import { afterAll, beforeAll, expect, it } from "vitest";
import { openAccounts } from "@fathom/portfolio/accounts";
import { addRule, emptyStore, type Reading } from "@fathom/portfolio/alerts";
import { runAll } from "./alert-run";

process.loadEnvFile("../../.env.local");
const target = new URL(process.env.DATABASE_URL!);
if (target.hostname !== "127.0.0.1" || target.pathname !== "/fathom") throw Error("Integration requires local Docker");
target.pathname = "/fathom_test";

const T0 = Date.parse("2026-12-16T10:00:00Z");
const reading = (value: number, atMs: number): Reading => ({ metric: "sol-usd", value, observedAt: new Date(atMs).toISOString(), source: "coingecko" });
let accounts: ReturnType<typeof openAccounts>;
const alice = "w-alice-" + crypto.randomUUID();
const bob = "w-bob-" + crypto.randomUUID();

beforeAll(async () => {
  accounts = openAccounts(target.href);
});
afterAll(async () => {
  await accounts.alerts.remove(alice);
  await accounts.alerts.remove(bob);
  await accounts.close();
});

it("a background pass fires one event per owner for a crossing, repeats do nothing, and owners stay separate", async () => {
  const rule = (threshold: number) => {
    const added = addRule(emptyStore(), { metric: "sol-usd", op: "above", threshold, cooldownMs: 3_600_000 }, T0);
    if (!added.ok) throw new Error("setup");
    return added.store;
  };
  await accounts.alerts.save(alice, -1, rule(150));
  await accounts.alerts.save(bob, -1, rule(500));

  const first = await runAll(accounts.alerts, [reading(140, T0)], T0);
  expect(first.owners).toBeGreaterThanOrEqual(2);
  const second = await runAll(accounts.alerts, [reading(151, T0 + 60_000)], T0 + 60_000);
  expect(second.events).toBeGreaterThanOrEqual(1);
  await runAll(accounts.alerts, [reading(152, T0 + 120_000)], T0 + 120_000);

  const a = await accounts.alerts.load(alice);
  const b = await accounts.alerts.load(bob);
  expect(a?.store.inbox).toHaveLength(1);
  expect(a?.store.state[a.store.rules[0].id].suppressed).toBe(0);
  expect(a?.store.inbox[0].text).toBe("SOL / USD is above 150.00. Last read 151.00.");
  expect(b?.store.inbox).toHaveLength(0);
  expect(a?.revision).toBeGreaterThan(0);
});

it("a stale reading in a background pass changes nothing", async () => {
  const before = (await accounts.alerts.load(bob))?.revision;
  const tally = await runAll(accounts.alerts, [reading(900, T0 - 3_600_000)], T0 + 180_000);
  expect(tally.events).toBe(0);
  expect((await accounts.alerts.load(bob))?.revision).toBe(before);
});

it("turning alerts off removes an owner from the background pass", async () => {
  const row = await accounts.alerts.load(alice);
  if (!row) throw new Error("setup");
  await accounts.alerts.save(alice, row.revision, { ...row.store, consent: "off" });
  const seen: string[] = [];
  let after: string | null = null;
  for (;;) {
    const page: string[] = await accounts.alerts.activeOwners(after, 50);
    seen.push(...page);
    if (page.length < 50) break;
    after = page[page.length - 1];
  }
  expect(seen).not.toContain(alice);
  expect(seen).toContain(bob);
});

it("notifies an owner once per crossing, never on repeats, and a failing notifier does not undo the alert", async () => {
  const carol = "w-carol-" + crypto.randomUUID();
  try {
    const above = addRule(emptyStore(), { metric: "sol-usd", op: "above", threshold: 150, cooldownMs: 3_600_000 }, T0);
    if (!above.ok) throw new Error("setup");
    await accounts.alerts.save(carol, -1, above.store);
    const calls: { owner: string; texts: string[] }[] = [];
    const notify = async (owner: string, events: { text: string }[]) => {
      if (owner === carol) calls.push({ owner, texts: events.map((e) => e.text) });
      return { sent: 1 };
    };
    await runAll(accounts.alerts, [reading(140, T0 + 400_000)], T0 + 400_000, { notify });
    expect(calls).toEqual([]);
    await runAll(accounts.alerts, [reading(151, T0 + 460_000)], T0 + 460_000, { notify });
    expect(calls).toEqual([{ owner: carol, texts: ["SOL / USD is above 150.00. Last read 151.00."] }]);
    await runAll(accounts.alerts, [reading(152, T0 + 520_000)], T0 + 520_000, { notify });
    expect(calls).toHaveLength(1);

    const row = await accounts.alerts.load(carol);
    const below = addRule(row!.store, { metric: "sol-usd", op: "below", threshold: 100, cooldownMs: 3_600_000 }, T0);
    if (!below.ok) throw new Error("setup");
    await accounts.alerts.save(carol, row!.revision, below.store);
    const failing = async (owner: string): Promise<{ sent: number }> => {
      if (owner === carol) throw new Error("push service down");
      return { sent: 0 };
    };
    await runAll(accounts.alerts, [reading(120, T0 + 580_000)], T0 + 580_000, { notify: failing });
    const after = await runAll(accounts.alerts, [reading(90, T0 + 640_000)], T0 + 640_000, { notify: failing });
    expect(after.events).toBeGreaterThanOrEqual(1);
    expect((await accounts.alerts.load(carol))?.store.inbox).toHaveLength(2);
  } finally {
    await accounts.alerts.remove(carol);
  }
});
