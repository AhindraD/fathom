import { describe, expect, it } from "vitest";
import { explorerUrl, formatDelta, groupLedger } from "./ledger-view";

const event = (signature: string, index: number, kind: "withdrawal" | "fee", delta: string, slot = 10) =>
  ({ version: 1 as const, signature, index, slot, asset: "SOL", kind, delta, usd: null });

describe("ledger view", () => {
  it("formats lamports as signed SOL without trailing zeros", () => {
    expect(formatDelta("-10000000", "SOL")).toBe("-0.01 SOL");
    expect(formatDelta("-5000", "SOL")).toBe("-0.000005 SOL");
    expect(formatDelta("1500000000", "SOL")).toBe("+1.5 SOL");
    expect(formatDelta("0", "SOL")).toBe("0 SOL");
  });

  it("keeps unknown assets in raw base units", () => {
    expect(formatDelta("42", "EPjF")).toBe("+42 EPjF (base units)");
  });

  it("groups events by signature, newest slot first, with a SOL net", () => {
    const groups = groupLedger([
      event("a", 0, "withdrawal", "-10000000", 10),
      event("a", 1, "fee", "-5000", 10),
      event("b", 0, "fee", "-5000", 20),
    ]);
    expect(groups.map((g) => g.signature)).toEqual(["b", "a"]);
    expect(groups[1]).toMatchObject({ slot: 10, net: "-0.010005 SOL" });
    expect(groups[1].rows.map((r) => r.label)).toEqual(["Spend to review sink", "Network fee"]);
    expect(groups[0].net).toBe("-0.000005 SOL");
  });

  it("returns nothing for an empty ledger", () => {
    expect(groupLedger([])).toEqual([]);
  });

  it("links devnet transactions with the cluster parameter", () => {
    expect(explorerUrl("sig/1")).toBe("https://explorer.solana.com/tx/sig%2F1?cluster=devnet");
  });
});
