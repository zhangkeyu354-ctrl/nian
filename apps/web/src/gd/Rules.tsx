import { useState } from "react";
import { read, type Kind } from "../../../../packages/guandan/src/cards.ts";
import { Face, src } from "./Card.tsx";
import { Seg, Sheet } from "./parts.tsx";
const S = "SHCD", id = (t: string, i: number) => { const d = t.includes("'") ? 54 : 0, x = t.replace("'", ""); return d + (x === "小" ? 52 : x === "大" ? 53 : (({ J: 11, Q: 12, K: 13, A: 14 } as Record<string, number>)[x.slice(0, -1)] ?? Number(x.slice(0, -1))) * 4 - 8 + S.indexOf(x.at(-1)!)) + i * 0; };
const SHOW: [Kind, string, string][] = [["one", "单张", "8S"], ["two", "对子", "9S 9H"], ["three", "三张", "QS QH QD"], ["full", "三带二", "10S 10H 10C 4S 4D"], ["run", "顺子：正好五张", "5S 6D 7C 8H 9S"], ["tube", "三连对：正好三对", "7S 7H 8C 8D 9S 9D"], ["plate", "钢板：两个连着的三张", "JS JH JD QS QC QD"]];
const BOOM: [string, string][] = [["四张炸弹", "6S 6H 6C 6D"], ["五张炸弹", "6S 6H 6C 6D 6S'"], ["同花顺", "4H 5H 6H 7H 8H"], ["六张和更多", "6S 6H 6C 6D 6S' 6H'"], ["天王炸：四张王", "小 小' 大 大'"]];
const Row = ({ t }: { t: string }) => { const c = t.split(" ").map(id), p = read(c, 2)[0]; return <span className="gd-row">{(p?.cards ?? c).map(x => <Face key={x} kind={x % 54} lv={2}/>)}</span>; };
export function Rules({ close }: { close: () => void }) {
  const [tab, setTab] = useState<"how" | "kind" | "up" | "more">("how");
  return <Sheet title="怎么玩" close={close} wide><div className="gd-stack"><Seg label="规则分页" list={[["how", "先看这个"], ["kind", "牌型"], ["up", "升级进贡"], ["more", "其他玩法"]]} on={tab} set={setTab}/><div className="gd-rules">
    {tab === "how" && <><h3>四个人，两两搭档</h3><p>坐对面的是搭档。两副牌 108 张，每人 27 张。谁先出完谁是<b>头游</b>，你们这一队拿头游就升级，从 2 一直打到 A，先打过 A 的一队赢。</p><h3>怎么出</h3><p>一个人先出，后面的人要出<b>同一种牌型、更大的</b>，不想要就点「不要」。大家都不要，最后出牌的人重新先出。</p><p>有人出完了牌，这一手又没人要，就由他的搭档先出，叫<b>接风</b>。</p><h3>大小</h3><p>大王、小王、<b>级牌</b>、A、K、Q、J、10……一直到 2。这副打几，几就是级牌，比 A 还大。</p><h3>逢人配</h3><p><b>红桃级牌</b>能当任何一张牌来凑牌型，只是不能当王。牌上有「配」字的就是它，两副牌里一共两张。</p>
      <h3>选牌</h3><p>点一下选一张，按住划过去能选一片。「提示」会挑一手能出的，再点换一手。「理牌」帮你按牌型排好；选几张点「归堆」，它们就单独放一列。选好了点「出牌」，或者按住选好的牌往上一拖、松手，也能出。</p><h3>限时</h3><p>每一手默认 60 秒，开局前房主能改。到点没出，电脑替你走一手；连着两次没动，先由电脑替你打，点一下就接回来。</p><h3>逗一逗</h3><p>点别人的头像，能扔粑粑、扔西红柿，也能送咖啡、送花。点「说话」能发表情。嫌吵可以在菜单里关掉。</p><h3>剩牌</h3><p>手里剩 10 张以内，桌上会一直写着还剩几张。</p></>}
    {tab === "kind" && <><h3>普通牌型</h3><p>牌型和张数都一样才能比大小。A 能放在最前面当 1，也能放在最后面。级牌放进顺子、连对里，按它原来的点数算。</p>{SHOW.map(([k, t, c]) => <div className="gd-kind" key={k}><b>{t}</b><Row t={c}/></div>)}<p>三带二只比三张那一边，可以带一对王，但一张大王一张小王不算对子。</p><h3>炸弹，从小到大</h3><p>炸弹能压所有普通牌型。同样张数比点数。</p>{BOOM.map(([t, c]) => <div className="gd-kind" key={t}><b>{t}</b><Row t={c}/></div>)}</>}
    {tab === "up" && <><h3>升几级</h3><p>只有头游那一队升级。搭档第二个走完，升 <b>3 级</b>；第三个，升 <b>2 级</b>；最后一个，升 <b>1 级</b>。</p><h3>过 A</h3><p>A 不能跳过去。打自己的 A 时拿到头游，而且搭档不是最后一个，就赢了。</p><h3>进贡</h3><img className="gd-doll" src={src("gift")} alt="" draggable={false}/><p>从第二副起，上一副的末游要把手里最大的一张（红桃级牌除外）交给头游，头游还一张 10 或更小的。末游先出牌。</p><p>要是一队包了头游和二游，对面两个人都要进贡，大的那张给头游，交给头游的人先出。两张一样大，坐在头游下家的给头游。</p><h3>抗贡</h3><p>该进贡的一方把大王全抓在手里，就不用进贡，头游先出。</p></>}
    {tab === "more" && <><h3>团团转</h3><p>四个人各算各的分，一直打 2，不进贡。每副翻一张明牌，抓到它的人先出，另一张一样的牌在谁手里，谁就换到他对面当搭档。头游和二游是一组，每人 6 分；头游和三游，5 分对 1 分；头游和末游，4 分对 2 分。</p><h3>六人局</h3><p>三副牌，每人 27 张，隔一个是队友。六个名次分别是 5、4、3、3、1、0 分，两队相减：差 7 分以上升 3 级，4 到 6 分升 2 级，1 到 3 分升 1 级。六张王最大，四张王（两大两小）比十张的炸弹大。</p><h3>能改的规矩</h3><p><b>不洗牌</b>：上一副怎么出的就怎么收，切几刀接着发，炸弹特别多。<b>打 A 三次不过退回 2</b>、<b>双下升 4 级</b>是一些地方的打法，国家竞技规则里没有，默认关着。</p></>}
  </div></div></Sheet>;
}
