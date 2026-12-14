/**
 * 对决版人机（也给断线、超时的人代打）：只看公开信息和自己的手牌。
 * 策略：能买就买最划算的；否则挑一张目标卡，拿对它最有用的一条直线；宝石快满时拿黄金扣牌。
 */
import {
  COLORS, HAND_LIMIT, ROYALS, bonuses, buyable, canRefill, canReserve, canUsePrivilege, card, colorPoints, crowns, inLine, mustRefill,
  payment, points, shortBy, stuck, total,
  type Color, type Command, type DuelState, type Gem, type Gems, type Token,
} from "./index.ts";

type Body = Command extends infer C ? (C extends unknown ? Omit<C, "actor"> : never) : never;
const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]] as const;

/** 棋盘上所有能一次拿走的直线（1~3 枚，不含黄金） */
export function lines(board: (Token | null)[]): number[][] {
  const out: number[][] = [];
  const seen = new Set<string>();
  for (let i = 0; i < 25; i++) {
    if (board[i] === null || board[i] === "gold") continue;
    for (const [dr, dc] of DIRS) {
      const cells = [i];
      for (let k = 1; k < 3; k++) {
        const r = Math.floor(i / 5) + dr * k;
        const c = (i % 5) + dc * k;
        if (r < 0 || r > 4 || c < 0 || c > 4) break;
        const j = r * 5 + c;
        if (board[j] === null || board[j] === "gold") break;
        cells.push(j);
      }
      for (let n = 1; n <= cells.length; n++) {
        const key = [...cells.slice(0, n)].sort((a, b) => a - b).join(",");
        if (!seen.has(key)) { seen.add(key); out.push(cells.slice(0, n)); }
      }
    }
  }
  return out;
}

export function botMove(s: DuelState, seat: number, rand: () => number = Math.random): Command | null {
  if (s.phase === "FINISHED" || s.turn !== seat) return null;
  const me = s.players[seat];
  const them = s.players[1 - seat];
  const act = (c: Body) => ({ ...c, actor: seat }) as Command;
  const target = pickTarget(s, seat);
  const need = target === null ? null : missing(s, seat, target);
  const want = (g: Gem) => (need?.[g] ?? 0) + (g === "pearl" ? 0.6 : 0.3);

  switch (s.phase) {
    case "DISCARD": {
      let over = total(me.gems) - HAND_LIMIT;
      const back: Partial<Gems> = {};
      const order = ([...COLORS, "pearl"] as Token[]).sort((a, b) => want(a as Gem) - want(b as Gem) || me.gems[b] - me.gems[a]);
      order.push("gold");
      for (const k of order) while (over > 0 && me.gems[k] - (back[k] ?? 0) > 0) { back[k] = (back[k] ?? 0) + 1; over--; }
      return act({ type: "DISCARD", gems: back });
    }
    case "RESERVE": {
      const r = bestReserve(s, seat);
      return act({ type: "RESERVE", level: r[0], slot: r[1] });
    }
    case "JOKER": {
      const pts = colorPoints(me);
      const b = bonuses(me);
      const col = COLORS.filter((c) => me.cards.some((o) => o.col === c)).sort((a, b2) => pts[b2] - pts[a] || b[b2] - b[a])[0];
      return act({ type: "JOKER", col });
    }
    case "MATCH": {
      const col = card(s.pending!).bonus!;
      return act({ type: "MATCH", cell: s.board.indexOf(col) });
    }
    case "STEAL": {
      const gems = ([...COLORS, "pearl"] as Gem[]).filter((g) => them.gems[g] > 0).sort((a, b) => want(b) - want(a) || them.gems[b] - them.gems[a]);
      return act({ type: "STEAL", gem: gems[0] });
    }
    case "ROYAL": {
      const id = [...s.royals].sort((a, b) => ROYALS[b].points + ROYALS[b].ab.length - ROYALS[a].points - ROYALS[a].ab.length)[0];
      return act({ type: "ROYAL", id });
    }
  }

  // ---- 自己的回合 ----
  if (mustRefill(s, seat)) return act({ type: "REFILL" });

  // 1) 能买就买
  const can = buyable(s, seat);
  if (can.length) {
    const best = can.sort((a, b) => worth(s, seat, b) - worth(s, seat, a))[0];
    const pay = payment(me, best)!;
    if (card(best).points + card(best).crowns > 0 || (pay.gold ?? 0) === 0 || total(me.gems) >= 8) return act({ type: "BUY", id: best });
  }

  // 2) 特权：棋盘上有目标卡缺的东西就用 1 张（补充之前）
  if (need && canUsePrivilege(s, seat) && me.privileges > 0) {
    const cell = s.board.findIndex((t) => t !== null && t !== "gold" && (need[t as Gem] ?? 0) > 0 && (t === "pearl" || (need[t as Gem] ?? 0) >= 2));
    if (cell >= 0 && total(me.gems) < HAND_LIMIT - 1) return act({ type: "PRIVILEGE", cells: [cell] });
  }

  // 3) 宝石快满或者目标卡差得多：拿黄金扣牌
  const goldCell = s.board.indexOf("gold");
  if (goldCell >= 0 && canReserve(s, seat) && (total(me.gems) >= 8 || (target !== null && shortBy(me, target) >= 6 && rand() < 0.3))) {
    return act({ type: "TAKE", cells: [goldCell] });
  }

  // 4) 拿一条最有用的直线
  const room = HAND_LIMIT - total(me.gems);
  const all = lines(s.board);
  if (all.length) {
    const score = (cells: number[]) => {
      const got = cells.map((i) => s.board[i] as Gem);
      let v = got.reduce((t, g) => t + want(g), 0);
      if (got.filter((g) => g === "pearl").length >= 2 || COLORS.some((c) => got.filter((g) => g === c).length >= 3)) v -= 1.2;
      if (cells.length > room) v -= (cells.length - room) * 1.5;
      return v + rand() * 0.1;
    };
    const best = all.sort((a, b) => score(b) - score(a))[0];
    if (inLine(best)) return act({ type: "TAKE", cells: best });
  }
  if (goldCell >= 0 && canReserve(s, seat)) return act({ type: "TAKE", cells: [goldCell] });
  if (can.length) return act({ type: "BUY", id: can[0] });
  if (canRefill(s)) return act({ type: "REFILL" });
  return stuck(s, seat) ? act({ type: "PASS" }) : null;
}

