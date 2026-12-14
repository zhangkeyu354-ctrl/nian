/**
 * 璀璨宝石人机（也给断线、超时的人代打）：只看公开信息和自己的手牌，不偷看牌堆。
 * 策略：能买就买最划算的；买不起就挑一张「差得少、分又高」的目标卡攒宝石；宝石快满时扣牌拿黄金。
 */
import {
  COLORS, TOKENS, HAND_LIMIT, bonuses, canTakeTwo, card, hasMove, noble, payment, reservable, shortBy, blockedFor, fortMoves, fortsLeft, hasPost, takeThreeCount, total,
  type Color, type Command, type DistOmit, type GMState, type Gems,
} from "./index.ts";

export function botMove(s: GMState, seat: number, rand: () => number = Math.random): Command | null {
  if (s.phase === "FINISHED" || s.turn !== seat) return null;
  const me = s.players[seat];
  const act = (c: DistOmit<Command, "actor">) => ({ ...c, actor: seat }) as Command;

  if (s.phase === "NOBLE") return act({ type: "NOBLE", id: s.options[0] });
  if (s.phase === "CONQUEST") return act({ type: "CONQUER", id: s.options[0] });
  if (s.phase === "FORT") return fortMove(s, seat, act);
  if (s.phase === "POST_GEM") {
    const t0 = pickTarget(s, seat);
    const need0 = t0 === null ? null : missing(s, seat, t0);
    const col = COLORS.filter((c) => s.bank[c] > 0).sort((a, b) => (need0?.[b] ?? 0) - (need0?.[a] ?? 0) || s.bank[b] - s.bank[a])[0];
    return act({ type: "POST_GEM", color: col });
  }
  const target = pickTarget(s, seat);
  const need = target === null ? null : missing(s, seat, target);

  if (s.phase === "DISCARD") {
    let over = total(me.gems) - HAND_LIMIT;
    const back: Partial<Gems> = {};
    // 先退目标卡用不上的颜色，黄金最后才退
    const order = [...COLORS].sort((a, b) => (need?.[a] ?? 0) - (need?.[b] ?? 0) || me.gems[b] - me.gems[a]) as (Color | "gold")[];
    order.push("gold");
    for (const k of order) {
      while (over > 0 && me.gems[k] - (back[k] ?? 0) > 0) {
        back[k] = (back[k] ?? 0) + 1;
        over--;
      }
    }
    return act({ type: "DISCARD", gems: back });
  }

  // 1) 能买就买：分数优先，其次能帮着拿贵族
  const options = [...s.board.flat().filter((x): x is number => x !== null && !blockedFor(s, seat, x)), ...me.reserved.map((r) => r.id)];
  const buyable = options.filter((id) => payment(me, id));
  if (buyable.length) {
    const best = buyable.sort((a, b) => worth(s, seat, b) - worth(s, seat, a))[0];
    // 前期别为了一张 0 分牌花光黄金；其他情况都买
    const pay = payment(me, best)!;
    if (card(best).points > 0 || (pay.gold ?? 0) === 0 || total(me.gems) >= 8) return act({ type: "BUY", id: best });
  }

  // 2) 宝石快满了：扣一张好牌拿黄金
  const room = HAND_LIMIT - total(me.gems);
  if (room <= 1 && reservable(s, seat)) {
    const r = bestReserve(s, seat);
    if (r) return act({ type: "RESERVE", level: r[0], slot: r[1] });
  }

  // 3) 朝目标卡攒宝石
  const n = takeThreeCount(s);
  if (n > 0 || COLORS.some((c) => canTakeTwo(s, c))) {
    const want = need ?? { white: 0, blue: 0, green: 0, red: 0, black: 0 };
    const two = COLORS.filter((c) => want[c] >= 2 && canTakeTwo(s, c)).sort((a, b) => want[b] - want[a]);
    const missingColors = COLORS.filter((c) => want[c] > 0 && s.bank[c] > 0).length;
    if (two.length && (missingColors <= 1 || n < 3)) {
      // 贸易站「2 白」：顺手再拿一个别的颜色
      const extra = hasPost(me, 1) ? COLORS.filter((c) => c !== two[0] && s.bank[c] > 0).sort((a, b) => want[b] - want[a])[0] : undefined;
      if (extra && total(me.gems) + 3 <= HAND_LIMIT) return act({ type: "TAKE", colors: [two[0], two[0], extra] });
      return act({ type: "TAKE", colors: [two[0], two[0]] });
    }
    if (n > 0) {
      const avail = COLORS.filter((c) => s.bank[c] > 0);
      const sorted = avail.sort((a, b) => want[b] - want[a] || s.bank[b] - s.bank[a] || rand() - 0.5);
      return act({ type: "TAKE", colors: sorted.slice(0, n) });
    }
    const any = COLORS.find((c) => canTakeTwo(s, c))!;
    return act({ type: "TAKE", colors: [any, any] });
  }

  // 4) 宝石拿不到：扣牌，或者买任何买得起的
  if (buyable.length) return act({ type: "BUY", id: buyable[0] });
  if (reservable(s, seat)) {
    const r = bestReserve(s, seat);
    if (r) return act({ type: "RESERVE", level: r[0], slot: r[1] });
  }
  return hasMove(s, seat) ? null : act({ type: "PASS" });
}

