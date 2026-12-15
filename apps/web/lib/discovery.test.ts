import { expect, it } from "vitest";
import { samples, snapshot } from "./fixtures/discovery";

it("uses both boundaries and recomputes the return for the selected range", () => {
  const week = snapshot(samples[0], 7);
  expect(week.points).toHaveLength(8);
  expect(week.change).toBeCloseTo(100 * 11 / 135);
  expect(snapshot(samples[0], 14).change).toBeCloseTo(100 * 20 / 126);
});
it("keeps gaps and missing prices out of calculations", () => {
  expect(snapshot(samples[3], 7).partial).toBe(true);
  expect(snapshot(samples[6], 14).change).toBeNull();
});
