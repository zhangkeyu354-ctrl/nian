import { mateOf } from "./team.ts";
import { draftSeatProgress, type GameCore, type Goods, type Interaction, type Option, type PlayerState, type Request, type Response, type Tile } from "../engine/index.mjs";
import { fill, worth } from "./feed.ts";
import { around, beside, keyTile, millLevel, reach, roots, wet } from "./water.ts";

/** 一步操作：玩家和电脑走同一个入口。 */
export type Step =
  | { t: "space"; id: string }
  | { t: "anytime"; id: string }
  | { t: "special"; card: string; id: string; payload?: unknown }
  | { t: "choice"; value: string; payload?: Record<string, unknown> }
  | { t: "select"; payload: Record<string, unknown> }
  | { t: "draft"; pick: { opportunityKey: string; occCardId?: string; minorCardId?: string } }
  | { t: "hand"; submission: unknown }
  | { t: "parents"; mother: string; father: string }
  | { t: "undo"; whole?: boolean };

export function play(core: GameCore, seat: number, step: Step): Response {
  switch (step.t) {
    case "space": return core.takeAction(seat, step.id);
    case "anytime": return core.takeAnytimeAction(seat, step.id);
    case "special": return core.takeSpecialAction(seat, step.card, step.id, step.payload);
    case "choice": return core.resolveChoice(seat, step.value, step.payload);
    case "select": return core.commitSelectionChoice(seat, step.payload);
    case "draft": return core.submitDraftPick(core.state.players[seat].id, step.pick);
    case "hand": return core.submitSoloHandSelection(seat, step.submission);
    case "parents": return core.submitParentSelection(seat, { mother: step.mother, father: step.father });
    case "undo": return step.whole ? core.undoAction() : core.undoStep();
  }
}

const HARVESTS = [4, 7, 9, 11, 13, 14];
const people = (p: PlayerState) => p.workers.filter(w => w.isActive || w.isNewborn).length;

/** 给每个能去的行动格打分。只看自己的农场和公开的货物，不偷看别人的手牌。 */
function rate(core: GameCore, me: PlayerState, id: string): number {
  const s = core.state, r = me.resources, space = s.actionSpaces.find(x => x.id === id), left = HARVESTS.find(h => h >= s.round) ?? 14, soon = left - s.round;
  const need = Math.max(0, people(me) * 2 - r.food - r.grain * 0.5), hungry = need > 0 ? need * (soon === 0 ? 3 : soon === 1 ? 1.8 : 0.7) : 0;
  const cook = me.improvements.some(i => /Fireplace|CookingHearth/.test(i)), goods = space?.resources ?? {}, empty = me.fields.filter(f => !f.stacks.some(x => x.remaining > 0)).length;
  const room = me.rooms > people(me), late = s.round / 14;
  let n = worth(goods) + (goods.food ?? 0) * Math.min(3, hungry);
  const beasts = (goods.sheep ?? 0) + (goods.boar ?? 0) + (goods.cattle ?? 0);
  if (beasts) n = Math.min(n, 5) + (cook ? beasts * (2 + hungry * 0.6) : 0) + me.pastures.length * 3;
  if (id === "wish-children") n += 30;
  else if (id === "urgent-wish-children") n += 26;
  else if (id === "farm-expansion") n += room ? 2 : r.reed >= 2 && r[me.houseType] >= 5 ? 24 : 1.5;
  else if (id === "farmland") n += me.fields.length < 5 ? 6 - me.fields.length * 0.6 : 1;
  else if (id === "cultivation") n += 7 + (empty && r.grain + r.vegetable ? 4 : 0);
  else if (id === "grain-utilization") n += Math.min(empty, r.grain + r.vegetable) * 6 + (me.improvements.some(i => /Oven/.test(i)) ? r.grain * 2 : 0);
  else if (id === "grain-seeds") n += r.grain ? 2 : 5;
  else if (id === "vegetable-seeds") n += r.vegetable ? 4 : 7;
  else if (id === "fencing") n += me.pastures.length < 3 ? Math.min(12, r.wood * 1.3) : 2;
  else if (id === "major-improvement") n += cook ? 6 : 14;
  else if (/redevelopment/.test(id)) n += me.houseType === "stone" ? 1 : 8 + late * 8;
  else if (id.startsWith("lessons")) n += 5 - late * 3 - me.occupationPlayed.length * 0.8;
  else if (id === "day-laborer") n += 3 + hungry;
  else if (id === "meeting-place") n += 2.5;
  else if (id.startsWith("resource-market")) n += 5;
  else if (id === "water-irrigation") n += (me.water?.canals.length ?? 0) < 9 ? 5 + Math.min(3, r.wood) : 1;
  else if (id === "water-seeds") n += 5;
  else if (id === "water-fruit") n += Math.min(3, r.fruit) * 5;
  else if (id === "water-trench") n += 4 + hungry;
  return n;
}

