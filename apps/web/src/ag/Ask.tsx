import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Animal, Goods as Amounts, Interaction, Option, PlayerState, Tile, Trade, Zone } from "../../../../packages/agricola/engine/index.mjs";
import type { AgAction, AgSnapshot } from "../../../../packages/agricola/src/protocol.ts";
import { fill, room, tradeKey } from "../../../../packages/agricola/src/feed.ts";
import { marketFee } from "../../../../packages/agricola/src/team.ts";
import { keep, reach, roots, wet } from "../../../../packages/agricola/src/water.ts";
import { key, ring, spotOf, tileOf, type Dig, type Mark, type Pens } from "./Farm.tsx";
import type { AgNet, Price } from "./net.ts";
import { Say } from "./Plain.tsx";
import { Bit, Card, GOODS, ParentCard, Pile } from "./parts.tsx";
import { cue } from "./sfx.ts";
import { cardIdIn, cardName, maybe, metaOf, Rich, say, spaceName, spaceText } from "./words.ts";

export type Act = (a: AgAction) => Promise<boolean>;
const ANIMALS: Animal[] = ["sheep", "boar", "cattle", "horse"];
const good = (k: string) => say("resources." + k);
const PASS = /^(__skip__|__pass__|skip|pass|cancel|decline|none|no|stop|done|finish|continue)$/;
/** 引擎的提示有些太长或太硬，常见的换成短句。 */
const TITLE: Record<string, string> = {
  "ui.interactionFarmExpansionSelect": "建房还是建畜栏", "ui.interactionPlowSelect": "点一格，犁成田", "ui.interactionSowSelect": "点田地，选种什么", "ui.interactionRoomSelect": "点一格，盖房间", "ui.interactionStableSelect": "点一格，建畜栏", "ui.interactionFenceSelect": "点格子圈牧场，也可以点边线加减围栏",
  "ui.interactionAnimalReorg": "牲口住哪儿", "ui.interactionSelection": "点农场上的格子", "ui.interactionChooseImprovement": "选一张改良", "ui.interactionChooseOccupation": "选一张职业", "ui.interactionFlowSelect": "接下来做什么", "ui.interactionCultivationSelect": "犁田还是播种", "ui.interactionGrainUtilizationChoice": "播种还是烤面包",
  "prompt.selectPayment": "怎么付", "ui.interactionBakeBreadChoice": "用哪个炉子烤面包", "ui.interactionBakeBreadCount": "烤多少谷物", "ui.interactionExchangeChoice": "要换什么", "ui.interactionSelectTrigger": "先结算哪张牌", "ui.confirmNextPlayer": "这一回合做完了", "ui.harvestFeed": "喂饱一家人", "ui.harvestHeating": "给屋子供暖", "ui.interactionRenovateChoice": "翻修房屋", "ui.interactionBeforeAnytime": "先用随时能用的牌，还是接着走",
  "ui.teamMarket": "和队友换东西", "ui.interactionPlaceFarmerExtra": "再派一个人去哪里",
};
export function titleOf(i: Interaction) {
  const p = i.promptParams as Record<string, string | number> | undefined, k = i.promptKey ?? "";
  if (i.request?.options?.length && i.request.options.every(o => PASS.test(o.value) && o.value !== "continue")) return "这一步没有能做的";
  if (k === "ui.interactionOptionalAction") return i.sourceCard ? `要不要用「${cardName(i.sourceCard)}」` : "要不要做这一步";
  return TITLE[k] ?? (maybe(k, p).replace(/\{\w+\}/g, "").trim() || (i.sourceCard ? cardName(i.sourceCard) : "选一项"));
}
export function Stepper({ n, max, min = 0, set, label }: { n: number; max: number; min?: number; set: (n: number) => void; label: string }) {
  return <span className="ag-step" role="group" aria-label={label}><button type="button" aria-label={"少一个" + label} disabled={n <= min} onClick={() => { cue("tap"); set(n - 1); }}>−</button><b aria-live="polite">{n}</b><button type="button" aria-label={"多一个" + label} disabled={n >= max} onClick={() => { cue("tap"); set(n + 1); }}>＋</button></span>;
}
const Go = ({ children, ...p }: { children: ReactNode; disabled?: boolean; onClick: () => void }) => <button type="button" className="ag-btn main" data-testid="ag-go" {...p}>{children}</button>;
const Row = ({ children }: { children: ReactNode }) => <div className="ag-row">{children}</div>;

/** 选项背后有没有一张可以整张画出来的牌。 */
const cardOf = (o: Option) => metaOf(o.value) ? o.value : (o.improvementPurchase as { cardId?: string } | undefined)?.cardId ?? (/^(occupations|minorImprovements|majorImprovements|cards)\.[^.]+\.name$/.test(o.labelKey) ? cardIdIn(o.labelKey) : undefined);

export interface Asked { marks: Map<string, Mark>; onTile?: (k: string) => void; edges?: Set<string>; chosen?: Set<string>; onEdge?: (e: string) => void; dig?: Dig; zones?: Map<string, string>; /** 安置牲口：现在的住法，和拖过去时怎么搬 */ pens?: Pens; drove?: (kind: string, from: string | null, to: string | null) => void; panel: ReactNode; farm?: boolean; /** 要在谁家的农场上点；不写就是自己家 */ owner?: string }
type Props = { snap: AgSnapshot; me: PlayerState; seat: number; i: Interaction; act: Act; busy: boolean; net: AgNet; look: (id: string) => void };

