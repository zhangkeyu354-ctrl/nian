import { kindOf, playableCards, targetsFor, waiting, randInt, type Command, type HDState } from "./index.ts";

/** 人机：能赢就赢；拿着犯人就想办法把它传走；侦探优先问没出过牌的、手牌少的人。 */
export function botMove(s: HDState, seat: number): Command | null {
  if (s.phase === "ROUND_END") return s.ack[seat] ? null : { type: "ACK", actor: seat };
  if (s.phase !== "PLAY" || !waiting(s).includes(seat)) return null;
  const r = { rng: (s.rng ^ (seat * 2654435761) ^ (s.log.length * 40503)) >>> 0 };
  const pick = <T>(l: T[]) => l[randInt(r, l.length)];
  const hand = s.players[seat].hand;
  const kind = (c: number) => kindOf(s, c);
  const holding = hand.some((c) => kind(c) === "culprit");
  const pd = s.pending;
  if (!pd) {
    const list = playableCards(s, seat);
    const byKind = (k: string) => list.find((c) => kind(c) === k);
    const first = byKind("first") ?? byKind("culprit");
    if (first !== undefined) return { type: "PLAY", actor: seat, card: first };
    const order = holding
      ? ["trade", "info", "rumor", "accomplice", "witness", "normal", "boy", "dog", "detective", "alibi"]
      : ["detective", "dog", "witness", "trade", "rumor", "info", "accomplice", "normal", "boy", "alibi"];
    for (const k of order) {
      const c = byKind(k);
      if (c !== undefined && !(k === "alibi" && holding && hand.length > 2)) return { type: "PLAY", actor: seat, card: c };
    }
    return { type: "PLAY", actor: seat, card: pick(list) };
  }
  if (pd.type === "TARGET") {
    const list = targetsFor(s, seat, pd.card);
    const known = s.players[seat].notes.filter((n) => n.round === s.round).map((n) => n.text).join("\n");
    const sure = list.find((t) => known.includes(`犯人牌在 ${s.players[t].name}`));
    return { type: "TARGET", actor: seat, target: sure ?? pick(list) };
  }
  const nonCulprit = hand.filter((c) => kind(c) !== "culprit");
  if (pd.type === "DOG_DISCARD") return { type: "PICK", actor: seat, card: pick(nonCulprit.length ? nonCulprit : hand) };
  // 交易 / 情报交换：拿着犯人就传出去，否则传张没用的
  const culprit = hand.find((c) => kind(c) === "culprit");
  if (culprit !== undefined && !hand.some((c) => kind(c) === "alibi")) return { type: "PICK", actor: seat, card: culprit };
  const junk = hand.filter((c) => ["normal", "boy", "first"].includes(kind(c)));
  return { type: "PICK", actor: seat, card: pick(junk.length ? junk : nonCulprit.length ? nonCulprit : hand) };
}
