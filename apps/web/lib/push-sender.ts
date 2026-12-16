import { sendNotification, WebPushError, type Options } from "web-push";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { Sender } from "./push";

export type PushConfig = { subject: string; publicKey: string; privateKey: string };

/** VAPID settings from the environment. Null when any is missing or malformed, which disables push without breaking alerts. */
export function pushConfig(env: Record<string, string | undefined> = process.env): PushConfig | null {
  if (env === process.env && !process.env.VAPID_PRIVATE_KEY) {
    const file = resolve(process.cwd(), "../../.env.local");
    if (existsSync(file)) process.loadEnvFile(file);
  }
  const subject = env.VAPID_SUBJECT?.trim() ?? "";
  const publicKey = env.VAPID_PUBLIC_KEY?.trim() ?? "";
  const privateKey = env.VAPID_PRIVATE_KEY?.trim() ?? "";
  if (!/^(mailto:[^\s@]+@[^\s@]+\.[^\s@]+|https:\/\/[^\s/]+[^\s]*)$/.test(subject)) return null;
  if (!/^[A-Za-z0-9_-]{87}$/.test(publicKey) || !/^[A-Za-z0-9_-]{43}$/.test(privateKey)) return null;
  return { subject, publicKey, privateKey };
}

export const SEND_OPTIONS = { TTL: 3600, urgency: "normal", timeout: 5000 } as const;

export function vapidOptions(config: PushConfig): Options {
  return { ...SEND_OPTIONS, vapidDetails: { subject: config.subject, publicKey: config.publicKey, privateKey: config.privateKey } };
}

/** Sends through the push service with VAPID. A service answer that is not a success is returned as a status, a network failure throws. */
export function webPushSender(config: PushConfig): Sender {
  const options = vapidOptions(config);
  return async (sub, payload) => {
    try {
      const response = await sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, options);
      return { status: response.statusCode };
    } catch (error) {
      if (error instanceof WebPushError) return { status: error.statusCode };
      throw error;
    }
  };
}
