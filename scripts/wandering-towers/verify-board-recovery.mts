// 在本机用真实 Table + 真实游戏引擎验证绘制故障，绝不建线上房间。
// npx tsx scripts/wandering-towers/verify-board-recovery.mts （PW_CHROME 可指定浏览器）。
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import { createServer } from "vite";

const cache = await mkdtemp(join(tmpdir(), "wft-render-"));
const rig = await createServer({ configFile: "scripts/wandering-towers/rig/vite.config.ts",
  cacheDir: cache, logLevel: "error", server: { host: "127.0.0.1", port: 0, hmr: false } });
try {
  await rig.listen();
  const addr = rig.httpServer!.address(); assert(addr && typeof addr !== "string");
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROME || undefined,
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const errors: string[] = [];
  const ext = { water: "mixed", hag: true, magic: true, raven: true };
  const flat = (p: Page) => p.getByRole("region", { name: "平面棋盘" });
  const shot = async (p: Page, name: string) => { if (!process.env.WFT_OUT) return; await mkdir(process.env.WFT_OUT, { recursive: true }); await p.screenshot({path: join(process.env.WFT_OUT, name + ".png")}); };
  const ready = async (p: Page) => {
    await flat(p).waitFor({ timeout: 25000 });
    assert(await p.locator(".wft-table[data-ready=true][data-render=flat]").count());
    const metrics = await flat(p).evaluate(e => {
      const r = e.getBoundingClientRect(), t = document.querySelector(".wft-top")!.getBoundingClientRect(), l = document.querySelector(".wft-low")!.getBoundingClientRect();
      return { width: r.width, height: r.height, separated: r.top >= t.bottom && r.bottom <= l.top + 1,
        visible: r.top >= 0 && r.bottom <= innerHeight + 1, noHorizontalScroll: document.documentElement.scrollWidth <= innerWidth + 1 };
    });
    assert(metrics.height > 68 && metrics.width > 150 && metrics.separated && metrics.visible && metrics.noHorizontalScroll, JSON.stringify(metrics));
    // Only public (uncovered) wizards; in particular do not disclose sleeping pieces to the observer.
    const publicWizards = await p.evaluate(() => {
      const v = (window as any).view(); return v.board.wiz.filter((p: any) => p && p !== "in" && p.l === v.board.towers[p.s].length).length;
    });
    assert.equal(await flat(p).locator("[data-kind=w]").count(), publicWizards);
  };
  const playOne = async (p: Page) => {
    const seq = await p.evaluate(() => (window as any).view().seq);
    const cards = p.getByTestId("wft-card");
    for (let i = 0; i < await cards.count(); i++) {
      await cards.nth(i).click();
      const spots = flat(p).locator("[data-target]"); if (!await spots.count()) continue;
      await spots.first().click();
      const go = p.getByTestId("wft-go"); if (!await go.count()) continue;
      await go.click(); await p.waitForFunction(n => (window as any).view().seq > n, seq, {timeout: 3000}); return;
    }
    assert.fail("无法完成选牌→棋盘选目标→确认行动");
  };
  try {
    for (const [index, test] of ["model503", "texture", "noGL", "manualSlow", "timeout", "contextLost", "observer", "preference", "shader"].filter(x=>!process.env.WFT_CASES || process.env.WFT_CASES.split(",").includes(x)).entries()) {
      const land = test === "texture", desktop = test === "timeout", watch = test === "observer";
      const p = await browser.newPage({viewport: land ? {width:844,height:390} : desktop ? {width:1280,height:720} : {width: index % 2 ? 360 : 393,height: index % 2 ? 640 : 852},hasTouch:!desktop,isMobile:!desktop,deviceScaleFactor:1});
      try {
        let modelRequests = 0; p.on("request", r => { if (r.url().endsWith("/wft/models.bin")) modelRequests++; });
        p.on("pageerror", e => errors.push(test+": "+e.message));
        await p.addInitScript(() => { localStorage.setItem("wft-lite","1"); });
        if (test === "noGL" || watch) await p.addInitScript(() => {
          const original = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function(type: string, ...args: any[]) {
            if (type.startsWith("webgl") || type === "experimental-webgl") return null;
            return (original as any).call(this,type,...args);
          } as typeof original;
        });
        if (test === "shader") await p.addInitScript(() => {
          const source = WebGL2RenderingContext.prototype.shaderSource;
          WebGL2RenderingContext.prototype.shaderSource = function(shader, text) { source.call(this, shader, text + "\n#error fixture_compile_failure"); };
        });
        if (test === "model503") await p.route("**/assets/wft/models.bin", r => r.fulfill({ status:503, body:"unavailable" }));
        if (test === "texture") await p.route("**/assets/wft/keep.webp", r => r.abort());
        if (test === "manualSlow" || test === "timeout") await p.route("**/assets/wft/models.bin", () => {}); // suspended until page closes
        const count = land ? 4 : test === "noGL" ? 6 : 5, opts = land ? {...ext,mode:"team"} : test === "contextLost" ? ext : {};
        await p.goto(`http://127.0.0.1:${addr.port}/table.html?n=${count}&seat=${watch ? -1 : 0}&flat=${test === "preference" ? 1 : 0}&still=1&seed=5&opts=${encodeURIComponent(JSON.stringify(opts))}`,{ waitUntil:"domcontentloaded" });
        if (test === "contextLost") {
          await p.locator(".wft-table[data-ready=true][data-render='3d']").waitFor({timeout:30000});
          await shot(p, "wft-healthy-3d");
          const lost = await p.evaluate(() => { const c = document.querySelector("canvas")!.getContext("webgl2"); const ext = c?.getExtension("WEBGL_lose_context"); ext?.loseContext(); return !!ext; }); assert(lost);
        }
        if (test === "manualSlow") await p.getByRole("button",{name:"使用平面棋盘"}).click();
        await ready(p);
        assert.equal(await p.locator(".wft-table").getAttribute("data-flat-reason"),
          ({model503:"assets",texture:"assets",noGL:"webgl-init",observer:"webgl-init",manualSlow:"manual",timeout:"timeout",contextLost:"context-lost",preference:"preference",shader:"shader"} as Record<string,string>)[test]);
        if (test === "preference") assert.equal(modelRequests,0);
        assert.equal(await p.locator(".wft-pl").count(),count-(watch?0:1));
        if (land || test === "contextLost") { assert.equal(await flat(p).locator("li").count(),18); assert.match(await flat(p).innerText(),/蛛网|喷泉/); }
        if (watch) {
          assert(!await p.locator(".wft-hand button:enabled").count()); assert(!await flat(p).locator("[data-target]").count());
          // 样例中把一位原本可见的巫师盖住：旁观视图必须删坐标，平面前端也不能渲染其位置甚至藏在 aria 标签里。
          const number = await p.evaluate(() => {
            const api = window as any, state = api.state(), w = state.board.wiz.findIndex((at:any) => at && at !== "in" && at.l === state.board.towers[at.s].length && at.l > 0);
            if (w < 0) throw Error("no tower occupant in fixture");
            api.poke((s:any) => { s.board.wiz[w] = {...s.board.wiz[w], l:0}; }); return w+1;
          });
          await p.waitForFunction(n => (window as any).view().board.wiz[n-1] === null, number);
          assert.equal(await flat(p).locator(`[data-kind=w][aria-label$="巫师 ${number}"]`).count(),0);
          await ready(p);
        }
        else { await shot(p,"wft-"+test); await playOne(p); }
        console.log("PASS",test,count,"seats",JSON.stringify(p.viewportSize()));
      } finally { await p.close(); }
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
} finally { await rig.close(); await rm(cache,{recursive:true,force:true}); }