/** 一次提问要在农场上点什么、下面的面板画什么。换一个问题就从头来（外面用 requestKey 当 key 重置）。 */
export function useAsk({ snap, me, i, act, busy, net, look }: Props): Asked | null {
  const q = i.request, sel = q?.selection, id = snap.match + "/" + (i.requestKey ?? i.stateId);
  const [state, setState] = useState<{ id: string; tiles: string[]; edges: Record<string, boolean>; crops: Record<string, string>; pick: string | null; set: string[]; mate?: boolean; pens?: Map<string, Count> }>({ id, tiles: [], edges: {}, crops: {}, pick: null, set: [] });
  const d = state.id === id ? state : { id, tiles: [], edges: {}, crops: {}, pick: null, set: [] } as typeof state, put = (x: Partial<typeof d>) => { cue("tap"); setState({ ...d, ...x }); };
  // 组队时可以改在队友农场上弄；自己这边没地方弄，就直接看队友那边
  const own = q?.farm, stuck = !!own && (own.farmType === "plow" ? !own.selectableTiles.length : (own.farmType === "room" || own.farmType === "stable") && !own.maxSelections && !(own as { specialStablePositions?: Tile[] }).specialStablePositions?.length);
  const other = q?.partner, mate = other ? d.mate ?? stuck : false, f = mate ? other!.farm : own, land = mate ? snap.view!.players.find(p => p.id === other!.playerId) ?? me : me, extra = mate ? { partner: true } : {}, owner = mate ? land.id : undefined;
  const built = useMemo(() => new Set(land.fenceSegments.map(x => x.edge)), [land.fenceSegments]);
  const canEdge = useMemo(() => new Set(f?.farmType === "fence" ? f.selectableEdges : []), [f]);
  const fences = useMemo(() => {
    if (f?.farmType !== "fence") return []; const base = new Set(ring(d.tiles).filter(e => !built.has(e) && canEdge.has(e)));
    for (const [e, on] of Object.entries(d.edges)) if (on) base.add(e); else base.delete(e); return [...base].sort();
  }, [f, d.tiles, d.edges, built, canEdge]);
  const [price, setPrice] = useState<{ of: string; is: Price | null } | null>(null), line = (mate ? "队友 " : "") + fences.join(" ");
  useEffect(() => { if (!fences.length || !i.requestKey) return; let live = true; const t = setTimeout(() => void net.quote(i.requestKey!, fences, mate).then(is => { if (live) setPrice({ of: line, is }); }), 90); return () => { live = false; clearTimeout(t); }; }, [line, i.requestKey, mate]);
  if (!q || i.stateId !== "wait") return null;
  const choose = (value: string, payload?: Record<string, unknown>) => void act({ t: "choice", value, ...(payload ? { payload } : {}) }), commit = (payload: Record<string, unknown>) => void act({ t: "select", payload: { ...payload, ...extra } });
  const none = new Map<string, Mark>(), options = q.options ?? [], others = options.filter(o => o.value !== "confirm");
  const src = i.sourceCard && metaOf(i.sourceCard) ? i.sourceCard : undefined;
  const wrap = (body: ReactNode, note?: ReactNode, title = titleOf(i)) => <section className="ag-ask" data-kind={q.kind} data-testid="ag-ask"><header><h2><Rich text={title}/></h2>{src && <button type="button" className="ag-from" onClick={() => look(src)}>{cardName(src)}</button>}</header>{other && <div className="ag-seg" role="group" aria-label="在谁的农场上">{[false, true].map(x => <button type="button" key={String(x)} aria-pressed={mate === x} disabled={!x && stuck} onClick={() => { cue("tap"); setState({ id, tiles: [], edges: {}, crops: {}, pick: null, set: [], mate: x }); }}>{x ? `替${snap.view!.players.find(p => p.id === other.playerId)?.name ?? "队友"}弄` : "自己的农场"}</button>)}</div>}{note && <p>{note}</p>}{body}</section>;
  const rest = others.map(o => <button type="button" key={o.value} className="ag-btn" disabled={busy || o.disabled} onClick={() => choose(o.value)}>{<Say o={o} src={i.sourceCard}/>}</button>);
  const toggle = (k: string, most: number) => put({ tiles: d.tiles.includes(k) ? d.tiles.filter(x => x !== k) : most === 1 ? [k] : d.tiles.length < most ? [...d.tiles, k] : d.tiles });

  if (f?.farmType === "plow" || f?.farmType === "room" || f?.farmType === "stable") {
    const most = f.farmType === "plow" ? 1 : f.maxSelections, special = new Set((f as { specialStablePositions?: Tile[] }).specialStablePositions?.map(key)), all = [...f.selectableTiles.map(key), ...special], marks = new Map(all.map(k => [k, { on: d.tiles.includes(k), show: ({ plow: "field", room: "room", stable: "stable" } as const)[f.farmType] }]));
    const what = { plow: "犁田", room: "盖房间", stable: "建畜栏" }[f.farmType], n = d.tiles.length;
    const send = () => { const tiles = d.tiles.map(tileOf); if (f.farmType === "plow") commit({ tile: tiles[0] }); else if (f.farmType === "room") commit({ rooms: tiles }); else { const x = d.tiles.find(k => special.has(k) && !f.selectableTiles.some(t => key(t) === k)); commit({ stables: d.tiles.filter(k => k !== x).map(tileOf), ...(x ? { specialStable: tileOf(x) } : {}) }); } };
    const price = mate ? other!.prices[Math.max(1, n) - 1] : undefined, fee = price && Object.keys(price).length > 0 && <>{n > 1 ? `${n} 处要 ` : "要 "}<Pile of={price} size={18}/></>;
    return { farm: true, owner, marks, onTile: k => { if (most === 1 && d.tiles[0] === k) { if (!busy) send(); } else toggle(k, most); }, panel: wrap(<Row>{rest}<Go disabled={busy || !n} onClick={send}>{n > 1 ? `${what}，${n} 处` : what}</Go></Row>, fee || most > 1 || n ? <>{most > 1 ? `最多选 ${most} 格，已选 ${n} 格` : null}{fee && most > 1 ? "，" : null}{fee}{most === 1 && n ? <>{fee ? "，" : ""}再点一下这格就定了</> : null}</> : null) };
  }
  if (f?.farmType === "sow") {
    const used: Record<string, number> = {}; for (const c of Object.values(d.crops)) used[c] = (used[c] ?? 0) + 1;
    const name = (x: typeof f.selectableFields[number]) => x.sourceCard ? "card:" + x.sourceCard + ":" + (x.groupKey ?? "") + key(x.tile) : key(x.tile), most = Math.min(f.maxSelections ?? 99, f.maxSeedSelections ?? 99), n = Object.keys(d.crops).length;
    const next = (x: typeof f.selectableFields[number]) => { const k = name(x), now = d.crops[k], list = x.allowedCrops.filter(c => (me.resources[c as "grain"] ?? 0) - (used[c] ?? 0) + (now === c ? 1 : 0) > 0), at = list.indexOf(now ?? "") + 1, crops = { ...d.crops }; delete crops[k]; if (list[at] && Object.keys(crops).length < most) crops[k] = list[at]; put({ crops }); };
    const farm = f.selectableFields.filter(x => !x.sourceCard), cards = f.selectableFields.filter(x => x.sourceCard);
    return { farm: true, marks: new Map(farm.map(x => [key(x.tile), { on: !!d.crops[name(x)], crop: d.crops[name(x)] }])), onTile: k => { const x = farm.find(y => key(y.tile) === k); if (x) next(x); },
      panel: wrap(<>{cards.length > 0 && <Row>{cards.map(x => <button type="button" key={name(x)} className="ag-btn" aria-pressed={!!d.crops[name(x)]} onClick={() => next(x)}>{cardName(x.sourceCard!)}{d.crops[name(x)] ? <Bit k={d.crops[name(x)]}/> : "，空着"}</button>)}</Row>}
        <Row>{rest}<Go disabled={busy || n < (f.minSelections ?? 1)} onClick={() => commit({ crops: f.selectableFields.filter(x => d.crops[name(x)]).map(x => ({ ...x.tile, ...(x.sourceCard ? { sourceCard: x.sourceCard } : {}), ...(x.groupKey ? { groupKey: x.groupKey } : {}), crop: d.crops[name(x)] })) })}>{n ? `播种 ${n} 块` : "播种"}</Go></Row></>,
        <>再点一次换作物。谷种 {me.resources.grain - (used.grain ?? 0)}，菜种 {me.resources.vegetable - (used.vegetable ?? 0)}</>) };
  }
  if (f?.farmType === "fence") {
    const taken = new Set([...land.fields, ...land.roomTiles].map(key)), marks = new Map<string, Mark>();
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) { const k = r + "-" + c; if (!taken.has(k) && ring([k]).some(e => canEdge.has(e))) marks.set(k, { on: d.tiles.includes(k) }); }
    const p = price?.of === line ? price.is : null, wood = (f as { fenceSource?: unknown }).fenceSource ? null : p?.woodCost;
    return { farm: true, owner, marks, onTile: k => put({ tiles: d.tiles.includes(k) ? d.tiles.filter(x => x !== k) : [...d.tiles, k], edges: {} }), edges: canEdge, chosen: new Set(fences), onEdge: e => put({ edges: { ...d.edges, [e]: !fences.includes(e) } }),
      panel: wrap(<Row>{rest}{fences.length > 0 && <button type="button" className="ag-btn quiet" onClick={() => put({ tiles: [], edges: {} })}>重画</button>}<Go disabled={busy || !p?.valid || !p.affordable} onClick={() => commit({ edges: fences })}>{fences.length ? `围 ${fences.length} 段` : "围起来"}</Go></Row>,
        !fences.length ? "相邻的格子会圈成一块牧场。想隔开，就点中间那条线" : !p ? "正在算木材…" : !p.valid ? "围栏要首尾相接，并且挨着已有的牧场" : !p.affordable ? `要 ${p.woodCost} 木材，你有 ${me.resources.wood}` : wood ? `花 ${wood} 木材，还剩 ${me.resources.wood - wood}` : "不用花木材") };
  }
  if (sel) {
    const least = sel.minSelections ?? 0, most = sel.maxSelections, n = sel.selectableCards ? d.set.length : d.tiles.length, ok = sel.allowedSelectionCounts ? sel.allowedSelectionCounts.includes(n) : n >= least && n <= most;
    const groups = sel.validPositionGroups?.map(g => g.map(key).sort().join()), fits = !groups || groups.includes([...d.tiles].sort().join());
    if (sel.selectableCards) return { marks: none, panel: wrap(<><Hand ids={sel.selectableCards} on={d.set} pick={c => put({ set: d.set.includes(c) ? d.set.filter(x => x !== c) : most === 1 ? [c] : d.set.length < most ? [...d.set, c] : d.set })} look={look}/><Row>{rest}<Go disabled={busy || !ok} onClick={() => commit({ cardIds: d.set })}>选好了 {n}/{most}</Go></Row></>) };
    return { farm: true, marks: new Map((sel.selectablePositions ?? []).map(t => [key(t), { on: d.tiles.includes(key(t)) }])), onTile: k => toggle(k, most), panel: wrap(<Row>{rest}<Go disabled={busy || !ok || !fits} onClick={() => commit({ positions: d.tiles.map(tileOf) })}>{n ? `选这 ${n} 格` : least ? "选好了" : "不选"}</Go></Row>, src ? <Rich text={maybe(`cardFaces.${src}.description`)}/> : null) };
  }
  if (q.water && me.water) {
    const w = q.water, farm = me.water, skip = options.some(o => o.value === "skip") && <button type="button" className="ag-btn" disabled={busy} onClick={() => choose("skip")}>{w.kind === "cut" ? "算了" : "不挖"}</button>;
    if (w.kind === "canal") {
      const picks = d.tiles, n = picks.length, can = n < w.max ? reach([...farm.canals, ...picks], w.edges).filter(e => !picks.includes(e)) : [];
      return { farm: true, marks: none, dig: { can, picks, on: e => put({ tiles: picks.includes(e) ? keep(farm.canals, picks.filter(x => x !== e)) : [...picks, e] }) },
        panel: wrap(<Row>{skip}<Go disabled={busy || n < Math.max(1, w.min)} onClick={() => choose("confirm", { edges: picks })}>{n ? `挖 ${n} 段` : "挖水渠"}</Go></Row>, w.free ? "免费挖 1 段，要接着河或已有的水渠" : <>点格子之间的线，要接着河或已有的水渠。最多 {w.max} 段，{n ? `花 ${n} 木材` : "每段 1 木材"}</>, w.free ? "挖 1 段水渠" : "挖水渠") };
    }
    if (w.kind === "mill") return { farm: true, marks: new Map(w.tiles.map(t => [key(t), { on: d.tiles.includes(key(t)), label: Math.min(4, wet(farm.canals, [t])) + " 级" }])), onTile: k => put({ tiles: [k] }), panel: wrap(<Row><Go disabled={busy || !d.tiles.length} onClick={() => choose("confirm", { tile: tileOf(d.tiles[0]) })}>放在这里</Go></Row>, "挨着几条水就是几级，级数越高奖励越多。以后再挖水渠也能升级", `「${cardName(w.id)}」放在哪里`) };
    if (w.kind === "cut") return { farm: true, marks: new Map(Object.keys(w.trees).map(k => [k, { on: d.tiles.includes(k) }])), onTile: k => put({ tiles: [k] }), panel: wrap(<Row>{skip}<Go disabled={busy || !d.tiles.length} onClick={() => choose("confirm", { tile: tileOf(d.tiles[0]) })}>{d.tiles.length ? `砍倒，拿 ${w.trees[d.tiles[0]]} 木材` : "砍倒"}</Go></Row>, "树是几级就得几木材，整棵一起砍", "砍哪棵果树") };
    const brew = d.pick ? +d.pick : 0, n = d.tiles.length, spots = d.tiles.map(tileOf), left = w.fruit - n - brew;
    // 拿掉一棵以后，接不上的跟着拿掉
    const settle = (list: string[]) => { const out: string[] = []; for (let rest = list; ;) { const k = rest.find(x => roots(farm.trees, out.map(tileOf), tileOf(x))); if (!k) return out; out.push(k); rest = rest.filter(x => x !== k); } };
    return { farm: true, marks: new Map(w.tiles.filter(t => d.tiles.includes(key(t)) || left > 0 && roots(farm.trees, spots, t)).map(t => [key(t), { on: d.tiles.includes(key(t)), ...(wet(farm.canals, [t]) ? { label: "水 " + wet(farm.canals, [t]) } : {}) }])), onTile: k => put({ tiles: d.tiles.includes(k) ? settle(d.tiles.filter(x => x !== k)) : [...d.tiles, k] }),
      panel: wrap(<>{w.cider && <ul className="ag-trades"><li><span><Bit k="fruit"/><i aria-label="换">→</i><Bit k="cider"/>酿苹果酒</span><Stepper n={brew} max={brew + left} set={x => put({ pick: String(x) })} label="瓶"/></li></ul>}<Row><Go disabled={busy || !n && !brew} onClick={() => choose("confirm", { trees: spots, cider: brew })}>{[n ? `种 ${n} 棵` : "", brew ? `酿 ${brew} 瓶` : ""].filter(Boolean).join("，") || "种果树"}</Go></Row></>, <>点空地种树，新树要挨着旧树。挨着水才会长。还剩 {left} 水果</>, "用水果做什么") };
  }
  if (q.team) return { marks: none, panel: wrap(<Market key={id} mine={q.team.mine} theirs={q.team.theirs} name={snap.view!.players.find(p => p.id === q.team!.playerId)?.name ?? "队友"} busy={busy} send={x => choose("confirm", x)}/>) };
  switch (q.kind) {
    case "feed": case "heating": return { marks: none, panel: wrap(<Feed key={id} i={i} me={me} busy={busy} choose={choose}/>) };
    case "animal-reorg": return animals({ i, me, busy, choose, wrap, at: d.pens, pick: d.pick as Animal | null, set: (pens, pick) => setState({ ...d, pens, pick }) });
    case "solo-hand-selection": return { marks: none, panel: <KeepHand key={id} i={i} busy={busy} act={act} look={look}/> };
    case "resource-quantity-select": return { marks: none, panel: wrap(<Amount key={id} have={q.availableByResource as Amounts} least={q.requireAtLeastOne ? 1 : 0} busy={busy} send={resourceCounts => commit({ resourceCounts })}/>) };
    case "resource-batch-exchange-select": return { marks: none, panel: wrap(<Batch key={id} give={q.discardAvailableByResource as Amounts} get={q.receiveResources as string[]} most={q.maxTotal as number} least={q.requireAtLeastOne ? 1 : 0} busy={busy} send={resourceBatchExchange => commit({ resourceBatchExchange })}/>) };
    case "confirm-next-player": return { marks: none, panel: wrap(<Row>{(snap.view!.undo || snap.view!.undoAll) && <button type="button" className="ag-btn" data-testid="ag-undo" disabled={busy} onClick={() => { cue("undo"); void act({ t: "undo", whole: !snap.view!.undo }); }}>撤销</button>}<Go disabled={busy} onClick={() => choose("confirm")}>结束回合</Go></Row>, "还能撤销，也可以先用随时能用的牌") };
    case "confirm-player-switch": { const to = snap.view!.players[q.toPlayerIndex as number]?.name ?? "下一位"; return { marks: none, panel: wrap(<Row><Go disabled={busy} onClick={() => choose("confirm")}>交给{to}</Go></Row>, null, `接下来${to}要做选择`) }; }
    case "engine-blocked": return { marks: none, panel: wrap(<Row>{(snap.view!.undo || snap.view!.undoAll) && <Go disabled={busy} onClick={() => { cue("undo"); void act({ t: "undo", whole: snap.view!.undoAll }); }}>退回去，重新派人</Go>}</Row>, maybe(String(q.reasonKey ?? "")) || "照这样走不下去了，换个做法", "这一步卡住了") };
  }
  // 普通选项
  const multi = q.multiSelect as { valuePrefix: string; minSelections: number; maxSelections: number } | undefined, needed = Number(i.promptParams?.needed ?? 0);
  if (multi || needed > 1) {
    const least = multi?.minSelections ?? needed, most = multi?.maxSelections ?? needed, n = d.set.length;
    return { marks: none, panel: wrap(<><div className="ag-options">{options.map(o => <button type="button" key={o.value} className="ag-option" aria-pressed={d.set.includes(o.value)} disabled={busy || o.disabled} onClick={() => put({ set: d.set.includes(o.value) ? d.set.filter(x => x !== o.value) : d.set.length < most ? [...d.set, o.value] : d.set })}>{<Say o={o} src={i.sourceCard}/>}</button>)}</div><Row><Go disabled={busy || n < least} onClick={() => choose((multi?.valuePrefix ?? "") + options.filter(o => d.set.includes(o.value)).map(o => o.value).join(","))}>选好了 {n}/{most}</Go></Row></>) };
  }
  // 选项指着农场上某一格的，直接点那一格
  const marks = new Map<string, Mark>(), target = new Map<string, string>();
  for (const o of options) { const t = o.target as { playerId: string; positions: Tile[] } | undefined; if (t?.playerId === me.id && !o.disabled) for (const p of t.positions) if (!target.has(key(p))) { target.set(key(p), o.value); marks.set(key(p), { on: d.pick === o.value }); } }
  const cards = options.filter(cardOf), plain = options.filter(o => !cards.includes(o)), pass = plain.filter(o => PASS.test(o.value)), acts = plain.filter(o => !pass.includes(o)), picked = options.find(o => o.value === d.pick);
  const solo = q.moorSolo as { currentCardId: string } | undefined, deed = solo && (snap.view!.moor as { specialActionCards: { id: string; actions: string[] }[] }).specialActionCards.find(c => c.id === solo.currentCardId);
  const text = deed ? "这一轮的特别行动牌：" + deed.actions.map(a => maybe("moor.specialActions." + a)).join("、") : src && !cards.length ? <Rich text={maybe(`cardFaces.${src}.description`)}/> : i.promptKey?.startsWith("actions.") ? "从下面选一项" : null;
  return { marks, onTile: k => put({ pick: target.get(k) ?? null }), farm: marks.size > 0, panel: wrap(<>
    {cards.length > 0 && <Hand ids={cards.map(o => cardOf(o)!)} on={picked && cardOf(picked) ? [cardOf(picked)!] : []} off={cards.filter(o => o.disabled).map(o => cardOf(o)!)} pick={c => put({ pick: cards.find(o => cardOf(o) === c)!.value })} look={look}/>}
    {acts.length > 0 && <div className="ag-options" data-many={acts.length > 4 || undefined}>{acts.map(o => <button type="button" key={o.value} className="ag-option" data-value={o.value} aria-pressed={d.pick === o.value || undefined} disabled={busy || o.disabled} onClick={() => choose(o.value)}><Choice o={o} src={i.sourceCard}/>{o.disabled && o.disabledReasonKey && <small>{maybe(o.disabledReasonKey) || "现在条件不够"}</small>}</button>)}</div>}
    {(pass.length > 0 || cards.length > 0 || picked) && <Row>{pass.map(o => <button type="button" key={o.value} className={acts.length || cards.length ? "ag-btn quiet" : "ag-btn main"} disabled={busy} onClick={() => choose(o.value)}>{o.value === "continue" ? "接着走" : o.value === "__pass__" ? "都不用了" : <Say o={o}/>}</button>)}
      {(cards.length > 0 || picked) && <Go disabled={busy || !picked} onClick={() => choose(d.pick!)}>{!picked ? "先选一张" : cardOf(picked) ? (metaOf(cardOf(picked)!)?.type === "major" ? "建" : "打出") + cardName(cardOf(picked)!) : "就选这里"}</Go>}</Row>}
  </>, text, solo ? "要不要换一张特别行动牌" : undefined) };
}
/** 流程里的下一步常常只有「选一格行动」这样的名字，补上短名字。 */
const Choice = ({ o, src }: { o: Option; src?: string }) => { const s = /^actions\.([\w-]+)\.name$/.exec(o.labelKey)?.[1]; return <>{s === o.value ? <><b>{spaceName(s)}</b><small>{spaceText(s)}</small></> : <Say o={o} src={src}/>}</>; };

