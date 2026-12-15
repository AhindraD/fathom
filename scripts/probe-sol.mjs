// Manual opt-in only. Never emit headers, URLs, response bodies or credentials.
import { configuredSolReader } from "../packages/markets/index.ts";

const read = configuredSolReader(process.env, fetch, Date.now);
if (!read) {
  console.log("NOT RUN: missing or unsupported configuration");
  process.exitCode = 2;
} else {
  const result = await read();
  const ok = result.observation?.quality === "fresh";
  console.log(ok ? "PASS" : "FAIL", result.reason ?? "SOL/USD aggregate", result.observation?.delayMs ?? "unknown age");
  if (!ok) process.exitCode = 1;
}
