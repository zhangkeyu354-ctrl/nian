import { chromium, type Page } from "playwright";
const base = "http://127.0.0.1:3015", out = process.env.OUT!;
const W = Number(process.env.W ?? 412), H = Number(process.env.H ?? 780);
const browser = await chromium.launch({ executablePath: process.env.PWB, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
const ctxs = await Promise.all([0,1,2,3].map(() => browser.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, permissions: ["microphone"] })));
const pages = await Promise.all(ctxs.map(c => c.newPage()));
const [host] = pages;
const pause = (ms: number) => new Promise(r => setTimeout(r, ms));
await host.goto(base + "/?party=new"); await host.locator(".party-lobby").waitFor();
const code = new URL(host.url()).searchParams.get("party");
for (const p of pages.slice(1)) { await p.goto(base + "/?party=" + code); await p.locator(".party-lobby").waitFor(); }
await pause(2000);
await host.locator(".party-games button").filter({ hasText: "传情画意" }).first().click();
await host.getByRole("button", { name: "带大家进入游戏" }).click();
await pause(4000); await host.screenshot({ path: `${out}/p-launch.png` }); for (const p of pages) await p.getByRole("button",{name:"我看懂了"}).click().catch(()=>{});
await pause(1500); await host.getByRole("button",{name:/开始游戏/}).click();
for (const p of pages) await p.getByTestId("drawing-studio").waitFor({ timeout: 30000 });
await pause(1500);
await host.screenshot({ path: `${out}/p-room.png` });
// start game if lobby
for (let k=0;k<3;k++){ for (const p of pages) { for (const n of ["准备","我准备好了","开始游戏","开始"]) { const b=p.getByRole("button",{name:n,exact:true}); if (await b.isVisible().catch(()=>false)) await b.click().catch(()=>{}); } } await pause(800); }
const LONG = "一只戴着墨镜的柴犬在海边冲浪的时候突然被一条会唱歌的大鲸鱼吞进了肚子里";
const ph = (p: Page) => p.evaluate(() => JSON.parse((window as any).render_game_to_text?.() ?? "{}").phase);
let shot = 0;
for (let t = 0; t < 40; t++) {
  const s = await ph(host); if (s === "REVEAL") break;
  await host.screenshot({ path: `${out}/p${shot++}-${s}.png` });
  for (const p of pages) {
    const th = p.locator(".tp-theme-grid button").first();
    if (await th.isVisible().catch(()=>false)) { await th.click().catch(()=>{}); continue; }
    for (const lab of ["给朋友写个题目", "写下你的猜测"]) { const f = p.getByLabel(lab); if (await f.isVisible().catch(()=>false)) { await f.fill(LONG).catch(()=>{}); await p.getByRole("button", { name: "写好了", exact: true }).click().catch(()=>{}); } }
    const done = p.getByRole("button", { name: "画好了" });
    if (await done.isVisible().catch(()=>false)) {
      const bb = await p.locator("canvas").last().boundingBox();
      if (bb) { const pts=[[.03,.05],[.97,.05],[.97,.95],[.03,.95],[.03,.05],[.97,.95]]; await p.mouse.move(bb.x+bb.width*.03, bb.y+bb.height*.05); await p.mouse.down(); for (const [x,y] of pts) await p.mouse.move(bb.x+bb.width*x, bb.y+bb.height*y,{steps:6}); await p.mouse.up(); }
      if (pages.indexOf(p)===0) await p.screenshot({ path: `${out}/p${shot++}-drawn.png` });
      await done.click().catch(()=>{});
    }
  }
  await pause(1200);
}
await pause(2500);
for (let k = 0; k < 4; k++) {
  await host.screenshot({ path: `${out}/pr${k}-host.png` });
  await pages[1].screenshot({ path: `${out}/pr${k}-guest.png` });
  await host.getByRole("button", { name: /翻开下一页/ }).click().catch(()=>{});
  await pause(1500);
}
console.log("done", await ph(host));
await browser.close();
