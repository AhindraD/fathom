import { verifyApproval } from "@fathom/execution/approval";
import { openDevnet } from "@fathom/execution/devnet";
import { attemptStore } from "@fathom/portfolio/attempts";
import { isAddress } from "@fathom/solana";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

let store: ReturnType<typeof attemptStore> | undefined;
let available = 0;

function env() {
  const file = resolve(process.cwd(), "../../.env.local");
  if (existsSync(file)) process.loadEnvFile(file);
}

function database() {
  env();
  if (!process.env.DATABASE_URL) throw Error("Database unavailable");
  if (!store) store = attemptStore(process.env.DATABASE_URL);
  return store;
}

function reply(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  if (
    request.headers.get("content-type") !== "application/json" ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return reply(null, 403);
  const input = await request.json().catch(() => null);
  if (!input || typeof input !== "object") return reply(null, 400);

  if (input.action === "recover") {
    if (typeof input.intentId !== "string" || !/^[a-f0-9]{64}$/.test(input.intentId)) return reply(null, 400);
    env();
    const rpcUrl = process.env.SOLANA_RPC_URL;
    if (!rpcUrl || !process.env.DATABASE_URL) return reply(null, 503);
    try {
      const db = database();
      const cluster = await openDevnet(rpcUrl);
      const row = await db.recover(input.intentId, (signature) => cluster.signatureStatus(signature));
      return reply(row ?? null);
    } catch {
      return reply(null, 502);
    }
  }

  if (
    input.network !== "devnet" ||
    typeof input.wallet !== "string" ||
    !isAddress(input.wallet) ||
    typeof input.messageHash !== "string" ||
    !/^[a-f0-9]{64}$/.test(input.messageHash) ||
    typeof input.intentId !== "string" ||
    input.intentId !== input.messageHash ||
    typeof input.wire !== "string" ||
    !Number.isSafeInteger(input.expires) ||
    typeof input.lastValidBlockHeight !== "string" ||
    !/^\d+$/.test(input.lastValidBlockHeight)
  )
    return reply(null, 400);

  env();
  const rpcUrl = process.env.SOLANA_RPC_URL;
  if (!rpcUrl || !process.env.DATABASE_URL) return reply(null, 503);
  if (Date.now() < available) return reply(null, 429);
  available = Date.now() + 2000;

  let wire: Uint8Array;
  try {
    wire = Uint8Array.from(Buffer.from(input.wire, "base64"));
  } catch {
    return reply(null, 400);
  }
  if (wire.length === 0 || wire.length > 1232) return reply(null, 400);

  try {
    const cluster = await openDevnet(rpcUrl);
    let height = await cluster.height();
    const review = {
      network: "devnet" as const,
      wallet: input.wallet,
      messageHash: input.messageHash,
      expires: input.expires,
      lastHeight: BigInt(input.lastValidBlockHeight),
    };
    const approval = await verifyApproval(wire, review, () => ({
      network: "devnet" as const,
      wallet: input.wallet,
      messageHash: input.messageHash,
      now: Date.now(),
      height,
    }));
    const db = database();
    const intent = {
      id: input.intentId,
      network: "devnet" as const,
      wallet: input.wallet,
      messageHash: input.messageHash,
      expires: input.expires,
    };
    const row = await db.submit(
      intent,
      {
        signature: approval.signature,
        relay: async () => {
          height = await cluster.height();
          await approval.deliver((bytes) => cluster.send(bytes));
        },
      },
      intent,
      () => Date.now(),
    );
    return reply({
      status: row?.status ?? "failed",
      signature: row?.signature ?? null,
      intentId: input.intentId,
      network: "devnet",
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "";
    if (
      message.includes("Devnet") ||
      message.includes("Invalid approval") ||
      message.includes("Review") ||
      message.includes("Oversized") ||
      message.includes("Unexpected cluster")
    )
      return reply({ error: message }, 422);
    if (message.includes("conflict") || message.includes("Attempt conflict"))
      return reply({ error: message }, 409);
    return reply(null, 502);
  }
}
