import { hashToken } from "@fathom/portfolio/accounts";
import { getAccounts, reply, sessionToken } from "@/lib/accounts";
import { clearedCookie, isSecure, sameOrigin } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!sameOrigin(request.headers)) return reply({ error: "origin" }, 403);
  const store = getAccounts();
  const token = sessionToken(request);
  try {
    if (store && token) await store.revokeSession(hashToken(token));
  } catch {
    return reply({ error: "unavailable" }, 503);
  }
  return reply({ ok: true }, 200, { "Set-Cookie": clearedCookie(isSecure(request)) });
}