/** 先圈一块离房子远的地，能圈大就圈大。 */
function fencePlans(tiles: Tile[], edges: Set<string>, built: Set<string>): string[][] {
  const ring = (group: Tile[]) => {
    const count = new Map<string, number>();
    for (const { row, col } of group) for (const e of [`H-${row}-${col}`, `H-${row + 1}-${col}`, `V-${row}-${col}`, `V-${row}-${col + 1}`]) count.set(e, (count.get(e) ?? 0) + 1);
    return [...count].filter(([, n]) => n === 1).map(([e]) => e);
  };
  const has = (r: number, c: number) => tiles.some(t => t.row === r && t.col === c), out: string[][] = [];
  for (const [h, w] of [[2, 2], [1, 3], [1, 2], [2, 1], [1, 1]]) for (let c = 5 - w; c >= 0; c--) for (let r = 0; r <= 3 - h; r++) {
    const group = Array.from({ length: h * w }, (_, i) => ({ row: r + Math.floor(i / w), col: c + i % w }));
    if (!group.every(t => has(t.row, t.col))) continue;
    const need = ring(group).filter(e => !built.has(e));
    if (need.length && need.every(e => edges.has(e))) out.push(need);
  }
  return out;
}

const cost = (o: Option) => worth(o.effectPreview?.resourcesPaid) - worth(o.effectPreview?.resourcesGained);
const SKIP = /^(__pass__|skip|cancel|decline|none|no|stop|done|finish)$/;

/** 组队的集市：队友快揭不开锅就送粮，自己不够就去要；都不缺就把多的那种分一半过去。 */
function swaps(me: PlayerState, mate: PlayerState): { give?: Goods; take?: Goods }[] {
  const lack = (p: PlayerState) => Math.max(0, people(p) * 2 - p.resources.food), out: { give?: Goods; take?: Goods }[] = [], extra = (p: PlayerState) => Math.max(0, p.resources.food - people(p) * 2);
  if (lack(mate) && extra(me) > 1) out.push({ give: { food: Math.min(lack(mate), extra(me) - 1) } });
  if (lack(me) && extra(mate) > 1) out.push({ take: { food: Math.min(lack(me) + 1, extra(mate)) } });
  const goods = ["wood", "clay", "grain", "vegetable", "stone", "reed", "food"] as const;
  for (const k of goods) if (me.resources[k] - mate.resources[k] >= 4) out.push({ give: { [k]: Math.floor((me.resources[k] - mate.resources[k]) / 2) } });
  for (const k of goods) if (me.resources[k] >= 2) out.push({ give: { [k]: 1 } });
  for (const k of goods) if (mate.resources[k] >= 2) out.push({ take: { [k]: 2 } });
  return out;
}

