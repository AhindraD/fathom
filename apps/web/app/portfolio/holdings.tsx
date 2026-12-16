"use client";

import Link from "next/link";
import type { Valuation } from "@fathom/portfolio";
import { Risk } from "./risk";

export type ValuationResult = Valuation | { status: "unavailable"; reason: string };

const short = (mint: string) => mint.slice(0, 4) + "…" + mint.slice(-4);
const usd = (value: string) => "$" + Number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function Holdings({ valuation }: { valuation: ValuationResult }) {
  if (valuation.status !== "priced") {
    return (
      <p role="status" className="mt-4 rounded-xl border border-line bg-field p-4 text-sm">
        {valuation.reason}
      </p>
    );
  }
  // SOL always shows, even unpriced. Unpriced tokens collapse so spam airdrops do not bury real holdings.
  const shown = valuation.rows.filter((r) => r.usd !== null || r.mint === null);
  const hidden = valuation.rows.filter((r) => r.usd === null && r.mint !== null);
  const newest = valuation.rows.map((r) => r.observedAt).filter((t): t is string => Boolean(t)).sort().at(-1);
  return (
    <section aria-label="Portfolio value" className="mt-5 border-t border-line pt-4">
      <p className="text-xs text-ink-2">Market value of priced holdings</p>
      <p className="font-mono text-3xl">{usd(valuation.total)}</p>
      <p className="mt-1 text-xs text-ink-2">
        Cash (USDC and USDT) {usd(valuation.cash)}
        {valuation.unpriced ? ` · ${valuation.unpriced} holding${valuation.unpriced === 1 ? "" : "s"} not priced and excluded` : ""}
      </p>
      <table className="mt-4 w-full text-right text-xs">
        <caption className="sr-only">Holdings with amount, price, USD value and weight</caption>
        <thead>
          <tr className="text-muted">
            <th className="text-left font-medium">Asset</th>
            <th className="font-medium">Amount</th>
            <th className="font-medium">USD</th>
            <th className="font-medium">Weight</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((row) => (
            <tr key={row.mint ?? "SOL"} className="border-t border-line/50 align-top">
              <th scope="row" className="py-2 text-left font-normal">
                <span className="font-bold">{row.symbol ?? (row.mint ? short(row.mint) : "")}</span>
                {row.note && <span className="block text-muted">{row.note}</span>}
              </th>
              <td className="py-2 font-mono">{row.amount}</td>
              <td className="py-2 font-mono">{row.usd ? usd(row.usd) : "—"}</td>
              <td className="py-2 font-mono">{row.weight ? row.weight + "%" : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {hidden.length > 0 && (
        <details className="mt-3 text-xs">
          <summary className="cursor-pointer font-semibold">
            {hidden.length} token{hidden.length === 1 ? "" : "s"} without a market price
          </summary>
          <ul className="mt-2 space-y-1 font-mono text-ink-2">
            {hidden.map((row) => (
              <li key={row.mint} className="break-all">
                {row.amount} · {row.mint} · {row.note}
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="mt-3 text-xs text-ink-2">
        Prices from CoinGecko{newest ? `, newest ${new Date(newest).toUTCString()}` : ""}. Prices older than an hour are
        left out. This is a snapshot, not a return: deposits and trades are not separated.{" "}
        <Link href="/discover?asset=solana" className="font-semibold text-brand underline">
          Research SOL →
        </Link>
      </p>
      <Risk
        key={valuation.total}
        initial={{ holding: Number(valuation.solValue ?? 0), cash: Number(valuation.cash) }}
      />
    </section>
  );
}
