// 玩法试玩版：一个人对电脑，规则全部走正式引擎。画面从简，只用来判断好不好玩。
import { ALL_IDS, BIG, BIGS, CARD, CHANCES, COMPANIES, GOD, GODS, CARDS, MAGICS, MINIS, NEWS, RULES, STREETS, TILES, ahead, apply, bjTotal, botAct, canBuild, cardPlayable, chairman, create, diceEV, freeShares, income, leader, lotValue, maxDice, mindScores, owned, rentOf, upCost, worth, type Action, type CardId, type Ev, type State, type TileId } from "../src/index.ts";
import { PLAY, botMini, show, tomb, tombFall } from "./minis.ts";
const $ = (i: string) => document.getElementById(i)!; const C = ["#d6452f", "#2b6fd1", "#d99a12", "#2f9a5a", "#8a4fc4", "#d8609a", "#3aa3a8", "#7a5a3a"], NM = ["你", "紫薯", "阿柴", "闪电", "圆子", "豆包", "海带", "年糕"];
let s: State, pos: TileId[] = [], busy = false, fast = false, log: string[] = [], picking: { ok: Set<TileId>; f: (t: TileId) => void; msg: string } | null = null, gen = 0;
const wide = () => innerWidth >= 900 && innerWidth >= innerHeight; const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, fast ? ms * 0.35 : ms)); const nm = (p: number) => `<b style="color:${C[p]}">${NM[p]}</b>`; const fm = (n: number) => Math.round(n).toLocaleString("en-US");
const fixP = (t: string) => t.replace(/P(\d)/g, (_, i) => NM[+i]);
const save = () => { try { localStorage.setItem("rich-town-trial", JSON.stringify({ s, log })); } catch { /* 存不了就算了 */ } };

