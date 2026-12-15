import { expect, it } from "vitest";
import { getTransactionEncoder } from "@solana/kit";
import { intent } from "./index";
import { rehearsal, validateReview } from "./review";

it("memo rehearsal binds spend and minimum for SOL and USDC intents", () => {
  const sol = intent("SOL", "0.01");
  const usdc = intent("USDC", "1");
  expect(sol.params.amount).toBe("10000000");
  expect(usdc.params.amount).toBe("1000000");
  const review = {
    network: "devnet" as const,
    wallet: "11111111111111111111111111111112",
    input: "SOL",
    output: "USDC",
    spend: sol.params.amount,
    minimum: "995000",
    expires: 2000,
    blockhash: "11111111111111111111111111111111",
    lastHeight: 42n,
  };
  const bytes = Uint8Array.from(getTransactionEncoder().encode(rehearsal(review)));
  expect(() =>
    validateReview(bytes, review, {
      wallet: review.wallet,
      network: "devnet",
      now: 1000,
      height: 41n,
    }),
  ).not.toThrow();
});
