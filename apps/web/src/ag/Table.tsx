import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import type { Goods, Option, PlayerState } from "../../../../packages/agricola/engine/index.mjs";
import type { AgSnapshot, AgView } from "../../../../packages/agricola/src/protocol.ts";
import { DraftPanel, ParentsPanel, useAsk, type Act, type Asked } from "./Ask.tsx";
import { Board, HARVESTS, Rounds } from "./Board.tsx";
import { useDrove, useSend } from "./drag.ts";
import { Tally } from "./Final.tsx";
import { Farm, herdTiles, key, Plan, tileOf, type Mark } from "./Farm.tsx";
import type { AgNet } from "./net.ts";
import { Num } from "./num.tsx";
import { Bit, Card, KIND, ParentCard, Piece, Pile, Sheet, tint } from "./parts.tsx";
import { Say } from "./Plain.tsx";
import { cue } from "./sfx.ts";
import { Harvest, lastHarvest, Lately, Story } from "./Story.tsx";
import { TEAM } from "./parts.tsx";
import { millName, millOn } from "./water.ts";
import { lacks, shortFood, whyNot } from "./why.ts";
import { cardName, maybe, metaOf, moorEffect, Rich, say, SEASON, spaceName, spaceText } from "./words.ts";

const people = (p: PlayerState) => p.workers.filter(w => w.isActive || w.isNewborn).length;
const cardsOf = (p: PlayerState) => ({ occupation: p.occupationPlayed, major: p.improvements.filter(c => metaOf(c)?.type === "major"), minor: [...new Set([...p.minorPlayed, ...p.improvements.filter(c => metaOf(c)?.type !== "major")])] });
type Page = "score" | "hand" | "major" | "log" | "played" | "any" | "moor" | null;

function Seats({ snap, look, set }: { snap: AgSnapshot; look: string; set: (id: string) => void }) {
  const v = snap.view!;
  return <div className="ag-seats" data-n={v.players.length}>{v.players.map((p, i) => { const s = snap.players[i], away = v.spaces.flatMap(x => x.takenBy).filter(t => t.playerId === p.id).length, left = Math.max(0, p.workers.filter(w => w.isActive).length - away), hand = p.occupationHand.length + p.minorHand.length;
    return <button type="button" key={p.id} data-seat={p.id} data-on={v.waiting.includes(i) || undefined} data-off={s && !s.online || undefined} aria-pressed={look === p.id} style={tint(p.color)} onClick={() => { cue("tap"); set(p.id); }} aria-label={`看${p.name}的农场`}>
      <strong>{snap.view!.team && <i className="ag-team">{TEAM[i % 2]}</i>}{p.name}{p.startPlayer && <i className="ag-first" title="起始玩家">先</i>}</strong><span><Piece k="farmer" color={p.color} size={14}/><b>{left}/{people(p)}</b><Bit k="food" size={15}/><b><Num v={p.resources.food} k={p.id + ":food"}/></b>{hand > 0 && <small>牌 {hand}</small>}{!!p.resources.begging && <small className="bad">乞讨 {p.resources.begging}</small>}</span><Plan p={p}/>{s?.auto && <em>代打</em>}</button>; })}</div>;
}
const LINE = ["wood", "clay", "reed", "stone", "food", "grain", "vegetable", "sheep", "boar", "cattle"] as const;
function Stock({ p, moor }: { p: PlayerState; moor: boolean }) {
  const more = moor ? ["horse", "fuel"] as const : p.water ? ["fruit", "cider"] as const : [];
  return <div className="ag-stock" data-player={p.id}>{[...LINE, ...more].map(k => <span key={k} data-res={k} data-none={!p.resources[k] || undefined} aria-label={say("resources." + k) + " " + p.resources[k]}><Bit k={k} size={20}/><Num v={p.resources[k]} k={p.id + ":" + k}/></span>)}</div>;
}

