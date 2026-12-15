import { test,expect } from "@playwright/test";
test("sample portfolio preserves the research period and excludes deposits",async({page})=>{
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
  await page.goto("/portfolio");
  const section=page.getByRole("region",{name:"Portfolio overview"});
  await expect(section).toContainText("$39.00");
  await section.getByText("Daily values and cash flows").press("Enter");
  await expect(section.getByRole("row",{name:/Dec 15/})).toContainText("$589");
  await section.getByRole("button",{name:"7D"}).click();
  await expect(section).toContainText("$22.00");
  await section.getByRole("button",{name:"14D"}).click();
  await section.getByRole("link",{name:/Research SOL/}).click();
  await expect(page.getByRole("button",{name:"14D"})).toHaveAttribute("aria-pressed","true");
  await expect(page.getByRole("heading",{name:/Solana/})).toBeVisible();
  expect(errors).toEqual([]);
});
