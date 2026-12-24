// 每种演出录一段。先 npm run build，再 ONLY=steal,swap npx tsx docs/flip7-vengeance/check/演出录像.mts；电脑尺寸加 SIZE=w
// 每段是一串 jpg 和 list.txt，在 OUT/film/<宽>-<名字>，用 ffmpeg -f concat -safe 0 -i list.txt 合成
import { chromium, type Page } from "playwright";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { createFV, isNumber, reduceFV, waiting, wouldBust, type Card, type FVState } from "../../../packages/flip7-vengeance/src/index.ts";
import { botMove } from "../../../packages/flip7-vengeance/src/bot.ts";
const OUT = process.env.OUT ?? "/tmp/fv-check", PORT = process.env.PORT ?? "3431", dir = OUT + "/rooms" + PORT, names = ["小张", "🤖阿坏", "🤖顺手", "🤖钩子"], N = Number(process.env.N ?? 4);
rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
/** 把这些牌挪到牌堆顶，先写的先翻 */
const top = (s: FVState, cards: Card[]) => { for (const c of [...cards].reverse()) { const i = s.deck.indexOf(c); if (i < 0) throw Error("牌堆里没有 " + c); s.deck.splice(i, 1); s.deck.push(c); } return s; };
function find(ok: (s: FVState) => boolean, brutal = false) {
  for (let seed = 1; seed < 3000; seed++) {
    let s = createFV(names.slice(0, N), { seed, brutal });
    for (let k = 0; k < 200 && s.phase !== "FINISHED"; k++) {
      const a = waiting(s)[0];
      if (s.phase === "PLAY" && !s.pending && a === 0 && ok(s)) return structuredClone(s);
      s = reduceFV(s, s.phase === "PLAY" && a === 0 && !s.pending ? { type: "HIT", actor: 0 } : botMove(s, a)!);
    }
  }
  throw Error("找不到局面");
}
const me = (s: FVState) => s.players[0], L = (s: FVState) => me(s).line.length, plain = (s: FVState) => !me(s).line.some((c) => ["n0", "u7", "l13"].includes(c));
const fresh = (s: FVState) => (["n13", "n12", "n11", "n10", "n9", "n8", "n6", "n5"] as Card[]).filter((c) => !wouldBust(me(s).line, c) && s.deck.includes(c));
const rich = (s: FVState) => s.players.slice(1).every((p) => p.status !== "bust" && p.line.length >= 2);
const deck = (...c: Card[]) => (s: FVState) => c.every((x) => s.deck.includes(x));
type Act = (p: Page) => Promise<void>;
const cards = (i: number, k = -1): Act => async (p) => { await p.locator(".fl-opp.canpick").nth(i).locator(".pickable").nth(k).click({ force: true }); await p.waitForTimeout(500); const z = p.locator(".fv-zoom > div button"); if (await z.count()) await z.nth(k).click(); await p.waitForTimeout(900); };
const ok: Act = async (p) => { await p.click("[data-testid=fv-confirm]"); }, picking: Act = async (p) => { await p.waitForSelector(".fl-game.picking", { timeout: 9000 }); await p.waitForTimeout(700); };
const drop: Act = async (p) => { await p.waitForSelector(".fl-stagecard.mine", { timeout: 9000 }); await p.waitForTimeout(700); const d = (await p.locator(".fl-stagecard.mine").boundingBox())!, o = (await p.locator(".fl-opp:not(.st-bust)").first().boundingBox())!; await p.mouse.move(d.x + d.width / 2, d.y + d.height / 2); await p.mouse.down(); await p.mouse.move(o.x + o.width / 2, o.y + o.height / 2, { steps: 10 }); await p.waitForTimeout(450); await p.mouse.up(); };
const C: Record<string, { s: () => FVState; act: Act[]; ms: number }> = {
  steal: { s: () => top(find((s) => L(s) >= 3 && plain(s) && rich(s) && deck("steal")(s)), ["steal"]), act: [picking, cards(0), ok], ms: 3600 },
  swap: { s: () => top(find((s) => L(s) >= 2 && plain(s) && rich(s) && deck("swap")(s)), ["swap"]), act: [picking, cards(0, 0), cards(1), ok], ms: 3600 },
  toss: { s: () => top(find((s) => L(s) >= 2 && rich(s) && deck("toss")(s)), ["toss"]), act: [picking, cards(1), ok], ms: 3200 },
  minus: { s: () => top(find((s) => L(s) >= 2 && rich(s) && deck("m10")(s)), ["m10"]), act: [drop], ms: 3400 },
  wipe: { s: () => top(find((s) => L(s) >= 4 && deck("u7")(s)), ["u7"]), act: [], ms: 5200 },
  zero: { s: () => top(find((s) => L(s) >= 2 && deck("n0")(s)), ["n0"]), act: [], ms: 3600 },
  bust: { s: () => { const s = find((s) => L(s) >= 4 && s.deck.some((c) => wouldBust(me(s).line, c))); return top(s, [s.deck.find((c) => wouldBust(me(s).line, c))!]); }, act: [], ms: 4200 },
  four: { s: () => { const s = find((s) => L(s) >= 1 && L(s) <= 2 && plain(s) && rich(s) && deck("four", "m8", "toss")(s) && fresh(s).length > 2); const f = fresh(s); return top(s, ["four", f[0], "m8", f[1], "toss"]); }, act: [async (p) => { await p.waitForSelector(".fl-target.self", { timeout: 9000 }); await p.waitForTimeout(500); await p.click(".fl-target.self"); }], ms: 9000 },
  flip7: { s: () => { const s = find((s) => L(s) === 6 && fresh(s).length > 0); return top(s, [fresh(s)[0]]); }, act: [], ms: 7200 },
  revenge: { s: () => { const s = find((s) => L(s) === 6 && fresh(s).length > 0, true); return top(s, [fresh(s)[0]]); }, act: [async (p) => { await p.waitForSelector(".fl-opp.can", { timeout: 12000 }); await p.waitForTimeout(700); await p.locator(".fl-opp.can").first().click(); }], ms: 4200 },
};
const pick = (process.env.ONLY ?? Object.keys(C).join()).split(","), view = process.env.SIZE === "w" ? { width: 1440, height: 900 } : { width: 390, height: 844 }, codes: Record<string, string> = {};
pick.forEach((c, k) => { const s = C[c].s(); s.trail = s.trail.slice(-1); codes[c] = "PL" + "CDEFGHJKLM"[k] + "2"; writeFileSync(`${dir}/${codes[c]}.json`, JSON.stringify({ schema: 1, game: "flip7v", code: codes[c], version: 1, count: N, target: s.target, brutal: s.brutal, deadline: Date.now() + 1e6, deadlineKey: `${s.round}:${s.moves}`, players: s.players.map(({ name }, i) => ({ id: "p" + i, name, token: i ? "b" + i : "tok", ready: true, bot: i > 0 })), state: s, seq: {}, createdAt: Date.now(), updatedAt: Date.now() })); });
const srv = spawn("npx", ["tsx", "apps/server/src/main.ts"], { env: { ...process.env, PORT, FV_DATA_DIR: dir, DBD_DATA_DIR: OUT + "/dbd" }, stdio: "ignore", detached: true });
for (let i = 0; i < 80; i++) { if (await fetch(`http://127.0.0.1:${PORT}/api/health`).then((r) => r.ok).catch(() => false)) break; await new Promise((r) => setTimeout(r, 250)); }
const b = await chromium.launch({ executablePath: process.env.PW_CHROME || undefined }), err: string[] = [];
for (const c of pick) try {
  const ctx = await b.newContext({ viewport: view, deviceScaleFactor: Number(process.env.DPR ?? (view.width > 700 ? 1 : 2)) }), p = await ctx.newPage();
  await p.addInitScript((k) => localStorage.setItem("fv:" + k, "tok"), codes[c]);
  p.on("pageerror", (e) => err.push(c + e)); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load/.test(m.text())) err.push(c + m.text()); });
  await p.goto(`http://127.0.0.1:${PORT}/?game=fv&room=${codes[c]}`); await p.waitForSelector("[data-testid=fv-hit]:not([disabled])"); await p.waitForTimeout(700);
  p.setDefaultTimeout(6000); const cdp = await ctx.newCDPSession(p), frames: [string, number][] = [], fd = `${OUT}/film/${view.width}-${c}`;
  rmSync(fd, { recursive: true, force: true }); mkdirSync(fd, { recursive: true });
  cdp.on("Page.screencastFrame", (e) => { const n = String(frames.length).padStart(4, "0") + ".jpg"; writeFileSync(`${fd}/${n}`, Buffer.from(e.data, "base64")); frames.push([n, e.metadata.timestamp!]); void cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, everyNthFrame: 1 }); await p.waitForTimeout(700);
  await p.click("[data-testid=fv-hit]");
  for (const f of C[c].act) await f(p);
  await p.waitForTimeout(C[c].ms); await cdp.send("Page.stopScreencast");
  writeFileSync(fd + "/list.txt", frames.map(([n, t], i) => `file '${fd}/${n}'\nduration ${(i + 1 < frames.length ? frames[i + 1][1] - t : 0.2).toFixed(4)}\n`).join(""));
  console.log(c, frames.length, "帧", (frames.at(-1)![1] - frames[0][1]).toFixed(1), "秒"); await ctx.close();
} catch (e) { await b.contexts()[0]?.pages()[0]?.screenshot({ path: `${OUT}/film/没录成-${c}.png` }).catch(() => {}); for (const x of b.contexts()) await x.close(); console.log(c, "没录成", String(e).slice(0, 300)); }
console.log("页面报错", err); await b.close(); process.kill(-srv.pid!); process.exit(0);