/* ---------- 地图 ---------- */
const K: Record<string, [string, string]> = { bank: ["#e2b23c", "银行"], all: ["#e0523a", "全员赛"], duel: ["#7b4cc2", "决斗"], fate: ["#3c86c8", "命运"], news: ["#2f8f86", "新闻"], chance: ["#4a9d57", "机遇"], shop: ["#d65a8b", "百货"], magic: ["#4d3a8c", "魔法屋"], lotto: ["#cf7a2a", "乐透"], casino: ["#1f6b4a", "21 点"] };
/** 长边一共 17 格，按格数排匀，不会叠在一起。 */
const along = (y: number) => (y >= 96 ? ((144 - y) / 48) * 5 : y >= 50 ? 5 + ((96 - y) / 46) * 6 : 11 + ((50 - y) / 44) * 5);
function xy(t: TileId): [number, number] { const T = TILES[t], i = along(T.y); return wide() ? [6 + i * 9.85, 8 + ((T.x - 6) / 8.8) * 8.6] : [6 + (T.x - 6), 128 - i * 7.55]; }
const HUE = [8, 28, 200, 220, 320, 285, 140, 40, 175, 340, 15, 190, 240, 260];
function drawMap() {
  const w = wide(), W = w ? 170 : 100, H = w ? 99 : 133, tw = w ? 9.3 : 8.5, th = w ? 7.8 : 6.7; const o: string[] = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="地图">`];
  for (const t of ALL_IDS) for (const n of TILES[t].next) { const [a, b] = xy(t), [c, d] = xy(n); o.push(`<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="#aebcae" stroke-width="2.6"/>`); }
  for (const t of ALL_IDS) {
    const T = TILES[t], [x, y] = xy(t), q = s.props[t], hot = picking?.ok.has(t), dim = picking && !hot; const col = T.price ? (q ? C[q.owner] : "#fff") : "#d5ded2"; const nmz = T.price ? (q?.type ? BIG[q.type].name : T.kind === "big" ? "大地块" : T.name) : K[T.kind][1]; const f = w ? 2.45 : 2.2; const ink = q ? "#fff" : T.price ? "#26312b" : K[T.kind][0]; const sealed = T.street >= 0 && s.seal[T.street], up = T.street >= 0 && s.raise[T.street];
    o.push(`<g data-t="${t}" style="cursor:pointer" opacity="${dim ? 0.35 : 1}"><rect x="${x - tw / 2}" y="${y - th / 2}" width="${tw}" height="${th}" rx="1.2" fill="${col}" stroke="${hot ? "#f0b429" : s.dest === t ? "#f0b429" : q || !T.price ? "#ffffff" : "#b9c6b9"}" stroke-width="${hot || s.dest === t ? 1 : 0.35}"/><text x="${x}" y="${y + (T.price ? (w ? 0.2 : 0.45) : 0.8)}" text-anchor="middle" font-size="${f}" font-weight="600" fill="${ink}">${nmz}</text>`);
    if (T.street >= 0) o.push(`<rect x="${x - tw / 2 + 0.5}" y="${y - th / 2 + 0.5}" width="${tw - 1}" height=".9" rx=".45" fill="hsl(${HUE[T.street]} 62% ${q ? 82 : 58}%)"/>`);
    if (T.price) o.push(`<text x="${x}" y="${y + (w ? 2.9 : 2.65)}" text-anchor="middle" font-size="${f * 0.86}" fill="${q ? "#fff" : "#66736b"}">${q ? (q.lv ? "▮".repeat(q.lv) : "空地") : T.price}</text>`);
    const mk = s.blocks[t] ? (s.blocks[t] === "mine" ? ["雷", "#26312b"] : ["障", "#b5562a"]) : s.gods[t] ? [GOD[s.gods[t]].name[0], GOD[s.gods[t]].good ? "#e2a21c" : "#40364e"] : s.chests.includes(t) ? ["箱", "#8a5a2a"] : s.dest === t ? ["终", "#f0b429"] : s.coins[t] ? ["", "#f0b429"] : sealed ? ["封", "#5a675f"] : up ? ["涨", "#c8452f"] : null;
    if (mk) o.push(`<circle cx="${x + tw / 2 - 0.6}" cy="${y - th / 2 + 0.4}" r="${mk[0] ? 1.75 : 0.9}" fill="${mk[1]}" stroke="#fff" stroke-width=".35"/><text x="${x + tw / 2 - 0.6}" y="${y - th / 2 + 1.15}" text-anchor="middle" font-size="2.1" fill="#fff">${mk[0]}</text>`);
    o.push("</g>");
  }
  // 中间空地：回合、奖金池、最近发生的事
  const cx = W / 2, cy = H / 2; const a = w ? [[30.6, 50]] : [[cx, 27]]; void cy;
  o.push(`<text x="${a[0][0]}" y="${a[0][1] - 5}" text-anchor="middle" font-size="4.4" font-weight="700" fill="#26312b">第 ${Math.min(s.round + 1, s.rounds)} / ${s.rounds} 轮</text><text x="${a[0][0]}" y="${a[0][1]}" text-anchor="middle" font-size="2.9" fill="#4d5a52">奖金池 ${fm(s.pool)} 元</text><text x="${a[0][0]}" y="${a[0][1] + 4.4}" text-anchor="middle" font-size="2.9" fill="#4d5a52">目的地：${TILES[s.dest].name}</text>`);
  if (s.lastDice.length) { const [dx, dy] = w ? [139, 50] : [cx, 109]; s.lastDice.forEach((d, i) => { const x = dx + (i - (s.lastDice.length - 1) / 2) * 9; o.push(`<rect x="${x - 3.6}" y="${dy - 3.6}" width="7.2" height="7.2" rx="1.4" fill="#fff" stroke="#c9d3c6" stroke-width=".4"/><text x="${x}" y="${dy + 1.8}" text-anchor="middle" font-size="5.2" font-weight="700" fill="#c8452f">${d}</text>`); }); }
  if (!w) log.slice(-4).forEach((l, i, z) => o.push(`<text x="50" y="${60 + i * 4.4}" text-anchor="middle" font-size="2.75" fill="#26312b" opacity="${0.45 + 0.55 * (i + 1) / z.length}">${l.replace(/<[^>]+>/g, "").slice(0, 30)}</text>`));
  s.players.map((P, i) => [P, i] as const).reverse().forEach(([P, i]) => { const same = pos.map((t, k) => (t === pos[i] ? k : -1)).filter((k) => k >= 0), [x, y] = xy(pos[i]), k = same.indexOf(i), px = Math.max(3.6, Math.min(W - 3.6, x + (k - (same.length - 1) / 2) * 3.4)), py = y - th / 2 - 0.2; o.push(`<circle cx="${px}" cy="${py}" r="2.35" fill="${C[i]}" stroke="#fff" stroke-width=".7"/><text x="${px}" y="${py + 0.85}" text-anchor="middle" font-size="2.4" font-weight="700" fill="#fff">${NM[i][0]}</text>`); if (i === s.cur && !s.over) o.push(`<circle cx="${px}" cy="${py}" r="3.3" fill="none" stroke="#f0b429" stroke-width=".8"/>`); void P; });
  o.push("</svg>"); $("map").innerHTML = o.join("");
}
$("map").onclick = (e) => { const t = (e.target as Element).closest("[data-t]")?.getAttribute("data-t"); if (!t) return; if (picking) { if (picking.ok.has(t)) { const f = picking.f; picking = null; f(t); } return; } tileInfo(t); };
function pickTile(msg: string, l: TileId[], f: (t: TileId) => void) { close(); if (!l.length) { toast("现在没有合适的格子"); return; } picking = { ok: new Set(l), f, msg }; draw(); }