/** 灌溉：一段一段地挑最有用的地方挖；能种果树就种，磨坊放在水最多的格子。 */
function* flow(q: NonNullable<Request["water"]>, me: PlayerState): Generator<Step> {
  const farm = me.water!, trees = Object.keys(farm.trees).map(keyTile);
  if (q.kind === "canal") {
    const picks: string[] = [], dry = me.fields.filter(t => !wet(farm.canals, [t]));
    const good = (e: string) => me.fields.filter(t => around(t).includes(e)).length * 2 + dry.filter(t => around(t).includes(e)).length * 6 + trees.filter(t => around(t).includes(e)).length * 2.5
      + Object.keys(farm.mills).filter(k => around(keyTile(k)).includes(e)).length * 3 + me.pastures.filter(p => p.tiles.some(t => around(t).includes(e))).length * 1.5
      - Math.min(9, ...dry.map(t => Math.abs(t.col + 0.5 - (+e.split("-")[2] + (e[0] === "H" ? 0.5 : 0))) + Math.abs(t.row + 0.5 - (+e.split("-")[1] + (e[0] === "V" ? 0.5 : 0))))) * 0.6;
    const most = q.free ? q.max : Math.min(q.max, Math.max(q.min, 9 - farm.canals.length, dry.length ? 2 : 0));
    while (picks.length < most) { const e = reach([...farm.canals, ...picks], q.edges).sort((a, b) => good(b) - good(a))[0]; if (!e) break; picks.push(e); }
    for (let n = picks.length; n >= Math.max(1, q.min); n--) yield { t: "choice", value: "confirm", payload: { edges: picks.slice(0, n) } };
  } else if (q.kind === "mill") for (const tile of [...q.tiles].sort((a, b) => wet(farm.canals, [b]) - wet(farm.canals, [a]) || b.col - a.col)) yield { t: "choice", value: "confirm", payload: { tile } };
  else if (q.kind === "fruit") {
    const picks: Tile[] = [];
    while (picks.length < Math.min(q.fruit, Math.max(0, 4 - trees.length))) { const tile = q.tiles.filter(t => !picks.some(p => p.row === t.row && p.col === t.col) && roots(farm.trees, picks, t)).sort((a, b) => wet(farm.canals, [b]) - wet(farm.canals, [a]) || b.col - a.col)[0]; if (!tile) break; picks.push(tile); }
    for (let n = picks.length; n > 0; n--) yield { t: "choice", value: "confirm", payload: { trees: picks.slice(0, n) } };
    if (q.cider) yield { t: "choice", value: "confirm", payload: { cider: Math.min(2, q.fruit) } };
    for (const tile of q.tiles) if (roots(farm.trees, [], tile)) yield { t: "choice", value: "confirm", payload: { trees: [tile] } };
  }
  yield { t: "choice", value: "skip" };
}

