"use client";

import { useCallback, useEffect, useState } from "react";

type State =
  | { status: "checking" }
  | { status: "unsupported" }
  | { status: "unconfigured" }
  | { status: "blocked" }
  | { status: "off" }
  | { status: "on"; detail: boolean; endpoint: string };

const json = { "Content-Type": "application/json" };
const button = "cursor-pointer rounded-xl border border-line px-3 py-1.5 text-sm text-ink disabled:opacity-50";

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = base64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (base64url.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** Optional browser notifications for the signed-in wallet. Off until the user turns them on and the browser grants permission. */
export function Notifications() {
  const [state, setState] = useState<State>({ status: "checking" });
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!supported()) return setState({ status: "unsupported" });
    const key = await fetch("/api/push/key", { cache: "no-store" }).catch(() => null);
    if (!key?.ok) return setState({ status: "unconfigured" });
    const registration = await navigator.serviceWorker.getRegistration("/");
    const subscription = await registration?.pushManager.getSubscription();
    if (Notification.permission === "denied") {
      return setState({ status: "blocked" });
    }
    if (!subscription) return setState({ status: "off" });
    const status = await fetch("/api/push/status", { method: "POST", headers: json, body: JSON.stringify({ endpoint: subscription.endpoint }) }).catch(() => null);
    const body = status?.ok ? ((await status.json()) as { subscribed: boolean; detail: boolean }) : null;
    setState(body?.subscribed ? { status: "on", detail: body.detail, endpoint: subscription.endpoint } : { status: "off" });
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function save(subscription: PushSubscription, detail: boolean) {
    const response = await fetch("/api/push/subscribe", { method: "POST", headers: json, body: JSON.stringify({ subscription: subscription.toJSON(), detail }) });
    if (!response.ok) throw new Error("Notifications could not be saved on your account.");
  }

  async function turnOn() {
    setMessage(null);
    setBusy(true);
    try {
      const key = await fetch("/api/push/key", { cache: "no-store" });
      if (!key.ok) return setState({ status: "unconfigured" });
      const { publicKey } = (await key.json()) as { publicKey: string };
      if ((await Notification.requestPermission()) !== "granted") {
        setState({ status: "blocked" });
        return;
      }
      const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
      try {
        await save(subscription, false);
      } catch (error) {
        await subscription.unsubscribe().catch(() => undefined);
        throw error;
      }
      setState({ status: "on", detail: false, endpoint: subscription.endpoint });
    } catch (error) {
      setMessage(error instanceof Error && error.message ? error.message : "Notifications could not be turned on.");
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    if (state.status !== "on") return;
    setMessage(null);
    setBusy(true);
    try {
      const response = await fetch("/api/push/subscribe", { method: "DELETE", headers: json, body: JSON.stringify({ endpoint: state.endpoint }) });
      if (!response.ok) throw new Error("Notifications could not be turned off right now. Try again.");
      const registration = await navigator.serviceWorker.getRegistration("/");
      await (await registration?.pushManager.getSubscription())?.unsubscribe().catch(() => undefined);
      setState({ status: "off" });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Notifications could not be turned off.");
    } finally {
      setBusy(false);
    }
  }

  async function setDetail(detail: boolean) {
    if (state.status !== "on") return;
    setMessage(null);
    setState({ ...state, detail });
    const registration = await navigator.serviceWorker.getRegistration("/");
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return void refresh();
    try {
      await save(subscription, detail);
    } catch (error) {
      setState(state);
      setMessage(error instanceof Error ? error.message : "That choice could not be saved.");
    }
  }

  async function test() {
    setMessage(null);
    setBusy(true);
    const response = await fetch("/api/push/test", { method: "POST", headers: json }).catch(() => null);
    const body = response?.ok ? ((await response.json()) as { sent: number; removed: number }) : null;
    setBusy(false);
    if (!body) setMessage("The test could not be sent right now.");
    else if (body.sent === 0) {
      setMessage("The push service did not accept the test. Turn notifications off and on again.");
      void refresh();
    } else setMessage("Test sent. It should appear within a few seconds.");
  }

  return (
    <div aria-label="Notifications" role="group" className="mt-3 border-t border-line pt-3 text-sm">
      <p className="font-semibold">Notifications</p>
      {state.status === "checking" && <p className="text-ink-2">Checking this browser…</p>}
      {state.status === "unsupported" && <p className="text-ink-2">This browser cannot receive push notifications. The inbox still works. On iPhone, add Fathom to the home screen first.</p>}
      {state.status === "unconfigured" && <p className="text-ink-2">Push notifications are not set up on this server, so alerts stay in the inbox.</p>}
      {state.status === "blocked" && (
        <p role="status" className="text-ink-2">
          Notifications are blocked for this site in your browser. Allow them in the browser&apos;s site settings and reload if you want them. Nothing is sent to this browser meanwhile.
        </p>
      )}
      {state.status === "off" && (
        <div className="mt-1 space-y-2">
          <p className="text-ink-2">Get a notification on this device when an alert crosses, even with Fathom closed. The browser asks for permission first.</p>
          <button onClick={() => void turnOn()} disabled={busy} className={button}>
            {busy ? "Turning on…" : "Turn on notifications"}
          </button>
        </div>
      )}
      {state.status === "on" && (
        <div className="mt-1 space-y-2">
          <p role="status">Notifications are on for this browser. They say that an alert crossed and nothing more unless you choose otherwise.</p>
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={state.detail} onChange={(e) => void setDetail(e.target.checked)} className="mt-1" />
            <span>
              Show the alert text in the notification. It can then appear on a locked screen.
            </span>
          </label>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => void test()} disabled={busy} className={button}>
              Send a test
            </button>
            <button onClick={() => void turnOff()} disabled={busy} className={button}>
              Turn off notifications
            </button>
          </div>
        </div>
      )}
      {message && (
        <p role="alert" className="mt-2">
          {message}
        </p>
      )}
    </div>
  );
}
