import { describe, expect, it } from "vitest";
import { BRAND, HERO_HEADLINE, TAGLINE } from "./brand";

describe("brand", () => {
  it("names the product Fathom", () => {
    expect(BRAND).toBe("Fathom");
  });

  it("keeps the product promise in the tagline", () => {
    expect(TAGLINE.toLowerCase()).toContain("understand");
    expect(HERO_HEADLINE.toLowerCase()).toContain("understand");
  });
});
