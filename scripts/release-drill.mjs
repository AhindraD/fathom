// Outage and exposure drill. Run it with scripts/release-drill.sh, which puts it in a network namespace with only
// loopback, so every provider, the RPC node and the database are unreachable while the production build runs.
// The execution switches are also left off (no RPC URL, no Jupiter key). The drill checks that every route fails in a
// named, safe way (never 500, never a stack trace or a secret, never an invented number) and that nothing can sign or relay.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const { chromium } = createRequire(resolve(root, "apps/web/package.json"))("@playwright/test");
const port = 3190;
const base = `http://127.0.0.1:${port}`;
const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && detail ? `  [${detail}]` : ""}`);
};

const off = { SOLANA_RPC_URL: "", JUPITER_API_KEY: "", HELIUS_API_KEY: "", FMP_API_KEY: "", ALERTS_TICK_TOKEN: "", VAPID_SUBJECT: "" };
const server = spawn("pnpm", ["exec", "next", "start", "--port", String(port), "-H", "127.0.0.1"], {
  cwd: resolve(root, "apps/web"),
  env: { ...process.env, ...off, AUTH_RATE_PER_MINUTE: "1000" },
  stdio: "ignore",
  detached: true,
});
const stop = () => {
  try {
    process.kill(-server.pid, "SIGTERM");
  } catch {
    /* already gone */
  }
};
process.on("exit", stop);

async function waitUp() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(base + "/")).ok) return;
    } catch {
      /* not yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("server did not start");
}
await waitUp();

const LEAK = /(ECONNREFUSED|EAI_AGAIN|ENOTFOUND|getaddrinfo|ETIMEDOUT|node_modules|password authentication|AIza[0-9A-Za-z_-]{10}|postgres(?:ql)?:\/\/|\bat\s[^\n]*\([^)]*:\d+:\d+\)|\.env\.local)/i;
const post = (path, body, headers = {}) =>
  fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json", Origin: base, ...headers }, body: JSON.stringify(body) });
const fetchRoute = async (method, path, body) => {
  const response = method === "GET" ? await fetch(base + path) : await post(path, body);
  return { status: response.status, text: await response.text() };
};

const ROUTES = [
  "alerts", "alerts/check", "alerts/tick", "approve", "auth/challenge", "auth/logout", "auth/session", "auth/verify", "balances", "inspect", "ledger",
  "markets/chart", "markets", "onchain/trending", "paper/prices", "paper", "phoenix/account", "push/key", "push/status", "push/subscribe", "push/test", "quote",
  "reconcile", "rehearse", "reports/summary", "research/nvidia", "research/perp", "research/tracker", "simulate/perp", "sol",
];
const wallet = "3LESzooUojjdCmGMyAdo2uWLDCHvgiLSsZoyU3Dm4L6H";

const leaks = [];
const crashes = [];
const slow = [];
for (const route of ROUTES) {
  for (const [method, body] of [["GET"], ["POST", {}], ["POST", { owner: wallet, address: wallet, network: "devnet", asset: "SOL", amount: "0.01" }]]) {
    const started = Date.now();
    const { status, text } = await fetchRoute(method, `/api/${route}`, body);
    if (Date.now() - started > 5000) slow.push(`${method} ${route} ${Date.now() - started} ms`);
    if (status >= 500 && status !== 502 && status !== 503) crashes.push(`${method} ${route} ${status}`);
    if (LEAK.test(text)) leaks.push(`${method} ${route}`);
  }
}
check(`${ROUTES.length} routes x 3 requests with every provider, the RPC node and the database unreachable: no 500`, crashes.length === 0, crashes.join(", "));
check("no response contained a stack trace, secret, connection string or provider error text", leaks.length === 0, leaks.join(", "));

check("every route answered within 5 seconds while its providers were unreachable", slow.length === 0, slow.join(", "));

const sol = JSON.parse((await fetchRoute("GET", "/api/sol")).text);
check("/api/sol reports no observation instead of inventing a price", sol.observation === null || sol.observation === undefined, JSON.stringify(sol).slice(0, 120));
for (const path of ["/api/markets", "/api/research/nvidia", "/api/research/tracker", "/api/research/perp"]) {
  const { status, text } = await fetchRoute("GET", path);
  check(`${path} is an explicit failure (${status})`, [400, 502, 503].includes(status) && !/"price":\s*[1-9]/.test(text), `${status}`);
}

// Execution switches off, and a crafted request cannot turn them on.
const craft = { network: "devnet", wallet, messageHash: "a".repeat(64), intentId: "a".repeat(64), wire: "AAAA", expires: Math.floor(Date.now() / 1000) + 60, signature: "A".repeat(88) };
for (const [label, body] of [
  ["devnet approve with a crafted body", craft],
  ["mainnet approve", { ...craft, network: "mainnet" }],
  ["approve claiming to come from paper trading", { ...craft, action: "paper" }],
]) {
  const { status, text } = await fetchRoute("POST", "/api/approve", body);
  check(`/api/approve refuses: ${label} (${status})`, status !== 200 && !/signature"\s*:\s*"[1-9A-HJ-NP-Za-km-z]{80,}/.test(text), `${status}`);
}
for (const [label, body] of [
  ["devnet SOL sale", { network: "devnet", wallet, asset: "SOL", side: "sell", amount: "0.01" }],
  ["mainnet", { network: "mainnet", wallet, asset: "SOL", side: "sell", amount: "0.01" }],
]) {
  const { status, text } = await fetchRoute("POST", "/api/rehearse", body);
  check(`/api/rehearse offers no signable transaction: ${label} (${status})`, status !== 200 || !/"signingEnabled"\s*:\s*true/.test(text), `${status}`);
}
check("/api/quote returns no quote", (await fetchRoute("GET", "/api/quote?asset=SOL&amount=0.01")).status !== 200);
check("/api/alerts/tick is disabled without its token", (await post("/api/alerts/tick", {}, { Authorization: "Bearer x".repeat(8) })).status === 503);
check("/api/push/key is off without VAPID_SUBJECT", (await fetch(base + "/api/push/key")).status === 503);
const paper = await post("/api/paper", { action: "approve", wire: "AAAA", signature: "x", network: "devnet" });
check(`/api/paper cannot be used to sign or submit (${paper.status})`, paper.status !== 200);

const now = new Date().toISOString();
const report = {
  v: 1, title: "t", createdAt: now, limitations: [],
  evidence: [{ id: "sol-usd", label: "SOL", value: 140.12, unit: "USD", source: "coingecko", observedAt: now, visibility: "public" }],
  claims: [{ id: "c", text: "SOL traded at 140.12 USD.", evidence: ["sol-usd"] }],
};
const summary = await post("/api/reports/summary", { report });
check(`a summary with the model unreachable is 502 and carries no text (${summary.status})`, summary.status === 502 && !/sentences/.test(await summary.text()), `${summary.status}`);

// Pages render a safe shell, and the pages that read providers say what is missing.
const pages = ["/", "/discover", "/research", "/portfolio", "/alerts", "/reports", "/simulator", "/trade"];
const browser = await chromium.launch();
const context = await browser.newContext();
const uncaught = [];
const bad = [];
const stated = [];
for (const path of pages) {
  const page = await context.newPage();
  page.on("pageerror", (error) => uncaught.push(`${path}: ${error.message.slice(0, 80)}`));
  const started = Date.now();
  const response = await page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 30_000 }).catch((error) => (console.log(`  ${path}: ${String(error).split("\n")[0].slice(0, 100)}`), null));
  console.log(`  ${path}: ${response?.status() ?? "no response"} in ${Date.now() - started} ms`);
  if (!response || response.status() !== 200) bad.push(`${path} status ${response?.status()}`);
  const loaded = await page.waitForLoadState("load", { timeout: 15_000 }).then(() => true, () => false);
  if (!loaded) bad.push(`${path} never fired its load event`);
  if (path === "/reports") {
    await page.getByRole("button", { name: "Build a report from current readings" }).click();
    await page.getByText("This report makes no claims.", { exact: true }).waitFor({ timeout: 15_000 }).catch(async () => {
      bad.push("/reports did not state that it makes no claims");
      console.log("  /reports text: " + (await page.locator("main").innerText()).replace(/\s+/g, " ").slice(380, 1200));
    });
  }
  if (path === "/discover" || path === "/research") await page.waitForTimeout(2500);
  const text = await page.locator("body").innerText();
  if (/Application error|NaN|undefined|\[object Object\]|Internal Server Error/.test(text)) bad.push(`${path} shows broken text`);
  if (/unavailable|not available|did not respond|could not|no claims|not configured|rate limit|nothing is shown|failed/i.test(text)) stated.push(path);
  await page.close();
}
await browser.close();
check(`${pages.length} pages render without an application error or broken text`, bad.length === 0, bad.join("; "));
check("no uncaught browser exceptions", uncaught.length === 0, uncaught.join("; "));
for (const path of ["/discover", "/research", "/reports"]) check(`${path} says what is unavailable`, stated.includes(path));

stop();
const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
