// Squarified treemap (Bruls, Huizing, van Wijk). Pure geometry for the Discover heatmap.
// Output rectangles are percentages of the box so the UI can position them responsively.
export type TreeItem = { id: string; weight: number };
export type TreeRect = { id: string; x: number; y: number; w: number; h: number };

export function treemap(items: TreeItem[], width: number, height: number): TreeRect[] {
  const sorted = items.filter((i) => Number.isFinite(i.weight) && i.weight > 0).sort((a, b) => b.weight - a.weight);
  if (!sorted.length) return [];
  const total = sorted.reduce((s, i) => s + i.weight, 0);
  const scale = (width * height) / total;
  const areas = sorted.map((i) => i.weight * scale);
  const out: TreeRect[] = [];
  let box = { x: 0, y: 0, w: width, h: height };

  const worst = (row: number[], side: number) => {
    const sum = row.reduce((s, a) => s + a, 0);
    return Math.max((side * side * Math.max(...row)) / (sum * sum), (sum * sum) / (side * side * Math.min(...row)));
  };

  let start = 0;
  while (start < sorted.length) {
    const side = Math.min(box.w, box.h);
    let end = start + 1;
    while (end < sorted.length && worst(areas.slice(start, end + 1), side) <= worst(areas.slice(start, end), side)) end++;
    const row = areas.slice(start, end);
    const rowArea = row.reduce((s, a) => s + a, 0);
    if (box.w >= box.h) {
      const w = rowArea / box.h;
      let y = box.y;
      row.forEach((a, k) => {
        const h = a / w;
        out.push({ id: sorted[start + k].id, x: box.x, y, w, h });
        y += h;
      });
      box = { x: box.x + w, y: box.y, w: box.w - w, h: box.h };
    } else {
      const h = rowArea / box.w;
      let x = box.x;
      row.forEach((a, k) => {
        const w = a / h;
        out.push({ id: sorted[start + k].id, x, y: box.y, w, h });
        x += w;
      });
      box = { x: box.x, y: box.y + h, w: box.w, h: box.h - h };
    }
    start = end;
  }
  return out.map((r) => ({
    id: r.id, x: (100 * r.x) / width, y: (100 * r.y) / height, w: (100 * r.w) / width, h: (100 * r.h) / height,
  }));
}

/** Tint strength rises with the size of the move and saturates at 10 percent. */
export function heatColor(change: number | null): string {
  if (change === null || !Number.isFinite(change)) return "var(--color-field)";
  const strength = Math.round(18 + 52 * Math.min(Math.abs(change), 10) / 10);
  const tone = change >= 0 ? "var(--color-gain)" : "var(--color-loss)";
  return `color-mix(in oklab, ${tone} ${strength}%, var(--color-surface))`;
}
