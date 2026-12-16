// Devnet-only live smoke: rehearse, sign locally with a keypair FILE, approve once, reconcile.
// The SOL route swaps SOL for devUSDC on the pinned Orca pool (minimum is derived server side, --minimum is ignored).
// Usage (app must be running with .env.local):
//   node packages/execution/devnet-smoke.mjs --keypair ~/.config/solana/fathom/devnet.json [--spend 0.01] [--side sell|buy] [--minimum 1] [--app http://localhost:3000] [--balance-only]
// The keypair is read locally and never printed. RPC URLs are never printed.
import { readFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import {
  createKeyPairFromBytes, createSolanaRpc, getAddressFromPublicKey, getTransactionDecoder,
  getTransactionEncoder, signTransaction,
} from "@solana/kit";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((out, a, i, all) => (a.startsWith("--") ? [...out, [a.slice(2), all[i + 1]?.startsWith("--") || all[i + 1] === undefined ? "true" : all[i + 1]]] : out), []),
);
const expand = (p) => (p.startsWith("~") ? resolve(homedir(), p.slice(2)) : resolve(p));
const keypairPath = expand(args.keypair ?? "~/.config/solana/fathom/devnet.json");
const app = args.app ?? "http://localhost:3000";
const side = args.side === "buy" ? "buy" : "sell";
// sell: spend is SOL. buy: spend is devUSDC (devnet test token) and the swap returns SOL.
const spend = args.spend ?? (side === "buy" ? "0.1" : "0.01");
const minimum = args.minimum ?? "1";
const MAX_SPEND = side === "buy" ? 1 : 0.05; // hard ceiling for this script (devUSDC when buying, SOL when selling)

const envFile = resolve(import.meta.dirname, "../../.env.local");
if (existsSync(envFile)) process.loadEnvFile(envFile);
const rpcUrl = process.env.SOLANA_RPC_URL;
if (!rpcUrl) throw Error("SOLANA_RPC_URL missing");
if (!/^\d{1,3}(\.\d{1,9})?$/.test(spend) || Number(spend) <= 0 || Number(spend) > MAX_SPEND)
  throw Error(`spend must be in (0, ${MAX_SPEND}] ${side === "buy" ? "devUSDC" : "SOL"}`);

const bytes = Uint8Array.from(JSON.parse(readFileSync(keypairPath, "utf8")));
if (bytes.length !== 64) throw Error("Expected a 64 byte Solana keypair file");
const key = await createKeyPairFromBytes(bytes);
bytes.fill(0);
const wallet = await getAddressFromPublicKey(key.publicKey);
console.log("wallet", wallet);

const rpc = createSolanaRpc(rpcUrl);
const genesis = await rpc.getGenesisHash().send();
if (String(genesis) !== "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG") throw Error("RPC is not devnet");
const { value: lamports } = await rpc.getBalance(wallet, { commitment: "confirmed" }).send();
console.log("devnet balance (SOL)", Number(lamports) / 1e9);
if (args["balance-only"]) process.exit(0);
if (Number(lamports) < (side === "buy" ? 0 : Number(spend) * 1e9) + 4_000_000) throw Error("Insufficient devnet balance");

async function post(path, body) {
  const r = await fetch(app + path, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const text = await r.text();
  return { status: r.status, body: text ? JSON.parse(text) : null };
}

const rehearsal = await post("/api/rehearse", { network: "devnet", wallet, asset: side === "buy" ? "USDC" : "SOL", amount: spend, minimum });
const r = rehearsal.body;
if (rehearsal.status !== 200 || r?.status !== "simulated" || !r.signingEnabled || !r.transaction || !r.intentId)
  throw Error(`Rehearsal not approvable (http ${rehearsal.status}, ${r?.status ?? "n/a"})`);
if (BigInt(r.feeLamports) > 1_000_000n) throw Error("Fee above cap");
console.log("rehearsed", { kind: r.kind, spendLamports: r.spend, feeLamports: r.feeLamports, estimated: r.estimated, minimum: r.minimum, delta: r.delta, intentId: r.intentId });

const unsigned = Uint8Array.from(Buffer.from(r.transaction, "base64"));
const signed = await signTransaction([key], getTransactionDecoder().decode(unsigned));
const wire = Buffer.from(getTransactionEncoder().encode(signed)).toString("base64");

const approval = await post("/api/approve", {
  network: "devnet", wallet, messageHash: r.messageHash, intentId: r.intentId, wire,
  expires: r.expires, lastValidBlockHeight: r.lastValidBlockHeight,
});
console.log("approve", approval.status, approval.body?.status ?? approval.body?.error ?? "", approval.body?.signature ?? "");
if (approval.status !== 200) process.exit(1);
console.log("explorer https://explorer.solana.com/tx/" + approval.body.signature + "?cluster=devnet");

for (let i = 0; i < 24; i++) {
  await new Promise((done) => setTimeout(done, 5000));
  const check = await post("/api/reconcile", {
    intentId: r.intentId, wallet, messageHash: r.messageHash, expires: r.expires, spend: r.spend,
    ...("token" in r.delta ? { route: "orca", minimum: r.minimum, side: r.side ?? "sell" } : {}),
  });
  const b = check.body;
  console.log("reconcile", check.status, b?.state ?? b?.error ?? "", b?.events?.map((e) => `${e.kind}:${e.delta}`).join(" ") ?? "");
  if (check.status === 429) continue;
  if (check.status !== 200) process.exit(1);
  if (b.state !== "pending") process.exit(0);
}
console.log("still pending; recover by signature later via /api/approve action=recover");
process.exit(2);
