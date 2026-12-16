import { parseUnits } from "@fathom/contracts";
import { createSolanaRpc } from "@solana/kit";
import { assets, intent, type Asset } from "./index.ts";
import { ORCA_ROUTE } from "./orca.ts";
import { orcaRehearsal } from "./orca-rehearse.ts";

const DEVNET_GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";

export type RehearseResult = {
  status: "simulated" | "simulation-failed";
  network: "devnet";
  wallet: string;
  input: Asset | "devUSDC";
  output: string;
  /** Orca route only: sell is SOL to devUSDC, buy is devUSDC to SOL. */
  side?: "sell" | "buy";
  /** Why no reviewable transaction could be built, when it is not a simulation failure. */
  reason?: string;
  spend: string;
  minimum: string;
  expires: number;
  slot: string;
  lastValidBlockHeight: string;
  messageHash: string;
  feeLamports: string | null;
  signingEnabled: boolean;
  kind: "memo-rehearsal" | typeof ORCA_ROUTE | "fathom-devnet-sol-sink-v1";
  sink?: string;
  delta?: { wallet: string; sink: string } | { wallet: string; token: string; rent: string };
  /** Pool estimate in output base units. Present on the Orca route. */
  estimated?: string;
  pool?: string;
  /** Unsigned wire transaction (base64). Present when signingEnabled. */
  transaction?: string;
  intentId?: string;
};

/** Devnet rehearsal on the pinned Orca pool. SOL sells for devUSDC, USDC input buys SOL with devUSDC. */
export async function rehearse(
  wallet: string,
  asset: Asset,
  amount: string,
  minimumHuman: string,
  endpoint: string,
  now = Date.now(),
): Promise<RehearseResult> {
  const req = intent(asset, amount);
  if (parseUnits(minimumHuman, assets[req.output].decimals) === "0") throw Error("Invalid minimum");
  const rpc = createSolanaRpc(endpoint);
  const opts = { abortSignal: AbortSignal.timeout(12000) };
  const commitment = "confirmed" as const;
  if (String(await rpc.getGenesisHash().send(opts)) !== DEVNET_GENESIS) throw Error("Unexpected cluster");
  const { value } = await rpc.getLatestBlockhash({ commitment }).send(opts);
  return orcaRehearsal(
    { rpc, opts, blockhash: value.blockhash, lastHeight: value.lastValidBlockHeight },
    wallet,
    BigInt(req.params.amount),
    now + 45000,
    asset === "SOL" ? "sell" : "buy",
  );
}
