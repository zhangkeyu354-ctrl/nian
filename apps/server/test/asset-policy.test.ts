import { describe, it, expect } from "vitest";
import { htmlAssetPolicy } from "../src/asset-policy.ts";
describe("runtime asset policy", () => {
  const raw = Buffer.from('<!doctype html><html><head><script>boot()</script></head><body></body></html>');
  it("marks direct-only HTML before boot", () => {
    expect(htmlAssetPolicy(raw, "off").toString()).toContain('<head><meta name="site-asset-policy" content="same-origin"><script>boot()');
    expect(htmlAssetPolicy(raw, "off/").toString()).toBe(htmlAssetPolicy(raw, "off").toString());
  });
  it("does not rewrite offline app HTML with a hashed build manifest", () => {
    expect(htmlAssetPolicy(raw, "off", true)).toBe(raw);
  });
  it("leaves CDN environments untouched", () => {
    expect(htmlAssetPolicy(raw, undefined)).toBe(raw);
    expect(htmlAssetPolicy(raw, "https://example.com")).toBe(raw);
  });
});
