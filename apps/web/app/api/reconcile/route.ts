import { FEE_CAP, REHEARSAL_SINK } from "@fathom/execution/spot-route";
import { attemptStore } from "@fathom/portfolio/attempts";
import { openLedger } from "@fathom/portfolio/ledger";
import { isAddress, readOrcaEvidence, readSinkEvidence } from "@fathom/solana";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { DEVUSDC_MINT } from "@fathom/execution/orca";
import { openDevnet } from "@fathom/execution/devnet";
import { reconcileAttempt, reconcileOrcaAttempt } from "@/lib/reconcile";

let attempts: ReturnType<typeof attemptStore> | undefined;
let ledger: ReturnType<typeof openLedger> | undefined;
let available = 0;

function env() {
  const file = resolve(process.cwd(), "../../.env.local");
  if (existsSync(file)) process.loadEnvFile(file);
}

function reply(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}

/** Reconciles one submitted devnet attempt from finalized chain evidence into the devnet ledger. */
export async function POST(request: Request) {
  if (
    request.headers.get("content-type") !== "application/json" ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return reply(null, 403);
  const input = await request.json().catch(() => null);
  if (
    !input ||
    typeof input !== "object" ||
    typeof input.intentId !== "string" ||
    !/^[a-f0-9]{64}$/.test(input.intentId) ||
    typeof input.wallet !== "string" ||
    !isAddress(input.wallet) ||
    typeof input.messageHash !== "string" ||
    !/^[a-f0-9]{64}$/.test(input.messageHash) ||
    !Number.isSafeInteger(input.expires) ||
    typeof input.spend !== "string" ||
    !/^[1-9]\d{0,17}$/.test(input.spend) ||
    (input.route !== undefined && input.route !== "sink" && input.route !== "orca") ||
    (input.route === "orca" && (typeof input.minimum !== "string" || !/^[1-9]\d{0,17}$/.test(input.minimum))) ||
    (input.side !== undefined && input.side !== "sell" && input.side !== "buy")
  )
    return reply(null, 400);

  env();
  const rpcUrl = process.env.SOLANA_RPC_URL;
  const databaseUrl = process.env.DATABASE_URL;
  if (!rpcUrl || !databaseUrl) return reply(null, 503);
  if (Date.now() < available) return reply(null, 429);
  available = Date.now() + 2000;

  try {
    attempts ??= attemptStore(databaseUrl);
    ledger ??= openLedger(databaseUrl);
    const account = ledger.account("devnet", input.wallet);
    const store = attempts;
    const shared = {
      feeLimit: FEE_CAP,
      find: (intent: Parameters<typeof store.find>[0]) => store.find(intent),
      append: async (events: Parameters<typeof account.append>[0]) => (await account.append(events)).events.length,
      mark: async (id: string, status: "finalized" | "failed") => {
        await store.recover(id, async () => status);
      },
    };
    const result =
      input.route === "orca"
        ? await reconcileOrcaAttempt(
            {
              ...shared,
              rent: await (await openDevnet(rpcUrl)).tokenAccountRent(),
              readEvidence: (signature) => readOrcaEvidence(rpcUrl, input.wallet, DEVUSDC_MINT, signature),
            },
            input,
          )
        : await reconcileAttempt(
            {
              ...shared,
              sink: REHEARSAL_SINK,
              readEvidence: (signature) => readSinkEvidence(rpcUrl, input.wallet, REHEARSAL_SINK, signature),
            },
            input,
          );
    return reply({ ...result, network: "devnet" });
  } catch (e) {
    const message = e instanceof Error ? e.message : "";
    if (message === "Unknown attempt" || message === "No submitted signature") return reply({ error: message }, 404);
    if (
      message.includes("Unrelated") ||
      message.includes("mismatch") ||
      message.includes("Unexpected") ||
      message.includes("Invalid") ||
      message.includes("Devnet") ||
      message.includes("Conflicting")
    )
      return reply({ error: message }, 422);
    return reply(null, 502);
  }
}