/* ---------- 面板 ---------- */
function drawPlayers() { const r = leader(s); $("ps").innerHTML = s.players.map((P, i) => `<button class="pl ${i === s.cur ? "on" : ""}" style="--c:${C[i]}" data-p="${i}"><b><span>${NM[i]}</span><span class="sub" style="font-size:12px">第 ${r.indexOf(i) + 1}</span></b><div class="m">${fm(P.cash)}</div>${s.n <= 4 || wide() ? `<div class="s">点券 ${P.pt}</div>` : ""}<div class="s">${P.god ? `<span class="tag ${GOD[P.god.id].good ? "" : "bad"}">${GOD[P.god.id].name} ${P.god.left}</span>` : ""}${P.bomb ? `<span class="tag bad">炸弹 ${P.bomb}</span>` : ""}${P.stuck ? `<span class="tag bad">停 ${P.stuck}</span>` : ""}${P.car ? `<span class="tag">汽车 ${P.car}</span>` : ""}${P.turtle ? '<span class="tag bad">乌龟</span>' : ""}&nbsp;</div></button>`).join(""); }
$("ps").onclick = (e) => { const p = (e.target as Element).closest("[data-p]")?.getAttribute("data-p"); if (p) playerInfo(+p); };
let toastT = 0; function toast(t: string, ms = 1300) { const b = $("toast"); b.innerHTML = t; b.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => b.classList.remove("on"), fast ? ms * 0.5 : ms) as unknown as number; }
type Btn = [string, () => void, string?, boolean?];
let acts: (() => void)[] = []; const B = ([t, f, c, off]: Btn) => { acts.push(f); return `<button class="${c ?? ""}" data-f="${acts.length - 1}" ${off ? "disabled" : ""}>${t}</button>`; };
const wire = (n: HTMLElement) => (n.onclick = (e) => { const b = (e.target as Element).closest("[data-f]") as HTMLButtonElement | null; if (b && !b.disabled) acts[+b.dataset.f!](); });
wire($("pn")); wire($("box"));
function panel(h: string, sub: string, b: Btn[] = [], more = "") { $("pn").innerHTML = `<h3>${h}</h3><div class="sub">${sub}</div>${more}<div class="row">${b.map(B).join("")}</div>`; }
function dialog(h: string, body: string, canClose = true) { $("box").innerHTML = `<div class="top"><h3>${h}</h3>${canClose ? B(["关闭", close]) : ""}</div>${body}`; $("dlg").classList.add("on"); }
function close() { $("dlg").classList.remove("on"); }
const item = (t: string, sub: string, b: Btn[], cur = false) => `<div class="it ${cur ? "cur" : ""}"><div><b>${t}</b><small>${sub}</small></div>${b.map(B).join("")}</div>`;
function draw() { acts = $("dlg").classList.contains("on") ? acts : []; drawPlayers(); drawMap(); $("log").innerHTML = log.slice(-60).reverse().map((l) => `<div>${l}</div>`).join(""); if (!busy) decide(); }
const me = () => s.players[0];

async function act(p: number, a: Action) {
  if (busy) return; const my = gen; const e = apply(s, p, a); if (e) { toast(e); return; } busy = true; $("pn").innerHTML = `<h3>${NM[s.cur]}的回合</h3><div class="sub">${picking ? picking.msg : "…"}</div>`;
  await playEv(s.ev, my); if (my !== gen) return; pos = s.players.map((P) => P.pos); busy = false; save(); draw(); void loop();
}
async function playEv(l: Ev[], my: number) {
  for (const x of l) {
    if (my !== gen) return; const who = x.p !== undefined ? nm(x.p) + " " : ""; const t = x.text ? fixP(x.text) : "";
    if (x.k === "step") { pos[x.p!] = x.tile as TileId; drawMap(); await wait(120); continue; }
    if (x.k === "jump") { pos[x.p!] = x.tile as TileId; drawMap(); }
    if (x.k === "roll") { drawMap(); toast(`${who}掷出 ${x.n} 点`, 700); await wait(520); continue; }
    if (x.k === "round") { log.push(`<b>${t}</b>`); continue; }
    if (x.k === "mini") { await miniResult(x); continue; }
    if (x.k === "bj" && x.p !== 0) { log.push(who + "玩二十一点，" + t); continue; }
    if (!t || (x.k === "shield" && !t)) continue;
    const extra = x.extra ? `（${fixP(String(x.extra))}）` : ""; const to = x.to !== undefined && x.k !== "magic" ? `，给${NM[x.to as number]}` : ""; const line = who + t + (x.k === "rent" || x.k === "toll" || x.k === "use" && x.to !== undefined ? to.replace("给", x.k === "use" ? "对" : "给") : "") + extra; log.push(line);
    const mineEv = x.p === 0 || x.to === 0 || ["news", "auction", "lotto", "broke"].includes(x.k); toast(line, mineEv ? 1500 : 900); await wait(mineEv ? 1150 : 520);
  }
}
async function loop() {
  if (busy || s.over || !s.pend) return; const d = s.pend, my = gen;
  if (d.k === "mini") { void runMini(); return; } if (d.k === "auction") { if (0 in d.got) { for (let i = 1; i < s.n; i++) if (!(i in d.got)) apply(s, i, botAct(s, i)); } return; }
  if (d.p === 0) return; await wait(d.k === "act" ? 380 : 260); if (my !== gen || busy) return; void act(d.p, botAct(s, d.p));
}

