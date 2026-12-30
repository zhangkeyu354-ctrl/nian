import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { afterEach, vi } from "vitest";
import { cleanDevice, deviceFromCookie, stranger } from "../src/device.ts";
import { entryPolicy } from "../src/entry-policy.ts";
import { createStats, dayAfter, tokyoDay } from "../src/stats.ts";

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

const id = (n: number) => String(n).padStart(24, "a");
type PingRoute = {headers: IncomingMessage["headers"];socket: Pick<IncomingMessage["socket"],"remoteAddress">};
const direct = entryPolicy();
const localDirect: PingRoute = {headers: {"x-forwarded-for": "1.2.3.4"}, socket: {remoteAddress:"198.51.100.1"}};
async function ping(s: ReturnType<typeof createStats>, body: object, cookie?: string, route = localDirect, policy = direct) {
  const headers: Record<string, string | string[]> = {};
  const req = Object.assign(Readable.from([JSON.stringify(body)]), { method: "POST", headers: { ...route.headers, cookie }, socket: route.socket });
  await s.handlePing(req as unknown as IncomingMessage, { setHeader: (k: string, v: string | string[]) => { headers[k] = v; }, end() {} } as unknown as ServerResponse, policy.clientIP(req));
  return headers;
}

describe("主站与备用线路共享统计，但按可信客户端网络限流", () => {
  const main="https://primary.test",a="https://edge.test",b="https://other.test",policy=entryPolicy(main,a+","+b,"1");
  const first="198.51.100.10",second="198.51.100.11";
  const route=(ip:string,origin=a):PingRoute=>({socket:{remoteAddress:"127.0.0.1"},headers:{
    host:"primary.test", "x-forwarded-for":"192.0.2.20", "x-zl-entry-origin":origin,
    "x-zl-verified-entry":"1","x-zl-client-ip":ip,"user-agent":"same test UA"
  }});
  it("同一备机回源的不同用户网络独立限流，同一真实网络换备用域也不能绕限流",async()=>{
    const s=createStats("k");
    for(let i=0;i<300;i++) await ping(s,{d:id(i),f:"old"},undefined,route(first),policy);
    await ping(s,{d:id(300),f:"old"},undefined,route(first,b),policy);
    expect(s._days[tokyoDay()].devices).toBe(300);
    await ping(s,{d:id(301),f:"old"},undefined,route(second,b),policy);
    expect(s._days[tokyoDay()].devices).toBe(301);
    // A valid device cookie is authoritative; the same identity is counted
    // once, and different IDs on the same IP/UA are never joined.
    await ping(s,{d:id(303),f:"old"},`zl_d=${id(301)}.old`,route(second),policy);
    await ping(s,{d:id(304),f:"old"},undefined,route(second),policy);
    expect(s._days[tokyoDay()].devices).toBe(302);
    expect(JSON.stringify(s._days)).not.toContain(first);
  });
  it("未验证客户端伪造 XFF、入口标识和客户 IP 不能绕过限流",async()=>{
    const s=createStats("k");
    for(let i=0;i<302;i++){
      const r={...route("198.51.100."+(1+i%250)),socket:{remoteAddress:"203.0.113.10"}}; // Not the trusted local ingress.
      r.headers["x-forwarded-for"]="203.0.113."+(1+i%250);
      await ping(s,{d:id(1000+i),f:"old"},undefined,r,policy);
    }
    expect(s._days[tokyoDay()].devices).toBe(300);
  });
  it("无 cookie 才用临时 IP+UA 区分设备，真实不同备机客户不会合并；伪造转发头无效",()=>{
    const x=route(first),y=route(second),z=route(first,b);
    const dx=stranger(x.headers,policy.clientIP(x)),dy=stranger(y.headers,policy.clientIP(y)),dz=stranger(z.headers,policy.clientIP(z));
    expect(dx.id).not.toBe(dy.id);expect(dx.id).toBe(dz.id);
    expect(dx.id).not.toContain("192.0.2.20");
    const untrusted={...route(first),socket:{remoteAddress:"203.0.113.20"}};
    expect(stranger(untrusted.headers,policy.clientIP(untrusted)).id).toBe("?203.0.113.20|same test UA");
    const s=createStats("k");s.countPlayer(dx);s.countPlayer(dz);s.countPlayer(dy);
    expect(s._days[tokyoDay()]).toMatchObject({players:2,devices:0});
    expect(JSON.stringify(s._days)).not.toContain("same test UA");
  });
});

