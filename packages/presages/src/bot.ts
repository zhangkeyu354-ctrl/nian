import { CARDS, targetsFor, viewForPS, isAbsolute, type Command, type PSState } from "./index.ts";

/** 简单人机：只用自己能看到的信息。队友领先时垫小牌，否则尽量出大牌把牌甩掉。 */
export function botMove(s: PSState, seat: number): Command {
  const v = viewForPS(s, seat);
  const task = v.task;
  if (!task) throw Error("现在不该人机行动");
  const pickOf = (cards: number[]) => cards[Math.floor(Math.random() * cards.length)];
  const low = (cards: number[]) => [...cards].sort((a, b) => a - b)[0];
  const high = (cards: number[]) => [...cards].sort((a, b) => b - a)[0];
  if (task.kind === "SECRET" || task.kind === "CHANCE") return { type: "PICK", actor: seat, card: low(task.legal) };
  if (task.kind === "ABSOLUTE") {
    const mate = v.teamOf[task.with!] === v.teamOf[seat];
    const nonAbs = task.legal.filter((c) => !isAbsolute(c));
    return { type: "PICK", actor: seat, card: mate ? high(task.legal) : low(nonAbs.length ? nonAbs : task.legal) };
  }
  const inPlay = v.slots.flatMap((x, i) => (x ? [{ ...x, at: i }] : []));
  const best = inPlay.length ? inPlay.reduce((a, b) => (a.card > b.card ? a : b)) : null;
  const mateWinning = best && v.teamOf[best.at] === v.teamOf[seat] && best.at !== seat;
  const legal = task.legal;
  const card = mateWinning ? low(legal) : high(legal) > (best?.card ?? 0) ? high(legal) : low(legal);
  const cmd: Extract<Command, { type: "PLAY" }> = { type: "PLAY", actor: seat, card };
  if (CARDS[card].timing === "now") {
    const targets = targetsFor(s, seat, card);
    const opp = targets.filter((t) => v.teamOf[t] !== v.teamOf[seat]);
    const mates = targets.filter((t) => v.teamOf[t] === v.teamOf[seat]);
    if (card === 15) cmd.dir = Math.random() < 0.5 ? "LOW" : "HIGH";
    else if (card === 21) {
      if (opp.length && Math.random() < 0.5) cmd.target = pickOf(opp);
    } else if (targets.length) {
      if (card === 24) {
        cmd.mode = mates.length ? "SHOW" : "SEE";
        cmd.target = mates.length ? pickOf(mates) : pickOf(targets);
        const rest = v.hand.filter((c) => c !== card);
        if (cmd.mode === "SHOW") {
          if (rest.length) cmd.pick = low(rest);
          else cmd.mode = "SEE";
        }
      } else if (isAbsolute(card)) {
        const rest = v.hand.filter((c) => c !== card);
        cmd.target = mates.length ? pickOf(mates) : pickOf(targets);
        if (rest.length) cmd.pick = mates.length ? high(rest) : low(rest);
      } else cmd.target = pickOf(opp.length ? opp : targets);
    }
  }
  return cmd;
}
