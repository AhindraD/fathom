import { expect, it } from "vitest";
import { poolFlags, ageLabel } from "./pools";

const now = Date.UTC(2026, 11, 16, 3);
const base = { liquidity: 250_000, createdAt: "2026-06-01T00:00:00Z" };

it("flags nothing for a deep, established pool", () => {
  expect(poolFlags(base, now)).toEqual([]);
});

it("flags thin liquidity, missing liquidity and young pools independently", () => {
  expect(poolFlags({ ...base, liquidity: 40_000 }, now)).toEqual(["low-liquidity"]);
  expect(poolFlags({ ...base, liquidity: null }, now)).toEqual(["unknown-liquidity"]);
  expect(poolFlags({ ...base, createdAt: "2026-12-12T00:00:00Z" }, now)).toEqual(["new-pool"]);
  expect(poolFlags({ liquidity: 1_000, createdAt: "2026-12-15T22:00:00Z" }, now)).toEqual(["low-liquidity", "new-pool"]);
});

it("treats a missing or future creation time as unknown age, not as old", () => {
  expect(poolFlags({ ...base, createdAt: null }, now)).toEqual(["unknown-age"]);
  expect(poolFlags({ ...base, createdAt: "2027-01-01T00:00:00Z" }, now)).toEqual(["unknown-age"]);
});

it("labels pool age in the largest sensible unit", () => {
  expect(ageLabel("2026-12-16T01:00:00Z", now)).toBe("2h old");
  expect(ageLabel("2026-12-09T03:00:00Z", now)).toBe("7d old");
  expect(ageLabel("2026-12-16T02:50:00Z", now)).toBe("10m old");
  expect(ageLabel(null, now)).toBe("age unknown");
});
