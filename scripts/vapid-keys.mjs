import { createECDH } from "node:crypto";

// Prints a fresh VAPID key pair for .env.local. Run it in your own terminal; do not paste the private key anywhere else.
const ecdh = createECDH("prime256v1");
ecdh.generateKeys();
const privateKey = Buffer.from(ecdh.getPrivateKey().toString("hex").padStart(64, "0"), "hex").toString("base64url");
console.log(`VAPID_PUBLIC_KEY=${ecdh.getPublicKey().toString("base64url")}`);
console.log(`VAPID_PRIVATE_KEY=${privateKey}`);
