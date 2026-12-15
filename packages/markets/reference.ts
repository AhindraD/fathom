import { createRegistry, ObservationV1, type Observation } from "@fathom/contracts";

type Registry = ReturnType<typeof createRegistry>;
type Mapping = {
  tokenId: string;
  shareId: string;
  issuer: string;
  network: string;
  mint: string;
};

// Input is USD per raw whole token, before the display multiplier.
// The caller supplies the exchange session from an eligible calendar.
export function compareTracker(
  registry: Registry, mapping: Mapping, token: Observation, reference: Observation | null,
  session: "regular" | "closed", lastClose?: string,
) {
  const t = ObservationV1.parse(token);
  const instrument = registry.lookup(mapping.tokenId, t.observedAt);
  if (instrument?.kind !== "token" || instrument.mint !== mapping.mint ||
      instrument.network !== mapping.network || instrument.issuer !== mapping.issuer ||
      t.instrumentId !== instrument.id || t.unit !== "USD/raw-token" ||
      t.priceKind !== "aggregate" || t.quality !== "fresh" || !t.value) {
    return { reason: "unverified-token" } as const;
  }
  const perShare = Number(t.value) / Number(instrument.multiplier);
  if (!Number.isFinite(perShare) || perShare <= 0) return { reason: "invalid-price" } as const;
  if (!reference) return { reason: "missing-reference", perShare } as const;

  const r = ObservationV1.parse(reference);
  const share = registry.lookup(mapping.shareId, r.observedAt);
  if (share?.kind !== "share" || share.underlyingId !== instrument.underlyingId ||
      r.instrumentId !== share.id || r.priceKind !== "reference" || r.unit !== "USD/share" ||
      r.session !== "regular" || !r.value || Number(r.value) <= 0) {
    return { reason: "invalid-reference", perShare } as const;
  }
  const ageMs = Date.parse(t.observedAt) - Date.parse(r.observedAt);
  const aligned = session === "regular"
    ? r.quality === "fresh" && ageMs <= 60_000
    : lastClose === r.observedAt && (r.quality === "fresh" || r.quality === "stale");
  // A split between observations requires a separately verified adjusted close.
  if (!aligned || ageMs < 0 || r.observedAt < instrument.validFrom) {
    return { reason: "unaligned", perShare } as const;
  }
  return {
    basis: session === "regular" ? "premium" : "change-versus-close",
    perShare, ageMs, percent: 100 * (perShare / Number(r.value) - 1),
  } as const;
}
