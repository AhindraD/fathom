import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

type Listener = (event: Record<string, unknown>) => void;

function load() {
  const listeners: Record<string, Listener> = {};
  const shown: { title: string; options: { body: string; tag: string } }[] = [];
  const opened: string[] = [];
  const focused: string[] = [];
  let windows: { url: string; focus: () => unknown }[] = [];
  const self = {
    addEventListener: (type: string, fn: Listener) => {
      listeners[type] = fn;
    },
    registration: { showNotification: async (title: string, options: { body: string; tag: string }) => void shown.push({ title, options }) },
    clients: {
      matchAll: async () => windows,
      openWindow: async (url: string) => void opened.push(url),
    },
  };
  new Function("self", readFileSync(resolve(__dirname, "../public/sw.js"), "utf8"))(self);
  return {
    shown, opened, focused,
    setWindows: (urls: string[]) => (windows = urls.map((url) => ({ url, focus: () => void focused.push(url) }))),
    async push(data: unknown) {
      const waits: Promise<unknown>[] = [];
      listeners.push({ data: data === undefined ? null : { json: () => (data instanceof Error ? (() => { throw data; })() : data) }, waitUntil: (p: Promise<unknown>) => waits.push(p) });
      await Promise.all(waits);
    },
    async click() {
      const waits: Promise<unknown>[] = [];
      let closed = false;
      listeners.notificationclick({ notification: { close: () => (closed = true) }, waitUntil: (p: Promise<unknown>) => waits.push(p) });
      await Promise.all(waits);
      return closed;
    },
  };
}

describe("service worker", () => {
  it("shows the pushed title, body and tag", async () => {
    const sw = load();
    await sw.push({ v: 1, title: "Fathom alert", body: "SOL / USD is above 150.00. Last read 151.24.", tag: "e1" });
    expect(sw.shown).toEqual([{ title: "Fathom alert", options: { body: "SOL / USD is above 150.00. Last read 151.24.", tag: "e1" } }]);
  });

  it("always shows a notification, even for empty, malformed or oversized payloads", async () => {
    const sw = load();
    await sw.push(undefined);
    await sw.push(new Error("bad json"));
    await sw.push({ title: 5, body: { x: 1 }, tag: null });
    await sw.push({ title: "t".repeat(500), body: "b".repeat(5000), tag: "x".repeat(500) });
    expect(sw.shown).toHaveLength(4);
    for (const s of sw.shown.slice(0, 3)) expect(s).toEqual({ title: "Fathom alert", options: { body: "An alert you saved has crossed. Open Fathom to see it.", tag: "fathom-alert" } });
    expect(sw.shown[3].title).toHaveLength(80);
    expect(sw.shown[3].options.body).toHaveLength(200);
    expect(sw.shown[3].options.tag).toHaveLength(100);
  });

  it("opens only the Alerts page on click, reusing an open tab and ignoring any URL in the payload", async () => {
    const sw = load();
    sw.setWindows(["http://localhost:3000/research"]);
    expect(await sw.click()).toBe(true);
    expect(sw.opened).toEqual(["/alerts"]);
    sw.setWindows(["http://localhost:3000/research", "http://localhost:3000/alerts"]);
    await sw.click();
    expect(sw.focused).toEqual(["http://localhost:3000/alerts"]);
    expect(sw.opened).toEqual(["/alerts"]);
    await sw.push({ title: "x", body: "y", tag: "z", url: "https://evil.example" });
    await sw.click();
    expect(sw.opened.every((u) => u === "/alerts")).toBe(true);
  });
});
