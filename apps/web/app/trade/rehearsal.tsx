"use client";

import { useEffect, useState } from "react";
import { formatUnits } from "@fathom/contracts";
import { assets, type Asset } from "@fathom/execution";
import type { RehearseResult } from "@fathom/execution/rehearse";
import { getWallets } from "@wallet-standard/app";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import type {
  StandardConnectFeature,
  StandardDisconnectFeature,
  StandardEventsFeature,
} from "@wallet-standard/features";

type SignFeature = {
  "solana:signTransaction": {
    supportedTransactionVersions: readonly ("legacy" | 0 | 1)[];
    signTransaction: (
      ...inputs: readonly {
        account: WalletAccount;
        transaction: Uint8Array;
        chain: "solana:devnet";
      }[]
    ) => Promise<readonly { signedTransaction: Uint8Array }[]>;
  };
};
type Features = StandardConnectFeature &
  StandardEventsFeature &
  Partial<StandardDisconnectFeature> &
  Partial<SignFeature>;

const CHAIN = "solana:devnet" as const;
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
}: {
  asset: Asset;
  amount: string;
  minimum: string;
}) {
  const [address, setAddress] = useState("");
  const [result, setResult] = useState<RehearseResult>();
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

  const out = (result?.output ?? "USDC") as Asset;
  const isSpot = asset === "SOL";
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
        {isSpot
          ? "SOL spend route: binds wallet, minimum and expiry in a memo, then simulates a transfer to the pinned devnet sink. Balance deltas are checked. Not a Jupiter fill. Approve only after a successful simulation."
          : "USDC path stays memo-only on devnet until a DEX pair is available. Jupiter quotes remain indicative. Signing stays off."}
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
            Spend {formatUnits(result.spend, assets[result.input].decimals)} {result.input} · Minimum{" "}
            {formatUnits(result.minimum, assets[out].decimals)} {result.output}
          </p>
          {result.sink && <p className="text-ink-2 break-all">Sink {result.sink}</p>}
          {result.delta && (
            <p className="text-ink-2">
              Simulated delta · wallet {result.delta.wallet} lamports · sink +{result.delta.sink}{" "}
              lamports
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
        <ApprovePanel result={result} onClear={() => setResult(undefined)} />
      ) : (
        <button disabled className="mt-5 w-full rounded-xl bg-sunken p-3 text-sm text-muted">
          Signing unavailable · Review only
        </button>
      )}
    </section>
  );
}

function ApprovePanel({ result, onClear }: { result: RehearseResult; onClear: () => void }) {
  const [wallets, setWallets] = useState<readonly Wallet[]>([]);
  const [wallet, setWallet] = useState<Wallet>();
  const [account, setAccount] = useState<WalletAccount>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [outcome, setOutcome] = useState<{ status: string; signature: string | null }>();
  const [checking, setChecking] = useState(false);
  const [fill, setFill] = useState("");

  useEffect(() => {
    const registry = getWallets();
    const update = () =>
      setWallets(
        registry.get().filter((w) => {
          const features = w.features as Features;
          return (
            w.chains.includes(CHAIN) &&
            features["standard:connect"] &&
            features["solana:signTransaction"]?.supportedTransactionVersions.includes(0)
          );
        }),
      );
    update();
    const off = [registry.on("register", update), registry.on("unregister", update)];
    return () => off.forEach((fn) => fn());
  }, []);

  useEffect(() => {
    if (!wallet || !account) return;
    const features = wallet.features as Features;
    return features["standard:events"]?.on("change", ({ accounts, chains }) => {
      if (!accounts && !chains) return;
      const next = (accounts ?? wallet.accounts).find((a) => a.address === result.wallet);
      if (!next?.chains.includes(CHAIN) || (chains && !chains.includes(CHAIN))) {
        setWallet(undefined);
        setAccount(undefined);
        setError("Account disconnected or network changed. Review again.");
      } else setAccount(next);
    });
  }, [wallet, account, result.wallet]);

  async function connect(w: Wallet) {
    setError("");
    setOutcome(undefined);
    setBusy(true);
    try {
      const features = w.features as Features;
      const { accounts } = await features["standard:connect"].connect();
      const match = accounts.find((a) => a.address === result.wallet && a.chains.includes(CHAIN));
      if (!match) throw Error("Wallet account must match the rehearsed address on solana:devnet.");
      if (match.features?.length && !match.features.includes("solana:signTransaction"))
        throw Error("This account cannot sign transactions.");
      setWallet(w);
      setAccount(match);
    } catch (e) {
      setWallet(undefined);
      setAccount(undefined);
      setError(e instanceof Error ? e.message : "Connection canceled or network unsupported.");
    } finally {
      setBusy(false);
    }
  }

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
          spend: result.delta.sink,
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
            : "Reconciled · Finalized transfer and fee recorded once in the devnet ledger.",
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
        Connect the wallet that matches this address. The wallet must sign the exact rehearsal bytes without
        changing them. One relay only. Devnet funds have no real value.
      </p>
      <p className="mb-3 break-all font-mono text-xs text-muted">{result.wallet}</p>
      {!account && (
        <div className="flex flex-wrap gap-2">
          {wallets.map((w) => (
            <button key={w.name} className={button} disabled={busy} onClick={() => connect(w)}>
              Connect {w.name}
            </button>
          ))}
          {!wallets.length && (
            <p className="text-xs text-ink-2">No wallet with solana:signTransaction on devnet detected.</p>
          )}
        </div>
      )}
      {account && !outcome && (
        <button className={button} disabled={busy} onClick={approve}>
          {busy ? "Approving…" : "Approve and relay once"}
        </button>
      )}
      {account && (
        <button
          className="ml-2 cursor-pointer text-sm text-brand underline"
          disabled={busy}
          onClick={() => {
            const features = wallet?.features as Features | undefined;
            void features?.["standard:disconnect"]?.disconnect().catch(() => undefined);
            setWallet(undefined);
            setAccount(undefined);
            setOutcome(undefined);
            setError("");
          }}
        >
          Disconnect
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
