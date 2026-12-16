// Onchain pools list unvetted tokens. These flags are shown beside any price so a trending number is never read as a recommendation.

export type PoolFlag = "low-liquidity" | "unknown-liquidity" | "new-pool" | "unknown-age";

export const LOW_LIQUIDITY_USD = 100_000;
export const NEW_POOL_DAYS = 7;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function ageMs(createdAt: string | null, nowMs: number) {
  if (!createdAt) return null;
  const created = Date.parse(createdAt);
  return Number.isFinite(created) && created <= nowMs ? nowMs - created : null;
}

export function poolFlags(pool: { liquidity: number | null; createdAt: string | null }, nowMs: number): PoolFlag[] {
  const flags: PoolFlag[] = [];
  if (pool.liquidity === null) flags.push("unknown-liquidity");
  else if (pool.liquidity < LOW_LIQUIDITY_USD) flags.push("low-liquidity");
  const age = ageMs(pool.createdAt, nowMs);
  if (age === null) flags.push("unknown-age");
  else if (age < NEW_POOL_DAYS * DAY) flags.push("new-pool");
  return flags;
}

export function ageLabel(createdAt: string | null, nowMs: number) {
  const age = ageMs(createdAt, nowMs);
  if (age === null) return "age unknown";
  if (age < HOUR) return Math.max(1, Math.floor(age / 60_000)) + "m old";
  if (age < DAY) return Math.floor(age / HOUR) + "h old";
  return Math.floor(age / DAY) + "d old";
}

export const flagText: Record<PoolFlag, string> = {
  "low-liquidity": "Low liquidity",
  "unknown-liquidity": "Liquidity unknown",
  "new-pool": "New pool",
  "unknown-age": "Age unknown",
};
