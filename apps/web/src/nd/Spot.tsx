/** 灯下揭晓一张卡：卡飞到中间，旁边的试管一格一格往上涨，停在秘密数字，再判对错。 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { NDReveal } from "../../../../packages/naodong-scale/src/index.ts";
import { FAST_MS, JUDGE_AT, REVEAL_MS, RISE_AT, RISE_STEP } from "../../../../packages/naodong-scale/src/show.ts";
import { calm, Face, flyIn, hue, useRise, Vial } from "./parts.tsx";
import { buzz, cue } from "./sfx.ts";

/** 判对错的时间，灯泡碎也按它来 */
export const judgeAt = (fast: boolean) => (fast || calm() ? 260 : JUDGE_AT);
export const showMs = (fast: boolean) => (fast || calm() ? FAST_MS : REVEAL_MS);
export function Spot({ r, id, name, answer, mine, prev, relit, from, fast, captain, landed }: { r: NDReveal; id: string; name: string; answer: string | null; mine: boolean; prev?: NDReveal; relit: boolean; from?: DOMRect; fast: boolean; captain: boolean; landed?: boolean }) {
  const quick = fast || calm(), card = useRef<HTMLDivElement>(null), [judged, setJudged] = useState(false);
  const level = useRise(r.number, { at: RISE_AT, step: RISE_STEP, key: id, sound: true, skip: quick });
  useLayoutEffect(() => { flyIn(card.current, from, { ms: quick ? 200 : landed ? 300 : 460, lift: landed ? 12 : 20 }); cue("lift"); }, [id]);
  useEffect(() => {
    setJudged(false);
    const t = setTimeout(() => { setJudged(true); cue(r.correct ? "right" : "wrong", r.number); if (relit) setTimeout(() => cue("relight"), 250); if (mine || captain) buzz(r.correct ? 18 : [50, 40, 50]); }, judgeAt(fast));
    return () => clearTimeout(t);
  }, [id, fast]);
  const why = r.guess !== undefined
    ? r.correct ? (relit ? "猜中了，点亮一盏灯" : "猜中了") : captain && r.penalty === 0 ? `猜的是 ${r.guess}，不扣灯` : `猜的是 ${r.guess}，灭一盏灯`
    : r.correct ? (prev ? `比前面的 ${prev.number} 大，${landed ? "没点错" : "排对了"}` : "第一张，稳稳开头") : `比前面的 ${prev?.number} 小，灭一盏灯`;
  return (
    <div className={"nd-spot" + (judged ? (r.correct ? " right" : " wrong") : "")} role="status" style={hue(Math.max(1, level))}>
      <div className="nd-spot-card" ref={card}>
        <small><Face i={r.seat} name={name} />{name}{captain ? "（队长）" : ""}</small>
        <strong className={[...(answer ?? "")].length > 14 ? "long" : ""}>{answer ?? (captain ? "队长的数字是……" : "（没写）")}</strong>
        <div className="nd-meter"><Vial n={level} /><b key={level} className={level === r.number ? "done" : ""}>{level || "?"}</b></div>
        <p className={judged ? "on" : ""}>{judged ? why : " "}</p>
      </div>
    </div>
  );
}
/** 点名翻牌：被点到的人的卡先飞到灯下等着，由他自己翻。放太久服务器会替他翻 */
export function Called({ seat, name, answer, mine, captain, from, left, disabled, onFlip }: { seat: number; name: string; answer: string | null; mine: boolean; captain: boolean; from?: DOMRect; left: number | null; disabled: boolean; onFlip: () => void }) {
  const card = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { flyIn(card.current, from, { ms: 460 }); cue(mine ? "turn" : "lift"); if (mine) buzz([30, 50, 30]); }, [seat]);
  return (
    <div className="nd-spot nd-called" role="status">
      <div className="nd-spot-card" ref={card} data-called={seat}>
        <small><Face i={seat} name={name} />{name}{captain ? "（队长）" : ""}</small>
        <strong className={[...(answer ?? "")].length > 14 ? "long" : ""}>{answer ?? "（没写）"}</strong>
        {mine ? <button type="button" className="nd-meter" aria-label="翻开我的数字" disabled={disabled} onClick={onFlip}><Vial n={0} /><b>翻</b></button> : <div className="nd-meter"><Vial n={0} /><b>?</b></div>}
        <p className="on">{left !== null && left <= 10 ? `${left} 秒后自动翻开` : mine ? "点试管，翻开你的数字" : `等 ${name} 翻开`}</p>
      </div>
    </div>
  );
}
