import { CRAB, CROC, HERMIT, isWild, kindOf, LION, MANTIS, mateOf, MONKEY, OCTO, PARROT, PEACOCK, poolOf, COPIES } from "./data.ts";
import { canBack, proofs, usable, type Move, type Rng, type View } from "./engine.ts";

/** 一列牌离凑成还有多远，越大越近，凑成了是 100 */
export function worth(row: readonly number[]) {
  const key = row.map(c => String.fromCharCode(65 + kindOf(c))).join(""), old = memo.get(key); if (old !== undefined) return old; if (memo.size > 20_000) memo.clear(); const v = measure(row); memo.set(key, v); return v;
}
const memo = new Map<string, number>();
function measure(row: readonly number[]) {
  if (!row.length) return 0; if (proofs(row).length) return 100; const k = row.map(kindOf); let run = 0, far = 0;
  for (const x of new Set(k.filter(y => !isWild(y)))) { let n = 0; for (const y of k) { n = y === x || isWild(y) ? n + 1 : 0; run = Math.max(run, n); } far = Math.max(far, k.filter(y => y === x).length); }
  const wild = k.filter(isWild).length, kinds = Math.min(7, new Set(k.filter(x => !isWild(x))).size + wild), lion = k.includes(LION), octo = k.includes(OCTO), pairs = new Set(k.filter((x, i) => i > 0 && (x === k[i - 1] || isWild(x) || isWild(k[i - 1]))).map(String)).size;
  const four = [0, 1, 5, 17][Math.min(3, run)] + Math.max(0, far - run) * 2, seven = lion ? [0, 0, 1, 3, 6, 11, 19, 19][kinds] : kinds * .9, three = octo ? [1, 5, 13, 20][Math.min(3, pairs)] : pairs * 2.2, all = [four, seven, three].sort((a, b) => b - a); return all[0] + all[1] * .4 + all[2] * .2;
}
/** 整桌对这个座位有多好：自己的越近越好，别人的越远越好，下家要紧些 */
function table(rows: number[][], me: number, team: boolean) {
  const mine = worth(rows[me]); let v = mine >= 100 ? 1000 : mine;
  rows.forEach((r, i) => { if (i === me) return; const w = worth(r), near = ((i - me + rows.length) % rows.length) === 1 ? 1.15 : 1, friend = team && i === mateOf(me); v += (friend ? .5 : -.62 * near) * (w >= 100 ? 60 : w * w / 20 + w * .2); }); return v;
}
/** 没见过的牌里各种动物还剩几张 */
export function unseen(v: View) { const c = new Map(poolOf(v.opts).map(k => [k, COPIES])); for (const x of [...v.rows.flat(), ...(v.held === null ? [] : [v.held])]) c.set(kindOf(x), c.get(kindOf(x))! - 1); return c; }
/** 刚被放回某一摞顶上、之后没人翻过的牌，大家都看见了 */
export function knownTop(v: View): (number | null)[] {
  const top: (number | null)[] = [null, null];
  for (const { b } of v.log) switch (b.t) { case "deal": top[0] = top[1] = null; break; case "back": top[b.deck] = b.card; break; case "draw": case "guess": top[b.deck] = null; break; case "trade": top[b.deck] = null; break; case "refill": top[b.to] = null; break; }
  return top;
}


