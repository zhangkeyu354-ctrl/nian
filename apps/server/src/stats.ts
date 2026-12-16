import { createHmac, randomBytes } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

/**
 * 每日访问统计（2026-12-14，用户要求；隐私优先）
 *
 * 只存「每天的汇总数字」：多少台设备打开过网站、每款游戏有多少个房间真正玩过。
 * - 不存昵称、IP、设备型号、位置等任何个人信息。
 * - 设备编号是浏览器里随机生成的一串字符，服务器只保留它「加盐打乱后的前 12 位」用于当天去重，
 *   盐每天不同、且由密钥推出，拿到存档也倒推不回编号；隔天的打乱结果直接丢弃，只留总数。
 * - 同一 IP 每分钟最多计 20 次，刷请求最多让数字变大，碰不到任何信息。
 * - 查看：GET /api/stats?key=管理密钥（与状态页同一把钥匙）。
 * - 永久保存：配置了 FEEDBACK_GITHUB_TOKEN + FEEDBACK_GITHUB_REPO 时，汇总写进私有仓库里的一个 Issue（标题「网站每日统计」），
 *   重启后从那里读回。没配置时只存在内存里。
 */

export interface DayStats {
  devices: number;
  /** 每款游戏当天真正有人玩过的房间数 */
  rooms: Record<string, number>;
  /** 当天在线人数峰值（同时连着游戏的页面数） */
  peak: number;
}

const TITLE = "网站每日统计";
const KEEP_DAYS = 120;

/** 东京时间的日期，如 2026-12-14（与网站其它地方一致） */
export function tokyoDay(t = Date.now()) {
  return new Date(t + 9 * 3600_000).toISOString().slice(0, 10);
}

export function createStats(secret: string | undefined) {
  const salt = secret || randomBytes(16).toString("hex");
  const days: Record<string, DayStats> = {};
  /** 只为「今天」去重用；换日即清空 */
  let today = tokyoDay();
  let seenDevices = new Set<string>();
  let seenRooms = new Set<string>();
  const hits = new Map<string, number[]>();
  let issueNumber: number | null = null;
  let dirty = false;

  const day = (d = tokyoDay()) => (days[d] ??= { devices: 0, rooms: {}, peak: 0 });

  function rollover() {
    const d = tokyoDay();
    if (d === today) return;
    today = d;
    seenDevices = new Set();
    seenRooms = new Set();
    for (const k of Object.keys(days).sort().slice(0, -KEEP_DAYS)) delete days[k];
  }

  const hashDevice = (id: string) => createHmac("sha256", salt + ":" + today).update(id).digest("hex").slice(0, 12);

  function countDevice(rawId: string) {
    rollover();
    const h = hashDevice(rawId);
    if (seenDevices.has(h)) return;
    seenDevices.add(h);
    day().devices++;
    dirty = true;
  }

  /** 每分钟调用一次：传入此刻「最近有人操作」的房间（游戏名 + 内部房间名）和在线人数 */
  function sample(active: Array<{ game: string; room: string }>, online: number) {
    rollover();
    const s = day();
    if (online > s.peak) { s.peak = online; dirty = true; }
    for (const { game, room } of active) {
      const key = createHmac("sha256", salt).update(room).digest("hex").slice(0, 12);
      if (seenRooms.has(key)) continue;
      seenRooms.add(key);
      s.rooms[game] = (s.rooms[game] ?? 0) + 1;
      dirty = true;
    }
  }

  function limited(ip: string) {
    const now = Date.now();
    const list = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
    list.push(now);
    hits.set(ip, list);
    if (hits.size > 5000) hits.clear();
    return list.length > 20;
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
        const cur = days[d];
        if (!cur) days[d] = s;
        else {
          // 重启当天：已保存的数字加上重启后新记的（重启后去重表是空的，可能略多算几台设备，可接受）
          cur.devices += s.devices;
          cur.peak = Math.max(cur.peak, s.peak);
          for (const [game, n] of Object.entries(s.rooms)) cur.rooms[game] = (cur.rooms[game] ?? 0) + n;
        }
      }
    } catch (e) {
      console.warn("读取每日统计失败", e);
    }
  }

  function render() {
    const rows = Object.keys(days).sort().reverse().slice(0, 30).map((d) => {
      const s = days[d];
      const total = Object.values(s.rooms).reduce((a, b) => a + b, 0);
      return `| ${d} | ${s.devices} | ${s.peak} | ${total} |`;
    });
    return `机器人自动维护，请勿手动编辑。只含每天的汇总数字，没有任何个人信息。\n\n| 日期 | 来访设备 | 同时在线峰值 | 开局房间 |\n|---|---|---|---|\n${rows.join("\n")}\n\n${BEGIN}${JSON.stringify(days)}${END}`;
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

  /** POST /api/ping {d: 设备随机编号}：只用来数「今天来了多少台设备」 */
  async function handlePing(req: IncomingMessage, res: ServerResponse) {
    res.setHeader("cache-control", "no-store");
    res.statusCode = 204;
    try {
      const ip = String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "").split(",")[0].trim();
      if (req.method !== "POST" || limited(ip)) return void res.end();
      const { d } = JSON.parse(await readBody(req)) as { d?: unknown };
      if (typeof d === "string" && /^[a-z0-9]{16,40}$/i.test(d)) countDevice(d);
    } catch {}
    res.end();
  }

  /** GET /api/stats?key=…：近 60 天汇总（只给管理员） */
  function handleRead(res: ServerResponse) {
    rollover();
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.setHeader("cache-control", "no-store");
    const list = Object.keys(days).sort().slice(-60).map((d) => ({ day: d, ...days[d] }));
    res.end(JSON.stringify({ ok: true, today, saved: !!gh(), days: list }));
  }

  return { load, save, sample, countDevice, handlePing, handleRead, _days: days };
}
