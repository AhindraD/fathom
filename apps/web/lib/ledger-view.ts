import type { LedgerEvent } from "@fathom/portfolio";

const LABELS: Record<LedgerEvent["kind"], string> = {
  withdrawal: "Spend to review sink",
  fee: "Network fee",
  swap: "Swap leg",
  deposit: "Deposit",
  "transfer-in": "Transfer in",
  funding: "Funding",
};

export type LedgerRow = { index: number; label: string; amount: string };
export type LedgerGroup = { signature: string; slot: number; rows: LedgerRow[]; net: string };

function sol(value: bigint) {
  const abs = value < 0n ? -value : value;
  const whole = abs / 1_000_000_000n;
  const fraction = (abs % 1_000_000_000n).toString().padStart(9, "0").replace(/0+$/, "");
  return `${value < 0n ? "-" : ""}${whole}${fraction ? "." + fraction : ""}`;
}

/** Signed display amount. Only native SOL has a known decimal scale here. */
export function formatDelta(delta: string, asset: string) {
  const value = BigInt(delta);
  const sign = value > 0n ? "+" : "";
  return asset === "SOL" ? `${sign}${sol(value)} SOL` : `${sign}${value} ${asset} (base units)`;
}

export function explorerUrl(signature: string) {
  return `https://explorer.solana.com/tx/${encodeURIComponent(signature)}?cluster=devnet`;
}

/** One group per transaction, newest slot first. Net covers native SOL only, fees included. */
export function groupLedger(events: LedgerEvent[]): LedgerGroup[] {
  const by = new Map<string, LedgerEvent[]>();
  for (const e of events) by.set(e.signature, [...(by.get(e.signature) ?? []), e]);
  return [...by.entries()]
    .map(([signature, list]) => {
      const rows = [...list].sort((a, b) => a.index - b.index);
      const net = rows.filter((e) => e.asset === "SOL").reduce((sum, e) => sum + BigInt(e.delta), 0n);
      return {
        signature,
        slot: rows[0].slot,
        rows: rows.map((e) => ({ index: e.index, label: LABELS[e.kind], amount: formatDelta(e.delta, e.asset) })),
        net: `${net > 0n ? "+" : ""}${sol(net)} SOL`,
      };
    })
    .sort((a, b) => b.slot - a.slot || a.signature.localeCompare(b.signature));
}
