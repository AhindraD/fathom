import { configuredSolReader } from "@fathom/markets";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

export const dynamic = "force-dynamic";
let reader: ReturnType<typeof configuredSolReader> | undefined;

export async function GET() {
  if (reader === undefined) {
    const file = resolve(process.cwd(), "../../.env.local");
    if (!process.env.COINGECKO_API_KEY && existsSync(file)) process.loadEnvFile(file);
    reader = configuredSolReader(process.env, fetch, Date.now);
  }
  const result = reader ? await reader() : { observation: null, reason: "unconfigured" };
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
