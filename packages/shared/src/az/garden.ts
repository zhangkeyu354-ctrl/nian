import { drawMany, emit, must, pickBest, rand, range, rankResults, shuffle, sum, uniq, type AzCore, type AzLevel } from "./common.ts";

/* 六角砖编号 = 颜色×6 + 图案。颜色：0 深绿 1 深紫 2 浅蓝 3 浅绿 4 浅紫 5 黄。
   图案（同时是价值−1）：0 树 1 鸟 2 蝶 3 花 4 枝叶 5 六铃。坐标是尖顶六角的轴向坐标 (q,r)。 */
export const gColor = (h: number) => Math.floor(h / 6), gPat = (h: number) => h % 6, gVal = (h: number) => h % 6 + 1;
export const COLOR_NAMES = ["深绿", "深紫", "浅蓝", "浅绿", "浅紫", "黄"], PAT_NAMES = ["树", "鸟", "蝴蝶", "花", "枝叶", "铃花"];
export interface GardenConfig { wheel: "std" | "alt"; cards: boolean }
export function normalizeGarden(raw: unknown): GardenConfig { const r = (raw && typeof raw === "object" ? raw : {}) as Partial<GardenConfig>; return { wheel: r.wheel === "alt" ? "alt" : "std", cards: r.cards === true }; }
/** 每轮转盘：kind 颜色或图案，v 编号，pts 盘上印的分 */
export interface Spoke { kind: "color" | "pat"; v: number; pts: number }
const spoke = (t: string): Spoke => ({ kind: t[0] === "c" ? "color" : "pat", v: +t[1], pts: +t[3] });
export const WHEEL: Record<GardenConfig["wheel"], Spoke[][]> = {
  std: ["c0:1 p0:1 c2:1", "p1:1 c1:1 p2:2", "c4:1 p3:2 c5:1", "p4:3 c3:1 p5:3"].map(r => r.split(" ").map(spoke)),
  alt: ["c1:1 p5:6 c2:1", "p4:5 c3:1 p3:4", "c4:1 p2:3 c0:1", "p1:2 c5:1 p0:1"].map(r => r.split(" ").map(spoke)),
};
export const DIRS: [number, number][] = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
export const key = (q: number, r: number) => q + "," + r;
export const at = (k: string) => k.split(",").map(Number) as [number, number];
export const around = (k: string) => { const [q, r] = at(k); return DIRS.map(([a, b]) => key(q + a, r + b)); };
/** 喷泉板四周 6 个能放扩张板的位置（板中心） */
export const SLOTS: [number, number][] = DIRS.map(([a, b]) => [a * 3, b * 3]);
const BENCH = [[1, -2], [1, 1], [-2, 1]].map(([q, r]) => key(q, r)), STATUE = [[2, -1], [-1, 2], [-1, -1]].map(([q, r]) => key(q, r));
export type FeatureKind = "fountain" | "bench" | "statue" | "pavilion";
export const FEATURE_JOKERS: Record<FeatureKind, number> = { fountain: 1, statue: 2, bench: 2, pavilion: 3 };
export interface GPlate { id: number; rot: number; up: boolean }
export interface GardenPlayer {
  score: number; tiles: number[]; jokers: number; exps: number[]; plates: (GPlate | null)[]; cells: Record<string, number>; passed: boolean; got: string[]; cards: number[];
}
export const slotCells = (slot: number) => { const [q, r] = SLOTS[slot]; return DIRS.map(([a, b]) => key(q + a, r + b)); };
export function spacesOf(p: Pick<GardenPlayer, "plates">): string[] {
  const out = DIRS.map(([a, b]) => key(a, b));
  p.plates.forEach((pl, i) => { if (!pl) return; out.push(...slotCells(i)); if (!pl.up) out.push(key(...SLOTS[i])); });
  return out;
}
export function featuresOf(p: Pick<GardenPlayer, "plates">): { k: string; kind: FeatureKind }[] {
  return [{ k: "0,0", kind: "fountain" as const }, ...BENCH.map(k => ({ k, kind: "bench" as const })), ...STATUE.map(k => ({ k, kind: "statue" as const })),
    ...p.plates.flatMap((pl, i) => pl?.up ? [{ k: key(...SLOTS[i]), kind: "pavilion" as const }] : [])];
}
export const surrounded = (cells: Record<string, number>, k: string) => around(k).every(n => cells[n] !== undefined);

