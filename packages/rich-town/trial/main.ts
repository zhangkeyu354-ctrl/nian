// 试玩版：一个人对电脑，规则全部走正式引擎。画面是手绘舞台（stage/），显卡不支持的设备退回平面地图。
import { BIG, BIGS, CARD, CHANCES, COMPANIES, GOALS, GOD, GODS, CARDS, HORSES, HORSE_NAMES, MAGICS, MAPS, MINIS, miniPay, NEWS, NPC, NPCS, PET, PETS, POLICIES, ROLE, ROLES, ROUNDS, RULES, STREETS, TASKS, TILES, ahead, alive, allied, apply, bjTotal, botAct, buildCost, canBuild, canChain, canLast, cardPlayable, chainRent, chains, chairman, create, destPrize, diceEV, freeShares, handCap, income, leader, lotValue, mapOf, maxDice, mindScores, netValue, nextOf, owned, rentFor, rentOf, scapegoats, stationName, streetsOf, teamOf, upCost, waiting, worth, type Action, type BigType, type CardId, type Ev, type MiniId, type Mode, type Pend, type Prop, type Stake, type State, type TileId } from "../src/index.ts";
import { PLAY, botMini, show, tomb, tombFall } from "./minis.ts";
import type { Ctx } from "./minis2.ts";
import { layout, rect, view } from "./turn.ts";
import { SUPPORT, Stage, portraits } from "./stage/stage.ts";
import { pic } from "./doodle.ts";
import { frames } from "./stage/frame.ts";
import { OWNER, dark } from "./stage/pen.ts";
import { KIND } from "./stage/world.ts";
const $ = (i: string) => document.getElementById(i)!; const C = OWNER, CT = OWNER.map((c) => dark(c, 0.74)), NM = ["你", "紫薯", "阿柴", "闪电", "圆子", "豆包", "海带", "年糕"];
let s: State, bubble: Record<number, { t: string; mood: string; end: number }> = {}, pos: TileId[] = [], busy = false, fast = false, log: string[] = [], picking: { ok: Set<TileId>; f: (t: TileId) => void; msg: string } | null = null, gen = 0;
let st: Stage | null = null, face: string[] = [], lead = { p: -1, left: 0 }, seen: Pend | null = null;
const wide = () => true; const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, fast ? ms * 0.35 : ms)); const nm = (p: number) => `<b style="color:${CT[p]}">${NM[p]}</b>`; const fm = (n: number) => Math.round(n).toLocaleString("en-US");
const fixP = (t: string) => t.replace(/P(\d)/g, (_, i) => NM[+i]);
const save = () => { try { localStorage.setItem("rich-town-trial-3", JSON.stringify({ s, log })); } catch { /* 存不了就算了 */ } };

/* ---------- 地图 ---------- */
/** 功能格：颜色、名字 */
const K = Object.fromEntries(Object.entries(KIND).map(([k, [name, col]]) => [k, [col, name]]));
const rowsOf = () => Math.max(...mapOf(s).tiles.map((t) => TILES[t].row)) + 1;
/** 格子位置换成画面坐标：竖屏按原样放，横屏转九十度。 */
function at(col: number, row: number): [number, number] { const n = rowsOf(); return wide() ? [5.6 + row * (158.8 / (n - 1)), 6 + col * 7.95] : [5 + col * 8.18, 137 - row * (132 / (n - 1))]; }
const xy = (t: TileId) => at(TILES[t].col, TILES[t].row);
const FACE: Record<string, string> = { good: "M-1.1 .5q1.1 1.2 2.2 0", bad: "M-1.1 1.2q1.1 -1.2 2.2 0", wow: "M-.4 .8a.4 .5 0 1 0 .8 0a.4 .5 0 1 0 -.8 0" };
const HUE = [8, 28, 200, 220, 320, 285, 140, 40, 175, 340, 15, 190, 240, 260, 60];
function drawMap() {
  if (st) return;
  const w = wide(), W = w ? 170 : 100, H = w ? 99 : 142, n = rowsOf(), tw = w ? Math.min(9.6, 158.8 / (n - 1) - 0.45) : 7.75, th = w ? 7.1 : Math.min(7.6, 132 / (n - 1) - 0.6); const o: string[] = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="地图">`];
  for (const t of mapOf(s).tiles) for (const n of TILES[t].next) { const [a, b] = xy(t), [c, d] = xy(n); o.push(`<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="${s.closed?.at === t && s.closed.to === n ? "#c8452f" : "#aebcae"}" stroke-width="2.6"/>`); }
  if (s.cut) { const [a, b] = xy(s.cut.at), [c, d] = xy(s.cut.to); o.push(`<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="#2c6e63" stroke-width="1.6" stroke-dasharray="3 2"/>`); }
  for (const t of mapOf(s).tiles) {
    const T = TILES[t], [x, y] = xy(t), q = s.props[t], hot = picking?.ok.has(t), dim = picking && !hot; const col = T.price ? (q ? C[q.owner] : "#fff") : "#d5ded2"; const nmz = T.price ? (q?.type && q.type !== "chain" ? BIG[q.type].name : T.kind === "big" ? "大地块" : T.name) : K[T.kind][1]; const f = w ? 2.35 : nmz.length > 3 ? 1.9 : 2.4; const ink = q ? "#fff" : T.price ? "#26312b" : K[T.kind][0]; const sealed = T.street >= 0 && s.seal[T.street], up = T.street >= 0 && s.raise[T.street];
    o.push(`<g data-t="${t}" style="cursor:pointer" opacity="${dim ? 0.35 : 1}"><rect x="${x - tw / 2}" y="${y - th / 2}" width="${tw}" height="${th}" rx="1.2" fill="${col}" stroke="${hot ? "#f0b429" : s.dest === t ? "#f0b429" : q || !T.price ? "#ffffff" : "#b9c6b9"}" stroke-width="${hot || s.dest === t ? 1 : 0.35}"/><text x="${x}" y="${y + (T.price ? (w ? 0.2 : 0.45) : 0.8)}" text-anchor="middle" font-size="${f}" font-weight="600" fill="${ink}">${nmz}</text>`);
    if (T.street >= 0) o.push(`<rect x="${x - tw / 2 + 0.5}" y="${y - th / 2 + 0.5}" width="${tw - 1}" height=".9" rx=".45" fill="hsl(${HUE[T.street - mapOf(s).streets[0]]} 62% ${q ? 82 : 58}%)"/>`);
    if (T.price) o.push(`<text x="${x}" y="${y + (w ? 2.75 : 2.6)}" text-anchor="middle" font-size="${f * 0.86}" fill="${q ? "#fff" : "#66736b"}">${q ? (q.mort ? "抵押" : q.type === "chain" ? "连锁" : q.lv ? "▮".repeat(q.lv) : "空地") : T.price}</text>`);
    const mk = s.blocks[t] ? (s.blocks[t] === "mine" ? ["雷", "#26312b"] : ["障", "#b5562a"]) : s.gods[t] ? [GOD[s.gods[t]].name[0], GOD[s.gods[t]].good ? "#e2a21c" : "#40364e"] : s.npcs[t] ? [NPC[s.npcs[t]].name[0], "#7a3fa0"] : s.pets[t] ? [PET[s.pets[t]].name.slice(-1), "#2f8f86"] : s.closed?.at === t ? ["禁", "#c8452f"] : s.chests.includes(t) ? ["箱", "#8a5a2a"] : s.dest === t ? ["终", "#f0b429"] : s.coins[t] ? ["", "#f0b429"] : sealed ? ["封", "#5a675f"] : up ? ["涨", "#c8452f"] : null;
    if (mk) o.push(`<circle cx="${x + tw / 2 - 0.6}" cy="${y - th / 2 + 0.4}" r="${mk[0] ? 1.75 : 0.9}" fill="${mk[1]}" stroke="#fff" stroke-width=".35"/><text x="${x + tw / 2 - 0.6}" y="${y - th / 2 + 1.15}" text-anchor="middle" font-size="2.1" fill="#fff">${mk[0]}</text>`);
    o.push("</g>");
  }
  // 中间空地：回合、奖金池、最近发生的事
  const two = s.map === 1, [ix, iy] = at(5.5, two ? 13 : 15), [dx, dy] = at(5.5, two ? 5 : 3), [lx, ly] = two ? at(7.7, 9) : at(5.5, 9);
  o.push(`<text x="${ix}" y="${iy - 4}" text-anchor="middle" font-size="4.2" font-weight="700" fill="#26312b">第 ${Math.min(s.round + 1, s.rounds)} / ${s.rounds} 轮</text>${[`奖金池 ${fm(s.pool)} 元`, `目的地：${TILES[s.dest].name}`, ...(s.mayor >= 0 ? [`市长：${NM[s.mayor]}`] : [])].map((t, i) => `<text x="${ix}" y="${iy + 0.6 + i * 4}" text-anchor="middle" font-size="2.8" fill="#4d5a52">${t}</text>`).join("")}`);
  s.lastDice.forEach((d, i) => { const x = dx + (i - (s.lastDice.length - 1) / 2) * 9; o.push(`<rect x="${x - 3.6}" y="${dy - 3.6}" width="7.2" height="7.2" rx="1.4" fill="#fff" stroke="#c9d3c6" stroke-width=".4"/><text x="${x}" y="${dy + 1.8}" text-anchor="middle" font-size="5.2" font-weight="700" fill="#c8452f">${d}</text>`); });
  if (!w) log.slice(-4).forEach((l, i, z) => o.push(`<text x="${lx}" y="${ly - 6 + i * 4.2}" text-anchor="middle" font-size="${two ? 2.4 : 2.7}" fill="#26312b" opacity="${0.45 + 0.55 * (i + 1) / z.length}">${l.replace(/<[^>]+>/g, "").slice(0, two ? 22 : 29)}</text>`));
  s.players.map((P, i) => [P, i] as const).reverse().forEach(([P, i]) => { if (P.out) return; const same = pos.map((t, k) => (t === pos[i] && !s.players[k].out ? k : -1)).filter((k) => k >= 0), [x, y] = xy(pos[i]), k = same.indexOf(i), px = Math.max(3.6, Math.min(W - 3.6, x + (k - (same.length - 1) / 2) * 3.4)), py = y - th / 2 - 0.2; o.push(`<circle cx="${px}" cy="${py}" r="2.35" fill="${C[i]}" stroke="#fff" stroke-width=".7"/><text x="${px}" y="${py + 0.85}" text-anchor="middle" font-size="2.4" font-weight="700" fill="#fff">${NM[i][0]}</text>`); if (i === s.cur && !s.over) o.push(`<circle cx="${px}" cy="${py}" r="3.3" fill="none" stroke="#f0b429" stroke-width=".8"/>`); const b = bubble[i]; if (b && b.end > Date.now()) { const wd = b.t.length * 2.7 + 7.5, bx = Math.max(1, Math.min(W - wd - 1, px - 5)), by = Math.max(1, py - 10); o.push(`<rect x="${bx}" y="${by}" width="${wd}" height="6" rx="3" fill="#26312b"/><circle cx="${bx + 3.2}" cy="${by + 3}" r="2.2" fill="#ffd45c"/><circle cx="${bx + 2.4}" cy="${by + 2.5}" r=".35"/><circle cx="${bx + 4}" cy="${by + 2.5}" r=".35"/><path transform="translate(${bx + 3.2} ${by + 3})" d="${FACE[b.mood]}" stroke="#26312b" stroke-width=".4" fill="none"/><text x="${bx + 6.2}" y="${by + 4}" font-size="2.7" fill="#fff">${b.t}</text>`); } });
  o.push("</svg>"); $("map").innerHTML = o.join("");
}
$("map").onclick = (e) => { const t = (e.target as Element).closest("[data-t]")?.getAttribute("data-t"); if (!t) return; if (picking) { if (picking.ok.has(t)) { const f = picking.f; picking = null; f(t); } return; } tileInfo(t); };
function pickTile(msg: string, l: TileId[], f: (t: TileId) => void) { close(); if (!l.length) { toast("现在没有合适的格子"); return; } picking = { ok: new Set(l), f, msg }; st?.mark(l); draw(); }

