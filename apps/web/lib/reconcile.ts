import type { LedgerEvent } from "@fathom/portfolio";
import { sinkReceipt, type SinkEvidence } from "@fathom/portfolio/settlement";

export type ReconcileInput = {
  intentId: string; wallet: string; messageHash: string; expires: number; spend: string;
};
export type ReconcileDeps = {
  sink: string;
  feeLimit: bigint;
  find: (intent: {
    id: string; network: "devnet"; wallet: string; messageHash: string; expires: number;
  }) => Promise<{ status: string; signature: string | null } | undefined>;
  readEvidence: (signature: string) => Promise<SinkEvidence | null>;
  append: (events: LedgerEvent[]) => Promise<number>;
  mark: (id: string, status: "finalized" | "failed") => Promise<void>;
};
export type ReconcileResult =
  | { state: "pending"; signature: string }
  | { state: "reconciled" | "fee-only"; signature: string; events: LedgerEvent[] };

/**
 * Reconciles one submitted devnet attempt against finalized chain evidence.
 * Terms (wallet, message hash, expiry) must match the stored attempt. Spend is only accepted
 * when the finalized wallet and sink balance changes reproduce it exactly.
 */
export async function reconcileAttempt(d: ReconcileDeps, i: ReconcileInput): Promise<ReconcileResult> {
  if (!/^[1-9]\d{0,17}$/.test(i.spend)) throw Error("Invalid spend");
  const row = await d.find({
    id: i.intentId, network: "devnet", wallet: i.wallet, messageHash: i.messageHash, expires: i.expires,
  });
  if (!row) throw Error("Unknown attempt");
  if (!row.signature || row.status === "rejected") throw Error("No submitted signature");
  const evidence = await d.readEvidence(row.signature);
  if (!evidence) return { state: "pending", signature: row.signature };
  const receipt = sinkReceipt(
    { network: "devnet", wallet: i.wallet, signature: row.signature, sink: d.sink,
      spend: BigInt(i.spend), feeLimit: d.feeLimit },
    evidence,
  );
  if (!receipt) return { state: "pending", signature: row.signature };
  await d.append(receipt.events);
  await d.mark(i.intentId, evidence.status === "failed" ? "failed" : "finalized");
  return { state: receipt.status === "fee-only" ? "fee-only" : "reconciled", signature: row.signature, events: receipt.events };
}
