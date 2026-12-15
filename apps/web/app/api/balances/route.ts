import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { isAddress, latestReceipt, readBalances } from "@fathom/solana";

let active = 0;
let reset = 0;
let count = 0;

export async function POST(request: Request) {
  const reply = (body: unknown, status = 200) =>
    Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply(null,415);
  const body = await request.json().catch(()=>null);
  const network = body?.network;
  if (typeof body?.owner !== "string" || !isAddress(body.owner) ||
      (network !== "mainnet" && network !== "devnet")) return reply(null,400);
  if (Date.now() >= reset) { count = 0; reset = Date.now() + 60000; }
  if (active >= 3 || count >= 15) return reply(null,429);
  const file = resolve(process.cwd(), "../../.env.local");
  if (existsSync(file)) process.loadEnvFile(file);
  const key = process.env.HELIUS_API_KEY;
  const endpoint = network === "mainnet" && key
    ? "https://mainnet.helius-rpc.com/?api-key=" + encodeURIComponent(key)
    : process.env.SOLANA_RPC_URL;
  if (!endpoint) return reply(null,503);
  count++;
  active++;
  try {
    if(body.view==="receipt") return reply(await latestReceipt(endpoint,body.owner,network));
    return reply(await readBalances(endpoint, body.owner, network));
  } catch {
    return reply(null,502);
  } finally { active--; }
}
