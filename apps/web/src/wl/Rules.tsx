import { useState } from "react";
import { CARDS, ICONS, SPECIES, type Icon, type Sp } from "../../../../packages/woodland/src/data.ts";
import { Facts, Leaf, pic, Tag } from "./art.tsx";
import { Sheet } from "./parts.tsx";
const first = (id: Sp) => { for (const c of CARDS) { const h = c.faces.findIndex(f => f.sp === id); if (h >= 0) return { card: c.id, half: h }; } return { card: 0, half: 0 }; };
const ALL = Object.keys(SPECIES) as Sp[];
export function Rules({ close }: { close: () => void }) {
  const [tab, setTab] = useState<"how" | "book">("how"), [icon, setIcon] = useState<Icon>("tree");
  return <Sheet title="规则" close={close}><div className="wl-seg" role="group" aria-label="看哪一页">{([["how", "怎么玩"], ["book", "图鉴 57 种"]] as const).map(([k, t]) => <button type="button" key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{t}</button>)}</div>
    {tab === "how" ? <div className="wl-how">
      <h3>目标</h3><p>种树，让动物和花草住到树的四面。第三场雪落下时马上结束，森林分数最高的人赢，同分一起赢。</p>
      <h3>轮到你，二选一</h3><p><b>拿两张牌。</b>每张都可以从牌堆摸，也可以拿空地上翻开的。手牌最多 10 张，有 9 张时只拿一张。</p><p><b>打出一张牌。</b>左上角的数字是费用，要付几张别的手牌，付掉的放到空地上。</p>
      <h3>放在哪</h3><p>树牌直接种下。其他牌一张印着两种，打出时选一种，放到树的同一面：上半住树顶，下半住树根，左右两半住左右。每面一般只住一张。</p><p>随便哪张手牌都能当<b>树苗</b>种下，不用付。它算一棵树，但不算任何一种树。</p><p>每种一棵树（树苗也算），要从牌堆翻一张到空地。</p>
      <h3>能力和奖励</h3><p>放下以后，先用能力，再拿奖励。付的每一张牌都带着和它一样的叶子<Leaf id="beech"/>，才有奖励。两半里有一半对上就行。</p><p>蘑菇从你的下一个回合起一直有用。免费放下的牌，自己的能力和奖励都不生效。</p>
      <h3>空地</h3><p>回合结束时空地有 10 张或更多，就全部移出这一局。</p>
      <h3>下雪</h3><p>三张雪牌都在牌堆最下面的三分之一。前两张翻到就放一边，再补一张；第三张翻到，立刻结束，手上没做完的事也不做了。</p>
      <h3>算分</h3><p>只算森林里看得见的那一面。山洞里的牌每张 1 分，手牌不算分。</p></div>
      : <><div className="wl-filter" role="group" aria-label="按种类看">{(Object.keys(ICONS) as Icon[]).map(k => <button type="button" key={k} aria-pressed={icon === k} onClick={() => setIcon(k)}><Tag id={k}/></button>)}</div><ul className="wl-inside">{ALL.filter(x => (SPECIES[x].icons as Icon[]).includes(icon)).map(x => <li key={x}><img src={pic(x)} alt="" loading="lazy"/><div><Facts {...first(x)}/></div><strong><small>费 {SPECIES[x].cost}</small><small>{SPECIES[x].count} 张</small></strong></li>)}</ul></>}
  </Sheet>;
}
