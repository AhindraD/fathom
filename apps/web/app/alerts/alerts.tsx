"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  METRICS, addRule, clearInbox, emptyStore, evaluate, format, markAllRead, parseStore, removeRule, setConsent,
  type Metric, type Reading, type Skip, type Store,
} from "@fathom/portfolio/alerts";
import { readingsFrom } from "@/lib/alert-readings";

const KEY = "fathom.alerts.v1";
const POLL_MS = 60_000;
const COOLDOWNS = [
  { label: "15 minutes", ms: 15 * 60_000 },
  { label: "1 hour", ms: 3_600_000 },
  { label: "6 hours", ms: 6 * 3_600_000 },
  { label: "24 hours", ms: 86_400_000 },
];
const METRIC_IDS = Object.keys(METRICS) as Metric[];
const addErrors = {
  invalid: "That threshold or cooldown is not valid for this reading.",
  duplicate: "You already have this alert.",
  full: "You have reached the limit of alerts. Remove one first.",
};
const skipText: Record<Skip["reason"], string> = {
  stale: "its latest reading is too old",
  missing: "no fresh reading is available",
  invalid: "its reading could not be trusted",
};

type Load = { status: "loading" } | { status: "corrupt" } | { status: "ready" };
const utc = (iso: string) => new Date(iso).toUTCString().replace(" GMT", " UTC");