/** 按好坏顺序给出当前这一步可以怎么走；前面的走不通就试后面的。 */
export function* ideas(core: GameCore, i: Interaction, seat: number): Generator<Step> {
  const s = core.state, me = s.players[seat];
  if (s.phase === "draft" && s.draft) {
    const d = draftSeatProgress(s.draft, me.id);
    if (d.kind === "selecting" && d.pool && d.opportunityKey) for (const occ of d.pool.occ.length ? d.pool.occ : [undefined]) for (const minor of d.pool.minor.length ? d.pool.minor : [undefined])
      yield { t: "draft", pick: { opportunityKey: d.opportunityKey, ...(occ ? { occCardId: occ } : {}), ...(minor ? { minorCardId: minor } : {}) } };
    return;
  }
  if (s.phase === "parent-selection" && s.parentSelection) {
    const c = s.parentSelection.candidates[me.id]; if (c) for (const mother of c.mother) for (const father of c.father) yield { t: "parents", mother, father };
    return;
  }
  if (i.stateId === "idle") {
    const list = core.getAvailableActions(seat).map(a => ({ id: a.spaceId, n: rate(core, me, a.spaceId) })).sort((a, b) => b.n - a.n);
    for (const a of list) yield { t: "space", id: a.id };
    return;
  }
  const q = i.request; if (!q) return;
  const options = (q.options ?? []).filter(o => !o.disabled);
  if (q.kind === "solo-hand-selection") { yield { t: "hand", submission: { groups: (q.groups ?? []).map(g => ({ kind: g.kind, cardIds: g.cardIds.slice(0, g.keepCount) })) } }; return; }
  if (q.kind === "feed" || q.kind === "heating") {
    const selections = fill(q, me.resources, q.kind === "feed" ? "food" : "fuel"), extra: { fuelUsed?: number } = q.kind === "heating" ? { fuelUsed: Math.min(q.required ?? 0, (me.resources.fuel ?? 0) + selections.reduce((n, x) => n + x.count, 0)) } : {};
    yield { t: "choice", value: "confirm", payload: { selections, ...extra } };
    for (let n = selections.length - 1; n >= 0; n--) yield { t: "choice", value: "confirm", payload: { selections: selections.slice(0, n), ...(q.kind === "heating" ? { fuelUsed: Math.min(q.required ?? 0, me.resources.fuel ?? 0) } : {}) } };
    if (q.kind === "heating") yield { t: "choice", value: "confirm", payload: { selections: [], fuelUsed: 0 } };
    return;
  }
  if (q.kind === "animal-reorg") {
    yield { t: "choice", value: "confirm", payload: { zones: q.zones ?? [] } };
    yield { t: "choice", value: "confirm", payload: { zones: (q.zones ?? []).map(z => ({ ...z, animalType: null, animalCount: 0, animalCounts: undefined })) } };
  }
  if (q.farm) {
    const f = q.farm;
    if (f.farmType === "plow") {
      const near = (t: Tile) => me.fields.filter(x => beside(x, t)).length + (me.water && wet(me.water.canals, [t]) ? 2 : 0);
      for (const tile of [...f.selectableTiles].sort((a, b) => near(b) - near(a) || a.col - b.col)) yield { t: "select", payload: { tile } };
    } else if (f.farmType === "room") for (const tile of [...f.selectableTiles].sort((a, b) => a.col - b.col)) yield { t: "select", payload: { rooms: [tile] } };
    else if (f.farmType === "stable") for (const tile of [...f.selectableTiles].sort((a, b) => b.col - a.col)) yield { t: "select", payload: { stables: [tile] } };
    else if (f.farmType === "sow") {
      const have: Record<string, number> = { ...me.resources }, crops: (Tile & { crop: string })[] = [], most = Math.min(f.maxSelections ?? 99, f.maxSeedSelections ?? 99);
      for (const x of f.selectableFields) {
        if (crops.length >= most) break;
        const crop = ["vegetable", ...x.allowedCrops].find(c => x.allowedCrops.includes(c) && have[c] > 0); if (!crop) continue;
        have[crop]--; crops.push({ ...x.tile, ...(x.sourceCard ? { sourceCard: x.sourceCard } : {}), ...(x.groupKey ? { groupKey: x.groupKey } : {}), crop } as Tile & { crop: string });
      }
      for (let n = crops.length; n > 0; n--) yield { t: "select", payload: { crops: crops.slice(0, n) } };
    } else if (f.farmType === "fence" && i.requestKey) {
      const used = new Set([...me.fields, ...me.roomTiles].map(t => t.row + "," + t.col)), inside = new Set(me.pastures.flatMap(p => p.tiles.map(t => t.row + "," + t.col)));
      const free = Array.from({ length: 15 }, (_, n) => ({ row: Math.floor(n / 5), col: n % 5 })).filter(t => !used.has(t.row + "," + t.col) && !inside.has(t.row + "," + t.col));
      for (const edges of fencePlans(free, new Set(f.selectableEdges), new Set(me.fenceSegments.map(x => x.edge)))) {
        const price = core.quoteFenceSelection(seat, i.requestKey, { edges }); if (price.valid && price.affordable) yield { t: "select", payload: { edges } };
      }
    }
  }
  if (q.partner) {
    const f = q.partner.farm, mate = s.players[mateOf(seat)], tiles = "selectableTiles" in f ? f.selectableTiles : [];
    if (f.farmType === "plow") for (const tile of tiles) yield { t: "select", payload: { partner: true, tile } };
    else if (f.farmType === "room") for (const tile of tiles) yield { t: "select", payload: { partner: true, rooms: [tile] } };
    else if (f.farmType === "stable") for (const tile of [...tiles].reverse()) yield { t: "select", payload: { partner: true, stables: [tile] } };
    else if (f.farmType === "fence" && i.requestKey) {
      const used = new Set([...mate.fields, ...mate.roomTiles, ...mate.pastures.flatMap(p => p.tiles)].map(t => t.row + "," + t.col)), free = Array.from({ length: 15 }, (_, n) => ({ row: Math.floor(n / 5), col: n % 5 })).filter(t => !used.has(t.row + "," + t.col));
      for (const edges of fencePlans(free, new Set(f.selectableEdges), new Set(mate.fenceSegments.map(x => x.edge)))) if (core.quoteFenceSelection(seat, i.requestKey, { edges, partner: true }).valid) yield { t: "select", payload: { partner: true, edges } };
    }
  }
  if (q.water) { yield* flow(q.water, me); if (i.allowedCommands.includes("undoStep")) yield { t: "undo" }; if (i.allowedCommands.includes("undoAction")) yield { t: "undo", whole: true }; return; }
  if (q.team) { for (const payload of swaps(me, s.players[mateOf(seat)])) yield { t: "choice", value: "confirm", payload }; if (i.allowedCommands.includes("undoStep")) yield { t: "undo" }; if (i.allowedCommands.includes("undoAction")) yield { t: "undo", whole: true }; return; }
  if (q.selection) {
    const x = q.selection, least = x.minSelections ?? 0;
    if (x.selectableCards) for (let n = Math.max(1, least); n >= least; n--) yield { t: "select", payload: { cardIds: x.selectableCards.slice(0, n) } };
    if (x.validPositionGroups) for (const positions of x.validPositionGroups) yield { t: "select", payload: { positions } };
    if (x.selectablePositions) {
      const counts = x.allowedSelectionCounts ?? [Math.min(x.maxSelections, x.selectablePositions.length), Math.max(1, least), least];
      for (const n of counts) for (let at = 0; at + n <= x.selectablePositions.length && (n || !at); at++) yield { t: "select", payload: { positions: x.selectablePositions.slice(at, at + n) } };
    }
  }
  if (q.kind === "resource-quantity-select") {
    const have = Object.entries(q.availableByResource as Goods ?? {}).filter(([, v]) => (v ?? 0) > 0);
    if (!q.requireAtLeastOne) yield { t: "select", payload: { resourceCounts: {} } };
    for (const [k] of have) yield { t: "select", payload: { resourceCounts: { [k]: 1 } } };
  }
  if (q.kind === "resource-batch-exchange-select") {
    const give = Object.entries(q.discardAvailableByResource as Goods ?? {}).filter(([, v]) => (v ?? 0) > 0), get = q.receiveResources as string[] ?? [];
    if (!q.requireAtLeastOne) yield { t: "select", payload: { resourceBatchExchange: { discard: {}, receive: {} } } };
    for (const [k] of give) for (const g of get) yield { t: "select", payload: { resourceBatchExchange: { discard: { [k]: 1 }, receive: { [g]: 1 } } } };
  }
  if (q.kind === "confirm-next-player" || q.kind === "confirm-player-switch") yield { t: "choice", value: "confirm" };
  // 普通选项：真正做事的排前面，便宜的排前面，放弃排最后
  const act = options.filter(o => !SKIP.test(o.value)), rank = (o: Option) => /^Major_/.test(o.value) ? cost(o) - 12 : cost(o);
  const trading = i.promptKey === "ui.interactionExchangeChoice", quit = options.filter(o => SKIP.test(o.value));
  for (const o of [...(trading ? quit : []), ...act.sort((a, b) => rank(a) - rank(b)), ...quit]) yield { t: "choice", value: o.value };
  if (i.allowedCommands.includes("undoStep")) yield { t: "undo" };
  if (i.allowedCommands.includes("undoAction")) yield { t: "undo", whole: true };
}

