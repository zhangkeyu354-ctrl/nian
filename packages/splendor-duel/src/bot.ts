/**
 * 对决版人机（也给断线、超时的人代打）：只看公开信息和自己的手牌。
 * 策略：能买就买最划算的；否则挑一张目标卡，拿对它最有用的一条直线；宝石快满时拿黄金扣牌。
 */
import {
  CF, COLORS, HAND_LIMIT, TOKENS, bonuses, buyable, buyableCf, canRefill, canReserve, canUsePrivilege, card, cfCard, colorPoints, crowns, endPowers,
  handLimitCount, hasCf, inLine, mustRefill, payFor, payment, points, privilegeMax, royal, shortBy, stuck,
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
  const glassUse = s.cf && me.cf.some((id) => cfCard(id).conv || id === CF.ROYAL || id === CF.AGAIN || id === CF.STEAL || id === CF.PEEK);
  const want = (g: Gem) => (need?.[g] ?? 0) + (g === "pearl" ? 0.6 : g === "glass" ? (glassUse ? 0.8 : 0.35) : 0.3);

  switch (s.phase) {
    case "DISCARD": {
      let over = handLimitCount(me) - HAND_LIMIT;
      const back: Partial<Gems> = {};
      const free = hasCf(me, CF.GLASS_FREE);
      const order = (["white", "blue", "green", "red", "black", "pearl", ...(free ? [] : ["glass"])] as Token[]).sort((a, b) => want(a as Gem) - want(b as Gem) || me.gems[b] - me.gems[a]);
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
      const cells = s.board.map((t, i) => (t === col ? i : -1)).filter((i) => i >= 0);
      if (hasCf(me, CF.MATCH) && cells.length >= 2) return act({ type: "MATCH", cells: cells.slice(0, 2) });
      if (cells.length) return act({ type: "MATCH", cells: [cells[0]] });
      const any = s.board.findIndex((t) => t !== null && t !== "gold");
      return act({ type: "MATCH", cells: [any] });
    }
    case "STEAL": {
      const gems = (TOKENS.filter((g) => g !== "gold") as Gem[]).filter((g) => them.gems[g] > 0).sort((a, b) => want(b) - want(a) || them.gems[b] - them.gems[a]);
      return act({ type: "STEAL", gem: gems[0] });
    }
    case "ROYAL": {
      const v = (id: number) => royal(id).points + royal(id).ab.length * 0.8;
      const id = [...s.royals].sort((a, b) => v(b) - v(a))[0];
      return act({ type: "ROYAL", id });
    }
    case "TAKE_BOARD": {
      if (s.takeMode === "gold") return act({ type: "TAKE_BOARD", cells: [s.board.indexOf("gold")] });
      if (s.takeMode === "three") {
        const cells = s.board.map((t, i) => [t, i] as const).filter(([t]) => t !== null && t !== "gold").sort((a, b) => want(b[0] as Gem) - want(a[0] as Gem)).slice(0, 3).map(([, i]) => i);
        return act({ type: "TAKE_BOARD", cells });
      }
      const kinds = [...new Set(s.board.filter((t): t is Gem => t !== null && t !== "gold"))];
      const kind = kinds.sort((a, b) => want(b) * s.board.filter((t) => t === b).length - want(a) * s.board.filter((t) => t === a).length)[0];
      return act({ type: "TAKE_BOARD", cells: s.board.map((t, i) => (t === kind ? i : -1)).filter((i) => i >= 0) });
    }
    case "TAKE_CF": {
      const id = s.cfRow.find((x) => x !== null);
      return act({ type: "TAKE_CF", id: id ?? "deck" });
    }
    case "ENDPOWER": {
      const ps = endPowers(s, seat);
      if (ps.includes(CF.ROYAL)) return act({ type: "ENDPOWER", power: CF.ROYAL });
      if (ps.includes(CF.AGAIN) && rand() < 0.7) return act({ type: "ENDPOWER", power: CF.AGAIN });
      if (ps.includes(CF.STEAL) && rand() < 0.7) return act({ type: "ENDPOWER", power: CF.STEAL });
      if (ps.includes(CF.PEEK) && me.reserved.length < 2 && rand() < 0.5) return act({ type: "ENDPOWER", power: CF.PEEK });
      return act({ type: "END_PASS" });
    }
    case "PEEK_DECK": {
      const lv = [2, 1, 0].find((l) => s.decks[l].length)!;
      return act({ type: "PEEK_DECK", level: (lv + 1) as 1 | 2 | 3 });
    }
    case "PEEK_CARD": {
      const ids = s.peek!.ids;
      return act({ type: "PEEK_CARD", id: [...ids].sort((a, b) => worth(s, seat, b) - worth(s, seat, a))[0] });
    }
  }

  // ---- 自己的回合 ----
  if (mustRefill(s, seat)) return act({ type: "REFILL" });

  // 1) 能买就买
  const can = buyable(s, seat);
  if (can.length) {
    const best = can.sort((a, b) => worth(s, seat, b) - worth(s, seat, a))[0];
    const pay = payment(me, best)!;
    if (card(best).points + card(best).crowns > 0 || (pay.gold ?? 0) === 0 || handLimitCount(me) >= 8) return act({ type: "BUY", id: best });
  }

  // 1.5) 赝品商卡：买得起又没有好牌可买时，偶尔买一张
  const cfCan = buyableCf(s, seat);
  if (cfCan.length && rand() < 0.35) return act({ type: "BUY_CF", id: cfCan[0] });

  // 2) 特权：棋盘上有目标卡缺的东西就用 1 张（补充之前）
  if (need && canUsePrivilege(s, seat) && me.privileges > 0) {
    const cell = s.board.findIndex((t) => t !== null && t !== "gold" && (need[t as Gem] ?? 0) > 0 && (t === "pearl" || (need[t as Gem] ?? 0) >= 2));
    if (cell >= 0 && handLimitCount(me) < HAND_LIMIT - 1) {
      // 赝品商：第一次用特权可以多拿 1 枚
      if (privilegeMax(s, seat) > me.privileges) {
        const more = s.board.findIndex((t, i) => i !== cell && t !== null && t !== "gold");
        if (more >= 0) return act({ type: "PRIVILEGE", cells: [cell, more] });
      }
      return act({ type: "PRIVILEGE", cells: [cell] });
    }
  }

  // 3) 宝石快满或者目标卡差得多：拿黄金扣牌
  const goldCell = s.board.indexOf("gold");
  if (goldCell >= 0 && canReserve(s, seat) && (handLimitCount(me) >= 8 || (target !== null && shortBy(me, card(target).cost) >= 6 && rand() < 0.3))) {
    return act({ type: "TAKE", cells: [goldCell] });
  }

  // 4) 拿一条最有用的直线
  const room = HAND_LIMIT - handLimitCount(me);
  const all = lines(s.board);
  if (all.length) {
    const score = (cells: number[]) => {
      const got = cells.map((i) => s.board[i] as Gem);
      let v = got.reduce((t, g) => t + want(g), 0);
      if (got.filter((g) => g === "pearl").length >= 2 || [...COLORS, "glass"].some((c) => got.filter((g) => g === c).length >= 3)) v -= 1.2;
      if (cells.length > room) v -= (cells.length - room) * 1.5;
      return v + rand() * 0.1;
    };
    const best = all.sort((a, b) => score(b) - score(a))[0];
    if (inLine(best)) return act({ type: "TAKE", cells: best });
  }
  if (goldCell >= 0 && canReserve(s, seat)) return act({ type: "TAKE", cells: [goldCell] });
  if (can.length) return act({ type: "BUY", id: can[0] });
  if (cfCan.length) return act({ type: "BUY_CF", id: cfCan[0] });
  if (canRefill(s)) return act({ type: "REFILL" });
  return stuck(s, seat) ? act({ type: "PASS" }) : null;
}

