// 德国心脏病抢铃公平：不用浏览器，三个人用真连接打真服务器，来回延迟各是 40、150、300 毫秒，每次上下浮动 40。
//   同速：三个人手速一样（每次随机），谁网络快都不许占便宜，胜率最多差 12 个百分点；
//   快一截：每次随机挑一个人快 80 毫秒，他至少要赢九成。
// 每种抢 240 次，约一分钟。HG_ROOMS 改同时开几桌。
import { join } from "node:path";
import { io, type Socket } from "socket.io-client";
import { DECKS } from "../packages/halli-galli/src/data.ts";
import { judge } from "../packages/halli-galli/src/judge.ts";
import { REVEAL_MS } from "../packages/halli-galli/src/pace.ts";
import type { HgAction, HgSnapshot } from "../packages/halli-galli/src/protocol.ts";
import { room } from "./hg-fixtures.ts";
import { folder, serve } from "./hg-server.ts";

const RTT = [40, 150, 300], JITTER = 40, WANT = 240, ROOMS = Number(process.env.HG_ROOMS ?? 120), rand = (a: number, b: number) => a + Math.random() * (b - a);
type Kind = "同速" | "快一截"; type Race = { reacts: number[]; pressed: Set<number>; fast: number };
const won: Record<Kind, number[]> = { 同速: [0, 0, 0], 快一截: [0, 0, 0] }, races: Record<Kind, number> = { 同速: 0, 快一截: 0 }, right = { yes: 0, all: 0 }; let silent = 0, honest = 0;
const dir = folder(), codes = Array.from({ length: ROOMS }, () => room(join(dir, "hg"), { state: null, settings: { flip: "auto", pace: "fast", ending: "all", limit: 0 }, names: ["甲", "乙", "丙"] })), server = await serve(dir), all: Socket[] = [];
/** 三个手速按线路发。同一组手速轮三遍，每条线路各当一次最快的，这样比的是网络，不是手气 */
const queue: number[][] = [], speeds = () => { if (!queue.length) { const a = [0, 1, 2].map(() => rand(320, 620)); queue.push(a, [a[1], a[2], a[0]], [a[2], a[0], a[1]]); } return queue.shift()!; };
/** 一条慢线路：两个方向各晚一半，次序不变 */
class Line {
  private at = [0, 0]; constructor(private rtt: number) {}
  send(way: 0 | 1, run: () => void) { const now = performance.now(), t = Math.max(this.at[way], now + Math.max(1, this.rtt / 2 + rand(-JITTER / 2, JITTER / 2))); this.at[way] = t; setTimeout(run, t - now); }
}
function table(code: string, k: number) {
  const kind: Kind = k % 2 ? "同速" : "快一截", plan = new Map<string, Race>(), counted = new Set<string>(), swap = k % 3;
  RTT.forEach((_, i) => {
    const rtt = RTT[(i + swap) % 3], line = new Line(rtt), s = io(server.base, { transports: ["websocket"], forceNew: true }), token = `seat-token-${code}-${i}`; all.push(s); let board = -1, version = -1;
    const act = (action: HgAction, done?: (r: { ok: boolean; ignored?: boolean }) => void) => line.send(0, () => s.emit("hg:act", { code, token, version, action }, (r: { ok: boolean }) => done && line.send(1, () => done(r))));
    const see = (n: HgSnapshot) => {
      if (n.version < version) return; version = n.version; const v = n.view; if (!v || v.over) { board = -1; if (!i && n.players.every(p => p.online)) setTimeout(() => act({ type: "START" }), 200); return; }
      const hit = v.log.findLast(e => e.k === "hit"), id = hit && `${n.match}-${hit.seq}`;
      if (!i && hit && hit.k === "hit" && !counted.has(id!)) { counted.add(id!); const shown = v.log.findLast(e => e.k === "flip" && e.seq < hit.seq), r = shown?.k === "flip" ? plan.get(`${n.match}-${shown.board - (hit.before ? 1 : 0)}`) : undefined; if (r) { races[kind]++; won[kind][(hit.seat + swap) % 3]++; if (kind === "同速" && r.reacts[hit.seat] === Math.min(...r.reacts)) honest++; if (kind === "快一截") { right.all++; if (r.fast === hit.seat) right.yes++; } } }
      if (v.board === board || v.locked || v.seats[i].out) return; board = v.board; const mine = v.board, match = n.match;
      if (!judge(v.mode, v.seats.map(x => x.top === null ? null : DECKS[v.mode][x.top])).ok) return;
      const key = `${match}-${mine}`; let r = plan.get(key); if (!r) { const base = rand(320, 620), live = v.seats.flatMap((x, j) => x.out ? [] : [j]), fast = live[Math.floor(Math.random() * live.length)]; if (live.length < 3) return; r = { fast, pressed: new Set(), reacts: kind === "同速" ? (a => [0, 1, 2].map(j => a[(j + swap) % 3]))(speeds()) : [0, 1, 2].map(j => j === fast ? base : base + 80) }; plan.set(key, r); }
      const from = performance.now() + REVEAL_MS, react = r.reacts[i]; setTimeout(() => { if (board !== mine) { silent++; return; } act({ type: "RING", board: mine, react: performance.now() - from, id: key + i }); }, REVEAL_MS + react);
    };
    s.on("hg:update", (n: HgSnapshot) => line.send(1, () => see(n))); s.on("hg:ping", (m: { t: number }) => line.send(1, () => line.send(0, () => s.emit("hg:pong", m.t))));
    s.on("connect", () => s.emit("hg:join", { code, token }, (r: { ok: boolean; snapshot: HgSnapshot }) => { if (r.ok) see(r.snapshot); }));
  });
}
codes.forEach(table); const from = Date.now(); while (Math.min(races.同速, races.快一截) < WANT && Date.now() - from < 75_000) await new Promise(r => setTimeout(r, 500));
for (const s of all) s.disconnect(); await server.stop();
const rate = won.同速.map(x => x / races.同速 * 100), gap = Math.max(...rate) - Math.min(...rate), win = right.yes / right.all * 100, bad: string[] = [];
console.log(`同速抢 ${races.同速} 次，延迟 ${RTT.join("/")} 毫秒的胜率：${rate.map(x => x.toFixed(1) + "%").join("、")}，相差 ${gap.toFixed(1)}；手最快的人赢了 ${(honest / races.同速 * 100).toFixed(1)}%`); console.log(`快 80 毫秒的人：${right.all} 次里赢了 ${win.toFixed(1)}%`); console.log(`用了 ${Math.round((Date.now() - from) / 1000)} 秒，没来得及按就锁铃 ${silent} 次`);
if (Math.min(races.同速, races.快一截) < 200) bad.push("没抢够次数"); if (gap > 12) bad.push("同速时网络快的人占便宜"); if (win < 90) bad.push("快 80 毫秒的人没有稳赢"); for (const x of bad) console.log("✗", x); process.exit(bad.length ? 1 : 0);