/** 横着排的牌：点一下选中，再点「看全文」。 */
export function Hand({ ids, on, off, pick, look }: { ids: string[]; on: string[]; off?: string[]; pick: (id: string) => void; look: (id: string) => void }) {
  const last = on.at(-1);
  return <div className="ag-hand"><div className="ag-cards">{ids.map(id => <Card key={id} id={id} picked={on.includes(id)} off={off?.includes(id)} onClick={() => { cue("card"); if (off?.includes(id)) look(id); else pick(id); }}/>)}</div>
    {last && <p className="ag-full"><b>{cardName(last)}</b><Rich text={maybe(`cardFaces.${last}.description`)}/> <button type="button" onClick={() => look(last)}>看大图</button></p>}</div>;
}

/** 收获喂养、供暖：先替玩家配好最划算的换法，再让他自己改。 */
function Feed({ i, me, busy, choose }: { i: Interaction; me: PlayerState; busy: boolean; choose: (v: string, p?: Record<string, unknown>) => void }) {
  const q = i.request!, heat = q.kind === "heating", want = heat ? "fuel" : "food", need = heat ? q.required ?? 0 : q.remaining ?? 0, have = me.resources, ate = heat ? 0 : Number(q.foodUsed ?? 0);
  const [sales, setSales] = useState(() => new Map(fill(q, have, want).map(s => [tradeKey(s), s.count])));
  const trades = (q.exchangeCatalog ?? []).filter(t => (t.to[want] ?? 0) > 0 && (sales.get(tradeKey(t)) || room(q, have, sales, t) > 0));
  const got = (q.exchangeCatalog ?? []).reduce((n, t) => n + (t.to[want] ?? 0) * (sales.get(tradeKey(t)) ?? 0), 0), total = (have[want] ?? 0) + got, paid = Math.min(need, total), short = need - paid;
  const change = (t: Trade, n: number) => { const next = new Map(sales); if (n) next.set(tradeKey(t), n); else next.delete(tradeKey(t)); setSales(next); };
  const picked = (q.exchangeCatalog ?? []).filter(t => sales.get(tradeKey(t))).map(t => ({ sourceId: t.sourceId, exchangeIndex: t.exchangeIndex, count: sales.get(tradeKey(t))! }));
  return <div className="ag-feed"><p className="ag-need" data-short={short > 0 || undefined}><Bit k={want} size={26}/><b>{paid + ate}/{need + ate}</b><span>{ate > 0 && `手上的 ${ate} 食物已经吃掉${need ? "" : "，全家吃饱了"}。`}{!heat && !need && !got ? `还剩 ${total}，不用再换` : short > 0 ? heat ? `还差 ${short} 燃料，会有 ${Math.min(short, Number(q.maxNewSickWorkers ?? short))} 人生病` : `还差 ${short} 食物，要拿 ${short} 张乞讨牌，每张扣 3 分` : got ? `${ate ? "" : `手上 ${have[want] ?? 0}，`}换来 ${got}，用完还剩 ${total - need}` : `手上够用，用完还剩 ${total - need}`}</span></p>
    {trades.length > 0 && <ul className="ag-trades">{trades.map(t => { const n = sales.get(tradeKey(t)) ?? 0; return <li key={tradeKey(t)}><span><Pile of={t.from}/><i aria-label="换">→</i><Pile of={t.to}/><small>{t.sourceId === "__basic__" ? "直接换" : cardName(t.sourceId)}</small></span><Stepper n={n} max={n + room(q, have, sales, t)} set={x => change(t, x)} label="次"/></li>; })}</ul>}
    <Row><Go disabled={busy} onClick={() => choose("confirm", { selections: picked, ...(heat ? { fuelUsed: paid } : {}) })}>{short > 0 ? heat ? "只能这样了" : `拿 ${short} 张乞讨牌` : heat ? "生火" : "开饭"}</Go></Row></div>;
}