/* ---------- 轮到你 ---------- */
const rentLine = (t: TileId) => { const q = s.props[t]; return q ? `现在停下付 ${fm(rentOf(s, t))}` : ""; };
function decide() {
  if (s.over) { over(); return; } const d = s.pend; if (!d) return;
  if (picking) { panel("选一个格子", picking.msg, [["取消", () => { picking = null; draw(); }]]); return; }
  if (d.k === "auction") { auction(d.tile); return; } if (d.k === "mini") return; if (d.p !== 0) { panel(`${NM[d.p]}的回合`, "正在想", [[fast ? "正常速度" : "加快", () => { fast = !fast; draw(); }], ["我的资产", () => playerInfo(0)]]); return; }
  const P = me();
  switch (d.k) {
    case "act": { const m = maxDice(P); const can = owned(s, 0).filter((t) => canBuild(s, 0, t));
      const risk = (k: number) => { const t = ahead(P.pos, k * 6).filter((t) => s.props[t] && s.props[t].owner !== 0); return t.length ? Math.max(...t.map((t) => rentOf(s, t, k * 3))) : 0; };
      panel("轮到你了", P.turtle ? "中了乌龟卡，这回合只能走 1 步" : `前方 ${m * 6} 格内最贵的租金 ${fm(risk(m))} 元`, [...Array.from({ length: m }, (_, i): Btn => [`掷 ${i + 1} 颗`, () => act(0, { a: "roll", dice: i + 1 }), i === m - 1 || m === 1 ? "go" : "alt"])],
        `<div class="row">${B([s.built ? "已加盖" : "加盖", build, "", s.built || !can.length])}${B([`道具 ${P.cards.length}`, cards, "", !P.cards.length])}${B(["股票", stocks])}${B(["谈买地", offer, "", s.offered])}${B(["说明", help])}</div>`); break; }
    case "stuck": panel("这回合要休息", `还要停 ${P.stuck} 回合`, [[`花 ${RULES.bail} 点券马上走`, () => act(0, { a: "bail" }), "go", P.pt < RULES.bail], ["休息", () => act(0, { a: "wait" })]]); break;
    case "fork": { const nmz = ["继续走大圈", TILES[d.options[1]].id[0] === "a" ? "拐进夜市街（小圈）" : "拐进步行街（中圈）"]; const inc = (v: "big" | "mid" | "small") => { const o = P.via; P.via = v; const r = income(s, 0) + RULES.wage[v]; P.via = o; return r; }; const v2 = d.options[1][0] === "a" ? "small" : "mid"; panel("到路口了，走哪边？", `还剩 ${d.left} 步。目的地在${TILES[s.dest].name}`, d.options.map((o, i): Btn => [`${nmz[i]}<br><small>到银行约拿 ${fm(inc(i ? v2 : "big"))}</small>`, () => act(0, { a: "go", to: o }), i ? "alt" : "go"])); break; }
    case "buy": { const T = TILES[d.tile], S = STREETS[T.street], n = S ? S.tiles.filter((t) => s.props[t]?.owner === 0).length : 0; panel(d.seize ? `土地公帮你拿下${T.name}？` : `买下${T.name}？`, `${S ? `${S.name}，你已有 ${n} / ${S.tiles.length} 块。` : "大地块，盖楼时可以选商场、酒店、加油站、研究所或公园。"}空地租 ${fm(T.price * RULES.curve[0])}，盖满 ${fm(T.price * RULES.curve[5])}。买完还剩 ${fm(P.cash - d.price)} 元`, [[`花 ${fm(d.price)} 买下`, () => act(0, { a: "yes" }), "go"], ["不买", () => act(0, { a: "no" })]]); break; }
    case "rent": panel(`要付租 ${fm(d.amount)} 元`, `${NM[s.props[d.tile].owner]}的${TILES[d.tile].name}`, [...(P.cards.includes("free") ? [["用免租卡", () => act(0, { a: "free" }), "go"] as Btn] : []), ...(P.cards.includes("buy") ? [[`用购地卡，${fm(d.buyout)} 买下`, () => act(0, { a: "buy" }), "alt", P.cash < d.buyout] as Btn] : []), ["付钱", () => act(0, { a: "pay" })]]); break;
    case "bank": bank(); break; case "shop": shop(); break;
    case "chance": { const c = CHANCES[d.idx]; panel(c.text, "选一个", c.options.map((o, i): Btn => [o.text, () => act(0, { a: "pick", i }), i ? "alt" : "go", !!o.fx.cash && o.fx.cash < 0 && P.cash < -o.fx.cash])); break; }
    case "magic": panel("魔法屋", "选一种魔法，再选对谁用", MAGICS.filter((m) => d.ids.includes(m.id)).map((m): Btn => [m.text, () => who("对谁用？", (to) => act(0, { a: "cast", id: m.id, to }), true), m.bad ? "" : "alt"])); break;
    case "lotto": panel("买一注乐透？", `${RULES.lotto.price} 元一注，奖金池 ${fm(s.pool)} 元，每 5 轮开奖`, [...Array.from({ length: 10 }, (_, i): Btn => [`${i + 1}`, () => act(0, { a: "num", n: i + 1 })]), ["不买", () => act(0, { a: "no" })]]); break;
    case "stake": panel("来一把二十一点？", `你有 ${P.pt} 点券。比庄家更接近 21 点就赢`, [["押 20", () => act(0, { a: "s", stake: 20 }), "alt"], ["押 40", () => act(0, { a: "s", stake: 40 }), "go", P.pt < 40], ["不玩", () => act(0, { a: "s", stake: 0 })]]); break;
    case "bj": panel(`你 ${bjTotal(d.me)} 点，庄家亮出 ${d.house[0]}`, `你的牌：${d.me.join("、")}`, [["再要一张", () => act(0, { a: "hit" }), "alt"], ["停", () => act(0, { a: "stand" }), "go"]]); break;
    case "duel": who("挑一个人决斗", (to) => act(0, { a: "vs", to }), false, false); panel("决斗", "挑一个对手"); break;
    case "deal": { const S = STREETS[TILES[d.tile].street]; const g = S && S.tiles.every((t) => t === d.tile || s.props[t]?.owner === d.from); panel(`${NM[d.from]}想买你的${TILES[d.tile].name}`, `出价 ${fm(d.price)}，这块地现值 ${fm(lotValue(s, d.tile))}${g ? "。卖了他就集齐这条街" : ""}`, [["卖", () => act(0, { a: "yes" }), "go"], ["不卖", () => act(0, { a: "no" })]]); break; }
  }
}
function who(t: string, f: (p: number) => void, self = false, can = true) { dialog(t, `<div class="list">${s.players.map((P, i) => (i || self ? item(NM[i], `现金 ${fm(P.cash)}，总资产 ${fm(worth(s, i))}，道具 ${P.cards.length} 张`, [["选", () => { close(); f(i); }, "alt"]]) : "")).join("")}</div>`, can); }
const bigPick = (t: TileId) => dialog("盖什么？", `<div class="list">${BIGS.map((b) => item(b.name, b.text, [["盖", () => { close(); void act(0, { a: "build", tile: t, type: b.id }); }, "alt"]])).join("")}</div>`);
function build() { const l = owned(s, 0).filter((t) => canBuild(s, 0, t)).sort((a, b) => TILES[a].price - TILES[b].price); dialog("加盖一层", `<div class="sub">每回合一次。同一条街上你的地，租金加在一起收</div><div class="list">${l.map((t) => { const q = s.props[t], a = rentOf(s, t); q.lv++; const b = rentOf(s, t); q.lv--; const S = STREETS[TILES[t].street]; return item(q.type ? BIG[q.type].name : TILES[t].name, `${S?.name ?? "大地块"}，${q.lv} 层，租金 ${TILES[t].kind === "big" && !q.type ? "看盖什么" : `${fm(a)} → ${fm(b)}`}`, [[`${fm(upCost(s, t, 0))}`, () => { if (TILES[t].kind === "big" && !q.type) bigPick(t); else { close(); void act(0, { a: "build", tile: t }); } }, "go", me().cash < upCost(s, t, 0)]]); }).join("")}</div>`); }
function cards() { dialog("你的道具", `<div class="list">${me().cards.map((c) => item(CARD[c].name, CARD[c].text, [["用", () => useCard(c), "alt", !cardPlayable(s, 0, c)]])).join("")}</div><div class="sub" style="margin-top:8px">免租卡和购地卡会在付租时问你，护身符自动生效</div>`); }
function useCard(c: CardId) {
  const go = (x: object = {}) => { close(); void act(0, { a: "card", card: c, ...x }); }, foe = Object.keys(s.props).filter((t) => s.props[t].owner !== 0);
  switch (CARD[c].target) {
    case "none": go(); break; case "player": who(`${CARD[c].name}，对谁用？`, (to) => go({ to })); break;
    case "steps": dialog("走几步？", `<div class="list">${[1, 2, 3, 4, 5, 6].map((n) => { const e = [...new Set(reach(me().pos, n))]; return item(`${n} 步`, "到 " + e.map((t) => `${TILES[t].name}${s.props[t] && s.props[t].owner ? `（付 ${fm(rentOf(s, t, n))}）` : ""}`).join(" 或 "), [["走", () => go({ n }), "alt"]]); }).join("")}</div>`); break;
    case "own": pickTile("点一块自己的地，免费加盖", owned(s, 0).filter((t) => canBuild(s, 0, t) && (TILES[t].kind === "lot" || s.props[t].type)), (tile) => go({ tile })); break;
    case "foe": pickTile("点一块别人有楼的地", foe.filter((t) => s.props[t].lv > 0), (tile) => go({ tile })); break;
    case "near": pickTile("点前方 10 格以内的格子", ahead(me().pos, 10).filter((t) => t !== "0" && !s.blocks[t]), (tile) => go({ tile })); break;
    case "land": pickTile("先点你想要的别人的地", foe.filter((t) => owned(s, 0).some((m) => Math.abs(TILES[m].price - TILES[t].price) <= 500)), (tile) => pickTile("再点拿去换的自己的地", owned(s, 0).filter((m) => Math.abs(TILES[m].price - TILES[tile].price) <= 500), (mine) => go({ tile, mine }))); break;
    case "street": dialog("选一条街", `<div class="list">${STREETS.filter((S) => S.tiles.some((t) => s.props[t])).map((S) => item(S.name, S.tiles.map((t) => `${TILES[t].name}${s.props[t] ? `（${NM[s.props[t].owner]} ${s.props[t].lv} 层）` : ""}`).join("、"), [["选", () => go({ street: S.id }), "alt"]])).join("")}</div>`); break;
    case "company": dialog("选一家公司", `<div class="list">${COMPANIES.map((n, i) => item(n, `现价 ${s.price[i].toFixed(1)}，你有 ${me().stocks[i]} 股`, [["选", () => go({ co: i }), "alt"]])).join("")}</div>`); break;
  }
}
const reach = (from: TileId, n: number) => { let f = [from]; for (let i = 0; i < n; i++) f = f.flatMap((t) => TILES[t].next); return f; };
function stocks() {
  const P = me(); dialog("股票", `<div class="sub">有人在这些街付租时，公司按股份给你分红，股价也会涨。持股最多且满 20 股是董事长，每次到银行多拿 200 元。卖出收 2% 手续费</div><div class="list">${COMPANIES.map((n, i) => { const h = s.hist.at(-2)?.[i] ?? 100, up = s.price[i] - h, ch = chairman(s, i); const buy = (k: number) => { const e = apply(s, 0, { a: "stock", co: i, n: k }); if (e) toast(e); else { log.push(nm(0) + " " + s.ev[0].text); save(); drawPlayers(); stocks(); } }; return `<div class="it" style="flex-wrap:wrap"><div style="flex:1 1 100%"><b>${n}</b> <span class="num" style="color:${up >= 0 ? "#c8452f" : "#2f8f57"}">${s.price[i].toFixed(1)} ${up >= 0 ? "涨" : "跌"} ${Math.abs(up).toFixed(1)}</span><small>${STREETS.filter((S) => S.company === i).map((S) => S.name).join("、")}。你有 ${P.stocks[i]} 股${ch >= 0 ? `，董事长是${NM[ch]}` : ""}，剩 ${freeShares(s, i)} 股</small></div>${B(["买 10 股", () => buy(10), "go", freeShares(s, i) < 10 || P.stocks[i] + 10 > RULES.stock.maxEach || P.cash < s.price[i] * 10])}${B(["卖 10 股", () => buy(-Math.min(10, P.stocks[i])), "", !P.stocks[i]])}</div>`; }).join("")}</div>`);
}
function offer() { const l = Object.keys(s.props).filter((t) => s.props[t].owner !== 0 && lotValue(s, t) <= me().cash).sort((a, b) => near(b) - near(a)); function near(t: TileId) { const S = STREETS[TILES[t].street]; return S ? S.tiles.filter((x) => s.props[x]?.owner === 0).length : 0; } dialog("出价买别人的地", `<div class="sub">每回合一次。能帮你凑齐一条街的排在前面</div><div class="list">${l.slice(0, 14).map((t) => item(TILES[t].name, `${NM[s.props[t].owner]}的，${s.props[t].lv} 层，现值 ${fm(lotValue(s, t))}。同街你有 ${near(t)} 块`, [1.15, 1.35].map((k): Btn => { const p = Math.round(lotValue(s, t) * k / 10) * 10; return [`出 ${fm(p)}`, () => { close(); void act(0, { a: "offer", tile: t, price: p }); }, k > 1.2 ? "go" : "alt", me().cash < p]; }))).join("")}</div>`); }
function bank() { const P = me(); let dep = 0, loan = 0; const up = () => { const el = document.getElementById("bk"); if (el) el.innerHTML = `现金 ${fm(P.cash - dep + loan)}，存款 ${fm(P.dep + dep)}，欠款 ${fm(P.loan + loan)}`; }; const add = (d: number, l: number) => { const nd = Math.max(-P.dep, dep + d), nl = Math.max(-P.loan, Math.min(RULES.loanMax - P.loan, loan + l)); if (P.cash - nd + nl < 0) { toast("现金不够"); return; } dep = nd; loan = nl; up(); }; panel("到银行了", "存款每圈利息 5%，不怕查税和均富卡，买地要先取出来。借款每圈付一成利息，最后要还", [["办好了", () => act(0, { a: "ok", dep, loan }), "go"]], `<div id="bk" class="num" style="font-weight:600;margin-top:6px"></div><div class="row">${B(["存 1,000", () => add(1000, 0)])}${B(["取 1,000", () => add(-1000, 0)])}${B(["借 1,000", () => add(0, 1000)])}${B(["还 1,000", () => add(0, -1000)])}</div>`); up(); }
function shop() { const d = s.pend as Extract<State["pend"], { k: "shop" }>; const quiet = (a: Action) => { const e = apply(s, 0, a); if (e) toast(e); save(); draw(); }; panel(`百货公司，你有 ${me().pt} 点券`, `道具 ${me().cards.length} / ${RULES.hand}`, [["逛完了", () => act(0, { a: "leave" }), "go"]], `<div class="list">${d.offer.map((o) => item(CARD[o.id].name, CARD[o.id].text, [[`${o.cost}`, () => quiet({ a: "get", card: o.id }), "alt", me().pt < o.cost || me().cards.length >= RULES.hand]])).join("")}${me().cards.map((c) => item(CARD[c].name, "你手里的", [[`卖 ${Math.round(CARD[c].cost / 2)}`, () => quiet({ a: "sellCard", card: c })]])).join("")}</div>`); }
function auction(t: TileId) { const T = TILES[t], P = me(); const bid = (b: number) => { for (let i = 1; i < s.n; i++) apply(s, i, botAct(s, i)); void act(0, { a: "bid", bid: b }); }; panel(`拍卖：${T.name}`, `暗标，出价最高的人买下。原价 ${fm(T.price)}`, [...[0.6, 0.85, 1, 1.2].map((k): Btn => { const v = Math.round(T.price * k / 10) * 10; return [fm(v), () => bid(v), k === 0.85 ? "go" : "alt", P.cash < v]; }), ["不要", () => bid(0)]]); }

/* ---------- 小游戏 ---------- */
let miniOn = false;
async function runMini() {
  if (miniOn) return; miniOn = true; const d = s.pend as Extract<State["pend"], { k: "mini" }>, M = MINIS.find((m) => m.id === d.game)!, my = gen, duel = d.who.length < s.n || s.n === 2; const foes = d.who.filter((p) => p !== 0); const raw: Record<number, number> = {}; foes.forEach((p) => (raw[p] = botMini[d.game]()));
  panel(M.name, M.text); let bet = -1;
  if (d.who.includes(0)) {
    await new Promise<void>((ok) => dialog(`${duel ? "决斗" : "全员赛"}：${M.name}`, `<p>${M.text}</p><div class="sub">${duel ? `对手是${d.who.filter((p) => p).map((p) => NM[p]).join("")}。赢的人拿 ${RULES.duelPrize[0]} 点券，输的拿 ${RULES.duelPrize[1]}` : `第一名 ${RULES.allPrize[0]}，第二 ${RULES.allPrize[1]}，第三 ${RULES.allPrize[2]}，其他 ${RULES.allPrize[3]} 点券`}</div><div class="row">${B(["开始", () => ok(), "go"])}</div>`, false)); if (my !== gen) { miniOn = false; return; }
    $("box").innerHTML = `<h3>${M.name}</h3><div class="sub">${M.text}</div><div class="arena"></div>`; const a = $("box").querySelector(".arena") as HTMLElement; raw[0] = d.game === "tomb" ? await tomb(a, d.seed, foes.map((p) => ({ name: NM[p], at: raw[p] }))) : await PLAY[d.game]!(a);
  } else await new Promise<void>((ok) => dialog(`${NM[d.who[0]]}和${NM[d.who[1]]}决斗：${M.name}`, `<div class="sub">猜谁赢，猜中拿 ${RULES.betPrize} 点券</div><div class="row">${d.who.map((p) => B([NM[p], () => { bet = p; ok(); }, "alt"])).join("")}</div>`, false));
  if (my !== gen) { miniOn = false; return; } let sc = raw; if (d.game === "tomb") { const f = tombFall(d.seed || 1); sc = {}; for (const p in raw) sc[p] = raw[p] < f ? raw[p] : 0; } else if (M.mind) sc = mindScores(d.game, raw);
  close(); miniOn = false; const order = s.players.map((_, i) => i); const last = order.pop()!; for (const p of order) apply(s, p, d.who.includes(p) ? { a: "score", score: sc[p] } : { a: "bet", bet: p === 0 ? bet : d.who[Math.floor(Math.random() * 2)] }); void act(last, d.who.includes(last) ? { a: "score", score: sc[last] } : { a: "bet", bet: d.who[Math.floor(Math.random() * 2)] });
}
const miniResult = (x: Ev) => new Promise<void>((ok) => { const r = x.rank as number[], pr = x.prize as Record<number, number>, sc = x.scores as Record<number, number>, g = MINIS.find((m) => m.id === x.game)!; log.push(`${g.name}：${nm(r[0])} 赢了`); const bets = Object.entries(x.bets as Record<number, number>); dialog(`${g.name}结果`, `<div class="list">${r.map((p, i) => item(`${i + 1}　${NM[p]}`, show[g.id](sc[p]), [], p === 0).replace("</div></div>", `</div><b>+${pr[p]} 点券</b></div>`)).join("")}</div>${bets.length ? `<div class="sub" style="margin-top:8px">${bets.map(([p, b]) => `${NM[+p]}猜${NM[b]}${pr[+p] ? "，猜中 +10" : ""}`).join("；")}</div>` : ""}<div class="row">${B(["继续", () => { close(); ok(); }, "go"])}</div>`, false); });

/* ---------- 查看 ---------- */
function tileInfo(t: TileId) { const T = TILES[t], q = s.props[t], S = STREETS[T.street]; if (!T.price) { const d: Record<string, string> = { bank: "经过就领工资和营业额，可以存钱、借钱", all: "所有人一起比一场小游戏", duel: "挑一个人单挑，其他人猜输赢", fate: "抽一件随机小事", news: "影响全场的新闻", chance: "两个选项里挑一个", shop: "经过就能用点券买道具", magic: "三种魔法选一种，用在任何人身上", lotto: "买一个号码，每 5 轮开奖", casino: "用点券玩一把二十一点" }; dialog(T.name, `<p>${d[T.kind]}</p>`); return; }
  dialog(T.name, `<div class="sub">${S ? `${S.name}，${COMPANIES[S.company]}` : "大地块"}。${q ? `${NM[q.owner]}的，${q.type ? BIG[q.type].name + " " : ""}${q.lv} 层，现值 ${fm(lotValue(s, t))}。${rentLine(t)}` : `没人买，${fm(T.price)} 元`}</div>${T.kind === "big" ? `<div class="list">${BIGS.map((b) => item(b.name, b.text, [], q?.type === b.id)).join("")}</div>` : `<table><tr><th>楼层</th>${[0, 1, 2, 3, 4, 5].map((l) => `<th>${l}</th>`).join("")}</tr><tr><td>单块租金</td>${RULES.curve.map((c) => `<td>${fm(T.price * c)}</td>`).join("")}</tr></table><p class="sub">每加一层 ${fm(T.price * RULES.upCost)} 元。这条街：${S.tiles.map((x) => TILES[x].name + (s.props[x] ? `（${NM[s.props[x].owner]}）` : "")).join("、")}</p>`}${q?.owner === 0 && s.pend?.k === "act" && s.pend.p === 0 && !busy ? `<div class="row">${B([`卖给银行，拿回 ${fm(lotValue(s, t) * RULES.sellBack)}`, () => { close(); void act(0, { a: "sell", tile: t }); }])}</div>` : ""}`); }
function playerInfo(p: number) { const P = s.players[p], l = owned(s, p).sort((a, b) => TILES[a].street - TILES[b].street); dialog(NM[p], `<table>${[["现金", P.cash], ["存款", P.dep], ["欠款", -P.loan], ["地产", l.reduce((a, t) => a + lotValue(s, t), 0)], ["股票", P.stocks.reduce((a, n, i) => a + n * s.price[i], 0)], ["总资产", worth(s, p)]].map(([a, b]) => `<tr><td>${a}</td><td>${fm(b as number)}</td></tr>`).join("")}<tr><td>点券</td><td>${P.pt}</td></tr><tr><td>道具</td><td>${p ? P.cards.length + " 张" : P.cards.map((c) => CARD[c].name).join("、") || "没有"}</td></tr><tr><td>下次到银行营业额</td><td>${fm(income(s, p))}</td></tr></table>${P.god ? `<p>${GOD[P.god.id].name}：${GOD[P.god.id].text}，还有 ${P.god.left} 回合</p>` : ""}<p class="sub">${l.map((t) => `${s.props[t].type ? BIG[s.props[t].type!].name : TILES[t].name} ${s.props[t].lv} 层`).join("、") || "还没有地"}</p>`); }
function help() { dialog("怎么玩", `<p><b>目标</b>　${s.rounds} 轮后总资产最多的人赢。总资产是现金、存款、地产、股票加起来，减去欠款。</p><p><b>你的回合</b>　先加盖一层、用道具、买卖股票、找人谈买地，再决定掷几颗骰子。</p><p><b>租金</b>　同一条街上房主的地加在一起收，一次最多 ${fm(RULES.rentCap)} 元。踩到自己的地免费加盖一层。</p><p><b>路口</b>　近路回银行快，但工资和营业额打折。</p><p><b>点券</b>　小游戏、路上的金点、目的地都给点券，只能买道具。</p><p><b>坏神仙和炸弹</b>　路过别人就传给他。</p><p><b>没钱了</b>　先卖股票再卖地，还不够就清零领 ${fm(RULES.relief)} 元接着玩，不会出局。</p><h3>神仙</h3><div class="sub">${GODS.map((g) => `${g.name}：${g.text}`).join("。")}</div><h3 style="margin-top:10px">道具</h3><div class="sub">${CARDS.map((c) => `${c.name}（${c.cost}）：${c.text}`).join("。")}</div><h3 style="margin-top:10px">新闻</h3><div class="sub">${NEWS.map((c) => `${c.title}：${c.text}`).join("。")}</div><div class="row">${B(["重新开一局", start])}</div>`); }
function over() { const r = leader(s); panel(r[0] === 0 ? "你赢了" : `${NM[r[0]]}赢了`, `你是第 ${r.indexOf(0) + 1} 名`, [["再来一局", start, "go"], ["看结算", () => final()]]); final(); }
function final() { const r = leader(s); dialog("结算", `<table><tr><th>玩家</th><th>总资产</th><th>收租</th><th>营业额</th><th>小游戏胜</th><th>最大付租</th></tr>${r.map((p, i) => `<tr><td>${i + 1} ${nm(p)}</td><td>${fm(worth(s, p))}</td><td>${fm(s.players[p].stat.rent ?? 0)}</td><td>${fm(s.players[p].stat.biz ?? 0)}</td><td>${s.players[p].stat.miniWin ?? 0}</td><td>${fm(s.players[p].stat.maxRent ?? 0)}</td></tr>`).join("")}</table><div class="row">${B(["再来一局", start, "go"])}</div>`); }
function begin(n: number, rounds?: number) { gen++; busy = miniOn = false; picking = null; s = create(n, Math.floor(Math.random() * 1e9), { rounds }); pos = s.players.map((P) => P.pos); log = [`<b>开局</b>，每人 ${fm(RULES.cash)} 元，送了 ${RULES.dealLots[n]} 块地和 2 张道具`]; close(); save(); draw(); void loop(); }
function start() { let old: string | null = null; try { old = localStorage.getItem("rich-town-trial"); } catch { /* 忽略 */ } const cont = old && !JSON.parse(old).s.over; dialog("大富翁玩法试玩", `<p>你和电脑对手玩一局，用来判断好不好玩。画面以后再做。</p><h3>几个人？</h3><div class="row">${[2, 3, 4, 5, 6, 8].map((n) => B([`${n} 人`, () => begin(n), n === 4 ? "go" : ""])).join("")}</div><h3 style="margin-top:12px">只想先看看</h3><div class="row">${B(["4 人短局，10 轮", () => begin(4, 10), "alt"])}${cont ? B(["接着上一局", () => { const o = JSON.parse(old!); gen++; busy = miniOn = false; s = o.s; log = o.log; pos = s.players.map((P) => P.pos); close(); draw(); void loop(); }]) : ""}</div>`, false); }
addEventListener("resize", () => s && drawMap());
(window as any).T = { get s() { return s; }, get busy() { return busy; }, act, botAct, diceEV, begin, mini: async (id: any) => { dialog(id, '<div class="arena"></div>'); const a = $("box").querySelector(".arena") as HTMLElement; const v = id === "tomb" ? await tomb(a, 12345, [{ name: "阿柴", at: 2 }]) : await PLAY[id as keyof typeof PLAY]!(a); return [v, show[id as keyof typeof show](v), Array.from({ length: 5 }, () => show[id as keyof typeof show](botMini[id as keyof typeof botMini]()))]; }, setFast: () => (fast = true) };
start();
