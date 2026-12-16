import { describe, expect, it } from "vitest";
import {
  MAX_VERSIONS, addVersion, buildReport, contentHash, diffReports, emptyVersions, parseVersions, publicView, toMarkdown, verifyReport,
  type Evidence, type Report,
} from "./report";

const NOW = Date.parse("2026-12-16T10:00:00Z");
const at = (agoMs: number) => new Date(NOW - agoMs).toISOString();
const ev = (id: string, value: number, unit: Evidence["unit"], over: Partial<Evidence> = {}): Evidence => ({
  id, label: id, value, unit, source: "coingecko", observedAt: at(60_000), visibility: "public", ...over,
});
const full = (): Evidence[] => [
  ev("sol-usd", 140.123, "USD"),
  ev("nvda-perp-mark", 190.5, "USD", { source: "phoenix" }),
  ev("nvda-perp-funding-8h", 0.002, "percent-8h", { source: "phoenix" }),
  ev("nvdax-price", 191.2, "USD"),
  ev("nvda-share-price", 190, "USD", { source: "fmp" }),
  ev("nvdax-vs-share", 0.6316, "percent", { source: "fathom" }),
];
const clone = (r: Report): Report => JSON.parse(JSON.stringify(r));

describe("buildReport", () => {
  it("states each number once in a fixed form and cites the dated evidence behind it", () => {
    const report = buildReport(full(), NOW);
    expect(report.claims.map((c) => c.id)).toEqual(["sol-price", "perp-mark", "perp-funding", "tracker-vs-share"]);
    expect(report.claims[0].text).toBe("SOL traded at 140.12 USD.");
    expect(report.claims[2].text).toBe("The NVDA-PERP funding rate was 0.0020% per eight-hour period. Longs pay shorts at this rate.");
    expect(report.claims[3].text).toContain("0.63% above the NVDA share reference of 190.00 USD");
    expect(report.claims[3].evidence).toEqual(["nvdax-price", "nvda-share-price", "nvdax-vs-share"]);
    expect(report.limitations).toEqual([]);
    expect(verifyReport(report)).toEqual({ ok: true });
  });

  it("makes no claim from a missing, stale or future-dated reading and says so", () => {
    const readings = full()
      .filter((e) => e.id !== "nvda-perp-mark")
      .map((e) => (e.id === "sol-usd" ? { ...e, observedAt: at(16 * 60_000) } : e.id === "nvda-perp-funding-8h" ? { ...e, observedAt: at(-5 * 60_000) } : e));
    const report = buildReport(readings, NOW);
    expect(report.claims.map((c) => c.id)).toEqual(["tracker-vs-share"]);
    expect(report.limitations).toHaveLength(3);
    expect(report.limitations.join(" ")).toMatch(/SOL \/ USD reading was older than 15 minutes/);
    expect(report.limitations.join(" ")).toMatch(/NVDA-PERP mark reading was not available/);
    expect(report.limitations.join(" ")).toMatch(/funding reading carried a timestamp in the future/);
    expect(report.evidence.map((e) => e.id)).toEqual(["nvdax-price", "nvda-share-price", "nvdax-vs-share"]);
    expect(verifyReport(report)).toEqual({ ok: true });
  });

  it("states a tracker price without a comparison when the share reference or comparison is withheld", () => {
    const report = buildReport(full().filter((e) => e.id !== "nvdax-vs-share" && e.id !== "nvda-share-price" && e.id.startsWith("nvdax")), NOW);
    expect(report.claims.map((c) => c.id)).toEqual(["tracker-price"]);
    expect(report.claims[0].text).toContain("not compared with the share price");
    expect(report.evidence.map((e) => e.id)).toEqual(["nvdax-price"]);
    expect(verifyReport(report)).toEqual({ ok: true });
  });

  it("with nothing usable it produces an empty report that says why, never a fabricated number", () => {
    const report = buildReport([], NOW);
    expect(report.claims).toEqual([]);
    expect(report.evidence).toEqual([]);
    expect(report.limitations.at(-1)).toBe("No reading was fresh enough, so this report makes no claims.");
    expect(verifyReport(report)).toEqual({ ok: true });
  });

  it("describes a negative and a zero gap and funding in the right direction", () => {
    const report = buildReport(full().map((e) => (e.id === "nvdax-vs-share" ? { ...e, value: -1.5 } : e.id === "nvda-perp-funding-8h" ? { ...e, value: -0.01 } : e)), NOW);
    expect(report.claims.find((c) => c.id === "tracker-vs-share")?.text).toContain("1.50% below the NVDA share");
    expect(report.claims.find((c) => c.id === "perp-funding")?.text).toContain("-0.0100% per eight-hour period. Shorts pay longs");
    expect(verifyReport(report)).toEqual({ ok: true });
    const level = buildReport(full().map((e) => (e.id === "nvdax-vs-share" ? { ...e, value: 0 } : e)), NOW);
    expect(level.claims.find((c) => c.id === "tracker-vs-share")?.text).toContain("level with the NVDA share");
    expect(verifyReport(level)).toEqual({ ok: true });
  });
});

