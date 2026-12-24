import type { ReactNode } from "react";
import type { Goods, PlayerState } from "../../../../packages/agricola/engine/index.mjs";
import type { AgView, LogLine } from "../../../../packages/agricola/src/protocol.ts";
import { COLORS, Pile } from "./parts.tsx";
import { cardIdIn, cardName, logParts, SEASON, spaceName } from "./words.ts";

/** 一段经过：某人派一次人、一次收获，或者一轮的开头。lines 按发生的先后排。 */
export interface Bit { who?: string; say: ReactNode; bad?: boolean; key: string; goods?: Goods }
export interface Part { n: number; kind: "turn" | "harvest" | "round"; who?: string; space?: string; round?: number; bits: Bit[]; raw: LogLine[] }

/** 每轮补货、小人回家、牌面触发这类流水太碎，不写。 */
const QUIET = new Set(["log.actionAccumulated", "log.resourceAccumulated", "log.workStarted", "log.cardTriggered", "log.cardEffectTrigger", "log.workerReturned", "log.returnHomeStarted", "log.farmCropRemoved", "log.farmAnimalMoved", "log.harvestPhaseReap", "log.harvestPhaseFeed", "log.harvestPhaseBreed", "log.cardInfoboxChanged", "log.startGame", "log.sow"]);
const HOUSE: Record<string, string> = { wood: "木屋", clay: "砖屋", stone: "石屋" };
const cards = (v: unknown) => (Array.isArray(v) ? v : String(v ?? "").split(",")).map(x => String(x).trim()).filter(Boolean).map(x => `「${cardName(cardIdIn(x) ?? x)}」`).join("、");
const some = (g: unknown): g is Goods => !!g && typeof g === "object" && Object.values(g).some(n => typeof n === "number" && n > 0);
const pile = (g: unknown) => <Pile of={g as Goods} size={17}/>;

type Detail = { gains?: Goods; costs?: Goods; effects?: Record<string, unknown>; seasonalGrant?: { season: string }; seasonalAdjustments?: { season: string }[] };
/** 行动格上做了什么，用短句说。 */
function detail(d: Detail): ReactNode[] {
  const e = d.effects ?? {}, n = (k: string) => Number(e[k] ?? 0), house = e.renovate as { from: string; to: string } | undefined, out: ReactNode[] = [];
  if (n("plow")) out.push(`犁了 ${n("plow")} 块田`); if (n("sowGrain")) out.push(`种了 ${n("sowGrain")} 块谷物`); if (n("sowVegetable")) out.push(`种了 ${n("sowVegetable")} 块蔬菜`);
  if (n("buildRoom")) out.push(`盖了 ${n("buildRoom")} 间房`); if (n("buildStables")) out.push(`建了 ${n("buildStables")} 个畜栏`); if (n("fencing")) out.push(`围了 ${n("fencing")} 段围栏`); if (n("palisading")) out.push(`立了 ${n("palisading")} 段木桩`);
  if (n("growFamily")) out.push(`家里添了 ${n("growFamily")} 口人`); if (house) out.push(`翻修成${HOUSE[house.to] ?? "新房"}`);
  if (some(d.gains)) out.push(<>拿到 {pile(d.gains)}</>); if (some(d.costs)) out.push(<>付了 {pile(d.costs)}</>);
  const season = d.seasonalGrant?.season ?? d.seasonalAdjustments?.[0]?.season; if (season && SEASON[season]) out.push(`（${SEASON[season][0]}季的规则）`); return out;
}
/** 一条记录说成一句人话；返回空就是不用说。 */
function phrase(l: LogLine, names: Record<string, string>, colors: Record<string, PlayerState["color"]>): ReactNode {
  const p = (l.params ?? {}) as Record<string, unknown>, card = p.cardId ? cards(p.cardId) : "", join = (x: ReactNode[]) => x.length ? x.map((s, i) => <span key={i}>{i > 0 && "，"}{s}</span>) : null;
  const paid = some(p.costResources) ? <>，付了 {pile(p.costResources)}</> : null, back = (p.returnedCards as string[] | undefined)?.length ? `，交回${cards(p.returnedCards)}` : "";
  switch (l.key) {
    case "log.actionDetail": { const d = (p.detailParts ?? {}) as Detail; if (p.action === "actions.exchange.name" && some(d.gains) && some(d.costs)) return <>换东西 {pile(d.costs)} → {pile(d.gains)}</>; }
      return join(detail((p.detailParts ?? {}) as Detail));
    case "log.startPlayer": return "下一轮先手";
    case "log.playImprovement": return <>建了{cards(p.improvements)}{paid}{back}</>;
    case "log.playMinorImprovement": return <>打出小改良{cards(p.improvements)}{paid}{back}</>;
    case "log.playOccupation": return <>打出职业{cards(p.occupations)}{paid}</>;
    case "log.cardEffectGain": return some(p.gain) ? <>{card}给了 {pile(p.gain)}</> : null;
    case "log.cardEffectPay": return some(p.cost) ? <>为{card}付了 {pile(p.cost)}</> : null;
    case "log.bakeBread": return <>烤面包 {pile({ grain: Number(p.count) })} → {pile({ food: Number(p.food) })}</>;
    case "log.reapDetail": case "log.harvestReapDetail": return some(p.resources) ? <>收庄稼 {pile(p.resources)}</> : null;
    case "log.harvestReapNothing": return "田里没有能收的";
    case "log.harvestFeedConvert": return <>{String(p.source ?? "").startsWith("__") || !cardIdIn(String(p.source)) ? "直接换" : `用${cards(p.source)}换`} {pile(p.cost)} → {pile(p.food)}</>;
    case "log.harvestFeedDetail": { const g = (p.resources ?? {}) as Goods; return <>{g.food ? <>家里人吃掉 {pile({ food: g.food })}</> : "没有食物吃"}{!!g.begging && `，还差 ${g.begging} 食物，拿 ${g.begging} 张乞讨牌（每张扣 3 分）`}</>; }
    case "log.harvestHeatingDetail": return <>{Number(p.fuelUsed) > 0 ? <>取暖烧掉 {pile({ fuel: Number(p.fuelUsed) })}</> : Number(p.required) > 0 ? "没有燃料取暖" : "不用取暖"}{Number(p.sickWorkers) > 0 && `，差 ${Number(p.required) - Number(p.fuelUsed)} 燃料，${p.sickWorkers} 人生病`}</>;
    case "log.harvestHeatingWaived": return "这个季节不用取暖";
    case "log.harvestBreedDetail": case "log.animalBred": return some(p.resources) ? <>生了 {pile(p.resources)}</> : null;
    case "log.reorganizeDiscard": return some(p.resources) ? <>住不下，放走 {pile(p.resources)}</> : null;
    case "log.discardGoods": return some(p.resources) ? <>扔掉 {pile(p.resources)}</> : null;
    case "log.familyGrowth": return null;
    case "log.wellFood": return <>水井给了 {pile({ food: 1 })}</>;
    case "log.actionRevealed": return `新行动：${spaceName(/^actions\.(.+)\.name$/.exec(String(p.action))?.[1] ?? "")}`;
    case "log.gameOver": return "打完了，算分";
  }
  return logParts(l.key === "log.water.drink" ? { ...l, params: { ...l.params, place: spaceName(String(l.params?.space)) } } : l, names, colors);
}
const whole = (l: LogLine) => !/^log\.(actionDetail|startPlayer|play|cardEffectGain|cardEffectPay|bakeBread$|reapDetail|harvest|animalBred$|reorganizeDiscard|discardGoods$|wellFood|actionRevealed|gameOver)/.test(l.key);

