import { createRegistry, ObservationV1 } from "@fathom/contracts";
import { expect, it } from "vitest";
import { compareTracker } from "./reference";

const friday = "2026-12-11T21:00:00.000Z";
const saturday = "2026-12-12T21:00:00.000Z";
const monday = "2026-12-14T14:30:00.000Z";
const mapping = { tokenId:"tracker", shareId:"share", mint:"sample", issuer:"fixture", network:"offline" };
const common = { version:1, issuer:"fixture", underlyingId:"nvidia", quote:"USD", validFrom:"2026-01-01T00:00:00.000Z", validUntil:null, multiplier:"1", decimals:6 };
const token = { ...common, kind:"token", id:"tracker", symbol:"NVDAx", mint:"sample", network:"offline" };
const registry = createRegistry([
  { ...token, validUntil:monday },
  { ...token, validFrom:monday, multiplier:"2" },
  { ...common, kind:"share", id:"share", symbol:"NVDA", venue:"test", securityId:"synthetic" },
]);
function observe(at:string, share=false, value="102") {
  return ObservationV1.parse({
    version:1, id:at, source:"synthetic", observedAt:at, receivedAt:at, delayMs:0,
    instrumentId:share?"share":"tracker", unit:share?"USD/share":"USD/raw-token",
    session:share?"regular":"continuous", priceKind:share?"reference":"aggregate", quality:"fresh", value,
  });
}
const close = observe(friday,true,"100");

it("reports a weekend move versus the verified close, with age", () => {
  const result = compareTracker(registry,mapping,observe(saturday),{...close,quality:"stale"},"closed",friday);
  expect(result.basis).toBe("change-versus-close");
  expect(result.percent).toBeCloseTo(2);
  expect(result.ageMs).toBe(86400000);
});
it("normalizes once on a two-for-one split at Monday open", () => {
  const result = compareTracker(registry,mapping,observe(monday),observe(monday,true,"50"),"regular");
  expect(result.perShare).toBe(51);
  expect(result.percent).toBeCloseTo(2);
  expect(result.basis).toBe("premium");
});
it("never carries an unadjusted close across a split or treats it as current", () => {
  expect(compareTracker(registry,mapping,observe(monday),close,"closed",friday).reason).toBe("unaligned");
  expect(compareTracker(registry,mapping,observe(monday),close,"regular").percent).toBeUndefined();
  expect(compareTracker(registry,mapping,observe(saturday),close,"closed").percent).toBeUndefined();
});
it("suppresses spreads for missing prices, wrong mints and incorrect units", () => {
  expect(compareTracker(registry,mapping,observe(friday),null,"regular").reason).toBe("missing-reference");
  expect(compareTracker(registry,{...mapping,mint:"other"},observe(friday),close,"regular").reason).toBe("unverified-token");
  expect(compareTracker(registry,mapping,observe(friday),{...close,unit:"USDC/share"},"regular").percent).toBeUndefined();
});
