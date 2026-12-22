import { CATS, type Card, type Cat } from "./cards.ts";
import {
  callState, canTip, handLimit, HAND_MAX, needUps, playable, sharers, tableTotal, tipValue, whyNot,
  type Command, type LCState, type Table,
} from "./engine.ts";

/** 出掉一张牌之后的桌面（只算能不能继续出牌需要的部分） */
function after(t: Table, c: Card, x = 1, cat?: Cat): Table {
  const top = [...t.top] as Table["top"], locked = [...t.locked] as Table["locked"], served = [...t.served] as Table["served"];
  if (c.k === "dish") { top[c.c!] = c.p! * x; served[c.c!] = true; }
  if (c.k === "burnt" && cat !== undefined) locked[cat] = true;
  return { ...t, top, locked, served, coffee: t.coffee || c.k === "coffee" };
}
/** 手里还能撑几手：同一类菜按从便宜到贵都能出 */
const staying = (t: Table, hand: Card[]) => playable(t, hand).length;
/** 继续玩下去轮到自己被迫买单的可能性（凭还能撑几手粗估） */
const risk = (left: number) => [0.8, 0.42, 0.22, 0.12, 0.08][Math.min(left, 4)];

function worthCalling(s: LCState, seat: number, left: number, eager: number): boolean {
  const p = s.players[seat];
  const total = Math.max(0, tableTotal(s.table)) + (tipValue(s.table) > 0 ? tipValue(s.table) * 0.4 : 0);
  if (total >= p.money) return false;
  const share = p.hand.some((c) => c.k === "split") ? 0.3 : p.hand.some((c) => c.k === "half") ? 0.5 : 1;
  const usable = new Set(playable(s.table, p.hand)), junk = p.hand.filter((c) => c.k === "tip" || !usable.has(c)).length;
  // 系数由人机互打调出来：太急着买单会输钱
  const gain = (handLimit(p) < HAND_MAX ? 22 : 0) + junk * 3;
  const later = 0.3 * risk(left) * (Math.max(0, tableTotal(s.table)) + 110);
  return total * share <= gain * eager + later;
}

/**
 * 人机（或断线代打）的一步；null 表示这个座位现在没有要做的事。
 * 只看自己的手牌和桌面，不看别人的牌。rand 用于避免每次都一样。
 */
