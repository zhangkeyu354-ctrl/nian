/** 秒懂的美术组件：标题字、金色圆柱、停止骰、计分筹码。全部矢量，按原版实体配件的样子画。 */
import React, { useState } from "react";
import "./cover.css";

/** 「秒懂」手写标题：粗黑圆润，带一点涂鸦感的下划线 */
export function Logo({ size = "lg" }: { size?: "lg" | "md" | "sm" }) {
  return (
    <div className={"dd-logo " + size} aria-label="秒懂 · 心领神绘">
      <span className="dd-logo-main">
        <span className="ch a">秒</span>
        <span className="ch b">懂</span>
        <svg className="dd-logo-dash" viewBox="0 0 120 20" aria-hidden>
          <path d="M4 13 C 30 6, 60 16, 90 8 S 112 9, 116 6" />
        </svg>
      </span>
      {size !== "sm" && <span className="dd-logo-sub">心 领 神 绘</span>}
    </div>
  );
}

/** 金色圆柱（第一个画完的人拿） */
export function Cylinder({ size = 40, dim }: { size?: number; dim?: boolean }) {
  return <Art name="cylinder" className={"dd-art-cyl" + (dim ? " dim" : "")} style={{ width: size, height: size, objectFit: "contain", flex: "none" }} alt="金色圆柱" fallback={<CylinderSvg size={size} dim={dim} />} />;
}
function CylinderSvg({ size = 40, dim }: { size?: number; dim?: boolean }) {
  return (
    <svg className={"dd-cyl" + (dim ? " dim" : "")} width={size} height={size} viewBox="0 0 40 40" aria-label="金色圆柱">
      <defs>
        <linearGradient id="ddcyl" x1="0" x2="1">
          <stop offset="0" stopColor="#b9821b" />
          <stop offset=".35" stopColor="#ffd75e" />
          <stop offset=".55" stopColor="#f7c23b" />
          <stop offset="1" stopColor="#a8700f" />
        </linearGradient>
      </defs>
      <ellipse cx="20" cy="34" rx="12" ry="3.4" fill="rgba(0,0,0,.18)" />
      <path d="M8 10 v20 a12 4 0 0 0 24 0 v-20" fill="url(#ddcyl)" stroke="#7a4f0a" strokeWidth="1.4" />
      <ellipse cx="20" cy="10" rx="12" ry="4" fill="#ffe28a" stroke="#7a4f0a" strokeWidth="1.4" />
      <ellipse cx="17" cy="9.4" rx="5" ry="1.3" fill="#fff6cf" opacity=".8" />
    </svg>
  );
}

/** 停止符号：红色八角牌 + 白色手掌 */
export function StopMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" aria-label="停止">
      <path d="M10 2h10l8 8v10l-8 8H10l-8-8V10z" fill="#e2332f" stroke="#8f1513" strokeWidth="1.2" strokeLinejoin="round" />
      <path
        d="M10.5 18.5v-7a1.3 1.3 0 0 1 2.6 0v4.2-6.6a1.3 1.3 0 0 1 2.6 0v6.2-7a1.3 1.3 0 0 1 2.6 0v7-5.4a1.3 1.3 0 0 1 2.6 0v8.4c0 3.4-2.4 5.4-5.4 5.4-2.4 0-3.6-1.2-4.8-3.4l-1.9-3.4a1.2 1.2 0 0 1 2-1.3z"
        fill="#fff"
        stroke="#fff"
        strokeWidth=".4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** 特制骰子：一面停止，五面空白。face=0 为停止面 */
export function Die({ face, size = 64, rolling }: { face: number | null; size?: number; rolling?: boolean }) {
  return (
    <span className={"dd-die" + (rolling ? " rolling" : "") + (face === 0 ? " is-stop" : "")} style={{ width: size, height: size }}>
      <Art name={face === 0 ? "die-stop" : "die-blank"} alt={face === 0 ? "骰子：停止" : "骰子：空白"} fallback={<DieSvg face={face} size={size} />} />
    </span>
  );
}
function DieSvg({ face, size }: { face: number | null; size: number }) {
  return (
    <>
      <svg viewBox="0 0 64 64" width={size} height={size} aria-label={face === 0 ? "骰子：停止" : "骰子：空白"}>
        <defs>
          <linearGradient id="dddie" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#dcdad3" />
          </linearGradient>
        </defs>
        <rect x="5" y="7" width="54" height="54" rx="13" fill="#9c988c" />
        <rect x="4" y="3" width="54" height="54" rx="13" fill="url(#dddie)" stroke="#8d897e" strokeWidth="1.5" />
        <rect x="9" y="7" width="44" height="10" rx="5" fill="#fff" opacity=".7" />
      </svg>
      {face === 0 && (
        <span className="dd-die-mark">
          <StopMark size={size * 0.56} />
        </span>
      )}
    </>
  );
}