function missing(s: GMState, seat: number, id: number): Record<Color, number> {
  const me = s.players[seat];
  const b = bonuses(me);
  const c = card(id);
  return Object.fromEntries(COLORS.map((col) => [col, Math.max(0, (c.cost[col] ?? 0) - b[col] - me.gems[col])])) as Record<Color, number>;
}
/** 买下这张牌有多值：分数 + 能帮拿贵族 + 便宜的引擎卡 */
function worth(s: GMState, seat: number, id: number) {
  const c = card(id);
  const b = bonuses(s.players[seat]);
  const nobleHelp = s.nobles.filter((n) => (noble(n).need[c.bonus] ?? 0) > b[c.bonus]).length;
  const cost = COLORS.reduce((t, col) => t + (c.cost[col] ?? 0), 0);
  return c.points * 10 + nobleHelp * 2 + (c.level === 1 ? 3 : 0) - cost * 0.3;
}
function pickTarget(s: GMState, seat: number): number | null {
  const me = s.players[seat];
  const ids = [...s.board.flat().filter((x): x is number => x !== null && !blockedFor(s, seat, x)), ...me.reserved.map((r) => r.id)];
  if (!ids.length) return null;
  const score = (id: number) => (card(id).points * 2 + 2 + (me.reserved.some((r) => r.id === id) ? 1.5 : 0)) / (shortBy(me, id) + 1);
  return ids.sort((a, b) => score(b) - score(a))[0];
}
function bestReserve(s: GMState, seat: number): [1 | 2 | 3, number | "deck"] | null {
  let best: [1 | 2 | 3, number] | null = null;
  let bestScore = -1;
  for (let lv = 0; lv < 3; lv++)
    for (let i = 0; i < 4; i++) {
      const id = s.board[lv][i];
      if (id === null || blockedFor(s, seat, id)) continue;
      const sc = card(id).points * 3 - shortBy(s.players[seat], id);
      if (sc > bestScore) {
        bestScore = sc;
        best = [(lv + 1) as 1 | 2 | 3, i];
      }
    }
  if (best) return best;
  const lv = s.decks.findIndex((d) => d.length > 0);
  return lv >= 0 ? [(lv + 1) as 1 | 2 | 3, "deck"] : null;
}
void TOKENS;

/** 要塞：优先拔掉对手离征服最近的那座（只有 1 座才能拔），否则往自己最想要的高分牌上堆 */
function fortMove(s: GMState, seat: number, act: (c: DistOmit<Command, "actor">) => Command): Command {
  const m = fortMoves(s, seat);
  const me = s.players[seat];
  const want = (id: number) => card(id).points * 3 - shortBy(me, id) + (s.forts?.[id]?.seat === seat ? s.forts[id].n * 4 : 0);
  const best = (ids: number[]) => [...ids].sort((a, b) => want(b) - want(a))[0];
  if (m.place.length && fortsLeft(s, seat) > 0) return act({ type: "FORT", mode: "place", id: best(m.place) });
  if (m.move.length) {
    // 把散落的要塞往最想要的那张上挪
    const [from, to] = [...m.move].sort((a, b) => want(b[1]) - want(a[1]) || want(a[0]) - want(b[0]))[0];
    if (want(to) > want(from)) return act({ type: "FORT", mode: "move", from, id: to });
  }
  if (m.remove.length) return act({ type: "FORT", mode: "remove", id: m.remove[0] });
  if (m.move.length) return act({ type: "FORT", mode: "move", from: m.move[0][0], id: m.move[0][1] });
  return act({ type: "FORT", mode: "skip" });
}
