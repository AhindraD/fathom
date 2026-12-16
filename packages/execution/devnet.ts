import {
  createSolanaRpc,
  type Base64EncodedWireTransaction,
  type Signature,
} from "@solana/kit";

export const DEVNET_GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";

/** Bound RPC helpers for a confirmed solana:devnet endpoint. */
export async function openDevnet(endpoint: string, timeoutMs = 20000) {
  const rpc = createSolanaRpc(endpoint);
  const opts = { abortSignal: AbortSignal.timeout(timeoutMs) };
  if (String(await rpc.getGenesisHash().send(opts)) !== DEVNET_GENESIS) throw Error("Unexpected cluster");
  return {
    async height() {
      return rpc.getBlockHeight().send(opts);
    },
    /** Rent-exempt minimum for one 165 byte SPL token account on this cluster. */
    async tokenAccountRent() {
      return rpc.getMinimumBalanceForRentExemption(165n).send(opts);
    },
    async send(bytes: Uint8Array) {
      const encoded = Buffer.from(bytes).toString("base64") as Base64EncodedWireTransaction;
      await rpc
        .sendTransaction(encoded, {
          encoding: "base64",
          preflightCommitment: "confirmed",
          skipPreflight: false,
        })
        .send(opts);
    },
    async signatureStatus(signature: string) {
      const { value } = await rpc
        .getSignatureStatuses([signature as Signature], { searchTransactionHistory: true })
        .send(opts);
      const st = value[0];
      if (!st) return null;
      if (st.err) return "failed" as const;
      if (st.confirmationStatus === "finalized" || st.confirmationStatus === "confirmed")
        return "finalized" as const;
      return null;
    },
  };
}
