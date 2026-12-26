import { useState } from "react";
import { DECKS, MODES, type Card, type Mode } from "../../../../packages/halli-galli/src/data.ts";
import { judge } from "../../../../packages/halli-galli/src/judge.ts";
import { Back, Face } from "./Face.tsx";
import { Sheet } from "./parts.tsx";
import { MODE_TEXT, reason } from "./words.ts";
import { A } from "./Face.tsx";

const find = (mode: Mode, test: (c: Card) => boolean, skip = 0) => DECKS[mode].map((c, i) => [c, i] as const).filter(([c]) => test(c))[skip][1];
const count = (fruit: string, n: number) => find("classic", c => c.kind === "count" && c.fruit === fruit && c.n === n), clown = (color: number, happy: boolean, k = 0) => find("junior", c => c.kind === "clown" && c.color === color && c.happy === happy, k), mix = (...f: string[]) => find("extreme", c => c.kind === "mix" && c.fruits.length === f.length && f.every(x => (c.fruits as string[]).includes(x))), beast = (a: string) => find("extreme", c => c.kind === "animal" && c.animal === a), band = (f: string, h: string, i: string) => find("party", c => c.kind === "band" && c.fruit === f && c.hue === h && c.instrument === i);
/** 每种玩法几个例子，第一个用在候场的三格图里。对不对和为什么由规则代码自己算，不会写错 */
const EXAMPLES: Record<Mode, number[][]> = {
  classic: [[count("banana", 3), count("banana", 2)], [count("strawberry", 4), count("strawberry", 2)], [count("lime", 3), count("plum", 2)]],
  junior: [[clown(1, true), clown(1, true, 1)], [clown(5, true), clown(5, false)], [clown(3, true), clown(3, true, 1), clown(3, false)]],
  extreme: [[mix("banana", "lime"), mix("banana", "lime") + 1], [beast("pig"), mix("banana")], [beast("elephant"), mix("banana", "lime")], [beast("elephant"), mix("strawberry", "plum"), beast("pig")], [beast("monkey"), mix("banana")], [beast("monkey"), mix("lime", "plum")]],
  party: [[band("banana", "red", "guitar"), band("banana", "yellow", "guitar")], [band("lime", "green", "drums"), band("strawberry", "green", "drums")], [band("banana", "red", "guitar"), band("lime", "red", "drums")], [find("party", c => c.kind === "singer"), band("lime", "red", "drums")]],
};
function Example({ mode, ids }: { mode: Mode; ids: number[] }) { const v = judge(mode, ids.map(i => DECKS[mode][i])); return <li data-ok={v.ok}><div>{ids.map((id, k) => <Face key={k} mode={mode} id={id}/>)}</div><p><b>{v.ok ? "能按" : "不能按"}</b>{reason(mode, v)}</p></li>; }
/** 候场的三格图 */
export function Strip({ mode }: { mode: Mode }) {
  const [a, b] = EXAMPLES[mode][0], v = judge(mode, [DECKS[mode][a], DECKS[mode][b]]);
  return <ol className="hg-strip"><li><div><Back/><Face mode={mode} id={mode === "classic" ? count("lime", 2) : EXAMPLES[mode][1][1]}/></div><p>轮流翻牌，只看每堆最上面那张</p></li><li><div><Face mode={mode} id={a}/><Face mode={mode} id={b}/></div><p>{reason(mode, v)}</p></li><li><div><span className="hg-bell"><img src={A + "bell-body.webp"} alt=""/><img src={A + "bell-button.webp"} alt=""/></span></div><p>抢先拍铃，桌上的牌全归你</p></li></ol>;
}
export function Rules({ close, start = "classic" }: { close: () => void; start?: Mode }) {
  const [tab, setTab] = useState<Mode | "source">(start);
  return <Sheet title="规则" close={close}><div className="hg-seg" role="group" aria-label="看哪种玩法">{(Object.keys(MODES) as Mode[]).map(m => <button type="button" key={m} aria-pressed={tab === m} onClick={() => setTab(m)}>{MODES[m].name}</button>)}<button type="button" aria-pressed={tab === "source"} onClick={() => setTab("source")}>出处</button></div>
    {tab !== "source" ? <div className="hg-rules"><h3>什么时候按铃</h3><p>{MODE_TEXT[tab].when}</p><ul className="hg-examples">{EXAMPLES[tab].map((ids, k) => <Example key={k} mode={tab} ids={ids}/>)}</ul>
      <h3>按对了</h3><p>{tab === "extreme" ? "桌上翻开的牌和铃下面的牌都归你，由你翻下一张。但铃下面要是有你自己压的牌，这次只能拿自己翻开的那堆和铃下面的，别人的留在桌上。" : "所有人翻开的牌全归你，放到自己牌堆底下，由你翻下一张。"}</p>
      <h3>按错了</h3><p>{tab === "extreme" ? "把自己翻开的那堆压到铃下面，由下一位翻牌。没人按对之前再错一次，就直接出局，牌全压到铃下面。" : "给每个还在玩的人赔一张自己的牌。"}</p>
      <h3>没牌了</h3><p>牌翻完不会马上出局，还能抢铃。{tab === "extreme" ? "" : "没牌的时候又按错，或者"}翻开的牌也被别人拿走，才出局。</p>
      <h3>怎么结束</h3><p>{MODE_TEXT[tab].ending}。{tab === "junior" ? "只剩一个人时直接结束。" : "这次按错的话，桌上的牌归对手。"}房主也可以改成打到一个人拿光。只有两个人玩时，固定打到一个人拿光。</p></div>
      : <div className="hg-rules"><h3>原作</h3><p>Halli Galli，Haim Shafir 设计，AMIGO 出版。规则核对自 AMIGO 官网的德文、英文规则书：经典 3.1 版、小丑（Junior）3.0 版、极限（Extreme）2.0 版、音乐派对（Party）1.0 版。</p><p>极限每种水果牌各几张、音乐派对每种各两张，规则书没写，是按玩家拍的实物和开箱视频数出来的。牌面、角色、声音都是本站自己做的。</p>
        <h3>本站定的</h3><p>下面几条规则书没写，或者网上玩才会碰到：</p><ul className="hg-own">{["牌不够赔时，从左边第一位开始一人一张，赔完为止。", "按完铃以后铃会锁住，等下一张牌翻开才能再按。", "同一时刻几个人都按错，只罚最先的那个；没抢到的人不罚。", "谁都没牌翻、又没人按铃，等 5 秒，各人把翻开的牌洗一洗收回来接着翻。连着三次都没人按，就数牌。", "房主可以设时间上限。到点后，下一次按铃结束，牌多的赢。", "极限和小丑结束时还留在桌上的牌，算各人自己的。"].map(t => <li key={t}>{t}</li>)}</ul>
        <h3>网速不一样，怎么算谁快</h3><p>比的是从看见新牌到按下去用了多久，不是谁的信号先到。网慢的人不吃亏，所以有时你按了要等一下才出结果。</p></div>}
  </Sheet>;
}
