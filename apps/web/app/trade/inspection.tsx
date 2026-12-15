"use client";

import { useState } from "react";
import { assets, type Asset } from "@fathom/execution";
import type { inspect } from "@fathom/execution/inspect";
import { formatUnits } from "@fathom/contracts";

type Report = Awaited<ReturnType<typeof inspect>>;

export function Inspection({ asset, amount }: { asset: Asset; amount: string }) {
  const [address, setAddress] = useState("");
  const [result, setResult] = useState<Report>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function review() {
    setBusy(true);
    setError("");
    setResult(undefined);
    try {
      const response = await fetch("/api/inspect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ network: "devnet", asset, amount, wallet: address.trim() }),
      });
      if (!response.ok) {
        setError(
          response.status === 400
            ? "Check your public address and amount."
            : response.status === 429
              ? "Wait a few seconds before retrying."
              : "Route unavailable or unsupported. Inspection blocked.",
        );
        return;
      }
      setResult(await response.json());
    } catch {
      setError("Inspection unavailable. Nothing was submitted.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="mb-8 rounded-2xl border border-line bg-surface p-5" aria-label="Unsigned inspection">
      <h2 className="text-xl font-semibold">Simulate a devnet route</h2>
      <p className="my-3 text-sm text-ink-2">
        Devnet-only unsigned check for {amount || "—"} {asset}. Uses the configured Solana RPC and Jupiter build path.
        Results can differ from the indicative quote above. No signing or submission. Mainnet execution is out of scope.
      </p>
      <label className="text-sm">
        Devnet public address
        <input
          autoComplete="off"
          spellCheck={false}
          maxLength={44}
          value={address}
          disabled={busy}
          onChange={(e) => {
            setAddress(e.target.value);
            setResult(undefined);
            setError("");
          }}
          className="my-2 block w-full rounded-lg border border-line bg-field p-3 font-mono text-xs text-ink"
        />
      </label>
      <button
        className="cursor-pointer rounded-lg bg-brand px-4 py-3 text-sm font-semibold text-canvas disabled:opacity-50"
        disabled={busy || !address.trim() || !amount}
        onClick={review}
      >
        {busy ? "Inspecting…" : "Inspect unsigned build"}
      </button>
      {error && (
        <p role="alert" className="mt-3 text-sm">
          {error}
        </p>
      )}
      {result && (
        <div role="status" className="mt-4 space-y-2 break-words text-sm">
          <p className="font-semibold">
            {result.status === "simulated" ? "Simulation snapshot · Review only" : "Simulation failed · Blocked"}
          </p>
          <p className="text-ink-2">
            Slot {result.slot} · {result.instructions} instructions · {result.tables} lookup tables
          </p>
          <p className="text-ink-2">
            Minimum {formatUnits(result.minimumRaw, assets[result.output].decimals)} {result.output} · Network fee{" "}
            {formatUnits(result.feeLamports, 9)} SOL
          </p>
          {result.status === "simulated" ? (
            <>
              <p className="text-ink-2">
                After simulation · {formatUnits(result.remainingSol, 9)} SOL and{" "}
                {formatUnits(result.remainingUsdc, 6)} USDC
              </p>
              <p className="text-ink-2">Account rent increase · {formatUnits(result.rentLamports, 9)} SOL</p>
            </>
          ) : (
            <p className="text-ink-2">
              Balances and output could not be verified. Check devnet funds, cluster RPC, and existing token accounts.
            </p>
          )}
          <details>
            <summary className="cursor-pointer">Message fingerprint</summary>
            <p className="break-all font-mono text-xs text-muted">{result.messageHash}</p>
            <p className="text-muted">Last valid block height {result.lastValidBlockHeight}</p>
          </details>
        </div>
      )}
    </section>
  );
}
