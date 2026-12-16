"use client";

import { useEffect, useMemo, useState } from "react";
import {
  addVersion, buildReport, contentHash, diffReports, emptyVersions, formatValue, parseVersions, publicView, toMarkdown, verifyReport,
  type Evidence, type Report, type Versions,
} from "@fathom/portfolio/report";
import { evidenceFrom } from "@/lib/report-evidence";
import { SummaryPanel } from "./summary-panel";

const KEY = "fathom.reports.v1";
const SUFFIX: Record<Evidence["unit"], string> = { USD: " USD", percent: "%", "percent-8h": "% per eight-hour period" };
const utc = (iso: string) => new Date(iso).toUTCString().replace(" GMT", " UTC");
const show = (e: Evidence) => formatValue(e.value, e.unit) + SUFFIX[e.unit];
const button = "cursor-pointer rounded-xl border border-line px-3 py-1.5 text-sm text-ink disabled:opacity-50";

async function fetchJson(url: string): Promise<unknown> {
  try {
    const response = await fetch(url, { cache: "no-store" });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

type Load = { status: "loading" } | { status: "corrupt" } | { status: "ready"; versions: Versions };

function readLocal(): Load {
  const raw = localStorage.getItem(KEY);
  if (raw === null) return { status: "ready", versions: emptyVersions() };
  try {
    const versions = parseVersions(JSON.parse(raw));
    return versions ? { status: "ready", versions } : { status: "corrupt" };
  } catch {
    return { status: "corrupt" };
  }
}

function download(name: string, type: string, body: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export function Reports() {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setLoad(readLocal());
  }, []);

  const versions = load.status === "ready" ? load.versions.versions : [];
  const current = versions[selected] ?? null;
  const previous = versions[selected + 1] ?? null;
  const changes = useMemo(() => (current && previous ? diffReports(previous.report, current.report) : null), [current, previous]);

  function persist(next: Versions) {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      setNotice("This browser could not save the version, so it is shown but will be gone after a reload.");
    }
    setLoad({ status: "ready", versions: next });
  }

  async function build() {
    if (load.status !== "ready") return;
    setBusy(true);
    setNotice(null);
    const [sol, perp, nvidia] = await Promise.all([fetchJson("/api/sol"), fetchJson("/api/research/perp"), fetchJson("/api/research/nvidia")]);
    const report = buildReport(evidenceFrom(sol, perp, nvidia), Date.now());
    const check = verifyReport(report);
    if (!check.ok) {
      setNotice("The report was not saved because a claim did not match its evidence.");
      setBusy(false);
      return;
    }
    const added = addVersion(load.versions, await contentHash(report), report);
    if (!added.added) setNotice("The readings are unchanged since the latest version, so no new version was saved.");
    else persist(added.versions);
    setSelected(0);
    setBusy(false);
  }

  function clearAll() {
    localStorage.removeItem(KEY);
    setLoad({ status: "ready", versions: emptyVersions() });
    setSelected(0);
    setNotice(null);
  }

  const shared = (report: Report) => publicView(report);

  return (
    <div className="mt-6 space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => void build()} disabled={busy || load.status !== "ready"} className={button}>
          {busy ? "Reading the sources…" : "Build a report from current readings"}
        </button>
        {versions.length > 0 && (
          <button onClick={clearAll} className={button}>
            Delete saved versions
          </button>
        )}
      </div>
      {notice && (
        <p role="status" className="text-sm text-ink-2">
          {notice}
        </p>
      )}
      {load.status === "corrupt" && (
        <div role="alert" className="rounded-xl border border-line p-3 text-sm">
          <p>The saved versions in this browser could not be read, so they were left untouched.</p>
          <button onClick={clearAll} className={`${button} mt-2`}>
            Discard unreadable versions
          </button>
        </div>
      )}
      {load.status === "ready" && versions.length === 0 && <p className="text-sm text-ink-2">No report yet. Build one to see its claims and the readings behind them.</p>}

      {current && (
        <div className="grid gap-6 md:grid-cols-[1fr_16rem]">
          <section aria-label="Report" className="space-y-5">
            <div>
              <h2 className="text-xl font-semibold">{current.report.title}</h2>
              <p className="text-sm text-ink-2">
                Built {utc(current.report.createdAt)} · version {current.id.slice(0, 8)}
              </p>
            </div>
            <div>
              <h3 className="font-semibold">Claims</h3>
              {current.report.claims.length === 0 ? (
                <p className="text-sm text-ink-2">This report makes no claims.</p>
              ) : (
                <ul className="mt-2 space-y-2 text-sm">
                  {current.report.claims.map((claim) => (
                    <li key={claim.id}>
                      {claim.text}{" "}
                      {claim.evidence.map((id) => {
                        const n = current.report.evidence.findIndex((e) => e.id === id) + 1;
                        return (
                          <a key={id} href={`#evidence-${id}`} aria-label={`Evidence ${n}`} className="text-brand underline">
                            [{n}]
                          </a>
                        );
                      })}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <SummaryPanel key={current.id} report={current.report} />
            {current.report.limitations.length > 0 && (
              <div aria-label="Limitations" role="group">
                <h3 className="font-semibold">Limitations</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                  {current.report.limitations.map((limitation) => (
                    <li key={limitation}>{limitation}</li>
                  ))}
                </ul>
              </div>
            )}
            <div aria-label="Evidence" role="group">
              <h3 className="font-semibold">Evidence</h3>
              {current.report.evidence.length === 0 ? (
                <p className="text-sm text-ink-2">No reading was fresh enough to cite.</p>
              ) : (
                <ol className="mt-2 space-y-2 text-sm">
                  {current.report.evidence.map((e, i) => (
                    <li key={e.id} id={`evidence-${e.id}`}>
                      <span className="font-medium">
                        {i + 1}. {e.label}: {show(e)}
                      </span>
                      <br />
                      <span className="text-ink-2">
                        {e.source}, observed {utc(e.observedAt)}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
            {changes && (
              <div aria-label="Changes since the previous version" role="group">
                <h3 className="font-semibold">Changes since the previous version</h3>
                {changes.length === 0 ? (
                  <p className="text-sm text-ink-2">No reading changed.</p>
                ) : (
                  <ul className="mt-2 space-y-1 text-sm">
                    {changes.map((change) => (
                      <li key={change.id}>
                        {change.label}:{" "}
                        {change.kind === "changed" ? `${change.from} to ${change.to}` : change.kind === "added" ? `added at ${change.to}` : `removed (was ${change.from})`}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button onClick={() => download(`fathom-report-${current.id.slice(0, 8)}.md`, "text/markdown", toMarkdown(shared(current.report)))} className={button}>
                Download Markdown
              </button>
              <button
                onClick={() => download(`fathom-report-${current.id.slice(0, 8)}.json`, "application/json", JSON.stringify(shared(current.report), null, 2))}
                className={button}
              >
                Download JSON
              </button>
            </div>
          </section>

          <section aria-label="Versions">
            <h3 className="font-semibold">Versions</h3>
            <ul className="mt-2 space-y-1 text-sm">
              {versions.map((version, i) => (
                <li key={version.id}>
                  <button
                    onClick={() => setSelected(i)}
                    aria-current={i === selected ? "true" : undefined}
                    className={`w-full cursor-pointer rounded-lg border px-2 py-1.5 text-left ${i === selected ? "border-brand" : "border-line"}`}
                  >
                    {utc(version.report.createdAt)}
                    <br />
                    <span className="text-ink-2">{version.id.slice(0, 8)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