/* ---------- 面板 ---------- */
/** 玩家身上的状态，做成小标签。 */
const tagsOf = (P: State["players"][number], i: number) => `${P.god ? `<span class="tag ${GOD[P.god.id].good ? "" : "bad"}">${GOD[P.god.id].name} ${P.god.left}</span>` : ""}${P.bomb ? `<span class="tag bad">炸弹 ${P.bomb}</span>` : ""}${P.stuck ? `<span class="tag bad">停 ${P.stuck}</span>` : ""}${P.car ? `<span class="tag">汽车 ${P.car}</span>` : ""}${P.turtle ? '<span class="tag bad">乌龟</span>' : ""}${P.pet ? `<span class="tag">${{ dog: "守护犬", cat: "招财猫", rat: "小跟班", ghost: "小幽灵", slime: `史莱姆 ${P.pet.n}` }[P.pet.id]}</span>` : ""}${P.truck ? `<span class="tag">工程车 ${P.truck}</span>` : ""}${P.sleep ? '<span class="tag bad">梦游</span>' : ""}${P.back ? '<span class="tag bad">倒走</span>' : ""}${P.stay ? '<span class="tag bad">停留</span>' : ""}${s.bounty.some((b) => b.on === i) ? '<span class="tag bad">悬赏</span>' : ""}${i && allied(s, 0, i) && !s.mode.team ? '<span class="tag">盟友</span>' : ""}`;
function drawPlayers() {
  const r = leader(s); $("ps").className = s.n > 4 ? "many" : "";
  $("ps").innerHTML = s.players.map((P, i) => `<button class="pl" style="--c:${C[i]};--f:var(--f-${st?.user?.p === i ? "see" : i === s.cur && !s.over ? "on" : "p"}${i})${P.out ? ";opacity:.45" : ""}" data-p="${i}" aria-label="看${NM[i]}">${face[i] ? `<img src="${face[i]}" alt="">` : ""}<span class="in"><b><span>${NM[i]}</span><small>${P.out ? "出局" : `${s.mode.team ? "甲乙丙丁"[teamOf(s, i)] + "队 " : ""}第${r.indexOf(i) + 1}`}</small></b><span class="m">${fm(P.cash)}</span></span><span class="s">${tagsOf(P, i) || (!view.small && s.n < 5 ? `点券 ${P.pt}` : "")}</span></button>`).join("");
  $("bar").innerHTML = `<span>第 ${Math.min(s.round + 1, s.rounds)} 轮，共 ${s.rounds} 轮</span><button data-v="dest">目的地 <b>${TILES[s.dest].name}</b></button><button data-v="pool">奖金池 <b>${fm(s.pool)}</b></button>${s.mayor >= 0 ? `<span>市长 <b>${NM[s.mayor]}</b></span>` : ""}`; viewBar();
}
/** 右下角的镜头按钮：看全图、回到棋子、看这个人的资料。 */
function viewBar() { const u = st?.user, w = u?.p; $("view").innerHTML = !st ? "" : `${w !== undefined ? `<button data-v="info" class="lit">${NM[w]}的资料</button>` : ""}${u ? `<button data-v="back" class="lit">回到棋子</button>` : ""}${u?.map ? "" : `<button data-v="map">全图</button>`}`; }
$("ps").onclick = (e) => { const p = (e.target as Element).closest("[data-p]")?.getAttribute("data-p"); if (!p) return; if (!st || picking || st.user?.p === +p || s.players[+p].out) playerInfo(+p); else { st.watch(+p); drawPlayers(); } };
const poolTile = () => mapOf(s).tiles.find((t) => TILES[t].kind === "pool") ?? mapOf(s).start;
for (const id of ["bar", "view"]) $(id).onclick = (e) => { const v = (e.target as Element).closest("[data-v]")?.getAttribute("data-v"); if (!v) return; if (!st) { if (v === "dest") tileInfo(s.dest); else if (v === "pool") tileInfo(poolTile()); return; } if (v === "map") { insets(true); st.overview(); } else if (v === "back") st.release(); else if (v === "info") playerInfo(st.user!.p!); else st.visit(v === "dest" ? s.dest : poolTile()); drawPlayers(); };
let toastT = 0; function toast(t: string, ms = 1300) { const b = $("toast"); b.innerHTML = t; b.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => b.classList.remove("on"), fast ? ms * 0.5 : ms) as unknown as number; }
type Btn = [string, () => void, string?, boolean?];
let acts: (() => void)[] = []; const B = ([t, f, c, off]: Btn) => { acts.push(f); return `<button class="${c ?? ""}" data-f="${acts.length - 1}" ${off ? "disabled" : ""}>${t}</button>`; };
const wire = (n: HTMLElement) => (n.onclick = (e) => { const b = (e.target as Element).closest("[data-f]") as HTMLButtonElement | null; if (b && !b.disabled) acts[+b.dataset.f!](); });
wire($("pn")); wire($("box"));
/** 只飘几个按钮、不要底板的样子：掷骰和等别人的时候用，少挡画面。 */
function bare(cap: string, rows: Btn[][]) { $("pn").className = "bare"; $("pn").innerHTML = `${cap ? `<span class="cap">${cap}</span>` : ""}${rows.map((r) => `<div class="row">${r.map(B).join("")}</div>`).join("")}`; }
function panel(h: string, sub: string, b: Btn[] = [], more = "") { $("pn").className = ""; $("pn").innerHTML = `<h3>${h}</h3><div class="sub">${sub}</div>${more}<div class="row">${b.map(B).join("")}</div>`; }
function dialog(h: string, body: string, canClose = true) { $("box").innerHTML = `<div class="top"><h3>${h}</h3>${canClose ? B(["关闭", close]) : ""}</div>${body}`; $("dlg").classList.add("on"); }
function close() { $("dlg").classList.remove("on"); }
/** 名单里的小头像 */
const fc = (p: number) => (face[p] ? `<img class="fc" src="${face[p]}" alt="">` : "");
const item = (t: string, sub: string, b: Btn[], cur = false) => `<div class="it ${cur ? "cur" : ""}"><div><b>${t}</b><small>${sub}</small></div>${b.map(B).join("")}</div>`;
function draw() { acts = $("dlg").classList.contains("on") ? acts : []; drawPlayers(); drawMap(); if (st && !busy) st.sync(s); $("log").innerHTML = log.slice(-60).reverse().map((l) => `<div>${l}</div>`).join(""); if (!busy) { decide(); aim(); } fit(); }
/** 等人做决定的时候，镜头该看哪儿。 */
function aim() { const d = s.pend; if (!st || !d || s.over) return; if (d !== seen && !picking) { seen = d; if (d.p === 0) st.release(); if (d.p >= 0) { if (d.k === "fork" && d.p === 0) st.fork(0, d.options); else { st.unmark(); if ((d.k === "buy" || d.k === "rent" || d.k === "build") && TILES[d.tile].price) st.look(d.tile); else if (d.k === "act" || d.k === "stuck") st.follow(d.p, d.p ? 13.5 : 14.5); else if (d.k !== "fork") st.face(d.p); } } } }
function fit() { insets(!!st?.user?.map); }
/** 界面挡住多少，镜头就让开多少。只有几个按钮的时候少让一点，看全图时全让开。 */
function insets(full: boolean) { if (!st) return; const p = rect($("side")), t = rect($("ps")).bottom, k = !full && $("pn").className ? 0.55 : 1; st.inset(view.small && !full ? t * 0.55 : t, 0, (view.w - p.left) * k); }
const me = () => s.players[0];