/** 数量选择：每种最多 have 个。 */
function Amount({ have, least, busy, send }: { have: Amounts; least: number; busy: boolean; send: (x: Amounts) => void }) {
  const [n, setN] = useState<Amounts>({}), sum = Object.values(n).reduce((a, b) => a + (b ?? 0), 0), list = GOODS.filter(k => have[k]);
  return <><ul className="ag-trades">{list.map(k => <li key={k}><span><Bit k={k}/>{good(k)}<small>有 {have[k]}</small></span><Stepper n={n[k] ?? 0} max={have[k]!} set={x => setN({ ...n, [k]: x })} label={good(k)}/></li>)}</ul><Row><Go disabled={busy || sum < least} onClick={() => send(n)}>{sum ? `就这 ${sum} 个` : "都不选"}</Go></Row></>;
}
function Batch({ give, get, most, least, busy, send }: { give: Amounts; get: string[]; most: number; least: number; busy: boolean; send: (x: { discard: Amounts; receive: Amounts }) => void }) {
  const [a, setA] = useState<Amounts>({}), [b, setB] = useState<Amounts>({}), sum = (x: Amounts) => Object.values(x).reduce((n, v) => n + (v ?? 0), 0), out = sum(a), back = sum(b);
  return <><h3>交出</h3><ul className="ag-trades">{GOODS.filter(k => give[k]).map(k => <li key={k}><span><Bit k={k}/>{good(k)}<small>有 {give[k]}</small></span><Stepper n={a[k] ?? 0} max={out >= most ? a[k] ?? 0 : give[k]!} set={x => setA({ ...a, [k]: x })} label={good(k)}/></li>)}</ul>
    <h3>换回</h3><ul className="ag-trades">{get.map(k => <li key={k}><span><Bit k={k}/>{good(k)}</span><Stepper n={b[k as "wood"] ?? 0} max={back >= out ? b[k as "wood"] ?? 0 : most} set={x => setB({ ...b, [k]: x })} label={good(k)}/></li>)}</ul>
    <Row><Go disabled={busy || out !== back || out < least} onClick={() => send({ discard: a, receive: b })}>{!out ? "不换" : out === back ? `换 ${out} 个` : `还要选 ${out - back} 个换回`}</Go></Row></>;
}

