import { getAccounts, reply, sessionOwner } from "@/lib/accounts";
import { validateSubscription } from "@/lib/push";
import { pushConfig } from "@/lib/push-sender";
import { createLimiter, sameOrigin } from "@/lib/session";

export const dynamic = "force-dynamic";
const allow = createLimiter(30, 60_000);

async function authorize(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return { response: reply(null, 415) };
  if (!sameOrigin(request.headers)) return { response: reply({ error: "origin" }, 403) };
  const store = getAccounts();
  if (!store) return { response: reply({ error: "unavailable" }, 503) };
  const owner = await sessionOwner(request, store);
  if (!owner) return { response: reply({ error: "signed-out" }, 401) };
  if (!allow(owner)) return { response: reply({ error: "limited" }, 429) };
  return { store, owner };
}

/** Saves this browser's push subscription for the signed-in wallet, or updates its detail choice. */
export async function POST(request: Request) {
  if (!pushConfig()) return reply({ error: "unconfigured" }, 503);
  try {
    const auth = await authorize(request);
    if ("response" in auth) return auth.response;
    const body = await request.json().catch(() => null);
    const sub = validateSubscription(body?.subscription);
    if (!sub || typeof body?.detail !== "boolean") return reply({ error: "invalid" }, 400);
    await auth.store.push.save(auth.owner, { ...sub, detail: body.detail });
    return reply({ ok: true, detail: body.detail });
  } catch {
    return reply({ error: "unavailable" }, 503);
  }
}

/** Removes one of the signed-in wallet's own subscriptions. */
export async function DELETE(request: Request) {
  try {
    const auth = await authorize(request);
    if ("response" in auth) return auth.response;
    const body = await request.json().catch(() => null);
    if (typeof body?.endpoint !== "string" || body.endpoint.length > 1000) return reply({ error: "invalid" }, 400);
    await auth.store.push.remove(auth.owner, body.endpoint);
    return reply({ ok: true });
  } catch {
    return reply({ error: "unavailable" }, 503);
  }
}
