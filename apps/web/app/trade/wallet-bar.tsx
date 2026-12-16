"use client";

import { useCallback, useEffect, useState } from "react";
import { getWallets } from "@wallet-standard/app";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import type {
  StandardConnectFeature,
  StandardDisconnectFeature,
  StandardEventsFeature,
} from "@wallet-standard/features";

import { WalletIcon } from "@/components/wallet-icon";

export const CHAIN = "solana:devnet" as const;

export type SignFeature = {
  "solana:signTransaction": {
    supportedTransactionVersions: readonly ("legacy" | 0 | 1)[];
    signTransaction: (
      ...inputs: readonly { account: WalletAccount; transaction: Uint8Array; chain: "solana:devnet" }[]
    ) => Promise<readonly { signedTransaction: Uint8Array }[]>;
  };
};
export type Features = StandardConnectFeature & StandardEventsFeature & Partial<StandardDisconnectFeature> & Partial<SignFeature>;
export type Session = { wallet: Wallet; account: WalletAccount };

const button =
  "inline-flex cursor-pointer items-center gap-2 rounded-lg bg-brand px-4 py-3 text-sm font-semibold text-canvas disabled:opacity-50";
const short = (address: string) => address.slice(0, 4) + "…" + address.slice(-4);

/** One devnet wallet connection for the whole Trade page, so the address, rehearsal and approval always agree. */
export function useTradeWallet() {
  const [wallets, setWallets] = useState<readonly Wallet[]>([]);
  const [session, setSession] = useState<Session>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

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

  const wallet = session?.wallet;
  useEffect(() => {
    if (!wallet) return;
    const features = wallet.features as Features;
    return features["standard:events"]?.on("change", ({ accounts, chains }) => {
      if (!accounts && !chains) return;
      const next = (accounts ?? wallet.accounts).find((a) => a.chains.includes(CHAIN));
      if (!next || (chains && !chains.includes(CHAIN))) {
        setSession(undefined);
        setError("Account disconnected or network changed. Connect again.");
      } else setSession({ wallet, account: next });
    });
  }, [wallet]);

  const connect = useCallback(async (w: Wallet) => {
    setError("");
    setBusy(true);
    try {
      const { accounts } = await (w.features as Features)["standard:connect"].connect();
      const account = accounts.find(
        (a) => a.chains.includes(CHAIN) && (!a.features?.length || a.features.includes("solana:signTransaction")),
      );
      if (!account) throw Error("This wallet has no devnet account that can sign. Switch it to devnet or testnet mode and try again.");
      setSession({ wallet: w, account });
    } catch (e) {
      setSession(undefined);
      setError(e instanceof Error ? e.message : "Connection canceled.");
    } finally {
      setBusy(false);
    }
  }, []);

  const disconnect = useCallback(() => {
    const features = session?.wallet.features as Features | undefined;
    void features?.["standard:disconnect"]?.disconnect().catch(() => undefined);
    setSession(undefined);
    setError("");
  }, [session]);

  return { wallets, session, busy, error, connect, disconnect };
}

export type TradeWallet = ReturnType<typeof useTradeWallet>;

export function WalletBar({ w }: { w: TradeWallet }) {
  return (
    <section aria-label="Wallet" className="my-6 rounded-2xl border border-line bg-surface p-5">
      <h2 className="text-lg font-semibold">Wallet</h2>
      {w.session ? (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <span className="inline-flex items-center gap-2 rounded-lg bg-field px-3 py-2">
            <WalletIcon wallet={w.session.wallet} size={20} />
            <span className="font-semibold">{w.session.wallet.name}</span> · Devnet ·{" "}
            <span className="font-mono" title={w.session.account.address}>
              {short(w.session.account.address)}
            </span>
          </span>
          <button className="cursor-pointer text-brand underline" onClick={w.disconnect}>
            Disconnect
          </button>
        </div>
      ) : (
        <>
          <p className="mt-2 text-sm text-ink-2">
            Connect a Solana wallet to place the devnet order. Your address fills in below and you approve the exact
            transaction in the wallet. Fathom never sees a key or seed phrase.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {w.wallets.map((wallet) => (
              <button key={wallet.name} className={button} disabled={w.busy} onClick={() => w.connect(wallet)}>
                <WalletIcon wallet={wallet} />
                {w.busy ? "Connecting…" : `Connect ${wallet.name}`}
              </button>
            ))}
          </div>
          {!w.wallets.length && (
            <p className="mt-2 text-sm text-ink-2">
              No Solana wallet was found in this browser. Open Fathom in a browser with a wallet extension such as
              Phantom, Solflare or Backpack, switch the wallet to devnet or testnet mode, and reload. The embedded
              preview browsers have no extensions. You can still rehearse by pasting a devnet address, but nothing can
              be signed without a wallet.
            </p>
          )}
        </>
      )}
      {w.error && (
        <p role="alert" className="mt-3 text-sm">
          {w.error}
        </p>
      )}
      <p className="mt-3 text-xs text-muted">
        The order that can be placed is a devnet SOL to devUSDC swap, or devUSDC back to SOL, on one pinned Orca pool. Jupiter quotes are
        indicative mainnet references and mainnet execution is out of scope.
      </p>
    </section>
  );
}
