import React, { useId } from "react";
import { CARDS, KIND_NAME, TRICK_NAME, cardText, type House } from "../../../../packages/night-ninja/src/index.ts";

/**
 * 忍者之夜的「多层剪纸灯箱」画风（参照 Ben Charman 原版卡面的构图与配色，图形全部原创、用 SVG 生成）：
 * 背光渐变 + 月亮 + 三层错落的剪纸山影（每层投影）+ 纯黑剪影人物。
 */

type Pal = [string, string, string, string]; // 光、主色、深、最深
export const PALETTE: Record<string, Pal> = {
  spy: ["#cfe6ff", "#4b7fca", "#1b2f61", "#0a1230"],
  mystic: ["#f2ddff", "#9157cf", "#3d1f66", "#170a29"],
  trickster: ["#ffe9b8", "#e99632", "#7c3d12", "#2b1306"],
  blind: ["#ffd6c6", "#d4472f", "#701616", "#23070a"],
  shinobi: ["#ffc9d3", "#b8284a", "#5c0e22", "#1d040c"],
  monk: ["#d9fff1", "#33a98c", "#134b40", "#061b17"],
  martyr: ["#fff3c9", "#d9a830", "#6d4b10", "#221506"],
  mastermind: ["#e3e2ff", "#6262dc", "#27255f", "#0c0b23"],
  lotus: ["#d6ecff", "#2f72c4", "#122d63", "#060f2a"],
  crane: ["#ffd9df", "#d8364f", "#6d0f22", "#22050c"],
  ronin: ["#eadcff", "#7a49c2", "#311a5c", "#110826"],
  back: ["#f6e7c9", "#3b3550", "#1c1828", "#0b0910"],
};

const INK = "#0e0a10";

/** 波浪剪纸山影 */
function ridge(seed: number, base: number, amp: number, step = 9) {
  let d = `M -2 100 L -2 ${base}`;
  for (let x = -2, i = 0; x <= 104; x += step, i++) {
    const y = base - amp * (0.5 + 0.5 * Math.sin(seed * 1.7 + i * 1.3) * Math.cos(seed * 0.6 + i * 0.7));
    d += ` Q ${x + step / 2} ${y - amp * 0.25} ${x + step} ${y}`;
  }
  return d + " L 104 100 Z";
}

const L = (pts: number[], w = 3.2) => <polyline points={pts.join(" ")} fill="none" stroke={INK} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
const Head = ({ x, y, r = 4.6, band }: { x: number; y: number; r?: number; band?: boolean }) => (
  <g>
    <circle cx={x} cy={y} r={r} fill={INK} />
    {/* 头巾飘带 */}
    <path d={`M ${x - r * 0.8} ${y - 1} q -6 -1 -9 3 q 4 -1 6 1 q -4 1 -6 5 q 5 -3 9 -6`} fill={INK} />
    {band && <rect x={x - r - 0.6} y={y - 1.3} width={r * 2 + 1.2} height={2.4} rx={1} fill="#f4e8d4" />}
  </g>
);