describe("verifyReport", () => {
  it("rejects a number the cited evidence does not support", () => {
    const report = clone(buildReport(full(), NOW));
    report.claims[0].text = "SOL traded at 150.00 USD.";
    const result = verifyReport(report);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problems).toEqual([{ claim: "sol-price", reason: "States 150.00, which no cited evidence supports." }]);
  });

  it("rejects a claim that borrows a number from evidence it does not cite", () => {
    const report = clone(buildReport(full(), NOW));
    report.claims[0].text = "SOL traded at 190.50 USD.";
    expect(verifyReport(report).ok).toBe(false);
  });

  it("rejects unknown, duplicate and unused evidence and duplicate claim IDs", () => {
    const report = clone(buildReport(full(), NOW));
    report.claims[0].evidence = ["ghost"];
    report.evidence.push({ ...report.evidence[1] });
    report.claims.push({ ...report.claims[1] });
    const result = verifyReport(report);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const reasons = result.problems.map((p) => p.reason).join("|");
      expect(reasons).toContain("Cites ghost, which is not in the evidence.");
      expect(reasons).toContain("Evidence nvda-perp-mark appears twice.");
      expect(reasons).toContain("Claim ID appears twice.");
      expect(reasons).toContain("Evidence sol-usd supports no claim.");
    }
  });
});

describe("contentHash and versions", () => {
  it("ignores the build time but changes with any number", async () => {
    const a = buildReport(full(), NOW);
    const b = buildReport(full(), NOW + 1000);
    expect(a.createdAt).not.toBe(b.createdAt);
    expect(await contentHash(a)).toBe(await contentHash(b));
    expect(await contentHash(a)).toMatch(/^[a-f0-9]{64}$/);
    const moved = buildReport(full().map((e) => (e.id === "sol-usd" ? { ...e, value: 141 } : e)), NOW);
    expect(await contentHash(moved)).not.toBe(await contentHash(a));
  });

  it("stores newest first, skips an identical latest version and caps the history", async () => {
    const report = buildReport(full(), NOW);
    const id = await contentHash(report);
    let versions = emptyVersions();
    expect(addVersion(versions, id, report).added).toBe(true);
    versions = addVersion(versions, id, report).versions;
    expect(addVersion(versions, id, report).added).toBe(false);
    for (let i = 0; i < MAX_VERSIONS + 5; i++) versions = addVersion(versions, i.toString(16).padStart(64, "0"), report).versions;
    expect(versions.versions).toHaveLength(MAX_VERSIONS);
    expect(versions.versions[0].id).toBe((MAX_VERSIONS + 4).toString(16).padStart(64, "0"));
  });

  it("reads only a store whose reports all verify", async () => {
    const report = buildReport(full(), NOW);
    const store = addVersion(emptyVersions(), await contentHash(report), report).versions;
    expect(parseVersions(JSON.parse(JSON.stringify(store)))).toEqual(store);
    const forged = clone(report);
    forged.claims[0].text = "SOL traded at 1.00 USD.";
    expect(parseVersions({ v: 1, versions: [{ id: "a".repeat(64), report: forged }] })).toBeNull();
    expect(parseVersions({ v: 2, versions: [] })).toBeNull();
    expect(parseVersions({ v: 1, versions: [{ id: "short", report }] })).toBeNull();
    expect(parseVersions({ v: 1, versions: [], extra: 1 })).toBeNull();
    expect(parseVersions(null)).toBeNull();
  });
});

describe("diffReports", () => {
  it("lists added, changed and removed evidence and nothing for equal values", () => {
    const before = buildReport(full().filter((e) => e.id !== "nvda-perp-mark"), NOW);
    const after = buildReport(full().map((e) => (e.id === "sol-usd" ? { ...e, value: 150 } : e)).filter((e) => e.id !== "nvda-perp-funding-8h"), NOW);
    expect(diffReports(before, after)).toEqual([
      { id: "sol-usd", label: "sol-usd", kind: "changed", from: "140.12 USD", to: "150.00 USD" },
      { id: "nvda-perp-mark", label: "nvda-perp-mark", kind: "added", to: "190.50 USD" },
      { id: "nvda-perp-funding-8h", label: "nvda-perp-funding-8h", kind: "removed", from: "0.0020% per eight-hour period" },
    ]);
    expect(diffReports(after, after)).toEqual([]);
  });
});

describe("publicView", () => {
  it("removes private evidence and every claim that cites it, and says so", () => {
    const report = clone(buildReport(full(), NOW));
    report.evidence.push(ev("wallet-sol", 12.5, "USD", { visibility: "private" }));
    report.claims.push({ id: "holding", text: "Your wallet holds 12.50 USD of SOL.", evidence: ["wallet-sol", "sol-usd"] });
    expect(verifyReport(report)).toEqual({ ok: true });
    const shared = publicView(report);
    expect(JSON.stringify(shared)).not.toContain("wallet-sol");
    expect(JSON.stringify(shared)).not.toContain("12.50");
    expect(shared.claims.map((c) => c.id)).not.toContain("holding");
    expect(shared.claims).toHaveLength(report.claims.length - 1);
    expect(shared.limitations.at(-1)).toBe("Some claims based on private account data were left out of this copy.");
    expect(verifyReport(shared)).toEqual({ ok: true });
  });

  it("returns a public report unchanged", () => {
    const report = buildReport(full(), NOW);
    expect(publicView(report)).toBe(report);
  });
});

describe("toMarkdown", () => {
  it("numbers the evidence, cites it in each claim and keeps limitations", () => {
    const text = toMarkdown(buildReport(full().filter((e) => e.id !== "sol-usd"), NOW));
    expect(text).toContain("- The NVDA-PERP mark price was 190.50 USD. [1]");
    expect(text).toContain("1. nvda-perp-mark: 190.50 USD (phoenix, observed 2026-12-16T09:59:00.000Z)");
    expect(text).toContain("## Limitations");
  });
});
