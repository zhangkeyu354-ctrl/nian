// 电脑对手：看几步以内的得失做决定。style 用来模拟不同打法，查有没有一种打法稳赢。
import { STREETS, TILES, type TileId } from "./map.ts";
import { CARD, CHANCES, GOD, MAGICS, MINIS, type BigType, type CardId, type Fx } from "./content.ts";
import { VEHICLES, vehicleError, RULES, ahead, allied, alive, barred, bjTotal, blast, buildCost, buyCost, canBuild, canLast, cardPlayable, chainRent, chains, chairman, destPrize, freeShares, halted, inside, handCap, hasSet, lotValue, mapOf, nearGod, maxDice, mindScores, nextOf, owned, ranks, inReach, rentFor, rentOf, scapegoats, siteLots, streetsOf, sweepable, teamOf, upCost, worth, type Action, type State } from "./engine.ts";
export interface Style { /** 测试专购某一款，none 不买 */ vehicle?: string; build?: number; stock?: number; buy?: boolean; cards?: boolean; route?: "big" | "mid" | "small"; dice?: number; bigType?: BigType; skill?: number; trade?: boolean; chain?: boolean; /** 只保这个恶人；none 是谁也不保 */ crook?: string; random?: boolean; /** 从来不买也不用的道具 */ ban?: CardId[] }
const R = Math.random;
let rand = R; export const setRandom = (f: () => number) => (rand = f);
const bigType = (st: Style) => st.bigType ?? (["hotel", "hotel", "mall", "gas", "lab"] as BigType[])[Math.floor(rand() * 5)];
const left = (s: State) => s.rounds - s.round;
function lotGain(s: State, p: number, t: TileId) { const T = TILES[t], n = Math.max(0, left(s) - 1); let v = T.price * (RULES.trade / 15 + 0.25 * (s.n - 1) / 48) * n; if (T.street >= 0) { const own = STREETS[T.street].tiles.filter((x) => s.props[x]?.owner === p).length, foe = STREETS[T.street].tiles.some((x) => s.props[x] && s.props[x].owner !== p); v += own * 350 - (foe ? 50 : 0); } return v; }
function tileEV(s: State, p: number, t: TileId, steps: number) {
  const P = s.players[p], q = s.props[t], T = TILES[t]; let v = 0; void steps;
  if (s.blocks[t] === "mine") v -= 500; if (s.coins[t]) v += 40; if (s.dest === t) v += destPrize(s, p).cash + 400; if (s.npcs[t]) v -= 150;
  /* 要停下才拿到的局，落点上有什么才要紧 */ if (s.mode.exact) { if (s.chests.includes(t)) v += 600; if (s.gifts.includes(t)) v += 150; if (s.pets[t]) v += 150; if (s.gods[t]) v += GOD[s.gods[t]].good ? 400 : -500; }
  if (T.price) { if (!q) v += P.cash > buyCost(s, t, p) + 800 ? 200 + lotGain(s, p, t) * 0.5 : 0; else if (q.owner === p) v += q.lv < 5 && q.type !== "chain" ? 700 : 0; else if (q.owner !== p) v -= (rentFor(s, p, t) * (q.type === "hotel" ? 2 : 1) + (q.type === "hotel" ? 700 : 0)) * (P.cards.includes("free") ? 0.3 : 1); }
  else v += ({ bank: 200, all: 300, duel: 300, fate: 30, news: 60, chance: 350, shop: 200, magic: 250, lotto: 60, casino: 60, hosp: 80, jail: 60, metro: 150, task: 300, pool: Math.min(1500, s.pool * 0.4), black: 100, oil: 0, site: 150, tour: -400, tech: -200 } as Record<string, number>)[T.kind];
  return v;
}
function walkEV(s: State, p: number, n: number, st: Style, from = s.players[p].pos, first?: TileId) { let t = from, v = 0; for (let i = 0; i < n; i++) { const nx = nextOf(s, t); t = i === 0 && first ? first : nx.find((x) => st.route && mapOf(s).via[x] === st.route) ?? nx[0]; if (i < n - 1) { if (s.dest === t) v += 900; if (t === mapOf(s).start) v += 1200; if (s.coins[t]) v += 40; } if (s.blocks[t]) return v + tileEV(s, p, t, n); } return v + tileEV(s, p, t, n); }
const DIST = [0, 1, 2, 3].map((d) => { let m: Record<number, number> = { 0: 1 }; for (let i = 0; i < d; i++) { const o: Record<number, number> = {}; for (const k in m) for (let f = 1; f <= 6; f++) o[+k + f] = (o[+k + f] ?? 0) + m[k] / 6; m = o; } return m; });
export function diceEV(s: State, p: number, d: number, st: Style = {}) { let v = 0; for (const k in DIST[d]) v += DIST[d][k] * walkEV(s, p, +k, st); return v + d * 120; }
const fxVal = (s: State, p: number, f: Fx) => (f.cash ?? 0) + (f.pt ?? 0) * 11 + (f.card ?? 0) * 450 + (f.dep ?? 0) * 0.95 + (f.god ? (f.god === "good" ? 400 : -400) : 0) - (f.stuck ?? 0) * 500 + (f.build ?? 0) * 700 + (f.perLot ?? 0) * owned(s, p).length + (f.fromEach ?? 0) * (s.n - 1) + (f.toBank ? 1500 : 0) + (f.stock ?? 0) * 100;

