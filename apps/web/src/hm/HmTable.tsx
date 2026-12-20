/** 自然和弦牌桌：一屏布局（手机竖屏不滚动），拖放/点选落子，飞行与得分反馈，观战小窗，事件记录。 */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  card, boardCells, adjacentCells, isDry, isSprite, openSlots, canPlaceToken, settleCells, scorePlayer, riverLength,
  type HmSide, type HmConfig, type HmView, type HmPlayer, type HmScore, type HmLog,
} from "../../../../packages/shared/src/hm/engine.ts";
import { HM_EMOTES } from "../../../../packages/shared/src/hm-protocol.ts";
import { Stack, Defs, LAYER } from "./tokens.tsx";
import { PurpleCube, SanctuaryCard, detailText, hasExpansion, sanctuaryInfo, safeColor } from "./HmExpansion.tsx";
import { Card } from "./HmCard.tsx";
import type { useHMRoom } from "./hm-net.ts";

type Room = ReturnType<typeof useHMRoom>;
export const SEAT = ["#e0913a", "#4f86c6", "#c25a6b", "#6f9a4a"];
const COLOR_NAME = ["", "水", "山", "树干", "树叶", "田野", "屋顶"];

/* ---------- 版图几何 ---------- */
const R = 30, W = R * 2, H = Math.sqrt(3) * R;
const cx = (q: number) => 60 + q * W * 0.75;
/** 2.5D：版图按斜视角压扁（和木片的透视一致），V 是纵向压缩比。 */
const V = 0.74;
const cy = (q: number, r: number) => 36 + H * V * (r + q / 2);
export const hexPath = (x: number, y: number, s = R - 1.5, v = V) =>
  Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 3) * i; return `${(x + s * Math.cos(a)).toFixed(1)},${(y + s * v * Math.sin(a)).toFixed(1)}`; }).join(" ");
const BOARD_W = cx(4) + 60, BOARD_H = cy(0, 4) + 50, THICK = 11;
/** 个人版图外形：照实物——上边平直带圆角，下边大圆弧（U 形）。 */
const BOARD_SHAPE = `M14 4 H${BOARD_W - 14} Q${BOARD_W - 2} 4 ${BOARD_W - 2} 16 V${BOARD_H * 0.52} C${BOARD_W - 2} ${BOARD_H - 2} ${BOARD_W * 0.72} ${BOARD_H - 2} ${BOARD_W / 2} ${BOARD_H - 2} C${BOARD_W * 0.28} ${BOARD_H - 2} 2 ${BOARD_H - 2} 2 ${BOARD_H * 0.52} V16 Q2 4 14 4Z`;
function boardGeometry(side: HmSide) {
  const order = boardCells(side).map((c, i) => ({ i, x: cx(c.q), y: cy(c.q,c.r) })).sort((a,b) => a.y-b.y || a.x-b.x);
  if (side === "A" || side === "B") return { order, width: BOARD_W, height: BOARD_H, outline: BOARD_SHAPE };
  // C、D 的轮廓比基础版宽。把扩展坐标的外接框平移入画，不改变格子的顺序与邻接。
  const x0 = Math.min(...order.map(c=>c.x)), y0=Math.min(...order.map(c=>c.y));
  const width=Math.max(...order.map(c=>c.x))-x0+82, height=Math.max(...order.map(c=>c.y))-y0+80;
  order.forEach(c => { c.x += 41-x0; c.y += 46-y0; });
  const outline = `M20 4H${width-20}Q${width-3} 4 ${width-3} 21V${height-23}Q${width-3} ${height-3} ${width-23} ${height-3}H23Q3 ${height-3} 3 ${height-23}V21Q3 4 20 4Z`;
  return {order, width, height, outline};
}

