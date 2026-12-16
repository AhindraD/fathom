import { z } from "zod";

export const MAX_RULES = 20;
export const MAX_INBOX = 100;
export const MIN_COOLDOWN_MS = 5 * 60_000;
export const MAX_COOLDOWN_MS = 7 * 86_400_000;
const FUTURE_SKEW_MS = 60_000;

/** Only public market readings can be alerted on. Account balances and positions are deliberately not metrics. */
export const METRICS = {
  "sol-usd": { label: "SOL / USD", unit: "USD", decimals: 2, source: "coingecko", maxAgeMs: 10 * 60_000, allowNegative: false },
  "nvda-perp-mark": { label: "NVDA-PERP mark", unit: "USD", decimals: 2, source: "phoenix", maxAgeMs: 2 * 60_000, allowNegative: false },
  "nvda-perp-funding-8h": { label: "NVDA-PERP funding, 8 h", unit: "%", decimals: 4, source: "phoenix", maxAgeMs: 2 * 60_000, allowNegative: true },
} as const;
export type Metric = keyof typeof METRICS;
const metric = z.enum(["sol-usd", "nvda-perp-mark", "nvda-perp-funding-8h"]);
const iso = z.string().max(40).refine((s) => Number.isFinite(Date.parse(s)), "Not a date");

const Rule = z.strictObject({
  id: z.string().min(1).max(100),
  metric,
  op: z.enum(["above", "below"]),
  threshold: z.number(),
  cooldownMs: z.number().int().positive(),
  createdAt: iso,
});
const RuleState = z.strictObject({
  side: z.enum(["met", "unmet"]).nullable(),
  lastFiredAt: iso.nullable(),
  suppressed: z.number().int().nonnegative(),
});
const AlertEvent = z.strictObject({
  id: z.string().min(1).max(200),
  ruleId: z.string().min(1).max(100),
  metric,
  op: z.enum(["above", "below"]),
  threshold: z.number(),
  value: z.number(),
  observedAt: iso,
  firedAt: iso,
  source: z.string().min(1).max(40),
  text: z.string().min(1).max(200),
  read: z.boolean(),
});
const StoreSchema = z.strictObject({
  version: z.literal(1),
  consent: z.enum(["on", "off"]),
  rules: z.array(Rule).max(MAX_RULES),
  state: z.record(z.string(), RuleState),
  inbox: z.array(AlertEvent).max(MAX_INBOX),
});

export type Rule = z.infer<typeof Rule>;
export type RuleState = z.infer<typeof RuleState>;
export type AlertEvent = z.infer<typeof AlertEvent>;
export type Store = z.infer<typeof StoreSchema>;
export type Reading = { metric: Metric; value: number; observedAt: string; source: string };
export type Skip = { ruleId: string; reason: "stale" | "invalid" | "missing" };
export type RuleInput = { metric: Metric; op: "above" | "below"; threshold: number; cooldownMs: number };

export function emptyStore(): Store {
  return { version: 1, consent: "on", rules: [], state: {}, inbox: [] };
}

