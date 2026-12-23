// 逐款小游戏联机核对：三个真浏览器打同一款，自己屏幕上的成绩要和榜上的一样。先开 minis-server.mts。
// ENTRY_TEST_URL=http://127.0.0.1:3471 npx tsx packages/rich-town/handoff/check/minis-online.mts dodge,mole,…
import { chromium, type Page } from "playwright";
const base = process.env.ENTRY_TEST_URL ?? "http://127.0.0.1:3471", games = process.argv[2]!.split(","), bad: string[] = [];
const b = await chromium.launch({ args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu"] }), P: Page[] = [], N = ["阿明", "小红", "老王"];
for (const n of N) { const c = await b.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }), p = await c.newPage(); await c.addInitScript("window.__name=f=>f"); await c.addInitScript((n) => localStorage.setItem("party-nickname", n), n); p.on("pageerror", (e) => bad.push(n + " 报错 " + e.message.slice(0, 200))); P.push(p); }
await P[0].goto(base + "/?game=rt"); await P[0].getByLabel("昵称").fill(N[0]); await P[0].getByRole("button", { name: "开一桌" }).click(); await P[0].getByTestId("rt-lobby").waitFor(); const code = new URL(P[0].url()).searchParams.get("room");
for (const i of [1, 2]) { await P[i].goto(`${base}/?game=rt&room=${code}`); await P[i].getByLabel("昵称").fill(N[i]); await P[i].getByRole("button", { name: "坐下" }).click(); await P[i].getByTestId("rt-ready").click(); }
await P[0].locator('[data-testid="rt-start"]:enabled').click();
const body = (p: Page) => p.frameLocator(".rt-board").locator("body");
for (const p of P) { await p.waitForFunction(() => !!((document.querySelector(".rt-board") as HTMLIFrameElement)?.contentWindow as any)?.T?.s, undefined, { timeout: 30_000 });
  await body(p).evaluate(() => { const w = window as any; w.T.st.frozen = true; setInterval(() => w.T.st.tick(0.1), 16); let mine = "", began = 0; w.__done = null; const tally: Record<string, number> = {}, dice = Math.random;
    // 躲避时头十几秒石头碰不到人，才打得出真人那样十几秒的成绩（三个人各撑不一样久）
    const hypot = Math.hypot; Math.hypot = (...v: number[]) => (w.T.s?.pend?.game === "dodge" && Date.now() - began < 9000 + w.T.I * 1700 ? 999 : hypot(...v));
    const box0 = document.getElementById("box")!; new MutationObserver(() => { const d = box0.querySelector<HTMLElement>(".arena")?.innerText.match(/比完了\s+(.+?)\s+等其他人/); if (d) mine = d[1]; const h = box0.querySelector("h3")?.textContent ?? ""; if (h.endsWith("结果") && mine && !w.__done) w.__done = { mine, board: box0.querySelector(".it.cur small")?.textContent }; }).observe(box0, { childList: true, subtree: true });
    setInterval(() => { const box = document.getElementById("box")!, on = document.getElementById("dlg")!.classList.contains("on"), a = box.querySelector(".arena") as HTMLElement | null, game = w.T.s?.pend?.game, h = box.querySelector("h3")?.textContent ?? "";
      const d = a?.innerText.match(/比完了\s+(.+?)\s+等其他人/); if (d) mine = d[1]; if (on && h.endsWith("结果") && mine && !w.__done) w.__done = { mine, board: box.querySelector(".it.cur small")?.textContent };
      const go = [...box.querySelectorAll(".row button")].find((x) => /开始/.test(x.textContent ?? "")) as HTMLElement | undefined; if (on && go) { mine = ""; w.__done = null; began = Date.now(); go.click(); return; } if (!on || !a || d) return;
      const l = [...a.querySelectorAll("button:not([disabled])")].filter((x) => (x as HTMLElement).style.visibility !== "hidden") as HTMLElement[]; let e: HTMLElement | undefined;
      const key = (x: HTMLElement) => x.innerHTML + x.style.background, odd = () => { const c = l.map(key), n = (h: string) => c.filter((y) => y === h).length, top = Math.max(...c.map(n)); return l.find((x) => n(key(x)) < top); };
      if (["color", "clock", "dodge"].includes(game) && dice() > 0.03) return;
      if (["shade", "order", "odd"].includes(game) && dice() > 0.12) return; // 真人的速度，太快会被当作弊压到上限
      if (game === "order") e = [...l].sort((x, y) => +x.dataset.i! - +y.dataset.i!)[0]; else if (game === "gun") { e = l.find((x) => x.dataset.i === "1"); if (!e) return; } else if (["odd", "mole", "shade"].includes(game)) { e = odd(); if (!e) return; if (game === "mole") { tally[key(e)] = (tally[key(e)] ?? 0) + 1; if (tally[key(e)] < Math.max(...Object.values(tally))) return; } } else e = l[Math.floor(dice() * l.length)];
      const t = e ?? (a.querySelector("canvas") as HTMLElement) ?? a, r = t.getBoundingClientRect(), x = r.left + r.width * (e ? 0.5 : Math.random()), y = r.top + r.height * (e ? 0.5 : 0.7), o = { bubbles: true, clientX: x, clientY: y, pointerId: 1 }; try { t.dispatchEvent(new PointerEvent("pointerdown", o)); if (game === "curl") o.clientY += r.height * 0.18; t.dispatchEvent(new PointerEvent("pointermove", o)); t.dispatchEvent(new PointerEvent("pointerup", o)); t.click(); } catch { /* 元素没了 */ } }, 170); }); }
for (const g of games) {
  for (const p of P) await body(p).evaluate(() => { (window as any).__done = null; document.querySelector<HTMLElement>("#dlg.on #box .row button")?.click(); });
  await P[0].waitForTimeout(500); await body(P[0]).evaluate((_b, g) => { const T = (window as any).T; void T.say(`MINI:${g}`); }, g);
  const t0 = Date.now(); let r: any[] = []; while (Date.now() - t0 < 100_000) { await P[0].waitForTimeout(400); r = await Promise.all(P.map((p) => body(p).evaluate(() => (window as any).__done))); if (r.every(Boolean)) break; }
  const ok = r.every((x) => x && x.mine === x.board); console.log(ok ? "对" : "✗", g, Math.round((Date.now() - t0) / 1000) + "秒", r.map((x) => (x ? (x.mine === x.board ? x.mine : `自己 ${x.mine} 榜上 ${x.board}`) : "没结果")).join("，")); if (!ok) bad.push(g);
}
await b.close(); console.log(bad.length ? "✗ " + bad.join("；") : "通过"); process.exit(bad.length ? 1 : 0);
