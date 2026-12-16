import {
  AccountRole,
  address,
  appendTransactionMessageInstructions,
  blockhash,
  compileTransaction,
  createTransactionMessage,
  getTransactionDecoder,
  getTransactionEncoder,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
} from "@solana/kit";
import type { Review } from "./review.ts";

/** Deterministic sink: sha256("fathom-devnet-rehearsal-sink-v1") as base58. */
export const REHEARSAL_SINK = "9GUKEPAcvhCYA5wYG5xcAqxeRCsteXVBdyHAc8yowv25";
export const SPOT_ROUTE = "fathom-devnet-sol-sink-v1";
const SYSTEM = "11111111111111111111111111111111";
const MEMO = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
export const FEE_CAP = 1_000_000n;

function transferSol(from: string, to: string, lamports: bigint) {
  const data = Buffer.alloc(12);
  data.writeUInt32LE(2, 0);
  data.writeBigUInt64LE(lamports, 4);
  return {
    programAddress: address(SYSTEM),
    accounts: [
      { address: address(from), role: AccountRole.WRITABLE_SIGNER },
      { address: address(to), role: AccountRole.WRITABLE },
    ],
    data: new Uint8Array(data),
  };
}

/** Unsigned devnet SOL→sink route: memo binds quote terms; transfer proves spend. */
export function spotRehearsal(r: Review) {
  if (r.input !== "SOL") throw Error("Devnet spot route supports SOL spend only");
  const lamports = BigInt(r.spend);
  if (lamports <= 0n || lamports > 18446744073709551615n) throw Error("Invalid spend");
  const payer = setTransactionMessageFeePayer(address(r.wallet), createTransactionMessage({ version: 0 }));
  const timed = setTransactionMessageLifetimeUsingBlockhash(
    { blockhash: blockhash(r.blockhash), lastValidBlockHeight: r.lastHeight },
    payer,
  );
  const memo = JSON.stringify([
    SPOT_ROUTE,
    r.network,
    r.wallet,
    r.input,
    r.output,
    r.spend,
    r.minimum,
    r.expires,
    REHEARSAL_SINK,
  ]);
  return compileTransaction(
    appendTransactionMessageInstructions(
      [
        {
          programAddress: address(MEMO),
          accounts: [],
          data: new TextEncoder().encode(memo),
        },
        transferSol(r.wallet, REHEARSAL_SINK, lamports),
      ],
      timed,
    ),
  );
}

export function validateSpotReview(
  bytes: Uint8Array,
  expected: Review,
  session: { wallet: string; network: string; now: number; height: bigint },
) {
  if (
    expected.network !== "devnet" ||
    expected.input !== "SOL" ||
    session.network !== expected.network ||
    expected.wallet !== session.wallet ||
    !Number.isSafeInteger(expected.expires) ||
    session.now >= expected.expires ||
    session.height > expected.lastHeight
  )
    throw Error("Review expired or account changed");
  const intended = getTransactionEncoder().encode(spotRehearsal(expected));
  if (bytes.length !== intended.length || bytes.some((v, i) => v !== intended[i]))
    throw Error("Unexpected transaction effects");
  return getTransactionDecoder().decode(bytes);
}

export function verifySpotEffects(
  spend: bigint,
  fee: bigint,
  before: { wallet: bigint; sink: bigint },
  after: { wallet: bigint; sink: bigint },
) {
  if (fee < 0n || fee > FEE_CAP || spend <= 0n) throw Error("Fee or spend out of bounds");
  if (after.wallet !== before.wallet - spend - fee) throw Error("Wallet SOL delta mismatch");
  if (after.sink !== before.sink + spend) throw Error("Sink SOL delta mismatch");
  return { wallet: (-spend - fee).toString(), sink: spend.toString() };
}
