import { aimOf, birdPath, birdStep, CLOCK, DECK, dialAt, doomed, has, rankOf, SECTORS, suitOf, whyNotAt, whyNotCard, whyNotUp, worldOf, type Card, type Clock, type Move, type Rng, type View } from "./engine.ts";

const mod = (a: number) => ((a % SECTORS) + SECTORS) % SECTORS;
const twins = new Map<Clock, boolean>();
/** 有两个「最小」的钟 */
const twin = (c: Clock) => { let x = twins.get(c); if (x === undefined) twins.set(c, x = c.rules.flat().filter(r => r.k === "ext" && !r.hi && !r.suit).length === 2); return x; };
/** 一副摆法离过关还差多少，0 是过了。只给电脑找牌用；真正的判定在 engine.ts 的 judge。
 *  rank/at/sun 是每张要打出的牌；first 是每个时段最早那张（还没有就 -1）。 */
export function distance(c: Clock, wrap: boolean, span: boolean, rank: number[], at: number[], sun: boolean[], first: number[], start: number, rot: number) {
  const cnt = [0, 0, 0, 0, 0, 0], sum = [0, 0, 0, 0, 0, 0], suns = [0, 0, 0, 0, 0, 0], hi = [0, 0, 0, 0, 0, 0], lo = [99, 99, 99, 99, 99, 99], n = rank.length; let bad = 0;
  for (let i = 0; i < n; i++) cnt[at[i]]++;
  const val = wrap ? rank.map((v, i) => v >= 10 && cnt[at[i]] > 1 ? v - 10 : v) : rank;
  for (let i = 0; i < n; i++) { const a = at[i]; sum[a] += val[i]; if (sun[i]) suns[a]++; if (val[i] > hi[a]) hi[a] = val[i]; if (val[i] < lo[a]) lo[a] = val[i]; }
  const v = c.diff ? sum.map((s, i) => cnt[i] === 2 ? hi[i] - lo[i] : cnt[i] ? 6 : 0) : sum;
  for (let i = 0; i < SECTORS; i++) { if (!cnt[i]) bad += 6; if (!c.uncapped && sum[i] > 24) bad += 2 + (sum[i] - 24) * .5; if (c.two && cnt[i] !== 2) bad += 4 * Math.abs(cnt[i] - 2); }
  const run = (s: number) => { let b = 0; for (let k = 1; k < SECTORS; k++) { const d = v[mod(s + k)] - v[mod(s + k - 1)], need = c.step ?? 0; if (d < 0) b += 1.5 - d * .5; else if (d < need) b += 1 + (need - d) * .5; } return b; };
  let rise = run(start); if (rise && !c.printed) for (let s = 0; s < SECTORS; s++) rise = Math.min(rise, run(s) + .8);
  bad += rise;
  const W = (d: number) => worldOf(d, rot);
  if (c.gap) { const g = Math.abs(v[W(c.gap[0])] - v[W(c.gap[1])]); if (g < c.gap[2]) bad += 1 + (c.gap[2] - g) * .5; }
  if (c.same) for (const [a, b] of c.same) { const g = Math.abs(v[W(a)] - v[W(b)]); if (g) bad += 1 + g * .5; }
  const wide = Math.max(...v) - Math.min(...v); if (c.spread !== undefined && wide > c.spread) bad += 1 + (wide - c.spread) * .5; if (span && wide > 12) bad += 1 + (wide - 12) * .4;
  if (c.second !== undefined) { const s = W(c.second), f = first.map((x, i) => x < 0 ? -1 : wrap && x >= 10 && cnt[i] > 1 ? x - 10 : x); let top = -1; for (let k = 0; k < SECTORS; k++) { const x = f[mod(s + k)]; if (x < 0) continue; if (x < top) bad += 2 + (top - x) * .4; else top = x; } }
  let mins = 0; for (let d = 0; d < SECTORS; d++) for (const r of c.rules[d]) {
    const a = W(d);
    if (r.k === "n") bad += Math.abs(cnt[a] - r.n) * 4;
    else if (r.k === "mix") bad += (Math.abs(suns[a] - r.s) + Math.abs(cnt[a] - suns[a] - r.m)) * 3;
    else if (r.k === "sum") { if (sum[a] < r.lo) bad += 1 + (r.lo - sum[a]) * .5; else if (sum[a] > r.hi) bad += 1 + (sum[a] - r.hi) * .5; }
    else if (r.k === "near") { let best = 99; for (const s of sum) best = Math.min(best, Math.abs(s - r.t)); const g = Math.abs(sum[a] - r.t) - best; if (g) bad += 1 + g * .5; }
    else if (r.k === "ban") { for (let i = 0; i < n; i++) if (at[i] === a && r.v.includes(val[i])) bad += 5; }
    else if (r.k === "ext") {
      const same = (i: number) => !r.suit || sun[i] === (r.suit === "S"); let best = r.hi ? -1 : 99, mine = best, low2 = 99;
      for (let i = 0; i < n; i++) if (same(i)) { if (r.hi ? val[i] > best : val[i] < best) { low2 = best; best = val[i]; } else if (val[i] < low2) low2 = val[i]; if (at[i] === a && (r.hi ? val[i] > mine : val[i] < mine)) mine = val[i]; }
      if (!r.hi && !r.suit && twin(c)) { mins += mine; if (!cnt[a]) bad += 2; else if (mine > low2) bad += 1 + (mine - low2) * .6; else if (mins < 0) bad++; }
      else if (mine !== best) bad += 1.5 + Math.min(12, Math.abs(best - mine)) * .6;
    }
  }
  if (twin(c)) { const s = [...val].sort((a, b) => a - b); if (mins < 90 && mins !== s[0] + s[1]) bad += 1; }
  return bad;
}

