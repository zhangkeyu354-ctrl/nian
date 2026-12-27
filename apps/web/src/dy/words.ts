import { kindOf, nameOf } from "../../../../packages/collect/src/data.ts";
import type { Beat } from "../../../../packages/collect/src/engine.ts";
import { WAY } from "./bits.tsx";

const of = (c: number) => nameOf(kindOf(c)), DECK = ["左边那摞", "右边那摞"];
/** 记录里的一句话。不值得说的给空串 */
export function story(b: Beat, name: (i: number) => string): string {
  const whose = (seat: number, row: number) => seat === row ? "自己" : name(row);
  switch (b.t) {
    case "deal": return `第 ${b.round} 轮开始，${name(b.first)}先来`;
    case "turn": case "skip": return "";
    case "draw": return `${name(b.seat)}从${DECK[b.deck]}翻出${of(b.card)}${b.must ? "，必须收下" : ""}`;
    case "back": return `${name(b.seat)}把${of(b.card)}放回${DECK[b.deck]}顶上`;
    case "place": return `${name(b.seat)}把${of(b.card)}放在最${b.side === "l" ? "左" : "右"}边`;
    case "bite": return b.own ? `${name(b.seat)}的螳螂拿掉自己的${of(b.card)}` : `${name(b.seat)}的鳄鱼叼走${whose(b.seat, b.row)}的${of(b.card)}`;
    case "shift": return `${name(b.seat)}的螃蟹把${whose(b.seat, b.row)}的${of(b.card)}挪到第 ${b.to + 1} 张`;
    case "swap": return `${name(b.seat)}的猴子和${whose(b.seat, b.row)}的${of(b.card)}换了位置`;
    case "guess": return `${name(b.seat)}猜${nameOf(b.kind)}，翻出${of(b.card)}，${b.hit ? "猜中" : "没中"}`;
    case "trade": return `${name(b.seat)}的孔雀把${whose(b.seat, b.row)}的${of(b.card)}换成${of(b.fresh)}`;
    case "pair": return `${name(b.row)}的两只变色龙碰头，都回了${DECK[b.deck]}底下`;
    case "again": return `${name(b.seat)}有螃蟹，再来一回合`;
    case "refill": return `${DECK[b.to]}空了，从另一摞底下分来 ${b.n} 张`;
    case "crown": return `${name(b.seat)}凑成${b.proofs.map(p => WAY[p.way]).join("、")}，拿到${b.full ? "整冠" : "一枚半冠"}`;
    case "tie": return "牌翻完了，这一轮没人赢";
    case "win": return `${b.seats.map(name).join("、")}赢下全场`;
  }
}
