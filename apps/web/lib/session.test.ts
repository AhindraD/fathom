import { describe, expect, it } from "vitest";
import { clearedCookie, createLimiter, isSecure, readCookie, requestDomain, sameOrigin, sessionCookie } from "./session";

const headers = (init: Record<string, string>) => new Headers(init);
const token = "A".repeat(43);

describe("cookies", () => {
  it("reads only a well formed session cookie among others", () => {
    expect(readCookie(`a=1; fathom_session=${token}; b=2`, "fathom_session")).toBe(token);
    expect(readCookie("fathom_session=short", "fathom_session")).toBeNull();
    expect(readCookie(`fathom_session=${token}"; x`, "fathom_session")).toBeNull();
    expect(readCookie(null, "fathom_session")).toBeNull();
    expect(readCookie("other=1", "fathom_session")).toBeNull();
  });

  it("sets HttpOnly, SameSite=Strict and a week of life, and Secure only on https", () => {
    const http = sessionCookie(token, false);
    expect(http).toContain("HttpOnly");
    expect(http).toContain("SameSite=Strict");
    expect(http).toContain("Max-Age=604800");
    expect(http).not.toContain("Secure");
    expect(sessionCookie(token, true)).toContain("; Secure");
    expect(clearedCookie(false)).toContain("Max-Age=0");
    expect(isSecure({ url: "http://localhost:3000/x", headers: headers({}) })).toBe(false);
    expect(isSecure({ url: "http://app/x", headers: headers({ "x-forwarded-proto": "https" }) })).toBe(true);
  });
});

describe("origin", () => {
  it("accepts only a request whose Origin matches the Host", () => {
    expect(sameOrigin(headers({ host: "localhost:3000", origin: "http://localhost:3000" }))).toBe(true);
    expect(sameOrigin(headers({ host: "localhost:3000", origin: "http://evil.example" }))).toBe(false);
    expect(sameOrigin(headers({ host: "localhost:3000" }))).toBe(false);
    expect(sameOrigin(headers({ host: "localhost:3000", origin: "null" }))).toBe(false);
    expect(sameOrigin(headers({ origin: "http://localhost:3000" }))).toBe(false);
  });

  it("only treats a plain host as a sign-in domain", () => {
    expect(requestDomain(headers({ host: "fathom.example" }))).toBe("fathom.example");
    expect(requestDomain(headers({ host: "a b" }))).toBeNull();
    expect(requestDomain(headers({}))).toBeNull();
  });
});

describe("limiter", () => {
  it("allows a bounded number per window, per key, and resets", () => {
    let now = 0;
    const hit = createLimiter(2, 1000, () => now);
    expect(hit("a")).toBe(true);
    expect(hit("a")).toBe(true);
    expect(hit("a")).toBe(false);
    expect(hit("b")).toBe(true);
    now = 1000;
    expect(hit("a")).toBe(true);
  });
});
