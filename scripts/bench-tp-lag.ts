// 传情画意卡顿量化：起一个独立服务器进程，用 N 个 Socket.IO 客户端打完整一局，
// 记录作画时的分片回执延迟、揭晓翻页/投票时每位玩家收到的消息大小与到达时间、服务器 CPU 时间。
// 用法：npx tsx scripts/bench-tp-lag.ts 7 [输出json]
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { performance } from "node:perf_hooks";
import { io, type Socket } from "socket.io-client";
import { gameScope } from "../packages/drawing-party/src/index.ts";

const N = Number(process.argv[2] ?? 7);
const OUT = process.argv[3];
const POINTS = Number(process.env.TP_POINTS ?? 1500); // 每幅画点数（约 90 秒正常作画）
const PER_CHUNK = 15;
const PORT = 3600 + Math.floor(Math.random() * 300);
const URL = "http://127.0.0.1:" + PORT;
const data = mkdtempSync(join(tmpdir(), "tp-bench-"));

const server = spawn(process.execPath, [...(process.env.TP_PROF ? ["--cpu-prof", "--cpu-prof-dir=" + process.env.TP_PROF] : []), "--import", "tsx", "apps/server/src/main.ts"], {
  env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", DBD_DATA_DIR: join(data, "rooms"), DP_DATA_DIR: join(data, "dp") },
  stdio: ["ignore", "pipe", "pipe"],
});
let serverLog = "";
server.stdout.on("data", (d) => (serverLog += d));
server.stderr.on("data", (d) => (serverLog += d));
const cpuMs = () => {
  if (process.platform === "win32")
    return Number(execFileSync("powershell", ["-NoProfile", "-Command", `(Get-Process -Id ${server.pid}).TotalProcessorTime.TotalMilliseconds`]).toString().trim());
  const [u, s] = execFileSync("ps", ["-o", "times=", "-p", String(server.pid)]).toString().trim().split(/\s+/);
  return Number(u) * 1000 + Number(s ?? 0);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 200 && !/localhost:/.test(serverLog); i++) await sleep(100);
if (!/localhost:/.test(serverLog)) throw Error("服务器未启动\n" + serverLog);

const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor((s.length * p) / 100))] * 10) / 10 : 0;
};
const ss: Socket[] = [];
const wire = () => ss.map((s: any) => s.io.engine.transport.ws._socket.bytesRead as number);
const req = (s: Socket, e: string, p: any) =>
  new Promise<any>((resolve, reject) =>
    s.timeout(15000).emit(e, p, (err: any, r: any) => (err || !r?.ok ? reject(err ?? Error(e + ": " + r?.error)) : resolve(r))),
  );
