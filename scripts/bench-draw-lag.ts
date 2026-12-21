/**
 * 绘画派对（传情画意 tp / 你画我猜 fa）手机卡顿测量：本机起服务，机器人坐满，
 * 一台 390×844 手机（CPU 限速）真实落笔或观看，记录帧耗时、长任务和主线程耗时。
 * 用法：npm run build 后 `npx tsx scripts/bench-draw-lag.ts [tp|fa] [cpu倍数]`
 */
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer, connect, type Socket as Tcp } from "node:net";
import { io, type Socket } from "socket.io-client";
import { chromium } from "playwright";
import { gameScope } from "../packages/drawing-party/src/index.ts";

const mode = (process.argv[2] ?? "tp") as "tp" | "fa";
const cpu = Number(process.argv[3] ?? 4);
const N = 8;
const data = mkdtempSync(join(tmpdir(), "draw-lag-"));
const temp = createServer();
await new Promise<void>((r) => temp.listen(0, "127.0.0.1", r));
const port = (temp.address() as { port: number }).port;
await new Promise<void>((r) => temp.close(() => r()));
const base = "http://127.0.0.1:" + port;
// 可选：给浏览器加一层模拟网络往返延迟（BENCH_RTT 毫秒），机器人直连
const rtt = Number(process.env.BENCH_RTT ?? 0);
const delayed = (from: Tcp, to: Tcp) => {
  let free = 0;
  from.on("data", (b) => {
    const at = Math.max(Date.now() + rtt / 2, free);
    free = at;
    setTimeout(() => to.write(b), at - Date.now());
  });
};
const proxy = createServer((c) => {
  const up = connect(port, "127.0.0.1");
  delayed(c, up);
  delayed(up, c);
  c.on("error", () => up.destroy());
  up.on("error", () => c.destroy());
  c.on("close", () => up.destroy());
  up.on("close", () => c.destroy());
});
await new Promise<void>((r) => proxy.listen(0, "127.0.0.1", r));
const pageBase = rtt ? "http://127.0.0.1:" + (proxy.address() as { port: number }).port : base;
const child = spawn(process.execPath, [...(process.env.BENCH_SERVER_PROF ? ["--cpu-prof", "--cpu-prof-dir=" + process.env.BENCH_SERVER_PROF] : []), "--import", "tsx", "--import", "./scripts/di-test-host.mjs", "apps/server/src/main.ts"], {
  env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1", DBD_DATA_DIR: join(data, "rooms"), DP_DATA_DIR: join(data, "dp") },
  stdio: ["ignore", "pipe", "pipe"],
});
let log = "";
child.stdout.on("data", (b) => (log += b));
child.stderr.on("data", (b) => (log += b));
child.on("exit", (c, sig) => console.error("server exited", c, sig, log.slice(-3000)));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ss: Socket[] = [];
const req = (s: Socket, e: string, p: any) =>
  new Promise<any>((resolve, reject) =>
    s.timeout(8000).emit(e, p, (err: any, r: any) => (err || !r?.ok ? reject(Error(e + ": " + (err?.message ?? r?.error))) : resolve(r))),
  );
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(base + "/api/health")).ok) break; } catch {}
    await wait(300);
  }
  for (let i = 0; i < N; i++) {
    const s = io(base, { transports: ["websocket"], forceNew: true });
    ss.push(s);
    await new Promise<void>((r) => s.once("connect", () => r()));
  }
  const { code } = await req(ss[0], "dp:create", { mode, count: N });
  const seats: any[] = [];
  for (let i = 0; i < N; i++) {
    await req(ss[i], "dp:join", { code });
    seats.push(await req(ss[i], "dp:claim", { code, name: "测" + i }));
  }
  let op = 0;
  const view = async (i: number) => (await req(ss[i], "dp:join", { code, token: seats[i].token })).snapshot.view;
  const action = async (i: number, a: any) => {
    const v = await view(i);
    return req(ss[i], "dp:action", { code, token: seats[i].token, scope: v ? gameScope(v) : "lobby", op: String(++op), action: a });
  };
  for (let i = 0; i < N; i++) await action(i, { type: "READY" });
  await action(0, { type: "START" });
  if (mode === "tp") {
    for (let i = 0; i < N; i++) await action(i, { type: "THEME_VOTE", theme: 6 });
    await wait(1900);
    for (let i = 0; i < N; i++) await action(i, { type: "TEXT", text: "测试" + i });
  } else {
    for (let i = 0; i < N; i++) await action(i, { type: "CATEGORY_VOTE", category: 0 });
    await wait(1900);
  }
  // 浏览器坐 0 号座（tp：自己画；fa：看别人画，0 号若轮到就先让机器人顺延不处理）
  browser = await chromium.launch({ args: ["--disable-background-timer-throttling"] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const watcher = mode === "fa" ? N - 1 : 0;
  await ctx.addInitScript(([c, t]) => {
    localStorage.setItem("dp-token-" + c, t);
    localStorage.setItem("zl:nickname", "测");
  }, [code, seats[watcher].token]);
  const page = await ctx.newPage();
  ss[watcher].disconnect();
  await page.goto(pageBase + "/?game=" + mode + "&room=" + code);
  await page.waitForSelector("canvas", { timeout: 20000 });
  await wait(2500);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  await cdp.send("Performance.enable");
  await page.evaluate(`(() => {
    const w = window;
    w.__frames = []; w.__long = 0;
    let last = performance.now();
    const f = (t) => { w.__frames.push(t - last); last = t; requestAnimationFrame(f); };
    requestAnimationFrame(f);
    new PerformanceObserver((l) => l.getEntries().forEach((e) => (w.__long += e.duration))).observe({ type: "longtask" });
  })()`);

  const before = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m: any) => [m.name, m.value]));
  await cdp.send("Profiler.enable");
  await cdp.send("Profiler.start");
  const t0 = Date.now();
  const SECONDS = Number(process.env.BENCH_SECONDS ?? 10);
  if (mode === "tp") {
    // 机器人也同时在画（服务器负载），浏览器连续画 10 秒
    const views = await Promise.all(ss.map((_, i) => (i === watcher ? null : view(i))));
    const bots = (async () => {
      for (let seq = 0; Date.now() - t0 < SECONDS * 1000; seq++) {
        await Promise.all(ss.map(async (s, i) => {
          if (i === watcher) return;
          const v = views[i];
          if (!v?.task) return;
          await req(s, "dp:stroke", { code, token: seats[i].token, scope: gameScope(v), chunk: { id: "b" + i + "-" + Math.floor(seq / 40), seq: seq % 40, color: 1, width: 8, points: Array.from({ length: 12 }, (_, j) => [(seq * 12 + j) % 1024, 100 + i * 30, seq * 200 + j * 16]), end: seq % 40 === 39 } }).catch(() => {});
        }));
        await wait(200);
      }
    })();
    const box = (await page.locator('canvas[aria-label="绘画画布"]').boundingBox())!;
    let k = 0;
    while (Date.now() - t0 < SECONDS * 1000) {
      const y0 = box.y + 20 + ((k * 37) % Math.max(1, box.height - 40));
      await page.mouse.move(box.x + 10, y0);
      await page.mouse.down();
      for (let j = 0; j < 60; j++) {
        await page.mouse.move(box.x + 10 + ((box.width - 20) * j) / 60, y0 + Math.sin(j / 4) * 15);
        await wait(16);
      }
      await page.mouse.up();
      k++;
    }
    await bots;
    const stop = Date.now();
    await page.waitForFunction(`[...document.querySelectorAll('[role=status]')].some(e => e.textContent.includes("服务器已收到并存档"))`, undefined, { timeout: 60000, polling: 50 }).catch(() => {});
    (globalThis as any).syncTailMs = Date.now() - stop;
  } else {
    // fa：轮到的机器人连续画，浏览器只看
    while (Date.now() - t0 < SECONDS * 1000) {
      const v = await view(0); // 每回合只取一次
      if (v.phase !== "DRAW") break;
      const cur = v.players.findIndex((p: any) => p.id === v.currentId);
      if (cur === watcher) { await wait(500); continue; }
      for (let seq = 0; seq < 20 && Date.now() - t0 < SECONDS * 1000; seq++) {
        await req(ss[cur], "dp:stroke", { code, token: seats[cur].token, scope: gameScope(v), chunk: { id: "x", seq, color: 0, width: 8, points: Array.from({ length: 12 }, (_, j) => [(seq * 40 + j * 3) % 1024, 300 + Math.round(Math.sin(seq + j) * 200), seq * 200 + j * 16]), end: seq === 19 } }).catch(() => {});
        await wait(200);
      }
      await wait(300);
    }
  }
  const { profile } = await cdp.send("Profiler.stop");
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  if (process.env.BENCH_SHOT) await page.screenshot({ path: process.env.BENCH_SHOT });
  const after = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m: any) => [m.name, m.value]));
  const res: any = await page.evaluate(`(() => {
    const w = window, f = w.__frames.slice(1).sort((a, b) => a - b);
    return { frames: f.length, p50: Math.round(f[Math.floor(f.length * 0.5)]), p95: Math.round(f[Math.floor(f.length * 0.95)]), max: Math.round(f.at(-1)), over50: f.filter((x) => x > 50).length, longTaskMs: Math.round(w.__long) };
  })()`);

  const d = (k: string) => Math.round((after[k] - before[k]) * 1000);
  // 按函数汇总自身耗时
  const self = new Map<string, number>();
  const nodes = new Map<number, any>(profile.nodes.map((n: any) => [n.id, n]));
  const dt = profile.timeDeltas as number[];
  profile.samples!.forEach((id: number, i: number) => {
    const n = nodes.get(id), cf = n.callFrame;
    const key = (cf.functionName || "(anon)") + " " + (cf.url.split("/").pop() ?? "") + ":" + cf.lineNumber;
    self.set(key, (self.get(key) ?? 0) + (dt[i] ?? 0) / 1000);
  });
  const top = [...self].filter(([k]) => !k.startsWith("(idle)") && !k.startsWith("(program)")).sort((a, b) => b[1] - a[1]).slice(0, 18).map(([k, v]) => k + " " + Math.round(v) + "ms");
  const out = { mode, cpu, rtt, syncTailMs: (globalThis as any).syncTailMs, ...res, scriptMs: d("ScriptDuration"), layoutMs: d("LayoutDuration"), styleMs: d("RecalcStyleDuration"), taskMs: d("TaskDuration"), top };
  console.log(JSON.stringify(out, null, 1));
  writeFileSync(join(process.env.BENCH_OUT ?? tmpdir(), "bench-" + mode + ".json"), JSON.stringify(out, null, 1));
} catch (e) {
  const h0 = Date.now();
  const ok = await fetch(base + "/api/health").then((r) => r.status).catch((x) => String(x));
  console.error("health", ok, Date.now() - h0, "ms; connected:", ss.map((s) => s.connected).join(","));
  console.error(e, log.slice(-2000));
  process.exitCode = 1;
} finally {
  await browser?.close();
  ss.forEach((s) => s.disconnect());
  proxy.close();
  child.kill("SIGINT");
  await wait(1500);
}
