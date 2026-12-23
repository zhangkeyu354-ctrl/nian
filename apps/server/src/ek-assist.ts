import { siteResponseMs, siteTurnMs } from "../../../packages/threshold/src/site-release.ts";

type Reply = { actor: number; lastActor: number | null; kind: string; target?: number; blocked: boolean };
export type TableInfo = {
  prompt: string | null;
  actionSeat: number | null;
  remaining: number;
  removed: number[];
  counts?: number[];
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
export const EK_BOT_MS = 1_600;
/** 人机的节奏跟着桌上的演出：回应要快，拆弹要让全桌看清引线在烧。 */
const botPace = (prompt: string | null) =>
  prompt === "response" ? .35 : prompt === "danger" ? 1.7 : prompt === "recover" ? 1.1 : 1;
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
    : old?.botAt != null && old.seat === seat ? old.botAt : Math.min(ends!, now + limits.bot * botPace(prompt));
  return { key, kind, seat, ends, left, botAt };
}

const CATS = /^(?:cat[1-5]|zCat[1-4])$/;
/** 人机轮到自己时出不出牌：只看自己的手牌、自己偷看到的牌顶和公开张数。 */
function botPlay(info: TableInfo, hand: SeatHand, random: (n: number) => number): Record<string, unknown> | null {
  const { cards, known } = hand, seat = info.actionSeat;
  if (hand.blind || info.remaining < 1) return null;
  const rivals = (info.counts ?? []).flatMap((n, i) => i !== seat && n > 0 && !info.removed.includes(i) ? [i] : []);
  const alive = (info.counts ?? []).flatMap((_, i) => i !== seat && !info.removed.includes(i) ? [i] : []);
  const pick = (list: number[]) => list[random(list.length)];
  const play = (card: string, target?: number) => {
    const index = cards.indexOf(card);
    return index < 0 ? null : { op: "play", index, ...(target === undefined ? {} : { target }) };
  };
  const dodge = () => play("pressure") ?? (alive.length ? play("targeted", pick(alive)) : null) ?? play("mix");
  if (["hazard", "implodeUp"].includes(known[0] ?? "")) return dodge();
  if (known.length) return null; // 看过牌顶是安全的，直接摸
  // 牌堆越薄越想躲；平时只是偶尔出一张，免得一回合拖太久。
  const tense = info.remaining <= (alive.length + 1) * 2;
  if (random(100) >= (tense ? 70 : 38)) return null;
  const pair = cards.findIndex((c, i) => CATS.test(c) && cards.indexOf(c, i + 1) > i);
  const options = [
    play("scan"),
    rivals.length ? play("request", pick(rivals)) : null,
    rivals.length && pair >= 0
      ? { op: "combo", indices: [pair, cards.indexOf(cards[pair], pair + 1)], target: pick(rivals) } : null,
    tense ? play("advance") ?? dodge() : null,
  ].filter(x => x !== null);
  return options.length ? options[random(options.length)] : null;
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
      if (source === "bot") {
        const move = botPlay(info, hand, random);
        if (move) return move;
      }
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
        // Every bot passes after the same short beat, whether or not it holds a counter,
        // so the pace never tells the table what is in its hand.
        return { op: "pass" };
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