export function Board({ p, side, hot, onCell, drops, glow, compact, dragOver, label }: {
  p: HmPlayer; side: HmSide; hot?: Set<number>; onCell?: (i: number) => void; drops?: Set<number>; glow?: Set<number>;
  compact?: boolean; dragOver?: number | null; label?: string;
}) {
  const { order: ORDER, width, height, outline } = useMemo(() => boardGeometry(side), [side]);
  const clip = React.useId().replace(/:/g,"");
  const owned = new Map((p.sanctuaries ?? []).filter(t => t.cell !== null).map(t => [t.cell,t]));
  return (
    <svg viewBox={`0 0 ${width} ${height + THICK + 16}`} className={`hm-board side-${side}${compact ? " compact" : ""}`} role={onCell ? "group" : "img"} aria-label={label ?? "版图"}>
      <Defs />
      <defs>
        <linearGradient id="hm-boardA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ddd2b6" /><stop offset="1" stopColor="#cbbd9b" /></linearGradient>
        <linearGradient id="hm-boardB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6fb0c0" /><stop offset="1" stopColor="#4d93a7" /></linearGradient>
        <clipPath id={clip}><path d={outline} /></clipPath>
        <radialGradient id="hm-board-light" cx="30%" cy="15%" r="90%"><stop offset="0" stopColor="#fff" stopOpacity=".22" /><stop offset=".6" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".12" /></radialGradient>
        <filter id="hm-soft" x="-10%" y="-10%" width="120%" height="130%"><feGaussianBlur stdDeviation="5" /></filter>
        <filter id="hm-paint" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="14" /></filter>
        <linearGradient id="hm-cell-inset" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5c4a1f" stopOpacity=".16" /><stop offset=".45" stopColor="#5c4a1f" stopOpacity="0" /><stop offset="1" stopColor="#fff" stopOpacity=".18" /></linearGradient>
        <linearGradient id="hm-cell-rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#000" stopOpacity=".22" /><stop offset="1" stopColor="#fff" stopOpacity=".5" /></linearGradient>
      </defs>
      <path d={outline} transform={`translate(5,${THICK + 8})`} fill="#000" opacity=".38" filter="url(#hm-soft)" />
      <path d={outline} transform={`translate(0,${THICK})`} fill={side === "B" ? "#2c6474" : "#8d7c5c"} />
      <path d={outline} transform={`translate(0,${THICK * 0.5})`} fill={side === "B" ? "#3a7a8c" : "#a8977a"} />
      <path d={outline} fill={side === "B" ? "url(#hm-boardB)" : "url(#hm-boardA)"} />
      <g clipPath={`url(#${clip})`} filter="url(#hm-paint)">
        {(side === "B"
          ? [[0.2, 0.3, 0.32, "#9fd3d9", 0.55], [0.75, 0.65, 0.36, "#3f8a9f", 0.45], [0.5, 0.95, 0.4, "#c9e3c0", 0.35], [0.9, 0.1, 0.22, "#bfe6e8", 0.5]]
          : [[0.15, 0.2, 0.3, "#d8e3b1", 0.55], [0.85, 0.35, 0.28, "#e9d8a0", 0.5], [0.45, 0.85, 0.42, "#c5d79a", 0.45], [0.7, 0.05, 0.2, "#f1e4bf", 0.6], [0.05, 0.8, 0.22, "#a9cfd6", 0.35]]
        ).map(([fx, fy, fr, c, o], k) => <ellipse key={k} cx={width * (fx as number)} cy={height * (fy as number)} rx={width * (fr as number)} ry={height * (fr as number) * 0.8} fill={c as string} opacity={o as number} />)}
      </g>
      <path d={outline} fill="url(#hm-board-light)" />
      <path d={outline} fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="1.6" transform="translate(0,1)" />
      <path d={outline} fill="none" stroke="#00000040" strokeWidth="1" />
      <g clipPath={`url(#${clip})`} fill="none" strokeLinecap="round">
        {side === "B" ? (<>
          <path d={`M-10 ${height * 0.3} C ${width * 0.3} ${height * 0.2} ${width * 0.5} ${height * 0.45} ${width + 10} ${height * 0.35}`} stroke="#bfe3ea" strokeOpacity=".45" strokeWidth="1.5" />
          <path d={`M-10 ${height * 0.72} C ${width * 0.3} ${height * 0.62} ${width * 0.6} ${height * 0.86} ${width + 10} ${height * 0.7}`} stroke="#bfe3ea" strokeOpacity=".45" strokeWidth="1.5" />
          <ellipse cx={width / 2} cy={6} rx={width * 0.18} ry={16} fill="#e6dcc2" opacity=".9" />
          <ellipse cx={width / 2} cy={height - 4} rx={width * 0.2} ry={18} fill="#e6dcc2" opacity=".9" />
        </>) : (<>
          <path d={`M${width * 0.08} -5 C ${width * 0.18} ${height * 0.3} ${width * 0.02} ${height * 0.6} ${width * 0.15} ${height + 5}`} stroke="#fff" strokeOpacity=".5" strokeWidth="2" />
          <path d={`M${width * 0.92} -5 C ${width * 0.8} ${height * 0.35} ${width * 0.98} ${height * 0.65} ${width * 0.84} ${height + 5}`} stroke="#fff" strokeOpacity=".5" strokeWidth="2" />
          <path d={`M${width * 0.6} -5 C ${width * 0.55} 20 ${width * 0.7} 30 ${width * 0.66} 50`} stroke="#b8ab8c" strokeOpacity=".6" strokeWidth="1.2" />
          <path d={`M12 ${height * 0.55} q10 -8 18 -2 q6 6 -4 10 q-12 2 -14 -8z`} fill="#77bcd0" opacity=".85" />
          <path d={`M${width - 30} ${height * 0.62} q10 -8 18 -2 q4 8 -6 10 q-12 0 -12 -8z`} fill="#77bcd0" opacity=".85" />
          {[0.25, 0.5, 0.75].map(t => <path key={t} d={`M${width * t} 14 l3 5 l-6 0z`} fill="#a99c7e" opacity=".55" />)}
        </>)}
      </g>
      {ORDER.map(({ x, y, i }) => {
        const on = hot?.has(i);
        return (
          <g key={i} role={on && onCell ? "button" : undefined} tabIndex={on && onCell ? 0 : undefined}
            aria-label={on && onCell ? `放在第 ${i+1} 格` : undefined}
            onKeyDown={on && onCell ? e=>{if(e.key==="Enter" || e.key===" "){e.preventDefault();onCell(i);}} : undefined}
            onClick={on && onCell ? () => onCell(i) : undefined} className={`hm-cell${on ? " hot" : ""}${dragOver === i ? " over" : ""}${glow?.has(i) ? " glow" : ""}`} data-cell={i} data-dry={side === "D" ? isDry(p,i) : undefined}>
            <polygon points={hexPath(x, y + 1.2, R - 0.6)} fill="#fff" opacity=".55" />
            <polygon points={hexPath(x, y - 0.8, R - 1.2)} fill="#5c4a1f" opacity=".32" />
            <polygon points={hexPath(x, y, R - 1.8)} fill="url(#hm-cell)" className="hm-cell-face" />
            <polygon points={hexPath(x, y + 2, R - 5)} fill="url(#hm-cell-inset)" pointerEvents="none" />
            {side === "D" && <g className="hm-x-dry" transform={`translate(${x},${y})`} pointerEvents="none" aria-hidden="true">
              <polygon points={hexPath(0,0,R-2)} fill="#c78950" fillOpacity=".82" />
              <path d="M-19 -5 -12 -3 -8 4 -3 6 2 12m-10-8 7-3 2-4m10-8 1 5 7 4 4-1m-11-3-3 4"
                fill="none" stroke="#7d4e32" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" />
            </g>}
            {on && <polygon points={hexPath(x, y, R - 5)} className="hm-hot-ring" />}
          </g>
        );
      })}
      {ORDER.map(({ x, y, i }) => p.board[i].length ? <Stack key={"s" + i} stack={p.board[i]} x={x} y={y + 4} drop={drops?.has(i)} /> : null)}
      {ORDER.map(({ x, y, i }) => p.cube[i] !== null ? (
        <g key={"c" + i + ":" + p.cube[i]} className="hm-cube-in" transform={`translate(${x - (p.sprites?.[i] != null ? 8 : 0)},${y + 3 - Math.max(0, p.board[i].length - 1) * LAYER * 0.6})`}>
          <g className="hm-cube-body">
            <ellipse cx="1" cy="4" rx="9" ry="4" fill="#000" opacity=".25" />
            <path d="M0 -12 L8 -8 L8 1 L0 5 L-8 1 L-8 -8Z" fill={card(p.cube[i]!).spirit ? "#e9eef2" : "#f0a325"} fillOpacity=".93" />
            <path d="M0 -12 L8 -8 L0 -4 L-8 -8Z" fill="#fff" fillOpacity=".45" /><path d="M0 -4 L8 -8 L8 1 L0 5Z" fill="#7a3d00" fillOpacity=".22" />
            <path d="M-6 -7 L-2 -5 L-2 -1" stroke="#fff" strokeOpacity=".7" strokeWidth="1" fill="none" />
          </g>
        </g>
      ) : null)}
      {(p.sanctuaries || p.sprites) && ORDER.map(({x,y,i}) => {
        const t=owned.get(i), crystal=p.sprites?.[i], topY=y+3-Math.max(0,p.board[i].length-1)*LAYER*.6;
        return <React.Fragment key={"ex"+i}>
          {t && <g transform={`translate(${x+17} ${topY+10})`} pointerEvents="none" className="hm-x-sanctuary-pin">
            <title>{sanctuaryInfo(t.id).zh}：{t.complete ? `已完成，接纳 ${t.cubes.length} 只动物` : "建设中"}</title>
            <rect x="-10" y="-7" width="20" height="14" rx="6" fill={t.complete?"#45694b":"#866d3b"} stroke="#f5e6c7"/>
            <text y="3.5" textAnchor="middle" fill="#fff8e8" fontSize="10" fontWeight="bold">{t.complete ? t.cubes.length : "建"}</text>
          </g>}
          {crystal != null && <PurpleCube x={x+(p.cube[i]!=null?9:0)} y={topY}/>}
        </React.Fragment>;
      })}
    </svg>
  );
}

