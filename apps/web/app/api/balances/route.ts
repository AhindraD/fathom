import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { valueHoldings } from "@fathom/portfolio";
import { isAddress, latestReceipt, readBalances, type Balances } from "@fathom/solana";
import { coingecko } from "@/lib/coingecko";

const MAX_PRICED = 300;
let active = 0;
let reset = 0;
let count = 0;

/** Marks a mainnet snapshot to market. Failure here never hides the balances themselves. */
async function valuation(balances: Balances, network: "mainnet" | "devnet") {
  if (network === "devnet") return valueHoldings({ network, now: Date.now(), sol: balances.sol, solPrice: null, tokens: [], prices: {} });
  const cg = coingecko();
  if (!cg) return { status: "unavailable" as const, reason: "CoinGecko is not configured, so holdings are not priced." };
  try {
    // Only funded accounts are priced, in bounded batches. Anything beyond the cap stays visible as unpriced.
    const mints = balances.tokens.filter((t) => Number(t.amount) > 0).map((t) => t.mint).slice(0, MAX_PRICED);
    const batches = Array.from({ length: Math.ceil(mints.length / 100) }, (_, i) => mints.slice(i * 100, i * 100 + 100));
    const [[sol], ...priced] = await Promise.all([cg.markets({ ids: ["solana"] }), ...batches.map((b) => cg.tokenPrices("solana", b))]);
    const solPrice = sol?.price != null && sol.updatedAt ? { usd: sol.price, observedAt: sol.updatedAt } : null;
    return valueHoldings({ network, now: Date.now(), sol: balances.sol, solPrice, tokens: balances.tokens, prices: Object.assign({}, ...priced) });
  } catch {
    return { status: "unavailable" as const, reason: "CoinGecko prices are unavailable right now. Balances are still shown." };
  }
}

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
    const balances = await readBalances(endpoint, body.owner, network);
    return reply({ ...balances, valuation: await valuation(balances, network) });
  } catch {
    return reply(null,502);
  } finally { active--; }
}
