import {
  dog, openSlots, pawsOf, yardTotal, isComplete, incompleteDogs, subsetSums, BUST_OVER,
  type SPState, type Command, type Target, type PlayerState, type Source,
} from "./index.ts";

/**
 * 人机：贪心放骰子（优先放到快完成的狗上），按院子剩余空间决定冒不冒险。
 * 只用公开信息。
 */
const room = (p: PlayerState) => BUST_OVER - yardTotal(p);

/** 给一组骰子找最多能放上狗卡的分配；返回每颗骰子的去处（狗格或院子） */
export function greedy(p: PlayerState, dice: number[]): Target[] {
  const taken = new Set<string>();
  const order = dice.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v);
  const out: Target[] = dice.map(() => "yard");
  for (const { v, i } of order) {
    const opts = openSlots(p, v).filter((t) => !taken.has(t.dog + ":" + t.slot));
    if (!opts.length) continue;
    // 优先放到空格最少的狗（更快完成）
    opts.sort((a, b) => p.dogs[a.dog].dice.filter((x) => x === null).length - p.dogs[b.dog].dice.filter((x) => x === null).length);
    out[i] = opts[0];
    taken.add(opts[0].dog + ":" + opts[0].slot);
  }
  return out;
}
const buriedOf = (dice: number[], t: Target[]) => dice.filter((_, i) => t[i] === "yard").reduce((a, b) => a + b, 0);
const placedOf = (t: Target[]) => t.filter((x) => typeof x === "object").length;

/** 界面用：掷完骰子后自动给出推荐摆法（玩家可以再改） */
export function suggestPlace(p: PlayerState, step: SPState["step"]): Target[] {
  return placeFor({ step } as SPState, p);
}
function placeFor(s: SPState, p: PlayerState): Target[] {
  const st = s.step as Extract<SPState["step"], { kind: "PLACE" }>;
  const dice = st.dice;
  switch (st.trick) {
    case "fetch": {
      let best: Target[] | null = null, bestScore = -Infinity;
      for (const v of new Set(dice)) {
        const sub = dice.map((x) => x === v);
        const t = greedy(p, dice.map((x) => (x === v ? x : 0)));
        const tt: Target[] = t.map((x, i) => (sub[i] ? x : "discard"));
        const buried = buriedOf(dice, tt);
        const score = placedOf(tt) * 3 - (buried > room(p) ? 100 : buried);
        if (score > bestScore) (bestScore = score), (best = tt);
      }
      return best!;
    }
    case "guard":
      return greedy(p, dice).map((t, i) => (dice[i] > st.guard! ? "discard" : t));
    case "scavenge": {
      const y = yardTotal(p);
      return greedy(p, dice).map((t, i) => (t === "yard" && dice[i] < y ? "discard" : t));
    }
    case "hunt": {
      const t = greedy(p, dice);
      const keep = dice.map((_, i) => i).sort((a, b) => (typeof t[b] === "object" ? 1 : 0) - (typeof t[a] === "object" ? 1 : 0) || dice[a] - dice[b]).slice(0, 2);
      return t.map((x, i) => (keep.includes(i) ? x : "discard"));
    }
    case "search": {
      if (!subsetSums(dice)) return dice.map(() => "discard");
      let best: Target[] | null = null, bestScore = -Infinity;
      const n = dice.length;
      for (let m = 1; m < 1 << n; m++) {
        let tot = 0;
        for (let i = 0; i < n; i++) if (m & (1 << i)) tot += dice[i];
        if (tot !== 8) continue;
        const t = greedy(p, dice.map((x, i) => (m & (1 << i) ? x : 0)));
        const tt: Target[] = t.map((x, i) => (m & (1 << i) ? x : "discard"));
        const buried = buriedOf(dice, tt);
        const score = placedOf(tt) * 3 - (buried > room(p) ? 100 : buried);
        if (score > bestScore) (bestScore = score), (best = tt);
      }
      return best!;
    }
    default:
      return greedy(p, dice);
  }
}

function source(p: PlayerState): Source | null {
  if (p.yard.length) {
    const i = p.yard.indexOf(Math.max(...p.yard));
    return { yard: i };
  }
  for (let d = 0; d < p.dogs.length; d++) {
    const g = p.dogs[d];
    if (g.scored) continue;
    const si = g.dice.findIndex((x) => x !== null);
    if (si >= 0) return { dog: d, slot: si };
  }
  return null;
}

