import { expect, it } from "vitest";
import { heatColor, treemap } from "./heatmap";

const area = (r: { w: number; h: number }) => r.w * r.h;

it("tiles the whole box with areas proportional to weight and no overlap", () => {
  const items = [
    { id: "a", weight: 60 }, { id: "b", weight: 20 }, { id: "c", weight: 10 },
    { id: "d", weight: 6 }, { id: "e", weight: 4 },
  ];
  const rects = treemap(items, 16, 9);
  expect(rects.map((r) => r.id)).toEqual(["a", "b", "c", "d", "e"]);
  expect(rects.reduce((s, r) => s + area(r), 0)).toBeCloseTo(100 * 100, 4);
  for (const r of rects) {
    expect(area(r) / (100 * 100)).toBeCloseTo(items.find((i) => i.id === r.id)!.weight / 100, 4);
    expect(r.x).toBeGreaterThanOrEqual(-1e-9);
    expect(r.y).toBeGreaterThanOrEqual(-1e-9);
    expect(r.x + r.w).toBeLessThanOrEqual(100 + 1e-9);
    expect(r.y + r.h).toBeLessThanOrEqual(100 + 1e-9);
  }
  for (let i = 0; i < rects.length; i++)
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i], b = rects[j];
      const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      expect(overlapX <= 1e-6 || overlapY <= 1e-6).toBe(true);
    }
});

it("drops non-positive weights, sorts by size and handles empty input", () => {
  expect(treemap([], 4, 3)).toEqual([]);
  const rects = treemap([{ id: "x", weight: 0 }, { id: "s", weight: 1 }, { id: "l", weight: 3 }, { id: "n", weight: -2 }], 4, 3);
  expect(rects.map((r) => r.id)).toEqual(["l", "s"]);
  expect(treemap([{ id: "only", weight: 5 }], 4, 3)).toEqual([{ id: "only", x: 0, y: 0, w: 100, h: 100 }]);
});

it("keeps tiles reasonably square for a long tail", () => {
  const items = Array.from({ length: 30 }, (_, i) => ({ id: "t" + i, weight: 1000 / (i + 1) }));
  const rects = treemap(items, 16, 9);
  const ratios = rects.map((r) => Math.max((r.w * 16) / (r.h * 9), (r.h * 9) / (r.w * 16)));
  expect(Math.max(...ratios)).toBeLessThan(6);
});

it("maps change to a gain or loss tint and rejects missing values", () => {
  expect(heatColor(null)).toBe("var(--color-field)");
  expect(heatColor(8)).toContain("var(--color-gain)");
  expect(heatColor(-8)).toContain("var(--color-loss)");
  const small = heatColor(0.5), big = heatColor(9);
  expect(Number(/(\d+)%/.exec(small)![1])).toBeLessThan(Number(/(\d+)%/.exec(big)![1]));
  expect(heatColor(50)).toBe(heatColor(10));
});
