// 看某个局面长什么样：电脑先替大家走若干步，存成房间文件，再打开网页截图。先 vite build。
//   npx tsx scripts/ed-stage/look.ts 输出目录 尺寸 场面…    关前面加 T 是故事模式，步数写 L 停在候场。场面写成 关:难度:人数:步数[:点什么…]，点的东西用 + 连，写 data-testid 或文字
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { apply, feats, newTale, setup, TALE, SEATS, waiting, type Level, type Stage, type State, type Tale } from "../../packages/eternal-decks/src/engine.ts";
import { rank } from "../../packages/eternal-decks/src/bot.ts";
import { ED_DEFAULT } from "../../packages/eternal-decks/src/protocol.ts";
const [out, size, ...scenes] = process.argv.slice(2), [W, H] = size.split("x").map(Number), data = mkdtempSync(join(tmpdir(), "ed-look-")), PORT = 7900 + Math.floor(Math.random() * 900), base = `http://127.0.0.1:${PORT}`, KIND = process.env.ED_ASK, MINE = process.env.ED_MINE !== "0"; mkdirSync(out, { recursive: true }); mkdirSync(join(data, "ed"));
let seed = Number(process.env.ED_SEED ?? 11); const rng = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
/** 故事打到一半的样子 */
function saga(stage: Stage, level: Level): Tale {
  const t = newTale(level), n = TALE.indexOf(stage); t.at = n; t.lost = process.env.ED_LOST ? 1 : 0; t.stars = n * 2; t.cat = n > 1 ? 1 : 0; for (let i = 0; i < n; i++) t.marks.push({ star: [4, 3, 4, 2][i], heart: 2 - i % 2, rare: i % 3, lost: i === 1 ? 1 : 0, total: [6, 4, 7, 4][i] });
  if (n) { t.golems.forEach((g, k) => { for (let i = 0; i < n; i++) if (i < 3 - k || i < 2) g.kept.push({ at: i, card: i === 2 ? { id: 0, k: "r", o: "B1" } : { id: 0, k: "n", c: (["R", "G", "Y"] as const)[k], n: [3, 7, 5][k], o: "x" } }); }); t.golems[0].dia = { draw2: 1, rand: n > 1 ? 2 : 1 }; t.golems[0].hex = ["col"]; t.golems[1].dia = { any: 1, river: n > 1 ? 2 : 0 }; t.golems[2].dia = { sweep: 1 }; if (n > 1) t.golems[2].hex = ["pick"]; } return t;
}
function grow(stage: Stage, level: Level, n: number, steps: number, tale?: Tale): State {
  let best: State | null = null; for (let t = 0; t < 60; t++) {
    const solo = n === 1, s = tale ? setup({ stage, level, n: 3, colors: ["R", "G", "Y", "B"], solo: { main: 0 }, tale: true }, rng, tale) : setup({ stage, level, n: solo ? 3 : n, colors: [...SEATS], ...(solo ? { solo: { main: 0 } } : {}), first: true, ...(stage === "A" ? { goal: 4 } : {}) }, rng);
    for (let i = 0; i < 400 && !s.result; i++) { const w = waiting(s)[0]; if (i >= steps && (!KIND ? (!MINE || solo || w === 0) && s.step !== "ask" : KIND === "over" ? false : s.step === "ask" && s.ask!.k === KIND && (w === 0 || solo))) return s; if (!best || i > steps / 2) best = structuredClone(s); const l = rank(s, w); let ok = false; for (const x of l) try { const c = structuredClone(s); apply(c, w, x.move, rng); Object.assign(s, c); for (const k of Object.keys(s)) if (!(k in c)) delete (s as unknown as Record<string, unknown>)[k]; ok = true; break; } catch { /* 换一步 */ } if (!ok) break; }
    if (KIND === "over" && s.result && (process.env.ED_WIN ? s.result.win : true)) return s;
  }
  console.log("没走到想要的场面，用最接近的"); return best!;
}
const CODES = ["AAAA", "BBBB", "CCCC", "DDDD", "EEEE", "FFFF", "GGGG", "HHHH", "JJJJ", "KKKK"], now = Date.now();
scenes.forEach((x, i) => { const [code, level, n, steps] = x.split(":"), told = code[0] === "T" && code.length > 1, stage = told ? code.slice(1) : code, tale = told ? process.env.ED_NEW ? null : saga(stage as Stage, level as Level) : null, s = steps === "L" ? null : grow(stage as Stage, level as Level, +n, +steps, tale ?? undefined), players = Array.from({ length: +n }, (_, k) => ({ id: "p" + k, name: ["阿满", "小葵", "电脑·山雀", "电脑·陶罐"][k], token: "tok" + k, ...(k ? { bot: true } : {}) })); void feats; writeFileSync(join(data, "ed", CODES[i] + ".json"), JSON.stringify({ schema: 1, code: CODES[i], createdAt: now, updatedAt: now, version: 1, hostId: "p0", players, state: s, settings: { ...ED_DEFAULT, stage, level, tale: told }, tale: s?.tale ?? tale, match: 1, cleared: [], tries: { [`${stage}:${level}`]: 2 }, best: {}, log: [] })); });
const env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1" }; for (const k of ["ED", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: "ignore" }); process.on("exit", () => server.kill("SIGKILL")); for (let i = 0; i < 150; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? "/opt/pw-browsers/chromium" });
await Promise.all(scenes.map(async (x, i) => {
  const c = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: Number(process.env.ED_DPR ?? 1), isMobile: W < 900, hasTouch: true }), p = await c.newPage(), errs: string[] = []; p.on("pageerror", e => errs.push(e.message)); await p.addInitScript("globalThis.__name = f => f"); await p.addInitScript(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem("zl:nickname", "阿满"); }, ["ed-seat-" + CODES[i], "tok0"]);
  await p.goto(`${base}/?game=ed&room=${CODES[i]}`); await p.locator(".ed-table, .ed-final, .ed-lobby").waitFor({ timeout: 15_000 }); await p.waitForTimeout(700);
  const [stage, level, n, steps, ...tap] = x.split(":"); for (const t of tap.join(":").split("+").filter(Boolean)) { const id = p.getByTestId(t), l = await id.count() ? id : p.getByText(t); const m = /^#(\d+)$/.exec(t); await (m ? p.getByTestId("ed-card").nth(+m[1]) : l.first()).click({ timeout: 3000 }).catch(e => console.log("点不到", t, String(e).split("\n")[0])); await p.waitForTimeout(350); }
  await p.waitForTimeout(Number(process.env.ED_WAIT ?? 200)); await p.screenshot({ path: join(out, `${i}-${stage}${level}${n}-${steps}-${W}.png`) }); const bad = await p.evaluate(() => { const t = document.querySelector(".ed-table"), l: string[] = []; if (!t) return l; const last = t.lastElementChild; void last; const m = t.querySelector(".ed-mine")!.getBoundingClientRect(); if (m.bottom > innerHeight + 1) l.push("我这边出屏 " + Math.round(m.bottom - innerHeight)); const kids = [...t.children].filter(e => e.getBoundingClientRect().height && !e.matches(".ed-show,.ed-fx,.ed-mask")).map(e => [e.className, e.getBoundingClientRect()] as const); for (let i = 1; i < kids.length; i++) if (innerWidth < 900 && kids[i][1].top < kids[i - 1][1].bottom - 1) l.push(`${kids[i - 1][0]} 压到 ${kids[i][0]} ${Math.round(kids[i - 1][1].bottom - kids[i][1].top)}`); return l; }); if (bad.length || errs.length) console.log(x, bad, errs); await c.close();
}));
await browser.close(); server.kill("SIGKILL"); rmSync(data, { recursive: true, force: true }); process.exit(0);