function missing(s: DuelState, seat: number, id: number): Record<Gem, number> {
  const me = s.players[seat];
  const b = bonuses(me);
  const c = card(id);
  const out = { glass: 0 } as Record<Gem, number>;
  for (const k of [...COLORS, "pearl"] as (Color | "pearl")[]) out[k] = Math.max(0, (c.cost[k] ?? 0) - (k === "pearl" ? 0 : b[k as Color]) - me.gems[k]);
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
  const score = (id: number) => (worth(s, seat, id) + 2 + (me.reserved.some((r) => r.id === id) ? 1.5 : 0)) / (shortBy(me, card(id).cost) + 1);
  return ids.sort((a, b) => score(b) - score(a))[0];
}
function bestReserve(s: DuelState, seat: number): [1 | 2 | 3, number | "deck"] {
  let best: [1 | 2 | 3, number | "deck"] | null = null;
  let bestScore = -1e9;
  for (let lv = 0; lv < 3; lv++)
    s.pyramid[lv].forEach((id, i) => {
      if (id === null) return;
      const sc = worth(s, seat, id) * 1.5 - shortBy(s.players[seat], card(id).cost) * 0.5;
      if (sc > bestScore) { bestScore = sc; best = [(lv + 1) as 1 | 2 | 3, i]; }
    });
  if (best) return best;
  const lv = [2, 1, 0].find((l) => s.decks[l].length)!;
  return [(lv + 1) as 1 | 2 | 3, "deck"];
}