/** 组队的集市：每种货物要么给，要么拿；动一种付 1 个给公家。 */
function Market({ mine, theirs, name, busy, send }: { mine: Amounts; theirs: Amounts; name: string; busy: boolean; send: (x: { give: Amounts; take: Amounts }) => void }) {
  const [n, setN] = useState<Amounts>({}), list = GOODS.filter(k => (mine[k] ?? 0) > 1 || theirs[k]), give: Amounts = {}, take: Amounts = {};
  for (const k of list) { const x = n[k] ?? 0; if (x > 0) take[k] = x; else if (x < 0) give[k] = -x; } const fee = marketFee(give, take), any = Object.keys(fee).length > 0;
  return <><ul className="ag-trades ag-market">{list.map(k => { const x = n[k] ?? 0; return <li key={k}><span><Bit k={k}/><span><b>{x > 0 ? `拿来 ${x}` : x < 0 ? `送出 ${-x}` : good(k)}</b><small>你 {mine[k] ?? 0}，{name} {theirs[k] ?? 0}</small></span></span>
    <span className="ag-step" role="group" aria-label={good(k)}><button type="button" aria-label={"送出" + good(k)} disabled={x <= -Math.max(0, (mine[k] ?? 0) - 1)} onClick={() => { cue("tap"); setN({ ...n, [k]: x - 1 }); }}>送</button><button type="button" aria-label={"拿来" + good(k)} disabled={x >= (theirs[k] ?? 0)} onClick={() => { cue("tap"); setN({ ...n, [k]: x + 1 }); }}>拿</button></span></li>; })}</ul>
    <Row>{any && <span className="ag-fee">付给公家 <Pile of={fee} size={18}/></span>}<Go disabled={busy || !any} onClick={() => send({ give, take })}>成交</Go></Row></>;
}

