import { test, expect } from "@playwright/test";
test("identical sample shocks in both views, no execution",async({page})=>{
  await page.goto("/portfolio");
  const risk=page.getByRole("region",{name:"SOL stress test"});
  await expect(risk).toContainText("$559.80");
  await expect(risk).toContainText("$549.70");
  await risk.getByRole("link").click();
  await expect(page).toHaveURL(/simulator/);
  await expect(risk).toContainText("$549.70");
  await expect(risk).toContainText("Above your limit");
  await risk.getByRole("slider").first().press("End");
  await expect(risk.getByRole("alert")).toContainText("Insufficient");
  await risk.getByRole("slider").first().press("Home");
  await expect(risk.getByText("$559.80")).toHaveCount(2);
});
