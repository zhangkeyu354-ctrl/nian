// 网站统计验收：真开服务器和网页，查在线、来访、玩家、打完局数对不对，重启后有没有重复算。
// 用法：npm run build && npx tsx scripts/verify-site-stats.mts [截图目录]
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium, type Page } from "playwright";
import { io, type Socket } from "socket.io-client";
import { CN_EVENTS } from "../packages/shared/src/cn-protocol.ts";
import { dayAfter, tokyoDay } from "../apps/server/src/stats.ts";

const root = resolve(import.meta.dirname, ".."), port = Number(process.env.PORT ?? 3491), base = `http://127.0.0.1:${port}`;
const data = mkdtempSync(join(tmpdir(), "site-stats-")), shots = process.argv[2];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const today = tokyoDay();

// 先放几天假的历史：旧口径 6 天 + 新口径 9 天
const days: Record<string, object> = {};
for (let i = 15; i > 0; i--) days[dayAfter(today, -i)] = {
  devices: 900 + i * 13, peak: 250 + i, rooms: { UNO: 40 + i, 卡波: 12 },
  ...(i <= 9 && { players: 500 + i * 9, done: { UNO: 80 + i, 卡波: 33 }, solo: 12, peakSite: 210 + i, peakPlay: 130 + i, fresh: 300, d1: 60 + i, d7: i >= 7 ? 24 : 0 }),
};
writeFileSync(join(data, "stats.json"), JSON.stringify({ today: dayAfter(today, -1), days, devices: [], rooms: [], players: [] }));

async function up(): Promise<ChildProcess> {
  const p = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
    cwd: root, stdio: ["ignore", "ignore", "inherit", "ipc"],
    env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", DBD_DATA_DIR: join(data, "rooms"), STATUS_KEY: "k", ASSET_CDN_BASE: "off", FEEDBACK_GITHUB_TOKEN: "", FEEDBACK_GITHUB_REPO: "" },
  });
  for (let i = 0; i < 200; i++) { if (await fetch(base + "/api/health?lite=1").then((r) => r.ok, () => false)) return p; await wait(200); }
  throw Error("服务器没起来");
}
const down = (p: ChildProcess) => new Promise<void>((r) => {
  if (p.exitCode !== null) return r();
  const fallback = setTimeout(() => { if (p.exitCode === null) p.kill("SIGTERM"); }, 10_000);
  p.once("exit", () => { clearTimeout(fallback); r(); });
  // Windows 上 child.kill("SIGTERM") 是直接强杀，不触发 SIGTERM 处理函数；经 IPC 触发同一套停机流程
  if (process.platform === "win32" && p.connected) p.send("SIGTERM");
  else p.kill("SIGTERM");
});
const health = () => fetch(base + "/api/health?key=k").then((r) => r.json());
const now = async () => ((await fetch(base + "/api/stats?key=k").then((r) => r.json())).days as Array<Record<string, any>>).find((d) => d.day === today) ?? {};
async function until(what: string, ok: () => Promise<boolean>) {
  for (let i = 0; i < 40; i++) { if (await ok()) return console.log("✓", what); await wait(250); }
  throw Error("没等到：" + what + " " + JSON.stringify([await health().then((h) => [h.live, h.playing]), await now()]));
}

const ask = (s: Socket, ev: string, body: object = {}) => s.timeout(5000).emitWithAck(ev, body);
/** 四台设备在同一个行动代号房间里连打两局 */
async function codenames() {
  const all = Array.from({ length: 4 }, (_, i) => io(base, { transports: ["websocket"], forceNew: true, extraHeaders: { cookie: `zl_d=${"cn" + String(i).padStart(22, "0")}.${today}` } }));
  const { code } = await ask(all[0], CN_EVENTS.create), tokens: string[] = [];
  for (const [i, s] of all.entries()) {
    tokens.push((await ask(s, CN_EVENTS.claim, { code, name: "人" + i })).token);
    await ask(s, CN_EVENTS.lobby, { code, token: tokens[i], action: { type: "JOIN_TEAM", team: i % 2 ? "blue" : "red" } });
  }
  let snap: any = null; all[0].on(CN_EVENTS.update, (next) => { snap = next; });
  for (let round = 0; round < 2; round++) {
    if (round) { await ask(all[0], CN_EVENTS.lobby, { code, token: tokens[0], action: { type: "NEXT" } }); }
    const go = await ask(all[0], CN_EVENTS.lobby, { code, token: tokens[0], action: { type: "START" } });
    assert.ok(go.ok, JSON.stringify(go));
    await wait(2500);
    const act = async (command: object) => { for (const [i, s] of all.entries()) await ask(s, CN_EVENTS.command, { code, token: tokens[i], version: snap.version, command }); };
    // 每条连接 10 秒最多 120 次请求，所以每步歇一下
    for (let index = 0; index < 25 && snap.state?.phase !== "over"; index++) { await act({ type: "GIVE_CLUE", word: "测试", number: 9 }); await act({ type: "REVEAL", index }); await wait(120); }
    await wait(2500);
  }
  return () => all.forEach((s) => s.close());
}

