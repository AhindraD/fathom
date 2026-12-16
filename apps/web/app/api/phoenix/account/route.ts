import { PhoenixError } from "@fathom/markets/phoenix";
import { readAccount } from "@fathom/markets/phoenix-account";
import { isAddress } from "@fathom/solana";

export const dynamic = "force-dynamic";

let active = 0;
let reset = 0;
let count = 0;

/**
 * Read-only Phoenix account health for one public address. The address is sent to the venue only after the
 * user asks for it, nothing is stored and the response is never cached. Nothing here authenticates or signs.
 */
export async function POST(request: Request) {
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply(null, 415);
  const body = await request.json().catch(() => null);
  if (typeof body?.owner !== "string" || !isAddress(body.owner)) return reply(null, 400);
  if (Date.now() >= reset) {
    count = 0;
    reset = Date.now() + 60_000;
  }
  if (active >= 3 || count >= 15) return reply(null, 429);
  count += 1;
  active += 1;
  try {
    return reply(await readAccount(fetch, body.owner));
  } catch (error) {
    if (error instanceof PhoenixError) return reply({ error: error.reason }, error.reason === "invalid" ? 502 : error.reason === "missing" ? 404 : 502);
    return reply({ error: "unavailable" }, 502);
  } finally {
    active -= 1;
  }
}
