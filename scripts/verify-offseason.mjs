// 骆驼大赛·淡季商队真浏览器验收：node scripts/verify-offseason.mjs 人数 [前缀] [最多几步] [any 打开「暗牌也能换」]
// 全部真实点击：入座、选玩法、出价、挑市场、用本事、装货、卖货、终局、再赛一场。环境变量同 verify-camel.mjs
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const [n = "3", tag = "off", max = "900", any = ""] = process.argv.slice(2), N = +n, URL_ = process.env.CU_URL || "http://127.0.0.1:3311", OUT = process.env.CU_OUT || "docs/camel-up/screens";
const VIEWS = [[390, 844], [844, 390], [360, 640], [1366, 768], [667, 375], [320, 568], [412, 915], [768, 1024], [1920, 1080], [1280, 720]], from = +(process.env.CU_FROM || 0), q = process.env.CU_SLOW ? "" : "fast=.04&";
mkdirSync(OUT, { recursive: true });
const NAMES = ["阿岚", "小满今天要赢大钱", "老周", "南星", "Dromedary99"], b = await chromium.launch(), errors = [], P = [], bad = new Set(), did = {}; let steps = 0;
const die = async m => { console.log(String(m).slice(0, 500)); console.log([...bad, ...new Set(errors)].slice(0, 8).join("\n")); for (const [i, p] of P.entries()) await p.screenshot({ path: `${OUT}/${tag}-crash${i}.png` }).catch(() => {}); process.exit(1); };
process.on("uncaughtException", e => die(e.message));
for (let i = 0; i < N; i++) {
  const [width, height] = VIEWS[(i + from) % VIEWS.length], c = await b.newContext({ viewport: { width, height }, hasTouch: width < 900 }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on("crash", () => errors.push(i + ": 页面崩了 第 " + steps + " 步")); p.on("pageerror", e => errors.push(`${i}: ${e.stack.slice(0, 260)}`)); p.on("console", m => m.type() === "error" && errors.push(`${i}: ${m.text().slice(0, 300)}`));
  await p.goto(`${URL_}/camel.html?${q}${i ? "room=" + P.code : ""}`); await p.fill("input.nick", NAMES[i]); await p.click(i ? "text=入座" : "text=开一桌"); await p.waitForSelector("#gate .seat"); if (!i) P.code = await p.evaluate(() => room.code); P.push(p);
}
const size = p => Object.values(p.viewportSize()).join("x"), shot = (i, name) => P[i].screenshot({ path: `${OUT}/${tag}-${name}-${size(P[i])}.png` });
await P[0].waitForFunction(n => room.names.length === n, N); await P[0].locator(".eds button", { hasText: "淡季商队" }).click(); await P[0].waitForFunction(() => room.rules.edition === 2021); if (any) { await P[0].locator(".ext button", { hasText: "暗牌也能换" }).click(); await P[0].waitForFunction(() => room.rules.anyswap === true); } await shot(0, "lobby"); await P[0].click("#gate .go .hot"); for (const p of P) await p.waitForSelector(".st");
const layout = p => p.evaluate(() => {
  const W = innerWidth, H = innerHeight, out = [], q = s => [...document.querySelectorAll(s)], R = e => e.getBoundingClientRect(), hit = (a, b, t = 3) => a.left < b.right - t && b.left < a.right - t && a.top < b.bottom - t && b.top < a.bottom - t;
  if (busy) return out; const A = [...q("#say"), ...q("#bar"), ...q(".op"), ...q(".st"), ...q(".cv"), ...q(".ask p"), ...q(".ask .btn"), ...q(".ask .gd"), ...q(".ask .kd")], nm = e => (e.id || e.className) + ":" + e.textContent.slice(0, 10);
  for (const e of [...A, ...q(".st .gd"), ...q(".cv .gd")]) { const r = R(e); if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) out.push("出屏 " + nm(e)); }
  for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) if (hit(R(A[i]), R(A[j]))) out.push(`相压 ${nm(A[i])} × ${nm(A[j])}`);
  for (const e of q(".st")) { const r = R(e); for (const c of e.querySelectorAll(".gd")) if (R(c).bottom > r.bottom + 3 || R(c).left < r.left - 3 || R(c).right > r.right + 3) out.push("货出了摊子 " + e.id); }
  for (const e of q(".cv")) { const r = R(e); for (const c of e.querySelectorAll(".gd")) if (R(c).top < r.top - 3) out.push("货超出骆驼栏 " + e.id); }
  return out;
});
const T0 = Date.now(); let s;
const once = async (i, k) => { if (!did["$" + k]) { did["$" + k] = 1; await shot(i, k); } };
while (steps < +max) {
  s = await P[0].evaluate(() => ({ v: room.state.version, phase: room.state.phase, turn: room.state.turn, done: room.state.done, bid: room.state.players.map(p => p.bid) })); if (s.done) break;
  const i = s.phase === "bid" ? s.bid.indexOf(null) : s.turn, p = P[i];
  await p.waitForFunction(v => room.state.version === v && canAct(), s.v, { timeout: 25000 }).catch(async () => die(`第 ${steps} 步 ${i + 1} 号动不了 ` + await p.evaluate(() => JSON.stringify({ busy, pending, live, turn: g?.turn, v: g?.v, q: queue.length, legal: g?.legal?.slice(0, 4), phase: g?.phase }))));
  const st = await p.evaluate(() => ({ phase: g.phase, at: g.step?.at, tile: g.step?.at === "use" ? g.stalls[g.step.stall].tile : -1, legal: g.legal, can: g.can }));
  if (steps % 4 === 0) for (const x of P) for (const t of await layout(x)) bad.add(`${size(x)} ${st.phase}${st.at ?? ""} ${t}`);
  let kind = st.at ?? st.phase; const go = () => p.click(".ask .btn.hot"), pickOf = a => a[(steps * 7 + 3) % a.length];
  if (st.phase === "bid") { const up = (steps + i * 2) % 4; for (let k = 0; k < up; k++) { const e = p.locator(".ask .step").nth(1); if (await e.isEnabled()) await e.click(); } await once(i, "bid"); await go(); }
  else if (!st.at && st.phase === "market") { const peek = st.legal.find(a => a.startsWith("peek")), a = peek ?? pickOf(st.legal.filter(a => a.startsWith("take"))), j = a.split(":")[1]; await p.locator(`#s${j} .do`).click(); await once(i, "take"); if (peek) { kind = "peek"; await p.click("text=先偷看"); } else await go(); }
  else if (st.at === "use") {
    kind = "T" + st.tile; let u = st.legal.filter(a => a.startsWith("use")); if (any && st.tile === 1) { const up = await p.evaluate(() => g.stalls.map(m => m.up.length)), d = u.filter(a => +a.split(":")[3] >= up[+a.split(":")[2]]); if (d.length) { u = d; did.dark = (did.dark ?? 0) + 1; } } if (!u.length || steps % 9 === 8) { kind = "skip"; await p.click("text=不用"); }
    else { const a = pickOf(u).split(":").slice(1).map(Number); if (st.tile === 0) await p.locator(".ask .kd").nth(a[0]).click(); else if ([3, 6, 7, 11].includes(st.tile)) await go(); else if (st.tile === 4) { await p.click("#v" + a[0]); await p.locator(".ask .gd").nth(a[1]).click(); await once(i, "drop"); await go(); } else if (st.tile === 5) { await p.locator(`#s${a[0]} .do`).click(); await go(); } else { const [j, k] = st.tile === 1 ? a.slice(1) : a; if (steps % 2) await p.locator(`#s${j} .gd`).nth(k).click(); else await p.locator(`#s${j} .do`).click(); await once(i, "swap"); await go(); } }
  }
  else if (st.at === "draft") { await p.locator(".ask .gd").nth(steps % st.legal.length).click(); await once(i, "draft"); await go(); }
  else if (st.at === "want") { await p.locator(".ask .gd").nth(+st.legal[steps % st.legal.length].slice(5)).click(); await once(i, "want"); await go(); }
  else if (st.at === "load") { await once(i, "load"); const l = st.legal[steps % st.legal.length].slice(5); for (const a of l ? l.split(",") : []) await p.click("#v" + a); await go(); }
  else { const a = st.legal.find(a => a.startsWith("sell")); if (a && steps % 11 !== 10) { kind = "sell"; await p.click("#v" + a.split(":")[1]); await once(i, "sell"); await go(); } else { kind = "done"; await p.click("text=不卖了"); } }
  did[kind] = (did[kind] ?? 0) + 1; steps++; await P[0].waitForFunction(v => room.state.version > v, s.v).catch(() => die(`${kind} 点了没反应`));
  if (steps === 40) for (let k = 0; k < N; k++) { await P[k].waitForFunction(() => !busy, null, { timeout: 25000 }).catch(() => {}); await shot(k, "mid"); }
  if (steps === 24) { await P[N - 1].reload(); await P[N - 1].waitForSelector(".st"); }
  if (steps === 30) { await P[1].context().setOffline(true); await P[1].waitForTimeout(300); await P[1].context().setOffline(false); await P[1].waitForFunction(() => live, null, { timeout: 20000 }); }
  for (const [k, x] of P.entries()) if (await x.evaluate(() => { const s = room.state, m = room.me; return !s.done && ("tower" in s || "discard" in s || "seen" in s || s.players.some((p, i) => i !== m && (p.money !== null || (p.bid ?? -1) > -1))); })) bad.add(`${k + 1} 号看到了不该看的`);
}
if (s.done) {
  for (const p of P) await p.waitForSelector("#sheet .li >> nth=" + (N - 1), { timeout: 30000 }); await P[0].waitForTimeout(1500); for (let i = 0; i < N; i++) { await shot(i, "end"); for (const t of await P[i].evaluate(() => [...document.querySelectorAll("#sheet .li, #sheet .btn")].filter(e => { const r = e.getBoundingClientRect(); return r.bottom > innerHeight + 1 || r.right > innerWidth + 1; }).map(e => "终局出屏 " + e.textContent.slice(0, 10)))) bad.add(size(P[i]) + " " + t); }
  await P[0].click("text=再赛一场"); await P[N - 1].waitForFunction(() => room.state.version === 0 && !document.querySelector("#sheet"));
}
console.log(`淡季商队 ${N} 人 ${steps} 步 ${s.done ? "打完并再开一局" : "没打完"} ${((Date.now() - T0) / 1000).toFixed(0)}s`, JSON.stringify(Object.fromEntries(Object.entries(did).filter(([k]) => k[0] !== "$")))); console.log(bad.size ? [...bad].slice(0, 40).join("\n") : "版面没问题"); console.log(errors.length ? [...new Set(errors)].slice(0, 8).join("\n") : "无页面报错");
await b.close(); process.exit(bad.size || errors.length ? 1 : 0);
