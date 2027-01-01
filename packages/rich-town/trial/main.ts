// 试玩版：一个人对电脑，规则全部走正式引擎。画面是手绘舞台（stage/），显卡不支持的设备退回平面地图。
import { VEHICLES, vehicleError, BIG, BIGS, CARD, CHANCES, COMPANIES, CROOK, CROOKS, FIRMS, LOOKS, GOD, GODS, CARDS, HORSES, HORSE_NAMES, MAGICS, MAPS, MINIS, miniPay, NEWS, NPC, NPCS, PET, PETS, POLICIES, ROLE, ROLES, ROUNDS, RULES, SHORT, STREETS, TASKS, TILES, ahead, inReach, reachOf, alive, allied, seatAt, apply, barred, turnOrder, place, bjTotal, goalText, targetOf, botAct, buildCost, canBuild, canLast, cardPlayable, chainRent, chains, chairman, change, halted, inside, create, destPrize, diceEV, freeShares, handCap, income, leader, lotValue, mapOf, ranks, soonText, maxDice, mindScores, needType, netValue, nextOf, owned, paidPrice, rentFor, rentOf, scapegoats, siteLots, stationName, streetsOf, teamOf, upCost, waiting, worth, type Action, type BigType, type CardId, type Ev, type MiniId, type Mode, type Pend, type Prop, type Stake, type State, type Table, type TileId, isTable, patch, tableWaits } from "../src/index.ts";
import { RICH_LIMIT as LIMIT, type RichFull, type RichSnapshot, type RichStep, type RichTable } from "../../shared/src/rich-town-protocol.ts";
import { playTable } from "./table.ts";
import { PLAY, botMini, show, tomb, tombFall } from "./minis.ts";
import type { Ctx } from "./minis2.ts";
import { layout, rect, view } from "./turn.ts";
import { SUPPORT, Stage, portraits, type Level } from "./stage/stage.ts";
import { dice, pic, seeded, self, shout } from "./doodle.ts";
import { backdrop } from "./scenes.ts";
import { wear, worn } from "./stage/art.ts"; import { cardFace, kindOf } from "./cardart.ts";
import { brisk, muteAll, rest, sample, setSound, snd, sound, voice, watchSound } from "./sound.ts";
import { frames } from "./stage/frame.ts";
import { OWNER, dark } from "./stage/pen.ts";
import { line, type Cue } from "./stage/acting.ts";
import { KIND } from "./stage/world.ts";
import { topOf } from "./stage/house.ts";
const $ = (i: string) => document.getElementById(i)!; const C = OWNER, CT = OWNER.map((c) => dark(c, 0.74)), NM = ["你", "紫薯", "阿柴", "闪电", "圆子", "豆包", "海带", "年糕"];
/** 自己坐第几个；单机试玩是 0，旁观是 -1 */
let I = 0;
let s: State, bubble: Record<number, { t: string; mood: string; end: number }> = {}, pos: TileId[] = [], busy = false, fast = false, log: string[] = [], picking: { ok: Set<TileId>; f: (t: TileId) => void; msg: string } | null = null, gen = 0;
let st: Stage | null = null, face: string[] = [], lead = { p: -1, left: 0 }, seen: Pend | null = null;
const wide = () => true; const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, fast ? ms * 0.35 : ms)); const nm = (p: number) => `<b style="color:${CT[p]}">${NM[p]}</b>`; const fm = (n: number) => Math.round(n).toLocaleString("en-US");
const fixP = (t: string) => t.replace(/P(\d)/g, (_, i) => NM[+i]);
const save = () => { if (net) return; try { localStorage.setItem("rich-town-trial-8", JSON.stringify({ s, log })); } catch { /* 存不了就算了 */ } };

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
    const mk = s.blocks[t] ? (s.blocks[t] === "mine" ? ["雷", "#26312b"] : ["障", "#b5562a"]) : s.gods[t] ? [GOD[s.gods[t]].name[0], GOD[s.gods[t]].good ? "#e2a21c" : "#40364e"] : s.npcs[t] ? [NPC[s.npcs[t]].name[0], "#7a3fa0"] : s.pets[t] ? [PET[s.pets[t]].name.slice(-1), "#2f8f86"] : s.closed?.at === t ? ["禁", "#c8452f"] : s.crooks.some((c) => c.pos === t) ? [CROOK[s.crooks.find((c) => c.pos === t)!.id].name[0], "#40364e"] : s.chests.includes(t) ? ["箱", "#8a5a2a"] : s.gifts.includes(t) ? ["礼", "#d8578f"] : s.dest === t ? ["终", "#f0b429"] : s.coins[t] ? ["", "#f0b429"] : sealed ? ["封", "#5a675f"] : up ? ["涨", "#c8452f"] : null;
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
function pickTile(msg: string, l: TileId[], f: (t: TileId) => void, cols?: string[]) { close(); if (!l.length) { toast("现在没有合适的格子"); return; } picking = { ok: new Set(l), f, msg }; st?.mark(l, false, cols); draw(); }

/* ---------- 面板 ---------- */
/** 玩家身上的状态，做成小标签。 */
const tagsOf = (P: State["players"][number], i: number) => `${room?.players[i] && !room.players[i].bot && !s.over ? (room.players[i].connected ? (room.players[i].away ? '<span class="tag bad">托管</span>' : "") : '<span class="tag bad">掉线</span>') : ""}${P.god ? `<span class="tag ${GOD[P.god.id].good ? "" : "bad"}">${GOD[P.god.id].name} ${P.god.left}</span>` : ""}${P.bomb ? `<span class="tag bad">炸弹 ${P.bomb}</span>` : ""}${P.stuck ? `<span class="tag bad">${{ hosp: "住院", jail: "坐牢", trip: "旅游", hotel: "住店" }[P.where ?? "hosp"]} ${P.stuck}</span>` : ""}${P.car ? `<span class="tag">${P.car > 2 ? "汽车" : "机车"}</span>` : ""}${P.turtle ? '<span class="tag bad">乌龟</span>' : ""}${P.pet ? `<span class="tag">${{ dog: "守护犬", cat: "招财猫", rat: "小跟班", ghost: "小幽灵", slime: `史莱姆 ${P.pet.n}` }[P.pet.id]}</span>` : ""}${P.truck ? `<span class="tag">工程车 ${P.truck}</span>` : ""}${P.sleep ? `<span class="tag bad">梦游 ${Math.min(2, +P.sleep)}</span>` : ""}${P.back ? '<span class="tag bad">倒走</span>' : ""}${P.stay ? '<span class="tag bad">停留</span>' : ""}${s.bounty.some((b) => b.on === i) ? '<span class="tag bad">悬赏</span>' : ""}${i !== I && allied(s, I, i) && !s.mode.team ? '<span class="tag">盟友</span>' : ""}`;
function drawPlayers() {
  const O = turnOrder(s), no = (i: number) => O.indexOf(i) + 1; $("ps").className = s.n > 4 ? "many" : "";
  $("ps").innerHTML = s.players.map((P, i) => `<button class="pl" style="--c:${C[i]};--f:var(--f-${st?.user?.p === i ? "see" : i === s.cur && !s.over ? "on" : "p"}${i})${P.out ? ";opacity:.45" : ""}" data-p="${i}" aria-label="看${NM[i]}${P.out || s.over ? "" : `，这一轮第 ${no(i)} 个出手`}"><span class="av">${face[i] ? `<img src="${face[i]}" alt="">` : ""}${!P.out && !s.over ? `<i class="no ${i === s.cur ? "on" : no(i) <= O.indexOf(s.cur) ? "done" : ""}" title="这一轮第 ${no(i)} 个出手">${no(i)}</i>` : ""}</span><span class="in"><b><span>${NM[i]}</span><small>${P.out ? "出局" : `${s.mode.team ? "甲乙丙丁"[teamOf(s, i)] + "队 " : ""}${place(s, i) ? `第${place(s, i)}名` : ""}`}</small></b><span class="m">${fm(P.cash)}</span></span><span class="s">${tagsOf(P, i) || (!view.small && s.n < 5 ? `点券 ${P.pt}` : "")}</span></button>`).join("");
  $("bar").innerHTML = `<span>第 ${Math.min(s.round + 1, s.rounds)} 轮，共 ${s.rounds} 轮</span><button data-v="dest">目的地 <b>${TILES[s.dest].name}</b></button><button data-v="pool">奖金池 <b>${fm(s.pool)}</b></button>${s.soon ? `<button data-v="soon">预告 <b>${NEWS.find((n) => n.id === s.soon!.id)!.title}</b></button>` : ""}${s.mayor >= 0 ? `<span>市长 <b>${NM[s.mayor]}</b></span>` : ""}`; viewBar();
}
/** 视角：低、中、高都跟着人，一档比一档远；全图一直停在整张地图。记在这台设备上，只管自己看。 */
const LEVELS = ["低", "中", "高", "全图"], SEE = ["跟着人走，看得最近", "跟着人走，周围多看几步", "跟着人走，能看到附近几条街", "一直看整张地图，不跟着人跑"];
const seeAs = (() => { try { const v = Number(localStorage.getItem("rich-town-view")); return (v === 1 || v === 2 || v === 3 ? v : 0) as Level; } catch { return 0 as Level; } })();
function setSee(l: Level) { if (!st) return; try { localStorage.setItem("rich-town-view", String(l)); } catch { /* 存不了就算了 */ } st.setLevel(l); fit(); toast(`${LEVELS[l]}${l < 3 ? "视角" : ""}：${SEE[l]}`, 1500); }
/** 左下角的镜头按钮：换视角、看全图、回到棋子、看这个人的资料。 */
function viewBar() { const u = st?.user, w = u?.p; /* 手机上看全图时先收起按钮，回到棋子再放出来 */ $("app").classList.toggle("peek", !!u?.map && view.small && !picking && !s.over); const l = st?.level ?? 0, more = `${w !== undefined ? `<button data-v="info" class="lit">${NM[w]}的资料</button>` : ""}${u ? `<button data-v="back" class="lit">${l === 3 ? "回到全图" : "回到棋子"}</button>` : ""}`; $("view").innerHTML = !st ? "" : `<div class="high"><div class="see" role="group" aria-label="视角"><span>视角</span>${[3, 2, 1, 0].map((i) => `<button data-v="see${i}" aria-pressed="${l === i}" aria-label="${LEVELS[i]}，${SEE[i]}">${LEVELS[i]}</button>`).join("")}</div>${more ? `<div class="more">${more}</div>` : ""}</div><div class="two"><button data-v="log" class="logbtn">日志</button><button data-v="book" class="bookbtn">账单</button></div>`; }
$("ps").onclick = (e) => { const p = (e.target as Element).closest("[data-p]")?.getAttribute("data-p"); if (!p) return; if (!st || picking || st.user?.p === +p || s.players[+p].out) playerInfo(+p); else { st.watch(+p); drawPlayers(); } };
/** 预告说的是什么事、什么时候来。 */
function showSoon() { const x = s.soon; if (!x) return; const n = x.at - s.round; dialog("预告", `<p>${n > 1 ? `再过 ${n - 1} 轮` : "这一轮"}结束时：${soonText(s)}</p><p class="sub">每 ${RULES.show.every} 轮来一次影响全场的事，提前一轮告诉大家。</p>`); }
const poolTile = () => mapOf(s).tiles.find((t) => TILES[t].kind === "pool") ?? mapOf(s).start;
for (const id of ["bar", "view"]) $(id).onclick = (e) => { const v = (e.target as Element).closest("[data-v]")?.getAttribute("data-v"); if (!v) return; if (v === "log") { showLog(); return; } if (v === "soon") { showSoon(); return; } if (v === "book") { showBook(); return; } if (!st) { if (v === "dest") tileInfo(s.dest); else if (v === "pool") tileInfo(poolTile()); return; } if (v.startsWith("see")) { setSee(+v[3] as Level); return; } if (v === "back") st.release(); else if (v === "info") playerInfo(st.user!.p!); else st.visit(v === "dest" ? s.dest : poolTile()); drawPlayers(); };
let toastT = 0; function toast(t: string, ms = 1300) { const b = $("toast"); b.innerHTML = t; b.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => b.classList.remove("on"), fast ? ms * 0.5 : ms) as unknown as number; }
type Btn = [string, () => void, string?, boolean?];
let acts: (() => void)[] = []; const B = ([t, f, c, off]: Btn) => { acts.push(f); return `<button class="${c ?? ""}" data-f="${acts.length - 1}" ${off ? "disabled" : ""}>${t}</button>`; };
const wire = (n: HTMLElement) => (n.onclick = (e) => { const b = (e.target as Element).closest("[data-f]") as HTMLButtonElement | null; if (b && !b.disabled) { snd("tap"); acts[+b.dataset.f!]?.(); } });
wire($("pn")); wire($("box"));
/** 防误点：点地图是手指一抬就弹出地块窗口，浏览器随后才补发这一下的点击，会正好落在刚弹出的按钮上（玩家反馈：点完地图地就卖了）。所以按下去的时候窗口还没弹出来的，不算；看地、问要不要卖这两种窗口，刚弹出 CALM 毫秒内按下的也不算，挡住连点两下。键盘和脚本触发的（detail 是 0）照常。 */
const CALM = 350; let openAt = 0, pressAt = 0;
document.addEventListener("pointerdown", () => { pressAt = performance.now(); }, true);
const calm = () => { openAt = performance.now() + CALM; };
$("box").addEventListener("click", (e) => { if (e.detail && pressAt < openAt) { e.stopPropagation(); e.preventDefault(); } }, true);
/** 只飘几个按钮、不要底板的样子：掷骰和等别人的时候用，少挡画面。 */
function bare(cap: string, rows: Btn[][]) { $("pn").className = "bare"; $("pn").innerHTML = `${tipOf}${cap ? `<span class="cap">${cap}</span>` : ""}${rows.map((r) => `<div class="row">${r.map(B).join("")}</div>`).join("")}`; }
let markOf = "", tipOf = "", shown: Pend | null = null;
function panel(h: string, sub: string, b: Btn[] = [], more = "") { const fresh = !!s && shown !== s.pend; shown = s?.pend ?? null; $("pn").className = fresh ? "in" : ""; if (markOf) h = `${markOf}<span>${h}</span>`; sub = tipOf ? `${tipOf}${sub}` : sub; $("pn").innerHTML = `<h3>${h}</h3><div class="sub">${sub}</div>${more}<div class="row">${b.map(B).join("")}</div>`; }
let miniOn = false;
function dialog(h: string, body: string, canClose = true) { /* 小游戏正在比的时候，看日志、看头像这些不能把赛场盖掉，不然成绩交不上 */ if (canClose && miniOn && $("dlg").classList.contains("on") && $("box").hasAttribute("data-hold")) { toast("先比完这一场"); return; } $("box").toggleAttribute("data-hold", !canClose); const fresh = !$("dlg").classList.contains("on"); if (fresh) openAt = performance.now(); $("box").classList.toggle("in", fresh); $("box").innerHTML = `<div class="top"><h3>${h}</h3>${canClose ? B(["关闭", close]) : ""}</div>${body}`; $("dlg").classList.add("on"); }
function close() { $("dlg").classList.remove("on"); }
/** 名单里的小头像 */
const fc = (p: number) => (face[p] ? `<img class="fc" src="${face[p]}" alt="">` : "");
const item = (t: string, sub: string, b: Btn[], cur = false) => `<div class="it ${cur ? "cur" : ""}"><div><b>${t}</b><small>${sub}</small></div>${b.map(B).join("")}</div>`;
const logRows = () => log.slice(-60).reverse().map((l) => `<div>${l}</div>`).join("");
/** 矮屏幕上日志不常驻，点“日志”看；开着的时候也跟着更新。 */
const pages = (on: string) => (I < 0 ? "" : `<div class="row pages">${B(["全桌日志", showLog, on === "log" ? "go" : ""])}${B(["我的账单", showBook, on === "book" ? "go" : ""])}</div>`);
function showLog() { dialog("日志", `${pages("log")}<div class="sub">最新的在最上面</div><div class="logs">${logRows()}</div>`); }
/** 现金进出的名目：进来叫什么，出去叫什么。 */
const WHY: Record<string, [string, string]> = { rent: ["收租", "付租"], land: ["买地", "买地"], build: ["盖楼", "盖楼"], sold: ["卖地给别人", ""], sell: ["卖地给银行", ""], hammer: ["拍卖卖地", ""], mort: ["抵押", "赎回"], stock: ["卖股票", "买股票"], dividend: ["股票分红", ""], loss: ["", "公司亏钱股东赔"], firm: ["公司收费", "付公司费"], bank: ["取存款", "存银行"], loan: ["银行借款", "还银行或付利息"], debt: ["朋友借还款", "朋友借还款"], wage: ["工资", ""], biz: ["营业额", ""], pet: ["随从给的", ""], aid: ["补助", ""], relief: ["救济", ""], event: ["事件", "事件"], god: ["神仙", "神仙"], bounty: ["悬赏", "悬赏"], crook: ["恶人弄来的", "被恶人弄走"], task: ["任务", ""], goal: ["秘密任务", ""], award: ["称号奖", ""], lotto: ["乐透中奖", "买乐透"], dest: ["目的地", ""], pool: ["奖金池", ""], living: ["", "生活费"], skim: ["还贷卡", ""], guess: ["猜人", "猜人"], duel: ["决斗赢的", "决斗输的"], grand: ["大奖赛", ""], last: ["绝境挑战", ""], undo: ["后悔药退回", ""], tax: ["查税卡", "被查税"], metro: ["", "地铁票"], fund: ["集体投资", "集体投资"], gala: ["慈善晚会", "慈善晚会"], even: ["平分现金", "平分现金"], broke: ["", "破产清零"] };
const why = (k: string, n: number) => WHY[k]?.[n > 0 ? 0 : 1] || "其他", money = (n: number) => `<span class="num ${n > 0 ? "plus" : "minus"}">${n > 0 ? "+" : "−"}${fm(Math.abs(n))}</span>`;
const bookRows = () => {
  const f = s.flow?.[I]; if (!f?.n) return '<div class="sub">还没有进出账</div>'; const side = (o: Record<string, number>, k: number) => { const l = Object.entries(o).sort((a, b) => b[1] - a[1]); return `<div><b>${k > 0 ? "一共进账" : "一共花出去"} ${fm(l.reduce((a, x) => a + x[1], 0))}</b>${[...l.slice(0, l.length > 6 ? 5 : 6).map(([w, n]) => [why(w, k), n] as const), ...(l.length > 6 ? [["其他", l.slice(5).reduce((a, x) => a + x[1], 0)] as const] : [])].map(([w, n]) => `<p><span>${w}</span>${money(n * k)}</p>`).join("")}</div>`; };
  let at = -1; return `<div class="sums">${side(f.in, 1)}${side(f.out, -1)}</div>${Object.keys(f.log).map(Number).sort((a, b) => b - a).map((k) => { const [r, n, w, who] = f.log[k], head = r !== at ? `<h4>第 ${Math.min(r + 1, s.rounds)} 轮</h4>` : ""; at = r; return `${head}<p><span>${why(w, n)}${who >= 0 ? `，${n > 0 ? "来自" : "给"}${nm(who)}` : ""}</span>${money(n)}</p>`; }).join("")}`;
};
function showBook() { dialog("我的账单", `${pages("book")}<div class="sub">只算现金进出，最新的在最上面</div><div class="book">${bookRows()}</div>`); }
/** 轮到自己：屏幕上方一条大字，手机能震就震一下。 */
let calledAt = "";
const buzz = (l: number | number[]) => { try { /* 还没碰过屏幕时浏览器不让震 */ if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(l); } catch { /* 不支持就算了 */ } };
const yours = Object.assign(document.createElement("div"), { id: "yours", textContent: "轮到你了" }); $("root").append(yours);
yours.onanimationend = () => yours.classList.remove("on");
/** 有人的回合没了：画面中间写明是谁、为什么。切出去的时候先记着，回来再说。 */
const skipped = Object.assign(document.createElement("div"), { id: "skipped" }); skipped.setAttribute("role", "status"); $("root").append(skipped); let skipT = 0, owed: [string, string] | null = null;
function tellSkip(title: string, why: string, ms = 3600) { if (document.hidden) { owed = [title, why]; return; } skipped.innerHTML = `<b>${title}</b><span>${why}</span>`; skipped.classList.add("on"); clearTimeout(skipT); skipT = setTimeout(() => skipped.classList.remove("on"), ms) as unknown as number; }
const tellOwed = () => { if (!owed || document.hidden) return; const [a, b] = owed; owed = null; tellSkip(a, b, 5000); }; document.addEventListener("visibilitychange", tellOwed);
/** 公司换了老板，全场都看得到。 */
const tellBoss = (x: Ev) => { if (!document.hidden) tellSkip(`${COMPANIES[x.co as number]}换老板了`, `${NM[x.p!]}${fixP(String(x.text))}`, 2600); };
const skipOf = (x: Ev): [string, string] => [`${x.p === I ? "你" : NM[x.p!]}${x.k === "auto" ? "的回合由电脑代走" : /梦游/.test(String(x.text)) ? "在梦游" : "这回合跳过"}`, fixP(String(x.text)).replace(/^跳过这回合：/, "")];
function callMe() { const d = s.pend, key = `${gen}:${s.round}:${s.cur}`; if (d?.k !== "act" || d.p !== I || s.over || calledAt === key) return; calledAt = key; yours.classList.remove("on"); void yours.offsetWidth; yours.classList.add("on"); snd("turn"); buzz([90, 60, 90]); }
function draw() { acts = $("dlg").classList.contains("on") ? acts : []; drawPlayers(); drawMap(); if (st && !busy) st.sync(s); for (const e of document.querySelectorAll("#log,.logs")) e.innerHTML = logRows(); for (const e of document.querySelectorAll(".book")) e.innerHTML = bookRows(); if (!busy) { decide(); aim(); callMe(); } fit(); }
/** 等人做决定的时候，镜头该看哪儿。 */
function aim() { const d = s.pend; if (!st || !d || s.over) return; if (d !== seen && !picking) { seen = d; if (d.p === I) st.release(); if (d.p >= 0) { if (d.k === "fork" && d.p === I) st.fork(I, d.options); else { st.unmark(); if ((d.k === "buy" || d.k === "rent" || d.k === "build") && TILES[d.tile].price) st.look(d.tile); else if (d.k === "act") st.follow(d.p, d.p !== I ? 13.5 : 14.5); else if (d.k !== "fork") st.face(d.p); } } } }
function fit() { insets(!!st?.user?.map); }
/** 全图让开的边：横着拿时左边是视角按钮，右边是面板。头像条只会算高不会算矮，手机上先留出状态那一行，不然头像条一高一矮地图就跟着动。换窗口大小时重新量。 */
let edge = { key: "", t: 0 };
function steady() { const key = `${view.w}x${view.h}`, t = rect($("ps")).bottom; if (edge.key !== key) edge = { key, t: t + (view.small ? 16 : 0) }; edge.t = Math.max(edge.t, t); const see = rect($("view").querySelector(".see")!); /* 竖着拿：左右都不让，地图用满宽度，停在头像和视角按钮之间 */ if (view.h > view.w) st!.inset(edge.t, view.h - see.top, 0, 0); else st!.inset(edge.t, 0, view.w - rect($("side")).left, see.right); }
/** 界面挡住多少，镜头就让开多少。只有几个按钮的时候少让一点，看全图时全让开。 */
function insets(full: boolean) { if (!st) return; if (st.level === 3 && !st.user) { steady(); return; } if (full && view.small && !picking) { st.inset(rect($("ps")).bottom * 0.7, 0, 0); return; } const p = rect($("side")), t = rect($("ps")).bottom, k = !full && $("pn").className ? 0.55 : 1; st.inset(view.small && !full ? t * 0.55 : t, 0, (view.w - p.left) * k); }
const me = () => s.players[I] ?? s.players[0];

