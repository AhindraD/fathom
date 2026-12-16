// Captures the README screenshots from a running dev server (pnpm dev) with real provider keys.
// Usage: node scripts/capture-screenshots.mjs [--app http://localhost:3000] [--wallet <devnet address>]
// Three stand-in wallets named Phantom, Solflare and Backpack are registered in the browser so the connect buttons show
// real names and logos (the icons come from the official @solana/wallet-adapter packages, see wallet-icons.json).
// They cannot sign: no transaction is ever approved or sent by this script.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const { chromium, devices } = createRequire(resolve(root, "apps/web/package.json"))("@playwright/test");
const arg = (name, fallback) => {
  const i = process.argv.indexOf("--" + name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const app = arg("app", "http://localhost:3000");
const wallet = arg("wallet", "3LESzooUojjdCmGMyAdo2uWLDCHvgiLSsZoyU3Dm4L6H");
const out = resolve(root, "docs/assets");

const icons = JSON.parse(readFileSync(resolve(import.meta.dirname, "wallet-icons.json"), "utf8"));
const demoWallets = Object.entries(icons).map(([name, icon]) => ({ name, icon }));

function installWallets({ wallets, address }) {
  const account = { address, chains: ["solana:devnet"], features: ["solana:signTransaction"], publicKey: new Uint8Array(32) };
  const make = ({ name, icon }) => ({
    name,
    icon,
    version: "1.0.0",
    chains: ["solana:devnet"],
    accounts: [],
    features: {
      "standard:connect": { version: "1.0.0", connect: async () => ({ accounts: [account] }) },
      "standard:disconnect": { version: "1.0.0", disconnect: async () => undefined },
      "standard:events": { version: "1.0.0", on: () => () => undefined },
      "solana:signTransaction": {
        version: "1.0.0",
        supportedTransactionVersions: ["legacy", 0],
        signTransaction: async () => {
          throw new Error("Demo wallet cannot sign");
        },
      },
    },
  });
  window.addEventListener("wallet-standard:app-ready", (event) => {
    for (const w of wallets) event.detail.register(make(w));
  });
}

const browser = await chromium.launch();
async function session(options, run) {
  const context = await browser.newContext({ ...options, reducedMotion: "reduce" });
  await context.addInitScript(installWallets, { wallets: demoWallets, address: wallet });
  const page = await context.newPage();
  try {
    await run(page);
  } finally {
    await context.close();
  }
}
const shot = (page, name, options = {}) => page.screenshot({ path: resolve(out, name), ...options });
const desktop = { viewport: { width: 1280, height: 860 } };
const narrow = { viewport: { width: 820, height: 900 } };
// Full page captures would repeat the sticky header, and the dev overlay badge is not part of the product.
const clean = (page) =>
  page.addStyleTag({ content: "header{position:static!important} nextjs-portal{display:none!important}" });

await session(desktop, async (page) => {
  await page.goto(app + "/discover");
  await clean(page);
  const heatmap = page.getByRole("region", { name: "Return heatmap" });
  await heatmap.waitFor({ timeout: 60000 });
  await page.getByRole("region", { name: "Trending on Solana right now" }).getByRole("row").nth(1).waitFor({ timeout: 60000 });
  await shot(page, "desktop-discover.png");
  const trending = page.getByRole("region", { name: "Trending on Solana right now" });
  await trending.scrollIntoViewIfNeeded();
  await shot(trending, "desktop-trending.png").catch(() => trending.screenshot({ path: resolve(out, "desktop-trending.png") }));
});

await session(desktop, async (page) => {
  await page.goto(app + "/research");
  await clean(page);
  await page.getByRole("heading", { level: 1 }).waitFor();
  await page.waitForFunction(() => !/Loading|Reading the mint|Reading the perpetual/.test(document.body.innerText), undefined, { timeout: 60000 });
  const cards = await page.getByRole("article").last().boundingBox();
  const width = page.viewportSize().width;
  await page.screenshot({ path: resolve(out, "desktop-research.png"), fullPage: true, clip: { x: 0, y: 0, width, height: Math.ceil(cards.y + cards.height + 24) } });
  await page.getByRole("region", { name: "Perpetual market" }).screenshot({ path: resolve(out, "desktop-research-perp.png") });
  await page.getByRole("region", { name: "Tracker verification" }).screenshot({ path: resolve(out, "desktop-research-tracker.png") });
  const sim = page.getByRole("region", { name: "Paper perpetual simulation" });
  await sim.getByLabel("Side").selectOption("short");
  await sim.getByLabel("Order size · USD").fill("2000");
  await sim.getByLabel("Collateral · USD").fill("300");
  await sim.getByRole("button", { name: "Simulate" }).click();
  const outcome = sim.locator('[role="status"], [role="alert"]').first();
  await outcome.waitFor({ timeout: 60000 });
  if ((await outcome.getAttribute("role")) === "alert") console.log("note: the live venue refused the simulation:", (await outcome.innerText()).slice(0, 120));
  await sim.screenshot({ path: resolve(out, "desktop-research-perp-sim.png") });
});

let portfolioHeight = 1165;
await session(narrow, async (page) => {
  await page.goto(app + "/portfolio");
  await clean(page);
  await page.getByLabel("Public address").fill(wallet);
  await page.getByRole("button", { name: "Look up" }).click();
  await page.getByRole("region", { name: "Devnet ledger" }).getByRole("listitem").first().waitFor({ timeout: 60000 });
  portfolioHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.screenshot({ path: resolve(out, "desktop-portfolio.png"), fullPage: true });
});

const mobileHeight = Math.round(2202 / devices["Pixel 7"].deviceScaleFactor);
async function trade(page, walletShot = false) {
  await page.goto(app + "/trade");
  await clean(page);
  await page.getByRole("button", { name: "Connect Phantom" }).waitFor();
  if (walletShot) await page.getByRole("region", { name: "Wallet" }).screenshot({ path: resolve(out, "desktop-wallet-connect.png") });
  await page.getByRole("button", { name: "Connect Phantom" }).click();
  await page.getByRole("button", { name: "Get quote" }).click();
  await page.getByRole("region", { name: "Portfolio impact" }).waitFor({ timeout: 60000 });
  await page.getByRole("button", { name: "Rehearse unsigned review" }).click();
  await page.getByText(/Rehearsal simulated/).waitFor({ timeout: 60000 });
}
await session(narrow, async (page) => {
  await trade(page, true);
  await page.screenshot({ path: resolve(out, "desktop-trade.png"), fullPage: true, clip: { x: 0, y: 0, width: 820, height: portfolioHeight } });
});
await session(narrow, async (page) => {
  await page.goto(app + "/trade");
  await clean(page);
  await page.getByRole("button", { name: "Connect Phantom" }).click();
  await page.getByRole("button", { name: "Buy SOL" }).click();
  await page.getByLabel("Spend USDC").fill("0.1");
  await page.getByRole("button", { name: "Get quote" }).click();
  await page.getByRole("region", { name: "Portfolio impact" }).waitFor({ timeout: 60000 });
  await page.getByRole("button", { name: "Rehearse unsigned review" }).click();
  await page.getByText(/Rehearsal simulated/).waitFor({ timeout: 60000 });
  await page.getByRole("region", { name: "Devnet rehearsal" }).screenshot({ path: resolve(out, "desktop-trade-buy.png") });
});
await session({ ...devices["Pixel 7"] }, async (page) => {
  await trade(page);
  await page.screenshot({ path: resolve(out, "mobile-trade.png"), fullPage: true, clip: { x: 0, y: 0, width: 412, height: mobileHeight } });
});

// The Phoenix account image uses synthetic values behind stubbed routes, so no real trader's account is published.
await session(narrow, async (page) => {
  const owner = "11111111111111111111111111111112";
  const account = {
    authority: owner, slot: 482070000, state: "cold", registered: true, omittedSubaccounts: 0, totalEquityUsd: 495.5,
    subaccounts: [{
      index: 1, equityUsd: 495.5, effectiveCollateralUsd: 500, withdrawableUsd: 350, unrealizedPnlUsd: -4.5, unsettledFundingUsd: 0.12,
      maintenanceMarginUsd: 120, initialMarginUsd: 240, bufferUsd: 380, usagePct: 24, riskState: "healthy", riskTier: "safe", omittedPositions: 0,
      positions: [
        { symbol: "SOL", side: "long", lots: 10000, contracts: 10, entryPriceUsd: 140.2, valueUsd: 1402, maintenanceMarginUsd: 45, liquidationPriceUsd: null },
        { symbol: "NVDA", side: "short", lots: 2500, contracts: 2.5, entryPriceUsd: 121.5, valueUsd: 300.5, maintenanceMarginUsd: 75, liquidationPriceUsd: 188.4 },
      ],
    }],
  };
  await page.route("**/api/balances", (route) =>
    route.fulfill({ json: { owner, sol: "2", tokens: [], valuation: { status: "no-market", reason: "Synthetic example." } } }));
  await page.route("**/api/phoenix/account", (route) => route.fulfill({ json: account }));
  await page.goto(app + "/portfolio");
  await clean(page);
  await page.getByLabel("Network", { exact: true }).selectOption("mainnet");
  await page.getByLabel("Public address").fill(owner);
  await page.getByRole("button", { name: "Look up" }).click();
  const panel = page.getByRole("region", { name: "Phoenix account" });
  await panel.getByRole("button", { name: "Check Phoenix account" }).click();
  await panel.getByRole("status").waitFor();
  await panel.screenshot({ path: resolve(out, "desktop-portfolio-phoenix.png") });
});

// The alerts image uses stubbed readings so a crossing can be shown on demand. The alerts themselves are only in browser storage.
await session(desktop, async (page) => {
  let sol = 142.1;
  await page.route("**/api/sol", (route) =>
    route.fulfill({ json: { observation: { value: String(sol), observedAt: new Date().toISOString(), quality: "fresh" } } }));
  await page.route("**/api/research/perp", (route) =>
    route.fulfill({ json: { health: { status: "fresh" }, market: { markPrice: 188.65, statsAt: new Date().toISOString() }, funding: { eightHourPct: 0.0021 } } }));
  await page.goto(app + "/alerts");
  await clean(page);
  const rules = page.getByRole("region", { name: "Alert rules" });
  const add = async (metric, direction, threshold) => {
    await rules.getByLabel("Reading").selectOption(metric);
    await rules.getByLabel("When it goes").selectOption(direction);
    await rules.getByLabel(/Threshold/).fill(threshold);
    await rules.getByRole("button", { name: "Add alert" }).click();
  };
  await add("sol-usd", "above", "150");
  await add("nvda-perp-mark", "below", "180");
  await add("nvda-perp-funding-8h", "above", "0.01");
  await page.getByRole("region", { name: "Latest readings" }).getByText("142.10 USD").waitFor();
  sol = 151.24;
  await page.getByRole("button", { name: "Check now" }).click();
  await page.getByRole("region", { name: "Alert inbox" }).getByRole("listitem").waitFor();
  await page.screenshot({ path: resolve(out, "desktop-alerts.png"), fullPage: true });
});

await browser.close();
console.log("captured to docs/assets");
