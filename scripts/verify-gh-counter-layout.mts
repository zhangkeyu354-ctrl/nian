// 奥地利大饭店骰子/导航遮挡专项：先 npm run build，再 npx tsx scripts/verify-gh-counter-layout.mts。
//   普通房：建房、加入、开局、打满 7 轮（含第 3、5、7 轮结算）、中途刷新、总结算、再来一局。
//   派对房：建派对房、选游戏、开局、打完、回派对房结算。
// 每一步检查：没有横向溢出，牌桌一屏放下，操作台按钮在屏幕里，控制台零报错。
//   官方单人：一个人开局，对手照指令卡走，打满 7 轮。GH_LEVEL=1/2/3 选难度。
// GH_BOTS=2 派对房再加两个电脑，凑满四人（小屏最挤的情况）。
// GH_ONLY=normal / party / solo 只跑一段；GH_MODULES=1 打开华尔兹五个模块；GH_OUT、GH_SEED、GH_SIZE=360x640 可改。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";

const PORT = Number(process.env.GH_PORT ?? 3400 + Math.floor(Math.random() * 500)), base = `http://127.0.0.1:${PORT}`, only = process.env.GH_ONLY, modules = process.env.GH_MODULES === "1";
const bots = Number(process.env.GH_BOTS ?? 0);
const [width, height] = (process.env.GH_SIZE ?? "390x844").split("x").map(Number), out = process.env.GH_OUT ?? "docs/grand-hotel/screens";
mkdirSync(out, { recursive: true });
let seed = Number(process.env.GH_SEED ?? 7);
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const data = mkdtempSync(join(tmpdir(), "gh-verify-")), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1" };
for (const k of ["GH", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] });
for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME, args:["--no-sandbox"] });
const errors: string[] = [], layout = new Set<string>(), results: string[] = [], taken = new Set<string>();
const phone = async (who: string) => {
  const p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: width < 700, hasTouch: true })).newPage();
  await p.addInitScript("globalThis.__name = f => f"); // tsx 给页面里的函数加的壳
  p.setDefaultTimeout(25000);
  p.on("pageerror", e => errors.push(`${who} 页面报错：${e.message}`));
  p.on("console", m => { if (m.type() === "error" && !/status of 404/.test(m.text())) errors.push(`${who} 控制台：${m.text()}`); });
  p.on("response", r => { if (r.status() >= 400 && !r.url().endsWith("pwa-lantern-192.png")) errors.push(`${who} HTTP ${r.status()}：${r.url()}`); });
  return p;
};
const shot = async (p: Page, name: string) => { if (taken.has(name)) return; taken.add(name); await p.waitForTimeout(350); await p.screenshot({ path: `${out}/${name}.png` }); };
async function check(p: Page, where: string) {
  // 等滑入、弹起的动画停下来再量
  await p.evaluate(() => Promise.race([Promise.allSettled(document.getAnimations().filter(a => a.effect?.getTiming().iterations !== Infinity).map(a => a.finished)), new Promise(r => setTimeout(r, 900))]).then(() => 0));
  const bad = await p.evaluate(() => {
    const out: string[] = [], root = document.querySelector<HTMLElement>(".gh-app"); if (!root) return out;
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push("横向溢出");
    const app = root.getBoundingClientRect(); if (app.bottom > innerHeight + 1) out.push(`底边超出屏幕 ${Math.round(app.bottom - innerHeight)}px`);
    const play = document.querySelector<HTMLElement>(".gh-play"); if (play && play.scrollHeight > play.clientHeight + 2) out.push(`牌桌放不下，多 ${play.scrollHeight - play.clientHeight}px`);
    const panel = document.querySelector<HTMLElement>(".gh-panel"); if (panel && panel.scrollHeight > panel.clientHeight + 2) out.push(`操作台要滚动 ${panel.scrollHeight - panel.clientHeight}px（${panel.querySelector("h2")?.textContent}）`);
    // 派对房顶栏还要占掉约 50px，最小的屏幕上看客人介绍时四层楼看得清就行
    const home = document.querySelector(".gh-home")?.getBoundingClientRect(); if (home && home.height < (app.height < 600 ? 68 : innerHeight < 700 ? 88 : 112)) out.push(`酒店只剩 ${Math.round(home.height)}px`);
    const stock = document.querySelector<HTMLElement>(".gh-watch-side p"); if (stock && stock.offsetWidth && stock.scrollWidth > stock.clientWidth + 1) out.push(`对手食材超出 ${stock.scrollWidth - stock.clientWidth}px`);
    for (const t of document.querySelectorAll<HTMLElement>(".gh-table:not(.empty)")) { const c = t.querySelector<HTMLElement>(".gh-chips"); if (c && (c.scrollHeight > c.clientHeight + 2 || c.getBoundingClientRect().bottom > t.getBoundingClientRect().bottom + 1)) out.push(`客人奖励被切：${c.textContent}`); }
    for (const b of document.querySelectorAll<HTMLElement>(".gh-app button")) {
      const r = b.getBoundingClientRect(); if (!r.width) continue; const side = b.closest(".gh-dos,.gh-todos,.gh-opts,.gh-tabs");
      if (!side && (r.left < -1 || r.right > innerWidth + 1)) out.push(`按钮出屏：${b.textContent}`);
      // 「第几轮」的可点范围比牌子大一圈，scrollWidth 会把它算进去，所以改量里面的字
      const words = document.createRange(); words.selectNodeContents(b);
      const over = b.matches(".gh-round") ? words.getBoundingClientRect().right > r.right : b.scrollWidth > b.clientWidth + 2;
      if (over && !b.closest(".gh-seats,.gh-queue,.gh-rehearsal") && !b.matches(".gh-room")) out.push(`按钮字放不下：${b.textContent}`);
    }
    for (const el of document.querySelectorAll<HTMLElement>(".gh-app *")) if (el.childNodes.length && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(el).fontSize) < 12) { out.push(`字小于 12px：${el.className || el.tagName} ${el.textContent!.slice(0, 12)}`); break; }
    return out;
  });
  for (const b of bad) layout.add(`${where}：${b}`);
}

