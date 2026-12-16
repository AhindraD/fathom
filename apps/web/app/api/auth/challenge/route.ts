import { isAddress } from "@fathom/solana";
import { CHALLENGE_TTL_MS, challengeMessage } from "@fathom/solana/auth-message";
import { randomBytes } from "node:crypto";
import { clientKey, getAccounts, reply } from "@/lib/accounts";
import { createLimiter, requestDomain, sameOrigin } from "@/lib/session";

export const dynamic = "force-dynamic";
const allow = createLimiter(Number(process.env.AUTH_RATE_PER_MINUTE) || 20, 60_000);

/** Starts a wallet sign-in. The text the wallet will be asked to sign is built and stored here, never taken from the client. */
export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply(null, 415);
  if (!sameOrigin(request.headers)) return reply({ error: "origin" }, 403);
  if (!allow(clientKey(request))) return reply({ error: "limited" }, 429);
  const body = await request.json().catch(() => null);
  const domain = requestDomain(request.headers);
  if (typeof body?.address !== "string" || !isAddress(body.address) || !domain) return reply({ error: "invalid" }, 400);
  const store = getAccounts();
  if (!store) return reply({ error: "unavailable" }, 503);
  const now = Date.now();
  const nonce = randomBytes(18).toString("base64url");
  const expiresAt = now + CHALLENGE_TTL_MS;
  const message = challengeMessage({
    address: body.address,
    domain,
    nonce,
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(expiresAt).toISOString(),
  });
  try {
    await store.issueChallenge({ nonce, address: body.address, message, expiresAt });
  } catch {
    return reply({ error: "unavailable" }, 503);
  }
  return reply({ nonce, message, expiresAt: new Date(expiresAt).toISOString() });
}
