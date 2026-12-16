import { describe, expect, it } from "vitest";
import { addRule, emptyStore, type Reading, type Store } from "@fathom/portfolio/alerts";
import { runCheck, type AlertStorage } from "./alert-run";

const T0 = Date.parse("2026-12-16T10:00:00Z");
const reading = (value: number, atMs = T0): Reading => ({ metric: "sol-usd", value, observedAt: new Date(atMs).toISOString(), source: "coingecko" });

function memory(initial: Record<string, { store: Store; revision: number }> = {}, beforeSave?: () => void) {
  const rows = initial;
  const storage: AlertStorage = {
    async load(owner) {
      const row = rows[owner];
      return row ? structuredClone(row) : null;
    },
    async save(owner, revision, store) {
      beforeSave?.();
      const row = rows[owner];
      if ((row?.revision ?? -1) !== revision) return null;
      rows[owner] = { store, revision: revision + 1 };
      return revision + 1;
    },
  };
  return { rows, storage };
}

function withRule(): Store {
  const added = addRule(emptyStore(), { metric: "sol-usd", op: "above", threshold: 150, cooldownMs: 3_600_000 }, T0);
  if (!added.ok) throw new Error("setup");
  return added.store;
}

describe("runCheck", () => {
  it("creates nothing for an owner with no stored alerts", async () => {
    const { rows, storage } = memory();
    const result = await runCheck(storage, "alice", [reading(140)], T0);
    expect(result).toMatchObject({ ok: true, changed: false, revision: -1 });
    expect(rows).toEqual({});
  });

  it("sets a baseline, then fires one event on the crossing and persists both", async () => {
    const { rows, storage } = memory({ alice: { store: withRule(), revision: 0 } });
    const first = await runCheck(storage, "alice", [reading(140)], T0);
    expect(first).toMatchObject({ ok: true, changed: true, revision: 1, events: [] });
    const second = await runCheck(storage, "alice", [reading(151, T0 + 60_000)], T0 + 60_000);
    expect(second).toMatchObject({ ok: true, changed: true, revision: 2 });
    expect(second.ok && second.events).toHaveLength(1);
    expect(rows.alice.store.inbox).toHaveLength(1);
    const again = await runCheck(storage, "alice", [reading(151, T0 + 60_000)], T0 + 61_000);
    expect(again).toMatchObject({ ok: true, changed: false, revision: 2 });
  });

  it("keeps owners apart", async () => {
    const { rows, storage } = memory({ alice: { store: withRule(), revision: 0 }, bob: { store: withRule(), revision: 0 } });
    await runCheck(storage, "alice", [reading(140)], T0);
    expect(rows.bob.revision).toBe(0);
  });

  it("reports skipped rules and changes nothing when the reading is stale", async () => {
    const { storage } = memory({ alice: { store: withRule(), revision: 0 } });
    const result = await runCheck(storage, "alice", [reading(200, T0 - 3_600_000)], T0);
    expect(result).toMatchObject({ ok: true, changed: false, skipped: [{ reason: "stale" }] });
  });

  it("retries on a concurrent edit using the fresh rules, and gives up with a conflict if it keeps losing", async () => {
    let interfered = false;
    const rows: Record<string, { store: Store; revision: number }> = { alice: { store: withRule(), revision: 0 } };
    const { storage } = memory(rows, () => {
      if (!interfered) {
        interfered = true;
        rows.alice = { store: { ...rows.alice.store, consent: "on", rules: [] }, revision: 1 };
      }
    });
    const result = await runCheck(storage, "alice", [reading(140)], T0);
    expect(result).toMatchObject({ ok: true, revision: 1, changed: false });
    expect(rows.alice.store.rules).toEqual([]);

    const losing = memory({ alice: { store: withRule(), revision: 0 } });
    const original = losing.storage.save;
    losing.storage.save = async () => null;
    expect(await runCheck(losing.storage, "alice", [reading(140)], T0)).toEqual({ ok: false, reason: "conflict" });
    losing.storage.save = original;
  });
});