export function botAct(s: State, p: number, st: Style = {}): Action {
  const d = s.pend!, P = s.players[p], foes = ranks(s).filter((i) => i !== p && !(s.mode.team && teamOf(s, i) === teamOf(s, p))), top = foes[0], end = left(s);
  if (st.random) { const r = randomAct(s, p); if (r) return r; }
  switch (d.k) {
    case "act": {
      const keep = s.mode.knock ? 3000 : end <= 3 ? 600 : 1500;
      for (const t of owned(s, p)) { const m = s.props[t].mort; if (m && P.cash > m.due + keep) return { a: "redeem", tile: t }; }
      const debt = s.debts.find((d) => d.from === p); if (debt && P.cash > debt.due + keep + 2000) return { a: "repay", to: debt.to };
      if (canLast(s, p) && rand() < 0.5) { const l = MINIS.filter((m) => m.all && !m.mind); return { a: "last", game: l[Math.floor(rand() * l.length)].id }; }
      if (!s.asked && !debt && end > 8 && P.cash < 700 && P.loan >= RULES.loanMax && rand() < 0.5) { const r = foes.find((i) => s.players[i].cash > 4000); if (r !== undefined) return { a: "borrow", to: r, n: 1000, rate: 0.2 }; }
      if (st.cards !== false) { const c = pickCard(s, p, top, st); if (c) return c; }
      const want = st.stock ?? 0.15; const sv = P.stocks.reduce((a, n, c) => a + n * s.price[c], 0);
      if (want > 0 && end > 3 && P.cash > keep + 1500 && sv < worth(s, p) * want) { const x = wantStock(s, p, P.cash - keep); if (x) return { a: "stock", ...x }; }
      if (st.trade !== false && !s.offered) { const S = streetsOf(s).find((S) => { const o = S.tiles.filter((t) => s.props[t]?.owner !== p); return o.length === 1 && s.props[o[0]] && !s.props[o[0]].mort && !s.players[s.props[o[0]].owner].stuck && P.cash > lotValue(s, o[0]) * 1.35 + keep; }); if (S && rand() < 0.5) { const t = S.tiles.find((t) => s.props[t].owner !== p)!; return { a: "offer", tile: t, price: Math.round(lotValue(s, t) * (1.15 + rand() * 0.25)) }; } }
      const m = maxDice(P); let b = Math.min(m, 2), bv = -1e9; for (let k = 1; k <= m; k++) { const v = diceEV(s, p, k, st); if (v > bv) { bv = v; b = k; } }
      if (s.mode.garage && !st.dice && !s.vehicleBought) {
        let best = "";
        for (const v of VEHICLES) {
          if ((st.vehicle && st.vehicle !== v.id) || vehicleError(s, p, v)) continue;
          const value = v.car
            ? diceEV(s, p, v.car, st) + Math.min(12, end - 1) * (v.car - m) * 140
            : 120 + v.faces.reduce((sum, n) => sum + walkEV(s, p, n, st), 0) / v.faces.length;
          const net = value - v.cost * 11;
          if (net > bv) { best = v.id; bv = net; }
        }
        if (best) return { a: "vehicle", id: best };
      }
      return { a: "roll", dice: st.dice ? Math.min(m, st.dice) : b };
    }
    case "free": { const f = d.who.find((i) => allied(s, i, p)); if (f !== undefined && P.pt >= RULES.bail) return { a: "free", to: f }; const l = d.crooks.filter((c) => !st.crook || c === st.crook); return l.length && end > 6 ? { a: "hire", id: l[Math.floor(rand() * l.length)] } : { a: "no" }; }
    case "firm": { const x = end > 4 && st.stock !== 0 ? wantStock(s, p, P.cash - 1500, d.co) : null; return { a: "ok", n: x?.n ?? 0 }; }
    case "site": { const l = siteLots(s, p).sort((a, b) => TILES[b].price - TILES[a].price).find((t) => !d.fee || P.cash - upCost(s, t, p) > 1500); return { a: "ok", tile: end > 3 || !d.fee ? l : undefined, type: bigType(st) }; }
    case "fork": { if (st.route) { const o = d.options.find((o) => mapOf(s).via[o] === st.route); return { a: "go", to: o ?? d.options[0] }; } const v = d.options.map((o) => walkEV(s, p, d.left, st, P.pos, o) + (rand() - 0.5) * 900 + (ahead(o, 14).includes(s.dest) ? 300 : 0)); return { a: "go", to: d.options[v.indexOf(Math.max(...v))] }; }
    case "bank": { const loan = P.loan && P.cash > 5000 ? -P.loan : 0; const c = P.cash + loan; return { a: "ok", loan, dep: c > 5000 ? Math.round((c - 4000) / 100) * 100 : c < 1500 && P.dep > 0 ? -Math.min(P.dep, 2500) : 0 }; }
    case "shop": { const g: CardId[] = ["build", "buy", "car", "moto", "free", "remodel", "hammer", "even", "halve", "monster", "remote", "angel", "mirror", "undo", "trade", "trap", "coupon", "gift", "raise", "shield", "blame", "guest", "missile", "rob", "tax", "skim", "revenge", "toss", "frame", "devil", "truck", "block", "mine", "doll"]; const o = d.offer.filter((c) => c.cost <= P.pt && g.includes(c.id) && !st.ban?.includes(c.id) && !(c.id === "car" && P.car > 2 || c.id === "moto" && P.car > 1)).sort((a, b) => g.indexOf(a.id) - g.indexOf(b.id))[0]; return st.cards !== false && o && P.cards.length < handCap(P) ? { a: "get", card: o.id } : { a: "leave" }; }
    case "build": {
      const t = d.tile, q = s.props[t], T = TILES[t], keep = (s.mode.knock ? 2500 : end <= 3 ? 500 : 1000) * (st.build ?? 1), own = T.kind === "big" ? 1.1 : 1 + 0.5 * STREETS[T.street].tiles.filter((x) => x !== t && s.props[x]?.owner === p).length;
      const val = (k: number) => T.price * (RULES.curve[q.lv + k] - RULES.curve[q.lv]) * own * end * (s.n - 1) / 48 * 1.15 + k * T.price * RULES.tradeUp * end / 15; const n = P.cash - buildCost(s, t, p, 1) >= keep && val(1) > 0;
      return n ? { a: "build", n: 1, type: q.type ?? bigType(st) } : { a: "no" };
    }
    case "buy": { const yes = st.buy !== false && P.cash - d.price >= (s.mode.knock ? 1500 : 600) && end > 2; return yes ? { a: "yes" } : { a: "no" }; }
    case "rent": return { a: P.cards.includes("buy") && P.cash >= d.buyout + 800 && end > 2 ? "buy" : P.cards.includes("free") && (d.amount >= 400 || end <= 3) ? "free" : "pay" };
    case "chance": { const v = CHANCES[d.idx].options.map((o) => (o.fx.cash && o.fx.cash < 0 && P.cash < -o.fx.cash ? -1e9 : fxVal(s, p, o.fx) + rand() * 200)); return { a: "pick", i: v[0] >= v[1] ? 0 : 1 }; }
    case "magic": { const m = MAGICS.filter((x) => d.ids.includes(x.id)); const g = m.find((x) => !x.bad); return g ? { a: "cast", id: g.id, to: p } : { a: "cast", id: m[0].id, to: top }; }
    case "lotto": { const l = Array.from({ length: RULES.lotto.numbers }, (_, i) => i + 1).filter((n) => !s.players.some((q) => q.lotto.includes(n))); return l.length && P.cash > 4000 && rand() < 0.35 ? { a: "num", n: l[Math.floor(rand() * l.length)] } : { a: "no" }; }
    case "metro": { const v = d.options.map((o) => 0.7 * diceEV({ ...s, players: s.players.map((Q, i) => (i === p ? { ...Q, pos: o } : Q)) }, p, 2, st)), b = Math.max(...v); return { a: "ride", to: b - diceEV(s, p, 2, st) > 500 && P.cash > 1500 ? d.options[v.indexOf(b)] : undefined }; }
    case "task": { const like = ["bank", "dest", "coin", "card", "build", "buy", "rent", "mini"]; return { a: "take", id: [...d.ids].sort((a, b) => like.indexOf(a) - like.indexOf(b))[0] }; }
    case "stake": return rand() < 0.35 ? { a: "horse" } : { a: "s", stake: P.pt >= 40 && rand() < 0.5 ? 20 : 0 };
    case "bj": return { a: bjTotal(d.me) < 16 ? "hit" : "stand" };
    case "horse": return { a: "bet", h: Math.floor(rand() * 5), n: P.pt >= 50 ? (rand() < 0.4 ? 20 : 10) : 0 };
    case "duel": {
      const to = foes[Math.floor(rand() * foes.length)], O = s.players[to], ks = ["prize", ...(Math.min(P.pt, O.pt) >= RULES.duelPt ? ["pt"] : []), ...(P.cards.length && O.cards.length ? ["card"] : []), ...(Math.min(P.cash, O.cash) >= RULES.duelCash ? ["cash"] : [])];
      const pair = rand() < 0.25 && owned(s, p).filter((t) => !s.props[t].mort).flatMap((m) => owned(s, to).filter((t) => !s.props[t].mort && Math.abs(lotValue(s, t) - lotValue(s, m)) <= 800).map((t) => [m, t]))[0]; return pair ? { a: "vs", to, stake: "lot", mine: pair[0], tile: pair[1] } : { a: "vs", to, stake: ks[Math.floor(rand() * ks.length)] };
    }
    case "wager": return { a: rand() < 0.5 && s.props[d.stake.theirs!]?.owner === p && lotValue(s, d.stake.mine!) >= lotValue(s, d.stake.theirs!) - 300 ? "yes" : "no" };
    case "deal": { const S = TILES[d.tile].street; const gives = S >= 0 && STREETS[S].tiles.every((t) => t === d.tile || s.props[t]?.owner === d.from); return { a: d.price >= lotValue(s, d.tile) * (gives ? 1.3 : 1.1) && !(S >= 0 && hasSet(s, S, p)) ? "yes" : "no" }; }
    case "lend": return { a: P.cash > d.n + 3000 && d.rate >= 0.2 && end > 4 ? "yes" : "no" };
    case "react": { const big = !["turtle", "turn", "stay"].includes(d.card) || rand() < 0.3; if (!big) return { a: "take" }; const use = d.options.find((o) => o === "mirror") ?? d.options.find((o) => o === "blame") ?? d.options[0]; const g = scapegoats(s, d); return use === "blame" ? { a: "use", use, to: g.sort((a, b) => worth(s, b) - worth(s, a))[0] } : { a: "use", use }; }
    case "guess": { const l = alive(s).filter((i) => i !== p); return { a: "guess", to: l[Math.floor(rand() * l.length)] }; }
    case "vote": return { a: "vote", to: d.kind === "tax" ? (rand() < 0.75 ? top : foes[Math.floor(rand() * foes.length)]) : d.kind === "gift" ? (rand() < 0.6 ? p : foes.at(-1)!) : rand() < 0.6 ? p : foes[Math.floor(rand() * foes.length)] };
    case "policy": { const me = ranks(s).indexOf(p), n = alive(s).length, val: Record<string, number> = { rent: me === 0 ? 5 : 2, cheap: 3, gift: 2, poor: me >= n - 2 ? 9 : -2, rich: me === 0 ? -5 : 4, cut: 1, sale: 2, calm: 1 }; return { a: "sign", id: [...d.ids].sort((a, b) => val[b] - val[a])[0] }; }
    case "fund": return { a: "fund", yes: P.cash > 1500 && rand() < 0.62 };
    case "gala": { const last = ranks(s).at(-1) === p; return { a: "give", n: P.cash < 1500 || rand() < 0.25 ? 0 : Math.min(RULES.show.give, Math.round(P.cash * (last ? 0.04 : 0.02 + rand() * 0.1) / 50) * 50) }; }
    case "mini": return d.who.includes(p) ? { a: "score", score: d.game === "sealed" ? Math.floor(Math.min(P.pt, 60) * rand() * 0.9) : d.game === "betray" ? 8 + Math.floor(rand() * 25) : botScore(d.game, st.skill ?? 1) } : { a: "bet", bet: d.who[Math.floor(rand() * 2)] };
    case "auction": { const v = lotValue(s, d.tile) * (0.75 + rand() * 0.45); return { a: "bid", bid: P.cash - v > 1000 && st.buy !== false && v >= (d.min ?? 0) ? Math.round(v / 10) * 10 : 0 }; }
    default: return { a: "ok" };
  }
}
/** 模拟用的成绩：skill 越高越容易赢，但不是必赢。 */
export const botScore = (_g: string, skill: number) => Math.pow(rand(), 1 / skill);
/** 买哪家的股份：挑花得起、差得最少就能当老板的那家；已经是老板就守住。 */
function wantStock(s: State, p: number, money: number, only?: number): { co: number; n: number } | null {
  const P = s.players[p]; let best: { co: number; n: number } | null = null, bv = 1e9;
  for (const c of only === undefined ? [0, 1, 2, 3, 4] : [only]) { const top = Math.max(0, ...s.players.map((Q, i) => (i === p ? 0 : Q.stocks[c]))), lead = P.stocks[c] - top; if (chairman(s, c) === p && lead > 4) continue; const tip = inside(s, p, c); if (tip !== null && tip < -150) continue; if (only === undefined && halted(s, c) > 0) continue; const n = Math.min(freeShares(s, c), RULES.stock.maxEach - P.stocks[c], top - P.stocks[c] + 5); if (n <= 0 || n + P.stocks[c] <= top || n * s.price[c] > money) continue; const v = n * s.price[c] * (0.8 + rand() * 0.4) * (tip !== null && tip > 150 ? 0.7 : 1); if (v < bv) { bv = v; best = { co: c, n }; } }
  return best;
}
function pickCard(s: State, p: number, top: number, st: Style): Action | null {
  const P = s.players[p], foes = alive(s).filter((i) => i !== p && !(s.mode.team && teamOf(s, i) === teamOf(s, p))), start = mapOf(s).start, streets = streetsOf(s); void st;
  for (const id of new Set(P.cards)) { if (st.ban?.includes(id)) continue;
    if (!cardPlayable(s, p, id) || (CARD[id].target === "player" && barred(s, p, id, top))) continue; const c = { a: "card", card: id };
    const best = owned(s, p).filter((t) => canBuild(s, p, t)).sort((a, b) => TILES[b].price - TILES[a].price)[0];
    const foe = Object.keys(s.props).filter((t) => foes.includes(s.props[t].owner) && s.props[t].lv > 0).sort((a, b) => s.props[b].lv * TILES[b].price - s.props[a].lv * TILES[a].price)[0];
    const near = inReach(s, p, id).filter((t) => t !== start && !s.blocks[t]);
    if (id === "build" && best) return { ...c, tile: best, type: bigType(st) };
    if (id === "monster" && foe && s.props[foe].lv >= 2) return { ...c, tile: foe };
    if (id === "wreck" && foe && s.props[foe].lv >= 2) return { ...c, tile: foe };
    if (id === "even") { const l = alive(s); if (l.reduce((a, i) => a + s.players[i].cash, 0) / l.length - P.cash > 800) return c; }
    if (id === "halve") { const r = foes.reduce((a, b) => (s.players[b].cash > s.players[a].cash ? b : a)); if (s.players[r].cash - P.cash > 2400) return { ...c, to: r }; }
    if (id === "skim") { const r = foes.reduce((a, b) => (s.players[b].dep > s.players[a].dep ? b : a)); if (s.players[r].dep > 2000) return { ...c, to: r }; }
    if (id === "toss" && !s.players[top].stuck && rand() < 0.35) return { ...c, to: top };
    if (id === "tax" && s.players[top].cash > 4000) return { ...c, to: top };
    if (id === "rob" && s.players[top].cards.length && P.cards.length < handCap(P)) return { ...c, to: top };
    if (id === "send" || ((id === "bomb" || id === "frame" || id === "turtle" || id === "sleep" || id === "turn") && rand() < 0.35)) return { ...c, to: top };
    if (id === "car" || id === "moto") return c;
    if (id === "remodel") { const t = P.pos, q = s.props[t]; if (q.owner !== p) { if (foes.includes(q.owner) && q.lv >= 2) return c; } else if (st.chain !== false && TILES[t].kind === "lot" && q.type !== "chain") { const n = chains(s, p); if ((n + 1) * chainRent(n + 1) - n * chainRent(n) > rentOf(s, t) * 1.2) return c; } }
    if (id === "invite" && GOD[s.gods[nearGod(s, p)!]].good && (!P.god || !GOD[P.god.id].good)) return c;
    if (id === "raise") { const S = streets.filter((S) => S.tiles.some((t) => s.props[t]?.owner === p && s.props[t].lv > 1)).sort((a, b) => b.price - a.price)[0]; if (S) return { ...c, street: S.id }; }
    if (id === "seal") { const S = streets.filter((S) => S.tiles.some((t) => ahead(P.pos, 10, s).includes(t) && s.props[t] && s.props[t].owner !== p && s.props[t].lv > 1))[0]; if (S) return { ...c, street: S.id }; }
    if ((id === "block" || id === "mine") && rand() < (P.role === "cowboy" ? 0.8 : 0.4)) { /* 路障放在自己的地前；地雷要放在某个对手前面、自己够不着的地方，不然先炸到自己 */ const mine = ahead(P.pos, 6 * maxDice(P), s), t = near.find((t) => !mine.includes(t) && (id === "block" ? s.props[t]?.owner === p : true) && foes.some((i) => s.players[i].pos !== P.pos && ahead(s.players[i].pos, 6, s).includes(t))); if (t && walkEV(s, p, 1, {}) < 5000) return { ...c, tile: t }; }
    if (id === "remote") { let b = 0, v = 500; for (let n = 1; n <= 6; n++) { const e = walkEV(s, p, n, {}); if (e > v) { v = e; b = n; } } if (b) return { ...c, n: b }; }
    if (id === "swap") { const far = (t: TileId) => ahead(t, 14).includes(start), o = foes.find((i) => far(s.players[i].pos) && !s.players[i].where); if (o !== undefined && !far(P.pos)) return { ...c, to: o }; }
    if (id === "trade") { const a = owned(s, p).filter((t) => !s.props[t].mort), g = mapOf(s).props.filter((t) => s.props[t] && foes.includes(s.props[t].owner) && !s.props[t].mort); for (const m of a) for (const t of g) if (Math.abs(TILES[m].price - TILES[t].price) <= 500 && lotValue(s, t) - lotValue(s, m) > 1000) return { ...c, tile: t, mine: m }; }
    if (id === "house") for (const m of owned(s, p)) for (const t of mapOf(s).props) { const a = s.props[m], b = s.props[t]; if (b && foes.includes(b.owner) && !a.mort && !b.mort && !a.type && !b.type && TILES[t].kind === "lot" && TILES[m].kind === "lot" && b.lv - a.lv === 2) return { ...c, tile: t, mine: m }; }
    if (id === "stay") { const q = s.props[P.pos]; if (q?.owner === p && q.lv < 5 && !q.type && !q.mort) return { ...c, to: p }; const o = foes.find((i) => { const t = s.players[i].pos; return s.props[t]?.owner === p && rentOf(s, t) > 700; }); if (o !== undefined) return { ...c, to: o }; }
    if (id === "angel" || id === "devil") { const lv = (S: (typeof streets)[number], me: boolean) => S.tiles.filter((t) => s.props[t] && (s.props[t].owner === p) === me && (id === "angel" ? s.props[t].lv < 5 && !s.props[t].type : s.props[t].lv > 0)).length * S.price; const g = (S: (typeof streets)[number]) => (id === "angel" ? 1 : -1) * (lv(S, true) - lv(S, false)); const S = [...streets].sort((a, b) => g(b) - g(a))[0]; if (g(S) >= 2400) return { ...c, street: S.id }; }
    if (id === "missile") { const t = near.find((t) => { const l = blast(t); return !l.some((x) => s.props[x]?.owner === p && s.props[x].lv) && l.filter((x) => s.props[x]?.lv).length + 2 * foes.filter((i) => l.includes(s.players[i].pos)).length >= 2; }); if (t) return { ...c, tile: t }; }
    if (id === "doll" && (P.bomb || P.role === "tinker" || sweepable(s, p).some((t) => s.blocks[t] || s.npcs[t] || !GOD[s.gods[t]].good))) return c;
    if (id === "warp" && ahead(s.dest, 1).length && !ahead(P.pos, 8).includes(s.dest)) { const t = TILES[s.dest].prev[0]; if (t !== start && rand() < 0.5) return { ...c, to: p, tile: t }; }
    if (id === "ally") { const o = foes.filter((i) => !allied(s, p, i)).sort((a, b) => owned(s, b).length - owned(s, a).length)[0]; if (o !== undefined && rand() < 0.3) return { ...c, to: o }; }
    if (id === "hammer" && foes.includes(s.props[P.pos].owner)) return c;
    if (id === "guest" && foe && s.props[foe].lv > 1 && !s.props[foe].mort) return { ...c, tile: foe };
    if (id === "bounty" && P.cash > 6000 && top !== undefined && !s.bounty.some((b) => b.on === top)) return { ...c, to: top };
    if (id === "copy") { const o = foes.find((i) => s.players[i].cards.some((c) => c !== "copy")); if (o !== undefined) return { ...c, to: o }; }
    if (id === "undo" && (P.regret!.tile || P.regret!.cash! >= 700)) return c;
    if (["trap", "gift", "truck"].includes(id) || (id === "coupon" && !P.coupon)) return c;
    if (id === "red") { const b = P.stocks.indexOf(Math.max(...P.stocks)); if (P.stocks[b] > 9 && (s.mkt?.trend[b] ?? 0) <= 0) return { ...c, co: b }; }
    if (id === "black") { const b = s.players[top].stocks.indexOf(Math.max(...s.players[top].stocks)); if (s.players[top].stocks[b] > 9 && (s.mkt?.trend[b] ?? 0) >= 0) return { ...c, co: b }; }
  }
  return null;
}
/** 什么都不想、随便点的玩家，用来看“动脑子到底有没有用”。 */
function randomAct(s: State, p: number): Action | null { const d = s.pend!; if (d.k === "act") return { a: "roll", dice: 1 + Math.floor(rand() * maxDice(s.players[p])) }; if (d.k === "build") return rand() < 0.4 && (TILES[d.tile].kind === "lot" || s.props[d.tile].type) ? { a: "build", n: 1 } : { a: "no" }; if (d.k === "fork") return { a: "go", to: d.options[rand() < 0.5 ? 0 : 1] }; if (d.k === "buy") return { a: rand() < 0.6 ? "yes" : "no" }; if (d.k === "bank") return { a: "ok" }; if (d.k === "shop") return { a: "leave" }; return null; }
export { mindScores, CARD, MINIS };
