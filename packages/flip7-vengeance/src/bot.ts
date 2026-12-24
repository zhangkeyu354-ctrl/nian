import { FLIP7_BONUS, isMod, isNumber, isPick, mustHit, pickOptions, preview, riskOf, roundPoints, unseen, waiting, wouldBust, type Card, type Command, type FVState, type Choice, type PickCard } from "./index.ts";

type Row = Parameters<typeof roundPoints>[0];
/**
 * 人机只用公开信息。要不要翻：比较「现在停」和「再翻一张」的期望分。
 * 拿到行动牌：把每种用法在桌上推演一遍，挑对自己最有利的；自己怎么用都吃亏，就交给最该倒霉的人。
 */
export function botMove(s: FVState, seat: number): Command | null {
  if (s.phase === "ROUND_END") return s.ack[seat] ? null : { type: "ACK", actor: seat };
  if (s.phase !== "PLAY" || !waiting(s).includes(seat)) return null;
  const pd = s.pending, me = s.players[seat], left = unseen(s);
  const others = s.players.map((_, i) => i).filter((i) => i !== seat);
  /** 对手越接近获胜，越值得对付 */
  const weight = s.players.map((p) => (0.5 + Math.max(0, p.score) / s.target) / others.length);
  const pts = (p: Row) => roundPoints(p, s.brutal) + (p.line.includes("n0") && p.status !== "flip7" ? Math.max(0, p.line.length - 3) * 3 : 0);
  /** 一排牌的眼前价值：分数，再扣掉还要翻牌时的爆牌风险 */
  const worth = (p: Row) => pts(p) * (p.status === "active" ? 1 - 0.5 * riskOf(left, p.line) : 1) + (p.status === "active" ? p.line.length * 0.6 : 0);
  const view = (rows: Row[], me: number) => rows.reduce((a, p, i) => a + (i === me ? worth(p) : -worth(p) * weight[i] * 1.4), 0);

  if (!pd) {
    if (mustHit(me) || !me.line.length) return { type: "HIT", actor: seat };
    const now = roundPoints(me, s.brutal), risk = riskOf(left, me.line);
    if (now > 0 && me.score + now >= s.target && others.every((i) => s.players[i].score + pts(s.players[i]) < me.score + now)) return { type: "STAY", actor: seat };
    let gain = 0, all = 0;
    for (const [c, k] of Object.entries(left) as [Card, number][]) {
      all += k;
      if (!isNumber(c) || wouldBust(me.line, c)) continue;
      const line = c === "u7" ? [c] : [...me.line, c];
      gain += k * (roundPoints({ line, mods: c === "u7" ? [] : me.mods, status: line.length >= 7 ? "flip7" : "active" }, s.brutal) - now);
    }
    gain /= all || 1;
    const lead = Math.max(...others.map((i) => s.players[i].score)), brave = lead - me.score > 60 ? 4 : 0;
    // 停了牌也会被偷被换，所以留在场上不算太亏
    return { type: gain + brave + 1.5 > risk * now ? "HIT" : "STAY", actor: seat };
  }
  if (pd.type === "REVENGE") {
    const top = others.reduce((b, i) => (s.players[i].score + pts(s.players[i]) > s.players[b].score + pts(s.players[b]) ? i : b), others[0]);
    const mine = me.score + pts(me) - FLIP7_BONUS, his = s.players[top].score + pts(s.players[top]);
    return { type: "REVENGE", actor: seat, target: mine < s.target && his >= s.target - 20 ? top : null };
  }
  const best = (who: number, card: PickCard) => {
    const opts = pickOptions(s, who, card), sets: Choice[][] = [];
    if (card === "swap") { for (const a of opts) for (const b of opts) if (a.seat < b.seat) sets.push([a, b]); } else for (const o of opts) sets.push([o]);
    let top: { picks: Choice[]; rows: Row[]; v: number } | null = null;
    for (const picks of sets) { const rows = preview(s.players, who, card, picks), v = view(rows, who); if (!top || v > top.v) top = { picks, rows, v }; }
    return top;
  };
  if (pd.type === "PICK") return { type: "PICK", actor: seat, picks: best(seat, pd.card)!.picks };

  const c = pd.card, pool = pd.options.filter((i) => i !== seat);
  if (isPick(c)) {
    const mine = pd.options.includes(seat) ? best(seat, c) : null;
    if (mine && (mine.v >= view(s.players, seat) - 0.01 || !pool.length)) return { type: "PICK", actor: seat, picks: mine.picks };
    let to = pool[0] ?? seat, v = -Infinity;
    if (c === "steal" || !mine) for (const i of pool) { const r = best(i, c); const x = r ? view(r.rows, seat) : -Infinity; if (x > v) { v = x; to = i; } }
    if (mine && mine.v >= v) return { type: "PICK", actor: seat, picks: mine.picks };
    return { type: "GIVE", actor: seat, target: to };
  }
  if (!pool.length) return { type: "GIVE", actor: seat, target: pd.options[0] };
  const pick = (f: (i: number) => number) => pool.reduce((b, i) => (f(i) > f(b) ? i : b), pool[0]);
  if (isMod(c)) {
    const cut = (i: number) => { const p = s.players[i]; return (pts(p) - pts({ ...p, mods: [...p.mods, c] })) * weight[i]; };
    return { type: "GIVE", actor: seat, target: pick((i) => cut(i) + weight[i] * 0.01) };
  }
  // 逼人翻牌：挑爆牌机会大、损失也大的人；翻四张时面前牌太少的人反而可能赚到
  const hurt = (i: number) => { const p = s.players[i], r = riskOf(left, p.line); return ((c === "four" ? 1 - (1 - Math.min(0.95, r + 0.08)) ** 4 : r) * (pts(p) + 6) - (c === "four" ? 6 : 1.5)) * weight[i]; };
  return { type: "GIVE", actor: seat, target: pick(hurt) };
}