/* ---------- 中央木盘 ---------- */
function Central({ v, can, onTake, fromRef }: { v: HmView; can: boolean; onTake: (i: number) => void; fromRef: React.MutableRefObject<DOMRect[] | null> }) {
  return (
    <section className="hm-plate" aria-label="中央板">
      {v.central.map((g, i) => (
        <button key={i} className={`hm-slot${v.turn.group === i ? " taken" : ""}${g.length === 3 && can ? " live" : ""}`} disabled={!can || g.length !== 3}
          data-group={i} aria-label={g.length === 3 ? `拿走这组：${g.map(c => COLOR_NAME[c]).join("、")}` : "空"}
          onClick={e => { fromRef.current = [...e.currentTarget.querySelectorAll("svg")].map(n => n.getBoundingClientRect()); onTake(i); }}>
          {g.map((c, k) => (
            <svg key={k} viewBox="-15 -12 30 26" className={`hm-slot-tok t${k}`}><Defs /><Stack stack={[c]} x={0} y={0} size={12} /></svg>
          ))}
        </button>
      ))}
    </section>
  );
}

/* ---------- 计分辅助：每类计分的格子（用于高亮） ---------- */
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
  return {
    trees:new Set(all.filter(i=>is(i,4)&&(side!=="D"||!isDry(p,i)))),
    mountains:new Set(all.filter(i=>is(i,2)&&adjacent[i].some(n=>is(n,2)))),
    fields:new Set(groups(all.filter(i=>is(i,5))).filter(g=>g.length>=2&&(side!=="D"||g.some(i=>!isDry(p,i)))).flat()),
    buildings:new Set(all.filter(i=>is(i,6)&&p.board[i].length===2&&new Set(adjacent[i].map(n=>top[n]).filter(Boolean)).size>=(side==="C"?4:3))),
    water:new Set(all.filter(i=>side==="B"?!is(i,1):is(i,1))),
    animals:new Set(all.filter(i=>p.cube[i]!=null && !card(p.cube[i]!).spirit)),
    sanctuaries:new Set((p.sanctuaries??[]).flatMap(t=>t.complete&&t.cell!=null?[t.cell]:[])),
    sprites:new Set(all.filter(i=>p.sprites?.[i]!=null)),
    trex:new Set(all.filter(i=>p.cube[i]===42)),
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

/* ---------- 牌桌 ---------- */
type Sel = { kind: "token"; hand: number } | { kind: "card"; id: number } | null;
type Float = { id: number; x: number; y: number; text: string; tone: string };
/** 桌面上缓缓飘过的花粉光点和几片落叶，只做氛围，不挡操作。 */
const AMBIENT = Array.from({ length: 14 }, (_, k) => ({ x: (k * 37) % 100, d: -((k * 5.3) % 22), t: 18 + (k * 7) % 14, sx: ((k * 29) % 60) - 30, z: 0.6 + ((k * 13) % 8) / 10, leaf: k % 5 === 2 }));

export function Table({ room, v, party, onRules, onResults }: { room: Room; v: HmView; party: boolean; onRules: () => void; onResults: () => void }) {
  const s = room.snapshot!, meId = s.mySeat;
  const names = useMemo(() => Object.fromEntries(s.players.map(p => [p.id, p.name])), [s.players]);
  const meIdx = v.players.findIndex(p => p.seatId === meId), me = v.players[meIdx];
  const active = v.players[v.active];
  const myTurn = !!me && active?.seatId === meId && v.phase === "playing";
  const needSpirit = myTurn && (v.config.spirits || !!v.config.trex) && me.spiritId === null && me.spiritOffer.length === 2;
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
  const [toast, setToast] = useState<string | null>(null);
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
    if (!from || !trayRef.current) return;
    [...trayRef.current.querySelectorAll<HTMLElement>(".hm-tray-tok")].forEach((el, k) => {
      const f = from[k]; if (!f) return; const t = el.getBoundingClientRect();
      el.animate([{ transform: `translate(${f.left - t.left}px,${f.top - t.top}px) scale(${f.width / t.width})`, opacity: .9 }, { transform: "none", opacity: 1 }],
        { duration: 520, delay: k * 70, easing: "cubic-bezier(.2,.8,.25,1.1)", fill: "backwards" });
    });
  }, [handKey]);

  // 新事件：落子动画格、得分飘字、他人动作提示、完成卡、轮到你
  const seen = useRef(v.log.length), prevScore = useRef<HmScore | null>(me ? scorePlayer(me, v.config.side) : null);
  const [drops, setDrops] = useState<Set<number>>(new Set());
  const [peerDrops, setPeerDrops] = useState<Set<number>>(new Set());
  useEffect(() => {
    const fresh: HmLog[] = v.log.slice(Math.min(seen.current, v.log.length));
    if (v.log.length < seen.current) { seen.current = v.log.length; prevScore.current = me ? scorePlayer(me, v.config.side) : null; return; } // 撤回
    seen.current = v.log.length;
    if (!fresh.length) return;
    const mine = fresh.filter(e => e.seatId === meId), others = fresh.filter(e => e.seatId !== meId);
    const placed = new Set(mine.filter(e => e.kind === "place" || e.kind === "settle").map(e => e.cell!));
    if (placed.size) { setDrops(placed); setTimeout(() => setDrops(new Set()), 600); }
    const op = new Set(others.filter(e => e.kind === "place" || e.kind === "settle").map(e => e.cell!));
    if (op.size) { setPeerDrops(op); setTimeout(() => setPeerDrops(new Set()), 700); }
    if (me && placed.size) {
      const next = scorePlayer(me, v.config.side), before = prevScore.current;
      prevScore.current = next;
      if (before) {
        const cell = [...placed].at(-1)!, el = boardWrap.current?.querySelector(`[data-cell="${cell}"]`) as SVGGElement | null;
        const wrap = boardWrap.current?.getBoundingClientRect(), r = el?.getBoundingClientRect();
        if (wrap && r) {
          const items = scoreRows(v.config).map(([k, label]) => ({ d: (next[k] as number) - (before[k] as number), label, k })).filter(x => x.d !== 0);
          const fl = items.map((x, n) => ({ id: Math.random(), x: r.left - wrap.left + r.width / 2, y: r.top - wrap.top - n * 22, text: `${x.d > 0 ? "+" : ""}${x.d} ${x.label}`, tone: x.d > 0 ? x.k : "minus" }));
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
      setToast(shown.kind === "settle" ? `${who} 放下了 ${card(shown.card!).zh}` : shown.kind === "draft" ? `${who} 拿了${isSprite(shown.card!) ? "精灵卡" : "动物卡"} ${card(shown.card!).zh}` : `${who} 结束了回合${auto}`);
      setTimeout(() => setToast(null), 2200);
    }
  }, [v.log.length]);
  const wasMine = useRef(myTurn);
  useEffect(() => { if (myTurn && !wasMine.current && !solo) { setBanner({ text: "轮到你了" }); setTimeout(() => setBanner(null), 1100); } wasMine.current = myTurn; }, [myTurn]);

  // 合法格
  const hot = useMemo(() => {
    if (!myTurn || !sel || needSpirit) return new Set<number>();
    if (sel.kind === "token") return new Set(boardCells(v.config.side).map((_, i) => i).filter(i => canPlaceToken(me, v.turn.hand[sel.hand], i)));
    return new Set(settleCells(me, sel.id));
  }, [myTurn, sel, v, me, needSpirit]);
  const settleable = useMemo(() => new Set(myTurn ? me.held.filter(h => settleCells(me, h.id).length).map(h => h.id) : []), [myTurn, v]);

  const act = (a: Parameters<Room["act"]>[0]) => room.act(a);
  const place = (hand: number, cell: number) => act({ type: "place", hand, cell });
  const onCell = async (i: number) => {
    if (!sel) return false;
    if (sel.kind === "token") return await place(sel.hand, i);
    const ok=await act({ type: "settle", card: sel.id, cell: i });
    if(ok) setSel(null);
    return ok;
  };

  // 拖放
  const cellAt = (x: number, y: number) => { const el = document.elementFromPoint(x, y)?.closest("[data-cell]"); return el ? Number(el.getAttribute("data-cell")) : null; };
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
      if (!moved) return;
      const c = cellAt(u.clientX, u.clientY);
      if (c !== null && canPlaceToken(me, v.turn.hand[hand], c)) void place(hand, c);
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  };

  const cats = scoreRows(v.config);
  const mineScore = me ? scorePlayer(me, v.config.side) : null;
  const stranded = hasExpansion(v.config) && myTurn && v.turn.hand.length > 0 && !v.turn.hand.some(color=>me.board.some((_,i)=>canPlaceToken(me,color,i)));
  const canEnd = myTurn && v.turn.group !== null && (!v.turn.hand.length || stranded);
  const left = s.turnEndsAt ? Math.max(0, Math.ceil((s.turnEndsAt - (now + room.offset.current)) / 1000)) : null;
  const shrine = peek?.player ? v.players.find(p=>p.seatId===peek.player!.seatId)?.sanctuaries?.find(t=>t.id===peek.id) : undefined;
  const takeReason = !myTurn ? "等待你的回合" : needSpirit ? "先选自然之灵" : v.turn.sanctuaryDrafted ? "本回合已拿过保护区" : openSlots(me)>=4 ? "先完成一个项目，腾出名额" : "";
  const status = needSpirit ? "先选一张自然之灵"
    : myTurn ? (v.turn.group === null ? "选中央一组，拿走 3 枚标记" : stranded ? "剩余标记无处可放，可以结束回合" : v.turn.hand.length ? `放下 ${v.turn.hand.length} 枚标记：拖到格子上，或点亮起的格子` : settleable.size ? "有动物能入住了：点「可放」的卡" : "可以结束回合了")
    : v.phase === "ended" ? "对局结束" : `${names[active.seatId] ?? ""} 正在布置风景…`;
  const endLabel = !myTurn ? "等待中" : v.turn.group === null ? "先拿一组标记" : v.turn.hand.length && !stranded ? `还要放 ${v.turn.hand.length} 枚` : "结束回合";
  const viewed = look ? v.players.find(p => p.seatId === look) : null;
  const peer = !myTurn && !solo && v.phase === "playing" ? active : null;
  const emote = room.emotes.at(-1);

  return (
    <div className={`hm-table${hasExpansion(v.config) ? " hm-with-expansions" : ""}`}>
      <div className="hm-ambient" aria-hidden="true">{AMBIENT.map((a, k) => <i key={k} className={a.leaf ? "leaf" : undefined} style={{ left: a.x + "%", animationDelay: a.d + "s", animationDuration: a.t + "s", ["--sx" as string]: a.sx + "px", ["--sz" as string]: a.z }} />)}</div>
      <header className="hm-top">
        <button className="hm-tbtn" onClick={() => setMenu(true)}>菜单</button>
        <div className={`hm-players${v.players.length > 2 ? " many" : ""}`}>{v.players.map((p, i) => {
          const turn = i === v.active && v.phase === "playing";
          return (
            <button key={p.seatId} className={`hm-pl${turn ? " turn" : ""}${p.seatId === meId ? " me" : ""}`} onClick={() => (p.seatId !== meId || v.config.sanctuaries) && setLook(p.seatId)}
              aria-label={p.seatId === meId ? "我" : `看 ${names[p.seatId]} 的版图`}>
              <span className="hm-avatar sm" style={{ background: SEAT[i] }}>{(names[p.seatId] ?? "?").replace(/^人机小?/, "").slice(0, 1)}</span>
              <span className="hm-pl-name">{p.seatId === meId ? "我" : names[p.seatId]}</span>
              <span className="hm-pl-pts">{scorePlayer(p, v.config.side).total}</span>
              {emote && Date.now() - emote.at < 2800 && s.players[emote.seat]?.id === p.seatId && <span className="hm-emote">{emote.emoji}</span>}
            </button>);
        })}</div>
        <button className="hm-tbtn" onClick={onRules}>规则</button>
      </header>
      <div className={`hm-status${myTurn ? " mine" : ""}`} role="status">
        <span>{status}</span>
        {left !== null && v.phase === "playing" && <span className={`hm-clock${left <= 20 ? " low" : ""}`}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>}
      </div>

      <Central v={v} can={myTurn && v.turn.group === null && !needSpirit} onTake={i => act({ type: "take", group: i })} fromRef={flyFrom} />

      <section className={`hm-display${v.config.sanctuaries ? " hm-x-market" : ""}`} aria-label="公共供应">
        {v.config.sanctuaries && <div className="hm-x-market-tabs" role="group" aria-label="切换供应区">
          <button aria-pressed={market==="cards"} onClick={()=>setMarket("cards")}>{v.config.sprites?"动物与精灵":"动物卡"}</button>
          <button aria-pressed={market==="sanctuaries"} onClick={()=>setMarket("sanctuaries")}>保护区 · {v.sanctuaryMarket?.filter(id=>id!=null).length??0}</button>
        </div>}
        {v.config.sanctuaries && market==="sanctuaries" ? <>
          {(v.sanctuaryMarket??[]).map((id,slot)=>id==null ? <div key={slot} className="hm-card mini ghost" aria-label="待补充"/> :
            <SanctuaryCard mini key={slot} id={id} onClick={()=>setPeek({id,slot})}/>)}
          {!v.sanctuaryMarket?.some(id=>id!=null) && <span className="hm-x-muted">没有可领取的保护区</span>}
        </> : <>{v.display.map((id, i) => id == null ? <div key={"g" + i} className="hm-card mini ghost" /> : (
          <Card key={id} id={id} mini
            label={`${card(id).zh}${myTurn && !v.turn.drafted && openSlots(me) < 4 ? "：点一下拿这张" : "：查看"}`}
            onClick={() => (myTurn && !v.turn.drafted && openSlots(me) < 4 && !needSpirit) ? act({ type: "draft", slot: i }) : setDetail(id)} />
        ))}
        <span className="hm-display-note">{myTurn ? (v.turn.drafted ? "本回合已拿卡" : openSlots(me) >= 4 ? "手上已有 4 张未完成" : "点卡拿 1 张（可选）") : `牌堆 ${v.deckCount}`}</span></>}
      </section>

      <section className="hm-stage">
        <aside className="hm-side left">
          {peer ? (
            <div className="hm-peer" aria-label={`${names[peer.seatId]} 的版图`}>
              <b>{names[peer.seatId]}</b>
              <Board p={peer} side={v.config.side} compact drops={peerDrops} label={`${names[peer.seatId]} 的版图`} />
            </div>
          ) : mineScore && (
            <ul className="hm-mini-score" aria-label="我现在的分数">
              {cats.map(([k, label]) => <li key={k} className={`k-${k}`}><span>{label}</span><b>{mineScore[k] as number}</b></li>)}
              <li className="sum"><span>合计</span><b>{mineScore.total}</b></li>
            </ul>
          )}
        </aside>
        <div className="hm-board-wrap" ref={boardWrap}>
          <Board p={me} side={v.config.side} hot={hot} onCell={onCell} drops={drops} dragOver={drag?.over ?? null} label="我的版图" />
          {finishedTile!==null && <div className="hm-x-built" role="status"><SanctuaryCard id={finishedTile} owned={me.sanctuaries?.find(t=>t.id===finishedTile)} mini/><span>保护区建成<br/><small>已腾出一个卡位</small></span></div>}
          {floats.map(f => <span key={f.id} className={`hm-float t-${f.tone}`} style={{ left: f.x, top: f.y }}>{f.text}</span>)}
        </div>
        <aside className="hm-side right">
          {(v.config.side==="C"||v.config.side==="D") && <button type="button" className="hm-x-zoom" onClick={()=>setZoom(true)} aria-label="放大我的版图">放大<br/>版图</button>}
          <div className="hm-tray" ref={trayRef} aria-label="手上的标记">
            {myTurn && v.turn.hand.map((c, i) => (
              <button key={handKey + ":" + i} className={`hm-tray-tok${sel?.kind === "token" && sel.hand === i ? " on" : ""}${drag?.hand === i ? " lifting" : ""}`}
                onPointerDown={startDrag(i)} onClick={() => setSel({ kind: "token", hand: i })} aria-label={`手上的标记：${COLOR_NAME[c]}`}>
                <svg viewBox="-17 -13 34 30"><Defs /><Stack stack={[c]} x={0} y={0} size={14} /></svg>
              </button>
            ))}
            {myTurn && v.turn.group !== null && !v.turn.hand.length && <span className="hm-tray-done">3 枚都放好了</span>}
          </div>
        </aside>
      </section>

      <section className="hm-held" aria-label="我的动物卡">
        {openSlots(me) === 0 && <div className="hm-empty"><span className="hm-empty-slot" aria-hidden="true" /><p>还没有动物卡<br /><small>从上面拿一张，照卡上的图案摆好标记，动物就能入住</small></p></div>}
        {me.held.map(h => (
          <Card key={h.id} id={h.id} placed={h.placed} mini active={sel?.kind === "card" && sel.id === h.id} lit={settleable.has(h.id)}
            hint={settleable.has(h.id) ? "可放" : undefined}
            label={`${card(h.id).zh}${settleable.has(h.id) ? "：点一下，再点亮起的格子放动物" : ""}`}
            onClick={() => myTurn && settleable.has(h.id) ? setSel(sel?.kind === "card" && sel.id === h.id ? null : { kind: "card", id: h.id }) : setDetail(h.id)} />
        ))}
        {me.sanctuaries?.filter(t=>!t.complete).map(t => <SanctuaryCard mini key={"san"+t.id} id={t.id} owned={t} onClick={()=>setPeek({id:t.id,player:me})}/>)}
        {(me.done.length > 0 || me.sanctuaries?.some(t=>t.complete)) && <button className="hm-done" onClick={() => setLook(meId)}>已完成 {me.done.length+(me.sanctuaries?.filter(t=>t.complete).length??0)} {v.config.sanctuaries ? "项" : "张"}</button>}
      </section>

      <footer className="hm-bar">
        {myTurn ? (<>
          <button className="hm-btn" disabled={!v.canUndo || room.pending || v.turn.group === null && !v.turn.drafted && !v.turn.sanctuaryDrafted} onClick={() => { setSel(null); act({ type: "undo" }); }}>撤回本回合</button>
          {solo && canEnd && !v.turn.drafted && <SoloDiscard v={v} room={room} />}
          <button className="hm-btn main" disabled={!canEnd || room.pending} onClick={() => act({ type: "end" })} data-testid="hm-end">{endLabel}</button>
        </>) : v.phase === "ended" ? <button className="hm-btn main" onClick={onResults}>查看结算</button> : <span className="hm-wait">轮到 {names[active.seatId]}，你可以先看看动物卡</span>}
      </footer>

      {needSpirit && (
        <div className="hm-modal" role="dialog" aria-label="选一张自然之灵">
          <div className="hm-modal-card">
            <h3>选一张自然之灵</h3>
            <p className="hm-sub">另一张放回盒中。把它的方块放到版图上后，终局按卡上的规则额外加分。</p>
            <div className="hm-spirit-pick">{me.spiritOffer.map((id, k) => <Card key={id} id={id} label={`选 ${card(id).zh}`} onClick={() => act({ type: "spirit", pick: k })} />)}</div>
          </div>
        </div>
      )}
      {zoom && <Sheet title={"我的版图 · "+v.config.side+" 面"} onClose={()=>setZoom(false)}>
        <p className="hm-sub">{myTurn&&hot.size ? "点亮起的格子落子。左右滑动可看完整张版图。" : "左右滑动可看完整张版图。"}</p>
        <div className="hm-x-board-scroll"><Board p={me} side={v.config.side} hot={hot} onCell={async i=>{if(await onCell(i))setZoom(false);}} label="放大版图，可操作"/></div>
      </Sheet>}
      {peek && <Sheet title={sanctuaryInfo(peek.id).zh} onClose={()=>setPeek(null)}>
        <div className="hm-detail"><SanctuaryCard id={peek.id} owned={shrine}/></div>
        {shrine?.complete ? <p>接纳{sanctuaryInfo(peek.id).colors.map(safeColor).join("、")}色动物卡的最后一枚方块。已入住：{shrine.cubes.length ? shrine.cubes.map(id=>card(id).zh).join("、") : "还没有动物"}。每个相邻格的顶层若颜色匹配，得 3 分。</p> :
          <p>从下往上：{sanctuaryInfo(peek.id).stack.map(safeColor).join(" → ")}。在自己的版图上叠齐这四枚标记，保护区就会翻面。</p>}
        {peek.slot!==undefined && <><button className="hm-btn main" disabled={!!takeReason||room.pending||v.sanctuaryMarket?.[peek.slot]!==peek.id} onClick={async()=>{if(peek.slot!==undefined && await act({type:"sanctuary",slot:peek.slot})){setPeek(null);}}}>拿取这块保护区</button>
          <p className="hm-sub">{takeReason || (v.sanctuaryMarket?.[peek.slot]!==peek.id?"这块保护区已被拿走":"每回合可拿一块，不占拿动物卡的机会。")}</p></>}
      </Sheet>}
      {detail !== null && <Sheet title={card(detail).zh} onClose={() => setDetail(null)}><div className="hm-detail"><Card id={detail} /></div>
        <p className="hm-sub">{detailText(detail)}</p></Sheet>}
      {viewed && <Sheet title={viewed.seatId === meId ? "我的版图" : `${names[viewed.seatId]} 的版图`} onClose={() => setLook(null)}>
        <Board p={viewed} side={v.config.side} compact />
        <ScoreLine sc={scorePlayer(viewed, v.config.side)} config={v.config} />
        <div className="hm-held wrap">{[...viewed.held, ...viewed.done].map(h => <Card key={h.id} id={h.id} placed={h.placed} mini onClick={() => {setLook(null);setDetail(h.id);}} />)}{viewed.sanctuaries?.map(t=><SanctuaryCard mini key={"s"+t.id} id={t.id} owned={t} onClick={()=>{setLook(null);setPeek({id:t.id,player:viewed});}}/>)}</div>
      </Sheet>}
      {menu && <Sheet title="菜单" onClose={() => setMenu(false)}>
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
      {toast && <div className="hm-toast" role="status">{toast}</div>}
    </div>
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
  return <p className="hm-scoreline">{scoreRows(config).map(([k, l]) => `${l} ${sc[k]}`).join(" · ")} · 合计 <b>{sc.total}</b></p>;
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

/* ---------- 结算（整页） ---------- */
export function Results({ v, names, meId, host, party, room, onBoard }: { v: HmView; names: Record<string, string>; meId: string | null; host: boolean; party: boolean; room: Room; onBoard: () => void }) {
  const rows = scoreRows(v.config);
  const [step, setStep] = useState(0);
  useEffect(() => { window.scrollTo(0, 0); }, []);
  useEffect(() => { if (step <= rows.length) { const t = setTimeout(() => setStep(step + 1), step === 0 ? 700 : 900); return () => clearTimeout(t); } }, [step]);
  const res = v.results!, done = step > rows.length;
  const order = [...res].sort((a, b) => b.total - a.total || b.cubes - a.cubes);
  const me = v.players.find(p => p.seatId === meId) ?? v.players[0];
  const cells = useMemo(() => scoringCells(me, v.config.side), [me]);
  const curKey = step >= 1 && step <= rows.length ? rows[step - 1][0] as string : null;
  const river = me.board.map((_, i) => i).filter(i => me.board[i].at(-1) === 1);
  const title = !done ? (curKey ? `${rows[step - 1][1]}计分` : "清点风景…") : res.length === 1 ? `获得 ${res[0].suns} 个太阳` : v.winners.includes(meId ?? "") ? "你赢了！" : `${v.winners.map(w => names[w]).join("、")} 获胜`;
  return (
    <div className="hm-result" data-testid="hm-result">
      <h2 className={done ? "pop" : ""}>{title}</h2>
      <div className="hm-result-board">
        <Board p={me} side={v.config.side} compact glow={curKey && curKey !== "spirit" ? cells[curKey] : undefined} label="我的版图计分" />
        {curKey === "water" && v.config.side === "A" && <span className="hm-chip-note">最长河流 {riverLength(river)} 格</span>}
      </div>
      <table className="hm-score">
        <thead><tr><th />{order.map((r, i) => <th key={r.seatId} className={done && v.winners.includes(r.seatId) ? "win" : ""}>{done && i === 0 && res.length > 1 ? "🏆 " : ""}{names[r.seatId]}</th>)}</tr></thead>
        <tbody>
          {rows.map(([k, label], i) => (
            <tr key={k} className={`${step > i ? "in" : ""}${curKey === k ? " cur" : ""}`}><td>{label}</td>{order.map(r => <td key={r.seatId}>{step > i ? r[k] as number : ""}</td>)}</tr>
          ))}
          <tr className={`total${done ? " in" : ""}`}><td>总分</td>{order.map(r => <td key={r.seatId}>{done ? r.total : ""}</td>)}</tr>
        </tbody>
      </table>
      {done && res.length > 1 && order[0].total === order[1]?.total && <p className="hm-sub">同分时比放下的动物数：{order.map(r => `${names[r.seatId]} ${r.cubes} 只`).join("，")}</p>}
      {done && res.length === 1 && <div className="hm-suns" aria-label={`${res[0].suns} 个太阳`}>{Array.from({ length: res[0].suns ?? 0 }, (_, i) => <span key={i} style={{ animationDelay: i * 90 + "ms" }}>☀</span>)}</div>}
      <div className="hm-result-btns">
        {!done && <button className="hm-btn" onClick={() => setStep(rows.length + 1)}>直接看总分</button>}
        {done && <button className="hm-btn" onClick={onBoard}>回到牌桌看版图</button>}
        {done && !party && host && <button className="hm-btn main" onClick={() => room.act({ type: "REMATCH" })}>再来一局</button>}
      </div>
    </div>
  );
}
