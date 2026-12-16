import { openLedger } from "@fathom/portfolio/ledger";
import { isAddress } from "@fathom/solana";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

let ledger: ReturnType<typeof openLedger> | undefined;

function reply(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}

/** Reads Fathom's own devnet ledger for one public address. Read-only, devnet only. */
export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply(null, 415);
  const body = await request.json().catch(() => null);
  if (typeof body?.owner !== "string" || !isAddress(body.owner) || body.network !== "devnet") return reply(null, 400);
  const file = resolve(process.cwd(), "../../.env.local");
  if (existsSync(file)) process.loadEnvFile(file);
  const url = process.env.DATABASE_URL;
  if (!url) return reply(null, 503);
  try {
    ledger ??= openLedger(url);
    const { events } = await ledger.account("devnet", body.owner).snapshot();
    return reply({ owner: body.owner, network: "devnet", events });
  } catch {
    return reply(null, 502);
  }
}
