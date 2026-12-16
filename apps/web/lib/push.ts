import type { AlertEvent } from "@fathom/portfolio/alerts";

/** Only browser vendors' push services may be called. The server posts to the subscriber's endpoint, so an arbitrary URL would be a request forgery path. */
const PUSH_HOSTS: RegExp[] = [
  /^fcm\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /^[a-z0-9-]+\.push\.services\.mozilla\.com$/,
  /^web\.push\.apple\.com$/,
  /^[a-z0-9.-]+\.notify\.windows\.com$/,
];

export type PushSub = { endpoint: string; p256dh: string; auth: string };
export type StoredSub = PushSub & { detail: boolean };
const B64URL = /^[A-Za-z0-9_-]+={0,2}$/;

export function validateSubscription(input: unknown): PushSub | null {
  const value = input as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  if (typeof value?.endpoint !== "string" || value.endpoint.length > 1000) return null;
  const p256dh = value.keys?.p256dh;
  const auth = value.keys?.auth;
  if (typeof p256dh !== "string" || typeof auth !== "string" || !B64URL.test(p256dh) || !B64URL.test(auth) || p256dh.length < 80 || p256dh.length > 100 || auth.length < 20 || auth.length > 30) return null;
  let url: URL;
  try {
    url = new URL(value.endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port || !PUSH_HOSTS.some((host) => host.test(url.hostname))) return null;
  return { endpoint: url.href, p256dh, auth };
}

export const GENERIC_BODY = "An alert you saved has crossed. Open Fathom to see it.";

/** The notification body is generic unless the subscriber chose to see details, because lock screens are shared surfaces. */
export function pushPayload(events: AlertEvent[], detail: boolean): string {
  const [first] = events;
  const body =
    events.length === 0
      ? GENERIC_BODY
      : !detail
        ? events.length === 1
          ? GENERIC_BODY
          : `${events.length} alerts you saved have crossed. Open Fathom to see them.`
        : events.length === 1
          ? first.text
          : `${first.text} and ${events.length - 1} more.`;
  return JSON.stringify({ v: 1, title: "Fathom alert", body, tag: first?.id ?? "fathom-alert" });
}

export type SendResult = { status: number };
export type Sender = (sub: PushSub, payload: string) => Promise<SendResult>;

export type PushStore = {
  list(owner: string): Promise<StoredSub[]>;
  removeGone(endpoint: string): Promise<void>;
};

export type Delivery = { sent: number; removed: number; failed: number };

/** Sends one summary per subscribed browser. A subscription the push service reports as gone (404, 410) is deleted, which is how a revoked permission is cleaned up. Failures never undo the alert. */
export async function notifyOwner(store: PushStore, send: Sender, owner: string, events: AlertEvent[]): Promise<Delivery> {
  if (events.length === 0) return { sent: 0, removed: 0, failed: 0 };
  return deliver(store, send, owner, (detail) => pushPayload(events, detail));
}

export const TEST_BODY = "Test notification. Your alerts will arrive like this.";

export function notifyTest(store: PushStore, send: Sender, owner: string): Promise<Delivery> {
  return deliver(store, send, owner, () => JSON.stringify({ v: 1, title: "Fathom", body: TEST_BODY, tag: "fathom-test" }));
}

async function deliver(store: PushStore, send: Sender, owner: string, payloadFor: (detail: boolean) => string): Promise<Delivery> {
  const delivery: Delivery = { sent: 0, removed: 0, failed: 0 };
  for (const sub of await store.list(owner)) {
    try {
      const { status } = await send(sub, payloadFor(sub.detail));
      if (status >= 200 && status < 300) delivery.sent += 1;
      else if (status === 404 || status === 410) {
        await store.removeGone(sub.endpoint);
        delivery.removed += 1;
      } else delivery.failed += 1;
    } catch {
      delivery.failed += 1;
    }
  }
  return delivery;
}
