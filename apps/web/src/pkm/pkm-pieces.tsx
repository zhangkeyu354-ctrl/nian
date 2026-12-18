import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import type { PkmBall, PkmCard, PkmStage, PkmTokens } from "../../../../packages/splendor-pokemon/src/index.ts";
import { Badge, BallList, BallMark, FieldSketch } from "./PkmArt.tsx";
import { BALLS, BALL_NAME, COLOR, STAGE, captureCost, costText, total } from "./pkm-view.ts";

export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog className="pkm-modal" ref={ref} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); close(); }}>
    <div className="pkm-modal-main">
      <div className="pkm-title-row"><h2 id={titleId}>{title}</h2>
        <button type="button" className="pkm-btn" onClick={close} aria-label={"关闭" + title}>关闭</button>
      </div>
      <div className="pkm-modal-body">{children}</div>
    </div>
  </dialog>;
}

export function Info({ children, error }: { children: ReactNode; error?: boolean }) {
  return children ? <p className="pkm-inline-info" data-error={!!error} role={error ? "alert" : "status"}>{children}</p> : null;
}

export function CardTile({ card, stage, eligible, selected, open }: {
  card: PkmCard | null; stage: PkmStage; eligible?: boolean; selected?: boolean; open: (c: PkmCard) => void;
}) {
  if (!card) return <div className="pkm-card-empty" aria-label={STAGE[stage] + "暂无牌"}>本位已空</div>;
  const evo = card.evolution;
  return <button type="button" className="pkm-card" data-eligible={!!eligible} data-color={card.bonus.color} data-stage={card.stage} data-pkm-card={card.id}
    aria-pressed={selected}
    aria-label={card.name + "，" + STAGE[card.stage] + "，" + card.points + "分，奖励永久折扣：" + BALL_NAME[card.bonus.color] + " " + card.bonus.amount
      + "，捕捉费用：" + costText(card)
      + (evo ? "，回合末进化成" + evo.toName + "需要" + BALL_NAME[evo.color] + "永久折扣 " + evo.amount : "，无后续进化")}
    onClick={() => open(card)}>
    <span className="pkm-card-head" data-pkm-card-region="bonus" aria-hidden="true">
      <span className="pkm-score-read"><strong className="pkm-card-score">{card.points}</strong><small>分</small></span>
      <span className="pkm-card-reward">
        <Badge color={card.bonus.color} count={card.bonus.amount} multiplier
          label={BALL_NAME[card.bonus.color] + "永久折扣 " + card.bonus.amount}/>
        <small>折扣</small>
      </span>
    </span>
    <FieldSketch card={card}/>
    <span className="pkm-card-footer" aria-hidden="true">
      <span className="pkm-card-identity">
        <strong className="pkm-card-name">{card.name}</strong><small className="pkm-card-stage">{STAGE[card.stage]}</small>
      </span>
      <span className="pkm-card-costs" data-pkm-card-region="cost">
        <span className="pkm-card-caption">捕捉费用</span><BallList balls={captureCost(card)} none="无需球"/>
      </span>
      {evo && <span className="pkm-card-evo" data-pkm-card-region="evolution">
        <span className="pkm-card-next"><small>进化成</small><b>{evo.toName}</b></span>
        <Badge color={evo.color} count={evo.amount} label={"进化需要" + BALL_NAME[evo.color] + "永久折扣" + evo.amount}/>
      </span>}
    </span>
  </button>;
}

export function SnapshotBalls({ balls }: { balls: PkmTokens }) {
  return <div className="pkm-bank" aria-label="供应区剩余球">
    {BALLS.map(c => <div key={c} className="pkm-bank-item" data-empty={!balls[c]}>
      <Badge color={c} count={balls[c]}/><span>{BALL_NAME[c]}</span>
    </div>)}
  </div>;
}

export function BallPicker({ pick, stock, add, remove, canAdd, mode, busy, target, confirm, canConfirm }: {
  pick: PkmTokens; stock: PkmTokens; add: (ball: PkmBall) => void; remove: (ball: PkmBall) => void;
  canAdd: (ball: PkmBall) => boolean; mode: "take" | "discard"; busy: boolean; target?: number;
  confirm: () => void; canConfirm: boolean;
}) {
  const count = total(pick);
  const taking = mode === "take";
  return <>
    <div className="pkm-modal-flow">
    <p className="pkm-paper-hint">{taking
      ? "点一种球把它加入选择。不可继续选的颜色会变暗；确认后才从供应区取球。"
      : "点手里的球加入归还清单。选满指定数量后，球才会归回供应区。"}</p>
    <div className="pkm-ball-picker">
      {BALLS.map(c => <button type="button" className="pkm-btn pkm-ball-option" data-color={c} key={c}
        disabled={busy || !canAdd(c)} onClick={() => add(c)}
        aria-label={COLOR[c] + "球加入" + (taking ? "选择" : "归还清单") + "，可见数量 " + stock[c] + "，" + BALL_NAME[c]}>
        <BallMark color={c}/><b>{BALL_NAME[c]} {stock[c]}</b>
      </button>)}
    </div>
    <div className="pkm-picker-selections" aria-label="已选球">
      {count ? BALLS.map(c => pick[c] ? <button key={c} type="button" className="pkm-btn" disabled={busy}
        aria-label={"从清单移除一个" + COLOR[c] + "球"} onClick={() => remove(c)}>
        <Badge color={c} count={pick[c]}/><span>移除一个</span>
      </button> : null) : <span className="pkm-paper-hint">还没有选球</span>}
    </div>
    {!canConfirm && <p className="pkm-reason">{taking ? "还没选成允许的一组球。" : "还需选 " + Math.max(0, (target ?? 0) - count) + " 个。"}</p>}
    </div>
    <div className="pkm-modal-actionbar">
      <button type="button" className={"pkm-btn " + (taking ? "pkm-primary" : "pkm-warn")} disabled={busy || !canConfirm}
        data-pkm-dialog-main={mode} onClick={confirm}>{busy ? "等服务器确认" : taking ? "确认取球（" + count + "）" : "归还 " + count + " 个球"}</button>
    </div>
  </>;
}

export function Rules() {
  return <>
    <p>牌左上是分数，右上是捕捉后获得的永久折扣（不是直接拿球）。下方「捕捉费用」是原价，下面的「进化成」另列所需永久折扣，不扣球。</p>
    <ol className="pkm-rules">
      <li>轮到你时，取球、预留或捕捉一张牌。牌桌会显示当前能做的选择。</li>
      <li>取球点颜色，选好再确认。若超出上限，先按屏幕提示归还多出的球。</li>
      <li>预留的牌只给本人看。大师球可以补足彩球；稀有和传说所需的大师球标在费用栏。</li>
      <li>回合末若出现进化选项，只看已有的永久折扣，不扣球。目标从牌列或本人预留中选，也可不进化。</li>
      <li>达到 18 分时完成这一轮，让每个人行动同样多次，再看名次。</li>
    </ol>
    <p className="pkm-paper-hint">这里是操作摘要。私览用图需以每张的出处为准，不能当作韩版全套印刷原画。</p>
  </>;
}
