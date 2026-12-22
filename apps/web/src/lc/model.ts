import { CAT_NAME, cardName, wineTotal, type LCEvent, type LCView, type Placed } from "../../../../packages/la-cuenta/src/index.ts";
import { artName, signed } from "./cards.tsx";

/** 小票上的一行行：按上菜顺序，红酒合成最后一行 */
export function billLines(placed: Placed[], bottles: number): { name: string; amount: number; art: string }[] {
  const lines = placed.flatMap((p) => {
    const x = p.x > 1 ? ` ×${p.x}` : "";
    if (p.card.k === "dish") return [{ name: cardName(p.card) + x, amount: p.card.p! * p.x, art: artName(p.card) }];
    if (p.card.k === "burnt") return [{ name: `${CAT_NAME[p.cat!]}烧焦了${x}`, amount: p.card.p! * p.x, art: artName(p.card) }];
    if (p.card.k === "cake") return [{ name: "生日蛋糕", amount: 40, art: artName(p.card) }];
    return [];
  });
  return bottles ? [...lines, { name: `红酒 ${bottles} 瓶`, amount: wineTotal(bottles), art: artName({ k: "wine" }) }] : lines;
}
/** 一句话记录 */
export function eventText(e: LCEvent, name: (i: number) => string): string {
  switch (e.t) {
    case "round": return `第 ${e.round} 家店，${name(e.seat)}先点`;
    case "redeal": return `${name(e.seat)}没有能出的牌，换了一手`;
    case "play": {
      const c = e.card, who = name(e.seat);
      if (c.k === "dish") return `${who}点了${cardName(c)}${e.x > 1 ? `，升级成 ${e.amount}` : ` ${e.amount}`}`;
      if (c.k === "wine") return `${who}上了一瓶红酒，加 ${e.amount}`;
      if (c.k === "burnt") return `${who}说${CAT_NAME[e.cat!]}烧焦了${e.amount ? `，账单 ${signed(e.amount)}` : ""}`;
      return `${who}${{ reverse: "换了出牌方向", wc: "去上厕所了", coffee: "喝上了咖啡", cake: "过生日，加 40" }[c.k as "wc"] ?? cardName(c)}`;
    }
    case "pass": return `${name(e.seat)}是寿星，这次没出牌`;
    case "call": return e.forced ? `${name(e.seat)}没牌可出，只好买单` : e.grab ? `${name(e.seat)}抢着买单` : `${name(e.seat)}主动买单`;
    case "tip": return `${name(e.seat)}加了小费 ${e.amount}`;
    case "pay": {
      const list = e.pays.map((p) => `${name(p.seat)}付 ${p.amount}`).join("，");
      return e.mode === "split" ? `全桌平摊：${list}` : e.mode === "half" ? `一人一半：${list}` : list;
    }
    case "cleanup": return e.extra ? `${name(e.seat)}换了 ${e.dropped} 张牌，手牌上限加 1` : `${name(e.seat)}换了 ${e.dropped} 张牌`;
    case "finish": return `${e.winners.map(name).join("、")}赢了`;
  }
}
export interface Award { title: string; seats: number[]; note: string }
/** 结算称号；没有明显的人就不发 */
export function awards(v: LCView): Award[] {
  const rows = v.players.map((p, i) => ({ i, s: p.stats! })).filter((r) => r.s);
  const top = (f: (s: NonNullable<LCView["players"][number]["stats"]>) => number) => {
    const best = Math.max(...rows.map((r) => f(r.s)));
    return { best, seats: rows.filter((r) => f(r.s) === best).map((r) => r.i) };
  };
  const out: Award[] = [];
  const paid = top((s) => s.paid), tip = top((s) => s.tipped), big = top((s) => s.biggest);
  const calls = Math.min(...rows.map((r) => r.s.calls)), dodge = rows.filter((r) => r.s.calls === calls).map((r) => r.i);
  if (paid.best > 0 && paid.seats.length < 3) out.push({ title: "今晚请客王", seats: paid.seats, note: `一共付了 ${paid.best}` });
  if (big.best > 0 && big.seats.length < 3) out.push({ title: "最大一单", seats: big.seats, note: `一次掏了 ${big.best}` });
  if (dodge.length < 3) out.push({ title: "逃单高手", seats: dodge, note: calls ? `只买过 ${calls} 次单` : "一次单都没买" });
  if (tip.best > 0 && tip.seats.length < 3) out.push({ title: "小费刺客", seats: tip.seats, note: `给别人加了 ${tip.best}` });
  return out;
}
