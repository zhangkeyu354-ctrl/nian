// 电脑对手：看几步以内的得失做决定。style 用来模拟不同打法，查有没有一种打法稳赢。
import { ALL_IDS, PROPS, STREETS, TILES, type TileId } from "./map.ts";
import { CARD, CHANCES, GOD, MAGICS, MINIS, type BigType, type CardId, type Fx } from "./content.ts";
import { RULES, ahead, bjTotal, canBuild, cardPlayable, freeShares, hasSet, leader, lotValue, maxDice, mindScores, owned, rentOf, upCost, worth, type Action, type State } from "./engine.ts";
export interface Style { build?: number; stock?: number; buy?: boolean; cards?: boolean; route?: "big" | "mid" | "small"; dice?: number; bigType?: BigType; skill?: number; trade?: boolean; random?: boolean }
const R = Math.random;
let rand = R; export const setRandom = (f: () => number) => (rand = f);
const left = (s: State) => s.rounds - s.round;
function lotGain(s: State, p: number, t: TileId) { const T = TILES[t], n = Math.max(0, left(s) - 1); let v = T.price * (RULES.trade / 7.4 + 0.25 * (s.n - 1) / 48) * n; if (T.street >= 0) { const own = STREETS[T.street].tiles.filter((x) => s.props[x]?.owner === p).length, foe = STREETS[T.street].tiles.some((x) => s.props[x] && s.props[x].owner !== p); v += own * 350 - (foe ? 50 : 0); } return v; }
function tileEV(s: State, p: number, t: TileId, steps: number) {
  const P = s.players[p], q = s.props[t], T = TILES[t]; let v = 0;
  if (s.blocks[t] === "mine") v -= 500; if (s.coins[t]) v += 40; if (s.dest === t) v += 900;
  if (T.price) { if (!q) v += P.cash > T.price + 800 ? 200 + lotGain(s, p, t) * 0.5 : 0; else if (q.owner === p) v += q.lv < 5 ? 700 : 0; else if (q.owner !== p) v -= rentOf(s, t, steps) * (P.cards.includes("free") ? 0.3 : 1); }
  else v += ({ bank: 200, all: 300, duel: 300, fate: 30, news: 60, chance: 350, shop: 200, magic: 250, lotto: 60, casino: 40 } as Record<string, number>)[T.kind];
  return v;
}
function walkEV(s: State, p: number, n: number, st: Style, from = s.players[p].pos, first?: TileId) { let t = from, v = 0; for (let i = 0; i < n; i++) { const nx = TILES[t].next; t = i === 0 && first ? first : nx.length > 1 ? (st.route === "small" && t === "5") || (st.route === "mid" && t === "11") ? nx[1] : nx[0] : nx[0]; if (i < n - 1) { if (s.dest === t) v += 900; if (t === "0") v += 1200; if (s.coins[t]) v += 40; } if (s.blocks[t]) return v + tileEV(s, p, t, n); } return v + tileEV(s, p, t, n); }
const DIST = [0, 1, 2, 3].map((d) => { let m: Record<number, number> = { 0: 1 }; for (let i = 0; i < d; i++) { const o: Record<number, number> = {}; for (const k in m) for (let f = 1; f <= 6; f++) o[+k + f] = (o[+k + f] ?? 0) + m[k] / 6; m = o; } return m; });
export function diceEV(s: State, p: number, d: number, st: Style = {}) { let v = 0; for (const k in DIST[d]) v += DIST[d][k] * walkEV(s, p, +k, st); return v + d * 120; }
const fxVal = (s: State, p: number, f: Fx) => (f.cash ?? 0) + (f.pt ?? 0) * 11 + (f.card ?? 0) * 450 + (f.dep ?? 0) * 0.95 + (f.god ? (f.god === "good" ? 400 : -400) : 0) - (f.stuck ?? 0) * 500 + (f.build ?? 0) * 700 + (f.perLot ?? 0) * owned(s, p).length + (f.fromEach ?? 0) * (s.n - 1) + (f.toBank ? 1500 : 0) + (f.stock ?? 0) * 100;