const step = (n: number, marks: number[]) => n >= marks[3] ? 4 : n >= marks[2] ? 3 : n >= marks[1] ? 2 : n >= marks[0] ? 1 : -1;
/** 这家农场现在值多少分：已有的分，加上材料、人口、炉子以后能换来的分。只看公开的东西和自己的牌。 */
export function value(p: PlayerState, round: number): number {
  const left = 14 - round, r = p.resources, next = HARVESTS.find(h => h >= round) ?? 14, heads = people(p), rooms = p.roomTiles.length, early = left / 14;
  const inField = (k: string) => p.fields.reduce((n, f) => n + f.stacks.reduce((m, x) => m + (x.kind === k ? x.remaining : 0), 0), 0), grain = r.grain + inField("grain"), veg = r.vegetable + inField("vegetable"), sown = p.fields.filter(f => f.stacks.some(x => x.remaining > 0)).length;
  const cook = p.improvements.some(i => /CookingHearth/.test(i)) ? 2 : p.improvements.some(i => /Fireplace/.test(i)) ? 1 : 0, oven = p.improvements.some(i => /Oven/.test(i));
  let v = step(p.fields.length, [2, 3, 4, 5]) + step(p.pastures.length, [1, 2, 3, 4]) + step(grain, [1, 4, 6, 8]) + step(veg, [1, 2, 3, 4]) + step(r.sheep, [1, 4, 6, 8]) + step(r.boar, [1, 3, 5, 7]) + step(r.cattle, [1, 2, 4, 6]);
  const pens = new Set(p.pastures.flatMap(q => q.tiles.map(t => t.row * 5 + t.col))), used = new Set([...p.fields, ...p.roomTiles, ...p.stableTiles].map(t => t.row * 5 + t.col)); for (const k of pens) used.add(k);
  v += used.size + (p.water ? Object.keys(p.water.trees).length + Object.keys(p.water.mills).length : 0) - 15 + p.stableTiles.filter(t => pens.has(t.row * 5 + t.col)).length + rooms * (p.houseType === "stone" ? 2 : p.houseType === "clay" ? 1 : 0) - r.begging * 3;
  for (const c of [...p.improvements, ...p.minorPlayed]) v += cardVp(c);
  // 每口人本身 3 分，剩下每轮还能多干一份活
  v += heads * 3 + (heads - 2) * left * 1.5 + Math.min(Math.max(0, rooms - heads), 1 + (left > 6 ? 1 : 0)) * Math.min(5, left * 0.7);
  v += p.pastures.reduce((n, q) => n + Math.min(3, q.tiles.length) * 0.5, 0) + (p.fields.length ? Math.min(5, p.fields.length) * 0.5 * early * 2 : 0) + sown * 0.6 * early;
  if (left) {
    v += cook * 2.2 * Math.min(1, left / 5) + (cook ? 2.5 * Math.min(1, left / 4) : 0) + (oven && grain ? 1.5 * early * 2 : 0) + Math.min(6, p.occupationPlayed.length) * 0.9 * early * 1.6 + p.minorPlayed.length * 0.5 * early;
    const cap = (n: number, most: number, each: number) => Math.min(n, most) * each + Math.max(0, n - most) * each * 0.2, late = Math.min(1, left / 4);
    v += late * (cap(r.wood, 12, 0.42) + cap(r.clay, 8, 0.36) + cap(r.reed, 4, 0.75) + cap(r.stone, 6, 0.6));
    // 凑得出一间房，就快能添人了
    if (rooms <= 4 && rooms <= heads) v += late * 1.6 * Math.min(1, (Math.min(5, r[p.houseType]) / 5 + Math.min(2, r.reed) / 2) / 2);
    for (const [k, each] of [["sheep", 0.35], ["boar", 0.45], ["cattle", 0.55]] as const) if (r[k] >= 2) v += each * Math.min(3, left * 0.4);
  }
  // 沼泽扩展：清掉的地更值钱，燃料要够下次取暖
  const land = (p.farmTerrain as unknown[] | undefined)?.length; if (land !== undefined && !p.water) { const heat = Math.max(0, rooms - (p.houseType === "stone" ? 2 : p.houseType === "clay" ? 1 : 0)), fuel = r.fuel ?? 0; v -= land * 0.5 * early + Math.max(0, heat - fuel - Math.min(2, r.wood)) * (next - round < 2 ? 2 : 0.8); v += Math.min(4, fuel) * 0.25 + step(r.horse ?? 0, [1, 2, 4, 6]); }
  if (p.water) {
    const w = p.water, trees = Object.keys(w.trees);
    v += step(w.canals.length, [3, 5, 7, 9]) + step(trees.length, [1, 2, 3, 4]) + step(r.fruit, [1, 3, 5, 7]) + trees.length + Object.keys(w.mills).reduce((n, k) => n + 1 + [0, 0, 1, 1, 2][millLevel(w, k)] + millLevel(w, k) * 0.7 * early, 0);
    v += Math.min(3, r.cider) * Math.min(1.6, left * 0.4) + Math.min(r.fruit, left) * 0.6 + trees.reduce((n, k) => n + Math.min(3, wet(w.canals, [keyTile(k)])) * 0.6 * early * 2, 0);
    // 没水的田种不了，牧场没水生不了小牲口
    v += p.fields.reduce((n, f) => n + (wet(w.canals, [f]) ? 1.6 : -0.6) * early, 0) + p.pastures.reduce((n, q) => n + (wet(w.canals, q.tiles) ? 1 : 0) * early, 0);
  }
  // 粮食：到下次收获前还差多少。离得越近越要命
  const reap = p.fields.reduce((n, f) => n + (f.stacks.length ? 1 : 0), 0), meat = cook ? r.sheep * 2 + r.boar * (cook + 1) + r.cattle * (cook + 2) : 0, spare = r.grain * (oven || cook ? 1.6 : 1) + r.vegetable * (cook ? 2 : 1), need = heads * 2, have = r.food + Math.min(need, spare * 0.8 + meat * 0.8 + reap * 0.7), near = next - round;
  v -= Math.max(0, need - have) * (near === 0 ? 2.8 : near === 1 ? 1.5 : near === 2 ? 1 : 0.75); v += Math.min(Math.max(0, r.food - need), 8) * (left > 1 ? 0.35 : 0) + Math.min(r.food, need) * 0.3;
  return v;
}
const VP: Record<string, number> = { Well: 4, ClayOven: 2, StoneOven: 3, Joinery: 2, Pottery: 2, Basket: 2, Fireplace: 1, CookingHearth: 1 };
const cardVp = (id: string) => VP[id.replace(/^Major_/, "").replace(/\d+$/, "")] ?? (id.startsWith("Major_") ? 2 : 0.6);