/** 单人局从更多的牌里留 7 张。 */
function KeepHand({ i, busy, act, look }: { i: Interaction; busy: boolean; act: Act; look: (id: string) => void }) {
  const groups = i.request!.groups ?? [], [on, setOn] = useState<string[]>([]), done = groups.every(g => g.cardIds.filter(c => on.includes(c)).length === g.keepCount);
  return <section className="ag-ask" data-kind="hand" data-testid="ag-ask"><header><h2>挑出你的起手牌</h2></header>{groups.map(g => { const n = g.cardIds.filter(c => on.includes(c)).length; return <div key={g.id}><h3>{g.kind.startsWith("occ") ? "职业" : "小改良"}：留 {g.keepCount} 张，已选 {n}</h3><Hand ids={g.cardIds} on={g.cardIds.filter(c => on.includes(c))} look={look} pick={c => setOn(on.includes(c) ? on.filter(x => x !== c) : n < g.keepCount ? [...on, c] : on)}/></div>; })}
    <Row><Go disabled={busy || !done} onClick={() => void act({ t: "hand", submission: { groups: groups.map(g => ({ kind: g.kind, cardIds: g.cardIds.filter(c => on.includes(c)) })) } })}>就这些</Go></Row></section>;
}

/** 轮抽：每次职业、小改良各留一张。 */
export function DraftPanel({ snap, me, act, busy, look }: { snap: AgSnapshot; me: PlayerState; act: Act; busy: boolean; look: (id: string) => void }) {
  const d = snap.view!.draft, [occ, setOcc] = useState<string | null>(null), [minor, setMinor] = useState<string | null>(null);
  useEffect(() => { setOcc(null); setMinor(null); }, [d?.opportunityKey]);
  if (!d) return null; void me;
  const pool = d.pool, kept = [...d.kept.occ, ...d.kept.minor], ready = !!pool && (!pool.occ.length || !!occ) && (!pool.minor.length || !!minor);
  return <section className="ag-draft" data-testid="ag-draft"><h2>轮抽：第 {d.round ?? 1} 轮</h2>
    {d.kind === "selecting" && pool ? <><p>职业和小改良各留 1 张，其余传给下一位</p>
      {pool.occ.length > 0 && <><h3>职业</h3><Hand ids={pool.occ} on={occ ? [occ] : []} pick={setOcc} look={look}/></>}{pool.minor.length > 0 && <><h3>小改良</h3><Hand ids={pool.minor} on={minor ? [minor] : []} pick={setMinor} look={look}/></>}
      <Row><Go disabled={busy || !ready} onClick={() => void act({ t: "draft", pick: { opportunityKey: d.opportunityKey!, ...(occ ? { occCardId: occ } : {}), ...(minor ? { minorCardId: minor } : {}) } })}>{ready ? "留下这两张" : "还没选好"}</Go></Row></> : <p role="status">你选好了，等其他人</p>}
    {kept.length > 0 && <><h3>已经留下 {kept.length} 张</h3><div className="ag-cards">{kept.map(c => <Card key={c} id={c} onClick={() => look(c)}/>)}</div></>}
  </section>;
}
export function ParentsPanel({ snap, act, busy }: { snap: AgSnapshot; act: Act; busy: boolean }) {
  const p = snap.view!.parents, [mother, setMother] = useState(p?.mother.length === 1 ? p.mother[0] : ""), [father, setFather] = useState(p?.father.length === 1 ? p.father[0] : "");
  if (!p) return <section className="ag-draft"><h2>选父母</h2><p role="status">你选好了，等其他人</p></section>;
  return <section className="ag-draft" data-testid="ag-parents"><h2>选你家的父母</h2><h3>母亲</h3><div className="ag-cards wide">{p.mother.map(c => <ParentCard key={c} id={c} picked={c === mother} onClick={() => { cue("card"); setMother(c); }}/>)}</div><h3>父亲</h3><div className="ag-cards wide">{p.father.map(c => <ParentCard key={c} id={c} picked={c === father} onClick={() => { cue("card"); setFather(c); }}/>)}</div>
    <Row><Go disabled={busy || !mother || !father} onClick={() => void act({ t: "parents", mother, father })}>就这一家</Go></Row></section>;
}

