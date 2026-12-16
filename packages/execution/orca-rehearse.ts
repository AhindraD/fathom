import { createHash } from "node:crypto";
import {
  address,
  getBase64EncodedWireTransaction,
  getTransactionEncoder,
  type Address,
  type Rpc,
  type SolanaRpcApi,
  type TransactionMessageBytesBase64,
} from "@solana/kit";
import {
  DEVUSDC_MINT,
  ORCA_POOL,
  ORCA_ROUTE,
  TOKEN_ACCOUNT_SIZE,
  decodePool,
  minimumFor,
  orcaSwapTransaction,
  seededAccount,
  tokenAccountAddress,
  tokenAmount,
  verifyOrcaBuyEffects,
  verifyOrcaEffects,
  wrapSeed,
  type Side,
} from "./orca.ts";

export const ORCA_FEE_CAP = 1_000_000n;

export type OrcaRehearsal = {
  status: "simulated" | "simulation-failed";
  network: "devnet";
  wallet: string;
  side: Side;
  input: "SOL" | "devUSDC";
  output: "devUSDC" | "SOL";
  spend: string;
  minimum: string;
  estimated: string;
  expires: number;
  slot: string;
  lastValidBlockHeight: string;
  messageHash: string;
  feeLamports: string | null;
  signingEnabled: boolean;
  kind: typeof ORCA_ROUTE;
  pool: string;
  /** Signed lamport change for the wallet, signed devUSDC change and refundable rent. */
  delta?: { wallet: string; token: string; rent: string };
  /** Why a rehearsal could not be built, when it is not a simulation failure. */
  reason?: string;
  transaction?: string;
  intentId?: string;
};

type Chain = {
  rpc: Rpc<SolanaRpcApi>;
  opts: { abortSignal: AbortSignal };
  blockhash: string;
  lastHeight: bigint;
};

/**
 * Rehearses the pinned swap: SOL to devUSDC (sell) or devUSDC to SOL (buy). A first simulation with a minimum
 * of one base unit reads what the pool would return. The reviewed transaction then carries a minimum derived
 * from that estimate and is simulated again. Nothing is signed or sent here.
 */
export async function orcaRehearsal(
  c: Chain,
  wallet: string,
  spend: bigint,
  expires: number,
  side: Side = "sell",
): Promise<OrcaRehearsal> {
  const commitment = "confirmed" as const;
  const { rpc, opts } = c;
  const [poolInfo, wrapRent] = await Promise.all([
    rpc.getAccountInfo(address(ORCA_POOL), { encoding: "base64", commitment }).send(opts),
    rpc.getMinimumBalanceForRentExemption(TOKEN_ACCOUNT_SIZE).send(opts),
  ]);
  if (!poolInfo.value) throw Error("Pool unavailable");
  const pool = decodePool(Buffer.from(poolInfo.value.data[0], "base64"));
  const usdc = (await tokenAccountAddress(wallet, DEVUSDC_MINT)) as Address;
  const wrapped = address(seededAccount(wallet, wrapSeed(c.blockhash)));
  const pre = await rpc
    .getMultipleAccounts([address(wallet), usdc], { encoding: "base64", commitment })
    .send(opts);
  const [walletBefore, usdcBefore] = pre.value;
  const beforeToken = usdcBefore ? tokenAmount(Buffer.from(usdcBefore.data[0], "base64")) : 0n;

  const buy = side === "buy";
  const terms = { wallet, side, spend, blockhash: c.blockhash, lastHeight: c.lastHeight, tick: pool.tick, wrapRent };
  const simulate = (tx: Awaited<ReturnType<typeof orcaSwapTransaction>>) =>
    rpc
      .simulateTransaction(getBase64EncodedWireTransaction(tx), {
        encoding: "base64",
        sigVerify: false,
        commitment,
        minContextSlot: pre.context.slot,
        accounts: { encoding: "base64", addresses: [address(wallet), usdc, wrapped] },
      })
      .send(opts);

  const outcome = (sim: Awaited<ReturnType<typeof simulate>>) => {
    const [w, u, t] = sim.value.accounts ?? [];
    if (sim.value.err || !w || !u) return null;
    return {
      lamports: w.lamports,
      token: tokenAmount(Buffer.from(u.data[0], "base64")),
      wrappedOpen: !!t && t.lamports > 0n,
    };
  };

  const base = {
    network: "devnet" as const,
    wallet,
    side,
    input: buy ? ("devUSDC" as const) : ("SOL" as const),
    output: buy ? ("SOL" as const) : ("devUSDC" as const),
    spend: spend.toString(),
    expires,
    lastValidBlockHeight: c.lastHeight.toString(),
    kind: ORCA_ROUTE as typeof ORCA_ROUTE,
    pool: ORCA_POOL,
    signingEnabled: false,
  };
  const failed = (slot: bigint, extra: Partial<OrcaRehearsal> = {}): OrcaRehearsal => ({
    ...base,
    status: "simulation-failed",
    minimum: "0",
    estimated: "0",
    slot: slot.toString(),
    messageHash: "",
    feeLamports: null,
    ...extra,
  });

  if (buy && beforeToken < spend) return failed(pre.context.slot, { reason: "Insufficient devUSDC" });
  const probeTx = await orcaSwapTransaction({ ...terms, minimum: 1n }, pool);
  const probe = outcome(await simulate(probeTx));
  if (!probe || !walletBefore) return failed(pre.context.slot);
  let estimate = probe.token - beforeToken;
  if (buy) {
    const probeFee = await rpc
      .getFeeForMessage(Buffer.from(probeTx.messageBytes).toString("base64") as TransactionMessageBytesBase64, { commitment })
      .send(opts);
    if (probeFee.value === null) return failed(pre.context.slot);
    estimate = probe.lamports - walletBefore.lamports + probeFee.value;
  }
  const minimum = minimumFor(estimate);
  if (estimate <= 0n || minimum <= 0n) return failed(pre.context.slot);

  const compiled = await orcaSwapTransaction({ ...terms, minimum }, pool);
  const encoded = Buffer.from(compiled.messageBytes).toString("base64") as TransactionMessageBytesBase64;
  const wire = getBase64EncodedWireTransaction(compiled);
  const [feeResult, sim] = await Promise.all([rpc.getFeeForMessage(encoded, { commitment }).send(opts), simulate(compiled)]);
  const messageHash = createHash("sha256").update(Buffer.from(compiled.messageBytes)).digest("hex");
  const common = {
    minimum: minimum.toString(),
    estimated: estimate.toString(),
    slot: sim.context.slot.toString(),
    messageHash,
    feeLamports: feeResult.value === null ? null : feeResult.value.toString(),
  };
  const final = outcome(sim);
  if (!final || feeResult.value === null) return { ...base, ...common, status: "simulation-failed" };
  try {
    const before = { lamports: walletBefore.lamports, token: beforeToken };
    const delta = buy
      ? verifyOrcaBuyEffects({ spend, fee: feeResult.value, feeCap: ORCA_FEE_CAP, minimum, before, after: final })
      : verifyOrcaEffects({
          spend,
          fee: feeResult.value,
          feeCap: ORCA_FEE_CAP,
          minimum,
          rent: usdcBefore ? 0n : wrapRent,
          before,
          after: final,
        });
    const size = getTransactionEncoder().encode(compiled).length;
    if (size > 1232) throw Error("Oversized transaction");
    return { ...base, ...common, status: "simulated", signingEnabled: true, delta, transaction: wire, intentId: messageHash };
  } catch {
    return { ...base, ...common, status: "simulation-failed" };
  }
}
