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

  it("formats devUSDC with its six decimals", () => {
    expect(formatDelta("223653", "devUSDC")).toBe("+0.223653 devUSDC");
    expect(formatDelta("-1500000", "devUSDC")).toBe("-1.5 devUSDC");
  });

  it("labels each leg of an Orca swap and nets only SOL", () => {
    const e = (index: number, kind: "swap" | "fee" | "rent", asset: string, delta: string) =>
      ({ version: 1 as const, signature: "s", index, slot: 5, asset, kind, delta, usd: null });
    const [g] = groupLedger([
      e(0, "swap", "SOL", "-10000000"), e(1, "swap", "devUSDC", "223653"), e(2, "fee", "SOL", "-5000"), e(3, "rent", "SOL", "-754475"),
    ]);
    expect(g.rows.map((r) => [r.label, r.amount])).toEqual([
      ["Swapped", "-0.01 SOL"], ["Received", "+0.223653 devUSDC"], ["Network fee", "-0.000005 SOL"], ["Token account rent", "-0.000754475 SOL"],
    ]);
    expect(g.net).toBe("-0.010759475 SOL");
  });

  it("labels a devUSDC to SOL buy as swapped then received and nets the SOL gain after the fee", () => {
    const e = (index: number, kind: "swap" | "fee", asset: string, delta: string) =>
      ({ version: 1 as const, signature: "b", index, slot: 6, asset, kind, delta, usd: null });
    const [g] = groupLedger([e(0, "swap", "devUSDC", "-100000"), e(1, "swap", "SOL", "4453259"), e(2, "fee", "SOL", "-5000")]);
    expect(g.rows.map((r) => [r.label, r.amount])).toEqual([
      ["Swapped", "-0.1 devUSDC"], ["Received", "+0.004453259 SOL"], ["Network fee", "-0.000005 SOL"],
    ]);
    expect(g.net).toBe("+0.004448259 SOL");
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
