/**
 * 巨嘴鸟电脑端：玩家反馈「电脑网页版牌太小看不清」（2026-12-26）。
 * 一个人加三个人机打完一整局，每次轮到自己时换遍几种电脑窗口，量牌的大小、有没有出框或互相遮住；最后用手机竖屏确认没被改坏。
 * 自己总拿最短的一列，让别的列尽量变长。
 * 用法：先 `npm run build`，再 PORT=3311 启动服务器，然后 BASE=http://localhost:3311 npx tsx scripts/verify-tc-desktop.ts
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { KIND_OF } from "../packages/tucano/src/index.ts";

const BASE = process.env.BASE ?? "http://localhost:3311";
const OUT = process.env.OUT ?? "docs/tucano/screens-desktop";
mkdirSync(OUT, { recursive: true });
/** [宽, 高, 三列里计分数字最小字号（一列堆到十几张时也要读得出）, 我的和对手的计分数字最小字号] */
const SIZES: [number, number, number, number][] = [
  [1366, 650, 16, 8],
  [1440, 780, 18, 10],
  [1920, 950, 22, 13],
  [2560, 1300, 24, 16],
  [1024, 700, 13, 7],
  [900, 600, 11, 5],
  // 手机：对手那排点开看大图，这里只管三列
  [390, 844, 9, 0],
  [360, 740, 8, 0],
];
const problems: string[] = [];
const smallest: Record<string, { col: number; mine: number; opp: number }> = {};
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const p = await (await browser.newContext({ viewport: { width: 1920, height: 950 } })).newPage();
await p.addInitScript("globalThis.__name = (f) => f"); // tsx 编译出的辅助函数，网页里没有
p.on("pageerror", (e) => problems.push("网页报错：" + e.message));
const view = () => p.evaluate(() => JSON.parse((window as any).render_game_to_text() ?? "null")?.view ?? null);

async function measure(label: string) {
  await p.waitForFunction(() => !document.querySelector(".tc-fly")); // 飞牌演完再量
  for (const [w, h, minCol, minSide] of SIZES) {
    // 手机用巨嘴鸟时，底部操作区占掉一大块，三列只是陪衬、还不能选，原来就会压缩，不查
    if (w < 900 && label.startsWith("用巨嘴鸟")) continue;
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(350);
    const m = await p.evaluate(() => {
      const bad: string[] = [];
      const box = (e: Element) => e.getBoundingClientRect();
      const inside = (e: Element, c: Element, what: string) => {
        const a = box(e), b = box(c);
        if (a.left < b.left - 1 || a.right > b.right + 1 || a.top < b.top - 1 || a.bottom > b.bottom + 1) bad.push(what + "出框");
      };
      const q = (s: string) => [...document.querySelectorAll(s)];
      const board = q(".tc-board")[0], mine = q(".tc-mine")[0];
      q(".tc-col, .tc-col-n").forEach((e) => inside(e, board, "三列牌"));
      q(".tc-mine .tc-card").forEach((e) => inside(e, mine, "我的水果"));
      q(".tc-opp").forEach((o) => o.querySelectorAll(".tc-card").forEach((e) => inside(e, o, "对手水果")));
      q(".tc-stab, .tc-sbar").forEach((e) => { inside(e, e.closest(".tc-card")!, "计分表"); if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) bad.push("计分数字挤出格子"); });
      const hit = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1.5;
      q(".tc-group").forEach((g) => { const n = g.querySelector(".tc-n"), t = g.querySelector(".tc-stab, .tc-sbar"); if (n && t && hit(box(n), box(t))) bad.push("张数标盖住计分数字"); });
      q(".tc-col").forEach((c) => { const cs = [...c.querySelectorAll(".tc-card")]; cs.slice(1).forEach((x, i) => { const t = cs[i].querySelector(".tc-stab, .tc-sbar"); if (t && hit(box(x), box(t))) bad.push("计分数字被下一张牌盖住"); }); });
      const cols = q(".tc-col").map(box);
      cols.slice(1).forEach((c, i) => { if (c.left < cols[i].right) bad.push("两列叠在一起"); });
      const root = document.documentElement;
      // 牌桌下面本来就接着「离开房间」那一条，所以只查牌桌自己有没有超出一屏
      if (root.scrollWidth > innerWidth) bad.push("页面能左右滚动：" + q("body *").filter((e) => box(e).right > innerWidth + 1).slice(0, 4).map((e) => e.tagName + "." + e.getAttribute("class")).join("、"));
      if (box(q(".tc-table")[0]).bottom > innerHeight + 1) bad.push("牌桌超出一屏");
      const min = (s: string) => Math.min(999, ...q(s + " :is(.tc-stab, .tc-sbar)").map((e) => parseFloat(getComputedStyle(e).fontSize)));
      return { bad: [...new Set(bad)], col: min(".tc-col .tc-card"), mine: min(".tc-mine .tc-card"), opp: min(".tc-opp .tc-coll .tc-card"), wide: !!q(".tc-table.wide")[0] };
    });
    const at = `${w}×${h} ${label}`;
    const phone = w < 900;
    if (phone) m.bad = m.bad.filter((b) => !/水果出框/.test(b)); // 手机上水果多了本来就是滑着看
    if (m.wide === phone) problems.push(at + "：排版用错了（电脑和手机弄反）");
    m.bad.forEach((b) => problems.push(`${at}：${b}`));
    if (m.col < minCol) problems.push(`${at}：三列的数字只有 ${Math.round(m.col)} 像素`);
    if (Math.min(m.mine, m.opp) < minSide) problems.push(`${at}：水果上的数字只有 ${Math.round(Math.min(m.mine, m.opp))} 像素`);
    const k = `${w}×${h}`, s = (smallest[k] ??= { col: 999, mine: 999, opp: 999 });
    s.col = Math.min(s.col, Math.round(m.col)); s.mine = Math.min(s.mine, Math.round(m.mine)); s.opp = Math.min(s.opp, Math.round(m.opp));
    if (/第 (1|4|6) 次|巨嘴鸟/.test(label)) await p.screenshot({ path: `${OUT}/${w}x${h}-${label.replace(/\s/g, "")}.png` });
  }
}

