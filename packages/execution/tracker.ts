import { address, createSolanaRpc } from "@solana/kit";
import { z } from "zod";

/**
 * CP-15. Read-only verification of a tokenized tracker mint on mainnet: what the mint is, who controls it,
 * how amounts are scaled and whether both directions have an indicative route. Nothing here signs or sends.
 * Execution stays unavailable because Fathom executes on devnet only and a tracker has no devnet market.
 */

const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const authority = z.string().nullable().optional();
const extension = z.object({ extension: z.string(), state: z.record(z.string(), z.unknown()).optional() });
const mintAccount = z.object({
  owner: z.string(),
  data: z.object({
    program: z.string(),
    parsed: z.object({
      type: z.literal("mint"),
      info: z.object({
        decimals: z.number().int().min(0).max(18),
        supply: z.string().regex(/^\d{1,20}$/),
        isInitialized: z.boolean(),
        mintAuthority: authority,
        freezeAuthority: authority,
        extensions: z.array(extension).optional(),
      }),
    }),
  }),
});

export type MintFacts = {
  program: "spl-token" | "spl-token-2022";
  decimals: number;
  supply: string;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  name: string | null;
  symbol: string | null;
  /** null when the mint has no pause control. */
  paused: boolean | null;
  /** True when a transfer hook extension exists. The program is null when the hook is unset. */
  transferHook: { programId: string | null } | null;
  defaultAccountState: string | null;
  permanentDelegate: string | null;
  scaled: { multiplier: number; newMultiplier: number; effectiveAt: number } | null;
  extensions: string[];
};