function missing(s: DuelState, seat: number, id: number): Record<Gem, number> {
  const me = s.players[seat];
  const b = bonuses(me);
  const c = card(id);
  const out = {} as Record<Gem, number>;
  for (const k of [...COLORS, "pearl"] as Gem[]) out[k] = Math.max(0, (c.cost[k] ?? 0) - (k === "pearl" ? 0 : b[k as Color]) - me.gems[k]);
  return out;
}
function worth(s: DuelState, seat: number, id: number) {
  const c = card(id);
  const me = s.players[seat];
  const cp = colorPoints(me);
  let v = c.points * 2 + c.crowns * (crowns(me) + c.crowns >= 3 ? 2.2 : 1.4) + (c.n ? 1 : 0) + c.ab.length * 0.8;
  if (c.bonus && cp[c.bonus] + c.points >= 7) v += 2;
  if (points(me) + c.points >= 20) v += 20;
  return v;
}
function pickTarget(s: DuelState, seat: number): number | null {
  const me = s.players[seat];
  const ids = [...s.pyramid.flat().filter((x): x is number => x !== null), ...me.reserved.map((r) => r.id)]
    .filter((id) => !card(id).wild || me.cards.some((o) => o.col));
  if (!ids.length) return null;
  const score = (id: number) => (worth(s, seat, id) + 2 + (me.reserved.some((r) => r.id === id) ? 1.5 : 0)) / (shortBy(me, id) + 1);
  return ids.sort((a, b) => score(b) - score(a))[0];
}
function bestReserve(s: DuelState, seat: number): [1 | 2 | 3, number | "deck"] {
  let best: [1 | 2 | 3, number | "deck"] | null = null;
  let bestScore = -1e9;
  for (let lv = 0; lv < 3; lv++)
    s.pyramid[lv].forEach((id, i) => {
      if (id === null) return;
      const sc = worth(s, seat, id) * 1.5 - shortBy(s.players[seat], id) * 0.5;
      if (sc > bestScore) { bestScore = sc; best = [(lv + 1) as 1 | 2 | 3, i]; }
    });
  if (best) return best;
  const lv = [2, 1, 0].find((l) => s.decks[l].length)!;
  return [(lv + 1) as 1 | 2 | 3, "deck"];
}