await p.goto(BASE + "/?game=tc");
await p.getByTestId("tc-name").fill("小橙");
await p.getByTestId("tc-create").click();
await p.getByTestId("tc-count-4").click();
for (let i = 0; i < 3; i++) { await p.getByTestId("tc-add-bot").click(); await p.waitForTimeout(400); }
await p.getByTestId("tc-ready").click();
await p.getByTestId("tc-start").click();
await p.getByTestId("tc-tutorial").waitFor();
for (let i = 0; i < 5; i++) await p.getByTestId("tc-tut-next").click();

let turn = 0, longest = 0;
const deadline = Date.now() + 12 * 60_000;
let phase = "";
while (Date.now() < deadline) {
  const v = await view();
  phase = v.phase;
  if (phase === "FINISHED") break;
  longest = Math.max(longest, ...v.columns.map((c: number[]) => c.length));
  if (phase === "PLAY" && v.turn === v.me) {
    await measure(`第 ${++turn} 次轮到我`);
    const best = v.columns.map((c: number[], i: number) => [c.length, i]).filter((x: number[]) => x[0]).sort((a: number[], b: number[]) => a[0] - b[0])[0][1];
    await p.getByTestId(`tc-col-${best}`).click();
    await p.getByTestId("tc-take").click();
  } else if (phase === "TOUCAN" && v.turn === v.me) {
    const card = v.pending[0];
    await p.getByTestId(`tc-toucan-${card}`).click();
    await measure(`用巨嘴鸟 ${KIND_OF[card]}`);
    if (KIND_OF[card] === 15 && v.players[v.me].up.length) {
      await p.locator(".tc-mine .tc-group.can button").first().click();
      await p.locator(".tc-opp.target").first().click();
    } else if (KIND_OF[card] === 16 && (await p.locator(".tc-opp .tc-group.can button").count())) {
      await p.locator(".tc-opp .tc-group.can button").first().click();
    }
    await p.getByTestId("tc-resolve").click();
  } else if (phase === "JOKER" && v.jokerSeat === v.me) {
    await p.locator(".tc-joker-opt:not(:disabled)").first().click();
    await p.getByTestId("tc-joker-ok").click();
  }
  await p.waitForTimeout(300);
}
if (phase !== "FINISHED") problems.push("12 分钟没打完，停在 " + phase);
else {
  await p.getByTestId("tc-rematch").waitFor();
  await p.setViewportSize({ width: 1920, height: 950 });
  await p.screenshot({ path: `${OUT}/结算.png` });
  await p.getByText("看看桌面").click();
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(500);
  if (await p.locator(".tc-table.wide").count()) problems.push("手机竖屏误用了电脑排版");
  await p.screenshot({ path: `${OUT}/手机.png` });
}
console.log("整局里计分数字最小时的字号：", JSON.stringify(smallest), "最长的一列：", longest);
console.log(problems.length ? "✗ 有问题：\n" + [...new Set(problems)].join("\n") : "✓ 全部通过");
await browser.close();
process.exit(problems.length ? 1 : 0);
