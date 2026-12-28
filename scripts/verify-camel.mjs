// 骆驼大赛真浏览器验收：node scripts/verify-camel.mjs 人数 [前缀] [最多几步] [玩法]
// 玩法：2（第二版，默认）、1（2014 初版），后面可以加扩展，例如 1+long+spicy+camera+spots+pals+referee、1+whirl、2016+trophies、2023
// 环境变量：CU_URL 服务地址，CU_OUT 截图目录，CU_VIEW=宽x高，CU_SLOW=1 按原速放动画
// 全部用真实点击：入座、开赛、掷骰、拿票、铺地、押全场、赛段结票、终局、再赛一场
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const [n = "3", tag = "cu", max = "400", mode = "2"] = process.argv.slice(2), N = +n, [ED_, ...EXTRA] = mode.split("+"), RULES = { edition: +ED_, ...Object.fromEntries(EXTRA.map(k => [k, true])) }, CARDS = +ED_ > 2, URL_ = process.env.CU_URL || "http://127.0.0.1:3311", OUT = process.env.CU_OUT || "docs/camel-up/screens";
const VIEWS = [[390, 844], [360, 640], [844, 390], [1366, 768], [667, 375], [412, 915], [768, 1024], [1920, 1080], [320, 568], [1280, 720]];
const only = process.env.CU_VIEW?.split("x").map(Number), q = process.env.CU_SLOW ? "" : "fast=.06&auto&";
mkdirSync(OUT, { recursive: true });
const NAMES = ["阿岚", "小满今天要赢大钱", "老周", "南星", "Dromedary99", "糯米", "可乐", "大树", "九月", "Zed"];
const b = await chromium.launch(), errors = [], P = [];
const fail = m => { throw Error(m); };
process.on("uncaughtException", async e => { console.log(e.message.slice(0, 300)); console.log([...new Set(errors)].slice(0, 5).join("\n")); for (const [i, p] of P.entries()) await p.screenshot({ path: `${OUT}/${tag}-crash${i}.png` }).catch(() => {}); process.exit(1); });
for (let i = 0; i < N; i++) {
  const [width, height] = only ?? VIEWS[i], c = await b.newContext({ viewport: { width, height }, hasTouch: width < 900, permissions: ["clipboard-read", "clipboard-write"] }), p = await c.newPage();
  p.setDefaultTimeout(8000); p.on("pageerror", e => errors.push(`${i}: ${e.stack.slice(0, 260)}`)); p.on("console", m => m.type() === "error" && errors.push(`${i}: ${m.text()}`));
  if (process.env.CU_MUTE) await p.addInitScript(() => localStorage.setItem("camel-muted", "1"));
  await p.goto(`${URL_}/camel.html?${q}${i ? "room=" + P.code : ""}`); await p.fill("input.nick", NAMES[i]);
  if (!i) await p.screenshot({ path: `${OUT}/${tag}-home.png` });
  await p.click(i ? "text=入座" : "text=开一桌"); await p.waitForSelector("#gate .seat"); if (!i) P.code = await p.evaluate(() => room.code); P.push(p);
}
const shot = async (i, name) => P[i].screenshot({ path: `${OUT}/${tag}-${name}-${P[i].viewportSize().width}x${P[i].viewportSize().height}.png` });
await P[0].waitForFunction(n => room.names.length === n, N); 
// 候场：点版本、点扩展，每个人都要看到同样的玩法
const word = { long: "加长跑道", spicy: "退票加骰", camera: "摄影师", spots: "名次牌", pals: "搭档", referee: "裁判骆驼", whirl: "撒哈拉旋风", trophies: "追赶奖杯" };
await P[0].locator(".eds button").nth([2, 1, 2016, 2023].indexOf(+ED_)).click(); await P[0].waitForFunction(e => room.rules.edition === e, +ED_);
for (const k of EXTRA) { await P[0].locator(".ext button", { hasText: word[k] }).first().click(); await P[0].waitForFunction(k => room.rules[k], k); }
await shot(0, "lobby"); await shot(N - 1, "lobby"); await P[0].click("#gate .go .hot"); const TABLE = CARDS ? ".slab" : "#py";
for (const p of P) await p.waitForSelector(TABLE, { timeout: 6000 });
// 版面：牌桌上的字和按钮不能出屏、互相压住
const layoutBad = p => p.evaluate(() => {
  const W = innerWidth, H = innerHeight, out = [], q = s => [...document.querySelectorAll(s)], R = e => e.getBoundingClientRect(), hit = (a, b, t = 2) => a.left < b.right - t && b.left < a.right - t && a.top < b.bottom - t && b.top < a.bottom - t;
  const A = [...q("#say"), ...q("#bar"), ...q(".pl"), ...q(".tk"), ...q(".rc"), ...q(".mv"), ...q(".md"), ...q(".none"), ...q(".hand button"), ...q(".acts .btn")].filter((e, i, all) => !e.classList.contains("fly") && all.indexOf(e) === i);
  for (const e of A) { const r = R(e); if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) out.push("出屏 " + (e.id || e.className) + " " + e.textContent.slice(0, 12)); }
  for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) if (hit(R(A[i]), R(A[j]), 3)) out.push(`相压 ${A[i].id || A[i].className}(${A[i].textContent.slice(0, 8)}) × ${A[j].id || A[j].className}(${A[j].textContent.slice(0, 8)})`);
  return out;
});
const bad = new Set(), did = {}; let steps = 0, legs = 0;
// 纸牌版分牌：每个人自己挑
async function deal() { for (let z = 0; z < 60 && await P[0].evaluate(() => room.state.prep); z++, await P[0].waitForTimeout(150)) await Promise.all(P.map(async (p, i) => { const c = await p.evaluate(() => room.state.pick); if (!c) return; await p.waitForFunction(s => g?.pick?.step === s && canAct() && !document.querySelector("#sheet"), c.step, { timeout: 30000 }); const n = await p.locator(".hand button").count(); for (let j = 0; j < c.count; j++) await p.locator(".hand button").nth((j * 2 + z) % n === 0 && j ? n - 1 : (j * 2 + z) % n).click(); if (!did["pick" + c.step + i]) { did["pick" + c.step + i] = 1; if (legs < 1) await shot(i, "pick-" + c.step); } for (const t of await layoutBad(p)) bad.add(`分牌 ${p.viewportSize().width}x${p.viewportSize().height} ${t}`); const left = await p.evaluate(() => g.pick.count - sel.at.length); for (let j = 0, k = 0; k < left; j++) { const b = p.locator(".hand button").nth(j); if (!(await b.getAttribute("class"))) { await b.click(); k++; } } await p.click(".acts .hot"); await p.waitForFunction(s => room.state.pick?.step !== s, c.step, { timeout: 8000 }); })); }
const state = () => P[0].evaluate(() => ({ prep: room.state.prep, v: room.state.version, turn: room.state.turn, done: room.state.done, leg: room.state.leg, legal: room.state.legal }));
let last, prev; const T0 = Date.now();
const hit = async (p, k, s) => { const c = p.locator(CARDS ? ".slab.can" : ".cell.can"); if (!did["map" + k]) { did["map" + k] = 1; await shot(P.indexOf(p), "map-" + k); } const n = await c.count(), e = c.nth(s % n); if (!n) console.log("没有亮格", await p.evaluate(() => JSON.stringify({ sel, busy, pending, live, legal: g.legal, turn: g.turn, m: g.moved }))); if (CARDS) return e.click({ position: { x: 6, y: 12 } }); const [x, y, at] = await e.evaluate(e => { let x = 0, y = 0; for (const q of e.points) { x += q.x; y += q.y; } return [x / e.points.length, y / e.points.length, +e.dataset.s]; }); await p.mouse.click(x, y); const got = await p.evaluate(() => sel?.s); if (got !== at) { bad.add(`点第 ${at} 格选到 ${got}`); await p.evaluate(s => { sel = { k: sel.k, s }; draw(); }, at); } };
const btn = (p, t) => p.locator(".acts button", { hasText: t }).first().click();
// 想做的事轮着来，保证每种动作都真点到；没有就掷骰或翻牌
const WISH = CARDS ? ["deck", "win", "fox", "mid", "hand", "first", "palm", "last", "deck", "end", "deck", "win"] : ["roll", "ticket", "tile", "cam", "spot", "win", "pal", "last", "roll", "spot", "ticket", "roll"];
while (steps < +max) {
  let s = await state(); if (s.done) break; if (last && s.leg !== last.leg) legs++; last = s; if (s.prep) { await deal(); await P[0].waitForFunction(() => !room.state.prep, null, { timeout: 15000 }); s = await state(); }
  const p = P[s.turn]; await p.waitForFunction(v => room.state.version === v && canAct(), s.v, { timeout: 30000 }).catch(async () => { await shot(s.turn, "stuck"); fail(`第 ${steps} 步 ${s.turn + 1} 号动不了：` + await p.evaluate(() => JSON.stringify({ busy, pending, live, turn: g?.turn, v: g?.v, q: queue.length, room: room.state.version, sel, legal: g?.legal, moved: g?.moved }))+ ` 要等的版本 ${s.v}，上一步 ${prev}`); });
  if (steps % 5 === 1) for (const [i, x] of P.entries()) for (const t of await layoutBad(x)) bad.add(`${x.viewportSize().width}x${x.viewportSize().height} ${t}`);
  const legal = await p.evaluate(() => g.legal), of = k => legal.filter(a => a.split(":")[0] === k), one = k => of(k)[steps % of(k).length]?.split(":") ?? [];
  let kind = of("ref").length ? "ref" : of("pass").length ? steps % 2 && of("die").length ? "die" : "pass" : [WISH[steps % WISH.length], ...(CARDS ? ["deck", "win", "mid", "end"] : ["roll"])].find(k => of(k).length);
  if (kind === "roll") await p.click("#py"); else if (kind === "deck") await p.click("#m-deck"); else if (kind === "end") await btn(p, "不押了"); else if (kind === "pass") await btn(p, "不加");
  else if (kind === "die") await p.locator(".acts .dieb").first().click();
  else if (kind === "hand") { const o = await p.evaluate(a => rel(+a), one("hand")[1]); await p.click("#m-hand" + o); await p.click(".acts .hot"); }
  else if (["fox", "palm"].includes(kind)) { await p.click("#m-" + kind); await hit(p, kind, steps); await p.click(".acts .hot"); }
  else if (["ticket", "win", "last", "mid", "first"].includes(kind)) { const c = one(kind)[1]; if (!CARDS && kind !== "ticket") { await p.click("#r" + c); if (!did[kind]) await shot(s.turn, kind); await btn(p, kind === "win" ? "夺冠" : "垫底"); } else if (kind === "first" || kind === "last") { await p.click("#r" + c); if (!did[kind]) await shot(s.turn, kind); await btn(p, kind === "first" ? "夺冠" : "垫底"); } else { await p.click((kind === "mid" ? "#d" : "#t") + c); await p.click(".acts .hot"); } }
  else if (kind === "tile") { await btn(p, +ED_ === 2 ? "观众" : /铺地|铺一块地|挪我的地/); await hit(p, kind, steps); await p.click(`.acts .btn >> nth=${steps % 2}`); }
  else if (kind === "cam") { await btn(p, "相机"); await hit(p, kind, steps); await p.click(".acts .hot"); }
  else if (kind === "ref") { await hit(p, kind, steps); await p.click(".acts .hot"); }
  else if (kind === "pal") { await btn(p, "搭档"); await p.locator(".pl.can").first().click(); if (!did.pal) await shot(s.turn, "pal"); await p.click(".acts .hot"); }
  else if (kind === "spot") { await btn(p, "名次"); const own = of("spot").find(a => a.includes(":own:")), a = (steps % 2 && own || of("spot").find(a => a.includes(":new:"))).split(":"); await btn(p, "第 " + a[1]); if (!did.spot) await shot(s.turn, "spot"); if (a[2] === "own") await p.locator(".acts .own").first().click(); else { await p.click("#t" + a[3]); await p.click(".acts .hot"); } }
  prev = `${s.turn + 1} 号 ${kind}`; did[kind] = (did[kind] ?? 0) + 1; steps++;
  await P[0].waitForFunction(v => room.state.version > v, s.v, { timeout: 8000 }).catch(async () => { if (await p.evaluate(() => window.__drops && !(window.__drops = 0) && canAct())) return console.log("断线丢了一步，重点一次"); await shot(s.turn, "noact"); fail(`第 ${steps} 步 ${s.turn + 1} 号 ${kind} 点了没反应，版本 ${s.v} ` + await p.evaluate(() => JSON.stringify({ busy, pending, live, sel, v: g.v, room: room.state.version, legal: g.legal, drops: window.__drops, note: document.querySelector("#note")?.textContent }))); });
  if (steps % 20 === 0) console.log(tag, steps, ((Date.now() - T0) / 1000).toFixed(0) + "s");
  if (steps === 2) await shot(N - 1, "roll");
  if (steps === 18) for (let i = 0; i < N; i++) { await P[i].waitForFunction(() => !busy, null, { timeout: 30000 }).catch(() => {}); await shot(i, "mid"); }
  if (steps === 10) { await P[N - 1].goto(`${URL_}/camel.html?${q}room=${P.code}`); await P[N - 1].waitForSelector(TABLE); }
  if (steps === 14 && N > 2) { await P[1].evaluate(() => { window.__drops = 0; socket.on('disconnect', () => window.__drops++); }); await P[1].context().setOffline(true); await P[1].waitForTimeout(300); await P[1].context().setOffline(false); await P[1].waitForTimeout(1200); await P[1].waitForFunction(() => live, null, { timeout: 20000 }); }
  // 押了谁不能泄露给别人
  for (const [i, x] of P.entries()) { const leak = await x.evaluate(cards => { const s = room.state; if (s.done) return 0; if (cards) return "deck" in s || s.players.some((p, j) => j !== room.me && (s.rules.edition === 2016 || s.prep) && p.hand.some(c => c)) || s.intel.some((c, j) => c && j !== room.me); const mine = 5 - new Set([...s.win, ...s.last].filter(c => c !== null)).size; return s.players.some(p => "hand" in p) || mine !== [0, 1, 2, 3, 4].filter(c => s.legal.includes('roll') ? s.legal.includes("win:" + c) : ![...s.win, ...s.last].includes(c)).length; }, CARDS); if (leak) bad.add(`${i + 1} 号看到了不该看的牌`); }
}
const s = await state();
if (s.done) {
  for (const p of P) await p.waitForSelector("#sheet .li >> nth=" + (N - 1), { timeout: 40000 });
  await P[0].waitForTimeout(2500); for (let i = 0; i < N; i++) await shot(i, "end");
  const money = await Promise.all(P.map(p => p.evaluate(() => JSON.stringify(room.state.players.map(x => x.money))))); if (new Set(money).size > 1) bad.add("各家结算不一致");
  for (const [i, p] of P.entries()) for (const t of await p.evaluate(() => [...document.querySelectorAll("#sheet .li, #sheet .btn, #sheet .bc")].filter(e => { const r = e.getBoundingClientRect(); return r.bottom > innerHeight + 1 || r.right > innerWidth + 1; }).map(e => "终局出屏 " + e.className + e.textContent.slice(0, 10)))) bad.add(`${p.viewportSize().width}x${p.viewportSize().height} ${t}`);
  await P[0].click("text=再赛一场"); await P[N - 1].waitForFunction(() => room.state.version === 0 && !document.querySelector("#sheet"), null, { timeout: 8000 });
}
for (const k of Object.keys(did)) if (/^(map|pick)/.test(k)) delete did[k];
console.log(`${mode} ${N} 人 ${steps} 步 ${s.leg} 段 ${s.done ? "冲线并再开一局" : "没打完"}`, JSON.stringify(did)); console.log(bad.size ? [...bad].join("\n") : "版面没问题"); console.log(errors.length ? errors.join("\n") : "无页面报错");
await b.close(); process.exit(bad.size || errors.length ? 1 : 0);
