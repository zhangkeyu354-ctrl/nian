import { useState } from "react";
import { MODES, SPECIES, type Mode } from "../../../../packages/cubirds/src/data.ts";
import { Head } from "./bits.tsx";
import { Sheet } from "./parts.tsx";

const TABS = ["怎么玩", "八种鸟", "玩法"] as const;
export function Rules({ close }: { close: () => void }) {
  const [tab, setTab] = useState(0);
  return <Sheet title="规则" close={close}><div className="fn-seg" role="group" aria-label="规则分类">{TABS.map((t, i) => <button type="button" key={t} aria-pressed={tab === i} onClick={() => setTab(i)}>{t}</button>)}</div>
    {tab === 0 && <div className="fn-rules"><h3>怎么赢</h3><p>自己的收藏里有 <b>七种不同的鸟</b>，或者 <b>两种鸟各有三只</b>，回合结束时马上赢。</p>
      <h3>轮到你时</h3><ol><li><b>放鸟，必须做。</b>选手里的一种鸟，这种有几张就全放出去，放到任意一排的头或尾。</li><li><b>夹在中间的归你。</b>那一排里已经有同种鸟时，它和你刚放的之间所有的牌都进你手里。这一排只剩一种鸟了，就从牌堆补，补到有两种为止。</li><li><b>一张都没夹到，</b>可以摸两张，也可以不摸。</li><li><b>成群，可以不做。</b>某种鸟够数了，就把手里这种全亮出来：够小群留 1 只，够大群留 2 只进收藏，剩下的弃掉。一回合只能成一群。</li></ol>
      <h3>有人手牌出完</h3><p>回合结束时手牌空了，其他人的手牌全部弃掉，重新每人发 8 张，由出完的人先来。栏杆上的鸟和大家的收藏都不动。</p>
      <h3>牌不够发</h3><p>弃牌洗回去还是凑不齐每人 8 张，这局就结束，收藏张数最多的赢，一样多就一起赢。</p>
      <h3>本站补的一条</h3><p>规则书没写打到一半牌全用光怎么办。这里的做法是：不够两张就不能摸；该补的那一排先空着，等有弃牌了再补。</p></div>}
    {tab === 1 && <div className="fn-rules"><p>牌的左上角是小群要几张，右上角是大群要几张。越少见的鸟，成群要的张数越少。</p><table><thead><tr><th>鸟</th><th>一共</th><th>小群留 1</th><th>大群留 2</th></tr></thead><tbody>{SPECIES.map((s, k) => <tr key={s.id}><td><Head k={k}/>{s.name}</td><td>{s.count} 张</td><td>{s.small} 张</td><td>{s.big} 张</td></tr>)}</tbody></table></div>}
    {tab === 2 && <div className="fn-rules">{(Object.keys(MODES) as Mode[]).map(m => <div key={m}><h3>{MODES[m].name}</h3><p>{MODES[m].text}{m === "steal" ? "手牌最多的人没有收藏就抢不到。手牌一样多时，由你选抢谁。" : m === "robin" ? "罗宾每回合给每一排翻一张牌，哪头夹得多就放哪头，一样多放右边。四排走完，它把够数的鸟全部成群。" : ""}</p></div>)}</div>}
  </Sheet>;
}
