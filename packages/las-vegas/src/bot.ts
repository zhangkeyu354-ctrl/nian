import { apply, canReroll, cash, choiceOpen, closed, counts, FIFTY, GRAY, has, otherTiles, pairs, places, ranked, sorted, standing, tileOf, waiting, weigh, worthAtDeal, BOX, type Die, type Move, type OneDie, type State } from "./engine.ts";

/** 一颗的事：从手里挑一颗小的放到某家，或者收回一颗。 */
function ones(s: State, seat: number): OneDie[] {
  const out: OneDie[] = [], hand = s.players[seat].dice, pick = [hand.find(d => !d.big), hand.find(d => d.big)].filter((d): d is Die => !!d);
  s.casinos.forEach((c, at) => { if (at > 5 || closed(s, at)) return; for (const d of pick) out.push({ add: { die: d.id, at } }); const own = c.dice.filter(d => d.o === seat && !d.black); for (const d of [own.find(x => !x.big), own.find(x => x.big)]) if (d) out.push({ take: { die: d.id, at } }); });
  return out;
}
/** 这个座位现在能走的步子。组合太多的只列有代表性的几种；电脑、测试和代打都用它。 */
export function moves(s: State, seat: number): Move[] {
  if (!waiting(s).includes(seat)) return []; if (s.phase === "rest") return [{ type: "READY" }];
  const p = s.players[seat], own = (at: number) => s.casinos[at].dice.filter(d => d.o === seat && !d.black), open = s.casinos.flatMap((_, at) => at < 6 && !closed(s, at) ? [at] : []), backs = (): Move[] => s.casinos.flatMap((_, at): Move[] => { const l = own(at); return l.length ? [{ type: "BACK", at, dice: l.map(d => d.id) }, ...(l.length > 1 ? [{ type: "BACK" as const, at, dice: [l[0].id] }] : [])] : []; });
  const a = s.ask; if (!a) {
    if (s.phase === "turn") {
      const l: Move[] = [{ type: "ROLL" }]; if (s.board.power === seat) for (const d of [p.dice.find(x => x.big), p.dice.find(x => !x.big)]) if (d) for (const at of open) l.push({ type: "MANUAL", die: d.id, at });
      if (p.card === 3) { l.push({ type: "SKIP" }); s.casinos.forEach((_, at) => { const d = own(at)[0]; if (d) l.push({ type: "SKIP", die: d.id }); }); } if (p.card === 1) l.push(...backs()); return l;
    }
    const l: Move[] = places(s).map(x => ({ type: "PLACE" as const, ...x })); for (const face of pairs(s)) for (const at of open) if (at !== s.second) l.push({ type: "PAIR", face, at });
    if (canReroll(s)) l.push({ type: "REROLL" }); if (!places(s).length || s.opts.edition === "royale" && p.chips > 0 && s.second === null) l.push({ type: "PASS" }); return l;
  }
  const no: Move = { type: "NO" };
  switch (a.k) {
    case "punch": return [1, 2, 3].map(n => ({ type: "PUNCH", n })); case "guess": return [1, 2, 3].map(n => ({ type: "GUESS", n }));
    case "fifty": return [{ type: "FIFTY", go: "stop" }, { type: "FIFTY", go: "high" }, { type: "FIFTY", go: "low" }];
    case "sign": return [no, ...[0, 1, 2, 3, 4, 5].filter(at => at !== a.at && at !== s.board.sign.at).map((at): Move => ({ type: "SIGN", at }))];
    case "block": return s.board.groups.flatMap((n, group) => n && s.board.groups.indexOf(n) === group ? open.map((at): Move => ({ type: "BLOCK", group, at })) : []);
    case "gray": { const f = open.filter(at => s.casinos[at].dice.some(d => d.o === GRAY)), l: Move[] = [no]; for (const x of f) { for (const slot of [0, 1]) if (s.board.slots[slot]) l.push({ type: "GRAY", from: x, slot }); } if (s.board.slots[2] && f.length) for (const o of ones(s, seat)) l.push({ type: "GRAY", from: f[(("add" in o ? o.add.at : o.take.at) + 1) % f.length], slot: 2, one: o }); return l; }
    case "double": { const l = own(a.at); return [no, ...l.map((_, i): Move => ({ type: "DOUBLE", dice: l.slice(0, i + 1).map(d => d.id) }))]; }
    case "nice": return [no, ...a.dice.map((die): Move => ({ type: "NICE", die }))];
    case "choice": { const l: Move[] = []; ([0, 1] as const).forEach(pick => { const f = a.dice[pick]; if (!choiceOpen(s, f) || pick && f === a.dice[0]) return; if (f < 4) l.push({ type: "CHOICE", pick }); else if (f === 4) otherTiles(s, a.at).forEach(t => l.push({ type: "CHOICE", pick, at: t.at })); else if (f === 5) ones(s, seat).forEach(one => l.push({ type: "CHOICE", pick, one })); else { const d = p.dice.find(x => !x.big && x.o === seat) ?? p.dice.find(x => x.o === seat); if (d) l.push({ type: "CHOICE", pick, die: d.id }); } }); return l.length ? l : [no]; }
    case "prime": { const [x, y] = a.dice.map(f => !closed(s, f - 1)); return ([[false, false], [true, false], [false, true], [true, true]] as [boolean, boolean][]).filter(u => (!u[0] || x) && (!u[1] || y)).map(use => ({ type: "PRIME", use })); }
    case "split": return [[6], [0], [2, 2], [6, 0], [6, 0, 0], [2, 0, 0]].map(l => ({ type: "SPLIT", a: l.filter(v => BOX.includes(v)) })); case "box": return [{ type: "BOX", pick: 0 }, { type: "BOX", pick: 1 }];
    case "kick": return [no, ...counts(s.casinos[a.at].dice.filter(d => !d.kick)).map(({ o }): Move => { const l = s.casinos[a.at].dice.filter(d => d.o === o && !d.kick); return { type: "KICK", die: (l.find(d => d.big) ?? l[0]).id }; })];
    case "after": return [no, ...(p.card === 1 ? backs() : p.card === 2 ? [{ type: "TWO" } as Move] : p.card === 9 ? p.dice.map((_, i): Move => ({ type: "MORE", dice: p.dice.slice(0, i + 1).map(d => d.id) })) : p.card === 10 ? s.casinos.map((_, at): Move => ({ type: "EARLY", at })) : [])];
    case "early": case "third": case "swap": return [no, { type: "YES" }]; case "put": return s.casinos.map((_, at) => ({ type: "YES", at })); case "tie": return [no, ...a.at.map((at): Move => ({ type: "YES", at }))];
    case "take": return [...new Set(s.casinos[a.at].notes)].map(value => ({ type: "YES", value }));
  }
}
/** 这个局面对每个人大概值多少钱。还没放完时，领先的优势要打折。 */
function worth(s: State, bills: number[]): number[] {
  const b = s.board, out = s.players.map((p, i) => cash(p) + (p.hid ? bills[i] : 0) + p.chips * 1.15 + (has(s, "bonus") ? 5 * p.mark : 0)); if (s.phase === "rest" || s.phase === "over") return out;
  const hands = s.players.map(p => weigh(p.dice)), all = hands.reduce((x, y) => x + y, 0), pool = s.casinos.reduce((x, c) => x + c.notes.reduce((y, v) => y + worthAtDeal(v), 0), 0), rate = Math.min(2.4, pool / (s.n * 9 + 3)) * .72;
  s.casinos.forEach((c, at) => {
    const { order } = ranked(s, at), notes = sorted(c.notes).map(worthAtDeal), full = counts(c.dice);
    order.forEach((x, i) => { if (x.o < 0) return; const v = notes[i] ?? 0, gap = x.w - (full.find(y => y.w < x.w)?.w ?? 0), foe = all - hands[x.o], risk = Math.min(.75, foe * .075 / Math.max(1, gap * .8)); const next = notes[i + 1] ?? 0; out[x.o] += v * (1 - risk) + next * risk * .5; });
    // 平手的人还有手牌就还能翻身
    for (const x of full) if (x.o >= 0 && !order.some(y => y.o === x.o) && hands[x.o]) out[x.o] += (notes[0] ?? 0) * .12;
  });
  hands.forEach((w, i) => { out[i] += w * rate; });
  if (b.five !== null) out[b.five] += 10; if (b.power !== null) out[b.power] += Math.min(3, hands[b.power]); if (b.gold) out[b.gold.o] += 4; b.nice.forEach((d, i) => { if (d) out[d.o] += [1, 2, 3, 4, 5, 6][i] * .65; });
  const c1 = tileOf(s, "C1"); if (c1 && b.five === null) s.players.forEach((_, i) => { const w = weigh(s.casinos[c1.at].dice.filter(d => d.o === i)); if (w + hands[i] >= 5) out[i] += [0, .6, 1.6, 3.2, 5.5][Math.min(4, w)]; });
  const c2 = tileOf(s, "C2"); if (c2) { const w = s.players.map((_, i) => weigh(s.casinos[c2.at].dice.filter(d => d.o === i))), low = Math.min(...w); w.forEach((x, i) => { if (x === low) out[i] -= hands[i] ? 2.4 : 4.6; }); }
  const g1 = tileOf(s, "G1"); if (g1) { const o = ranked(s, g1.at).order[0]?.o; if (o !== undefined && o >= 0) out[o] += 3; } const b1 = tileOf(s, "B1"); if (b1) { const o = ranked(s, b1.at).order[0]?.o; if (o !== undefined && o >= 0) out[o] += 1.5; }
  const dd = counts(b.double); dd.forEach((x, i) => { if (!dd.some(y => y !== x && y.w === x.w)) out[x.o] += ([6, 3][i] ?? 0) * .7; }); return out;
}
const view = (s: State, seat: number, bills: number[]) => { const w = worth(s, bills); return w[seat] - .35 * (w.reduce((a, b) => a + b, 0) - w[seat]) / Math.max(1, s.n - 1); };
/** 猜大小：掷出 sum 之后，猜对的机会。 */
const odds = (sum: number, high: boolean) => { let n = 0; for (let a = 1; a < 7; a++) for (let b = 1; b < 7; b++) if (high ? a + b > sum : a + b < sum) n++; return n / 36; };
export function botMove(s: State, seat: number, rnd: (n: number) => number = n => Math.floor(Math.random() * n)): Move | null {
  const list = moves(s, seat), a = s.ask; if (list.length < 2) return list[0] ?? null; const p = s.players[seat], bills = s.players.map(q => (q.hid ?? 0) * 6);
  if (a?.k === "fifty") { const high = odds(a.sum, true), low = odds(a.sum, false), best = Math.max(high, low), v = (i: number) => (FIFTY[i].cash ?? 0) + (FIFTY[i].chips ?? 0); return best * v(a.pos + 1) > v(a.pos) || !v(a.pos) ? { type: "FIFTY", go: high >= low ? "high" : "low" } : { type: "FIFTY", go: "stop" }; }
  if (a?.k === "punch") return { type: "PUNCH", n: [1, 2, 2, 3, 3, 3][rnd(6)] }; if (a?.k === "guess") return { type: "GUESS", n: [1, 2, 2, 3, 3, 3][rnd(6)] }; if (a?.k === "split" || a?.k === "box") return list[rnd(list.length)];
  if (a?.k === "swap") return a.value <= 4 && p.bonus !== a.value ? { type: "YES" } : { type: "NO" }; if (a?.k === "early") { const x = standing(s, a.at).order[0]; return x?.o === seat ? { type: "YES" } : { type: "NO" }; } if (a?.k === "after" && p.card === 2) return { type: "TWO" }; if (a?.k === "third") return { type: "YES" };
  if (s.phase === "turn") {
    const hand = weigh(p.dice); if (s.board.power !== seat && p.card !== 3 && p.card !== 1) return { type: "ROLL" }; if (p.card === 1 || p.card === 3) { const tied = s.casinos.findIndex((_, at) => ranked(s, at).ties.includes(seat)); if (tied >= 0 && (p.card === 1 || hand < 4)) { const l = s.casinos[tied].dice.filter(d => d.o === seat); return p.card === 1 ? l.length > 1 ? { type: "BACK", at: tied, dice: l.map(d => d.id) } : { type: "ROLL" } : { type: "SKIP", die: l[0].id }; } if (s.board.power !== seat) return { type: "ROLL" }; }
  }
  // 每一步都试走一遍，挑结果最好的
  // 跳过要花筹码。别人越少、手里骰子越少，越不值得一直跳着等，也免得大家干看着
  const stall = 1.5 + (weigh(p.dice) < 3 ? .9 : 0) + 2.4 * s.players.filter((q, i) => i !== seat && !q.dice.length).length / Math.max(1, s.n - 1);
  let top: Move = list[0], high = -1e9; const base = view(s, seat, bills);
  for (const m of list) {
    let v: number;
    if (m.type === "ROLL" || m.type === "REROLL") v = base + (m.type === "ROLL" ? .4 : 1);
    else if (m.type === "PASS") v = base - (places(s).length ? stall : 0) + .2;
    else { v = 0; const runs = 2; for (let k = 0; k < runs; k++) { const c = structuredClone(s); if (c.ask && "sizes" in c.ask) break; try { apply(c, seat, m, rnd); } catch { v = -1e9; break; } let extra = 0; if (c.ask?.seat === seat) extra = ({ fifty: 2.4, choice: 2.6, sign: 1.2, punch: 2.3, block: 1.2, gray: 2.4, double: 1.5, nice: 2 } as Record<string, number>)[c.ask.k] ?? .5; if (c.ask?.k === "guess") extra = 2; v += (view(c, seat, bills) + extra) / runs; } }
    v += rnd(100) / 1000; if (v > high) { high = v; top = m; }
  }
  return top;
}
/** 代打用的稳妥走法：保证合法。 */
export function safeMove(s: State, seat: number): Move | null { const l = moves(s, seat); return l.find(m => m.type === "NO") ?? l[0] ?? null; }
