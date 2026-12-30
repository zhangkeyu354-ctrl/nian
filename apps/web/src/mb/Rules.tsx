import { useState } from "react";
import { CARDS, KW, type Kw, type Pack } from "../../../../packages/mindbug/src/cards.ts";
import { Card, Pin, src } from "./Card.tsx";
import { Seg, Sheet } from "./parts.tsx";
export function Rules({ close }: { close: () => void }) {
  const [tab, setTab] = useState<"how" | Pack>("how");
  return <Sheet title="怎么玩" close={close} wide><div className="mb-stack"><Seg label="规则和图鉴" list={[["how", "规则"], ["FC", "初遇"], ["NS", "新仆从"]] as ["how" | Pack, string][]} on={tab} set={setTab}/>
    {tab === "how" ? <div className="mb-rules"><h3>怎么赢</h3><p>每人 3 点生命，打到对手没命就赢。轮到你时，如果没有牌可打、也没有生物能攻击，你就输了。</p><h3>轮到你</h3><p>二选一：<b>打出一张牌</b>，或者<b>派一只生物攻击</b>。打出牌后马上补到 5 张手牌，牌堆只有 5 张，用完就没有了。刚上场的生物下一次轮到你时就能攻击。</p>
      <h3>夺心魔虫</h3><p className="mb-kind"><img src={src("bug")} alt=""/><span>每人有 2 只，整局只能用 2 次。对手打出生物时，你可以放一只虫把它抢过来，登场效果也归你。被抢的人马上再行动一次。从弃牌堆打出来的不能抢。</span></p>
      <h3>攻击和阻挡</h3><p>对手可以派一只生物来挡。力量低的阵亡，一样高就一起阵亡。没人挡，对手失去 1 点生命，不管力量多高。</p><h3>五种本事</h3>{(Object.keys(KW) as Kw[]).map(k => <p className="mb-kind" key={k}><Pin k={k}/><span><b>{KW[k].name}</b>：{KW[k].text}</span></p>)}
      <h3>几个容易弄错的地方</h3><p>「选一只生物」也包括你自己的，场上只有自己的就得选自己的。生命没有上限。力量最低是 1。受了伤的坚韧生物，抢到别人那边还是受伤的。</p></div>
      : <div className="mb-grid">{CARDS.filter(d => d.pack === tab).map(d => <Card key={d.id} id={d.id} big/>)}</div>}</div></Sheet>;
}
