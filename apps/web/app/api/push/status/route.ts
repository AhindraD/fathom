import { getAccounts, reply, sessionOwner } from "@/lib/accounts";
import { sameOrigin } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Whether this browser's endpoint is subscribed for the signed-in wallet, and its detail choice. */
export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply(null, 415);
  if (!sameOrigin(request.headers)) return reply({ error: "origin" }, 403);
  const store = getAccounts();
  if (!store) return reply({ error: "unavailable" }, 503);
  try {
    const owner = await sessionOwner(request, store);
    if (!owner) return reply({ error: "signed-out" }, 401);
    const body = await request.json().catch(() => null);
    if (typeof body?.endpoint !== "string" || body.endpoint.length > 1000) return reply({ error: "invalid" }, 400);
    const row = await store.push.get(owner, body.endpoint);
    return reply({ subscribed: row !== null, detail: row?.detail ?? false });
  } catch {
    return reply({ error: "unavailable" }, 503);
  }
}