/** 每张牌的前景剪影 */
function Figure({ k, light }: { k: string; light: string }) {
  switch (k) {
    case "spy": // 蹲在屋檐上手搭凉棚眺望
      return (
        <g>
          <path d="M -2 80 L 30 74 L 104 70 L 104 100 L -2 100 Z" fill={INK} />
          <path d="M 18 78 l 6 -3 M 40 74 l 6 -2 M 62 72 l 6 -2 M 84 71 l 6 -2" stroke={light} strokeOpacity=".25" strokeWidth=".8" />
          <Head x={58} y={50} />
          {L([57, 55, 54, 66])}
          {L([54, 66, 47, 69, 48, 73.5])}
          {L([54, 66, 61, 68, 60, 72.5])}
          {L([57, 57, 63, 54, 62, 49.5], 2.6)}
          {L([56, 58, 49, 61, 47, 66], 2.6)}
          <path d="M 47 66 l -9 -9" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
        </g>
      );
    case "mystic": // 兜帽长袍，双手托着发光宝珠
      return (
        <g>
          <circle cx={50} cy={58} r={6.5} fill={light} opacity=".35" />
          <circle cx={50} cy={58} r={3.6} fill={light} />
          <path d="M 50 33 q -7 0 -8 9 l -9 44 h 34 l -9 -44 q -1 -9 -8 -9 z" fill={INK} />
          <path d="M 45 47 q -6 6 -1 11 M 55 47 q 6 6 1 11" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
          <circle cx={50} cy={41} r={1.1} fill={light} />
        </g>
      );
    case "shapeshifter": // 狐面忍者与身后的另一个影子
      return (
        <g>
          <g opacity=".55" transform="translate(13 -2)">
            <circle cx={50} cy={40} r={4.4} fill={INK} />
            {L([50, 45, 50, 62, 45, 84])}
            {L([50, 62, 56, 84])}
            {L([50, 48, 59, 56])}
          </g>
          <path d="M 44 40 l -2 -8 l 5 4 h 6 l 5 -4 l -2 8 q -6 6 -12 0 z" fill={INK} />
          <path d="M 47 39 l 2 1 M 53 39 l -2 1" stroke={light} strokeWidth=".9" />
          {L([50, 45, 50, 63])}
          {L([50, 63, 44, 74, 42, 85])}
          {L([50, 63, 56, 74, 58, 85])}
          {L([50, 48, 41, 54, 37, 49])}
          {L([50, 48, 58, 55, 63, 52])}
        </g>
      );
    case "gravedigger": // 铁锹与墓碑
      return (
        <g>
          <path d="M -2 84 Q 50 76 104 84 L 104 100 L -2 100 Z" fill={INK} />
          <path d="M 12 84 v -12 a 6 6 0 0 1 12 0 v 12 z M 74 84 v -15 a 7 7 0 0 1 14 0 v 15 z" fill={INK} />
          <Head x={48} y={44} />
          {L([48, 49, 50, 64])}
          {L([50, 64, 44, 74, 43, 82])}
          {L([50, 64, 57, 73, 58, 82])}
          {L([48, 52, 57, 57])}
          {L([48, 52, 56, 62])}
          {L([60, 46, 56, 76], 1.8)}
          <path d="M 53.5 75 l 5 1.2 l -1.8 7 l -5 -1.2 z" fill={INK} />
        </g>
      );
    case "troublemaker": // 高举灯笼的捣蛋鬼
      return (
        <g>
          <circle cx={66} cy={30} r={8} fill={light} opacity=".3" />
          <rect x={62} y={26} width={8} height={9} rx={3} fill={light} />
          <path d="M 66 22 v 4" stroke={INK} strokeWidth="1.2" />
          <Head x={46} y={44} />
          {L([46, 49, 48, 64])}
          {L([48, 64, 40, 73, 36, 82])}
          {L([48, 64, 55, 74, 54, 84])}
          {L([47, 52, 58, 40, 64, 23], 2.6)}
          {L([47, 53, 38, 57, 34, 52], 2.6)}
        </g>
      );
    case "merchant": // 举起天平
      return (
        <g>
          <path d="M 30 36 h 40" stroke={INK} strokeWidth="1.8" />
          <path d="M 30 36 l -5 12 h 10 z M 70 36 l -5 12 h 10 z" fill="none" stroke={INK} strokeWidth=".8" />
          <path d="M 23 48 a 7 2.6 0 0 0 14 0 z M 63 48 a 7 2.6 0 0 0 14 0 z" fill={INK} />
          <circle cx={30} cy={46.5} r={1.8} fill={light} />
          <circle cx={70} cy={46.5} r={1.8} fill={light} />
          <path d="M 50 32 v 8" stroke={INK} strokeWidth="1.6" />
          <Head x={50} y={48} />
          <path d="M 50 52 q -9 2 -11 34 h 22 q -2 -32 -11 -34 z" fill={INK} />
          {L([47, 56, 50, 40], 2.4)}
        </g>
      );
    case "thief": // 背着钱袋疾奔
      return (
        <g>
          <path d="M -2 86 L 104 82 L 104 100 L -2 100 Z" fill={INK} />
          <circle cx={36} cy={50} r={8} fill={INK} />
          <path d="M 33 42 q 3 -4 6 0" stroke={INK} strokeWidth="2" fill="none" />
          <Head x={52} y={46} />
          {L([51, 51, 46, 64])}
          {L([46, 64, 56, 70, 58, 80])}
          {L([46, 64, 38, 74, 30, 76])}
          {L([50, 54, 40, 50])}
          {L([50, 55, 61, 60, 67, 57])}
          <path d="M 70 56 h 10 M 72 61 h 12 M 69 66 h 9" stroke={light} strokeOpacity=".5" strokeWidth=".9" strokeLinecap="round" />
        </g>
      );
    case "judge": // 高帽、长刀拄地
      return (
        <g>
          <path d="M 45 30 h 10 l -1 -8 h -8 z" fill={INK} />
          <circle cx={50} cy={35} r={4.6} fill={INK} />
          <path d="M 50 40 q -12 3 -14 46 h 28 q -2 -43 -14 -46 z" fill={INK} />
          <path d="M 64 44 v 42" stroke={INK} strokeWidth="1.6" />
          <path d="M 61 48 h 6" stroke={INK} strokeWidth="1.8" />
          <path d="M 64 44 v 40" stroke={light} strokeOpacity=".35" strokeWidth=".5" />
          {L([52, 46, 63, 49], 2.6)}
        </g>
      );
    case "blind": // 蒙眼刺客，太刀斜举
      return (
        <g>
          <path d="M 70 18 L 40 60" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M 70 18 L 44 55" stroke={light} strokeOpacity=".6" strokeWidth=".5" />
          <Head x={50} y={42} band />
          {L([50, 47, 50, 64])}
          {L([50, 64, 41, 73, 36, 84])}
          {L([50, 64, 59, 73, 64, 82])}
          {L([50, 50, 44, 58, 42, 58])}
          {L([50, 50, 46, 57, 43, 57.5])}
        </g>
      );
    case "shinobi": // 腾空斩击
      return (
        <g>
          <path d="M 14 70 Q 40 30 86 22" stroke={light} strokeOpacity=".55" strokeWidth="1" fill="none" />
          <path d="M 20 76 Q 44 40 88 30" stroke={light} strokeOpacity=".3" strokeWidth=".7" fill="none" />
          <Head x={60} y={36} />
          {L([57, 40, 46, 54])}
          {L([46, 54, 34, 52, 28, 58])}
          {L([46, 54, 44, 64, 34, 70])}
          {L([55, 43, 66, 46, 72, 41], 2.6)}
          {L([55, 44, 48, 38], 2.6)}
          <path d="M 72 41 L 88 25" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
        </g>
      );
    case "monk": // 打坐僧人，身后圆镜
      return (
        <g>
          <circle cx={50} cy={46} r={19} fill="none" stroke={light} strokeWidth="2.4" opacity=".8" />
          <circle cx={50} cy={46} r={15} fill={light} opacity=".18" />
          <circle cx={50} cy={40} r={4.8} fill={INK} />
          <path d="M 50 45 q -10 2 -11 18 q -9 4 -10 10 h 42 q -1 -6 -10 -10 q -1 -16 -11 -18 z" fill={INK} />
          <path d="M 50 50 v 9" stroke={light} strokeOpacity=".4" strokeWidth=".6" />
        </g>
      );
    case "martyr": // 跪地垂首，花瓣飘落
      return (
        <g>
          {[[22, 20], [34, 32], [70, 18], [78, 38], [60, 28], [28, 46], [84, 56]].map(([x, y], i) => (
            <ellipse key={i} cx={x} cy={y} rx={1.8} ry={1} transform={`rotate(${i * 40} ${x} ${y})`} fill={light} opacity=".85" />
          ))}
          <path d="M -2 84 L 104 84 L 104 100 L -2 100 Z" fill={INK} />
          <circle cx={56} cy={54} r={4.4} fill={INK} />
          <path d="M 53 57 q -10 3 -12 15 l -6 12 h 26 l -2 -10 q 0 -12 -6 -17 z" fill={INK} />
          {L([44, 63, 56, 69], 2.4)}
        </g>
      );
    case "mastermind": // 高座上的首脑，牵着提线人偶
      return (
        <g>
          <path d="M 38 24 h 24 v 50 h -24 z" fill="none" stroke={INK} strokeWidth="2" />
          <circle cx={50} cy={34} r={4.6} fill={INK} />
          <path d="M 50 39 q -9 2 -10 20 h 20 q -1 -18 -10 -20 z" fill={INK} />
          {L([45, 46, 34, 52], 2.4)}
          {L([55, 46, 66, 52], 2.4)}
          <path d="M 34 52 L 22 72 M 34 52 L 28 72 M 66 52 L 72 72 M 66 52 L 78 72" stroke={light} strokeOpacity=".6" strokeWidth=".45" />
          {[25, 75].map((x) => (
            <g key={x}>
              <circle cx={x} cy={74} r={2.2} fill={INK} />
              {L([x, 76, x, 84, x - 3, 90], 1.8)}
              {L([x, 84, x + 3, 90], 1.8)}
              {L([x - 4, 78, x + 4, 78], 1.6)}
            </g>
          ))}
        </g>
      );
    case "lotus":
      return (
        <g>
          {[-70, -45, -22, 0, 22, 45, 70].map((a, i) => (
            <path key={a} d="M 0 0 Q -7 -9 0 -20 Q 7 -9 0 0 Z" transform={`translate(50 70) rotate(${a}) scale(${1 - Math.abs(a) / 260})`} fill={i % 2 ? INK : "#240a12"} stroke={light} strokeOpacity=".45" strokeWidth=".6" />
          ))}
          <path d="M 14 74 q 36 -9 72 0 q -36 7 -72 0 z" fill={INK} />
          <path d="M 50 74 v 12" stroke={INK} strokeWidth="2" />
          <path d="M 8 84 q 20 -3 40 0 M 52 88 q 22 -3 42 0" stroke={light} strokeOpacity=".4" strokeWidth=".7" fill="none" />
        </g>
      );
    case "crane":
      return (
        <g>
          <path d="M 18 52 Q 34 30 50 50 Q 66 26 86 36 Q 66 40 56 56 L 74 66 L 54 60 Q 50 64 44 60 Q 34 50 18 52 Z" fill={INK} />
          <path d="M 44 60 q -8 4 -16 2" stroke={INK} strokeWidth="1.4" fill="none" />
          <path d="M 74 66 l 10 6" stroke={INK} strokeWidth="1.2" />
          <circle cx={27} cy={62.5} r={1.4} fill="#c42032" />
          <path d="M -2 90 Q 30 80 60 88 T 104 86 L 104 100 L -2 100 Z" fill={INK} />
        </g>
      );
    case "ronin":
      return (
        <g>
          <path d="M -2 86 Q 50 78 104 88 L 104 100 L -2 100 Z" fill={INK} />
          <path d="M 38 46 L 50 38 L 62 46 Z" fill={INK} />
          <circle cx={50} cy={48} r={3.6} fill={INK} />
          <path d="M 50 51 q -9 3 -11 30 h 22 q -2 -27 -11 -30 z" fill={INK} />
          <path d="M 58 54 L 70 80" stroke={INK} strokeWidth="1.6" />
          {L([44, 82, 42, 88], 2.4)}
          {L([56, 82, 58, 88], 2.4)}
        </g>
      );
    case "sky": // 远处的塔影（封面、横幅用）
      return (
        <g>
          {[0, 1, 2, 3].map((t) => {
            const y = 82 - t * 7.5, w = 13 - t * 2.2;
            return (
              <g key={t}>
                <rect x={80 - w * 0.55} y={y - 4} width={w * 1.1} height={5} fill={INK} />
                <path d={`M ${80 - w - 3} ${y - 3.5} Q ${80 - w} ${y - 5} ${80 - w * 0.6} ${y - 6.5} L ${80 + w * 0.6} ${y - 6.5} Q ${80 + w} ${y - 5} ${80 + w + 3} ${y - 3.5} Q ${80 + w} ${y - 4.5} ${80 + w * 0.5} ${y - 4} L ${80 - w * 0.5} ${y - 4} Q ${80 - w} ${y - 4.5} ${80 - w - 3} ${y - 3.5} Z`} fill={INK} />
              </g>
            );
          })}
          <path d="M 80 52 v -8" stroke={INK} strokeWidth="1" />
          <rect x="66" y="82" width="28" height="18" fill={INK} />
        </g>
      );
    default: // 牌背：交叉的苦无
      return (
        <g>
          <path d="M 30 30 L 70 70 M 70 30 L 30 70" stroke={INK} strokeWidth="3" strokeLinecap="round" />
          <circle cx={50} cy={50} r={9} fill={INK} stroke={light} strokeOpacity=".5" />
          <path d="M 50 43 l 2 5 l 5 2 l -5 2 l -2 5 l -2 -5 l -5 -2 l 5 -2 z" fill={light} opacity=".8" />
        </g>
      );
  }
}

