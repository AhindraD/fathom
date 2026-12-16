import { createHash, timingSafeEqual } from "node:crypto";
import { getAccounts, reply } from "@/lib/accounts";
import { serverReadings } from "@/lib/alert-feed";
import { runAll } from "@/lib/alert-run";
import { ownerNotifier } from "@/lib/push-server";

export const dynamic = "force-dynamic";
let running = false;

function authorized(request: Request, token: string): boolean {
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(token).digest();
  return timingSafeEqual(a, b);
}

/**
 * Background check for every owner with alerts on, called by `scripts/alerts-worker.mjs`. Needs ALERTS_TICK_TOKEN. It reads public
 * data once, never accepts an owner from the caller, and returns only counts.
 */
export async function POST(request: Request) {
  const token = process.env.ALERTS_TICK_TOKEN?.trim();
  if (!token || token.length < 32) return reply({ error: "unconfigured" }, 503);
  if (!authorized(request, token)) return reply({ error: "unauthorized" }, 401);
  const store = getAccounts();
  if (!store) return reply({ error: "unavailable" }, 503);
  if (running) return reply({ error: "busy" }, 429);
  running = true;
  try {
    const readings = await serverReadings();
    const tally = await runAll(store.alerts, readings, Date.now(), { notify: ownerNotifier() });
    return reply({ ...tally, readings: readings.length });
  } catch {
    return reply({ error: "unavailable" }, 503);
  } finally {
    running = false;
  }
}
