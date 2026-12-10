// 传情画意：揭晓中途才打开页面（刷新/断线重进）时，翻回已翻开的旧画能按编号取到并画出来。
// 用法：DP_URL=http://127.0.0.1:3611 npx tsx scripts/verify-tp-gallery.ts
import { io, type Socket } from "socket.io-client";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { gameScope } from "../packages/drawing-party/src/index.ts";
const URL = process.env.DP_URL ?? "http://127.0.0.1:3611",
  N = 5;
const req = async (s: Socket, e: string, p: any): Promise<any> => { await new Promise((r) => setTimeout(r, 60)); return req0(s, e, p); };
const req0 = (s: Socket, e: string, p: any) =>
  new Promise<any>((res, rej) => s.timeout(8000).emit(e, p, (err: any, r: any) => (err || !r?.ok ? rej(err ?? Error(r?.error)) : res(r))));
const ss = await Promise.all(
  Array.from({ length: N }, () => new Promise<Socket>((r) => { const s = io(URL, { transports: ["websocket"], forceNew: true }); s.once("connect", () => r(s)); })),
);
const { code } = await req(ss[0], "dp:create", { mode: "tp", count: N });
const seats: any[] = [];
for (const s of ss) { await req(s, "dp:join", { code }); seats.push(await req(s, "dp:claim", { code, name: "图" + seats.length })); }
let op = 0;
const view = async (i: number) => (await req(ss[i], "dp:join", { code, token: seats[i].token })).snapshot.view;
const act = async (i: number, a: any) => { const v = await view(i); if (process.env.DEBUG) console.log(i, a.type, v?.phase, v?.step); return req(ss[i], "dp:action", { code, token: seats[i].token, scope: v ? gameScope(v) : "lobby", op: "g" + ++op, action: a }); };
for (let i = 0; i < N; i++) await act(i, { type: "READY" });
await act(0, { type: "START" });
for (let i = 0; i < N; i++) await act(i, { type: "THEME_VOTE", theme: 6 });
await new Promise((r) => setTimeout(r, 1700));
for (let i = 0; i < N; i++) await act(i, { type: "TEXT", text: "题目" + i });
while ((await view(0)).phase === "TASK") {
  for (let i = 0; i < N; i++) {
    const v = await view(i);
    if (v.task.kind === "drawing") {
      await req(ss[i], "dp:stroke", { code, token: seats[i].token, scope: gameScope(v), chunk: { id: v.task.id + "-a", seq: 0, color: i, width: 28, points: Array.from({ length: 40 }, (_, k) => [100 + k * 20, 200 + ((k * 37) % 500), k * 16]), end: true } });
      await act(i, { type: "SUBMIT" });
    } else await act(i, { type: "TEXT", text: "猜" + i });
  }
}
for (let k = 0; k < 3; k++) await act(0, { type: "NEXT" }); // 第一本翻到第 4 页
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.addInitScript(([c, t]: string[]) => localStorage.setItem("dp-token-" + c, t), [code, seats[2].token]);
await page.goto(URL + "/?game=tp&room=" + code);
await page.waitForSelector(".st-album-caption");
await page.getByRole("button", { name: "查看第2页" }).click(); // 第一幅画：中途进来时视图里没附这幅画
await page.waitForTimeout(800);
const inked = await page.evaluate(() => {
  const c = document.querySelector<HTMLCanvasElement>(".st-album-page canvas")!;
  const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] < 200 || d[i + 1] < 200 || d[i + 2] < 200) n++;
  return n;
});
mkdirSync("docs/drawing-party/perf", { recursive: true });
await page.screenshot({ path: "docs/drawing-party/perf/late-join-old-page.png" });
await browser.close();
ss.forEach((s) => s.disconnect());
if (inked < 500) throw Error("旧画没有画出来，非白像素 " + inked);
console.log("PASS 中途进房翻回旧画：非白像素", inked);
process.exit(0);
