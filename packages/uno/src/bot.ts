/**
 * UNO 人机（也给断线的人代打）：只看自己的手牌和桌面公开信息，不偷看别人的牌。
 * easy：随便出一张能出的；normal：留万能牌到后面、优先压制牌少的下家、选手里最多的颜色。
 */
import { active, drawValue, sideColors, isWild, nextSeat, playable, type Card, type Color, type Command, type UNState } from "./index.ts";

export type BotLevel = "easy" | "normal";

const bestColor = (s: UNState, hand: Card[], rand: () => number): Color => {
  const cols = sideColors(s);
  const cnt = cols.map((c) => hand.filter((x) => x.c === c).length);
  const max = Math.max(...cnt);
  if (max === 0) return cols[Math.floor(rand() * 4)];
  return cols[cnt.indexOf(max)];
};

export function botMove(s: UNState, seat: number, rand: () => number, level: BotLevel = "normal"): Command | null {
  const me = s.players[seat];
  if (!me) return null;
  if (s.phase === "ROUND_END") return me.ready ? null : { type: "READY", actor: seat };
  if (s.phase === "FINISHED" || me.out) return null;
  if (me.place !== null && s.roulette?.victim !== seat) return null;

  // 别人剩 1 张没喊：有机会就抓
  if (s.unoWindow !== null && s.unoWindow !== seat && rand() < (level === "easy" ? 0.25 : 0.6)) return { type: "CATCH", actor: seat, target: s.unoWindow };

  if (s.phase === "ROULETTE") return s.roulette?.victim === seat ? { type: "PICK", actor: seat, color: bestColor(s, me.hand, rand) } : null;
  if (s.turn !== seat) {
    // 抢出：普通难度有就抢
    const jump = playable(s, seat);
    if (jump.length && level === "normal" && rand() < 0.7) return { type: "PLAY", actor: seat, id: jump[0], uno: me.hand.length === 2 };
    return null;
  }
  if (s.challengeable && level === "normal" && rand() < 0.2) return { type: "CHALLENGE", actor: seat };
  if (s.drawColor) return { type: "DRAW", actor: seat };

  const ids = playable(s, seat);
  if (!ids.length) return s.drawnId !== null ? { type: "PASS", actor: seat } : { type: "DRAW", actor: seat };

  const cards = me.hand.filter((x) => ids.includes(x.id));
  const nxt = nextSeat(s, seat);
  const nxtCount = s.players[nxt].hand.length;
  let pick: Card;
  if (level === "easy") pick = cards[Math.floor(rand() * cards.length)];
  else {
    const score = (x: Card) => {
      let v = 0;
      if (s.pending > 0) return drawValue(x.k) * -1; // 叠加时出最小的罚牌
      if (isWild(x.k)) v -= me.hand.length > 3 ? 40 : 0; // 万能留到后面
      if (drawValue(x.k) || x.k === "skip" || x.k === "skall") v += nxtCount <= 2 ? 30 : 5;
      if (x.k === "dall") v += 10 + me.hand.filter((h) => h.c === x.c).length * 5;
      if (x.c) v += me.hand.filter((h) => h.c === x.c).length * 3;
      if (x.k === "n") v += x.v * 0.5;
      return v;
    };
    pick = [...cards].sort((a, b) => score(b) - score(a))[0];
  }
  const cmd: Command = { type: "PLAY", actor: seat, id: pick.id, uno: me.hand.length === 2 && (level === "normal" || rand() < 0.7) };
  const rest = me.hand.filter((x) => x.id !== pick.id);
  if (isWild(pick.k)) cmd.color = bestColor(s, rest, rand);
  if (pick.k === "n" && pick.v === 7 && (s.rules.mode === "mercy" || s.rules.sevenZero) && rest.length) {
    const others = active(s).filter((i) => i !== seat);
    cmd.target = others.sort((a, b) => s.players[a].hand.length - s.players[b].hand.length)[0];
  }
  return cmd;
}
