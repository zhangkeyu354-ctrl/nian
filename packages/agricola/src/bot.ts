import { draftSeatProgress, type GameCore, type Goods, type Interaction, type Option, type PlayerState, type Response, type Tile } from "../engine/index.mjs";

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

const WORTH: Goods = { wood: 2, clay: 1.6, reed: 2.6, stone: 2.4, food: 1.5, grain: 2.2, vegetable: 4, sheep: 2.6, boar: 3.4, cattle: 4.4, horse: 4, fuel: 0.8, begging: -8 };
const HARVESTS = [4, 7, 9, 11, 13, 14];
const worth = (g: Goods | undefined) => Object.entries(g ?? {}).reduce((n, [k, v]) => n + (WORTH[k as keyof Goods] ?? 0) * (v ?? 0), 0);
const people = (p: PlayerState) => p.workers.filter(w => w.isActive || w.isNewborn).length;

/** 给每个能去的行动格打分。只看自己的农场和公开的货物，不偷看别人的手牌。 */
function rate(core: GameCore, me: PlayerState, id: string): number {
  const s = core.state, r = me.resources, space = s.actionSpaces.find(x => x.id === id), left = HARVESTS.find(h => h >= s.round) ?? 14, soon = left - s.round;
  const need = Math.max(0, people(me) * 2 - r.food - r.grain * 0.5), hungry = need > 0 ? need * (soon === 0 ? 3 : soon === 1 ? 1.8 : 0.7) : 0;
  const cook = me.improvements.some(i => /Fireplace|CookingHearth/.test(i)), goods = space?.resources ?? {}, empty = me.fields.filter(f => !f.stacks.some(x => (x.count ?? 1) > 0)).length;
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
    const have = { ...me.resources }, sold = new Map<string, number>(), selections: { sourceId: string; exchangeIndex: number; count: number }[] = [], key = q.kind === "feed" ? "food" as const : "fuel" as const;
    let short = (q.kind === "feed" ? q.remaining ?? 0 : q.required ?? 0) - (have[key] ?? 0);
    // 先换损失最小的；种子留一份，动物尽量留一对
    const trades = (q.exchangeCatalog ?? []).filter(t => (t.to[key] ?? 0) > 0).map(t => ({ t, loss: (worth(t.from) + ((t.from.grain ?? 0) && have.grain <= 1 ? 3 : 0)) / (t.to[key] ?? 1) })).sort((a, b) => a.loss - b.loss);
    for (const { t } of trades) {
      const id = t.sourceId + "/" + t.exchangeIndex, most = Math.min(t.max ?? 99, q.maxTradeTimesBySourceId?.[t.sourceId] ?? 99); let n = 0;
      while (short > 0 && n < most && Object.entries(t.from).every(([k, v]) => (have[k as keyof Goods] ?? 0) >= (v ?? 0))) {
        for (const [k, v] of Object.entries(t.from)) have[k as "food"] -= v ?? 0;
        short -= t.to[key] ?? 0; n++;
      }
      if (n) { sold.set(id, n); selections.push({ sourceId: t.sourceId, exchangeIndex: t.exchangeIndex, count: n }); }
    }
    const extra: { fuelUsed?: number } = q.kind === "heating" ? { fuelUsed: Math.min(q.required ?? 0, (me.resources.fuel ?? 0) + selections.reduce((n, x) => n + x.count, 0)) } : {};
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
      const near = (t: Tile) => me.fields.filter(x => Math.abs(x.row - t.row) + Math.abs(x.col - t.col) === 1).length;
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

/** 替这个座位走一步。tried 记着这一回合试过的走法：走进死路退回来以后，不再走同一条。 */
export function botStep(core: GameCore, seat: number, tried: Set<string> = new Set()): { step: Step; response: Response } | null {
  const i = core.getState().interaction, at = (i.requestKey ?? i.stateId) + "|";
  for (const step of ideas(core, i, seat)) {
    const key = at + JSON.stringify(step); if (step.t !== "undo" && tried.has(key)) continue;
    let response: Response; try { response = play(core, seat, step); } catch { continue; }
    if (!response.ok) continue;
    tried.add(key);
    return { step, response };
  }
  return null;
}
