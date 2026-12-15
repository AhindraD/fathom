import { createHash } from "node:crypto";
import { parseUnits } from "@fathom/contracts";
import {
  createSolanaRpc,
  getBase64EncodedWireTransaction,
  getTransactionEncoder,
  type Address,
  type TransactionMessageBytesBase64,
} from "@solana/kit";
import { assets, intent, type Asset } from "./index.ts";
import { rehearsal, validateReview, type Review } from "./review.ts";
import {
  REHEARSAL_SINK,
  SPOT_ROUTE,
  spotRehearsal,
  validateSpotReview,
  verifySpotEffects,
} from "./spot-route.ts";

const DEVNET_GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";

export type RehearseResult = {
  status: "simulated" | "simulation-failed";
  network: "devnet";
  wallet: string;
  input: Asset;
  output: string;
  spend: string;
  minimum: string;
  expires: number;
  slot: string;
  lastValidBlockHeight: string;
  messageHash: string;
  feeLamports: string | null;
  signingEnabled: boolean;
  kind: "memo-rehearsal" | typeof SPOT_ROUTE;
  sink?: string;
  delta?: { wallet: string; sink: string };
  /** Unsigned wire transaction (base64). Present when signingEnabled. */
  transaction?: string;
  intentId?: string;
};

/** Devnet rehearsal. SOL spot route may enable wallet approval (CP-13c). */
export async function rehearse(
  wallet: string,
  asset: Asset,
  amount: string,
  minimumHuman: string,
  endpoint: string,
  now = Date.now(),
): Promise<RehearseResult> {
  const req = intent(asset, amount);
  const minimumRaw = parseUnits(minimumHuman, assets[req.output].decimals);
  if (minimumRaw === "0") throw Error("Invalid minimum");
  const rpc = createSolanaRpc(endpoint);
  const opts = { abortSignal: AbortSignal.timeout(12000) };
  const commitment = "confirmed" as const;
  if (String(await rpc.getGenesisHash().send(opts)) !== DEVNET_GENESIS) throw Error("Unexpected cluster");
  const [{ value }, height] = await Promise.all([
    rpc.getLatestBlockhash({ commitment }).send(opts),
    rpc.getBlockHeight().send(opts),
  ]);
  const review: Review = {
    network: "devnet",
    wallet,
    input: asset,
    output: req.output,
    spend: req.params.amount,
    minimum: minimumRaw,
    expires: now + 45000,
    blockhash: value.blockhash,
    lastHeight: value.lastValidBlockHeight,
  };

  if (asset === "SOL") {
    const compiled = spotRehearsal(review);
    const bytes = Uint8Array.from(getTransactionEncoder().encode(compiled));
    validateSpotReview(bytes, review, { wallet, network: "devnet", now, height });
    const owner = review.wallet as Address;
    const sink = REHEARSAL_SINK as Address;
    const watched = [owner, sink] as const;
    const pre = await rpc
      .getMultipleAccounts([...watched], { encoding: "base64", commitment })
      .send(opts);
    const wire = getBase64EncodedWireTransaction(compiled);
    const encoded = Buffer.from(compiled.messageBytes).toString("base64") as TransactionMessageBytesBase64;
    const [feeResult, sim] = await Promise.all([
      rpc.getFeeForMessage(encoded, { commitment }).send(opts),
      rpc
        .simulateTransaction(wire, {
          encoding: "base64",
          sigVerify: false,
          commitment,
          minContextSlot: pre.context.slot,
          accounts: { encoding: "base64", addresses: [...watched] },
        })
        .send(opts),
    ]);
    const fee = feeResult.value;
    const messageHash = createHash("sha256").update(Buffer.from(compiled.messageBytes)).digest("hex");
    const base = {
      network: "devnet" as const,
      wallet,
      input: asset,
      output: req.output,
      spend: req.params.amount,
      minimum: minimumRaw,
      expires: review.expires,
      slot: sim.context.slot.toString(),
      lastValidBlockHeight: value.lastValidBlockHeight.toString(),
      messageHash,
      feeLamports: fee === null ? null : fee.toString(),
      signingEnabled: false,
      kind: SPOT_ROUTE as typeof SPOT_ROUTE,
      sink: REHEARSAL_SINK,
    };
    if (sim.value.err || !sim.value.accounts || fee === null || fee > 1_000_000n) {
      return { ...base, status: "simulation-failed" as const };
    }
    const [walletBefore, sinkBefore] = pre.value;
    const [walletAfter, sinkAfter] = sim.value.accounts;
    if (!walletBefore || !walletAfter) return { ...base, status: "simulation-failed" as const };
    try {
      const delta = verifySpotEffects(
        BigInt(review.spend),
        fee,
        {
          wallet: walletBefore.lamports,
          sink: sinkBefore?.lamports ?? 0n,
        },
        {
          wallet: walletAfter.lamports,
          sink: sinkAfter?.lamports ?? 0n,
        },
      );
      return {
        ...base,
        status: "simulated" as const,
        delta,
        signingEnabled: true,
        transaction: wire,
        intentId: messageHash,
      };
    } catch {
      return { ...base, status: "simulation-failed" as const };
    }
  }

  const compiled = rehearsal(review);
  const bytes = Uint8Array.from(getTransactionEncoder().encode(compiled));
  validateReview(bytes, review, { wallet, network: "devnet", now, height });
  const wire = getBase64EncodedWireTransaction(compiled);
  const encoded = Buffer.from(compiled.messageBytes).toString("base64") as TransactionMessageBytesBase64;
  const [fee, sim] = await Promise.all([
    rpc.getFeeForMessage(encoded, { commitment }).send(opts),
    rpc.simulateTransaction(wire, { encoding: "base64", sigVerify: false, commitment }).send(opts),
  ]);
  return {
    status: sim.value.err ? "simulation-failed" : "simulated",
    network: "devnet",
    wallet,
    input: asset,
    output: req.output,
    spend: req.params.amount,
    minimum: minimumRaw,
    expires: review.expires,
    slot: sim.context.slot.toString(),
    lastValidBlockHeight: value.lastValidBlockHeight.toString(),
    messageHash: createHash("sha256").update(Buffer.from(compiled.messageBytes)).digest("hex"),
    feeLamports: fee.value === null ? null : fee.value.toString(),
    signingEnabled: false,
    kind: "memo-rehearsal",
  };
}
