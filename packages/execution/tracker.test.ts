import { describe, expect, it, vi } from "vitest";
import { assessTracker, effectiveMultiplier, parseMint, readRoute, type MintFacts, type RouteFacts } from "./tracker.ts";

const MINT = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";
const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

// Shape captured from a read-only mainnet getAccountInfo (jsonParsed) of the NVDAx mint.
function account(over: { extensions?: unknown[]; owner?: string; program?: string; isInitialized?: boolean } = {}) {
  return {
    owner: over.owner ?? TOKEN_2022,
    data: {
      program: over.program ?? "spl-token-2022",
      parsed: {
        type: "mint",
        info: {
          decimals: 8,
          supply: "71973695015816",
          isInitialized: over.isInitialized ?? true,
          mintAuthority: "7pt9tkctJPK7PPNQJ77GKg8ZffSF6QxoMiCFYHxrtaCj",
          freezeAuthority: "91XxqBuCppj6vL9zTqjB651Fb6GoNgv2NU4o7aAueZ8c",
          extensions: over.extensions ?? [
            { extension: "permanentDelegate", state: { delegate: "FKyWvdEc677LgDJj7aZaPuq2GAe2RCcdqmk3R2NcoxPC" } },
            { extension: "defaultAccountState", state: { accountState: "initialized" } },
            { extension: "scaledUiAmountConfig", state: { multiplier: "1.001701196801074", newMultiplier: "1.0028200945446666", newMultiplierEffectiveTimestamp: 1796175000 } },
            { extension: "pausableConfig", state: { paused: false } },
            { extension: "transferHook", state: { programId: null } },
            { extension: "tokenMetadata", state: { name: "NVIDIA xStock", symbol: "NVDAx" } },
          ],
        },
      },
    },
  };
}

const ok = (router = "metis", impact = -0.08): RouteFacts => ({ status: "ok", inAmount: "10000000", outAmount: "12041247", impact, router });
const buyOk: RouteFacts = { status: "ok", inAmount: "1000000", outAmount: "828689", impact: -0.14, router: "metis" };
const NOW = 1797392000;
const base = (mint: MintFacts | null, over: Partial<Parameters<typeof assessTracker>[0]> = {}) =>
  assessTracker({ expectedMint: MINT, expectedSymbol: "NVDAx", mint, sell: ok(), buy: buyOk, nowSeconds: NOW, ...over });
const status = (a: ReturnType<typeof assessTracker>, id: string) => a.checks.find((c) => c.id === id)?.status;

describe("parseMint", () => {
  it("reads the Token-2022 controls of the real NVDAx mint", () => {
    expect(parseMint(account())).toMatchObject({
      program: "spl-token-2022",
      decimals: 8,
      symbol: "NVDAx",
      name: "NVIDIA xStock",
      paused: false,
      transferHook: { programId: null },
      defaultAccountState: "initialized",
      permanentDelegate: "FKyWvdEc677LgDJj7aZaPuq2GAe2RCcdqmk3R2NcoxPC",
      scaled: { multiplier: 1.001701196801074, newMultiplier: 1.0028200945446666, effectiveAt: 1796175000 },
    });
  });

  it("rejects anything that is not an initialized mint of the matching token program", () => {
    expect(parseMint(null)).toBeNull();
    expect(parseMint({ owner: "x" })).toBeNull();
    expect(parseMint(account({ owner: "11111111111111111111111111111111" }))).toBeNull();
    expect(parseMint(account({ program: "spl-token" }))).toBeNull();
    expect(parseMint(account({ isInitialized: false }))).toBeNull();
    expect(parseMint(account({ extensions: [{ extension: "scaledUiAmountConfig", state: { multiplier: "x" } }] }))).toBeNull();
  });

  it("accepts the bigint timestamps the RPC client produces", () => {
    const m = parseMint(account({
      extensions: [{ extension: "scaledUiAmountConfig", state: { multiplier: "1", newMultiplier: "1.5", newMultiplierEffectiveTimestamp: 1796175000n } }],
    }));
    expect(m?.scaled).toEqual({ multiplier: 1, newMultiplier: 1.5, effectiveAt: 1796175000 });
  });

  it("treats a plain mint as unscaled with no pause control", () => {
    expect(parseMint(account({ extensions: [] }))).toMatchObject({ scaled: null, paused: null, transferHook: null, symbol: null });
  });

  it("chooses the multiplier that is in effect", () => {
    const scaled = { multiplier: 1.0017, newMultiplier: 1.0028, effectiveAt: 1000 };
    expect(effectiveMultiplier(scaled, 999)).toBe(1.0017);
    expect(effectiveMultiplier(scaled, 1000)).toBe(1.0028);
  });
});