export function botMove(s: SPState, seat: number): Command {
  const p = s.players[seat];
  const st = s.step;
  if (st?.kind === "PLACE") {
    const t = placeFor(s, p);
    const buried = buriedOf(st.dice, t);
    if (!st.fixed && p.treats > 0 && buried > room(p) && st.rerolled < 3) return { type: "REROLL", actor: seat };
    return { type: "PLACE", actor: seat, targets: t };
  }
  if (st?.kind === "CHOICE") {
    const r = room(p);
    // 每多掷一颗骰，平均有约一半要埋，期望 3.5 点
    const risk = st.roll * 1.6;
    if (r >= risk + 1 || (r >= 4 && st.roll <= 1)) {
      if (st.cont.k === "dogpile") return { type: "CONTINUE", actor: seat, dogpile: source(p) };
      return { type: "CONTINUE", actor: seat };
    }
    return { type: "STOP", actor: seat };
  }
  // 回合开始
  const complete = p.dogs.filter((d) => !d.scored && isComplete(d)).length;
  if (complete && (complete >= 2 || yardTotal(p) >= 4 || incompleteDogs(p) === 0)) return { type: "SCORE", actor: seat };
  const tiles = s.tricks.map((t, i) => ({ t, i })).filter((x) => x.t.up);
  const value = (id: string) => {
    const r = room(p);
    switch (id) {
      case "beg": return 1 + pawsOf(p) + (p.treats === 0 ? 2 : 0);
      case "chew": return p.treats + 1 + (p.treats === 0 ? 1 : 0);
      case "gobble": return 7 - Math.max(0, ...p.dogs.filter((d) => !d.scored).flatMap((d) => dog(d.card).slots.filter((_, i) => d.dice[i] === null)));
      case "stay": return s.tricks.filter((t) => !t.up).length;
      case "playdead": return r >= 6 ? 3 : 1;
      case "howl": return p.dogs.length < 6 ? 4 : 2;
      case "rollover": return p.yard.length ? 3 + p.yard.length : 1;
      case "fetch": case "search": case "guard": case "hunt": return 5;
      case "scavenge": return 4 + (yardTotal(p) >= 3 ? 1 : 0);
      case "dig": return 3 + Math.min(pawsOf(p), p.yard.length);
      case "walk": case "trot": case "track": case "retrieve": return r >= 4 ? 4 : 2;
      case "run": case "sprint": case "chase": case "dogpile": case "bolt": return r >= 5 ? 5 : 2;
    }
    return 1;
  };
  tiles.sort((a, b) => value(b.t.id) + b.t.treats * 2 - (value(a.t.id) + a.t.treats * 2));
  const { t, i } = tiles[0];
  const cmd: Extract<Command, { type: "TRICK" }> = { type: "TRICK", actor: seat, tile: i };
  if (t.id === "guard") {
    const need = p.dogs.filter((d) => !d.scored).flatMap((d) => dog(d.card).slots.filter((_, j) => d.dice[j] === null));
    cmd.guard = Math.max(1, Math.min(6, need.length ? Math.max(...need) : 3));
  }
  if (t.id === "bolt") cmd.bolt = Math.max(3, Math.min(6, 2 + pawsOf(p)));
  if (t.id === "dogpile") cmd.dogpile = source(p);
  if (t.id === "trot") cmd.trot = null;
  if (t.id === "retrieve") {
    const top = s.deck[0];
    const vals = top ? dog(top).slots : [1];
    cmd.retrieve = vals.find((v) => openSlots(p, v).length) ?? Math.min(...vals);
    if (!top) return { ...cmd, tile: tiles.find((x) => x.t.id !== "retrieve")?.i ?? i };
  }
  if (t.id === "dig") {
    const dig: { seat: number; idx: number; delta: 1 | -1 }[] = [];
    const yard = [...p.yard];
    for (let k = 0; k < pawsOf(p) && yard.length; k++) {
      const idx = yard.indexOf(Math.max(...yard));
      if (yard[idx] <= 0) break;
      dig.push({ seat, idx, delta: -1 });
      yard[idx]--;
    }
    cmd.dig = dig.filter((m) => p.yard[m.idx] - dig.filter((x) => x.idx === m.idx).length >= 0);
  }
  return cmd;
}
