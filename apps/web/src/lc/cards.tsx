import { CAKE_PRICE, cardName, DISH_PRICES, type Card, type Placed } from "../../../../packages/la-cuenta/src/index.ts";

const FILE: Record<Exclude<Card["k"], "dish">, string> = {
  burnt: "burnt", wine: "wine", coffee: "coffee", cake: "cake", wc: "toilet", reverse: "reverse", upgrade: "premium", half: "half", split: "dutch", tip: "tip",
};
export const artName = (c: Pick<Card, "k" | "c" | "p">) =>
  c.k === "dish" ? "vmf"[c.c!] + (DISH_PRICES.indexOf(c.p as (typeof DISH_PRICES)[number]) + 1) : FILE[c.k];
export const TONE: Record<Exclude<Card["k"], "dish">, string> = {
  burnt: "burnt", wine: "wine", coffee: "coffee", cake: "cake", wc: "act", reverse: "act", upgrade: "act", half: "pay", split: "pay", tip: "pay",
};
const toneOf = (c: Pick<Card, "k" | "c">) => (c.k === "dish" ? ["veg", "meat", "fish"][c.c!] : TONE[c.k]);

/** 牌面插画：由 scripts/build-lc-art.py 从 art-originals/lc 生成 */
export function Art({ card }: { card: Pick<Card, "k" | "c" | "p"> }) {
  return <img className="lc-art" src={`/assets/lc/${artName(card)}.webp`} alt="" draggable={false} />;
}
let loaded = false;
/** 进房间就把牌图先下好，别人打出特殊牌时不会先闪一下空牌 */
export function preloadArt() {
  if (loaded) return;
  loaded = true;
  const dishes = [0, 1, 2].flatMap((c) => DISH_PRICES.map((p) => artName({ k: "dish", c: c as Card["c"], p })));
  for (const f of ["back", "corner", "mat", "wood", "cloth", "tile0", "tile1", "tile2", "tile3", "tile4", "tile5", "face-veg", "face-meat", "face-fish", "face-wine", "face-burnt", "face-coffee", "face-cake", "face-act", "face-pay", ...dishes, ...Object.values(FILE)]) new Image().src = `/assets/lc/${f}.webp`;
}
export const signed = (n: number) => (n < 0 ? "−" + -n : String(n));
/** 账单金额；折扣比菜多时照实显示负数 */
export const euro = (n: number) => (n < 0 ? "−" : "") + "€" + Math.abs(n);
const priceOf = (c: Pick<Card, "k" | "p">) => (c.k === "dish" || c.k === "burnt" ? c.p! : c.k === "cake" ? CAKE_PRICE : null);
/** 读屏和提示用的全名 */
export const fullName = (c: Pick<Card, "k" | "c" | "p">) => { const p = priceOf(c); return cardName(c) + (p === null ? "" : ` ${signed(p)}`); };

export function CardFace({ card, x = 1, className = "", ...rest }: { card: Pick<Card, "k" | "c" | "p">; x?: number; className?: string } & React.ButtonHTMLAttributes<HTMLButtonElement> & { [k: `data-${string}`]: unknown }) {
  const price = priceOf(card);
  const cls = `lc-card t-${toneOf(card)}${price === null ? "" : " priced"} ${className}`, digits = price === null ? "" : signed(price * x);
  const inner = (
    <>
      <i className="lc-line" />
      {price !== null && <><i className="lc-arc" /><span className={"lc-price" + (price < 0 || card.k === "burnt" ? " off" : "") + (digits.length > 3 ? " long" : digits.length > 2 ? " wide" : "")}>{digits}<small>€</small></span></>}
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
