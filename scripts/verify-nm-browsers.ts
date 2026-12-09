// 牛头王浏览器整局验证：先 npm run build 再运行。两部竖屏手机（390×844）+ 人机，用界面点击打完：
// ① 经典 4 人（2 真人 + 2 人机）固定 2 轮，含每轮结算与「再来一局」；② 合作「击败水牛」2 人，含特殊牌；
// ③ 登山 / 跳跃奶牛 / 奇偶 / 传牌 / 可变排长 / 数字反转 各打一整局。控制台零报错。
// NM_SHOTS=1 时截图存到 docs/6-nimmt/screens/。可用 PW_CHROME 指定 Chromium。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";

const PORT = 3361;
const base = `http://127.0.0.1:${PORT}`;
const data = mkdtempSync(join(tmpdir(), "nm-verify-"));
const shots = process.env.NM_SHOTS === "1";
const shotDir = "docs/6-nimmt/screens";
if (shots) mkdirSync(shotDir, { recursive: true });

const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
  env: { ...process.env, PORT: String(PORT), DBD_DATA_DIR: join(data, "dbd"), NM_DATA_DIR: join(data, "nm") },
  stdio: "ignore",
});
for (let i = 0; i < 80; i++) {
  try { if ((await fetch(base + "/api/health")).ok) break; } catch {}
  await new Promise((r) => setTimeout(r, 250));
}
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const errors: string[] = [];
const results: string[] = [];
const taken = new Set<string>();
const shot = async (p: Page, name: string) => {
  if (!shots || taken.has(name)) return;
  taken.add(name);
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${shotDir}/${name}.png` });
};
const snap = (p: Page) => p.evaluate(() => JSON.parse((window as any).render_game_to_text?.() ?? "null"));

async function phone() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  return p;
}

async function seatAt(p: Page, url: string, name: string) {
  await p.goto(url);
  await p.getByTestId("nm-name").fill(name);
  await p.getByTestId("nm-claim").click();
  await p.getByTestId("nm-lobby").waitFor();
}

/** 不重叠检查：手牌两两不相交，且都在屏幕内 */
async function checkLayout(p: Page) {
  const boxes = await p.locator(".nm-handcard").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
  for (let i = 0; i < boxes.length; i++) {
    const [l, t, r, b] = boxes[i];
    assert.ok(l >= -1 && r <= 391, `手牌超出屏幕 ${boxes[i]}`);
    for (let j = i + 1; j < boxes.length; j++) {
      const [l2, t2, r2, b2] = boxes[j];
      assert.ok(r <= l2 + 1 || r2 <= l + 1 || b <= t2 + 1 || b2 <= t + 1, "手牌重叠");
    }
  }
  const dock = await p.locator(".nm-dock").boundingBox();
  if (dock) assert.ok(dock.y + dock.height <= 845, "底栏超出屏幕");
}

async function play(pages: Page[], tag: string, opts: { special?: boolean } = {}) {
  let steps = 0, rounds = 0, specials = 0, chose = 0;
  while (steps++ < 2000) {
    let finished = false;
    let acted = false;
    for (const [k, p] of pages.entries()) {
      const s = await snap(p);
      const v = s?.view;
      if (!v) continue;
      if (v.phase === "FINISHED") { finished = true; break; }
      const myPending = v.phase === "CHOOSE_ROW" && v.pending?.who === v.me;
      if (v.phase === "SELECT" && v.myPick === null && v.hand.length) {
        if (k === 0 && v.trick === 3) { await checkLayout(p); await shot(p, `${tag}-select`); }
        const card = v.hand[(v.trick * 7 + k) % v.hand.length];
        await p.getByTestId("nm-hand-" + card).click();
        const flip = p.getByTestId("nm-flip");
        if (v.options.variant === "flip" && v.trick === 2 && (await flip.count())) { await flip.click(); await shot(p, `${tag}-flip`); }
        await p.getByTestId("nm-play").click();
        acted = true;
      } else if (v.phase === "PASS" && v.myPass === null) {
        if (k === 0) await shot(p, `${tag}-pass`);
        await p.getByTestId("nm-hand-" + v.hand[0]).click();
        await p.getByTestId("nm-pass").click();
        acted = true;
      } else if (myPending) {
        chose++;
        await shot(p, `${tag}-choose-row`);
        const heads = v.rows.map((r: { cards: number[] }, i: number) => [r.cards.length, i]).filter((x: number[]) => !v.rows[x[1]].stop);
        await p.getByTestId("nm-row-" + heads[0][1]).click();
        acted = true;
      } else if (v.phase === "ROUND_END" && !v.players[v.me].ready) {
        if (k === 0) { rounds++; await shot(p, `${tag}-round-end`); }
        await p.getByTestId("nm-continue").click();
        acted = true;
      } else if (v.phase === "PLACE" && v.coop && k === 0) {
        if (opts.special && v.coop.faceUp.length && specials < 3) {
          const sp = v.coop.faceUp.find((x: string) => x === "TAKE7" || x === "STOP" || x === "LAST" || x === "FIRST");
          if (sp) {
            await p.getByTestId("nm-sp-" + sp).click();
            await shot(p, `${tag}-special`);
            if (sp === "TAKE7" || sp === "STOP") {
              const row = v.rows.findIndex((r: { take7?: boolean; stop?: boolean }) => !r.take7 && !r.stop);
              await p.getByTestId("nm-row-" + row).click();
            } else {
              const mine = v.queue.find((q: { who: number }) => q.who >= 0);
              if (mine) await p.getByTestId("nm-q-" + mine.who).click();
              else await p.getByText("取消").click();
            }
            specials++;
            await p.waitForTimeout(300);
            const after = (await snap(p)).view;
            if (after.rows.some((r: { stop?: boolean }) => r.stop)) {
              await p.getByText(/撤掉第/).first().click();
            }
            acted = true;
            continue;
          }
        }
        if (v.trick === 2) await shot(p, `${tag}-place`);
        await p.getByTestId("nm-next").click();
        acted = true;
      }
      if (acted) await p.waitForTimeout(120);
    }
    if (finished) break;
    if (!acted) await pages[0].waitForTimeout(250);
  }
  for (const p of pages) await p.getByTestId("nm-final").waitFor({ timeout: 15000 });
  await shot(pages[0], `${tag}-final`);
  await shot(pages[1], `${tag}-final-b`);
  return { rounds, specials, chose };
}

async function room(variant: string, setup: (host: Page) => Promise<void>, bots: number) {
  const a = await phone();
  const b = await phone();
  await a.goto(base + "/?game=nm");
  await a.waitForURL(/room=/);
  const url = a.url();
  await a.getByTestId("nm-name").fill("小牛");
  await a.getByTestId("nm-claim").click();
  await a.getByTestId("nm-lobby").waitFor();
  await seatAt(b, url, "阿花");
  await a.getByTestId("nm-variant-" + variant).click();
  for (let i = 0; i < bots; i++) await a.getByTestId("nm-add-bot").click();
  await setup(a);
  await a.waitForTimeout(300);
  return { a, b };
}

try {
  // ① 经典 4 人，固定 2 轮
  {
    const { a, b } = await room("classic", async (h) => {
      await h.getByTestId("nm-end-rounds").click();
      await h.getByTestId("nm-end-value").fill("2");
      await h.getByTestId("nm-end-value").blur();
    }, 2);
    await shot(a, "classic-lobby");
    await a.getByTestId("nm-start").click();
    await a.getByTestId("nm-game").waitFor();
    await b.getByTestId("nm-game").waitFor();
    const r = await play([a, b], "classic");
    const v = (await snap(a)).view;
    assert.equal(v.round, 2, "应打满 2 轮");
    assert.ok(v.winners.length >= 1);
    results.push(`经典 4 人 2 轮：完成，结算页显示，胜者 ${v.winners.map((i: number) => v.players[i].name).join("、")}（经过 ${r.rounds} 次轮间结算，选排 ${r.chose} 次）`);
    // 再来一局
    await a.getByTestId("nm-again").click();
    await a.getByTestId("nm-game").waitFor();
    await b.getByTestId("nm-game").waitFor();
    assert.equal((await snap(b)).match, 2);
    results.push("再来一局：两部手机都进入新一局");
    await a.context().close(); await b.context().close();
  }
  // ② 合作 2 人
  {
    const { a, b } = await room("coop", async () => {}, 0);
    await shot(a, "coop-lobby");
    await a.getByTestId("nm-start").click();
    await a.getByTestId("nm-game").waitFor();
    const r = await play([a, b], "coop", { special: true });
    const v = (await snap(a)).view;
    assert.ok(v.coop.result, "应有合作结果");
    results.push(`合作「击败水牛」2 人：完成，全队 ${v.coop.result.team} 对水牛 ${v.coop.result.buffalo}，${v.coop.result.win ? "赢" : "输"}；用了 ${r.specials} 张特殊牌，选排 ${r.chose} 次`);
    await a.context().close(); await b.context().close();
  }
  // ③ 其余变体各一局（2 真人 + 1 人机，打 1 轮）
  for (const variant of ["mountain", "cow", "oddeven", "pass", "varlen", "flip"]) {
    const { a, b } = await room(variant, async (h) => {
      await h.getByTestId("nm-end-rounds").click();
      await h.getByTestId("nm-end-value").fill("1");
      await h.getByTestId("nm-end-value").blur();
    }, 1);
    await a.getByTestId("nm-start").click();
    await a.getByTestId("nm-game").waitFor();
    const r = await play([a, b], variant);
    const v = (await snap(a)).view;
    assert.equal(v.phase, "FINISHED");
    results.push(`${variant}：完成 1 轮，选排 ${r.chose} 次`);
    await a.context().close(); await b.context().close();
  }
  assert.deepEqual(errors, [], "控制台报错");
  console.log(results.map((x) => "✓ " + x).join("\n"));
  console.log("控制台报错：0");
} catch (e) {
  console.log(results.map((x) => "✓ " + x).join("\n"));
  console.error("错误：", errors);
  throw e;
} finally {
  await browser.close();
  server.kill();
}