async function act(p: number, a: Action) {
  if (net) { await send(a); return; }
  if (busy) return; const my = gen; const e = apply(s, p, a); if (e) { toast(e); return; } busy = true; if (st) { st.unmark(); if (p === I) st.release(); } bare(`${NM[s.cur]}的回合`, []);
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
    if (x.k === "skip" || x.k === "auto") { log.push(who + t); const mineEv = x.p === I; if (mineEv) { snd("no"); buzz(120); } if (st && x.p !== undefined) st.face(x.p); tellSkip(...skipOf(x), mineEv ? 3600 : 1900); await wait(mineEv ? 2600 : 1500); continue; }
    if (x.k === "round") { log.push(`<b>${t}</b>`); continue; }
    if (x.k === "market") { log.push(t); toast(t, 3200); await wait(900); continue; }
    if (x.k === "boss") { log.push(who + t); tellBoss(x); await wait(1200); continue; }
    if (x.k === "horse") { await horseResult(x); continue; }
    if (x.k === "mini") { await miniResult(x); await champion(x, my); continue; }
    if (x.k === "bj" && x.p !== I) { log.push(who + "玩二十一点，" + t); continue; }
    if (x.k === "over") snd("final"); else if (x.k === "lotto" || x.k === "fund" || x.k === "vote") snd("card");
    if (!t) { if (st) await st.cue(x, s); continue; }
    const extra = x.extra ? `（${fixP(String(x.extra))}）` : ""; const to = x.to !== undefined && x.k !== "magic" ? `，给${NM[x.to as number]}` : ""; const line = who + t + (x.k === "rent" || x.k === "toll" || x.k === "use" && x.to !== undefined ? to.replace("给", x.k === "use" ? "对" : "给") : "") + extra; log.push(line);
    const mineEv = x.p === I || x.to === I || ["news", "auction", "lotto", "broke", "out", "vote", "policy", "fund", "gala"].includes(x.k); if (!st || x.k !== "use") toast(line, mineEv ? 1500 : 900); react(x); if (st) await Promise.all([st.cue(x, s), st.sleep(mineEv ? 1000 : 480)]); else await wait(mineEv ? 1150 : 520);
  }
}
/** 小游戏赢的人回到棋盘上得意一下；平手就不演。 */
async function champion(x: Ev, my: number) { const [a, b] = x.rank as number[], sc = x.scores as Record<number, number>; if (my !== gen || sc[a] === sc[b] || s.players[a].out) return; speak(a, line(a, "win"), "good"); if (st) { st.face(a); await st.sleep(300); await st.perform(a, true); await st.sleep(350); } else await wait(700); }
const speak = (p: number, t: string, mood: string) => { voice(worn(p), t, mood === "bad"); if (st) { st.say(p, t, mood); return; } bubble[p] = { t, mood, end: Date.now() + 2400 }; drawMap(); };
/** 碰上大事，各人说各人的话。房东的话由他冒出来收租时自己说。 */
function react(x: Ev) {
  const chat = (p: number, k: Cue, odds: number, mood = "good") => { if (Math.random() < odds) speak(p, line(p, k), mood); }, n = x.n as number, p = x.p!;
  if (x.k === "rent") { const o = x.to as number; if (n > 400 && Math.random() < 0.75) { const t = line(o, "rent"); if (st) { st.hostLine = t; setTimeout(() => voice(worn(o), t), fast ? 300 : 700); } else speak(o, t, "good"); } if (n > 1200) chat(p, "pay", 0.7, "bad"); }
  else if (x.k === "broke" || x.k === "out") chat(p, "broke", 1, "bad"); else if (x.k === "reach") chat(p, "reach", 0.8); else if ((x.k === "jump" || x.k === "wreck") && x.p !== undefined && /医院|监狱|外星|传送|少了/.test(String(x.text))) chat(p, "hurt", 0.4, "bad");
}
const setFast = (v: boolean) => { fast = v; if (st) st.speed = v ? 0.42 : 1; };
const ri = (n: number) => Math.floor(Math.random() * n);
async function loop() {
  if (busy || s.over || !s.pend) return; const d = s.pend, my = gen; if (net) { if (d.k === "mini") void runNet(d); return; }
  if (d.k === "mini") { void runMini(); return; } const w = waiting(s); if (d.p < 0) { if (!w.includes(I)) crowd(); return; }
  if (d.p === I) return; await wait(d.k === "act" ? 380 : 260); while (my === gen && $("dlg").classList.contains("on")) await wait(150); if (my !== gen || busy || s.pend !== d) return; void act(d.p, botAct(s, d.p));
}
/** 大家一起决定的事：电脑先交，最后一个人交完才播放结果。 */
function crowd(mine?: Action) { if (net) { if (mine) void send(mine); return; } const w = waiting(s), last = w.includes(I) ? I : w.at(-1)!; for (const p of w) if (p !== last) apply(s, p, botAct(s, p)); void act(last, last === I ? mine! : botAct(s, last)); }

/* ---------- 第一次碰到时的一句话 ---------- */
const TIPS: Record<string, string> = {
  act: "点下面掷骰子，点数就是步数", act2: "掷骰子之前可以先用道具，点“道具”看看手里有什么", act3: "点上面的头像能看别人在哪。左下角能换视角，选“全图”就一直看着整张地图", act4: "“更多”里能买股票，股票也算你的钱",
  buy: "买下来，别人停在这里就要给你付租", build: "要自己走到这块地才能盖，楼越高租越贵", rent: "停在别人的地上要付租，免租卡可以躲一次", fork: "大圈工资多但路远，小圈能早点回银行", bank: "每次路过银行都发工资，存款月底还能多一成",
  firm: "买得最多的人当老板，月底按股份分钱", site: "只有在这里，才能给不在脚下的地加盖", shop: "道具要用点券买，点券在路上捡，玩小游戏也能挣", free: "被关的人不能收租，恶人放出来会去找别人麻烦", magic: "可以给自己挑好的，也可以给别人挑坏的",
  lotto: "买的号码一直有效，中了就把奖金池全拿走", stake: "这里用点券玩，不花现金", duel: "挑一个人比一场小游戏", react: "这几张能挡住别人的坏招，用不用随你", metro: "坐地铁是去别处最快的办法", task: "任务有期限，挑顺路能做完的接",
  auction: "大家同时偷偷写价，写得最高的人买走", deal: "不想卖就不卖，没有坏处", vote: "票是同时投的，投完才亮出来", stocks: "赚钱的公司会涨，亏钱的会跌。涨停买不进，跌停卖不掉。当上老板就有内幕消息", cards: "灰色的现在用不了，点一张看它是干什么的", mini: "名次越靠前，点券拿得越多，点券能买道具",
  bomb: "身上有炸弹，碰到别人就能传给他", good: "好神仙跟着你，趁这几天多走几步", bad: "被坏神仙跟上了，送神卡能把他推给别人",
};
const tips: { on: boolean; seen: string[] } = (() => { try { return { on: true, seen: [], ...JSON.parse(localStorage.getItem("rich-town-tips") ?? "{}") }; } catch { return { on: true, seen: [] }; } })();
const keepTips = () => { try { localStorage.setItem("rich-town-tips", JSON.stringify(tips)); } catch { /* 存不了就算了 */ } };
/** 每句只在第一次出现；同一件事没办完之前重画面板，还留着。 */
let tipOn = { k: "", d: null as Pend | null };
function tip(k: string) { if (!tips.on || !TIPS[k]) return ""; if (!(tipOn.k === k && tipOn.d === s.pend)) { if (tips.seen.includes(k)) return ""; tips.seen.push(k); keepTips(); tipOn = { k, d: s.pend }; } return `<div class="tip">${pic("bulbOn", 24)}<span>${TIPS[k]}</span></div>`; }
/** 轮到自己掷骰时，每回合最多教一样。 */
function actTip() { const P = me(), again = tipOn.d === s.pend ? tipOn.k : ""; for (const k of again ? [again] : [P.bomb ? "bomb" : "", P.god ? (GOD[P.god.id].good ? "good" : "bad") : "", "act", "act2", "act3", "act4"]) if (k && (again || !tips.seen.includes(k))) return tip(k); return ""; }

