import { describe, expect, it } from "vitest";
import { createECDH, randomBytes } from "node:crypto";
import { generateRequestDetails, generateVAPIDKeys } from "web-push";
import { pushConfig, vapidOptions } from "./push-sender";
import { pushPayload } from "./push";

const vapid = generateVAPIDKeys();
const env = { VAPID_SUBJECT: "mailto:ops@example.org", VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey };

function browserSubscription() {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  return {
    endpoint: "https://fcm.googleapis.com/fcm/send/abc",
    keys: { p256dh: ecdh.getPublicKey().toString("base64url"), auth: randomBytes(16).toString("base64url") },
  };
}

describe("pushConfig", () => {
  it("needs a contact subject and well formed keys, otherwise push is off", () => {
    expect(pushConfig(env)).toEqual({ subject: "mailto:ops@example.org", publicKey: vapid.publicKey, privateKey: vapid.privateKey });
    expect(pushConfig({ ...env, VAPID_SUBJECT: "" })).toBeNull();
    expect(pushConfig({ ...env, VAPID_SUBJECT: "ops@example.org" })).toBeNull();
    expect(pushConfig({ ...env, VAPID_SUBJECT: "https://fathom.example" })).not.toBeNull();
    expect(pushConfig({ ...env, VAPID_PUBLIC_KEY: "short" })).toBeNull();
    expect(pushConfig({ ...env, VAPID_PRIVATE_KEY: undefined })).toBeNull();
    expect(pushConfig({})).toBeNull();
  });
});

describe("the request the library builds", () => {
  it("is encrypted for the browser, signed with VAPID and bounded in time, and never carries the alert text in the clear", () => {
    const config = pushConfig(env)!;
    const text = "SOL / USD is above 150.00. Last read 151.24.";
    const payload = pushPayload(
      [{ id: "e1", ruleId: "r", metric: "sol-usd", op: "above", threshold: 150, value: 151.24, observedAt: "2026-12-16T10:00:00.000Z", firedAt: "2026-12-16T10:00:01.000Z", source: "coingecko", text, read: false }],
      true,
    );
    const request = generateRequestDetails(browserSubscription(), payload, vapidOptions(config));
    expect(request.method).toBe("POST");
    expect(request.endpoint).toBe("https://fcm.googleapis.com/fcm/send/abc");
    expect(request.headers["Content-Encoding"]).toBe("aes128gcm");
    expect(Number(request.headers.TTL)).toBe(3600);
    expect(request.headers.Authorization).toMatch(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/);
    expect(request.headers.Authorization).toContain(`k=${vapid.publicKey}`);
    expect(request.timeout).toBe(5000);
    expect(request.body).not.toBeNull();
    expect(request.body!.toString("utf8")).not.toContain("SOL");
    expect(request.body!.length).toBeGreaterThan(payload.length);
  });
});
