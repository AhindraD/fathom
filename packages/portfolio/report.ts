import { z } from "zod";

export const REPORT_VERSION = 1;
export const MAX_EVIDENCE = 40;
export const MAX_VERSIONS = 20;
/** Evidence older than this when the report is built is left out, so a report never presents a stale reading as current. */
export const MAX_EVIDENCE_AGE_MS = 15 * 60_000;
const FUTURE_SKEW_MS = 60_000;

const UNITS = { USD: { decimals: 2, suffix: " USD" }, percent: { decimals: 2, suffix: "%" }, "percent-8h": { decimals: 4, suffix: "% per eight-hour period" } } as const;
export type Unit = keyof typeof UNITS;

const iso = z.string().max(40).refine((s) => Number.isFinite(Date.parse(s)), "Not a date");
const Evidence = z.strictObject({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,40}$/),
  label: z.string().min(1).max(80),
  value: z.number().refine(Number.isFinite),
  unit: z.enum(["USD", "percent", "percent-8h"]),
  source: z.enum(["coingecko", "phoenix", "fmp", "fathom"]),
  observedAt: iso,
  visibility: z.enum(["public", "private"]),
});
const Claim = z.strictObject({ id: z.string().min(1).max(60), text: z.string().min(1).max(300), evidence: z.array(z.string()).min(1).max(6) });
export const ReportSchema = z.strictObject({
  v: z.literal(REPORT_VERSION),
  title: z.string().min(1).max(120),
  createdAt: iso,
  evidence: z.array(Evidence).max(MAX_EVIDENCE),
  claims: z.array(Claim).max(MAX_EVIDENCE),
  limitations: z.array(z.string().min(1).max(300)).max(MAX_EVIDENCE),
});
export type Evidence = z.infer<typeof Evidence>;
export type Report = z.infer<typeof ReportSchema>;
export type Claim = z.infer<typeof Claim>;

/** One formatting rule for every number a claim may carry. A claim may only state a value in exactly this form. */
export function formatValue(value: number, unit: Unit): string {
  return value.toFixed(UNITS[unit].decimals);
}
const withUnit = (e: Evidence) => formatValue(e.value, e.unit) + UNITS[e.unit].suffix;

type Reason = "missing" | "stale" | "future";
function usable(evidence: Evidence | undefined, nowMs: number): { ok: true; evidence: Evidence } | { ok: false; reason: Reason } {
  if (!evidence) return { ok: false, reason: "missing" };
  const age = nowMs - Date.parse(evidence.observedAt);
  if (age < -FUTURE_SKEW_MS) return { ok: false, reason: "future" };
  if (age > MAX_EVIDENCE_AGE_MS) return { ok: false, reason: "stale" };
  return { ok: true, evidence };
}

const NO_CLAIM: Record<Reason, string> = {
  missing: "was not available",
  stale: "was older than 15 minutes when the report was built",
  future: "carried a timestamp in the future and was discarded",
};

/**
 * Builds a report from dated readings. Each claim is a fixed sentence over evidence it names, so every number is traceable.
 * A reading that is missing, stale or from the future produces a limitation instead of a claim.
 */
