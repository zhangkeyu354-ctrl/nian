// 炸弹猫多屏显示检查（吸取胡闹咖啡厅的教训）：
// 只开一局「1 真人 + 4 人机」的牌桌，在同一个页面上切换屏幕尺寸，
// 逐个检查关键画面：按钮/文字被挡、超出屏幕且滑不到、名字被截、页面横向溢出。
// 390×753、375×603 模拟 iPhone 微信里实际可见的高度。
// 用法：先 npm run build 并在 3400 端口起服务器，再 npx tsx scripts/verify-ek-screens.mts
import { chromium, type Page } from "playwright";
import { mkdirSync } from "node:fs";

const base = process.env.ENTRY_TEST_URL ?? "http://127.0.0.1:3400";
const out = process.env.EVIDENCE;
if (out) mkdirSync(out, { recursive: true });
const allSizes: Array<[number, number]> = [[390, 844], [390, 753], [375, 603], [360, 640], [414, 896], [844, 390], [1366, 768]];
// EK_SIZES=390x753,360x640 只查指定尺寸
const sizes = process.env.EK_SIZES
  ? process.env.EK_SIZES.split(",").map(x => x.split("x").map(Number) as [number, number])
  : allSizes;
const edition = process.env.EK_EDITION;
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME, args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await ctx.addInitScript("window.__name=(f)=>f");
const p = await ctx.newPage();
p.setDefaultTimeout(15000);
const errors: string[] = [];
p.on("pageerror", e => errors.push("页面报错 " + e.message));
p.on("console", m => { if (m.type() === "error" && !/stun|ERR_NAME|favicon|WebSocket/i.test(m.text())) errors.push("控制台 " + m.text().slice(0, 120)); });
const ti = (id: string) => p.getByTestId(id);