/** 这一刻界面上能点的，按优先顺序挑一个，真点下去。返回点了什么。 */
async function step(p: Page): Promise<string> {
  const did = await p.evaluate(dice => {
    let k = 0; const rnd = () => dice[k++ % dice.length], q = (s: string) => [...document.querySelectorAll<HTMLButtonElement>(s)].filter(b => !b.disabled);
    document.querySelector("[data-auto]")?.removeAttribute("data-auto");
    const one = (s: string, name = s) => { const l = q(s); if (!l.length) return ""; l[Math.floor(rnd() * l.length)].dataset.auto = ""; return name; };
    const word = (s: string, w: string) => { const b = q(s).find(x => x.textContent!.includes(w)); if (!b) return ""; b.dataset.auto = ""; return w; };
    if (q('[data-testid="gh-ready"]').length) return one('[data-testid="gh-ready"]', "继续");
    if (document.querySelector(".gh-mask")) return "弹层" + (one(".gh-sheet .gh-staff:not([data-off])", "选员工") || one(".gh-sheet .gh-row[data-can]", "选舞厅") || one(".gh-sheet .gh-tray button", "选餐饮") || word(".gh-sheet .gh-btn", "这次不要") || word(".gh-sheet .gh-btn", "关闭"));
    if (document.querySelector(".gh-open")) return one('[data-testid="gh-keep"]', "留下 6 张") || (document.querySelector('[data-testid="gh-keep"]') ? one(".gh-open .gh-staff:not([data-picked])", "留员工") : "") || one(".gh-open .gh-staff:not([data-used]):not([data-off])", "选员工") || one(".gh-option .gh-btn", "选排练室") || (rnd() < .5 ? word(".gh-bid .gh-btn", "退出") : "") || one(".gh-bid .gh-btn.main", "出价") || one(".gh-entrance:not([data-picked])", "选酒店") || word(".gh-bid .gh-btn", "退出") || one(".gh-open > .gh-row-btns .gh-btn", "继续");
    if (!document.querySelector(".gh-play[data-mine]")) return "";
    if (q(".gh-room[data-mark]").length) return one(".gh-room[data-mark]", "点房间");
    for (const id of ["gh-take", "gh-host", "gh-place", "gh-ok"]) { const r = one(`[data-testid="${id}"]`, id); if (r) return r; }
    const gold = (rnd() < .6 ? one(".gh-panel .gh-do[data-gold]", "拿目标或送客") : "") || one(".gh-panel .gh-tray button", "选餐饮") || (rnd() < .5 ? one(".gh-panel .gh-do", "随时行动") : ""); if (gold) return gold;
    if (q(".gh-guest[data-picked]").length > 1) return one(".gh-guest[data-picked]", "点客人");
    if (q(".gh-vip[data-hot]").length) return one(".gh-vip[data-hot]", "端给贵客");
    if (q("[data-hot][data-col]").length) return one("[data-hot][data-col]", "选行动");
    if (document.querySelector(".gh-table[data-hot]")) { document.querySelector<HTMLElement>(".gh-table[data-hot]")!.dataset.auto = ""; return "上齐"; }
    const main = one(".gh-panel .gh-btn.main", "主按钮") || one('[data-testid="gh-skip"]', "跳过"); if (main) return main;
    if (["再看看", "换一个", "收起", "不端了"].some(w => word(".gh-panel .gh-btn.quiet", w))) return "收起";
    if (rnd() < .4) return one(".gh-guest:not(.none)", "看客人");
    return (rnd() < .1 ? word(".gh-panel .gh-btn", "先过") : "") || one("[data-col]:not([data-none])", "看骰子");
  }, Array.from({ length: 12 }, rnd));
  if (!did) return "";
  if (did.startsWith("弹层")) await check(p, "弹层 " + await p.locator(".gh-sheet h2").textContent());
  await p.locator("[data-auto]").click({ timeout: 1500 }); return did;
}
async function drive(pages: [Page, string][], until: () => Promise<boolean>, tag: string, each?: () => Promise<void>) {
  let idle = Date.now(), n = 0, last = ""; const seen = new Set<string>();
  while (!await until()) {
    let acted = false;
    for (const [p, who] of pages) {
      const head = await title(p), key = head.replace(/\d+/g, "#");
      if (head && !seen.has(who + key)) { seen.add(who + key); await check(p, `${tag}${who} ${head}`); if (process.env.GH_ALL) await shot(p, `${tag}${who}-${String(++n).padStart(2, "0")}-${key.replace(/[^\p{L}#]/gu, "").slice(0, 16)}`); }
      try { const did = await step(p); if (did) { if (who + head + did !== last) { last = who + head + did; acted = true; } if (process.env.GH_DEBUG) console.log(Math.round(performance.now()), who, head, "→", did); } } catch (e) { if (process.env.GH_DEBUG) console.log(who, String(e).slice(0, 160)); /* 画面正在变，下一圈再试 */ }
    }
    if (acted) idle = Date.now(); else await pages[0][0].waitForTimeout(100);
    if (Date.now() - idle > (bots ? 90_000 : 30_000)) { for (const [p, who] of pages) await p.screenshot({ path: `${out}/卡住-${who}.png` }); throw new Error(tag + "太久没有进展"); }
    await each?.();
  }
}
const title = (p: Page) => p.evaluate(() => document.querySelector(".gh-panel h2, .gh-open h2, .gh-review h2")?.textContent ?? "");
const round = async (p: Page, r: number) => p.evaluate(n => document.querySelector(".gh-review")?.textContent?.includes(`第 ${n} 轮结束`) ?? false, r);