const TERRAIN: Record<string, string> = { "cut-peat": "moor", "fell-trees": "forest", "slash-and-burn": "forest" };
/** 沼泽扩展：能试的特别行动。清地时挑靠近房子和旧田的那块。 */
function specials(core: GameCore, seat: number): Step[] {
  const s = core.state, me = s.players[seat], cards = (s.farmersOfTheMoor as { specialActionCards?: { id: string; actions: string[]; location: { kind: string; playerId?: string } }[] } | null)?.specialActionCards ?? [], out: Step[] = [];
  const near = (t: Tile) => [...me.fields, ...me.roomTiles].filter(x => Math.abs(x.row - t.row) + Math.abs(x.col - t.col) === 1).length, land = [...(me.farmTerrain as (Tile & { kind: string })[] | undefined) ?? []].sort((a, b) => near(b) - near(a));
  for (const c of cards) if (c.location.kind === "market" || c.location.kind === "solo-current" || c.location.kind === "playerFaceUp" && c.location.playerId !== me.id) for (const id of c.actions) {
    const kind = TERRAIN[id]; if (!kind) { if (id !== "horse-market" || me.pastures.length || me.improvements.some(i => /Fireplace|Hearth/.test(i))) out.push({ t: "special", card: c.id, id }); continue; }
    const at = land.filter(t => t.kind === kind).find(t => id !== "slash-and-burn" || !me.fields.length || me.fields.some(x => Math.abs(x.row - t.row) + Math.abs(x.col - t.col) === 1)); if (at) out.push({ t: "special", card: c.id, id, payload: { tile: { row: at.row, col: at.col } } });
  }
  return out;
}
/** 最多试走这么多遍。 */
const TRIES = 14;
/** 把几种去处各走一遍，看走完农场值多少，再退回来挑最好的。每走完一遍停一下，让服务器先做别的事；停的时候局面已经退回原样。 */
function* think(core: GameCore, seat: number): Generator<undefined, Step[] | null> {
  const s = core.state, me = () => core.state.players[seat], round = s.round;
  const list = core.getAvailableActions(seat).map(a => ({ id: a.spaceId, n: rate(core, me(), a.spaceId) })).sort((a, b) => b.n - a.n), moor = specials(core, seat); if (list.length + moor.length < 2) return null;
  const starts: Step[] = list.map(x => ({ t: "space", id: x.id })); starts.splice(Math.min(3, starts.length), 0, ...moor);
  let best: { steps: Step[]; v: number } | null = null, tries = 0;
  const back = (i: Interaction) => { for (let n = 0; n < 40; n++) { if (i.stateId === "idle") return true; const whole = i.allowedCommands.includes("undoAction"); if (!whole && !i.allowedCommands.includes("undoStep")) return false; const r = whole ? core.undoAction() : core.undoStep(); if (!r.ok) return false; i = r.interaction; } return false; };
  for (const from of starts) {
    let width = 1;
    for (let turn = 0; turn < width && turn < 5; turn++) {
      if (tries++ >= TRIES + moor.length && best) return best.steps;
      const steps: Step[] = [from]; let first: Response; try { first = play(core, seat, from); } catch { break; } if (!first.ok) break;
      let forked = false, n = 0, i = first.interaction;
      while (i.stateId === "wait" && i.playerIndex === seat && i.request?.kind !== "confirm-next-player" && i.request?.kind !== "confirm-player-switch" && n++ < 24) {
        let skip = 0; if (i.request?.kind === "choice" && !forked) { const m = (i.request.options ?? []).filter(o => !o.disabled).length; if (m > 1) { forked = true; width = Math.max(width, m); skip = turn; } }
        let done: Step | null = null; for (const x of ideas(core, i, seat)) { if (x.t === "undo") break; if (skip-- > 0) continue; try { const r = play(core, seat, x); if (r.ok) { done = x; i = r.interaction; break; } } catch { /* 换下一种 */ } }
        if (!done) break; steps.push(done);
      }
      // 换到别人或进了下一轮就退不回来了：只有停在「结束回合」的才算数
      const v = value(me(), round) + (core.state.enableTeamPlay ? value(core.state.players[mateOf(seat)], round) * 0.7 : 0) + (from.t === "special" ? 1.6 : 0) + (from.t === "space" && from.id === "meeting-place" && !s.players[seat].startPlayer ? 0.8 : 0);
      if (i.stateId === "wait" && i.request?.kind === "confirm-next-player" && (!best || v > best.v)) best = { steps, v };
      if (!back(i)) return null; yield;
    }
  }
  return best && best.steps;
}

