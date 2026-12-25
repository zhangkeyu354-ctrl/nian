import { CARDS, face, has, isBase, sp, type Den, type Sp } from "./data.ts";
import { beeCards, cost, counted, dwellers, fits, freeSpots, HAND, isShrub, matches, score, slotsOf, type MolePlay, type Move, type Rng, type Tree, type View } from "./engine.ts";

const others = (v: View) => v.players.filter((_, i) => i !== v.actor).map(p => counted(p.trees));
const copy = (trees: Tree[]) => trees.map(t => ({ ...t, slots: { top: [...t.slots.top], left: [...t.slots.left], right: [...t.slots.right], bottom: [...t.slots.bottom] } }));
const value = (v: View, trees: Tree[]) => score(trees, v.players[v.actor].cave, others(v), v.players[v.actor].den ?? undefined).total;
function after(trees: Tree[], card: number, half: number, tree: number | null, sapling = false) {
  const t = copy(trees); if (sapling || isBase(card)) t.push({ card, sapling, slots: slotsOf() }); else t[tree!].slots[face(card, half).slot!].push({ card, half, turn: 0 }); return t;
}
/** 还没成形、但往后会涨分的牌，先给一点甜头 */
function promise(v: View, id: Sp, late: number) {
  const n = dwellers(v.players[v.actor].trees).filter(d => d.sp === id).length, early = 1 - late;
  const base: Partial<Record<Sp, number>> = { chanterelle: 9, flyagaric: 8, parasol: 6, pennybun: 6, carpenterbee: 2, hare: 3, chestnut: 5, beech: 4, linden: 2, oak: 2, wolf: 3, fallow: 3, roe: 3, marten: 3, squeaker: 3, gnat: 2, fireflies: 3, salamander: 3, toad: 2, birch: 3, douglas: 1, maple: 4, fir: 3, larch: 2, stonepine: 4, elder: 6, hazel: 5, blackthorn: 5, trumpet: 7, snowhare: 3, marmot: 4, gentian: 2, wildcat: 3, bison: 4, vulture: 3, sable: 5, palm: 3, digitalis: 3, sow: 3 };
  return (base[id] ?? (has(id, "bat") || has(id, "butterfly") ? 3 : 1)) * early * (n > 3 ? .5 : 1);
}
/** 手里一张牌留着值多少 */
function keep(v: View, card: number) { const p = v.players[v.actor], now = value(v, p.trees); return Math.max(...CARDS[card].faces.map((f, half) => { const trees = f.slot ? p.trees.flatMap((t, i) => fits(t, card, half) ? [i] : []) : [null]; return trees.length ? Math.max(...trees.slice(0, 6).map(t => value(v, after(p.trees, card, half, t)) - now)) + promise(v, f.sp, 0) - sp(f.sp).cost : promise(v, f.sp, 0); })); }

