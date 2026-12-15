import { expect, it } from "vitest";
import { getTransactionEncoder } from "@solana/kit";
import { intent } from "./index";
import {
  REHEARSAL_SINK,
  SPOT_ROUTE,
  spotRehearsal,
  validateSpotReview,
  verifySpotEffects,
} from "./spot-route";

const spend = intent("SOL", "0.01").params.amount;

const review = {
  network: "devnet" as const,
  wallet: "11111111111111111111111111111112",
  input: "SOL",
  output: "USDC",
  spend,
  minimum: "995000",
  expires: 2000,
  blockhash: "11111111111111111111111111111111",
  lastHeight: 42n,
};

it("pins sink route and rejects mutated spend or wallet", () => {
  const bytes = Uint8Array.from(getTransactionEncoder().encode(spotRehearsal(review)));
  const session = { wallet: review.wallet, network: "devnet", now: 1000, height: 41n };
  expect(validateSpotReview(bytes, review, session).messageBytes.length).toBeGreaterThan(0);
  expect(REHEARSAL_SINK).toMatch(/^[1-9A-HJ-NP-Za-km-z]+$/);
  expect(SPOT_ROUTE).toContain("sol-sink");
  expect(() => spotRehearsal({ ...review, input: "USDC" })).toThrow(/SOL/);
  expect(() => validateSpotReview(bytes, { ...review, spend: "1" }, session)).toThrow();
  expect(() => validateSpotReview(bytes, review, { ...session, wallet: "other" })).toThrow();
  expect(() => validateSpotReview(bytes, review, { ...session, network: "mainnet" })).toThrow();
});

it("checks wallet and sink lamport deltas including fee", () => {
  const spendLamports = BigInt(spend);
  const fee = 5000n;
  expect(
    verifySpotEffects(spendLamports, fee, { wallet: 50_000_000n, sink: 0n }, { wallet: 50_000_000n - spendLamports - fee, sink: spendLamports }),
  ).toEqual({ wallet: (-spendLamports - fee).toString(), sink: spendLamports.toString() });
  expect(() =>
    verifySpotEffects(spendLamports, fee, { wallet: 50_000_000n, sink: 0n }, { wallet: 50_000_000n - spendLamports, sink: spendLamports }),
  ).toThrow(/Wallet/);
  expect(() => verifySpotEffects(spendLamports, 2_000_000n, { wallet: 1n, sink: 0n }, { wallet: 0n, sink: 1n })).toThrow(/Fee/);
});
