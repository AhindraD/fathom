// Paper trading replays real SOL daily closes over a fixed window. The window never slides, so a saved
// order list always replays against the same days. The first fill happens on the day after the order.

export const PAPER_START = "2026-12-01";
export const PAPER_LENGTH = 15;
const DAY = 86_400_000;

export function paperPath(points: readonly { t: number; usd: number }[], start = PAPER_START, length = PAPER_LENGTH): (number | null)[] {
  const first = Date.parse(start + "T00:00:00Z");
  const path: (number | null)[] = Array.from({ length }, () => null);
  for (const { t, usd } of points) {
    if (!Number.isFinite(t) || !Number.isFinite(usd) || usd <= 0) continue;
    const index = Math.floor((t - first) / DAY);
    if (index >= 0 && index < length && path[index] === null) path[index] = usd;
  }
  return path;
}
