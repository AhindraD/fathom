import { getAddressEncoder, isAddress, type Address } from "@solana/addresses";
import { createPublicKey, verify } from "node:crypto";

const SPKI_ED25519_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

/** Verifies an ed25519 wallet signature over the exact challenge text. Returns false for anything malformed. */
export function verifyChallengeSignature(address: string, message: string, signature: Uint8Array): boolean {
  if (!isAddress(address) || signature.length !== 64) return false;
  try {
    const key = createPublicKey({
      key: Buffer.concat([SPKI_ED25519_PREFIX, Buffer.from(getAddressEncoder().encode(address as Address))]),
      format: "der",
      type: "spki",
    });
    return verify(null, Buffer.from(message, "utf8"), key, signature);
  } catch {
    return false;
  }
}
