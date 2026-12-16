import { Alerts } from "./alerts";

export const metadata = { title: "Alerts · Fathom" };

export default function AlertsPage() {
  return (
    <div className="mx-auto w-full max-w-[56rem] px-5 py-9">
      <h1 className="text-3xl font-semibold tracking-tight">Alerts</h1>
      <p className="mt-2 max-w-[42rem] text-sm text-ink-2">
        Save a threshold on a public market reading and get one inbox message when it crosses. Rules stay in this browser unless you sign in with a wallet to keep
        them on your account. Nothing here reads your balances.
      </p>
      <Alerts />
    </div>
  );
}
