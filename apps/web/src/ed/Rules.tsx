import { useState } from "react";
import { ETERNALS, FIELDS, INFO, STAGES, type FieldId, type Stage } from "../../../../packages/eternal-decks/src/engine.ts";
import { Img } from "./art.tsx";
import { Seg, Sheet } from "./parts.tsx";
import { PLUS_HOW, STAGE_HOW } from "./words.ts";
type Tab = "how" | "stage" | "tale" | "folk" | "land";
export function Rules({ close }: { close: () => void }) {
  const [tab, setTab] = useState<Tab>("how"), P = ({ s, h, children }: { s: string; h: string; children: React.ReactNode }) => <div className="ed-line"><Img s={s}/><p><b>{h}</b>{children}</p></div>;
  return <Sheet title="怎么玩" close={close} wide><div className="ed-stack"><Seg label="规则和图鉴" list={[["how", "规则"], ["stage", "七章"], ["tale", "故事"], ["folk", "永恒族"], ["land", "场地"]] as [Tab, string][]} on={tab} set={setTab}/>
    {tab === "how" ? <div className="ed-rules"><p>大家是一队。轮流把手牌放进三行场地，放满一行就叫醒一个永恒族，它的牌会加进你的牌库。谁轮到自己却一步也走不了，或者河满了却没有奖励可拿，全队就输。</p>
      <h3>轮到你，做一件事</h3>
      <P s="k/n-B4" h="放一张牌到场地">接在某一行的右边。相邻的牌不能同色，也不能同数字，还要守那一行的场地规则。</P><P s="m/b-v" h="放一张牌进河里">什么牌都行。河里满 5 张会冲走，这时拿走一张河边的奖励牌。</P><P s="t/gem" h="做一颗宝石">打出符合配方的几张牌，把宝石送给一个醒着的族，它的诅咒就解除了。用掉的牌进河里。每种宝石整局只能做一次。</P><P s="k/a-A1" h="用一张能力牌">照上面写的做，然后弃掉。</P><P s="t/heart" h="送一张牌给队友">花 1 颗爱心。一共 3 颗。</P>
      <p>做完以后手牌补到 3 张。送牌、拿奖励可以让手牌超过 3 张。</p>
      <h3>几种牌</h3><P s="k/n-RG5" h="双色牌">左右两边颜色不同，放下前可以对调。放下以后就不能动了。</P><P s="k/r" h="稀有牌">什么颜色、什么数字都算，放进场地不受限制。</P><P s="k/s-R" h="骷髅牌">先占一格，要用同色的牌盖住它，这一行才算放好。</P>
      <h3>放满一行</h3><p>第一圈要 4 张，之后每圈多 1 张。放满就从这一行还在睡的族里挑一个叫醒，清空这一行，再翻一张场地。三个族都醒了还能走第四圈：上面一行得营地牌，中间一行爱心回满，下面一行得星星。</p>
      <h3>不能说什么</h3><p>不能说出手牌的颜色和数字，也不能暗示具体想要哪张。牌背大家都看得见，能猜出是哪个族的牌。圆片可以放在桌上任何地方，表示你想在那里做点什么。</p></div>
      : tab === "stage" ? <div className="ed-rules" data-stages>{(Object.keys(STAGES) as Stage[]).map(k => <P key={k} s={"e/" + ({ P: "A4", A: "A1", B: "B1", C: "C4", D: "keeper", E: "E4", F: "dragon" })[k]} h={STAGES[k].name}>{STAGE_HOW[k].map(([h, t]) => <span key={h}><i>{h}</i>{t}。</span>)}{STAGES[k].plus && <span><i>进阶</i>{PLUS_HOW[k] ?? STAGES[k].plus}。</span>}</P>)}<p>星星的来源：前三个、第四到六个醒来的族都戴上宝石，九个族都醒来，做成 1、5、9 那颗宝石，下面一行走完第四圈。自然之星还多一颗：用掉三张自然族的能力牌。</p></div>
      : tab === "tale" ? <div className="ed-rules"><P s="e/cat" h="炼金术士和猫">一个人玩。带着三个魔像连打自然之星、幽灵镇、迷宫、守门人、静默五章，最后按 100 分算。女巫不来。</P>
        <h3>和平时不一样的</h3><p>三个魔像不分主次，都补到 3 张，阿尔法先走。每一章除了原来的目标，还要做完六种宝石、送给六个族。</p>
        <P s="t/disc-R" h="圆片">每章每个魔像两枚，只能在自己的回合、补牌以前用，不占要做的事。阿尔法抽一张牌，贝塔送一张牌，伽马放一张牌不管诅咒。</P><P s="t/star-on" h="强化">过关拿到几颗星星就得几分，最多 4 分，同时能花在记录纸上，教魔像新本事。什么时候花都行。没花的最后一颗换 1 分，最多 15 分。</P><P s="e/F1" h="收藏">每章每个魔像能用一回合收藏一张数字牌或稀有牌，值 2 分。同一个魔像只能收同一个数字和稀有牌。稀有牌在迷宫多 3 分，在守门人多 2 分。收藏的牌以后不再出现。前两章收藏了，还能各多学一样本事。</P>
        <P s="t/gem" h="爱猫">在幽灵镇叫醒三个幽灵，再放满一行，猫就带着最后一把钥匙回来。往后三章里，它能替你送一颗宝石，只有一次。</P><h3>静默那一章</h3><p>没有起始任务。要拿到四把钥匙，还要让九个族都戴上宝石。这一章收藏牌的魔像会得一颗特别的宝石。三颗魔像宝石和猫的宝石都送完了，配方里剩下的最后一颗可以送给猫。</p>
        <h3>怎么算分</h3><p>每章满 8 分：星星最多 4 分，剩下的爱心最多 2 分，河里和手里的稀有牌最多 2 分。输一次扣 1 分，同一章输两次记 0 分，故事往下走，花掉的星星和学会的本事都留着。五章 40 分，没花的星星 15 分，收藏 45 分。</p></div>
      : tab === "folk" ? <div className="ed-folks">{ETERNALS.map(e => <article key={e}><Img s={"e/" + e}/><h3>{INFO[e].name}</h3><p>{INFO[e].curse}</p>{INFO[e].ability && <small>能力牌：{INFO[e].ability}</small>}</article>)}</div>
      : <div className="ed-folks" data-land>{(Object.keys(FIELDS) as FieldId[]).map(f => <article key={f}><Img s={"f/" + f}/><h3>{FIELDS[f].name}</h3><p>{FIELDS[f].rule}</p></article>)}</div>}</div></Sheet>;
}
