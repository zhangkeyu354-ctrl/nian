import type { ReactNode } from "react";
import type { Goods, Option } from "../../../../packages/agricola/engine/index.mjs";
import { Bit, Pile } from "./parts.tsx";
import { cardIdIn, cardName, effect, maybe, metaOf, optionContent, spaceName } from "./words.ts";

/** 引擎用一棵小树描述「这个选项会做什么」。它自己的写法像程序，这里改写成一句人话；没见过的种类仍交给引擎画。 */
type Effect = { kind: string; cardId?: string; item?: string; amount?: number; delta?: number; resources?: Goods; resourcesPaid?: Goods; resourcesGained?: Goods; bonusVp?: number; cardUsed?: string; sourceCards?: string[]; description?: Tree; actionNameKey?: string; options?: { amount: number; paymentOptions: Effect[] }[]; choices?: { sourceCard?: string; resourcesPaid: Goods; resourcesGained: Goods; maxTimes: number }[]; recipes?: { sourceCard: string; exchange: Effect; quantityLimit: number }[]; segments?: { woodCost: number }[]; freeFences?: number; types?: string[]; spaceId?: string; from?: { kind: string; cardId?: string; nameKey?: string }; to?: { kind: string; cardId?: string; nameKey?: string } };
type Tree = { kind: string; optional?: boolean; actor?: { name: string }; labelKey?: string; labelParams?: Record<string, string | number>; effectPreview?: Effect; operator?: "sequence" | "xor" | "or" | "parallel"; parts?: Tree[] };

const some = (g?: Goods) => !!g && Object.values(g).some(n => (n ?? 0) > 0), pile = (g?: Goods) => <Pile of={g ?? {}} size={18}/>;
const card = (id?: string) => id && cardIdIn(id) ? `「${cardName(id)}」` : "", action = (key?: string) => /^actions\.(.+)\.name$/.exec(key ?? "")?.[1] ?? "";
const list = (xs: ReactNode[], by: string) => xs.map((x, i) => <span key={i}>{i > 0 && by}{x}</span>);
const times = (n: number) => Number.isFinite(n) && n > 1 ? `，最多 ${n} 次` : "";
const DO: Record<string, string> = { plow: "犁 1 块田", sow: "播种", exchange: "换东西", "bake-bread": "烤面包", fencing: "围牧场", improvement: "建一张改良", occupation: "打一张职业", "place-farmer": "再派一个人", "activate-extra-turn": "马上多走一步", "family-growth": "家里添 1 口人", "renovate-house": "翻修房子", stables: "建畜栏", construct: "盖房间", "set-first-player": "拿先手", "discard-goods": "扔掉一些东西", selection: "在农场上选格子", reap: "收一次田", breed: "牲口生崽" };
const kinds = (t?: string[]) => t?.[0] === "occupation" ? "打一张职业" : t?.length === 1 ? t[0] === "major" ? "建一张主要改良" : "打一张小改良" : "建一张主要改良，或者打一张小改良";
const price = (e: Effect): ReactNode => <>{some(e.resourcesPaid) ? <>付 {pile(e.resourcesPaid)}</> : e.cardUsed ? null : "不用付钱"}{e.cardUsed && <>{some(e.resourcesPaid) && "，"}交回{card(e.cardUsed)}</>}{!!e.sourceCards?.length && `（靠${e.sourceCards.map(card).join("、")}）`}</>;
/** 引擎的「不管走哪种都行」里常有一层只包一项的壳，先剥掉。 */
const strip = (t: Tree): Tree => t.kind === "group" || t.parts ? t.parts?.length === 1 ? { ...strip(t.parts[0]), optional: t.optional || t.parts[0].optional } : t : t;

