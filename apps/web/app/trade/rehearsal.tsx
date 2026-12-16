"use client";

import { useState } from "react";
import { formatUnits } from "@fathom/contracts";
import { assets, type Asset } from "@fathom/execution";
import type { RehearseResult } from "@fathom/execution/rehearse";
import { CHAIN, type Features, type Session } from "./wallet-bar";

const button =
  "cursor-pointer rounded-lg bg-brand px-4 py-3 text-sm font-semibold text-canvas disabled:opacity-50";

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary);
}

export function Rehearsal({
  asset,
  amount,
  minimum,
  session,
}: {
  asset: Asset;
  amount: string;
  minimum: string;
  session?: Session;
}) {
  const [typed, setTyped] = useState("");
  const [found, setResult] = useState<RehearseResult>();
  // A connected wallet owns the address. A result for another address is stale and never offered for approval.
  const address = session?.account.address ?? typed;
  const result = found && found.wallet === address.trim() ? found : undefined;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    setBusy(true);
    setError("");
    setResult(undefined);
    try {
      const response = await fetch("/api/rehearse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          network: "devnet",
          asset,
          amount,
          minimum,
          wallet: address.trim(),
        }),
      });
      if (!response.ok) {
        setError(
          response.status === 400
            ? "Check your devnet address, amount, and minimum."
            : response.status === 429
              ? "Wait a few seconds before retrying."
              : response.status === 503
                ? "Devnet RPC not configured."
                : "Rehearsal unavailable. Nothing was signed.",
        );
        return;
      }
      setResult(await response.json());
    } catch {
      setError("Rehearsal unavailable. Nothing was signed.");
    } finally {
      setBusy(false);
    }
  }

  const decimalsOf = (symbol: string) => (symbol === "SOL" ? assets.SOL.decimals : assets.USDC.decimals);
  const outDecimals = decimalsOf(result?.output ?? "USDC");
  const buy = asset === "USDC";
  const orca = result?.kind === "fathom-devnet-orca-swap-v1";
  const canApprove =
    !!result &&
    result.status === "simulated" &&
    result.signingEnabled &&
    !!result.transaction &&
    !!result.intentId;

  return (
    <section className="mb-8 rounded-2xl border border-line bg-surface p-5" aria-label="Devnet rehearsal">
      <h2 className="text-xl font-semibold">Devnet rehearsal</h2>
      <p className="my-3 text-sm text-ink-2">
        {buy
          ? "Buy SOL route: swaps your devnet USDC (devUSDC) for SOL through one pinned Orca pool on devnet. It spends devUSDC you already hold and creates no token account. The pool sets its own price, so the Jupiter quote above is a mainnet reference only. The minimum comes from the simulation with 1% slippage. Balance changes are checked before you can approve."
          : "Sell SOL route: swaps your SOL for devnet USDC (devUSDC) through one pinned Orca pool on devnet. The pool sets its own price, so the Jupiter quote above is a mainnet reference only. The minimum comes from the simulation with 1% slippage. Balance changes are checked before you can approve."}
      </p>
      <label className="text-sm">
        {session ? "Devnet public address (connected wallet)" : "Devnet public address"}
        <input
          autoComplete="off"
          spellCheck={false}
          maxLength={44}
          value={address}
          disabled={busy || !!session}
          onChange={(e) => {
            setTyped(e.target.value);
            setResult(undefined);
            setError("");
          }}
          className="my-2 block w-full rounded-lg border border-line bg-field p-3 font-mono text-xs text-ink"
        />
      </label>
      <button
        className={button}
        disabled={busy || !address.trim() || !amount || !minimum}
        onClick={run}
      >
        {busy ? "Rehearsing…" : "Rehearse unsigned review"}
      </button>
      {error && (
        <p role="alert" className="mt-3 text-sm">
          {error}
        </p>
      )}
      {result && (
        <div role="status" className="mt-4 space-y-2 break-words text-sm">
          <p className="font-semibold">
            {result.status === "simulated"
              ? "Rehearsal simulated · Review only"
              : "Rehearsal simulation failed · Blocked"}
          </p>
          <p className="text-ink-2">
            {result.kind} · Slot {result.slot} · {result.network}
          </p>
          <p className="text-ink-2">
            Spend {formatUnits(result.spend, decimalsOf(result.input))} {result.input}
            {orca && result.estimated && result.status === "simulated" && (
              <> · Pool estimate {formatUnits(result.estimated, outDecimals)} {result.output}</>
            )}{" "}
            · Minimum {formatUnits(result.minimum, outDecimals)} {result.output}
          </p>
          {result.reason && <p role="alert">{result.reason}. No transaction was built.</p>}
          {result.sink && <p className="text-ink-2 break-all">Sink {result.sink}</p>}
          {orca && result.pool && <p className="text-ink-2 break-all">Orca pool {result.pool}</p>}
          {result.delta && "sink" in result.delta && (
            <p className="text-ink-2">
              Simulated delta · wallet {result.delta.wallet} lamports · sink +{result.delta.sink}{" "}
              lamports
            </p>
          )}
          {result.delta && "token" in result.delta && result.side === "buy" && (
            <p className="text-ink-2">
              Simulated delta · wallet +{result.delta.wallet} lamports after the fee · spend{" "}
              {formatUnits(result.delta.token.replace("-", ""), decimalsOf(result.input))} {result.input}
            </p>
          )}
          {result.delta && "token" in result.delta && result.side !== "buy" && (
            <p className="text-ink-2">
              Simulated delta · wallet {result.delta.wallet} lamports
              {result.delta.rent !== "0" && <> (includes {result.delta.rent} lamports of refundable-on-close token account rent)</>}
              {" "}· receive +{formatUnits(result.delta.token, outDecimals)} {result.output}
            </p>
          )}
          <p className="text-ink-2">
            Network fee {result.feeLamports == null ? "unavailable" : formatUnits(result.feeLamports, 9) + " SOL"}
          </p>
          <details>
            <summary className="cursor-pointer">Message fingerprint</summary>
            <p className="break-all font-mono text-xs text-muted">{result.messageHash}</p>
            <p className="text-muted">Last valid block height {result.lastValidBlockHeight}</p>
          </details>
        </div>
      )}
      {canApprove ? (
        <ApprovePanel result={result} session={session} onClear={() => setResult(undefined)} />
      ) : (
        <button disabled className="mt-5 w-full rounded-xl bg-sunken p-3 text-sm text-muted">
          Signing unavailable · Review only
        </button>
      )}
    </section>
  );
}

