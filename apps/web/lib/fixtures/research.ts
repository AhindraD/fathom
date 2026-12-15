import { createRegistry, ObservationV1 } from "@fathom/contracts";
import { compareTracker } from "@fathom/markets";

const common = {
  version: 1, issuer: "synthetic", underlyingId: "nvidia", quote: "USD", decimals: 6,
  validFrom: "2026-01-01T00:00:00.000Z", validUntil: null, multiplier: "1",
};
const mapping = { tokenId: "tracker", shareId: "stock", mint: "sample", issuer: common.issuer, network: "offline" };
const registry = createRegistry([
  { ...common, id: "tracker", kind: "token", symbol: "NVDAx", network: "offline", mint: "sample" },
  { ...common, id: "stock", kind: "share", symbol: "NVDA", venue: "fixture", securityId: "example" },
]);

const close = "2026-12-11T21:00:00.000Z";
const weekend = "2026-12-12T21:00:00.000Z";
const opening = "2026-12-14T14:30:00.000Z";

export const scenarios = [
  { label: "After hours", time: weekend, reference: "100", token: "102.40", perp: "101.85" },
  { label: "Market open", time: opening, reference: "103", token: "102.50", perp: "102.95" },
  { label: "Missing feed", time: weekend, reference: null, token: "102.40", perp: "101.85" },
].map(row => {
  const closed = row.time === weekend;
  const observedAt = closed ? close : row.time;
  const source = { version: 1, source: "synthetic", receivedAt: row.time, delayMs: null };
  const token = ObservationV1.parse({
    ...source, instrumentId: "tracker", id: "token-" + row.time, session: "continuous",
    priceKind: "aggregate", quality: "fresh", value: row.token, unit: "USD/raw-token", observedAt: row.time,
  });
  const reference = row.reference && ObservationV1.parse({
    ...source, instrumentId: "stock", id: "share-" + observedAt, session: "regular",
    priceKind: "reference", quality: closed ? "stale" : "fresh", value: row.reference, unit: "USD/share", observedAt,
  });
  const result = compareTracker(registry, mapping, token, reference || null, closed ? "closed" : "regular", close);
  return { ...row, closed, observedAt, result };
});
