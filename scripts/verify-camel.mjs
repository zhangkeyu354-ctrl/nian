// 骆驼大赛真浏览器验收：node scripts/verify-camel.mjs 人数 [前缀] [最多几步]
// 环境变量：CU_URL 服务地址，CU_OUT 截图目录，CU_VIEW=宽x高，CU_SLOW=1 按原速放动画
// 全部用真实点击：入座、开赛、掷骰、拿票、铺地、押全场、赛段结票、终局、再赛一场
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const [n = "3", tag = "cu", max = "400"] = process.argv.slice(2), N = +n, URL_ = process.env.CU_URL || "http://127.0.0.1:3311", OUT = process.env.CU_OUT || "docs/camel-up/screens";
const VIEWS = [[390, 844], [360, 640], [844, 390], [1366, 768], [667, 375], [412, 915], [768, 1024], [1920, 1080]];
const only = process.env.CU_VIEW?.split("x").map(Number), q = process.env.CU_SLOW ? "" : "fast=.06&auto&";
mkdirSync(OUT, { recursive: true });
const NAMES = ["阿岚", "小满今天要赢大钱", "老周", "南星", "Dromedary99", "糯米", "可乐", "大树"];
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
await P[0].waitForFunction(n => room.names.length === n, N); await shot(0, "lobby"); await P[0].click("text=开赛");
for (const p of P) await p.waitForSelector("#py", { timeout: 6000 });
// 版面：牌桌上的字和按钮不能出屏、互相压住
const layoutBad = p => p.evaluate(() => {
  const W = innerWidth, H = innerHeight, out = [], q = s => [...document.querySelectorAll(s)], R = e => e.getBoundingClientRect(), hit = (a, b, t = 2) => a.left < b.right - t && b.left < a.right - t && a.top < b.bottom - t && b.top < a.bottom - t;
  const A = [...q("#say"), ...q("#bar"), ...q(".pl"), ...q(".tk"), ...q(".rc"), ...q(".none"), ...q(".acts .btn")].filter(e => !e.classList.contains("fly"));
  for (const e of A) { const r = R(e); if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) out.push("出屏 " + (e.id || e.className) + " " + e.textContent.slice(0, 12)); }
  for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) if (hit(R(A[i]), R(A[j]), 3)) out.push(`相压 ${A[i].id || A[i].className}(${A[i].textContent.slice(0, 8)}) × ${A[j].id || A[j].className}(${A[j].textContent.slice(0, 8)})`);
  return out;
});
const bad = new Set(), did = {}; let steps = 0, legs = 0;
const state = () => P[0].evaluate(() => ({ v: room.state.version, turn: room.state.turn, done: room.state.done, leg: room.state.leg, legal: room.state.legal }));
let last; const T0 = Date.now();
while (steps < +max) {
  const s = await state(); if (s.done) break; if (last && s.leg !== last.leg) legs++; last = s;
  const p = P[s.turn]; await p.waitForFunction(v => room.state.version === v && canAct(), s.v, { timeout: 30000 }).catch(async () => { await shot(s.turn, "stuck"); fail(`第 ${steps} 步 ${s.turn + 1} 号动不了：` + await p.evaluate(() => JSON.stringify({ busy, pending, live, turn: g?.turn, v: g?.v, q: queue.length }))); });
  if (steps % 5 === 1) for (const [i, x] of P.entries()) for (const t of await layoutBad(x)) bad.add(`${x.viewportSize().width}x${x.viewportSize().height} ${t}`);
  const legal = await p.evaluate(() => g.legal), pick = steps % 7, has = k => legal.some(a => a.startsWith(k));
  let kind = pick === 1 && has("ticket") ? "ticket" : pick === 2 && has("tile") ? "tile" : pick === 4 && has("win") ? "win" : pick === 5 && has("last") ? "last" : pick === 6 && has("ticket") ? "ticket" : "roll";
  if (kind === "roll") await p.click("#py");
  else if (kind === "ticket") { const c = legal.filter(a => a.startsWith("ticket"))[steps % legal.filter(a => a.startsWith("ticket")).length].split(":")[1]; await p.click("#t" + c); await p.click(".acts .btn.hot"); }
  else if (kind === "tile") { await p.click(".acts .btn >> nth=1"); const cs = p.locator(".cell.can"); if (!did.tile) await shot(s.turn, "land"); const k = await cs.count(), box = await cs.nth(steps % k).evaluate(e => { const b = e.points; let x = 0, y = 0; for (const q of b) { x += q.x; y += q.y; } return [x / b.length, y / b.length, +e.dataset.s]; }); await p.mouse.click(box[0], box[1]); const got = await p.evaluate(() => sel?.s); if (got !== box[2]) { bad.add(`点第 ${box[2]} 格选到 ${got}`); await p.evaluate(s => { sel = { k: "land", s }; draw(); }, box[2]); } await p.click(`.acts .btn >> nth=${steps % 2}`); }
  else { const c = legal.find(a => a.startsWith(kind)).split(":")[1]; await p.click("#r" + c); if (!did[kind]) await shot(s.turn, kind); await p.click(`.acts .btn >> nth=${kind === "win" ? 0 : 1}`); }
  did[kind] = (did[kind] ?? 0) + 1; steps++;
  await P[0].waitForFunction(v => room.state.version > v, s.v, { timeout: 8000 }).catch(async () => { await shot(s.turn, "noact"); fail(`${kind} 点了没反应`); });
  if (steps % 20 === 0) console.log(tag, steps, ((Date.now() - T0) / 1000).toFixed(0) + "s");
  if (steps === 2) await shot(N - 1, "roll");
  if (steps === 18) for (let i = 0; i < N; i++) { await P[i].waitForFunction(() => !busy, null, { timeout: 30000 }).catch(() => {}); await shot(i, "mid"); }
  if (steps === 10) { await P[N - 1].goto(`${URL_}/camel.html?${q}room=${P.code}`); await P[N - 1].waitForSelector("#py"); }
  if (steps === 14 && N > 2) { await P[1].context().setOffline(true); await P[1].waitForTimeout(300); await P[1].context().setOffline(false); }
  // 押了谁不能泄露给别人
  for (const [i, x] of P.entries()) { const leak = await x.evaluate(() => { const s = room.state; if (s.done) return 0; const mine = 5 - new Set([...s.win, ...s.last].filter(c => c !== null)).size; return s.players.some(p => "hand" in p) || mine !== [0, 1, 2, 3, 4].filter(c => s.legal.length ? s.legal.includes("win:" + c) : ![...s.win, ...s.last].includes(c)).length; }); if (leak) bad.add(`${i + 1} 号看到了别人押的牌`); }
}
const s = await state();
if (s.done) {
  for (const p of P) await p.waitForSelector("#sheet .li >> nth=" + (N - 1), { timeout: 40000 });
  await P[0].waitForTimeout(2500); for (let i = 0; i < N; i++) await shot(i, "end");
  const money = await Promise.all(P.map(p => p.evaluate(() => JSON.stringify(room.state.players.map(x => x.money))))); if (new Set(money).size > 1) bad.add("各家结算不一致");
  for (const [i, p] of P.entries()) for (const t of await p.evaluate(() => [...document.querySelectorAll("#sheet .li, #sheet .btn, #sheet .bc")].filter(e => { const r = e.getBoundingClientRect(); return r.bottom > innerHeight + 1 || r.right > innerWidth + 1; }).map(e => "终局出屏 " + e.className + e.textContent.slice(0, 10)))) bad.add(`${p.viewportSize().width}x${p.viewportSize().height} ${t}`);
  await P[0].click("text=再赛一场"); await P[N - 1].waitForFunction(() => room.state.version === 0 && !document.querySelector("#sheet"), null, { timeout: 8000 });
}
console.log(`${N} 人 ${steps} 步 ${s.leg} 段 ${s.done ? "冲线并再开一局" : "没打完"}`, JSON.stringify(did)); console.log(bad.size ? [...bad].join("\n") : "版面没问题"); console.log(errors.length ? errors.join("\n") : "无页面报错");
await b.close(); process.exit(bad.size || errors.length ? 1 : 0);
