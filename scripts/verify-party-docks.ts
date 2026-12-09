// 派对房里逐个进入每款游戏：检查底部/顶部固定栏滚动后不漂移、不跑出屏幕，滑到底时最后的内容不被底栏挡住。
import { chromium } from "playwright";
const base = process.env.PARTY_TEST_URL ?? "http://127.0.0.1:3105";
const exe = process.env.PW_CHROME;
const browser = await chromium.launch({ headless: true, executablePath: exe, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ["microphone"] }); await ctx.addInitScript("window.__name = (f) => f"); const page = await ctx.newPage(); const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ["microphone"] }); await ctx2.addInitScript("window.__name = (f) => f"); const guest = await ctx2.newPage(); guest.setDefaultTimeout(8000);
await page.goto(base + "/?party=new"); await page.locator(".party-lobby").waitFor();
const games = (process.env.ONLY ? process.env.ONLY.split(",") : await page.locator(".party-games button[data-game]").evaluateAll(b => b.map(x => (x as HTMLElement).dataset.game!)));
const problems: string[] = [];
page.setDefaultTimeout(8000);
for (const g of games) {
  try {
    await page.goto(base + "/?party=new"); await page.locator(".party-lobby").waitFor({ timeout: 15000 }); await guest.goto(base + "/?party=" + new URL(page.url()).searchParams.get("party")); await guest.locator(".party-lobby").waitFor({ timeout: 15000 });
    await page.locator(`.party-games button[data-game="${g}"]`).click();
    await page.locator(".party-start-button").click();
    for (const [label, who] of [["房主", page], ["玩家", guest]] as const) {
    await who.locator(".party-game-frame > *").first().waitFor({ timeout: 12000 });
    await who.waitForTimeout(1500);
    const r = await who.evaluate(async () => {
      const frame = document.querySelector(".party-game-frame") as HTMLElement, game = document.querySelector(".party-game") as HTMLElement;
      const fixed = () => [...frame.querySelectorAll<HTMLElement>("*")].filter(e => { const s = getComputedStyle(e); const b = e.getBoundingClientRect(); return s.position === "fixed" && s.display !== "none" && s.visibility !== "hidden" && b.width > 100 && b.height > 20 && b.height < 400; });
      const box = game.getBoundingClientRect();
      const before = fixed().map(e => [e, e.getBoundingClientRect().top] as const);
      frame.scrollTop = 1e6; game.scrollTop = 1e6; await new Promise(r => setTimeout(r, 300));
      const out: string[] = [];
      for (const [e, t] of before) { const b = e.getBoundingClientRect(); if (Math.abs(b.top - t) > 2) out.push(`固定栏 .${e.className.toString().split(" ")[0]} 滚动后漂移 ${Math.round(t)}→${Math.round(b.top)}`); if (b.bottom > box.bottom + 2 || b.top < box.top - 2) out.push(`固定栏 .${e.className.toString().split(" ")[0]} 超出游戏区域`); }
      // 滑到底后：底栏下沿区域里不应还有被压住的可读内容
      const bars = fixed().filter(e => e.getBoundingClientRect().bottom >= box.bottom - 4).map(e => e.getBoundingClientRect());
      if (bars.length) {
        const top = Math.min(...bars.map(b => b.top));
        const covered = [...frame.querySelectorAll<HTMLElement>("button,p,h1,h2,h3,li,label,span,b,strong")].filter(e => {
          if (fixed().some(f => f.contains(e))) return false; if (e.closest("[aria-hidden=true]")) return false; { const d = e.closest("details"); if (d && !d.open && !e.closest("summary")) return false; }
          const b = e.getBoundingClientRect(), s = getComputedStyle(e); if (!b.width || !b.height || s.visibility === "hidden" || s.opacity === "0" || !(e.textContent ?? "").trim()) return false;
          // 被折叠（祖先 overflow 裁掉）的文字看不见，不算遮挡
          for (let a = e.parentElement; a && a !== frame; a = a.parentElement) { const st = getComputedStyle(a); if (st.overflow !== "visible" || st.overflowY !== "visible") { const r = a.getBoundingClientRect(); if (b.top >= r.bottom - 1 || b.bottom <= r.top + 1) return false; } }
          return b.top < box.bottom - 2 && b.bottom > top + 6;
        });
        if (covered.length) out.push(`滑到底仍有 ${covered.length} 处内容被底栏挡住，如「${(covered[0].textContent ?? "").trim().slice(0, 12)}」`);
      }
      return { n: before.length, out };
    });
    console.log(`${g} ${label}: 固定栏 ${r.n} 个 ${r.out.length ? "✗ " + r.out.join("；") : "✓"}`);
    if (r.out.length) problems.push(g + " " + label + "：" + r.out.join("；"));
    }
  } catch (e) { console.log(`${g}: 未能进入 ${String(e).slice(0, 80)}`); problems.push(g + "：未能进入"); }
  await page.locator(".party-back-mini").click({ timeout: 3000 }).catch(() => {});
}
console.log(problems.length ? "\n问题：\n" + problems.join("\n") : "\nPASS 全部游戏");
await browser.close();