/** 用本事的每一种办法，和用完以后的桌面 */
function plans(rows: number[][], played: number, me: number, v: View): { m: Move; rows: number[][] }[] {
  const out: { m: Move; rows: number[][] }[] = [], put = (m: Move, f: (r: number[][]) => void) => { const r = rows.map(x => [...x]); f(r); out.push({ m, rows: r }); }, deck = v.decks[0] <= v.decks[1] ? 0 : 1;
  switch (kindOf(played)) {
    case CROC: rows.forEach((r, i) => r.forEach((c, j) => { if (c !== played) put({ type: "BITE", card: c, deck }, x => { x[i].splice(j, 1); }); })); break;
    case MANTIS: rows[me].forEach((c, j) => put({ type: "BITE", card: c, deck }, x => { x[me].splice(j, 1); })); break;
    case CRAB: rows.forEach((r, i) => r.forEach((c, j) => { for (let to = 0; to < r.length; to++) if (to !== j) put({ type: "SHIFT", card: c, to }, x => { x[i].splice(j, 1); x[i].splice(to, 0, c); }); })); break;
    case MONKEY: { const a = rows[me].indexOf(played); if (a >= 0) rows.forEach((r, i) => r.forEach((c, j) => { if (c !== played) put({ type: "SWAP", card: c }, x => { x[me][a] = c; x[i][j] = played; }); })); break; }
    // 换来什么不知道，当成拿走一张、位置断开
    case PEACOCK: rows.forEach((r, i) => r.forEach((c, j) => { const top = knownTop(v)[deck]; put({ type: "TRADE", card: c, deck }, x => { if (top !== null) x[i][j] = top; else x[i].splice(j, 1, -8); }); })); break;
  }
  return out;
}
/** 成双的变色龙会一起走 */
const tidy = (rows: number[][]) => rows.map(r => r.filter(c => kindOf(c) === 7).length > 1 ? r.filter(c => kindOf(c) !== 7) : r);
function after(rows: number[][], played: number, me: number, v: View) {
  rows = tidy(rows); const team = v.opts.team, base = table(rows, me, team); if (!usable({ rows, active: me, played, left: v.decks[0] + v.decks[1] })) return base;
  if (kindOf(played) === HERMIT) return base + 3; if (kindOf(played) === PARROT) return base + 1.2; let best = kindOf(played) === MANTIS ? -1e9 : base; for (const p of plans(rows, played, me, v)) best = Math.max(best, table(tidy(p.rows), me, team)); return best;
}
/** 电脑出手。只用桌上看得见的和大家都看见放回去的牌 */
export function choose(v: View, me: number, rng: Rng): Move {
  const team = v.opts.team, top = knownTop(v), bigger = v.decks[0] === v.decks[1] ? rng(2) : v.decks[0] > v.decks[1] ? 0 : 1, open = (d: number) => v.decks[d] ? d : 1 - d;
  const laid = (c: number, side: "l" | "r") => v.rows.map((r, i) => i !== me ? r : side === "l" ? [c, ...r] : [...r, c]), best = (c: number) => { const l = after(laid(c, "l"), c, me, v), r = after(laid(c, "r"), c, me, v); return { side: (l > r ? "l" : l < r ? "r" : rng(2) ? "l" : "r") as "l" | "r", v: Math.max(l, r) }; };
  /** 随便翻一张，平均值多少 */
  const blind = () => { let sum = 0, n = 0; for (const [k, m] of unseen(v)) if (m > 0) { sum += best(k * COPIES).v * m; n += m; } return n ? sum / n : 0; };
  switch (v.step) {
    case "draw": { const d = [0, 1].filter(i => v.decks[i] > 0), known = d.filter(i => top[i] !== null); if (d.length === 2 && known.length === 1) { const g = best(top[known[0]]!).v > blind(); return { type: "DRAW", deck: g ? known[0] : 1 - known[0] }; } return { type: "DRAW", deck: open(bigger) }; }
    case "choose": case "place": {
      const b = best(v.held!); if (canBack({ step: v.step, left: v.decks[0] + v.decks[1] })) { // 放回哪一摞，就改翻另一摞
        const other = [0, 1].map(d => { const t = top[1 - d]; return t !== null ? best(t).v : blind(); }), d = other[0] > other[1] ? 0 : other[0] < other[1] ? 1 : rng(2); if (other[d] > b.v + .4) return { type: "BACK", deck: d };
      }
      return { type: "KEEP", side: b.side };
    }
    case "power": {
      const c = v.played!, k = kindOf(c); if (k === HERMIT) return { type: "AGAIN" };
      if (k === PARROT) {
        for (const d of [0, 1]) if (top[d] !== null && v.decks[d] && best(top[d]!).v > table(v.rows, me, team)) return { type: "GUESS", kind: kindOf(top[d]!), deck: d };
        const d = [0, 1].find(i => v.decks[i] && top[i] === null) ?? open(bigger), odds = [...unseen(v)].filter(([x]) => !isWild(x)).map(([x, n]) => [x, n + (n ? rng(100) / 80 : 0)] as const).sort((a, b) => b[1] - a[1]); return { type: "GUESS", kind: odds[0][0], deck: d };
      }
      const now = k === MANTIS ? -1e9 : table(v.rows, me, team) + .15; let pick: Move | null = null, high = now; for (const p of plans(v.rows, c, me, v)) { const x = table(tidy(p.rows), me, team) + rng(100) / 1000; if (x > high) { high = x; pick = p.m; } } return pick ?? { type: "SKIP" };
    }
    case "put": { // 下家用得上的牌，压到大家不容易翻的那摞也没用，随手放
      return { type: "PUT", deck: rng(2) }; }
    case "pair": return { type: "PAIR", deck: v.decks[0] <= v.decks[1] ? 0 : 1 };
    default: throw Error("现在不用出手");
  }
}