/** 计分筹码（每分一枚） */
export function Chip({ n, size = 22 }: { n?: number; size?: number }) {
  return (
    <span className="dd-chip" style={{ width: size, height: size, fontSize: size * 0.5 }}>
      {n ?? 1}
    </span>
  );
}

/** 马克笔（工具栏用的线宽图标） */
export function PenIcon({ w }: { w: number }) {
  return (
    <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden>
      <path d="M6 24 C 12 16, 18 22, 26 9" fill="none" stroke="currentColor" strokeWidth={Math.max(2, w / 3.4)} strokeLinecap="round" />
    </svg>
  );
}
export function EraserIcon() {
  return (
    <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden>
      <path d="M5 21 L16 9 a3 3 0 0 1 4.2 0 l4.8 4.8 a3 3 0 0 1 0 4.2 L18 25 H9 z" fill="#f4a6a0" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M11 15 l8 8" stroke="currentColor" strokeWidth="2" />
      <path d="M18 25 H27" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
export function UndoIcon({ redo }: { redo?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden style={redo ? { transform: "scaleX(-1)" } : undefined}>
      <path d="M11 9 L5 15 L11 21" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5.5 15 H19 a7 7 0 0 1 0 14 H14" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}
export function TrashIcon() {
  return (
    <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden>
      <path d="M8 10 H24 M13 10 V7 H19 V10 M10 10 L11.5 26 H20.5 L22 10" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
export function EyeClosed() {
  return (
    <svg viewBox="0 0 64 40" width="72" height="45" aria-hidden className="dd-eyes">
      <path d="M6 14 C 14 26, 26 26, 30 14" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      <path d="M34 14 C 38 26, 50 26, 58 14" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      <path d="M10 22 l-3 5 M18 25 l-1 6 M26 22 l3 5 M38 22 l-3 5 M46 25 l1 6 M54 22 l3 5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** 大厅卡带封面：明黄底、三块画板、手写标题、金色圆柱和停止骰 */
export function DoodleDashCover({ kind = "card" }: { kind?: "card" | "wide" }) {
  return (
    <div className={"dd-cover dd-cv-" + kind} aria-hidden>
      <span className="dd-cover-b b1">
        <svg viewBox="0 0 100 100"><path d="M22 70 Q50 18 78 70 Z M50 70 V88" /><path d="M28 84 Q50 92 72 84" /></svg>
      </span>
      <span className="dd-cover-b b2">
        <svg viewBox="0 0 100 100"><circle cx="50" cy="44" r="22" /><path d="M50 66 V90 M36 78 H64 M41 52 Q50 60 59 52" /></svg>
      </span>
      <span className="dd-cover-b b3">
        <svg viewBox="0 0 100 100"><path d="M14 66 Q30 38 52 50 Q66 26 86 44 Q94 62 78 70 Z" /><path d="M30 70 V84 M70 70 V84" /></svg>
      </span>
      <span className="dd-cover-logo"><Logo size={kind === "wide" ? "md" : "sm"} /></span>
      <span className="dd-cover-props"><Cylinder size={34} /><Die face={0} size={36} /></span>
    </div>
  );
}

/** 美术图片（ChatGPT 画的透明底 PNG 转 WebP，放在 /assets/doodle-dash/）。
 *  每张图只探测一次：文件不存在就全局记下，之后直接显示矢量版，不会反复请求。 */
const missing = new Set<string>();
export function Art({ name, className, fallback, alt = "", style }: { name: string; className?: string; fallback: React.ReactNode; alt?: string; style?: React.CSSProperties }) {
  const [bad, setBad] = useState(missing.has(name));
  if (bad) return <>{fallback}</>;
  return (
    <img
      className={className}
      style={style}
      src={`/assets/doodle-dash/${name}.webp`}
      alt={alt}
      draggable={false}
      onError={() => {
        missing.add(name);
        setBad(true);
      }}
    />
  );
}
