// Background alert checks. Calls the app's tick endpoint on an interval so alerts fire while no browser is open.
// Needs ALERTS_TICK_TOKEN (at least 32 characters) in the environment or .env.local. The token is never printed.
// Usage: node scripts/alerts-worker.mjs [--once]
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const file = resolve(import.meta.dirname, "../.env.local");
if (!process.env.ALERTS_TICK_TOKEN && existsSync(file)) process.loadEnvFile(file);
const token = process.env.ALERTS_TICK_TOKEN?.trim();
const base = (process.env.FATHOM_URL ?? "http://localhost:3000").replace(/\/$/, "");
const interval = Math.max(15_000, Number(process.env.ALERTS_INTERVAL_MS ?? 60_000));
const once = process.argv.includes("--once");

if (!token || token.length < 32) {
  console.error("ALERTS_TICK_TOKEN is missing or shorter than 32 characters. Set it in .env.local and in the app's environment.");
  process.exit(1);
}

async function tick() {
  const started = new Date().toISOString();
  try {
    const response = await fetch(`${base}/api/alerts/tick`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(30_000),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      console.error(`${started} tick failed: HTTP ${response.status} ${body?.error ?? ""}`.trim());
      return false;
    }
    console.log(`${started} owners=${body.owners} changed=${body.changed} events=${body.events} conflicts=${body.conflicts} readings=${body.readings}`);
    return true;
  } catch (error) {
    console.error(`${started} tick failed: ${error instanceof Error ? error.name : "error"}`);
    return false;
  }
}

if (once) process.exit((await tick()) ? 0 : 1);
for (;;) {
  await tick();
  await new Promise((done) => setTimeout(done, interval));
}
