import { useState, type ReactNode } from "react";
import { CARDS, KIND_NAME, KIND_TEXT, type Kind } from "../../../../packages/miams/src/cards.ts";
import { ARTHUR_ROW, FRUIT_NAME, LEVELS, ROWS } from "../../../../packages/miams/src/engine.ts";
import { Cube, Fruit3, Icon, Need } from "./art.tsx";
import { CardLine, Sheet } from "./parts.tsx";

const TABS = ["怎么玩", "六种串法", "能力牌", "一个人玩"] as const;
const Step = ({ n, name, children }: { n: number; name: string; children: ReactNode }) => <section className="mi-step"><h3><i>{n}</i>{name}</h3>{children}</section>;
export function Rules({ close }: { close: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("怎么玩");
  return <Sheet title="规则" close={close}><div className="mi-seg" role="tablist">{TABS.map(t => <button type="button" role="tab" key={t} aria-pressed={t === tab} aria-selected={t === tab} onClick={() => setTab(t)}>{t}</button>)}</div><div className="mi-rules">{tab === "怎么玩" ? <>
    <p className="mi-goal"><Icon k="heart" size={34}/><span>爱心加星，总分最高的赢。有人集满 <strong>50 颗爱心</strong>，打完那一轮就结束。</span></p>
    <Step n={1} name="掷骰子"><p className="mi-show"><Cube face="strawberry"/><Cube face="kiwi"/><Cube face="cross"/><Cube face="orange" red/><Cube face="wild" red/></p>
      <p>掷 5 颗白骰，每颗是五种水果之一，或者一个叉。能免费重掷 1 次，想重掷几颗都行。</p>
      <p>掷之前用 1 枚<Icon k="red"/>，多掷 1 颗红骰。它没有叉，还可能掷出棉花糖<Fruit3 f="wild"/>，棉花糖能当任何水果。</p>
      <p>免费的用完了，每用 1 枚<Icon k="reroll"/>可以再重掷一次，不限几次。</p></Step>
    <Step n={2} name="串水果"><p className="mi-show fruit">{(["kiwi", "kiwi", "kiwi"] as const).map((f, i) => <Fruit3 key={i} f={f}/>)}<span>三个一样，三连串</span></p>
      <p>选一种串法，在那一行最前面的空格画圈，得到格子上的爱心。印着星和标记的也一起拿。能串就必须串。</p>
      <p>前 6 格都标满后，最右边的深色格子可以反复用。</p>
      <p>什么都串不成，就从三个安慰奖里挑一个：<Icon k="star"/>、<Icon k="red"/>或<Icon k="reroll"/>。每样一局只能拿一次。</p></Step>
    <Step n={3} name="对手划叉"><p>骰子里每剩 1 个叉<Icon k="cross"/>，每个对手都要在自己的记分纸上划 1 格。划叉拿不到爱心，但格子上的星和标记照样拿，后面的格子爱心也更多。</p></Step>
    <Step n={4} name="买能力牌"><p>串完可以花星买 1 张。从左到右要 3、3、2、1、0 颗星，也可以花 3 颗星从牌堆盲抽。买来的牌下回合生效。</p></Step>
    <h3>还要知道</h3>
    <p><strong>首列奖</strong>六行的第一格都标过以后，马上得 3 颗星。</p>
    <p><strong>满 50 颗心</strong>多出来的爱心一颗换一颗星。</p>
    <p><strong>同分</strong>并列第一。</p>
    <p><strong>掉线和久等</strong>掉线 45 秒后电脑代打，回来就能接着玩。60 秒还没划叉，电脑代划。</p></> : tab === "六种串法" ? <>
    {ROWS.map((r, i) => <p key={i} className="mi-way"><Need row={i}/><b>{r.name}</b>{r.text}</p>)}
    <p>三加二串的两种水果必须不一样。五个一样的不能当成三加二串，但可以当两连、三连或四连串，剩下的水果就不要了。</p>
    <p>一回合只能串一串，除非你有“一次多串”。</p>
    <p>每人的记分纸爱心一样多，奖励的位置不一样，所以各有各的打法。</p></> : tab === "能力牌" ? <>
    {(["green", "pink", "yellow"] as Kind[]).map(k => <section key={k}><h3>{KIND_NAME[k]}：{KIND_TEXT[k]}</h3>{CARDS.filter(c => c.kind === k).map(c => <CardLine key={c.id} id={c.id} note=""/>)}</section>)}</> : <>
    <p>房间里只有你一个人时开局，就是官方单人玩法，对手是仓鼠亚瑟。他先走。</p>
    <p><strong>亚瑟的回合</strong>只掷 1 颗红骰，照点数串对应的一行，拿那格的爱心。</p>
    {(Object.entries(ARTHUR_ROW) as ["orange", number][]).map(([f, r]) => <p className="mi-way" key={f}><Cube face={f} red/><b>{ROWS[r].name}</b>{FRUIT_NAME[f]}</p>)}
    <p>他每走一回合，你要划 1 个叉。你掷出的叉，他自己划：挑标记最少的那一行，一样多就挑最上面的。</p>
    <p>他不买牌。格子上的星照拿，拿到红骰或重掷标记就再划 1 个叉。</p>
    <p><strong>难度</strong>{LEVELS.map(l => `${l.name}：${l.cross ? `亚瑟每行先划掉 ${l.cross} 格` : "亚瑟从空白的记分纸开始"}`).join("。")}。</p>
    <p><strong>输赢</strong>你的总分比他高才算赢，同分算亚瑟赢。</p></>}
    <p className="mi-tip">规则书没写清的地方，本站怎么判都写在大厅的“规则与出处”里。</p></div></Sheet>;
}
