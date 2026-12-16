// Read-only CoinGecko capability probe. Prints status, shape and tiny samples. Never prints the key.
// Usage: node packages/markets/probe-coingecko.mjs <path-and-query> [...more]
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const file = resolve(import.meta.dirname, "../../.env.local");
if (existsSync(file)) process.loadEnvFile(file);
const key = process.env.COINGECKO_API_KEY?.trim();
const plan = (process.env.COINGECKO_API_PLAN ?? "").toLowerCase();
if (!key) throw Error("COINGECKO_API_KEY missing");
const demo = /demo|free/.test(plan) && !/analyst|pro|enterprise|lite|basic/.test(plan);
const host = demo ? "api" : "pro-api";
const header = demo ? "x-cg-demo-api-key" : "x-cg-pro-api-key";

function shape(v, depth = 0) {
  if (Array.isArray(v)) return `[${v.length}] ` + (v.length ? shape(v[0], depth + 1) : "");
  if (v && typeof v === "object") {
    if (depth > 2) return "{…}";
    return "{" + Object.entries(v).slice(0, 14).map(([k, x]) => `${k}:${shape(x, depth + 1)}`).join(", ") + "}";
  }
  return typeof v === "string" ? JSON.stringify(v.slice(0, 40)) : String(v);
}

for (const path of process.argv.slice(2)) {
  const res = await fetch(`https://${host}.coingecko.com/api/v3${path}`, { headers: { [header]: key } });
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text.slice(0, 120); }
  console.log(`\n${res.status} ${path}\n  ${shape(body).slice(0, 900)}`);
}
