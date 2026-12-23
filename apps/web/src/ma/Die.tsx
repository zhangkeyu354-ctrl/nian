/** 立方体骰子：六面一直都在，滚动只是转它，停下来朝前的那面就是服务器给的点数，中途不换图、不下载。 */
import React, { useRef } from "react";
import { PLAYER_COLORS } from "./Track.tsx";
import { diePose } from "./lite-motion.ts";

const L = 70, M = 128, R = 186;
const PIPS: Array<Array<[number, number]>> = [
  [[M, M]],
  [[L, L], [R, R]],
  [[L, L], [M, M], [R, R]],
  [[L, L], [R, L], [L, R], [R, R]],
  [[L, L], [R, L], [M, M], [L, R], [R, R]],
  [[L, 65], [R, 65], [L, M], [R, M], [L, 191], [R, 191]],
];
/** 画出来的一面。直接写在页面里，掷的时候不用等图片 */
export function DieFace({ seat, n, solid }: { seat: number; n: number; solid?: boolean }) {
  return <svg className="mg-face" viewBox="0 0 256 256" data-n={n} aria-hidden="true">
    {solid && <rect x="6" y="6" width="244" height="244" rx="18" fill="#111" />}
    <rect x="10" y="10" width="236" height="236" rx="43" fill={PLAYER_COLORS[(seat - 1) % PLAYER_COLORS.length]} stroke="#111" strokeWidth="8" />
    {PIPS[n - 1].map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y} r="19" fill="#111" />)}
  </svg>;
}

export function Die({ seat, value, rolling, i = 0, ms }: { seat: number; value: number; rolling: boolean; i?: number; ms?: number }) {
  // 连着掷两次时重新抛，不接着上一次的姿势
  const last = useRef({ value, rolling, n: 0 });
  if (last.current.value !== value || last.current.rolling !== rolling) last.current = { value, rolling, n: last.current.n + (rolling ? 1 : 0) };
  const pose = diePose(value);
  return (
    <span key={last.current.n} role="img" aria-label={rolling ? "骰子转动中" : `${value} 点`} data-value={value}
      className={"mg-die" + (rolling ? " rolling" : " landed") + (!rolling && value === 6 ? " six" : "")}
      style={{ "--i": i, ...(rolling && ms ? { "--ma-dice-ms": `${ms}ms` } : {}) } as React.CSSProperties}>
      <i />
      <span className="mg-fly"><span className="mg-spin"><span className="mg-cube" style={{ transform: `rotateX(${pose.x}deg) rotateY(${pose.y}deg)` }}>
        {[1, 2, 3, 4, 5, 6].map((n) => <span key={n} className={"f" + n}><DieFace seat={seat} n={n} solid /></span>)}
      </span></span></span>
    </span>
  );
}
