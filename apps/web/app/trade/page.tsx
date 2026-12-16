"use client";

import { Impact } from "./impact";
import { Rehearsal } from "./rehearsal";
import { useTradeWallet, WalletBar } from "./wallet-bar";
import { useEffect, useState } from "react";
import type { Asset, Quote } from "@fathom/execution";

export default function Trade() {
  const [asset, setAsset] = useState<Asset>("SOL");
  const [amount, setAmount] = useState("0.01");
  const [quote, setQuote] = useState<Quote>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(0);
  const wallet = useTradeWallet();
  useEffect(() => {
    if (!quote) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [quote]);
  async function request() {
    setQuote(undefined);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/quote?" + new URLSearchParams({ asset, amount }), { cache: "no-store" });
      if (!response.ok) {
        setError(
          response.status === 429
            ? "Rate limit reached. Wait a moment."
            : response.status === 400
              ? "Enter a positive amount with valid precision."
              : "Quote unavailable. No order created.",
        );
        return;
      }
      setQuote(await response.json());
      setNow(Date.now());
    } catch {
      setError("Network unavailable. No order created.");
    } finally {
      setBusy(false);
    }
  }
  const output = asset === "SOL" ? "USDC" : "SOL";
  const live = quote && now < quote.expires;
  return (
    <div className="mx-auto w-full max-w-[46rem] px-5 py-9">
      <h1 className="text-3xl font-semibold tracking-tight">Spot review</h1>
      <p className="mt-3 text-sm text-ink-2">
        Indicative Jupiter quote on mainnet · Devnet rehearsal builds a SOL to devUSDC swap (Sell SOL) or a devUSDC to
        SOL swap (Buy SOL) on a pinned Orca pool and simulates its effects. Wallet approval is available only after a
        successful simulation on solana:devnet.
      </p>
      <WalletBar w={wallet} />
      <section className="my-6 rounded-2xl border border-line bg-surface p-5">
        <fieldset disabled={busy} className="flex flex-wrap gap-2">
          {(["SOL", "USDC"] as const).map((a) => (
            <button
              key={a}
              aria-pressed={a === asset}
              onClick={() => {
                setQuote(undefined);
                setAsset(a);
                setAmount(a === "SOL" ? "0.01" : "1");
                setError("");
              }}
              className="cursor-pointer rounded-lg bg-field px-4 py-2 text-sm transition-colors aria-pressed:bg-brand aria-pressed:text-canvas"
            >
              {a === "SOL" ? "Sell SOL" : "Buy SOL"}
            </button>
          ))}
          <label className="mt-3 w-full text-sm">
            Spend {asset}
            <input
              inputMode="decimal"
              maxLength={30}
              className="mt-2 block w-full rounded-xl border border-line bg-field p-3 font-mono text-lg text-ink"
              value={amount}
              onChange={(e) => {
                setQuote(undefined);
                setAmount(e.target.value);
                setError("");
              }}
            />
          </label>
          <button
            className="mt-2 w-full cursor-pointer rounded-xl bg-brand py-3 font-semibold text-canvas disabled:opacity-50"
            onClick={request}
          >
            {busy ? "Checking…" : "Get quote"}
          </button>
        </fieldset>
        {error && (
          <p role="alert" className="mt-4">
            {error}
          </p>
        )}
        {quote &&
          (now >= quote.expires ? (
            <p role="status" className="mt-4">
              Quote expired. Refresh before reviewing.
            </p>
          ) : (
            <div className="mt-5">
              <p className="text-sm text-ink-2">
                {quote.route} · Indicative · Review expires in {Math.ceil((quote.expires - now) / 1000)}s
              </p>
              <p className="my-3 break-all font-mono text-2xl">
                {quote.estimated} {output}
              </p>
              <dl className="text-sm">
                {[
                  ["Minimum output", quote.minimum + " " + output],
                  ["Spend", quote.amount + " " + asset],
                  ["Slippage tolerance", quote.slippageBps + " bps"],
                  ["Price impact", quote.impact.toFixed(3) + "%"],
                  ["Platform fee", quote.feeBps + " bps"],
                  [
                    "Network fee estimate",
                    quote.networkEstimate === "0" ? "Wallet required" : quote.networkEstimate + " SOL",
                  ],
                  ["Rent estimate", quote.rent === "0" ? "Wallet required" : quote.rent + " SOL"],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-2 border-b border-line py-2">
                    <dt className="text-ink-2">{label}</dt>
                    <dd className="break-all font-mono">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs text-muted">
                Indicative only. Not a devnet fill. Final costs require a wallet-specific transaction and simulation.
              </p>
            </div>
          ))}
      </section>
      <Impact asset={asset} amount={amount} estimated={live ? quote?.estimated : undefined} />
      <Rehearsal
        key={asset + ":" + amount + ":" + (live ? quote!.minimum : "")}
        session={wallet.session}
        asset={asset}
        amount={amount}
        minimum={live ? quote!.minimum : ""}
      />
    </div>
  );
}
