// 造几个局面存成房间，截各种屏幕和人数，并检查有没有重叠、溢出。先 npm run build，再 npx tsx docs/flip7-vengeance/check/各尺寸截图.mts
// 只看几张：ONLY=turn4:w,give10:s（w 电脑、t 平板竖、tl 平板横、p 手机、s 小手机、l 手机横）；图在 OUT（默认 /tmp/fv-check）
// 局面：turn 轮到我、give 给减分牌或翻牌、pick 挑牌（TAP=1 时顺手点两张）、end 结算；人数 3、4、6、10
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { createFV, isPick, reduceFV, waiting, type FVState } from "../../../packages/flip7-vengeance/src/index.ts";
import { botMove } from "../../../packages/flip7-vengeance/src/bot.ts";
const OUT = process.env.OUT ?? "/tmp/fv-check", PORT = process.env.PORT ?? "3412", dir = OUT + "/rooms";
mkdirSync(dir, { recursive: true });
const names = ["小张", "🤖阿坏", "🤖顺手", "🤖钩子", "阿明", "🤖算盘", "🤖倒霉蛋", "🤖翻翻", "🤖老赖", "🤖三连"];
const WANT = {
  turn: (s: FVState) => waiting(s)[0] === 0 && !s.pending && s.phase === "PLAY" && s.round >= 2 && s.players[0].line.length >= 4 && s.players[0].mods.length > 0 && s.players.filter((p) => p.status !== "active").length >= 1 && s.players.filter((p) => p.mods.length).length >= 2,
  give: (s: FVState) => s.pending?.type === "GIVE" && s.pending.seat === 0 && !isPick(s.pending.card) && s.players[0].line.length >= 2 && s.round >= 2,
  pick: (s: FVState) => s.pending?.type === "GIVE" && s.pending.seat === 0 && isPick(s.pending.card) && s.players[0].line.length >= 3 && s.players.every((p) => p.line.length >= 2 || p.status === "bust"),
  end: (s: FVState) => s.phase === "ROUND_END" && s.players[0].score > 0 && s.result!.lines.some((l) => l.mods.length > 1),
};
type Want = keyof typeof WANT;
function find(n: number, want: Want) {
  for (let seed = 1; seed < 400; seed++) {
    let s = createFV(names.slice(0, n), { seed, brutal: n === 6 });
    for (let k = 0; k < 500 && s.phase !== "FINISHED"; k++) {
      if (WANT[want](s)) return s;
      const a = waiting(s)[0];
      s = reduceFV(s, s.phase === "PLAY" && a === 0 && !s.pending && s.players[0].line.length < 5 ? { type: "HIT", actor: 0 } : botMove(s, a)!);
    }
  }
  throw Error("找不到局面 " + want + n);
}
const S: Record<string, [number, number]> = { p: [390, 844], s: [360, 640], w: [1440, 900], t: [820, 1180], l: [844, 390], tl: [1180, 820] };
const jobs = (process.env.ONLY ?? "turn4:p,give4:p,pick3:p,pick4:p,turn10:p,turn10:s,pick10:p,turn3:s,turn4:w,pick6:w,give10:w,turn6:t,turn4:l,turn10:l,pick6:l,end4:p,end6:w").split(",").map((x) => x.split(":") as [string, string]);
const codes: Record<string, string> = {};
[...new Set(jobs.map((j) => j[0]))].forEach((key, k) => {
  const [, w, n] = key.match(/^([a-z]+)(\d+)$/)!, s = find(Number(n), w as Want), code = (codes[key] = "AB" + "CDEFGHJKLMNPQRSTUV"[k] + "2");
  s.trail = s.trail.slice(-1); // 进页面不补演发牌
  writeFileSync(`${dir}/${code}.json`, JSON.stringify({ schema: 1, game: "flip7v", code, version: 1, count: Number(n), brutal: s.brutal, target: s.target, deadline: Date.now() + (s.pending ? 38_000 : 43_000), deadlineKey: `${s.round}:${s.phase === "ROUND_END" ? "end" : s.moves}`, players: s.players.map(({ name }, i) => ({ id: "p" + i, name, token: i ? "bot" + i : "tok", ready: true, bot: name.startsWith("🤖") })), state: s, seq: {}, createdAt: Date.now(), updatedAt: Date.now() }));
});
const srv = spawn("npx", ["tsx", "apps/server/src/main.ts"], { env: { ...process.env, PORT, FV_DATA_DIR: dir, DBD_DATA_DIR: OUT + "/dbd" }, stdio: "ignore", detached: true });
for (let i = 0; i < 80; i++) { if (await fetch(`http://127.0.0.1:${PORT}/api/health`).then((r) => r.ok).catch(() => false)) break; await new Promise((r) => setTimeout(r, 250)); }
const b = await chromium.launch({ executablePath: process.env.PW_CHROME || undefined }), err: string[] = [];
try {
  for (let i = 0; i < jobs.length; i += 4) await Promise.all(jobs.slice(i, i + 4).map(async ([c, z]) => {
    const ctx = await b.newContext({ viewport: { width: S[z][0], height: S[z][1] } }), p = await ctx.newPage();
    await p.addInitScript((k) => localStorage.setItem("fv:" + k, "tok"), codes[c]);
    await p.addInitScript("globalThis.__name=(f)=>f");
    p.on("pageerror", (e) => err.push(c + z + e));
    await p.goto(`http://127.0.0.1:${PORT}/?game=fv&room=${codes[c]}`);
    await p.waitForSelector(".fl-game, .fl-result"); await p.waitForTimeout(1500);
    if (process.env.TAP && c.startsWith("pick")) for (let k = 0; k < 2; k++) {
      const box = await p.locator(".fl-opp.canpick").nth(k).locator(".pickable").last().boundingBox().catch(() => null);
      if (box) await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      if (await p.$("[data-testid=fv-zoom]") && process.env.TAP !== "zoom") await p.click(".fv-zoom > div button");
      await p.waitForTimeout(400);
    }
    const o = await p.evaluate(() => {
      const w = document.querySelector(".fl-stagewrap"); if (!w) return null;
      const els = [...document.querySelectorAll(".fl-opps,.fl-status,.fl-me,.fl-actbar,.fl-topbar,.fl-play")].map((e) => [e.className, e.getBoundingClientRect()] as const), hit: string[] = [];
      for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const [a, x] = els[i], [b, y] = els[j]; if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 2 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 2) hit.push(a + " x " + b); }
      const cut = [...document.querySelectorAll(".fl-opp,.fl-me")].flatMap((e) => { const o = e.getBoundingClientRect(); return [...e.querySelectorAll(".fl-card,.fl-opp-pts,.fl-me-score")].filter((x) => { const r = x.getBoundingClientRect(); return r.right > o.right + 2 || r.left < o.left - 2 || r.bottom > o.bottom + 2; }).map((x) => x.className); });
      return { over: [w.scrollHeight - w.clientHeight, w.scrollWidth - w.clientWidth], hit, cut: [...new Set(cut)] };
    });
    console.log(c, z, JSON.stringify(o)); await p.screenshot({ path: `${OUT}/${c}-${z}.png` }); await ctx.close();
  }));
} finally { console.log("页面报错", err); await b.close(); process.kill(-srv.pid!); }
