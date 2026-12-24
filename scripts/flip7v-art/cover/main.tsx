/** 复仇版大厅封面：游戏里真的功能牌摊开，前面压「FLIP 复仇版」和长角的金色 7。由 ../cover.mts 打开并截图。 */
import React from "react";
import { createRoot } from "react-dom/client";
import { CardFace } from "../../../apps/web/src/fv/cards.tsx";
import type { Card } from "../../../packages/flip7-vengeance/src/index.ts";
import "./cover.css";

const FAN: Card[] = ["steal", "l13", "m10", "toss", "swap"];
/** 往右下叠出厚度的字 */
const Thick = ({ className, n, children }: { className: string; n: number; children: React.ReactNode }) => (
  <div className={"thick " + className}>
    {Array.from({ length: n }, (_, k) => <span key={k} className="side" style={{ "--k": n - k } as React.CSSProperties}>{children}</span>)}
    <span className="face">{children}</span>
  </div>
);
/** 封面上的大 7：圆角、弯角、翘尾巴。牌面上的小 7 太小，用不着这些细节 */
const BigSeven = () => (
  <svg viewBox="0 0 310 372">
    <g className="body">
      <path d="M52 100H254V142C216 190 194 242 184 304H98C110 246 138 200 172 168H52Z" />
      <path className="tail" d="M142 300C140 372 238 372 252 296" />
      <path d="M222 304 262 246 290 312Z" />
    </g>
    <g className="horn"><path d="M56 98C4 82 0 34 34 6 38 42 62 58 108 62L114 98Z" /><path d="M250 98C302 82 306 34 272 6 268 42 244 58 198 62L192 98Z" /></g>
  </svg>
);
const Cover = ({ kind }: { kind: "card" | "wide" }) => (
  <div className={"cover " + kind} id={kind}>
    <div className="rays" />
    <div className="fan">{FAN.map((c, i) => <div key={c} style={{ "--i": i - 2, zIndex: 3 - Math.abs(i - 2) } as React.CSSProperties}><CardFace card={c} size="lg" /></div>)}</div>
    <Thick className="flip" n={9}>FLIP</Thick>
    <Thick className="zh" n={9}>复仇版</Thick>
    <Thick className="seven" n={13}><BigSeven /></Thick>
  </div>
);
createRoot(document.getElementById("root")!).render(<><Cover kind="card" /><Cover kind="wide" /></>);
