// 像玩家一样打开每款游戏，真的开一局，再做两件事（npm run verify:play）：
//  1. 断线演练：一个人掉线再回来；全桌掉线再陆续回来。人不能多、座位和对局不能丢、电脑不能抢着替人走。
//  2. 自动乱点：每部手机把看得见的按钮乱点一阵，点过少的优先。整页报错、程序报错都算不通过。
// 没真正开局也算不通过（问服务器，不看画面），免得「没测到」被当成「测过了」。
// 用法：npm run build，然后 npx tsx scripts/verify-play.mts [游戏代号,…]；不写代号就是全部游戏。服务器自己会起、会关。
//   PLAY_MS=25000 每款乱点多久；PLAY_WORKERS=2 同时测几款；PLAY_SHARD=1/4 只跑其中一份；PLAY_SEED=1 换一种乱点顺序；PLAY_SKIP=drill|monkey 不做其中一样；PLAY_DRILLS=1 全桌掉线演练几次；PLAY_AWAY=50 每次掉线几秒
// 截图在 PLAY_OUT（默认系统临时目录）：<代号>-开局-<第几部手机>.png、<代号>-乱点后-….png。第 1 部 390×844，第 2 部 360×640。交付前要打开看，看不看得懂脚本判断不了。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium, type Page } from "playwright";
import { listGames, openTable, quiet, SIZES, wait, type Table } from "./lib/party-tables.mts";

const root = resolve(import.meta.dirname, ".."), env = process.env;
const ms = Number(env.PLAY_MS ?? 25_000), workers = Number(env.PLAY_WORKERS ?? 2), seed0 = Number(env.PLAY_SEED ?? 1);
const out = env.PLAY_OUT ?? mkdtempSync(join(tmpdir(), "play-shots-")); mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "play-data-"));
const port = Number(env.PORT) || await new Promise<number>(r => { const s = createServer().listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => r(p)); }); });
const base = `http://127.0.0.1:${port}`;
let log = "";
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { cwd: root, stdio: ["ignore", "pipe", "pipe"], env: { ...env, PORT: String(port), HOST: "127.0.0.1", DBD_DATA_DIR: join(data, "rooms"), DBD_PLAY_CHECK: "1" } });
server.stdout.on("data", d => { log += d; }); server.stderr.on("data", d => { log += d; });
for (let i = 0; ; i++) { if (await quiet(fetch(base + "/api/health?lite=1").then(r => { if (!r.ok) throw r; }))) break; if (i > 200 || server.exitCode !== null) throw Error("服务器没起来\n" + log); await wait(300); }

/** 直接问服务器这张牌桌的情况：没开局 / 在打 / 打完，以及完整局面 */
const peek = async (code: string) => await (await fetch(`${base}/api/play-check?room=${code}`)).json() as { state: "none" | "wait" | "play" | "over"; table?: unknown };
const codeOf = (p: Page) => new URL(p.url()).searchParams.get("room") ?? "";
const members = async (p: Page) => Number((await p.locator(".party-people-toggle").first().getAttribute("aria-label", { timeout: 8000 }).catch(() => null))?.split("/")[1] ?? -1);
const crashed = (p: Page) => p.locator('[data-testid="crash-screen"]').count();
const rng = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const NEVER = /退出|离开|返回|解散|大厅|移出|踢|移走|刷新|登录|房间|结束(这|本)局|结束游戏|认输|复制|分享|举报|^‹/;
async function monkey(p: Page, who: string, rand: () => number, bad: string[], shot: string) {
  const end = Date.now() + ms, seen: Record<string, number> = {}, last: string[] = [];
  while (Date.now() < end) {
    if (await crashed(p)) {
      bad.push(`${who} 点「${last.slice(-4).join("」→「")}」后整页报错：${(await p.locator('[data-testid="crash-screen"]').innerText()).replace(/\s+/g, " ").slice(0, 260)}`);
      await p.screenshot({ path: shot }); break;
    }
    const name = await p.evaluate(({ seen, never, r1, r2 }) => {
      const re = new RegExp(never), outer = document.querySelector(".party-game-frame"); if (!outer) return "";
      // 大富翁的棋盘是另一个网页套在里面的
      const inner = [...outer.querySelectorAll("iframe")].flatMap(f => f.contentDocument?.body ?? []), find = <E extends HTMLElement>(q: string) => [outer, ...inner].flatMap(x => [...x.querySelectorAll<E>(q)]);
      for (const i of find<HTMLInputElement | HTMLTextAreaElement>("input[type=text],input:not([type]),textarea")) if (!i.value && !i.disabled) { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i), "value")!.set!.call(i, ["苹果", "月亮船", "蓝色"][Math.floor(r2 * 3)]); i.dispatchEvent(new Event("input", { bubbles: true })); }
      const all = [...find<HTMLElement>("button,[role=button],summary,[data-testid]")].filter(b => {
        if (!b.matches("button,[role=button],summary") && getComputedStyle(b).cursor !== "pointer") return false;
        const r = b.getBoundingClientRect(); return !(b as HTMLButtonElement).disabled && r.width > 4 && r.height > 4 && !b.closest("[inert]");
      }).map(b => ({ b, n: (b.getAttribute("aria-label") || b.textContent || b.className || "").toString().trim().replace(/\s+/g, " ").replace(/\d+/g, "#").slice(0, 18) || "?" })).filter(x => !re.test(x.n));
      if (!all.length) return "";
      const w = all.map(x => (1 / (1 + (seen[x.n] ?? 0))) ** 2); let r = r1 * w.reduce((a, b) => a + b, 0), k = 0; while ((r -= w[k]) > 0 && k < w.length - 1) k++;
      const { b, n } = all[k], q = b.getBoundingClientRect(), o = { bubbles: true, cancelable: true, clientX: q.x + q.width / 2, clientY: q.y + q.height / 2, pointerId: 1 };
      b.dispatchEvent(new PointerEvent("pointerdown", o)); b.dispatchEvent(new PointerEvent("pointerup", o)); b.dispatchEvent(new MouseEvent("click", o)); return n; // 图形按钮（svg）没有 click()
    }, { seen, never: NEVER.source, r1: rand(), r2: rand() }).catch((e) => { if (/navigat|destroyed|detached/i.test(String(e))) return ""; throw e; });
    if (name) { last.push(name); seen[name] = (seen[name] ?? 0) + 1; }
    await p.waitForTimeout(130);
  }
  return Object.keys(seen).length;
}