/** 角落垂下的松枝剪影（剪纸画常用的前景框） */
function Branch({ left }: { left: boolean }) {
  const tufts = [[18, 10], [28, 16], [38, 12], [12, 22], [30, 6]];
  return (
    <g transform={left ? "" : "translate(100 0) scale(-1 1)"}>
      <path d="M -2 4 Q 20 8 44 14 Q 30 14 18 18 Q 10 20 -2 26 Z" fill={INK} />
      {tufts.map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y}) rotate(${i * 25 - 30})`}>
          {[-50, -25, 0, 25, 50].map((a) => (
            <path key={a} d="M 0 0 L 0 -7" transform={`rotate(${a})`} stroke={INK} strokeWidth="1.1" strokeLinecap="round" />
          ))}
        </g>
      ))}
    </g>
  );
}

/** Codex 重绘的原版风格插画：/assets/night-ninja/<名字>.webp。图还没放进来时自动退回 SVG。 */
export function Pic({ name }: { name: string }) {
  return <img className="nn-pic" src={`/assets/night-ninja/${name}.webp`} alt="" decoding="async" onError={(e) => (e.currentTarget.style.display = "none")} />;
}

/** 剪纸灯箱场景（正方形） */
export function PaperScene({ k, pal, seed = 1, moon = [30, 28], branch = false }: { k: string; pal?: Pal; seed?: number; moon?: [number, number]; branch?: boolean }) {
  const uid = useId().replace(/:/g, "");
  const P = pal ?? PALETTE[k] ?? PALETTE.back;
  const [lt, main, deep, deepest] = P;
  return (
    <svg className="nn-scene" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id={`g${uid}`} cx={moon[0] / 100} cy={moon[1] / 100} r=".95">
          <stop offset="0" stopColor={lt} />
          <stop offset=".28" stopColor={main} />
          <stop offset=".7" stopColor={deep} />
          <stop offset="1" stopColor={deepest} />
        </radialGradient>
        <filter id={`s${uid}`} x="-10%" y="-10%" width="120%" height="130%">
          <feDropShadow dx="0" dy="-1.1" stdDeviation="1.1" floodColor="#000" floodOpacity=".55" />
        </filter>
        <filter id={`b${uid}`}>
          <feGaussianBlur stdDeviation="3" />
        </filter>
      </defs>
      <rect width="100" height="100" fill={`url(#g${uid})`} />
      <circle cx={moon[0]} cy={moon[1]} r="15" fill={lt} opacity=".55" filter={`url(#b${uid})`} />
      <circle cx={moon[0]} cy={moon[1]} r="9.5" fill="#fffaf0" opacity=".92" />
      <g filter={`url(#s${uid})`}>
        <path d={ridge(seed, 66, 16, 11)} fill={main} opacity=".85" />
        <path d={ridge(seed + 3, 76, 12, 8)} fill={deep} />
        <path d={ridge(seed + 7, 86, 8, 7)} fill={deepest} />
        {branch && <Branch left={moon[0] > 50} />}
        <g transform="translate(50 96) scale(1.18) translate(-50 -96)">
          <Figure k={k} light={lt} />
        </g>
      </g>
      <rect width="100" height="100" fill="none" stroke="#000" strokeOpacity=".35" strokeWidth="3" />
    </svg>
  );
}