describe("来访、玩家和留存", () => {
  const dir = mkdtempSync(join(tmpdir(), "stats-")), file = join(dir, "stats.json");
  afterEach(() => { vi.useRealTimers(); rmSync(dir, { recursive: true, force: true }); });
  const now = () => tokyoDay();

  it("同一个网络一分钟来 25 台都记；同一台反复刷新不占名额", async () => {
    const s = createStats("k");
    for (let i = 0; i < 400; i++) await ping(s, { d: id(0), f: "old" });
    for (let i = 0; i < 25; i++) await ping(s, { d: id(i), f: "old" });
    expect(s._days[now()].devices).toBe(25);
    for (let i = 0; i < 400; i++) await ping(s, { d: id(100 + i), f: "old" });
    expect(s._days[now()].devices).toBeLessThan(330);
  });
  it("cookie 里有编号的以 cookie 为准，并由服务器再写一遍", async () => {
    const s = createStats("k");
    const first = dayAfter(now(), -3);
    await ping(s, { d: id(1), f: "old" });
    const h = await ping(s, { d: id(2), f: now() }, `a=b; zl_d=${id(1)}.${first}`);
    expect(s._days[now()].devices).toBe(1);
    expect(h["set-cookie"][0]).toContain(`zl_d=${id(1)}.${first};`);
  });
  it("打开了没加载出来的数得出：要过网页却没报到", async () => {
    const s = createStats("k");
    const open = (cookie?: string, ua = "Mozilla/5.0 iPhone MicroMessenger") => {
      let set = "";
      s.countOpen({ headers: { "user-agent": ua, cookie } } as unknown as IncomingMessage, { setHeader: (_: string, v: string) => { set = v; } } as unknown as ServerResponse);
      return set.split(";")[0];
    };
    const mark = open(); open(); open("a=b; " + mark); open(undefined, "Mozilla/5.0 (compatible; bingbot)");
    const h = await ping(s, { d: id(1), f: "old" }, mark);
    await ping(s, { d: id(1), f: "old" }, h["set-cookie"][1].split(";")[0]);
    expect(s._days[now()]).toMatchObject({ opened: 2, loaded: 1 });
  });
  it("编号和日期不对的不认", () => {
    expect(cleanDevice("<x>", "old", "2026-12-24")).toBeNull();
    expect(cleanDevice(id(1), "昨天", "2026-12-24")!.first).toBe("old");
    expect(cleanDevice(id(1), "2027-01-01", "2026-12-24")!.first).toBe("2026-12-24");
    expect(deviceFromCookie(undefined, "2026-12-24")).toBeNull();
  });
  it("没报到但在玩的，也算来访；同一台只算一个玩家", () => {
    const s = createStats("k");
    s.countPlayer({ id: id(1), first: "old" }); s.countPlayer({ id: id(1), first: "old" }); s.countDevice(id(1));
    expect(s._days[now()]).toMatchObject({ devices: 1, players: 1, fresh: 0 });
  });
  it("次日和七日留存记在第一次来的那一天", () => {
    vi.useFakeTimers({ now: Date.parse("2027-03-01T03:00:00Z") });
    const s = createStats("k"), d0 = now();
    for (let i = 0; i < 4; i++) s.countDevice(id(i), d0);
    s.countDevice(id(9), "old");
    vi.setSystemTime(Date.parse("2027-03-02T03:00:00Z"));
    s.countDevice(id(0), d0); s.countDevice(id(0), d0); s.countDevice(id(1), d0); s.countDevice(id(9), "old");
    vi.setSystemTime(Date.parse("2027-03-08T03:00:00Z"));
    s.countDevice(id(3), d0);
    expect(s._days[d0]).toMatchObject({ devices: 5, fresh: 4, d1: 2, d7: 1 });
  });
  it("网站更新重启后接着数，不重复", () => {
    const go = () => {
      const s = createStats("k", file);
      s.countPlayer({ id: id(1), first: now() });
      s.sample([{ game: "UNO", room: "un:9" }], 3);
      return s;
    };
    const a = go(); a.countDone("UNO", false); a.saveDisk();
    const b = go(); b.countDevice(id(2), now());
    expect(b._days[now()]).toMatchObject({ devices: 2, players: 1, fresh: 2, rooms: { UNO: 1 }, done: { UNO: 1 }, peak: 3 });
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

  it("硬盘上已有的日子以硬盘为准，不和 Issue 相加；Issue 太长时合并早先的明细", async () => {
    const dir = mkdtempSync(join(tmpdir(), "stats-")), file = join(dir, "stats.json");
    const many = Object.fromEntries(Array.from({ length: 110 }, (_, i) => [dayAfter(tokyoDay(), -i - 1), { devices: 9, peak: 1, rooms: Object.fromEntries(Array.from({ length: 60 }, (_, g) => ["很长的游戏名字" + g, 1])) }]));
    let sent = "";
    const gh = withGitHub((_url, init) => {
      if (init?.method === "PATCH") { sent = JSON.parse(String(init.body)).body; return json({ number: 9 }); }
      return json([{ number: 9, title: TITLE, body: `<!--stats-json\n${JSON.stringify(many)}\n-->` }]);
    });
    try {
      const a = createStats("k", file);
      await a.load(); a.countDevice(id(1)); a.saveDisk();
      const b = createStats("k", file);
      await b.load(); b.countDevice(id(2)); await b.save();
      expect(b._days[dayAfter(tokyoDay(), -1)].devices).toBe(9);
      expect(b._days[tokyoDay()].devices).toBe(2);
      expect(sent.length).toBeLessThan(65_536);
      const back = JSON.parse(sent.slice(sent.indexOf("json\n") + 5, sent.lastIndexOf("\n-->")));
      expect(back[dayAfter(tokyoDay(), -110)].rooms).toEqual({ 全部: 60 });
      expect(Object.keys(back[dayAfter(tokyoDay(), -1)].rooms).length).toBe(60);
    } finally { gh.restore(); rmSync(dir, { recursive: true, force: true }); }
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
