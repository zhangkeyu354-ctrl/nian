import { useState } from "react";
import { CHALLENGES, FLOWS, LEVELS, SPECIALISTS, TOOL_IDS, TOOLS, type Flow, type Level } from "../../../../packages/the-gang/src/data.ts";
import { catOf, CATS } from "../../../../packages/the-gang/src/poker.ts";
import { Card, Chip, Exit, Pic } from "./bits.tsx";
import { Sheet } from "./parts.tsx";
import { cue } from "./sfx.ts";

const c = (r: number, s: number) => (r - 2) * 4 + s;
/** 每种牌型的样子和一句话。前面几张是算数的，后面是凑数的 */
const KINDS: [number, number[], number, string][] = [
  [10, [c(14, 1), c(13, 1), c(12, 1), c(11, 1), c(10, 1)], 5, "同花色的 10、J、Q、K、A"], [9, [c(9, 0), c(8, 0), c(7, 0), c(6, 0), c(5, 0)], 5, "五张同花色，点数还连着"], [8, [c(12, 0), c(12, 1), c(12, 2), c(12, 3), c(5, 1)], 4, "四张一样"], [7, [c(13, 0), c(13, 1), c(13, 3), c(8, 2), c(8, 0)], 5, "三张一样，再加一对"], [6, [c(14, 3), c(11, 3), c(9, 3), c(6, 3), c(3, 3)], 5, "五张同花色"],
  [5, [c(9, 1), c(8, 0), c(7, 2), c(6, 3), c(5, 1)], 5, "五张点数连着，A 可以当 1"], [4, [c(7, 0), c(7, 1), c(7, 2), c(13, 0), c(2, 3)], 3, "三张一样"], [3, [c(11, 0), c(11, 2), c(4, 1), c(4, 3), c(14, 0)], 4, "两个对子"], [2, [c(10, 1), c(10, 0), c(13, 3), c(6, 2), c(3, 0)], 2, "两张一样"], [1, [c(14, 0), c(12, 2), c(9, 1), c(6, 3), c(3, 1)], 1, "什么都没凑到，比最大的一张"],
];
export function Ranks({ now }: { now?: number }) {
  const mine = now === undefined ? 0 : catOf(now);
  return <><p className="tg-tip">越往上越大。同一种牌型先比凑成的点数，还一样就比剩下的牌，花色不分大小。</p><ul className="tg-kinds">{KINDS.map(([k, cards, on, text]) => <li key={k} data-now={k === mine || undefined}><span className="tg-row">{cards.map((x, i) => <Card key={i} c={x} dim={i >= on}/>)}</span><span><b>{CATS[k]}{k === mine && <em>你现在</em>}</b><small>{text}</small></span></li>)}</ul></>;
}
const TABS = ["怎么玩", "牌型", "细则", "挑战专家", "其他玩法"] as const;
export function Rules({ close, now }: { close: () => void; now?: number }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("怎么玩");
  return <Sheet title="规则" close={close}><div className="tg-tabs" role="group" aria-label="规则分页">{TABS.map(t => <button type="button" key={t} aria-pressed={tab === t} onClick={() => { cue("tap"); setTab(t); }}>{t}</button>)}</div><div className="tg-rules">
    {tab === "怎么玩" && <><p>大家是一伙的。每人两张手牌，不能说出来，只能靠拿筹码告诉别人：<b>我觉得自己的牌在这桌人里排第几</b>。</p>
      <ol><li><b>拿筹码。</b><span className="tg-demo">{[1, 2, 3, 4].map(n => <Chip key={n} r={1} star={n}/>)}</span>觉得自己最弱拿 1 星，最强拿最高的星。中间有就从中间拿，也可以直接从别人手里拿走，别人再去拿别的。</li><li><b>翻公共牌。</b>人人都有筹码了，就翻牌进下一轮。先翻三张，再一张，再一张。每一轮筹码换一种颜色，重新拿一次。</li><li><b>亮牌。</b>红筹码拿完，从 1 星开始一个一个亮。手牌和公共牌里挑最好的五张，后亮的不能比先亮的小，一样大算过。</li><li><b>数金库。</b>全部排对就开一座金库，有一个人排错就响一次警报。先开三座金库就赢，先响三次警报就输。</li></ol>
      <p>红筹码才算数，前三轮的筹码是线索。看别人从几星换到几星，就能猜到这个人的牌是变好还是变差。</p></>}
    {tab === "牌型" && <Ranks now={now}/>}
    {tab === "细则" && <ul><li>不能说自己手里是什么，也不能说想要哪枚筹码。桌上的「说话」只有几句不泄密的话。</li><li>最后一个人拿到筹码，这一轮马上定下来，不能再换。</li><li>7 个人以上有撤退筹码。最后一轮要有人拿走，拿了的人这一场不亮牌，不影响输赢。</li><li>9 个人、10 个人玩会有 0 星。10 个人时两个 0 星之间不比大小。</li><li>A 最大，在 A 2 3 4 5 里当 1。</li><li><Exit/> 撤退的人也要拿一枚红筹码，这样大家仍然知道这个人觉得自己排第几。</li></ul>}
    {tab === "挑战专家" && <><p>进阶、专业和神偷难度才有。得手以后下一场会多一张挑战，失手以后会来一位专家。</p><h3>挑战</h3><ul className="tg-cards">{Object.entries(CHALLENGES).map(([k, x]) => <li key={k}><Pic n={"h" + k}/><span><b>{x.name}</b>{x.text}</span></li>)}</ul><h3>专家</h3><ul className="tg-cards">{Object.entries(SPECIALISTS).map(([k, x]) => <li key={k}><Pic n={"s" + k}/><span><b>{x.name}</b>{x.text}</span></li>)}</ul></>}
    {tab === "其他玩法" && <><h3>难度</h3><ul>{(Object.keys(LEVELS) as Level[]).map(k => <li key={k}><b>{LEVELS[k].name}</b>　{LEVELS[k].text}</li>)}</ul><h3>牌局</h3><ul>{(Object.keys(FLOWS) as Flow[]).map(k => <li key={k}><b>{FLOWS[k].name}</b>　{FLOWS[k].text}</li>)}</ul><h3>工具</h3><p>每人开局暗发一件，全场只能用一次。</p><ul className="tg-cards">{TOOL_IDS.map(k => <li key={k}><Pic n={"t-" + k}/><span><b>{TOOLS[k].name}</b>{TOOLS[k].when}。{TOOLS[k].text}</span></li>)}</ul><h3>小丑和特殊金库</h3><ul><li>抽到小丑，就从牌堆翻两张留一张。公共牌翻到小丑，这一格叠两张，用哪张都行。</li><li>特殊金库要开五座，里面混着两座带锁的。开到黄锁，下一场黄筹码全是暗的；开到橙锁，下一场橙筹码全是暗的。暗的筹码第一次被拿走就锁住。</li></ul></>}
  </div></Sheet>;
}
