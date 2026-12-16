import { getAccounts, reply, sessionOwner } from "@/lib/accounts";
import { notifyTest } from "@/lib/push";
import { getSender } from "@/lib/push-server";
import { createLimiter, sameOrigin } from "@/lib/session";

export const dynamic = "force-dynamic";
const allow = createLimiter(3, 60_000);

/** Sends one generic test notification to the signed-in wallet's own subscribed browsers. */
export async function POST(request: Request) {
  if (!sameOrigin(request.headers)) return reply({ error: "origin" }, 403);
  const send = getSender();
  if (!send) return reply({ error: "unconfigured" }, 503);
  const store = getAccounts();
  if (!store) return reply({ error: "unavailable" }, 503);
  try {
    const owner = await sessionOwner(request, store);
    if (!owner) return reply({ error: "signed-out" }, 401);
    if (!allow(owner)) return reply({ error: "limited" }, 429);
    return reply(await notifyTest(store.push, send, owner));
  } catch {
    return reply({ error: "unavailable" }, 503);
  }
}
