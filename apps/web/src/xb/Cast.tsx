import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { XBSnapshot } from "../../../../packages/shared/src/xb-protocol.ts";
import { onVoiceLevels } from "../voice/levels.ts";
import { CutePoop, HostPortrait, Icon, MouthTape, SleepMask } from "./Art.tsx";
import { castLayout } from "./ui-model.ts";

export interface SeatState {
  id: string; name: string; score: number | null; note: string; label: string; disabled: boolean;
  offline?: boolean; selected?: boolean; accused?: boolean; speaking?: boolean; guesser?: boolean; muted?: boolean; asleep?: boolean; me?: boolean; told?: boolean;
  /** 揭晓：null 还没翻；想想没有牌 */
  card?: "truth" | "bluffer" | null; focus?: boolean; delta?: number | null; poop?: number; crowns?: number;
  speech?: { left: number; limit: number };
}
/** 分数滚动到新值 */
export function RollingScore({ value, still }: { value: number; still: boolean }) {
  const [shown, setShown] = useState(value), from = useRef(value);
  useEffect(() => {
    const a = from.current, t0 = performance.now(); from.current = value;
    if (still || a === value) { setShown(value); return; }
    let id = requestAnimationFrame(function run(t) {
      const p = Math.min(1, (t - t0) / 600); setShown(Math.round(a + (value - a) * (1 - (1 - p) ** 3)));
      if (p < 1) id = requestAnimationFrame(run);
    });
    return () => cancelAnimationFrame(id);
  }, [value, still]);
  return <>{shown}</>;
}
export function speechOf(snap: XBSnapshot, id: string, now: number) {
  const limit = snap.speechSeconds ?? 0;
  if (!limit) return undefined;
  const used = (snap.speechUsed?.[id] ?? 0) + (snap.view?.speaker === id && snap.speakerAt ? Math.max(0, now - snap.speakerAt) : 0);
  return { limit, left: Math.max(0, limit - Math.floor(used / 1000)) };
}
/** 主持人坐成一桌：按可用的地方排成一到几排，每排一张长桌。 */
export function Cast({ seats, empty, still, onSeat, onLayout }: { seats: SeatState[]; empty: number; still: boolean; onSeat: (id: string, index: number) => void; onLayout: () => void }) {
  const ref = useRef<HTMLElement>(null), [box, setBox] = useState({ w: 0, h: 0 }), n = seats.length + empty;
  useLayoutEffect(() => {
    const el = ref.current!, read = () => setBox((b) => (b.w === el.clientWidth && b.h === el.clientHeight ? b : { w: el.clientWidth, h: el.clientHeight }));
    read(); const o = new ResizeObserver(read); o.observe(el); return () => o.disconnect();
  }, []);
  const plate = box.w < 700 || box.h < 260 ? 40 : 52, lay = castLayout(box.w, box.h, n, plate);
  useLayoutEffect(onLayout, [box.w, box.h, n, lay.size]);
  // 派对房里有语音时，谁出声谁的头像就跟着动；直接写样式，不重绘整桌
  const names = seats.map((s) => s.name).join("\n");
  useEffect(() => onVoiceLevels((levels) => {
    ref.current?.querySelectorAll<HTMLElement>(".xb-seat[data-name]").forEach((el) => {
      const v = levels[el.dataset.name!];
      if (v === undefined) { el.removeAttribute("data-voice"); return; }
      el.dataset.voice = v > 0.13 ? "on" : "quiet"; el.style.setProperty("--lv", String(Math.min(1, v * 1.6)));
    });
  }), [names]);
  let k = 0;
  return (
    <section ref={ref} className="xb-seats" aria-label="全体玩家" data-testid="xb-seats" data-tight={box.w / Math.max(...lay.rows) < 116} style={{ "--s": lay.size + "px", "--plate": plate + "px" } as React.CSSProperties}>
      {box.w > 0 && lay.rows.map((count, r) => (
        <div className="xb-tier" key={r} style={{ zIndex: r + 1, "--n": count } as React.CSSProperties}>
          {Array.from({ length: count }, () => {
            const i = k++, s = seats[i];
            return s ? <Seat key={s.id} s={s} i={i} still={still} onSeat={onSeat} /> : <span className="xb-seat is-empty" key={"e" + i} aria-hidden="true"><span className="xb-bust"><Icon name="mic" /></span><span className="xb-plate">空位</span></span>;
          })}
        </div>
      ))}
    </section>
  );
}
function Seat({ s, i, still, onSeat }: { s: SeatState; i: number; still: boolean; onSeat: (id: string, index: number) => void }) {
  const cls = ["xb-seat", s.selected && "is-selected", s.accused && "is-accused", s.speaking && "is-speaking", s.guesser && "is-guesser", s.offline && "is-offline", s.muted && "is-muted", s.asleep && "is-asleep", s.focus && "is-focus", s.poop && "is-hit", s.card && "is-" + s.card, s.me && "is-me"].filter(Boolean).join(" ");
  return (
    <button type="button" id={"xb-avatar-" + s.id} data-testid={"xb-seat-" + i} data-name={s.name} className={cls} disabled={s.disabled} aria-label={s.label} title={s.name} onClick={() => onSeat(s.id, i)} style={{ "--i": i } as React.CSSProperties}>
      <span className="xb-bust">
        <span className="xb-body">
          <HostPortrait seat={i} />
          {s.asleep && <SleepMask seat={i} />}
          {s.muted && <MouthTape seat={i} />}
          {!!s.poop && <span className="xb-stuck" key={s.poop}><CutePoop /></span>}
        </span>
        <span className="xb-waves" aria-hidden="true"><i /><i /><i /></span>
        {s.card !== undefined && (
          <span className={"xb-paddle " + (s.card ? "is-open" : "")} data-testid={"xb-reveal-card-" + i} data-role={s.card ?? ""}>
            <span className="xb-idcard-inner"><i className="xb-paddle-back">?</i><i className="xb-paddle-front">{s.card === "truth" ? "真" : s.card ? "掰" : ""}</i></span>
          </span>
        )}
        {s.note && <em className="xb-tag">{s.note}</em>}
        {!!s.crowns && <em className="xb-crowns"><Icon name="crown" />{s.crowns > 1 ? s.crowns : ""}</em>}
        {!!s.delta && <em className={"xb-delta " + (s.delta < 0 ? "negative" : "")}>{s.delta > 0 ? "+" : "−"}{Math.abs(s.delta)}</em>}
      </span>
      <span className="xb-plate">
        <i>{i + 1}</i><b>{s.name}</b>
        {s.score !== null ? <strong className={s.score < 0 ? "xb-negative" : ""}><RollingScore value={s.score} still={still} /><small>分</small></strong> : s.told && <strong>✓</strong>}
        {s.speech && <span className="xb-meter" role="img" aria-label={`发言剩余${s.speech.left}秒`} data-low={s.speech.left <= 5}><u style={{ transform: `scaleX(${s.speech.left / s.speech.limit})` }} /></span>}
      </span>
    </button>
  );
}