const sceneKey = (id: number) => CARDS[id].trick ?? CARDS[id].kind;
const palKey = (id: number) => CARDS[id].kind;
const MOONS: Record<string, [number, number]> = { spy: [28, 26], mystic: [50, 24], blind: [68, 26], shinobi: [74, 24], monk: [50, 46], martyr: [70, 26], mastermind: [50, 20] };

/** 忍者牌（照原版版式）：上方剪纸插画，下方白色弧形底栏写牌名，右下角彩色圆章是编号 */
export function NinjaCard({ id, size = "md", selected, dim, onClick, showText = true }: { id: number | null; size?: "sm" | "md" | "lg"; selected?: boolean; dim?: boolean; onClick?: () => void; showText?: boolean }) {
  const Tag = onClick ? "button" : "div";
  if (id === null || id < 0)
    return (
      <Tag className={`nn-card back ${size}`} onClick={onClick} type={onClick ? "button" : undefined}>
        <div className="nn-art"><PaperScene k="back" seed={3} moon={[50, 50]} /><Pic name="back" /></div>
      </Tag>
    );
  const c = CARDS[id];
  const name = c.trick ? TRICK_NAME[c.trick] : KIND_NAME[c.kind];
  const stage = ["spy", "mystic", "trickster", "blind", "shinobi"].indexOf(c.kind);
  const sub = c.trick ? "骗徒" : stage >= 0 ? `第 ${stage + 1} 阶段` : c.kind === "mastermind" ? "揭示" : "反应";
  return (
    <Tag className={`nn-card ${size} k-${c.kind}${selected ? " selected" : ""}${dim ? " dim" : ""}${showText ? "" : " notext"}`} onClick={onClick} type={onClick ? "button" : undefined} aria-label={`${name}${c.n ? " " + c.n : ""}：${cardText(id)}`}>
      <div className="nn-art"><PaperScene k={sceneKey(id)} pal={PALETTE[palKey(id)]} seed={id + 2} moon={MOONS[c.kind]} /><Pic name={sceneKey(id)} /></div>
      <div className="nn-foot">
        <div className="nn-foot-row">
          <b className="nn-card-name">{name}</b>
          <i className="nn-card-n">{c.n > 0 ? c.n : c.kind === "mastermind" ? "◆" : "↺"}</i>
        </div>
        {size !== "sm" && <small className="nn-card-kind">{sub}</small>}
        {showText && size !== "sm" && <p className="nn-card-text">{cardText(id)}</p>}
      </div>
    </Tag>
  );
}

