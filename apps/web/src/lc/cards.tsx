import type { ReactNode } from "react";
import { CAKE_PRICE, cardName, DISH_PRICES, type Card, type Placed } from "../../../../packages/la-cuenta/src/index.ts";

/**
 * 牌面插画：Dot 的图到位后把文件名（不带 .webp）加进这里就会自动换上，没到的继续用下面的线稿。
 * 文件放 public/assets/lc/<名字>.webp，命名见 docs/la-cuenta/图片指令_给Dot.md
 */
export const ART_READY = new Set<string>([]);
const FILE: Record<Exclude<Card["k"], "dish">, string> = {
  burnt: "burnt", wine: "wine", coffee: "coffee", cake: "cake", wc: "toilet", reverse: "reverse", upgrade: "premium", half: "half", split: "dutch", tip: "tip",
};
export const artName = (c: Pick<Card, "k" | "c" | "p">) =>
  c.k === "dish" ? "vmf"[c.c!] + (DISH_PRICES.indexOf(c.p as (typeof DISH_PRICES)[number]) + 1) : FILE[c.k];
export const TONE: Record<Exclude<Card["k"], "dish">, string> = {
  burnt: "burnt", wine: "wine", coffee: "coffee", cake: "cake", wc: "act", reverse: "act", upgrade: "act", half: "pay", split: "pay", tip: "pay",
};
const toneOf = (c: Pick<Card, "k" | "c">) => (c.k === "dish" ? ["veg", "meat", "fish"][c.c!] : TONE[c.k]);

