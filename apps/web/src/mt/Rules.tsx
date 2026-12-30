import { useState } from "react";
import { CARDS, type Kind } from "../../../../packages/muffin-time/src/cards.ts";
import { Card, Pin } from "./Card.tsx";
import { Seg, Sheet } from "./parts.tsx";
export function Rules({ close }: { close: () => void }) {
  const [tab, setTab] = useState<"how" | Kind>("how");
  return <Sheet title="怎么玩" close={close} wide><div className="mt-stack2"><Seg label="规则和图鉴" list={[["how", "规则"], ["action", "行动"], ["trap", "陷阱"], ["counter", "反击"]] as ["how" | Kind, string][]} on={tab} set={setTab}/>
    {tab === "how" ? <div className="mt-rules"><h3>怎么赢</h3><p>手牌<b>正好 10 张</b>时，按「松饼时间」。下一次轮到你，手里还是正好 10 张，你就赢了。中间多一张少一张都不算，要重新喊。</p><h3>轮到你</h3><p>先可以布 1 张陷阱，面前最多 3 张。然后二选一：<b>摸 1 张</b>，或者<b>打 1 张行动牌</b>。</p><h3>三种牌</h3><p className="mt-kind"><Pin kind="action"/><span><b>行动</b>：自己的回合打出，照牌面做。</span></p><p className="mt-kind"><Pin kind="trap"/><span><b>陷阱</b>：先盖着布下，等到条件发生再翻开。</span></p><p className="mt-kind"><Pin kind="counter"/><span><b>反击</b>：别人出牌时，手里有能用的会马上问你。小游戏和投票的牌不能反击。</span></p><h3>真人互动牌</h3><p>有些陷阱要靠你自己抓：听到有人说了那句话，点开面前的陷阱，选抓到了谁。对方不认，大家投票。</p><h3>其他</h3><p>牌库摸完，弃牌堆洗回来接着用。手牌没有上限。</p></div>
      : <div className="mt-atlas">{CARDS.map((d, c) => d.kind === tab ? <Card key={d.id} c={c} big/> : null)}</div>}</div></Sheet>;
}
