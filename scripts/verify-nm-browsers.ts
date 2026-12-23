// 牛头王浏览器整局验收：先 npm run build 再运行。两部手机（或指定尺寸）+ 人机，全部用界面点击打到结算页：
//   经典 66 分（4 人）、自定 30 分（3 人）、固定 2 轮 + 再来一局（4 人）、锦标赛 3 轮（4 人，限时 30 秒）、
//   合作 2 人与 3 人（8 种特殊牌都尝试）、登山 / 跳跃奶牛 / 奇偶 / 传牌 / 可变排长 / 数字反转 各 1 轮。
// 每一步都检查：可点的东西在屏幕内、没被别的元素挡住、文字没溢出；控制台零报错。
// NM_VP=portrait（390×844，默认）| landscape（844×390）| desktop（1280×800）；NM_ONLY=逗号分隔的场景名；
// NM_SHOTS=1 时截图存到 docs/6-nimmt/screens/<尺寸>/。可用 PW_CHROME 指定 Chromium。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";

const VP = (process.env.NM_VP ?? "portrait") as "portrait" | "landscape" | "desktop" | "small";
// small = 小屏手机（375×667，如 iPhone SE）
const SIZE = { portrait: { width: 390, height: 844 }, landscape: { width: 844, height: 390 }, desktop: { width: 1280, height: 800 }, small: { width: 375, height: 667 } }[VP];
const ONLY = process.env.NM_ONLY?.split(",");
const PORT = Number(process.env.NM_PORT ?? 0) || 3361 + ["portrait", "landscape", "desktop", "small"].indexOf(VP);
const base = `http://127.0.0.1:${PORT}`;
const data = mkdtempSync(join(tmpdir(), "nm-verify-"));
const shots = process.env.NM_SHOTS === "1";
const shotDir = `docs/6-nimmt/screens/${VP}`;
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
const layout = new Set<string>();
const results: string[] = [];
const taken = new Set<string>();
const shot = async (p: Page, name: string) => {
  if (!shots || taken.has(name)) return;
  taken.add(name);
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${shotDir}/${name}.png` });
};
const snap = (p: Page) => p.evaluate(() => JSON.parse((window as any).render_game_to_text?.() ?? "null"));

const allPages: Page[] = [];
async function phone() {
  const mobile = VP !== "desktop";
  const ctx = await browser.newContext({ viewport: SIZE, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
  const p = await ctx.newPage();
  allPages.push(p);
  p.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); if (process.env.NM_DEBUG && m.text().startsWith("NMDBG")) console.log(allPages.indexOf(p), m.text()); });
  return p;
}

const LAYOUT_JS = `(() => {
    const out = [];
    const vw = innerWidth, vh = innerHeight;
    const modal = document.querySelector(".nm-modal");
    const sel = ".nm-dock button, .nm-handcard, .nm-rowline, .nm-top .nm-btn, .nm-special, .nm-qitem, .nm-modal .nm-btn, .nm-final .nm-btn, .nm-seats li, .nm-status";
    const name = (el) => (el.getAttribute("data-testid") || el.className.toString().split(" ")[0]) + "「" + (el.textContent ?? "").trim().slice(0, 12) + "」";
    for (const el of Array.from(document.querySelectorAll(sel))) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (modal && !modal.contains(el)) continue;
      if (getComputedStyle(el).visibility === "hidden") continue;
      if (r.left < -1 || r.right > vw + 1 || r.top < -1 || r.bottom > vh + 1) { out.push(\`出界 \${name(el)} [\${Math.round(r.left)},\${Math.round(r.top)},\${Math.round(r.right)},\${Math.round(r.bottom)}]\`); continue; }
      for (const [fx, fy] of [[0.5, 0.5], [0.2, 0.3], [0.8, 0.7]]) {
        const hit = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy);
        if (hit && !el.contains(hit) && !hit.contains(el) && !hit.closest(".feel-toast-wrap")) { out.push(\`被挡 \${name(el)} ← \${name(hit)}\`); break; }
      }
    }
    for (const el of Array.from(document.querySelectorAll(".nm-btn, .nm-status, .nm-special b, .nm-seats .nm-name"))) {
      const h = el;
      if (!h.offsetWidth) continue;
      if (h.scrollWidth > h.clientWidth + 2 && getComputedStyle(h).textOverflow !== "ellipsis") out.push(\`文字溢出 \${name(el)}\`);
    }
    // 文字被「…」截断（玩家名除外：超长昵称允许截断）
    for (const el of Array.from(document.querySelectorAll(".nm-world *"))) {
      const h = el;
      if (!h.offsetWidth || h.closest(".nm-seats, .nm-qitem, .nm-players, .nm-ghost")) continue;
      const cs = getComputedStyle(h);
      if ((cs.textOverflow === "ellipsis" || cs.webkitLineClamp !== "none") && (h.scrollWidth > h.clientWidth + 1 || h.scrollHeight > h.clientHeight + 2)) out.push(\`文字截断 \${name(el)}\`);
    }
    // 每排牌不能挤出这一排
    for (const el of Array.from(document.querySelectorAll(".nm-rowcards"))) {
      const last = el.lastElementChild;
      if (last && last.getBoundingClientRect().right > el.getBoundingClientRect().right + 2) out.push(\`排溢出 \${name(el.closest(".nm-rowline"))}\`);
    }
    if (document.documentElement.scrollWidth > vw + 1) out.push("页面横向溢出");
    return out;
  })()`;
/** 等服务器确认刚才的操作（快照版本变了） */
const waitVersion = (p: Page, v: number) => p.waitForFunction((v) => JSON.parse((window as any).render_game_to_text?.() ?? "null")?.version !== v, v, { timeout: 10000 }).catch(() => {});
/** 等发牌、飞牌等短动画放完（玩家看到的位置才是能点的位置） */
const settle = async (p: Page) => { await p.waitForFunction(`!document.querySelector(".nm-game.staging")`, null, { timeout: 20000 }).catch(() => {}); await settleAnim(p); };
const settleAnim = (p: Page) => p.evaluate(`Promise.race([new Promise(r => setTimeout(r, 1500)), Promise.all(document.getAnimations().filter(a => a.effect && a.effect.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => 0)))])`);
/** 遮挡检查：可点元素必须完整在屏幕内、中心点不被别的元素盖住；按钮和状态行文字不溢出 */
async function checkLayout(p: Page, where: string) {
  await p.waitForFunction(() => !document.querySelector(".nm-game.staging"), null, { timeout: 15000 }).catch(() => {});
  await p.evaluate(`Promise.race([new Promise(r => setTimeout(r, 2500)), Promise.all(document.getAnimations().filter(a => a.effect && a.effect.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => 0)))])`);
  const bad: string[] = await p.evaluate(LAYOUT_JS);
  for (const b of bad) layout.add(`${where}：${b}`);
}

async function seatAt(p: Page, url: string, name: string) {
  await p.goto(url);
  await p.getByTestId("nm-name").fill(name);
  await p.getByTestId("nm-claim").click();
  await p.getByTestId("nm-lobby").waitFor();
}

type Opts = { special?: boolean };
async function trySpecial(p: Page, v: any, tag: string): Promise<boolean> {
  const faceUp: string[] = v.coop.faceUp;
  const team = v.queue.filter((q: any) => q.who >= 0);
  const free = v.rows.map((r: any, i: number) => ({ r, i })).filter((x: any) => !x.r.stop);
  for (const sp of faceUp) {
    let plan: (() => Promise<void>) | null = null;
    if ((sp === "TAKE7" || sp === "STOP") && free.some((x: any) => !x.r.take7 && !x.r.stop) && free.length > 1) {
      const row = free.find((x: any) => sp === "TAKE7" ? !x.r.take7 : true)!.i;
      plan = async () => { await p.getByTestId("nm-row-" + row).click(); };
    } else if ((sp === "FIRST" || sp === "LAST") && team.length) {
      plan = async () => { await p.getByTestId("nm-q-" + team[team.length - 1].who).click(); };
    } else if (sp === "INSERT" && team.length) {
      const q = team[0];
      const row = free.find((x: any) => x.r.cards.some((c: number) => c > q.card));
      if (row) plan = async () => { await p.getByTestId("nm-q-" + q.who).click(); await p.getByTestId("nm-row-" + row.i).click(); };
    } else if (sp === "SHIFT" && v.queue.length) {
      const from = free.find((x: any) => x.r.cards.length >= 2);
      const to = free.find((x: any) => x.i !== from?.i);
      if (from && to) plan = async () => { await p.locator(`[data-testid="nm-row-${from.i}"] [data-card="${from.r.cards[0]}"]`).click(); await p.getByTestId("nm-row-" + to.i).click(); };
    } else if (sp === "REPLACE" && v.queue.some((q: any) => q.who === v.me) && v.hand.length) {
      plan = async () => { await p.getByTestId("nm-hand-" + v.hand[0]).click(); };
    } else if (sp === "SORT" && v.queue.length > 1) {
      plan = async () => { for (const q of [...v.queue].reverse()) await p.getByTestId("nm-q-" + q.who).click(); };
    }
    if (!plan) continue;
    await p.getByTestId("nm-sp-" + sp).first().click();
    await shot(p, `${tag}-special-${sp.toLowerCase()}`);
    await checkLayout(p, `${tag} 特殊牌 ${sp}`);
    await plan();
    await p.waitForTimeout(400);
    const after = (await snap(p)).view;
    if (after.rows.some((r: any) => r.stop)) {
      const btn = p.getByText(/撤掉第/).first();
      if (await btn.count()) await btn.click();
    }
    return true;
  }
  return false;
}

async function play(pages: Page[], tag: string, opts: Opts = {}) {
  let steps = 0, rounds = 0, chose = 0;
  const usedSpecials = new Set<string>();
  let lastKey = "", still = 0;
  while (steps++ < 4000) {
    let finished = false;
    let acted = false;
    for (const [k, p] of pages.entries()) {
      const s = await snap(p);
      const v = s?.view;
      if (!v) continue;
      if (v.phase === "FINISHED") { finished = true; break; }
      const myPending = v.phase === "CHOOSE_ROW" && v.pending?.who === v.me;
      if (v.phase === "SELECT" && v.myPick === null && v.hand.length) {
        if (k === 0 && v.trick === 3) { await shot(p, `${tag}-select`); }
        if (k === 0) await checkLayout(p, `${tag} 出牌`);
        const card = v.hand[(v.trick * 7 + k) % v.hand.length];
        await settle(p);
        await p.getByTestId("nm-hand-" + card).click();
        if (process.env.NM_DEBUG) console.log("hit", await p.evaluate(`(() => { const b = document.querySelector('[data-testid=nm-hand-${card}]'); const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width/2, r.top + r.height/2); return [e && e.className, e && e.closest('[data-testid]')?.getAttribute('data-testid'), document.querySelector('.nm-game')?.getAttribute('data-phase'), document.querySelector('.nm-modal, [role=dialog]')?.className]; })()`));
        if (process.env.NM_DEBUG) console.log("debug", tag, k, v.round, v.trick, card, await p.evaluate(`[document.querySelector('[aria-pressed=true]')?.getAttribute('data-testid'), document.querySelector('[data-testid=nm-hand-${card}]')?.disabled, document.querySelector('.nm-game')?.className]`));
        const flip = p.getByTestId("nm-flip");
        if (v.options.variant === "flip" && v.trick === 2 && (await flip.count())) { await flip.click(); await shot(p, `${tag}-flip`); }
        if (k === 0 && v.trick === 2) { await shot(p, `${tag}-selected`); await checkLayout(p, `${tag} 选中手牌`); }
        await p.getByTestId("nm-play").click();
        await waitVersion(p, s.version);
        acted = true;
      } else if (v.phase === "DRAFT" && v.draft?.turn === v.me) {
        if (k === 0 && v.hand.length === 1) { await shot(p, `${tag}-draft`); await checkLayout(p, `${tag} 挑牌`); }
        const pool = v.draft.pool as number[];
        const card = pool[(v.hand.length * 5 + k) % pool.length];
        await settle(p);
        await p.getByTestId("nm-draft-" + card).click();
        if (k === 0 && v.hand.length === 2) { await shot(p, `${tag}-draft-selected`); await checkLayout(p, `${tag} 挑牌选中`); }
        await p.getByTestId("nm-draft-go").click();
        await waitVersion(p, s.version);
        acted = true;
      } else if (v.phase === "PASS" && v.myPass === null) {
        if (k === 0) { await shot(p, `${tag}-pass`); await checkLayout(p, `${tag} 传牌`); }
        await p.getByTestId("nm-hand-" + v.hand[0]).click();
        await p.getByTestId("nm-pass").click();
        await waitVersion(p, s.version);
        acted = true;
      } else if (myPending) {
        chose++;
        await shot(p, `${tag}-choose-row`);
        await checkLayout(p, `${tag} 选排`);
        const rows = v.rows.map((r: any, i: number) => [r.cards.length, i]).filter((x: number[]) => !v.rows[x[1]].stop);
        await p.getByTestId("nm-row-" + rows[0][1]).click();
        acted = true;
      } else if (v.phase === "ROUND_END" && !v.players[v.me].ready) {
        const btn = p.getByTestId("nm-continue");
        if (await btn.isVisible()) {
          if (k === 0) { rounds++; await shot(p, `${tag}-round-end`); await checkLayout(p, `${tag} 轮结算`); }
          await btn.click();
          acted = true;
        }
      } else if (v.phase === "PLACE" && v.coop && k === 0) {
        if (opts.special && v.coop.faceUp.length && usedSpecials.size < 8) {
          const before = v.coop.faceUp.join();
          if (await trySpecial(p, v, tag)) {
            const after = (await snap(p)).view;
            if (after.coop && after.coop.stackCount + after.coop.faceUp.length < v.coop.stackCount + v.coop.faceUp.length) for (const x of before.split(",")) if (!after.coop.faceUp.includes(x)) usedSpecials.add(x);
            acted = true;
            continue;
          }
        }
        if (v.trick === 2) await shot(p, `${tag}-place`);
        await checkLayout(p, `${tag} 放牌`);
        await p.getByTestId("nm-next").click();
        acted = true;
      }
      if (acted) await p.waitForTimeout(80);
    }
    if (finished) break;
    if (!acted) {
      const key = JSON.stringify((await snap(pages[0]))?.version);
      still = key === lastKey ? still + 1 : 0;
      lastKey = key;
      assert.ok(still < 240, `${tag} 卡住超过 60 秒`);
      await pages[0].waitForTimeout(250);
    }
  }
  for (const p of pages) await p.getByTestId("nm-final").waitFor({ timeout: 20000 });
  await shot(pages[0], `${tag}-final`);
  for (const p of pages) await checkLayout(p, `${tag} 结算页`);
  return { rounds, chose, specials: [...usedSpecials] };
}

async function room(variant: string, setup: (host: Page) => Promise<void>, bots: number, seconds: "30" | "0" = "0") {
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
  await a.getByTestId("nm-seconds-" + seconds).click();
  for (let i = 0; i < bots; i++) await a.getByTestId("nm-add-bot").click();
  await setup(a);
  await a.waitForTimeout(300);
  return { a, b };
}
const setEnd = (kind: "rounds" | "score", value: string) => async (h: Page) => {
  await h.getByTestId(kind === "rounds" ? "nm-end-rounds" : "nm-end-score").click();
  await h.getByTestId("nm-end-value").fill(value);
  await h.getByTestId("nm-end-value").blur();
};
const start = async (a: Page, b: Page) => {
  await a.getByTestId("nm-start").click();
  await a.getByTestId("nm-game").waitFor();
  await b.getByTestId("nm-game").waitFor();
};
const close = async (...ps: Page[]) => { for (const p of ps) await p.context().close(); };

const scenarios: Record<string, () => Promise<void>> = {
  async classic66() {
    const { a, b } = await room("classic", async () => {}, 2);
    await shot(a, "lobby"); await checkLayout(a, "大厅");
    await start(a, b);
    const r = await play([a, b], "classic66");
    const v = (await snap(a)).view;
    assert.ok(v.players.some((p: any) => p.total >= 66), "66 分应有人到 66");
    results.push(`经典 66 分 4 人：打了 ${v.round} 轮到结算，胜者 ${v.winners.map((i: number) => v.players[i].name).join("、")}（选排 ${r.chose} 次）`);
    await close(a, b);
  },
  async score30() {
    const { a, b } = await room("classic", setEnd("score", "30"), 1);
    await start(a, b);
    await play([a, b], "score30");
    const v = (await snap(a)).view;
    assert.ok(v.players.some((p: any) => p.total >= 30));
    results.push(`自定 30 分 3 人：打了 ${v.round} 轮到结算`);
    await close(a, b);
  },
  async rounds2() {
    const { a, b } = await room("classic", setEnd("rounds", "2"), 2);
    await start(a, b);
    const r = await play([a, b], "rounds2");
    const v = (await snap(a)).view;
    assert.equal(v.round, 2);
    results.push(`固定 2 轮 4 人：完成（轮间结算 ${r.rounds} 次）`);
    await a.getByTestId("nm-again").click();
    await a.getByTestId("nm-game").waitFor();
    await b.getByTestId("nm-game").waitFor();
    assert.equal((await snap(b)).match, 2);
    results.push("再来一局：两部手机都进入新一局");
    await close(a, b);
  },
  async tournament() {
    const { a, b } = await room("classic", async (h) => { await h.getByTestId("nm-end-tournament").click(); }, 2, "30");
    await start(a, b);
    await play([a, b], "tournament");
    const v = (await snap(a)).view;
    assert.equal(v.round, 3, "锦标赛应打满 3 轮");
    results.push(`锦标赛 4 人（限时 30 秒）：打满 3 轮到结算`);
    await close(a, b);
  },
  async coop2() {
    const { a, b } = await room("coop", async () => {}, 0);
    await start(a, b);
    const r = await play([a, b], "coop2", { special: true });
    const v = (await snap(a)).view;
    assert.ok(v.coop.result);
    results.push(`合作 2 人：全队 ${v.coop.result.team} 对水牛 ${v.coop.result.buffalo}，用过特殊牌 ${r.specials.join("、") || "无"}`);
    await close(a, b);
  },
  async coop3() {
    const { a, b } = await room("coop", async () => {}, 1);
    await start(a, b);
    const r = await play([a, b], "coop3", { special: true });
    const v = (await snap(a)).view;
    assert.ok(v.coop.result);
    results.push(`合作 3 人：全队 ${v.coop.result.team} 对水牛 ${v.coop.result.buffalo}，用过特殊牌 ${r.specials.join("、") || "无"}`);
    await close(a, b);
  },
};
// 出牌手势：往上拖一小段松手会放回去，拖过线松手直接打出；选中后再点一次也打出
scenarios.drag = async () => {
  const { a, b } = await room("classic", setEnd("rounds", "1"), 1);
  await start(a, b);
  const drag = async (card: number, dy: number) => {
    const r = (await a.getByTestId("nm-hand-" + card).boundingBox())!;
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    await a.mouse.move(x, y);
    await a.mouse.down();
    for (let i = 1; i <= 8; i++) { await a.mouse.move(x, y - (dy * i) / 8); await a.waitForTimeout(30); }
    await a.waitForTimeout(150);
    await a.mouse.up();
  };
  await settle(a);
  let v = (await snap(a)).view;
  await drag(v.hand[0], 14);
  await a.waitForTimeout(400);
  assert.equal((await snap(a)).view.myPick, null, "只拖一点点不该出牌");
  await drag(v.hand[1], SIZE.height * 0.4);
  await a.waitForFunction((c) => JSON.parse((window as any).render_game_to_text()).view.myPick === c, v.hand[1], { timeout: 5000 });
  await settle(a);
  await a.getByTestId("nm-hand-" + v.hand[2]).click();
  await a.waitForTimeout(300);
  await a.getByTestId("nm-hand-" + v.hand[2]).click();
  await a.waitForFunction((c) => JSON.parse((window as any).render_game_to_text()).view.myPick === c, v.hand[2], { timeout: 5000 });
  results.push("手势：短拖放回、拖过线打出、选中再点一次改出");
  await close(a, b);
};
// 派对房：房主建派对房、客人用房号进，选牛头王开局，打完回到派对房结算，再「换一款」回派对房大厅
scenarios.party = async () => {
  const a = await phone();
  const b = await phone();
  await a.goto(base + "/?party=new");
  await a.locator(".party-lobby").waitFor();
  const code = new URL(a.url()).searchParams.get("party")!;
  await b.goto(base + "/?party=" + code);
  await b.locator(".party-lobby").waitFor();
  await a.locator('.party-games button[data-game="nm"]').click();
  await a.locator(".party-detail .party-start-button").click();
  for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 15000 }).catch(() => {});
  await a.getByTestId("nm-lobby").waitFor({ timeout: 20000 });
  await b.getByTestId("nm-lobby").waitFor({ timeout: 20000 });
  await shot(a, "party-host-lobby"); await shot(b, "party-guest-lobby");
  await checkLayout(a, "房间 房主大厅"); await checkLayout(b, "房间 客人大厅");
  await setEnd("rounds", "1")(a);
  await a.waitForTimeout(300);
  await a.getByTestId("nm-start").click();
  await a.getByTestId("nm-game").waitFor({ timeout: 20000 });
  await b.getByTestId("nm-game").waitFor({ timeout: 20000 });
  await shot(a, "party-host-game"); await shot(b, "party-guest-game");
  await checkLayout(a, "房间 房主"); await checkLayout(b, "房间 客人");
  // 客人刷新后回到原座位
  await b.reload();
  await b.getByRole("button", { name: "我看懂了" }).click({ timeout: 8000 }).catch(() => {});
  await b.getByTestId("nm-game").waitFor({ timeout: 20000 });
  const v = (await snap(b)).view;
  assert.equal(v.players[v.me].name !== undefined, true);
  const r = await play([a, b], "party");
  for (const p of [a, b]) await p.locator(".party-result").waitFor({ timeout: 30000 });
  await shot(a, "party-host-result"); await shot(b, "party-guest-result");
  await b.locator(".party-result").getByText("这局结束了").click();
  await shot(b, "party-guest-result-open");
  await b.getByRole("button", { name: "换一款", exact: true }).click();
  await a.locator(".party-lobby").waitFor({ timeout: 15000 });
  await b.locator(".party-lobby").waitFor({ timeout: 15000 });
  results.push(`房间 2 人：进入、刷新回座位、打完 ${(await snap(a))?.view?.round ?? "?"} 轮到结算（选排 ${r.chose} 次）、回房间结算、换一款回大厅`);
  await close(a, b);
};
for (const variant of ["mountain", "cow", "oddeven", "pass", "varlen", "flip", "expert", "luggage"]) {
  scenarios[variant] = async () => {
    const { a, b } = await room(variant, setEnd("rounds", "1"), 1);
    await start(a, b);
    if (variant === "luggage") {
      const v0 = (await snap(a)).view;
      assert.notEqual(v0.luggage, null, "行李箱没发到任何人");
      await a.getByTestId("nm-luggage").first().waitFor({ timeout: 8000 });
    }
    const r = await play([a, b], variant);
    const fin = (await snap(a)).view;
    assert.equal(fin.phase, "FINISHED");
    if (variant === "luggage") {
      const h = fin.luggage;
      const extra = fin.players.map((p: any, i: number) => p.total - p.rounds.reduce((x: number, y: number) => x + y, 0));
      assert.ok(extra.every((x: number) => x === 0), "总分与每轮不符");
      assert.ok(fin.players[h].rounds[0] >= 10, "行李箱持有者本轮应至少 10");
    }
    results.push(`${variant}：1 轮到结算（选排 ${r.chose} 次）`);
    await close(a, b);
  };
}

try {
  const names = ONLY ?? (VP === "portrait" ? Object.keys(scenarios) : VP === "small" ? ["rounds2", "coop3", "varlen", "party", "drag"] : ["rounds2", "coop3", "cow", "flip", "drag"]);
  for (const n of names) await scenarios[n]();
  console.log(`尺寸 ${VP} ${SIZE.width}×${SIZE.height}`);
  console.log(results.map((x) => "✓ " + x).join("\n"));
  console.log(`遮挡/出界/溢出问题：${layout.size}`);
  for (const l of layout) console.log("  ✗ " + l);
  console.log(`控制台报错：${errors.length}`);
  for (const e of errors.slice(0, 20)) console.log("  ✗ " + e);
  assert.equal(layout.size, 0, "有遮挡问题");
  assert.deepEqual(errors, [], "控制台报错");
} catch (e) {
  mkdirSync("docs/6-nimmt/screens/fail", { recursive: true });
  for (const [i, p] of allPages.entries()) await p.screenshot({ path: `docs/6-nimmt/screens/fail/${VP}-${i}.png` }).catch(() => {});
  console.log(results.map((x) => "✓ " + x).join("\n"));
  for (const l of layout) console.log("  ✗ " + l);
  console.error("错误：", errors.slice(0, 20));
  throw e;
} finally {
  await browser.close();
  server.kill();
}