const str = (v: unknown) => (typeof v === "string" ? v : null);
const num = (v: unknown) => {
  const n = typeof v === "string" || typeof v === "number" ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Validates a jsonParsed mint account from getAccountInfo. Returns null for anything that is not a mint. */
export function parseMint(value: unknown): MintFacts | null {
  const parsed = mintAccount.safeParse(value);
  if (!parsed.success) return null;
  const { owner, data } = parsed.data;
  const program =
    data.program === "spl-token-2022" && owner === TOKEN_2022_PROGRAM
      ? "spl-token-2022"
      : data.program === "spl-token" && owner === TOKEN_PROGRAM
        ? "spl-token"
        : null;
  if (!program || !data.parsed.info.isInitialized) return null;
  const info = data.parsed.info;
  const ext = (name: string) => info.extensions?.find((e) => e.extension === name)?.state;
  const meta = ext("tokenMetadata");
  const scale = ext("scaledUiAmountConfig");
  const hook = info.extensions?.some((e) => e.extension === "transferHook");
  const multiplier = scale ? num(scale.multiplier) : null;
  const newMultiplier = scale ? num(scale.newMultiplier) : null;
  // The RPC client returns large integers as bigint, a plain JSON reader returns numbers.
  const stamp = scale?.newMultiplierEffectiveTimestamp;
  const effectiveAt = typeof stamp === "bigint" ? Number(stamp) : typeof stamp === "number" ? stamp : null;
  if (scale && (multiplier === null || newMultiplier === null || effectiveAt === null)) return null;
  return {
    program,
    decimals: info.decimals,
    supply: info.supply,
    mintAuthority: info.mintAuthority ?? null,
    freezeAuthority: info.freezeAuthority ?? null,
    name: meta ? str(meta.name) : null,
    symbol: meta ? str(meta.symbol) : null,
    paused: ext("pausableConfig") ? ext("pausableConfig")!.paused === true : null,
    transferHook: hook ? { programId: str(ext("transferHook")?.programId) } : null,
    defaultAccountState: str(ext("defaultAccountState")?.accountState),
    permanentDelegate: str(ext("permanentDelegate")?.delegate),
    scaled: multiplier !== null && newMultiplier !== null && effectiveAt !== null ? { multiplier, newMultiplier, effectiveAt } : null,
    extensions: info.extensions?.map((e) => e.extension) ?? [],
  };
}

/** Reads and validates one mint from a mainnet endpoint. Any failure is null, which the verdict reports as incomplete. */
export async function readMintFacts(endpoint: string, mint: string): Promise<MintFacts | null> {
  try {
    const { value } = await createSolanaRpc(endpoint)
      .getAccountInfo(address(mint), { encoding: "jsonParsed", commitment: "finalized" })
      .send({ abortSignal: AbortSignal.timeout(8000) });
    return parseMint(value);
  } catch {
    return null;
  }
}

/** The multiplier a wallet applies at this moment. The pending value takes over at its effective time. */
export function effectiveMultiplier(scaled: NonNullable<MintFacts["scaled"]>, nowSeconds: number) {
  return nowSeconds >= scaled.effectiveAt ? scaled.newMultiplier : scaled.multiplier;
}

export type RouteFacts =
  | { status: "ok"; inAmount: string; outAmount: string; impact: number; router: string }
  | { status: "unavailable"; reason: string };

const routeQuote = z.object({
  inAmount: z.string().regex(/^[1-9]\d{0,19}$/),
  outAmount: z.string().regex(/^[1-9]\d{0,19}$/),
  priceImpact: z.number(),
  router: z.string().max(60),
});

type Transport = (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<Response>;

/** One indicative mainnet quote. Any failure becomes an explicit unavailable state, never a guess. */
export async function readRoute(
  transport: Transport,
  apiKey: string,
  inputMint: string,
  outputMint: string,
  amount: string,
): Promise<RouteFacts> {
  try {
    const params = new URLSearchParams({ inputMint, outputMint, amount, slippageBps: "50" });
    const response = await transport("https://api.jup.ag/swap/v2/order?" + params, {
      headers: { "x-api-key": apiKey },
      signal: AbortSignal.timeout(7000),
    });
    if (response.status === 429) return { status: "unavailable", reason: "The route provider is rate limiting requests." };
    if (!response.ok) return { status: "unavailable", reason: "No route was returned for this direction." };
    const quote = routeQuote.safeParse(await response.json());
    if (!quote.success) return { status: "unavailable", reason: "The route response failed validation and was discarded." };
    return { status: "ok", inAmount: quote.data.inAmount, outAmount: quote.data.outAmount, impact: quote.data.priceImpact, router: quote.data.router };
  } catch {
    return { status: "unavailable", reason: "The route provider did not respond." };
  }
}

export type CheckStatus = "pass" | "warn" | "fail" | "info" | "unavailable";
export type Check = { id: string; label: string; status: CheckStatus; detail: string };
export type TrackerAssessment = {
  verdict: "verified" | "blocked" | "incomplete";
  executable: false;
  checks: Check[];
};

type Inputs = {
  expectedMint: string;
  expectedSymbol: string;
  /** Mint read at expectedMint. null when the account is missing or not a mint. */
  mint: MintFacts | null;
  /** Sell is the tracker to USDC, buy is USDC to the tracker. Amounts are raw base units. */
  sell: RouteFacts;
  buy: RouteFacts;
  nowSeconds: number;
};

const SMALL_IMPACT = 1;
const trim = (n: number, places: number) => String(Number(n.toFixed(places)));
const date = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 10);
const short = (v: string) => v.slice(0, 4) + "…" + v.slice(-4);

function routeCheck(id: string, label: string, route: RouteFacts, sample: (r: Extract<RouteFacts, { status: "ok" }>) => string): Check {
  if (route.status === "unavailable") return { id, label, status: "unavailable", detail: route.reason };
  const within = Math.abs(route.impact) <= SMALL_IMPACT;
  return {
    id,
    label,
    status: within ? "pass" : "warn",
    detail: `${sample(route)} via ${route.router}. Price impact ${trim(route.impact, 3)}%, ${within ? "within" : "above"} the ${SMALL_IMPACT}% review limit. Indicative mainnet quote, not executable.`,
  };
}

/** Pure per-mint verdict from facts already read. Never calls a provider. */
export function assessTracker(i: Inputs): TrackerAssessment {
  const checks: Check[] = [];
  const m = i.mint;
  if (!m) {
    checks.push({ id: "identity", label: "Mint identity", status: "unavailable", detail: "The mint account could not be read as a token mint, so nothing else is trusted." });
  } else {
    const symbolOk = m.symbol === i.expectedSymbol;
    checks.push({
      id: "identity",
      label: "Mint identity",
      status: symbolOk ? "pass" : "fail",
      detail: symbolOk
        ? `${short(i.expectedMint)} is a ${m.program} mint named ${m.name ?? "unnamed"} (${m.symbol}), ${m.decimals} decimals. The mint address comes from CoinGecko and the metadata is read from the chain.`
        : `On-chain symbol is ${m.symbol ?? "missing"}, expected ${i.expectedSymbol}. The mint address is not trusted.`,
    });
    checks.push(
      m.paused === null
        ? { id: "pause", label: "Pause control", status: "info", detail: "This mint has no pause control." }
        : { id: "pause", label: "Pause control", status: m.paused ? "fail" : "pass", detail: m.paused ? "Transfers are paused by the issuer." : "Not paused. The issuer can pause every transfer." },
    );
    checks.push(
      m.transferHook === null || m.transferHook.programId === null
        ? { id: "hook", label: "Transfer hook", status: "pass", detail: m.transferHook ? "A hook extension exists but no program is set." : "No transfer hook." }
        : { id: "hook", label: "Transfer hook", status: "warn", detail: `Every transfer runs program ${short(m.transferHook.programId)}, which Fathom has not reviewed.` },
    );
    checks.push({
      id: "default-state",
      label: "New token accounts",
      status: m.defaultAccountState === "frozen" ? "warn" : "pass",
      detail: m.defaultAccountState === "frozen" ? "New accounts start frozen until the issuer thaws them." : "New token accounts start usable.",
    });
    if (m.scaled) {
      const active = effectiveMultiplier(m.scaled, i.nowSeconds);
      const pending = i.nowSeconds < m.scaled.effectiveAt;
      checks.push({
        id: "scaling",
        label: "Scaled amounts",
        status: pending ? "warn" : "info",
        detail:
          `Wallets show raw units times ${trim(active, 6)} (raw units have ${m.decimals} decimals). ` +
          (pending
            ? `The multiplier changes from ${trim(m.scaled.multiplier, 6)} to ${trim(m.scaled.newMultiplier, 6)} on ${date(m.scaled.effectiveAt)}, so displayed balances shift without a transfer.`
            : `The last scheduled change took effect on ${date(m.scaled.effectiveAt)}. Fills must record raw units and the multiplier at that slot.`),
      });
    } else {
      checks.push({ id: "scaling", label: "Scaled amounts", status: "info", detail: "Amounts are not scaled. Raw units equal displayed units." });
    }
    const powers = [
      m.permanentDelegate ? "move tokens from any holder (permanent delegate)" : null,
      m.freezeAuthority ? "freeze any account" : null,
      m.mintAuthority ? "mint more supply" : null,
    ].filter((v): v is string => v !== null);
    checks.push({
      id: "issuer",
      label: "Issuer powers",
      status: powers.length ? "warn" : "pass",
      detail: powers.length ? `The issuer keys can ${powers.join(", ")}. A holder depends on the issuer.` : "No mint, freeze or delegate authority remains.",
    });
  }
  const unit = 10 ** (m?.decimals ?? 0);
  const multiplier = m?.scaled ? effectiveMultiplier(m.scaled, i.nowSeconds) : null;
  const token = (raw: string) => {
    const base = Number(raw) / unit;
    return `${trim(base, 6)} ${i.expectedSymbol}` + (multiplier === null ? "" : ` raw (${trim(base * multiplier, 6)} in wallets)`);
  };
  checks.push(
    routeCheck("route-sell", `Sell ${i.expectedSymbol} for USDC`, i.sell, (r) => `Selling ${token(r.inAmount)} returns ${trim(Number(r.outAmount) / 1e6, 4)} USDC`),
    routeCheck("route-buy", `Buy ${i.expectedSymbol} with USDC`, i.buy, (r) => `Spending ${trim(Number(r.inAmount) / 1e6, 4)} USDC returns ${token(r.outAmount)}`),
  );
  checks.push({
    id: "execution",
    label: "Fathom execution",
    status: "unavailable",
    detail: "Unavailable. Fathom executes on devnet only and this mint has no devnet market, so no order can be reviewed or signed. This page is research.",
  });

  const verdict = !m ? "incomplete" : checks.some((c) => c.status === "fail") ? "blocked" : "verified";
  return { verdict, executable: false, checks };
}