/** 多相信别人守着习惯放牌，自己多守着习惯。电脑互打几百局试出来的 */
const BELIEF = .12, HABIT = .03;
/** 不说话时大家默认的习惯：每个时段先放的那张，点数大约是目标的一半 */
export function habit(v: View): (number | null)[] {
  const c = CLOCK[v.clock], plan = v.plan.some(x => x !== null) ? v.plan : aimOf(v.clock, v.pointer); if (c.diff || !plan) return [null, null, null, null, null, null];
  return [0, 1, 2, 3, 4, 5].map(at => { const d = dialAt(at, v.rot), t = plan[d], r = c.rules[d], n = r.reduce((a, x) => x.k === "n" ? x.n : x.k === "mix" ? x.s + x.m : a, 2); return t === null ? null : Math.min(12, Math.max(1, t / n)); });
}
/** 照自己看得到的想一遍：没见过的点数随机猜，再调整到大家都能过的样子，看我的牌多半落在哪。 */
function think(v: View, rng: Rng, samples: number, steps: number, mine: Card[]) {
  const c = CLOCK[v.clock], wrap = has(v, "wrap"), span = has(v, "span"), rnd = () => rng(1 << 20) / (1 << 20), votes = new Map<string, number>(), known = new Set<Card>(mine);
  if (v.held?.v) known.add(v.held.suit + v.held.v); for (const p of v.placed) if (p.v !== null) known.add(p.suit + p.v);
  const allowed = [0, 1, 2, 3, 4, 5].filter(d => !c.rules[d].some(r => r.k === "no") || c.rules.flat().some(r => r.k === "spin")).map(d => worldOf(d, v.rot));
  const usual = habit(v); let quality = 0;
  for (let t = 0; t < samples; t++) {
    const pool: Record<string, number[]> = { S: [], M: [] }; for (const x of DECK) if (!known.has(x)) pool[suitOf(x)].push(rankOf(x)); for (const l of Object.values(pool)) for (let i = l.length - 1; i > 0; i--) { const j = rng(i + 1); [l[i], l[j]] = [l[j], l[i]]; }
    const rank: number[] = [], at: number[] = [], sun: boolean[] = [], fixed: boolean[] = [], guess: number[] = [], add = (s: string, val: number | null, where: number | null, hidden = val === null) => { if (hidden) guess.push(rank.length); rank.push(val ?? pool[s].pop()!); sun.push(s === "S"); fixed.push(where !== null); at.push(where ?? allowed[rng(allowed.length)]); };
    for (const p of v.placed) add(p.suit, p.v, p.at); const from = rank.length; for (const x of mine) add(suitOf(x), rankOf(x), null);
    if (v.held && !(v.held.v && mine.includes(v.held.suit + v.held.v))) add(v.held.suit, v.held.v, null);
    const me = v.hand ? v.backs.findIndex((_, i) => v.wait.includes(i) && i === seatOf(v)) : -1; v.backs.forEach((b, i) => { if (i !== me) for (const s of b) add(s, null, null); }); v.spare.forEach(b => b.forEach(s => add(s, null, null)));
    const n = rank.length, free = Array.from({ length: n }, (_, i) => i).filter(i => !fixed[i]), buried = guess.filter(i => fixed[i]), first = [-1, -1, -1, -1, -1, -1]; for (let i = v.placed.length - 1; i >= 0; i--) first[at[i]] = i;
    const cost = () => { let b = distance(c, wrap, span, rank, at, sun, first.map(i => i < 0 ? -1 : rank[i]), v.pointer, v.rot); for (const i of buried) { const h = usual[at[i]]; if (h !== null) b += Math.abs(rank[i] - h) * (first[at[i]] === i ? BELIEF : BELIEF * .4); } return b; };
    let now = cost(), heat = 3; for (let i = 0; i < steps; i++, heat *= .985) {
      if (buried.length && rnd() < .3) {
        const a = buried[rng(buried.length)], q = guess.filter(i => sun[i] === sun[a] && i !== a), extra = pool[sun[a] ? "S" : "M"], k = rng(q.length + extra.length || 1);
        if (k < q.length) { const b = q[k]; [rank[a], rank[b]] = [rank[b], rank[a]]; const next = cost(); if (next <= now || rnd() < Math.exp((now - next) / heat)) now = next; else [rank[a], rank[b]] = [rank[b], rank[a]]; }
        else if (extra.length) { const j = k - q.length, old = rank[a]; rank[a] = extra[j]; extra[j] = old; const next = cost(); if (next <= now || rnd() < Math.exp((now - next) / heat)) now = next; else { extra[j] = rank[a]; rank[a] = old; } }
      } else if (free.length > 1 && rnd() < .4) { const a = free[rng(free.length)], b = free[rng(free.length)]; [at[a], at[b]] = [at[b], at[a]]; const next = cost(); if (next <= now || rnd() < Math.exp((now - next) / heat)) now = next; else [at[a], at[b]] = [at[b], at[a]]; }
      else if (free.length) { const a = free[rng(free.length)], old = at[a]; at[a] = allowed[rng(allowed.length)]; const next = cost(); if (next <= now || rnd() < Math.exp((now - next) / heat)) now = next; else at[a] = old; }
    }
    const w = Math.exp(-Math.max(0, now) * .7); quality += w; mine.forEach((x, i) => { const k = x + ":" + at[from + i]; votes.set(k, (votes.get(k) ?? 0) + w); });
  }
  return { votes, quality: quality / samples };
}
/** 视图里没有座位号：手牌张数和花色对得上的、轮到的那个就是我 */
const seatOf = (v: View) => (v as View & { me?: number }).me ?? v.wait[0];

