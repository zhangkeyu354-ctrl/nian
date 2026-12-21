/**
 * 画里有鬼手机卡顿测量：本机起服务，N-1 个机器人同时作画，一台 390×844 手机（CPU 限速）也在画，
 * 记录帧耗时、长任务、主线程耗时和热点函数。
 * 用法：npm run build 后 `npx tsx scripts/bench-di-lag.ts [人数] [cpu倍数]`
 */
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import { io, type Socket } from "socket.io-client";
import { chromium } from "playwright";

const N = Number(process.argv[2] ?? 8);
const cpu = Number(process.argv[3] ?? 4);
const SECONDS = Number(process.env.BENCH_SECONDS ?? 12);
const data = mkdtempSync(join(tmpdir(), "di-lag-"));
const temp = createServer();
await new Promise<void>((r) => temp.listen(0, "127.0.0.1", r));
const port = (temp.address() as { port: number }).port;
await new Promise<void>((r) => temp.close(() => r()));
const base = "http://127.0.0.1:" + port;
const child = spawn(process.execPath, ["--import", "tsx", "--import", "./scripts/di-test-host.mjs", "apps/server/src/main.ts"], {
  env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1", DBD_DATA_DIR: join(data, "rooms"), DI_DATA_DIR: join(data, "di") },
  stdio: ["ignore", "pipe", "pipe"],
});
let log = "";
child.stdout.on("data", (b) => (log += b));
child.stderr.on("data", (b) => (log += b));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ss: Socket[] = [];
const req = (s: Socket, e: string, p: any) =>
  new Promise<any>((resolve, reject) =>
    s.timeout(8000).emit(e, p, (err: any, r: any) => (err || !r?.ok ? reject(err ?? Error(r?.error)) : resolve(r))),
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
  const tokens: string[] = [];
  const first = await req(ss[0], "di:create", { name: "机0", settings: { capacity: N, publicRoom: false } });
  const code = first.snapshot.code;
  tokens.push(first.token);
  for (let i = 1; i < N; i++) {
    await req(ss[i], "di:enter", { code });
    tokens.push((await req(ss[i], "di:claim", { code, name: "机" + i })).token);
  }
  let snap: any = first.snapshot;
  const act = async (i: number, action: any) => {
    const r = await req(ss[i], "di:action", { code, token: tokens[i], scope: snap.view?.scope, action });
    snap = r.snapshot;
    return r;
  };
  for (let i = 1; i < N; i++) await act(i, { type: "READY", ready: true });
  // 浏览器接管最后一个座位
  const me = N - 1;
  ss[me].disconnect();
  browser = await chromium.launch({ args: ["--disable-background-timer-throttling"] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(([c, t]) => {
    localStorage.setItem("di-token-" + c, t);
    localStorage.setItem("zl:nickname", "机");
    localStorage.setItem("di-sound", "off");
  }, [code, tokens[me]]);
  const page = await ctx.newPage();
  await page.goto(base + "/?game=di&room=" + code);
  await wait(3000);
  await act(0, { type: "START" });
  for (let i = 0; i < N; i++) if (i !== me) await act(i, { type: "ACK_PHASE" }).catch(() => {});
  await page.waitForSelector('[data-testid="di-draw-canvas"]', { timeout: 20000 });
  snap = (await req(ss[0], "di:enter", { code, token: tokens[0] })).snapshot;
  const scope = snap.view.scope;
  await wait(800);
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
  // 机器人：每 70ms 发一包（约 5 点），像真人一样连续作画
  const bots = (async () => {
    const part = ss.map(() => 0), stroke = ss.map(() => 0);
    let sent = 0;
    for (let tick = 0; Date.now() - t0 < SECONDS * 1000; tick++) {
      await Promise.all(ss.map(async (s, i) => {
        if (i === me) return;
        const done = part[i] === 14;
        const id = "b" + i + "s" + stroke[i];
        const points = Array.from({ length: 5 }, (_, j) => [((tick * 5 + j) * 7 + i * 50) % 1024, (200 + i * 80 + Math.round(Math.sin((tick * 5 + j) / 5) * 60)) % 1024]);
        const action = { type: "stroke", id: id + ":" + part[i], stroke: id, pen: "brush", part: part[i], points, color: "#292138", width: 9, done };
        await req(s, "di:ink:batch", { code, token: tokens[i], scope, actions: [action] }).then(() => sent++).catch(() => {});
        if (done) { part[i] = 0; stroke[i]++; } else part[i]++;
      }));
      await wait(70);
    }
    return sent;
  })();
  const raw = (await page.locator('[data-testid="di-draw-canvas"]').boundingBox())!;
  // 展开的画纸比屏幕宽（可左右移纸），只在屏幕内可见的那部分落笔
  const left = Math.max(raw.x, 4), right = Math.min(raw.x + raw.width, 386);
  const box = { x: left, y: raw.y, width: right - left, height: raw.height };
  let k = 0;
  while (Date.now() - t0 < SECONDS * 1000) {
    const y0 = box.y + 20 + ((k * 37) % Math.max(1, box.height - 40));
    // 用真触摸事件落笔（手机模拟下鼠标事件不算落笔）
    const touch = (type: string, x: number, y: number) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] } as any);
    await touch("touchStart", box.x + 10, y0);
    for (let j = 0; j < 60; j++) {
      await touch("touchMove", box.x + 10 + ((box.width - 20) * j) / 60, y0 + Math.sin(j / 4) * 15);
      await wait(16);
    }
    await touch("touchEnd", 0, 0);
    k++;
  }
  const botPackets = await bots;
  const { profile } = await cdp.send("Profiler.stop");
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  if (process.env.BENCH_SHOT) await page.screenshot({ path: process.env.BENCH_SHOT });
  const after = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m: any) => [m.name, m.value]));
  const res: any = await page.evaluate(`(() => {
    const w = window, f = w.__frames.slice(1).sort((a, b) => a - b);
    return { frames: f.length, p50: Math.round(f[Math.floor(f.length * 0.5)]), p95: Math.round(f[Math.floor(f.length * 0.95)]), max: Math.round(f.at(-1)), over50: f.filter((x) => x > 50).length, longTaskMs: Math.round(w.__long) };
  })()`);
  const d = (k: string) => Math.round((after[k] - before[k]) * 1000);
  const self = new Map<string, number>();
  const nodes = new Map<number, any>(profile.nodes.map((n: any) => [n.id, n]));
  const dt = profile.timeDeltas as number[];
  profile.samples!.forEach((id: number, i: number) => {
    const cf = nodes.get(id).callFrame;
    const key = (cf.functionName || "(anon)") + " " + (cf.url.split("/").pop() ?? "") + ":" + cf.lineNumber;
    self.set(key, (self.get(key) ?? 0) + (dt[i] ?? 0) / 1000);
  });
  const top = [...self].filter(([k]) => !k.startsWith("(idle)") && !k.startsWith("(program)")).sort((a, b) => b[1] - a[1]).slice(0, 18).map(([k, v]) => k + " " + Math.round(v) + "ms");
  const out = { game: "di", players: N, cpu, botPackets, ...res, scriptMs: d("ScriptDuration"), layoutMs: d("LayoutDuration"), styleMs: d("RecalcStyleDuration"), taskMs: d("TaskDuration"), top };
  console.log(JSON.stringify(out, null, 1));
  writeFileSync(join(process.env.BENCH_OUT ?? tmpdir(), "bench-di.json"), JSON.stringify(out, null, 1));
} catch (e) {
  console.error(e, log.slice(-2000));
  process.exitCode = 1;
} finally {
  await browser?.close();
  ss.forEach((s) => s.disconnect());
  child.kill();
}
