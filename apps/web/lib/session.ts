export const SESSION_COOKIE = "fathom_session";
export const SESSION_TTL_MS = 7 * 86_400_000;

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) {
      const value = part.slice(index + 1).trim();
      return /^[A-Za-z0-9_-]{20,128}$/.test(value) ? value : null;
    }
  }
  return null;
}

export function sessionCookie(token: string, secure: boolean): string {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_TTL_MS / 1000}${secure ? "; Secure" : ""}`;
}

export function clearedCookie(secure: boolean): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? "; Secure" : ""}`;
}

/** The host a browser used to reach us, used as the sign-in domain. Null when it is missing or not a plain host. */
export function requestDomain(headers: Headers): string | null {
  const host = headers.get("host");
  return host && /^[A-Za-z0-9.-]+(:\d{1,5})?$/.test(host) ? host : null;
}

/** State changing calls must come from a page on this same host. A missing Origin is refused. */
export function sameOrigin(headers: Headers): boolean {
  const origin = headers.get("origin");
  const host = requestDomain(headers);
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function isSecure(request: { url: string; headers: Headers }): boolean {
  return request.headers.get("x-forwarded-proto") === "https" || new URL(request.url).protocol === "https:";
}

export function createLimiter(max: number, windowMs: number, clock: () => number = Date.now) {
  const buckets = new Map<string, { count: number; reset: number }>();
  return (key: string): boolean => {
    const now = clock();
    if (buckets.size > 5_000) for (const [k, b] of buckets) if (b.reset <= now) buckets.delete(k);
    const bucket = buckets.get(key);
    if (!bucket || bucket.reset <= now) {
      buckets.set(key, { count: 1, reset: now + windowMs });
      return true;
    }
    if (bucket.count >= max) return false;
    bucket.count += 1;
    return true;
  };
}
