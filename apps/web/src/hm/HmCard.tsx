/** 卡牌：仿实体卡版式——上方插画区（有授权插画时显示 /assets/hm/cards/<id>.webp，否则用自绘风景渐变），
 * 下方栖息地图示，右侧竖排分数阶梯。不使用原版美术。 */
import React, { useState } from "react";
import { card, cardBand, isSprite } from "../../../../packages/shared/src/hm/engine.ts";
import { SIDE, TOP } from "./tokens.tsx";
import { PawMark } from "./animals.tsx";

/** 方块放在哪种颜色上：决定卡边色带（实体卡同样有色带提示）。 */
export function cubeColor(id: number): number {
  if (id >= 42 && !isSprite(id)) return cardBand(id);
  const cell = card(id).pattern.find(([q, r]) => q === 0 && r === 0)!;
  const st = cell[2];
  return st.at(-1) === 6 ? 6 : st.at(-1)!;
}
export const SPIRIT_TEXT: Record<string, string> = {
  "Lion Spirit": "每组田野：1–2 格 2 分，3 格以上 10 分", "Butterfly Spirit": "每组田野（含单格）5 分", "Deer Spirit": "高 2、高 3 的树每棵 4 分",
  "Owl Spirit": "高 1、2 的树每棵 3 分，高 3 的 1 分", "Raven Spirit": "每组相连建筑（含单个）4 分", "Stork Spirit": "每组 2 个以上相连建筑 6 分",
  "Ram Spirit": "高 2、高 3 的山每座 4 分", "Marmot Spirit": "高 1、2 的山每座 3 分，高 3 的 1 分", "Dragonfly Spirit": "每组 2 格以上相连的水 7 分", "Turtle Spirit": "每格水 2 分",
};

const habitatSymbols = [
  "", "M-7-1 Q-4-4-1-2 T6-3 M-6 2 Q-3 0 0 2 T7 1",
  "M-7 3-2-4 1 0 4-2 7 3Z", "M-5 0A5 3 0 1 0 5 0A5 3 0 1 0-5 0 M-1 0H1",
  "M-5 3Q-7-5 6-4Q5 5-5 3L2-1Z", "M-6 2L-3-2M-1 3L2-3M4 2L6-2",
  "M-6 0L0-4 6 0H4V3H-4V0Z",
];
const habitatNames = ["红、棕或灰色底座任选一枚","水","山","树干","树叶","田野","屋顶"];