export function buildReport(readings: Evidence[], nowMs: number): Report {
  const byId = new Map(readings.map((e) => [e.id, e]));
  const evidence = new Map<string, Evidence>();
  const claims: Claim[] = [];
  const limitations: string[] = [];

  const take = (id: string, name: string): Evidence | null => {
    const found = usable(byId.get(id), nowMs);
    if (!found.ok) {
      limitations.push(`The ${name} reading ${NO_CLAIM[found.reason]}, so no claim is made about it.`);
      return null;
    }
    evidence.set(id, found.evidence);
    return found.evidence;
  };
  const claim = (id: string, text: string, ids: string[]) => claims.push({ id, text, evidence: ids });

  const sol = take("sol-usd", "SOL / USD");
  if (sol) claim("sol-price", `SOL traded at ${withUnit(sol)}.`, [sol.id]);

  const mark = take("nvda-perp-mark", "NVDA-PERP mark");
  if (mark) claim("perp-mark", `The NVDA-PERP mark price was ${withUnit(mark)}.`, [mark.id]);
  const funding = take("nvda-perp-funding-8h", "NVDA-PERP funding");
  if (funding) {
    const side = funding.value > 0 ? "Longs pay shorts" : funding.value < 0 ? "Shorts pay longs" : "Neither side pays";
    claim("perp-funding", `The NVDA-PERP funding rate was ${withUnit(funding)}. ${side} at this rate.`, [funding.id]);
  }

  const tracker = take("nvdax-price", "NVDAx tracker");
  const share = take("nvda-share-price", "NVDA share");
  const gap = take("nvdax-vs-share", "tracker versus share comparison");
  if (tracker && share && gap) {
    const direction = gap.value > 0 ? "above" : gap.value < 0 ? "below" : "level with";
    const amount = gap.value === 0 ? "" : `${Math.abs(gap.value).toFixed(UNITS.percent.decimals)}% `;
    claim(
      "tracker-vs-share",
      `The NVDAx tracker traded at ${withUnit(tracker)}, ${amount}${direction} the NVDA share reference of ${withUnit(share)}. This is a price comparison, not a claim that the two are the same asset.`,
      [tracker.id, share.id, gap.id],
    );
  } else if (tracker) {
    claim("tracker-price", `The NVDAx tracker traded at ${withUnit(tracker)}. It was not compared with the share price.`, [tracker.id]);
  }

  for (const e of evidence.keys()) if (!claims.some((c) => c.evidence.includes(e))) evidence.delete(e);
  if (claims.length === 0) limitations.push("No reading was fresh enough, so this report makes no claims.");

  return {
    v: REPORT_VERSION,
    title: "Fathom research snapshot",
    createdAt: new Date(nowMs).toISOString(),
    evidence: [...evidence.values()],
    claims,
    limitations,
  };
}

export type Problem = { claim: string | null; reason: string };
const NUMBER = /\d[\d,]*(?:\.\d+)?/g;

/**
 * Rejects a report whose claims state anything the evidence does not support: an unknown or missing evidence ID, an evidence
 * list with duplicates, or a number in a claim that is not a formatted value of evidence the claim cites.
 */
export function verifyReport(report: Report): { ok: true } | { ok: false; problems: Problem[] } {
  const problems: Problem[] = [];
  const evidence = new Map<string, Evidence>();
  for (const e of report.evidence) {
    if (evidence.has(e.id)) problems.push({ claim: null, reason: `Evidence ${e.id} appears twice.` });
    evidence.set(e.id, e);
  }
  const seen = new Set<string>();
  for (const c of report.claims) {
    if (seen.has(c.id)) problems.push({ claim: c.id, reason: "Claim ID appears twice." });
    seen.add(c.id);
    const cited: Evidence[] = [];
    for (const id of c.evidence) {
      const e = evidence.get(id);
      if (!e) problems.push({ claim: c.id, reason: `Cites ${id}, which is not in the evidence.` });
      else cited.push(e);
    }
    const allowed = new Set(
      cited.flatMap((e) => {
        const text = formatValue(e.value, e.unit);
        return [text, text.replace(/^-/, "")];
      }),
    );
    for (const token of c.text.match(NUMBER) ?? []) {
      if (!allowed.has(token)) problems.push({ claim: c.id, reason: `States ${token}, which no cited evidence supports.` });
    }
  }
  for (const e of report.evidence) {
    if (!report.claims.some((c) => c.evidence.includes(e.id))) problems.push({ claim: null, reason: `Evidence ${e.id} supports no claim.` });
  }
  return problems.length === 0 ? { ok: true } : { ok: false, problems };
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/** The version identity: a hash of the content that matters, without the build time, so rebuilding identical evidence is not a new version. */
export async function contentHash(report: Report): Promise<string> {
  const content = { v: report.v, title: report.title, evidence: report.evidence, claims: report.claims, limitations: report.limitations };
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical(content)));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** What a shared copy may contain. Private evidence and every claim that cites it are removed, and the omission is stated. */
export function publicView(report: Report): Report {
  const privateIds = new Set(report.evidence.filter((e) => e.visibility === "private").map((e) => e.id));
  if (privateIds.size === 0) return report;
  const claims = report.claims.filter((c) => !c.evidence.some((id) => privateIds.has(id)));
  const kept = new Set(claims.flatMap((c) => c.evidence));
  return {
    ...report,
    evidence: report.evidence.filter((e) => e.visibility === "public" && kept.has(e.id)),
    claims,
    limitations: [...report.limitations, "Some claims based on private account data were left out of this copy."],
  };
}

