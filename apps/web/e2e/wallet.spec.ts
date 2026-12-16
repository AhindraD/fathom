import {test,expect} from "@playwright/test";

test.beforeEach(async({page})=>{
  await page.route("**/api/ledger",route=>route.fulfill({
    json:{owner:route.request().postDataJSON().owner,network:"devnet",events:[]}}));
});

test("connect buttons show each wallet's own logo and fall back to an initial for unsafe icons",async({page})=>{
  const svg="data:image/svg+xml;base64,"+Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#f0f"/></svg>').toString("base64");
  await page.addInitScript(({svg})=>{
    const make=(name:string,icon:string)=>({name,icon,version:"1.0.0",chains:["solana:devnet"],accounts:[],features:{
      "standard:connect":{version:"1.0.0",connect:async()=>({accounts:[{address:"alpha",chains:["solana:devnet"],features:["solana:signTransaction"]}]})},
      "standard:events":{version:"1.0.0",on:()=>()=>undefined},
      "solana:signTransaction":{version:"1.0.0",supportedTransactionVersions:["legacy",0],signTransaction:async()=>[]},
    }});
    window.addEventListener("wallet-standard:app-ready",event=>{
      (event as CustomEvent).detail.register(make("Pretty",svg));
      (event as CustomEvent).detail.register(make("Hostile","https://evil.example/logo.png"));
    });
  },{svg});
  const requests:string[]=[];
  page.on("request",r=>requests.push(r.url()));
  for(const path of ["/portfolio","/trade"]){
    await page.goto(path);
    const pretty=page.getByRole("button",{name:"Connect Pretty"});
    await expect(pretty.locator("img")).toHaveAttribute("src",svg);
    const hostile=page.getByRole("button",{name:"Connect Hostile"});
    await expect(hostile.locator("img")).toHaveCount(0);
    await expect(hostile).toContainText("H");
  }
  expect(requests.filter(u=>u.includes("evil.example"))).toEqual([]);
  await page.getByRole("button",{name:"Connect Pretty"}).click();
  await expect(page.getByRole("region",{name:"Wallet"}).locator("img")).toHaveAttribute("src",svg);
});