/** 把流水记录并成一段一段的经过，最新的在最后。 */
export function parts(v: AgView): Part[] {
  const names = Object.fromEntries(v.players.map(p => [p.id, p.name])), colors = Object.fromEntries(v.players.map(p => [p.id, p.color])), out: Part[] = []; let now: Part | undefined;
  for (const l of [...v.log].reverse()) {
    const p = (l.params ?? {}) as Record<string, unknown>, who = v.players.find(x => x.name === p.player)?.id;
    if (l.key === "log.enterRound") { out.push(now = { n: l.n, kind: "round", round: Number(p.round), bits: [], raw: [l] }); continue; }
    if (l.key === "log.harvest") { out.push(now = { n: l.n, kind: "harvest", round: Number(p.round), bits: [], raw: [l] }); continue; }
    if (l.key === "log.placeFarmer") { out.push(now = { n: l.n, kind: "turn", who, space: /^actions\.(.+)\.name$/.exec(String(p.action))?.[1] ?? String(p.action), bits: [], raw: [l] }); continue; }
    if (!now) out.push(now = { n: l.n, kind: "round", bits: [], raw: [] });
    // 引擎一块田记一条，合成一句
    if (l.key === "log.reapDetail" && now.kind === "harvest") { const i = now.bits.findIndex(b => b.key === l.key && b.who === who); if (i >= 0) { const sum = { ...now.bits[i].goods } as Record<string, number>; for (const [k, n] of Object.entries((p.resources ?? {}) as Goods)) sum[k] = (sum[k] ?? 0) + (n ?? 0); now.raw.push(l); now.bits[i] = { ...now.bits[i], goods: sum as Goods, say: <>收庄稼 {pile(sum)}</> }; continue; } }
    now.raw.push(l); if (QUIET.has(l.key)) continue; const text = phrase(l, names, colors); if (!text) continue; const say = now.kind === "round" && who && l.key === "log.actionDetail" ? <>一开始就{text}</> : text;
    now.bits.push({ key: l.key, say, goods: l.key === "log.reapDetail" ? p.resources as Goods : undefined, who: whole(l) ? undefined : who, bad: l.key === "log.reorganizeDiscard" || l.key === "log.harvestFeedDetail" && !!(p.resources as Goods | undefined)?.begging || Number(p.sickWorkers) > 0 });
  }
  return out;
}
export const Name = ({ v, id, me }: { v: AgView; id?: string; me: number }) => { const p = v.players.find(x => x.id === id); return p ? <b className="ag-who" style={{ "--c": COLORS[p.color] } as React.CSSProperties}>{v.players[me] === p ? "你" : p.name}</b> : null; };
/** 一段经过写成一句话。 */
export function Line({ v, part, me }: { v: AgView; part: Part; me: number }) {
  const head = part.kind === "turn" ? <><Name v={v} id={part.who} me={me}/>去{spaceName(part.space!)}</> : part.kind === "harvest" ? <b>第 {part.round} 轮收获</b> : part.round ? <b>第 {part.round} 轮</b> : null;
  return <>{head}{part.bits.map((b, i) => <span key={i} data-bad={b.bad || undefined}>{i || head ? i ? "；" : "：" : ""}{b.who && b.who !== part.who && <Name v={v} id={b.who} me={me}/>}{b.say}</span>)}</>;
}
/** 牌桌上一直亮着的「刚才」：谁去了哪里、得到什么。点开看完整记录。 */
export function Lately({ v, me, open }: { v: AgView; me: number; open: () => void }) {
  const list = parts(v).filter(p => p.kind !== "harvest" && (p.kind === "turn" || p.bits.length)).slice(-3).reverse(); if (!list.length) return null;
  return <button type="button" className="ag-lately" aria-label="刚才发生的事，点开看全部记录" onClick={open}>{list.map(p => <span key={p.n} aria-live={p === list[0] ? "polite" : undefined}><Line v={v} part={p} me={me}/></span>)}</button>;
}
/** 新的在上；每一轮的标题放在这一轮最上面。 */
const recent = (v: AgView) => { const rounds: Part[][] = []; for (const p of parts(v)) if (p.kind === "round" || !rounds.length) rounds.push([p]); else rounds.at(-1)!.push(p); return rounds.reverse().flatMap(([head, ...rest]) => [head, ...rest.reverse()]); };
/** 完整记录：一轮一段，一回合一条。 */
export const Story = ({ v, me }: { v: AgView; me: number }) => <ol className="ag-log">{recent(v).map(p => p.kind === "harvest" ? <li key={p.n} data-harvest="">{<b>第 {p.round} 轮收获</b>}{v.players.map(x => { const own = p.bits.filter(b => b.who === x.id); return own.length > 0 && <p key={x.id}><Name v={v} id={x.id} me={me}/>{own.map((b, i) => <span key={i} data-bad={b.bad || undefined}>{i > 0 && "；"}{b.say}</span>)}</p>; })}{p.bits.filter(b => !b.who).map((b, i) => <p key={i}>{b.say}</p>)}</li> : <li key={p.n} data-round={p.kind === "round" || undefined}><Line v={v} part={p} me={me}/></li>)}</ol>;