/** 两份局面第一处不一样在哪，方便去代码里找 */
function diff(a: unknown, b: unknown, at = ""): string {
  if (a && b && typeof a === "object" && typeof b === "object") { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = diff((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], at ? at + "." + k : k); if (d) return d; } return ""; }
  return a === b ? "" : `${at}：${JSON.stringify(a)?.slice(0, 40)} → ${JSON.stringify(b)?.slice(0, 40)}`;
}
async function drill(t: Table, bad: string[], note: string[]) {
  const all = [t.host, ...t.guests], urls = all.map(p => p.url()), code = codeOf(t.host), n = await members(t.host);
  const back = (i: number) => all[i].goto(urls[i], { waitUntil: "domcontentloaded" });
  const check = async (step: string) => {
    await wait(1500);
    for (const [i, p] of all.entries()) {
      const who = i ? `客人${i}` : "房主";
      if (!await quiet(p.locator(".party-game").waitFor({ state: "attached", timeout: 10_000 }))) bad.push(`${step}：${who}没回到牌桌`);
      else if (codeOf(p) !== code) bad.push(`${step}：${who}进了别的房间`);
      if (await crashed(p)) bad.push(`${step}：${who}整页报错`);
    }
    const now = await members(t.host); if (now !== n) bad.push(`${step}：人数从 ${n} 变成 ${now}`);
    if (!["play", "over"].includes((await peek(code)).state)) bad.push(`${step}：对局没了`);
  };
  const last = all.length - 1;
  await all[last].goto("about:blank"); await wait(3000); await back(last); await check("一人掉线回来");
  const strip = (v: unknown) => JSON.stringify(v, (k, x) => typeof x === "number" && x > 1e12 || /updatedAt|version|seen|live|online|away|socket|deadline|ends|timer|remain|left|connected|^seq$/i.test(k) ? undefined : x);
  // 全桌一起掉线（没网、都切去看消息）默认 50 秒，再一个一个回来：比各游戏「掉线多久电脑代走」的时限长，先回来的人不能害后回来的人被代走。
  // 没人时倒计时照走的游戏，也可能碰巧在大家回来那几秒到点，看着一样。所以发现一次后，换个离开时间、两种先后再各来一次：真的抢着代走还会再出现，碰巧的不会
  // 不知道现在轮到谁，所以查一两款时正着、倒着各回来一次；查全部时只来一次，省时间
  let first = "", total = rounds;
  for (let round = 0; round < total; round++) {
    const before = strip((await peek(code)).table), order = all.map((_, i) => i); if ((round + seed0) % 2 === 0) order.reverse();
    await Promise.all(all.map(p => p.goto("about:blank"))); await wait(away + (first ? (round - total + 3) * 11_000 : 0));
    // 没人在时倒计时照走的游戏，局面本来就会一直往前，只写出来不算错；没人在时停着、有人一回来立刻就走，才是抢着代走。掉线太短时分不清（倒计时可能正好走到），不判
    const empty = strip((await peek(code)).table); if (empty !== before) note.push("全桌掉线时倒计时照走：" + diff(JSON.parse(before), JSON.parse(empty)));
    for (const [k, i] of order.entries()) { await back(i); if (k < last) await wait(Math.min(3500, 7000 / last)); }
    await check("全桌掉线陆续回来");
    const now = strip((await peek(code)).table);
    if (away >= 40_000 && now !== empty && empty === before) {
      const what = "全桌掉线，先回来一个人，后回来的就被抢着代走了（" + diff(JSON.parse(empty), JSON.parse(now)) + "）";
      if (first) { bad.push(what); break; }
      first = what; total = round + 3;
    }
  }
  if (first && !bad.some(b => b.startsWith("全桌掉线，先回来"))) note.push("有一次像被代走，再试两次没有重现，当作倒计时碰巧到点：" + first);
}

