// Fathom alert notifications. Shows a notification for every push, which browsers require, and opens only the Alerts page on click.
// The payload is treated as untrusted text: lengths are capped and no URL from it is ever opened.
const FALLBACK = "An alert you saved has crossed. Open Fathom to see it.";

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const text = (value, fallback, max) => (typeof value === "string" && value.trim() ? value.slice(0, max) : fallback);
  event.waitUntil(
    self.registration.showNotification(text(data.title, "Fathom alert", 80), {
      body: text(data.body, FALLBACK, 200),
      tag: text(data.tag, "fathom-alert", 100),
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if (new URL(client.url).pathname === "/alerts" && "focus" in client) return client.focus();
      }
      return self.clients.openWindow("/alerts");
    }),
  );
});
