import { useState } from "react";
import { CHAPTERS, TOKEN_IDS, TOKENS } from "../../../../packages/take-time/src/engine.ts";
import { Card, Pic } from "./bits.tsx";
import { Sheet } from "./parts.tsx";
import { cue } from "./sfx.ts";
import { chapterName } from "./words.ts";

const TABS = ["怎么玩", "细则", "十一章", "重生标记"] as const;
export function Rules({ close }: { close: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("怎么玩");
  return <Sheet title="规则" close={close}><div className="tt-tabs" role="group" aria-label="规则分页">{TABS.map(t => <button type="button" key={t} aria-pressed={tab === t} onClick={() => { cue("tap"); setTab(t); }}>{t}</button>)}</div><div className="tt-rules">
    {tab === "怎么玩" && <><p>大家合作，把 12 张牌放到钟面周围的六个时段。全部翻开后，从指针指着的时段开始顺时针数，<b>每个时段的点数加起来，一个不比一个小</b>，就解开了。</p>
      <div className="tt-demo" aria-hidden="true">{([["S", 3], ["M", 5], ["S", 7], ["M", 9], ["S", 11], ["M", 12]] as const).map(([s, v], i) => <Card key={i} suit={s} v={v} up/>)}</div>
      <ol><li><b>先商量。</b>这时只看得到每个人有几张日牌、几张月牌。说好哪边放小、哪边放大，也可以给每个时段定个目标数。</li><li><b>再看牌。</b>你看了自己的牌，就不能再说话。大家都看完才开始放。</li><li><b>轮流放。</b>第一张谁都可以放，之后按顺时针。每次放一张到任意时段，默认暗放。全队能明放的牌和人数一样多，明放的点数大家都看得到。</li><li><b>翻开数。</b>过了去下一面；没过再试一次，全队能多明放 1 张，最多多 3 张。</li></ol>
      <p>日牌和月牌各有 1 到 12，每一局只发出 12 张，没人知道少了哪些。</p></>}
    {tab === "细则" && <ul><li>每个时段至少要有一张牌。</li><li>除了前三面钟，一个时段加起来不能超过 24。</li><li>两个时段一样大也算过。</li><li>两个人玩时，每人先拿 4 张，另外 2 张扣着，两人都放过 2 张以后再拿到手里。</li><li>第三到第九章的指针大多可以挪。放完翻开以后，换个起点能数通，也算解开。</li><li>时段上印着的要求也要满足。点表盘上的时段就能看它说了什么。</li><li>「最大」「最小」比的是这一局真的放出来的牌，点数并列都算。</li><li>牌背是公开的。放牌的时候，不能说话，也不能用别的办法暗示。</li><li>「参考目标」是网站算出来的平均数，不是官方内容，照着放也不一定过。</li></ul>}
    {tab === "十一章" && <ul className="tt-chapters">{CHAPTERS.map(c => <li key={c.id}><span className="tt-thumb"><Pic n={"art-" + c.id}/></span><span><b>{chapterName(c.id)}　{c.name}</b>{c.text}</span></li>)}</ul>}
    {tab === "重生标记" && <><p>四十面钟都打过以后解锁。开局前可以加一枚或好几枚，再来一遍。沙影雀那枚要打过幻影四面。</p><ul>{TOKEN_IDS.map(t => <li key={t}><b>{TOKENS[t].name}</b>　{TOKENS[t].text}</li>)}</ul></>}
  </div></Sheet>;
}