const browser = await chromium.launch(process.platform === "win32" && !env.PW_CHROME ? {} : { executablePath: env.PW_CHROME ?? (env.CI ? undefined : "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome") });
let games = process.argv[2]?.split(",").filter(Boolean); if (!games?.length) games = await listGames(browser, base);
if (env.PLAY_SHARD) { const [i, n] = env.PLAY_SHARD.split("/").map(Number); games = games.filter((_, k) => k % n === i - 1); }
const failed: string[] = [], away = Number(env.PLAY_AWAY ?? 50) * 1000, rounds = Number(env.PLAY_DRILLS ?? (games.length <= 3 ? 2 : 1)); let next = 0;
/** 电脑忙时页面开得慢，可能没开起来：这种最后单独重来一次。报错、断线演练没过的不重来 */
const again: string[] = [];
async function one(game: string, retry = true) {
  const bad: string[] = [], note: string[] = [], t0 = Date.now(); let kinds: number[] = [], t: Table | null = null;
  try {
    t = await openTable(browser, base, game, { bots: false, sizes: SIZES });
    const all = [t.host, ...t.guests], who = (i: number) => (i ? `客人${i}` : "房主"), code = codeOf(t.host);
    const on = async () => ["play", "over"].includes((await peek(code)).state);
    let started = await on(); for (let k = 0; k < 24 && !started; k++) { if (k % 8 === 7) await t.press?.(); await wait(500); started = await on(); }
    await Promise.all(all.map((p, i) => p.screenshot({ path: join(out, `${game}-开局-${i + 1}.png`) })));
    if (!started) bad.push("没能真正开局，后面都没测到");
    else {
      if (env.PLAY_SKIP !== "drill") await drill(t, bad, note);
      if (env.PLAY_SKIP !== "monkey") {
        kinds = await Promise.all(all.map((p, i) => monkey(p, who(i), rng(seed0 * 1000 + i), bad, join(out, `${game}-报错-${i + 1}.png`))));
        if (Math.max(...kinds) < 4) bad.push(`只点到 ${Math.max(...kinds)} 种按钮，等于没测`);
      }
      await Promise.all(all.map((p, i) => p.screenshot({ path: join(out, `${game}-乱点后-${i + 1}.png`) })));
    }
    // 换画面动画被下一次点击打断，浏览器会报一条，玩家看不出来
    for (const e of new Set(t.errors)) if (!/ViewTransition|Transition was aborted/.test(e)) bad.push("程序报错：" + e);
  } catch (e) { bad.push("没测完：" + String(e).split("\n").slice(0, 3).join(" | ")); if (t) await quiet(t.host.screenshot({ path: join(out, `${game}-没测完.png`) })); }
  const slow = retry && bad.length > 0 && bad.every(b => /^没能真正开局|^没测完/.test(b)); if (slow) again.push(game); else if (bad.length) failed.push(game);
  console.log(`${slow ? "…等下单独重来" : bad.length ? "✗" : "✓"} ${game} ${Math.round((Date.now() - t0) / 1000)} 秒，点到按钮 ${kinds.join("/") || 0} 种${note.length ? "（" + note.join("；") + "）" : ""}${[...new Set(bad)].map(b => "\n    " + b).join("")}`);
  // 写成 GitHub 的标注：运行页上直接看得到是哪款、为什么，不用登录翻日志
  if (env.CI && bad.length && !slow) console.log(`::error title=${game} 没通过::${[...new Set(bad)].join(" ｜ ").replace(/%/g, "%25").replace(/\r?\n/g, " ").slice(0, 900)}`);
  if (t) await Promise.all([t.host, ...t.guests].map(p => quiet(p.context().close())));
}
await Promise.all(Array.from({ length: Math.min(workers, games.length) }, async () => { while (next < games!.length) await one(games![next++]); }));
for (const g of again) await one(g, false);
await browser.close();
if (server.exitCode !== null || server.signalCode) { failed.push("服务器中途自己退出了"); console.log("✗ 服务器中途自己退出了\n" + log.slice(-3000)); }
else { server.kill("SIGTERM"); await new Promise(r => server.once("exit", r)); }
rmSync(data, { recursive: true, force: true });
console.log(failed.length ? `\n${games.length} 款里 ${failed.length} 款没通过：${failed.join("、")}` : `\n${games.length} 款全部通过`); console.log("截图：" + out);
process.exit(failed.length ? 1 : 0);