async function fetchJson(url: string): Promise<unknown> {
  try {
    const response = await fetch(url, { cache: "no-store" });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

export function Alerts() {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [store, setStore] = useState<Store>(emptyStore);
  const storeRef = useRef<Store>(store);
  const [readings, setReadings] = useState<Reading[]>([]);
  const [skipped, setSkipped] = useState<Skip[]>([]);
  const [checkedAt, setCheckedAt] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [metric, setMetric] = useState<Metric>("sol-usd");
  const [op, setOp] = useState<"above" | "below">("above");
  const [threshold, setThreshold] = useState("");
  const [cooldownMs, setCooldownMs] = useState(3_600_000);
  const ready = load.status === "ready";

  const commit = useCallback((next: Store) => {
    storeRef.current = next;
    setStore(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  }, []);

  useEffect(() => {
    const raw = localStorage.getItem(KEY);
    if (raw === null) {
      setLoad({ status: "ready" });
      return;
    }
    let parsed: Store | null = null;
    try {
      parsed = parseStore(JSON.parse(raw));
    } catch {
      parsed = null;
    }
    if (parsed) {
      storeRef.current = parsed;
      setStore(parsed);
      setLoad({ status: "ready" });
    } else {
      setLoad({ status: "corrupt" });
    }
  }, []);

  const check = useCallback(async () => {
    setChecking(true);
    const [sol, perp] = await Promise.all([fetchJson("/api/sol"), fetchJson("/api/research/perp")]);
    const now = Date.now();
    const fresh = readingsFrom(sol, perp);
    const result = evaluate(storeRef.current, fresh, now);
    if (JSON.stringify(result.store) !== JSON.stringify(storeRef.current)) commit(result.store);
    setReadings(fresh);
    setSkipped(result.skipped);
    setCheckedAt(now);
    setChecking(false);
  }, [commit]);

  useEffect(() => {
    if (!ready) return;
    void check();
    const timer = setInterval(() => void check(), POLL_MS);
    return () => clearInterval(timer);
  }, [ready, check]);

  function add(event: FormEvent) {
    event.preventDefault();
    const result = addRule(storeRef.current, { metric, op, threshold: threshold.trim() === "" ? Number.NaN : Number(threshold), cooldownMs }, Date.now());
    if (!result.ok) {
      setFormError(addErrors[result.reason]);
      return;
    }
    setFormError(null);
    setThreshold("");
    commit(result.store);
    void check();
  }

  function wipe() {
    localStorage.removeItem(KEY);
    storeRef.current = emptyStore();
    setStore(storeRef.current);
    setReadings([]);
    setSkipped([]);
    setLoad({ status: "ready" });
  }

  const field = "mt-1 w-full rounded-lg border border-line bg-field p-2 font-mono text-sm text-ink";
  const button = "cursor-pointer rounded-xl border border-line px-3 py-1.5 text-sm text-ink disabled:opacity-50";
  const unread = store.inbox.filter((e) => !e.read).length;

  if (load.status === "loading") return <p className="mt-6 text-sm text-ink-2">Loading your alerts…</p>;
  if (load.status === "corrupt") {
    return (
      <section aria-label="Alert storage problem" className="mt-6 rounded-xl border border-line bg-sunken p-4">
        <p role="alert" className="text-sm">
          The alerts saved in this browser could not be read, so none are shown or checked. They are untouched until you decide.
        </p>
        <button onClick={wipe} className={`${button} mt-3`}>
          Delete the unreadable alert data
        </button>
      </section>
    );
  }

  return (
    <div className="mt-6 space-y-6">
      <section aria-label="Latest readings" className="rounded-xl border border-line bg-sunken p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Latest readings</h2>
          <button onClick={() => void check()} disabled={checking} className={button}>
            {checking ? "Checking…" : "Check now"}
          </button>
        </div>
        <ul className="mt-3 grid gap-3 sm:grid-cols-3">
          {METRIC_IDS.map((id) => {
            const reading = readings.find((r) => r.metric === id);
            return (
              <li key={id} className="text-sm">
                <p className="text-xs text-ink-2">{METRICS[id].label}</p>
                <p className="mt-0.5 font-mono">{reading ? `${format(id, reading.value)} ${METRICS[id].unit}` : checkedAt === null ? "…" : "No fresh reading"}</p>
                <p className="text-xs text-muted">{reading ? `${reading.source}, observed ${utc(reading.observedAt)}` : METRICS[id].source}</p>
              </li>
            );
          })}
        </ul>
        <p role="status" className="mt-3 text-xs text-muted">
          {checkedAt === null ? "Checking the public feeds…" : `Checked ${utc(new Date(checkedAt).toISOString())}. Checks every minute while this page is open.`}
        </p>
      </section>

      <section aria-label="Alert rules" className="rounded-xl border border-line bg-sunken p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Your alerts</h2>
          <button onClick={() => commit(setConsent(storeRef.current, store.consent === "on" ? "off" : "on"))} className={button}>
            {store.consent === "on" ? "Alerts are on · Turn off" : "Alerts are off · Turn on"}
          </button>
        </div>
        {store.consent === "off" && (
          <p role="status" className="mt-2 text-sm">
            Alerts are off. Nothing is checked or added to the inbox until you turn them on, and a rule starts from a fresh reading when you do.
          </p>
        )}
        <form onSubmit={add} className="mt-3 grid gap-3 sm:grid-cols-5 sm:items-end">
          <label className="text-xs text-ink-2">
            Reading
            <select className={field} value={metric} onChange={(e) => setMetric(e.target.value as Metric)}>
              {METRIC_IDS.map((id) => (
                <option key={id} value={id}>
                  {METRICS[id].label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-ink-2">
            When it goes
            <select className={field} value={op} onChange={(e) => setOp(e.target.value as "above" | "below")}>
              <option value="above">Above</option>
              <option value="below">Below</option>
            </select>
          </label>
          <label className="text-xs text-ink-2">
            Threshold · {METRICS[metric].unit}
            <input className={field} inputMode="decimal" value={threshold} onChange={(e) => setThreshold(e.target.value)} />
          </label>
          <label className="text-xs text-ink-2">
            Quiet for
            <select className={field} value={cooldownMs} onChange={(e) => setCooldownMs(Number(e.target.value))}>
              {COOLDOWNS.map((c) => (
                <option key={c.ms} value={c.ms}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <button className="cursor-pointer rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-canvas">Add alert</button>
        </form>
        {formError && (
          <p role="alert" className="mt-3 text-sm">
            {formError}
          </p>
        )}
        {store.rules.length === 0 ? (
          <p className="mt-4 text-sm text-ink-2">No alerts yet. Add one above.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line text-sm">
            {store.rules.map((rule) => {
              const state = store.state[rule.id];
              const cooldown = COOLDOWNS.find((c) => c.ms === rule.cooldownMs)?.label ?? `${Math.round(rule.cooldownMs / 60_000)} minutes`;
              return (
                <li key={rule.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <p>
                      {METRICS[rule.metric].label} {rule.op} <span className="font-mono">{format(rule.metric, rule.threshold)}</span> {METRICS[rule.metric].unit}
                    </p>
                    <p className="text-xs text-muted">
                      {state?.side === "met" ? "Condition is met now" : state?.side === "unmet" ? "Condition is not met" : "Waiting for a first reading"}
                      {" · quiet for "}
                      {cooldown}
                      {state && state.suppressed > 0 ? ` · ${state.suppressed} repeat ${state.suppressed === 1 ? "crossing" : "crossings"} held back` : ""}
                    </p>
                  </div>
                  <button onClick={() => commit(removeRule(storeRef.current, rule.id))} aria-label={`Remove alert ${METRICS[rule.metric].label} ${rule.op} ${format(rule.metric, rule.threshold)}`} className={button}>
                    Remove
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {skipped.length > 0 && store.consent === "on" && (
          <p role="status" className="mt-3 text-xs text-muted">
            Not checked this time: {skipped.map((s) => `${store.rules.find((r) => r.id === s.ruleId)?.metric ? METRICS[store.rules.find((r) => r.id === s.ruleId)!.metric].label : s.ruleId} (${skipText[s.reason]})`).join(", ")}. A held-back reading never counts as a crossing.
          </p>
        )}
      </section>

      <section aria-label="Alert inbox" className="rounded-xl border border-line bg-sunken p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Inbox{unread > 0 ? ` · ${unread} new` : ""}</h2>
          <div className="flex gap-2">
            <button onClick={() => commit(markAllRead(storeRef.current))} disabled={unread === 0} className={button}>
              Mark all read
            </button>
            <button onClick={() => commit(clearInbox(storeRef.current))} disabled={store.inbox.length === 0} className={button}>
              Clear
            </button>
          </div>
        </div>
        {store.inbox.length === 0 ? (
          <p className="mt-3 text-sm text-ink-2">Nothing has crossed yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line text-sm">
            {store.inbox.map((event) => (
              <li key={event.id} className="py-2">
                <p className={event.read ? "text-ink-2" : "font-semibold"}>{event.text}</p>
                <p className="text-xs text-muted">
                  {event.source}, observed {utc(event.observedAt)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-xs text-muted">
        Alerts are stored only in this browser and are never sent to Fathom. The readings are public market data, so what you watch is not
        revealed. No notification is pushed to your device, so nothing about balances can appear on a lock screen.{" "}
        <button onClick={wipe} className="cursor-pointer underline">
          Delete all alert data
        </button>
      </p>
    </div>
  );
}
