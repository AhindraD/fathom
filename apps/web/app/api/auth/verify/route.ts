import { hashToken } from "@fathom/portfolio/accounts";
import { isAddress } from "@fathom/solana";
import { verifyChallengeSignature } from "@fathom/solana/auth";
import { randomBytes } from "node:crypto";
import { clientKey, getAccounts, reply } from "@/lib/accounts";
import { createLimiter, isSecure, sameOrigin, SESSION_TTL_MS, sessionCookie } from "@/lib/session";

export const dynamic = "force-dynamic";
const allow = createLimiter(Number(process.env.AUTH_RATE_PER_MINUTE) || 20, 60_000);
const failed = () => reply({ error: "signature" }, 401);

/** Exchanges a wallet signature over a stored challenge for a session cookie. The challenge is consumed even when verification fails. */
export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply(null, 415);
  if (!sameOrigin(request.headers)) return reply({ error: "origin" }, 403);
  if (!allow(clientKey(request))) return reply({ error: "limited" }, 429);
  const body = await request.json().catch(() => null);
  if (
    typeof body?.address !== "string" || !isAddress(body.address) ||
    typeof body?.nonce !== "string" || body.nonce.length > 64 ||
    typeof body?.signature !== "string" || body.signature.length > 200
  ) {
    return reply({ error: "invalid" }, 400);
  }
  const store = getAccounts();
  if (!store) return reply({ error: "unavailable" }, 503);
  try {
    const message = await store.consumeChallenge(body.nonce, body.address);
    if (!message) return failed();
    const signature = new Uint8Array(Buffer.from(body.signature, "base64"));
    if (!verifyChallengeSignature(body.address, message, signature)) return failed();
    const token = randomBytes(32).toString("base64url");
    const { expiresAt } = await store.createSession(body.address, hashToken(token), SESSION_TTL_MS);
    return reply({ address: body.address, expiresAt: new Date(expiresAt).toISOString() }, 200, {
      "Set-Cookie": sessionCookie(token, isSecure(request)),
    });
  } catch {
    return reply({ error: "unavailable" }, 503);
  }
}
