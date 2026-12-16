import { generateKeyPairSync, sign } from "node:crypto";
import type { Page } from "@playwright/test";

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function base58(bytes: Uint8Array): string {
  let n = BigInt("0x" + Buffer.from(bytes).toString("hex"));
  let out = "";
  while (n > 0n) {
    out = ALPHABET[Number(n % 58n)] + out;
    n /= 58n;
  }
  for (const byte of bytes) {
    if (byte !== 0) break;
    out = "1" + out;
  }
  return out;
}

/** A real ed25519 key held by the test process, so the server verifies a genuine signature. The browser wallet around it is a stand-in. */
export function newIdentity() {
  const { publicKey, privateKey } = generateKeyPair();
  const raw = publicKey.export({ format: "der", type: "spki" }).subarray(-32);
  return {
    address: base58(raw),
    signBase64: (text: string) => sign(null, Buffer.from(text), privateKey).toString("base64"),
  };
}
export type Identity = ReturnType<typeof newIdentity>;

function generateKeyPair() {
  return generateKeyPairSync("ed25519");
}

/** Registers a wallet-standard wallet that signs messages with the identity and records every text it was asked to sign. */
export async function installWallet(page: Page, identity: Identity, asked: string[] = []) {
  await page.exposeFunction("__fathomSign", (textBase64: string) => {
    const text = Buffer.from(textBase64, "base64").toString("utf8");
    asked.push(text);
    return identity.signBase64(text);
  });
  await page.addInitScript(({ address }) => {
    const icon = "data:image/svg+xml;base64," + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#0af"/></svg>');
    window.addEventListener("wallet-standard:app-ready", (event) => {
      (event as CustomEvent).detail.register({
        name: "Mock",
        icon,
        version: "1.0.0",
        chains: ["solana:mainnet"],
        accounts: [],
        features: {
          "standard:connect": {
            version: "1.0.0",
            connect: async () => ({ accounts: [{ address, publicKey: new Uint8Array(32), chains: ["solana:mainnet"], features: ["solana:signMessage"] }] }),
          },
          "standard:events": { version: "1.0.0", on: () => () => undefined },
          "solana:signMessage": {
            version: "1.0.0",
            signMessage: async (...inputs: { message: Uint8Array }[]) => {
              const message = inputs[0].message;
              const text = btoa(String.fromCharCode(...message));
              const signature = Uint8Array.from(atob(await (window as unknown as { __fathomSign: (t: string) => Promise<string> }).__fathomSign(text)), (c) => c.charCodeAt(0));
              return [{ signedMessage: message, signature }];
            },
          },
        },
      });
    });
  }, { address: identity.address });
}