/* ---------- 轮到你 ---------- */
/** 面板左上角的小图。 */
const MARK: Partial<Record<Pend["k"], string>> = { free: "thief", firm: "top:chart", site: "top:wrench", bank: "top:coin", chance: "top:horn", magic: "top:candle", lotto: "top:ball8", stake: "die:6", bj: "top:cube", duel: "top:mask", wager: "top:scroll", lend: "bag", metro: "top:cable", task: "top:scroll", policy: "top:horn", vote: "top:horn", fund: "bag", gala: "bag" };
/** 一张地契：店名、招牌、每层的租金，现在是第几层就圈出来。 */
function deed(t: TileId, lv: number) { const T = TILES[t], q = s.props[t], w = q?.type; if (T.kind === "big" || w) return ""; const top = (n: number) => Math.min(RULES.rentCap, T.price * RULES.curve[n]); return `<div class="deed">${["空地", "一层", "二层", "三层", "四层", "五层"].map((n, i) => `<span class="${i === lv ? "on" : ""}">${n}<b>${fm(top(i))}</b></span>`).join("")}</div>`; }
const rentLine = (t: TileId) => { const q = s.props[t]; return q ? `现在停下付 ${fm(rentOf(s, t))}` : ""; };
function decide() {
  markOf = tipOf = ""; const D = s.pend; if (D && !s.over && !picking && (D.p === I || (D.p < 0 && waiting(s).includes(I)))) { const m = MARK[D.k], t = "tile" in D && D.tile && STREETS[TILES[D.tile as TileId].street] ? `top:${topOf(TILES[D.tile as TileId].name)}` : ""; if (D.k === "react" || D.k === "guess") markOf = `<img class="mk" src="${cardFace(D.card)}" alt="">`; else if (m || t) markOf = pic(m ?? t, 40, "margin:-4px 8px -2px 0"); tipOf = D.k === "act" ? actTip() : D.k === "shop" || D.k === "mini" ? "" : tip(D.k); }
  if (s.over) { over(); return; } const d = s.pend; if (!d) return;
  if (picking) { panel("选一个格子", picking.msg, [["取消", () => { picking = null; seen = null; st?.unmark(); st?.release(); draw(); }]]); return; }
  if (d.k === "mini") return; if (d.p < 0 && !waiting(s).includes(I)) { panel("等一下", "别人在决定"); return; }
  if (d.p !== I && d.p >= 0) { bare(`${NM[d.p]}的回合`, [[[fast ? "正常速度" : "加快", () => { setFast(!fast); draw(); }], ["更多", more]]]); return; }
  const P = me();
  switch (d.k) {
    case "act": { const m = maxDice(P);
      const risk = (k: number) => { const t = ahead(P.pos, k * 6, s).filter((t) => s.props[t] && s.props[t].owner !== I); return t.length ? Math.max(...t.map((t) => rentFor(s, I, t))) : 0; };
      const top = risk(m); bare(P.stay ? "中了停留卡，这回合原地再停一次" : P.turtle ? "中了乌龟卡，这回合只能走 1 步" : P.back ? "中了转向卡，这回合倒着走" : top ? `前面最贵的租金 ${fm(top)}` : "", [[...(canLast(s, I) ? [["绝境挑战", lastFight, "alt"] as Btn] : []), [`${pic("card:back", 28)} 道具 ${P.cards.length}`, () => cards(-1), "", !P.cards.length], ...(s.mode.garage ? [["载具", garage, "alt", !!s.vehicleBought] as Btn] : []), ["更多", more]], Array.from({ length: m }, (_, i): Btn => [m === 1 ? `${pic("die:5", 38)} 掷骰子` : `${pic(`die:${[1, 4, 6][i]}`, 28)} ${i + 1} 颗`, () => act(I, { a: "roll", dice: i + 1 }), i === m - 1 ? "go" : "alt"])]); break; }
    case "free": panel(d.crooks.length ? "要不要保人出来？" : "要不要放人出来？", `你有 ${P.pt} 点券${d.crooks.length ? "。恶人出来替你走一圈，再自己回去" : ""}`, [["不管", () => act(I, { a: "no" })]], `<div class="list">${d.crooks.map((c) => item(CROOK[c].name, CROOK[c].text, [[`${RULES.crook.cost}`, () => act(I, { a: "hire", id: c }), "go"]])).join("")}${d.who.map((i) => item(`${fc(i)}放${NM[i]}出来`, "他马上就能走，也能重新收租", [[`${RULES.bail}`, () => act(I, { a: "free", to: i }), "alt", P.pt < RULES.bail]])).join("")}</div>`); break;
    case "firm": { const c = d.co, b = chairman(s, c), top = Math.max(0, ...s.players.map((q, i) => (i !== I ? q.stocks[c] : 0))), need = b === I ? 0 : top - P.stocks[c] + 1, room = Math.min(freeShares(s, c), RULES.stock.maxEach - P.stocks[c]); panel(`${COMPANIES[c]}，现价 ${s.price[c].toFixed(1)}`, `${halted(s, c) > 0 ? "正在涨停，只有停在门口才买得到。" : halted(s, c) < 0 ? "正在跌停，买了先卖不掉。" : ""}${b < 0 ? "还没有老板" : b !== I ? `老板是${NM[b]}，${top} 股` : "你是老板"}，你有 ${P.stocks[c]} 股${need > 0 && need <= room ? `，再买 ${need} 股就能当老板` : ""}。${FIRMS[c].text}${rumor(c) ? `<br><b style="color:#7a4bb0">${rumor(c)}</b>` : ""}${myShares(c)}`, [...[...new Set([5, 10, 20, need])].filter((n) => n > 0 && n <= room).sort((x, y) => x - y).map((n): Btn => [`买 ${n} 股<br><small>${fm(n * s.price[c])}</small>`, () => act(I, { a: "ok", n }), n === need ? "go" : "alt", P.cash < n * s.price[c]]), ["不买", () => act(I, { a: "ok", n: 0 })]]); break; }
    case "site": panel("建设公司", d.fee ? "可以付钱给自己任意一块地加盖一层" : "你是老板，免费给自己任意一块地加盖一层", [["选一块地", () => pickTile("点一块自己的地加盖一层", siteLots(s, I).filter((t) => !d.fee || P.cash >= upCost(s, t, I)), (tile) => (needType(s, tile) ? bigPick(tile, (type) => act(I, { a: "ok", tile, type }), "park") : act(I, { a: "ok", tile }))), "go"], ["不盖", () => act(I, { a: "ok" })]]); break;
    case "fork": { const V = mapOf(s).via, inc = (v: "big" | "mid" | "small") => { const o = P.via; P.via = v; const r = income(s, I) + RULES.wage[v]; P.via = o; return r; }; panel(P.back ? "倒着走到路口，走哪边？" : "到路口了，走哪边？", `还剩 ${d.left} 步。目的地在${TILES[s.dest].name}`, d.options.map((o, i): Btn => { const v = V[o] ?? (s.cut?.at === P.pos && s.cut.to === o ? "small" : P.via), S = STREETS[TILES[o].street]; return [`${s.cut?.at === P.pos && s.cut.to === o ? "走近道，到" : V[o] === "small" ? "拐进小圈，到" : V[o] === "mid" ? "拐进中圈，到" : "直走，到"}${S?.name ?? TILES[o].name}${P.back ? "" : `<br><small>到银行约拿 ${fm(inc(v))}</small>`}`, () => act(I, { a: "go", to: o }), i ? "alt" : "go"]; })); break; }
    case "buy": { const T = TILES[d.tile], S = STREETS[T.street], n = S ? S.tiles.filter((t) => s.props[t]?.owner === I).length : 0; panel(`买下${T.name}？`, `${S ? `${S.name}，你已有 ${n} / ${S.tiles.length} 块。` : "大地块，盖楼时可以选商场、酒店、加油站或研究所。"}买完还剩 ${fm(P.cash - d.price)} 元，下次走到这里才能盖楼`, [[`花 ${fm(d.price)} 买下`, () => act(I, { a: "yes" }), "go"], ["不买", () => act(I, { a: "no" })]], deed(d.tile, 0)); break; }
    case "build": buildPanel(d.tile); break;
    case "rent": panel(`要付租 ${fm(d.amount)} 元`, `${NM[s.props[d.tile].owner]}的${TILES[d.tile].name}${d.nights ? `酒店，要住 ${d.nights} 晚。用卡就不用付也不用住` : ""}`, [...(P.cards.includes("free") ? [["用免租卡", () => act(I, { a: "free" }), "go"] as Btn] : []), ...(P.cards.includes("buy") ? [[`用购地卡，${fm(d.buyout)} 买下`, () => act(I, { a: "buy" }), "alt", P.cash < d.buyout] as Btn] : []), ["付钱", () => act(I, { a: "pay" })]]); break;
    case "bank": bank(); break; case "shop": shop(); break;
    case "chance": { const c = CHANCES[d.idx]; panel(c.text, "选一个", c.options.map((o, i): Btn => [o.text, () => act(I, { a: "pick", i }), i ? "alt" : "go", !!o.fx.cash && o.fx.cash < 0 && P.cash < -o.fx.cash])); break; }
    case "magic": panel("魔法屋", "选一种魔法，再选对谁用", MAGICS.filter((m) => d.ids.includes(m.id)).map((m): Btn => [m.text, () => who("对谁用？", (to) => act(I, { a: "cast", id: m.id, to }), true), m.bad ? "" : "alt"])); break;
    case "lotto": panel("买一注乐透？", `${fm(RULES.lotto.price)} 元一注，奖金池 ${fm(s.pool)} 元，中了全拿走。每 ${RULES.month} 轮开一次，没人中就留到下次，号码一直有效`, [...Array.from({ length: RULES.lotto.numbers }, (_, i): Btn => { const o = s.players.findIndex((q) => q.lotto.includes(i + 1)); return [`${o < 0 ? i + 1 : fc(o)}`, () => act(I, { a: "num", n: i + 1 }), "ball", o >= 0]; }), ["不买", () => act(I, { a: "no" })]]); $("pn").classList.add("balls"); break;
    case "stake": panel("娱乐城", `你有 ${P.pt} 点券。二十一点是自己和庄家比，赛马是大家一起押`, [["开一场赛马", () => act(I, { a: "horse" }), "alt"], ["二十一点押 20", () => act(I, { a: "s", stake: 20 }), "go", P.pt < 20], ["押 40", () => act(I, { a: "s", stake: 40 }), "go", P.pt < 40], ["不玩", () => act(I, { a: "s", stake: 0 })]]); break;
    case "bj": panel(`你 ${bjTotal(d.me)} 点，庄家亮出 ${d.house[0]}`, `你的牌：${d.me.join("、")}`, [["再要一张", () => act(I, { a: "hit" }), "alt"], ["停", () => act(I, { a: "stand" }), "go"]]); break;
    case "duel": duel(); break;
    case "wager": { const m = d.stake.mine!, t = d.stake.theirs!; panel(`${NM[d.from]}想和你赌地`, `他押${TILES[m].name}（现值 ${fm(lotValue(s, m))}），你押${TILES[t].name}（现值 ${fm(lotValue(s, t))}）。赢的人两块都拿`, [["赌", () => act(I, { a: "yes" }), "go"], ["不赌，普通决斗", () => act(I, { a: "no" })]]); break; }
    case "lend": panel(`${NM[d.from]}想借 ${fm(d.n)} 元`, `${RULES.friendLoan.rounds} 轮后自动还你 ${fm(d.n * (1 + d.rate))}`, [["借", () => act(I, { a: "yes" }), "go", P.cash < d.n], ["不借", () => act(I, { a: "no" })]]); break;
    case "react": { const secret = CARD[d.card].anon && alive(s).length > 2, target = d.x.tile ? `你的${TILES[d.x.tile as TileId].name}` : "你"; panel(`${secret ? "有人" : NM[d.by]}对${target}用了${CARD[d.card].name}`, CARD[d.card].text, [...d.options.map((c): Btn => [c === "shield" ? "护身符挡掉" : c === "mirror" ? "反弹镜弹回去" : "嫁祸给别人", () => (c === "blame" ? who("嫁祸给谁？", (to) => act(I, { a: "use", use: c, to }), false, true, scapegoats(s, d)) : act(I, { a: "use", use: c })), c === "shield" ? "alt" : "go"]), ["认了", () => act(I, { a: "take" })]]); break; }
    case "guess": panel(`是谁用了${CARD[d.card].name}？`, `猜对了，他赔你 ${RULES.guess} 元；猜错没事`, [...alive(s).filter((i) => i !== I).map((i): Btn => [NM[i], () => act(I, { a: "guess", to: i }), "alt"])]); break;
    case "metro": panel("地铁站", `花 ${RULES.metro} 元坐到另一站。到站不触发格子，工资按小圈算`, [...d.options.map((t): Btn => [`${stationName(t)}`, () => act(I, { a: "ride", to: t }), "alt"]), ["不坐", () => act(I, { a: "no" })]]); break;
    case "task": panel("任务板", "接一个小任务，做完马上拿奖", [["不接", () => act(I, { a: "no" })]], `<div class="list">${TASKS.filter((t) => d.ids.includes(t.id)).map((t) => item(t.text, `${t.turns} 回合内，奖 ${t.cash} 元${t.pt ? `和 ${t.pt} 点券` : ""}`, [["接", () => act(I, { a: "take", id: t.id }), "alt"]])).join("")}</div>`); break;
    case "policy": panel("你当选市长，选一条政策", "马上生效", [], `<div class="list">${POLICIES.filter((q) => d.ids.includes(q.id)).map((q) => item(q.name, q.text, [["就这条", () => act(I, { a: "sign", id: q.id }), "alt"]])).join("")}</div>`); break;
    case "vote": panel({ mayor: "选市长，投给谁？", tax: "投票：谁来交 600 元税？", gift: "投票：谁该拿 600 元补助？" }[d.kind], d.kind === "mayor" ? "当选的人能定一条政策，可以投自己" : "得票最多的人算数", alive(s).map((i): Btn => [`${NM[i]}<br><small>${fm(worth(s, i))}</small>`, () => crowd({ a: "vote", to: i }), i !== I ? "alt" : "go"])); break;
    case "fund": panel("集体投资，出 500 元吗？", `过半的人出钱，出钱的人各拿回 ${RULES.fund.out}；不够就只退 ${RULES.fund.back}`, [["出 500", () => crowd({ a: "fund", yes: true }), "go", P.cash < RULES.fund.in], ["不出", () => crowd({ a: "fund", yes: false })]]); break;
    case "gala": { const last = ranks(s).at(-1)!; panel("慈善晚会，捐多少？", `谁也看不到谁。钱全给总资产最少的人，现在是${NM[last]}；捐最多的人得一位好神仙和一张道具`, [...[200, 500, 1000, 2000].map((n): Btn => [fm(n), () => crowd({ a: "give", n }), "alt", P.cash < n]), ["不捐", () => crowd({ a: "give", n: 0 })]]); break; }
    case "horse": horse(d.odds); break; case "auction": auction(d); break;
    case "deal": { const S = STREETS[TILES[d.tile].street]; const g = S && S.tiles.every((t) => t === d.tile || s.props[t]?.owner === d.from); panel(`${NM[d.from]}想买你的${TILES[d.tile].name}`, `出价 ${fm(d.price)}，这块地现值 ${fm(lotValue(s, d.tile))}${g ? "。卖了他就集齐这条街" : ""}`, [["卖", () => act(I, { a: "yes" }), "go"], ["不卖", () => act(I, { a: "no" })]]); break; }
  }
}
function who(t: string, f: (p: number) => void, self = false, can = true, only = alive(s)) { dialog(t, `<div class="list">${[...s.players.keys()].sort((a, b) => +(a === I) - +(b === I)).map((i) => [s.players[i], i] as const).map(([P, i]) => ((i !== I || self) && only.includes(i) ? item(fc(i) + NM[i], `现金 ${fm(P.cash)}，存款 ${fm(P.dep)}，总资产 ${fm(worth(s, i))}，道具 ${P.cards.length} 张`, [[i === I ? "用在自己身上" : "选", () => { close(); f(i); }, "alt"]]) : "")).join("")}</div>`, can); }
const bigPick = (t: TileId, f: (b: BigType) => void, ...not: (string | undefined)[]) => dialog("盖什么？", `<div class="list">${BIGS.filter((b) => !not.includes(b.id)).map((b) => item(b.name, b.text, [["选", () => { close(); f(b.id); }, "alt"]])).join("")}</div>`);
/** 走到自己的地：加盖一层。 */
function buildPanel(t: TileId) {
  const q = s.props[t], T = TILES[t], P = me(), big = T.kind === "big" && !q.type, c = buildCost(s, t, I, 1), go = () => (big ? bigPick(t, (type) => act(I, { a: "build", n: 1, type }), "park") : act(I, { a: "build", n: 1 })); q.lv++; const r = big ? 0 : rentOf(s, t); q.lv--;
  panel(`${q.lv ? "加盖" : "盖"}${q.type ? BIG[q.type as BigType].name : T.name}？`, `你走到了自己的地。现在 ${q.lv} 层${big ? "，先选盖哪种大建筑" : `，租金 ${fm(rentOf(s, t))}`}。一次盖一层`, [[`盖 1 层，${fm(c)}${big ? "" : `<br><small>租金到 ${fm(r)}</small>`}`, go, "go", P.cash < c], ["这次不盖", () => act(I, { a: "no" })]], deed(t, q.lv + 1));
}
/** 一排道具卡，点一张看说明。tag 是角上的价钱。 */
const rack = (l: { id: CardId; tag?: string; off?: boolean }[], sel: number, pickCard: (i: number) => void, small = false) => `<div class="rack${small ? " mini" : ""}">${l.map((x, i) => { acts.push(() => pickCard(i)); return `<button class="ck${i === sel ? " on" : ""}${x.off ? " dim" : ""}" data-f="${acts.length - 1}" aria-label="${CARD[x.id].name}"><img src="${cardFace(x.id)}" alt="" draggable="false">${x.tag ? `<span>${x.tag}</span>` : ""}</button>`; }).join("")}</div>`;
/** 选中的那张写清楚是干什么的，右边是能做的事。 */
const about = (id: CardId, note: string, b: Btn[]) => `<div class="about stick"><div><b>${CARD[id].name}</b><i style="background:${kindOf(id)[0]}">${kindOf(id)[2]}</i><small>${CARD[id].text}${note ? `。${note}` : ""}</small></div>${b.map(B).join("")}</div>`;
let held = -1;
function cards(i = held) {
  const l = me().cards, can = (c: CardId) => cardPlayable(s, I, c); if (i < 0 || i >= l.length) i = Math.max(0, l.findIndex(can)); held = i; const c = l[i];
  dialog(`你的道具，${l.length} / ${handCap(me())} 张`, `${tip("cards")}${rack(l.map((id) => ({ id, off: !can(id) })), i, cards)}${about(c, CARD[c].keep ? "用得上的时候会问你" : can(c) ? "" : "现在用不了", [["用这张", () => { held = -1; useCard(c); }, "go", !can(c)]])}`);
}
function useCard(c: CardId) {
  const go = (x: object = {}) => { close(); void act(I, { a: "card", card: c, ...x }); }, foe = Object.keys(s.props).filter((t) => s.props[t].owner !== I), tall = (q: Prop) => q.lv > 0 || q.type === "chain";
  switch (CARD[c].target) {
    case "none": go(); break; case "player": who(`${CARD[c].name}，对谁用？`, (to) => go({ to }), false, true, alive(s).filter((i) => !barred(s, I, c, i))); break;
    case "anyone": who(c === "stay" ? "让谁停一次？" : `${CARD[c].name}，对谁用？`, (to) => go({ to }), true); break;
    case "warp": who("把谁送走？", (to) => pickTile(`点一个格子，把${NM[to]}送过去`, mapOf(s).tiles.filter((t) => t !== mapOf(s).start), (tile) => go({ to, tile })), true); break;
    case "here": { const t = me().pos, q = s.props[t]; if (c === "remodel" && q.owner === I && TILES[t].kind === "big") bigPick(t, (type) => go({ type }), "park", q.type); else go(); break; }
    case "steps": dialog("走几步？", `<div class="list">${[1, 2, 3, 4, 5, 6].map((n) => { const e = [...new Set(reach(me().pos, n))]; return item(`${n} 步`, "到 " + e.map((t) => `${TILES[t].name}${s.props[t] && s.props[t].owner !== I ? `（付 ${fm(rentOf(s, t, n))}）` : ""}`).join(" 或 "), [["走", () => go({ n }), "alt"]]); }).join("")}</div>`); break;
    case "own": pickTile("点一块自己的地，免费加盖", siteLots(s, I), (tile) => (needType(s, tile) ? bigPick(tile, (type) => go({ tile, type }), "park") : go({ tile }))); break;
    case "foe": pickTile("点一块别人有楼的地", foe.filter((t) => tall(s.props[t]) && !((c === "hammer" || c === "guest") && s.props[t].mort)), (tile) => go({ tile })); break;
    case "near": { const l = inReach(s, I, c), n = reachOf(me(), c), front = ahead(me().pos, n, s); pickTile(`${n} 格以内都行。黄箭头在你前面，蓝箭头在你后面`, l, (tile) => go({ tile }), l.map((t) => (front.includes(t) ? "#ffc52e" : "#3f8efc"))); break; }
    case "land": { const plain = (t: TileId) => TILES[t].kind === "lot" && !s.props[t].type, fit = (m: TileId, t: TileId) => !s.props[m].mort && !s.props[t].mort && (c === "trade" ? Math.abs(TILES[m].price - TILES[t].price) <= 500 : plain(m) && plain(t) && s.props[m].lv !== s.props[t].lv && Math.abs(s.props[m].lv - s.props[t].lv) <= 2); pickTile("先点你想要的别人的地", foe.filter((t) => owned(s, I).some((m) => fit(m, t))), (tile) => pickTile("再点拿去换的自己的地", owned(s, I).filter((m) => fit(m, tile)), (mine) => go({ tile, mine }))); break; }
    case "street": dialog("选一条街", `<div class="list">${streetsOf(s).filter((S) => S.tiles.some((t) => s.props[t])).map((S) => item(S.name, S.tiles.map((t) => `${TILES[t].name}${s.props[t] ? `（${NM[s.props[t].owner]} ${s.props[t].lv} 层）` : ""}`).join("、"), [["选", () => go({ street: S.id }), "alt"]])).join("")}</div>`); break;
    case "company": dialog("选一家公司", `<div class="list">${COMPANIES.map((n, i) => item(n, `现价 ${s.price[i].toFixed(1)}${halted(s, i) ? `，正在${halted(s, i) > 0 ? "涨" : "跌"}停` : ""}，你有 ${me().stocks[i]} 股`, [["选", () => go({ co: i }), "alt"]])).join("")}</div>`); break;
  }
}
const reach = (from: TileId, n: number) => { let f = [from]; for (let i = 0; i < n; i++) f = f.flatMap((t) => nextOf(s, t, me().back)); return f; };
/** 股价走势的小线。 */
const spark = (l: number[]) => { const v = l.slice(-16); if (v.length < 2) return ""; const lo = Math.min(...v) - 2, hi = Math.max(...v) + 2; return `<svg class="spark" viewBox="0 0 90 34" aria-hidden="true"><polyline points="${v.map((x, i) => `${(3 + (i * 84) / (v.length - 1)).toFixed(1)},${(31 - ((x - lo) / (hi - lo)) * 28).toFixed(1)}`).join(" ")}" fill="none" stroke="${v.at(-1)! >= v[0] ? "#c8452f" : "#2f8f57"}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`; };
/** 我这家股票的买入价，和现在比赚了还是亏了。 */
const myShares = (c: number) => { const P = me(), a = paidPrice(P, c); if (a === null) return ""; const d = Math.round(P.stocks[c] * (s.price[c] - a)); return `<span class="paid">买入价 ${a.toFixed(1)}，<b style="color:${d >= 0 ? "#c8452f" : "#2f8f57"}">${d > 0 ? `赚 ${fm(d)} 元` : d < 0 ? `亏 ${fm(-d)} 元` : "不赚不亏"}</b></span>`; };
/** 老板和停在公司的人能打听到的内幕消息。 */
const rumor = (c: number) => { const v = inside(s, I, c); return v === null ? "" : `内幕消息：${COMPANIES[c]}这一轮${Math.abs(v) < 80 ? "生意平平" : `${Math.abs(v) < 240 ? "小" : "大"}${v > 0 ? "赚" : "亏"}`}`; };
function stocks() {
  const P = me(), day = 1 + ((RULES.month + 4 - (s.round % RULES.month)) % RULES.month); dialog("股票", `${tip("stocks")}<div class="sub">股份最多的人当老板，停在自己公司不用付钱。再过 ${day} 轮分红：赚了按股份分，亏了按股份赔。卖出收 2% 手续费</div><div class="list">${COMPANIES.map((n, i) => {
    const up = change(s, i), h = halted(s, i), ch = chairman(s, i), got = s.mkt?.biz[i] ?? 0, net = s.mkt?.flow?.[i] ?? 0, sway = RULES.stock.sway[i], tip = rumor(i), buy = (k: number) => quiet({ a: "stock", co: i, n: k }, stocks);
    const now = h ? `<span class="halt ${h > 0 ? "up" : ""}">${h > 0 ? "涨停" : "跌停"}</span>` : Math.abs(up) < 0.05 ? "没动" : `${up > 0 ? "涨" : "跌"} ${Math.abs(up).toFixed(1)}%`, left = Math.abs(s.mkt?.trend[i] ?? 0), why = left ? `${h > 0 ? "红卡" : "黑卡"}，连这轮还有 ${left} 轮` : s.mkt?.why[i];
    return `<div class="it"><div>${pic(["top:handbag", "top:tank", "top:wrench", "top:plane", "top:monitor"][i], 42, "float:left;margin:2px 10px 0 0")}${spark([...s.hist.map((r) => r[i]).slice(0, -1), s.price[i]])}<b>${n}</b> <span class="num" style="color:${up >= 0 ? "#c8452f" : "#2f8f57"}">${s.price[i].toFixed(1)} ${now}</span>${why ? `<span class="paid">${why}</span>` : ""}${myShares(i)}${tip ? `<span class="paid"><b style="color:#7a4bb0">${tip}</b></span>` : ""}<small>股价波动${sway <= 0.1 ? "小" : sway >= 0.2 ? "大" : "中等"}。${net ? `这一轮大家净${net > 0 ? "买" : "卖"} ${Math.abs(net)} 股。` : ""}${got ? `这一轮客人已经付了 ${fm(got)} 元。` : ""}${s.profit[i] < 0 ? `现在亏着 ${fm(-s.profit[i])} 元` : `攒了 ${fm(s.profit[i])} 元等分红`}。你有 ${P.stocks[i]} 股${ch >= 0 ? `，老板是${NM[ch]}` : ""}，剩 ${freeShares(s, i)} 股。${streetsOf(s).filter((S) => S.co === i).map((S) => S.name).join("、")}盖楼，股价会涨</small></div><div class="pair">${B([h > 0 ? "买不进" : "买 10 股", () => buy(10), "go", h > 0 || freeShares(s, i) < 10 || P.stocks[i] + 10 > RULES.stock.maxEach || P.cash < s.price[i] * 10])}${B([h < 0 ? "卖不掉" : "卖 10 股", () => buy(-Math.min(10, P.stocks[i])), "", h < 0 || !P.stocks[i]])}</div></div>`;
  }).join("")}</div>`);
}
function trade() { const P = me(), F = RULES.friendLoan, d = s.debts.find((d) => d.from === I), mine = s.cur === I; dialog("谈生意", `<div class="list">${item("出价买别人的地", "每轮一次，对方答应才成交", [["选地", offer, "alt", mine ? s.offered : P.stat.offerRound === s.round + 1]])}${d ? item(`欠${NM[d.to]} ${fm(d.due)} 元`, `${d.left} 轮后自动扣`, [["提前还", () => quiet({ a: "repay", to: d.to }, trade), "alt", P.cash < d.due]]) : s.players.map((Q, i) => (i !== I && !Q.out ? item(`${fc(i)}找${NM[i]}借钱`, `他有现金 ${fm(Q.cash)}。${F.rounds} 轮后还，利息两成`, [500, 1000, 2000].map((n): Btn => [`${n}`, () => { close(); void act(I, { a: "borrow", to: i, n, rate: 0.2 }); }, "", !mine || s.asked || Q.cash < n])) : "")).join("")}</div>`); }
const quiet = (a: Action, then?: () => void) => { if (net) { void net.play(rev, a).then((e) => (e ? toast(e) : then?.())); return; } const e = apply(s, I, a); if (e) toast(e); else for (const x of s.ev) { if (x.text) log.push(nm(x.p ?? I) + " " + fixP(x.text)); if (x.k === "boss") tellBoss(x); } save(); draw(); then?.(); };
/** 音效和音乐分开关，记在这台设备上。 */
const sounds = (again: () => void): Btn[] => ([["fx", "音效"], ["music", "音乐"]] as const).map(([k, t]): Btn => [`${t}：${sound[k] ? "开" : "关"}`, () => { setSound(k, !sound[k]); again(); }, sound[k] ? "alt" : ""]);
function garage() {
  const rows = VEHICLES.map(v => {
    const why = vehicleError(s, I, v);
    const desc = v.car ? "立即装备，最多掷 " + v.car + " 颗，住院报废" : "本次随机走 " + v.faces.join(" / ") + " 步";
    return item(v.name + " · " + v.cost + " 点券", desc + (why ? " · " + why : ""), [
      [v.car ? "买下" : "乘坐", () => { close(); void act(I, { a: "vehicle", id: v.id }); }, v.car ? "alt" : "go", !!why]
    ]);
  });
  dialog("载具商店 · " + me().pt + " 点券", '<p>每回合限购一次。乘坐即出发，保留原车。买车后可再选骰子，旧车不折价。</p><div class="list">' + rows.join("") + "</div>");
}
function more() {
  const d = s.pend, tile = (art: string, b: Btn): Btn => [`${pic(art, 40)}<br>${b[0]}`, b[1], b[2] ?? "", b[3]], [fx, mu] = sounds(more);
  dialog("更多", `<div class="tiles">${[tile("top:chart", ["股票", stocks]), tile("bag", ["谈生意", trade, "", (d?.p !== I && d?.k !== "act") || !!me().out]), tile("top:gold", ["我的资产", () => playerInfo(I)]), tile("书", ["我的账单", showBook, "", I < 0]), tile("top:mic", ["说句话", talk]), tile("watch", [fast ? "正常速度" : "加快", () => { setFast(!fast); close(); draw(); }]), tile("top:horn", fx), tile("top:guitar", mu), tile("bulbOn", [tips.on ? "提示：开" : "提示：关", () => { tips.on = !tips.on; tips.seen = []; keepTips(); more(); }, tips.on ? "alt" : ""]), tile("书", ["玩法说明", help]), tile("die:5", net ? ["房间", () => { close(); net!.menu(); }] : ["重开一局", start])].map(B).join("")}</div>`);
}
/** 左下角一直在的声音按钮：选东西、玩小游戏的时候也按得到。 */
const mute = Object.assign(document.createElement("button"), { id: "mute", type: "button", onclick: () => { muteAll(); if ($("dlg").classList.contains("on") && $("box").querySelector("h3")?.textContent === "更多") more(); } }); $("root").append(mute);
watchSound(() => { const on = sound.fx || sound.music; mute.setAttribute("aria-label", on ? "关掉声音" : "打开声音"); mute.classList.toggle("no", !on); mute.innerHTML = `<svg viewBox="0 0 34 30" width="30" height="27" fill="none" stroke="#26222c" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11.4 9.6 11 17 4.6 17.4 25 9.8 19.4 3.8 19Z" fill="${on ? "#ffc52e" : "#e9e5dc"}"/>${on ? '<path d="M22 10.4q3 4.4.2 9M26.4 6.6q5.6 8 .3 16.6"/>' : '<path d="M23 10.6 30.6 19.2M30.4 10.4 22.8 19.4" stroke="#e8503a" stroke-width="3.2"/>'}</svg>`; });
const LINES: [string, string][] = [["谢谢老板", "good"], ["手下留情啊", "bad"], ["这块地我要了", "good"], ["不会吧", "wow"], ["下次轮到你", "bad"], ["来决斗", "good"], ["快点快点", "wow"], ["我还能翻盘", "good"]];
function talk() { dialog("说句话", `<div class="row">${LINES.map(([t, m]) => B([t, () => { close(); if (net) { void net.play(rev, { a: "say", text: t }).then((e) => e && toast(e)); return; } apply(s, I, { a: "say", text: t }); speak(I, t, m); const o = alive(s).filter((i) => i !== I), p = o[ri(o.length)]; if (p) setTimeout(() => speak(p, ["哼", "哈哈哈", "做梦吧", "你先还钱"][ri(4)], "good"), 900); }])).join("")}</div>`); }
function lastFight() { dialog("绝境挑战", `<div class="sub">你现在排最后，整局能用一次。挑一个小游戏全员一起玩，你拿第一就多得 ${RULES.last.cash} 元和 ${RULES.last.pt} 点券</div><div class="row">${MINIS.filter((m) => m.all && m.id !== "sealed").map((m) => B([m.name, () => { close(); void act(I, { a: "last", game: m.id }); }])).join("")}</div>`); }
function duel() {
  panel("决斗", "挑一个对手，再选赌什么"); who("挑一个人决斗", (to) => {
    const P = me(), O = s.players[to], go = (x: object = {}) => { close(); void act(I, { a: "vs", to, ...x }); }, clean = (p: number) => owned(s, p).filter((t) => !s.props[t].mort), pairs = clean(I).flatMap((m) => clean(to).filter((t) => Math.abs(lotValue(s, m) - lotValue(s, t)) <= 800).map((t) => [m, t])), k = (x: Stake): object => ({ stake: x });
    dialog(`和${NM[to]}赌什么？`, `<div class="list">${item("系统出奖", `看抽到哪个游戏，赢 ${RULES.miniDuel[0][0]} 到 ${RULES.miniDuel[2][0]} 点券，输的拿 ${RULES.miniDuel[0][1]} 到 ${RULES.miniDuel[2][1]}`, [["选", () => go(), "go"]])}${item("赌点券", `另外各押 ${RULES.duelPt}`, [["选", () => go(k("pt")), "alt", Math.min(P.pt, O.pt) < RULES.duelPt]])}${item("赌道具", "赢的人抽对方一张", [["选", () => go(k("card")), "alt", !P.cards.length || !O.cards.length]])}${item("抢现金", `输的付 ${RULES.duelCash} 元`, [["选", () => go(k("cash")), "alt", Math.min(P.cash, O.cash) < RULES.duelCash]])}${item("赌一块地", "对方答应才行，两块地现值相差 800 以内", [["选地", () => pickTile("先点自己拿来赌的地", [...new Set(pairs.map((x) => x[0]))], (mine) => pickTile(`再点${NM[to]}的地`, pairs.filter((x) => x[0] === mine).map((x) => x[1]), (tile) => go({ ...k("lot"), mine, tile }))), "alt", !pairs.length]])}</div>`, false);
  }, false, false);
}
function horse(odds: number[]) { let h = -1; const P = me(), paint = () => panel("赛马：押哪一匹？", h < 0 ? "赔得多的跑赢机会小" : `押${HORSE_NAMES[h]}，押多少？你有 ${P.pt} 点券`, h < 0 ? [...odds.map((o, i): Btn => [`${pic(`horse:${i}:0`, 30)}<br>${HORSE_NAMES[i]}<br><small>押 1 赔 ${HORSES[o].pay}</small>`, () => { h = i; paint(); }, "alt"]), ["不押", () => crowd({ a: "bet", h: 0, n: 0 })]] : [["10 点券", () => crowd({ a: "bet", h, n: 10 }), "alt", P.pt < 10], ["20 点券", () => crowd({ a: "bet", h, n: 20 }), "go", P.pt < 20], ["换一匹", () => { h = -1; paint(); }]]); paint(); }
/** 八秒的赛马演出，名次已经定好。 */
async function horseResult(x: Ev) {
  const win = x.win as number, bets = x.bets as Record<number, [number, number]>, pr = x.prize as Record<number, number>; dialog("赛马", `<div class="arena" style="height:262px;display:block">${HORSE_NAMES.map((n, i) => `<div style="position:absolute;top:${2 + i * 50}px;left:0;right:0;height:50px;border-bottom:2px dashed #26222c33;text-align:left;padding:14px 0 0 10px;font-size:15px;color:#6f6776"><i data-h="${i}" class="hz" style="position:absolute;left:44px;top:3px">${pic(`horse:${i}:0`, 44)}${pic(`horse:${i}:1`, 44)}</i>${n}</div>`).join("")}<div style="position:absolute;right:14px;top:0;bottom:0;width:12px;background:repeating-conic-gradient(#26222c 0 25%,#fffcf3 0 50%) 0 0/12px 12px"></div></div><div class="sub" style="margin-top:8px">${Object.entries(bets).filter(([, b]) => b[1]).map(([p, b]) => `${NM[+p]}押${HORSE_NAMES[b[0]]} ${b[1]}`).join("，") || "没人押"}</div><div id="hr"></div>`, false);
  const h = [...document.querySelectorAll<HTMLElement>("[data-h]")], T = (fast ? 2.5 : 7) * 1000, end = h.map((_, i) => (i === win ? 1 : 0.8 + Math.random() * 0.15)), wob = h.map(() => Math.random() * 6), w = h[0].parentElement!.clientWidth - 136, t0 = performance.now();
  await new Promise<void>((ok) => { let hoof = 0; const f = (t: number) => { const k = Math.min(1, (t - t0) / T); if (t > hoof) { hoof = t + 290; snd("horse"); } h.forEach((e, i) => (e.classList.toggle("s", Math.floor(t / 130 + i * 0.7) % 2 > 0), e.style.transform = `translateX(${w * Math.max(0, Math.min(1, k * end[i] + Math.sin(k * 9 + wob[i]) * 0.05 * (1 - k)))}px)`)); if (k < 1) requestAnimationFrame(f); else ok(); }; requestAnimationFrame(f); });
  log.push(fixP(x.text!)); await new Promise<void>((done) => { const ok = later(done); snd(bets[I]?.[1] && pr[I] ? "win" : "gain"); $("hr").innerHTML = `<b>${HORSE_NAMES[win]}第一！</b> ${Object.entries(pr).filter(([, n]) => n).map(([p, n]) => `${NM[+p]}拿 ${n} 点券`).join("，") || "没人押中"}<div class="row">${B(["继续", ok, "go"])}</div>`; });
}
/** 联机时不能让一个人一直停在结果上，过几秒自己往下走。 */
function later(done: () => void) { let did = false; const my = gen, g = () => { if (did) return; did = true; if (my === gen) close(); done(); }; if (net) setTimeout(g, 6000); return g; }
function offer() { const l = Object.keys(s.props).filter((t) => s.props[t].owner !== I && !s.props[t].mort && lotValue(s, t) <= me().cash).sort((a, b) => near(b) - near(a)); function near(t: TileId) { const S = STREETS[TILES[t].street]; return S ? S.tiles.filter((x) => s.props[x]?.owner === I).length : 0; } dialog("出价买别人的地", `<div class="sub">能帮你凑齐一条街的排在前面</div><div class="list">${l.slice(0, 14).map((t) => item(TILES[t].name, `${NM[s.props[t].owner]}的，${s.props[t].lv} 层，现值 ${fm(lotValue(s, t))}。同街你有 ${near(t)} 块`, [1.15, 1.35].map((k): Btn => { const p = Math.round(lotValue(s, t) * k / 10) * 10; return [`出 ${fm(p)}`, () => { close(); void act(I, { a: "offer", tile: t, price: p }); }, k > 1.2 ? "go" : "alt", me().cash < p]; }))).join("")}</div>`); }
function bank() { const P = me(); let dep = 0, loan = 0; const up = () => { const el = document.getElementById("bk"); if (el) el.innerHTML = [["现金", P.cash - dep + loan], ["存款", P.dep + dep], ["欠款", P.loan + loan]].map(([t, n]) => `<span>${t}<b>${fm(n as number)}</b></span>`).join(""); }; const add = (d: number, l: number) => { const nd = Math.max(-P.dep, dep + d), nl = Math.max(-P.loan, Math.min(RULES.loanMax - P.loan, loan + l)); if (P.cash - nd + nl < 0) { toast("现金不够"); return; } dep = nd; loan = nl; up(); }; panel("到银行了", tipOf ? "" : "没有贷款的话，存款每月底多一成，也不怕查税和均富卡；买地要先取出来。借款每圈付一成利息，最后要还", [["办好了", () => act(I, { a: "ok", dep, loan }), "go"]], `<div id="bk" class="num"></div><div class="row two">${B(["存 1,000", () => add(1000, 0)])}${B(["取 1,000", () => add(-1000, 0)])}${B(["借 1,000", () => add(0, 1000)])}${B(["还 1,000", () => add(0, -1000)])}</div>`); up(); }
/** 逛百货：上面是货架，下面是自己手里的，点一张再决定买还是卖。 */
let eye: { own: boolean; i: number } = { own: false, i: 0 };
function shop() {
  const d = s.pend as Extract<State["pend"], { k: "shop" }>, P = me(), full = P.cards.length >= handCap(P); if (eye.i >= (eye.own ? P.cards : d.offer).length) eye = { own: !d.offer.length, i: 0 };
  const go = (own: boolean) => (i: number) => { eye = { own, i }; shop(); }, x = eye.own ? null : d.offer[eye.i], mine = eye.own ? P.cards[eye.i] : null, worthPt = (c: CardId) => Math.round(CARD[c].cost * 0.4); panel(d.black ? "黑市" : "百货公司", "挑好了就点“逛完了”");
  dialog(d.black ? "黑市" : "百货公司", `${tip("shop")}${d.black ? '<div class="sub">半价，但四张里大约有一张是假货</div>' : ""}${d.offer.length ? rack(d.offer.map((o) => ({ id: o.id, tag: `${o.cost}`, off: P.pt < o.cost || full })), eye.own ? -1 : eye.i, go(false)) : '<div class="sub">货架空了</div>'}${P.cards.length ? `<div class="sub shelf">你手里的，${P.cards.length} / ${handCap(P)} 张</div>${rack(P.cards.map((id) => ({ id })), eye.own ? eye.i : -1, go(true), true)}` : ""}${x ? about(x.id, "", [[full ? "手里满了" : P.pt < x.cost ? "点券不够" : `${x.cost} 点券买下`, () => quiet({ a: "get", card: x.id }), "go", P.pt < x.cost || full], ["逛完了", leave]]) : mine ? about(mine, "", [[`卖 ${worthPt(mine)} 点券`, () => quiet({ a: "sellCard", card: mine }), "alt"], ["逛完了", leave]]) : `<div class="row stick">${B(["逛完了", leave, "go"])}</div>`}`, false);
  $("box").querySelector(".top")!.insertAdjacentHTML("beforeend", `<span class="purse">${pic("coin", 26)}${P.pt} 点券</span>`);
}
const leave = () => { eye = { own: false, i: 0 }; close(); void act(I, { a: "leave" }); };
function auction(d: Extract<Pend, { k: "auction" }>) { const T = TILES[d.tile], P = me(), v0 = lotValue(s, d.tile); const l = [0.7, 0.85, 1, 1.2].map((k) => Math.max(d.min ?? 0, Math.round(v0 * k / 10) * 10)); panel(`拍卖：${T.name}`, `${d.from !== undefined ? `${NM[d.from]}的地，${s.props[d.tile].lv} 层，至少 ${fm(d.min!)}，钱归${NM[d.by!]}。` : ""}暗标，出价最高的人买下。现值 ${fm(v0)}`, [...[...new Set(l)].map((v, i): Btn => [fm(v), () => crowd({ a: "bid", bid: v }), i === 1 ? "go" : "alt", P.cash < v]), ["不要", () => crowd({ a: "bid", bid: 0 })]]); }

