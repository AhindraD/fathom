import { describe, expect, it, vi } from "vitest";
import { createSolReader, configuredSolReader } from "./index";

const epoch = Date.UTC(2026, 0, 1);
const price = (seconds = 0) => Response.json({
  solana: { usd: 123.45, last_updated_at: epoch / 1000 + seconds },
});

function setup(apiKey = "dummy", plan: "demo" | "analyst" = "demo") {
  let time = epoch;
  const transport = vi.fn<typeof fetch>();
  const read = createSolReader({ plan, apiKey, transport, now: () => time });
  return { read, transport, advance: (seconds: number) => { time += seconds * 1000; } };
}

describe("offline SOL aggregate", () => {
  it("does no work without credentials", async () => {
    const { read, transport } = setup(" ");
    expect(await read()).toEqual({ observation: null, reason: "unconfigured" });
    expect(transport).not.toHaveBeenCalled();
  });
  it.each(["demo","analyst"] as const)("routes %s and shares concurrent and cached reads", async plan => {
    const { read, transport } = setup("dummy", plan);
    transport.mockResolvedValueOnce(price());
    const [a,b] = await Promise.all([read(),read()]);
    expect(a).toEqual(b);
    expect(await read()).toEqual(a);
    expect(a.observation).toMatchObject({ value: "123.45", quality: "fresh", priceKind: "aggregate" });
    expect(transport).toHaveBeenCalledTimes(1);
    const [url, init] = transport.mock.calls[0];
    expect(String(url)).toContain(plan === "demo" ? "//api." : "//pro-api.");
    expect(String(url)).not.toContain("dummy");
    expect(init?.headers).toEqual({ [plan === "demo" ? "x-cg-demo-api-key" : "x-cg-pro-api-key"]: "dummy" });
  });
  it("honors retry-after, labels fallback and recovers", async () => {
    const { read, transport, advance } = setup();
    transport.mockResolvedValueOnce(price())
      .mockResolvedValueOnce(new Response(null, { status: 429, headers: { "retry-after": "120" } }))
      .mockResolvedValueOnce(price(180));
    await read();
    advance(60);
    expect(await read()).toMatchObject({ reason: "limited", observation: { quality: "stale" } });
    advance(119);
    await read();
    expect(transport).toHaveBeenCalledTimes(2);
    advance(1);
    expect((await read()).observation?.quality).toBe("fresh");
  });
  it("preserves gaps and rejects future and regressing timestamps", async () => {
    const { read, transport, advance } = setup();
    transport.mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(price(61))
      .mockResolvedValueOnce(price(120)).mockResolvedValueOnce(price(119));
    expect(await read()).toEqual({ observation: null, reason: "invalid" });
    advance(60);
    expect((await read()).observation).toBeNull();
    advance(60);
    const first = await read();
    advance(60);
    expect(await read()).toMatchObject({ reason: "invalid", observation: { id: first.observation?.id, quality: "stale" } });
  });
  it("ages by source time, discards old values and hides transport errors", async () => {
    const { read, transport, advance } = setup();
    transport.mockResolvedValueOnce(price()).mockRejectedValueOnce(new Error("dummy"));
    advance(120);
    expect((await read()).observation?.quality).toBe("stale");
    advance(780);
    expect(await read()).toEqual({ observation: null, reason: "unavailable" });
  });
});

it("isolates missing and invalid configurations from transport", async () => {
  const transport = vi.fn<typeof fetch>().mockResolvedValueOnce(price());
  const env = { COINGECKO_API_KEY: "dummy" };
  for (const invalid of [{}, env, { ...env, COINGECKO_API_PLAN: "demo or analyst" }, { ...env, COINGECKO_API_PLAN: "unknown" }]) {
    expect(configuredSolReader(invalid, transport, () => epoch)).toBeNull();
  }
  expect(transport).not.toHaveBeenCalled();
  const read = configuredSolReader({ ...env, COINGECKO_API_PLAN: " Free Plan " }, transport, () => epoch);
  expect((await read?.())?.observation?.priceKind).toBe("aggregate");
});
