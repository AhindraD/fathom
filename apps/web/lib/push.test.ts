import { describe, expect, it } from "vitest";
import type { AlertEvent } from "@fathom/portfolio/alerts";
import { GENERIC_BODY, TEST_BODY, notifyOwner, notifyTest, pushPayload, validateSubscription, type PushStore, type Sender, type StoredSub } from "./push";

const p256dh = "B" + "x".repeat(86);
const auth = "a".repeat(22);
const sub = (endpoint = "https://fcm.googleapis.com/fcm/send/abc", over: Partial<StoredSub> = {}): StoredSub => ({ endpoint, p256dh, auth, detail: false, ...over });
const event = (id: string, text = "SOL / USD is above 150.00. Last read 151.24."): AlertEvent => ({
  id, ruleId: "r", metric: "sol-usd", op: "above", threshold: 150, value: 151.24, observedAt: "2026-12-16T10:00:00.000Z", firedAt: "2026-12-16T10:00:01.000Z", source: "coingecko", text, read: false,
});

describe("validateSubscription", () => {
  const input = (endpoint: string) => ({ endpoint, keys: { p256dh, auth } });

  it("accepts the major browser push services", () => {
    for (const endpoint of [
      "https://fcm.googleapis.com/fcm/send/abc",
      "https://updates.push.services.mozilla.com/wpush/v2/abc",
      "https://web.push.apple.com/abc",
      "https://wns2-par02p.notify.windows.com/w/?token=abc",
    ]) {
      expect(validateSubscription(input(endpoint))?.endpoint).toBe(endpoint);
    }
  });

  it("refuses endpoints that are not a vendor push service, including lookalikes and internal hosts", () => {
    for (const endpoint of [
      "http://fcm.googleapis.com/fcm/send/abc",
      "https://fcm.googleapis.com.evil.example/x",
      "https://evil.example/fcm.googleapis.com",
      "https://127.0.0.1/x",
      "https://localhost/x",
      "https://169.254.169.254/latest",
      "https://user:pw@fcm.googleapis.com/x",
      "https://fcm.googleapis.com:8443/x",
      "ftp://fcm.googleapis.com/x",
      "not a url",
    ]) {
      expect(validateSubscription(input(endpoint))).toBeNull();
    }
  });

  it("refuses malformed keys and shapes", () => {
    expect(validateSubscription(null)).toBeNull();
    expect(validateSubscription({ endpoint: "https://fcm.googleapis.com/x" })).toBeNull();
    expect(validateSubscription({ endpoint: "https://fcm.googleapis.com/x", keys: { p256dh: "short", auth } })).toBeNull();
    expect(validateSubscription({ endpoint: "https://fcm.googleapis.com/x", keys: { p256dh, auth: "bad key!" + "a".repeat(20) } })).toBeNull();
    expect(validateSubscription({ endpoint: 5, keys: { p256dh, auth } })).toBeNull();
  });
});

describe("pushPayload", () => {
  it("is generic by default, with no metric, threshold or value, even for several events", () => {
    const one = JSON.parse(pushPayload([event("e1")], false));
    expect(one).toEqual({ v: 1, title: "Fathom alert", body: GENERIC_BODY, tag: "e1" });
    const many = JSON.parse(pushPayload([event("e1"), event("e2")], false));
    expect(many.body).toBe("2 alerts you saved have crossed. Open Fathom to see them.");
    expect(JSON.stringify([one, many])).not.toMatch(/SOL|150|151/);
  });

  it("shows the alert text only when the subscriber asked for details", () => {
    expect(JSON.parse(pushPayload([event("e1")], true)).body).toBe("SOL / USD is above 150.00. Last read 151.24.");
    expect(JSON.parse(pushPayload([event("e1"), event("e2")], true)).body).toBe("SOL / USD is above 150.00. Last read 151.24. and 1 more.");
  });

  it("stays far below the push size limit", () => {
    expect(pushPayload(Array.from({ length: 100 }, (_, i) => event("e" + i)), true).length).toBeLessThan(600);
  });
});

function fakeStore(initial: StoredSub[]) {
  const rows = [...initial];
  const store: PushStore = {
    async list() {
      return rows.map((r) => ({ ...r }));
    },
    async removeGone(endpoint) {
      const i = rows.findIndex((r) => r.endpoint === endpoint);
      if (i >= 0) rows.splice(i, 1);
    },
  };
  return { rows, store };
}

describe("notifyOwner", () => {
  it("sends nothing for no events and nothing to an owner without subscriptions", async () => {
    const calls: string[] = [];
    const send: Sender = async (s) => (calls.push(s.endpoint), { status: 201 });
    expect(await notifyOwner(fakeStore([sub()]).store, send, "o", [])).toEqual({ sent: 0, removed: 0, failed: 0 });
    expect(await notifyOwner(fakeStore([]).store, send, "o", [event("e1")])).toEqual({ sent: 0, removed: 0, failed: 0 });
    expect(calls).toEqual([]);
  });

  it("sends one summary per browser, honoring each browser's detail choice", async () => {
    const bodies: Record<string, string> = {};
    const send: Sender = async (s, payload) => ((bodies[s.endpoint] = JSON.parse(payload).body), { status: 201 });
    const { store } = fakeStore([sub("https://fcm.googleapis.com/a"), sub("https://fcm.googleapis.com/b", { detail: true })]);
    expect(await notifyOwner(store, send, "o", [event("e1")])).toEqual({ sent: 2, removed: 0, failed: 0 });
    expect(bodies["https://fcm.googleapis.com/a"]).toBe(GENERIC_BODY);
    expect(bodies["https://fcm.googleapis.com/b"]).toContain("SOL / USD is above 150.00");
  });

  it("sends a test notification that says so, even to a browser that chose details", async () => {
    const bodies: string[] = [];
    const send: Sender = async (_s, payload) => (bodies.push(JSON.parse(payload).body), { status: 201 });
    const { store } = fakeStore([sub("https://fcm.googleapis.com/a"), sub("https://fcm.googleapis.com/b", { detail: true })]);
    expect(await notifyTest(store, send, "o")).toEqual({ sent: 2, removed: 0, failed: 0 });
    expect(bodies).toEqual([TEST_BODY, TEST_BODY]);
  });

  it("deletes subscriptions the service reports gone and keeps the rest, counting other failures", async () => {
    const statuses: Record<string, number> = { "https://fcm.googleapis.com/gone": 410, "https://fcm.googleapis.com/missing": 404, "https://fcm.googleapis.com/busy": 503, "https://fcm.googleapis.com/ok": 201 };
    const send: Sender = async (s) => {
      if (s.endpoint.endsWith("/boom")) throw new Error("socket hang up");
      return { status: statuses[s.endpoint] };
    };
    const { rows, store } = fakeStore(Object.keys(statuses).concat("https://fcm.googleapis.com/boom").map((e) => sub(e)));
    expect(await notifyOwner(store, send, "o", [event("e1")])).toEqual({ sent: 1, removed: 2, failed: 2 });
    expect(rows.map((r) => r.endpoint).sort()).toEqual(["https://fcm.googleapis.com/boom", "https://fcm.googleapis.com/busy", "https://fcm.googleapis.com/ok"]);
  });
});