/* ---------- 小游戏 ---------- */
/** 自己玩的时候，上面一行显示对手做到哪了。up 一路加分，out 到了就停，time 比谁先做完。 */
const PACE: Partial<Record<MiniId, ["up" | "out" | "time", number]>> = { coins: ["up", 14], mole: ["up", 14], shade: ["up", 18], stopgo: ["up", 14], needle: ["up", 9], gun: ["up", 15], gone: ["up", 16], balloon: ["up", 15], dodge: ["out", 1], stack: ["out", 0.8], wire: ["out", 0.75], lights: ["out", 0.3], code: ["out", 0.35], odd: ["time", 0], order: ["time", 0], pairs: ["time", 0] };
function rivals(g: MiniId, foes: number[], raw: Record<number, number>) {
  const P = PACE[g]; if (!P) return () => {}; const box = $("box").querySelector(".live") as HTMLElement, t0 = performance.now(), one = (p: number) => { const t = (performance.now() - t0) / 1000, v = raw[p]; if (P[0] === "time") return t * 1000 >= -v ? `<b>${(-v / 1000).toFixed(1)} 秒</b>` : "还在做"; if (P[0] === "up") return `${Math.floor(v * Math.min(1, t / P[1]))}`; const n = t * P[1] + (g === "lights" || g === "code" ? 3 : 0); return n >= v ? `<b>${Math.floor(v)} 停了</b>` : `${Math.floor(n)}`; };
  const f = () => { if (box.isConnected) box.innerHTML = foes.map((p) => `<span style="white-space:nowrap;margin-right:10px">${fc(p)}${one(p)}</span>`).join(""); }; f(); const k = setInterval(f, 250); return () => clearInterval(k);
}
/** 一起选、谁也看不到谁的几款，选完摊开给大家看。 */
async function reveal(g: MiniId, who: number[], raw: Record<number, number>) {
  const a = $("box").querySelector(".arena") as HTMLElement; if (!a || !["unique", "boxes", "sealed"].includes(g)) return; a.onclick = null; const val = [...new Set(who.map((p) => raw[p]))].sort((x, y) => x - y), sc = g === "sealed" ? raw : mindScores(g, raw), best = Math.max(...who.map((p) => sc[p]));
  a.innerHTML = `<div style="width:100%;padding:6px"><div style="display:flex;justify-content:center;flex-wrap:wrap;gap:8px 18px">${val.map((v) => { const l = who.filter((p) => raw[p] === v), win = best > 0 && sc[l[0]] === best; return `<div style="padding:4px 10px;border-radius:14px;background:${win ? "#ffe08a" : "none"}"><div style="font-size:26px">${g === "boxes" ? ["小箱", "中箱", "大箱", "巨箱"][v] : v}</div>${l.map((p) => fc(p)).join("")}<div style="font-size:16px">${g === "boxes" ? `各分 ${Math.round(sc[l[0]])}` : g === "unique" ? (l.length > 1 ? "撞号" : win ? "最小，赢了" : "没撞") : win ? "最高" : ""}</div></div>`; }).join("")}</div></div>`; await wait(2400);
}
/** 开赛前写清楚的话：标题、规则和奖励、额外的赌注。 */
function brief(d: Mini) {
  const M = MINIS.find((m) => m.id === d.game)!, duel = !d.all, foes = d.who.filter((p) => p !== I);
  const stake = d.stake && d.stake.kind !== "prize" ? { pt: `另外各押 ${RULES.duelPt} 点券`, card: "赢的人抽对方一张道具", cash: `输的付 ${RULES.duelCash} 元`, lot: "赢的人拿走对方押的地" }[d.stake.kind] : "";
  return { stake, intro: [`${d.grand ? "大奖赛" : d.hero !== undefined ? "绝境挑战" : duel ? "决斗" : "全员赛"}：${M.name}`, `${tip("mini")}<p>${M.text}</p><div class="sub">${duel ? `对手是${foes.map((p) => NM[p]).join("")}。${[stake, d.game === "betray" ? "得几分就拿几点券" : `赢的人拿 ${miniPay(d.game, false)[0]} 点券，输的拿 ${miniPay(d.game, false)[1]}`].filter(Boolean).join("；")}` : d.grand ? `前三名分 ${fm(d.grand)} 元奖金，另外照常拿点券` : `第一名 ${miniPay(d.game, true)[0]}，第二 ${miniPay(d.game, true)[1]}，第三 ${miniPay(d.game, true)[2]}，其他 ${miniPay(d.game, true)[3]} 点券`}</div>`] };
}
type Mini = Extract<Pend, { k: "mini" }>;
async function runMini() {
  if (miniOn) return; miniOn = true; brisk(true); const d = s.pend as Extract<State["pend"], { k: "mini" }>, M = MINIS.find((m) => m.id === d.game)!, my = gen, duel = !d.all; const foes = d.who.filter((p) => p !== I); const raw: Record<number, number> = {}; foes.forEach((p) => (raw[p] = d.game === "sealed" ? Math.min(botMini.sealed(), s.players[p].pt) : botMini[d.game]()));
  // 没有真人参加的对抗，电脑分数随便给一个就行
  if (!d.who.includes(I) && d.game === "pass") foes.forEach((p, i) => (raw[p] = i ? 10 + ri(40) : 0));
  if (!d.who.includes(I) && d.game === "tug") raw[foes[1]] = -raw[foes[0]];
  panel(M.name, M.text); let bet = -1; const ctx: Ctx = { card: d.prize ? cardFace(d.prize) : "", foes: foes.map((p) => ({ p, name: NM[p] })), pt: me().pt, prize: d.prize ? `${CARD[d.prize].name}，${CARD[d.prize].text}` : "", out: {} };
  const { stake, intro } = brief(d);
  if (d.who.includes(I)) {
    await new Promise<void>((ok) => dialog(intro[0], `${intro[1]}<div class="row">${B(["开始", () => ok(), "go"])}</div>`, false)); if (my !== gen) { miniOn = false; return; }
    $("box").setAttribute("data-hold", ""); $("box").innerHTML = `<h3>${M.name}</h3><div class="sub live">${M.text}</div><div class="arena"></div>`; const a = $("box").querySelector(".arena") as HTMLElement; backdrop(a, d.game); if (!M.mind) { a.innerHTML = shout("预备", "#fff", 56); snd("ready"); await wait(750); if (my !== gen) { miniOn = false; return; } a.innerHTML = ""; } const stop = rivals(d.game, foes, raw); raw[I] = d.game === "tomb" ? await tomb(a, d.seed, foes.map((p) => ({ name: NM[p], at: raw[p] }))) : await PLAY[d.game]!(a, ctx); Object.assign(raw, ctx.out); stop(); if (my === gen) await reveal(d.game, d.who, raw);
  } else if (!me().out) await new Promise<void>((ok) => dialog(`${NM[d.who[0]]}和${NM[d.who[1]]}决斗：${M.name}`, `<div class="sub">${stake ? stake + "。" : ""}猜谁赢，猜中拿 ${RULES.betPrize} 点券</div><div class="row">${d.who.map((p) => B([NM[p], () => { bet = p; ok(); }, "alt"])).join("")}</div>`, false));
  if (my !== gen) { miniOn = false; return; } let sc = raw; if (d.game === "tomb") { const f = tombFall(d.seed || 1); sc = {}; for (const p in raw) sc[p] = raw[p] < f ? raw[p] : 0; } else if (["unique", "boxes"].includes(d.game)) sc = mindScores(d.game, raw);
  close(); miniOn = false; brisk(false); const order = waiting(s), last = order.pop()!, give = (p: number): Action => (d.who.includes(p) ? { a: "score", score: sc[p] } : { a: "bet", bet: p === I ? bet : d.who[ri(2)] }); for (const p of order) apply(s, p, give(p)); void act(last, give(last));
}
/** 领奖台：前三名站上去，第一名在中间最高。at 是每个人的名次（一样多就并列），under 写在台子上。 */
const podium = (order: number[], at: (p: number) => number, under: (p: number) => string) => `<div class="podium">${[order[1], order[0], order[2]].map((p) => (p === undefined ? "" : `<div class="n${at(p)}">${pic(`char:${p}:${at(p) === 1 ? "up" : "a"}`, at(p) === 1 ? -0.92 : -0.74)}<span style="--c:${C[p]}"><b>${at(p)}</b>${NM[p]}<small>${under(p)}</small></span></div>`)).join("")}</div>`;
const miniResult = (x: Ev) => new Promise<void>((done) => { const ok = later(done); const r = x.rank as number[]; if (r.includes(I)) snd(r[0] === I ? "win" : r.at(-1) === I ? "lose" : "gain"); const pr = x.prize as Record<number, number>, cash = x.cash as Record<number, number>, sc = x.scores as Record<number, number>, g = MINIS.find((m) => m.id === x.game)!, tie = sc[r[0]] === sc[r[1]]; log.push(`${g.name}：${tie ? "平手" : `${nm(r[0])} 赢了`}`); if (x.note) log.push(fixP(x.note as string)); const bets = Object.entries(x.bets as Record<number, number>); const place = (p: number) => r.filter((q) => sc[q] > sc[p]).length + 1; dialog(`${g.name}结果`, `<div class="res">${podium(r, place, (p) => `${pr[p] < 0 ? pr[p] : `+${pr[p]}`} 点券`)}<div class="list">${r.map((p) => `<div class="it ${p !== I ? "" : "cur"}"><div><b>${place(p)}　${fc(p)}${NM[p]}</b></div><small>${show[g.id](sc[p])}</small><b class="pt">${pr[p] < 0 ? pr[p] : `+${pr[p]}`}${cash[p] ? `<small>+${fm(cash[p])} 元</small>` : ""}</b></div>`).join("")}</div></div>${x.note ? `<p><b>${fixP(x.note as string)}</b></p>` : ""}${bets.length ? `<div class="sub" style="margin-top:8px">${bets.map(([p, b]) => `${NM[+p]}猜${NM[b]}${pr[+p] ? `，猜中 +${RULES.betPrize}` : ""}`).join("；")}</div>` : ""}<div class="row">${B(["继续", ok, "go"])}</div>`, false); });

