"use client";

import { useEffect, useState } from "react";
import { getWallets } from "@wallet-standard/app";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import type { StandardConnectFeature } from "@wallet-standard/features";
import { checkChallengeMessage } from "@fathom/solana/auth-message";

type SignMessage = {
  "solana:signMessage": {
    signMessage: (...inputs: readonly { account: WalletAccount; message: Uint8Array }[]) => Promise<readonly { signedMessage: Uint8Array; signature: Uint8Array }[]>;
  };
};
type Features = StandardConnectFeature & Partial<SignMessage>;

/** Wallets that can sign a plain message. Signing a message is not signing a transaction and cannot move funds. */
export function useSignInWallets(): readonly Wallet[] {
  const [wallets, setWallets] = useState<readonly Wallet[]>([]);
  useEffect(() => {
    const registry = getWallets();
    const update = () =>
      setWallets(
        registry.get().filter((w) => {
          const features = w.features as Features;
          return w.chains.some((c) => c.startsWith("solana:")) && features["standard:connect"] && features["solana:signMessage"];
        }),
      );
    update();
    const off = [registry.on("register", update), registry.on("unregister", update)];
    return () => off.forEach((fn) => fn());
  }, []);
  return wallets;
}

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const post = (url: string, body: unknown) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });

const refusals: Record<string, string> = {
  format: "The sign-in text did not match what Fathom shows, so nothing was signed.",
  address: "The sign-in text named a different account, so nothing was signed.",
  domain: "The sign-in text named a different site, so nothing was signed.",
  expired: "The sign-in text had already expired, so nothing was signed.",
  lifetime: "The sign-in text lasted too long, so nothing was signed.",
};

/** Connects, asks the server for a challenge, checks its text, has the wallet sign it and exchanges the signature for a session. */
export async function signIn(wallet: Wallet): Promise<string> {
  const features = wallet.features as Features;
  const { accounts } = await features["standard:connect"].connect();
  const account = accounts.find((a) => a.chains.some((c) => c.startsWith("solana:")));
  const sign = features["solana:signMessage"]?.signMessage;
  if (!account || !sign) throw new Error("This wallet has no Solana account that can sign a message.");

  const challenge = await post("/api/auth/challenge", { address: account.address });
  if (!challenge.ok) throw new Error(challenge.status === 429 ? "Too many sign-in attempts. Wait a minute and try again." : "Sign-in is unavailable right now.");
  const { nonce, message } = (await challenge.json()) as { nonce: string; message: string };

  const check = checkChallengeMessage(message, { address: account.address, domain: location.host, nowMs: Date.now() });
  if (!check.ok) throw new Error(refusals[check.reason]);

  const bytes = new TextEncoder().encode(message);
  const [signed] = await sign({ account, message: bytes });
  if (!signed || new TextDecoder().decode(signed.signedMessage) !== message) throw new Error("The wallet signed different text, so the sign-in was refused.");

  const verified = await post("/api/auth/verify", { address: account.address, nonce, signature: toBase64(signed.signature) });
  if (!verified.ok) throw new Error(verified.status === 401 ? "The signature was not accepted. Try again." : "Sign-in is unavailable right now.");
  return account.address;
}