const L = "#4a2a1c";
/** 一盘菜：盘沿花纹按类别分色，菜按价格换摆法 */
function Dish({ c, p }: { c: number; p: number }) {
  const rim = ["#e0862f", "#3f74b8", "#3d9270"][c];
  const [a, b, d] = [["#7d9c33", "#a9c24d", "#d2573a"], ["#8c4322", "#b96835", "#e0a24d"], ["#e79870", "#f2c3a5", "#bf5a47"]][c];
  const n = DISH_PRICES.indexOf(p as (typeof DISH_PRICES)[number]);
  const bits = Array.from({ length: 5 + (n % 4) }, (_, i) => {
    const t = (i / (5 + (n % 4))) * Math.PI * 2 + n * 0.7, r = i % 3 === 0 ? 5 : 13;
    return { x: 40 + Math.cos(t) * r, y: 27 + Math.sin(t) * r * 0.42 - (i % 3 === 0 ? 5 : 0), i };
  }).sort((u, v) => u.y - v.y);
  return (
    <svg viewBox="0 0 80 52" aria-hidden="true">
      <ellipse cx="40" cy="32" rx="37" ry="17.5" fill="#fffaf0" stroke={L} strokeWidth="1.1" />
      <ellipse cx="40" cy="31.5" rx="33" ry="14.8" fill="none" stroke={rim} strokeWidth="2.6" strokeDasharray="4.2 3" />
      <ellipse cx="40" cy="31" rx="25" ry="10.6" fill="#f3e8d6" />
      {bits.map(({ x, y, i }) => {
        const fill = [a, b, a, d, b][(i + n) % 5];
        return n % 3 === 0 ? <ellipse key={i} cx={x} cy={y} rx="7.4" ry="6" fill={fill} stroke={L} strokeWidth="1" />
          : n % 3 === 1 ? <rect key={i} x={x - 7} y={y - 5} width="14" height="10.500" rx="3.5" fill={fill} stroke={L} strokeWidth="1" transform={`rotate(${i * 31 - 40} ${x} ${y})`} />
          : <path key={i} d={`M${x - 8} ${y + 3}q1-11 9-9t7 8q-4-4-8-1t-8 2z`} fill={fill} stroke={L} strokeWidth="1" />;
      })}
      <path d="M34 15q3-4 7-1M44 17q3-3 5 0" stroke="#5f7d27" strokeWidth="1.600" fill="none" strokeLinecap="round" />
    </svg>
  );
}
const s = { stroke: L, strokeWidth: 1.3, strokeLinejoin: "round", strokeLinecap: "round" } as const;
const ICON: Record<Exclude<Card["k"], "dish">, ReactNode> = {
  burnt: <><ellipse cx="40" cy="36" rx="34" ry="13" fill="#fffaf0" {...s} /><path d="M24 34q-3-9 6-10 5-6 11-1 9-2 11 6 6 4 0 8-13 5-28-3z" fill="#2a2222" {...s} /><path d="M31 24q-5-7 1-13 0 5 4 6 0-9 7-14-1 7 4 10 3 5-1 11-6 4-15 0z" fill="#f0762b" {...s} /><path d="M37 24q-3-4 2-9 5 4 3 9-2 2-5 0z" fill="#ffd257" /></>,
  wine: <><path d="M25 3h8v12q7 4 7 12v21H18V27q0-8 7-12z" fill="#3d1a37" {...s} /><rect x="18" y="28" width="22" height="12" fill="#f5ead2" {...s} /><circle cx="27" cy="33" r="1.8" fill="#7b2b55" /><circle cx="31" cy="33" r="1.8" fill="#7b2b55" /><circle cx="29" cy="36" r="1.800" fill="#7b2b55" /><path d="M48 14h17q2 17-8 19v11h6v3H50v-3h5V33q-9-2-7-19z" fill="#fffaf0" fillOpacity=".85" {...s} /><path d="M49 22h15q-1 9-7.500 9T49 22z" fill="#a3263f" /></>,
  coffee: <><ellipse cx="38" cy="43" rx="31" ry="7" fill="#fffaf0" {...s} /><path d="M17 15h41q1 27-20 27T17 15z" fill="#fffdf8" {...s} /><ellipse cx="37.500" cy="15" rx="20.500" ry="5.500" fill="#5a2f1b" {...s} /><path d="M57 20q11-1 9 8t-13 6" fill="none" stroke={L} strokeWidth="5" /><path d="M57 20q11-1 9 8t-13 6" fill="none" stroke="#fffdf8" strokeWidth="2.600" /><path d="M31 8q-3-3 0-6M41 8q-3-3 0-6" fill="none" stroke="#a58a77" strokeWidth="1.800" /></>,
  cake: <><ellipse cx="40" cy="45" rx="33" ry="6" fill="#fffaf0" {...s} /><path d="M14 28h52v14q-26 7-52 0z" fill="#8d4a2c" {...s} /><path d="M13 28q0-9 12-9h30q12 0 12 9-3 8-9 2-4 8-10 1-4 7-9 0-5 7-10-1-6 6-16-2z" fill="#fff6ea" {...s} /><rect x="38" y="8" width="4.500" height="12" fill="#7fc0c4" {...s} /><path d="M40 1q4 4 0 7-4-3 0-7z" fill="#ff9a35" {...s} /><circle cx="26" cy="20" r="3" fill="#d23c44" {...s} /><circle cx="54" cy="20" r="3" fill="#d23c44" {...s} /></>,
  wc: <><rect x="20" y="3" width="36" height="46" rx="2" fill="#8a5735" {...s} /><path d="M24 7l24 4v38l-24-2z" fill="#c98a55" {...s} /><path d="M28 14l15 2v10l-15-1zM28 30l15 1v11l-15-1z" fill="#b87645" {...s} /><circle cx="45" cy="29" r="1.800" fill="#ffd257" {...s} /><path d="M50 24q9-3 11 3l-2 6q-4 3-9 1z" fill="#f2bd94" {...s} /><rect x="58" y="16" width="9" height="16" rx="2" fill="#2f3540" {...s} transform="rotate(12 62 24)" /></>,
  reverse: <><path d="M14 23Q18 7 40 7q17 0 24 11l5-4 1 17-16-4 5-4Q53 15 40 15q-14 0-17 9z" fill="#ffcf57" {...s} /><path d="M66 31Q62 47 40 47q-17 0-24-11l-5 4-1-17 16 4-5 4q6 8 19 8 14 0 17-9z" fill="#fff3d8" {...s} /></>,
  upgrade: <><ellipse cx="40" cy="43" rx="33" ry="6.500" fill="#e8e4dc" {...s} /><path d="M13 40Q14 15 40 15t27 25z" fill="#d5d8dc" {...s} /><path d="M20 35q2-14 15-16" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" /><circle cx="40" cy="11" r="4" fill="#ffcf57" {...s} /></>,
  half: <><path d="M20 5l20 2-3 9 4 8-5 9 3 13-20-2z" fill="#fffaf0" {...s} /><path d="M46 7l19 1-1 38-19 1-2-12 4-9-3-9z" fill="#fffaf0" {...s} /><path d="M24 14l9 1M24 21l8 1M24 28l7 1M50 16l9 0M51 23l8 0M50 30l9 0" stroke="#b79c82" strokeWidth="2" /></>,
  split: <><path d="M12 12h17v26q-8 5-17 0zM51 12h17v26q-8 5-17 0z" fill="#f0a93b" {...s} /><path d="M31 16h18v28q-9 5-18 0z" fill="#ffc257" {...s} /><path d="M10 13q3-8 10-5 9-3 11 5-10 5-21 0zM49 13q3-8 10-5 9-3 11 5-10 5-21 0zM29 17q3-8 11-6 9-2 11 6-11 5-22 0z" fill="#fffdf6" {...s} /></>,
  tip: <><path d="M22 14h36l3 7v24q-21 6-42 0V21z" fill="#cfe5e2" fillOpacity=".75" {...s} /><path d="M27 6l16-3 5 16-17 3z" fill="#7fae63" {...s} /><path d="M41 10l14-2 1 14-15 1z" fill="#94c274" {...s} /><ellipse cx="33" cy="40" rx="8" ry="4" fill="#ffcf57" {...s} /><ellipse cx="46" cy="41" rx="8" ry="4" fill="#ffcf57" {...s} /><ellipse cx="40" cy="35" rx="8" ry="4" fill="#ffdc80" {...s} /></>,
};
export function Art({ card }: { card: Pick<Card, "k" | "c" | "p"> }) {
  const f = artName(card);
  if (ART_READY.has(f)) return <img className="lc-art" src={`/assets/lc/${f}.webp`} alt="" draggable={false} />;
  if (card.k === "dish") return <span className="lc-art"><Dish c={card.c!} p={card.p!} /></span>;
  return <span className="lc-art"><svg viewBox="0 0 80 52" aria-hidden="true">{ICON[card.k]}</svg></span>;
}
export const signed = (n: number) => (n < 0 ? "−" + -n : String(n));
const priceOf = (c: Pick<Card, "k" | "p">) => (c.k === "dish" || c.k === "burnt" ? c.p! : c.k === "cake" ? CAKE_PRICE : null);
/** 读屏和提示用的全名 */
export const fullName = (c: Pick<Card, "k" | "c" | "p">) => { const p = priceOf(c); return cardName(c) + (p === null ? "" : ` ${signed(p)}`); };

