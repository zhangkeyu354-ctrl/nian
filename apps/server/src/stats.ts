import { createHmac, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { dirname } from "node:path";
import { cleanDevice, deviceCookie, deviceFromCookie, isStranger, type Device } from "./device.ts";

/**
 * 每日访问统计（2026-12-14，用户要求；2026-12-24 起换新口径；隐私优先）
 *
 * 长期保存的只有「每天的汇总数字」。
 * - 不存昵称、IP、设备型号、位置等任何个人信息。
 * - 设备编号是浏览器里随机生成的一串字符，服务器只保留它「加盐打乱后的前 12 位」用于当天去重，
 *   盐每天不同、且由密钥推出，拿到存档也倒推不回编号；隔天的打乱结果直接丢弃，只留总数。
 * - 留存不需要跨天认人：浏览器自己记着第一次来的日期，来的时候报一下，服务器只给那一天的「次日回来」「七日回来」加一。
 * - 查看：GET /api/stats?key=管理密钥（与状态页同一把钥匙）。
 *
 * 保存在两处：
 * 1. file（线上的硬盘）：汇总数字 + 当天的去重表，每分钟一次、停机前一次。网站更新后接着数，不会重复。
 * 2. 配置了 FEEDBACK_GITHUB_TOKEN + FEEDBACK_GITHUB_REPO 时，汇总另存进私有仓库的一个 Issue（标题「网站每日统计」），每 10 分钟一次。
 *    硬盘上没有的日子从那里读回。两处都没有时只存在内存里。
 */

export interface DayStats {
  /** 来访设备：打开过网站的不同浏览器 */
  devices: number;
  /** 旧口径：每款游戏当天至少 2 个连接、有操作的不同房间数。为了能和以前比，照旧记着 */
  rooms: Record<string, number>;
  /** 旧口径：同时连着游戏的连接数峰值（一个人可能占两个，大厅也算），照旧记着 */
  peak: number;
  // ---- 以下从 2026-12-24 的版本起才有，更早的日子没有这些字段 ----
  /** 坐在开了局的牌桌上的不同设备 */
  players?: number;
  /** 每款游戏完整打完几局（一个人和电脑打的也算） */
  done?: Record<string, number>;
  /** 上面这些局里，只有一个真人的 */
  solo?: number;
  /** 全站同时在线、同时在牌桌上的最高人数，按设备去重 */
  peakSite?: number;
  peakPlay?: number;
  /** 向服务器要过网页的浏览器，以及其中网页真的跑起来了的；差的就是打开了却没加载出来的人 */
  opened?: number;
  loaded?: number;
  /** 当天第一次来的设备，以及其中第二天、第七天又来了的 */
  fresh?: number;
  d1?: number;
  d7?: number;
}

const TITLE = "网站每日统计";
const KEEP_DAYS = 120;
/** GitHub 一个 Issue 最多 65536 字；快到时把最早几天的各游戏明细合成一个总数 */
const ISSUE_MAX = 60_000;
/** 同一个网络每分钟最多新记这么多台设备，只为挡住刷数字的；认识的设备刷新页面不占名额 */
const NEW_PER_MINUTE = 300;

/** 东京时间的日期，如 2026-12-14（与网站其它地方一致） */
export function tokyoDay(t = Date.now()) {
  return new Date(t + 9 * 3600_000).toISOString().slice(0, 10);
}

/** 某一天往后数 n 天 */
export const dayAfter = (day: string, n: number) => new Date(Date.parse(day + "T00:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);

const addMaps = (a: Record<string, number>, b: Record<string, number> = {}) => {
  for (const [k, n] of Object.entries(b)) a[k] = (a[k] ?? 0) + n;
};

export function createStats(secret: string | undefined, file?: string) {
  const salt = secret || randomBytes(16).toString("hex");
  const days: Record<string, DayStats> = {};
  /** 只为「今天」去重用；换日即清空 */
  let today = tokyoDay();
  let seenDevices = new Set<string>();
  let seenRooms = new Set<string>();
  let seenPlayers = new Set<string>();
  /** 启动时硬盘上就有的日子：以硬盘为准，不再和 Issue 里的相加 */
  const onDisk = new Set<string>();
  let diskDirty = false;
  const changed = () => { dirty = true; diskDirty = true; };
  const hits = new Map<string, number[]>();
  let issueNumber: number | null = null;
  let dirty = false;

  const day = (d = tokyoDay()) => (days[d] ??= { devices: 0, rooms: {}, peak: 0, players: 0, done: {}, solo: 0, peakSite: 0, peakPlay: 0, opened: 0, loaded: 0, fresh: 0, d1: 0, d7: 0 });

  function rollover() {
    const d = tokyoDay();
    if (d === today) return;
    today = d;
    seenDevices = new Set();
    seenRooms = new Set();
    seenPlayers = new Set();
    hits.clear();
    for (const k of Object.keys(days).sort().slice(0, -KEEP_DAYS)) delete days[k];
  }

  const hashDevice = (id: string) => createHmac("sha256", salt + ":" + today).update(id).digest("hex").slice(0, 12);

  /** first：这个浏览器第一次来的日期，不知道就是 old */
  function countDevice(rawId: string, first = "old") {
    rollover();
    const h = hashDevice(rawId);
    if (seenDevices.has(h)) return;
    seenDevices.add(h);
    const s = day();
    s.devices++;
    if (first === today) s.fresh = (s.fresh ?? 0) + 1;
    // 只给记过「新来几台」的日子算留存，否则会没有分母
    const then = days[first];
    if (then?.fresh) {
      if (first === dayAfter(today, -1)) then.d1 = (then.d1 ?? 0) + 1;
      if (first === dayAfter(today, -7)) then.d7 = (then.d7 ?? 0) + 1;
    }
    changed();
  }

  /** 这台设备坐在开了局的牌桌上。会玩的一定也来访过，页面没报到的在这里补上 */
  function countPlayer(d: Device) {
    rollover();
    const h = hashDevice(d.id);
    if (seenPlayers.has(h)) return;
    // 没有编号的，页面自己会报到，这里再记来访就重复了
    if (!isStranger(d)) countDevice(d.id, d.first);
    seenPlayers.add(h);
    const s = day();
    s.players = (s.players ?? 0) + 1;
    changed();
  }

  /**
   * 有人向服务器要网页（还没等它加载）。发一个当天有效的记号，网页跑起来报到时带回来，两边一减就是没加载出来的。
   * 搜索引擎、链接预览之类的机器不算。
   */
  function countOpen(req: IncomingMessage, res: ServerResponse) {
    const ua = String(req.headers["user-agent"] ?? "");
    if (!/Mozilla/.test(ua) || /bot|spider|crawl|preview|headless|monitor/i.test(ua) || /(?:^|; )zl_o=/.test(req.headers.cookie ?? "")) return;
    rollover();
    const s = day();
    s.opened = (s.opened ?? 0) + 1;
    const left = Math.ceil((Date.parse(dayAfter(today, 1) + "T00:00:00+09:00") - Date.now()) / 1000);
    res.setHeader("set-cookie", `zl_o=${today}; Path=/; Max-Age=${left}; SameSite=Lax`);
    changed();
  }

  function countDone(game: string, solo: boolean) {
    rollover();
    const s = day();
    addMaps(s.done ??= {}, { [game]: 1 });
    if (solo) s.solo = (s.solo ?? 0) + 1;
    changed();
  }

  /** 此刻全站在线、在牌桌上的设备数，只留当天最高的 */
  function live(site: number, play: number) {
    rollover();
    const s = day();
    if (site > (s.peakSite ?? 0)) { s.peakSite = site; changed(); }
    if (play > (s.peakPlay ?? 0)) { s.peakPlay = play; changed(); }
  }

  /** 旧口径，每分钟调用一次：传入此刻「最近有人操作」的房间（游戏名 + 内部房间名）和在线人数 */
  function sample(active: Array<{ game: string; room: string }>, online: number) {
    rollover();
    const s = day();
    if (online > s.peak) { s.peak = online; changed(); }
    for (const { game, room } of active) {
      const key = createHmac("sha256", salt).update(room).digest("hex").slice(0, 12);
      if (seenRooms.has(key)) continue;
      seenRooms.add(key);
      s.rooms[game] = (s.rooms[game] ?? 0) + 1;
      changed();
    }
  }

  function limited(ip: string) {
    const now = Date.now();
    const list = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
    if (list.length >= NEW_PER_MINUTE) return true;
    list.push(now);
    if (hits.size > 5000) hits.clear();
    hits.set(ip, list);
    return false;
  }

  // ---------- 存在硬盘上：汇总数字和当天的去重表 ----------
  if (file) {
    try {
      const saved = JSON.parse(readFileSync(file, "utf8")) as { today: string; days: Record<string, DayStats>; devices: string[]; rooms: string[]; players: string[] };
      Object.assign(days, saved.days);
      for (const d of Object.keys(saved.days)) onDisk.add(d);
      if (saved.today === today) {
        seenDevices = new Set(saved.devices);
        seenRooms = new Set(saved.rooms);
        seenPlayers = new Set(saved.players);
      }
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") console.warn("读取硬盘上的每日统计失败", String(e));
    }
  }

  /** 停机时来不及等网络，所以写硬盘是同步的 */
  function saveDisk() {
    if (!file || !diskDirty) return;
    rollover();
    try {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file + ".tmp", JSON.stringify({ today, days, devices: [...seenDevices], rooms: [...seenRooms], players: [...seenPlayers] }), { mode: 0o600 });
      renameSync(file + ".tmp", file);
      diskDirty = false;
    } catch (e) {
      console.warn("每日统计写硬盘失败", String(e));
    }
  }

  // ---------- 永久保存到私有仓库的一个 Issue ----------
  const gh = () => {
    const token = process.env.FEEDBACK_GITHUB_TOKEN;
    const repo = process.env.FEEDBACK_GITHUB_REPO;
    return token && repo ? { token, repo } : null;
  };
  const headers = (token: string) => ({ authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "content-type": "application/json", "user-agent": "zailai-yiju" });
  const BEGIN = "<!--stats-json\n";
  const END = "\n-->";

  /** 启动时是否已确认过仓库里有没有统计 Issue；没确认前不新建，免得网络一抖就多出一个空 Issue、把历史分成两半 */
  let checked = false;

  /** 按标题找统计 Issue：从最早的开始翻（统计 Issue 通常是最早建的），最多翻 10 页 */
  async function findIssue(g: { token: string; repo: string }) {
    for (let page = 1; page <= 10; page++) {
      const r = await fetch(`https://api.github.com/repos/${g.repo}/issues?state=all&sort=created&direction=asc&per_page=100&page=${page}`, { headers: headers(g.token) });
      if (!r.ok) throw new Error(`GitHub ${r.status}`);
      const list = (await r.json()) as Array<{ number: number; title: string; body: string | null; pull_request?: unknown }>;
      const hit = list.find((i) => i.title === TITLE && !i.pull_request);
      if (hit) return hit;
      if (list.length < 100) return null;
    }
    return null;
  }

  let loading: Promise<void> | null = null;
  /** 同一时间只读一次，避免启动读取和保存时补读叠在一起、把旧数字加两遍 */
  function load() {
    loading ??= doLoad().finally(() => { loading = null; });
    return loading;
  }

  async function doLoad() {
    const g = gh();
    if (!g || checked) return;
    try {
      const hit = await findIssue(g);
      checked = true;
      if (!hit) return;
      issueNumber = hit.number;
      const body = hit.body ?? "";
      const a = body.indexOf(BEGIN);
      const b = body.indexOf(END, a);
      if (a < 0 || b < 0) return;
      const saved = JSON.parse(body.slice(a + BEGIN.length, b)) as Record<string, DayStats>;
      for (const [d, s] of Object.entries(saved)) {
        if (onDisk.has(d)) continue;
        const cur = days[d];
        if (!cur) days[d] = s;
        else {
          // 没有硬盘、重启当天：已保存的数字加上重启后新记的（去重表没留下来，会重复算一些设备）
          cur.devices += s.devices;
          cur.peak = Math.max(cur.peak, s.peak);
          addMaps(cur.rooms, s.rooms);
          addMaps(cur.done ??= {}, s.done);
          for (const k of ["players", "solo", "opened", "loaded", "fresh", "d1", "d7"] as const) cur[k] = (cur[k] ?? 0) + (s[k] ?? 0);
          for (const k of ["peakSite", "peakPlay"] as const) cur[k] = Math.max(cur[k] ?? 0, s[k] ?? 0);
        }
      }
      diskDirty = true;
    } catch (e) {
      console.warn("读取每日统计失败", e);
    }
  }

  const total = (m: Record<string, number> = {}) => Object.values(m).reduce((a, b) => a + b, 0);

  function render() {
    const rows = Object.keys(days).sort().reverse().slice(0, 30).map((d) => {
      const s = days[d];
      const n = (v?: number) => v ?? "—";
      return `| ${d} | ${s.devices} | ${n(s.players)} | ${s.done ? total(s.done) : "—"} | ${n(s.peakSite)} | ${n(s.peakPlay)} | ${n(s.fresh)} | ${n(s.d1)} | ${n(s.d7)} | ${s.peak} | ${total(s.rooms)} |`;
    });
    const head = `机器人自动维护，请勿手动编辑。只含每天的汇总数字，没有任何个人信息。\n\n| 日期 | 来访设备 | 玩了的设备 | 打完局数 | 全站在线最高 | 牌桌上最高 | 新设备 | 次日回来 | 七日回来 | 旧：连接峰值 | 旧：开局房间 |\n|---|---|---|---|---|---|---|---|---|---|---|\n${rows.join("\n")}\n\n${BEGIN}`;
    const out: Record<string, DayStats> = { ...days };
    let json = JSON.stringify(out);
    for (const d of Object.keys(days).sort()) {
      if (head.length + json.length + END.length <= ISSUE_MAX) break;
      const s = out[d];
      out[d] = { ...s, rooms: { 全部: total(s.rooms) }, ...(s.done && { done: { 全部: total(s.done) } }) };
      json = JSON.stringify(out);
    }
    return head + json + END;
  }

  async function save() {
    const g = gh();
    if (!g || !dirty) return;
    // 启动时没读成功（比如 GitHub 一时连不上）：先再读一次，确认没有旧 Issue 才新建
    if (!checked) await load();
    if (!checked) return;
    dirty = false;
    try {
      const body = JSON.stringify({ title: TITLE, body: render() });
      const r = issueNumber
        ? await fetch(`https://api.github.com/repos/${g.repo}/issues/${issueNumber}`, { method: "PATCH", headers: headers(g.token), body })
        : await fetch(`https://api.github.com/repos/${g.repo}/issues`, { method: "POST", headers: headers(g.token), body });
      if (!r.ok) {
        dirty = true;
        console.warn("保存每日统计失败", r.status, (await r.text()).slice(0, 200));
        return;
      }
      if (!issueNumber) issueNumber = ((await r.json()) as { number: number }).number;
    } catch (e) {
      dirty = true;
      console.warn("保存每日统计失败", e);
    }
  }

  const readBody = (req: IncomingMessage) =>
    new Promise<string>((ok, bad) => {
      let s = "";
      req.on("data", (c) => {
        s += c;
        if (s.length > 500) { bad(new Error("too long")); req.destroy(); }
      });
      req.on("end", () => ok(s));
      req.on("error", bad);
    });

  /** POST /api/ping {d: 设备随机编号, f: 第一次来的日期}：数「今天来了多少台设备」。cookie 里有编号的以 cookie 为准 */
  async function handlePing(req: IncomingMessage, res: ServerResponse) {
    res.setHeader("cache-control", "no-store");
    res.statusCode = 204;
    try {
      if (req.method !== "POST") return void res.end();
      rollover();
      const { d, f } = JSON.parse(await readBody(req)) as { d?: unknown; f?: unknown };
      const device = deviceFromCookie(req.headers.cookie, today) ?? cleanDevice(d, f, today);
      if (device) {
        const open = /(?:^|; )zl_o=(\d{4}-\d\d-\d\d)(?:;|$)/.exec(req.headers.cookie ?? "")?.[1];
        const cookies = [deviceCookie(device)];
        if (open) {
          const s = days[open];
          if (s) { s.loaded = (s.loaded ?? 0) + 1; changed(); }
          cookies.push("zl_o=ok; Path=/; Max-Age=" + Math.max(1, Math.ceil((Date.parse(dayAfter(today, 1) + "T00:00:00+09:00") - Date.now()) / 1000)) + "; SameSite=Lax");
        }
        res.setHeader("set-cookie", cookies);
        const ip = String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "").split(",")[0].trim();
        if (!seenDevices.has(hashDevice(device.id)) && !limited(ip)) countDevice(device.id, device.first);
      }
    } catch {}
    res.end();
  }

  /** GET /api/stats?key=…：近 60 天汇总（只给管理员） */
  function handleRead(res: ServerResponse) {
    rollover();
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.setHeader("cache-control", "no-store");
    const list = Object.keys(days).sort().slice(-60).map((d) => ({ day: d, ...days[d] }));
    res.end(JSON.stringify({ ok: true, today, saved: !!gh() || !!file, days: list }));
  }

  return { load, save, saveDisk, sample, live, countDevice, countPlayer, countOpen, countDone, handlePing, handleRead, _days: days };
}