export function botAct(s: State, p: number, st: Style = {}): Action {
  const d = s.pend!, P = s.players[p], foes = leader(s).filter((i) => i !== p), top = foes[0], end = left(s);
  if (st.random) { const r = randomAct(s, p); if (r) return r; }
  switch (d.k) {
    case "act": {
      const keep = end <= 3 ? 600 : 1500;
      if (st.cards !== false) { const c = pickCard(s, p, top, st); if (c) return c; }
      if (!s.built && P.god?.id !== "shuai") {
        const l = owned(s, p).filter((t) => canBuild(s, p, t) && P.cash - upCost(s, t, p) >= keep * (st.build ?? 1));
        const val = (t: TileId) => { const q = s.props[t], T = TILES[t]; const m = T.kind === "big" ? 1.1 : 1 + 0.5 * STREETS[T.street].tiles.filter((x) => x !== t && s.props[x]?.owner === p).length; return T.price * (RULES.curve[q.lv + 1] - RULES.curve[q.lv]) * m * end * (s.n - 1) / 48 * 1.15 + T.price * RULES.tradeUp * end / 7.4 + upCost(s, t, p) * (P.god?.id === "fu" ? 2 : 1) - upCost(s, t, p); };
        const t = l.sort((a, b) => val(b) - val(a))[0];
        if (t && val(t) > 0) return { a: "build", tile: t, type: s.props[t].type ?? st.bigType ?? (["hotel", "mall", "gas", "lab", "park"] as BigType[])[Math.floor(rand() * 5)] };
      }
      const want = st.stock ?? 0.15; const sv = P.stocks.reduce((a, n, c) => a + n * s.price[c], 0);
      if (want > 0 && end > 3 && P.cash > keep + 1500 && sv < worth(s, p) * want) { const mine = [0, 1, 2, 3, 4].sort((a, b) => score(s, b) - score(s, a)); for (const c of mine) { const n = Math.min(10, freeShares(s, c), RULES.stock.maxEach - P.stocks[c]); if (n > 0 && n * s.price[c] < P.cash - keep) return { a: "stock", co: c, n }; } }
      if (st.trade !== false && !s.offered) { const S = STREETS.find((S) => { const o = S.tiles.filter((t) => s.props[t]?.owner !== p); return o.length === 1 && s.props[o[0]] && P.cash > lotValue(s, o[0]) * 1.35 + keep; }); if (S && rand() < 0.5) { const t = S.tiles.find((t) => s.props[t].owner !== p)!; return { a: "offer", tile: t, price: Math.round(lotValue(s, t) * (1.15 + rand() * 0.25)) }; } }
      const m = maxDice(P); let b = Math.min(m, 2), bv = -1e9; for (let k = 1; k <= m; k++) { const v = diceEV(s, p, k, st); if (v > bv) { bv = v; b = k; } } return { a: "roll", dice: st.dice ? Math.min(m, st.dice) : b };
    }
    case "stuck": return { a: P.pt >= 60 ? "bail" : "wait" };
    case "fork": { if (st.route) return { a: "go", to: (st.route === "small" && P.pos === "5") || (st.route === "mid" && P.pos === "11") ? d.options[1] : d.options[0] }; const v = d.options.map((o) => walkEV(s, p, d.left, st, P.pos, o) + (rand() - 0.5) * 900 + (ahead(o, 14).includes(s.dest) ? 300 : 0)); return { a: "go", to: d.options[v[0] >= v[1] ? 0 : 1] }; }
    case "bank": { const loan = P.loan && P.cash > 5000 ? -P.loan : 0; const c = P.cash + loan; return { a: "ok", loan, dep: c > 5500 ? Math.round((c - 4500) / 100) * 100 : c < 1500 && P.dep > 0 ? -Math.min(P.dep, 2500) : 0 }; }
    case "shop": { const g: CardId[] = ["build", "buy", "free", "even", "monster", "car", "remote", "trade", "raise", "shield", "rob", "tax"]; const o = d.offer.filter((c) => c.cost <= P.pt && g.includes(c.id)).sort((a, b) => g.indexOf(a.id) - g.indexOf(b.id))[0]; return st.cards !== false && o && P.cards.length < RULES.hand ? { a: "get", card: o.id } : { a: "leave" }; }
    case "buy": return { a: st.buy !== false && P.cash - d.price >= 600 && (end > 2 || d.seize) ? "yes" : "no" };
    case "rent": return { a: P.cards.includes("buy") && P.cash >= d.buyout + 800 && end > 2 ? "buy" : P.cards.includes("free") && (d.amount >= 400 || end <= 3) ? "free" : "pay" };
    case "chance": { const v = CHANCES[d.idx].options.map((o) => (o.fx.cash && o.fx.cash < 0 && P.cash < -o.fx.cash ? -1e9 : fxVal(s, p, o.fx) + rand() * 200)); return { a: "pick", i: v[0] >= v[1] ? 0 : 1 }; }
    case "magic": { const m = MAGICS.filter((x) => d.ids.includes(x.id)); const g = m.find((x) => !x.bad); return g ? { a: "cast", id: g.id, to: p } : { a: "cast", id: m[0].id, to: top }; }
    case "lotto": return rand() < 0.6 ? { a: "num", n: 1 + Math.floor(rand() * 10) } : { a: "no" };
    case "stake": return { a: "s", stake: P.pt >= 40 && rand() < 0.5 ? 20 : 0 };
    case "bj": return { a: bjTotal(d.me) < 16 ? "hit" : "stand" };
    case "duel": return { a: "vs", to: foes[Math.floor(rand() * foes.length)] };
    case "deal": { const S = TILES[d.tile].street; const gives = S >= 0 && STREETS[S].tiles.every((t) => t === d.tile || s.props[t]?.owner === d.from); return { a: d.price >= lotValue(s, d.tile) * (gives ? 1.3 : 1.1) && !(S >= 0 && hasSet(s, S, p)) ? "yes" : "no" }; }
    case "mini": return d.who.includes(p) ? { a: "score", score: botScore(d.game, st.skill ?? 1) } : { a: "bet", bet: d.who[Math.floor(rand() * 2)] };
    case "auction": { const v = TILES[d.tile].price * (0.75 + rand() * 0.45); return { a: "bid", bid: P.cash - v > 1000 && st.buy !== false ? Math.round(v / 10) * 10 : 0 }; }
    default: return { a: "ok" };
  }
}
/** 模拟用的成绩：skill 越高越容易赢，但不是必赢。 */
export const botScore = (_g: string, skill: number) => Math.pow(rand(), 1 / skill);
const score = (s: State, c: number) => STREETS.filter((S) => S.company === c).reduce((a, S) => a + S.tiles.reduce((b, t) => b + rentOf(s, t), 0), 0) / s.price[c] + (rand() - 0.5) * 8;
function pickCard(s: State, p: number, top: number, st: Style): Action | null {
  const P = s.players[p]; void st;
  for (const id of new Set(P.cards)) {
    if (!cardPlayable(s, p, id)) continue; const c = { a: "card", card: id };
    const best = owned(s, p).filter((t) => canBuild(s, p, t) && (TILES[t].kind === "lot" || s.props[t].type)).sort((a, b) => TILES[b].price - TILES[a].price)[0];
    const foe = Object.keys(s.props).filter((t) => s.props[t].owner !== p && s.props[t].lv > 0).sort((a, b) => s.props[b].lv * TILES[b].price - s.props[a].lv * TILES[a].price)[0];
    const near = ahead(P.pos, 10).filter((t) => t !== "0" && !s.blocks[t]);
    if (id === "build" && best) return { ...c, tile: best };
    if (id === "monster" && foe && s.props[foe].lv >= 2) return { ...c, tile: foe };
    if (id === "wreck" && foe && s.props[foe].lv >= 2) return { ...c, tile: foe };
    if (id === "even") { const r = s.players.map((_, i) => i).filter((i) => i !== p).sort((a, b) => s.players[b].cash - s.players[a].cash)[0]; if (s.players[r].cash - P.cash > 1800) return { ...c, to: r }; }
    if (id === "tax" && s.players[top].cash > 4000) return { ...c, to: top };
    if (id === "rob" && s.players[top].cards.length && P.cards.length < RULES.hand) return { ...c, to: top };
    if (id === "send" || ((id === "bomb" || id === "frame" || id === "turtle") && rand() < 0.35)) return { ...c, to: top };
    if (id === "car" && P.car === 0 && rand() < 0.5) return c;
    if (id === "invite" && (!P.god || !GOD[P.god.id].good)) return c;
    if (id === "raise") { const S = STREETS.filter((S) => S.tiles.some((t) => s.props[t]?.owner === p && s.props[t].lv > 1)).sort((a, b) => b.price - a.price)[0]; if (S) return { ...c, street: S.id }; }
    if (id === "seal") { const S = STREETS.filter((S) => S.tiles.some((t) => near.includes(t) && s.props[t] && s.props[t].owner !== p && s.props[t].lv > 1))[0]; if (S) return { ...c, street: S.id }; }
    if ((id === "block" || id === "mine") && rand() < 0.4) { const t = near.find((t) => (id === "block" ? s.props[t]?.owner === p : true) && ALL_IDS.includes(t)); if (t && walkEV(s, p, 1, {}) < 5000) return { ...c, tile: t }; }
    if (id === "remote") { let b = 0, v = 500; for (let n = 1; n <= 6; n++) { const e = walkEV(s, p, n, {}); if (e > v) { v = e; b = n; } } if (b) return { ...c, n: b }; }
    if (id === "swap") { const o = s.players.findIndex((Q, i) => i !== p && Number(Q.pos) > 44); if (o >= 0 && Number(P.pos) < 30) return { ...c, to: o }; }
    if (id === "trade") { const a = owned(s, p), g = PROPS.filter((t) => s.props[t] && s.props[t].owner !== p); for (const m of a) for (const t of g) if (Math.abs(TILES[m].price - TILES[t].price) <= 500 && lotValue(s, t) - lotValue(s, m) > 1000) return { ...c, tile: t, mine: m }; }
    if (id === "red") { const b = P.stocks.indexOf(Math.max(...P.stocks)); if (P.stocks[b] > 9) return { ...c, co: b }; }
    if (id === "black") { const b = s.players[top].stocks.indexOf(Math.max(...s.players[top].stocks)); if (s.players[top].stocks[b] > 9) return { ...c, co: b }; }
  }
  return null;
}
/** 什么都不想、随便点的玩家，用来看“动脑子到底有没有用”。 */
function randomAct(s: State, p: number): Action | null { const d = s.pend!; if (d.k === "act") { const l = owned(s, p).filter((t) => canBuild(s, p, t) && s.players[p].cash > upCost(s, t, p) && (TILES[t].kind === "lot" || s.props[t].type)); if (!s.built && l.length && rand() < 0.4) return { a: "build", tile: l[Math.floor(rand() * l.length)] }; return { a: "roll", dice: 1 + Math.floor(rand() * maxDice(s.players[p])) }; } if (d.k === "fork") return { a: "go", to: d.options[rand() < 0.5 ? 0 : 1] }; if (d.k === "buy") return { a: rand() < 0.6 ? "yes" : "no" }; if (d.k === "bank") return { a: "ok" }; if (d.k === "shop") return { a: "leave" }; return null; }
export { mindScores, CARD, MINIS };