/** 轮到谁、收获还有多远。 */
function Status({ snap, me, send }: { snap: AgSnapshot; me: number; send: boolean }) {
  const v = snap.view!, next = HARVESTS.find(h => h >= v.round) ?? 14, p = v.players[me], need = p?.harvestRequirements as { food?: number; fuel?: number } | undefined, soon = next - v.round, who = v.waiting.filter(i => i !== me).map(i => v.players[i]?.name).join("、");
  const season = (v.season as { currentSeason?: string } | null)?.currentSeason, { lack, cover } = shortFood(p), now = season ? SEASON[season] : null;
  return <><div className="ag-status">{send && p && <span className="ag-token" data-grab=""><Piece k="farmer" color={p.color} size={34}/></span>}<p role="status">{v.waiting.includes(me) ? <><b>轮到你</b>{send && <small>拖小人派活</small>}</> : who ? <>等{who}</> : null}</p><p data-soon={!soon || undefined}>{soon ? `再过 ${soon} 轮收获` : "本轮结束收获"}{need?.food ? <>，要 {need.food}<Bit k="food" size={16}/>{lack > 0 && <b data-bad={soon < 2 && !cover || undefined}>{cover ? "，粮食能顶" : `，差 ${lack}`}</b>}</> : null}{need?.fuel ? <> {need.fuel}<Bit k="fuel" size={16}/></> : null}</p></div>{now && <p className="ag-season" data-season={season}><b>{now[0]}</b>{now[1]}</p>}</>;
}

type MoorCard = { id: string; actions: string[]; players: number[]; location: { kind: string; playerId?: string; inUse?: boolean } };
const TERRAIN: Record<string, string> = { "cut-peat": "moor", "fell-trees": "forest", "slash-and-burn": "forest" };
function Moor({ v, me, busy, pick }: { v: AgView; me: PlayerState | undefined; busy: boolean; pick: (card: string, id: string) => void }) {
  const list = (v.moor as { specialActionCards?: MoorCard[] } | null)?.specialActionCards ?? [], can = me?.moorSpecialActionAvailability as Record<string, Record<string, boolean>> | undefined;
  return <div className="ag-moor"><p className="ag-tip">这一回合可以不派人，改做一个特别行动。同一张牌别人也能再用一次，要付 2 食物</p>{list.filter(c => !/^solo-(draw|discard)$/.test(c.location.kind)).map(c => { const owner = v.players.find(p => p.id === c.location.playerId), down = c.location.kind === "playerFaceDown", mine = owner?.id === me?.id; return <section key={c.id} data-off={down || undefined}><h3>{!owner ? "公共牌" : mine ? "在你这里" : `在${owner.name}那里`}{down ? "，这一轮用完了" : owner && !mine ? "，借用付 2 食物" : ""}</h3><div className="ag-options">{c.actions.map(a => <button type="button" key={a} className="ag-option" disabled={busy || !can?.[c.id]?.cardUsable || !can[c.id][a]} onClick={() => pick(c.id, a)}><b>{maybe("moor.specialActions." + a)}</b><small>{moorEffect(a, v.players.length > 1 ? v.players.length : c.players.find(n => n > 1) ?? 1)}</small></button>)}</div></section>; })}</div>;
}

