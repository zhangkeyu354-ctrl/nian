import { afterEach, describe, expect, it, vi } from "vitest";
import { cachedSnapshot, missingIn, missingOf, sizeOf, type Files } from "../src/offline/downloads.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubBrowserStorage(haveEntries: [string, string][], cachedPaths: string[]) {
  const store = new Map<string, string>([["off:have", JSON.stringify(haveEntries)]]);
  let openCalls = 0;
  let keysCalls = 0;
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
  });
  vi.stubGlobal("caches", {
    open: async () => {
      openCalls++;
      return {
        keys: async () => {
          keysCalls++;
          return cachedPaths.map((p) => ({ url: "http://127.0.0.1:3466" + encodeURI(p) }));
        },
      };
    },
  });
  return { get openCalls() { return openCalls; }, get keysCalls() { return keysCalls; } };
}

describe("离线版素材缓存快照校验", () => {
  it("批量检查 50 款游戏与大厅总计时，只扫描一次 CacheStorage", async () => {
    const hall: Files["hall"] = [
      ["/assets/hall/hg-card.webp", 1000, "h1"],
      ["/assets/中文 图标.webp", 2000, "h2"],
    ];
    const games: Files["games"] = {};
    const have: [string, string][] = [
      ["/assets/hall/hg-card.webp", "h1"],
      ["/assets/中文 图标.webp", "h2"],
    ];
    const cached: string[] = [
      "/assets/hall/hg-card.webp",
      "/assets/中文 图标.webp",
    ];
    for (let i = 0; i < 50; i++) {
      const id = `g${i}`;
      games[id] = [
        [`/assets/${id}/a.webp`, 500, `ha${i}`],
        [`/assets/${id}/b.mp3`, 700, `hb${i}`],
      ];
      have.push([`/assets/${id}/a.webp`, `ha${i}`], [`/assets/${id}/b.mp3`, `hb${i}`]);
      cached.push(`/assets/${id}/a.webp`, `/assets/${id}/b.mp3`);
    }
    // 故意制造两处缺失：g10 的 b.mp3 哈希变更；g20 的 a.webp 不在 CacheStorage 里
    have[have.findIndex(([p]) => p === "/assets/g10/b.mp3")][1] = "old-hash";
    cached.splice(cached.indexOf("/assets/g20/a.webp"), 1);

    const spy = stubBrowserStorage(have, cached);
    const snap = await cachedSnapshot();
    const left: Record<string, number> = { hall: sizeOf(missingIn(hall, snap)) };
    for (const [id, list] of Object.entries(games)) left[id] = sizeOf(missingIn(list, snap));
    const all = new Map([...hall, ...Object.values(games).flat()].map((x) => [x[0], x]));
    left.all = sizeOf(missingIn([...all.values()], snap));

    expect(spy.openCalls).toBe(1);
    expect(spy.keysCalls).toBe(1);
    expect(left.hall).toBe(0);
    expect(left.g0).toBe(0);
    expect(left.g10).toBe(700);
    expect(left.g20).toBe(500);
    expect(left.all).toBe(1200);
  });

  it("missingOf 保持向后兼容，可单独检查单个文件列表", async () => {
    const spy = stubBrowserStorage(
      [["/assets/hg/bell.webp", "abc"]],
      ["/assets/hg/bell.webp"],
    );
    const missing = await missingOf([
      ["/assets/hg/bell.webp", 100, "abc"],
      ["/assets/hg/card.webp", 200, "def"],
    ]);
    expect(spy.openCalls).toBe(1);
    expect(spy.keysCalls).toBe(1);
    expect(missing).toEqual([["/assets/hg/card.webp", 200, "def"]]);
  });
});
