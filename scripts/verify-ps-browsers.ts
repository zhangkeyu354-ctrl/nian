/**
 * 奥秘小队浏览器联机测试：两部手机（390×844）+ 两个人机，建房、加入、开局，全部用界面点击打完一整局
 * （含各种 ⚡ 效果的选项弹层、幸运/秘密/绝对选牌、轮结算、终局、再来一局）。截图写到 docs/presages/screens/。
 * 用法：先 `npm run build`，再 PS_ALLOW_FIXED_SEED=1 PORT=3312 npm run server，然后 BASE=http://localhost:3312 npx tsx scripts/verify-ps-browsers.ts
 */
import { chromium, type Page } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE ?? "http://localhost:3312";
const OUT = process.env.OUT ?? "docs/presages/screens";
mkdirSync(OUT, { recursive: true });
const shots = new Set<string>();
async function shot(p: Page, name: string) {
  if (shots.has(name)) return;
  shots.add(name);
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${OUT}/${name}.png` });
}
const snap = (p: Page) => p.evaluate(() => JSON.parse((window as any).render_game_to_text() ?? "null"));

const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const ctx = () => browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const a = await (await ctx()).newPage();
const b = await (await ctx()).newPage();
const errors: string[] = [];
for (const p of [a, b]) p.on("pageerror", (e) => errors.push(e.message));

const party = process.env.PS_PARTY === "1";
if (party) {
  await a.goto(BASE + "/?party=new");
  await a.locator(".party-lobby").waitFor();
  await b.goto(a.url());
  await b.locator(".party-lobby").waitFor();
  await a.locator('[data-game="ps"]').click();
  await a.getByLabel("用人机补位").check();
  await a.getByRole("button", { name: "带大家进入游戏" }).click();
  for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click();
} else {
await a.goto(BASE + "/?game=ps");
await shot(a, "00-entry");
await a.getByTestId("ps-name").fill("小星");
await a.getByTestId("ps-create").click();
await a.getByTestId("ps-room-code").waitFor();
const code = (await a.getByTestId("ps-room-code").textContent())!.trim();
await b.goto(BASE + "/?game=ps&room=" + code);
await b.getByTestId("ps-name").fill("小月");
await b.getByTestId("ps-claim").click();
await a.getByTestId("ps-add-bot").click();
await a.waitForTimeout(300);
await a.getByTestId("ps-add-bot").click();
await b.getByTestId("ps-ready").click();
await a.getByTestId("ps-ready").click();
}
await shot(a, "01-lobby");
await a.getByTestId("ps-start").click();
for (const p of [a, b]) {
  await p.getByTestId("ps-teams").waitFor();
  if (p === a) await shot(a, "02-teams");
  await p.getByTestId("ps-teams-ok").click();
}
await a.getByTestId("ps-table").waitFor();
await shot(a, "03-start");

const seen = new Set<string>();
let steps = 0;
let rounds = 0;
async function act(p: Page) {
  const s = await snap(p);
  const v = s?.view;
  if (!v) return false;
  if (v.phase === "ROUND_END") {
    if (p !== a) return false;
    await shot(a, "08-round-end");
    await a.getByTestId("ps-next-round").click();
    rounds++;
    return true;
  }
  const t = v.task;
  if (!t || v.phase !== "PLAY") return false;
  const card = t.legal[Math.floor(Math.random() * t.legal.length)];
  await p.getByTestId("ps-card-" + card).click();
  if (t.kind === "SECRET" || t.kind === "ABSOLUTE" || t.kind === "CHANCE") {
    seen.add("pick-" + t.kind);
    await shot(p, "06-pick-" + t.kind.toLowerCase());
    await p.getByTestId("ps-pick-confirm").click();
    return true;
  }
  try { await p.getByTestId("ps-confirm").waitFor({ timeout: 4000 }); }
  catch (error) {
    const current = (await snap(p))?.view;
    await p.screenshot({ path: `${OUT}/confirm-failure.png` });
    throw Error(`round=${v.round} turn=${v.turnNo} card=${card} task=${t.kind}; current=${current?.round}/${current?.turnNo}/${current?.task?.kind}; selected=${await p.locator('.ps-hand .sel').count()}`, { cause: error });
  }
  if (await p.getByTestId("ps-law-low").count()) await p.getByTestId(Math.random() < 0.5 ? "ps-law-low" : "ps-law-high").click();
  if (await p.getByTestId("ps-secret-see").count()) await p.getByTestId("ps-secret-see").click();
  const targets = p.locator("[data-testid^=ps-target-]");
  if (await targets.count()) await targets.first().click();
  const picks = p.locator(".ps-sheet [data-testid^=ps-pick-]");
  if (await picks.count()) await picks.first().click();
  if ([15, 21, 23, 24, 28, 29].includes(card) || card >= 30) {
    seen.add("now-" + card);
    await shot(p, "05-effect-" + card);
  }
  if (!shots.has("04-hand")) await shot(p, "04-hand");
  await p.getByTestId("ps-confirm").click();
  try {
    await p.getByTestId("ps-confirm").waitFor({ state: "hidden", timeout: 4000 });
  } catch (error) {
    const message = await p.locator(".ps-err").allTextContents();
    await p.screenshot({ path: `${OUT}/play-rejected.png` });
    throw Error(`出牌失败 card=${card} kind=${t.kind} round=${v.round} turn=${v.turnNo}: ${message.join(", ")}`, { cause: error });
  }
  if (t.kind !== "PLAY") seen.add("task-" + t.kind);
  return true;
}
while (steps++ < 900) {
  const s = await snap(a);
  if (s?.view?.phase === "FINISHED") break;
  const did = (await act(a)) || (await act(b));
  if (!did) await a.waitForTimeout(400);
  else await a.waitForTimeout(250);
  if (steps === 40) await shot(a, "07-midgame");
}
await a.getByTestId("ps-finished").waitFor({ timeout: 20000 });
await shot(a, "09-finished");
await shot(b, "09-finished-b");
await a.getByTestId("ps-rematch").click();
await a.getByTestId("ps-ready").waitFor();
await shot(a, "10-rematch-lobby");
console.log(JSON.stringify({ steps, rounds, seen: [...seen].sort(), errors }, null, 1));
await browser.close();
if (errors.length) process.exit(1);