export interface Think { move: Move; sure: number }
export function botMove(view: View, me: number, rng: Rng, samples = 24, steps = 260): Think | null {
  const v = Object.assign(view, { me }); if (!v.wait.includes(me)) return null;
  if (v.step === "talk") return { move: { type: "LOOK" }, sure: 1 };
  const spots = [0, 1, 2, 3, 4, 5].filter(at => !whyNotAt(v, at)); if (!spots.length) return null;
  const c = CLOCK[v.clock], cost = (card: Card | null, at: number, suit?: "S" | "M") => {
    let bad = doomed(v, card, at, suit).length * 3; const d = dialAt(at, v.rot);
    // 沙影雀：离指针近的时候，先别往会赶它过去的地方放
    if (v.bird !== null) { const step = birdStep(v, at), to = birdPath(v.bird, step, v.pointer).path.at(-1) ?? v.bird, left = v.backs.flat().length + v.spare.flat().length, gap = mod(to - v.pointer); if (left > 1 && (c.bird?.cross ?? "last") === "never") { const safe = [0, 1, 2, 3, 4, 5].filter(x => { const s = birdStep({ ...v, bird: to }, x); return !birdPath(to, s, v.pointer).cross; }).length; bad += (6 - safe) * .12; } else if (left === 2 && !c.bird && gap < 4) bad += .4; }
    if (c.rules[d].some(r => r.k === "nth" && (r.at === "last" ? false : r.at.some(n => n > v.placed.length + 1)))) bad += c.two ? .6 : .1; return bad;
  };
  if (v.held) {
    const card = v.held.v ? v.held.suit + v.held.v : null; let best = spots[0], top = -1e9;
    if (card) { const { votes } = think(v, rng, samples, steps, [card]); for (const at of spots) { const s = (votes.get(card + ":" + at) ?? 0) / samples - cost(card, at); if (s > top) { top = s; best = at; } } }
    else for (const at of spots) { const s = -v.placed.filter(p => p.at === at).length * .5 - cost(null, at, v.held.suit) + rng(100) / 1000; if (s > top) { top = s; best = at; } }
    return { move: { type: "DROP", at: best }, sure: .5 };
  }
  const hand = v.hand!, mayUp = !whyNotUp(v as never), playable = hand.filter(x => !whyNotCard(v, hand, x)); if (!playable.length) return null;
  const { votes, quality } = think(v, rng, samples, steps, hand), usual = habit(v); let best: { card: Card; at: number } = { card: playable[0], at: spots[0] }, top = -1e9;
  for (const card of playable) for (const at of spots) { const s = (votes.get(card + ":" + at) ?? 0) / samples / Math.max(quality, .001) - cost(card, at) - (usual[at] !== null && !v.placed.some(p => p.at === at) ? Math.abs(rankOf(card) - usual[at]) * HABIT : 0); if (s > top) { top = s; best = { card, at }; } }
  const left = v.backs.flat().length + v.spare.flat().length, up = mayUp && (Math.abs(rankOf(best.card) - (usual[best.at] ?? 6)) > 2.2 || left <= 5);
  return { move: has(v, "pass") ? { type: "GIVE", card: best.card, up: mayUp } : { type: "PLAY", card: best.card, at: best.at, up }, sure: top };
}