export function CardFace({ card, x = 1, className = "", ...rest }: { card: Pick<Card, "k" | "c" | "p">; x?: number; className?: string } & React.ButtonHTMLAttributes<HTMLButtonElement> & { [k: `data-${string}`]: unknown }) {
  const price = priceOf(card);
  const cls = `lc-card t-${toneOf(card)} ${className}`;
  const inner = (
    <>
      {price !== null && <span className={"lc-price" + (price < 0 || card.k === "burnt" ? " off" : "")}>{signed(price * x)}</span>}
      {x > 1 && <span className="lc-x">×{x}</span>}
      <Art card={card} />
      <span className="lc-name">{cardName(card)}</span>
    </>
  );
  return rest.onClick ? <button type="button" className={cls} aria-label={fullName(card)} {...rest}>{inner}</button> : <span className={cls} {...(rest as object)}>{inner}</span>;
}
/** 压在下面的菜只露一条边：价格和菜名 */
export function Strip({ p, lane }: { p: Placed; lane: number }) {
  return <span className={`lc-strip t-${p.card.k === "burnt" ? "burnt" : ["veg", "meat", "fish", "wine"][lane]}`}>{lane === 3 ? "红酒" : <><b>{signed(p.card.p! * p.x)}</b>{cardName(p.card)}</>}</span>;
}
