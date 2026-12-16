import { test,expect } from "@playwright/test";
test("paper execution avoids providers and survives reload",async({page})=>{
  const calls:string[]=[];
  page.on("request",r=>{if(new URL(r.url()).pathname.startsWith("/api/paper") && new URL(r.url()).origin==="http://127.0.0.1:3000")return; if(r.url().includes("/api/")||r.method()==="POST"||!r.url().startsWith("http://127.0.0.1:3000"))calls.push(r.method());});
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
  await page.goto("/simulator");
  const panel=page.getByRole("region",{name:"Paper trading"});
  await panel.getByText("Paper sell").click();
  await expect(panel.getByRole("alert")).toBeVisible();
  await panel.getByText("Paper buy").press("Enter");
  await expect(panel).toContainText("Dec 2 · buy 1 SOL at $128.256");
  await panel.getByText("Next day").click();
  await expect(panel).toContainText("P&L -3.38 USD");
  await page.reload();
  await expect(panel).toContainText("P&L -3.38 USD");
  await panel.getByText("Reset virtual account").click();
  await expect(panel).toContainText("Cash $1000.00");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(calls).toEqual([]);
  expect(errors).toEqual([]);
});

test("imports only Fathom history and clears its old key after save",async({page,context})=>{
  const key="fathom.paper.synthetic-sol-dec26.v1";
  await page.goto("/discover");
  await page.evaluate(k=>{
    localStorage.setItem(k,JSON.stringify([{side:"buy",units:1}]));
    localStorage.setItem("unrelated","keep");
  },key);
  await page.goto("/simulator");
  const panel=page.getByRole("region",{name:"Paper trading"});
  await expect(panel).toContainText("Dec 2 · buy");
  expect(await page.evaluate(k=>[localStorage.getItem(k),localStorage.getItem("unrelated")],key)).toEqual([null,"keep"]);
  await page.reload();
  await expect(panel).toContainText("Dec 2 · buy");
  const cookies=await context.cookies();
  expect(cookies.find(c=>c.name==="fathom-paper")?.httpOnly).toBe(true);
  await context.clearCookies();
  await page.reload();
  await expect(panel).toContainText("Cash $1000.00");
});

test("retains old history when the database cannot confirm migration",async({page})=>{
  const key="fathom.paper.synthetic-sol-dec26.v1";
  await page.goto("/discover");
  await page.evaluate(k=>localStorage.setItem(k,"[null]"),key);
  await page.route("**/api/paper",route=>route.fulfill({status:503}));
  await page.goto("/simulator");
  await expect(page.getByRole("region",{name:"Paper trading"}).getByRole("alert")).toContainText("Database unavailable");
  expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBe("[null]");
  await expect(page.getByText("Paper buy")).toBeDisabled();
});

test("without real prices paper trading pauses and fills nothing",async({page})=>{
  let calls=0;
  await page.route("**/api/paper/prices",route=>(++calls===1?route.fulfill({status:502,json:{error:"unavailable"}}):route.continue()));
  await page.goto("/simulator");
  const panel=page.getByRole("region",{name:"Paper trading"});
  await expect(panel.getByRole("alert")).toContainText("paused");
  await expect(page.getByText("Paper buy")).toHaveCount(0);
  await panel.getByRole("button",{name:"Retry"}).click();
  await expect(panel).toContainText("SOL $126");
});
