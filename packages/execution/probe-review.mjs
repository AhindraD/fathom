import { rehearse } from "./rehearse.ts";

try {
  const wallet = process.argv[2];
  if (!wallet) throw Error("wallet required");
  const result = await rehearse(wallet, "SOL", "0.01", "0.995", process.env.SOLANA_RPC_URL);
  if (result.status !== "simulated" || result.kind === "memo-rehearsal") throw Error(result.status);
  console.log("PASS unsigned devnet spot rehearsal", result.kind, "delta", result.delta?.wallet);
} catch (e) {
  console.log("FAIL", e instanceof Error ? e.message : "devnet simulation");
  process.exitCode = 1;
}