/** 在当前尺寸检查一屏。按钮在屏外时先 scrollIntoView，看能不能滑到、滑到后有没有被挡。 */
async function check(tag: string) {
  return p.evaluate(async (tag) => {
    const res: string[] = [];
    const vw = innerWidth, vh = innerHeight;
    const name = (e: Element) => ((e as HTMLElement).getAttribute("aria-label") || (e as HTMLElement).innerText || e.className.toString()).replace(/\s+/g, " ").trim().slice(0, 20);
    const covered = (e: HTMLElement) => {
      const r = e.getBoundingClientRect(); const hit: string[] = [];
      for (const [fx, fy] of [[.5, .5], [.12, .5], [.88, .5]]) {
        const x = r.left + r.width * fx, y = r.top + r.height * fy;
        if (x < 0 || x >= vw || y < 0 || y >= vh) continue;
        const t = document.elementFromPoint(x, y);
        // 选目标时头像上盖着一层透明按钮，字照样看得见
        if (t && !e.contains(t) && !t.contains(e) && !t.classList.contains("ek-seat-hit")) hit.push((t.className?.toString() || t.tagName).slice(0, 30));
      }
      return hit;
    };
    const root = document.querySelector("[data-testid=ek-room]") ?? document.body;
    // 横滑的小条（选人、选牌名）里滑出去的不算超出屏幕
    const slides = (e: HTMLElement) => { const c = e.closest(".ek-chips"); return !!c && c.scrollWidth > c.clientWidth; };
    const buttons = [...root.querySelectorAll<HTMLElement>("button, select, summary, [role=button]")].filter(e => {
      const cs = getComputedStyle(e); const r = e.getBoundingClientRect();
      return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 2 && r.height > 2 && !e.closest("[aria-hidden=true]");
    });
    for (const e of buttons) {
      if (e.closest(".ek-hand, [data-testid=ek-hand]")) continue; // 手牌行可横滑，单独看
      let r = e.getBoundingClientRect();
      if (r.bottom > vh + 1 || r.top < -1) {
        e.scrollIntoView({ block: "nearest", inline: "nearest" });
        await new Promise(f => requestAnimationFrame(() => f(null)));
        r = e.getBoundingClientRect();
        if (r.bottom > vh + 1 || r.top < -1) { res.push(`${tag} 滑不到: ${name(e)}`); continue; }
      }
      if ((r.left < -1 || r.right > vw + 1) && !slides(e)) res.push(`${tag} 超出左右: ${name(e)}`);
      const hit = covered(e);
      if (hit.length) res.push(`${tag} 被挡: ${name(e)} ← ${[...new Set(hit)].join(",")}`);
      if (e.scrollWidth > e.clientWidth + 2) res.push(`${tag} 按钮字被截: ${name(e)}`);
    }
    // 名字、牌名、提示不能被省略号或裁切
    for (const e of root.querySelectorAll<HTMLElement>("strong, b, h2, h3, small, span, p")) {
      if (!e.innerText?.trim()) continue;
      const cs = getComputedStyle(e); const r = e.getBoundingClientRect();
      if (cs.display === "none" || r.width < 2 || r.bottom < 0 || r.top > vh) continue;
      if (e.closest(".ek-hand, [data-testid=ek-hand], [aria-hidden=true]")) continue;
      const clipped = cs.overflow !== "visible" || cs.textOverflow === "ellipsis";
      if (clipped && (e.scrollWidth > e.clientWidth + 2 || e.scrollHeight > e.clientHeight + 2)) res.push(`${tag} 文字被截: ${e.innerText.slice(0, 16)}`);
    }
    // 牌堆张数、弃牌堆、当前提示：关键信息必须露出来
    for (const e of document.querySelectorAll<HTMLElement>(".ek-pile figcaption, .ek-feedback b, .ek-seat-name")) {
      const r = e.getBoundingClientRect(); if (r.width < 2 || r.bottom < 0 || r.top > vh) continue;
      let hit = covered(e);
      if (hit.length) { // 能滑的页面：滑到它时露出来也不算，但要报「需要滑动才能看到」
        e.scrollIntoView({ block: "center" }); await new Promise(f => requestAnimationFrame(() => f(null)));
        hit = covered(e);
        if (!hit.length) { res.push(`${tag} 要先往下滑才看得到: ${e.innerText.slice(0, 12)}`); scrollTo(0, 0); continue; }
      }
      if (hit.length) res.push(`${tag} 关键信息被挡: ${e.innerText.slice(0, 12)} ← ${[...new Set(hit)].join(",")}`);
    }
    // 手牌：每张牌的牌名角标不能被下一张盖住
    for (const c of document.querySelectorAll<HTMLElement>("[data-testid=ek-hand] button")) {
      if (getComputedStyle(c).visibility === "hidden") continue; // 刚摸到、还在飞过来的那张
      const r = c.getBoundingClientRect(); if (r.right < 0 || r.left > vw || r.bottom < 0 || r.top > vh) continue;
      // 横滑手牌栏里滑出可视范围的牌不算被挡
      let sc = c.parentElement;
      while (sc && !/(auto|scroll)/.test(getComputedStyle(sc).overflowX)) sc = sc.parentElement;
      if (sc) { const b = sc.getBoundingClientRect(); if (r.left < b.left - 1 || r.right > b.right + 1) continue; }
      const x = r.left + Math.min(18, r.width * .2), y = r.top + Math.min(16, r.height * .1);
      const t = document.elementFromPoint(x, y);
      if (t && !c.contains(t)) { res.push(`${tag} 手牌左上角被挡: ${name(c)} ← ${t.className.toString().slice(0,30)}`); break; }
    }
    if (document.documentElement.scrollWidth > vw + 1) res.push(`${tag} 页面横向溢出 ${document.documentElement.scrollWidth}`);
    scrollTo(0, 0);
    return res;
  }, tag);
}
const found: string[] = [];
const seen = new Set<string>();
async function sweep(label: string) {
  if (seen.has(label)) return;
  seen.add(label);
  for (const [w, h] of sizes) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(250);
    found.push(...await check(`${w}x${h} ${label}`));
    if (out && (w === 390 && (h === 844 || h === 753) || w === 844 || w === 1366)) await p.screenshot({ path: `${out}/${label}-${w}x${h}.png` });
  }
  await p.setViewportSize({ width: 390, height: 844 });
}

await p.goto(base + "/?game=ek", { waitUntil: "domcontentloaded" });
await ti("ek-entry").waitFor();
await p.getByLabel("昵称").first().fill(process.env.EK_NAME ?? "超级长名字的房主大人好长啊");
await ti("ek-create").click();
await ti("ek-room").waitFor();
if (edition) { await ti("ek-edition").selectOption(edition); await p.waitForTimeout(300); }
for (let i = 0; i < Number(process.env.EK_BOTS ?? 4); i++) { await ti("ek-add-bot").click(); await p.waitForTimeout(250); }
await p.waitForTimeout(400);
if (process.env.EK_RECIPE) { await ti("ek-recipe").selectOption(process.env.EK_RECIPE); await p.waitForTimeout(300); }
await sweep("候场房主");
await ti("ek-start").click();
await ti("ek-hand").waitFor();
try { await p.getByRole("button", { name: "我看懂了", exact: true }).click({ timeout: 2500 }); } catch {}

