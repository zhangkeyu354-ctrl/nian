// 离线版实测（npm run build 之后 npm run verify:offline [代号,…]）：
// 下载好素材就把服务器关掉、断网，再逐款开桌、加电脑、开局、乱点，中途刷新一次，看对局还在不在、往不往前走、有没有缺图缺声音。
// OFF_SHARD=1/2 只测其中一份。截图在 OFF_OUT（默认 /tmp/offline-shots）。OFF_MS=12000 每款乱点多久；OFF_WORKERS=3 同时测几款。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium, type Page } from "playwright";

const root = resolve(import.meta.dirname, ".."), env = process.env, port = Number(env.PORT ?? 3466), base = `http://127.0.0.1:${port}`;
const out = env.OFF_OUT ?? join(tmpdir(), "offline-shots"), ms = Number(env.OFF_MS ?? 12_000), tmp = mkdtempSync(join(tmpdir(), "offline-")); mkdirSync(out, { recursive: true });
const all = Object.keys(JSON.parse(readFileSync(join(root, "dist/web/offline/files.json"), "utf8")).games), shard = env.OFF_SHARD?.split("/").map(Number), games = (process.argv[2]?.split(",") ?? all).filter((_, i) => !shard || i % shard[1] === shard[0] - 1);
const wait = (n: number) => new Promise(r => setTimeout(r, n));
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { cwd: root, stdio: "ignore", env: { ...env, PORT: String(port), HOST: "127.0.0.1", ASSET_CDN_BASE: "off", DBD_DATA_DIR: join(tmp, "rooms") } });
for (let i = 0; !await fetch(base + "/api/health?lite=1").then(r => r.ok, () => false); i++) { if (i > 100) throw Error("服务器没起来"); await wait(300); }
const ctx = await chromium.launchPersistentContext(join(tmp, "profile"), { ...(process.platform === "win32" && !env.PW_CHROME ? {} : { executablePath: env.PW_CHROME ?? (env.CI ? undefined : "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome") }), viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await ctx.addInitScript("window.__name = f => f; try { localStorage['zl:nickname'] ||= '小明' } catch {}");
const hall = await ctx.newPage(); await hall.goto(base + "/offline/"); await hall.getByRole("button", { name: /下载全部游戏/ }).click();
await hall.getByText("都存好了").waitFor({ timeout: 180_000 }); await hall.screenshot({ path: join(out, "大厅.png") });
server.kill("SIGKILL"); await ctx.setOffline(true);

const room = (p: Page, g: string) => p.evaluate(g => { const code = new URLSearchParams(location.search).get("room"), raw = code && localStorage.getItem(`off:f:/rooms/${g}/${code.toUpperCase()}.json`); return raw ? raw.slice(raw.indexOf("|") + 1) : ""; }, g).catch(() => "");
const START = /^(开始|开局|开赛|开演|发牌)|开始游戏|开始这局|^开始|下地干活|开门迎客|开张|^开掷/, BOT = /(加|添).{0,6}(电脑|人机|机器人|练习搭档)|(电脑|人机).{0,2}[+＋]|[+＋] ?(电脑|人机)/, SEAT = /^(开一桌|创建房间|创建马戏房|开房间|创建普通房|创建私人房间|创建四人房间|登舰|加入冒险|开启牌桌|加入房间|加入|坐下|入座|进入房间|就这个名字|加入牌桌)/;
const NEVER = "退出|离开|返回|解散|大厅|移出|踢|移走|房间|结束(这|本)局|认输|复制|分享|合集|回到|重开|再来|^‹";
const press = async (p: Page, re: RegExp) => { for (const b of await p.locator("button:visible:not([disabled])").all()) { const t = ((await b.textContent().catch(() => "")) || (await b.getAttribute("aria-label").catch(() => "")) || "").trim(); if (re.test(t)) { await b.click({ timeout: 2000, force: true }).catch(() => {}); return t; } } return ""; };
let bad = 0;
async function one(g: string) {
  const p = await ctx.newPage(), err: string[] = [], t0 = Date.now(), log: string[] = [];
  p.on("pageerror", e => { if (!/ViewTransition|Transition was|^$/.test(e.message)) err.push("程序报错：" + String(e.stack ?? e).slice(0, 300)); }); p.on("console", m => { if (m.type() === "error" && !/Failed to load|manifest|navigator.vibrate|view-transition/.test(m.text())) err.push("控制台：" + m.text().slice(0, 240)); });
  p.on("response", r => { if (r.status() >= 400) err.push("缺文件：" + r.url().replace(base, "")); }); p.on("dialog", d => void d.accept());
  try {
    await p.goto(`${base}/offline/?game=${g}`); await wait(1500);
    const name = p.locator('input[placeholder*="名字"]:visible').first(); if (await name.count() && !await name.inputValue()) await name.fill("小明");
    for (let i = 0; i < 4 && !(await room(p, g)).includes("小明"); i++) { log.push(await press(p, SEAT)); await wait(900); }
    if (!(await room(p, g)).includes("小明")) err.push("没能坐下");
    for (let i = 0; i < 3; i++) { log.push(await press(p, BOT)); await wait(350); }
    await p.screenshot({ path: join(out, g + "-1-候场.png") });
        let on = false;
    const first = p.getByLabel(/先手玩家/); if (g === "pkm") await first.selectOption({ index: 1 }).catch(() => {}); // 宝可梦要先选谁先手
    for (let i = 0; i < 7 && !on; i++) {
      const was = (await room(p, g)).length, hit = await press(p, START); log.push(hit); await wait(1000); on = !!hit && (await room(p, g)).length > was + 60; // 开不了局：人不够或自己没准备
      if (!on) { log.push(await press(p, BOT)); await wait(300); log.push(await press(p, /^(我)?准备(好了)?$/)); await wait(500); }
    }
    if (!on) log.push("没看到开局");
    await wait(4000); await p.screenshot({ path: join(out, g + "-2-开局.png") });
    const seen = new Set<string>(), screens = new Set<string>(), play = async (ms: number) => {
      for (const end = Date.now() + ms; Date.now() < end;) {
        await p.evaluate(never => {
          const re = new RegExp(never), w = window as unknown as { hit?: Record<string, number> }, hit = (w.hit ??= {});
          const inner = [...document.querySelectorAll("iframe")].flatMap(f => [...f.contentDocument?.querySelectorAll<HTMLElement>("button") ?? []]); // 大富翁的棋盘是套在里面的另一个网页
          const list = [...document.querySelectorAll<HTMLElement>("#root button,#root [role=button],body > div button,#root [data-testid]"), ...inner].filter(b => { const r = b.getBoundingClientRect(); return !(b as HTMLButtonElement).disabled && r.width > 4 && r.height > 4 && !b.closest("[inert]") && (b.matches("button,[role=button]") || getComputedStyle(b).cursor === "pointer"); })
            .map(b => ({ b, n: (b.getAttribute("aria-label") || b.textContent || "?").trim().replace(/\d+/g, "#").slice(0, 16) })).filter(x => !re.test(x.n));
          if (!list.length) return; const ws = list.map(x => 1 / (1 + (hit[x.n] ?? 0))); let r = Math.random() * ws.reduce((a, b) => a + b, 0), k = 0; while ((r -= ws[k]) > 0 && k < ws.length - 1) k++;
          const { b, n } = list[k], q = b.getBoundingClientRect(), o = { bubbles: true, cancelable: true, clientX: q.x + q.width / 2, clientY: q.y + q.height / 2, pointerId: 1 }; hit[n] = (hit[n] ?? 0) + 1;
          for (const t of ["pointerdown", "pointerup"]) b.dispatchEvent(new PointerEvent(t, o)); b.dispatchEvent(new MouseEvent("click", o));
        }, NEVER).catch(() => {});
        await wait(120); seen.add((await room(p, g)).replace(/\d{12,}/g, "")); screens.add(await p.locator("#root").innerText().catch(() => ""));
      }
    };
    await play(ms); const steps = seen.size; if (steps < 3 && screens.size < 4) err.push(`对局没往前走（${steps} 步）`);
    const code = new URL(p.url()).searchParams.get("room"), size = (await room(p, g)).length;
    await p.reload(); await wait(2500); await p.screenshot({ path: join(out, g + "-3-重开.png") });
    if (new URL(p.url()).searchParams.get("room") !== code || (await room(p, g)).length < size * .5) err.push("重开后对局不见了");
    if (await p.locator("input:visible").count() && /昵称|名字/.test(await p.locator("body").innerText()) && /加入/.test(await p.locator("body").innerText())) err.push("重开后要重新入座");
    seen.clear(); for (let i = 0; i < 3 && seen.size < 2; i++) await play(ms / 3); const still = seen.size < 2; // 没有限时了，轮到自己时乱点没点中就会停着，只提醒去看截图
    if (await p.locator('[data-testid="crash-screen"]').count()) err.push("整页报错");
    console.log(`${err.length ? "✗" : "✓"} ${g}（${Math.round((Date.now() - t0) / 1000)} 秒，${steps} 步，存档 ${Math.round(size / 1024)} KB${still ? "，重开后停着，看截图是不是轮到自己" : ""}）${err.length ? "\n  点过：" + log.join(",") : ""}${[...new Set(err)].slice(0, 6).map(e => "\n  " + e).join("")}`);
  } catch (e) { err.push(String(e)); console.log(`✗ ${g} 没测完：${String(e).slice(0, 300)}`); }
  if (err.length) bad++; await p.close();
}
let next = 0; await Promise.all(Array.from({ length: Number(env.OFF_WORKERS ?? 3) }, async () => { while (next < games.length) await one(games[next++]); }));
// 切到后台：电脑要停手；很快回来接着打；离开久了会自己重开，对局和座位都在
if (games.includes("un")) {
  const p = await ctx.newPage(), hide = (v: boolean) => p.evaluate(v => { Object.defineProperty(document, "hidden", { value: v, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }, v), now = () => room(p, "un");
  await p.goto(`${base}/offline/?game=un`); await wait(1200); await press(p, SEAT); await wait(700); for (let i = 0; i < 4; i++) { await press(p, BOT); await wait(300); } await press(p, START); await wait(3500);
  const fail: string[] = []; await hide(true); await wait(300); const a = await now(); await wait(5000); if (await now() !== a) fail.push("切到后台后电脑还在出牌");
  await hide(false); await wait(500); const url = p.url(); await hide(true); await wait(9000); const gone = p.waitForNavigation({ timeout: 5000 }).then(() => true, () => false); await hide(false).catch(() => {}); if (!await gone) fail.push("离开久了回来没有重开");
  await wait(2500); if (p.url() !== url || !(await now()).includes("小明") || /加入房间/.test(await p.locator("body").innerText())) fail.push("回来后座位没了");
  await p.screenshot({ path: join(out, "后台回来.png") }); await p.goto(base + "/offline/"); await p.locator('[data-game="un"]').click(); await p.getByRole("button", { name: "接着上次那桌" }).click({ timeout: 5000 }).catch(() => fail.push("大厅里没有「接着上次那桌」")); await wait(2000); if (p.url() !== url) fail.push("接着打进了别的桌");
  if (fail.length) bad++; console.log(fail.length ? "✗ 切后台：" + fail.join("；") : "✓ 切后台、离开再回来、从大厅接着打");
}
await ctx.close(); rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `${games.length} 款里 ${bad} 款没通过` : `${games.length} 款断网都能玩`); process.exit(bad ? 1 : 0);