export const CARD_ICONS = ["篮子", "铲子", "喂鸟器", "梯子", "独轮车", "浇水壶", "风向标", "修枝剪"];
export const GARDEN_CARDS: { icon: number; text: string; test: (p: GardenPlayer) => boolean }[] = (() => {
  const col = (c: number) => (p: GardenPlayer) => Object.values(p.cells).filter(h => gColor(h) === c).length >= 4;
  const pat = (v: number, n: number) => (p: GardenPlayer) => Object.values(p.cells).filter(h => gPat(h) === v).length >= n;
  const feat = (kind: FeatureKind, n: number) => (p: GardenPlayer) => featuresOf(p).filter(f => f.kind === kind && surrounded(p.cells, f.k)).length >= n;
  return [
    { icon: 0, text: "3 个鸟图案", test: pat(1, 3) }, { icon: 1, text: "4 个深紫色格", test: col(1) }, { icon: 2, text: "2 个枝叶图案", test: pat(4, 2) }, { icon: 3, text: "2 个铃花图案", test: pat(5, 2) },
    { icon: 4, text: "3 个蝴蝶图案", test: pat(2, 3) }, { icon: 1, text: "3 个花图案", test: pat(3, 3) }, { icon: 5, text: "围住 2 座亭子", test: feat("pavilion", 2) }, { icon: 6, text: "围住喷泉", test: feat("fountain", 1) },
    { icon: 0, text: "4 个深绿色格", test: col(0) }, { icon: 3, text: "4 个黄色格", test: col(5) }, { icon: 7, text: "4 个树图案", test: pat(0, 4) }, { icon: 7, text: "4 个浅绿色格", test: col(3) },
    { icon: 4, text: "4 个浅蓝色格", test: col(2) }, { icon: 2, text: "4 个浅紫色格", test: col(4) }, { icon: 6, text: "围住 2 座雕像", test: feat("statue", 2) }, { icon: 5, text: "6 种颜色各至少 1 格", test: p => uniq(Object.values(p.cells).map(gColor)).length === 6 },
  ];
})();

/** 桌上一块扩张板：没翻面时上面放着砖；翻面后本身可以拿 */
export interface Display { id: number; tiles: number[]; up: boolean }
export interface GardenState extends AzCore {
  edition: "garden"; config: GardenConfig; bag: number[]; lid: number[]; stacks: number[][]; supply: number[];
  /** 第 0 个是牌堆顶那块（在场时 top 为 true），其余是展示区 */
  display: Display[]; top: boolean; turn: number; first: number; nextFirst: number | null; cards: number[]; players: GardenPlayer[];
}
export interface GPay { tiles: number[]; exps: number[]; jokers: number }
export type GardenAction =
  | { t: "take"; by: "color" | "pat"; v: number; picks?: Record<number, number> }
  | { t: "tile"; tile: number; cell: string; pay: GPay }
  | { t: "exp"; id: number; slot: number; rot: number; pay: GPay }
  | { t: "blank"; slot: number }
  | { t: "trade"; cards: number[] }
  | { t: "pass"; tiles?: number[]; exps?: number[] };

const PER_STACK = [0, 0, 5, 7, 8];
export function createGarden(ids: string[], raw: unknown, seed: number): GardenState {
  must(ids.length >= 2 && ids.length <= 4, "女王花园需要 2 到 4 人");
  const config = normalizeGarden(raw);
  const s: GardenState = {
    edition: "garden", phase: "playing", ids, round: 0, seed: seed >>> 0, stage: 0, events: [], eventNo: 0, config, bag: Array(36).fill(3), lid: Array(36).fill(0), stacks: [], supply: [], display: [], top: false,
    turn: 0, first: 0, nextFirst: null, cards: config.cards ? range(16) : [],
    players: ids.map(() => ({ score: 15, tiles: [], jokers: 3, exps: [], plates: Array(6).fill(null), cells: {}, passed: false, got: [], cards: [] })),
  };
  const all = shuffle(s, range(36)), n = PER_STACK[ids.length];
  s.stacks = range(4).map(() => all.splice(0, n)); s.supply = all;
  s.first = Math.floor(rand(s) * ids.length);
  setup(s);
  return s;
}
function setup(s: GardenState) {
  s.round++; s.turn = s.first; s.nextFirst = null; s.display = []; s.top = false;
  s.players.forEach(p => (p.passed = false));
  emit(s, "deal", { round: s.round, first: s.first });
  fillTop(s); s.stage++;
}
function fillTop(s: GardenState) {
  const stack = s.stacks[s.round - 1];
  if (!stack.length) return;
  const tiles = drawMany(s, 4);
  if (tiles.length) { s.display.unshift({ id: stack.shift()!, tiles, up: false }); s.top = true; return; }
  // 砖彻底用完：这一堆剩下的扩张板全部翻面进展示区
  s.display.push(...stack.splice(0).map(id => ({ id, tiles: [], up: true })));
}
export const waitingGarden = (s: GardenState) => s.phase === "ended" ? [] : [s.turn];
export const stored = (p: Pick<GardenPlayer, "tiles" | "jokers">) => p.tiles.length + p.jokers;

