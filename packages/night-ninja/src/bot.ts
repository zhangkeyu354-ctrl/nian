import { CARDS, STAGES, randInt, stageCards, targetsFor, type Command, type NNState } from "./index.ts";

/** 人机：轮抽偏爱击杀牌和反应牌；有牌就亮；目标随机，偏向不知道是不是队友的人。 */
const PREF: Record<string, number> = { shinobi: 9, mastermind: 8, monk: 8, blind: 7, trickster: 6, martyr: 5, mystic: 4, spy: 3 };

export function botMove(s0: NNState, seat: number): Command | null {
  const s = { rng: (s0.rng ^ (seat * 2654435761)) >>> 0 };
  const me = s0.players[seat];
  if (s0.phase === "DRAFT" && s0.draft && s0.draft.picked[seat] === null) {
    const o = [...s0.draft.offers[seat]].sort((a, b) => (PREF[CARDS[b].kind] ?? 0) - (PREF[CARDS[a].kind] ?? 0));
    return { type: "DRAFT_PICK", actor: seat, card: o[0] };
  }
  if (s0.phase === "ROUND_END" && !s0.ack[seat]) return { type: "ACK", actor: seat };
  const nt = s0.night;
  if (s0.phase !== "NIGHT" || !nt) return null;
  const pd = nt.pending;
  if (!pd) {
    if (nt.decided[seat] !== null) return null;
    return { type: "DECIDE", actor: seat, cards: stageCards(s0, seat) };
  }
  if (pd.seat !== seat) return null;
  const friend = (t: number) => {
    const h = me.seen[t];
    return !!h && h.side === me.knownHouse.side && h.side !== "ronin";
  };
  const pick = (list: number[]) => {
    const good = list.filter((t) => !friend(t));
    const from = good.length ? good : list;
    return from[randInt(s, from.length)];
  };
  switch (pd.type) {
    case "TARGET": {
      const list = targetsFor(s0, seat, pd.card);
      const c = CARDS[pd.card];
      if (c.trick === "shapeshifter") {
        const others = list.filter((t) => t !== seat);
        const a = others[randInt(s, others.length)];
        const rest = others.filter((t) => t !== a);
        return { type: "TARGET", actor: seat, target: a, target2: rest[randInt(s, rest.length)] };
      }
      return { type: "TARGET", actor: seat, target: pick(list) };
    }
    case "SHAPESHIFT":
      return { type: "CHOOSE", actor: seat, choice: randInt(s, 2) ? "swap" : "keep" };
    case "TROUBLE":
      return { type: "CHOOSE", actor: seat, choice: friend(pd.target) ? "keep" : "reveal" };
    case "MERCHANT_LOOK":
      return { type: "CHOOSE", actor: seat, choice: "house" };
    case "MERCHANT_SWAP": {
      const mine = me.tokens;
      const low = mine.indexOf(Math.min(...mine));
      return { type: "CHOOSE", actor: seat, choice: "swap", give: low, take: randInt(s, s0.players[pd.target].tokens.length) };
    }
    case "DIG": {
      const i = pd.options.findIndex((c) => STAGES.indexOf(CARDS[c].kind) > nt.stage || ["monk", "martyr", "mastermind"].includes(CARDS[c].kind));
      return { type: "CHOOSE", actor: seat, choice: "pick", index: i >= 0 ? i : 0 };
    }
    case "DIG_PLAY": {
      const later = STAGES.indexOf(CARDS[pd.got].kind) > nt.stage;
      return { type: "CHOOSE", actor: seat, choice: later ? "keep" : "now" };
    }
    case "SHINOBI":
      return { type: "CHOOSE", actor: seat, choice: friend(pd.target) ? "spare" : "kill" };
    case "REACT": {
      const k = me.hand.map((c) => CARDS[c].kind);
      return { type: "CHOOSE", actor: seat, choice: k.includes("monk") ? "monk" : k.includes("martyr") ? "martyr" : "none" };
    }
  }
  return null;
}
