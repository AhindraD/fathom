import {test,expect} from "@playwright/test";

test("lookup and wallet events isolate accounts without signing",async({page})=>{
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
  await page.addInitScript(()=>{
    const account=(address:string)=>({address,chains:["solana:devnet"]});
    let listener:(event:unknown)=>void=()=>{};
    const wallet={name:"Fixture",version:"1.0.0",chains:["solana:devnet"],accounts:[],features:{
      "standard:connect":{version:"1.0.0",connect:async()=>({accounts:[account("alpha")]})},
      "standard:events":{version:"1.0.0",on:(_:string,fn:typeof listener)=>{listener=fn;return ()=>{listener=()=>{};};}},
    }};
    window.addEventListener("wallet-standard:app-ready",event=>(event as CustomEvent).detail.register(wallet));
    window.addEventListener("fixture-switch",()=>listener({accounts:[account("beta")]}));
  });
  await page.route("**/api/balances",route=>{
    const {owner}=route.request().postDataJSON();
    return route.fulfill({json:{owner,sol:owner==="alpha"?"2":owner==="beta"?"3":"1",tokens:[]}});
  });
  await page.goto("/portfolio");
  await page.getByLabel("Public address").fill("public");
  await page.getByRole("button",{name:"Look up"}).click();
  await expect(page.getByText("1 SOL",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Connect Fixture"}).click();
  await expect(page.getByText("2 SOL",{exact:true})).toBeVisible();
  await page.evaluate(()=>{window.dispatchEvent(new Event("fixture-switch"));});
  await expect(page.getByText("3 SOL",{exact:true})).toBeVisible();
  await expect(page.getByText("2 SOL",{exact:true})).toHaveCount(0);
  await page.getByRole("button",{name:"Disconnect"}).click();
  await expect(page.getByText("3 SOL",{exact:true})).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const priced = {
  status: "priced", total: "155.50", cash: "45.50", solValue: "110.00", unpriced: 1,
  rows: [
    { symbol: "SOL", mint: null, amount: "2", price: 55, usd: "110.00", weight: "70.7", observedAt: "2026-12-16T02:59:00.000Z", note: null },
    { symbol: "USDC", mint: USDC, amount: "45.5", price: 1, usd: "45.50", weight: "29.3", observedAt: "2026-12-16T02:58:00.000Z", note: null },
    { symbol: null, mint: "MemeMint11111111111111111111111111111111", amount: "9000", price: null, usd: null, weight: null, observedAt: null, note: "No market price" },
  ],
};

test("mainnet holdings are marked to market, unpriced tokens are excluded and the stress test starts from them", async ({ page }) => {
  await page.route("**/api/balances", (route) => {
    const { owner } = route.request().postDataJSON();
    return route.fulfill({ json: { owner, sol: "2", tokens: [], valuation: priced } });
  });
  await page.goto("/portfolio");
  await page.getByLabel("Public address").fill("whale");
  await page.getByRole("button", { name: "Look up" }).click();
  const value = page.getByRole("region", { name: "Portfolio value" });
  await expect(value).toContainText("$155.50");
  await expect(value).toContainText("1 holding not priced and excluded");
  await expect(value.getByRole("row", { name: /Meme/ })).toHaveCount(0);
  await value.getByText("1 token without a market price").click();
  await expect(value.getByText(/MemeMint.*No market price/)).toBeVisible();
  await expect(value.getByRole("row", { name: /SOL/ })).toContainText("70.7%");
  await expect(value.getByLabel("SOL held · USD")).toHaveValue("110");
  await expect(value.getByLabel("Cash · USD")).toHaveValue("45.5");
});

test("a pricing outage and devnet both say so instead of showing values", async ({ page }) => {
  await page.route("**/api/balances", (route) => {
    const { owner } = route.request().postDataJSON();
    const valuation = owner === "dev"
      ? { status: "no-market", reason: "Devnet assets have no market value." }
      : { status: "unavailable", reason: "CoinGecko prices are unavailable right now. Balances are still shown." };
    return route.fulfill({ json: { owner, sol: "2", tokens: [], valuation } });
  });
  await page.goto("/portfolio");
  await page.getByLabel("Public address").fill("main");
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page.getByRole("status").filter({ hasText: "CoinGecko prices are unavailable" })).toBeVisible();
  await expect(page.getByText("2 SOL", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Portfolio value" })).toHaveCount(0);
  await page.getByLabel("Network", { exact: true }).selectOption("devnet");
  await page.getByLabel("Public address").fill("dev");
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page.getByRole("status").filter({ hasText: "no market value" })).toBeVisible();
});

test("latest devnet activity is linked to the right account and cleared on network change",async({page})=>{
  await page.route("**/api/balances",route=>{
    const {owner,view}=route.request().postDataJSON();
    return route.fulfill({json:view==="receipt"?{owner,net:"+3",before:"0",after:"3",slot:"42",
      failed:false,feeLamports:"11360",paidByOwner:false,signature:"fixture"}:{owner,sol:"3",tokens:[]}});
  });
  await page.goto("/portfolio");
  await page.getByLabel("Network",{exact:true}).selectOption("devnet");
  await page.getByLabel("Public address").fill("alice");
  await page.getByRole("button",{name:"Look up"}).click();
  await page.getByText("Check latest finalized transaction").press("Enter");
  await expect(page.getByText("+3 SOL net")).toBeVisible();
  await expect(page.getByText(/Paid by another account/)).toBeVisible();
  await expect(page.getByRole("link",{name:"View on Solana Explorer"})).toHaveAttribute("href",/cluster=devnet/);
  await page.getByLabel("Network",{exact:true}).selectOption("mainnet");
  await expect(page.getByText("+3 SOL net")).toHaveCount(0);
});
