import { afterEach, it, expect, vi } from "vitest";
import { assetRetryUrl, usesDirectAssets } from "../src/asset-fallback.ts";
import { savedCoverRoute } from "../src/cover-loader.ts";
function runtime(direct: boolean) {
  vi.stubGlobal("document", { querySelector: () => direct ? {} : null });
  vi.stubGlobal("location", new URL("https://board.test/"));
  vi.stubGlobal("localStorage", { getItem: () => JSON.stringify({n:1,t:Date.now()}) });
}
afterEach(() => vi.unstubAllGlobals());
it("direct runtime never sends a retry to a third party", () => {
  runtime(true);
  expect(usesDirectAssets()).toBe(true);
  expect(savedCoverRoute()).toBe(0);
  expect(assetRetryUrl("/assets/hall/hg-card.webp?v=a",1)).toBe("/assets/hall/hg-card.webp?v=a&direct=1&retry=1");
  expect(assetRetryUrl("/assets/hall/hg-card.webp?v=a",2)).toBe("/assets/hall/hg-card.webp?v=a&direct=1&retry=2");
  expect(assetRetryUrl("/assets/hall/hg-card.webp",3)).toBeNull();
  expect(assetRetryUrl("https://outside.test/assets/hall/hg-card.webp",1)).toBeNull();
});
it("CDN environment retains mirror then direct fallback", () => {
  runtime(false);
  expect(savedCoverRoute()).toBe(1);
  expect(assetRetryUrl("/assets/hall/hg-card.webp",1)).toMatch(/^https:\/\/gcore\.jsdelivr\.net\//);
  expect(assetRetryUrl("/assets/hall/hg-card.webp",2)).toBe("/assets/hall/hg-card.webp?direct=1");
});
