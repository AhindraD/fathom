declare module "web-push" {
  export class WebPushError extends Error {
    statusCode: number;
    headers: Record<string, string>;
    body: string;
    endpoint: string;
  }
  export type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } };
  export type Options = {
    vapidDetails?: { subject: string; publicKey: string; privateKey: string };
    TTL?: number;
    urgency?: "very-low" | "low" | "normal" | "high";
    timeout?: number;
    contentEncoding?: "aes128gcm" | "aesgcm";
  };
  export type RequestDetails = { endpoint: string; method: string; headers: Record<string, string>; body: Buffer | null; timeout?: number };
  export function sendNotification(subscription: Subscription, payload: string, options?: Options): Promise<{ statusCode: number }>;
  export function generateRequestDetails(subscription: Subscription, payload: string, options?: Options): RequestDetails;
  export function generateVAPIDKeys(): { publicKey: string; privateKey: string };
}
