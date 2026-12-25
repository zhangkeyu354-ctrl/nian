import { useState } from "react";
import { CARDS, DENS, ICONS, PACKS, SPECIES, type Den, type Icon, type Pack, type Sp } from "../../../../packages/woodland/src/data.ts";
import { Cave, Facts, Leaf, pic, Tag } from "./art.tsx";
import { Sheet } from "./parts.tsx";
const first = (id: Sp) => { for (const c of CARDS) { const h = c.faces.findIndex(f => f.sp === id); if (h >= 0) return { card: c.id, half: h }; } return { card: 0, half: 0 }; };
const ALL = Object.keys(SPECIES) as Sp[];
export function Rules({ close }: { close: () => void }) {
  const [tab, setTab] = useState<"how" | "book">("how"), [icon, setIcon] = useState<Icon>("tree"), [pack, setPack] = useState<Pack | "all" | "base">("all"), list = ALL.filter(x => pack === "all" || (SPECIES[x] as { pack?: Pack }).pack === (pack === "base" ? undefined : pack)), icons = (Object.keys(ICONS) as Icon[]).filter(k => list.some(x => (SPECIES[x].icons as readonly Icon[]).includes(k))), now = icons.includes(icon) ? icon : icons[0];
  return <Sheet title="规则" close={close}><div className="wl-seg" role="group" aria-label="看哪一页">{([["how", "怎么玩"], ["book", `图鉴 ${ALL.length} 种`]] as const).map(([k, t]) => <button type="button" key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{t}</button>)}</div>
    {tab === "how" ? <div className="wl-how">
      <h3>目标</h3><p>种树，让动物和花草住到树的四面。第三场雪落下时马上结束，森林分数最高的人赢，同分一起赢。</p>
      <h3>轮到你，二选一</h3><p><b>拿两张牌。</b>每张都可以从牌堆摸，也可以拿空地上翻开的。手牌最多 10 张，有 9 张时只拿一张。</p><p><b>打出一张牌。</b>左上角的数字是费用，要付几张别的手牌，付掉的放到空地上。</p>
      <h3>放在哪</h3><p>树牌直接种下。其他牌一张印着两种，打出时选一种，放到树的同一面：上半住树顶，下半住树根，左右两半住左右。每面一般只住一张。</p><p>随便哪张手牌都能当<b>树苗</b>种下，不用付。它算一棵树，但不算任何一种树。</p><p>每种一棵树（树苗也算），要从牌堆翻一张到空地。</p>
      <h3>能力和奖励</h3><p>放下以后，先用能力，再拿奖励。付的每一张牌都带着和它一样的叶子<Leaf id="beech"/>，才有奖励。两半里有一半对上就行。</p><p>蘑菇从你的下一个回合起一直有用。免费放下的牌，自己的能力和奖励都不生效。</p>
      <h3>空地</h3><p>回合结束时空地有 10 张或更多，就全部移出这一局。</p>
      <h3>下雪</h3><p>三张雪牌都在牌堆最下面的三分之一。前两张翻到就放一边，再补一张；第三张翻到，立刻结束，手上没做完的事也不做了。</p>
      <h3>算分</h3><p>只算森林里看得见的那一面。山洞里的牌每张 1 分，手牌不算分。</p>
      <h3>扩展：高山和林缘</h3><p>开局前由房主选，牌直接洗进牌堆，可以一起加。</p><p><b>高山</b>多了落叶松和石松，还有高山图标。岩羚羊这类带高山图标的牌，会让黑喇叭菌多摸牌，也给石松加分。</p><p><b>林缘</b>多了灌木。灌木像树一样种下，四面也能住动植物，也要翻一张牌到空地。但它不是树，凡是数“树”的都不算它。</p>
      <h3>珍稀牌</h3><p>15 张独一份的牌。可以洗进牌堆，也可以开局每人另发 2 张。圣诞冷杉能挡一次冬天，点开它就能改主意。</p>
      <h3>特殊山洞</h3><p>开局时从最后一位开始，每人挑一个，整局有效。</p>{(Object.keys(DENS) as Den[]).map(d => <p key={d} className="wl-den-row"><Cave den={d}/><span><b>{DENS[d].name}：</b>{DENS[d].text}。</span></p>)}</div>
      : <><div className="wl-seg wl-packs" role="group" aria-label="看哪一盒">{([["all", "全部"], ["base", "基础"], ...(Object.keys(PACKS) as Pack[]).map(k => [k, PACKS[k].name] as const)] as [Pack | "all" | "base", string][]).map(([k, t]) => <button type="button" key={k} aria-pressed={pack === k} onClick={() => setPack(k)}>{t}</button>)}</div><div className="wl-filter" role="group" aria-label="按种类看">{icons.map(k => <button type="button" key={k} aria-pressed={now === k} onClick={() => setIcon(k)}><Tag id={k}/></button>)}</div><ul className="wl-inside">{list.filter(x => (SPECIES[x].icons as readonly Icon[]).includes(now)).map(x => <li key={x}><img src={pic(x)} alt="" loading="lazy"/><div><Facts {...first(x)}/></div><strong><small>费 {SPECIES[x].cost}</small><small>{SPECIES[x].count} 张</small></strong></li>)}</ul></>}
  </Sheet>;
}
