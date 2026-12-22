/** 自然和弦牌桌：一屏布局（手机竖屏不滚动），拖放/点选落子，飞行与得分反馈，观战小窗，事件记录。 */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  card, boardCells, adjacentCells, isDry, isSprite, openSlots, canPlaceToken, settleCells, scorePlayer, riverLength,
  type HmSide, type HmConfig, type HmView, type HmPlayer, type HmScore, type HmLog,
} from "../../../../packages/shared/src/hm/engine.ts";
import { HM_EMOTES } from "../../../../packages/shared/src/hm-protocol.ts";
import { Motif, Stack, Defs, LAYER, V } from "./tokens.tsx";
import { flushSync } from "react-dom";
import { RollingNumber } from "../feel/RollingNumber.tsx";
import { cue, music } from "./sfx.ts";
import { soundOn, setSoundOn } from "../drawing/feel.ts";
import { SanctuaryCard, detailText, hasExpansion, sanctuaryInfo, safeColor } from "./HmExpansion.tsx";
import { Card } from "./HmCard.tsx";
import { newEntries } from "./log-diff.ts";
import { gust, useBoardLife, useButterfly } from "./board-life.ts";
import { AnimalBadge, AnimalPiece, PawMark, animalSrc, hasAnimal } from "./animals.tsx";
import type { useHMRoom } from "./hm-net.ts";

type Room = ReturnType<typeof useHMRoom>;
export const SEAT = ["#e0913a", "#4f86c6", "#c25a6b", "#6f9a4a"];
const COLOR_NAME = ["", "水", "山", "树干", "树叶", "田野", "屋顶"];

/* ---------- 版图几何 ---------- */
const R = 30, W = R * 2, H = Math.sqrt(3) * R;
const cx = (q: number) => 60 + q * W * 0.75;
/** 2.5D：版图按斜视角压扁（和木片的透视一致），V 是纵向压缩比。 */
const TOKEN_RADIUS = (R - 1.8) * Math.sqrt(3) / 2 * 0.83;
const TOKEN_HEIGHT = LAYER * TOKEN_RADIUS / 20;
const cy = (q: number, r: number) => 36 + H * V * (r + q / 2);
export const hexPath = (x: number, y: number, s = R - 1.5, v = V) =>
  Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 3) * i; return `${(x + s * Math.cos(a)).toFixed(1)},${(y + s * v * Math.sin(a)).toFixed(1)}`; }).join(" ");
const BOARD_W = cx(4) + 60, BOARD_H = cy(0, 4) + 50, THICK = 11;
/** 个人版图外形：照实物——上边平直带圆角，下边大圆弧（U 形）。 */
const BOARD_SHAPE = `M14 4 H${BOARD_W - 14} Q${BOARD_W - 2} 4 ${BOARD_W - 2} 16 V${BOARD_H * 0.52} C${BOARD_W - 2} ${BOARD_H - 2} ${BOARD_W * 0.72} ${BOARD_H - 2} ${BOARD_W / 2} ${BOARD_H - 2} C${BOARD_W * 0.28} ${BOARD_H - 2} 2 ${BOARD_H - 2} 2 ${BOARD_H * 0.52} V16 Q2 4 14 4Z`;
function boardGeometry(side: HmSide, availableRatio = 0) {
  const order = boardCells(side).map((c, i) => ({ i, x: cx(c.q), y: cy(c.q,c.r) })).sort((a,b) => a.y-b.y || a.x-b.x);
  if (side === "A" || side === "B") return { order, width: BOARD_W, height: BOARD_H, outline: BOARD_SHAPE };
  // C、D 的轮廓比基础版宽。把扩展坐标的外接框平移入画，不改变格子的顺序与邻接。
  const x0 = Math.min(...order.map(c=>c.x)), y0=Math.min(...order.map(c=>c.y));
  if (availableRatio>0) {
    // 只调整格心的纵向间距与六边形投影。保留格号、相邻方向、木片和方块比例。
    const spanX=Math.max(...order.map(c=>c.x))-x0;
    const rows=(Math.max(...order.map(c=>c.y))-y0)/(H*V);
    const margin=side==="C"?46:42;
    const w=spanX+margin*2;
    const desired=Math.min(.90,availableRatio)*w-THICK-4;
    const pitch=Math.max(.71,Math.min(1.04,(desired-90)/(rows*H)));
    const gridHeight=rows*H*pitch;
    const h=Math.max(desired,gridHeight+90);
    const start=(h-gridHeight)*.48;
    order.forEach(c=>{ c.x+=margin-x0; c.y=start+(c.y-y0)*pitch/V; });
    // 最外列较低，先保持直边，再向底部收圆，给边格留出完整木边。
    const shoulder=side==="C"?.80:.75;
    const curve=h*.54;
    const outline=`M16 4 H${w-16} Q${w-2} 4 ${w-2} 18 V${curve}
      C${w-2} ${h-2} ${w*shoulder} ${h-2} ${w/2} ${h-2}
      C${w*(1-shoulder)} ${h-2} 2 ${h-2} 2 ${curve} V18 Q2 4 16 4Z`;
    return {order,width:w,height:h,outline,pitch,fitted:true,lakeY:start+2*H*pitch};
  }
  const width=Math.max(...order.map(c=>c.x))-x0+82, height=Math.max(...order.map(c=>c.y))-y0+80;
  order.forEach(c => { c.x += 41-x0; c.y += 46-y0; });
  const outline = `M20 4H${width-20}Q${width-3} 4 ${width-3} 21V${height-23}Q${width-3} ${height-3} ${width-23} ${height-3}H23Q3 ${height-3} 3 ${height-23}V21Q3 4 20 4Z`;
  return {order, width, height, outline};
}

// 站长决定（2026-12-20）：不用地貌，版图只显示木片
export const Landscape = React.createContext(false);
const sprites = [11, 0, 0, 3, 4, 7, 8];
function terrainIndex(stack: number[]) {
  const top = stack.at(-1)!;
  if (top === 2) return stack.length - 1;
  if (top === 4) return 3 + stack.length;
  if (top === 6) return stack[0] === 6 ? 10 : stack[0] === 3 ? 9 : 8;
  return sprites[top];
}
function terrainHeight(stack: number[]) {
  if (stack.at(-1) === 1) return 0;
  return [20,31,40,18,23,31,39,25,28,29,36][terrainIndex(stack)];
}
const ground = [
  ["#eee1b2","#b9b782"], ["#57c5b2","#116574"], ["#beb393","#746c61"],
  ["#d2bf75","#8d9147"], ["#b4c86c","#547948"], ["#ffda73","#c27e2d"], ["#e4c784","#a48b5c"],
];
/** 地貌模式下的层数签：格子前沿一枚小木牌，从左到右按从下到上画出每层的颜色圆点，一眼看出叠了几层、地基是什么。 */
const PIP = ["", "#2f9bb4", "#9a9ca3", "#86503d", "#9cb041", "#f1c133", "#d23f6b"];
function LayerPips({ stack }: { stack: number[] }) {
  if (stack.length < 2 && stack[0] !== 3) return null;
  const n = stack.length, w = n * 6 + 4;
  return (
    <g className="hm-pips" transform="translate(0 13.5)">
      <rect x={-w / 2} y={-4} width={w} height={8} rx={4} fill="#2a2116" fillOpacity=".72" stroke="#fff3cf" strokeOpacity=".35" strokeWidth=".6" />
      {stack.map((c, k) => <circle key={k} cx={-w / 2 + 5 + k * 6} cy={0} r={2.3} fill={PIP[c]} stroke="#fff" strokeOpacity=".55" strokeWidth=".5" />)}
    </g>
  );
}