/** 流派牌（照原版版式）：宝塔插画铺满，等级写在塔身圆窗处，底栏写派名 */
export function HouseCard({ house, size = "md", hidden, stale }: { house: House | null; size?: "sm" | "md" | "lg"; hidden?: boolean; stale?: boolean }) {
  if (!house || hidden)
    return (
      <div className={`nn-house back ${size}`}>
        <div className="nn-art"><PaperScene k="back" seed={9} moon={[50, 50]} /><Pic name="house-back" /></div>
      </div>
    );
  const k = house.side;
  return (
    <div className={`nn-house ${size} h-${k}${stale ? " stale" : ""}`}>
      <div className="nn-art">
        <PaperScene k={k} seed={k === "lotus" ? 4 : k === "crane" ? 6 : 8} moon={[50, 30]} />
        <Pic name={k} />
        <i className="nn-house-rank">{k === "ronin" ? "✕" : house.rank}</i>
      </div>
      <div className="nn-foot"><b className="nn-card-name">{k === "lotus" ? "莲花" : k === "crane" ? "仙鹤" : "浪人"}</b><small>{k === "ronin" ? "独行" : "流派"}</small></div>
    </div>
  );
}

/** 荣誉标记：银色四角手里剑，数字按分值上色（2 蓝、3 紫、4 红，和原版一样） */
export function Shuriken({ value, size = 34, hidden }: { value?: number; size?: number; hidden?: boolean }) {
  const col = value === 2 ? "#2f5fb3" : value === 3 ? "#6b3fa8" : value === 4 ? "#b3202f" : "#5d5566";
  return (
    <svg className="nn-shuriken" width={size} height={size} viewBox="0 0 40 40" aria-label={hidden || !value ? "荣誉标记" : `${value} 分荣誉标记`}>
      <defs>
        <linearGradient id="nn-steel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f6f6f8" /><stop offset=".55" stopColor="#c9c8d0" /><stop offset="1" stopColor="#8f8d99" /></linearGradient>
      </defs>
      <g transform="translate(20 20)">
        <path d="M 0 -19 L 4.5 -4.5 L 19 0 L 4.5 4.5 L 0 19 L -4.5 4.5 L -19 0 L -4.5 -4.5 Z" transform="rotate(12)" fill="url(#nn-steel)" stroke="#55525e" strokeWidth=".8" strokeLinejoin="round" />
        <circle r="2" cy="0" fill="none" />
        {/* 小图标只当符号用，不写字 */}
        {size > 24 && <text y="4.6" textAnchor="middle" fontSize="13" fontWeight="900" fontStyle="italic" fill={hidden || !value ? "#6d6878" : col}>{hidden || !value ? "?" : value}</text>}
      </g>
    </svg>
  );
}
