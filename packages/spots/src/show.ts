/** 演出：把一次操作新增的记录拆成一段段，时长只写在这里，网页和服务器（人机等待）共用。 */
import { LOG_KEEP, trick, type LogEntry, type SPView, type SPState } from "./index.ts";

export const BEAT: Record<LogEntry["type"], number> = {
  TRICK: 480, ROLL: 900, REROLL: 900, PLACE: 620, TREATS: 520, TROT: 380, DIG: 380,
  BUST: 1700, SCORE: 1250, DRAW: 620, RESET: 850, AILA: 1500, WIN: 1100, END: 120,
};
/** 从旧局面走到新局面，新增了哪些记录 */
export const freshLog = (prev: Pick<SPState, "log">, next: Pick<SPState, "log">) => next.log.slice(Math.min(prev.log.length, LOG_KEEP));
export const showMs = (events: LogEntry[]) => events.reduce((a, e) => a + BEAT[e.type], 0);

/** 把一条记录演到局面上：界面逐条往前推，不会提前看到后面的结果 */
export function advance(v: SPView, e: LogEntry, next: SPView): SPView {
  if (e.type === "ROLL" || e.type === "REROLL" || e.type === "WIN") return next;
  const w = structuredClone(v), p = w.players[e.seat];
  switch (e.type) {
    case "TRICK": {
      const t = w.tricks.findIndex((x) => x.id === e.trick);
      w.used = t; w.step = null; w.tricks[t].treats = 0; p.treats += e.n ?? 0;
      break;
    }
    case "PLACE": {
      const st = v.step;
      w.step = null;
      if (st?.kind !== "PLACE" || !e.targets) break;
      e.targets.forEach((t, i) => {
        if (t === "discard") return;
        if (t === "yard") p.yard.push(st.dice[i]);
        else p.dogs[t.dog].dice[t.slot] = st.dice[i];
      });
      break;
    }
    case "TREATS": p.treats += e.n ?? 0; break;
    case "BUST":
      p.yard = [];
      for (const d of p.dogs) if (!d.scored) d.dice = d.dice.map(() => null);
      break;
    case "SCORE":
      for (const d of p.dogs) if (e.cards!.includes(d.card)) { d.scored = true; d.dice = d.dice.map(() => null); }
      break;
    case "DRAW":
      p.dogs.push(...e.cards!.map((c) => structuredClone(next.players[e.seat].dogs.find((d) => d.card === c)!)));
      for (const d of p.dogs) if (e.cards!.includes(d.card)) { d.scored = false; d.dice = d.dice.map(() => null); }
      w.top = next.top; w.deckCount = next.deckCount;
      break;
    case "RESET":
      w.tricks.forEach((t) => (t.up = true)); w.used = null;
      if (e.tile! >= 0) w.tricks[e.tile!].treats++;
      break;
    case "END":
      if (w.used !== null) w.tricks[w.used].up = false;
      w.used = null; w.step = null; if (!w.aila) w.turn = (w.turn + 1) % w.players.length;
      break;
    case "AILA":
      if (e.text === "flip") { const t = w.tricks[e.tile!]; t.up = false; t.treats = 0; w.aila!.treats += e.n ?? 0; }
      else { if (e.text === "treats") w.aila!.treats -= 2; w.aila!.scored = next.aila!.scored.slice(0, w.aila!.scored.length + 1); }
      break;
    case "DIG":
      w.players.forEach((q, i) => { if (next.players[i].yard.length) q.yard = [...next.players[i].yard]; });
      break;
    case "TROT": p.dogs.forEach((d, i) => { if (!d.scored && next.players[e.seat].dogs[i] && !next.players[e.seat].dogs[i].scored) d.dice = [...next.players[e.seat].dogs[i].dice]; }); break;
  }
  return w;
}

/** 接下来掷 n 颗，怎么放都得爆院的可能性（0–1）。只看狗身上的空格和院子，n ≤ 4 精确，再多按 4000 次抽样 */
export function bustOdds(open: number[], yard: number, n: number): number {
  const slots = [0, 0, 0, 0, 0, 0, 0];
  for (const v of open) slots[v]++;
  const over = (dice: number[]) => {
    const c = [0, 0, 0, 0, 0, 0, 0]; let b = yard;
    for (const x of dice) if (++c[x] > slots[x]) b += x;
    return b > 7;
  };
  let bad = 0;
  const total = n <= 4 ? 6 ** n : 4000;
  let r = 12345;
  for (let k = 0; k < total; k++) {
    let q = k;
    const dice = Array.from({ length: n }, () => {
      if (n <= 4) { const x = 1 + (q % 6); q = Math.floor(q / 6); return x; }
      r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff; return 1 + ((r >> 12) % 6);
    });
    if (over(dice)) bad++;
  }
  return bad / total;
}
export const trickName = (e: LogEntry) => (e.trick ? trick(e.trick).zh : "");
