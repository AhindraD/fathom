import { inspect } from "@fathom/execution/inspect";
import { isAddress } from "@fathom/solana";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

let available = 0;
export async function POST(request: Request) {
  const reply = (value: unknown, status = 200) =>
    Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
  if (
    request.headers.get("content-type") !== "application/json" ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return reply(null, 403);
  const input = await request.json().catch(() => null);
  // Devnet-only execution path (D14). Mainnet execution is out of scope.
  if (
    input?.network !== "devnet" ||
    typeof input.wallet !== "string" ||
    !isAddress(input.wallet) ||
    !["SOL", "USDC"].includes(input.asset) ||
    typeof input.amount !== "string" ||
    !/^\d{1,12}(\.\d{1,9})?$/.test(input.amount)
  )
    return reply(null, 400);
  const file = resolve(process.cwd(), "../../.env.local");
  if (existsSync(file)) process.loadEnvFile(file);
  const { JUPITER_API_KEY: key, SOLANA_RPC_URL: rpc } = process.env;
  if (!key || !rpc) return reply(null, 503);
  if (Date.now() < available) return reply(null, 429);
  available = Date.now() + 3000;
  try {
    return reply(await inspect(input.wallet, input.asset, input.amount, key, rpc));
  } catch {
    return reply(null, 422);
  }
}
