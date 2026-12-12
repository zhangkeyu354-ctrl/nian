// 骗子酒馆浏览器验收：先 npm run build 再运行。两部竖屏手机（390×844）全部用界面点击：
//   ① 普通房：建房、链接入座、开局、打到结算、再来一局；房主和玩家两边分别截图。
//   ② 派对房：选游戏、开局、打完、回派对房。
//   ③ 8 人恶魔牌桌（2 真人 + 6 人机，满员）：打到结算。
// 每个关键画面都检查：可点元素在屏幕内、没被挡住、文字不溢出不截断、无横向溢出；控制台零报错。
// LT_SHOTS=1 时截图存到 docs/liars-tavern/screens/。LT_VP=small 用 375×667。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";

const VP = (process.env.LT_VP ?? "portrait") as "portrait" | "small";
const SIZE = VP === "small" ? { width: 375, height: 667 } : { width: 390, height: 844 };
const PORT = (process.env.LT_SEATS ? 3491 : process.env.LT_SMOKE ? 3481 : 3381) + (VP === "small" ? 1 : 0);
const base = `http://127.0.0.1:${PORT}`;
const data = mkdtempSync(join(tmpdir(), "lt-verify-"));
const shots = process.env.LT_SHOTS === "1";
const shotDir = "docs/liars-tavern/screens"+(VP === "small" && !process.env.LT_SEATS ? "/small" : "");
if (shots) mkdirSync(shotDir, { recursive: true });

