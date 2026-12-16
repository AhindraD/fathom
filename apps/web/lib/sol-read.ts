import { configuredSolReader } from "@fathom/markets";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

let reader: ReturnType<typeof configuredSolReader> | undefined;

/** The shared SOL/USD read behind `/api/sol` and the server side alert checks. */
export async function readSol() {
  if (reader === undefined) {
    const file = resolve(process.cwd(), "../../.env.local");
    if (!process.env.COINGECKO_API_KEY && existsSync(file)) process.loadEnvFile(file);
    reader = configuredSolReader(process.env, fetch, Date.now);
  }
  return reader ? await reader() : { observation: null, reason: "unconfigured" as const };
}
