// 样张用的单机牌局：发牌、跟牌、赢墩、任务判定、电脑出牌。只为演示，不是正式规则代码。
const suit = c => c[0], rank = c => +c[1], sub = c => c[0] === 's';
const DECK = [...'pygb'].flatMap(s => [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => s + n)).concat(['s1', 's2', 's3', 's4']);
const rng = s => () => ((s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 | 0) >>> 0) / 2 ** 32;
const wins = (t, p) => t.filter(x => x.w === p), hasSub = x => x.c.some(q => sub(q[1])), sum = x => x.c.reduce((a, q) => a + rank(q[1]), 0), took = (t, p) => wins(t, p).flatMap(x => x.c.map(q => q[1])), wc = x => x.c.find(q => q[0] === x.w)[1];
const later = (ok, end) => ok ? 1 : end ? -1 : 0;
// [图示, 短句, 全文, 判定(已完成的墩, 座位, 是否打完, 总墩数)]
const TASK = {
  b4: [['b4'], '收蓝 4', '你赢的墩里要有蓝 4', (t, p) => { const x = t.find(x => x.c.some(q => q[1] === 'b4')); return x ? x.w === p ? 1 : -1 : 0; }],
  w5: [['*5', '>'], '用 5 赢', '用任意颜色的 5 赢一墩', (t, p, e) => later(wins(t, p).some(x => rank(wc(x)) === 5), e)],
  w7: [['*7', '<', '*5'], '用 7 收 5', '用 7 赢一墩，并且那一墩里有 5', (t, p, e) => later(wins(t, p).some(x => rank(wc(x)) === 7 && x.c.some(q => rank(q[1]) === 5)), e)],
  n9: [['*9', '*9'], '正好两张 9', '打完时，你正好收到两张 9', (t, p, e) => { const n = took(t, p).filter(c => rank(c) === 9).length, all = t.flatMap(x => x.c).filter(q => rank(q[1]) === 9).length; return n > 2 ? -1 : n === 2 && (e || all === 4) ? 1 : e || n + 4 - all < 2 ? -1 : 0; }],
  p5: [['p', 'p', 'p', 'p', 'p'], '至少五张粉', '打完前，你至少收到五张粉牌', (t, p) => { const n = took(t, p).filter(c => c[0] === 'p').length, all = t.flatMap(x => x.c).filter(q => q[1][0] === 'p').length; return n >= 5 ? 1 : n + 9 - all < 5 ? -1 : 0; }],
  g2: [['g2', '|'], '最后收绿 2', '最后一墩由你赢，并且里面有绿 2', (t, p, e) => { const i = t.findIndex(x => x.c.some(q => q[1] === 'g2')); return i < 0 ? 0 : e && i === t.length - 1 && t[i].w === p ? 1 : -1; }],
  w2: [['*2', '>'], '用 2 赢', '用任意颜色的 2 赢一墩', (t, p, e) => later(wins(t, p).some(x => rank(wc(x)) === 2), e)],
  s31: [['+31'], '点数过 31', '赢一墩，点数加起来大于 31，里面没有潜艇', (t, p, e) => later(wins(t, p).some(x => !hasSub(x) && sum(x) > 31), e)],
  few: [['-'], '赢得最少', '打完时，你赢的墩数比每个人都少', (t, p, e, n) => { if (!e) return 0; const m = wins(t, p).length; return [...Array(n)].every((_, i) => i === p || wins(t, i).length > m) ? 1 : -1; }],
  run2: [['2x'], '只连赢两墩', '整局正好赢两墩，而且连着', (t, p, e) => { const w = t.map((x, i) => x.w === p ? i : -1).filter(i => i >= 0); return w.length > 2 || (w.length === 2 && w[1] !== w[0] + 1) ? -1 : e ? w.length === 2 ? 1 : -1 : 0; }],
};
const legal = (hand, trick) => { if (!trick.length) return hand; const s = hand.filter(c => suit(c) === suit(trick[0][1])); return s.length ? s : hand; };
const best = trick => trick.reduce((a, b) => sub(b[1]) === sub(a[1]) ? (suit(b[1]) === suit(a[1]) && rank(b[1]) > rank(a[1]) ? b : a) : sub(b[1]) ? b : a);
function deal(n, seed) { const r = rng(seed), d = [...DECK]; for (let i = d.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [d[i], d[j]] = [d[j], d[i]]; } const h = [...Array(n)].map(() => []); d.forEach((c, i) => h[i % n].push(c)); const o = 'pygbs'; h.forEach(x => x.sort((a, b) => o.indexOf(a[0]) - o.indexOf(b[0]) || a[1] - b[1])); const cap = h.findIndex(x => x.includes('s4')); return { n, hands: h, cap, turn: cap, trick: [], done: [], total: Math.floor(40 / n) }; }
function play(g, c) { g.hands[g.turn] = g.hands[g.turn].filter(x => x !== c); g.trick.push([g.turn, c]); if (g.trick.length < g.n) { g.turn = (g.turn + 1) % g.n; return null; } const w = best(g.trick)[0], x = { w, c: g.trick }; g.done.push(x); g.trick = []; g.turn = w; return x; }
const over = g => g.done.length === g.total;
const verdict = (g, tasks) => tasks.map(([p, k]) => TASK[k][3](g.done, p, over(g), g.n));
const clone = g => ({ ...g, hands: [...g.hands], trick: [...g.trick], done: [...g.done] });
// 电脑能看到所有牌（样张专用），随机打完很多遍，挑任务完成最多的那张
function think(g, tasks, r, reps = 24) { const L = legal(g.hands[g.turn], g.trick); if (L.length === 1) return L[0]; let top = -1, pick = L[0]; for (const c of L) { let s = 0; for (let i = 0; i < reps; i++) { const q = clone(g); play(q, c); while (!over(q)) { const l = legal(q.hands[q.turn], q.trick); play(q, l[r() * l.length | 0]); } const v = verdict(q, tasks).filter(x => x > 0).length; s += v * v; } if (s > top) top = s, pick = c; } return pick; }
if (typeof module !== 'undefined') module.exports = { deal, play, over, think, verdict, rng, TASK, legal };
