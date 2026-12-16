import { isAddress } from "@solana/addresses";

/** Sign-in challenge shown to the wallet. It never describes a transaction and cannot be mistaken for one. */
export const CHALLENGE_TTL_MS = 5 * 60_000;

export type Challenge = { address: string; domain: string; nonce: string; issuedAt: string; expiresAt: string };

const NONCE = /^[A-Za-z0-9_-]{16,64}$/;
const DOMAIN = /^[A-Za-z0-9.-]+(:\d{1,5})?$/;
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

function assertFields(c: Challenge) {
  if (!isAddress(c.address) || !NONCE.test(c.nonce) || !DOMAIN.test(c.domain) || !STAMP.test(c.issuedAt) || !STAMP.test(c.expiresAt)) {
    throw new Error("Invalid challenge fields");
  }
}

export function challengeMessage(c: Challenge): string {
  assertFields(c);
  return [
    "Fathom wants you to sign in with your Solana account:",
    c.address,
    "",
    "Sign in to manage your alerts. This does not authorize any transaction, transfer or spending.",
    "",
    `Domain: ${c.domain}`,
    `Nonce: ${c.nonce}`,
    `Issued At: ${c.issuedAt}`,
    `Expires At: ${c.expiresAt}`,
  ].join("\n");
}

export type MessageCheck = { ok: true; challenge: Challenge } | { ok: false; reason: "format" | "address" | "domain" | "expired" | "lifetime" };

/**
 * Re-reads a challenge before signing. Anything that does not match the exact template, the connected address,
 * this site and a short lifetime is refused, so a hostile server cannot get a different text signed.
 */
export function checkChallengeMessage(message: string, expected: { address: string; domain: string; nowMs: number }): MessageCheck {
  const match = /^Fathom wants you to sign in with your Solana account:\n([1-9A-HJ-NP-Za-km-z]{32,44})\n\nSign in to manage your alerts\. This does not authorize any transaction, transfer or spending\.\n\nDomain: (\S+)\nNonce: (\S+)\nIssued At: (\S+)\nExpires At: (\S+)$/.exec(message);
  if (!match) return { ok: false, reason: "format" };
  const challenge: Challenge = { address: match[1], domain: match[2], nonce: match[3], issuedAt: match[4], expiresAt: match[5] };
  try {
    if (challengeMessage(challenge) !== message) return { ok: false, reason: "format" };
  } catch {
    return { ok: false, reason: "format" };
  }
  if (challenge.address !== expected.address) return { ok: false, reason: "address" };
  if (challenge.domain !== expected.domain) return { ok: false, reason: "domain" };
  const issued = Date.parse(challenge.issuedAt);
  const expires = Date.parse(challenge.expiresAt);
  if (expires <= expected.nowMs) return { ok: false, reason: "expired" };
  if (expires - issued > CHALLENGE_TTL_MS || issued > expected.nowMs + 60_000) return { ok: false, reason: "lifetime" };
  return { ok: true, challenge };
}
