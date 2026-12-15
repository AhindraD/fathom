import { ObservationV1, type Observation } from "@fathom/contracts";
import { z } from "zod";

type Config = {
  plan: "demo" | "basic" | "analyst" | "lite" | "pro" | "enterprise";
  apiKey: string;
  transport: typeof fetch;
  now: () => number;
};

const payload = z.object({
  solana: z.object({
    usd: z.number().positive(),
    last_updated_at: z.int().positive(),
  }),
});

type Failure = "unconfigured" | "limited" | "unavailable" | "invalid" | "expired";
type Result = { observation: Observation | null; reason?: Failure };

const minute = 60_000;
const staleAfter = 2 * minute;
const discardAfter = 15 * minute;

// Server-side, one shared instance per process. This reader only observes SOL/USD.
export function createSolReader({ plan, apiKey, transport, now }: Config) {
  let cached: Observation | undefined;
  let pending: Promise<Result> | undefined;
  let nextAttempt = 0;
  let failure: Failure | undefined;

  function snapshot(): Result {
    if (!cached) return { observation: null, reason: failure };
    const age = now() - Date.parse(cached.observedAt);
    if (age >= discardAfter) return { observation: null, reason: failure ?? "expired" };
    if (failure || age >= staleAfter) {
      return {
        observation: ObservationV1.parse({ ...cached, quality: "stale" }),
        reason: failure ?? "expired",
      };
    }
    return { observation: cached };
  }

  async function refresh(): Promise<Result> {
    const tier = plan === "demo" ? "demo" : "pro";
    const host = tier === "demo" ? "api" : "pro-api";
    nextAttempt = now() + minute;
    failure = "unavailable";
    try {
      const response = await transport(
        `https://${host}.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd&include_last_updated_at=true`,
        {
          headers: { [`x-cg-${tier}-api-key`]: apiKey },
          signal: AbortSignal.timeout(5000),
          redirect: "error",
          cache: "no-store",
        },
      );
      if (response.status === 429) {
        failure = "limited";
        const retry = response.headers.get("retry-after");
        if (retry) {
          const until = /^\d+$/.test(retry) ? now() + Number(retry) * 1000 : Date.parse(retry);
          if (Number.isFinite(until)) nextAttempt = Math.max(nextAttempt, until);
        }
      } else if (response.ok) {
        failure = "invalid";
        const { solana } = payload.parse(await response.json());
        const timestamp = solana.last_updated_at * 1000;
        const received = now();
        if (timestamp > received || (cached && timestamp < Date.parse(cached.observedAt))) {
          return snapshot();
        }
        cached = ObservationV1.parse({
          version: 1, id: `cg:solana:usd:${timestamp}:${received}`,
          instrumentId: "native-sol", source: "coingecko", priceKind: "aggregate",
          unit: "USD/SOL", session: "continuous", observedAt: new Date(timestamp).toISOString(),
          receivedAt: new Date(received).toISOString(), delayMs: received - timestamp,
          quality: "fresh", value: String(solana.usd),
        });
        failure = undefined;
      }
    } catch {
      // Provider errors may contain secrets. Expose only the failure category.
    }
    return snapshot();
  }

  return function read(): Promise<Result> {
    if (!apiKey.trim() || !plan) return Promise.resolve({ observation: null, reason: "unconfigured" });
    if (pending) return pending;
    if (now() < nextAttempt) return Promise.resolve(snapshot());
    pending = refresh().finally(() => { pending = undefined; });
    return pending;
  };
}

const plans = z.enum(["demo", "basic", "analyst", "lite", "pro", "enterprise"]);

export function configuredSolReader(
  env: Record<string, string | undefined>,
  transport: typeof fetch,
  now: () => number,
) {
  const apiKey = env.COINGECKO_API_KEY?.trim();
  const labels = env.COINGECKO_API_PLAN?.toLowerCase().match(/[a-z]+/g) ?? [];
  const tiers = labels.filter(word => plans.safeParse(word).success || word === "free");
  if (tiers.length !== 1) return null;
  const plan = plans.safeParse(tiers[0] === "free" ? "demo" : tiers[0]);
  if (!apiKey || !plan.success) return null;
  return createSolReader({ apiKey, plan: plan.data, transport, now });
}
export { compareTracker } from "./reference.ts";
