/** 卡牌：仿实体卡版式——上方插画区（有授权插画时显示 /assets/hm/cards/<id>.webp，否则用自绘风景渐变），
 * 下方栖息地图示，右侧竖排分数阶梯。不使用原版美术。 */
import React, { useState } from "react";
import { card, cardBand, isSprite } from "../../../../packages/shared/src/hm/engine.ts";
import { Stack, Defs, TOP } from "./tokens.tsx";

const hexPts = (x: number, y: number, s: number) =>
  Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 3) * i; return `${(x + s * Math.cos(a)).toFixed(1)},${(y + s * Math.sin(a)).toFixed(1)}`; }).join(" ");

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

export function Pattern({ id, size = 9 }: { id: number; size?: number }) {
  const c = card(id), k = size / 9;
  const pts = c.pattern.map(([q, r, st]) => ({ x: q * 0.75 * 26 * k, y: (r + q / 2) * 22.5 * k, st, cube: q === 0 && r === 0 }));
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y), pad = 15 * k;
  const minx = Math.min(...xs) - pad, miny = Math.min(...ys) - pad - 8 * k, w = Math.max(...xs) - minx + pad, h = Math.max(...ys) - miny + pad;
  return (
    <svg viewBox={`${minx} ${miny} ${w} ${h}`} className="hm-pattern" aria-label="栖息地图案"><Defs />
      {[...pts].sort((a, b) => a.y - b.y).map((p, i) => (
        <g key={i}>
          <polygon points={hexPts(p.x, p.y, 12.5 * k)} fill="#f4efe2" fillOpacity=".92" stroke="#fff" strokeOpacity=".6" strokeWidth={k} />
          <Stack stack={p.st[0] === 0 ? [3, 6] : p.st} x={p.x} y={p.y + 3 * k} size={size} />
          {p.cube && <rect x={p.x - 4.5 * k} y={p.y - 8 * k - (p.st.length - 1) * 3.6 * k} width={9 * k} height={9 * k} rx={1.8 * k} fill={isSprite(id) ? "#bc87e4" : id === 42 ? "#f6f3ed" : "#f0a325"} stroke={isSprite(id) ? "#562978" : "#8a4a00"} strokeWidth={0.7 * k} />}
        </g>
      ))}
    </svg>
  );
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
const EXPANSION_PORTRAITS: Readonly<Record<number,string>> = {};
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

export function Card({ id, placed = 0, onClick, active, mini, hint, lit, label }: {
  id: number; placed?: number; onClick?: () => void; active?: boolean; mini?: boolean; hint?: string; lit?: boolean; label?: string;
}) {
  const c = card(id), sprite = isSprite(id), band = sprite ? ["#ad8fc8","#76528c"] : TOP[cubeColor(id)];
  return (
    <button className={`hm-card${c.spirit ? " spirit" : ""}${sprite ? " hm-x-sprite" : ""}${active ? " active" : ""}${mini ? " mini" : ""}${lit ? " lit" : ""}`}
      onPointerMove={tilt} onPointerLeave={untilt} onClick={onClick} disabled={!onClick} data-card={id} aria-label={label ?? `${c.zh}${c.spirit ? "（自然之灵）" : ""}`}
      style={{ ["--band" as string]: band[1], ["--band2" as string]: band[0] }}>
      {id < 42 ? <Scene id={id} /> : <ExpansionScene id={id} />}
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