/* ---------- 联机 ---------- */
/** 外面那层网页给的：交操作、交小游戏成绩、说自己播到第几步了、重新要整局、打开房间菜单。返回的文字是出错原因。 */
export interface Host { report?():void; play(rev: number, a: Action): Promise<string | null>; mini(v: number): Promise<string | null>; ack(rev: number, wake?: boolean): void; resync(): void; menu(): void; again(): void; canAgain(): boolean }
/** 棋盘给外面那层网页的。 */
export interface Board { /** 候场时当背景：慢慢转着看这张地图 */ idle(map: number): void; open(h: Host, r: RichSnapshot, f: RichFull): void; full(f: RichFull): void; step(q: RichStep): void; table(q: RichTable): void; room(r: RichSnapshot): void; /** 所有人物的头像，候场选人用 */ faces(): string[] }
let net: Host | null = null, room: RichSnapshot | null = null, rev = 0, epoch = 0, queue: RichStep[] = [], pumping = false, sending = false, due = 0, miniNo = 0, tb: { t: Table | null; at: number } = { t: null, at: 0 }, tbWake: (() => void)[] = [];
/** 现在是不是在等自己。 */
const mine = () => { const d = s?.pend; return !!d && !s.over && I >= 0 && (d.k === "mini" && tb.t ? (tableWaits(tb.t).includes(I) || (!d.who.includes(I) && waiting(s).includes(I))) : d.p < 0 ? waiting(s).includes(I) : d.p === I); };
function join(h: Host, r: RichSnapshot, f: RichFull) {
  idleMap = -1; rest(false); net = h; room = r; I = r.mySeat ?? -1; self.p = Math.max(0, I); const cut = (t: string) => { const l = [...t.replace(/[<>&"'`]/g, "")]; return l.length > 6 ? l.slice(0, 5).join("") + "…" : l.join("") || "玩家"; };
  r.players.forEach((p, i) => (NM[i] = i === I ? "你" : cut(p.name))); $("app").classList.remove("off"); full(f, true);
}
let idleMap = -1;
function idle(map: number) {
  if (net) { gen++; endMini(); queue = []; pumping = busy = sending = false; net = null; due = 0; epoch = 0; idleMap = -1; clock(); } rest(true); if (map === idleMap) return; idleMap = map; close(); $("app").classList.add("off"); s = undefined as unknown as State; if (st) { st.load(create(4, 5, { map })); st.title(map); }
}
/** 换上服务器给的整局：刚进来、重新连上、漏了几步的时候。 */
function full(f: RichFull, fresh = false) {
  // 手里的已经是最新的（切出去又回来、断一下网）：别重摆，免得打断动画和正在玩的小游戏
  if (!fresh && s && epoch === f.epoch && rev === f.rev && !queue.length) { if (!pumping) { if (f.table) onTable({ code: "", epoch, rev, table: f.table }); net!.ack(rev); } return; }
  gen++; endMini(); queue = queue.filter((q) => q.epoch === f.epoch && q.rev > f.rev); pumping = busy = sending = false; picking = null; bubble = {}; if (epoch !== f.epoch) log = []; epoch = f.epoch; rev = f.rev; s = f.view; s.ev = []; pos = s.players.map((P) => P.pos); if (!log.length) log = [opening()];
  tb = { t: f.table, at: performance.now() }; close(); open(); draw(); if (queue.length) void pump(); else ready();
}
/** 播完了：告诉服务器，开始给自己计时。 */
function ready() { net!.ack(rev); arm(); void loop(); }
function arm() { const d = s.pend, k = d?.k; due = !d ? 0 : Date.now() + (room?.players[I]?.away ? LIMIT.idle : k === "mini" ? (tb.t ? LIMIT.table : LIMIT.mini) : k === "act" || k === "shop" ? LIMIT.act : LIMIT.choose); clock(); }
/** 快到时间了才显示倒计时；被电脑代走过就给一个回来的按钮。 */
function clock() { const n = Math.ceil((due - Date.now()) / 1000), on = !!net && !busy && !sending && due > 0 && n <= 15 && mine(); if (on && !$("due").classList.contains("on")) buzz(160); $("due").classList.toggle("on", on); if (on) $("due").textContent = `还有 ${Math.max(0, n)} 秒，到时间电脑替你选`; $("wake").classList.toggle("on", !!room?.players[I]?.away && !s?.over); }
async function send(a: Action) { if (!net || busy || sending) return; sending = true; const my = gen, e = await net.play(rev, a); if (my !== gen) return; sending = false; if (e) { toast(e); if (!busy) { seen = null; draw(); } } }
/** 一步一步播服务器发来的局面，播完才轮到下一步。 */
async function pump() {
  if (pumping || !net) return; pumping = true; const my = gen; let moved = false, jumped = false;
  while (queue.length) {
    const q = queue.shift()!; if (q.epoch === epoch && q.rev <= rev) continue; if (q.epoch !== epoch || q.base !== rev) { queue = []; pumping = false; net.resync(); return; }
    const asked = mine(), text = (l: Ev[]) => l.forEach((x) => { if (x.p === I && (x.k === "skip" || x.k === "auto")) owed = skipOf(x); if (x.text && x.k !== "say") log.push(`${x.p !== undefined ? nm(x.p) + " " : ""}${fixP(x.text)}`); }); s = patch(s, q.patch); s.ev = q.ev; rev = q.rev;
    if (q.quiet) { text(q.ev); for (const x of q.ev) if (x.k === "say") speak(x.p!, String(x.text), "good"); else if (x.k === "boss") tellBoss(x); if (moved) continue; if (asked !== mine() && !miniOn) draw(); else { drawPlayers(); drawMap(); st?.sync(s); } continue; }
    endMini(); if (asked) close(); picking = null; due = 0; moved = busy = true; st?.unmark(); st?.release(); bare(`${NM[s.cur]}的回合`, []); clock();
    if (document.hidden || queue.length > 8) { text(q.ev); jumped = true; } else { const slow = !fast && queue.length > 2; if (slow) setFast(true); await playEv(s.ev, my); if (slow) setFast(false); if (my !== gen) return; }
    pos = s.players.map((P) => P.pos);
  }
  pumping = false; if (moved) { busy = false; lead = { p: -1, left: 0 }; if (jumped) open(); draw(); ready(); tellOwed(); } else net.ack(rev);
}
function onTable(q: RichTable) { if (q.epoch !== epoch) return; tb = { t: q.table, at: performance.now() }; due = Date.now() + (room?.players[I]?.away ? LIMIT.idle : LIMIT.table); const l = tbWake; tbWake = []; l.forEach((f) => f()); }
function endMini() { miniNo++; tb = { t: null, at: 0 }; dice.f = Math.random; const l = tbWake; tbWake = []; l.forEach((f) => f()); if (miniOn) { miniOn = false; brisk(false); close(); } }
/** 刚比完的成绩。网断了一下、画面重摆时直接补交，不用重比。 */
let scored: { key: string; v: number } | null = null;
/** 交成绩：网不好就一直补交，直到收下或者这场结束。 */
async function hand(v: number, live: () => boolean) {
  for (let k = 0; live(); k++) { const e = await net!.mini(v); if (!e || !live()) return; if (/已经交过|无效|已经结束/.test(e)) { if (!k) toast(e); return; } if (!k) toast("网不太好，正在补交成绩"); await wait(1500); if (s.pend?.k !== "mini" || !waiting(s).includes(I)) return; }
}
/** 联机的小游戏：自己比的几款各玩各的再交成绩，直接交手的看着服务器那张桌子出招；没参加的先猜输赢，再看热闹。 */
async function runNet(d: Mini) {
  if (miniOn) return; miniOn = true; const no = ++miniNo, live = () => no === miniNo, key = `${epoch}:${d.seed}:${d.game}`, M = MINIS.find((m) => m.id === d.game)!, play = d.who.includes(I), versus = isTable(d.game), { stake, intro } = brief(d), left = () => (tb.t?.wait ?? 0) - (performance.now() - tb.at); brisk(true); panel(M.name, M.text);
  const going = versus && tb.t && !tb.t.wait;
  if (play && !versus && scored?.key === key && waiting(s).includes(I)) { dialog(M.name, '<div class="sub">你的成绩已经交了，等其他人比完</div>', false); await hand(scored.v, live); return; }
  if (play && !going && waiting(s).includes(I)) {
    await new Promise<void>((ok) => { const t0 = performance.now(), tick = setInterval(() => { if (!live() || (versus ? tb.t && left() <= 0 : performance.now() - t0 > 9000)) { clearInterval(tick); ok(); } }, 100); dialog(intro[0], `${intro[1]}<div class="row">${versus ? '<span class="sub">大家到齐就开始</span>' : B(["开始", () => { net!.ack(rev, true); clearInterval(tick); ok(); }, "go"])}</div>`, false); });
  } else if (!play && I >= 0 && !me().out && waiting(s).includes(I)) {
    await new Promise<void>((ok) => { const tick = setInterval(() => { if (!live() || !waiting(s).includes(I)) { clearInterval(tick); ok(); } }, 200); dialog(`${NM[d.who[0]]}和${NM[d.who[1]]}决斗：${M.name}`, `<div class="sub">${stake ? stake + "。" : ""}猜谁赢，猜中拿 ${RULES.betPrize} 点券</div><div class="row">${d.who.map((p) => B([NM[p], () => { void net!.play(rev, { a: "bet", bet: p }); clearInterval(tick); ok(); }, "alt"])).join("")}</div>`, false); });
  }
  if (!live()) return; const names = d.who.map((p) => NM[p]).join("、"); if (!play && !versus) { close(); panel(`${names}在比${M.name}`, "他们各玩各的，比完一起看结果"); return; }
  const got = () => (s.pend?.k === "mini" ? s.pend.got : {}); if (!versus && !waiting(s).includes(I)) { dialog(M.name, '<div class="sub">你的成绩已经交了，等其他人比完</div>', false); return; }
  $("box").setAttribute("data-hold", ""); $("box").innerHTML = `<h3>${M.name}</h3><div class="sub live">${M.text}</div><div class="arena"></div>`; $("dlg").classList.add("on"); const a = $("box").querySelector(".arena") as HTMLElement; backdrop(a, d.game);
  /* 被电脑代走过的人，手一碰就算回来了，不然打到一半就被记最低分 */ if (play && room?.players[I]?.away) a.addEventListener("pointerdown", () => net?.ack(rev, true), { once: true, capture: true });
  if (versus) { while (live() && !tb.t) await wait(100); if (live()) await playTable(d.game, a, { me: I, name: (p) => NM[p], get: () => tb.t, age: () => performance.now() - tb.at, send: (x) => net!.mini(x).then((e) => { if (e && live()) { toast(e); const l = tbWake; tbWake = []; l.forEach((f) => f()); } }), next: () => new Promise((ok) => tbWake.push(ok)), live, speed: () => (fast ? 0.5 : 1) }); return; }
  if (!M.mind) { a.innerHTML = shout("预备", "#fff", 56); snd("ready"); await wait(750); if (!live()) return; a.innerHTML = ""; }
  const foes = d.who.filter((p) => p !== I), bar = $("box").querySelector(".live") as HTMLElement, tell = setInterval(() => { if (!live() || !bar.isConnected) { clearInterval(tell); return; } bar.innerHTML = foes.map((p) => `<span style="white-space:nowrap;margin-right:10px">${fc(p)}${p in got() ? "<b>比完了</b>" : M.mind ? "还在选" : "还在比"}</span>`).join(""); }, 300);
  dice.f = seeded(d.seed + 7); const ctx: Ctx = { card: d.prize ? cardFace(d.prize) : "", foes: foes.map((p) => ({ p, name: NM[p] })), pt: me().pt, prize: d.prize ? `${CARD[d.prize].name}，${CARD[d.prize].text}` : "", out: {} }, v = d.game === "tomb" ? await tomb(a, d.seed, []) : await PLAY[d.game]!(a, ctx);
  if (!live()) return; dice.f = Math.random; a.onclick = a.onpointerdown = null; a.innerHTML = `<div>${shout(M.mind ? "选好了" : "比完了", "#fff", 46)}<div style="font-size:19px;margin-top:6px">${M.mind ? "" : `${show[d.game](v)}<br>`}等其他人</div></div>`; scored = { key, v }; await hand(v, live);
}

/* ---------- 查看 ---------- */
function tileInfo(t: TileId) { const T = TILES[t], q = s.props[t], S = STREETS[T.street]; if (!T.price) { const d: Record<string, string> = { bank: "经过就领工资和营业额，可以存钱、借钱", all: "所有人一起比一场小游戏", duel: "挑一个人单挑，其他人猜输赢", fate: "抽一件随机小事", news: "影响全场的新闻", chance: "两个选项里挑一个", shop: "经过就能用点券买道具", magic: "三种魔法选一种，用在任何人身上", lotto: "买一个号码，每个月开奖一次", casino: "用点券玩一把二十一点，或者开一场大家都能押的赛马", hosp: "停下来能治坏神仙；受伤的人在这里住院。路过时可以花点券放人，也能保出流氓和间谍", jail: `停下来领 10 点券；被陷害的人在这里关 ${RULES.days.frame} 回合。路过时可以花点券放人，也能保出小偷和强盗`, metro: `花 ${RULES.metro} 元坐到另外两站`, task: "经过就能接一个小任务，做完拿奖", pool: `抽走奖金池的两成，最多 ${RULES.poolTake.max} 元。现在池里有 ${fm(s.pool)} 元`, black: "半价道具，但可能是假货", ...Object.fromEntries(FIRMS.slice(1).map((f) => [f.kind, f.text])) }; const fc = FIRMS.findIndex((f) => f.kind === T.kind); if (fc >= 0) { const b = chairman(s, fc); d[T.kind] += `。${b < 0 ? "现在没有老板，不收钱" : `老板是${NM[b]}`}`; } const on = [...s.crooks.filter((c) => c.pos === t).map((c) => `${CROOK[c.id].name}，${NM[c.by]}保出来的：${CROOK[c.id].text}`), s.chests.includes(t) && `宝箱：${s.mode.exact ? "先停在这格" : "先走到"}的人拿 ${RULES.chest} 点券`, s.gifts.includes(t) && `礼物箱：${s.mode.exact ? "停在这格" : "走到"}就拿一件道具，车只能从这里捡`, s.npcs[t] && `${NPC[s.npcs[t]].name}：${NPC[s.npcs[t]].text}`, s.pets[t] && `${PET[s.pets[t]].name}：${PET[s.pets[t]].text}`, s.gods[t] && `${GOD[s.gods[t]].name}：${GOD[s.gods[t]].text}`].filter(Boolean); if (s.mode.exact && (s.gods[t] || s.pets[t] || s.npcs[t] || s.chests.includes(t) || s.gifts.includes(t))) on.push("这一局要正好停在这格才算，路过不算"); dialog(T.name, `<p>${d[T.kind]}</p>${on.map((x) => `<p>${x}</p>`).join("")}`); return; }
  dialog(T.name, `<div class="sub">${S ? `${S.name}` : "大地块"}。${q ? `${NM[q.owner]}的，${q.type === "chain" ? "连锁店 " : q.type ? BIG[q.type].name + " " : ""}${q.lv} 层，现值 ${fm(lotValue(s, t))}。${rentLine(t)}${q.mort ? `。抵押中，还有 ${q.mort.left} 轮，赎回要 ${fm(q.mort.due)}` : ""}${q.guest ? `。租金暂时归${NM[q.guest.p]}` : ""}` : `没人买，${fm(T.price)} 元`}</div>${T.kind === "big" ? `<div class="list">${BIGS.map((b) => item(b.name, b.text, [], q?.type === b.id)).join("")}</div>` : `<table><tr><th>楼层</th>${[0, 1, 2, 3, 4, 5].map((l) => `<th>${l}</th>`).join("")}</tr><tr><td>单块租金</td>${RULES.curve.map((c) => `<td>${fm(T.price * c)}</td>`).join("")}</tr></table><p class="sub">每加一层 ${fm(T.price * RULES.upCost)} 元，${COMPANIES[S.co]}的股价跟着涨。这条街：${S.tiles.map((x) => TILES[x].name + (s.props[x] ? `（${NM[s.props[x].owner]}）` : "")).join("、")}</p>`}${q?.owner === I && !busy ? `<div class="row">${q.mort ? B([`赎回，${fm(q.mort.due)}`, () => quiet({ a: "redeem", tile: t }, () => tileInfo(t)), "go", me().cash < q.mort.due]) : B([`抵押，先拿 ${fm(lotValue(s, t) * RULES.mortgage)}`, () => quiet({ a: "mort", tile: t }, () => tileInfo(t)), "alt"])}${B([`卖给银行，拿 ${fm(sellPrice(t))}`, () => askSell(t)])}</div>` : ""}`); calm(); }
const sellPrice = (t: TileId) => Math.max(0, lotValue(s, t) * RULES.sellBack - (s.props[t].mort?.due ?? 0));
/** 卖地不能反悔，先问一句。问的时候别人可能还在走，按下去时价钱变了就按新价钱再问一次。 */
function askSell(t: TileId) {
  const q = s.props[t]; if (q?.owner !== I) { close(); toast("这块地已经不是你的了"); return; }
  const n = sellPrice(t), up = q.type && q.type !== "chain" ? `和上面的${BIG[q.type].name}` : q.lv ? `和上面的 ${q.lv} 层楼` : "";
  dialog(`要卖掉${TILES[t].name}吗？`, `<p>卖给银行，拿 ${fm(n)} 元。这块地${up}就不是你的了，以后别人走到也能买。</p><div class="row">${B([`卖掉，拿 ${fm(n)}`, () => { if (s.props[t]?.owner === I && sellPrice(t) !== n) { askSell(t); toast("价钱变了，再看一眼"); return; } quiet({ a: "sell", tile: t }, close); }])}${B(["先不卖", () => tileInfo(t), "go"])}</div>`); calm();
}
function playerInfo(p: number) {
  const P = s.players[p], l = owned(s, p).sort((a, b) => TILES[a].street - TILES[b].street), T = TASKS.find((t) => t.id === P.task?.id), ds = s.debts.filter((d) => d.from === p || d.to === p);
  const notes = [P.role && ROLE[P.role] && `${ROLE[P.role].name}：${ROLE[P.role].text}`, P.god && `${GOD[P.god.id].name}：${GOD[P.god.id].text}，还有 ${P.god.left} 回合`, P.pet && `${PET[P.pet.id].name}：${PET[P.pet.id].text}`, T && `任务：${T.text}，已完成 ${(P.stat[T.key] ?? 0) - P.task!.base} / ${T.n}，还有 ${P.task!.left} 回合`, p === I && `秘密任务：${goalText(s, p)}（结束时完成奖 ${fm(RULES.goal)} 元，别人看不到）`, P.trap && p === I && "过路费陷阱：下次收租多五成", P.coupon && "折扣：下次买地或加盖打七折", ...ds.map((d) => (d.from === p ? `欠${NM[d.to]} ${fm(d.due)} 元，${d.left} 轮后还` : `${NM[d.from]}欠他 ${fm(d.due)} 元`)), ...s.bounty.filter((b) => b.on === p).map((b) => `身上有 ${b.n} 元悬赏`)].filter(Boolean);
  dialog(NM[p], `<table>${[["现金", P.cash], ["存款", P.dep], ["银行欠款", -P.loan], ["地产（扣掉抵押）", l.reduce((a, t) => a + netValue(s, t), 0)], ["股票", P.stocks.reduce((a, n, i) => a + n * s.price[i], 0)], ["总资产", worth(s, p)]].map(([a, b]) => `<tr><td>${a}</td><td>${fm(b as number)}</td></tr>`).join("")}<tr><td>点券</td><td>${P.pt}</td></tr><tr><td>道具</td><td>${p !== I ? P.cards.length + " 张" : P.cards.map((c) => CARD[c].name).join("、") || "没有"}</td></tr><tr><td>下次到银行营业额</td><td>${fm(income(s, p))}</td></tr></table>${notes.map((n) => `<p style="margin:8px 0 0">${n}</p>`).join("")}<div class="row">${l.map((t) => { const q = s.props[t]; return B([`${q.type && q.type !== "chain" ? BIG[q.type].name : TILES[t].name} ${q.mort ? "抵押" : q.type === "chain" ? "连锁" : `${q.lv} 层`}`, () => tileInfo(t)]); }).join("") || '<span class="sub">还没有地</span>'}</div>`);
}
function help() {
  const M = mapOf(s), D = destPrize(s), list = (t: string, l: string[]) => `<details><summary>${t}</summary><div class="sub">${l.map((x) => `<p style="margin:4px 0">${x}</p>`).join("")}</div></details>`;
  dialog("怎么玩", `<p><b>目标</b>　${s.mode.knock ? `别人都破产，剩下你就赢；打满 ${s.rounds} 轮还没分出来，就比总资产` : s.mode.goal ? `先让${s.mode.team ? "两人合计" : ""}总资产到 ${fm(targetOf(s.mode))} 就赢` : `${s.rounds} 轮后${s.mode.team ? "全队" : ""}总资产最多就赢`}。总资产是现金、存款、地产、股票加起来，减去欠款。</p>
  <p><b>你的回合</b>　先用道具、谈生意，再掷骰子。走路只掷 1 颗，机车最多 2 颗，汽车最多 3 颗；车进了医院就报废。股票和抵押什么时候都能做。</p><p><b>租金</b>　同一条街上房主的地加在一起收，一次最多 ${fm(RULES.rentCap)} 元${s.mode.knock ? "，越到后面越贵" : `；最后 ${RULES.endRounds} 轮加两成`}。</p><p><b>盖楼</b>　必须走到自己的地上才能盖，一次盖一层。第一次到只能买地，下次再走到才能盖。</p><p><b>连锁店</b>　站在自己有楼的地上用改建卡就能改成连锁店，开 1 到 6 间时每间收 ${RULES.chain.slice(1).join("、")} 元。</p><p><b>公司</b>　${COMPANIES.join("、")}都在地图上，股份最多的人当老板。别人停在有老板的公司要付钱，公司赚的钱每月按股份分，亏了股东按股份赔。</p><p><b>股市</b>　赚钱的公司涨，亏钱的公司跌，每轮报一次行情。一轮最多涨跌 ${RULES.stock.limit * 100}%，到了就是涨停或跌停：涨停买不进，跌停卖不掉。电脑公司波动最大，百货公司最稳。大家买得多股价会涨，卖得多会跌，20 股大约 ${20 * RULES.stock.flow * 100}%。公司老板，还有停在公司格的人，能提前知道这家公司这一轮是赚是亏，轮末股价多半跟着走。红卡、黑卡能让一家公司连着三轮涨停或跌停。从别人手里抢下老板，股价也会涨。每条街归一家公司管：街上盖一层楼，那家股价大约涨 ${RULES.stock.work * 100}%，拆一层就跌这么多。点地块能看归谁管。</p><p><b>公共事件</b>　每 ${RULES.show.every} 轮来一次影响全场的事，提前一轮预告，点右上角的“预告”看是什么。</p><p><b>一个月</b>　${RULES.month} 轮算一个月。月中开乐透和分红，月底发存款利息，有贷款的人没有。</p><p><b>坐牢和住院</b>　踩到地雷停 ${RULES.days.hosp} 回合，炸弹、飞弹和陷害卡停 ${RULES.days.blast} 回合。这段时间收不了租，也不能用道具和做买卖。</p><p><b>酒店</b>　停在别人的酒店要住 1 到 ${RULES.hotel.nights} 晚，按晚付钱，住完才能走。住店时你的地照样收租。</p><p><b>四大恶人</b>　路过监狱或医院，花 ${RULES.crook.cost} 点券能保一个出来，替你走一圈。踩到地雷就没了，小偷不怕地雷。</p><p><b>路上的东西</b>　神仙、随从、怪人、宝箱、礼物箱，${s.mode.exact ? "要正好停在那一格才算，路过不算" : "走过那一格就算"}。点券和目的地路过就算。</p><p><b>宝箱和礼物箱</b>　每月来一个宝箱，先${s.mode.exact ? "停在那格" : "到"}的人拿 ${RULES.chest} 点券。礼物箱里是一件道具，运气好能开出汽车；当百货老板也能白拿。</p><p><b>路口</b>　近路回银行快，但工资和营业额打折。</p><p><b>点券</b>　小游戏、路上的金点、目的地都给，只能买道具。</p><p><b>目的地</b>　先到的人拿 ${D.cash} 元和 ${D.pt} 点券。</p><p><b>没钱了</b>　先卖股票，再抵押，再卖地，${s.mode.knock ? "还不够就出局" : `还不够就领 ${fm(RULES.relief)} 元接着玩，不会出局`}。</p><p class="sub">这张地图是${M.name}：${M.text}</p>
  ${list(`${GODS.length} 位神仙`, GODS.map((g) => `${g.name}：${g.text}`))}${list(`${PETS.length} 种随从`, PETS.map((g) => `${g.name}：${g.text}`))}${list("四大恶人", CROOKS.map((g) => `${g.name}（${g.home === "jail" ? "监狱" : "医院"}）：${g.text}`))}${list(`${NPCS.length} 种怪人`, NPCS.map((g) => `${g.name}：${g.text}`))}${list(`${CARDS.length} 种道具`, CARDS.map((c) => `${c.name}（${c.lab ? "不卖，研究所造，黑市偶尔有" : c.cost}）：${c.text}`))}${list(`${NEWS.length} 种新闻`, NEWS.map((c) => `${c.title}：${c.text}`))}${list(`${MINIS.length} 款小游戏`, MINIS.map((c) => `${c.name}：${c.text}`))}${s.mode.roles ? list("角色技能", ROLES.map((c) => `${c.name}：${c.text}`)) : ""}`);
}
function over() { const r = leader(s), win = teamOf(s, r[0]) === teamOf(s, I); panel(I < 0 ? `${NM[r[0]]}赢了` : win ? "你赢了" : `${NM[r[0]]}赢了`, I < 0 ? "这一局结束了" : `你是第 ${r.indexOf(I) + 1} 名`, [...again(), ["看结算", () => final()]]); final(); }
const again = (): Btn[] => (!net ? [["再来一局", start, "go"]] : [...(net.canAgain() ? [["再来一局", () => net!.again(), "go"] as Btn] : []), ["房间", () => net!.menu()]]);
/** 每人一条总资产走势，按住或指着看每一轮；点名字只突出那个人。 */
function trend() {
  const h = s.wealth ?? []; if (h.length < 3) return ""; const W = 520, H = 210, l = 46, r = 12, t = 12, b = 26, hi = Math.max(1000, ...h.flat()), lo = Math.min(0, ...h.flat()), raw = (hi - lo) / 4, p10 = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * p10).find((k) => k >= raw)!, a = Math.floor(lo / step) * step, z = Math.ceil(hi / step) * step;
  const X = (i: number) => l + (i * (W - l - r)) / (h.length - 1), Y = (v: number) => t + ((z - v) * (H - t - b)) / (z - a), grid = Array.from({ length: Math.round((z - a) / step) + 1 }, (_, i) => a + i * step), every = Math.max(1, Math.ceil((h.length - 1) / 8)), T = s.topRent, end = h.length - 1;
  const order = s.players.map((_, i) => i).sort((x, y) => +(x === I) - +(y === I));
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="每轮总资产走势">${grid.map((v) => `<path d="M${l} ${Y(v)}H${W - r}" stroke="#26222c26"/><text x="${l - 6}" y="${Y(v) + 4}" text-anchor="end">${fm(v)}</text>`).join("")}${h.map((_, i) => (i % every || (end - i < every && i !== end && i) ? "" : `<text x="${X(i)}" y="${H - 8}" text-anchor="middle">${i || "开局"}</text>`)).join("")}<path class="cross" d="" stroke="#26222c88"/>${order.map((p) => `<g data-l="${p}"><polyline points="${h.map((v, i) => `${X(i).toFixed(1)},${Y(v[p]).toFixed(1)}`).join(" ")}" fill="none" stroke="${C[p]}" stroke-width="${p === I ? 4 : 2.4}" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(end)}" cy="${Y(h[end][p])}" r="4.5" fill="${C[p]}" stroke="#fffdf6" stroke-width="2"/></g>`).join("")}</svg>`;
  setTimeout(() => {
    const el = $("box").querySelector<HTMLElement>(".trend"); if (!el) return; const g = el.querySelector("svg")!, tip = el.querySelector<HTMLElement>(".read")!, cross = el.querySelector(".cross")!, base = tip.innerHTML; let only = -1;
    const show = (e: PointerEvent) => { /* 手机上整个画面可能转了 90 度，用图自己的坐标换算 */ const m = g.getScreenCTM(); if (!m) return; const x = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()).x, i = Math.max(0, Math.min(end, Math.round(((x - l) / (W - l - r)) * end))); cross.setAttribute("d", `M${X(i)} ${t}V${H - b}`); tip.innerHTML = `<b>${i === 0 ? "开局" : i === end ? "结束时" : `第 ${i} 轮后`}</b>${s.players.map((_, p) => p).sort((x, y) => h[i][y] - h[i][x]).map((p) => `<span><i style="background:${C[p]}"></i>${NM[p]} ${fm(h[i][p])}</span>`).join("")}`; };
    g.onpointermove = show; g.onpointerdown = show; g.onpointerleave = (e) => { if (e.pointerType === "mouse") { cross.setAttribute("d", ""); tip.innerHTML = base; } };
    el.querySelector<HTMLElement>(".who")!.onclick = (e) => { const b = (e.target as Element).closest<HTMLElement>("[data-w]"); if (!b) return; only = only === +b.dataset.w! ? -1 : +b.dataset.w!; el.querySelectorAll<HTMLElement>("[data-w]").forEach((q) => q.setAttribute("aria-pressed", String(+q.dataset.w! === only))); el.querySelectorAll<SVGGElement>("[data-l]").forEach((q) => { q.style.opacity = only < 0 || +q.dataset.l! === only ? "1" : ".14"; }); };
  });
  return `<h3 style="margin-top:14px">总资产走势</h3><div class="trend"><div class="who">${s.players.map((_, p) => `<button data-w="${p}" aria-pressed="false"><i style="background:${C[p]}"></i>${NM[p]}</button>`).join("")}</div>${svg}<div class="read">点图上看每一轮，点名字只看一个人</div></div>${T ? `<p class="sub">全场最大一笔租金：第 ${T.r + 1} 轮，${nm(T.p)}在${TILES[T.tile].name}付给${nm(T.to)} ${fm(T.n)} 元</p>` : ""}`;
}
function final() {
  const r = leader(s); dialog("结算", `${podium(r, (p) => r.indexOf(p) + 1, (p) => (s.players[p].out ? "出局" : `${fm(worth(s, p))} 元`))}<table><tr><th>玩家</th><th>总资产</th><th>收租</th><th>营业额</th><th>小游戏胜</th><th>最大付租</th></tr>${r.map((p, i) => `<tr><td>${i + 1} ${nm(p)}</td><td>${s.players[p].out ? "出局" : fm(worth(s, p))}</td><td>${fm(s.players[p].stat.rent ?? 0)}</td><td>${fm(s.players[p].stat.biz ?? 0)}</td><td>${s.players[p].stat.miniWin ?? 0}</td><td>${fm(s.players[p].stat.maxRent ?? 0)}</td></tr>`).join("")}</table>${trend()}
  <h3 style="margin-top:14px">颁奖，每个称号 ${RULES.award} 元</h3><div class="list">${s.awards.map((a) => item(`${a.name}：${NM[a.p]}`, a.text, [], a.p === I)).join("")}</div><h3 style="margin-top:14px">秘密任务，完成奖 ${fm(RULES.goal)} 元</h3><div class="list">${s.players.map((P, i) => item(`${NM[i]}：${s.goals.includes(i) ? "完成" : "没完成"}`, goalText(s, i), [], i === I)).join("")}</div><div class="row">${[...(net?.report ? [["保存结算战报", () => net?.report?.(), "alt"] as Btn] : []), ...again(), ...(net ? [["看棋盘", close] as Btn] : [])].map(B).join("")}</div>`);
}
const opening = () => `<b>开局</b>，每人 ${fm(s.mode.cash ?? RULES.cash)} 元和 ${RULES.pt} 点券，外加 ${RULES.start.length} 件小道具，地要自己去买。${NM[seatAt(s, s.first)]}先走，每轮都按这个顺序${s.mode.exact ? "。神仙、宝箱这些要停在那格才拿到" : ""}`;
const set: { n: number; map: number; end: "round" | "goal" | "knock"; len: "short" | "normal" | "long"; team: boolean; roles: boolean; exact: boolean } = { n: 4, map: 0, end: "round", len: "normal", team: false, roles: false, exact: false };
function begin(n = set.n, rounds?: number, map = set.map, mode: Mode = { len: set.len, goal: set.end === "goal", knock: set.end === "knock", team: set.team, roles: set.roles, exact: set.exact }) {
  gen++; $("app").classList.remove("off"); busy = miniOn = false; picking = null; bubble = {}; s = create(n, Math.floor(Math.random() * 1e9), { rounds, map, mode }); pos = s.players.map((P) => P.pos); log = [opening()]; close(); save(); open(); draw(); void loop();
}
function open() { wear(s.looks); if (!net) s.looks?.forEach((l, i) => (NM[i] = i === I ? "你" : LOOKS[l].name)); face = portraits(8); seen = null; lead = { p: -1, left: 0 }; st?.load(s); }
function start() {
  let old: { s: State; log: string[] } | null = null; try { old = JSON.parse(localStorage.getItem("rich-town-trial-8") ?? "null"); } catch { /* 忽略 */ } const team = set.n >= 4 && set.n % 2 === 0; if (!team) set.team = false;
  const seg = (t: string, l: [string, () => void, boolean][]) => `<h3 style="margin-top:12px;font-size:16px">${t}</h3><div class="row seg">${l.map(([x, f, on]) => B([x, () => { f(); start(); }, on ? "alt" : ""])).join("")}</div>`;
  if (st && !s) { const demo = create(4, 5, { map: set.map }); st.load(demo); } if (st) { st.title(set.map); $("app").classList.add("off"); }
  dialog("大富翁试玩", `<p style="margin:4px 0">你和电脑对手玩一局。点头像能看别人在哪儿，拖动画面能四处看，两根手指能放大。</p>${old && !old.s.over ? `<div class="row">${B(["接着上一局", () => { gen++; $("app").classList.remove("off"); busy = miniOn = false; bubble = {}; picking = null; s = old!.s; log = old!.log; pos = s.players.map((P) => P.pos); close(); open(); draw(); void loop(); }, "alt"])}</div>` : ""}
  ${seg("几个人", [2, 3, 4, 5, 6, 7, 8].map((n) => [`${n}`, () => (set.n = n), set.n === n]))}${seg("地图", MAPS.map((M) => [M.name, () => (set.map = M.id), set.map === M.id]))}<div class="sub">${MAPS[set.map].text}</div>
  ${seg("怎么算赢", [["比总资产", () => (set.end = "round"), set.end === "round"], ["抢先达标", () => (set.end = "goal"), set.end === "goal"], ["破产出局", () => (set.end = "knock"), set.end === "knock"]])}
  ${set.end === "round" ? seg("多长", [[`短局，${SHORT} 轮`, () => (set.len = "short"), set.len === "short"], [`标准，${ROUNDS[set.n]} 轮`, () => (set.len = "normal"), set.len === "normal"], [`长局，${Math.round(ROUNDS[set.n] * 1.5)} 轮`, () => (set.len = "long"), set.len === "long"]]) : ""}
  ${seg("其他", [...(team ? [[set.team ? "两人一队：开" : "两人一队：关", () => (set.team = !set.team), set.team] as [string, () => void, boolean]] : []), [set.roles ? "角色技能：开" : "角色技能：关", () => (set.roles = !set.roles), set.roles]])}${seg("神仙和宝箱", [["路过就拿到", () => (set.exact = false), !set.exact], ["停下才拿到", () => (set.exact = true), set.exact]])}<h3 style="margin-top:12px;font-size:16px">声音</h3><div class="row seg">${sounds(start).map(B).join("")}</div><div class="row stick">${B(["开始", () => begin(), "go"])}</div>`, false);
}
layout();
addEventListener("resize", () => { layout(); st?.resize(); if (s) { drawMap(); fit(); } });
(window as any).T = { get I() { return I; }, get rev() { return rev; }, get table() { return tb.t; }, result: miniResult, final, sample, sound, cardFace, kindOf, horse: horseResult, get s() { return s; }, get busy() { return busy; }, act, apply, say: (text: string) => net?.play(rev, { a: "say", text }), botAct, waiting, diceEV, begin, crowd, draw, decide, loop, mini: async (id: MiniId) => { dialog(id, '<div class="arena"></div>'); const a = $("box").querySelector(".arena") as HTMLElement; backdrop(a, id); const c: Ctx = { card: cardFace("car"), foes: [{ p: 1, name: "紫薯" }, { p: 2, name: "阿柴" }], pt: 80, prize: "汽车", out: {} }; const v = id === "tomb" ? await tomb(a, 12345, [{ name: "阿柴", at: 2 }]) : await PLAY[id]!(a, c); const cv = (x: number) => (["unique", "boxes"].includes(id) ? "选择" + x : show[id](x)); await reveal(id, [0, 1, 2], { 0: v, 1: 2, 2: botMini[id]() }); return [cv(v), Array.from({ length: 4 }, () => cv(botMini[id]())), c.out]; }, setFast: () => setFast(true), get st() { return st; } };
/** 先把招牌字体读进来，再搭舞台；搭不起来就用平面地图。 */
async function boot() {
  face = portraits(8);
  if (SUPPORT && location.hash !== "#flat") try {
    await document.fonts.load("40px Stage", "银行").catch(() => {}); document.body.classList.add("d3"); st = new Stage($("map"), $("tags"), NM); st.level = seeAs; st.onView = () => { if (!s) return; drawPlayers(); fit(); };
    st.info = (p) => { const P = s?.players[p]; return { sub: lead.p === p && lead.left ? `还剩 ${lead.left} 步` : P?.bomb ? `炸弹 ${P.bomb}` : P?.stuck ? `停 ${P.stuck} 回合` : "", on: !!s && s.cur === p && !s.over }; };
    st.onTap = (t, p) => { if (!s) return; if (picking) { if (t && picking.ok.has(t)) { const f = picking.f; picking = null; seen = null; st!.unmark(); st!.release(); f(t); } return; } const d = s.pend; if (!busy && t && d?.k === "fork" && d.p === I) { void act(I, { a: "go", to: t }); return; } if (p >= 0) { st!.watch(p); drawPlayers(); } else if (t) tileInfo(t); };
  } catch (e) { console.warn(e); st = null; $("map").innerHTML = $("tags").innerHTML = ""; document.body.classList.remove("d3"); }
  if (document.body.dataset.online === undefined) start(); else { setInterval(clock, 250); $("wake").onclick = () => net?.ack(rev, true); /* 被电脑代走过的人，碰一下哪里都算回来了 */ document.addEventListener("pointerdown", () => { if (room?.players[I]?.away) net?.ack(rev, true); }, true); (window as unknown as { RT: Board }).RT = { idle, open: join, full, faces: () => { wear(); const l = portraits(LOOKS.length); wear(s?.looks); return l; }, step: (q) => { queue.push(q); void pump(); }, table: onTable, room: (r) => { const was = room?.players[I]; room = r; const now = r.players[I]; if (was?.away && !now?.away && !busy && s) arm(); if (now?.missed && now.missed !== was?.missed) { tellSkip(`电脑替你走了 ${now.missed} 回合`, "你刚才掉线了，等了一会儿没连上。现在接着自己走", 5000); net?.ack(rev, true); } clock(); if (s) drawPlayers(); } }; parent.postMessage("rt-ready", location.origin); }
}
frames(); void boot();