export function botMove(s: LCState, seat: number, rand: () => number = Math.random): Command | null {
  const p = s.players[seat], b = s.bill;
  if (s.phase === "TIPS") {
    if (!canTip(s, seat) || b!.done.includes(seat)) return null;
    // 自己也要分摊这张账单，就别再往上加了
    if (b!.plan && (b!.plan.mode === "half" ? b!.plan.target === seat : !p.birthday)) return { type: "TIP_DONE", actor: seat };
    // 账单越贵越爱加；自己有可能被拉去分账时保留一点
    if (p.hand.some((c) => c.k === "tip") && b!.total + b!.tipEach > 0 && (b!.total + b!.tipEach >= 120 || b!.tipEach >= 20 || rand() < 0.35)) return { type: "TIP", actor: seat };
    return { type: "TIP_DONE", actor: seat };
  }
  if (s.phase === "SPLIT") {
    if (b!.payer !== seat) return null;
    const pals = sharers(s, seat);
    const broke = b!.total >= p.money;
    if (p.hand.some((c) => c.k === "split") && (b!.total >= 120 || broke)) return { type: "PAY", actor: seat, mode: "split" };
    if (p.hand.some((c) => c.k === "half") && (b!.total >= 80 || broke)) {
      const target = [...pals].sort((x, y) => s.players[y].money - s.players[x].money)[0];
      return { type: "PAY", actor: seat, mode: "half", target };
    }
    return { type: "PAY", actor: seat, mode: "all" };
  }
  if (s.phase === "CLEANUP") {
    if (b!.payer !== seat) return null;
    if (!b!.reward) return { type: "CLEANUP", actor: seat };
    // 下一轮自己先开：留便宜菜、红酒和保命牌，扔掉贵菜和用不上的
    const drop = p.hand.filter((c) => (c.k === "dish" && c.p! >= 50 && c.p! < 100) || c.k === "tip" || (c.k === "burnt" && c.p === 0 && rand() < 0.3));
    return { type: "CLEANUP", actor: seat, drop: drop.map((c) => c.id) };
  }
  if (s.phase !== "TURN" || s.turn !== seat) return null;

  const plays = playable(s.table, p.hand);
  if (p.birthday) {
    // 寿星不用付钱：有时顺手给大家的账单添点钱，不然就看戏
    const rich = plays.filter((c) => (c.k === "dish" && !needUps(s.table, c)) || c.k === "wine").sort((a, b) => (b.p ?? 30) - (a.p ?? 30))[0];
    return rich && rand() < 0.6 ? { type: "PLAY", actor: seat, id: rich.id } : { type: "PASS", actor: seat };
  }
  const how = callState(s, seat, p.hand);
  if (how === "forced") return { type: "CALL", actor: seat };
  if (how === "grab" && worthCalling(s, seat, Math.max(0, plays.length - 1), 1)) return { type: "CALL", actor: seat };

  const total = Math.max(0, tableTotal(s.table));
  let best: { score: number; cmd: Command } | null = null;
  const consider = (score: number, cmd: Command) => { const v = score + rand() * 1.2; if (!best || v > best.score) best = { score: v, cmd }; };
  for (const c of plays) {
    const rest = p.hand.filter((x) => x !== c);
    const base: Command = { type: "PLAY", actor: seat, id: c.id };
    if (c.k === "burnt") {
      for (const cat of CATS) if (!s.table.locked[cat]) {
        const left = staying(after(s.table, c, 1, cat), rest);
        const mine = rest.filter((x) => x.k === "dish" && x.c === cat && !whyNot(s.table, x)).length;
        consider(left * 3 + 1.5 - mine * 2 - (s.table.top[cat] >= 70 ? 1.5 : 0), { ...base, cat });
      }
      continue;
    }
    const need = needUps(s.table, c);
    if (need) {
      // 原价不够，配上升级才出得去：贵一点，但总比买单强
      const used = new Set(rest.filter((x) => x.k === "upgrade").slice(0, need));
      consider(staying(after(s.table, c, 2 ** need), rest.filter((x) => !used.has(x))) * 3 + 0.6, { ...base, ups: need });
      continue;
    }
    const left = staying(after(s.table, c), rest);
    // 厕所留到账单贵的时候再用；咖啡会断了自己和别人的菜，手里有后路才出
    const bonus = c.k === "dish" ? 3 - c.p! / 60 : c.k === "wine" ? 1.5 : c.k === "reverse" ? 1 : c.k === "cake" ? total / 50
      : c.k === "wc" ? (s.table.count + 1 >= s.players.length ? total / 90 : -3) : c.k === "coffee" ? 1 + total / 120 : 0;
    consider(left * 3 + bonus, base);
    const up = rest.find((x) => x.k === "upgrade");
    if (up && c.k === "dish" && c.p! >= 30) {
      const l2 = staying(after(s.table, c, 2), rest.filter((x) => x !== up));
      if (l2 >= 2) consider(l2 * 3 + 2.6, { ...base, ups: 1 });
    }
  }
  return best!.cmd;
}

/** 不是自己回合时，人机要不要抢着买单。roll 是 0–1 的随机数，同一个局面要传同一个值 */
export function botGrab(s: LCState, seat: number, roll: number): Command | null {
  if (s.phase !== "TURN" || s.turn === seat) return null;
  const p = s.players[seat];
  if (callState(s, seat, p.hand) !== "grab" || roll > 0.45) return null;
  const total = Math.max(0, tableTotal(s.table));
  if (total + tipValue(s.table) >= p.money || handLimit(p) >= HAND_MAX) return null;
  return total <= 50 || (staying(s.table, p.hand) <= 1 && worthCalling(s, seat, 0, 0.8)) ? { type: "CALL", actor: seat } : null;
}
