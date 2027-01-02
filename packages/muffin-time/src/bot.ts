import { CARDS, COLORS, type Def } from "./cards.ts";
import { blocked, playable, SELF, whyNeed, type Move, type Params, type Rnd, type State, type View } from "./engine.ts";

/** 电脑玩家只看自己看得到的那一份 */
const def = (c: number): Def => CARDS[c];
const foes = (v: View, me: number) => v.sizes.map((_, i) => i).filter(i => i !== me);
/** 离目标张数差多远 */
const gap = (v: View, n: number) => Math.abs(v.goal - n);
const rich = (v: View, me: number, r: Rnd) => { const f = foes(v, me), near = f.filter(i => v.called[i]); if (near.length) return near[r(near.length)]; const m = Math.max(...f.map(i => v.sizes[i])), l = f.filter(i => v.sizes[i] === m); return l[r(l.length)]; };
/** 替一张牌把目标、数字、要搭的牌都选好；凑不出来就返回 null */
export function aim(v: View, me: number, c: number, r: Rnd, as = c): Params | null {
  const hand = (v.hands[me] ?? []).filter(x => x !== c), to = rich(v, me, r), traps = v.traps.flatMap((t, i) => t.map((_, k) => i * 100 + k)), other = traps.filter(x => Math.floor(x / 100) !== me);
  switch (def(as).need) {
    case undefined: return {};
    case "foe": case "any": return { to };
    case "two": { const b = foes(v, me).filter(i => i !== to); return { to: me, to2: b.length && r(3) === 0 ? b[r(b.length)] : to }; }
    case "opt2": return { v: v.sizes[me] < v.goal - 3 ? 1 : 0, to };
    case "mine1": case "mine2": return { to, cs: worst(hand, Math.min(2, hand.length)) };
    case "mineAny": return { to, cs: worst(hand, Math.max(0, Math.min(hand.length, hand.length - v.goal))) };
    case "used": return { cs: v.used.length ? [v.used[r(v.used.length)]] : [] };
    case "last10": return { cs: v.heap.length ? [v.heap.at(-1 - r(Math.min(10, v.heap.length)))!] : [] };
    case "goal": return { v: Math.min(20, Math.max(1, v.sizes[me] + 1)) };
    case "traps3": return { cs: (other.length ? other : traps).slice(0, 3) };
    case "trap1": { const x = other.length ? other[r(other.length)] : undefined; return x === undefined ? { to } : { to: Math.floor(x / 100), cs: [x] }; }
    case "map": { let left = Math.max(1, v.goal - v.sizes[me] + 1); return { m: v.sizes.map((n, i) => { if (i === me) return 0; const k = Math.min(n, left, 3); left -= k; return k; }) }; }
    case "count": { const id = def(as).id; return { to, v: id === "KS-025" ? Math.min(99, Math.max(0, v.goal - v.sizes[me])) : id === "RAINBOW-023" ? r(3) : Math.round(v.sizes[to] * .55) }; }
    case "color": return { v: r(COLORS.length) };
    case "with": { const w = hand.filter(x => def(x).kind === "action" && def(x).need !== "with"); if (!w.length) return null; const x = w[r(w.length)], a = def(x).id === "BASE-046" ? (v.last === null ? {} : aim(v, me, c, r, v.last)) : aim(v, me, x, r); return a && { ...a, with: x, ...(a.cs ? { cs: a.cs.filter(y => y !== x) } : {}) }; }
    case "again": return v.last === null ? {} : aim(v, me, c, r, v.last);
  }
}
const worth = (c: number) => def(c).kind === "counter" ? 3 : def(c).kind === "action" ? 2 : 1;
const worst = (l: number[], n: number) => [...l].sort((a, b) => worth(a) - worth(b)).slice(0, n);
export function think(v: View, me: number, r: Rnd): Move | null {
  const a = v.ask, hand = v.hands[me] ?? [], n = v.sizes[me];
  if (v.win !== null) return null;
  if (n === v.goal && !v.called[me] && (!a || a.k === "window")) return { type: "CALL" };
  if (a) {
    if (!v.waiting.includes(me)) return null;
    switch (a.k) {
      case "window": {
        const p = v.plays.find(x => x.id === a.p)!, hurt = p.hits.some(h => h.w === me && (h.k === "steal" || h.k === "drop" || h.k === "skip")), can = a.can ?? [];
        if (can.length && r(100) < (hurt ? 75 : v.called[p.by] ? 60 : 14)) { const c = can[r(can.length)], x = aim(v, me, c, r); if (x) return { type: "PLAY", c, ...x }; }
        return { type: "PASS" };
      }
      case "drop": return { type: "ANS", cs: worst(hand, a.need[me]) };
      case "pick": if (a.f === "sentence") return { type: "ANS", v: n > v.goal ? 1 : 0 }; if (a.f === "aim") return { type: "ANS", ...(aim(v, me, a.cards[0], r) ?? {}) }; return { type: "ANS", cs: a.f === "give" ? worst(a.cards, a.min) : [...a.cards].sort((x, y) => worth(y) - worth(x)).slice(0, a.min) };
      case "seat": return { type: "ANS", v: rich(v, me, r) };
      case "poll": return { type: "ANS", v: r(a.a.length) };
      case "admit": return { type: "ANS", v: r(2) };
      case "vote": return { type: "ANS", v: r(3) - 1 };
      case "game": return { type: "ANS", v: a.g === "race" || a.g === "duel" ? 420 + r(900) : a.g === "stop" ? 6600 + r(2800) : a.g === "quiz" ? r(10) < 6 ? (a.a?.length ? r(a.a.length) : 0) : -1 : a.g === "rps" ? r(3) : a.g === "point" ? foes(v, me)[r(v.n - 1)] : a.g === "pose" ? r(6) : r(2) };
    }
  }
  if (v.turn !== me || v.busy) return null;
  const stuck = v.sticks.find(x => x.by !== me); if (stuck && r(100) < 22) return { type: "POINT", who: stuck.by }; // 头上贴着东西的，电脑也有机会看见
  const flip = v.traps[me].find(t => t && SELF.includes(def(t.c).id) && (def(t.c).id === "RAINBOW-025" ? n > v.goal + 1 && n > 10 : n === 0)); if (flip) { const x = aim(v, me, flip.c, r); if (x) return { type: "FLIP", c: flip.c, ...x }; }
  if (!v.set && !v.did && n < v.goal + 3) { const t = hand.filter(c => def(c).kind === "trap" && def(c).live?.k !== "say"), l = t.length ? t : hand.filter(c => def(c).kind === "trap"); if (l.length && v.traps[me].length < 3 && n !== v.goal - 1 && r(10) < 7) return { type: "SET", c: l[r(l.length)] }; }
  const shut = v.noact.some(b => b !== me), acts = shut || v.acts < 1 ? [] : hand.filter(c => def(c).kind === "action"); let best: { m: Move; s: number } | null = null;
  for (const c of acts) {
    const x = aim(v, me, c, r); if (!x) continue; const d = def(def(c).id === "BASE-046" && v.last !== null ? v.last : c), hits = d.fx?.({ me, to: x.to ?? -1, to2: x.to2 ?? -1, v: x.v ?? 0, all: v.sizes.map((_, i) => i), foes: foes(v, me), next: (me + v.dir + v.n) % v.n, prev: (me - v.dir + v.n) % v.n, size: i => v.sizes[i] }) ?? [];
    let mine = n - 1 - (x.with === undefined ? 0 : 1), s = r(4);
    for (const h of hits) { if (h.k === "drop") { if (h.w === me) mine -= Math.min(mine, h.n); else s += Math.min(h.n, v.sizes[h.w]) * (v.called[h.w] ? 6 : .6); } else if (h.k === "draw") { if (h.w === me) mine += h.n; else s -= h.n * .5; } else if (h.k === "steal") { const k = Math.min(h.n, v.sizes[h.w]); if (h.t === me) mine += k; if (h.w === me) mine -= k; else s += k * (v.called[h.w] ? 6 : .5); } }
    s += (gap(v, n) - gap(v, mine)) * 2.5 + (mine === v.goal ? 12 : 0); if (!best || s > best.s) best = { m: { type: "PLAY", c, ...x }, s };
  }
  if (v.did) return best && best.s > 1 ? best.m : { type: "END" };
  const lively = n < v.goal - 1 && !v.called[me] && r(100) < 45 ? 6 : 0; // 光摸牌不热闹，时不时扔一张
  const drawn = (gap(v, n) - gap(v, n + 1)) * 2.5 + (n + 1 === v.goal ? 12 : 0) + 1.5; if (best && (v.must[me] || best.s + lively > drawn)) return best.m; return { type: "DRAW" };
}
/** 电脑想的办法万一行不通，换一个保底的走法；倒计时到点也用它 */
export function safe(s: State, v: View, me: number): Move | null {
  const a = v.ask, hand = s.hands[me]; if (!v.waiting.includes(me)) return null;
  if (!a) {
    if (s.did) return { type: "END" };
    // 被「出来玩」逼着出牌的人到点了，不能直接摸牌，替他打一张打得出去的
    if (s.must[me] && s.acts > 0 && !blocked(s, me)) for (const c of hand) if (playable(s, me, c)) for (let i = 0; i < 12; i++) { const x = aim(v, me, c, n => (i * 7 + 3) % n); if (x && !whyNeed(s, me, c, x)) return { type: "PLAY", c, ...x }; }
    return { type: "DRAW" };
  }
  switch (a.k) {
    case "window": return { type: "PASS" }; case "drop": return { type: "ANS", cs: worst(hand, a.need[me]) };
    case "pick": { if (a.f === "sentence") return { type: "ANS", v: 1 }; if (a.f !== "aim") return { type: "ANS", cs: a.cards.slice(0, a.min) }; for (let i = 0; i < 30; i++) { const x = aim(v, me, a.cards[0], n => (i * 7 + 3) % n); if (x && !whyNeed(s, me, a.cards[0], x)) return { type: "ANS", ...x }; } return null; }
    case "seat": return { type: "ANS", v: foes(v, me)[0] }; case "poll": case "vote": return { type: "ANS", v: -1 }; case "admit": return { type: "ANS", v: 0 };
    case "game": return { type: "ANS", v: a.g === "quiz" ? -1 : a.g === "race" || a.g === "stop" || a.g === "duel" ? 99999 : a.g === "point" ? foes(v, me)[0] : 0 };
  }
}
