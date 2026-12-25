// 纸牌帮画面检查：先 npm run build。直接把房间存档摆到各种局面，逐个屏幕量：有没有横向溢出、按钮点不点得到、字有没有被切。
// PW_CHROME=<浏览器>；TG_ONLY=名字,名字 只看几种局面；TG_SIZE=390x844 只看一种屏幕；TG_OUT=<目录> 时存截图；TG_WAIT=毫秒 多等一会儿再拍。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { measure } from "./tg-measure.ts";
import { chromium, type Page } from "playwright";
import { chore } from "../packages/the-gang/src/bot.ts";
import { BASE_OPTS, type Opts } from "../packages/the-gang/src/data.ts";
import { apply, closeGuess, keyOf, setup, showNext, viewFor, waitingFor, type Move, type State } from "../packages/the-gang/src/engine.ts";

const out = process.env.TG_OUT, bad = new Set<string>(); if (out) mkdirSync(out, { recursive: true });
const rng = (seed: number) => (m: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * m); };
/** tidy 时红筹码照真实牌力拿，每个人都排对 */
let tidy = false;
function step(s: State, r: (m: number) => number) {
  if (s.step === "show") { showNext(s, r); return; }
  if (s.step === "guess") { for (const i of waitingFor(s)) if (s.step === "guess") apply(s, i, { type: "PICK", v: s.asks[0] === "rank" ? 14 : 2 }, r); closeGuess(s); return; }
  if (s.step === "chips") { const c = s.chips[s.round], free = c.findIndex(x => x.hold === null); if (free >= 0) { const left = waitingFor(s), who = tidy && s.round === 4 ? left.sort((a, b) => keyOf(s, a) - keyOf(s, b))[0] : left[r(left.length)]; apply(s, who, { type: "TAKE", round: s.round, id: free, from: null }, r); } else { const id = s.exits.findIndex(x => x.hold === null), who = Array.from({ length: s.n }, (_, i) => i).filter(i => !s.exits.some(x => x.hold === i))[1 + r(s.n - 2)] ?? 0; apply(s, who, { type: "EXIT", id, from: null }, r); } return; }
  const i = waitingFor(s)[0], m: Move | null = chore(viewFor(s, i), i, r, () => false); if (!m) throw Error("卡在 " + s.step); apply(s, i, m, r);
}
function reach(n: number, o: Partial<Opts>, ok: (s: State) => boolean, before?: (s: State) => void): State {
  for (let k = 3; k < 400; k++) { tidy = k % 2 === 0; const r = rng(k * 7919), s = setup(n, { ...BASE_OPTS, ...o }, r); before?.(s); try { for (let i = 0; i < 900 && s.step !== "end"; i++) { if (ok(s)) return s; step(s, r); } if (ok(s)) return s; } catch (e) { if (String(e).includes("卡在")) throw e; } } throw Error("摆不出这个局面");
}
const mine = (s: State) => s.step === "chips" && !s.chips[s.round].some(c => c.hold === 0), taken = (s: State) => s.chips[s.round].filter(c => c.hold !== null).length;
const LOOKS: Record<string, () => State> = {
  第一轮: () => reach(4, {}, s => s.round === 1 && s.heist === 1 && mine(s) && taken(s) === 2), 第三轮: () => reach(4, {}, s => s.round === 3 && mine(s) && taken(s) === 3), 三人: () => reach(3, {}, s => s.round === 2 && !mine(s) && taken(s) === 2), 六人: () => reach(6, {}, s => s.round === 2 && mine(s) && taken(s) === 4),
  八人红: () => reach(8, {}, s => s.round === 4 && s.step === "chips" && taken(s) === 7 && mine(s)), 十人红: () => reach(10, { level: "adv" }, s => s.round === 4 && s.step === "chips" && s.heist === 3 && taken(s) === 10), 神偷: () => reach(5, { level: "master", vaults: true, tools: true }, s => s.round === 3 && s.step === "chips" && s.challenges.length > 1 && taken(s) === 3),
  专家: () => reach(5, { level: "adv" }, s => s.step === "chips" && !!s.specialist && !s.used && s.round === 2 && taken(s) === 2), 提议: () => { const s = reach(5, { level: "adv" }, s => s.step === "chips" && s.specialist === 2 && !s.used && s.round === 2, s => { s.pileS = [2, 1, 3]; }); apply(s, 2, { type: "PLAN", id: 2, who: 3 }, rng(1)); return s; }, 传牌: () => reach(6, { level: "adv" }, s => s.step === "pass", s => { s.pileS = [6, 1, 2]; }), 开场挑战: () => { const s = reach(5, { level: "pro" }, s => s.heist === 2 && s.step === "chips" && s.round === 1 && taken(s) === 0 && s.challenges.length > 1); return s; },
  奥马哈: () => reach(6, { flow: "omaha" }, s => s.round === 3 && mine(s) && taken(s) === 3), 梭哈: () => reach(7, { flow: "stud" }, s => s.round === 4 && mine(s) && taken(s) === 3), 香蕉船: () => reach(9, { flow: "banana" }, s => s.round === 4 && mine(s) && taken(s) === 5), 投票: () => reach(5, { flow: "vote" }, s => s.step === "vote" && s.round === 2), 荷官: () => reach(5, { flow: "dealer1" }, s => s.step === "deal" && s.dealer === 0), 荷官挑: () => reach(5, { flow: "dealer3" }, s => s.step === "deal" && s.dealer === 0 && s.round === 2),
  小丑: () => reach(4, { jokers: true }, s => s.step === "joker" && s.jokers[0]?.seat === 0), 叠牌: () => reach(4, { jokers: true }, s => s.step === "chips" && s.board.some(x => x.length > 1) && s.round === 4), 工具: () => reach(4, { tools: true }, s => s.step === "tool" && s.order[s.shown] === 0), 猜点数: () => reach(5, { level: "adv" }, s => s.step === "guess" && s.asks[0] === "rank" && s.order.at(-1) !== 0, s => { s.pileC = [4, 2, 3]; }), 猜牌型: () => reach(8, { level: "adv" }, s => s.step === "guess" && s.asks[0] === "cat" && s.order.at(-1) !== 0, s => { s.pileC = [9, 2, 3]; }),
  亮牌: () => reach(4, {}, s => s.step === "show" && s.shown === 3 && !s.wrong.length), 亮牌十人: () => reach(10, {}, s => s.step === "show" && s.shown === 5), 得手: () => reach(4, {}, s => s.step === "over" && s.result!.win), 失手: () => reach(5, { level: "adv" }, s => s.step === "over" && !s.result!.win), 失手十人: () => reach(10, {}, s => s.step === "over" && !s.result!.win), 梭哈结果: () => reach(7, { flow: "stud" }, s => s.step === "over"), 香蕉结果: () => reach(8, { flow: "banana" }, s => s.step === "over"), 打完: () => reach(3, {}, s => s.step === "end" && s.wins === 3),
};
const names = Object.keys(LOOKS).filter(k => !process.env.TG_ONLY || process.env.TG_ONLY.split(",").includes(k)), SIZES = ([[390, 844], [360, 640], [844, 390], [1440, 900]] as const).filter(([w, h]) => !process.env.TG_SIZE || process.env.TG_SIZE.split(",").includes(`${w}x${h}`));
const dir = mkdtempSync(join(tmpdir(), "tg-looks-")), rooms = join(dir, "tg"); mkdirSync(rooms, { recursive: true });
const CH = "ABCDEFGHJKLMNPQRSTUVWXYZ", NAME = ["小满", "电脑·阿强", "电脑·小美", "电脑·老周", "电脑·露露", "电脑·大伟", "电脑·阿珍", "电脑·小北", "电脑·豆豆", "电脑·阿福"]; let made = 0;
function room(state: State) {
  const code = "T" + CH[Math.floor(made / 576)] + CH[Math.floor(made / 24) % 24] + CH[made++ % 24], now = Date.now();
  writeFileSync(join(rooms, code + ".json"), JSON.stringify({ schema: 1, code, createdAt: now, updatedAt: now, version: 1, hostId: "p0", players: Array.from({ length: state.n }, (_, i) => ({ id: "p" + i, token: "seat-token-" + code + i, name: NAME[i], ...(i ? { bot: true } : {}) })), state, settings: { ...state.opts, pace: "normal" }, match: 1, piles: { c: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], s: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], goneC: 0, goneS: 0 }, chat: [], said: 0 })); return code;
}
const jobs = names.flatMap(k => { const s = LOOKS[k](); return SIZES.map(([w, h]) => ({ k, w, h, code: room(structuredClone(s)) })); });
const PORT = 7100 + Math.floor(Math.random() * 800), base = `http://127.0.0.1:${PORT}`, server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", TG_DATA_DIR: rooms, DBD_DATA_DIR: join(dir, "dbd"), TG_PACE: "9999" }, stdio: "ignore" }); process.on("exit", () => server.kill("SIGKILL"));
for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
let at = 0; const work = async () => {
  while (at < jobs.length) {
    const { k, w, h, code } = jobs[at++], tag = `${k} ${w}×${h}`, ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w > 1000 ? 1 : 2, isMobile: w < 1000, hasTouch: true }), p = await ctx.newPage(); p.setDefaultTimeout(20000);
    p.on("pageerror", e => bad.add(`${tag}：报错 ${e.message.slice(0, 120)}`)); p.on("console", m => { if (m.type() === "error" && !/favicon|404/.test(m.text())) bad.add(`${tag}：${m.text().slice(0, 140)}`); });
    try { await ctx.addInitScript("globalThis.__name = f => f"); await ctx.addInitScript(([c, t]) => localStorage.setItem("tg-seat-" + c, t), [code, "seat-token-" + code + "0"] as const); await p.goto(`${base}/?game=tg&room=${code}`); await p.locator(".tg-table").waitFor(); await p.waitForTimeout(Number(process.env.TG_WAIT ?? (k === "开场挑战" ? 900 : 1100))); if (k !== "开场挑战" && await p.locator(".tg-intro").count()) await p.locator(".tg-intro").click({ timeout: 800 }).catch(() => {}); /* 开场自己收起也行 */ await p.waitForTimeout(250); for (const x of k === "开场挑战" ? [] : await measure(p)) bad.add(`${tag}：${x}`); if (out) await p.screenshot({ path: join(out, `${k}-${w}x${h}.png`) }); } catch (e) { bad.add(`${tag}：${String(e).split("\n")[0]}`); if (out) await p.screenshot({ path: join(out, `${k}-${w}x${h}.png`) }).catch(() => {}); } await ctx.close();
  }
};
await Promise.all([work(), work(), work()]); await browser.close(); server.kill("SIGKILL"); rmSync(dir, { recursive: true, force: true });
console.log(bad.size ? [...bad].join("\n") : "", `\n${jobs.length} 张画面，${bad.size} 处问题`); process.exit(bad.size ? 1 : 0);
