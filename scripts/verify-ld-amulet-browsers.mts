// 真浏览器验收：双队护身符设置、三种房型、4 种尺寸、地图隐私和重连。
// 先 npm run build；PW_CHROME=路径 node --import tsx scripts/verify-ld-amulet-browsers.mts
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, openSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { chromium, type Page } from "playwright";

const port = Number(process.env.LD_PORT ?? 4400 + Math.floor(Math.random() * 500)), base = "http://127.0.0.1:" + port;
const data = mkdtempSync(join(tmpdir(), "ld-amulets-")), out = process.env.LD_OUT ?? "output/landmarks-amulets";
mkdirSync(out, { recursive: true });
const env = { ...process.env, PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1", DBD_DATA_DIR: join(data, "dbd"), LD_DATA_DIR: join(data, "ld"), PARTY_DATA_DIR: join(data, "party") };
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] });
const errors: string[] = [], names = ["房主甲", "玩家乙", "玩家丙", "玩家丁"], sizes = [[360,640],[390,844],[844,390],[1366,768]] as const;
let checks = 0;
const wait = async (predicate: () => Promise<boolean>, desc: string) => { for (let i = 0; i < 180; i++) { if (await predicate()) return; await new Promise(r => setTimeout(r, 100)); } throw Error("等待失败：" + desc); };
type Mode = "ordinary" | "text" | "voice";
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
  await wait(async () => { try { return (await fetch(base + "/api/health")).ok; } catch { return false; } }, "服务器");
  browser = await chromium.launch({ executablePath: process.env.PW_CHROME, args: ["--no-sandbox"] });
  const fresh = async (name: string) => {
    const p = await (await browser!.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })).newPage();
    await p.addInitScript(n => { localStorage.setItem("zl:nickname", n); (globalThis as any).__ldPace = .18; }, name);
    p.setDefaultTimeout(20000); p.setDefaultNavigationTimeout(45000);
    p.on("pageerror", e => errors.push(name + ": " + e.message));
    p.on("console", m => { if (m.type() === "error" && !/status of 404/.test(m.text())) errors.push(name + ": " + m.text()); });
    p.on("response", r => { if (r.status() >= 400 && !r.url().endsWith("pwa-lantern-192.png") && r.url().startsWith(base)) errors.push(name + " HTTP " + r.status() + " " + r.url()); });
    return p;
  };
  async function open(mode: Mode) {
    const pages = await Promise.all(names.map(fresh)), [host, ...guests] = pages;
    if (mode === "ordinary") {
      await host.goto(base + "/?game=ld"); await host.locator(".ld-entry").waitFor();
      await host.locator(".ld-entry input").first().fill(names[0]); await host.getByRole("button",{name:"开一桌"}).click();
      await host.locator(".ld-seat b:has-text('房主甲')").waitFor();
      const code = await host.getByTestId("ld-code").textContent();
      for (let i = 0; i < guests.length; i++) {
        const p = guests[i]; await p.goto(base + "/?game=ld&room=" + code);
        await p.locator(".ld-card form input").fill(names[i+1]); await p.locator(".ld-card form .ld-btn").click();
        await host.locator(".ld-seat b").filter({ hasText: names[i+1] }).waitFor();
      }
    } else {
      await host.goto(base + "/?party=new&choose=1");
      if (mode === "voice") await host.locator(".entry-opt-voice").click();
      await host.getByRole("button",{name:mode==="text"?"创建文字房":"闭麦加入（只听）",exact:true}).click();
      await host.locator(".party-lobby").waitFor();
      const code = new URL(host.url()).searchParams.get("party");
      for (const p of guests) {
        await p.goto(base+"/?party="+code+"&invite=1&mode="+mode);
        const button = p.getByRole("button",{name:mode==="text"?"加入文字房":"闭麦加入（只听）",exact:true});
        await button.or(p.locator(".party-lobby")).waitFor();
        if (await button.isVisible()) await button.click();
        await p.locator(".party-lobby").waitFor();
      }
      if(mode==="voice") for(const p of pages){const listen = p.getByRole("button",{name:"闭麦加入（只听）",exact:true}); if(await listen.isVisible()) await listen.click();}
      await host.locator('.party-games button[data-game="ld"]').click(); await host.locator(".party-detail .party-start-button").click();
      for(const p of pages) await p.getByRole("button",{name:"我看懂了"}).click({timeout:2000}).catch(()=>{});
      for(const p of pages) await p.locator(".ld-lobby").waitFor({timeout:30000});
    }
    for (const p of pages) await wait(async()=>await p.locator(".ld-seat").count()===4, "四人候场");
    return pages;
  }
  async function pressed(pages: Page[], id: string) {
    await wait(async () => (await Promise.all(pages.map(p=>p.getByTestId(id).getAttribute("aria-pressed")))).every(x=>x==="true"), "全员同步 "+id);
  }
  async function lobbyLayout(p: Page, tag: string) {
    await p.locator(".ld-amulet-options").scrollIntoViewIfNeeded(); await p.waitForTimeout(150);
    const result = await p.evaluate(() => {
      const root = document.querySelector(".ld-app")!.getBoundingClientRect(), scroll = document.querySelector(".ld-scroll")!.getBoundingClientRect(), footer = document.querySelector(".ld-lobby > footer")!.getBoundingClientRect();
      const buttons = [...document.querySelectorAll<HTMLElement>(".ld-amulet-options button")].map(b => {
        const r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
        return { within: r.left>=root.left-1 && r.right<=root.right+1 && r.top>=scroll.top-1 && r.bottom<=Math.min(footer.top,scroll.bottom)+1, visible: !!hit && b.contains(hit), height:r.height, overflow:b.scrollWidth>b.clientWidth+2||b.scrollHeight>b.clientHeight+2 };
      });
      return { buttons, footer:footer.bottom<=root.bottom+1, horizontal:document.documentElement.scrollWidth<=innerWidth+1 };
    });
    console.log(tag,JSON.stringify(result)); assert(result.footer && result.horizontal && result.buttons.every(b=>b.within&&b.visible&&b.height>=44&&!b.overflow),tag);
    checks++;
  }
  async function gameLayout(p: Page, tag: string) {
    await p.waitForTimeout(220);
    const r = await p.evaluate(() => {
      const root = document.querySelector(".ld-app")!.getBoundingClientRect(), dock = document.querySelector(".ld-dock")!.getBoundingClientRect(), sea = document.querySelector(".ld-sea")!.getBoundingClientRect(), hud = document.querySelector(".ld-hud")!.getBoundingClientRect();
      const small = document.querySelector(".ld-bar h1 small")!, title = small.parentElement!.getBoundingClientRect(), label = small.getBoundingClientRect();
      return { label:label.right<=title.right+1, dock:dock.bottom<=root.bottom+1, overlap:dock.left<hud.right&&dock.right>hud.left&&dock.top<hud.bottom, island:[...document.querySelectorAll(".ld-hit")].every(el=>{const x=el.getBoundingClientRect();return x.left>=root.left-1&&x.right<=root.right+1&&x.top>=sea.top-3&&x.bottom<=sea.bottom+3}), horizontal:document.documentElement.scrollWidth<=innerWidth+1 };
    });
    console.log(tag,JSON.stringify(r)); assert(r.label&&r.dock&&!r.overlap&&r.island&&r.horizontal,tag); checks++;
  }
  for(const mode of (process.env.LD_ROOMS??"ordinary,text,voice").split(",") as Mode[]) {
    const p = await open(mode), [a,b] = p;
    assert.equal(await a.locator(".ld-amulet-options").count(),0,"合作不显示变体");
    await a.getByTestId("ld-mode-versus").click(); await pressed(p,"ld-amulet-official");
    for(const q of p.slice(1)) assert(await q.getByTestId("ld-amulet-double").isDisabled());
    for(const [width,height] of sizes) {
      await a.setViewportSize({width,height}); await b.setViewportSize({width,height});
      await a.getByTestId("ld-amulet-double").click(); await pressed(p,"ld-amulet-double");
      await lobbyLayout(a,mode+"/host/lobby/"+width+"x"+height); await lobbyLayout(b,mode+"/guest/lobby/"+width+"x"+height);
      await a.screenshot({path:join(out,mode+"-host-lobby-"+width+"x"+height+".png")});
      await b.screenshot({path:join(out,mode+"-guest-lobby-"+width+"x"+height+".png")});
      await a.getByTestId("ld-amulet-official").click(); await pressed(p,"ld-amulet-official");
    }
    await a.getByTestId("ld-amulet-double").click(); await pressed(p,"ld-amulet-double");
    await a.getByTestId("ld-mode-standard").click(); await wait(async()=>!(await a.locator(".ld-amulet-options").count()),"合作模式隐藏");
    await a.getByTestId("ld-mode-versus").click(); await pressed(p,"ld-amulet-official");
    await a.getByTestId("ld-amulet-double").click(); await pressed(p,"ld-amulet-double");
    await a.getByTestId("ld-start").click(); for(const q of p) await q.locator(".ld-play").waitFor();
    await wait(async()=> (await Promise.all(p.map(q=>q.locator(".ld-role-card").count()))).every(n=>n===0),"开局演出");
    const mapCount = await Promise.all(p.map(q=>q.locator('.ld-cell .ld-item[data-item="amulet"]').count()));
    assert.deepEqual([...mapCount].sort(),[0,0,2,2], "向导才看得到两枚护身符");
    for(const q of p) {
      const counts = await q.locator(".ld-side").evaluateAll(els=>els.map(el=>el.getAttribute("aria-label")));
      assert(counts.every(x=>x?.includes("护身符 0")), "两队开局均无护身符"); assert.equal(await q.locator(".ld-bar h1 small").textContent(),"双符变体");
    }
    for(const [width,height] of sizes) {
      await a.setViewportSize({width,height}); await b.setViewportSize({width,height});
      await gameLayout(a,mode+"/host/game/"+width+"x"+height); await gameLayout(b,mode+"/guest/game/"+width+"x"+height);
      await a.screenshot({path:join(out,mode+"-host-game-"+width+"x"+height+".png")});
    }
    const nav = (await Promise.all(p.map(async q=>await q.getByTestId("ld-word").count()?q:null))).find(Boolean)!;
    assert(nav,"应有向导给词");
    await nav.getByTestId("ld-word").fill("龘靐"); await nav.getByTestId("ld-send").click();
    const lead = (await Promise.all(p.map(async q=>await q.getByTestId("ld-place").count()?q:null))).find(Boolean) ?? await (async()=>{await wait(async()=> (await Promise.all(p.map(q=>q.getByTestId("ld-place").count()))).some(Boolean),"拍板"); return (await Promise.all(p.map(async q=>await q.getByTestId("ld-place").count()?q:null))).find(Boolean)!;})();
    await lead.locator(".ld-hit[data-open]").first().click(); await lead.getByTestId("ld-place").click();
    await wait(async()=>await a.locator(".ld-top").filter({hasText:"龘靐"}).count()===1,"实际揭晓一格");
    await wait(async()=> (await Promise.all(p.map(q=>q.locator(".ld-dock[data-phase=show]").count()))).every(n=>n===0),"揭晓演出完成");
    const before = await b.locator(".ld-side").evaluateAll(els=>els.map(el=>el.getAttribute("aria-label")));
    await b.reload(); await b.locator(".ld-play").waitFor(); assert.equal(await b.locator(".ld-bar h1 small").textContent(),"双符变体"); assert.equal(await b.locator(".ld-return").count(),0);
    await wait(async()=>await b.locator(".ld-top").filter({hasText:"龘靐"}).count()===1,"刷新保留走过的格");
    await wait(async()=> (await b.locator(".ld-side").evaluateAll(els=>els.map(el=>el.getAttribute("aria-label")))).join()===before.join(),"重连保留队伍状态");
    await b.getByRole("button",{name:"规则",exact:true}).click(); assert(await b.getByText("本桌使用自定义变体。",{exact:true}).isVisible());
    await b.locator(".ld-sheet header .ld-btn").click();
    console.log("PASS",mode,"四人实际开局，两位向导/两位探险者保密，切换、揭晓、刷新及规则说明");
    await Promise.all(p.map(q=>q.context().close()));
  }
  assert.equal(errors.length,0,errors.join("\n")); console.log("PASS layout",checks,"JS errors",errors.length);
} catch(e) {
  console.error(e, errors, readFileSync(join(data,"server.log"),"utf8").slice(-2500)); process.exitCode=1;
} finally {
  await browser?.close(); server.kill("SIGTERM");
}
