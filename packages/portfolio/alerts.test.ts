import { describe, expect, it } from "vitest";
import {
  MAX_INBOX, MAX_RULES, METRICS, addRule, emptyStore, evaluate, markAllRead, parseStore, removeRule, setConsent,
  type Reading, type Store,
} from "./alerts";

const T0 = Date.parse("2026-12-16T10:00:00Z");
const sol = (value: number, atMs = T0): Reading => ({ metric: "sol-usd", value, observedAt: new Date(atMs).toISOString(), source: "coingecko" });
const rule = (over: Partial<Parameters<typeof addRule>[1]> = {}) => ({ metric: "sol-usd" as const, op: "above" as const, threshold: 150, cooldownMs: 3_600_000, ...over });

function started(): { store: Store; id: string } {
  const added = addRule(emptyStore(), rule(), T0);
  if (!added.ok) throw new Error("setup");
  return { store: added.store, id: added.rule.id };
}

describe("rules", () => {
  it("adds, rejects invalid and duplicate rules, and removes", () => {
    const first = addRule(emptyStore(), rule(), T0);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.store.rules).toHaveLength(1);
    expect(addRule(first.store, rule(), T0)).toEqual({ ok: false, reason: "duplicate" });
    expect(addRule(first.store, rule({ threshold: Number.NaN }), T0)).toEqual({ ok: false, reason: "invalid" });
    expect(addRule(first.store, rule({ threshold: Infinity }), T0)).toEqual({ ok: false, reason: "invalid" });
    expect(addRule(first.store, rule({ threshold: -1 }), T0)).toEqual({ ok: false, reason: "invalid" });
    expect(addRule(first.store, rule({ cooldownMs: 1000 }), T0)).toEqual({ ok: false, reason: "invalid" });
    expect(addRule(first.store, rule({ metric: "nope" as never }), T0)).toEqual({ ok: false, reason: "invalid" });
    expect(removeRule(first.store, first.rule.id).rules).toHaveLength(0);
  });

  it("allows a negative threshold only for funding", () => {
    expect(addRule(emptyStore(), rule({ metric: "nvda-perp-funding-8h", op: "below", threshold: -0.01 }), T0).ok).toBe(true);
    expect(addRule(emptyStore(), rule({ metric: "nvda-perp-mark", threshold: -0.01 }), T0)).toEqual({ ok: false, reason: "invalid" });
  });

  it("caps the number of rules", () => {
    let store = emptyStore();
    for (let i = 0; i < MAX_RULES; i++) {
      const next = addRule(store, rule({ threshold: 100 + i }), T0);
      if (!next.ok) throw new Error("setup");
      store = next.store;
    }
    expect(addRule(store, rule({ threshold: 5000 }), T0)).toEqual({ ok: false, reason: "full" });
  });
});

