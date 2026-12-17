import { siteResponseMs, siteTurnMs } from "../../../packages/threshold/src/site-release.ts";

type Reply = { actor: number; lastActor: number | null; kind: string; target?: number; blocked: boolean };
export type TableInfo = {
  prompt: string | null;
  actionSeat: number | null;
  remaining: number;
  removed: number[];
  reply?: Reply;
  discard?: string | null;
  visibleTop?: string | null;
  returnCount?: number;
  dead?: { seat: number }[];
};
type SeatHand = {
  cards: string[];
  known: string[];
  blind?: boolean;
  maySkipReturn?: boolean;
  reclaimChoices?: string[];
  seenDraw?: string;
};
export type Clock = {
  key: string;
  kind: "response" | "turn";
  seat: number;
  ends: number | null;
  left: number;
  botAt: number | null;
};
export const EK_BOT_MS = 1_250;
export function ekClock(
  v: { match: number; revision: number; info: TableInfo; bot: boolean; staffed: boolean },
  previous: Clock | undefined,
  now: number,
  limits = { turn: siteTurnMs, response: siteResponseMs, bot: EK_BOT_MS },
): Clock | undefined {
  const { actionSeat: seat, prompt, reply } = v.info;
  if (seat === null) return;
  const response = prompt === "response" && !!reply;
  const kind = response ? "response" : "turn";
  const key = response
    ? JSON.stringify([v.match, kind, reply.actor, reply.lastActor, reply.kind, reply.target, reply.blocked])
    : JSON.stringify([v.match, kind, seat, v.revision, prompt]);
  const old = previous?.key === key ? previous : undefined;
  const left = old ? old.ends === null ? old.left : Math.max(0, old.ends - now) : limits[kind];
  const ends = !v.staffed ? null : old?.ends ?? now + left;
  const botAt = !v.staffed || !v.bot ? null
    : old?.botAt != null && old.seat === seat ? old.botAt : Math.min(ends!, now + limits.bot);
  return { key, kind, seat, ends, left, botAt };
}

/** Only the recipient's projection and publicly known board state are admissible. */
export function ekDefaultMove(
  info: TableInfo,
  hand: SeatHand,
  source: "bot" | "timeout",
  random: (n: number) => number,
): Record<string, unknown> | null {
  const { actionSeat: seat, prompt } = info;
  const { cards } = hand;
  const randomIndex = (list: number[]) => list.length ? list[random(list.length)] : undefined;
  const indexes = (eligible: (card: string) => boolean) => cards.flatMap((c, i) => eligible(c) ? [i] : []);
  switch (prompt) {
    case null: {
      // Simple opponent: only act on visible danger, never on an unknown pile.
      const skip = cards.indexOf("advance");
      if (source === "bot" && !hand.blind && skip >= 0 &&
          (info.visibleTop === "implodeUp" || ["hazard", "implodeUp"].includes(hand.known[0] ?? "")))
        return { op: "play", index: skip };
      return info.remaining > 0 ? { op: "draw" } : null;
    }
    case "response": {
      if (source === "bot") {
        const at = cards.indexOf("block");
        // Counter only a published, still active threat to this seat
        // (or defend the bot's own prior action against another player).
        if (!hand.blind && info.reply && info.reply.lastActor !== seat && at >= 0 &&
          ((info.reply.target === seat && !info.reply.blocked) ||
           (info.reply.actor === seat && info.reply.blocked))) return { op: "block", index: at };
        return null; // Do not shorten the window based on private inventory.
      }
      return { op: "pass" };
    }
    case "danger": {
      const normal = cards.findIndex(c => c === "zombie" || c === "recover" || c === "god");
      const copied = info.discard === "zombie" || info.discard === "recover" ? cards.indexOf("clone") : -1;
      const at = hand.blind && cards.length ? random(cards.length) : normal >= 0 ? normal : copied;
      return at >= 0 ? { op: "protect", index: at } : { op: "forfeit" };
    }
    case "recover":
    case "implode":
    case "bury":
      return { op: "insert", depth: random(info.remaining + 1) };
    case "give": {
      const at = randomIndex(indexes(() => true));
      return at === undefined ? null : { op: "give", index: at };
    }
    case "garbage": {
      const at = randomIndex(indexes(c => c !== "god" && (c !== "hazard" || !cards.includes("hold"))));
      return at !== undefined ? { op: "contribute", index: at } : hand.maySkipReturn ? { op: "skipReturn" } : null;
    }
    case "revive": {
      const at = randomIndex(info.dead?.map(d => d.seat) ?? []);
      return at === undefined ? null : { op: "revive", target: at };
    }
    case "arrange":
      return { op: "arrange", order: hand.known.map((_, i) => i) };
    case "armAssign":
      return { op: "assign", swap: random(2) === 1 };
    case "armChoose":
      return { op: "choose", swap: random(2) === 1 };
    case "raise":
      return { op: source === "bot" && ["hazard", "implodeUp"].includes(hand.seenDraw ?? "") ? "top" : "keep" };
    case "dig":
      return { op: "keep" };
    case "reclaim": {
      const choices = hand.reclaimChoices?.filter(c => c !== "hazard") ?? [];
      const requested = choices[0] ?? hand.reclaimChoices?.[0];
      return requested ? { op: "reclaim", requested } : null;
    }
    default:
      // No gameplay timeout is invented for an unsupported experimental stage.
      return null;
  }
}