async function make(mode: "ordinary"|"text"|"voice") {
  const a=await phone("房主"), b=await phone("客人");
  if(mode==="ordinary"){
    await a.goto(base+"/?game=gh");await a.locator(".gh-entry").waitFor();
    await a.locator(".gh-entry input").first().fill("房主小张");await a.getByRole("button",{name:"开一桌"}).click();
    await a.locator(".gh-people b:has-text('房主小张')").waitFor();
    await b.goto(base+"/?game=gh&room="+await a.getByTestId("gh-code").textContent());
    await b.locator(".gh-sit input").fill("玩家小李");await b.locator(".gh-sit .gh-btn").click();
    await a.locator(".gh-people b:has-text('玩家小李')").waitFor();
  } else {
    await a.goto(base+"/?party=new&choose=1",{waitUntil:"domcontentloaded"});
    if(mode==="voice")await a.locator(".entry-opt-voice").click();
    await a.getByRole("button",{name:mode==="text"?"创建文字房":"闭麦加入（只听）",exact:true}).click();
    await a.locator(".party-lobby").waitFor();
    const code=new URL(a.url()).searchParams.get("party");
    await b.goto(base+"/?party="+code+"&invite=1&mode="+mode);
    const join=b.getByRole("button",{name:mode==="text"?"加入文字房":"闭麦加入（只听）",exact:true});
    await join.or(b.locator(".party-lobby")).waitFor();if(await join.isVisible())await join.click();
    await b.locator(".party-lobby").waitFor();
    if(mode==="voice")for(const p of [a,b]){const listen=p.getByRole("button",{name:"闭麦加入（只听）",exact:true});if(await listen.isVisible())await listen.click()}
    await a.locator('.party-games button[data-game="gh"]').click();
    await a.locator(".party-detail .party-start-button").click();
    for(const p of [a,b])await p.getByRole("button",{name:"我看懂了"}).click({timeout:6000}).catch(()=>{});
    for(const p of [a,b])await p.locator(".gh-lobby").waitFor({timeout:20000});
  }
  if(modules)await a.getByRole("button",{name:"华尔兹全开"}).click();
  await a.getByTestId("gh-start").click();
  await drive([[a,"房主"],[b,"玩家"]],async()=>await a.locator('.gh-play[data-phase="turn"] .gh-counter').count()>0,"到行动");
  await a.waitForTimeout(1500);
  return [a,b] as const;
}
let failures=0;
try {
 for(const mode of (process.env.GH_MODES??"ordinary,text,voice").split(",") as ("ordinary"|"text"|"voice")[]){
   const [a,b]=await make(mode);
   for(const [p,role] of [[a,"host"],[b,"guest"]] as const)for(const [width,height] of [[1366,768],[1366,700],[1366,680],[1366,640],[1024,600],[844,580],[844,390],[390,844],[390,753],[360,640]]){
    await p.setViewportSize({width,height});await p.waitForTimeout(250);
    const measure=()=>p.evaluate(()=>{
      const c=document.querySelector(".gh-counter")!.getBoundingClientRect(),t=document.querySelector(".gh-tabs")!.getBoundingClientRect();
      const overlap=Math.max(0,c.bottom-t.top), covered=[...document.querySelectorAll(".gh-counter button")].map(b=>{const q=b.getBoundingClientRect();return Math.max(0,q.bottom-t.top)});
      const hit=[...document.querySelectorAll(".gh-counter button")].every(b=>{const r=b.getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height-7);return hit===b||b.contains(hit)});
      const app=document.querySelector(".gh-app")!.getBoundingClientRect();const panel=document.querySelector(".gh-panel")!.getBoundingClientRect();
      const tabsHit=[...document.querySelectorAll(".gh-tabs button")].filter(x=>{const r=x.getBoundingClientRect();return r.x+r.width/2>=t.left && r.x+r.width/2<=t.right && r.x+r.width/2<innerWidth}).every(x=>{const r=x.getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return hit===x||x.contains(hit)});
      const blockers=[...document.querySelectorAll(".gh-counter button")].flatMap(b=>{const r=b.getBoundingClientRect();const e=document.elementFromPoint(r.x+r.width/2,r.y+r.height-7);return e!==b&&!b.contains(e)?[{col:b.getAttribute("data-col"),target:e?.outerHTML.slice(0,180)}]:[]});return {overlap,covered,hit,tabsHit,appHeight:app.height,panelOverflow:Math.max(0,panel.bottom-app.bottom),blockers}
    });
    let result=await measure();
    if(!result.hit && result.overlap===0){console.log("transition probe",mode,role,width,height,JSON.stringify(result));await p.waitForTimeout(1000);result=await measure();}
    console.log(mode,role,width,height,JSON.stringify(result));
    if(result.overlap>1 || result.covered.some(n=>n>1) || !result.hit || !result.tabsHit || result.panelOverflow>2)failures++;
    if(width===1366&&height===640||width===390&&height===844||width===844&&height===390||width===1024&&height===600)await p.screenshot({path:join(out,mode+"-"+role+"-"+width+"x"+height+".png")});
   }
   await Promise.all([a.context().close(),b.context().close()]);
 }
 console.log("FAILURES",failures,"JS errors",errors);
 if(failures||errors.length)process.exitCode=1;
}finally{await browser.close();server.kill("SIGTERM");}