describe("crossing", () => {
  it("sets a baseline on the first observation without firing, even when already met", () => {
    const { store } = started();
    const result = evaluate(store, [sol(160)], T0);
    expect(result.events).toHaveLength(0);
    expect(result.store.inbox).toHaveLength(0);
    expect(result.store.state[store.rules[0].id].side).toBe("met");
  });

  it("fires once when the value crosses and stays quiet while it remains across", () => {
    const { store } = started();
    let r = evaluate(store, [sol(140)], T0);
    r = evaluate(r.store, [sol(151, T0 + 60_000)], T0 + 60_000);
    expect(r.events).toHaveLength(1);
    expect(r.events[0]).toMatchObject({ metric: "sol-usd", op: "above", threshold: 150, value: 151, source: "coingecko", read: false });
    r = evaluate(r.store, [sol(155, T0 + 120_000)], T0 + 120_000);
    expect(r.events).toHaveLength(0);
    expect(r.store.inbox).toHaveLength(1);
  });

  it("does not fire at exactly the threshold for above or below", () => {
    const { store } = started();
    let r = evaluate(store, [sol(140)], T0);
    r = evaluate(r.store, [sol(150, T0 + 60_000)], T0 + 60_000);
    expect(r.events).toHaveLength(0);
    const down = addRule(emptyStore(), rule({ op: "below", threshold: 100 }), T0);
    if (!down.ok) throw new Error("setup");
    let d = evaluate(down.store, [sol(120)], T0);
    d = evaluate(d.store, [sol(100, T0 + 60_000)], T0 + 60_000);
    expect(d.events).toHaveLength(0);
    d = evaluate(d.store, [sol(99.99, T0 + 120_000)], T0 + 120_000);
    expect(d.events).toHaveLength(1);
  });

  it("suppresses a second crossing inside the cooldown and counts it, then fires again after the cooldown", () => {
    const { store, id } = started();
    let r = evaluate(store, [sol(140)], T0);
    r = evaluate(r.store, [sol(151, T0 + 60_000)], T0 + 60_000);
    r = evaluate(r.store, [sol(149, T0 + 120_000)], T0 + 120_000);
    r = evaluate(r.store, [sol(152, T0 + 180_000)], T0 + 180_000);
    expect(r.events).toHaveLength(0);
    expect(r.store.inbox).toHaveLength(1);
    expect(r.store.state[id].suppressed).toBe(1);
    r = evaluate(r.store, [sol(148, T0 + 3_700_000)], T0 + 3_700_000);
    r = evaluate(r.store, [sol(153, T0 + 3_760_000)], T0 + 3_760_000);
    expect(r.events).toHaveLength(1);
    expect(r.store.inbox).toHaveLength(2);
    expect(r.store.state[id].suppressed).toBe(1);
  });

  it("evaluating the same reading twice never duplicates an event", () => {
    const { store } = started();
    let r = evaluate(store, [sol(140)], T0);
    const crossing = sol(151, T0 + 60_000);
    r = evaluate(r.store, [crossing], T0 + 60_000);
    const again = evaluate(r.store, [crossing], T0 + 61_000);
    expect(again.store.inbox).toHaveLength(1);
    expect(again.events).toHaveLength(0);
  });

  it("handles a disabled rule and several rules on one metric independently", () => {
    const a = addRule(emptyStore(), rule({ threshold: 150 }), T0);
    if (!a.ok) throw new Error("setup");
    const b = addRule(a.store, rule({ threshold: 160 }), T0);
    if (!b.ok) throw new Error("setup");
    let r = evaluate(b.store, [sol(140)], T0);
    r = evaluate(r.store, [sol(165, T0 + 60_000)], T0 + 60_000);
    expect(r.events.map((e) => e.threshold).sort()).toEqual([150, 160]);
  });
});

describe("withholding", () => {
  it("skips a stale reading and keeps the previous baseline", () => {
    const { store, id } = started();
    let r = evaluate(store, [sol(140)], T0);
    const old = evaluate(r.store, [sol(160, T0 - 3_600_000)], T0 + 60_000);
    expect(old.events).toHaveLength(0);
    expect(old.skipped).toEqual([{ ruleId: id, reason: "stale" }]);
    expect(old.store.state[id].side).toBe("unmet");
    r = evaluate(old.store, [sol(160, T0 + 120_000)], T0 + 120_000);
    expect(r.events).toHaveLength(1);
  });

  it("skips a future-dated, non-finite or missing reading", () => {
    const { store, id } = started();
    expect(evaluate(store, [sol(160, T0 + 3_600_000)], T0).skipped).toEqual([{ ruleId: id, reason: "invalid" }]);
    expect(evaluate(store, [{ ...sol(1), value: Number.NaN }], T0).skipped).toEqual([{ ruleId: id, reason: "invalid" }]);
    expect(evaluate(store, [], T0).skipped).toEqual([{ ruleId: id, reason: "missing" }]);
    expect(evaluate(store, [{ ...sol(1), observedAt: "later" }], T0).skipped).toEqual([{ ruleId: id, reason: "invalid" }]);
  });

  it("never evaluates a rule against a reading for another metric", () => {
    const { store, id } = started();
    const wrong: Reading = { metric: "nvda-perp-mark", value: 500, observedAt: new Date(T0).toISOString(), source: "phoenix" };
    expect(evaluate(store, [wrong], T0).skipped).toEqual([{ ruleId: id, reason: "missing" }]);
  });

  it("uses a tighter freshness window for the perpetual feed than for SOL", () => {
    expect(METRICS["nvda-perp-mark"].maxAgeMs).toBeLessThan(METRICS["sol-usd"].maxAgeMs);
    const added = addRule(emptyStore(), rule({ metric: "nvda-perp-mark", threshold: 200 }), T0);
    if (!added.ok) throw new Error("setup");
    const perp = (atMs: number): Reading => ({ metric: "nvda-perp-mark", value: 210, observedAt: new Date(atMs).toISOString(), source: "phoenix" });
    expect(evaluate(added.store, [perp(T0 - 5 * 60_000)], T0).skipped).toHaveLength(1);
    expect(evaluate(added.store, [perp(T0 - 10_000)], T0).skipped).toHaveLength(0);
  });
});