describe("assessTracker", () => {
  it("verifies research for the real NVDAx facts, with warnings, and keeps execution unavailable", () => {
    const a = base(parseMint(account()));
    expect(a.verdict).toBe("verified");
    expect(a.executable).toBe(false);
    expect(status(a, "identity")).toBe("pass");
    expect(status(a, "pause")).toBe("pass");
    expect(status(a, "hook")).toBe("pass");
    expect(status(a, "scaling")).toBe("info");
    expect(status(a, "issuer")).toBe("warn");
    expect(status(a, "route-sell")).toBe("pass");
    expect(status(a, "route-buy")).toBe("pass");
    expect(status(a, "execution")).toBe("unavailable");
    const scaling = a.checks.find((c) => c.id === "scaling")!.detail;
    expect(scaling).toContain("times 1.00282 ");
    expect(scaling).toContain("2026-12-");
    expect(a.checks.find((c) => c.id === "route-sell")!.detail).toContain("0.1 NVDAx raw (0.100282 in wallets)");
  });

  it("warns before a pending multiplier change takes effect", () => {
    const a = base(parseMint(account()), { nowSeconds: 1796000000 });
    expect(status(a, "scaling")).toBe("warn");
    expect(a.checks.find((c) => c.id === "scaling")!.detail).toContain("shift without a transfer");
  });

  it("blocks a paused mint and a symbol that does not match", () => {
    const paused = parseMint(account({ extensions: [{ extension: "pausableConfig", state: { paused: true } }, { extension: "tokenMetadata", state: { name: "n", symbol: "NVDAx" } }] }));
    expect(base(paused).verdict).toBe("blocked");
    const other = parseMint(account({ extensions: [{ extension: "tokenMetadata", state: { name: "n", symbol: "SCAM" } }] }));
    const a = base(other);
    expect(a.verdict).toBe("blocked");
    expect(status(a, "identity")).toBe("fail");
  });

  it("flags an unreviewed transfer hook and frozen new accounts", () => {
    const m = parseMint(account({
      extensions: [
        { extension: "transferHook", state: { programId: "Hook111111111111111111111111111111111111111" } },
        { extension: "defaultAccountState", state: { accountState: "frozen" } },
        { extension: "tokenMetadata", state: { name: "n", symbol: "NVDAx" } },
      ],
    }));
    const a = base(m);
    expect(status(a, "hook")).toBe("warn");
    expect(status(a, "default-state")).toBe("warn");
    expect(a.verdict).toBe("verified");
  });

  it("reports an unreadable mint as incomplete and never guesses", () => {
    const a = base(null);
    expect(a.verdict).toBe("incomplete");
    expect(status(a, "identity")).toBe("unavailable");
    expect(status(a, "execution")).toBe("unavailable");
  });

  it("marks a missing route direction unavailable and a heavy impact as a warning", () => {
    const a = base(parseMint(account()), { sell: { status: "unavailable", reason: "No route was returned for this direction." }, buy: ok("metis", -2.4) });
    expect(status(a, "route-sell")).toBe("unavailable");
    expect(a.checks.find((c) => c.id === "route-sell")!.detail).toBe("No route was returned for this direction.");
    expect(status(a, "route-buy")).toBe("warn");
    expect(a.verdict).toBe("verified");
  });
});

describe("readRoute", () => {
  const reply = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
  it("returns a validated indicative quote", async () => {
    const transport = reply(200, { inAmount: "10000000", outAmount: "12041247", priceImpact: -0.08, router: "metis", extra: "ignored" });
    await expect(readRoute(transport, "key", MINT, "USDC", "10000000")).resolves.toEqual({ status: "ok", inAmount: "10000000", outAmount: "12041247", impact: -0.08, router: "metis" });
    const [url, init] = transport.mock.calls[0] as unknown as [string, { headers: Record<string, string> }];
    expect(url).toContain("inputMint=" + MINT);
    expect(init.headers["x-api-key"]).toBe("key");
  });

  it("turns rate limits, missing routes, bad payloads and network errors into unavailable states", async () => {
    expect(await readRoute(reply(429, {}), "k", "a", "b", "1")).toMatchObject({ status: "unavailable", reason: expect.stringContaining("rate limiting") });
    expect(await readRoute(reply(400, {}), "k", "a", "b", "1")).toMatchObject({ status: "unavailable", reason: expect.stringContaining("No route") });
    expect(await readRoute(reply(200, { inAmount: "0", outAmount: "1", priceImpact: 0, router: "x" }), "k", "a", "b", "1")).toMatchObject({ status: "unavailable", reason: expect.stringContaining("validation") });
    const broken = vi.fn(async () => {
      throw new Error("offline");
    });
    expect(await readRoute(broken, "k", "a", "b", "1")).toMatchObject({ status: "unavailable", reason: expect.stringContaining("did not respond") });
  });
});