/* ── 安置牲口 ── */
type Z = Zone & { allowedAnimalType?: Animal | null; maxAnimalTypes?: number; displayOwnerName?: string };
type Count = Partial<Record<Animal, number>>;
const count = (z: Z): Count => z.animalCounts && Object.values(z.animalCounts).some(Boolean) ? z.animalCounts : z.animalType ? { [z.animalType]: z.animalCount } : {};
const total = (c: Count) => ANIMALS.reduce((n, a) => n + (c[a] ?? 0), 0);
/** 牲口直接在农场上搬：拖一群过去，或者先点种类再点围栏一只一只放。牌上的位置不在农场里，用加减按钮。 */
function animals({ i, me, busy, choose, wrap, at: held, pick, set }: { i: Interaction; me: PlayerState; busy: boolean; choose: (v: string, p?: Record<string, unknown>) => void; wrap: (b: ReactNode, n?: ReactNode) => ReactNode; at?: Map<string, Count>; pick: Animal | null; set: (at: Map<string, Count>, pick: Animal | null) => void }): Asked {
  const zones = i.request!.zones as Z[], at = held ?? new Map(zones.map(z => [z.id, count(z)])), kinds = ANIMALS.filter(a => me.resources[a] > 0), offer = i.request!.reserveCooking as { catalog: Trade[] } | undefined;
  const loose = (m: Map<string, Count>, a: Animal) => me.resources[a] - [...m.values()].reduce((n, c) => n + (c[a] ?? 0), 0);
  const fits = (m: Map<string, Count>, z: Z, a: Animal) => {
    const c = m.get(z.id)!, used = total(c); if (used >= z.capacity || loose(m, a) <= 0) return false;
    if (z.allowedAnimalType && z.allowedAnimalType !== a || z.allowedAnimalTypes && !z.allowedAnimalTypes.includes(a)) return false;
    const others = ANIMALS.filter(x => x !== a && c[x]).length; if (z.allowedAnimalType === null ? !c[a] && others >= (z.maxAnimalTypes ?? 9) : others) return false;
    return !(z.occupancyGroup && z.occupiedZoneLimit !== undefined && !used && zones.filter(x => x.occupancyGroup === z.occupancyGroup && total(m.get(x.id)!) > 0).length >= z.occupiedZoneLimit);
  };
  const add = (m: Map<string, Count>, z: Z, a: Animal, by: number) => new Map(m).set(z.id, { ...m.get(z.id), [a]: (m.get(z.id)![a] ?? 0) + by });
  // 农场上的每一格属于哪个围栏、畜栏或房间
  const spot = new Map<string, Z>(); for (const z of zones) { const p = me.pastures.find(x => x.id === z.id); const own = spotOf(z); for (const t of p?.tiles ?? (own ? [own] : [])) spot.set(key(t), z); }
  const inside = new Set([...spot.values()].map(z => z.id)), off = zones.filter(z => !inside.has(z.id)), extra = kinds.filter(a => loose(at, a) > 0), now = pick && loose(at, pick) > 0 ? pick : extra[0] ?? null;
  const marks = new Map<string, Mark>(), tag = new Map<string, string>(), named = new Set<string>();
  for (const [k, z] of spot) { const n = total(at.get(z.id)!), room = !!now && fits(at, z, now); if (room || n) marks.set(k, { quiet: !room }); if (!named.has(z.id) && (n || room)) { named.add(z.id); tag.set(k, `${n}/${z.capacity}`); } }
  const tap = (k: string) => {
    const z = spot.get(k); if (!z) return; const c = at.get(z.id)!;
    if (now && fits(at, z, now)) { cue("animal", 0, ANIMALS.indexOf(now)); set(add(at, z, now, 1), now); } else { const a = ANIMALS.find(x => c[x]); if (a) { cue("pick"); set(add(at, z, a, -1), a); } }
  };
  const drove = (kind: string, from: string | null, to: string | null) => {
    const a = kind as Animal, src = from ? spot.get(from) : undefined, dst = to ? spot.get(to) : undefined; if (src && src === dst) return; let m = at;
    if (src) { const n = m.get(src.id)![a] ?? 0; m = add(m, src, a, -n); let moved = 0; if (dst) while (moved < n && fits(m, dst, a)) { m = add(m, dst, a, 1); moved++; } if (dst && !moved) return void cue("bad"); if (dst) while (moved++ < n) m = add(m, src, a, 1); }
    else { if (!dst || !fits(m, dst, a)) return void cue("bad"); while (fits(m, dst, a)) m = add(m, dst, a, 1); }
    cue("animal", 0, ANIMALS.indexOf(a)); set(m, a);
  };
  const out = () => zones.map(z => { const c = at.get(z.id)!, k = ANIMALS.filter(a => c[a]), { animalCounts, ...rest } = z; void animalCounts; return { ...rest, animalType: k.length === 1 ? k[0] : null, animalCount: total(c), ...(z.allowedAnimalType === null ? { animalCounts: Object.fromEntries(k.map(a => [a, c[a]])) } : {}) }; });
  const sales = offer?.catalog.filter(t => ANIMALS.some(a => t.from[a] && loose(at, a) >= t.from[a]!)) ?? [];
  return { farm: true, marks, zones: tag, onTile: tap, pens: at, drove, panel: wrap(<div className="ag-stalls">
    <div className="ag-tray" role="group" aria-label="还没安置的牲口">{extra.length ? extra.map(a => <button type="button" key={a} data-drove={a} aria-pressed={now === a} aria-label={`${good(a)}，还有 ${loose(at, a)} 只没住下`} onClick={() => { cue("tap"); set(at, a); }}><Bit k={a} size={42}/><b>{loose(at, a)}</b></button>) : <p>都住下了</p>}</div>
    {off.length > 0 && <ul className="ag-trades">{off.map(z => { const c = at.get(z.id)!, able = kinds.filter(a => c[a] || fits(at, z, a)); return <li key={z.id}><span><b>{z.cardId ? cardName(z.cardId) : "牌上"}</b><small>{total(c)}/{z.capacity}</small></span><span className="ag-kinds">{able.length ? able.map(a => <span key={a}><Bit k={a} size={24}/><Stepper n={c[a] ?? 0} max={(c[a] ?? 0) + (fits(at, z, a) ? 1 : 0)} set={x => set(add(at, z, a, x - (c[a] ?? 0)), a)} label={good(a)}/></span>) : <small>空着</small>}</span></li>; })}</ul>}
    {sales.length > 0 && <div className="ag-options">{sales.map(t => <button type="button" key={tradeKey(t)} className="ag-option" disabled={busy} onClick={() => choose("cook-reserve", { zones: out(), exchanges: [{ sourceId: t.sourceId, exchangeIndex: t.exchangeIndex, count: 1 }], requestKey: i.requestKey })}><span><Pile of={t.from}/>→<Pile of={t.to}/></span><small>用{cardName(t.sourceId)}煮掉</small></button>)}</div>}
    <Row><Go disabled={busy} onClick={() => choose("confirm", { zones: out() })}>{extra.length ? `放走 ${extra.map(a => loose(at, a) + " " + good(a)).join("、")}` : "就这样住"}</Go></Row></div>, "拖到围栏、畜栏或屋里，也可以点一格放一只") };
}
