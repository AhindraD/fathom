import type { LedgerEvent } from "@fathom/portfolio";

const LABELS: Record<LedgerEvent["kind"], string> = {
  withdrawal: "Spend to review sink",
  fee: "Network fee",
  rent: "Token account rent",
  swap: "Swap leg",
  deposit: "Deposit",
  "transfer-in": "Transfer in",
  funding: "Funding",
};

const DECIMALS: Record<string, number> = { SOL: 9, devUSDC: 6 };

export type LedgerRow = { index: number; label: string; amount: string };
export type LedgerGroup = { signature: string; slot: number; rows: LedgerRow[]; net: string };

function scaled(value: bigint, decimals: number) {
  const unit = 10n ** BigInt(decimals);
  const abs = value < 0n ? -value : value;
  const fraction = (abs % unit).toString().padStart(decimals, "0").replace(/0+$/, "");
  return `${value < 0n ? "-" : ""}${abs / unit}${fraction ? "." + fraction : ""}`;
}
const sol = (value: bigint) => scaled(value, 9);

/** Signed display amount. Assets without a known decimal scale stay in base units. */
export function formatDelta(delta: string, asset: string) {
  const value = BigInt(delta);
  const sign = value > 0n ? "+" : "";
  const decimals = DECIMALS[asset];
  return decimals === undefined
    ? `${sign}${value} ${asset} (base units)`
    : `${sign}${scaled(value, decimals)} ${asset}`;
}

const label = (e: LedgerEvent) => (e.kind === "swap" ? (BigInt(e.delta) < 0n ? "Swapped" : "Received") : LABELS[e.kind]);

export function explorerUrl(signature: string) {
  return `https://explorer.solana.com/tx/${encodeURIComponent(signature)}?cluster=devnet`;
}

/** One group per transaction, newest slot first. Net covers native SOL only, fees and rent included. */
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
        rows: rows.map((e) => ({ index: e.index, label: label(e), amount: formatDelta(e.delta, e.asset) })),
        net: `${net > 0n ? "+" : ""}${sol(net)} SOL`,
      };
    })
    .sort((a, b) => b.slot - a.slot || a.signature.localeCompare(b.signature));
}
