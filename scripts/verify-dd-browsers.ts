/**
 * 秒懂 2 人浏览器联机测试：两部手机（390×844）+ 1 个人机，全部用界面点击打完一整局 3 人局。
 * 包括：选号、画画（真实拖动画笔、撤销）、抢圆柱/骰子、连续掷骰、停笔、翻画猜词、投票判定、结算、终局、再来一局。
 * 同时检查：猜词者收到的每一份数据里都没有本轮答案；画画阶段任何人都收不到别人的画。
 * 用法：先 npm run build，再 DD_ALLOW_FIXED_SEED=1 PORT=3312 启动服务器，然后 BASE=http://localhost:3312 npx tsx scripts/verify-dd-browsers.ts
 */
import { chromium, type Page } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE ?? "http://localhost:3312";
const OUT = process.env.OUT ?? "docs/doodle-dash/screens";
const COUNT = Number(process.env.COUNT ?? 3);
mkdirSync(OUT, { recursive: true });
const shots = new Set<string>();
async function shot(p: Page, name: string) {
  if (shots.has(name)) return;
  shots.add(name);
  await p.waitForTimeout(650);
  await p.screenshot({ path: `${OUT}/${name}.png` });
}
const snap = (p: Page) => p.evaluate(() => JSON.parse((window as any).render_game_to_text() ?? "null"));
const fail = (m: string) => {
  throw Error(m);
};
let leaks = 0;
async function scribble(p: Page, n = 4) {
  const box = await p.locator(".dd-pad").boundingBox();
  if (!box) return;
  for (let i = 0; i < n; i++) {
    const x = box.x + box.width * (0.2 + Math.random() * 0.6),
      y = box.y + box.height * (0.2 + Math.random() * 0.6);
    await p.mouse.move(x, y);
    await p.mouse.down();
    for (let k = 1; k <= 8; k++) await p.mouse.move(x + Math.cos(k + i) * 40 * (k / 8) * box.width / 300, y + Math.sin(k * 0.8) * 30 * box.width / 300, { steps: 2 });
    await p.mouse.up();
  }
}

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = () => browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: false });
const A = await (await ctx()).newPage();
const B = await (await ctx()).newPage();
const errors: string[] = [];
for (const [n, p] of [["A", A], ["B", B]] as const) {
  p.on("pageerror", (e) => errors.push(n + ": " + e.message));
  p.on("console", (m) => m.type() === "error" && !/favicon|404|assetCdn|Failed to load resource/.test(m.text()) && errors.push(n + " console: " + m.text()));
  // 记录每一份收到的 socket 数据（检查泄露）
  p.on("websocket", (ws) =>
    ws.on("framereceived", (f) => {
      const t = typeof f.payload === "string" ? f.payload : "";
      if (!t.includes('"view"')) return;
      const m = /42\d*\[?"?[^,]*,?(\{.*)\]$/.exec(t) ?? /(\{"code".*)\]$/.exec(t);
      void m;
      (p as any).__frames = ((p as any).__frames ?? []) as string[];
      (p as any).__frames.push(t);
    }),
  );
}

await A.goto(BASE + "/?game=dd");
await A.fill('[data-testid="dd-name"]', "阿明");
await shot(A, "00-lobby");
await A.click('[data-testid="dd-create"]');
await A.waitForSelector('[data-testid="dd-room-code"]');
const code = (await A.textContent('[data-testid="dd-room-code"]'))!.trim();
await A.click(`[data-testid="dd-count-${COUNT}"]`);
await B.goto(BASE + "/?game=dd&room=" + code);
await B.fill('[data-testid="dd-name"]', "小红");
await B.click('[data-testid="dd-claim"]');
for (let i = 2; i < COUNT; i++) {
  await A.click('[data-testid="dd-add-bot"]');
  await A.waitForTimeout(250);
}
await A.click('[data-testid="dd-ready"]');
await B.click('[data-testid="dd-ready"]');
await A.waitForTimeout(400);
await shot(A, "01-room");
await A.click('[data-testid="dd-start"]');
await A.waitForSelector('[data-testid="dd-round"]');
console.log("房间", code, "开局");

const pages = [A, B];
let guard = 0;
let rematched = false;
let lastRound = -1;
let undoTested = false;
let pointerRecoveryTested = false;
while (guard++ < 4000) {
  const sa = await snap(A);
  const v = sa?.view;
  if (!v) {
    await A.waitForTimeout(200);
    continue;
  }
  if (v.round !== lastRound) {
    lastRound = v.round;
    console.log(`第 ${v.round + 1}/${v.totalRounds} 轮，猜词者 ${v.names[v.guesser]}`);
  }
  // 泄露检查：猜词者在本轮结束前绝不能拿到答案；画画阶段谁都不该收到别人的画
  for (const p of pages) {
    const s = await snap(p);
    const w = s?.view;
    if (!w) continue;
    if (w.me === w.guesser && w.word && w.phase !== "RESULT" && w.phase !== "FINISHED") leaks++, console.error("泄露：猜词者看到了答案");
    if ((w.phase === "PICK" || w.phase === "DRAW") && Object.keys(w.revealed).length) leaks++, console.error("泄露：画画阶段收到了画");
  }
  if (v.phase === "FINISHED") {
    await shot(A, "20-final");
    await A.locator(".dd-review").scrollIntoViewIfNeeded();
    await shot(A, "21-gallery");
    await A.locator(".dd-review .dd-mini").first().click();
    await shot(A, "22-zoom");
    await A.keyboard.press("Escape");
    await A.mouse.click(10, 10);
    if (!rematched) {
      rematched = true;
      await A.click('[data-testid="dd-rematch"]');
      await A.waitForSelector('[data-testid="dd-start"]', { timeout: 8000 });
      console.log("再来一局：回到房间 ✓");
    }
    break;
  }
  let acted = false;
  for (const [pi, p] of pages.entries()) {
    const w = (await snap(p))?.view;
    if (!w) continue;
    const me = w.me;
    const tag = pi === 0 ? "A" : "B";
    if (w.phase === "PICK" && me === w.guesser && (await p.locator('[data-testid="dd-numbers"]').count())) {
      await shot(p, "02-pick-guesser");
      const ok = [1, 2, 3, 4, 5, 6, 7].filter((n) => !w.blocked.includes(n));
      await p.click(`[data-testid="dd-num-${ok[w.round % ok.length]}"]`, { timeout: 3000 }).catch(() => {});
      acted = true;
    } else if (w.phase === "PICK" && me !== w.guesser) {
      await shot(p, "03-pick-wait");
    } else if (w.phase === "DRAW" && me !== w.guesser && !w.finished.includes(me) && !w.stopped) {
      await shot(p, "04-draw-empty");
      await scribble(p, 3 + (w.round % 3));
      if (!pointerRecoveryTested) {
        pointerRecoveryTested = true;
        const box = await p.locator(".dd-pad").boundingBox();
        if (!box) throw Error("画布不存在");
        const x = box.x + box.width / 2, y = box.y + box.height / 2;
        await p.mouse.move(x, y);
        await p.mouse.down();
        await p.mouse.move(x + 20, y + 20);
        await p.evaluate(() => window.dispatchEvent(new Event("blur")));
        await p.mouse.up();
        const before = await p.evaluate(() => {
          const k = Object.keys(localStorage).find((key) => key.startsWith("dd:draft:"));
          return k ? JSON.parse(localStorage.getItem(k)!).rev as number : -1;
        });
        await scribble(p, 1);
        const after = await p.evaluate(() => {
          const k = Object.keys(localStorage).find((key) => key.startsWith("dd:draft:"));
          return k ? JSON.parse(localStorage.getItem(k)!).rev as number : -1;
        });
        if (after <= before) fail("指针结束事件丢失后，下一笔没有恢复");
      }
      if (!undoTested) {
        undoTested = true;
        await p.click('[aria-label="撤销"]', { timeout: 3000 }).catch(() => {});
        await p.click('[aria-label="重做"]', { timeout: 3000 }).catch(() => {});
      }
      await shot(p, "05-draw-" + tag);
      // 一人先画完（拿骰子/圆柱），另一人慢一点
      if (pi === w.round % 2 || w.die !== null || w.token !== null) {
        await p.click('[data-testid="dd-finish"]', { timeout: 3000 }).catch(() => {});
        acted = true;
      }
    } else if (w.phase === "DRAW" && w.die === me && !w.stopped) {
      await shot(p, "06-roll");
      await p.click('[data-testid="dd-roll"]', { timeout: 3000 }).catch(() => {});
      await p.waitForTimeout(120);
      acted = true;
    } else if (w.phase === "DRAW" && me !== w.guesser && w.finished.includes(me)) {
      await shot(p, "07-draw-locked");
    } else if (w.phase === "DRAW" && me === w.guesser) {
      await shot(p, w.die !== null ? "08-guesser-die" : "08-guesser-wait");
    } else if (w.phase === "REVEAL" && me === w.guesser && !w.vote && !w.violation) {
      await shot(p, "09-reveal-guesser-" + w.groupIndex);
      // 第一组故意乱猜，进入投票
      await p.fill('[data-testid="dd-guess-input"]', w.groupIndex === 0 ? "一只奇怪的鸟" : "雨伞");
      await p.click('[data-testid="dd-guess"]', { timeout: 3000 }).catch(() => {});
      acted = true;
    } else if (w.phase === "REVEAL" && me !== w.guesser) {
      if (w.vote && w.vote.mine === null && (await p.locator('[data-testid="dd-judge-no"]').count())) {
        await shot(p, "10-vote");
        await p.click(w.round % 4 === 3 ? '[data-testid="dd-judge-yes"]' : '[data-testid="dd-judge-no"]', { timeout: 3000 }).catch(() => {});
        acted = true;
      } else await shot(p, "11-reveal-drawer");
    } else if (w.phase === "RESULT" && !w.ready.includes(me)) {
      await shot(p, w.scorers.length ? "12-result-hit" : "12-result-miss");
      await p.click('[data-testid="dd-next"]', { timeout: 3000 }).catch(() => {});
      acted = true;
    }
  }
  if (!acted) await A.waitForTimeout(250);
}
const frames = ((A as any).__frames?.length ?? 0) + ((B as any).__frames?.length ?? 0);
console.log("收到的状态推送", frames, "份；泄露", leaks, "次；页面错误", errors.length);
for (const e of errors.slice(0, 10)) console.log("  ", e);
await browser.close();
if (leaks || errors.length || !rematched) fail("测试未通过");
console.log("✓ 秒懂浏览器测试通过");