/** 拿这种颜色或图案会得到哪些砖，每块可以从哪几处拿 */
export function takeOffer(display: Pick<Display, "tiles" | "up" | "id">[], by: "color" | "pat", v: number): Record<number, number[]> {
  const hit = (h: number) => (by === "color" ? gColor(h) : gPat(h)) === v, out: Record<number, number[]> = {};
  display.forEach((d, i) => { for (const h of uniq(d.up ? [d.id] : d.tiles)) if (hit(h)) (out[h] ??= []).push(i); });
  return out;
}
export function takeBlock(p: GardenPlayer, display: Display[], offer: Record<number, number[]>, picks: Record<number, number>): string | null {
  const hs = Object.keys(offer).map(Number);
  if (!hs.length) return "桌上没有这种砖";
  const exps = hs.filter(h => display[picks[h]].up).length;
  if (stored(p) + hs.length - exps > 12) return "仓库放不下（最多 12 块）";
  if (p.exps.length + exps > 2) return "扩张板放不下（最多 2 块）";
  return null;
}
export const defaultPicks = (display: Display[], offer: Record<number, number[]>): Record<number, number> =>
  Object.fromEntries(Object.entries(offer).map(([h, locs]) => [h, [...locs].sort((a, b) => Number(display[a].up) - Number(display[b].up) || display[a].tiles.length - display[b].tiles.length || b - a)[0]]));