/** Returns null for anything that is not a version 1 store, so callers can say so instead of guessing. */
export function parseStore(raw: unknown): Store | null {
  const parsed = StoreSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function format(m: Metric, value: number): string {
  return value.toFixed(METRICS[m].decimals);
}

export function addRule(store: Store, input: RuleInput, nowMs: number): { ok: true; store: Store; rule: Rule } | { ok: false; reason: "invalid" | "duplicate" | "full" } {
  const spec = METRICS[input.metric as Metric] as (typeof METRICS)[Metric] | undefined;
  if (
    !spec ||
    (input.op !== "above" && input.op !== "below") ||
    !Number.isFinite(input.threshold) ||
    (input.threshold < 0 && !spec.allowNegative) ||
    !Number.isInteger(input.cooldownMs) ||
    input.cooldownMs < MIN_COOLDOWN_MS ||
    input.cooldownMs > MAX_COOLDOWN_MS
  ) {
    return { ok: false, reason: "invalid" };
  }
  const id = `${input.metric}:${input.op}:${input.threshold}`;
  if (store.rules.some((r) => r.id === id)) return { ok: false, reason: "duplicate" };
  if (store.rules.length >= MAX_RULES) return { ok: false, reason: "full" };
  const rule: Rule = { id, metric: input.metric, op: input.op, threshold: input.threshold, cooldownMs: input.cooldownMs, createdAt: new Date(nowMs).toISOString() };
  return {
    ok: true,
    rule,
    store: { ...store, rules: [...store.rules, rule], state: { ...store.state, [id]: { side: null, lastFiredAt: null, suppressed: 0 } } },
  };
}

export function removeRule(store: Store, id: string): Store {
  const state = Object.fromEntries(Object.entries(store.state).filter(([key]) => key !== id));
  return { ...store, rules: store.rules.filter((r) => r.id !== id), state };
}

/** Turning alerts off or on forgets which side each rule was on, so a stale crossing never fires when consent returns. */
export function setConsent(store: Store, consent: "on" | "off"): Store {
  const state = Object.fromEntries(Object.entries(store.state).map(([id, s]) => [id, { ...s, side: null }]));
  return { ...store, consent, state };
}

export function markAllRead(store: Store): Store {
  return { ...store, inbox: store.inbox.map((e) => ({ ...e, read: true })) };
}

export function clearInbox(store: Store): Store {
  return { ...store, inbox: [] };
}

function met(rule: Rule, value: number): boolean {
  return rule.op === "above" ? value > rule.threshold : value < rule.threshold;
}

/**
 * Evaluates every rule against the latest public readings. A rule fires when its condition turns from not met to met.
 * The first usable reading only sets the baseline. A stale, future-dated, non-finite or missing reading changes nothing.
 */
export function evaluate(store: Store, readings: Reading[], nowMs: number): { store: Store; events: AlertEvent[]; skipped: Skip[] } {
  if (store.consent !== "on") return { store, events: [], skipped: [] };
  const events: AlertEvent[] = [];
  const skipped: Skip[] = [];
  const state: Store["state"] = { ...store.state };
  let inbox = store.inbox;

  for (const rule of store.rules) {
    const reading = readings.find((r) => r.metric === rule.metric);
    if (!reading) {
      skipped.push({ ruleId: rule.id, reason: "missing" });
      continue;
    }
    const observed = Date.parse(reading.observedAt);
    if (!Number.isFinite(reading.value) || !Number.isFinite(observed) || observed > nowMs + FUTURE_SKEW_MS) {
      skipped.push({ ruleId: rule.id, reason: "invalid" });
      continue;
    }
    if (nowMs - observed > METRICS[rule.metric].maxAgeMs) {
      skipped.push({ ruleId: rule.id, reason: "stale" });
      continue;
    }

    const previous = state[rule.id] ?? { side: null, lastFiredAt: null, suppressed: 0 };
    const side = met(rule, reading.value) ? "met" : "unmet";
    let next: RuleState = { ...previous, side };

    if (previous.side === "unmet" && side === "met") {
      const inCooldown = previous.lastFiredAt !== null && nowMs - Date.parse(previous.lastFiredAt) < rule.cooldownMs;
      const id = `${rule.id}@${reading.observedAt}`;
      if (inCooldown) {
        next = { ...next, suppressed: previous.suppressed + 1 };
      } else if (!inbox.some((e) => e.id === id)) {
        const event: AlertEvent = {
          id,
          ruleId: rule.id,
          metric: rule.metric,
          op: rule.op,
          threshold: rule.threshold,
          value: reading.value,
          observedAt: reading.observedAt,
          firedAt: new Date(nowMs).toISOString(),
          source: reading.source,
          text: `${METRICS[rule.metric].label} is ${rule.op} ${format(rule.metric, rule.threshold)}. Last read ${format(rule.metric, reading.value)}.`,
          read: false,
        };
        events.push(event);
        inbox = [event, ...inbox].slice(0, MAX_INBOX);
        next = { ...next, lastFiredAt: event.firedAt };
      }
    }
    state[rule.id] = next;
  }
  return { store: { ...store, state, inbox }, events, skipped };
}
