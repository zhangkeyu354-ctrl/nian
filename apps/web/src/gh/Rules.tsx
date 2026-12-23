import { useState } from "react";
import { STAFF } from "../../../../packages/grand-hotel/src/cards.ts";
import { CELEBRITIES, ENTRANCES, HALLS } from "../../../../packages/grand-hotel/src/boards.ts";
import { staffText, WHEN } from "../../../../packages/grand-hotel/src/text.ts";
import { Icon, ItemToken } from "./art.tsx";
import { Sheet } from "./parts.tsx";

const TABS = ["怎么玩", "六种骰子", "皇帝和计分", "华尔兹", "查卡牌"] as const;
export function Rules({ close }: { close: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("怎么玩");
  return <Sheet title="规则" close={close}><div className="gh-seg wrap" role="tablist">{TABS.map(t => <button type="button" role="tab" key={t} aria-pressed={t === tab} aria-selected={t === tab} onClick={() => setTab(t)}>{t}</button>)}</div>
    <div className="gh-rules">{tab === "怎么玩" ? <>
      <p><b>目标</b>打 7 轮，每人每轮拿 2 颗骰子。终局分最高的赢，同分比剩余餐饮加克朗。</p>
      <p><b>你的回合</b>先决定要不要接 1 位客人，再拿 1 颗骰子做行动，然后结束回合。端餐、送客、用员工、拿目标，随时都能做。</p>
      <p><b>接客</b>排队的客人从左到右要付 3、2、1、0、0 克朗。咖啡厅只有 3 张桌子。</p>
      <p><b>上餐</b>刚拿到的餐饮可以直接放上客人的桌子，放不下的进厨房。以后从厨房端，1 克朗最多端 3 份。</p>
      <p><b>送客</b>点单上齐后，客人住进一间准备好的同色空房，你拿到分数和奖励。绿色客人住哪间都行。</p>
      <p><b>备房间</b>第一间必须是一楼最左边，之后每间都要挨着已有的房间。一到四楼每间 0、1、2、3 克朗。</p>
      <p><b>住满一组</b>相连的同色房间全住满，就拿奖励。蓝 2/5/9/15 分，红 1/3/6/10 克朗，黄皇帝前进 1/3/6/10 格，分别对应 1/2/3/4 间。</p>
      <p><b>顺序</b>每轮像蛇一样来回：3 人局是 1、2、3、3、2、1。下一轮先手换到下一位。</p>
      <p><b>先过</b>不喜欢现在的骰子可以先过。等大家都拿完或都过了，扔掉 1 颗骰子，剩下的重掷。</p>
      <p><b>掉线</b>掉线 45 秒后电脑代打，回来就能接着玩。</p></> : tab === "六种骰子" ? <>
      <p>同一点数有几颗骰子，强度就是几。拿的时候多付 1 克朗，强度加 1。</p>
      <p><b>1 点</b><ItemToken k="S"/>苹果馅饼和<ItemToken k="C"/>蛋糕，蛋糕不能比馅饼多。</p><p><b>2 点</b><ItemToken k="W"/>红酒和<ItemToken k="K"/>咖啡，咖啡不能比红酒多。</p>
      <p><b>3 点</b><Icon k="room"/>准备房间，强度是最多几间。</p><p><b>4 点</b><Icon k="emperor"/>皇帝和<Icon k="coin"/>克朗，两样合计等于强度。</p><p><b>5 点</b><Icon k="hire"/>从手牌雇 1 名员工，便宜强度那么多克朗。</p><p><b>6 点</b>多付 1 克朗，当成上面任意一种。</p></> : tab === "皇帝和计分" ? <>
      <p><b>第 3、5、7 轮后</b>先按皇帝轨道的格子得分，再退 3、5、7 格。退完还有 3 格以上拿奖励，退到 0 格受罚，剩 1 或 2 格没事。</p>
      <p><b>公共目标</b>3 个目标，第一个完成的得 15 分，第二个 10 分，第三个 5 分。4 人局第四位拿不到。</p>
      <p><b>终局</b>住客的房间，一到四楼每间 1、2、3、4 分。剩下的餐饮和克朗每份 1 分。没送走的客人每位扣 5 分。再加上终局员工的分。</p>
      <p><b>上限</b>克朗最多 20，多的作废。皇帝轨道最多 13 格，多走 1 格得 1 分。</p></> : tab === "华尔兹" ? <>
      <h3>舞会</h3><p>点单上齐的客人也可以不住店，改派 1 名舞者去舞厅：下排付 1 瓶香槟，中排 2 瓶，上排 3 瓶。三座舞厅从左到右在第 3、5、7 轮后计分。</p>{HALLS.map(h => <p key={h.id}><b>{h.name}</b>{h.text}</p>)}<p>没有舞者的舞厅扣 5 分。只有右边舞厅的上排，满了还能站阳台。</p>
      <h3>名人</h3><p>3 颗骰子是彩色的。拿彩色骰子要多付“这堆骰子数减 1”克朗，请来同色的名人，本轮你的回合里有效。没被请走的名人，分数会从 1 涨到 2、再到 4。</p>
      <h3>各家酒店</h3><p>开局轮流竞价，出价最高的人付钱拿走那家酒店，每人一家。</p>
      <h3>万能钥匙</h3><p>每轮有 1 把。拿钥匙代替 1 颗骰子：下一轮先手，得 1 份餐饮，做一个强度 1 的行动。这轮先过的人不能拿。回合顺序改成 1、2、3、1、2、3。</p></> : <>
      <h3>员工</h3>{STAFF.map(c => <p key={c.id}><b>{c.name}</b><small>{c.cost} 克朗，{WHEN[c.when]}{c.mod === 1 ? "，舞会" : c.mod === 5 ? "，华尔兹" : ""}</small>{staffText(c.id)}</p>)}<h3>名人</h3>{CELEBRITIES.map(c => <p key={c.id}><b>{c.name}</b>{c.text}</p>)}<h3>各家酒店</h3>{ENTRANCES.map(c => <p key={c.id}><b>{c.name}</b>{c.text}</p>)}</>}</div></Sheet>;
}
