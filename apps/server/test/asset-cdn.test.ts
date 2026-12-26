import { expect, it } from "vitest";
import { AssetCdn } from "../src/asset-cdn.ts";
import { manifestFingerprint } from "../../../scripts/asset-fingerprint.mjs";

const local = { "assets/fn/title.woff2": "old", "assets/hall/fn-card.webp": "a", "fonts/x.woff2": "b" };
function cdn(state: { files: Record<string, string>; manifest?: boolean; down?: boolean }) {
  const asked: string[] = [];
  const get = (async (url: string) => {
    const path = new URL(url).pathname.replace("/nian", "");
    asked.push(path);
    if (state.down) throw Error("timeout");
    if (path === "/fingerprint.txt") return new Response(manifestFingerprint(state.files) + "\n");
    return state.manifest === false ? new Response("", { status: 404 }) : new Response(JSON.stringify(state.files));
  }) as unknown as typeof fetch;
  return { it: new AssetCdn("https://cdn.test/nian", local, get), asked };
}

it("主线只改了一个字体、网站还没部署：其他图片照样转发，只有那个字体自己发", async () => {
  const { it: c } = cdn({ files: { ...local, "assets/fn/title.woff2": "new", "assets/zz/new.webp": "z" } });
  expect(c.serves("/assets/hall/fn-card.webp")).toBe(false); // 还没比对过，先不转发
  await c.check();
  expect(c.serves("/assets/hall/fn-card.webp")).toBe(true);
  expect(c.serves("/fonts/x.woff2")).toBe(true);
  expect(c.serves("/assets/fn/title.woff2")).toBe(false);
  expect(c.serves("/assets/zz/new.webp")).toBe(false);
  expect(c.serves("/assets/main-abcdefgh.js")).toBe(false);
  expect([c.count, c.total]).toEqual([2, 3]);
});

it("完全一致时不用下载清单，全部转发；没变化时不重复下载", async () => {
  const state = { files: { ...local } as Record<string, string> };
  const { it: c, asked } = cdn(state);
  await c.check();
  expect(c.count).toBe(3);
  expect(c.serves("/assets/constructor")).toBe(false);
  state.files = { ...local, "fonts/x.woff2": "c" };
  await c.check(); await c.check();
  expect(asked).toEqual(["/fingerprint.txt", "/fingerprint.txt", "/manifest.json", "/fingerprint.txt"]);
  expect(c.serves("/fonts/x.woff2")).toBe(false);
});

it("素材站连不上或还没有清单：全部自己发，恢复后再转发", async () => {
  const state: Parameters<typeof cdn>[0] = { files: { ...local }, down: false };
  const { it: c } = cdn(state);
  await c.check();
  state.down = true; await c.check();
  expect(c.count).toBe(0);
  state.down = false; await c.check();
  expect(c.count).toBe(3);
  const old = cdn({ files: { ...local, "fonts/x.woff2": "c" }, manifest: false }).it;
  await old.check();
  expect(old.count).toBe(0);
  expect(old.error).toContain("manifest.json");
});
