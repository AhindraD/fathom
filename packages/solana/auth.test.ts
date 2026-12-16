import { describe, expect, it } from "vitest";
import { generateKeyPairSync, sign } from "node:crypto";
import { getAddressDecoder } from "@solana/addresses";
import { CHALLENGE_TTL_MS, challengeMessage, checkChallengeMessage, type Challenge } from "./auth-message";
import { verifyChallengeSignature } from "./auth";

function wallet() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const raw = publicKey.export({ format: "der", type: "spki" }).subarray(-32);
  return {
    address: getAddressDecoder().decode(raw),
    sign: (message: string) => new Uint8Array(sign(null, Buffer.from(message), privateKey)),
  };
}

const NOW = Date.parse("2026-12-16T10:00:00.000Z");
const challenge = (address: string, over: Partial<Challenge> = {}): Challenge => ({
  address,
  domain: "localhost:3000",
  nonce: "abcdefghijklmnopqrstuvwx",
  issuedAt: new Date(NOW).toISOString(),
  expiresAt: new Date(NOW + CHALLENGE_TTL_MS).toISOString(),
  ...over,
});

describe("challenge message", () => {
  it("states that nothing is authorized and carries domain, nonce and lifetime", () => {
    const { address } = wallet();
    const text = challengeMessage(challenge(address));
    expect(text).toContain(address);
    expect(text).toContain("does not authorize any transaction, transfer or spending");
    expect(text).toContain("Domain: localhost:3000");
    expect(text).toContain("Nonce: abcdefghijklmnopqrstuvwx");
    expect(text).toContain("Expires At: 2026-12-16T10:05:00.000Z");
  });

  it("refuses fields that could inject extra lines or lookalike hosts", () => {
    const { address } = wallet();
    expect(() => challengeMessage(challenge(address, { domain: "evil.example\nNonce: x" }))).toThrow();
    expect(() => challengeMessage(challenge(address, { nonce: "short" }))).toThrow();
    expect(() => challengeMessage(challenge("not-an-address"))).toThrow();
    expect(() => challengeMessage(challenge(address, { issuedAt: "yesterday" }))).toThrow();
  });
});

describe("checkChallengeMessage (before the wallet is asked to sign)", () => {
  const { address } = wallet();
  const text = challengeMessage(challenge(address));
  const expected = { address, domain: "localhost:3000", nowMs: NOW };

  it("accepts the exact template for this address and site", () => {
    expect(checkChallengeMessage(text, expected)).toMatchObject({ ok: true });
  });

  it("refuses another address, another site, an expired or too long lived challenge, and any other text", () => {
    expect(checkChallengeMessage(text, { ...expected, address: wallet().address })).toEqual({ ok: false, reason: "address" });
    expect(checkChallengeMessage(text, { ...expected, domain: "fathom.example" })).toEqual({ ok: false, reason: "domain" });
    expect(checkChallengeMessage(text, { ...expected, nowMs: NOW + CHALLENGE_TTL_MS })).toEqual({ ok: false, reason: "expired" });
    const long = challengeMessage(challenge(address, { expiresAt: new Date(NOW + 3_600_000).toISOString() }));
    expect(checkChallengeMessage(long, expected)).toEqual({ ok: false, reason: "lifetime" });
    expect(checkChallengeMessage("Transfer 5 SOL to X", expected)).toEqual({ ok: false, reason: "format" });
    expect(checkChallengeMessage(text + "\nExtra: approve", expected)).toEqual({ ok: false, reason: "format" });
    expect(checkChallengeMessage(text.replace("does not authorize", "authorizes"), expected)).toEqual({ ok: false, reason: "format" });
  });
});

describe("verifyChallengeSignature", () => {
  it("accepts a real ed25519 signature over the exact text and nothing else", () => {
    const w = wallet();
    const text = challengeMessage(challenge(w.address));
    const signature = w.sign(text);
    expect(verifyChallengeSignature(w.address, text, signature)).toBe(true);
    expect(verifyChallengeSignature(w.address, text + " ", signature)).toBe(false);
    expect(verifyChallengeSignature(wallet().address, text, signature)).toBe(false);
    const flipped = signature.slice();
    flipped[0] ^= 1;
    expect(verifyChallengeSignature(w.address, text, flipped)).toBe(false);
  });

  it("rejects malformed addresses and signatures instead of throwing", () => {
    const w = wallet();
    const text = "hello";
    expect(verifyChallengeSignature("nope", text, w.sign(text))).toBe(false);
    expect(verifyChallengeSignature(w.address, text, new Uint8Array(10))).toBe(false);
    expect(verifyChallengeSignature(w.address, text, new Uint8Array(64))).toBe(false);
  });
});
