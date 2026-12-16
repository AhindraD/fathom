// Read-only devnet probe for the Orca route. Builds and simulates the swap, never signs or sends.
// Usage: node packages/execution/probe-orca.mjs <devnet-address> [spend-sol]
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createSolanaRpc, getBase64EncodedWireTransaction } from "@solana/kit";
import { DEVUSDC_MINT, ORCA_POOL, decodePool, orcaSwapTransaction, tokenAccountAddress, tokenAmount, seededAccount, wrapSeed, TOKEN_ACCOUNT_SIZE } from "./orca.ts";

const file = resolve(import.meta.dirname, "../../.env.local");
if (existsSync(file)) process.loadEnvFile(file);
const endpoint = process.env.SOLANA_RPC_URL;
const wallet = process.argv[2];
const spend = BigInt(Math.round(Number(process.argv[3] ?? "0.01") * 1e9));
if (!endpoint || !wallet) throw Error("SOLANA_RPC_URL and a wallet address are required");

const rpc = createSolanaRpc(endpoint);
const poolInfo = await rpc.getAccountInfo(ORCA_POOL, { encoding: "base64" }).send();
const pool = decodePool(Buffer.from(poolInfo.value.data[0], "base64"));
const { value: latest } = await rpc.getLatestBlockhash({ commitment: "confirmed" }).send();
const wrapRent = await rpc.getMinimumBalanceForRentExemption(TOKEN_ACCOUNT_SIZE).send();
const usdc = await tokenAccountAddress(wallet, DEVUSDC_MINT);
const wrapped = seededAccount(wallet, wrapSeed(latest.blockhash));
const pre = await rpc.getMultipleAccounts([wallet, usdc], { encoding: "base64", commitment: "confirmed" }).send();
const base = { wallet, spend, blockhash: latest.blockhash, lastHeight: latest.lastValidBlockHeight, tick: pool.tick, wrapRent };
for (const minimum of [1n, 10n ** 12n]) {
  const tx = await orcaSwapTransaction({ ...base, minimum }, pool);
  const sim = await rpc
    .simulateTransaction(getBase64EncodedWireTransaction(tx), {
      encoding: "base64", sigVerify: false, commitment: "confirmed",
      accounts: { encoding: "base64", addresses: [wallet, usdc, wrapped] },
    })
    .send();
  const [w, u, t] = sim.value.accounts;
  console.log("minimum", minimum.toString(), {
    err: sim.value.err, units: sim.value.unitsConsumed?.toString(),
    walletDelta: w ? (w.lamports - (pre.value[0]?.lamports ?? 0n)).toString() : null,
    usdcOut: u ? (tokenAmount(Buffer.from(u.data[0], "base64")) - (pre.value[1] ? tokenAmount(Buffer.from(pre.value[1].data[0], "base64")) : 0n)).toString() : null,
    wrappedLeftOpen: t !== null,
    detail: { wrapRent: wrapRent.toString(), usdcAccountLamports: u?.lamports.toString(), walletPre: pre.value[0]?.lamports.toString(), walletPost: w?.lamports.toString(), usdcExistedBefore: pre.value[1] !== null,
      wrapped: t ? { lamports: t.lamports.toString(), owner: t.owner, len: t.data[0].length } : null },
    logsTail: (sim.value.logs ?? []).slice(-6),
  });
}
