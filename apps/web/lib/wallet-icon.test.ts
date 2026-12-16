import { describe, expect, it } from "vitest";
import { safeWalletIcon } from "./wallet-icon";

describe("safeWalletIcon", () => {
  it("accepts the Wallet Standard base64 image data URIs", () => {
    for (const type of ["svg+xml", "webp", "png", "gif"]) {
      const icon = `data:image/${type};base64,AAAA`;
      expect(safeWalletIcon(icon)).toBe(icon);
    }
  });

  it("rejects remote, script and malformed icons", () => {
    expect(safeWalletIcon("https://evil.example/icon.png")).toBeNull();
    expect(safeWalletIcon("javascript:alert(1)")).toBeNull();
    expect(safeWalletIcon("data:text/html;base64,AAAA")).toBeNull();
    expect(safeWalletIcon("data:image/svg+xml;utf8,<svg onload=alert(1)>")).toBeNull();
    expect(safeWalletIcon("data:image/png;base64,AA AA\"onerror=")).toBeNull();
    expect(safeWalletIcon(undefined)).toBeNull();
    expect(safeWalletIcon("")).toBeNull();
  });

  it("rejects an oversized icon", () => {
    expect(safeWalletIcon("data:image/png;base64," + "A".repeat(200_000))).toBeNull();
  });
});
