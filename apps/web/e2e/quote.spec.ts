import {test,expect} from "@playwright/test";
test("indicative price expires and changes invalidate review",async({page})=>{
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
  await page.clock.install();
  await page.route("**/api/quote?*",async r=>{
    const received=await page.evaluate(()=>Date.now());
    await r.fulfill({json:{estimated:"1.01",minimum:"1.005",route:"fixture",amount:"0.01",impact:0.1,
      feeBps:2,networkEstimate:"0",rent:"0",slippageBps:50,received,expires:received+15000}});
  });
  await page.goto("/trade");
  const refresh=page.getByRole("button",{name:"Get quote"});
  await refresh.press("Enter");
  await expect(page.getByText("1.005 USDC")).toBeVisible();
  await page.clock.fastForward(16000);
  await expect(page.getByText(/Quote expired/)).toBeVisible();
  await refresh.click();
  await expect(page.getByText("1.005 USDC")).toBeVisible();
  await page.getByLabel("Spend SOL").fill("1");
  await expect(page.getByText("1.005 USDC")).toHaveCount(0);
  await page.getByText("Buy SOL").click();
  await expect(page.getByLabel("Spend USDC")).toBeVisible();
  await expect(page.getByText(/Signing unavailable/)).toBeDisabled();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("a failed unsigned build stays blocked and changes discard it",async({page})=>{
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
  await page.route("**/api/inspect",r=>r.fulfill({json:{
    status:"simulation-failed",slot:"123",instructions:7,tables:1,output:"USDC",
    minimumRaw:"500000",feeLamports:"6000",messageHash:"abc",lastValidBlockHeight:"321",
  }}));
  await page.goto("/trade");
  const address=page.getByLabel("Mainnet public address");
  await address.fill("fixture");
  await page.getByRole("button",{name:"Inspect unsigned build"}).press("Enter");
  await expect(page.getByText(/Simulation failed/)).toBeVisible();
  await expect(page.getByText(/Minimum 0.5 USDC/)).toBeVisible();
  await expect(page.getByText(/Signing unavailable/)).toBeDisabled();
  await address.fill("other");
  await expect(page.getByText(/Simulation failed/)).toHaveCount(0);
  await page.getByText("Buy SOL").click();
  await expect(address).toHaveValue("");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
