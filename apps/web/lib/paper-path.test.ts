import { expect, it } from "vitest";
import { paperPath, PAPER_START, PAPER_LENGTH } from "./paper-path";

const day = 86_400_000;
const start = Date.parse(PAPER_START + "T00:00:00Z");
const point = (i: number, usd: number, offset = 0) => ({ t: start + i * day + offset, usd });

it("maps provider daily closes to the fixed practice window by UTC date", () => {
  const points = Array.from({ length: PAPER_LENGTH + 2 }, (_, i) => point(i, 100 + i));
  expect(paperPath(points)).toEqual(Array.from({ length: PAPER_LENGTH }, (_, i) => 100 + i));
});

it("leaves missing days as null instead of interpolating", () => {
  const points = [point(0, 100), point(2, 102)];
  const path = paperPath(points);
  expect(path.slice(0, 3)).toEqual([100, null, 102]);
  expect(path).toHaveLength(PAPER_LENGTH);
});

it("tolerates provider timestamps that are a few hours into the day, and ignores other days", () => {
  const path = paperPath([point(1, 101, 3 * 3_600_000), point(-1, 1), point(PAPER_LENGTH, 2)]);
  expect(path[1]).toBe(101);
  expect(path[0]).toBeNull();
  expect(path).not.toContain(1);
  expect(path).not.toContain(2);
});

it("ignores non-positive or non-finite prices", () => {
  expect(paperPath([point(0, 0), point(1, Number.NaN), point(2, 5)]).slice(0, 3)).toEqual([null, null, 5]);
});

it("keeps the first observation when a day appears twice", () => {
  expect(paperPath([point(0, 10), point(0, 99, 1000)])[0]).toBe(10);
});