describe("consent and privacy", () => {
  it("does nothing while alerts are off, and re-enabling starts from a fresh baseline", () => {
    const { store, id } = started();
    let r = evaluate(store, [sol(140)], T0);
    const off = setConsent(r.store, "off");
    const quiet = evaluate(off, [sol(160, T0 + 60_000)], T0 + 60_000);
    expect(quiet.events).toHaveLength(0);
    expect(quiet.skipped).toEqual([]);
    expect(quiet.store.inbox).toHaveLength(0);
    const on = setConsent(quiet.store, "on");
    expect(on.state[id].side).toBeNull();
    r = evaluate(on, [sol(165, T0 + 120_000)], T0 + 120_000);
    expect(r.events).toHaveLength(0);
    expect(r.store.state[id].side).toBe("met");
  });

  it("event text names the metric, direction and threshold and carries no account figures", () => {
    const { store } = started();
    let r = evaluate(store, [sol(140)], T0);
    r = evaluate(r.store, [sol(151.236, T0 + 60_000)], T0 + 60_000);
    const text = r.events[0].text;
    expect(text).toBe("SOL / USD is above 150.00. Last read 151.24.");
    expect(Object.keys(r.events[0]).sort()).toEqual(
      ["firedAt", "id", "metric", "observedAt", "op", "read", "ruleId", "source", "text", "threshold", "value"],
    );
  });

  it("caps the inbox by dropping the oldest events", () => {
    const { store } = started();
    const r = evaluate(store, [sol(140)], T0);
    let now = T0;
    let s = r.store;
    const cooldownless = { ...s, rules: s.rules.map((x) => ({ ...x, cooldownMs: 60_000 })) };
    s = cooldownless;
    for (let i = 0; i < MAX_INBOX + 5; i++) {
      now += 120_000;
      s = evaluate(s, [sol(160, now)], now).store;
      now += 120_000;
      s = evaluate(s, [sol(140, now)], now).store;
    }
    expect(s.inbox).toHaveLength(MAX_INBOX);
    expect(s.inbox[0].firedAt > s.inbox[MAX_INBOX - 1].firedAt).toBe(true);
  });

  it("marks events read", () => {
    const { store } = started();
    let r = evaluate(store, [sol(140)], T0);
    r = evaluate(r.store, [sol(151, T0 + 60_000)], T0 + 60_000);
    expect(markAllRead(r.store).inbox.every((e) => e.read)).toBe(true);
  });
});

describe("persisted data", () => {
  it("round trips, and rejects tampered or unknown versions instead of guessing", () => {
    const { store } = started();
    const ran = evaluate(evaluate(store, [sol(140)], T0).store, [sol(151, T0 + 60_000)], T0 + 60_000).store;
    expect(parseStore(JSON.parse(JSON.stringify(ran)))).toEqual(ran);
    expect(parseStore(null)).toBeNull();
    expect(parseStore({ ...ran, version: 2 })).toBeNull();
    expect(parseStore({ ...ran, consent: "maybe" })).toBeNull();
    expect(parseStore({ ...ran, rules: [{ ...ran.rules[0], threshold: "150" }] })).toBeNull();
    expect(parseStore({ ...ran, rules: [{ ...ran.rules[0], metric: "wallet-balance" }] })).toBeNull();
  });
});
