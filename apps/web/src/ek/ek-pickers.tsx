import React, { useRef } from "react";
import type { EkView } from "./ek-net.ts";
import { EkCard, title } from "./ek-visual.tsx";
import { cue } from "./ek-sound.ts";

/** 选人：点头像或点这里的名字都行，不用下拉框。 */
export function SeatChoice({ label, view, ids, value, disabled, onPick }: {
  label: string; view: EkView; ids: number[]; value: number; disabled: boolean; onPick: (seat: number) => void;
}) {
  return (
    <div className="ek-choice">
      <span>{label === "目标" ? "对谁用？点头像也行" : label + "："}</span>
      <div className="ek-chips" role="radiogroup" aria-label={label}>
        {ids.map(id => (
          <button key={view.seats[id]!.id} type="button" role="radio" data-value={id} aria-checked={value === id} disabled={disabled}
            onClick={() => { cue("pick"); onPick(id); }}>
            <img src={`/assets/ek/avatar-${(id % 4) + 1}.svg`} alt="" width="24" height="24" />
            <span>{view.seats[id]!.name}{id === view.me ? "（你）" : ""}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** 选牌名：一排小牌面，点哪张就是哪张。 */
export function CardChoice({ label, hint, cards, value, disabled, onPick }: {
  label: string; hint: string; cards: string[]; value: string; disabled: boolean; onPick: (card: string) => void;
}) {
  return (
    <div className="ek-choice">
      <span>{hint}</span>
      <div className="ek-chips ek-card-chips" role="radiogroup" aria-label={label}>
        {cards.map(c => (
          <button key={c} type="button" role="radio" data-value={c} aria-checked={value === c} aria-label={title(c)} disabled={disabled}
            onClick={() => { cue("pick"); onPick(c); }}>
            <EkCard card={c} />
            <small>{title(c)}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

/** 把炸弹猫塞回牌堆：拖动滑杆，牌堆侧面会显示塞在第几张。 */
export function DepthChoice({ remaining, value, disabled, onPick }: {
  remaining: number; value: number; disabled: boolean; onPick: (depth: number) => void;
}) {
  const last = useRef(value);
  const set = (n: number) => { if (n !== last.current) cue("pick"); last.current = n; onPick(n); };
  const shown = Math.min(remaining, 40), at = remaining ? Math.round(value / remaining * shown) : 0;
  const quick = [["牌顶", 0], ["第 2 张", 1], ["中间", Math.floor(remaining / 2)], ["牌底", remaining]] as const;
  return (
    <div className="ek-depth">
      <div className="ek-depth-pile" aria-hidden="true">
        {Array.from({ length: shown + 1 }, (_, i) => <i key={i} data-bomb={i === at || undefined} />)}
      </div>
      <div className="ek-depth-main">
        <b>{value === 0 ? "牌顶：下一个摸牌的人就会摸到" : value === remaining ? "牌底：最后才会摸到" : `从上往下第 ${value + 1} 张`}</b>
        <input type="range" aria-label="放回位置" min={0} max={remaining} value={value} disabled={disabled} onChange={e => set(Number(e.target.value))} />
        <div className="ek-chips">
          {quick.filter(([, n], i) => n >= 0 && n <= remaining && quick.findIndex(q => q[1] === n) === i).map(([text, n]) => (
            <button key={text} type="button" aria-pressed={value === n} disabled={disabled} onClick={() => set(n)}>{text}</button>
          ))}
          <button type="button" disabled={disabled} onClick={() => set(Math.floor(Math.random() * (remaining + 1)))}>随便放</button>
        </div>
      </div>
    </div>
  );
}
