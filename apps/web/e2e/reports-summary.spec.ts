import { test, expect, type Page } from "@playwright/test";

async function feeds(page: Page, address: string) {
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": address });
  const observedAt = new Date(Date.now() - 30_000).toISOString();
  await page.route("**/api/sol", (route) => route.fulfill({ json: { observation: { value: "140.12", observedAt, quality: "fresh" } } }));
  await page.route("**/api/research/perp", (route) =>
    route.fulfill({ json: { health: { status: "fresh" }, market: { markPrice: 190.5, statsAt: observedAt }, funding: { eightHourPct: 0.002 } } }));
  await page.route("**/api/research/nvidia", (route) => route.fulfill({ status: 503, json: { error: "unconfigured" } }));
}

const ip = () => `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
const build = (page: Page) => page.getByRole("button", { name: "Build a report from current readings" }).click();
const panel = (page: Page) => page.getByRole("group", { name: "Summary" });
const write = (page: Page) => panel(page).getByRole("button", { name: /Write a summary|Try again/ }).click();

test("a summary is requested only on demand, carries only the public report, and is shown with its checks", async ({ page }) => {
  await feeds(page, ip());
  const posts: string[] = [];
  page.on("request", (r) => r.url().includes("/api/reports/summary") && r.method() === "POST" && posts.push(r.postData() ?? ""));
  await page.goto("/reports");
  await build(page);
  await expect(panel(page)).toContainText("Sends this report's public readings, and nothing from your wallet, to Google Gemini");
  expect(posts).toEqual([]);

  await write(page);
  await expect(panel(page)).toContainText("The first reading was 140.12 USD.");
  await expect(panel(page)).toContainText("Every number and source was checked against this report's evidence");
  await expect(panel(page)).toContainText("This is not advice");
  await panel(page).getByRole("link", { name: "Evidence 1" }).click();
  await expect(page).toHaveURL(/#evidence-sol-usd$/);
  await expect(page.getByRole("region", { name: "Report" })).toContainText("SOL traded at 140.12 USD.");

  expect(posts).toHaveLength(1);
  const sent = JSON.parse(posts[0]);
  expect(Object.keys(sent)).toEqual(["report"]);
  expect(sent.report.evidence.every((e: { visibility: string }) => e.visibility === "public")).toBe(true);
  expect(posts[0]).not.toMatch(/wallet|address|session/i);
});

test("a summary the server rejects is discarded with the reason and the report is untouched", async ({ page }) => {
  await feeds(page, ip());
  await page.route("**/api/reports/summary", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: { available: true } })
      : route.fulfill({ status: 422, json: { error: "rejected", reason: "unsupported-number" } }));
  await page.goto("/reports");
  await build(page);
  await write(page);
  await expect(panel(page).getByRole("alert")).toContainText("discarded because it stated a number that the cited readings do not show");
  await expect(panel(page)).not.toContainText("Written by");
  await expect(page.getByRole("region", { name: "Report" })).toContainText("SOL traded at 140.12 USD.");
});

test("provider failures and limits are explained and can be retried", async ({ page }) => {
  await feeds(page, ip());
  let status = 429;
  await page.route("**/api/reports/summary", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: { available: true } })
      : status === 200
        ? route.fulfill({ json: { summary: { sentences: [{ text: "The first reading was 140.12 USD.", evidence: ["sol-usd"] }] }, model: "m" } })
        : route.fulfill({ status, json: { error: "x" } }));
  await page.goto("/reports");
  await build(page);
  await write(page);
  await expect(panel(page).getByRole("alert")).toContainText("rate limited");
  status = 502;
  await write(page);
  await expect(panel(page).getByRole("alert")).toContainText("did not respond");
  status = 200;
  await write(page);
  await expect(panel(page)).toContainText("Written by m.");
});

test("without a configured model the page offers no summary at all", async ({ page }) => {
  await feeds(page, ip());
  await page.route("**/api/reports/summary", (route) => route.fulfill({ json: { available: false } }));
  await page.goto("/reports");
  await build(page);
  await expect(page.getByRole("region", { name: "Report" })).toContainText("SOL traded at 140.12 USD.");
  await expect(panel(page)).toHaveCount(0);
});

test("the endpoint refuses cross-site, non-JSON, malformed, forged and oversized requests before any model call", async ({ request, baseURL }) => {
  const headers = { "x-forwarded-for": ip() };
  const origin = { Origin: baseURL!, "Content-Type": "application/json", ...headers };
  expect(await (await request.get("/api/reports/summary", { headers })).json()).toEqual({ available: true });
  expect((await request.post("/api/reports/summary", { headers: { ...origin, Origin: "https://evil.example" }, data: "{}" })).status()).toBe(403);
  expect((await request.post("/api/reports/summary", { headers: { Origin: baseURL!, "Content-Type": "text/plain", ...headers }, data: "{}" })).status()).toBe(415);
  expect((await request.post("/api/reports/summary", { headers: origin, data: "not json" })).status()).toBe(400);
  expect((await request.post("/api/reports/summary", { headers: origin, data: { report: { v: 1 } } })).status()).toBe(400);
  const now = new Date().toISOString();
  const forged = {
    v: 1, title: "t", createdAt: now, limitations: [],
    evidence: [{ id: "sol-usd", label: "SOL", value: 140.12, unit: "USD", source: "coingecko", observedAt: now, visibility: "public" }],
    claims: [{ id: "c", text: "SOL traded at 999.00 USD.", evidence: ["sol-usd"] }],
  };
  expect((await request.post("/api/reports/summary", { headers: origin, data: { report: forged } })).status()).toBe(400);
  expect((await request.post("/api/reports/summary", { headers: origin, data: JSON.stringify({ pad: "x".repeat(40_000) }) })).status()).toBe(400);
  const honest = { ...forged, claims: [{ id: "c", text: "SOL traded at 140.12 USD.", evidence: ["sol-usd"] }] };
  const ok = await request.post("/api/reports/summary", { headers: origin, data: { report: honest } });
  expect(ok.status()).toBe(200);
  expect((await ok.json()).summary.sentences[0].text).toBe("The first reading was 140.12 USD.");
});