const SEAM = ["", "#349aa0", "#99907f", "#b0a469", "#86a45a", "#e2ac57", "#c5aa74"];
/** 地面小景：画在木片露出来的左右两角，水有波纹、草地有草叶、田野有麦粒、山脚有碎石。 */
const GROUND_DETAIL: Record<number, React.ReactNode> = {
  1: <path d="M-25-2Q-23-4-21-2T-17-2 M17 3Q19 1 21 3T25 3 M-9 18Q-6 16-3 18T3 18" fill="none" stroke="#d9fbf0" strokeOpacity=".75" strokeWidth="1.1" strokeLinecap="round"/>,
  2: <path d="M-25 1l3-3 3 3-2 2h-3Z M19-3l2-2 3 2-1 2h-3Z M10 16l2-2 3 1-1 2Z" fill="#eee6d8" fillOpacity=".7"/>,
  3: <path d="M-25 0q3-2 6 0 M19 2q3-2 6 0 M-10 17q4-2 8 0" fill="none" stroke="#6b4a26" strokeOpacity=".5" strokeWidth="1.1" strokeLinecap="round"/>,
  4: <path d="M-23 3q0-4-2-6 M-23 3q0-4 2-5 M22 4q0-4-2-6 M22 4q0-4 2-5 M-11 18q0-3-2-4 M-11 18q0-3 2-4" fill="none" stroke="#e8f3b4" strokeOpacity=".8" strokeWidth="1.1" strokeLinecap="round"/>,
  5: <path d="M-25 0h.1 M-22-4h.1 M-22 3h.1 M22-3h.1 M25 1h.1 M21 3h.1 M-9 17h.1 M9 17h.1" stroke="#fff6cf" strokeOpacity=".9" strokeWidth="2.2" strokeLinecap="round"/>,
  6: <path d="M-26 1h6 M-24-3h5 M20 2h6 M19-3h5 M-9 17h7" stroke="#a5633f" strokeOpacity=".5" strokeWidth="1.3" strokeLinecap="round"/>,
};
/** 两个相邻同类格之间的缝：补上一块同色地面，让水连成河、草地连成片。 */
function seam(a: { x: number; y: number }, b: { x: number; y: number }, pitch: number) {
  const near = (from: typeof a, to: typeof a) => Array.from({ length: 6 }, (_, i) => {
    const t = Math.PI / 3 * i; return { x: from.x + (R - 2.4) * Math.cos(t), y: from.y + (R - 2.4) * pitch * Math.sin(t) };
  }).sort((m, n) => Math.hypot(m.x - to.x, (m.y - to.y) / pitch) - Math.hypot(n.x - to.x, (n.y - to.y) / pitch)).slice(0, 2);
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  return [...near(a, b), ...near(b, a)].sort((m, n) => Math.atan2(m.y - my, m.x - mx) - Math.atan2(n.y - my, n.x - mx))
    .map(q => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(" ");
}

/** 木片落下的反馈，各不相同：水荡开涟漪，树抖落叶子，田野扬起花瓣，山和树干溅起碎屑，屋顶亮起灯火。 */
const FX: Record<number, { fill: string[]; d: string; up: number }> = {
  2: { fill: ["#d9d2c8", "#a9a1ad"], d: "M-2.4 1L-1-2 2-1.4 2.4 1.2Z", up: 9 },
  3: { fill: ["#c08a5c", "#8a5533"], d: "M-2.6-.8L2.4-1.4 2.7.7-2.3 1.3Z", up: 9 },
  4: { fill: ["#c7dd75", "#8fb347"], d: "M0 4Q-3.6 0 0-4 3.6 0 0 4Z", up: 17 },
  5: { fill: ["#ffe08a", "#fff3cd"], d: "M0 3Q-3-1-1.4-2.8 0-3.4 0-2 0-3.4 1.4-2.8 3-1 0 3Z", up: 18 },
  6: { fill: ["#ffdf8e", "#fff6d0"], d: "M0-3.4L.8-.8 3.4 0 .8.8 0 3.4-.8.8-3.4 0-.8-.8Z", up: 21 },
};
function DropFx({ color }: { color: number }) {
  if (color === 1) return <>{[0, 1, 2].map(k => <ellipse key={k} className="hm-splash" style={{ animationDelay: k * 130 + "ms" }} rx="24" ry={24 * V} fill="none" stroke="#dffcf4" strokeWidth={2 - k * .4} />)}</>;
  const fx = FX[color]; if (!fx) return null;
  return <>{[-158, -122, -92, -60, -24, 12, 168].map((angle, k) => {
    const a = angle * Math.PI / 180, far = 25 + (k % 3) * 4;
    return <path key={k} className="hm-bit" d={fx.d} fill={fx.fill[k % 2]} style={{ ["--dx" as string]: (Math.cos(a) * far).toFixed(1) + "px", ["--dy" as string]: (Math.sin(a) * far * V).toFixed(1) + "px",
      ["--up" as string]: -fx.up + "px", ["--spin" as string]: (k % 2 ? 150 : -130) + "deg", animationDelay: k * 18 + "ms" }} />;
  })}</>;
}

export function Board({ onInspect, focus, geometry, p, side, hot, onCell, drops, glow, compact, dragOver, label }: {
  /** 点有动物的格子时查看那张动物卡 */ onInspect?: (card: number) => void; /** 计分时只突出亮起的格子，其余变淡 */ focus?: boolean;
  geometry?:ReturnType<typeof boardGeometry>; p: HmPlayer; side: HmSide; hot?: Set<number>; onCell?: (i: number) => void; drops?: Set<number>; glow?: Set<number>;
  compact?: boolean; dragOver?: number | null; label?: string;
}) {
  const landscape = React.useContext(Landscape);
  const top = p.board.map(stack => stack.at(-1));
  const { order: ORDER, width, height, outline, pitch=V, fitted, lakeY } = useMemo(() => geometry ?? boardGeometry(side), [geometry,side]);
  const cellPath=(x:number,y:number,r:number)=>hexPath(x,y,r,pitch);
  const seams = useMemo(() => {
    const at = new Map(ORDER.map(c => [c.i, c]));
    return adjacentCells(side).flatMap((list, a) => list.filter(b => b > a).map(b => ({ a, b, d: seam(at.get(a)!, at.get(b)!, pitch) })));
  }, [ORDER, side, pitch]);
  const faded = (i: number) => focus && glow?.size && !glow.has(i) ? "hm-faded" : undefined;
  const clip = React.useId().replace(/:/g,"");
  const owned = new Map((p.sanctuaries ?? []).filter(t => t.cell !== null).map(t => [t.cell,t]));
  return (
    <svg viewBox={`0 0 ${width} ${height + THICK + (fitted ? 4 : 16)}`} className={`hm-board side-${side}${compact ? " compact" : ""}`} role={onCell ? "group" : "img"} aria-label={label ?? "版图"}>
      <Defs />
      <defs>
        <linearGradient id="hm-stream" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="110" y2="200">
          <stop stopColor="#76cfb3"/><stop offset=".54" stopColor="#319d96"/><stop offset="1" stopColor="#165f69"/>
        </linearGradient>
        {ground.map(([light,dark],index) => <linearGradient key={index} id={`hm-soil-${index}`} x2=".4" y2="1">
          <stop stopColor={light}/><stop offset="1" stopColor={dark}/>
        </linearGradient>)}
        <radialGradient id="hm-contact"><stop stopColor="#30230f" stopOpacity=".55"/><stop offset="1" stopColor="#30230f" stopOpacity="0"/></radialGradient>
        <linearGradient id="hm-boardA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ddd2b6" /><stop offset="1" stopColor="#cbbd9b" /></linearGradient>
        <linearGradient id="hm-boardB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6fb0c0" /><stop offset="1" stopColor="#4d93a7" /></linearGradient>
        <clipPath id={clip}><path d={outline} /></clipPath>
        <radialGradient id="hm-board-light" cx="30%" cy="15%" r="90%"><stop offset="0" stopColor="#fff" stopOpacity=".22" /><stop offset=".6" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".12" /></radialGradient>
        <filter id="hm-soft" x="-10%" y="-10%" width="120%" height="130%"><feGaussianBlur stdDeviation="5" /></filter>
        <filter id="hm-paint" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="14" /></filter>
        <linearGradient id="hm-cell-inset" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#693e20" stopOpacity=".32" /><stop offset=".34" stopColor="#5c4a1f" stopOpacity="0" /><stop offset="1" stopColor="#fff" stopOpacity=".18" /></linearGradient>
        <linearGradient id="hm-cell-rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#000" stopOpacity=".22" /><stop offset="1" stopColor="#fff" stopOpacity=".5" /></linearGradient>
      </defs>
      <path d={outline} transform={`translate(5,${THICK + 8})`} fill="#000" opacity=".38" filter="url(#hm-soft)" />
      <path d={outline} transform={`translate(0,${THICK})`} fill={side === "B" ? "#2c6474" : "#8d7c5c"} />
      <path d={outline} transform={`translate(0,${THICK * 0.5})`} fill={side === "B" ? "#3a7a8c" : "#a8977a"} />
      <path d={outline} fill={side === "B" ? "url(#hm-boardB)" : "url(#hm-boardA)"} />
      <image href={`/assets/hm/board-${side === "B" ? "b" : "a"}.webp`} width={width} height={height} preserveAspectRatio={fitted || side === "A" || side === "B" ? "none" : "xMidYMid slice"} clipPath={`url(#${clip})`} />
      {side==="C" && lakeY && <g transform={`translate(${width/2} ${lakeY})`} pointerEvents="none" aria-hidden="true">
        <path fill="#94743e" opacity=".4" d="M-24 2Q-20-14-5-12Q8-18 22-5Q29 8 9 14Q-18 18-24 2"/>
        <path fill="#528e80" d="M-23 1Q-18-13-5-11Q10-17 22-4Q25 9 7 12Q-14 15-23 1"/>
        <path fill="#7bb5a1" d="M-19 4Q-12-4 0-2T20 0Q15 12-2 10T-19 4"/>
        <path fill="#afc872" d="M-17 1Q-13-6-5-2L-9 1H-3Q-9 9-17 1 M5 6Q11 0 17 5Q13 10 5 6"/>
        <path fill="#fff1c0" d="M1 2Q-5 1-6-6L-1-4 2-10 5-4 11-6Q10 1 1 2"/>
        <path fill="#ffe09a" d="M-3 0L2-4 6 0 1 2Z"/>
      </g>}
      <path d={outline} fill="url(#hm-board-light)" stroke="#714629" strokeOpacity=".35" strokeWidth="1.3" pointerEvents="none"/>
      {ORDER.map(({ x, y, i }) => {
        const on = hot?.has(i);
        return (
          <g key={i} role={on && onCell ? "button" : undefined} tabIndex={on && onCell ? 0 : undefined}
            aria-label={on && onCell ? `放在第 ${i+1} 格` : undefined}
            onKeyDown={on && onCell ? e=>{if(e.key==="Enter" || e.key===" "){e.preventDefault();onCell(i);}} : undefined}
            onClick={on && onCell ? () => onCell(i) : onInspect && p.cube[i] !== null ? () => onInspect(p.cube[i]!) : undefined} className={`hm-cell${on ? " hot" : ""}${!on && onInspect && p.cube[i] !== null ? " peekable" : ""}${dragOver === i ? " over" : ""}${glow?.has(i) ? " glow" : ""}`} data-cell={i} data-dry={side === "D" ? isDry(p,i) : undefined}>
            <polygon points={cellPath(x, y + 1.2, R - 0.6)} fill="#ffe6aa" opacity=".7" />
            <polygon points={cellPath(x, y - 1, R - 1)} fill="#6e4727" opacity=".64" />
            <polygon points={cellPath(x, y, R - 1.8)} fill="url(#hm-cell)" className="hm-cell-face" />
            <polygon points={cellPath(x, y, R - 1.9)} fill="url(#hm-cell-inset)" pointerEvents="none" />
            {side === "D" && <g className="hm-x-dry" transform={`translate(${x},${y})`} pointerEvents="none" aria-hidden="true">
              <polygon points={cellPath(0,0,R-2)} fill="#d8b47e" fillOpacity=".55" />
              <path d="M-19 -5 -12 -3 -8 4 -3 6 2 12m-10-8 7-3 2-4m10-8 1 5 7 4 4-1m-11-3-3 4"
                fill="none" stroke="#8d5f3c" strokeOpacity=".55" strokeWidth="1" strokeLinejoin="round" strokeLinecap="round" />
            </g>}
          </g>
        );
      })}
      <g className="hm-ground" pointerEvents="none" aria-hidden="true">
        {ORDER.map(({ x, y, i }) => top[i] ? <polygon key={i} points={cellPath(x, y, R - 1.8)} fill={`url(#hm-soil-${top[i]})`} className={faded(i)} /> : null)}
        {seams.map(({ a, b, d }) => top[a] && top[a] === top[b] ? <polygon key={a + "-" + b} points={d} fill={SEAM[top[a]!]} className={`hm-seam ${faded(a) ?? faded(b) ?? ""}`} /> : null)}
        {ORDER.map(({ x, y, i }) => top[i] ? <g key={i} transform={`translate(${x} ${y}) scale(1 ${pitch / V})`} className={faded(i)}>{GROUND_DETAIL[top[i]!]}
          {top[i] === 1 && <ellipse data-flow={i} className="hm-flow" rx="25" ry="18.5" fill="none" stroke="#e4fff6" strokeWidth="1.8" />}</g> : null)}
      </g>
      {ORDER.filter(({i}) => hot?.has(i) || glow?.has(i)).map(({x,y,i}) =>
        <path key={i} transform={`translate(${x} ${y}) scale(1 ${pitch/V})`} d="M-26 0 Q-20-9-13-16.5 Q0-17 13-16.3 Q21-8 26 0 L13 16.6 Q1 17-13 16.4Z" pointerEvents="none" className={glow?.has(i) ? "hm-ready-cell" : "hm-hot-ring"} style={{fill:"none"}} />)}
      {/* 从后往前逐格画：木片和站在上面的动物一起，前排自然挡住后排 */}
      {ORDER.map(({ x, y, i }) => {
        const animal = p.cube[i], stack = p.board[i], sprite = p.sprites?.[i] ?? null;
        // 保护区里可以住很多只：站出最后来的两只，总数写在牌子上
        const guests = owned.get(i)?.cubes.slice(-2) ?? [];
        if (!stack.length && animal === null) return null;
        const ty = y - (landscape ? Math.max(0, terrainHeight(stack) - 10) : stack.length * TOKEN_HEIGHT), fresh = drops?.has(i), cheer = focus && glow?.has(i);
        return <g key={"s" + i} className={faded(i)} pointerEvents="none">
          {!landscape && stack.length > 0 && <Stack stack={stack} x={x} size={TOKEN_RADIUS} y={y - TOKEN_HEIGHT} drop={fresh && animal === null && sprite === null && !guests.length} />}
          {animal !== null && <AnimalPiece key={"a" + animal} id={animal} x={x - (sprite !== null ? 6 : 0)} y={ty - (sprite !== null ? 2 : 0)} unit={sprite !== null ? 39 : 44} drop={fresh && sprite === null} cheer={cheer} />}
          {sprite !== null && <AnimalPiece key={"p" + sprite} id={sprite} x={x + (animal !== null ? 12 : 0)} y={ty + (animal !== null ? 4 : 0)} unit={animal !== null ? 25 : 40} drop={fresh} cheer={cheer} />}
          {guests.map((id, k) => <AnimalPiece key={"g" + owned.get(i)!.cubes.length + k} id={id} x={x + (guests.length > 1 ? (k ? 7 : -8) : -3)} y={ty + (guests.length > 1 && !k ? -4 : 1)} unit={guests.length > 1 ? 31 : 40} drop={fresh && k === guests.length - 1} cheer={cheer} />)}
        </g>;
      })}
      {ORDER.filter(({i}) => drops?.has(i)).map(({x,y,i}) =>
        <g key={i} pointerEvents="none" transform={`translate(${x} ${y - (landscape ? Math.max(0, terrainHeight(p.board[i]) - 10) : p.board[i].length * TOKEN_HEIGHT)})`}>
          <ellipse className="hm-landing" rx={22} ry={22*V} stroke="#fff5ab" strokeWidth="2" fill="none"/>
          {(p.cube[i] !== null || p.sprites?.[i] != null || owned.get(i)?.cubes.length)
            ? [0,65,135,215,300].map(angle => <g key={angle} transform={`rotate(${angle})`}><path className="hm-leaf-burst" fill="#c7dd75" d="M0 0 Q-5 -4 0 -9 Q5 -5 0 0"/></g>)
            : top[i] ? <DropFx color={top[i]!}/> : null}
        </g>)}
      {p.sanctuaries && ORDER.map(({ x, y, i }) => {
        const t = owned.get(i); if (!t) return null;
        const n = t.cubes.length, wide = !t.complete || n === 0;
        // 建成的保护区挂一块木牌：住了几只就写几；还没有住客时写「待住」
        return <g key={"ex" + i} transform={`translate(${x} ${y + 4})`} pointerEvents="none" className="hm-x-sanctuary-pin">
          <title>{sanctuaryInfo(t.id).zh}：{t.complete ? `已完成，接纳 ${n} 只动物` : "建设中"}</title>
          <rect x={wide ? -14 : -11} y="-6.5" width={wide ? 28 : 22} height="13" rx="4" fill={t.complete ? "#45694b" : "#866d3b"} stroke="#f5e6c7" strokeWidth="1.1" />
          {wide ? <text y="3.4" textAnchor="middle" fill="#fff8e8" fontSize="9.5" fontWeight="bold">{t.complete ? "待住" : "在建"}</text>
            : <><PawMark x={-4.6} y={0} r={3.9} /><text x="4.4" y="3.6" textAnchor="middle" fill="#fff8e8" fontSize="10.5" fontWeight="bold">{n}</text></>}
        </g>;
      })}
    </svg>
  );
}

/* ---------- 中央木盘 ---------- */
function Central({ v, can, onTake, fromRef }: { v: HmView; can: boolean; onTake: (i: number) => void; fromRef: React.MutableRefObject<DOMRect[] | null> }) {
  return (
    <section className="hm-plate" aria-label="中央板">
      <span className="hm-bag" aria-label="标记袋"><svg viewBox="0 0 32 36" aria-hidden="true"><path fill="#c19b61" d="M9 2L16 5L24 2L21 10Q39 34 16 34Q-7 34 11 10Z"/><path stroke="#684322" strokeWidth="3" d="M10 10H23"/><path fill="#f7dfac" d="M16 27Q5 17 22 15Q23 25 16 27"/></svg>{v.bagCount}</span>
      {v.central.map((g, i) => (
        <button key={i} className={`hm-slot${v.turn.group === i ? " taken" : ""}${g.length === 3 && can ? " live" : ""}`} disabled={!can || g.length !== 3}
          data-group={i} aria-label={g.length === 3 ? `拿走这组：${g.map(c => COLOR_NAME[c]).join("、")}` : "空"}
          onClick={e => { fromRef.current = [...e.currentTarget.querySelectorAll("svg")].map(n => n.getBoundingClientRect()); onTake(i); }}>
          {g.map((c, k) => (
            <svg key={k} viewBox="-14 -10 28 24" className={`hm-slot-tok t${k}`}><Defs /><Stack stack={[c]} x={0} y={0} size={12} /></svg>
          ))}
        </button>
      ))}
    </section>
  );
}

/* ---------- 计分辅助：每类计分的格子（用于高亮） ---------- */
/** 自然之灵亮哪些格：照 scorePlayer 里每张灵的算分对象。 */
function spiritCells(p: HmPlayer, side: HmSide, _adjacent: readonly (readonly number[])[], is: (i:number,c:number)=>boolean, groups: (cells:number[])=>number[][]): Set<number> {
  const sp = p.spiritId; if (sp === null || !p.cube.includes(sp)) return new Set();
  const all = p.board.map((_, i) => i), h = (i:number) => p.board[i].length;
  const trees = all.filter(i => is(i,4)), mountains = all.filter(i => is(i,2)), water = all.filter(i => is(i,1));
  const fields = groups(all.filter(i => is(i,5))), bld = groups(all.filter(i => is(i,6) && h(i) === 2));
  const cells: Record<string, number[]> = {
    "Lion Spirit": fields.flat(), "Butterfly Spirit": fields.flat(),
    "Deer Spirit": trees.filter(i => h(i) >= 2), "Owl Spirit": trees,
    "Raven Spirit": bld.flat(), "Stork Spirit": bld.filter(g => g.length >= 2).flat(),
    "Ram Spirit": mountains.filter(i => h(i) >= 2), "Marmot Spirit": mountains,
    "Dragonfly Spirit": groups(water).filter(g => g.length >= 2).flat(), "Turtle Spirit": water,
  };
  return new Set([...(cells[card(sp).en] ?? []), p.cube.indexOf(sp)]);
}
function scoringCells(p: HmPlayer, side: HmSide): Record<string, Set<number>> {
  const adjacent=adjacentCells(side), top=p.board.map(st=>st.at(-1)??0), all=p.board.map((_,i)=>i);
  const sanct=new Set((p.sanctuaries??[]).flatMap(t=>t.cell==null?[]:[t.cell]));
  const is=(i:number,c:number)=>!sanct.has(i)&&top[i]===c;
  const groups=(cells:number[])=>{
    const set=new Set(cells),seen=new Set<number>(),out:number[][]=[];
    for (const c of cells){if(seen.has(c))continue;const group=[c];seen.add(c);
      for(let j=0;j<group.length;j++)for(const n of adjacent[group[j]])if(set.has(n)&&!seen.has(n)){group.push(n);seen.add(n);}
      out.push(group);
    }return out;
  };
  const water=all.filter(i=>is(i,1));
  // A 面只算最长那条河：高亮这条河经过的格子
  const river=(()=>{const set=new Set(water);let best:number[]=[];
    for(const s0 of water){const prev=new Map<number,number>([[s0,-1]]),q=[s0];
      for(let j=0;j<q.length;j++)for(const nb of adjacent[q[j]])if(set.has(nb)&&!prev.has(nb)){prev.set(nb,q[j]);q.push(nb);}
      const path:number[]=[];for(let c=q.at(-1)!;c!==-1;c=prev.get(c)!)path.push(c);
      if(path.length>best.length)best=path;}
    return best.length>=2?best:[];})();
  return {
    trees:new Set(all.filter(i=>is(i,4)&&(side!=="D"||!isDry(p,i)))),
    mountains:new Set(all.filter(i=>is(i,2)&&adjacent[i].some(n=>is(n,2)))),
    fields:new Set(groups(all.filter(i=>is(i,5))).filter(g=>g.length>=2&&(side!=="D"||g.some(i=>!isDry(p,i)))).flat()),
    buildings:new Set(all.filter(i=>is(i,6)&&p.board[i].length===2&&new Set(adjacent[i].map(n=>top[n]).filter(Boolean)).size>=(side==="C"?4:3))),
    // B 面算岛；A、C、D 面都只算最长那条河（与 scorePlayer 一致）
    water:new Set(side==="B"?all.filter(i=>!is(i,1)):river),
    animals:new Set(all.filter(i=>p.cube[i]!=null && !card(p.cube[i]!).spirit)),
    spirit:spiritCells(p,side,adjacent,is,groups),
    sanctuaries:new Set((p.sanctuaries??[]).flatMap(t=>t.complete&&t.cell!=null?[t.cell]:[])),
    sprites:new Set(all.filter(i=>p.sprites?.[i]!=null)),
    // 霸王龙：从霸王龙所在格出发，连着有动物的格子都亮（与 scorePlayer 同一走法）
    trex:(()=>{const start=p.cube.indexOf(42);if(start<0)return new Set<number>();
      const has=(i:number)=>(p.cube[i]!=null&&p.cube[i]!==42&&!card(p.cube[i]!).spirit&&!isSprite(p.cube[i]!))||(p.sanctuaries??[]).some(t=>t.cell===i&&t.cubes.length>0);
      const seen=new Set([start]),q=[start];
      for(let k=0;k<q.length;k++)for(const n of adjacent[q[k]])if(!seen.has(n)&&has(n)){seen.add(n);q.push(n);}
      return seen;})(),
  };
}
type ScoreKey="trees"|"mountains"|"fields"|"buildings"|"water"|"animals"|"spirit"|"sanctuaries"|"sprites"|"trex";
const BASE_CATS: [ScoreKey,string][]=[["trees","树"],["mountains","山"],["fields","田野"],["buildings","建筑"],["water","水"],["animals","动物"]];
function scoreRows(c: HmConfig): [ScoreKey,string][]{
  const rows=[...BASE_CATS];
  if(c.spirits || c.trex) rows.push(["spirit","灵"]);
  if(c.sanctuaries) rows.push(["sanctuaries","保护区"]);
  if(c.sprites) rows.push(["sprites","精灵"]);
  if(c.trex) rows.push(["trex","霸王龙"]);
  return rows;
}
function ScoreIcon({ kind }: { kind: string }) {
  const marks: Record<string, number> = {trees:4, mountains:2, fields:5, buildings:6, water:1};
  const mark = marks[kind];
  return <svg className={`hm-score-icon k-${kind}`} aria-hidden="true" viewBox="-16 -16 32 32" fill="currentColor">
    {mark ? <Motif c={mark}/> : kind === "animals"
      ? <path d="M-10 9 Q-11 5-4 0 Q0-4 4 0 Q16 11 6 12 Q0 10-6 12 Q-9 13-10 9 M-14-4a3 4 0 1 0 6 0a3 4 0 1 0-6 0 M-7-9a3 4 0 1 0 6 0a3 4 0 1 0-6 0 M1-9a3 4 0 1 0 6 0a3 4 0 1 0-6 0 M8-4a3 4 0 1 0 6 0a3 4 0 1 0-6 0"/>
      : <path d="M0-15Q2-2 13 0Q2 2 0 15Q-2 2-13 0Q-2-2 0-15 M10-15L14-10 10-6 7-10Z"/>}
  </svg>;
}


/* ---------- 牌桌 ---------- */
type Sel = { kind: "token"; hand: number } | { kind: "card"; id: number } | null;
type Float = { id: number; x: number; y: number; text: string; tone: string };
/** 桌面上缓缓飘过的花粉光点和几片落叶，只做氛围，不挡操作。 */
const AMBIENT = Array.from({ length: 14 }, (_, k) => ({ x: (k * 37) % 100, d: -((k * 5.3) % 22), t: 18 + (k * 7) % 14, sx: ((k * 29) % 60) - 30, z: 0.6 + ((k * 13) % 8) / 10, leaf: k % 5 === 2 }));

const safeSet = (k: string, val: string) => { try { localStorage.setItem(k, val); } catch { /* 隐私模式 */ } };
const safeGet = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
/** 版图四周从木桌里长出来的枝叶，垫在版图底下，只从圆角和两侧露出来。坐标与版图共用，任何屏幕都贴着边。 */
function Flora({ geo }: { geo: ReturnType<typeof boardGeometry> }) {
  const w = geo.width, h = geo.height, box = `0 0 ${w} ${h + THICK + (geo.fitted ? 4 : 16)}`;
  const art = [
    { k: "fern", x: w * .19 - 100, y: h * .82 - 20, size: [130, 120], from: [w * .19, h * .82] },
    { k: "bloom", x: w * .81 - 30, y: h * .82 - 20, size: [130, 120], from: [w * .81, h * .82] },
    { k: "twig", x: -50, y: h * .3 - 40, size: [70, 90], from: [12, h * .3 + 38] },
    { k: "twig", x: -50, y: h * .52 - 40, size: [70, 90], from: [12, h * .52 + 38], flip: true },
  ];
  return <>{art.map(({ k, x, y, size, from, flip }, n) => <svg key={n} viewBox={box} className={"hm-flora f" + n} aria-hidden="true"
    style={{ transformOrigin: `${(flip ? w - from[0] : from[0]) / w * 100}% ${from[1] / (h + THICK + (geo.fitted ? 4 : 16)) * 100}%` }}>
    <image href={`/assets/hm/table/${k}.svg`} width={size[0]} height={size[1]} transform={flip ? `translate(${w - x} ${y}) scale(-1 1)` : `translate(${x} ${y})`} /></svg>)}</>;
}
/** 大卡说明：立体木片拼出需要的图案，动物站在它要入住的那格，分数梯标出已拿、下一只、之后。 */
function DetailInfo({ id, placed }: { id: number; placed: number | null }) {
  const c = card(id);
  const pts = c.pattern.map(([dq, dr]) => ({ x: dq * 27, y: (dr + dq / 2) * 31 * 0.74 }));
  const minX = Math.min(...pts.map(p => p.x)) - 26, maxX = Math.max(...pts.map(p => p.x)) + 26;
  const minY = Math.min(...pts.map(p => p.y)) - 34, maxY = Math.max(...pts.map(p => p.y)) + 22;
  const order = c.pattern.map((pt, k) => ({ pt, ...pts[k] })).sort((a, b) => a.y - b.y);
  const n = placed ?? 0;
  return (
    <div className="hm-detail-info">
      <div className="hm-detail-pat">
        <b>需要的图案</b><small>可以旋转；树和山的高度要一样；{isSprite(id) ? "精灵" : "动物"}住在标出的那格</small>
        <svg viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`}><Defs />
          {order.map(({ x, y }, k) => <polygon key={"h" + k} points={hexPath(x, y, 17, 0.74)} fill="#e9dfc6" stroke="#b9a77c" strokeWidth="1" />)}
          {order.map(({ pt: [dq, dr, stack], x, y }) => (
            <g key={dq + "," + dr}>
              {stack.length ? <Stack stack={stack.map(col => col || 2)} x={x} y={y - 4} size={12} /> : null}
              {dq === 0 && dr === 0 && (hasAnimal(id) ? <AnimalPiece id={id} x={x} y={y - 4 - (stack.length - 1) * 3.6} unit={27} />
                : <PawMark x={x} y={y - 10 - stack.length * 3.6} />)}
            </g>
          ))}
        </svg>
        <span className="hm-detail-text">{c.pattern.map(([, , stack]) => stack.map(col => COLOR_NAME[col] || "任意地基").join("＋")).join(" · ")}</span>
      </div>
      {!c.spirit && !isSprite(id) && <div className="hm-detail-ladder">
        <b>每放一只得分</b>
        <ol>{c.points.map((v, k) => <li key={k} className={k < n ? "past" : k === n ? "next" : ""}><span>第 {k + 1} 只</span><em>{v} 分</em>{k < n ? <small>已放</small> : k === n ? <small>下一只</small> : null}</li>)}</ol>
        <p>现在得分 <strong>{n ? c.points[n - 1] : 0}</strong> 分{n < c.points.length ? `，再放一只变成 ${c.points[n]} 分` : "，这张已经完成"}</p>
      </div>}
    </div>
  );
}

export function Table({ room, v, party, onRules, onResults }: { room: Room; v: HmView; party: boolean; onRules: () => void; onResults: () => void }) {
  const s = room.snapshot!, meId = s.mySeat;
  const names = useMemo(() => Object.fromEntries(s.players.map(p => [p.id, p.name])), [s.players]);
  const meIdx = v.players.findIndex(p => p.seatId === meId), me = v.players[meIdx];
  const active = v.players[v.active];
  const myTurn = !!me && active?.seatId === meId && v.phase === "playing";
  const needSpirit = myTurn && (v.config.spirits || !!v.config.trex) && me.spiritId === null && me.spiritOffer.length === 2;
  const [lite, setLite] = useState(() => navigator.hardwareConcurrency <= 2);
  useEffect(() => {
    if (lite) return;
    // 每隔 12 秒抽查 2 秒帧率：一直抽查会让手机每帧都忙，白白耗电
    let frame = 0, timer = 0, previous = 0, slow = 0, until = 0;
    function sample(now: number) {
      if (!until) until = now + 2000;
      if (previous && now - previous > 40 && !document.hidden) slow++;
      else slow = Math.max(0, slow - 1);
      previous = now;
      if (slow >= 12) setLite(true);
      else if (now < until) frame = requestAnimationFrame(sample);
      else { previous = slow = until = 0; timer = window.setTimeout(() => { frame = requestAnimationFrame(sample); }, 12000); }
    }
    frame = requestAnimationFrame(sample);
    return () => { cancelAnimationFrame(frame); clearTimeout(timer); };
  }, [lite]);
  const terrain = false;
  const [audio, setAudio] = useState(soundOn);
  const [song, setSong] = useState(() => safeGet("hm-music") !== "off");
  const [guide, setGuide] = useState(() => { try { return localStorage.getItem("hm-intro") ? -1 : 0; } catch { return -1; } });
  // 新手引导跟着实际操作自动往下走：拿了标记→第 2 步，三枚放完→第 3 步
  useEffect(() => {
    if (guide === 0 && myTurn && v.turn.group !== null) setGuide(1);
    else if (guide === 1 && myTurn && v.turn.group !== null && v.turn.hand.length === 0) setGuide(2);
  }, [guide, myTurn, v.turn.group, v.turn.hand.length]);
  useEffect(() => {
    if (guide >= 0 && !needSpirit && myTurn) safeSet("hm-intro","1");
  }, [guide, needSpirit, myTurn]);
  useEffect(() => {
    const start = () => music(song);
    start();
    window.addEventListener("pointerdown", start, {once:true});
    return () => { window.removeEventListener("pointerdown", start); music(false); };
  }, [song]);
  const [sel, setSel] = useState<Sel>(null);
  const [look, setLook] = useState<string | null>(null);
  const [zoom, setZoom] = useState(false);
  const [finishedTile,setFinishedTile] = useState<number|null>(null);
  const [market, setMarket] = useState<"cards"|"sanctuaries">("cards");
  const [peek, setPeek] = useState<{id:number;slot?:number;player?:HmPlayer}|null>(null);
  const [menu, setMenu] = useState(false);
  const [detail, setDetail] = useState<number | null>(null);
  const [floats, setFloats] = useState<Float[]>([]);
  const [banner, setBanner] = useState<{ text: string; sub?: string; card?: number } | null>(null);
  const [toast, setToast] = useState<{ text: string; card?: number } | null>(null);
  const [drag, setDrag] = useState<{ hand: number; x: number; y: number; over: number | null } | null>(null);
  const finishedKey=(me?.sanctuaries??[]).filter(t=>t.complete).map(t=>t.id).join(",");
  const seenFinished=useRef(finishedKey);
  useEffect(()=>{
    const old=new Set(seenFinished.current.split(",").filter(Boolean).map(Number));
    seenFinished.current=finishedKey;
    const added=finishedKey.split(",").filter(Boolean).map(Number).find(id=>!old.has(id));
    if(added===undefined){setFinishedTile(null);return;}
    setFinishedTile(added);
    const timer=setTimeout(()=>setFinishedTile(null),1900);
    return ()=>clearTimeout(timer);
  },[finishedKey]);
  const boardWrap = useRef<HTMLDivElement>(null), trayRef = useRef<HTMLDivElement>(null);
  const flyFrom = useRef<DOMRect[] | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const logRev = useRef({ log: v.log, rev: 0 });
  if (logRev.current.log !== v.log) logRev.current = { log: v.log, rev: logRev.current.rev + (newEntries(logRev.current.log, v.log)?.length === 0 ? 0 : 1) };
  const rev = logRev.current.rev;
  useEffect(() => setTarget(null), [sel, rev]);
  const now = useNow(1000);
  const solo = v.players.length === 1;

  // 选中状态维护
  useEffect(() => { if (!myTurn) setSel(null); }, [myTurn]);
  useEffect(() => {
    if (!myTurn) return;
    if (v.turn.hand.length && (sel?.kind !== "token" || sel.hand >= v.turn.hand.length)) setSel({ kind: "token", hand: 0 });
    if (!v.turn.hand.length && sel?.kind === "token") setSel(null);
  }, [v.turn.hand.length, myTurn]);

  // 标记从中央飞到手上（WAAPI，FLIP）
  const handKey = v.turn.group + ":" + v.turn.hand.length;
  useLayoutEffect(() => {
    const from = flyFrom.current; flyFrom.current = null;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !from || !trayRef.current) return;
    [...trayRef.current.querySelectorAll<HTMLElement>(".hm-tray-tok")].forEach((el, k) => {
      const f = from[k]; if (!f) return; const t = el.getBoundingClientRect();
      el.animate([{ transform: `translate(${f.left - t.left}px,${f.top - t.top}px) scale(${f.width / t.width})`, opacity: .9 }, {transform: `translate(${(f.left-t.left)/2}px,${(f.top-t.top)/2-45}px) rotate(12deg)`,offset:.42}, {transform:"translateY(3px)",offset:.88}, { transform: "none", opacity: 1 }],
        { duration: 520, delay: k * 70, easing: "cubic-bezier(.2,.8,.25,1.1)", fill: "backwards" });
    });
  }, [handKey]);

  // 新事件：落子动画格、得分飘字、他人动作提示、完成卡、轮到你
  const resuming = useRef(false);
  useEffect(() => {
    if (!room.online) {
      resuming.current = true;
      setDrag(null);
      setBanner(null);
      setFloats([]);
    }
  }, [room.online]);
  const seen = useRef(v.log), prevScore = useRef<HmScore | null>(me ? scorePlayer(me, v.config.side) : null);
  const [drops, setDrops] = useState<Set<number>>(new Set());
  const previousGroups = useRef(v.central);
  const previousDisplay = useRef(v.display);
  useLayoutEffect(() => {
    const groups = previousGroups.current, display = previousDisplay.current;
    previousGroups.current = v.central;
    previousDisplay.current = v.display;
    if (!room.online || resuming.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const bag = document.querySelector(".hm-bag")?.getBoundingClientRect();
    v.central.forEach((group,i) => {
      if (!bag || groups[i]?.length || !group.length) return;
      document.querySelectorAll(`.hm-slot[data-group="${i}"] svg`).forEach((tile,k) => {
        const dest = tile.getBoundingClientRect();
        tile.animate([{transform:`translate(${bag.left-dest.left}px,${bag.top-dest.top}px) scale(.45)`},
          {transform:"translateY(-18px)",offset:.7},{transform:"none"}],{duration:390,delay:k*60,fill:"backwards"});
      });
    });
    v.display.forEach((id,i) => {
      if (id == null || display[i] === id) return;
      document.querySelector(`.hm-display [data-card="${id}"]`)?.animate(
        [{transform:"translateX(90px) rotate(7deg)",opacity:0},{transform:"none",opacity:1}],{duration:420});
    });
  }, [v,room.online]);
  const [peerDrops, setPeerDrops] = useState<Set<number>>(new Set());
  useEffect(() => {
    const fresh = newEntries(seen.current, v.log);
    seen.current = v.log;
    if (resuming.current || !room.online || !fresh) { // 重连、撤回：只对齐，不播
      resuming.current = false;
      prevScore.current = me ? scorePlayer(me, v.config.side) : null;
      return;
    }
    if (!fresh.length) return;
    for (const item of fresh) {
      if (item.kind === "end") { cue("flip"); continue; }
      const owner = v.players.find(player => player.seatId === item.seatId);
      cue(item.kind === "place" && owner && owner.board[item.cell!].length > 1 ? "stack" : item.kind);
      if (item.kind === "settle" && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        document.querySelector(`.hm-held [data-card="${item.card}"] .hm-strip`)?.animate(
          [{transform:"rotateX(70deg)"},{transform:"rotateX(0deg)"}],{duration:400});
      }
      if (item.kind === "settle" && owner?.done.some(h => h.id === item.card)) cue("complete");
    }
    const mine = fresh.filter(e => e.seatId === meId), others = fresh.filter(e => e.seatId !== meId);
    const placed = new Set(mine.filter(e => e.kind === "place" || e.kind === "settle").map(e => e.cell!));
    if (placed.size) { setDrops(placed); setTimeout(() => setDrops(new Set()), 1100); }
    const op = new Set(others.filter(e => e.kind === "place" || e.kind === "settle").map(e => e.cell!));
    if (op.size) { setPeerDrops(op); setTimeout(() => setPeerDrops(new Set()), 1100); }
    if (me && placed.size) {
      const next = scorePlayer(me, v.config.side), before = prevScore.current;
      prevScore.current = next;
      if (before) {
        const cell = [...placed].at(-1)!, el = boardWrap.current?.querySelector(`[data-cell="${cell}"]`) as SVGGElement | null;
        const wrap = boardWrap.current?.getBoundingClientRect(), r = el?.getBoundingClientRect();
        if (wrap && r) {
          cue("score");
          const items = scoreRows(v.config).map(([k, label]) => ({ d: (next[k] as number) - (before[k] as number), label, k })).filter(x => x.d !== 0);
          const fl = items.map((x, n) => ({ id: Math.random(), x: r.left - wrap.left + r.width / 2, y: r.top - wrap.top - n * 22 - (mine.some(e => e.kind === "settle") ? r.height * .6 : 0), text: `${x.d > 0 ? "+" : ""}${x.d} ${x.label}`, tone: x.d > 0 ? x.k : "minus" }));
          if (fl.length) { setFloats(f => [...f, ...fl]); setTimeout(() => setFloats(f => f.filter(z => !fl.includes(z))), 1500); }
        }
      }
    }
    const done = mine.find(e => e.kind === "settle" && me && me.done.some(d => d.id === e.card) && !me.held.some(h => h.id === e.card));
    if (done && me) { const c = card(done.card!); setBanner({ text: `${c.zh} 完成！`, sub: isSprite(c.id) ? "两枚精灵都已入住" : c.spirit ? "自然之灵将在终局计分" : `这张卡 ${c.points.at(-1)} 分`, card: c.id }); setTimeout(() => setBanner(null), 1800); }
    const shown = others.find(e => e.kind === "settle") ?? others.find(e => e.kind === "draft") ?? others.find(e => e.kind === "end");
    if (shown) {
      const who = names[shown.seatId] ?? "";
      const auto = others.some(e => e.auto) ? "（超时，已由人机代走）" : "";
      setToast({ card: shown.kind === "settle" || shown.kind === "draft" ? shown.card : undefined, text: shown.kind === "settle" ? `${card(shown.card!).zh} 在 ${who} 那里安家了` : shown.kind === "draft" ? `${who} 拿了${isSprite(shown.card!) ? "精灵卡" : "动物卡"} ${card(shown.card!).zh}` : `${who} 结束了回合${auto}` });
      setTimeout(() => setToast(null), 2200);
    }
  }, [rev]);
  const wasMine = useRef(myTurn);
  useEffect(() => { if (myTurn && !wasMine.current && !solo) { cue("turn"); setBanner({ text: "轮到你了" }); setTimeout(() => setBanner(null), 1100); } wasMine.current = myTurn; }, [myTurn]);

  // 合法格
  const hot = useMemo(() => {
    if (!myTurn || !sel || needSpirit) return new Set<number>();
    if (sel.kind === "token") return new Set(boardCells(v.config.side).map((_, i) => i).filter(i => canPlaceToken(me, v.turn.hand[sel.hand], i)));
    return new Set(settleCells(me, sel.id));
  }, [myTurn, sel, v, me, needSpirit]);
  const settleable = useMemo(() => new Set(myTurn ? me.held.filter(h => settleCells(me, h.id).length).map(h => h.id) : []), [myTurn, v]);

  const highlight = useMemo(() => {
    const cells = new Set<number>();
    for (const id of settleable) {
      for (const index of settleCells(me,id)) cells.add(index);
    }
    return cells;
  }, [me, settleable]);
  const act = (a: Parameters<Room["act"]>[0]) => room.act(a);
  const flyPiece = (source: Element | null | undefined, cell: number, cube: number | null = null) => {
    const goal = boardWrap.current?.querySelector(`[data-cell="${cell}"]`);
    if (!source || !goal || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const a = source.getBoundingClientRect(), b = goal.getBoundingClientRect();
    const piece = cube !== null ? new Image() : source.cloneNode(true) as HTMLElement;
    const size = cube !== null ? 46 : a.width;
    Object.assign(piece.style, {position:"fixed", pointerEvents:"none", zIndex:90,
      left:a.left + (a.width-size)/2+"px", top:a.top+(a.height-size)/2+"px", width:size+"px",height:size+"px"});
    if (cube !== null) { (piece as HTMLImageElement).src = animalSrc(cube); piece.style.objectFit = "contain"; }
    document.body.append(piece);
    const dx = b.left+b.width/2-a.left-a.width/2, dy = b.top+b.height/2-a.top-a.height/2;
    const lift = (me.board[cell].length + (cube !== null ? 0 : 1)) * TOKEN_HEIGHT * b.width / (2 * R);
    const motion = piece.animate([{transform:"none"},{transform:`translate(${dx/2}px,${(dy-lift)/2-26}px) rotate(6deg)`},
      {transform:`translate(${dx}px,${dy-lift}px) scale(.95)`,opacity:0}],{duration:225,easing:"ease-out"});
    motion.finished.finally(() => piece.remove());
  };
  const place = (hand: number, cell: number, dragged = false) => {
    if (!dragged) flyPiece(trayRef.current?.querySelectorAll("svg")[hand],cell);
    return act({ type: "place", hand, cell });
  };
  const onCell = async (i: number) => {
    if (!sel) return false;
    if (sel.kind === "token") {
      if (target !== i) { setTarget(i); return false; }
      setTarget(null);
      return await place(sel.hand, i);
    }
    flyPiece(document.querySelector(`.hm-held [data-card="${sel.id}"] .hm-paw`),i,hasAnimal(sel.id) ? sel.id : null);
    const ok = await act({ type: "settle", card: sel.id, cell: i });
    // 手上还有标记就接着选中下一枚，不用再点一次
    if (ok) setSel(v.turn.hand.length ? { kind: "token", hand: 0 } : null);
    return ok;
  };

  // 拖放
  const cellAt = (x: number, y: number) => { const el = document.elementFromPoint(x, y)?.closest("[data-cell]"); return el && boardWrap.current?.contains(el) ? Number(el.getAttribute("data-cell")) : null; };
  const startDrag = (hand: number) => (e: React.PointerEvent) => {
    if (!myTurn) return;
    const x0 = e.clientX, y0 = e.clientY; let moved = false;
    setSel({ kind: "token", hand });
    const move = (m: PointerEvent) => {
      if (!moved && Math.hypot(m.clientX - x0, m.clientY - y0) < 8) return;
      moved = true; const c = cellAt(m.clientX, m.clientY);
      setDrag({ hand, x: m.clientX, y: m.clientY, over: c });
    };
    const up = (u: PointerEvent) => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      setDrag(null);
      if (!moved || u.type === "pointercancel") return;
      const c = cellAt(u.clientX, u.clientY);
      if (c !== null && canPlaceToken(me, v.turn.hand[hand], c)) void place(hand, c, true);
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  };

  const empties = me.board.filter((stack, i) => !stack.length && me.cube[i] === null).length;
  // 手上和展示区的动物标先取好，放下时不会闪一下空白
  const wanted = [...me.held.map(h => h.id), ...v.display].filter((id): id is number => id != null && hasAnimal(id)).join(",");
  useEffect(() => { for (const id of wanted.split(",").filter(Boolean)) new Image().src = animalSrc(Number(id)); }, [wanted]);
  const river = useMemo(() => v.config.side === "B" ? [] : [...scoringCells(me, v.config.side).water], [me, v.config.side]);
  useBoardLife(boardWrap, !lite && !drag, river);
  const flight = useRef<HTMLDivElement>(null);
  useButterfly(flight, boardWrap, !lite && v.phase === "playing");
  const hadTurn = useRef(myTurn);
  useEffect(() => { // 轮到你时吹过一阵风
    if (myTurn && !hadTurn.current && !lite) gust(flight.current, boardWrap.current);
    hadTurn.current = myTurn;
  }, [myTurn, lite]);
  const cats = scoreRows(v.config);
  const mineScore = me ? scorePlayer(me, v.config.side) : null;
  const stranded = hasExpansion(v.config) && myTurn && v.turn.hand.length > 0 && !v.turn.hand.some(color=>me.board.some((_,i)=>canPlaceToken(me,color,i)));
  const canEnd = myTurn && v.turn.group !== null && (!v.turn.hand.length || stranded);
  const left = s.turnEndsAt ? Math.max(0, Math.ceil((s.turnEndsAt - (now + room.offset.current)) / 1000)) : null;
  const shrine = peek?.player ? v.players.find(p=>p.seatId===peek.player!.seatId)?.sanctuaries?.find(t=>t.id===peek.id) : undefined;
  const draftReason = !myTurn ? "轮到你时才能拿卡" : needSpirit ? "先选自然之灵，再拿卡" : v.turn.drafted ? "本回合已经拿过一张卡" : openSlots(me) >= 4 ? "手上已有 4 张未完成，先完成一张" : "";
  const takeReason = !myTurn ? "等待你的回合" : needSpirit ? "先选自然之灵" : v.turn.sanctuaryDrafted ? "本回合已拿过保护区" : openSlots(me)>=4 ? "先完成一个项目，腾出名额" : "";
  useEffect(() => { if (left && left <= 10 && myTurn) cue("tick"); }, [left, myTurn]);
  const lastRound = useRef(v.finalRound);
  useEffect(() => {
    if (v.finalRound && !lastRound.current) {
      setBanner({text:"最后一轮！"});
      setTimeout(() => setBanner(null), 1700);
    }
    lastRound.current = v.finalRound;
  }, [v.finalRound]);
  const preview = drag ? drag.over : target;
  let estimate: number | undefined;
  if (sel?.kind === "token" && preview != null && hot.has(preview)) {
    const board = me.board.slice();
    board[preview] = [...board[preview], v.turn.hand[sel.hand]];
    estimate = scorePlayer({...me, board}, v.config.side).total - mineScore!.total;
  }
  const status = sel?.kind === "card" ? "选择亮起的格子放动物" : needSpirit ? "先选一张自然之灵"
    : myTurn ? (v.turn.group === null ? "选中央一组，拿走 3 枚标记" : stranded ? "剩余标记无处可放，可以结束回合" : v.turn.hand.length ? `放下 ${v.turn.hand.length} 枚标记：拖放，或点格预览再点确认` : settleable.size ? "有动物能入住了：点「可放」的卡" : "可以结束回合了")
    : v.phase === "ended" ? "对局结束" : `${names[active.seatId] ?? ""} ${s.players[v.active]?.bot ? "思考中…" : "正在布置风景…"}`;
  const endLabel = !myTurn ? "等待中" : v.turn.group === null ? "先拿一组标记" : v.turn.hand.length && !stranded ? `还要放 ${v.turn.hand.length} 枚` : "结束回合";
  const completed = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (banner?.card == null || !completed.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const node = document.querySelector<HTMLElement>(".hm-banner-in");
    if (!node) return;
    const target = completed.current.getBoundingClientRect();
    const dx = target.left + target.width/2 - innerWidth/2;
    const dy = target.top + target.height/2 - innerHeight/2;
    node.animate([{transform:"scale(.65)"},{transform:"scale(1)",offset:.2},{transform:"scale(1)",offset:.72},
      {transform:`translate(${dx}px,${dy}px) scale(.16)`,opacity:0}], {duration:1500,fill:"forwards"});
  }, [banner]);
  const originCard = useRef<HTMLElement | null>(null);
  const showCard = (id: number | null) => {
    if (id !== null) originCard.current = document.querySelector(`[data-card="${id}"]`);
    const source = originCard.current;
    cue("flip");
    if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      if (source && id !== null) source.style.viewTransitionName = "hm-focus";
      const transition = document.startViewTransition(() => {
        if (source) source.style.viewTransitionName = id === null ? "hm-focus" : "";
        flushSync(() => setDetail(id));
      });
      void transition.finished.finally(() => { if (source) source.style.viewTransitionName = ""; });
    } else setDetail(id);
  };
  const wideBoard=v.config.side==="C"||v.config.side==="D";
  const [boardRatio,setBoardRatio]=useState(0);
  useLayoutEffect(()=>{
    const el=boardWrap.current;
    if(!wideBoard || !el) return;
    const media=matchMedia("(orientation:portrait), (min-width:1000px) and (min-height:650px)");
    const resize=()=>setBoardRatio(media.matches && el.clientWidth ? el.clientHeight/el.clientWidth : 0);
    const observer=new ResizeObserver(resize);
    observer.observe(el);
    media.addEventListener("change",resize);
    resize();
    return ()=>{observer.disconnect();media.removeEventListener("change",resize);};
  },[wideBoard]);
  const geo = useMemo(() => boardGeometry(v.config.side,boardRatio), [v.config.side,boardRatio]);
  const viewed = look ? v.players.find(p => p.seatId === look) : null;
  const peer = !myTurn && !solo && v.phase === "playing" ? active : null;
  const emote = room.emotes.at(-1);

  return (
    <Landscape.Provider value={terrain}><div className={`hm-table${wideBoard ? " hm-cd-table" : ""}${lite ? " hm-lite" : ""}${hasExpansion(v.config) ? " hm-with-expansions" : ""}`}>
      <div className="hm-ambient" aria-hidden="true">{AMBIENT.map((a, k) => <i key={k} className={a.leaf ? "leaf" : undefined} style={{ left: a.x + "%", animationDelay: a.d + "s", animationDuration: a.t + "s", ["--sx" as string]: a.sx + "px", ["--sz" as string]: a.z }} />)}</div>
      <div className="hm-tabletop" aria-hidden="true">{!lite && <><i className="shade one" /><i className="shade two" /></>}</div>
      {!lite && <div className="hm-flight" aria-hidden="true" ref={flight}><span className="hm-fly"><i /><i /><b /></span></div>}
      {!lite && <div className="hm-lightplay" aria-hidden="true"><i /><i /><i /></div>}
      <header className="hm-top">
        <button className="hm-tbtn" onClick={() => setMenu(true)}>菜单</button>
        <div className={`hm-players${v.players.length > 2 ? " many" : ""}`}>{v.players.map((p, i) => {
          const turn = i === v.active && v.phase === "playing";
          return (
            <button key={p.seatId} className={`hm-pl${turn ? " turn" : ""}${p.seatId === meId ? " me" : ""}`} onClick={() => setLook(p.seatId)}
              aria-label={p.seatId === meId ? "看我的得分明细" : `看 ${names[p.seatId]} 的版图`}>
              <span className="hm-avatar sm" style={{ background: SEAT[i], outline: "2px solid "+SEAT[i], outlineOffset: 2 }}>{(names[p.seatId] ?? "?").replace(/^人机小?/, "").slice(0, 1)}</span>
              <span className="hm-pl-name">{p.seatId === meId ? "我" : names[p.seatId]}</span>
              <span className="hm-pl-pts"><RollingNumber value={scorePlayer(p, v.config.side).total}/></span>
              {emote && Date.now() - emote.at < 2800 && s.players[emote.seat]?.id === p.seatId && <span className="hm-emote">{emote.emoji}</span>}
            </button>);
        })}</div>
        <button className="hm-tbtn" onClick={onRules}>规则</button>
      </header>
      <div className={`hm-status${myTurn ? " mine" : ""}`} role="status">
        <span key={status} className="hm-step">{myTurn ? sel?.kind === "card" ? "♧ " : v.turn.hand.length ? "⬡ " : "◉ " : "◷ "}{status}</span>
        {left !== null && v.phase === "playing" && <span className={`hm-clock${left <= 20 ? " low" : ""}`}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>}
      </div>

      <Central v={v} can={myTurn && v.turn.group === null && !needSpirit} onTake={i => act({ type: "take", group: i })} fromRef={flyFrom} />

      <section className={`hm-display${v.config.sanctuaries ? " hm-x-market" : ""}`} style={{"--count": v.display.length} as React.CSSProperties} aria-label="公共供应">
        <h3 className="hm-zone-title">展示区 <small>牌堆 {v.deckCount}</small></h3>
        {v.config.sanctuaries && <div className="hm-x-market-tabs" role="group" aria-label="切换供应区">
          <button aria-pressed={market==="cards"} onClick={()=>setMarket("cards")}>{v.config.sprites?"动物与精灵":"动物卡"}</button>
          <button aria-pressed={market==="sanctuaries"} onClick={()=>setMarket("sanctuaries")}>保护区 · {v.sanctuaryMarket?.filter(id=>id!=null).length??0}</button>
        </div>}
        {v.config.sanctuaries && market==="sanctuaries" ? <>
          {(v.sanctuaryMarket??[]).map((id,slot)=>id==null ? <div key={slot} className="hm-card mini ghost" aria-label="待补充"/> :
            <SanctuaryCard mini key={slot} id={id} onClick={()=>setPeek({id,slot})}/>)}
          {!v.sanctuaryMarket?.some(id=>id!=null) && <span className="hm-x-muted">没有可领取的保护区</span>}
        </> : <>{v.display.map((id, i) => id == null ? <div key={"g" + i} className="hm-card mini ghost" /> : (
          <Card key={id} id={id} mini label={`${card(id).zh}：查看${draftReason ? "" : "，看清后再决定拿不拿"}`} onClick={() => showCard(id)} />
        ))}
        <span className="hm-display-note">{myTurn ? (v.turn.drafted ? "本回合已拿卡" : openSlots(me) >= 4 ? "手上已有 4 张未完成" : "点卡看清再拿（可选 1 张）") : `牌堆 ${v.deckCount}`}</span></>}
      </section>

      <section className={wideBoard?"hm-stage hm-wide-board":"hm-stage"}>
        <aside className="hm-side left">
          {peer ? (
            <div className="hm-peer" aria-label={`${names[peer.seatId]} 的版图`}>
              <b>{names[peer.seatId]}</b>
              <Board p={peer} side={v.config.side} compact drops={peerDrops} label={`${names[peer.seatId]} 的版图`} />
            </div>
          ) : mineScore && (
            <ul className="hm-mini-score" aria-label="我现在的分数">
              {cats.map(([k, label]) => <li key={k} className={`k-${k}`}><span><ScoreIcon kind={k}/>{label}</span><b>{mineScore[k] as number}</b></li>)}
              <li className="sum"><span>合计</span><b>{mineScore.total}</b></li>
            </ul>
          )}
        </aside>
        <div className="hm-board-wrap" ref={boardWrap}>
          {estimate !== undefined && <span className="hm-estimate">{drag ? "松手放置" : "再点确认"} {estimate >= 0 ? "+" : ""}{estimate} 分</span>}
          <Flora geo={geo} />
          <Board geometry={geo} p={me} side={v.config.side} hot={hot} glow={sel?.kind === "card" ? undefined : highlight} onCell={onCell} drops={drops} dragOver={preview ?? null} onInspect={showCard} label="我的版图" />
          {v.phase === "playing" && <span className={`hm-empties${v.finalRound ? " last" : empties <= 5 ? " near" : ""}`}>{v.finalRound ? "最后一轮" : <>空格 <b>{empties}</b></>}</span>}
          {estimate !== undefined && preview != null && sel?.kind === "token" && <svg pointerEvents="none" className="hm-preview" viewBox={`0 0 ${geo.width} ${geo.height + THICK + (geo.fitted ? 4 : 16)}`}>
            <Stack stack={[v.turn.hand[sel.hand]]} x={geo.order.find(c=>c.i===preview)!.x} y={geo.order.find(c=>c.i===preview)!.y-(me.board[preview].length+1)*TOKEN_HEIGHT} size={TOKEN_RADIUS}/>
          </svg>}
          {finishedTile!==null && <div className="hm-x-built" role="status"><SanctuaryCard id={finishedTile} owned={me.sanctuaries?.find(t=>t.id===finishedTile)} mini/><span>保护区建成<br/><small>已腾出一个卡位</small></span></div>}
          {floats.map(f => <span key={f.id} className={`hm-float t-${f.tone}`} style={{ left: f.x, top: f.y }}>{f.text}</span>)}
        </div>
        <aside className="hm-side right">
          {(v.config.side==="C"||v.config.side==="D") && <button type="button" className="hm-x-zoom" onClick={()=>setZoom(true)} aria-label="放大我的版图">放大<br/>版图</button>}
          <div className="hm-tray" ref={trayRef} aria-label="手上的标记">
            {myTurn && v.turn.hand.map((c, i) => (
              <button key={handKey + ":" + i} className={`hm-tray-tok${sel?.kind === "token" && sel.hand === i ? " on" : ""}${drag?.hand === i ? " lifting" : ""}`}
                onPointerDown={startDrag(i)} onClick={e => { if (!e.detail) setSel({ kind: "token", hand: i }); }} aria-label={`手上的标记：${COLOR_NAME[c]}`}>
                <svg viewBox="-17 -13 34 30"><Defs /><Stack stack={[c]} x={0} y={0} size={14} /></svg>
              </button>
            ))}
            {myTurn && v.turn.group !== null && !v.turn.hand.length && <span className="hm-tray-done">3 枚都放好了</span>}
          </div>
        </aside>
      </section>

      <section className="hm-held" style={{"--count": Math.max(1, openSlots(me) + Number(me.done.length > 0 || (wideBoard && me.sanctuaries?.some(t=>t.complete))))} as React.CSSProperties} aria-label="我的动物卡">
        <h3 className="hm-zone-title">我的动物卡 <small>{openSlots(me)} / 4</small></h3>
        {openSlots(me) === 0 && <div className="hm-empty"><span className="hm-empty-slot" aria-hidden="true" /><p>还没有动物卡<br /><small>从上面拿一张，照卡上的图案摆好标记，动物就能入住</small></p></div>}
        {me.held.map(h => (
          <Card key={h.id} id={h.id} placed={h.placed} mini active={sel?.kind === "card" && sel.id === h.id} lit={settleable.has(h.id)}
            hint={settleable.has(h.id) ? "可放" : undefined}
            label={`${card(h.id).zh}${settleable.has(h.id) ? "：点一下，再点亮起的格子放动物" : ""}`}
            onClick={() => showCard(h.id)} inspect={() => showCard(h.id)} />
        ))}
        {me.sanctuaries?.filter(t=>!t.complete).map(t => <SanctuaryCard mini key={"san"+t.id} id={t.id} owned={t} onClick={()=>setPeek({id:t.id,player:me})}/>)}
        {(me.done.length > 0 || me.sanctuaries?.some(t=>t.complete)) && <button ref={completed} className="hm-done" onClick={() => setLook(meId)} aria-label="看已完成的卡">已完成<b>{me.done.length+(me.sanctuaries?.filter(t=>t.complete).length??0)}</b></button>}
      </section>

      <footer className="hm-bar">
        {myTurn ? (<>
          <button className="hm-btn" disabled={!v.canUndo || room.pending || v.turn.group === null && !v.turn.drafted && !v.turn.sanctuaryDrafted} onClick={() => { setSel(null); act({ type: "undo" }); }}>撤回本回合</button>
          {solo && canEnd && !v.turn.drafted && <SoloDiscard v={v} room={room} />}
          <button className="hm-btn main" disabled={!canEnd || room.pending} onClick={() => act({ type: "end" })} data-testid="hm-end">{endLabel}</button>
        </>) : v.phase === "ended" ? <button className="hm-btn main" onClick={onResults}>查看结算</button> : <span className="hm-wait">轮到 {names[active.seatId]}，你可以先看看动物卡</span>}
      </footer>

      {guide >= 0 && !needSpirit && myTurn && detail === null && <div className="hm-guide">
        <span>{guide+1}/3　{["拿一组标记","拖到版图，松手放下","拿卡，按图案放动物"][guide]}</span>
        <button onClick={() => {safeSet("hm-intro","1"); setGuide(-1);}}>跳过</button>
        <button onClick={() => {if (guide === 2) safeSet("hm-intro","1"); setGuide(guide === 2 ? -1 : guide+1);}}>{guide === 2 ? "知道了" : "下一步"}</button>
      </div>}
      {needSpirit && detail === null && (
        <div className="hm-modal" role="dialog" aria-label="选一张自然之灵">
          <div className="hm-modal-card">
            <h3>选一张自然之灵</h3>
            <p className="hm-sub">另一张放回盒中。把它请到版图上后，终局按卡上的规则额外加分。</p>
            <div className="hm-spirit-pick">{me.spiritOffer.map(id => <Card key={id} id={id} inspect={() => showCard(id)} label={`查看${card(id).zh}`} onClick={() => showCard(id)} />)}</div>
          </div>
        </div>
      )}
      {zoom && <Sheet title={"我的版图 · "+v.config.side+" 面"} onClose={()=>setZoom(false)}>
        <p className="hm-sub">{myTurn&&hot.size ? "点亮起的格子落子。左右滑动可看完整张版图。" : "左右滑动可看完整张版图。"}</p>
        <div className="hm-x-board-scroll"><Board p={me} side={v.config.side} hot={hot} onCell={async i=>{if(await onCell(i))setZoom(false);}} label="放大版图，可操作"/></div>
      </Sheet>}
      {peek && <Sheet title={sanctuaryInfo(peek.id).zh} onClose={()=>setPeek(null)}>
        <div className="hm-detail"><SanctuaryCard id={peek.id} owned={shrine}/></div>
        {shrine?.complete ? <p>接纳{sanctuaryInfo(peek.id).colors.map(safeColor).join("、")}色动物卡的最后一只动物。已入住：{shrine.cubes.length ? shrine.cubes.map(id=>card(id).zh).join("、") : "还没有动物"}。每个相邻格的顶层若颜色匹配，得 3 分。</p> :
          <p>从下往上：{sanctuaryInfo(peek.id).stack.map(safeColor).join(" → ")}。在自己的版图上叠齐这四枚标记，保护区就会翻面。</p>}
        {peek.slot!==undefined && <><button className="hm-btn main" disabled={!!takeReason||room.pending||v.sanctuaryMarket?.[peek.slot]!==peek.id} onClick={async()=>{if(peek.slot!==undefined && await act({type:"sanctuary",slot:peek.slot})){setPeek(null);}}}>拿取这块保护区</button>
          <p className="hm-sub">{takeReason || (v.sanctuaryMarket?.[peek.slot]!==peek.id?"这块保护区已被拿走":"每回合可拿一块，不占拿动物卡的机会。")}</p></>}
      </Sheet>}
      {detail !== null && <Sheet title={card(detail).zh} onClose={() => showCard(null)}>
        <div className="hm-look">
          <div className="hm-detail"><Card id={detail} placed={me.held.find(h => h.id === detail)?.placed}/></div>
          <DetailInfo id={detail} placed={[...me.held, ...me.done].find(h => h.id === detail)?.placed ?? null} />
        </div>
        {(card(detail).spirit || isSprite(detail)) && <p className="hm-sub">{detailText(detail)}</p>}
        {needSpirit && me.spiritOffer.includes(detail) && <button className="hm-btn main" onClick={async () => {
          const pick = me.spiritOffer.indexOf(detail);
          if (await act({type:"spirit",pick})) setDetail(null);
        }}>选择这张自然之灵</button>}
        {myTurn && settleable.has(detail) && <button className="hm-btn main" onClick={() => {
          setSel({kind:"card", id:detail}); setLook(null); showCard(null);
        }}>去放动物</button>}
        {v.display.includes(detail) && <div className="hm-sheet-act">
          {draftReason ? <p>{draftReason}</p> : <>
            <button className="hm-btn" onClick={() => showCard(null)}>再看看</button>
            <button className="hm-btn main" disabled={room.pending} onClick={async () => {
              if (await act({ type: "draft", slot: v.display.indexOf(detail) })) setDetail(null);
            }}>拿下这张卡</button></>}
        </div>}
      </Sheet>}
      {viewed && detail === null && <Sheet title={viewed.seatId === meId ? "我的版图" : `${names[viewed.seatId]} 的版图`} onClose={() => setLook(null)}>
        <Board p={viewed} side={v.config.side} compact onInspect={showCard} />
        <ScoreLine sc={scorePlayer(viewed, v.config.side)} config={v.config} />
        <div className="hm-held wrap">{[...viewed.held, ...viewed.done].map(h => <Card key={h.id} id={h.id} placed={h.placed} mini onClick={() => showCard(h.id)} />)}{viewed.sanctuaries?.map(t=><SanctuaryCard mini key={"s"+t.id} id={t.id} owned={t} onClick={()=>{setLook(null);setPeek({id:t.id,player:viewed});}}/>)}</div>
      </Sheet>}
      {menu && <Sheet title="菜单" onClose={() => setMenu(false)}>
        <button className="hm-chip" onClick={() => { setSoundOn(!audio); setAudio(!audio); }}>音效 {audio?"开":"关"}</button>
        <button className="hm-chip" onClick={() => { safeSet("hm-music",song?"off":"on"); setSong(!song); }}>音乐 {song?"开":"关"}</button>
        <div className="hm-emotes">{HM_EMOTES.map(e => <button key={e} onClick={() => { room.emote(e); setMenu(false); }} aria-label={`发表情 ${e}`}>{e}</button>)}</div>
        <h4 className="hm-h4">记录</h4>
        <ol className="hm-log">{[...v.log].reverse().filter(e => e.kind !== "place" && e.kind !== "take").slice(0, 30).map((e, k) => <li key={k}>{logText(e, names)}</li>)}</ol>
        <h4 className="hm-h4">房间</h4>
        <div className="hm-room-actions" />
        {!party && <a className="hm-btn" href="/">回游戏大厅</a>}
      </Sheet>}
      {!menu && <div className="hm-room-actions" hidden />}
      {drag && <div className="hm-ghost" style={{ left: drag.x, top: drag.y }}><svg viewBox="-17 -13 34 30"><Defs /><Stack stack={[v.turn.hand[drag.hand]]} x={0} y={0} size={14} /></svg></div>}
      {banner && <div className="hm-banner" onClick={() => setBanner(null)}><div className="hm-banner-in">{banner.card !== undefined && <Card id={banner.card} />}<b>{banner.text}</b>{banner.sub && <span>{banner.sub}</span>}</div></div>}
      {toast && <div className="hm-toast" role="status">{toast.card != null && hasAnimal(toast.card) && <AnimalBadge id={toast.card} />}{toast.text}</div>}
    </div></Landscape.Provider>
  );
}
function logText(e: HmLog, names: Record<string, string>) {
  const who = names[e.seatId] ?? "";
  switch (e.kind) {
    case "sanctuary": return `${who} 领取了保护区「${e.card != null ? sanctuaryInfo(e.card).zh : "保护区"}」`;
    case "draft": return `${who} 拿了 ${card(e.card!).zh}`;
    case "settle": return `${who} 让 ${card(e.card!).zh} 入住`;
    case "spirit": return `${who} 选了自然之灵`;
    case "end": return `${who} 结束回合${e.auto ? "（超时代走）" : ""}`;
    default: return who;
  }
}
function useNow(ms: number) { const [n, setN] = useState(Date.now()); useEffect(() => { const t = setInterval(() => setN(Date.now()), ms); return () => clearInterval(t); }, [ms]); return n; }
export function ScoreLine({ sc, config }: { sc: HmScore; config: HmConfig }) {
  return <p className="hm-scoreline">{scoreRows(config).map(([k, l]) => <span key={k}><ScoreIcon kind={k}/>{l} <b>{sc[k]}</b></span>)} · 合计 <b>{sc.total}</b></p>;
}
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="hm-sheet-bg" onClick={onClose}>
      <div className="hm-sheet" onClick={e => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="hm-sheet-head"><b>{title}</b><button className="hm-x" onClick={onClose}>关闭</button></div>
        <div className="hm-sheet-body">{children}</div>
      </div>
    </div>
  );
}
function SoloDiscard({ v, room }: { v: HmView; room: Room }) {
  const [open, setOpen] = useState(false);
  return (<>
    <button className="hm-btn" onClick={() => setOpen(true)}>换一张卡再结束</button>
    {open && <Sheet title="弃掉一张展示中的动物卡，再结束回合" onClose={() => setOpen(false)}>
      <p className="hm-sub">单人规则：本回合没拿卡时，可以弃掉一张展示中的卡换新。</p>
      <div className="hm-held wrap">{v.display.map((id, i) => id == null ? null : <Card key={id} id={id} mini label={`弃掉 ${card(id).zh} 并结束回合`} onClick={() => { setOpen(false); room.act({ type: "end", soloDiscard: i }); }} />)}</div>
    </Sheet>}
  </>);
}

/** 某位玩家版图和保护区里住着的动物和精灵：[卡号, 只数]。 */
function residents(v: HmView, seatId: string): [number, number][] {
  const p = v.players.find(q => q.seatId === seatId), count = new Map<number, number>();
  for (const id of [...(p?.cube ?? []), ...(p?.sprites ?? []), ...(p?.sanctuaries ?? []).flatMap(t => t.cubes)]) if (id !== null && hasAnimal(id)) count.set(id, (count.get(id) ?? 0) + 1);
  return [...count];
}

/* ---------- 结算（整页） ---------- */
export function Results({ v, names, meId, host, party, room, onBoard }: { v: HmView; names: Record<string, string>; meId: string | null; host: boolean; party: boolean; room: Room; onBoard: () => void }) {
  const rows = scoreRows(v.config);
  const [step, setStep] = useState(0);
  useEffect(() => { window.scrollTo(0, 0); }, []);
  useEffect(() => { if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setStep(rows.length+1); return; }
    if (step <= rows.length) { const t = setTimeout(() => setStep(step + 1), step === 0 ? 700 : 900); return () => clearTimeout(t); } }, [step]);
  useEffect(() => { if (step) cue(step > rows.length ? "win" : "score"); }, [step]);
  const res = v.results!, done = step > rows.length;
  const order = [...res].sort((a, b) => b.total - a.total || b.cubes - a.cubes);
  const me = v.players.find(p => p.seatId === meId) ?? v.players[0];
  // 结算后点任一分项，重新亮出对应的格子（再点一次取消）
  const [pick, setPick] = useState<string | null>(null);
  const shown = done ? v.players.find(player => player.seatId === order[0].seatId) ?? me : me;
  const cells = useMemo(() => scoringCells(shown, v.config.side), [shown, v.config.side]);
  const curKey = step >= 1 && step <= rows.length ? rows[step - 1][0] as string : done ? pick : null;
  const river = shown.board.map((_, i) => i).filter(i => shown.board[i].at(-1) === 1);
  const title = !done ? (curKey ? `${rows[step - 1][1]}计分` : "清点风景…") : res.length === 1 ? `获得 ${res[0].suns} 个太阳` : v.winners.includes(meId ?? "") ? "你赢了！" : `${v.winners.map(w => names[w]).join("、")} 获胜`;
  return (
    <div className="hm-result" data-testid="hm-result">
      <h2 className={done ? "pop" : ""}>{title}</h2>
      <div className={done ? "hm-result-board hm-champion" : "hm-result-board"}>
        {done && res.length > 1 && <div className="hm-confetti" aria-hidden="true">{Array.from({length:24},(_,i) =>
          <i key={i} style={{left:(i*37%100)+"%",background:SEAT[i%4],animationDelay:(i%7)*.07+"s"}}/>)}</div>}
        <Landscape.Provider value={false}>
        <Board p={shown} side={v.config.side} compact focus glow={curKey ? cells[curKey] : undefined} label={done ? (pick ? "冠军版图：点分项看对应格子" : "冠军版图") : "我的版图计分"} />
        </Landscape.Provider>
        {curKey === "water" && v.config.side === "A" && <span className="hm-chip-note">最长河流 {riverLength(river)} 格</span>}
      </div>
      <table className="hm-score">
        <thead><tr><th />{order.map((r, i) => <th key={r.seatId} className={done && v.winners.includes(r.seatId) ? "win" : ""}>{done && i === 0 && res.length > 1 ? "🏆 " : ""}{names[r.seatId]}</th>)}</tr></thead>
        <tbody>
          {rows.map(([k, label], i) => (
            <tr key={k} className={`${step > i ? "in" : ""}${curKey === k ? " cur" : ""}${done ? " pickable" : ""}`}
              onClick={done ? () => setPick(pick === k ? null : k) : undefined} aria-pressed={done ? pick === k : undefined}><td><ScoreIcon kind={k}/>{label}</td>{order.map(r => <td key={r.seatId}>{step > i ? r[k] as number : ""}</td>)}</tr>
          ))}
          <tr className={`total${done ? " in" : ""}`}><td>总分</td>{order.map(r => <td key={r.seatId}>{done ? r.total : ""}</td>)}</tr>
        </tbody>
      </table>
      {done && order.some(r => residents(v, r.seatId).length > 0) && <section className="hm-residents" aria-label="来安家的动物">
        <h3>{v.config.sprites ? "来安家的动物和精灵" : "来安家的动物"}</h3>
        {order.map(r => { const list = residents(v, r.seatId); return list.length ? <div key={r.seatId} className="hm-residents-row">
          {res.length > 1 && <b>{names[r.seatId]}</b>}
          <ul>{list.map(([id, n]) => <li key={id}><AnimalBadge id={id} /><span>{card(id).zh}{n > 1 ? ` ×${n}` : ""}</span></li>)}</ul>
        </div> : null; })}
      </section>}
      {done && res.length > 1 && order[0].total === order[1]?.total && <p className="hm-sub">同分时比放下的动物数：{order.map(r => `${names[r.seatId]} ${r.cubes} 只`).join("，")}</p>}
      {done && res.length === 1 && <div className="hm-suns" aria-label={`${res[0].suns} 个太阳`}>{Array.from({ length: res[0].suns ?? 0 }, (_, i) => <span key={i} style={{ animationDelay: i * 90 + "ms" }}>☀</span>)}</div>}
      <div className="hm-result-btns">
        {!done && <button className="hm-btn" onClick={() => setStep(rows.length + 1)}>直接看总分</button>}
        {done && <button className="hm-btn" onClick={onBoard}>回到牌桌看版图</button>}
        {done && !party && host && <button className="hm-btn main" onClick={() => room.act({ type: "REMATCH" })}>再来一局</button>}
      </div>
      <div className="hm-room-actions" />
    </div>
  );
}