/** 这一格能不能放这块；返回原因 */
export function hexBlock(cells: Record<string, number>, k: string, h: number): string | null {
  const nb = around(k).filter(n => cells[n] !== undefined);
  if (nb.length && !nb.some(n => gColor(cells[n]) === gColor(h) || gPat(cells[n]) === gPat(h))) return "要和旁边至少一块同色或同图案";
  for (const same of [gColor, gPat]) if (groupAt({ ...cells, [k]: h }, k, same).some(n => n !== k && cells[n] === h)) return "同一片里不能有两块完全一样的";
  return null;
}
export function groupAt(cells: Record<string, number>, k: string, trait: (h: number) => number): string[] {
  const seen = [k], v = trait(cells[k]);
  for (let i = 0; i < seen.length; i++) for (const n of around(seen[i])) if (cells[n] !== undefined && trait(cells[n]) === v && !seen.includes(n)) seen.push(n);
  return seen;
}
export function slotBlock(p: GardenPlayer, id: number, slot: number, rot: number): string | null {
  if (p.plates[slot] !== null || !SLOTS[slot]) return "这里已经有扩张板";
  return hexBlock(p.cells, slotCells(slot)[rot], id);
}
/** 交的砖要和放的那块同色（图案各不相同）或同图案（颜色各不相同） */
export function payBlock(h: number, pay: GPay): string | null {
  const all = [h, ...pay.tiles, ...pay.exps];
  if (uniq(all).length !== all.length) return "不能交两块完全一样的";
  if (all.length + pay.jokers !== gVal(h)) return `要一共交 ${gVal(h)} 块（含放下的这块）`;
  if (all.every(x => gColor(x) === gColor(h)) || all.every(x => gPat(x) === gPat(h))) return null;
  return "交的砖要全部同色，或者全部同图案";
}
/** 自动凑出来的付法：先用手里的砖，不够才用百搭 */
export function payPlans(p: GardenPlayer, h: number, isExp: boolean): GPay[] {
  const need = gVal(h) - 1, tiles = [...p.tiles], exps = [...p.exps];
  if (isExp) exps.splice(exps.indexOf(h), 1); else tiles.splice(tiles.indexOf(h), 1);
  const plans: GPay[] = [];
  for (const same of [gColor, gPat]) {
    const pool = uniq(tiles).filter(x => x !== h && same(x) === same(h)).sort((a, b) => gVal(b) - gVal(a)).slice(0, need);
    const ex = uniq(exps).filter(x => x !== h && same(x) === same(h) && !pool.includes(x)).slice(0, need - pool.length), jokers = need - pool.length - ex.length;
    if (jokers <= p.jokers && !plans.some(q => String(q.tiles) === String(pool) && String(q.exps) === String(ex))) plans.push({ tiles: pool, exps: ex, jokers });
  }
  return plans.sort((a, b) => a.jokers - b.jokers || a.exps.length - b.exps.length);
}
function payUp(s: GardenState, p: GardenPlayer, h: number, isExp: boolean, pay: GPay) {
  must(pay && Array.isArray(pay.tiles) && Array.isArray(pay.exps) && Number.isInteger(pay.jokers) && pay.jokers >= 0, "付法不对");
  const why = payBlock(h, pay); must(!why, why ?? "");
  must(pay.jokers <= p.jokers, "百搭不够");
  const tiles = [...p.tiles], exps = [...p.exps];
  const drop = (list: number[], x: number) => { const i = list.indexOf(x); must(i >= 0, "手里没有这块"); list.splice(i, 1); };
  drop(isExp ? exps : tiles, h); pay.tiles.forEach(x => drop(tiles, x)); pay.exps.forEach(x => drop(exps, x));
  p.tiles = tiles; p.exps = exps; p.jokers -= pay.jokers;
  pay.tiles.forEach(x => s.lid[x]++); s.supply.push(...pay.exps);
}
export function applyGarden(s: GardenState, seat: number, a: GardenAction) {
  must(waitingGarden(s).includes(seat), "还没轮到你");
  const p = s.players[seat];
  switch (a.t) {
    case "trade": {
      must(Array.isArray(a.cards) && (a.cards.length === 1 || a.cards.length === 2) && uniq(a.cards).length === a.cards.length && a.cards.every(c => p.cards.includes(c)), "请选 1 或 2 张自己的奖励牌");
      p.cards = p.cards.filter(c => !a.cards.includes(c));
      const same = a.cards.length === 2 && GARDEN_CARDS[a.cards[0]].icon === GARDEN_CARDS[a.cards[1]].icon, pts = a.cards.length === 1 ? 1 : same ? 3 : 0;
      p.score += pts;
      if (a.cards.length === 2 && stored(p) < 12) p.jokers++;
      emit(s, "trade", { seat, cards: a.cards, pts, joker: a.cards.length === 2 });
      s.stage++;
      return; // 兑换不占回合
    }
    case "take": {
      must(["color", "pat"].includes(a.by), "请选颜色或图案");
      const offer = takeOffer(s.display, a.by, a.v), picks = { ...defaultPicks(s.display, offer), ...(a.picks ?? {}) };
      for (const h of Object.keys(offer).map(Number)) must(offer[h].includes(picks[h]), "选的位置没有这块");
      const why = takeBlock(p, s.display, offer, picks); must(!why, why ?? "");
      const got: [number, number, boolean][] = [];
      let fromTop = false;
      for (const h of Object.keys(offer).map(Number)) {
        const loc = picks[h], d = s.display[loc]; got.push([h, loc, d.up]);
        if (d.up) { p.exps.push(h); d.id = -1; } else { d.tiles.splice(d.tiles.indexOf(h), 1); p.tiles.push(h); if (loc === 0 && s.top) fromTop = true; }
      }
      emit(s, "take", { seat, by: a.by, v: a.v, got });
      if (fromTop) s.top = false;
      s.display = s.display.filter(d => d.id !== -1);
      s.display.forEach((d, i) => { if (!d.up && !d.tiles.length && !(i === 0 && s.top)) { d.up = true; emit(s, "flip", { id: d.id }); } });
      if (fromTop) fillTop(s);
      break;
    }
    case "tile": {
      must(p.tiles.includes(a.tile), "仓库里没有这块砖");
      must(spacesOf(p).includes(a.cell) && p.cells[a.cell] === undefined, "这里不能放砖");
      const why = hexBlock(p.cells, a.cell, a.tile); must(!why, why ?? "");
      payUp(s, p, a.tile, false, a.pay); p.cells[a.cell] = a.tile;
      emit(s, "tile", { seat, tile: a.tile, cell: a.cell, pay: a.pay });
      reward(s, seat); break;
    }
    case "exp": {
      must(p.exps.includes(a.id), "仓库里没有这块扩张板"); must([0, 1, 2, 3, 4, 5].includes(a.rot), "方向不对");
      const why = slotBlock(p, a.id, a.slot, a.rot); must(!why, why ?? "");
      payUp(s, p, a.id, true, a.pay);
      p.plates[a.slot] = { id: a.id, rot: a.rot, up: true }; p.cells[slotCells(a.slot)[a.rot]] = a.id;
      emit(s, "exp", { seat, id: a.id, slot: a.slot, rot: a.rot, pay: a.pay });
      reward(s, seat); break;
    }
    case "blank": {
      must(SLOTS[a.slot] && !p.plates[a.slot], "这里已经有扩张板"); must(p.score >= 6, "需要 6 分"); must(s.supply.length, "补给里没有扩张板了");
      p.score -= 6; s.supply.shift(); p.plates[a.slot] = { id: -1, rot: 0, up: false };
      emit(s, "blank", { seat, slot: a.slot, pts: -6 }); break;
    }
    case "pass": {
      const tiles = a.tiles ?? [], exps = a.exps ?? [], hand = [...p.tiles], he = [...p.exps];
      for (const x of tiles) { const i = hand.indexOf(x); must(i >= 0, "手里没有这块"); hand.splice(i, 1); }
      for (const x of exps) { const i = he.indexOf(x); must(i >= 0, "手里没有这块"); he.splice(i, 1); }
      const old = p.score, first = s.nextFirst === null;
      p.tiles = hand; p.exps = he; tiles.forEach(x => s.lid[x]++); s.supply.push(...exps);
      if (first) s.nextFirst = seat;
      p.score = Math.max(0, old - sum([...tiles, ...exps].map(gVal)) - (first ? 1 : 0)); p.passed = true;
      emit(s, "pass", { seat, first, num: tiles.length + exps.length, pts: p.score - old }); break;
    }
    default: throw Error("无效操作");
  }
  s.stage++;
  if (s.players.every(q => q.passed)) return endRound(s);
  do s.turn = (s.turn + 1) % s.ids.length; while (s.players[s.turn].passed);
}
function reward(s: GardenState, seat: number) {
  const p = s.players[seat];
  for (const f of featuresOf(p)) if (!p.got.includes(f.k) && surrounded(p.cells, f.k)) {
    const n = Math.min(FEATURE_JOKERS[f.kind], 12 - stored(p)); p.got.push(f.k); p.jokers += n;
    emit(s, "surround", { seat, at: f.k, kind: f.kind, num: n });
  }
  for (const c of [...s.cards]) if (GARDEN_CARDS[c].test(p)) { s.cards = s.cards.filter(x => x !== c); p.cards.push(c); emit(s, "card", { seat, card: c }); }
}
export function roundScore(p: Pick<GardenPlayer, "cells" | "plates">, spokes: Spoke[]) {
  const parts = spokes.map(k => { const cells = Object.keys(p.cells).filter(c => (k.kind === "color" ? gColor : gPat)(p.cells[c]) === k.v); return { ...k, cells, total: cells.length * k.pts }; });
  const pavilions = p.plates.filter(x => x?.up).length;
  return { parts, pavilions, total: sum(parts.map(x => x.total)) + pavilions };
}
function endRound(s: GardenState) {
  const n = s.ids.length;
  s.first = s.nextFirst ?? s.first;
  for (let i = 0; i < n; i++) { const seat = (s.first + i) % n, r = roundScore(s.players[seat], WHEEL[s.config.wheel][s.round - 1]); s.players[seat].score += r.total; emit(s, "score", { seat, round: s.round, pts: r.total, parts: r.parts, pavilions: r.pavilions }); }
  for (const d of s.display) { d.tiles.forEach(t => s.lid[t]++); s.supply.push(d.id); }
  s.supply.push(...s.stacks[s.round - 1].splice(0)); s.display = [];
  if (s.round >= 4) finish(s); else setup(s);
}
export function groupsOf(cells: Record<string, number>, wheel: GardenConfig["wheel"]) {
  const out: { kind: "color" | "pat"; v: number; cells: string[]; pts: number; bonus: number }[] = [];
  for (const [kind, same] of [["color", gColor], ["pat", gPat]] as const) {
    const seen = new Set<string>();
    for (const k of Object.keys(cells)) {
      if (seen.has(k)) continue;
      const g = groupAt(cells, k, same); g.forEach(x => seen.add(x));
      if (g.length >= 3) out.push({ kind, v: same(cells[k]), cells: g, pts: sum(g.map(x => gVal(cells[x]))), bonus: wheel === "std" ? (g.length === 6 ? 6 : 0) : [0, 0, 0, 0, 3, 5, 7][g.length] ?? 0 });
    }
  }
  return out;
}
function finish(s: GardenState) {
  s.phase = "ended";
  s.results = rankResults(s.players.map((p, seat) => {
    const g = groupsOf(p.cells, s.config.wheel), c = g.filter(x => x.kind === "color"), t = g.filter(x => x.kind === "pat");
    const parts = [{ label: "四轮得分", pts: p.score }, { label: `剩余百搭 ${p.jokers} 块`, pts: p.jokers }, { label: "没用掉的砖和扩张板", pts: 0 - sum([...p.tiles, ...p.exps].map(gVal)) || 0 }, { label: `同色连片 ${c.length} 组`, pts: sum(c.map(x => x.pts + x.bonus)) }, { label: `同图案连片 ${t.length} 组`, pts: sum(t.map(x => x.pts + x.bonus)) }];
    if (s.config.cards) parts.push({ label: `没兑换的奖励牌 ${p.cards.length} 张`, pts: p.cards.length });
    return { seat, total: sum(parts.map(x => x.pts)), tie: 0, parts };
  }));
  emit(s, "end");
}
export function legalGarden(s: GardenState, seat: number): GardenAction[] {
  if (!waitingGarden(s).includes(seat)) return [];
  const p = s.players[seat], out: GardenAction[] = [];
  for (const by of ["color", "pat"] as const) for (const v of range(6)) { const o = takeOffer(s.display, by, v); if (!takeBlock(p, s.display, o, defaultPicks(s.display, o))) out.push({ t: "take", by, v }); }
  const spaces = spacesOf(p).filter(k => p.cells[k] === undefined), slots = range(6).filter(i => !p.plates[i]);
  for (const tile of uniq(p.tiles)) { const plans = payPlans(p, tile, false); if (plans.length) for (const cell of spaces) if (!hexBlock(p.cells, cell, tile)) for (const pay of plans) out.push({ t: "tile", tile, cell, pay }); }
  for (const id of p.exps) { const plans = payPlans(p, id, true); if (plans.length) for (const slot of slots) for (const rot of range(6)) if (!slotBlock(p, id, slot, rot)) for (const pay of plans) out.push({ t: "exp", id, slot, rot, pay }); }
  if (p.score >= 6 && s.supply.length) for (const slot of slots) out.push({ t: "blank", slot });
  if (p.cards.length) { out.push({ t: "trade", cards: [p.cards[0]] }); if (p.cards.length > 1) out.push({ t: "trade", cards: p.cards.slice(0, 2) }); }
  out.push({ t: "pass" });
  return out;
}
export function botGarden(s: GardenState, seat: number, level: AzLevel): GardenAction {
  const p = s.players[seat], moves = legalGarden(s, seat), hard = level === "hard", last = s.round === 4;
  const wheel = WHEEL[s.config.wheel].slice(s.round - 1);
  const pair = p.cards.flatMap((a, i) => p.cards.slice(i + 1).map(b => [a, b])).find(([a, b]) => GARDEN_CARDS[a].icon === GARDEN_CARDS[b].icon);
  if (pair && stored(p) < 12) return { t: "trade", cards: pair };
  const hexGain = (h: number, k: string) => {
    let v = sum(wheel.flat().map(x => (x.kind === "color" ? gColor(h) : gPat(h)) === x.v ? x.pts : 0));
    const cells = { ...p.cells, [k]: h };
    for (const same of [gColor, gPat]) {
      const g = groupAt(cells, k, same), old = g.filter(x => x !== k), all = sum(g.map(x => gVal(cells[x])));
      // 三块以上才计分；两块先算一半的期望
      const parts = around(k).filter(n => old.includes(n)).map(n => groupAt(p.cells, n, same)).filter((x, i, l) => l.findIndex(y => y.includes(x[0])) === i);
      const was = sum(parts.map(x => x.length >= 3 ? sum(x.map(y => gVal(cells[y]))) : x.length === 2 ? sum(x.map(y => gVal(cells[y]))) * (hard ? .35 : .2) : 0));
      v += (g.length >= 3 ? all + (g.length === 6 ? 6 : 0) : g.length === 2 ? all * (last ? 0 : hard ? .35 : .2) : 0) - was;
    }
    for (const f of featuresOf(p)) if (!p.got.includes(f.k) && around(f.k).includes(k)) { const n = around(f.k).filter(x => cells[x] !== undefined).length; v += FEATURE_JOKERS[f.kind] * (n === 6 ? (last ? .9 : 1.7) : hard ? n * .1 : 0); }
    return v;
  };
  // 手里剩的砖终局要扣分，最后一轮花掉反而是好事
  const payCost = (pay: GPay) => sum([...pay.tiles, ...pay.exps].map(h => last ? -gVal(h) * (hard ? .4 : .9) : hard ? 1.1 : 1)) + pay.jokers * (last ? 1 : hard ? 2.3 : 1.7);
  // 仓库越满越该动手放，别抱着一堆砖停手
  const full = Math.max(0, stored(p) - 4) * (hard ? .55 : .4);
  const spaces = spacesOf(p).filter(k => p.cells[k] === undefined).length;
  return pickBest(s, moves, a => {
    switch (a.t) {
      case "pass": return last ? -.5 : hard ? -2.2 : -.4;
      case "trade": return -50;
      case "blank": return !last && spaces <= 2 && p.exps.length === 0 && s.round <= 3 ? 1.5 : -20;
      case "tile": return hexGain(a.tile, a.cell) - payCost(a.pay) + (last ? gVal(a.tile) : full - .4);
      case "exp": return hexGain(a.id, slotCells(a.slot)[a.rot]) - payCost(a.pay) + (last ? gVal(a.id) : full) + (5 - s.round) + (spaces < 6 ? 3 : 1);
      default: {
        const got = Object.keys(takeOffer(s.display, a.by, a.v)).map(Number);
        if (last) { const need = stored(p) + got.length; return hard ? got.length * 2.85 - need * .27 : got.length >= 2 && need <= 7 ? got.length * .8 : -3; }
        const mate = sum(got.map(h => p.tiles.filter(x => x !== h && (gColor(x) === gColor(h) || gPat(x) === gPat(h))).length));
        return got.length * (hard ? 2.4 : 1.5) - .4 + mate * (hard ? .15 : 0) - Math.max(0, stored(p) + got.length - 9) * .5;
      }
    }
  }, hard ? .1 : 1.5);
}
export function viewGarden(s: GardenState) {
  const { seed: _s, bag, lid, stacks, supply, ...rest } = s;
  return { ...rest, bagLeft: sum(bag), lidLeft: sum(lid), stackLeft: stacks[s.round - 1]?.length ?? 0, supplyLeft: supply.length,
    // 还没翻面的扩张板不告诉玩家是哪块
    display: s.display.map(d => ({ ...d, id: d.up ? d.id : -1 })) };
}
export type GardenView = ReturnType<typeof viewGarden>;
export const gardenTiles = (s: GardenState) => sum(s.bag) + sum(s.lid) + sum(s.display.map(d => d.tiles.length)) + sum(s.players.map(p => p.tiles.length + Object.keys(p.cells).length - p.plates.filter(x => x?.up).length));
export const gardenPlates = (s: GardenState) => s.supply.length + s.display.length + sum(s.stacks.map(x => x.length)) + sum(s.players.map(p => p.exps.length + p.plates.filter(Boolean).length));