async function act(p: number, a: Action) {
  if (busy) return; const my = gen; const e = apply(s, p, a); if (e) { toast(e); return; } busy = true; if (st) { st.unmark(); if (p === 0) st.release(); } bare(`${NM[s.cur]}的回合`, []);
  await playEv(s.ev, my); if (my !== gen) return; pos = s.players.map((P) => P.pos); busy = false; lead = { p: -1, left: 0 }; save(); draw(); void loop();
}
async function playEv(l: Ev[], my: number) {
  fit(); for (const [i, x] of l.entries()) {
    if (my !== gen) return; const who = x.p !== undefined ? nm(x.p) + " " : ""; const t = x.text ? fixP(x.text) : "";
    if (x.k === "say") { speak(x.p!, String(x.text), "good"); continue; }
    if (st && x.k === "step") { let n = 0; while (l[i + n + 1]?.k === "step" && l[i + n + 1].p === x.p) n++; const f = s.pend?.k === "fork" && s.pend.p === x.p ? s.pend.left : 0; lead = { p: x.p!, left: n + f }; await st.step(x.p!, x.tile as TileId); st.touch(s, x.tile as TileId); if (!n) st.settle(x.p!); continue; }
    if (st && x.k === "roll") { await st.roll(x.p!, x.dice as number[]); lead = { p: x.p!, left: l[i + 1]?.k === "step" ? (x.n as number) : 0 }; toast(`${who}掷出 ${x.n} 点`, 800); continue; }
    if (x.k === "step") { pos[x.p!] = x.tile as TileId; drawMap(); await wait(120); continue; }
    if (x.k === "jump") { pos[x.p!] = x.tile as TileId; drawMap(); }
    if (x.k === "roll") { drawMap(); toast(`${who}掷出 ${x.n} 点`, 700); await wait(520); continue; }
    if (x.k === "round") { log.push(`<b>${t}</b>`); continue; }
    if (x.k === "horse") { await horseResult(x); continue; }
    if (x.k === "mini") { await miniResult(x); continue; }
    if (x.k === "bj" && x.p !== 0) { log.push(who + "玩二十一点，" + t); continue; }
    if (!t) { if (st) await st.cue(x, s); continue; }
    const extra = x.extra ? `（${fixP(String(x.extra))}）` : ""; const to = x.to !== undefined && x.k !== "magic" ? `，给${NM[x.to as number]}` : ""; const line = who + t + (x.k === "rent" || x.k === "toll" || x.k === "use" && x.to !== undefined ? to.replace("给", x.k === "use" ? "对" : "给") : "") + extra; log.push(line);
    const mineEv = x.p === 0 || x.to === 0 || ["news", "auction", "lotto", "broke", "out", "vote", "policy", "fund"].includes(x.k); if (!st || x.k !== "use") toast(line, mineEv ? 1500 : 900); react(x); if (st) await Promise.all([st.cue(x, s), st.sleep(mineEv ? 1000 : 480)]); else await wait(mineEv ? 1150 : 520);
  }
}
const speak = (p: number, t: string, mood: string) => { if (st) { st.say(p, t, mood); return; } bubble[p] = { t, mood, end: Date.now() + 2400 }; drawMap(); };
/** 电脑看到大事会说句话。 */
function react(x: Ev) { const r = Math.random(); if (x.k === "rent" && (x.n as number) > 1200 && r < 0.5) { if (x.to) speak(x.to as number, ["谢谢老板", "欢迎再来", "今晚吃火锅"][ri(3)], "good"); if (x.p) speak(x.p, ["我的钱啊", "下次绕路走", "记住你了"][ri(3)], "bad"); } else if ((x.k === "jump" || x.k === "wreck") && x.p && r < 0.35) speak(x.p, ["谁干的？", "太过分了", "别得意"][ri(3)], "bad"); else if (x.k === "reach" && x.p && r < 0.5) speak(x.p, "我先到啦", "good"); }
const setFast = (v: boolean) => { fast = v; if (st) st.speed = v ? 0.42 : 1; };
const ri = (n: number) => Math.floor(Math.random() * n);
async function loop() {
  if (busy || s.over || !s.pend) return; const d = s.pend, my = gen;
  if (d.k === "mini") { void runMini(); return; } const w = waiting(s); if (d.p < 0) { if (!w.includes(0)) crowd(); return; }
  if (d.p === 0) return; await wait(d.k === "act" ? 380 : 260); while (my === gen && $("dlg").classList.contains("on")) await wait(150); if (my !== gen || busy || s.pend !== d) return; void act(d.p, botAct(s, d.p));
}
/** 大家一起决定的事：电脑先交，最后一个人交完才播放结果。 */
function crowd(mine?: Action) { const w = waiting(s), last = w.includes(0) ? 0 : w.at(-1)!; for (const p of w) if (p !== last) apply(s, p, botAct(s, p)); void act(last, last === 0 ? mine! : botAct(s, last)); }

