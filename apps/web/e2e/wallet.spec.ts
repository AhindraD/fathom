import {test,expect} from "@playwright/test";

test("lookup and wallet events isolate accounts without signing",async({page})=>{
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
  await page.addInitScript(()=>{
    const account=(address:string)=>({address,chains:["solana:mainnet"]});
    let listener:(event:unknown)=>void=()=>{};
    const wallet={name:"Fixture",version:"1.0.0",chains:["solana:mainnet"],accounts:[],features:{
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