function ApprovePanel({ result, session, onClear }: { result: RehearseResult; session?: Session; onClear: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [outcome, setOutcome] = useState<{ status: string; signature: string | null }>();
  const [checking, setChecking] = useState(false);
  const [fill, setFill] = useState("");
  const wallet = session?.wallet;
  const account = session && session.account.address === result.wallet ? session.account : undefined;

  async function approve() {
    if (!wallet || !account || !result.transaction || !result.intentId) return;
    setBusy(true);
    setError("");
    setOutcome(undefined);
    setFill("");
    try {
      const features = wallet.features as Features;
      const sign = features["solana:signTransaction"];
      if (!sign) throw Error("Wallet cannot sign.");
      const unsigned = Uint8Array.from(atob(result.transaction), (c) => c.charCodeAt(0));
      const [signed] = await sign.signTransaction({
        account,
        transaction: unsigned,
        chain: CHAIN,
      });
      if (!signed?.signedTransaction?.length) throw Error("Wallet returned no signature.");
      const wire = bytesToBase64(signed.signedTransaction);
      const response = await fetch("/api/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          network: "devnet",
          wallet: result.wallet,
          messageHash: result.messageHash,
          intentId: result.intentId,
          wire,
          expires: result.expires,
          lastValidBlockHeight: result.lastValidBlockHeight,
        }),
      });
      if (!response.ok) {
        setError(
          response.status === 409
            ? "This review was already submitted."
            : response.status === 422
              ? "Approval rejected. Review again."
              : response.status === 429
                ? "Wait a few seconds before retrying."
                : response.status === 503
                  ? "Devnet RPC or database not configured."
                  : "Relay failed. Recover by signature if unsure.",
        );
        return;
      }
      const body = await response.json();
      setOutcome({ status: body.status, signature: body.signature ?? null });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Approval canceled. Nothing was submitted.");
    } finally {
      setBusy(false);
    }
  }

  async function checkFill() {
    if (!result.delta || !result.intentId) return;
    setChecking(true);
    setFill("");
    try {
      const response = await fetch("/api/reconcile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intentId: result.intentId,
          wallet: result.wallet,
          messageHash: result.messageHash,
          expires: result.expires,
          spend: result.spend,
          ...("token" in result.delta ? { route: "orca", minimum: result.minimum, side: result.side ?? "sell" } : {}),
        }),
      });
      if (!response.ok) {
        setFill(
          response.status === 503
            ? "Devnet RPC or database not configured."
            : response.status === 429
              ? "Wait a few seconds before checking again."
              : response.status === 422
                ? "On-chain balances did not match this review. Nothing was recorded."
                : "Could not read finalized evidence. Try again.",
        );
        return;
      }
      const body = await response.json();
      setFill(
        body.state === "pending"
          ? "Not finalized yet. Check again shortly."
          : body.state === "fee-only"
            ? "Transaction failed. Only the network fee was recorded."
            : "Reconciled · Finalized fill, fee and any new token account rent recorded once in the devnet ledger.",
      );
    } catch {
      setFill("Could not read finalized evidence. Try again.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <div role="region" className="mt-5 border-t border-line pt-4" aria-label="Devnet approval">
      <h3 className="font-semibold">Approve on solana:devnet</h3>
      <p className="my-2 text-sm text-ink-2">
        Your wallet must sign the exact rehearsal bytes without changing them. One relay only. Devnet funds have
        no real value.
      </p>
      <p className="mb-3 break-all font-mono text-xs text-muted">{result.wallet}</p>
      {!account && (
        <p className="text-sm text-ink-2">
          {session
            ? "The connected wallet is not the rehearsed address. Review again with the connected wallet."
            : "Connect a wallet in the Wallet section above, using the address you rehearsed, to approve."}
        </p>
      )}
      {account && !outcome && (
        <button className={button} disabled={busy} onClick={approve}>
          {busy ? "Approving…" : "Approve and relay once"}
        </button>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm">
          {error}
        </p>
      )}
      {outcome && (
        <div role="status" className="mt-3 space-y-2 text-sm">
          <p className="font-semibold">
            {outcome.status === "submitted"
              ? "Submitted once · Awaiting confirmation"
              : outcome.status === "unknown"
                ? "Relay ambiguous · Recover before retrying"
                : outcome.status === "finalized"
                  ? "Finalized"
                  : `Status · ${outcome.status}`}
          </p>
          {outcome.signature && (
            <a
              className="inline-block break-all text-brand underline"
              target="_blank"
              rel="noreferrer"
              href={
                "https://explorer.solana.com/tx/" +
                encodeURIComponent(outcome.signature) +
                "?cluster=devnet"
              }
            >
              {outcome.signature}
            </a>
          )}
          {outcome.signature && result.delta && result.intentId && (
            <div className="space-y-1">
              <button className={button} disabled={checking} onClick={checkFill}>
                {checking ? "Checking…" : "Check fill on-chain"}
              </button>
              {fill && (
                <p role="status" aria-label="Fill reconciliation">
                  {fill}
                </p>
              )}
            </div>
          )}
          <button
            className="block cursor-pointer text-sm text-brand underline"
            onClick={() => {
              onClear();
            }}
          >
            Clear and review again
          </button>
        </div>
      )}
    </div>
  );
}
