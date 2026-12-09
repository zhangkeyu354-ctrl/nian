import { chromium } from "playwright";
import { io, type Socket } from "socket.io-client";
import { gameScope } from "../packages/drawing-party/src/index.ts";
const url = "http://127.0.0.1:3015", out = process.env.OUT!;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const req = (s: Socket, e: string, p: any) => new Promise<any>((res, rej) =>
  s.timeout(8000).emit(e, p, (err: any, r: any) => (err || !r?.ok ? rej(err ?? Error(r?.error)) : res(r))));
const browser = await chromium.launch({executablePath: process.env.PWB});
const n = 4, ss: Socket[] = [], seats: any[] = []; let op = 0;
for (let i = 0; i < n; i++) { const s = io(url, { transports: ["websocket"], forceNew: true }); ss.push(s); await new Promise<void>((r) => s.once("connect", r)); }
const { code } = await req(ss[0], "dp:create", { mode: "tp", count: n });
for (let i = 0; i < n; i++) { await req(ss[i], "dp:join", { code }); seats.push(await req(ss[i], "dp:claim", { code, name: "朋友" + (i + 1) })); }
const action = async (i: number, a: any) => { await pause(80); const v = (await req(ss[i], "dp:join", { code, token: seats[i].token })).snapshot.view;
  return req(ss[i], "dp:action", { code, token: seats[i].token, scope: v ? gameScope(v) : "lobby", op: String(++op), action: a }).catch(()=>{}); };
for (let i = 0; i < n; i++) await action(i, { type: "READY" });
await action(0, { type: "START" });
const W = Number(process.env.W ?? 412), H = Number(process.env.H ?? 780);
const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.addInitScript(({ code, token }) => localStorage.setItem("dp-token-" + code, token), { code, token: seats[0].token });
const p = await ctx.newPage();
await p.goto(url + "/?game=tp&room=" + code);
await p.getByTestId("drawing-studio").waitFor();
const ph = () => p.evaluate(() => JSON.parse((window as any).render_game_to_text()));
const LONG = "一只戴着墨镜的柴犬在海边冲浪的时候突然被一条会唱歌的大鲸鱼吞进了肚子里";
let shot = 0;
const ink = async (i: number) => { try { const v = (await req(ss[i], "dp:join", { code, token: seats[i].token })).snapshot.view; if (!v) return;
  const pts: any[] = []; const path=[[20,20],[1004,20],[1004,1004],[20,1004],[20,20],[1004,1004]]; let t=0;
  for (let k=0;k<path.length-1;k++) for (let j=0;j<20;j++){ const a=path[k],b=path[k+1]; pts.push([a[0]+(b[0]-a[0])*j/20, a[1]+(b[1]-a[1])*j/20, t+=5]); }
  await req(ss[i], "dp:stroke", { code, token: seats[i].token, scope: gameScope(v), chunk: { id: "s"+i+"-"+Date.now(), seq: 0, points: pts, color: 1, width: 8, end: true } }); } catch(e){} };
for (let t = 0; t < 60; t++) {
  const s = await ph();
  if (s.phase === "REVEAL") break;
  for (let i = 1; i < n; i++) { await action(i, { type: "THEME_VOTE", theme: 0 }); await action(i, { type: "TEXT", text: LONG }); await ink(i); await action(i, { type: "SUBMIT" }); }
  await pause(800);
  await p.screenshot({ path: `${out}/play${shot++}-${s.phase}.png` });
  const theme = p.locator(".tp-theme-grid button").first();
  if (await theme.isVisible().catch(()=>false)) { await theme.click().catch(()=>{}); continue; }
  for (const lab of ["给朋友写个题目", "写下你的猜测"]) {
    const f = p.getByLabel(lab);
    if (await f.isVisible().catch(()=>false)) { await f.fill(LONG); await p.getByRole("button", { name: "写好了", exact: true }).click().catch(()=>{}); }
  }
  const cv = p.locator("canvas").first();
  const done = p.getByRole("button", { name: "画好了" });
  if (await done.isVisible().catch(()=>false)) {
    const bb = (await p.locator(".dp-board canvas, canvas").last().boundingBox())!;
    const pts = [[0.03,0.05],[0.97,0.05],[0.97,0.95],[0.03,0.95],[0.03,0.05],[0.97,0.95]];
    await p.mouse.move(bb.x+bb.width*pts[0][0], bb.y+bb.height*pts[0][1]); await p.mouse.down();
    for (const [x,y] of pts) await p.mouse.move(bb.x+bb.width*x, bb.y+bb.height*y, { steps: 8 });
    await p.mouse.up(); await pause(500);
    await p.screenshot({ path: `${out}/play${shot++}-drawn.png` });
    await done.click().catch(()=>{});
  }
  await pause(500);
}
await pause(1500);
console.log(JSON.stringify(await p.evaluate(()=>[".st-album",".st-album-main",".st-album-page",".st-quote",".st-quote h1",".st-album-bar"].map(q=>{const e=document.querySelector(q) as HTMLElement; if(!e) return q+":none"; const r=e.getBoundingClientRect(); const cs=getComputedStyle(e); return [q,Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height),cs.fontSize,cs.whiteSpace,cs.aspectRatio,cs.writingMode]}))));
for (let k = 0; k < 6; k++) {
  await p.screenshot({ path: `${out}/r${k}.png` });
  await p.getByRole("button", { name: /翻开下一页/ }).click().catch(()=>{});
  await pause(1200);
}
console.log((await ph()).phase);
await browser.close(); ss.forEach(s=>s.disconnect()); process.exit(0);
