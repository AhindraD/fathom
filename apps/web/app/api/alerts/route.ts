import { emptyStore, parseStore } from "@fathom/portfolio/alerts";
import { getAccounts, reply, sessionOwner } from "@/lib/accounts";
import { createLimiter, sameOrigin } from "@/lib/session";

export const dynamic = "force-dynamic";
const allowWrite = createLimiter(60, 60_000);

/** The signed-in wallet's own alerts. The owner always comes from the session cookie, never from the request. */
export async function GET(request: Request) {
  const store = getAccounts();
  if (!store) return reply({ error: "unavailable" }, 503);
  try {
    const owner = await sessionOwner(request, store);
    if (!owner) return reply({ error: "signed-out" }, 401);
    const row = await store.alerts.load(owner);
    return reply({ store: row?.store ?? emptyStore(), revision: row?.revision ?? -1 });
  } catch {
    return reply({ error: "unavailable" }, 503);
  }
}

export async function PUT(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply(null, 415);
  if (!sameOrigin(request.headers)) return reply({ error: "origin" }, 403);
  const store = getAccounts();
  if (!store) return reply({ error: "unavailable" }, 503);
  try {
    const owner = await sessionOwner(request, store);
    if (!owner) return reply({ error: "signed-out" }, 401);
    if (!allowWrite(owner)) return reply({ error: "limited" }, 429);
    const body = await request.json().catch(() => null);
    const next = parseStore(body?.store);
    if (!next || !Number.isInteger(body?.revision) || body.revision < -1) return reply({ error: "invalid" }, 400);
    const revision = await store.alerts.save(owner, body.revision, next);
    if (revision === null) {
      const row = await store.alerts.load(owner);
      return reply({ error: "conflict", store: row?.store ?? emptyStore(), revision: row?.revision ?? -1 }, 409);
    }
    return reply({ store: next, revision });
  } catch {
    return reply({ error: "unavailable" }, 503);
  }
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request.headers)) return reply({ error: "origin" }, 403);
  const store = getAccounts();
  if (!store) return reply({ error: "unavailable" }, 503);
  try {
    const owner = await sessionOwner(request, store);
    if (!owner) return reply({ error: "signed-out" }, 401);
    await store.alerts.remove(owner);
    return reply({ store: emptyStore(), revision: -1 });
  } catch {
    return reply({ error: "unavailable" }, 503);
  }
}
