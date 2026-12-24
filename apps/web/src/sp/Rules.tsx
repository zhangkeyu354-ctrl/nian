import React, { useState } from "react";
import { TRICKS, type TrickId } from "../../../../packages/spots/src/index.ts";
import { Bone, Die, DogCard, TrickText, TrickTile, Yard } from "./parts.tsx";

export function Sheet({ title, onClose, children, off }: { title: string; onClose: () => void; children: React.ReactNode; off?: boolean }) {
  return (
    <div className="sp-sheet-bg" onClick={onClose} hidden={off}>
      <div className="sp-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="sp-sheet-head"><b>{title}</b><button type="button" className="sp-x" onClick={onClose}>关闭</button></div>
        <div className="sp-sheet-body">{children}</div>
      </div>
    </div>
  );
}

export const RULES = (
  <div className="sp-rules">
    <h3>目标</h3>
    <p>先完成 <b>6 只狗</b> 的人获胜。狗身上有几个斑点格子，用点数相同的骰子全部填满，再领走，这只狗就算完成。</p>
    <h3>轮到你时，二选一</h3>
    <p><b>做一个把戏</b>：选一块没用过的把戏板照着做，多半是掷骰子。板上放着骨头就一起拿走。做完把它翻成背面。</p>
    <p><b>领走填满的狗</b>：所有填满的狗一起完成，弃掉上面的骰子，抽同样张数的新狗。必须一次领完。</p>
    <h3>放骰子和埋骰子</h3>
    <ul>
      <li>掷出的每颗骰子都要处理：放进自己狗身上点数相同的空格，或者<b>埋进院子</b>。放得下也可以选择埋。</li>
      <li>放之前可以花 <b>1 根骨头</b>，把这次掷出的骰子<b>全部重掷</b>，能花几次都行。只有「追踪」可以只挑几颗重掷。</li>
      <li><b>院子总点数超过 7 就爆院</b>：院子里和没完成的狗身上的骰子全部丢掉，回合立刻结束。已经完成的狗永远安全。</li>
      <li>做把戏途中如果所有狗都填满了，而且没爆，马上自动完成、补抽新狗，然后接着做这个把戏。</li>
    </ul>
    <h3>把戏板翻回</h3>
    <p>做完把戏后，如果只剩 1 块没用过，就在它上面放 1 根骨头，其余全部翻回正面。下一个选它的人拿走骨头。</p>
    <h3>其他</h3>
    <ul>
      <li>每人最多 6 张狗卡，已完成的也算。</li>
      <li>爪印只算你<b>还没完成</b>的狗身上的，有些把戏会因此变强。</li>
      <li>每局用 6 块把戏：必有「嚎叫」「打滚」，再各色一块。新手推荐：嚎叫、散步、奔跑、打滚、捡球、讨食。</li>
      <li>单人模式的对手是假想玩家 Aila。她每回合掷 1 颗骰，对应第 1 到 6 块把戏板：没用过就翻成背面，拿走上面的骨头；已经用过就直接完成牌堆顶 1 只狗。攒到 2 根骨头就换 1 只狗。谁先 6 只谁赢。</li>
    </ul>
    <h3>全部 22 块把戏</h3>
    <div className="sp-rules-tricks">
      {TRICKS.map((t) => <div key={t.id} className={`sp-rules-trick c-${t.color}`}><b>{t.zh}</b><TrickText id={t.id} /></div>)}
    </div>
    <p className="sp-small">规则依据 CMYK 官方规则书与 Board Game Arena 官方授权数字版。开局每人 1 根骨头，并掷 1 颗骰埋进院子（官方数字版做法）。</p>
  </div>
);

const STEPS = [
  { t: "填满狗身上的斑点", d: "掷出点数一样的骰子，就能放进狗身上的格子。全部填满再领走，这只狗就完成了。先完成 6 只的人赢。" },
  { t: "放不下就埋进院子", d: "每颗骰子不是放到狗身上，就是埋进院子。院子超过 7 点就爆院，院子里和没完成的狗身上的骰子全丢掉。" },
  { t: "轮到你，选一块把戏", d: "点一块看清楚再做。用过的翻成背面，只剩一块时全部翻回来。" },
  { t: "骰子会先帮你摆好", d: "不满意就拖着改，或者先点骰子、再点要放的地方。花 1 根骨头能把这一把全部重掷。" },
];
export function Tutorial({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0);
  const last = i === STEPS.length - 1;
  return (
    <div className="sp-over" data-testid="sp-tutorial">
      <div className="sp-over-card sp-tut">
        <div className="sp-tut-step">{STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="sp-tut-art" key={i}>
          {i === 0 && <DogCard d={{ card: 7, dice: [1, null, 3], scored: false }} hl={new Set([1])} />}
          {i === 1 && <Yard yard={[5]} pend={[{ i: 0, v: 3 }]} renderDie={() => <Die v={3} />} />}
          {i === 2 && <div className="sp-tut-tricks">{(["walk", "run", "fetch"] as TrickId[]).map((id) => <TrickTile key={id} id={id} up treats={0} />)}</div>}
          {i === 3 && <div className="sp-tut-bone"><Bone n={1} /><span>换</span>{[4, 6, 1].map((v) => <Die key={v} v={v} />)}</div>}
        </div>
        <h2>{STEPS[i].t}</h2>
        <p>{STEPS[i].d}</p>
        <div className="sp-row2">
          {i > 0 && <button className="sp-btn" onClick={() => setI(i - 1)}>上一步</button>}
          <button className="sp-btn main grow" onClick={() => (last ? onClose() : setI(i + 1))} data-testid="sp-tut-next">{last ? "开始玩" : "下一步"}</button>
        </div>
        {!last && <button className="sp-link" onClick={onClose}>跳过</button>}
      </div>
    </div>
  );
}
