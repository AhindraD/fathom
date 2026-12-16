import { Reports } from "./reports";

export const metadata = { title: "Reports · Fathom" };

export default function ReportsPage() {
  return (
    <div className="mx-auto w-full max-w-[56rem] px-5 py-9">
      <h1 className="text-3xl font-semibold tracking-tight">Reports</h1>
      <p className="mt-2 max-w-[42rem] text-sm text-ink-2">
        Build a dated snapshot of the public readings. Every number in a claim links to the reading behind it, and anything missing or out of date is listed as a
        limitation instead of being filled in. Versions stay in this browser. Nothing here reads your balances.
      </p>
      <Reports />
    </div>
  );
}