interface Plan { gain: number; move: Extract<Move, { type: "PLAY" }> }
function plans(v: View, rnd: Rng, hand = v.players[v.actor].hand!, trees = v.players[v.actor].trees): Plan[] {
  const now = value(v, trees), late = Math.min(1, v.winter * .35 + (v.deck < 40 ? .3 : 0)), worth = new Map(hand.map(c => [c, keep(v, c)])), out: Plan[] = [], room = trees.reduce((a, t) => a + Object.values(t.slots).filter(x => !x.length).length, 0);
  for (const card of hand) CARDS[card].faces.forEach((f, half) => {
    const spots = f.slot ? trees.flatMap((t, i) => fits(t, card, half) ? [i] : []) : [null], need = cost(card, half); if (!spots.length || hand.length - 1 < need) return;
    const rest = hand.filter(c => c !== card).sort((a, b) => worth.get(a)! - worth.get(b)!), same = rest.filter(c => matches(card, half, [c])), info = sp(f.sp);
    const ways = [rest.slice(0, need)]; if (need && info.bonus && same.length >= need) ways.push(same.slice(0, need));
    for (const pay of ways) {
      const ok = matches(card, half, pay); let extra = -pay.reduce((a, c) => a + 1 + Math.max(0, worth.get(c)!) * .35, 0) + promise(v, f.sp, late); const space = HAND - (hand.length - 1 - need);
      for (const a of [info.act, ...(ok ? info.bonus ?? [] : [])]) if (a) extra += a.k === "draw" ? 1.6 * Math.min(space, a.n) : a.k === "again" ? a.need && !dwellers(trees).some(d => has(d.sp, a.need!)) ? 0 : 5 : a.k === "free" ? 4 : a.k === "bear" ? v.clearing.length + need : a.k === "bees" ? beeCards(v.clearing).length : a.k === "stash" ? 2 : a.k === "pick" ? 2.5 : a.k === "vole" ? Math.min(4, hand.length - 1 - need) * 1.5 : a.k === "bats" ? 2 : a.k === "raccoon" ? Math.min(4, space) : a.k === "drawPer" ? 1.5 * Math.min(space, a.per === "shrub" ? trees.filter(isShrub).length : dwellers(trees).filter(d => a.per === "hare" ? d.sp === "hare" : has(d.sp, "deer")).length) : 1;
      if (!f.slot) extra += room < 4 ? 5 : room < 8 ? 2 : 0;
      for (const tree of spots) out.push({ gain: value(v, after(trees, card, half, tree)) - now + extra + rnd(100) / 200, move: { type: "PLAY", card, half, tree, pay } });
    }
  });
  if (hand.length) { const worst = [...hand].sort((a, b) => worth.get(a)! - worth.get(b)!)[0]; out.push({ gain: value(v, after(trees, worst, 0, null, true)) - now - 1.5 + (room < 3 ? 4 : 0), move: { type: "PLAY", card: worst, half: 0, tree: null, pay: [], sapling: true } }); }
  return out.sort((a, b) => b.gain - a.gain);
}
/** 电脑只看自己那份画面，不偷看牌堆和别人的手牌。 */
export function botMove(v: View, rnd: Rng): Move {
  const p = v.players[v.actor], hand = p.hand!, now = value(v, p.trees);
  if (v.ask) switch (v.ask.k) {
    case "free": { const best = freeSpots({ hand, trees: p.trees }, v.ask.icon, v.ask.only).map(x => ({ x, g: value(v, after(p.trees, x.card, x.half, x.tree)) - now })).sort((a, b) => b.g - a.g)[0]; return best && best.g >= 0 ? { type: "FREE", ...best.x } : { type: "SKIP" }; }
    case "gnat": { let trees = p.trees; const used = new Set<number>(), plays = []; for (;;) { const x = freeSpots({ hand: hand.filter(c => !used.has(c)), trees }, "bat")[0]; if (!x) break; used.add(x.card); plays.push({ ...x, tree: x.tree! }); trees = after(trees, x.card, x.half, x.tree); } return { type: "GNAT", plays }; }
    case "pick": return { type: "PICK", card: v.clearing.map(c => ({ c, g: keep(v, c) })).sort((a, b) => b.g - a.g)[0].c };
    case "stash": return { type: "CAVE", cards: v.clearing.slice(0, 2) };
    case "smuggle": return { type: "CAVE", cards: [v.ask.from[0]] };
    case "vole": return { type: "VOLE", cards: hand.map(c => ({ c, g: keep(v, c) })).filter(x => x.g < 6).slice(0, 5).map(x => x.c) };
    case "raccoon": return { type: "CAVE", cards: hand.filter(c => v.winter > 1 || keep(v, c) < 5) };
    case "mole": { let left = [...hand], trees = p.trees; const plays: MolePlay[] = []; for (let i = 0; i < 4; i++) { const best = plans(v, rnd, left, trees).find(x => !x.move.sapling); if (!best || best.gain < 2) break; const { type: _t, ...m } = best.move; plays.push(m); trees = after(trees, m.card, m.half, m.tree); left = left.filter(c => c !== m.card && !m.pay.includes(c)); } return plays.length ? { type: "MOLE", plays } : { type: "SKIP" }; }
  }
  if (v.step === "den") { const like: Den[] = ["supply", "collector", "smuggler", "bat", "lonely"]; return { type: "DEN", den: like.find(d => v.dens.includes(d))! }; }
  const pick = (): Move => { const best = v.clearing.map(c => ({ c, g: keep(v, c) })).sort((a, b) => b.g - a.g)[0]; return best && best.g > 6 ? { type: "DRAW", card: best.c } : { type: "DRAW" }; };
  if (v.step === "second") return pick();
  const best = plans(v, rnd)[0];
  if (hand.length >= HAND || best && best.gain > (hand.length >= 8 ? 1 : hand.length >= 5 ? 4 : 6)) return best.move;
  return pick();
}
/** 到点没动：能拿牌就从牌堆拿，手满了就把最后一张种成树苗，问到的事一律略过。 */
export function safeMove(v: View): Move {
  if (v.ask) return { type: "SKIP" }; if (v.step === "den") return { type: "DEN", den: v.dens[0] }; const hand = v.players[v.actor].hand!;
  return hand.length < HAND ? { type: "DRAW" } : { type: "PLAY", card: hand[hand.length - 1], half: 0, tree: null, pay: [], sapling: true };
}
