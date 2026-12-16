import { describe, expect, it } from "vitest";
import { createStats, tokyoDay } from "../src/stats.ts";

describe("每日统计", () => {
  it("同一设备一天只算一次，只存汇总数字", () => {
    const s = createStats("k");
    s.countDevice("aaaaaaaaaaaaaaaaaaaaaaaa");
    s.countDevice("aaaaaaaaaaaaaaaaaaaaaaaa");
    s.countDevice("bbbbbbbbbbbbbbbbbbbbbbbb");
    const d = s._days[tokyoDay()];
    expect(d.devices).toBe(2);
    expect(JSON.stringify(s._days)).not.toContain("aaaa");
  });
  it("同一房间只算一局，在线峰值取最大", () => {
    const s = createStats("k");
    s.sample([{ game: "截码战", room: "dc:1234" }], 5);
    s.sample([{ game: "截码战", room: "dc:1234" }, { game: "UNO", room: "un:9" }], 3);
    const d = s._days[tokyoDay()];
    expect(d.rooms).toEqual({ 截码战: 1, UNO: 1 });
    expect(d.peak).toBe(5);
    expect(JSON.stringify(s._days)).not.toContain("1234");
  });
});

describe("每日统计永久保存（GitHub Issue）", () => {
  const TITLE = "网站每日统计";
  const saved = { "2026-01-01": { devices: 7, rooms: { UNO: 2 }, peak: 3 } };
  const body = `表格\n\n<!--stats-json\n${JSON.stringify(saved)}\n-->`;
  const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });

  function withGitHub(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
    const calls: Array<{ url: string; method: string }> = [];
    const old = { fetch: globalThis.fetch, t: process.env.FEEDBACK_GITHUB_TOKEN, r: process.env.FEEDBACK_GITHUB_REPO };
    process.env.FEEDBACK_GITHUB_TOKEN = "t";
    process.env.FEEDBACK_GITHUB_REPO = "me/data";
    globalThis.fetch = (async (u: string | URL, init?: RequestInit) => {
      calls.push({ url: String(u), method: init?.method ?? "GET" });
      return handler(String(u), init);
    }) as typeof fetch;
    const restore = () => {
      globalThis.fetch = old.fetch;
      if (old.t === undefined) delete process.env.FEEDBACK_GITHUB_TOKEN; else process.env.FEEDBACK_GITHUB_TOKEN = old.t;
      if (old.r === undefined) delete process.env.FEEDBACK_GITHUB_REPO; else process.env.FEEDBACK_GITHUB_REPO = old.r;
    };
    return { calls, restore };
  }

  it("重启后按标题翻页找回旧 Issue，接着往里写，不新建", async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => ({ number: i + 1, title: "反馈", body: "" }));
    const gh = withGitHub((url, init) => {
      if (init?.method === "PATCH") return json({ number: 150 });
      if (url.endsWith("&page=1")) return json(page1);
      if (url.endsWith("&page=2")) return json([{ number: 150, title: TITLE, body }]);
      return json([]);
    });
    try {
      const s = createStats("k");
      await s.load();
      expect(s._days["2026-01-01"]).toEqual(saved["2026-01-01"]);
      s.countDevice("cccccccccccccccccccccccc");
      await s.save();
      expect(gh.calls.some((c) => c.method === "POST")).toBe(false);
      expect(gh.calls.find((c) => c.method === "PATCH")?.url).toContain("/issues/150");
      expect(gh.calls.every((c) => !c.url.includes("@me"))).toBe(true);
    } finally {
      gh.restore();
    }
  });

  it("启动时 GitHub 连不上：先不新建 Issue，等能读到旧数据再写", async () => {
    let down = true;
    const gh = withGitHub((url, init) => {
      if (down) return json({ message: "boom" }, 502);
      if (init?.method === "PATCH") return json({ number: 9 });
      return json([{ number: 9, title: TITLE, body }]);
    });
    try {
      const s = createStats("k");
      await s.load();
      s.countDevice("dddddddddddddddddddddddd");
      await s.save();
      expect(gh.calls.some((c) => c.method !== "GET")).toBe(false);
      down = false;
      await s.save();
      expect(gh.calls.some((c) => c.method === "POST")).toBe(false);
      expect(gh.calls.find((c) => c.method === "PATCH")?.url).toContain("/issues/9");
      expect(s._days["2026-01-01"].devices).toBe(7);
    } finally {
      gh.restore();
    }
  });

  it("仓库里确实没有时才新建一个", async () => {
    const gh = withGitHub((_url, init) => (init?.method === "POST" ? json({ number: 1 }, 201) : json([])));
    try {
      const s = createStats("k");
      await s.load();
      s.countDevice("eeeeeeeeeeeeeeeeeeeeeeee");
      await s.save();
      s.countDevice("ffffffffffffffffffffffff");
      await s.save();
      expect(gh.calls.filter((c) => c.method === "POST").length).toBe(1);
      expect(gh.calls.filter((c) => c.method === "PATCH").length).toBe(1);
    } finally {
      gh.restore();
    }
  });
});