function leaf(t: Tree): ReactNode {
  const e = t.effectPreview, a = action(t.labelKey), name = DO[a]; if (!e) return name ?? (maybe(t.labelKey ?? "", t.labelParams) || null);
  switch (e.kind) {
    case "resourceBundle": return <>{a === "pay" ? "付" : "拿"} {pile(e.resources)}</>;
    case "payment": return a === "renovate-house" ? <>{name}，{price(e)}</> : cardIdIn(t.labelKey ?? "") ? <>{card(cardIdIn(t.labelKey!))}，{price(e)}</> : price(e);
    case "text": return (e as { text?: string }).text ? effect(t as never) : null;
    case "cardStack": { const n = Math.abs(e.amount ?? 0), what = pile({ [e.item ?? ""]: n } as Goods); return (e.amount ?? 0) < 0 ? <>从{card(e.cardId)}上拿掉 {what}</> : <>把 {what} 放到{card(e.cardId)}上</>; }
    case "cardScore": return `${card(e.cardId)}的分数${(e.delta ?? 0) < 0 ? "少" : "多"} ${Math.abs(e.delta ?? 0)} 分`;
    case "resourceExchange": return !some(e.resourcesPaid) && !some(e.resourcesGained) && !e.bonusVp ? "不换" : <>{e.resourcesPaid ? some(e.resourcesPaid) ? <>付 {pile(e.resourcesPaid)}</> : "不用付钱" : null}{(some(e.resourcesGained) || !!e.bonusVp) && <>{e.resourcesPaid && "，"}拿 {pile(e.resourcesGained)}{!!e.bonusVp && ` ${e.bonusVp} 分`}</>}</>;
    case "actionCosts": { const o = e.options ?? [], one = o[0]; return <>{name ?? maybe(t.labelKey ?? "")}{one && <small>{one.amount > 1 ? `${one.amount} 个` : a === "construct" ? "每间" : "每个"} {list(one.paymentOptions.map(price), " 或 ")}{o.length > 1 && `，现在最多 ${o.at(-1)!.amount} ${a === "construct" ? "间" : "个"}`}</small>}</>; }
    case "exchangeCatalog": return <>{name}{!!e.choices?.length && <small>{list(e.choices.map(c => <>{pile(c.resourcesPaid)} → {pile(c.resourcesGained)}{cardIdIn(c.sourceCard ?? "") && `（${cardName(c.sourceCard!)}${times(c.maxTimes)}）`}</>), "，")}</small>}</>;
    case "bakeRecipes": return <>{name}{!!e.recipes?.length && <small>{list(e.recipes.map(r => <>{cardName(r.sourceCard)}：{pile(r.exchange.resourcesPaid)} → {pile(r.exchange.resourcesGained)}{times(r.quantityLimit)}</>), "；")}</small>}</>;
    case "fencePlan": return <>{name}<small>{e.segments?.[0]?.woodCost ? <>每段 {pile({ wood: e.segments[0].woodCost })}</> : "围栏不要钱"}{!!e.freeFences && `，其中 ${e.freeFences} 段免费`}</small></>;
    case "cardSelection": return <>{kinds(e.types)}{some(e.resourcesPaid) && <>，付 {pile(e.resourcesPaid)}</>}</>;
    case "rule": return e.description ? <>{name && <>{name}：</>}{line(e.description)}</> : name;
    case "actionSpace": return spaceName(e.spaceId ?? "");
    case "resourceMovement": return e.from?.kind === "card" ? <>从{card(e.from.cardId)}上拿 {pile(e.resources)}</> : e.to?.kind === "card" ? <>把 {pile(e.resources)} 放到{card(e.to.cardId)}上</> : <>把 {pile(e.resources)} 放回{spaceName(action(e.to?.nameKey))}</>;
  }
  const own = effect({ ...t, optional: false, showLabel: false } as never); return name ? <>{name}：{own}</> : own;
}
/** 一棵树说成一句话。top 是整个选项，外面已经问过「要不要」，不再说「可以」。 */
export function line(tree: Tree, top = false, inner = false): ReactNode {
  const t = strip(tree), may = t.optional && !top ? "可以" : "", who = t.actor ? `${t.actor.name}：` : "";
  if (t.kind === "conditional") return effect(t as never);
  if (!t.parts) return <>{who}{may}{leaf(t)}</>;
  const xs = t.parts.filter(p => p.effectPreview?.kind !== "text" || (p.effectPreview as { text?: string }).text).map(p => line(p, false, true)); return <>{who}{may}{list(xs, t.operator === "xor" || t.operator === "or" ? inner ? " 或 " : "，或者" : "，")}</>;
}
const known = (o: Option) => (o as { descriptionPreview?: Tree }).descriptionPreview;
const LABEL: Record<string, string> = { "ui.interactionFlowDone": "够了，不做别的了", "ui.interactionOptionalSkip": "不用", "ui.interactionSelectTriggerPass": "剩下的都不用", "ui.interactionDoNotReplace": "不换，照常做" };
/** 选项按钮上的字。 */
export function Say({ o, src }: { o: Option; src?: string }) {
  if (LABEL[o.labelKey]) return <>{LABEL[o.labelKey]}</>;
  const e = o.effectPreview as Effect | undefined, take = o.labelKey === "ui.interactionTakeFromSpace" && o.labelParams;
  if (take) return <span>从{spaceName(action(String(take.spaceName)))}拿 {some(e?.resources ?? e?.resourcesGained) ? pile(e!.resources ?? e!.resourcesGained) : <Bit k={String(take.resource)}/>}</span>;
  const tree = known(o) ?? (e?.kind === "rule" ? e.description : undefined); if (tree) return <span className="ag-plain">{line(tree, true)}</span>;
  if (e?.kind === "resourceBundle" && /^(ui|actions)\./.test(o.labelKey)) return <span className="ag-plain">拿 {pile(e.resources)}</span>;
  if (e?.kind === "resourceExchange" || e?.kind === "payment") return <span className="ag-plain">{leaf({ kind: "action", labelKey: o.labelKey, effectPreview: e })}</span>;
  return <>{DO[action(o.labelKey)] && !metaOf(o.value) && !e ? DO[action(o.labelKey)] : optionContent(o, src)}</>;
}