/** 刚结束的那次收获：下一轮已经开始，而且是紧挨着的上一轮。 */
export function lastHarvest(v: AgView): Part | null { const all = parts(v), i = all.findLastIndex(p => p.kind === "round" && !!p.round), h = i > 0 ? all.slice(0, i).findLast(p => p.kind === "round" || p.kind === "harvest") : undefined; return h?.kind === "harvest" ? h : null; }
/** 收获结算：自己家一步一步列清楚，别人各一行。 */
export function Harvest({ v, me, part }: { v: AgView; me: number; part: Part }) {
  const mine = v.players[me] as PlayerState | undefined, of = (id: string) => part.bits.filter(b => b.who === id), own = mine ? of(mine.id) : [], fed = part.raw.find(l => l.key === "log.harvestFeedDetail" && l.params?.player === mine?.name)?.params?.resources as Goods | undefined;
  return <div className="ag-reaped">{mine && <ol>{own.map((b, i) => <li key={i} data-bad={b.bad || undefined}><span>{b.say}</span></li>)}{!own.some(b => /Bred|Breed|Discard/.test(b.key)) && <li data-dim=""><span>没有新生的牲口，同一种要有 2 只才会生</span></li>}</ol>}
    {!!fed?.begging && <p className="ag-need" data-short><b>−{fed.begging * 3} 分</b><span>一家人要吃 {(fed.food ?? 0) + fed.begging} 食物，手上连牌给的一共只有 {fed.food ?? 0}。差 1 食物拿 1 张乞讨牌，你现在一共 {mine!.resources.begging} 张</span></p>}
    {v.players.filter(p => p !== mine && of(p.id).length > 0).map(p => <p key={p.id}><Name v={v} id={p.id} me={me}/>{of(p.id).map((b, i) => <span key={i} data-bad={b.bad || undefined}>{i > 0 && "；"}{b.say}</span>)}</p>)}</div>;
}
