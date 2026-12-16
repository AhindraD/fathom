import { ReportSchema, publicView, verifyReport, type Report } from "@fathom/portfolio/report";

export const MAX_BODY_CHARS = 30_000;

/**
 * The report in a summary request is untrusted input from the browser. It must parse strictly, verify against its own evidence,
 * and is reduced to its public copy before anything is sent to a model. A report with no claims has nothing to summarize.
 */
export function parseSummaryRequest(text: string): { ok: true; report: Report } | { ok: false } {
  if (text.length > MAX_BODY_CHARS) return { ok: false };
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return { ok: false };
  }
  const wrapper = body as { report?: unknown } | null;
  const parsed = ReportSchema.safeParse(wrapper?.report);
  if (!parsed.success || !verifyReport(parsed.data).ok) return { ok: false };
  const report = publicView(parsed.data);
  if (report.claims.length === 0 || !verifyReport(report).ok) return { ok: false };
  return { ok: true, report };
}

/** A process-wide daily ceiling on model calls, so an open page cannot run up a bill. */
export function createDailyCap(max: number, clock: () => number = Date.now) {
  let day = "";
  let used = 0;
  return () => {
    const today = new Date(clock()).toISOString().slice(0, 10);
    if (today !== day) {
      day = today;
      used = 0;
    }
    if (used >= max) return false;
    used += 1;
    return true;
  };
}