test("devnet ledger lists reconciled fills newest first and says when there are none",async({page})=>{
  const sig="2Q4Z4Mp9iqDNA7vHmGy2XFn51eFJ17WiFEUDLFdLCoMnXBo6y3Ptu1df8CNMhk4JzhEQBZEiPwCs3UHUMeRCw4As";
  const event=(signature:string,index:number,kind:string,delta:string,slot:number,asset="SOL")=>
    ({version:1,signature,index,slot,asset,kind,delta,usd:null});
  await page.route("**/api/balances",route=>route.fulfill({
    json:{owner:route.request().postDataJSON().owner,sol:"1",tokens:[],valuation:{status:"no-market",reason:"Devnet assets have no market value."}}}));
  await page.route("**/api/ledger",route=>{
    const {owner}=route.request().postDataJSON();
    return route.fulfill({json:{owner,network:"devnet",events:owner==="empty"?[]:[
      event("swapped",0,"swap","-10000000",400),event("swapped",1,"swap","223653",400,"devUSDC"),
      event("swapped",2,"fee","-5000",400),event("swapped",3,"rent","-754475",400),
      event(sig,0,"withdrawal","-10000000",300),event(sig,1,"fee","-5000",300),event("older",0,"fee","-5000",200)]}});
  });
  await page.goto("/portfolio");
  const ledger=page.getByRole("region",{name:"Devnet ledger"});
  await page.getByLabel("Public address").fill("empty");
  await page.getByRole("button",{name:"Look up"}).click();
  await expect(ledger).toContainText("No Fathom devnet fills for this address yet");
  await page.getByRole("button",{name:"Clear address"}).click();
  await page.getByLabel("Public address").fill("trader");
  await page.getByRole("button",{name:"Look up"}).click();
  const items=ledger.getByRole("listitem").filter({hasText:"Slot"});
  await expect(items).toHaveCount(3);
  await expect(items.first()).toContainText("Slot 400");
  await expect(items.first()).toContainText("-0.010759475 SOL net");
  await expect(items.first()).toContainText("Swapped-0.01 SOL");
  await expect(items.first()).toContainText("Received+0.223653 devUSDC");
  await expect(items.first()).toContainText("Token account rent-0.000754475 SOL");
  const sink=items.nth(1);
  await expect(sink).toContainText("Slot 300");
  await expect(sink).toContainText("-0.010005 SOL net");
  await expect(sink).toContainText("Spend to review sink-0.01 SOL");
  await expect(sink).toContainText("Network fee-0.000005 SOL");
  await expect(items.first().getByRole("link")).toHaveAttribute("href",/explorer\.solana\.com\/tx\/.*cluster=devnet/);
  await expect(items.last()).toContainText("Slot 200");
  await page.getByLabel("Network",{exact:true}).selectOption("mainnet");
  await expect(ledger).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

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

const phoenixAccount = (owner: string) => ({
  authority: owner,
  slot: 482070000,
  state: "cold",
  registered: true,
  omittedSubaccounts: 0,
  totalEquityUsd: 495.5,
  subaccounts: [{
    index: 1, equityUsd: 495.5, effectiveCollateralUsd: 500, withdrawableUsd: 350, unrealizedPnlUsd: -4.5,
    unsettledFundingUsd: 0.12, maintenanceMarginUsd: 120, initialMarginUsd: 240, bufferUsd: 380, usagePct: 24,
    riskState: "healthy", riskTier: "safe", omittedPositions: 0,
    positions: [
      { symbol: "NVDA", side: "short", lots: 2500, contracts: 2.5, entryPriceUsd: 121.5, valueUsd: 300.5, maintenanceMarginUsd: 75, liquidationPriceUsd: 188.4 },
      { symbol: "SOL", side: "long", lots: 10000, contracts: null, entryPriceUsd: 140.2, valueUsd: 1402, maintenanceMarginUsd: 45, liquidationPriceUsd: null },
    ],
  }],
});

test("the Phoenix account is mainnet only, read only and fetched only when asked", async ({ page }) => {
  const asked: string[] = [];
  await page.route("**/api/balances", (route) =>
    route.fulfill({ json: { owner: route.request().postDataJSON().owner, sol: "2", tokens: [], valuation: { status: "no-market", reason: "none" } } }));
  await page.route("**/api/phoenix/account", (route) => {
    const { owner } = route.request().postDataJSON();
    asked.push(owner);
    return route.fulfill({ json: owner === "newcomer" ? { ...phoenixAccount(owner), registered: false, state: "uninitialized", subaccounts: [], totalEquityUsd: 0 } : phoenixAccount(owner) });
  });
  await page.goto("/portfolio");
  await page.getByLabel("Public address").fill("trader");
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page.getByText("2 SOL", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Phoenix account" })).toHaveCount(0);

  await page.getByRole("button", { name: "Clear address" }).click();
  await page.getByLabel("Network", { exact: true }).selectOption("mainnet");
  await page.getByLabel("Public address").fill("trader");
  await page.getByRole("button", { name: "Look up" }).click();
  const panel = page.getByRole("region", { name: "Phoenix account" });
  await expect(panel).toContainText("sends this public address to Phoenix");
  expect(asked).toEqual([]);
  await panel.getByRole("button", { name: "Check Phoenix account" }).click();
  await expect(panel.getByRole("status")).toContainText("$495.50");
  await expect(panel).toContainText("Venue risk state: healthy");
  await expect(panel).toContainText("24.0% of collateral");
  await expect(panel).toContainText("$380.00");
  await expect(panel.getByRole("row", { name: /NVDA/ })).toContainText("Short");
  await expect(panel.getByRole("row", { name: /NVDA/ })).toContainText("2.5 contracts");
  await expect(panel.getByRole("row", { name: /NVDA/ })).toContainText("$188.40");
  await expect(panel.getByRole("row", { name: /SOL/ })).toContainText("10000 lots");
  await expect(panel.getByRole("row", { name: /SOL/ })).toContainText("None reported");
  await expect(panel).toContainText("Fathom cannot trade on Phoenix");
  expect(asked).toEqual(["trader"]);

  await page.getByRole("button", { name: "Clear address" }).click();
  await page.getByLabel("Public address").fill("newcomer");
  await page.getByRole("button", { name: "Look up" }).click();
  await panel.getByRole("button", { name: "Check Phoenix account" }).click();
  await expect(panel.getByRole("status")).toContainText("No Phoenix account exists for this address");
});

test("a Phoenix failure shows a message with no figures", async ({ page }) => {
  await page.route("**/api/balances", (route) =>
    route.fulfill({ json: { owner: route.request().postDataJSON().owner, sol: "2", tokens: [], valuation: { status: "no-market", reason: "none" } } }));
  await page.route("**/api/phoenix/account", (route) => route.fulfill({ status: 502, json: { error: "unavailable" } }));
  await page.goto("/portfolio");
  await page.getByLabel("Network", { exact: true }).selectOption("mainnet");
  await page.getByLabel("Public address").fill("trader");
  await page.getByRole("button", { name: "Look up" }).click();
  const panel = page.getByRole("region", { name: "Phoenix account" });
  await panel.getByRole("button", { name: "Check Phoenix account" }).click();
  await expect(panel.getByRole("alert")).toContainText("unavailable right now");
  await expect(panel).not.toContainText("$");
});