if (process.env.EK_PROBE) {
  await p.setViewportSize({ width: 360, height: 640 }); await p.waitForTimeout(400);
  console.log(await p.evaluate(() => {
    const q = (s: string) => document.querySelector(s) as HTMLElement | null;
    const out: string[] = [`doc ${document.documentElement.scrollHeight} body ${document.body.scrollHeight} inner ${innerHeight}`];
    for (const s of [".ek-site", ".ek-play-layout", ".ek-table", ".ek-opponents", ".ek-pile", ".ek-dock"]) {
      const e = q(s); if (!e) { out.push(s + " 无"); continue; }
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      out.push(`${s} top ${r.top|0} h ${r.height|0} rows ${cs.gridTemplateRows} ov ${cs.overflow} pos ${cs.position} minh ${cs.minHeight} h ${cs.height}`);
    }
    let e: HTMLElement | null = q(".ek-pile");
    while (e) { const cs = getComputedStyle(e); if (cs.overflow !== "visible" || cs.height !== "auto") out.push(`anc ${e.className.toString().slice(0, 30)} ov ${cs.overflow} h ${cs.height} maxh ${cs.maxHeight}`); e = e.parentElement; }
    return out.join("\n");
  }));
  await browser.close(); process.exit(0);
}
/** 当前提示的标题，作为「画面种类」。 */
const head = () => p.evaluate(() => (document.querySelector(".ek-feedback b") as HTMLElement | null)?.innerText?.trim() ?? "");
const deadline = Date.now() + Number(process.env.EK_MINUTES ?? 6) * 60_000;
while (Date.now() < deadline) {
  if (await ti("ek-result").isVisible().catch(() => false)) break;
  const peek = p.getByRole("button", { name: "记住了", exact: true });
  if (await peek.isVisible().catch(() => false)) { await peek.click().catch(() => {}); await p.waitForTimeout(400); continue; }
  const h = await head();
  const kind = h.replace(/[「」].*$/, "").replace(/\d+/g, "N").slice(0, 12) || "其它";
  if (h) await sweep("对局-" + kind);
  // 按优先级处理：拆除/放回/交牌/不否决等提示按钮，否则轮到自己就打一张功能牌或摸牌
  const primary = p.locator(".ek-commit button.ek-primary:not([disabled]), .ek-commit button.ek-risk:not([disabled])");
  const draw = ti("ek-draw");
  try {
    const confirm = p.getByRole("dialog").getByRole("button", { name: /^确认/ });
    if (await confirm.count() && await confirm.first().isVisible()) { await confirm.first().click(); await p.waitForTimeout(500); continue; }
    if (await primary.count()) {
      // 放回位置等需要先选的，选第一个可选项
      const pick = p.locator(".ek-commit [role=radio]").first();
      if (await pick.count()) await pick.click();
      const give = p.locator("[data-testid=ek-hand] button:not([disabled])").first();
      if (/交出/.test(h) && await give.count()) await give.click();
      await primary.first().click({ timeout: 3000 });
    } else if (await draw.isEnabled().catch(() => false)) {
      const cards = p.locator("[data-testid=ek-hand] button");
      const n = await cards.count();
      let played = false;
      for (let i = 0; i < n && !played; i++) {
        const label = (await cards.nth(i).getAttribute("aria-label")) ?? "";
        if (!/攻击|跳过|洗牌|预见|索要|反转|从底部摸|深挖|复写|末日|底牌抉择|窥察|改变/.test(label)) continue;
        await cards.nth(i).click();
        await p.waitForTimeout(150);
        await sweep("已选-" + label.replace(/[^一-龥]/g, "").slice(0, 4));
        const target = p.locator(".ek-targets [role=radio]").first();
        if (await target.count()) await target.click().catch(() => {});
        if (await ti("ek-play").isEnabled().catch(() => false)) { await ti("ek-play").click(); played = true; }
        else await cards.nth(i).click();
      }
      if (!played) await draw.click();
    } else {
      const pass = p.getByRole("button", { name: /^不(响应|否决)/ });
      if (await pass.count() && await pass.first().isEnabled()) await pass.first().click();
    }
  } catch {}
  await p.waitForTimeout(700);
}
if (await ti("ek-result").isVisible().catch(() => false)) await sweep("结算");
else {
  found.push("6 分钟内没打完一局（可能卡住）：最后画面「" + await head() + "」");
  if (out) await p.screenshot({ path: `${out}/未打完-最后画面.png` });
}
found.push(...errors);
console.log("看过的画面：" + [...seen].join("、"));
console.log(found.length ? found.join("\n") : "无遮挡、无截断、无溢出");
if (found.length) process.exitCode = 1;
await browser.close();