/** 想好的一串步子，一步一步拿出来走；还没想完的，记着想到哪了。 */
const plans = new WeakMap<GameCore, { seat: number; key: string; steps: Step[] | null; run?: ReturnType<typeof think> }>();
/** 替电脑想这一回合怎么走，最多想 ms 毫秒。返回想好了没有。 */
export function ponder(core: GameCore, seat: number, ms = Infinity): boolean {
  // 一个人玩没有「结束回合」这一步，走了就算数，不能试走
  const i = core.getState().interaction; if (core.state.players.length < 2 || i.stateId !== "idle" || core.state.phase !== "playing") return true;
  const key = core.state.round + "/" + (core.state.log as unknown[]).length + "/" + seat; let plan = plans.get(core);
  if (plan?.key !== key) plans.set(core, plan = { seat, key, steps: null, run: think(core, seat) });
  const stop = performance.now() + ms; while (plan.run) { const x = plan.run.next(); if (x.done) { plan.steps = x.value; plan.run = undefined; } else if (performance.now() > stop) return false; }
  return true;
}

/** 替这个座位走一步。tried 记着这一回合试过的走法：走进死路退回来以后，不再走同一条。 */
export function botStep(core: GameCore, seat: number, tried: Set<string> = new Set(), quick = false): { step: Step; response: Response } | null {
  const i = core.getState().interaction, at = (i.requestKey ?? i.stateId) + "|";
  if (!quick && !tried.size) ponder(core, seat);
  const plan = plans.get(core);
  if (plan?.seat === seat && plan.steps?.length) { const next = plan.steps.shift()!; try { const response = play(core, seat, next); if (response.ok) { tried.add(at + JSON.stringify(next)); return { step: next, response }; } } catch { /* 照计划走不通，改走一步看一步 */ } plan.steps = null; }
  for (const step of ideas(core, i, seat)) {
    const key = at + JSON.stringify(step); if (step.t !== "undo" && tried.has(key)) continue;
    let response: Response; try { response = play(core, seat, step); } catch { continue; }
    if (!response.ok) continue;
    tried.add(key);
    return { step, response };
  }
  return null;
}
