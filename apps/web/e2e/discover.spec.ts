import { test, expect } from "@playwright/test";

test("heatmap, table and evidence preserve range and missing observations", async ({page}) => {
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if(m.type()==="error") errors.push(m.text()); });
  await page.goto("/discover");
  await page.getByRole("button",{name:"14D"}).click();
  const heatmap = page.getByRole("region",{name:"Return heatmap"});
  await heatmap.getByRole("button",{name:/JUP/}).press("Enter");
  await expect(page.getByText(/Partial history/)).toBeVisible();
  const evidence = page.getByRole("button",{name:"View evidence"});
  await evidence.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("JUP · 14D");
  await expect(dialog.getByRole("row")).toHaveCount(16);
  await expect(dialog.getByRole("row",{name:"Dec 10 —"})).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(evidence).toBeFocused();
  await page.getByRole("searchbox").fill("NVIDIA");
  await page.getByRole("button",{name:"NVDA"}).click();
  await expect(page.getByText(/No observations to plot/)).toBeVisible();
  await page.getByRole("searchbox").fill("zzz");
  await expect(page.getByText("No matching assets")).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("stale quotes never replace sample prices", async ({page}) => {
  await page.route("**/api/sol", route=>route.fulfill({json:{observation:{quality:"stale",value:"100.21",observedAt:"2026-01-01T00:00:00Z"}}}));
  await page.goto("/discover");
  await page.getByRole("button",{name:"Check SOL/USD"}).click();
  await expect(page.getByRole("status")).toContainText("Stale · $100.21");
  await expect(page.getByRole("region",{name:"Asset detail"})).toContainText("$146.00");
  await expect(page.getByRole("row",{name:/SOL /})).toContainText("+8.15%");
});