export function Table({ snap, me, act, busy, net, onRef }: { snap: AgSnapshot; me: number; act: Act; busy: boolean; net: AgNet; onRef?: ReactNode }) {
  const v = snap.view!, mine = v.players[me] as PlayerState | undefined, i = v.interaction, myTurn = me >= 0 && v.waiting.includes(me);
  const [seen, setSeen] = useState<string | null>(null), [space, setSpace] = useState<string | null>(null), [page, setPage] = useState<Page>(null), [card, setCard] = useState<string | null>(null), [special, setSpecial] = useState<{ card: string; id: string; tile: string | null } | null>(null), [high, setHigh] = useState(false), root = useRef<HTMLDivElement>(null);
  const ask = useAskSafe({ snap, mine, me, act, busy, net, look: setCard, on: myTurn && i.stateId === "wait" }), idle = myTurn && i.stateId === "idle" && v.phase !== "draft" && v.phase !== "parent-selection";
  useEffect(() => { setSpace(null); setSpecial(null); }, [v.round, i.requestKey, i.stateId, v.actor, v.log[0]?.n]);
  // 行动格说明只是本地预览，不是必须回答的引擎提问。点空白、导航或开始拖人时应能收起；
  // 行动格本身留给 pickSpace 处理，避免把原本的再次点格派人变成重新打开预览。
  useEffect(() => {
    if (!space) return;
    const dismiss = (e: PointerEvent) => {
      const target = e.target;
      if (target instanceof Element && root.current?.contains(target) && target.closest('.ag-ask[data-kind="space"], .ag-space[data-space]')) return;
      setSpace(null);
    };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") setSpace(null); };
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", dismiss, true); document.removeEventListener("keydown", escape); };
  }, [space]);
  useEffect(() => { if (ask?.farm || special) setSeen(null); }, [ask?.farm, ask?.owner, i.requestKey, !!special]);
  useSend(root, idle && !busy, mine?.id, id => act({ t: "space", id }), id => mine ? whyNot(id, v, mine) : null);
  useDrove(root, !!ask?.drove && !busy, ask?.drove);
  const shown = v.players.find(p => p.id === (seen ?? ask?.owner)) ?? mine ?? v.players[0], own = shown === mine, host = shown.id === (ask?.owner ?? mine?.id), any = myTurn ? (i.anytimeActions ?? []) as unknown as (Option & { id: string })[] : [], hand = mine ? [...mine.occupationHand, ...mine.minorHand] : [];
  // 没开「父母」时引擎也给 { mother: null, father: null }
  const folks = Object.values((shown.parentCards ?? {}) as Record<string, string | null>).filter(c => c !== null);
  // 引擎一口气算完收获，没东西可换时连问都不问，所以结束后逐项列给大家看；看过的刷新也不再弹
  const reaped = useMemo(() => lastHarvest(v), [v]), kept = "ag-reaped-" + snap.match;
  const [told, setTold] = useState(() => Number(sessionStorage.getItem(kept)) || 0), done = () => { sessionStorage.setItem(kept, String(reaped!.n)); setTold(reaped!.n); };
  const terrain = special && mine ? new Map<string, Mark>(((mine as unknown as { farmTerrain?: { row: number; col: number; kind: string }[] }).farmTerrain ?? []).filter(t => t.kind === TERRAIN[special.id]).map(t => [key(t), { on: special.tile === key(t) }])) : null;
  // 轮到自己时，点一下自家的牲口就能挪
  const herd = own && idle && !special && any.some(a => a.id === "reorganize") ? new Map<string, Mark>(herdTiles(shown).map(k => [k, { quiet: true, label: undefined }])) : undefined;
  const no = place0(space, v), reason = no && idle && mine && !v.open.includes(no.id) ? whyNot(no.id, v, mine) : null;
  const pickSpace = (id: string) => {
    cue("pick");
    if (space === id) {
      if (idle && !busy && v.open.includes(id)) void act({ t: "space", id });
      else setSpace(null);
      return;
    }
    const r = root.current?.querySelector(`[data-space="${id}"]`)?.getBoundingClientRect(), b = root.current?.querySelector(".ag-board")?.getBoundingClientRect();
    setHigh(!!r && !!b && b.height > 320 && r.bottom > b.bottom - 190);
    setSpace(id); setSpecial(null);
  };
  const open = (p: Page) => { cue("card"); setPage(p); };
  if (v.phase === "draft" && mine) return <Early>{<DraftPanel snap={snap} me={mine} act={act} busy={busy} look={setCard}/>}{card && <CardSheet id={card} close={() => setCard(null)}/>}</Early>;
  if (v.phase === "parent-selection" && mine) return <Early><ParentsPanel snap={snap} act={act} busy={busy}/></Early>;
  const names = Object.fromEntries(v.players.map(p => [p.id, p.name])), colors = Object.fromEntries(v.players.map(p => [p.id, p.color])), place = space ? v.spaces.find(s => s.id === space) : null, mill = place && millOn(v, place.id), cider = !!place && !!v.water && place.takenBy.length > 0 && v.open.includes(place.id);
  return <div className="ag-play" ref={root} data-asking={ask ? "" : undefined} data-idle={idle || undefined}>
    <div className="ag-side"><Rounds view={v}/><Seats snap={snap} look={shown.id} set={id => setSeen(id === seen ? null : id)}/>
      <Farm p={shown} view={v} marks={host ? terrain ?? ask?.marks ?? herd : undefined} onTile={host ? special ? k => setSpecial({ ...special, tile: k }) : ask?.onTile ?? (herd ? () => { cue("animal"); void act({ t: "anytime", id: "reorganize" }); } : undefined) : undefined} edges={host ? ask?.edges : undefined} chosen={host ? ask?.chosen : undefined} onEdge={host ? ask?.onEdge : undefined} zones={host ? ask?.zones : undefined} dig={host ? ask?.dig : undefined} pens={host ? ask?.pens : undefined}/>
      <Stock p={shown} moor={!!v.moor}/><Status snap={snap} me={me} send={idle}/><Lately v={v} me={me} open={() => open("log")}/>{hand.length > 0 && own && <div className="ag-desk">{[mine!.occupationHand, mine!.minorHand].map((ids, n) => ids.length > 0 && <div key={n} className="ag-cards">{ids.map(c => <Card key={c} id={c} able={v.playable.includes(c)} onClick={() => setCard(c)}/>)}</div>)}</div>}</div>
    <div className="ag-main">
      <Board snap={snap} picked={space} onPick={pickSpace}/>
      <div className="ag-dock">
        {ask && !special ? ask.panel : special ? <section className="ag-ask"><header><h2>{maybe("moor.specialActions." + special.id)}</h2></header><p>{moorEffect(special.id, v.players.length)}。点一格{TERRAIN[special.id] === "moor" ? "沼泽" : "林地"}</p><div className="ag-row"><button type="button" className="ag-btn quiet" onClick={() => setSpecial(null)}>算了</button><button type="button" className="ag-btn main" disabled={busy || !special.tile} onClick={() => void act({ t: "special", card: special.card, id: special.id, payload: { tile: tileOf(special.tile!) } })}>就这格</button></div></section>
          : place ? <section className="ag-ask" data-kind="space" data-high={high || undefined}><header><h2>{spaceName(place.id)}</h2>{Object.keys(place.resources).length > 0 && <Pile of={place.resources}/>}<button type="button" className="ag-preview-close" aria-label="关闭行动说明" onClick={() => setSpace(null)}>×</button></header><div className="ag-preview-copy"><p><Rich text={spaceText(place.id, v)}/>{mill && `。这里有${mill.owner === mine?.id ? "你" : names[mill.owner!]}的${millName(mill.id)}`}{cider && "。已经有人了，花 1 苹果酒能一起用，货物先补一次"}</p>{reason && <p className="ag-why" role="status">{reason}</p>}</div>{idle && <div className="ag-row"><button type="button" className="ag-btn quiet" onClick={() => setSpace(null)}>算了</button><button type="button" className="ag-btn main" data-testid="ag-send" disabled={busy || !v.open.includes(place.id)} onClick={() => void act({ t: "space", id: place.id })}>{cider ? "喝酒，挤进去" : v.open.includes(place.id) ? "派人去" : place.takenBy.length ? "已经有人了" : "现在去不了"}</button></div>}</section> : null}
        <nav className="ag-nav">{mine && !v.bare && <Tab k="hand" n={hand.length} on={() => open("hand")}>手牌</Tab>}<Tab k="played" on={() => open("played")}>{own ? "已打出" : shown.name + "的牌"}</Tab><Tab k="major" on={() => open("major")}>主要改良</Tab>{!!v.moor && <Tab k="moor" on={() => open("moor")}>特别行动</Tab>}<Tab k="score" n={mine && v.scores ? Math.round(v.scores.find(x => x.playerId === mine.id)?.total ?? 0) : undefined} on={() => open("score")}>得分</Tab><Tab k="log" on={() => open("log")}>记录</Tab>
          {any.length > 0 && <Tab k="any" hot on={() => open("any")}>随时能用</Tab>}{(v.undo || v.undoAll) && i.request?.kind !== "confirm-next-player" && <Tab k="undo" id="ag-undo" off={busy} on={() => { cue("undo"); void act({ t: "undo", whole: !v.undo }); }}>撤销</Tab>}</nav>
      </div>{onRef}
    </div>
    {page === "hand" && mine && <Sheet title={`手牌 ${hand.length}`} wide close={() => setPage(null)}><Pack title="职业" ids={mine.occupationHand} look={setCard} can={v.playable} me={mine}/><Pack title="小改良" ids={mine.minorHand} look={setCard} can={v.playable} me={mine}/>{!hand.length && <p className="ag-tip">没有手牌</p>}</Sheet>}
    {page === "played" && <Sheet title={own ? "你打出的牌" : shown.name + "打出的牌"} wide close={() => setPage(null)}>{Object.entries(cardsOf(shown)).map(([t, ids]) => <Pack key={t} title={KIND[t as "minor"]} ids={ids} look={setCard} p={shown}/>)}{folks.length > 0 && <><h3>父母</h3><div className="ag-cards wide">{folks.map(c => <ParentCard key={c} id={c}/>)}</div></>}{!Object.values(cardsOf(shown)).flat().length && !folks.length && <p className="ag-tip">还没打出牌</p>}</Sheet>}
    {page === "major" && <Sheet title="还能建的主要改良" wide close={() => setPage(null)}><div className="ag-cards">{v.majors.map(c => <Card key={c} id={c} onClick={() => setCard(c)}>{mine && <Can id={c} can={v.playable} me={mine}/>}</Card>)}</div></Sheet>}
    {page === "score" && <Sheet title="现在的得分" wide close={() => setPage(null)}><Tally v={v} me={me}/></Sheet>}
    {page === "log" && <Sheet title="记录" close={() => setPage(null)}><Story v={v} me={me}/></Sheet>}
    {page === "any" && <Sheet title="随时能用" close={() => setPage(null)}><div className="ag-options">{any.map(a => <button type="button" key={a.id} className="ag-option" data-value={a.id} disabled={busy} onClick={() => { setPage(null); void act({ t: "anytime", id: a.id }); }}>{ANY[a.id] ? <><b>{ANY[a.id][0]}</b><small>{ANY[a.id][1]}</small></> : <><b>{a.sourceCard ? cardName(a.sourceCard!) : maybe(a.labelKey)}</b><small><Say o={{ ...a, value: a.id }}/></small></>}</button>)}</div></Sheet>}
    {page === "moor" && <Sheet title="特别行动" close={() => setPage(null)}><Moor v={v} me={mine} busy={busy || !idle} pick={(c, id) => { setPage(null); if (TERRAIN[id]) setSpecial({ card: c, id, tile: null }); else void act({ t: "special", card: c, id }); }}/></Sheet>}
    {reaped && reaped.n > told && !page && !card && <Sheet title={`第 ${reaped.round} 轮收获，发生了这些`} close={done}><Harvest v={v} me={me} part={reaped}/><button type="button" className="ag-btn main ag-reaped-ok" data-testid="ag-reaped" onClick={done}>知道了</button></Sheet>}
    {card && <CardSheet id={card} close={() => setCard(null)}/>}<Peek root={root}/>
  </div>;
}
/** 底栏的图标，线条画的，跟文字一个颜色。 */
const ICON: Record<string, string> = { hand: "M4 7l8-2 3 12-8 2zM13 6l6 2-3 11-3-1", played: "M4 6h7v12H4zM13 6h7v12h-7zM6 15h3M15 15h3", major: "M4 19v-6a8 8 0 0116 0v6zM9 19v-4a3 3 0 016 0v4M10 5V3h4v2", score: "M12 3l2.7 5.6 6.1.8-4.5 4.2 1.2 6.1-5.5-3-5.5 3 1.2-6.1-4.5-4.2 6.1-.8z", moor: "M12 21v-7M12 14c-5 0-6-4-6-7 4 0 6 2 6 7zM12 12c0-5 2-7 6-7 0 4-2 7-6 7z", log: "M6 4h12v16H6zM9 8h6M9 12h6M9 16h4", any: "M13 3L6 13h5l-1 8 8-11h-5z", undo: "M9 6L4 11l5 5M4 11h10a5 5 0 010 10h-3" };
/** 底栏挤的时候用的短名字。 */
const SHORT: Record<string, string> = { 主要改良: "改良", 特别行动: "特别", 随时能用: "随时" };
const Tab = ({ k, n, hot, id, off, on, children }: { k: string; n?: number; hot?: boolean; id?: string; off?: boolean; on: () => void; children: ReactNode }) => <button type="button" data-hot={hot ? "" : undefined} data-testid={id} disabled={off} onClick={on}><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICON[k]}/></svg>{typeof children === "string" && SHORT[children] ? <><span className="ag-long">{children}</span><span className="ag-brief" aria-hidden="true">{SHORT[children]}</span></> : <span>{children}</span>}{n !== undefined && <b>{String(n).replace("-", "−")}</b>}</button>;
const ANY: Record<string, [string, string]> = { exchange: ["换东西", "把粮食、牲口换成食物，或者用手上的炉子和作坊"], reorganize: ["挪牲口", "给自家牲口换个地方住，直接点农场上的牲口也行"], "discard-goods": ["扔掉物资", "把不要的东西退回去"], "water-cut": ["砍果树", "整棵砍倒，树是几级就得几木材"] };
const Early = ({ children }: { children: ReactNode }) => <div className="ag-early">{children}</div>;
/** 观众和没轮到的人没有提问，但钩子每次都要按同样的顺序跑。 */
function useAskSafe({ snap, mine, me, act, busy, net, look, on }: { snap: AgSnapshot; mine: PlayerState | undefined; me: number; act: Act; busy: boolean; net: AgNet; look: (id: string) => void; on: boolean }): Asked | null {
  const v = snap.view!, asked = useAsk({ snap, me: mine ?? v.players[0], seat: me, i: on ? v.interaction : { stateId: "idle", allowedCommands: [], anytimeActions: [] }, act, busy, net, look });
  return on ? asked : null;
}
type CardState = { counters?: Record<string, number>; resourceGroups?: Goods[]; cropLayers?: { stack: { kind: string; remaining: number } }[]; animalMarkers?: { animal: string; count: number }[] };
/** 牌上放着的东西：货物、庄稼、牲口，都没有就写计数。 */
function held(x: CardState | undefined): ReactNode {
  if (!x) return undefined; const sum: Record<string, number> = {}, add = (k: string, n: number | undefined) => { if (n) sum[k] = (sum[k] ?? 0) + n; };
  for (const g of x.resourceGroups ?? []) for (const [k, n] of Object.entries(g)) add(k, n); for (const c of x.cropLayers ?? []) add(c.stack.kind, c.stack.remaining); for (const a of x.animalMarkers ?? []) add(a.animal, a.count);
  const n = Object.values(x.counters ?? {}).reduce((a, b) => a + (typeof b === "number" ? b : 0), 0); return Object.keys(sum).length ? <Pile of={sum} size={16}/> : n ? n : undefined;
}
function Pack({ title, ids, look, p, can, me }: { title: string; ids: string[]; look: (id: string) => void; p?: PlayerState; can?: string[]; me?: PlayerState }) {
  const on = p?.cardStatePresentation as Record<string, CardState> | undefined;
  return ids.length ? <><h3>{title} {ids.length}</h3><div className="ag-cards">{ids.map(c => <Card key={c} id={c} onClick={() => look(c)} badge={held(on?.[c])}>{can && me && <Can id={c} can={can} me={me}/>}</Card>)}</div></> : null;
}
/** 牌下面一条：现在就能打，还是差几个材料。 */
function Can({ id, can, me }: { id: string; can: string[]; me: PlayerState }) {
  if (can.includes(id)) return <span className="ag-can" data-ok="">{metaOf(id)?.type === "major" ? "现在能建" : "现在能打"}</span>;
  const lack = lacks(metaOf(id), me); return lack ? <span className="ag-can">差 <Pile of={lack} size={16}/></span> : metaOf(id)?.type === "major" ? <span className="ag-can" data-enough="">材料够了</span> : null;
}
const place0 = (id: string | null, v: AgView) => id ? v.spaces.find(s => s.id === id) ?? null : null;
/** 电脑上鼠标停在一张小牌上，旁边直接摊开整张。 */
function Peek({ root }: { root: RefObject<HTMLDivElement | null> }) {
  const [at, setAt] = useState<{ id: string; x: number; y: number; up: boolean } | null>(null);
  useEffect(() => {
    const el = root.current; if (!el) return; let late = 0, on: Element | null = null; const off = () => { clearTimeout(late); on = null; setAt(null); };
    const over = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.buttons) return off(); const c = (e.target as Element).closest<HTMLElement>("button.ag-card[data-card]"); if (c === on) return; off(); if (!c) return; on = c;
      late = window.setTimeout(() => { if (!c.isConnected) return; const r = c.getBoundingClientRect(), o = el.getBoundingClientRect(), up = r.top - o.top > o.bottom - r.bottom; setAt({ id: c.dataset.card!, x: Math.max(8, Math.min(o.width - 308, r.left - o.left + r.width / 2 - 150)), y: up ? o.bottom - r.top + 10 : r.bottom - o.top + 10, up }); }, 160);
    };
    el.addEventListener("pointerover", over); el.addEventListener("pointerdown", off); el.addEventListener("pointerleave", off);
    return () => { clearTimeout(late); el.removeEventListener("pointerover", over); el.removeEventListener("pointerdown", off); el.removeEventListener("pointerleave", off); };
  }, []);
  // 上下都放不下整张时，往回挪到露全为止
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { const n = box.current, el = root.current; if (!n || !el) return; n.style.translate = ""; const a = n.getBoundingClientRect(), o = el.getBoundingClientRect(), y = Math.max(o.top + 6 - a.top, Math.min(0, o.bottom - 6 - a.bottom)); if (y) n.style.translate = `0 ${y}px`; }, [at]);
  return at && <div className="ag-peek" ref={box} aria-hidden="true" style={{ left: at.x, [at.up ? "bottom" : "top"]: at.y }}><Card id={at.id} big/></div>;
}
export const CardSheet = ({ id, close }: { id: string; close: () => void }) => <Sheet title={cardName(id)} close={close}><div className="ag-one"><Card id={id} big/></div></Sheet>;
