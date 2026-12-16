// Captures the README screenshots from a running dev server (pnpm dev) with real provider keys.
// Usage: node scripts/capture-screenshots.mjs [--app http://localhost:3000] [--wallet <devnet address>]
// Two demo wallets (illustrative logos) are registered in the browser so the connect buttons can be shown.
// They cannot sign: no transaction is ever approved or sent by this script.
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

const icon = (from, to, mark) =>
  "data:image/svg+xml;base64," +
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="url(#g)"/><path d="${mark}" fill="#fff"/></svg>`,
  ).toString("base64");
const demoWallets = [
  { name: "Aurora", icon: icon("#14b8a6", "#0e7490", "M32 14 46 48H38L32 33 26 48H18Z") },
  { name: "Basalt", icon: icon("#f59e0b", "#b45309", "M18 18h18a10 10 0 0 1 0 14 10 10 0 0 1 0 14H18Z") },
];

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
  await page.waitForFunction(() => !/Loading/.test(document.body.innerText), undefined, { timeout: 60000 });
  await page.screenshot({ path: resolve(out, "desktop-research.png"), fullPage: true });
});

async function trade(page) {
  await page.goto(app + "/trade");
  await clean(page);
  await page.getByRole("button", { name: "Connect Aurora" }).waitFor();
  const section = page.getByRole("region", { name: "Wallet" });
  await section.screenshot({ path: resolve(out, "desktop-wallet-connect.png") });
  await page.getByRole("button", { name: "Connect Aurora" }).click();
  await page.getByRole("button", { name: "Get quote" }).click();
  await page.getByRole("region", { name: "Portfolio impact" }).waitFor({ timeout: 60000 });
  await page.getByRole("button", { name: "Rehearse unsigned review" }).click();
  await page.getByText(/Rehearsal simulated/).waitFor({ timeout: 60000 });
}
await session(narrow, async (page) => {
  await trade(page);
  await page.screenshot({ path: resolve(out, "desktop-trade.png"), fullPage: true });
});
await session({ ...devices["Pixel 7"] }, async (page) => {
  await trade(page);
  await page.screenshot({ path: resolve(out, "mobile-trade.png"), fullPage: true });
});

await session(narrow, async (page) => {
  await page.goto(app + "/portfolio");
  await clean(page);
  await page.getByLabel("Public address").fill(wallet);
  await page.getByRole("button", { name: "Look up" }).click();
  await page.getByRole("region", { name: "Devnet ledger" }).getByRole("listitem").first().waitFor({ timeout: 60000 });
  await page.screenshot({ path: resolve(out, "desktop-portfolio.png"), fullPage: true });
});

await browser.close();
console.log("captured to docs/assets");
