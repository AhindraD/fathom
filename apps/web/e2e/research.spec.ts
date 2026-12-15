import { test, expect } from "@playwright/test";

test("NVIDIA sessions distinguish a stale close from current and missing prices", async ({page}) => {
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto("/discover");
  await page.getByRole("button",{name:"NVDA"}).click();
  await page.getByRole("link",{name:/Compare NVIDIA/}).click();
  await expect(page.getByRole("article")).toHaveCount(3);
  await expect(page.getByText("+2.40%")).toBeVisible();
  await expect(page.getByText(/24 hours old/)).toBeVisible();
  await page.getByRole("button",{name:"Market open"}).press("Enter");
  await expect(page.getByText("-0.49%")).toBeVisible();
  await page.getByRole("button",{name:"Missing feed"}).click();
  await expect(page.getByText(/Paired observations: 0/)).toBeVisible();
  await expect(page.getByText("-0.49%")).toHaveCount(0);
  await expect(page.getByRole("button",{name:/Trading unavailable/})).toBeDisabled();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
