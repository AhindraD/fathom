import { emptyStore, evaluate, type AlertEvent, type Reading, type Skip, type Store } from "@fathom/portfolio/alerts";

export type AlertStorage = {
  load(owner: string): Promise<{ store: Store; revision: number } | null>;
  save(owner: string, revision: number, store: Store): Promise<number | null>;
};

export type RunResult =
  | { ok: true; store: Store; revision: number; changed: boolean; events: AlertEvent[]; skipped: Skip[] }
  | { ok: false; reason: "conflict" };

/**
 * Evaluates one owner's alerts against public readings and saves the outcome with compare and set. A concurrent edit
 * is retried on fresh data, so a background check never overwrites a rule the owner just changed.
 */
export async function runCheck(storage: AlertStorage, owner: string, readings: Reading[], nowMs: number, attempts = 3): Promise<RunResult> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const row = await storage.load(owner);
    const before = row?.store ?? emptyStore();
    const result = evaluate(before, readings, nowMs);
    const revision = row?.revision ?? -1;
    if (JSON.stringify(result.store) === JSON.stringify(before)) {
      return { ok: true, store: result.store, revision, changed: false, events: [], skipped: result.skipped };
    }
    const saved = await storage.save(owner, revision, result.store);
    if (saved !== null) return { ok: true, store: result.store, revision: saved, changed: true, events: result.events, skipped: result.skipped };
  }
  return { ok: false, reason: "conflict" };
}

export type Roster = AlertStorage & { activeOwners(after: string | null, limit: number): Promise<string[]> };
export type Tally = { owners: number; changed: number; events: number; conflicts: number; pushed: number };
export type Notify = (owner: string, events: AlertEvent[]) => Promise<{ sent: number }>;

/** One background pass over every owner with alerts on, in stable pages, bounded by maxOwners. Notification is best effort and never undoes an event. */
export async function runAll(roster: Roster, readings: Reading[], nowMs: number, options: { page?: number; maxOwners?: number; notify?: Notify } = {}): Promise<Tally> {
  const page = options.page ?? 100;
  const max = options.maxOwners ?? 2_000;
  const tally: Tally = { owners: 0, changed: 0, events: 0, conflicts: 0, pushed: 0 };
  let after: string | null = null;
  while (tally.owners < max) {
    const owners: string[] = await roster.activeOwners(after, page);
    for (const owner of owners) {
      tally.owners += 1;
      const result = await runCheck(roster, owner, readings, nowMs);
      if (!result.ok) tally.conflicts += 1;
      else if (result.changed) {
        tally.changed += 1;
        tally.events += result.events.length;
        if (options.notify && result.events.length > 0) {
          try {
            tally.pushed += (await options.notify(owner, result.events)).sent;
          } catch {
            // The alert is already saved. A failed notification is not retried.
          }
        }
      }
    }
    if (owners.length < page) break;
    after = owners[owners.length - 1];
  }
  return tally;
}
