import { hashToken, openAccounts, type Accounts } from "@fathom/portfolio/accounts";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { readCookie, SESSION_COOKIE } from "./session";

let accounts: Accounts | undefined;

export function reply(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store", ...headers } });
}

/** Opens the shared accounts store lazily. Null when no database is configured. */
export function getAccounts(): Accounts | null {
  if (accounts) return accounts;
  if (!process.env.DATABASE_URL) {
    const file = resolve(process.cwd(), "../../.env.local");
    if (existsSync(file)) process.loadEnvFile(file);
  }
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  accounts = openAccounts(url);
  return accounts;
}

export function sessionToken(request: Request): string | null {
  return readCookie(request.headers.get("cookie"), SESSION_COOKIE);
}

/** The wallet address behind the request's session cookie, or null. Ownership always comes from here, never from the body. */
export async function sessionOwner(request: Request, store: Accounts): Promise<string | null> {
  const token = sessionToken(request);
  return token ? store.resolveSession(hashToken(token)) : null;
}

export function clientKey(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
}
