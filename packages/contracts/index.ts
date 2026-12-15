import { z } from "zod";

const identifier = z.string().min(1).max(128).regex(/^\S+$/);
// Canonical UTC milliseconds make half-open intervals comparable as strings.
const utc = z.iso.datetime({ precision: 3 });
const unsigned = z.string().max(128).regex(/^(0|[1-9]\d*)$/);
const decimal = z.string().max(128).regex(/^(0|[1-9]\d*)(\.\d+)?$/);
const positive = decimal.refine(value => /[1-9]/.test(value), "Expected a positive decimal");
const scale = z.int().min(0).max(255);

const common = {
  version: z.literal(1),
  id: identifier,
  underlyingId: identifier,
  symbol: identifier,
  issuer: identifier,
  quote: identifier,
  decimals: scale,
  validFrom: utc,
  validUntil: utc.nullable(),
  // A corporate action starts a new interval with a new display multiplier.
  multiplier: positive,
};

export const InstrumentV1 = z.discriminatedUnion("kind", [
  z.strictObject({ ...common, kind: z.literal("native"), network: identifier }),
  z.strictObject({ ...common, kind: z.literal("token"), network: identifier, mint: identifier }),
  z.strictObject({ ...common, kind: z.literal("share"), venue: identifier, securityId: identifier }),
  z.strictObject({ ...common, kind: z.literal("perp"), network: identifier, venue: identifier, marketId: identifier }),
]).refine(row => !row.validUntil || row.validUntil > row.validFrom, "Invalid effective interval").readonly();

export type Instrument = z.infer<typeof InstrumentV1>;

function identity(row: Instrument) {
  switch (row.kind) {
    case "native": return JSON.stringify([row.kind, row.network, row.underlyingId]);
    case "token": return JSON.stringify([row.kind, row.network, row.mint]);
    case "share": return JSON.stringify([row.kind, row.venue, row.securityId]);
    case "perp": return JSON.stringify([row.kind, row.network, row.venue, row.marketId]);
  }
}

export function createRegistry(input: unknown) {
  const rows = z.array(InstrumentV1).parse(input).sort((a,b) => a.validFrom.localeCompare(b.validFrom));
  const byId = new Map<string, Instrument>();
  const byIdentity = new Map<string, Instrument>();
  for (const row of rows) {
    const key = identity(row);
    const previous = byId.get(row.id);
    if (previous && (identity(previous) !== key || previous.underlyingId !== row.underlyingId)) {
      throw new Error("Instrument ID reassigned");
    }
    const last = byIdentity.get(key);
    if (last && (!last.validUntil || last.validUntil > row.validFrom)) {
      throw new Error("Overlapping instrument mappings");
    }
    byId.set(row.id, row);
    byIdentity.set(key, row);
  }

  function active(at: string) {
    utc.parse(at);
    return rows.filter(r => r.validFrom <= at && (!r.validUntil || at < r.validUntil));
  }
  return {
    lookup(id: string, at: string) {
      return active(at).find(r => r.id === id);
    },
    search(symbol: string, at: string) {
      return active(at).filter(r => r.symbol.toUpperCase() === symbol.toUpperCase());
    },
    compare(underlyingId: string, at: string) {
      return active(at).filter(r => r.underlyingId === underlyingId);
    },
  };
}

export const ObservationV1 = z.strictObject({
  version: z.literal(1),
  id: identifier,
  instrumentId: identifier,
  source: identifier,
  priceKind: z.enum(["aggregate","reference","mark","index","oracle","quote","fill"]),
  unit: identifier,
  session: z.enum(["continuous","regular","extended","closed","unknown"]),
  observedAt: utc,
  receivedAt: utc,
  delayMs: z.int().nonnegative().nullable(),
  quality: z.enum(["fresh","delayed","stale","partial","missing"]),
  value: decimal.nullable(),
}).refine(o => o.observedAt <= o.receivedAt, "Observation follows receipt")
  .refine(o => (o.quality === "missing") === (o.value === null), "Missing observations require null")
  .readonly();

export type Observation = z.infer<typeof ObservationV1>;

// Base units only. Display multipliers are independent of the on-chain scale.
export function formatUnits(raw: string, decimals: number): string {
  const digits = unsigned.parse(raw).padStart(scale.parse(decimals) + 1, "0");
  if (!decimals) return digits;
  const fraction = digits.slice(-decimals).replace(/0+$/, "");
  return digits.slice(0, -decimals) + (fraction ? "." + fraction : "");
}

export function parseUnits(amount: string, decimals: number): string {
  scale.parse(decimals);
  const [whole, fraction = ""] = z.string().max(384).regex(/^(0|[1-9]\d*)(\.\d+)?$/).parse(amount).split(".");
  if (fraction.length > decimals) throw new Error("Excess precision");
  return unsigned.parse((whole + fraction.padEnd(decimals, "0")).replace(/^0+(?=\d)/, ""));
}
