import { chromium, devices } from "@playwright/test";
import { resolve } from "node:path";

const out = resolve("../../docs/assets");
const base = process.env.FATHOM_URL || "https://fathom-app-alpha.vercel.app";
const phone = devices["Pixel 7"];

const browser = await chromium.launch();
const context = await browser.newContext({
  ...phone,
  colorScheme: "dark",
});
const page = await context.newPage();

await page.goto(base + "/", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: resolve(out, "mobile-landing.png"), fullPage: false });

await page.goto(base + "/trade", { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(1000);
const getQuote = page.getByRole("button", { name: "Get quote" });
if (await getQuote.isVisible().catch(() => false)) {
  await getQuote.click().catch(() => undefined);
  await page.waitForTimeout(3000);
}
await page.screenshot({ path: resolve(out, "mobile-trade.png"), fullPage: false });

await browser.close();
console.log("wrote", resolve(out, "mobile-landing.png"), "and", resolve(out, "mobile-trade.png"));
