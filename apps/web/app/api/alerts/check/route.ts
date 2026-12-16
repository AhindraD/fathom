import { getAccounts, reply, sessionOwner } from "@/lib/accounts";
import { serverReadings } from "@/lib/alert-feed";
import { runCheck } from "@/lib/alert-run";
import { ownerNotifier } from "@/lib/push-server";
import { createLimiter, sameOrigin } from "@/lib/session";

export const dynamic = "force-dynamic";
const allow = createLimiter(12, 60_000);

/** Checks the signed-in owner's alerts now, on the server's own readings. */
export async function POST(request: Request) {
  if (!sameOrigin(request.headers)) return reply({ error: "origin" }, 403);
  const store = getAccounts();
  if (!store) return reply({ error: "unavailable" }, 503);
  try {
    const owner = await sessionOwner(request, store);
    if (!owner) return reply({ error: "signed-out" }, 401);
    if (!allow(owner)) return reply({ error: "limited" }, 429);
    const result = await runCheck(store.alerts, owner, await serverReadings(), Date.now());
    if (!result.ok) return reply({ error: "conflict" }, 409);
    if (result.events.length > 0) await ownerNotifier()?.(owner, result.events).catch(() => undefined);
    return reply({ store: result.store, revision: result.revision, skipped: result.skipped, checkedAt: new Date().toISOString() });
  } catch {
    return reply({ error: "unavailable" }, 503);
  }
}