const result: any = { players: N, pointsPerDrawing: POINTS, node: process.version };
try {
  for (let i = 0; i < N; i++) {
    const s = io(URL, { transports: ["websocket"], forceNew: true });
    ss.push(s);
    await new Promise<void>((r) => s.once("connect", () => r()));
  }
  const latest: any[] = [];
  const updates: { i: number; t: number; bytes: number; phase: string; cursor: number }[] = [];
  // 像真实客户端一样：传话本里没附画作的页按编号取一次并缓存（旧版服务器每次都附画作，不会触发）
  const cached = ss.map(() => new Set<string>());
  const fetchBytes = ss.map(() => 0);
  let codeForFetch = "";
  const fetchMissing = (i: number, snap: any) => {
    const ids: string[] = [];
    for (const a of snap?.view?.albums ?? [])
      for (const e of a.entries)
        if (e.kind === "drawing" && !cached[i].has(e.drawingId)) {
          cached[i].add(e.drawingId);
          if (!e.drawing) ids.push(e.drawingId);
        }
    if (ids.length)
      void req(ss[i], "dp:drawings", { code: codeForFetch, ids }).then((r) => (fetchBytes[i] += Buffer.byteLength(JSON.stringify(r))));
  };
  ss.forEach((s, i) =>
    s.on("dp:update", (snap: any) => {
      latest[i] = snap;
      fetchMissing(i, snap);
      updates.push({ i, t: performance.now(), bytes: Buffer.byteLength(JSON.stringify(snap)), phase: snap.view?.phase, cursor: snap.view?.cursor });
    }),
  );
  const { code } = await req(ss[0], "dp:create", { mode: "tp", count: N });
  codeForFetch = code;
  const browserSeats = new Set<number>();
  const seats: any[] = [];
  for (let i = 0; i < N; i++) {
    await req(ss[i], "dp:join", { code });
    const r = await req(ss[i], "dp:claim", { code, name: "测" + i });
    seats.push(r);
    latest[i] = r.snapshot;
  }
  let op = 0;
  const action = async (i: number, a: any) => {
    if (browserSeats.has(i)) await req(ss[i], "dp:join", { code, token: seats[i].token }); // 浏览器占着这个座位，先取回写权限
    const r = await req(ss[i], "dp:action", { code, token: seats[i].token, scope: latest[i].view ? gameScope(latest[i].view) : "lobby", op: "b" + ++op, action: a });
    latest[i] = r.snapshot;
    return r;
  };
  const refresh = async () => {
    for (let i = 0; i < N; i++) latest[i] = (await req(ss[i], "dp:join", { code, token: seats[i].token })).snapshot;
  };
  for (let i = 0; i < N; i++) if (!latest[i].players.find((p: any) => p.id === latest[i].me)?.ready) await action(i, { type: "READY" });
  await action(0, { type: "START" });
  await refresh();
  for (let i = 0; i < N; i++) await action(i, { type: "THEME_VOTE", theme: 6 });
  await sleep(1700);
  await refresh();
  for (let i = 0; i < N; i++) await action(i, { type: "TEXT", text: "题目" + i });
  await refresh();

  // ---------- 作画 / 猜词 ----------
  const chunkLatency: number[] = [];
  const drawCpu0 = cpuMs(),
    drawWire0 = wire();
  let drawWall = 0;
  while (latest[0].view.phase === "TASK") {
    const kind = latest[0].view.task.kind;
    if (kind === "drawing") {
      const t0 = performance.now();
      await Promise.all(
        ss.map(async (s, i) => {
          const scope = gameScope(latest[i].view);
          let n = 0,
            stroke = 0;
          while (n < POINTS) {
            const len = Math.min(50, POINTS - n);
            const id = latest[i].view.task.id + "-s" + stroke++;
            for (let seq = 0, k = 0; k < len; seq++) {
              const m = Math.min(PER_CHUNK, len - k);
              const points = Array.from({ length: m }, (_, j) => [((k + j) * 7 + i * 13) % 1024, (stroke * 31 + j * 3) % 1024, (k + j) * 16]);
              k += m;
              const t = performance.now();
              await req(s, "dp:stroke", { code, token: seats[i].token, scope, chunk: { id, seq, color: i % 10, width: 8, points, end: k >= len } });
              chunkLatency.push(performance.now() - t);
              await sleep(Math.max(0, 100 - (performance.now() - t))); // ≤10 片/秒，低于服务器 25 片/秒限流
            }
            n += len;
          }
        }),
      );
      drawWall += performance.now() - t0;
      for (let i = 0; i < N; i++) await action(i, { type: "SUBMIT" });
    } else for (let i = 0; i < N; i++) await action(i, { type: "TEXT", text: "猜" + i });
    await refresh();
  }
  const drawWire = wire().map((b, i) => b - drawWire0[i]);
  result.drawing = {
    chunks: chunkLatency.length,
    chunkAckMs: { p50: pct(chunkLatency, 50), p95: pct(chunkLatency, 95), max: pct(chunkLatency, 100) },
    serverCpuMs: Math.round(cpuMs() - drawCpu0),
    wallMs: Math.round(drawWall),
    wireBytesPerPlayer: Math.round(drawWire.reduce((a, b) => a + b, 0) / N),
  };

  // ---------- 揭晓：房主翻页 + 每本的判定/MVP 投票 ----------
  if (latest[0].view.phase !== "REVEAL") throw Error("没有进入揭晓：" + latest[0].view.phase);
  const flips: { phase: string; rawBytesPerPlayer: number; ackMs: number; lastArrivalMs: number }[] = [];
  // 可选：用手机尺寸 + 4 倍 CPU 降速的真实浏览器旁观，测翻页到画面更新的延迟和主线程长任务
  const BROWSERS = Number(process.env.TP_BROWSERS ?? 0);
  const pages: any[] = [];
  let browser: any;
  if (BROWSERS) {
    const { chromium } = await import("playwright");
    browser = await chromium.launch();
    for (let k = 0; k < BROWSERS; k++) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
      const page = await ctx.newPage();
      await (await ctx.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await page.addInitScript(() => {
        const w = window as any;
        w.__lt = 0;
        w.__ltn = 0;
        w.__flips = [];
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) {
            w.__lt += e.duration;
            w.__ltn++;
          }
        }).observe({ type: "longtask", buffered: true });
        new MutationObserver(() => {
          const t = document.querySelector(".st-album-caption span")?.textContent;
          if (t && t !== w.__last) {
            w.__last = t;
            w.__flips.push([Date.now(), t]);
          }
        }).observe(document, { subtree: true, childList: true, characterData: true });
      });
      const seat = N - 1 - k;
      browserSeats.add(seat);
      await page.addInitScript(([c, t]: string[]) => localStorage.setItem("dp-token-" + c, t), [code, seats[seat].token]);
      await page.goto(URL + "/?game=tp&room=" + code);
      await page.waitForSelector(".st-album-caption", { timeout: 60000 });
      await page.evaluate(() => {
        (window as any).__lt = 0;
        (window as any).__ltn = 0;
      });
      pages.push(page);
    }
  }
  const flipSent: number[] = [];
  const revealCpu0 = cpuMs(),
    revealWire0 = wire();
  const revealStart = performance.now();
  const measure = async (label: string, fn: () => Promise<any>) => {
    const from = updates.length,
      t = performance.now();
    await fn();
    const ackMs = performance.now() - t;
    for (let k = 0; k < 100 && updates.slice(from).filter((u) => u.i !== -1).length < N; k++) await sleep(5);
    const got = updates.slice(from);
    flips.push({
      phase: label,
      rawBytesPerPlayer: Math.round(got.reduce((a, u) => a + u.bytes, 0) / N),
      ackMs: Math.round(ackMs * 10) / 10,
      lastArrivalMs: Math.round((Math.max(...got.map((u) => u.t)) - t) * 10) / 10,
    });
  };
  let guard = 0;
  while (latest[0].view.phase !== "RESULT" && guard++ < 2000) {
    const v = latest[0].view;
    if (v.phase === "REVEAL" || v.phase === "VERDICT_RESULT" || v.phase === "AWARD_RESULT") {
      if (BROWSERS) await sleep(1200); // 真人翻页节奏
      const sent = Date.now();
      await measure(v.phase + " 翻页", () => action(0, { type: "NEXT" }));
      if (v.phase === "REVEAL" && latest[0].view.phase === "REVEAL") flipSent.push(sent);
    }
    else if (v.phase === "VERDICT") {
      for (let i = 0; i < N; i++) await measure("判定投票", () => action(i, { type: "VERDICT_VOTE", chain: v.awardChain, choice: i % 2 ? "success" : "offtrack" }));
    } else if (v.phase === "AWARD") {
      const cands = v.awardCandidates as string[];
      for (let i = 0; i < N; i++) {
        const me = latest[i].me,
          pick = cands.filter((c) => c !== me);
        await measure("MVP投票", () => action(i, { type: "AWARD_VOTE", chain: v.awardChain, mvp: pick[0] ?? null, dud: pick[1] ?? null }));
      }
    } else throw Error("未知阶段 " + v.phase);
    await sleep(20);
  }
  if (BROWSERS) {
    await sleep(3000);
    const lat: number[] = [];
    const per: any[] = [];
    for (const page of pages) {
      const r = await page.evaluate(() => {
        const w = window as any;
        return { flips: w.__flips as [number, string][], lt: w.__lt as number, ltn: w.__ltn as number, heap: (performance as any).memory?.usedJSHeapSize ?? 0 };
      });
      for (const s of flipSent) {
        const hit = r.flips.find(([t]: [number, string]) => t >= s);
        if (hit) lat.push(hit[0] - s);
      }
      per.push({ longTaskMs: Math.round(r.lt), longTasks: r.ltn, heapMB: Math.round(r.heap / 1e5) / 10 });
    }
    result.browser = {
      viewport: "390×844, DPR 3, CPU 4x 降速",
      pages: BROWSERS,
      flipToScreenMs: { n: lat.length, p50: pct(lat, 50), p95: pct(lat, 95), max: pct(lat, 100) },
      perPage: per,
    };
    await browser.close();
  }
  const revealWire = wire().map((b, i) => b - revealWire0[i]);
  const byKind = (k: string) => flips.filter((f) => f.phase.startsWith(k) || f.phase === k);
  const summary = (fs: typeof flips) => ({
    count: fs.length,
    rawBytesPerPlayer: { p50: pct(fs.map((f) => f.rawBytesPerPlayer), 50), max: pct(fs.map((f) => f.rawBytesPerPlayer), 100) },
    ackMs: { p50: pct(fs.map((f) => f.ackMs), 50), p95: pct(fs.map((f) => f.ackMs), 95) },
    allPlayersReceivedMs: { p50: pct(fs.map((f) => f.lastArrivalMs), 50), p95: pct(fs.map((f) => f.lastArrivalMs), 95) },
  });
  result.reveal = {
    actions: flips.length,
    wallMs: Math.round(performance.now() - revealStart),
    serverCpuMs: Math.round(cpuMs() - revealCpu0),
    rawJsonBytesPerPlayerTotal: Math.round(flips.reduce((a, f) => a + f.rawBytesPerPlayer, 0) + fetchBytes.reduce((a, b) => a + b, 0) / N),
    drawingFetchBytesPerPlayer: Math.round(fetchBytes.reduce((a, b) => a + b, 0) / N),
    wireBytesPerPlayerTotal: Math.round(revealWire.reduce((a, b) => a + b, 0) / N),
    flip: summary(byKind("REVEAL")),
    verdictVote: summary(byKind("判定投票")),
    awardVote: summary(byKind("MVP投票")),
    resultPage: flips.at(-1),
  };
  console.log(JSON.stringify(result, null, 2));
  if (OUT) {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, JSON.stringify(result, null, 2));
  }
} finally {
  ss.forEach((s) => s.disconnect());
  server.kill();
}
process.exit(0);