/* ---------- 轮到你 ---------- */
const rentLine = (t: TileId) => { const q = s.props[t]; return q ? `现在停下付 ${fm(rentOf(s, t))}` : ""; };
function decide() {
  if (s.over) { over(); return; } const d = s.pend; if (!d) return;
  if (picking) { panel("选一个格子", picking.msg, [["取消", () => { picking = null; seen = null; st?.unmark(); st?.release(); draw(); }]]); return; }
  if (d.k === "mini") return; if (d.p < 0 && !waiting(s).includes(0)) { panel("等一下", "别人在决定"); return; }
  if (d.p > 0) { bare(`${NM[d.p]}的回合`, [[[fast ? "正常速度" : "加快", () => { setFast(!fast); draw(); }], ["更多", more]]]); return; }
  const P = me();
  switch (d.k) {
    case "act": { const m = maxDice(P);
      const risk = (k: number) => { const t = ahead(P.pos, k * 6, s).filter((t) => s.props[t] && s.props[t].owner !== 0); return t.length ? Math.max(...t.map((t) => rentFor(s, 0, t))) : 0; };
      const top = risk(m); bare(P.stay ? "中了停留卡，这回合原地再停一次" : P.turtle ? "中了乌龟卡，这回合只能走 1 步" : P.back ? "中了转向卡，这回合倒着走" : top ? `前面最贵的租金 ${fm(top)}` : "", [[...(canLast(s, 0) ? [["绝境挑战", lastFight, "alt"] as Btn] : []), [`道具 ${P.cards.length}`, cards, "", !P.cards.length], ["更多", more]], Array.from({ length: m }, (_, i): Btn => [`掷 ${i + 1} 颗`, () => act(0, { a: "roll", dice: i + 1 }), i === m - 1 ? "go" : "alt"])]); break; }
    case "stuck": panel("这回合要休息", `还要停 ${P.stuck} 回合`, [[`花 ${RULES.bail} 点券马上走`, () => act(0, { a: "bail" }), "go", P.pt < RULES.bail], ["休息", () => act(0, { a: "wait" })]]); break;
    case "fork": { const V = mapOf(s).via, inc = (v: "big" | "mid" | "small") => { const o = P.via; P.via = v; const r = income(s, 0) + RULES.wage[v]; P.via = o; return r; }; panel(P.back ? "倒着走到路口，走哪边？" : "到路口了，走哪边？", `还剩 ${d.left} 步。目的地在${TILES[s.dest].name}`, d.options.map((o, i): Btn => { const v = V[o] ?? (s.cut?.at === P.pos && s.cut.to === o ? "small" : P.via), S = STREETS[TILES[o].street]; return [`${s.cut?.at === P.pos && s.cut.to === o ? "走近道，到" : V[o] === "small" ? "拐进小圈，到" : V[o] === "mid" ? "拐进中圈，到" : "直走，到"}${S?.name ?? TILES[o].name}${P.back ? "" : `<br><small>到银行约拿 ${fm(inc(v))}</small>`}`, () => act(0, { a: "go", to: o }), i ? "alt" : "go"]; })); break; }
    case "buy": { const T = TILES[d.tile], S = STREETS[T.street], n = S ? S.tiles.filter((t) => s.props[t]?.owner === 0).length : 0; panel(d.seize ? `土地公帮你拿下${T.name}？` : `买下${T.name}？`, `${S ? `${S.name}，你已有 ${n} / ${S.tiles.length} 块。` : "大地块，盖楼时可以选商场、酒店、加油站、研究所或公园。"}空地租 ${fm(T.price * RULES.curve[0])}，盖满 ${fm(T.price * RULES.curve[5])}。买完还剩 ${fm(P.cash - d.price)} 元${d.seize ? "" : "，下次走到这里才能盖楼"}`, [[`花 ${fm(d.price)} 买下`, () => act(0, { a: "yes" }), "go"], ["不买", () => act(0, { a: "no" })]]); break; }
    case "build": buildPanel(d.tile); break;
    case "rent": panel(`要付租 ${fm(d.amount)} 元`, `${NM[s.props[d.tile].owner]}的${TILES[d.tile].name}`, [...(P.cards.includes("free") ? [["用免租卡", () => act(0, { a: "free" }), "go"] as Btn] : []), ...(P.cards.includes("buy") ? [[`用购地卡，${fm(d.buyout)} 买下`, () => act(0, { a: "buy" }), "alt", P.cash < d.buyout] as Btn] : []), ["付钱", () => act(0, { a: "pay" })]]); break;
    case "bank": bank(); break; case "shop": shop(); break;
    case "chance": { const c = CHANCES[d.idx]; panel(c.text, "选一个", c.options.map((o, i): Btn => [o.text, () => act(0, { a: "pick", i }), i ? "alt" : "go", !!o.fx.cash && o.fx.cash < 0 && P.cash < -o.fx.cash])); break; }
    case "magic": panel("魔法屋", "选一种魔法，再选对谁用", MAGICS.filter((m) => d.ids.includes(m.id)).map((m): Btn => [m.text, () => who("对谁用？", (to) => act(0, { a: "cast", id: m.id, to }), true), m.bad ? "" : "alt"])); break;
    case "lotto": panel("买一注乐透？", `${RULES.lotto.price} 元一注，奖金池 ${fm(s.pool)} 元，每 5 轮开奖`, [...Array.from({ length: 10 }, (_, i): Btn => [`${i + 1}`, () => act(0, { a: "num", n: i + 1 })]), ["不买", () => act(0, { a: "no" })]]); break;
    case "stake": panel("娱乐城", `你有 ${P.pt} 点券。二十一点是自己和庄家比，赛马是大家一起押`, [["开一场赛马", () => act(0, { a: "horse" }), "alt"], ["二十一点押 20", () => act(0, { a: "s", stake: 20 }), "go", P.pt < 20], ["押 40", () => act(0, { a: "s", stake: 40 }), "go", P.pt < 40], ["不玩", () => act(0, { a: "s", stake: 0 })]]); break;
    case "bj": panel(`你 ${bjTotal(d.me)} 点，庄家亮出 ${d.house[0]}`, `你的牌：${d.me.join("、")}`, [["再要一张", () => act(0, { a: "hit" }), "alt"], ["停", () => act(0, { a: "stand" }), "go"]]); break;
    case "duel": duel(); break;
    case "wager": { const m = d.stake.mine!, t = d.stake.theirs!; panel(`${NM[d.from]}想和你赌地`, `他押${TILES[m].name}（现值 ${fm(lotValue(s, m))}），你押${TILES[t].name}（现值 ${fm(lotValue(s, t))}）。赢的人两块都拿`, [["赌", () => act(0, { a: "yes" }), "go"], ["不赌，普通决斗", () => act(0, { a: "no" })]]); break; }
    case "lend": panel(`${NM[d.from]}想借 ${fm(d.n)} 元`, `${RULES.friendLoan.rounds} 轮后自动还你 ${fm(d.n * (1 + d.rate))}`, [["借", () => act(0, { a: "yes" }), "go", P.cash < d.n], ["不借", () => act(0, { a: "no" })]]); break;
    case "react": { const secret = CARD[d.card].anon && alive(s).length > 2, target = d.x.tile ? `你的${TILES[d.x.tile as TileId].name}` : "你"; panel(`${secret ? "有人" : NM[d.by]}对${target}用了${CARD[d.card].name}`, CARD[d.card].text, [...d.options.map((c): Btn => [c === "shield" ? "护身符挡掉" : c === "mirror" ? "反弹镜弹回去" : "嫁祸给别人", () => (c === "blame" ? who("嫁祸给谁？", (to) => act(0, { a: "use", use: c, to }), false, true, scapegoats(s, d)) : act(0, { a: "use", use: c })), c === "shield" ? "alt" : "go"]), ["认了", () => act(0, { a: "take" })]]); break; }
    case "guess": panel(`是谁用了${CARD[d.card].name}？`, `猜对了，他赔你 ${RULES.guess} 元；猜错没事`, [...alive(s).filter((i) => i).map((i): Btn => [NM[i], () => act(0, { a: "guess", to: i }), "alt"])]); break;
    case "metro": panel("地铁站", `花 ${RULES.metro} 元坐到另一站。到站不触发格子，工资按小圈算`, [...d.options.map((t): Btn => [`${stationName(t)}`, () => act(0, { a: "ride", to: t }), "alt"]), ["不坐", () => act(0, { a: "no" })]]); break;
    case "task": panel("任务板", "接一个小任务，做完马上拿奖", [["不接", () => act(0, { a: "no" })]], `<div class="list">${TASKS.filter((t) => d.ids.includes(t.id)).map((t) => item(t.text, `${t.turns} 回合内，奖 ${t.cash} 元${t.pt ? `和 ${t.pt} 点券` : ""}`, [["接", () => act(0, { a: "take", id: t.id }), "alt"]])).join("")}</div>`); break;
    case "policy": panel("你当选市长，选一条政策", "马上生效", [], `<div class="list">${POLICIES.filter((q) => d.ids.includes(q.id)).map((q) => item(q.name, q.text, [["就这条", () => act(0, { a: "sign", id: q.id }), "alt"]])).join("")}</div>`); break;
    case "vote": panel({ mayor: "选市长，投给谁？", tax: "投票：谁来交 600 元税？", gift: "投票：谁该拿 600 元补助？" }[d.kind], d.kind === "mayor" ? "当选的人能定一条政策，可以投自己" : "得票最多的人算数", alive(s).map((i): Btn => [`${NM[i]}<br><small>${fm(worth(s, i))}</small>`, () => crowd({ a: "vote", to: i }), i ? "alt" : "go"])); break;
    case "fund": panel("集体投资，出 500 元吗？", `过半的人出钱，出钱的人各拿回 ${RULES.fund.out}；不够就只退 ${RULES.fund.back}`, [["出 500", () => crowd({ a: "fund", yes: true }), "go", P.cash < RULES.fund.in], ["不出", () => crowd({ a: "fund", yes: false })]]); break;
    case "horse": horse(d.odds); break; case "auction": auction(d); break;
    case "deal": { const S = STREETS[TILES[d.tile].street]; const g = S && S.tiles.every((t) => t === d.tile || s.props[t]?.owner === d.from); panel(`${NM[d.from]}想买你的${TILES[d.tile].name}`, `出价 ${fm(d.price)}，这块地现值 ${fm(lotValue(s, d.tile))}${g ? "。卖了他就集齐这条街" : ""}`, [["卖", () => act(0, { a: "yes" }), "go"], ["不卖", () => act(0, { a: "no" })]]); break; }
  }
}
function who(t: string, f: (p: number) => void, self = false, can = true, only = alive(s)) { dialog(t, `<div class="list">${s.players.map((P, i) => ((i || self) && only.includes(i) ? item(fc(i) + NM[i], `现金 ${fm(P.cash)}，总资产 ${fm(worth(s, i))}，道具 ${P.cards.length} 张`, [["选", () => { close(); f(i); }, "alt"]]) : "")).join("")}</div>`, can); }
const bigPick = (t: TileId, f: (b: BigType) => void, not?: string) => dialog("盖什么？", `<div class="list">${BIGS.filter((b) => b.id !== not).map((b) => item(b.name, b.text, [["选", () => { close(); f(b.id); }, "alt"]])).join("")}</div>`);
/** 走到自己的地：盖几层，还是改成连锁店。 */
function buildPanel(t: TileId) {
  const q = s.props[t], T = TILES[t], cash = me().cash, big = T.kind === "big" && !q.type, n = chains(s, 0), max = Math.min(RULES.buildMax, RULES.maxLevel - q.lv), go = (k: number) => (big ? bigPick(t, (type) => act(0, { a: "build", n: k, type })) : act(0, { a: "build", n: k }));
  const rent = (k: number) => { q.lv += k; const r = rentOf(s, t); q.lv -= k; return r; };
  panel(`${q.lv ? "加盖" : "盖"}${q.type ? BIG[q.type as BigType].name : T.name}？`, `你走到了自己的地。现在 ${q.lv} 层${big ? "，先选盖哪种大建筑" : `，租金 ${fm(rentOf(s, t))}`}。一次最多盖 ${RULES.buildMax} 层`, [...Array.from({ length: max }, (_, i): Btn => [`盖 ${i + 1} 层，${fm(buildCost(s, t, 0, i + 1))}${big ? "" : `<br><small>租金到 ${fm(rent(i + 1))}</small>`}`, () => go(i + 1), i ? "alt" : "go", cash < buildCost(s, t, 0, i + 1)]), ...(canChain(s, 0, t) ? [[`开连锁店，${fm(buildCost(s, t, 0, 1))}<br><small>你会有 ${n + 1} 间，每间收 ${fm(chainRent(n + 1))}</small>`, () => act(0, { a: "build", n: 1, type: "chain" }), "", cash < buildCost(s, t, 0, 1)] as Btn] : []), ["这次不盖", () => act(0, { a: "no" })]]);
}
function cards() { dialog("你的道具", `<div class="list">${me().cards.map((c) => item(CARD[c].name, CARD[c].text, [["用", () => useCard(c), "alt", !cardPlayable(s, 0, c)]])).join("")}</div><div class="sub" style="margin-top:8px">免租卡、购地卡、护身符、反弹镜、嫁祸卡用得上的时候会问你，免罪卡自动生效</div>`); }
function useCard(c: CardId) {
  const go = (x: object = {}) => { close(); void act(0, { a: "card", card: c, ...x }); }, foe = Object.keys(s.props).filter((t) => s.props[t].owner !== 0), tall = (q: Prop) => q.lv > 0 || q.type === "chain";
  switch (CARD[c].target) {
    case "none": go(); break; case "player": who(`${CARD[c].name}，对谁用？`, (to) => go({ to })); break;
    case "anyone": who(`${CARD[c].name}，对谁用？`, (to) => go({ to }), true); break;
    case "warp": who("把谁送走？", (to) => pickTile(`点一个格子，把${NM[to]}送过去`, mapOf(s).tiles.filter((t) => t !== mapOf(s).start), (tile) => go({ to, tile })), true); break;
    case "big": pickTile("点一块自己的大建筑", owned(s, 0).filter((t) => TILES[t].kind === "big" && s.props[t].type), (tile) => bigPick(tile, (type) => go({ tile, type }), s.props[tile].type)); break;
    case "steps": dialog("走几步？", `<div class="list">${[1, 2, 3, 4, 5, 6].map((n) => { const e = [...new Set(reach(me().pos, n))]; return item(`${n} 步`, "到 " + e.map((t) => `${TILES[t].name}${s.props[t] && s.props[t].owner ? `（付 ${fm(rentOf(s, t, n))}）` : ""}`).join(" 或 "), [["走", () => go({ n }), "alt"]]); }).join("")}</div>`); break;
    case "own": pickTile("点一块自己的地，免费加盖", owned(s, 0).filter((t) => canBuild(s, 0, t) && (TILES[t].kind === "lot" || s.props[t].type)), (tile) => go({ tile })); break;
    case "foe": pickTile("点一块别人有楼的地", foe.filter((t) => tall(s.props[t]) && !((c === "hammer" || c === "guest") && s.props[t].mort)), (tile) => go({ tile })); break;
    case "near": pickTile("点前方 10 格以内的格子", ahead(me().pos, 10, s).filter((t) => t !== mapOf(s).start && (c === "missile" || !s.blocks[t])), (tile) => go({ tile })); break;
    case "land": { const plain = (t: TileId) => TILES[t].kind === "lot" && !s.props[t].type, fit = (m: TileId, t: TileId) => !s.props[m].mort && !s.props[t].mort && (c === "trade" ? Math.abs(TILES[m].price - TILES[t].price) <= 500 : plain(m) && plain(t) && s.props[m].lv !== s.props[t].lv && Math.abs(s.props[m].lv - s.props[t].lv) <= 2); pickTile("先点你想要的别人的地", foe.filter((t) => owned(s, 0).some((m) => fit(m, t))), (tile) => pickTile("再点拿去换的自己的地", owned(s, 0).filter((m) => fit(m, tile)), (mine) => go({ tile, mine }))); break; }
    case "street": dialog("选一条街", `<div class="list">${streetsOf(s).filter((S) => S.tiles.some((t) => s.props[t])).map((S) => item(S.name, S.tiles.map((t) => `${TILES[t].name}${s.props[t] ? `（${NM[s.props[t].owner]} ${s.props[t].lv} 层）` : ""}`).join("、"), [["选", () => go({ street: S.id }), "alt"]])).join("")}</div>`); break;
    case "company": dialog("选一家公司", `<div class="list">${COMPANIES.map((n, i) => item(n, `现价 ${s.price[i].toFixed(1)}，你有 ${me().stocks[i]} 股`, [["选", () => go({ co: i }), "alt"]])).join("")}</div>`); break;
  }
}
const reach = (from: TileId, n: number) => { let f = [from]; for (let i = 0; i < n; i++) f = f.flatMap((t) => nextOf(s, t, me().back)); return f; };
function stocks() {
  const P = me(); dialog("股票", `<div class="sub">有人在这些街付租时，公司按股份给你分红，股价也会涨。持股最多且满 20 股是董事长，每次到银行多拿 200 元。卖出收 2% 手续费</div><div class="list">${COMPANIES.map((n, i) => { const h = s.hist.at(-2)?.[i] ?? 100, up = s.price[i] - h, ch = chairman(s, i); const buy = (k: number) => { const e = apply(s, 0, { a: "stock", co: i, n: k }); if (e) toast(e); else { log.push(nm(0) + " " + s.ev[0].text); save(); drawPlayers(); stocks(); } }; return `<div class="it" style="flex-wrap:wrap"><div style="flex:1 1 100%"><b>${n}</b> <span class="num" style="color:${up >= 0 ? "#c8452f" : "#2f8f57"}">${s.price[i].toFixed(1)} ${up >= 0 ? "涨" : "跌"} ${Math.abs(up).toFixed(1)}</span><small>${streetsOf(s).filter((S) => S.company === i).map((S) => S.name).join("、")}。你有 ${P.stocks[i]} 股${ch >= 0 ? `，董事长是${NM[ch]}` : ""}，剩 ${freeShares(s, i)} 股</small></div>${B(["买 10 股", () => buy(10), "go", freeShares(s, i) < 10 || P.stocks[i] + 10 > RULES.stock.maxEach || P.cash < s.price[i] * 10])}${B(["卖 10 股", () => buy(-Math.min(10, P.stocks[i])), "", !P.stocks[i]])}</div>`; }).join("")}</div>`);
}
function trade() { const P = me(), F = RULES.friendLoan, d = s.debts.find((d) => d.from === 0), mine = s.cur === 0; dialog("谈生意", `<div class="list">${item("出价买别人的地", "每轮一次，对方答应才成交", [["选地", offer, "alt", mine ? s.offered : P.stat.offerRound === s.round + 1]])}${d ? item(`欠${NM[d.to]} ${fm(d.due)} 元`, `${d.left} 轮后自动扣`, [["提前还", () => quiet({ a: "repay", to: d.to }, trade), "alt", P.cash < d.due]]) : s.players.map((Q, i) => (i && !Q.out ? item(`${fc(i)}找${NM[i]}借钱`, `他有现金 ${fm(Q.cash)}。${F.rounds} 轮后还，利息两成`, [500, 1000, 2000].map((n): Btn => [`${n}`, () => { close(); void act(0, { a: "borrow", to: i, n, rate: 0.2 }); }, "", !mine || s.asked || Q.cash < n])) : "")).join("")}</div>`); }
const quiet = (a: Action, then?: () => void) => { const e = apply(s, 0, a); if (e) toast(e); else if (s.ev[0]?.text) log.push(nm(0) + " " + fixP(s.ev[0].text)); save(); draw(); then?.(); };
function more() { const d = s.pend; dialog("更多", `<div class="row">${[["股票", stocks], ["谈生意", trade, "", d?.p !== 0 && d?.k !== "act" || !!me().out], ["我的资产", () => playerInfo(0)], ["说句话", talk], [fast ? "正常速度" : "加快", () => { setFast(!fast); close(); draw(); }], ["玩法说明", help], ["重新开一局", start]].map((b) => B(b as Btn)).join("")}</div>`); }
const LINES: [string, string][] = [["谢谢老板", "good"], ["手下留情啊", "bad"], ["这块地我要了", "good"], ["不会吧", "wow"], ["下次轮到你", "bad"], ["来决斗", "good"], ["快点快点", "wow"], ["我还能翻盘", "good"]];
function talk() { dialog("说句话", `<div class="row">${LINES.map(([t, m]) => B([t, () => { close(); apply(s, 0, { a: "say", text: t }); speak(0, t, m); const o = alive(s).filter((i) => i), p = o[ri(o.length)]; if (p) setTimeout(() => speak(p, ["哼", "哈哈哈", "做梦吧", "你先还钱"][ri(4)], "good"), 900); }])).join("")}</div>`); }
function lastFight() { dialog("绝境挑战", `<div class="sub">你现在排最后，整局能用一次。挑一个小游戏全员一起玩，你拿第一就多得 ${RULES.last.cash} 元和 ${RULES.last.pt} 点券</div><div class="row">${MINIS.filter((m) => m.all && m.id !== "sealed").map((m) => B([m.name, () => { close(); void act(0, { a: "last", game: m.id }); }])).join("")}</div>`); }
function duel() {
  panel("决斗", "挑一个对手，再选赌什么"); who("挑一个人决斗", (to) => {
    const P = me(), O = s.players[to], go = (x: object = {}) => { close(); void act(0, { a: "vs", to, ...x }); }, clean = (p: number) => owned(s, p).filter((t) => !s.props[t].mort), pairs = clean(0).flatMap((m) => clean(to).filter((t) => Math.abs(lotValue(s, m) - lotValue(s, t)) <= 800).map((t) => [m, t])), k = (x: Stake): object => ({ stake: x });
    dialog(`和${NM[to]}赌什么？`, `<div class="list">${item("系统出奖", `看抽到哪个游戏，赢 ${RULES.miniDuel[0][0]} 到 ${RULES.miniDuel[2][0]} 点券，输的拿 ${RULES.miniDuel[0][1]} 到 ${RULES.miniDuel[2][1]}`, [["选", () => go(), "go"]])}${item("赌点券", `另外各押 ${RULES.duelPt}`, [["选", () => go(k("pt")), "alt", Math.min(P.pt, O.pt) < RULES.duelPt]])}${item("赌道具", "赢的人抽对方一张", [["选", () => go(k("card")), "alt", !P.cards.length || !O.cards.length]])}${item("抢现金", `输的付 ${RULES.duelCash} 元`, [["选", () => go(k("cash")), "alt", Math.min(P.cash, O.cash) < RULES.duelCash]])}${item("赌一块地", "对方答应才行，两块地现值相差 800 以内", [["选地", () => pickTile("先点自己拿来赌的地", [...new Set(pairs.map((x) => x[0]))], (mine) => pickTile(`再点${NM[to]}的地`, pairs.filter((x) => x[0] === mine).map((x) => x[1]), (tile) => go({ ...k("lot"), mine, tile }))), "alt", !pairs.length]])}</div>`, false);
  }, false, false);
}
function horse(odds: number[]) { let h = -1; const P = me(), paint = () => panel("赛马：押哪一匹？", h < 0 ? "赔得多的跑赢机会小" : `押${HORSE_NAMES[h]}，押多少？你有 ${P.pt} 点券`, h < 0 ? [...odds.map((o, i): Btn => [`${pic(`horse:${i}:0`, 30)}<br>${HORSE_NAMES[i]}<br><small>押 1 赔 ${HORSES[o].pay}</small>`, () => { h = i; paint(); }, "alt"]), ["不押", () => crowd({ a: "bet", h: 0, n: 0 })]] : [["10 点券", () => crowd({ a: "bet", h, n: 10 }), "alt", P.pt < 10], ["20 点券", () => crowd({ a: "bet", h, n: 20 }), "go", P.pt < 20], ["换一匹", () => { h = -1; paint(); }]]); paint(); }
/** 八秒的赛马演出，名次已经定好。 */
async function horseResult(x: Ev) {
  const win = x.win as number, bets = x.bets as Record<number, [number, number]>, pr = x.prize as Record<number, number>; dialog("赛马", `<div class="arena" style="height:262px;display:block">${HORSE_NAMES.map((n, i) => `<div style="position:absolute;top:${2 + i * 50}px;left:0;right:0;height:50px;border-bottom:2px dashed #26222c33;text-align:left;padding:14px 0 0 10px;font-size:15px;color:#6f6776"><i data-h="${i}" class="hz" style="position:absolute;left:44px;top:3px">${pic(`horse:${i}:0`, 44)}${pic(`horse:${i}:1`, 44)}</i>${n}</div>`).join("")}<div style="position:absolute;right:14px;top:0;bottom:0;width:12px;background:repeating-conic-gradient(#26222c 0 25%,#fffcf3 0 50%) 0 0/12px 12px"></div></div><div class="sub" style="margin-top:8px">${Object.entries(bets).filter(([, b]) => b[1]).map(([p, b]) => `${NM[+p]}押${HORSE_NAMES[b[0]]} ${b[1]}`).join("，") || "没人押"}</div><div id="hr"></div>`, false);
  const h = [...document.querySelectorAll<HTMLElement>("[data-h]")], T = (fast ? 2.5 : 7) * 1000, end = h.map((_, i) => (i === win ? 1 : 0.8 + Math.random() * 0.15)), wob = h.map(() => Math.random() * 6), w = h[0].parentElement!.clientWidth - 136, t0 = performance.now();
  await new Promise<void>((ok) => { const f = (t: number) => { const k = Math.min(1, (t - t0) / T); h.forEach((e, i) => (e.classList.toggle("s", Math.floor(t / 130 + i * 0.7) % 2 > 0), e.style.transform = `translateX(${w * Math.max(0, Math.min(1, k * end[i] + Math.sin(k * 9 + wob[i]) * 0.05 * (1 - k)))}px)`)); if (k < 1) requestAnimationFrame(f); else ok(); }; requestAnimationFrame(f); });
  log.push(fixP(x.text!)); await new Promise<void>((ok) => { $("hr").innerHTML = `<b>${HORSE_NAMES[win]}第一！</b> ${Object.entries(pr).filter(([, n]) => n).map(([p, n]) => `${NM[+p]}拿 ${n} 点券`).join("，") || "没人押中"}<div class="row">${B(["继续", () => { close(); ok(); }, "go"])}</div>`; });
}
function offer() { const l = Object.keys(s.props).filter((t) => s.props[t].owner !== 0 && !s.props[t].mort && lotValue(s, t) <= me().cash).sort((a, b) => near(b) - near(a)); function near(t: TileId) { const S = STREETS[TILES[t].street]; return S ? S.tiles.filter((x) => s.props[x]?.owner === 0).length : 0; } dialog("出价买别人的地", `<div class="sub">能帮你凑齐一条街的排在前面</div><div class="list">${l.slice(0, 14).map((t) => item(TILES[t].name, `${NM[s.props[t].owner]}的，${s.props[t].lv} 层，现值 ${fm(lotValue(s, t))}。同街你有 ${near(t)} 块`, [1.15, 1.35].map((k): Btn => { const p = Math.round(lotValue(s, t) * k / 10) * 10; return [`出 ${fm(p)}`, () => { close(); void act(0, { a: "offer", tile: t, price: p }); }, k > 1.2 ? "go" : "alt", me().cash < p]; }))).join("")}</div>`); }
function bank() { const P = me(); let dep = 0, loan = 0; const up = () => { const el = document.getElementById("bk"); if (el) el.innerHTML = `现金 ${fm(P.cash - dep + loan)}，存款 ${fm(P.dep + dep)}，欠款 ${fm(P.loan + loan)}`; }; const add = (d: number, l: number) => { const nd = Math.max(-P.dep, dep + d), nl = Math.max(-P.loan, Math.min(RULES.loanMax - P.loan, loan + l)); if (P.cash - nd + nl < 0) { toast("现金不够"); return; } dep = nd; loan = nl; up(); }; panel("到银行了", "存款每圈利息 5%，不怕查税和均富卡，买地要先取出来。借款每圈付一成利息，最后要还", [["办好了", () => act(0, { a: "ok", dep, loan }), "go"]], `<div id="bk" class="num" style="font-weight:600;margin-top:6px"></div><div class="row">${B(["存 1,000", () => add(1000, 0)])}${B(["取 1,000", () => add(-1000, 0)])}${B(["借 1,000", () => add(0, 1000)])}${B(["还 1,000", () => add(0, -1000)])}</div>`); up(); }
function shop() { const d = s.pend as Extract<State["pend"], { k: "shop" }>; panel(`${d.black ? "黑市" : "百货公司"}，你有 ${me().pt} 点券`, `道具 ${me().cards.length} / ${handCap(me())}${d.black ? "。半价，但四张里大约有一张是假货" : ""}`, [["逛完了", () => act(0, { a: "leave" }), "go"]], `<div class="list">${d.offer.map((o) => item(CARD[o.id].name, CARD[o.id].text, [[`${o.cost}`, () => quiet({ a: "get", card: o.id }), "alt", me().pt < o.cost || me().cards.length >= handCap(me())]])).join("")}${me().cards.map((c) => item(CARD[c].name, "你手里的", [[`卖 ${Math.round(CARD[c].cost * 0.4)}`, () => quiet({ a: "sellCard", card: c })]])).join("")}</div>`); }
function auction(d: Extract<Pend, { k: "auction" }>) { const T = TILES[d.tile], P = me(), v0 = lotValue(s, d.tile); const l = [0.7, 0.85, 1, 1.2].map((k) => Math.max(d.min ?? 0, Math.round(v0 * k / 10) * 10)); panel(`拍卖：${T.name}`, `${d.from !== undefined ? `${NM[d.from]}的地，${s.props[d.tile].lv} 层，至少 ${fm(d.min!)}。` : ""}暗标，出价最高的人买下。现值 ${fm(v0)}`, [...[...new Set(l)].map((v, i): Btn => [fm(v), () => crowd({ a: "bid", bid: v }), i === 1 ? "go" : "alt", P.cash < v]), ["不要", () => crowd({ a: "bid", bid: 0 })]]); }

/* ---------- 小游戏 ---------- */
let miniOn = false;
async function runMini() {
  if (miniOn) return; miniOn = true; const d = s.pend as Extract<State["pend"], { k: "mini" }>, M = MINIS.find((m) => m.id === d.game)!, my = gen, duel = !d.all; const foes = d.who.filter((p) => p !== 0); const raw: Record<number, number> = {}; foes.forEach((p) => (raw[p] = botMini[d.game]()));
  // 没有真人参加的对抗，电脑分数随便给一个就行
  if (!d.who.includes(0) && d.game === "pass") foes.forEach((p, i) => (raw[p] = i ? 10 + ri(40) : 0));
  panel(M.name, M.text); let bet = -1; const ctx: Ctx = { foes: foes.map((p) => ({ p, name: NM[p] })), pt: me().pt, prize: d.prize ? `${CARD[d.prize].name}，${CARD[d.prize].text}` : "", out: {} };
  const stake = d.stake && d.stake.kind !== "prize" ? { pt: `另外各押 ${RULES.duelPt} 点券`, card: "赢的人抽对方一张道具", cash: `输的付 ${RULES.duelCash} 元`, lot: "赢的人拿走对方押的地" }[d.stake.kind] : "";
  if (d.who.includes(0)) {
    await new Promise<void>((ok) => dialog(`${d.grand ? "大奖赛" : d.hero !== undefined ? "绝境挑战" : duel ? "决斗" : "全员赛"}：${M.name}`, `<p>${M.text}</p><div class="sub">${duel ? `对手是${foes.map((p) => NM[p]).join("")}。${stake || `赢的人拿 ${miniPay(d.game, false)[0]} 点券，输的拿 ${miniPay(d.game, false)[1]}`}` : d.grand ? `前三名分 ${fm(d.grand)} 元奖金，另外照常拿点券` : `第一名 ${miniPay(d.game, true)[0]}，第二 ${miniPay(d.game, true)[1]}，第三 ${miniPay(d.game, true)[2]}，其他 ${miniPay(d.game, true)[3]} 点券`}</div><div class="row">${B(["开始", () => ok(), "go"])}</div>`, false)); if (my !== gen) { miniOn = false; return; }
    $("box").innerHTML = `<h3>${M.name}</h3><div class="sub">${M.text}</div><div class="arena"></div>`; const a = $("box").querySelector(".arena") as HTMLElement; raw[0] = d.game === "tomb" ? await tomb(a, d.seed, foes.map((p) => ({ name: NM[p], at: raw[p] }))) : await PLAY[d.game]!(a, ctx); Object.assign(raw, ctx.out);
  } else if (!me().out) await new Promise<void>((ok) => dialog(`${NM[d.who[0]]}和${NM[d.who[1]]}决斗：${M.name}`, `<div class="sub">${stake ? stake + "。" : ""}猜谁赢，猜中拿 ${RULES.betPrize} 点券</div><div class="row">${d.who.map((p) => B([NM[p], () => { bet = p; ok(); }, "alt"])).join("")}</div>`, false));
  if (my !== gen) { miniOn = false; return; } let sc = raw; if (d.game === "tomb") { const f = tombFall(d.seed || 1); sc = {}; for (const p in raw) sc[p] = raw[p] < f ? raw[p] : 0; } else if (["unique", "boxes", "betray", "minor"].includes(d.game)) sc = mindScores(d.game, raw); if (d.game === "sealed") for (const p of foes) sc[p] = Math.min(sc[p], s.players[p].pt);
  close(); miniOn = false; const order = waiting(s), last = order.pop()!, give = (p: number): Action => (d.who.includes(p) ? { a: "score", score: sc[p] } : { a: "bet", bet: p === 0 ? bet : d.who[ri(2)] }); for (const p of order) apply(s, p, give(p)); void act(last, give(last));
}
const miniResult = (x: Ev) => new Promise<void>((ok) => { const r = x.rank as number[], pr = x.prize as Record<number, number>, cash = x.cash as Record<number, number>, sc = x.scores as Record<number, number>, g = MINIS.find((m) => m.id === x.game)!, tie = sc[r[0]] === sc[r[1]]; log.push(`${g.name}：${tie ? "平手" : `${nm(r[0])} 赢了`}`); if (x.note) log.push(fixP(x.note as string)); const bets = Object.entries(x.bets as Record<number, number>); dialog(`${g.name}结果`, `<div class="list">${r.map((p, i) => item(`${r.filter((q) => sc[q] > sc[p]).length + 1}　${fc(p)}${NM[p]}`, show[g.id](sc[p]), [], p === 0 && i >= 0).replace("</div></div>", `</div><b>${pr[p] < 0 ? pr[p] : `+${pr[p]}`} 点券${cash[p] ? `，+${fm(cash[p])} 元` : ""}</b></div>`)).join("")}</div>${x.note ? `<p><b>${fixP(x.note as string)}</b></p>` : ""}${bets.length ? `<div class="sub" style="margin-top:8px">${bets.map(([p, b]) => `${NM[+p]}猜${NM[b]}${pr[+p] ? `，猜中 +${RULES.betPrize}` : ""}`).join("；")}</div>` : ""}<div class="row">${B(["继续", () => { close(); ok(); }, "go"])}</div>`, false); });

/* ---------- 查看 ---------- */
function tileInfo(t: TileId) { const T = TILES[t], q = s.props[t], S = STREETS[T.street]; if (!T.price) { const d: Record<string, string> = { bank: "经过就领工资和营业额，可以存钱、借钱", all: "所有人一起比一场小游戏", duel: "挑一个人单挑，其他人猜输赢", fate: "抽一件随机小事", news: "影响全场的新闻", chance: "两个选项里挑一个", shop: "经过就能用点券买道具", magic: "三种魔法选一种，用在任何人身上", lotto: "买一个号码，每 5 轮开奖", casino: "用点券玩一把二十一点，或者开一场大家都能押的赛马", hosp: "停下来能治坏神仙；被炸伤的人在这里休息一回合", jail: "停下来领 10 点券；被陷害的人在这里待一回合", metro: `花 ${RULES.metro} 元坐到另外两站`, task: "接一个小任务，做完拿奖", pool: `抽走奖金池的四成，最多 ${RULES.poolTake.max} 元。现在池里有 ${fm(s.pool)} 元`, black: "半价道具，但可能是假货" }; const on = [s.npcs[t] && `${NPC[s.npcs[t]].name}：${NPC[s.npcs[t]].text}`, s.pets[t] && `${PET[s.pets[t]].name}：${PET[s.pets[t]].text}`, s.gods[t] && `${GOD[s.gods[t]].name}：${GOD[s.gods[t]].text}`].filter(Boolean); dialog(T.name, `<p>${d[T.kind]}</p>${on.map((x) => `<p>${x}</p>`).join("")}`); return; }
  dialog(T.name, `<div class="sub">${S ? `${S.name}，${COMPANIES[S.company]}` : "大地块"}。${q ? `${NM[q.owner]}的，${q.type === "chain" ? "连锁店 " : q.type ? BIG[q.type].name + " " : ""}${q.lv} 层，现值 ${fm(lotValue(s, t))}。${rentLine(t)}${q.mort ? `。抵押中，还有 ${q.mort.left} 轮，赎回要 ${fm(q.mort.due)}` : ""}${q.guest ? `。租金暂时归${NM[q.guest.p]}` : ""}` : `没人买，${fm(T.price)} 元`}</div>${T.kind === "big" ? `<div class="list">${BIGS.map((b) => item(b.name, b.text, [], q?.type === b.id)).join("")}</div>` : `<table><tr><th>楼层</th>${[0, 1, 2, 3, 4, 5].map((l) => `<th>${l}</th>`).join("")}</tr><tr><td>单块租金</td>${RULES.curve.map((c) => `<td>${fm(T.price * c)}</td>`).join("")}</tr></table><p class="sub">每加一层 ${fm(T.price * RULES.upCost)} 元。这条街：${S.tiles.map((x) => TILES[x].name + (s.props[x] ? `（${NM[s.props[x].owner]}）` : "")).join("、")}</p>`}${q?.owner === 0 && !busy ? `<div class="row">${q.mort ? B([`赎回，${fm(q.mort.due)}`, () => quiet({ a: "redeem", tile: t }, () => tileInfo(t)), "go", me().cash < q.mort.due]) : B([`抵押，先拿 ${fm(lotValue(s, t) * RULES.mortgage)}`, () => quiet({ a: "mort", tile: t }, () => tileInfo(t)), "alt"])}${B([`卖给银行，拿 ${fm(Math.max(0, lotValue(s, t) * RULES.sellBack - (q.mort?.due ?? 0)))}`, () => quiet({ a: "sell", tile: t }, close)])}</div>` : ""}`); }
function playerInfo(p: number) {
  const P = s.players[p], l = owned(s, p).sort((a, b) => TILES[a].street - TILES[b].street), T = TASKS.find((t) => t.id === P.task?.id), ds = s.debts.filter((d) => d.from === p || d.to === p);
  const notes = [P.role && `${ROLE[P.role].name}：${ROLE[P.role].text}`, P.god && `${GOD[P.god.id].name}：${GOD[P.god.id].text}，还有 ${P.god.left} 回合`, P.pet && `${PET[P.pet.id].name}：${PET[P.pet.id].text}`, T && `任务：${T.text}，已完成 ${(P.stat[T.key] ?? 0) - P.task!.base} / ${T.n}，还有 ${P.task!.left} 回合`, !p && `秘密任务：${GOALS.find((g) => g.id === P.goal)!.text}（结束时完成奖 ${fm(RULES.goal)} 元，别人看不到）`, P.trap && !p && "过路费陷阱：下次收租多五成", P.coupon && "折扣：下次买地或加盖打七折", ...ds.map((d) => (d.from === p ? `欠${NM[d.to]} ${fm(d.due)} 元，${d.left} 轮后还` : `${NM[d.from]}欠他 ${fm(d.due)} 元`)), ...s.bounty.filter((b) => b.on === p).map((b) => `身上有 ${b.n} 元悬赏`)].filter(Boolean);
  dialog(NM[p], `<table>${[["现金", P.cash], ["存款", P.dep], ["银行欠款", -P.loan], ["地产（扣掉抵押）", l.reduce((a, t) => a + netValue(s, t), 0)], ["股票", P.stocks.reduce((a, n, i) => a + n * s.price[i], 0)], ["总资产", worth(s, p)]].map(([a, b]) => `<tr><td>${a}</td><td>${fm(b as number)}</td></tr>`).join("")}<tr><td>点券</td><td>${P.pt}</td></tr><tr><td>道具</td><td>${p ? P.cards.length + " 张" : P.cards.map((c) => CARD[c].name).join("、") || "没有"}</td></tr><tr><td>下次到银行营业额</td><td>${fm(income(s, p))}</td></tr></table>${notes.map((n) => `<p style="margin:8px 0 0">${n}</p>`).join("")}<div class="row">${l.map((t) => { const q = s.props[t]; return B([`${q.type && q.type !== "chain" ? BIG[q.type].name : TILES[t].name} ${q.mort ? "抵押" : q.type === "chain" ? "连锁" : `${q.lv} 层`}`, () => tileInfo(t)]); }).join("") || '<span class="sub">还没有地</span>'}</div>`);
}
function help() {
  const M = mapOf(s), D = destPrize(s), list = (t: string, l: string[]) => `<details><summary>${t}</summary><div class="sub">${l.map((x) => `<p style="margin:4px 0">${x}</p>`).join("")}</div></details>`;
  dialog("怎么玩", `<p><b>目标</b>　${s.mode.knock ? "别人都破产，剩下你就赢" : s.mode.goal ? `先让${s.mode.team ? "两人合计" : ""}总资产到 ${fm(RULES.target * (s.mode.team ? 2 : 1))} 就赢` : `${s.rounds} 轮后${s.mode.team ? "全队" : ""}总资产最多就赢`}。总资产是现金、存款、地产、股票加起来，减去欠款。</p>
  <p><b>你的回合</b>　先用道具、谈生意，再决定掷几颗骰子。股票和抵押什么时候都能做。</p><p><b>租金</b>　同一条街上房主的地加在一起收，一次最多 ${fm(RULES.rentCap)} 元${s.mode.knock ? "，越到后面越贵" : "；最后三轮加两成"}。</p><p><b>盖楼</b>　必须走到自己的地上才能盖，一次最多 ${RULES.buildMax} 层。第一次到只能买地，下次再走到才能盖。</p><p><b>连锁店</b>　空地可以改成连锁店，开 1 到 6 间时每间收 ${RULES.chain.slice(1).join("、")} 元。</p><p><b>路口</b>　近路回银行快，但工资和营业额打折。</p><p><b>点券</b>　小游戏、路上的金点、目的地都给，只能买道具。</p><p><b>目的地</b>　先到的人拿 ${D.cash} 元和 ${D.pt} 点券。</p><p><b>没钱了</b>　先卖股票，再抵押，再卖地，${s.mode.knock ? "还不够就出局" : `还不够就领 ${fm(RULES.relief)} 元接着玩，不会出局`}。</p><p class="sub">这张地图是${M.name}：${M.text}</p>
  ${list(`${GODS.length} 位神仙`, GODS.map((g) => `${g.name}：${g.text}`))}${list(`${PETS.length} 种随从`, PETS.map((g) => `${g.name}：${g.text}`))}${list(`${NPCS.length} 种怪人`, NPCS.map((g) => `${g.name}：${g.text}`))}${list(`${CARDS.length} 种道具`, CARDS.map((c) => `${c.name}（${c.cost}）：${c.text}`))}${list(`${NEWS.length} 种新闻`, NEWS.map((c) => `${c.title}：${c.text}`))}${list(`${MINIS.length} 款小游戏`, MINIS.map((c) => `${c.name}：${c.text}`))}${s.mode.roles ? list("角色技能", ROLES.map((c) => `${c.name}：${c.text}`)) : ""}`);
}
function over() { const r = leader(s), win = teamOf(s, r[0]) === teamOf(s, 0); panel(win ? "你赢了" : `${NM[r[0]]}赢了`, `你是第 ${r.indexOf(0) + 1} 名`, [["再来一局", start, "go"], ["看结算", () => final()]]); final(); }
function final() {
  const r = leader(s); dialog("结算", `<table><tr><th>玩家</th><th>总资产</th><th>收租</th><th>营业额</th><th>小游戏胜</th><th>最大付租</th></tr>${r.map((p, i) => `<tr><td>${i + 1} ${nm(p)}</td><td>${s.players[p].out ? "出局" : fm(worth(s, p))}</td><td>${fm(s.players[p].stat.rent ?? 0)}</td><td>${fm(s.players[p].stat.biz ?? 0)}</td><td>${s.players[p].stat.miniWin ?? 0}</td><td>${fm(s.players[p].stat.maxRent ?? 0)}</td></tr>`).join("")}</table>
  <h3 style="margin-top:14px">颁奖，每个称号 ${RULES.award} 元</h3><div class="list">${s.awards.map((a) => item(`${a.name}：${NM[a.p]}`, a.text, [], a.p === 0)).join("")}</div><h3 style="margin-top:14px">秘密任务，完成奖 ${fm(RULES.goal)} 元</h3><div class="list">${s.players.map((P, i) => item(`${NM[i]}：${s.goals.includes(i) ? "完成" : "没完成"}`, GOALS.find((g) => g.id === P.goal)!.text, [], i === 0)).join("")}</div><div class="row">${B(["再来一局", start, "go"])}</div>`);
}
const set: { n: number; map: number; end: "round" | "goal" | "knock"; len: "short" | "normal" | "long"; team: boolean; roles: boolean } = { n: 4, map: 0, end: "round", len: "normal", team: false, roles: false };
function begin(n = set.n, rounds?: number, map = set.map, mode: Mode = { len: set.len, goal: set.end === "goal", knock: set.end === "knock", team: set.team, roles: set.roles }) {
  gen++; $("app").classList.remove("off"); busy = miniOn = false; picking = null; bubble = {}; s = create(n, Math.floor(Math.random() * 1e9), { rounds, map, mode }); pos = s.players.map((P) => P.pos); log = [`<b>开局</b>，每人 ${fm(RULES.cash)} 元和 ${RULES.pt} 点券，外加 ${RULES.start.length} 件小道具，地要自己去买`]; close(); save(); open(); draw(); void loop();
}
function open() { seen = null; lead = { p: -1, left: 0 }; st?.load(s); }
function start() {
  let old: { s: State; log: string[] } | null = null; try { old = JSON.parse(localStorage.getItem("rich-town-trial-3") ?? "null"); } catch { /* 忽略 */ } const team = set.n >= 4 && set.n % 2 === 0; if (!team) set.team = false;
  const seg = (t: string, l: [string, () => void, boolean][]) => `<h3 style="margin-top:12px;font-size:16px">${t}</h3><div class="row seg">${l.map(([x, f, on]) => B([x, () => { f(); start(); }, on ? "alt" : ""])).join("")}</div>`;
  if (st && !s) { const demo = create(4, 5, { map: set.map }); st.load(demo); } if (st) { st.title(set.map); $("app").classList.add("off"); }
  dialog("大富翁试玩", `<p style="margin:4px 0">你和电脑对手玩一局。点头像能看别人在哪儿，拖动画面能四处看，两根手指能放大。</p>${old && !old.s.over ? `<div class="row">${B(["接着上一局", () => { gen++; $("app").classList.remove("off"); busy = miniOn = false; bubble = {}; picking = null; s = old!.s; log = old!.log; pos = s.players.map((P) => P.pos); close(); open(); draw(); void loop(); }, "alt"])}</div>` : ""}
  ${seg("几个人", [2, 3, 4, 5, 6, 7, 8].map((n) => [`${n}`, () => (set.n = n), set.n === n]))}${seg("地图", MAPS.map((M) => [M.name, () => (set.map = M.id), set.map === M.id]))}<div class="sub">${MAPS[set.map].text}</div>
  ${seg("怎么算赢", [["比总资产", () => (set.end = "round"), set.end === "round"], ["抢先达标", () => (set.end = "goal"), set.end === "goal"], ["破产出局", () => (set.end = "knock"), set.end === "knock"]])}
  ${set.end === "round" ? seg("多长", [["短局，10 轮", () => (set.len = "short"), set.len === "short"], [`标准，${ROUNDS[set.n]} 轮`, () => (set.len = "normal"), set.len === "normal"], [`长局，${Math.round(ROUNDS[set.n] * 1.5)} 轮`, () => (set.len = "long"), set.len === "long"]]) : ""}
  ${seg("其他", [...(team ? [[set.team ? "两人一队：开" : "两人一队：关", () => (set.team = !set.team), set.team] as [string, () => void, boolean]] : []), [set.roles ? "角色技能：开" : "角色技能：关", () => (set.roles = !set.roles), set.roles]])}<div class="row stick">${B(["开始", () => begin(), "go"])}</div>`, false);
}
layout();
addEventListener("resize", () => { layout(); st?.resize(); if (s) { drawMap(); fit(); } });
(window as any).T = { horse: horseResult, get s() { return s; }, get busy() { return busy; }, act, botAct, waiting, diceEV, begin, crowd, draw, decide, mini: async (id: MiniId) => { dialog(id, '<div class="arena"></div>'); const a = $("box").querySelector(".arena") as HTMLElement, c: Ctx = { foes: [{ p: 1, name: "紫薯" }, { p: 2, name: "阿柴" }], pt: 80, prize: "汽车", out: {} }; const v = id === "tomb" ? await tomb(a, 12345, [{ name: "阿柴", at: 2 }]) : await PLAY[id]!(a, c); const cv = (x: number) => (["unique", "boxes", "betray", "minor"].includes(id) ? "选择" + x : show[id](x)); return [cv(v), Array.from({ length: 4 }, () => cv(botMini[id]())), c.out]; }, setFast: () => setFast(true), get st() { return st; } };
/** 先把招牌字体读进来，再搭舞台；搭不起来就用平面地图。 */
async function boot() {
  face = portraits(8);
  if (SUPPORT && location.hash !== "#flat") try {
    await document.fonts.load("40px Stage", "银行").catch(() => {}); document.body.classList.add("d3"); st = new Stage($("map"), $("tags"), NM); st.onView = () => s && drawPlayers();
    st.info = (p) => { const P = s?.players[p]; return { sub: lead.p === p && lead.left ? `还剩 ${lead.left} 步` : P?.bomb ? `炸弹 ${P.bomb}` : P?.stuck ? `停 ${P.stuck} 回合` : "", on: !!s && s.cur === p && !s.over }; };
    st.onTap = (t, p) => { if (!s) return; if (picking) { if (t && picking.ok.has(t)) { const f = picking.f; picking = null; seen = null; st!.unmark(); st!.release(); f(t); } return; } const d = s.pend; if (!busy && t && d?.k === "fork" && d.p === 0) { void act(0, { a: "go", to: t }); return; } if (p >= 0) { st!.watch(p); drawPlayers(); } else if (t) tileInfo(t); };
  } catch (e) { console.warn(e); st = null; $("map").innerHTML = $("tags").innerHTML = ""; document.body.classList.remove("d3"); }
  start();
}
frames(); void boot();