let server = await up();
const browser = await chromium.launch(process.platform === "win32" ? {} : { executablePath: process.env.PW_CHROME ?? "/opt/pw-browsers/chromium" });
try {
  const person = async (name: string) => {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 MicroMessenger/8.0" });
    await c.addInitScript((n) => { localStorage.setItem("zl:nickname", n); localStorage.setItem("party-name", n); }, name);
    return c.newPage();
  };
  const hall = await person("只逛大厅"), a = await person("甲"), b = await person("乙");
  await hall.goto(base);
  await until("只逛大厅的人算全站在线，不算在玩", async () => { const h = await health(); return h.live.site === 1 && h.live.playing === 0 && h.playing.length === 0; });
  await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor();
  await b.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await b.locator(".party-lobby").waitFor();
  await until("在房间里还没开局：三人在线，没人在玩", async () => { const h = await health(); return h.live.site === 3 && h.live.playing === 0; });
  await a.locator('.party-games button[data-game="un"]').click();
  await a.locator(".party-detail .party-start-button").click();
  await Promise.all([a, b].map((p) => p.locator(".party-game").waitFor({ state: "attached" })));
  for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).first().click({ timeout: 5000 }).catch(() => {});
  await a.getByRole("button", { name: /^开始游戏/ }).click();
  await until("开了局：两个人在玩", async () => (await health()).live.playing === 2);
  const h = await health();
  console.log(`  同一时刻：真人 3 个，旧数字「连接」${h.online}、「正在玩」${h.active}`);
  // 等玩家动一下（没人动过的牌桌不算今天玩了）
  for (const p of [a, b] as Page[]) await p.locator(".party-game button:visible:not([disabled])").first().click({ timeout: 3000 }).catch(() => {});
  const close = await codenames();
  await until("同一个房间连打两局记两局；四台设备算玩了", async () => { const d = await now(); return d.done?.行动代号 === 2 && d.solo === 0 && d.players >= 4; });
  close();
  await hall.reload();
  await wait(1500);
  const before = await now();
  console.log("  今天：", JSON.stringify(before));
  assert.equal(before.devices, 7); assert.equal(before.fresh, 7);
  assert.equal(before.opened, 3); assert.equal(before.loaded, 3);

  await hall.goto(base + "/?view=status"); await hall.evaluate(() => localStorage.setItem("site-admin-key", "k")); await hall.reload();
  await hall.getByTestId("daily-stats").waitFor(); await wait(500);
  assert.equal(await hall.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "状态页横向溢出");
  if (shots) {
    mkdirSync(shots, { recursive: true });
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }), p = await c.newPage();
    await p.addInitScript(() => localStorage.setItem("site-admin-key", "k"));
    await p.goto(base + "/?view=status"); await p.getByTestId("daily-stats").waitFor(); await wait(500);
    await p.getByTestId("old-stats").locator("summary").click();
    await p.locator(".status-live").screenshot({ path: join(shots, "live.png") });
    await p.getByTestId("daily-stats").screenshot({ path: join(shots, "daily.png") });
    await p.getByTestId("old-stats").screenshot({ path: join(shots, "old.png") });
    await p.screenshot({ path: join(shots, "full.png"), fullPage: true });
    await c.close();
  }
  const last = await now();
  await down(server); server = await up();
  await until("更新重启后，页面自己连回来", async () => (await health()).live.site >= 3);
  await wait(3000);
  const after = await now();
  for (const k of ["devices", "players", "fresh"]) assert.equal(after[k], last[k], k + " 重启后变了");
  assert.deepEqual(after.done, last.done);
  console.log("✓ 重启后数字没有重复，也没有丢");
} finally {
  await browser.close(); await down(server); rmSync(data, { recursive: true, force: true });
}