export type Change = { id: string; label: string; kind: "added" | "removed" | "changed"; from?: string; to?: string };

/** Evidence differences between two versions, in the order of the newer report. */
export function diffReports(previous: Report, next: Report): Change[] {
  const before = new Map(previous.evidence.map((e) => [e.id, e]));
  const after = new Map(next.evidence.map((e) => [e.id, e]));
  const changes: Change[] = [];
  for (const e of next.evidence) {
    const old = before.get(e.id);
    if (!old) changes.push({ id: e.id, label: e.label, kind: "added", to: withUnit(e) });
    else if (old.value !== e.value || old.unit !== e.unit) changes.push({ id: e.id, label: e.label, kind: "changed", from: withUnit(old), to: withUnit(e) });
  }
  for (const e of previous.evidence) if (!after.has(e.id)) changes.push({ id: e.id, label: e.label, kind: "removed", from: withUnit(e) });
  return changes;
}

const Stored = z.strictObject({ id: z.string().regex(/^[a-f0-9]{64}$/), report: ReportSchema });
export const VersionsSchema = z.strictObject({ v: z.literal(1), versions: z.array(Stored).max(MAX_VERSIONS) });
export type Versions = z.infer<typeof VersionsSchema>;
export type Stored = z.infer<typeof Stored>;
export const emptyVersions = (): Versions => ({ v: 1, versions: [] });

/** Reads saved versions, accepting only a store whose every report is well formed and verifies. Anything else is rejected whole. */
export function parseVersions(raw: unknown): Versions | null {
  const parsed = VersionsSchema.safeParse(raw);
  if (!parsed.success) return null;
  return parsed.data.versions.every((s) => verifyReport(s.report).ok) ? parsed.data : null;
}

/** Newest first. A report identical to the latest saved one is not stored again. */
export function addVersion(versions: Versions, id: string, report: Report): { versions: Versions; added: boolean } {
  if (versions.versions[0]?.id === id) return { versions, added: false };
  return { versions: { v: 1, versions: [{ id, report }, ...versions.versions].slice(0, MAX_VERSIONS) }, added: true };
}

export function toMarkdown(report: Report): string {
  const lines = [`# ${report.title}`, "", `Built ${report.createdAt}. Every number below is a dated reading listed under Evidence.`, "", "## Claims", ""];
  const index = new Map(report.evidence.map((e, i) => [e.id, i + 1]));
  for (const c of report.claims) lines.push(`- ${c.text} ${c.evidence.map((id) => `[${index.get(id)}]`).join("")}`);
  if (report.claims.length === 0) lines.push("- None.");
  lines.push("", "## Evidence", "");
  for (const e of report.evidence) lines.push(`${index.get(e.id)}. ${e.label}: ${withUnit(e)} (${e.source}, observed ${e.observedAt})`);
  if (report.limitations.length) lines.push("", "## Limitations", "", ...report.limitations.map((l) => `- ${l}`));
  return lines.join("\n") + "\n";
}