const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
  env: { ...process.env, PORT: String(PORT), DBD_DATA_DIR: join(data, "dbd"), LT_DATA_DIR: join(data, "lt") },
  stdio: "ignore",
});
for (let i = 0; i < 120; i++) {
  try { if ((await fetch(base + "/api/health")).ok) break; } catch {}
  await new Promise((r) => setTimeout(r, 250));
}
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const errors: string[] = [];
const layout = new Set<string>();
const taken = new Set<string>();
const shot = async (p: Page, name: string) => {
  if (!shots || taken.has(name)) return;
  taken.add(name);
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${shotDir}/${name}.png` });
};
const snap = (p: Page) => p.evaluate(() => JSON.parse((window as any).render_game_to_text?.() ?? "null"));

async function phone() {
  const ctx = await browser.newContext({ viewport: SIZE, deviceScaleFactor: shots ? 2 : 1, isMobile: true, hasTouch: true });
  if(process.env.LT_AUDIO) await ctx.addInitScript(()=>{
    const starts:number[]=[];
    Object.assign(window,{ltStarts:starts});
    const native=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(this:AudioBufferSourceNode,...args:Parameters<typeof native>){
      if(this.buffer && this.context.state==="running") starts.push(Math.round(this.buffer.duration*1000));
      return native.apply(this,args);
    };
  });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  return p;
}

const LAYOUT_JS = `(() => {
  const out = [];
  const vw = innerWidth, vh = innerHeight;
  const modal = document.querySelector(".lt-modal, .lt-reveal");
  const sel = ".lt-dock button, .lt-hand-card, .lt-top .lt-btn, .lt-seat, .lt-status, .lt-claim, .lt-modal .lt-btn, .lt-final .lt-btn, .lt-reveal-sheet, .lt-order";
  const name = (el) => (el.getAttribute("data-testid") || el.className.toString().split(" ")[0]) + "「" + (el.textContent ?? "").trim().slice(0, 12) + "」";
  for (const el of Array.from(document.querySelectorAll(sel))) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (modal && !modal.contains(el)) continue;
    if (r.left < -1 || r.right > vw + 1 || r.top < -1 || r.bottom > vh + 1) { out.push("出界 " + name(el) + " [" + [r.left, r.top, r.right, r.bottom].map(Math.round) + "]"); continue; }
    for (const [fx, fy] of [[0.5, 0.5], [0.2, 0.3], [0.8, 0.7]]) {
      const hit = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy);
      if (hit && !el.contains(hit) && !hit.contains(el) && !hit.closest(".feel-toast-wrap, .lt-seat-flash, .lt-emote-pops")) { out.push("被挡 " + name(el) + " ← " + name(hit)); break; }
    }
  }
  for (const el of Array.from(document.querySelectorAll(".lt-world *"))) {
    if (!el.offsetWidth || !el.childNodes.length) continue;
    const cs = getComputedStyle(el);
    if (el.matches(".lt-btn, .lt-status, .lt-claim, .lt-seat-name, .lt-card-name, .lt-verdict, .lt-drink p") && el.scrollWidth > el.clientWidth + 2) out.push("文字溢出 " + name(el));
    if (cs.textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 1) out.push("文字截断 " + name(el));
  }
  if (document.documentElement.scrollWidth > vw + 1) out.push("页面横向溢出");
  return out;
})()`;
const settle = (p: Page) => p.evaluate(`Promise.race([new Promise(r => setTimeout(r, 1500)), Promise.all(document.getAnimations().filter(a => a.effect && a.effect.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => 0)))])`);
async function check(p: Page, where: string) {
  await settle(p);
  const bad: string[] = await p.evaluate(LAYOUT_JS);
  for (const b of bad) layout.add(`${where}：${b}`);
}

async function seat(p: Page, url: string, name: string) {
  await p.goto(url);
  await p.getByTestId("lt-name").fill(name);
  await p.getByTestId("lt-claim").click();
  await p.getByTestId("lt-lobby").waitFor();
}

/** 轮到这部手机就点一手：能揭穿时 35% 揭穿，否则选 1–2 张出 */
async function act(p: Page, rnd: () => number): Promise<boolean> {
  const s = await snap(p);
  const v = s?.view;
  if (!v || v.phase !== "PLAY" || v.turn !== v.me || v.players[v.me].out) return false;
  const before = s.version;
  if (v.mustCall || (v.canCall && rnd() < 0.35)) {
    await p.getByTestId("lt-call").click();
  } else {
    const cards = p.getByTestId("lt-card");
    const n = Math.min(await cards.count(), 1 + Math.floor(rnd() * 2));
    for (let k = 0; k < n; k++) await cards.nth(k).click();
    await p.getByTestId("lt-play").click();
  }
  await p.waitForFunction((v) => JSON.parse((window as any).render_game_to_text?.() ?? "null")?.version !== v, before, { timeout: 10000 });
  return true;
}

let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

async function playToEnd(H: Page, G: Page, tag: string) {
  let reveals = 0, moves = 0, devils = 0;
  for (let step = 0; step < 3000; step++) {
    const s = await snap(H);
    if (s?.view?.phase === "FINISHED") break;
    if (s?.view?.phase === "REVEAL") {
      if (s.view.reveal?.devil && !devils) {
        devils++;
        await H.waitForTimeout(5200);
        await shot(H, `${tag}-devil-reveal-host`); await shot(G, `${tag}-devil-reveal-guest`);
        await check(H, `${tag} 恶魔牌亮牌（房主）`); await check(G, `${tag} 恶魔牌亮牌（玩家）`);
      } else if (reveals === 0) {
        await H.waitForTimeout(4900);
        await shot(H, `${tag}-reveal-host`); await shot(G, `${tag}-reveal-guest`);
        await check(H, `${tag} 亮牌（房主）`); await check(G, `${tag} 亮牌（玩家）`);
      }
      reveals++;
      await H.waitForFunction(() => JSON.parse((window as any).render_game_to_text?.() ?? "null")?.view?.phase !== "REVEAL", null, { timeout: 12000 });
      continue;
    }
    if (moves === 2) {
      await shot(H, `${tag}-play-host`); await shot(G, `${tag}-play-guest`);
      await check(H, `${tag} 出牌中（房主）`); await check(G, `${tag} 出牌中（玩家）`);
    }
    for (const [p, who] of [[H, "host"], [G, "guest"]] as const) {
      const v = (await snap(p))?.view;
      if (v?.hand?.some((c: any) => c.devil)) { await shot(p, `${tag}-devil-hand-${who}`); }
    }
    const did = (await act(H, rnd)) || (await act(G, rnd));
    if (did) moves++;
    else await H.waitForTimeout(150);
  }
  await H.getByTestId("lt-final").waitFor({ timeout: 15000 });
  await G.getByTestId("lt-final").waitFor({ timeout: 15000 });
  await shot(H, `${tag}-final-host`); await shot(G, `${tag}-final-guest`);
  await check(H, `${tag} 结算（房主）`); await check(G, `${tag} 结算（玩家）`);
  return { reveals, moves, devils };
}

const results: string[] = [];
try {
  if (process.env.LT_SEATS) {
    for(const [count,mode] of [[7,"dice"],[8,"devil"]] as const) {
      const p=await phone();
      await p.goto(base+"/?game=lt"); await p.waitForURL(/room=/);
      await seat(p,p.url(),"深夜酒馆的最后一位客人");
      await p.getByTestId("lt-mode-"+mode).click();
      for(let i=1;i<count;i++) await p.getByTestId("lt-add-bot").click();
      await p.getByTestId("lt-start").click();
      await p.getByTestId("lt-game").waitFor();
      assert.equal(await p.getByTestId("lt-seat").count(),count);
      if(mode==="dice"){
        const die=p.locator(".lt-loose").first();
        await die.click();
        const selected=await die.locator(".lt-cube").getAttribute("data-face");
        assert.equal(await p.locator('.lt-loose[aria-pressed=true]').count(),(await snap(p)).view.dice.filter((x:number)=>x===Number(selected)).length);
      }
      for(const [width,height] of [[375,667],[390,844],[360,640],[1280,800]]) {
        await p.setViewportSize({width,height});
        await shot(p,"bench-"+count+"-"+width);
        await check(p,count+"人 "+width);
        const issues=await p.evaluate(()=>{
          const bad:string[]=[];
          for(const el of document.querySelectorAll<HTMLElement>(".lt-seat-name,.lt-counts,.lt-seat .lt-spot,.lt-hand-card,.lt-loose,.lt-bids select,.lt-seat img,.lt-roll-row,.lt-claim,.lt-status")) {
            const a=el.getBoundingClientRect(), b=el.parentElement!.getBoundingClientRect();
            if(a.left<b.left-2||a.right>b.right+2||a.top<b.top-2||a.bottom>b.bottom+2) bad.push(el.className+" 超出父框");
          }
          for(const face of document.querySelectorAll(".lt-seat .lt-skull")){
            const box=face.getBoundingClientRect();
            for(const y of [.25,.5,.7]){
              const hit=document.elementFromPoint(box.left+box.width*.5,box.top+box.height*y);
              if(!hit || hit.closest(".lt-seat")!==face.closest(".lt-seat")) bad.push("头像被挡");
            }
          }
          return bad;
        });
        for(const issue of issues) layout.add(count+"人 "+width+" "+issue);
      }
      await p.close();
    }
    results.push("七人叫骰、八人扑克、长昵称、同点筛选和座位检查");
  } else if (process.env.LT_SMOKE) {
    for (const mode of ["classic","dice","devil"]) {
      const H=await phone(), G=await phone();
      await H.goto(base+"/?game=lt");
      await H.waitForURL(/room=/);
      const url=H.url();
      await seat(H,url,"阿猫"); await seat(G,url,"小熊");
      await H.getByTestId("lt-mode-"+mode).click();
      if(mode==="devil") for(let i=0;i<6;i++) await H.getByTestId("lt-add-bot").click();
      await shot(H,mode+"-entry");
      await H.getByTestId("lt-start").click();
      await H.getByTestId("lt-game").waitFor();
      await G.getByTestId("lt-game").waitFor();
      await shot(H,mode+"-table"); await check(H,mode);
      if(mode==="devil") continue;
      const [a,b]=(await snap(H)).view.me===(await snap(H)).view.turn?[H,G]:[G,H];
      if(mode==="dice") {
        if(process.env.LT_AUDIO) {
          await a.getByTestId("lt-menu").click();
          await a.getByText("音效：开",{exact:true}).click();
          await a.getByTestId("lt-menu").click();
          await a.waitForTimeout(120);
          const count=await a.evaluate(()=>(window as any).ltStarts.length);
          await a.locator(".lt-loose").first().click();
          await a.waitForTimeout(220);
          assert.equal(await a.evaluate(()=>(window as any).ltStarts.length),count,"静音时不应播放");
          await a.getByTestId("lt-menu").click();
          await a.getByText("音效：关",{exact:true}).click();
          await a.getByTestId("lt-menu").click();
        }
        await a.getByTestId("lt-bid").click();
        await b.getByTestId("lt-bid").waitFor();
        await shot(b,"raise"); await check(b,"加码");
        await b.reload();await b.getByTestId("lt-bid").waitFor();
        assert.equal((await snap(b)).view.bid.count,1);
      } else {
        await a.getByTestId("lt-talk-open").click();
        await a.getByLabel("互动对象").selectOption({index:1});
        await a.getByTestId("lt-talk").filter({hasText:"点头"}).click();
        await b.locator('.lt-guest [data-act="点头"][data-facing="me"] .lt-skull').waitFor();
        await a.getByTestId("lt-card").first().click();
        await a.getByTestId("lt-play").click();
      }
      const voice=a.waitForResponse(r=>r.url().endsWith("/lt/call.wav") && r.ok(),{timeout:5000});
      await b.getByTestId("lt-call").click();
      await voice; await a.getByTestId("lt-reveal").waitFor();
      await shot(a,mode+"-show"); await check(a,"开局揭穿");
      if(mode==="dice") assert.equal((await snap(a)).view.reveal.rolls.flat().length,10);
      if(process.env.LT_AUDIO) {
        await a.waitForFunction(()=>(window as any).ltStarts.some((d:number)=>d===650||d===1120),null,{timeout:7000});
        const played:number[]=await a.evaluate(()=>(window as any).ltStarts);
        console.log(mode,"已播放时长（毫秒）",played.join(","));
        assert.equal(played.filter(d=>d===753).length,1);
        for(const d of mode==="dice"?[910,320,520,830]:[1050,270,490,830]) assert.ok(played.includes(d),"缺少音效 "+d);
      }
    }
    results.push("扑克、点头、音频、叫骰重连及开骰、八人恶魔桌 ✓");
  } else {
  // ① 普通房两人局
  const H = await phone(), G = await phone();
  await H.goto(base + "/?game=lt");
  await H.waitForURL(/room=/);
  const url = H.url();
  await seat(H, url, "老张");
  await seat(G, url, "小李子");
  await H.getByTestId("lt-seconds-60").click();
  await shot(H, "lobby-host"); await shot(G, "lobby-guest");
  await check(H, "等人（房主）"); await check(G, "等人（玩家）");
  await H.getByTestId("lt-start").click();
  await H.getByTestId("lt-game").waitFor(); await G.getByTestId("lt-game").waitFor();
  // 互动：房主喊话，玩家看到气泡；玩家点房主的小人催他，两边都看到小头弹出
  await H.getByTestId("lt-talk-open").click();
  await shot(H, "talk-menu-host");
  await H.getByTestId("lt-talk").first().click();
  await G.getByTestId("lt-bubble").filter({ hasText: "骗狗呢？" }).waitFor({ timeout: 4000 });
  await H.getByTestId("lt-bubble").filter({ hasText: "骗狗呢？" }).waitFor({ timeout: 4000 });
  await G.waitForTimeout(250);
  await shot(G, "talk-bubble-guest"); await shot(H, "talk-bubble-host");
  await H.waitForTimeout(1300);
  await H.getByTestId("lt-talk-open").click();
  await H.getByTestId("lt-talk").filter({hasText:"点头"}).click();
  await G.locator('.lt-guest [data-act="点头"] .lt-skull').waitFor({timeout:4000});
  await G.getByTestId("lt-poke").first().click();
  await G.locator(".lt-poke-head").first().waitFor({ timeout: 4000 });
  await H.locator(".lt-poke-head").first().waitFor({ timeout: 4000 });
  await G.waitForTimeout(280);
  await shot(G, "poke-guest"); await shot(H, "poke-host");
  results.push("喊话气泡、催一下小头弹出 ✓（两边都看到）");
  await H.waitForTimeout(1200);
  const r1 = await playToEnd(H, G, "duo");
  results.push(`两人局打完：${r1.moves} 手、${r1.reveals} 次揭穿`);
  const fin = await snap(H);
  assert.equal(fin.view.phase, "FINISHED");
  await H.getByTestId("lt-again").click();
  await H.waitForFunction(() => JSON.parse((window as any).render_game_to_text?.() ?? "null")?.view?.phase === "PLAY");
  await G.getByTestId("lt-game").waitFor();
  const again = await snap(G);
  assert.equal(again.match, 2);
  results.push("再来一局 ✓");
  // 刷新回座位
  await G.reload();
  await G.getByTestId("lt-game").waitFor();
  results.push("刷新后回到座位 ✓");
  const r2 = await playToEnd(H, G, "duo2");
  results.push(`第二局打完：${r2.moves} 手`);

  // ② 派对房：选这款游戏、进游戏准备页、开局、打完、回派对房
  {
    const PH = await phone(), PG = await phone();
    const brief = async (p: Page) => { try { await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 12000 }); } catch {} };
    await PH.goto(base + "/?party=new");
    await PH.locator(".party-lobby").waitFor();
    const code = new URL(PH.url()).searchParams.get("party")!;
    await PG.goto(base);
    await PG.getByTestId("hall-code").fill(code);
    await PG.getByTestId("hall-join").click();
    await PG.locator(".party-lobby").waitFor({ timeout: 12000 });
    await PH.locator('.party-games button[data-game="lt"]').click();
    await PH.locator(".party-detail .party-start-button").click();
    await Promise.all([brief(PH), brief(PG)]);
    await PH.getByTestId("lt-lobby").waitFor({ timeout: 15000 });
    await PG.getByTestId("lt-lobby").waitFor({ timeout: 15000 });
    await shot(PH, "party-lobby-host"); await shot(PG, "party-lobby-guest");
    await check(PH, "派对 等人（房主）"); await check(PG, "派对 等人（玩家）");
    await PH.getByTestId("lt-start").click();
    await PH.getByTestId("lt-game").waitFor(); await PG.getByTestId("lt-game").waitFor();
    const rp = await playToEnd(PH, PG, "party");
    results.push(`派对房两人局打完：${rp.moves} 手`);
    await PH.locator(".party-back-mini").click();
    await PH.locator(".party-lobby").waitFor({ timeout: 15000 });
    await PG.locator(".party-lobby").waitFor({ timeout: 15000 });
    await shot(PH, "party-back-host");
    results.push("回到派对房 ✓");
  }

  // ③ 4 人桌（2 真人 + 2 人机）
  const H4 = await phone(), G4 = await phone();
  await H4.goto(base + "/?game=lt");
  await H4.waitForURL(/room=/);
  const url4 = H4.url();
  await seat(H4, url4, "掌柜的");
  await seat(G4, url4, "跑堂小二哥");
  await H4.getByTestId("lt-mode-devil").click();
  for (let k = 0; k < 6; k++) {
    await H4.getByTestId("lt-add-bot").click();
    await H4.waitForFunction((n) => JSON.parse((window as any).render_game_to_text?.() ?? "null")?.players?.length === n, k + 3);
  }
  await shot(H4, "four-lobby-host");
  await check(H4, "8 人等人（房主）");
  { const n = (await snap(H4))?.players?.length; if (n !== 8) errors.push(`满员桌只有 ${n} 人`); }
  await H4.getByTestId("lt-start").click();
  await H4.getByTestId("lt-game").waitFor(); await G4.getByTestId("lt-game").waitFor();
  const r4 = await playToEnd(H4, G4, "four");
  results.push(`8 人恶魔牌局（2 真人 + 6 人机）打完：真人 ${r4.moves} 手、${r4.reveals} 次揭穿、翻出恶魔牌 ${r4.devils} 次`);
  // ④ 3 人恶魔牌桌（全真人）：拿到恶魔牌的人单独扣下，下家揭穿，看大家一起喝的演出
  {
    const P = [await phone(), await phone(), await phone()];
    await P[0].goto(base + "/?game=lt");
    await P[0].waitForURL(/room=/);
    const u = P[0].url();
    for (const [k, nm] of ["阿大", "阿二", "阿三"].entries()) await seat(P[k], u, nm);
    await P[0].getByTestId("lt-mode-devil").click();
    await P[0].waitForFunction(() => JSON.parse((window as any).render_game_to_text?.() ?? "null")?.mode === "devil");
    await shot(P[0], "devil-lobby-host");
    await check(P[0], "恶魔牌 等人（房主）");
    await P[0].getByTestId("lt-start").click();
    for (const p of P) await p.getByTestId("lt-game").waitFor();
    let devilPlayed = false, seen = false;
    for (let step = 0; step < 600 && !seen; step++) {
      const views = await Promise.all(P.map(snap));
      const v0 = views[0].view;
      if (v0.phase === "FINISHED") { await P[0].getByTestId("lt-again").click(); devilPlayed = false; await P[0].waitForTimeout(500); continue; }
      if (v0.phase === "REVEAL") {
        if (v0.reveal?.devil) {
          await P[0].waitForTimeout(5300);
          for (const [k, p] of P.entries()) { await shot(p, `devil-reveal-${k}`); await check(p, `恶魔牌亮牌（${k} 号）`); }
          seen = true;
          break;
        }
        await P[0].waitForFunction(() => JSON.parse((window as any).render_game_to_text?.() ?? "null")?.view?.phase !== "REVEAL", null, { timeout: 12000 });
        devilPlayed = false;
        continue;
      }
      const k = views.findIndex((x) => x.view.turn === x.view.me);
      if (k < 0) { await P[0].waitForTimeout(150); continue; }
      const p = P[k], v = views[k].view;
      const before = views[k].version;
      const devil = v.hand.find((c: any) => c.devil);
      if (devil) { await shot(p, "devil-hand"); await check(p, "恶魔牌在手"); }
      if (v.mustCall || (devilPlayed && v.canCall)) await p.getByTestId("lt-call").click();
      else {
        const idx = devil ? v.hand.indexOf(devil) : 0;
        await p.getByTestId("lt-card").nth(idx).click();
        await p.getByTestId("lt-play").click();
        devilPlayed = !!devil;
      }
      await p.waitForFunction((x) => JSON.parse((window as any).render_game_to_text?.() ?? "null")?.version !== x, before, { timeout: 10000 });
    }
    results.push(seen ? "3 人恶魔牌：翻出恶魔牌，其他人一起喝 ✓" : "3 人恶魔牌：没等到恶魔牌被翻开");
    if (!seen) errors.push("没测到恶魔牌被揭穿");
  }
  }
} catch (e) {
  errors.push("脚本失败：" + (e instanceof Error ? e.message : String(e)));
} finally {
  await browser.close();
  server.kill();
}
console.log(results.join("\n"));
if (layout.size) console.log("排版问题：\n" + [...layout].join("\n"));
if (errors.length) console.log("报错：\n" + errors.join("\n"));
console.log(layout.size || errors.length ? "未通过" : "全部通过");
process.exit(layout.size || errors.length ? 1 : 0);