// 每格的中心间距与六边形外接框一起计算。落点爪印靠右上，露出顶面和每层侧壁。
export function Pattern({ id }: { id: number; size?: number }) {
  const pts = card(id).pattern.map(([q,r,st]) => ({
    x: q*24, y: (r+q/2)*24, stack: st, cube: !q && !r,
  }));
  const xs = pts.map(p=>p.x), ys = pts.map(p=>p.y);
  const left = Math.min(...xs)-17, top = Math.min(...ys)-13;
  const width = Math.max(...xs)+17-left, height = Math.max(...ys)+13-top;
  const label = pts.map(p=>p.stack.map(c=>habitatNames[c]).join("叠")+(p.cube?"（放动物）":"")).join("、");
  return <svg className="hm-pattern" viewBox={`${left} ${top} ${width} ${height}`} role="img" aria-label={`栖息地：${label}`}>
    {pts.map(({x,y,stack,cube},i)=><g key={i} transform={`translate(${x} ${y})`}>
      <path d="M-15.5 0-7.75-11.6H7.75L15.5 0 7.75 11.6H-7.75Z" fill="#fff1d1" stroke="#885837" strokeWidth=".85" strokeLinejoin="round"/>
      {stack.map((c,j)=><g key={j} transform={`translate(0 ${1.8-j*3.4})`}>
        <path d="M-11 0V3.4C-11 11 11 11 11 3.4V0Z" fill={SIDE[c || 3][0]} stroke={SIDE[c || 3][1]} strokeWidth=".85"/>
        {c===0 && <>
          <path d="M-10.6 0V3.4Q-10 7-4 8.4V0Z" fill={TOP[6][0]}/>
          <path d="M10.6 0V3.4Q10 7 4 8.4V0Z" fill={TOP[2][0]}/>
        </>}
        <ellipse rx="11" ry="5.7" fill={TOP[c || 3][0]} stroke={SIDE[c || 3][1]} strokeWidth=".85"/>
        {j===stack.length-1 && <path d={habitatSymbols[c]} fill="none" stroke="#fff8dd" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round"/>}
      </g>)}
      {stack.length>1 && <g transform="translate(-8 -1)">
        <circle r="6" fill="#38251c" stroke="#fff1d1" strokeWidth=".7"/>
        <text y="3.7" textAnchor="middle" fill="#fff8df" fontSize="10.5" fontWeight="900">{stack.length}</text>
      </g>}
      {cube && (isSprite(id) ? <path className="hm-paw" d="M6-12.5 10.5-7.5 6-1.5 1.5-7.5Z" fill="#bc87e4" stroke="#55351f" strokeWidth="1.1"/>
        : <PawMark x={6.5} y={-7} spirit={card(id).spirit}/>)}
    </g>)}
  </svg>;
}

/** 每张插画里动物的完整范围 [左, 右, 上, 下]（占图宽、图高的比例），逐张对照插画量出来的。 */
const BOX: Record<number, [number, number, number, number]> = {
  0: [.38, .8, .55, .72], 1: [.35, .85, .2, .55], 2: [.35, .95, .5, .72], 3: [.3, .82, .5, .7], 4: [.55, .7, .55, .7], 5: [.3, .75, .63, .8],
  6: [.1, .55, .3, .75], 7: [.6, .78, .35, .75], 8: [.18, .45, .42, .7], 9: [.02, .52, .26, .84], 10: [.22, .66, .1, .44], 11: [.64, .97, .6, .96],
  12: [.24, .52, .32, .6], 13: [.22, .62, .4, .8], 14: [.25, .7, .55, .78], 15: [.06, .36, .06, .88], 16: [.3, .6, .45, .7], 17: [.64, .97, .06, .58],
  18: [.15, .48, .25, .6], 19: [.2, .48, .24, .42], 20: [.15, .62, .2, .65], 21: [.3, .62, .3, .62], 22: [.22, .55, .25, .65], 23: [.15, .42, .22, .74],
  24: [.1, .33, .15, .48], 25: [.27, .47, .25, .65], 26: [.15, .42, .25, .52], 27: [.1, .38, .3, .65], 28: [.55, .82, .45, .72], 29: [.2, .6, .38, .7],
  30: [.55, .82, .38, .62], 31: [.12, .75, .38, .65], 32: [.1, .98, .1, .85], 33: [.5, .9, .05, .45], 34: [.12, .52, .06, .78], 35: [.1, .9, .05, .6],
  36: [.08, .75, .05, .5], 37: [.3, .92, 0, .65], 38: [.5, .82, .15, .6], 39: [.06, .44, .18, .74], 40: [.4, .95, .1, .55], 41: [.2, .8, .35, .75],
};
/** 取景：整只动物完整放进卡面（右侧分数条以左、底部图案以上），尽量放大；横向放不下就缩小，空出来的地方由模糊背景填满。
 * 卡面 63:88，插画 4:3。单位：卡高 = 1。 */
export function artFrame(id: number): React.CSSProperties {
  const b = BOX[id] ?? [.25, .75, .25, .75];
  // 量出来的边界外再各放宽一点，嘴巴、尾巴、翅膀尖不贴边
  const x0 = Math.max(0, b[0] - .03), x1 = Math.min(1, b[1] + .03), y0 = Math.max(0, b[2] - .03), y1 = Math.min(1, b[3] + .03);
  // 可用区域：分数条（右侧 19%）以左再留 4%，名字以下、图案以上
  const a = 63 / 88, r = 4 / 3, L = .03 * a, R = .77 * a, availTop = .13, availBot = .66;
  const zw = (R - L) / (r * (x1 - x0)), zh = (availBot - availTop) / (y1 - y0);
  const z = Math.min(2, zw, zh);
  const H = z, Wd = r * z, fx = (x0 + x1) / 2, fy = (y0 + y1) / 2;
  const tx = (L + R) / 2, ty = (availTop + availBot) / 2;
  // 横向只按动物对准，不为了铺满卡面而平移（平移会把动物推到分数条下面）；露出的边由模糊背景接上
  const left = tx - fx * Wd;
  const top = ty - fy * H;
  return { position: "absolute", width: `${Wd / a * 100}%`, height: `${H * 100}%`, left: `${left / a * 100}%`, top: `${top * 100}%`, maxWidth: "none", objectFit: "fill" };
}
/** 插画区：有授权/临摹插画时显示图片；否则按方块颜色画一幅简化风景（远山、近坡、天光），不留空白。 */
const SCENE: Record<number, [string, string, string, string]> = {
  1: ["#cfe9ee", "#7fbfd0", "#3f8ea8", "#24607a"], 2: ["#e6e6ea", "#b3b6c0", "#7f838f", "#555965"], 3: ["#f2dcc8", "#c99a7a", "#8f5a43", "#5e3527"],
  4: ["#eef2c8", "#b8cc6e", "#7a9a36", "#4c6a22"], 5: ["#fff2c4", "#f4cf63", "#d99a2b", "#a86b1b"], 6: ["#f8dbe0", "#e79aa9", "#c45672", "#8e2f4c"],
};
function Scene({ id }: { id: number }) {
  const [art, setArt] = useState(true);
  // 竖版插画（新出的 63:88 图）直接铺满整张卡；横版旧图按 BOX 取景
  const [portrait, setPortrait] = useState(false);
  const c = card(id), [sky, far, mid, near] = SCENE[cubeColor(id)];
  return (
    <span className="hm-art" aria-hidden="true">
      <svg viewBox="0 0 60 90" preserveAspectRatio="xMidYMid slice">
        <defs><linearGradient id={`hm-sky-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={sky} /><stop offset="1" stopColor={far} /></linearGradient></defs>
        <rect width="60" height="90" fill={`url(#hm-sky-${id})`} />
        <circle cx={44 - (id % 5) * 6} cy={16 + (id % 3) * 3} r="7" fill="#fff" opacity=".45" />
        <path d={`M0 ${44 + (id % 4) * 2} Q15 ${34 + (id % 3) * 3} 30 ${42} T60 ${38 + (id % 5)} V90 H0Z`} fill={far} opacity=".9" />
        <path d={`M0 58 Q${18 + (id % 4) * 3} 46 34 56 T60 52 V90 H0Z`} fill={mid} />
        <path d={`M0 70 Q22 62 40 70 T60 68 V90 H0Z`} fill={near} />
        {c.spirit && <g fill="#fff" opacity=".6">{[8, 22, 47, 52, 15].map((x, i) => <circle key={i} cx={x} cy={10 + i * 7} r=".9" />)}</g>}
      </svg>
      {art && !portrait && <img className="hm-art-blur" src={`/assets/hm/cards/${id}.webp`} alt="" loading="lazy" />}
      {art && <img className={portrait ? "hm-art-full" : undefined} src={`/assets/hm/cards/${id}.webp`} alt="" loading="lazy"
        style={portrait ? undefined : artFrame(id)} onError={() => setArt(false)}
        onLoad={e => { const im = e.currentTarget; if (im.naturalHeight > im.naturalWidth) setPortrait(true); }} />}
    </span>
  );
}

// 正式竖图通过逐张验收后在此登记；没有成图的扩展不向网络请求占位资源。
// 扩展卡竖版插画：霸王龙 42、律动 100–109、精灵 110–119（504×704 无字原画）
const EXPANSION_PORTRAITS: Readonly<Record<number,string>> = Object.fromEntries(
  [42, ...Array.from({ length: 20 }, (_, k) => 100 + k)].map(id => [id, `/assets/hm/cards/${id}.webp`]));
function ExpansionScene({id}:{id:number}) {
  const src=EXPANSION_PORTRAITS[id];
  const [failed,setFailed]=useState(false);
  return <span className="hm-art hm-x-placeholder" aria-hidden="true">{src&&!failed&&<img className="hm-art-full" src={src} alt="" loading="lazy" onError={()=>setFailed(true)}/>}</span>;
}
/** 卡牌立体感：指针移过时卡面随位置微微倾斜，并有一道反光跟着走。 */
function tilt(e: React.PointerEvent<HTMLButtonElement>) {
  if (e.pointerType === "touch") return;
  const el = e.currentTarget, r = el.getBoundingClientRect();
  const px = (e.clientX - r.left) / r.width - .5, py = (e.clientY - r.top) / r.height - .5;
  el.style.setProperty("--ry", `${(px * 14).toFixed(1)}deg`); el.style.setProperty("--rx", `${(-py * 12).toFixed(1)}deg`);
  el.style.setProperty("--gx", `${((px + .5) * 100).toFixed(0)}%`); el.style.setProperty("--gy", `${((py + .5) * 100).toFixed(0)}%`);
  el.classList.add("tilting");
}
function untilt(e: React.PointerEvent<HTMLButtonElement>) { const el = e.currentTarget; el.classList.remove("tilting"); el.style.removeProperty("--rx"); el.style.removeProperty("--ry"); }

export function Card({ id, placed = 0, onClick, active, mini, hint, lit, label, inspect }: {
  id: number; placed?: number; onClick?: () => void; active?: boolean; mini?: boolean; hint?: string; lit?: boolean; label?: string; inspect?: () => void;
}) {
  const timer = React.useRef<number | undefined>(undefined);
  const held = React.useRef(false);
  const cancel = () => window.clearTimeout(timer.current);
  React.useEffect(() => cancel, []);
  const c = card(id), sprite = isSprite(id), band = sprite ? ["#ad8fc8","#76528c"] : TOP[cubeColor(id)];
  return (
    <button className={`hm-card${c.spirit ? " spirit" : ""}${sprite ? " hm-x-sprite" : ""}${active ? " active" : ""}${mini ? " mini" : ""}${lit ? " lit" : ""}`}
      onPointerMove={tilt} onPointerLeave={e => { cancel(); untilt(e); }}
      onPointerDown={() => {
        held.current = false;
        if (inspect) timer.current = window.setTimeout(() => { held.current = true; inspect(); }, 430);
      }}
      onContextMenu={e => inspect && e.preventDefault()} onPointerCancel={cancel} onPointerUp={cancel}
      onClick={e => {
        if (held.current && e.detail) return;
        if (inspect && (e.target as Element).closest(".hm-peek")) inspect();
        else onClick?.();
      }} disabled={!onClick} data-card={id} aria-label={label ?? `${c.zh}${c.spirit ? "（自然之灵）" : ""}`}
      style={{ ["--band" as string]: band[1], ["--band2" as string]: band[0] }}>
      {id < 42 ? <Scene id={id} /> : <ExpansionScene id={id} />}
      {inspect && <span className="hm-peek">看</span>}
      <span className="hm-strip">
        {sprite ? <>{[1,2].map(n => <span key={n} title={n <= placed ? "已放入版图" : "仍在卡上"} className={n <= placed ? "past" : ""}>◆</span>)}</> : c.spirit ? <span className="hm-strip-spirit">灵</span> : [...c.points].reverse().map((v, ri) => {
          const i = c.points.length - 1 - ri;
          return <span key={i} className={i < placed - 1 ? "past" : i === placed - 1 ? "now" : ""}>{v}</span>;
        })}
      </span>
      <span className="hm-card-name">{c.zh}</span>
      <span className="hm-card-pat"><Pattern id={id} /></span>
      {c.spirit && !mini && <span className="hm-card-rule">{id === 42 ? "相连的动物，每只 2 分" : SPIRIT_TEXT[c.en]}</span>}
      {hint && <span className="hm-card-hint">{hint}</span>}
    </button>
  );
}
