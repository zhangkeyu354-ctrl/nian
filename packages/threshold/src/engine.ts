import { isOrdinaryCat, revivalCats } from "./card-kinds.ts";
import { isSiteRevival, isSourcedSlap, type PartySlapPrint } from "./site-editions.ts";
import type { RecipeProfile } from "./recipes.ts";
import { recipePhysical, recipeSheet } from "./site-recipes.ts";
import { randomInt } from "node:crypto";
import type {
  Position,
  TableRules,
} from "../../../apps/server/src/private-table.ts";
export const effects = [
  "scan",
  "arrange",
  "mix",
  "request",
  "advance",
  "pressure",
  "block",
  "recover",
  "hazard",
  "plain",
  "god",
  "devil",
  "armageddon",
  "raise",
  "reveal3",
  "zombie",
  "dig",
  "shuffleNow",
  "clair",
  "grave",
  "feed",
  "deadAttack",
  "clone",
  "bark",
  "tower",
  "now3",
  "share3",
  "takeThat",
  "potluck",
  "bury",
  "personal",
  "hidden",
  "hold",
  "wipe",
  "mark",
  "blind",
  "super",
  "scan5",
  "arrange5",
  "swap",
  "garbage",
  "wild",
  "targeted",
  "targeted3",
  "bottom",
  "reverse",
  "implodeDown",
  "implodeUp",
  "cat1",
  "cat2",
  "cat3",
  "cat4",
  "cat5",
  ...revivalCats,
  "splinter",
  "sample",
  "toll",
  "backdraft",
  "round",
] as const;
export type Card = (typeof effects)[number];
type Hand = {
  cards: Card[];
  known: Card[];
  marked?: number[];
  blind?: boolean;
  seenDraw?: Card;
  seenBlind?: { kind: "favor" | "contribution"; card: Card };
  observedDepths?: number[];
  duelOrder?: boolean;
  reclaimChoices?: Card[];
  mayWatch?: boolean;
  sealIndex?: number; // only in a live, authorized trial projection
  samples?: Card[];
  mimics?: Card[];
  maySkipReturn?: boolean;
  blindWindow?: "play" | "watch";
};
type Play = {
  kind:
    | "request"
    | "advance"
    | "pressure"
    | "scan"
    | "arrange"
    | "mix"
    | "pair"
    | "trio"
    | "reclaim"
    | "targeted"
    | "targeted3"
    | "bottom"
    | "reverse"
    | "wipe"
    | "mark"
    | "blind"
    | "super"
    | "scan5"
    | "arrange5"
    | "swap"
    | "garbage"
    | "tower"
    | "now3"
    | "share3"
    | "takeThat"
    | "potluck"
    | "bury"
    | "personal"
    | "dig"
    | "shuffleNow"
    | "grave"
    | "feed"
    | "deadAttack"
    | "armageddon"
    | "raise"
    | "reveal3"
    | "sample"
    | "toll"
    | "backdraft"
    | "round";
  actor: number;
  target?: number;
  requested?: Card;
};
type Pending =
  | {
      type: "response";
      play: Play;
      order: number[];
      waived: number;
      blocked: boolean;
    }
  | { type: "give"; from: number; to: number }
  | { type: "blindTarget"; seat: number; kind: "request" | "mark" | "blind" }
  | { type: "reclaim"; seat: number }
  | {
      type: "recover";
      seat: number;
      cards?: Card[];
      watchers?: number[];
      finish?: boolean;
      revived?: number;
    }
  | { type: "revive"; seat: number; ownRisk?: boolean; finish?: boolean }
  | { type: "dig"; seat: number; card: Card }
  | {
      type: "danger";
      seat: number;
      bark?: boolean;
      armActor?: number;
      splinter?: boolean;
    }
  | { type: "offer" | "toll"; seat: number; recipient: number }
  | { type: "take"; seat: number; owner: number; indices: number[] }
  | { type: "round"; seat: number; rest: number[] }
  | { type: "armAssign"; seat: number; defender: number; firstGod: boolean }
  | { type: "armChoose"; seat: number; attacker: number; attackerGod: boolean }
  | { type: "raise"; seat: number; card: Card }
  | { type: "arrange"; seat: number; count?: number; share?: number }
  | { type: "bury"; seat: number; card: Card }
  | {
      type: "garbage";
      potluck?: boolean;
      recipient?: number;
      order: number[];
      index: number;
      collected: Card[];
    }
  | { type: "implode"; seat: number };
type Internal = {
  pile: Card[];
  out: Card[];
  removed: number[];
  sidelined: Card[];
  short?: boolean; // Older saves lack this field. Eliminations also populate sidelined.
  dualRisk?: true; // Set only by the documented two-seat Imploding special setup.
  edition: Edition;
  recipe?: { id: string; profile: RecipeProfile };
  crossId?: string;
  // Only present in the combination that shares previews with retired seats.
  sharePolicy?: 1;
  burglarHolder?: number;
  relaySeat?: number;
  deckCheckKey?: string; // Bound to the trusted local file, not a rule selector.
  sealTrial?: 1; // Only set by the isolated response lab.
  stash?: Card[];
  towerOwner?: number;
  barkOwner?: number;
  extraBarkOwner?: number;
  barkDiscard?: boolean;
  redirects?: Record<number, number>;
  dead?: Record<number, Card>;
  // No credential, hand, connection or room seat is ever allocated for this role.
  companion?: { shield: boolean; flips: Card[]; won: boolean };
  observed?: Record<number, number[]>;
  duelReveal?: { winner: number; loser: number };
  reveal?: Card[];
  direction: 1 | -1;
  credits: number;
  pressure: boolean;
  pending: Pending | null;
  interruptions?: {
    seats: number[];
    returnTo: Pending | null;
    advance: boolean;
  };
  event: string;
};
export type Edition =
  | "original"
  | "duel"
  | "party120"
  | "party122Attack"
  | "party122Slap"
  | PartySlapPrint
  | "partyCall"
  | "partyBend"
  | "imploding"
  | "streaking"
  | "streakImploding"
  | "barking"
  | "zombie"
  | "zombieCompanion"
  | "apocalypse"
  | "apocalypseParty"
  | "fourth"
  | "fourthParty"
  | "goodEvil"
  | "cross"
  | "burglar"
  | "nsfwRules"
  | "recipe"
  | "relay"
  | "journal"
  | "fixture";
type State = Position<Hand> & { internal: Internal };
export type Config = {
  copies: Partial<Record<Card, number>>;
  startCards: number;
  initialRecoveries: number;
  hazardsPerSeat: (count: number) => number;
  scanCount: number;
  original?: boolean;
  edition?: Edition;
  minSeats?: number;
  maxSeats?: number;
  maxExtraRecoveries?: number;
  // Trusted validation tables may guarantee precisely one starting protection.
  reserveAfterDeal?: boolean;
  imploding?: boolean;
  streaking?: boolean;
  barking?: boolean;
  zombie?: boolean;
  // Only set by trusted profiles; clients cannot supply the protection mix or stock size.
  revivalSetup?: {
    protections: number;
    trim: "always" | "optional";
    stock: number;
  };
  goodEvil?: boolean;
  burglar?: boolean;
  recipe?: { id: string; profile: RecipeProfile };
  crossId?: string;
  rng?: (n: number) => number;
};
function need(v: unknown, m: string): asserts v {
  if (!v) throw Error(m);
}
function state(x: Position<Hand>): State {
  return x as State;
}
function shuffle<T>(a: T[], rng: (n: number) => number) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    need(Number.isInteger(j) && j >= 0 && j <= i, "随机源无效");
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function clearKnown(s: State) {
  s.internal.reveal = undefined;
  s.privateZones.forEach((p) => {
    p.known = [];
  });
}
function alive(s: State) {
  return s.privateZones
    .map((_, i) => i)
    .filter((i) => !s.internal.removed.includes(i));
}
const companionSeat = 2;
function next(s: State, i: number) {
  if (s.internal.companion) {
    const ring = [0, companionSeat, 1];
    const start = ring.indexOf(i);
    for (let j = 1; j <= ring.length; j++) {
      const candidate = ring[(start + j) % ring.length];
      if (!s.internal.removed.includes(candidate)) return candidate;
    }
    throw Error("无可用座位");
  }
  const a = alive(s);
  return s.internal.direction === -1
    ? (a.findLast((n) => n < i) ?? a.at(-1)!)
    : (a.find((n) => n > i) ?? a[0]);
}
// This restriction exists only for the two off-pile + return combinations.
// It must not apply to donations to other seats, or to ordinary collections.
function offPileReturn(d: Internal, potluck: boolean) {
  return (
    d.edition === "cross" &&
    d.crossId === (potluck ? "good-barking" : "good-streaking")
  );
}
// The restricted gift is distinct from giving to a living player and
// depositing a card in the draw pile. Only this specific recipient applies.
function restrictedGift(s: State, i: number) {
  const d = s.internal,
    p = d.pending;
  return (
    checksRiskOnReturn(s) &&
    p?.type === "garbage" &&
    p.order[p.index] === i &&
    p.recipient !== undefined &&
    d.removed.includes(p.recipient) &&
    d.dead?.[p.recipient] !== undefined &&
    !d.removed.includes(i)
  );
}
function giftIndices(hand: Card[]) {
  const guarded = hand.includes("hold");
  return hand.flatMap((card, j) => (guarded && card === "hazard" ? [] : [j]));
}
function blockedReturn(s: State, i: number) {
  const p = s.internal.pending;
  const cards = s.privateZones[i].cards;
  if (restrictedGift(s, i)) return !giftIndices(cards).length;
  return (
    p?.type === "garbage" &&
    p.recipient === undefined &&
    p.order[p.index] === i &&
    offPileReturn(s.internal, !!p.potluck) &&
    cards.length === 1 &&
    cards[0] === "god"
  );
}
function retiredBlind(s: State, i: number) {
  const d = s.internal;
  return (
    d.edition === "cross" &&
    d.crossId === "zombie-streaking" &&
    !!s.privateZones[i]?.blind &&
    d.removed.includes(i) &&
    d.dead?.[i] !== undefined
  );
}
function livingBlind(s: State, i: number) {
  return (
    checksRiskOnReturn(s) &&
    !!s.privateZones[i]?.blind &&
    !s.internal.removed.includes(i) &&
    s.internal.dead?.[i] === undefined
  );
}
// This hint describes timing, never whether a face-down hand contains a match.
function blindWindow(s: State, i: number): Hand["blindWindow"] {
  if (
    (!retiredBlind(s, i) && !livingBlind(s, i)) ||
    s.ranking !== null ||
    !s.privateZones[i].cards.length
  )
    return;
  const p = s.internal.pending;
  if (!p) return s.turn === i ? undefined : "play";
  if (
    p.type === "recover" &&
    p.seat !== i &&
    p.watchers &&
    !p.watchers.includes(i)
  )
    return "watch";
}
// undefined leaves other profiles, turns and actions entirely alone. false
// rejects malformed or mistimed attempts before consulting a card's identity.
function blindAttempt(s: State, i: number, input: unknown) {
  if (
    (!retiredBlind(s, i) && !livingBlind(s, i)) ||
    !input ||
    typeof input !== "object" ||
    Array.isArray(input)
  )
    return;
  const a = input as { op?: unknown; index?: unknown; target?: unknown };
  const active = livingBlind(s, i);
  if (active && a.op === "combo") return false;
  if (a.op !== "play" && a.op !== "watch") return;
  const onTurn =
    active &&
    s.turn === i &&
    !s.internal.pending &&
    s.ranking === null &&
    a.op === "play";
  if (
    (!onTurn && a.op !== blindWindow(s, i)) ||
    typeof a.index !== "number" ||
    !Number.isInteger(a.index) ||
    a.index < 0 ||
    a.index >= s.privateZones[i].cards.length ||
    Object.keys(a).some(
      (k) =>
        k !== "op" && k !== "index" && !(a.op === "play" && k === "target"),
    )
  )
    return false;
  if (
    a.target !== undefined &&
    (typeof a.target !== "number" ||
      !Number.isInteger(a.target) ||
      (onTurn
        ? a.target < 0 || a.target >= s.privateZones.length || a.target === i
        : !s.internal.removed.includes(a.target) ||
          s.internal.dead?.[a.target] === undefined))
  )
    return false;
  return onTurn ? "own" : a.op;
}
function includesRetiredNeighbors(d: Internal) {
  return d.edition === "cross" && d.crossId === "zombie-barking" && !!d.dead;
}
// Visibility follows the adjacent seat in this combination, NOT the turn
// cursor. Other combinations still skip eliminated seats, as does next().
function shareRecipient(s: State, actor: number) {
  if (!includesRetiredNeighbors(s.internal)) return next(s, actor);
  const n = s.privateZones.length;
  return (actor + s.internal.direction + n) % n;
}
// An old completed share did not record who was entitled to each cached
// preview. Discard ambiguous previews rather than guessing their provenance.
// A fresh pending sort still needs its owner's input to finish normally.
function untrustedPreview(d: Internal, seat: number) {
  return (
    includesRetiredNeighbors(d) &&
    d.sharePolicy !== 1 &&
    d.out.includes("share3") &&
    !(d.pending?.type === "arrange" && d.pending.seat === seat)
  );
}
type TurnKit = "partyCall" | "partyBend";
function isTurnKit(id: unknown): id is TurnKit {
  return id === "partyCall" || id === "partyBend";
}
function hasReclaim(edition?: Edition) {
  return (
    edition === "party122Attack" ||
    edition === "party122Slap" ||
    isSourcedSlap(edition) ||
    isTurnKit(edition)
  );
}
function effectiveActor(s: State) {
  const p = s.internal.pending;
  if (
    p?.type === "offer" ||
    p?.type === "blindTarget" ||
    p?.type === "take" ||
    p?.type === "toll" ||
    p?.type === "round"
  )
    return p.seat;
  return p?.type === "response"
    ? p.order[p.waived]
    : p?.type === "garbage"
      ? p.order[p.index]
      : p?.type === "give"
        ? p.from
        : p?.type === "reclaim" ||
            p?.type === "recover" ||
            p?.type === "danger" ||
            p?.type === "arrange" ||
            p?.type === "implode" ||
            p?.type === "bury" ||
            p?.type === "revive" ||
            p?.type === "dig" ||
            p?.type === "raise" ||
            p?.type === "armAssign" ||
            p?.type === "armChoose"
          ? p.seat
          : s.turn;
}
export function thresholdWaitingSeat(x: Position<Hand>): number | undefined {
  return effectiveActor(state(x)) ?? undefined;
}
function advance(s: State) {
  if (s.internal.barkDiscard) {
    s.internal.out.push("bark", "bark");
    s.internal.barkDiscard = false;
  }
  if (s.internal.credits > 1) {
    s.internal.credits--;
    return;
  }
  s.turn = next(s, s.turn!);
  s.internal.credits = 1;
  s.internal.pressure = false;
}
function eliminate(s: State, i: number, cause: Card | null = "hazard") {
  const d = s.internal;
  d.pending = null;
  d.removed.push(i);
  if (d.burglarHolder === i) d.burglarHolder = undefined;
  if (d.relaySeat === i) {
    // The baton follows physical seating, even when turn order is reversed.
    const remaining = alive(s);
    d.relaySeat = remaining.find((j) => j > i) ?? remaining[0];
  }
  if (d.dead && cause) d.dead[i] = cause;
  else {
    // Only reclaim-enabled tables can recover a defeated hand from discards.
    const lost = s.privateZones[i].cards.splice(0).filter((k) => k !== "god");
    if (hasReclaim(d.edition)) d.out.push(...lost);
    else d.sidelined.push(...lost);
    if (cause) d.out.push(cause);
  }
  if (d.barkOwner === i && !d.dead) {
    d.out.push("bark");
    d.barkOwner = undefined;
  }
  if (d.redirects?.[i] !== undefined) {
    delete d.redirects[i];
    d.out.push("takeThat");
  }
  if (d.redirects)
    for (const [j, to] of Object.entries(d.redirects)) {
      if (to === i) {
        delete d.redirects[Number(j)];
        d.out.push("takeThat");
      }
    }
  if (s.privateZones[i]) s.privateZones[i].known = [];
  if (s.turn === i) {
    d.credits = 1;
    d.pressure = false;
  }
  if (!d.dead) {
    s.privateZones[i].blind = false;
    s.privateZones[i].marked = [];
  }
  d.event = "有一位玩家退场";
  const left = alive(s);
  if (d.companion && !d.removed.includes(companionSeat))
    left.push(companionSeat);
  if (left.length === 1) {
    s.turn = null;
    // Room ranking is a permutation of human seats only. In this mode the
    // winner may be outside the room, so publish the explicit winner as well.
    if (d.companion) d.companion.won = left[0] === companionSeat;
    s.ranking = [left[0], ...d.removed.slice().reverse()].filter(
      (seat) => seat < s.privateZones.length,
    );
  } else if (s.turn === i) s.turn = next(s, i);
}
function finishCompanionTurn(x: Position<Hand>) {
  const s = state(x),
    d = s.internal,
    helper = d.companion;
  if (!helper || s.turn !== companionSeat) return s;
  need(
    d.dead && !d.pending && !d.removed.includes(companionSeat),
    "公共席回合无效",
  );
  helper.flips = [];
  while (s.turn === companionSeat && s.ranking === null) {
    const card = d.pile.shift();
    need(card, "公共席没有可翻开的牌");
    helper.flips.push(card);
    for (const hand of s.privateZones) hand.known.shift();
    d.reveal = undefined;
    if (card !== "hazard") {
      d.pile.push(card);
      d.event = "公共席亮牌后放到牌底";
      advance(s);
    } else if (helper.shield) {
      helper.shield = false;
      d.out.push("zombie");
      d.observed = undefined;
      d.pile.push(card);
      const who = d.removed[0];
      if (who !== undefined) {
        need(d.dead[who] === "hazard", "公共席无法复归此角色");
        d.pile.push(d.dead[who]);
        delete d.dead[who];
        d.removed = [];
      }
      d.event =
        who === undefined
          ? "公共席用掉复归牌，炸弹猫放回牌底"
          : "公共席带回退场玩家，两张炸弹猫放回牌底";
      advance(s);
    } else {
      eliminate(s, companionSeat);
      d.event = "公共席已退场";
    }
  }
  return s;
}
function canProtect(s: State, i: number) {
  const h = s.privateZones[i].cards;
  return (
    h.includes("recover") ||
    h.includes("god") ||
    (!!s.internal.dead &&
      (h.includes("zombie") ||
        (s.turn === i &&
          (s.internal.out.at(-1) === "zombie" ||
            s.internal.out.at(-1) === "recover") &&
          h.includes("clone"))))
  );
}
function draw(s: State, i: number, bottom: boolean, mayChoose: boolean) {
  const d = s.internal,
    before = d.pile.length;
  const k = bottom ? d.pile.pop() : d.pile.shift();
  d.reveal = undefined;
  need(k, "没有可抽的牌");
  for (const h of s.privateZones) {
    if (!bottom) h.known.shift();
    else if (h.known.length === before) h.known.pop();
  }
  const to = d.redirects?.[i];
  if (to !== undefined) {
    delete d.redirects![i];
    d.out.push("takeThat");
    s.privateZones[i].seenDraw = k;
    s.privateZones[to].seenDraw = k;
    s.privateZones[i].blind = false;
    if (k === "implodeUp") {
      eliminate(s, to, k);
      if (s.ranking === null) advance(s);
    } else if (k === "implodeDown") {
      d.pending = { type: "implode", seat: to };
      d.interruptions = { seats: [], returnTo: null, advance: true };
    } else if (k === "hazard") {
      queueRisk(s, [to], true);
    } else {
      s.privateZones[to].cards.push(k);
      advance(s);
    }
    d.event = "被拦截的一张牌已暗交";
    return;
  }
  if (k === "implodeUp") {
    eliminate(s, i, k);
    return;
  }
  if (k === "implodeDown") {
    d.pending = { type: "implode", seat: i };
    d.event = "内爆牌已翻明，请秘密放回";
    return;
  }
  if (k !== "hazard") {
    s.privateZones[i].cards.push(k);
    s.privateZones[i].blind = false;
    d.event = "抽了一张暗牌";
    advance(s);
  } else if (
    s.privateZones[i].cards.includes("hold") &&
    !s.privateZones[i].cards.includes("hazard")
  ) {
    s.privateZones[i].blind = false;
    s.privateZones[i].cards.push(k);
    d.event = "抽了一张暗牌";
    advance(s);
  } else if (
    canProtect(s, i) ||
    (s.privateZones[i].blind && s.privateZones[i].cards.length)
  ) {
    if (mayChoose) {
      d.pending = { type: "danger", seat: i };
      d.event = "抽中了炸弹猫";
    } else {
      d.out.push(
        spend(s, i, s.privateZones[i].cards.indexOf("recover"), "recover"),
      );
      d.pending = { type: "recover", seat: i };
      d.event = "炸弹猫已化解，请秘密插回";
    }
  } else eliminate(s, i);
}
function spend(s: State, i: number, idx: unknown, card?: Card) {
  const h = s.privateZones[i].cards;
  need(
    typeof idx === "number" &&
      Number.isInteger(idx) &&
      idx >= 0 &&
      idx < h.length &&
      (!card || h[idx] === card),
    "手牌无效",
  );
  const seat = s.privateZones[i];
  seat.marked = seat.marked
    ?.filter((k) => k !== idx)
    .map((k) => (k > idx ? k - 1 : k));
  return h.splice(idx, 1)[0];
}
function queueRisk(s: State, seats: number[], advanceTurn = false) {
  if (!seats.length) return;
  const d = s.internal;
  if (d.interruptions) {
    d.interruptions.seats.push(...seats);
    return;
  }
  d.interruptions = {
    seats: [...seats],
    returnTo: d.pending,
    advance: advanceTurn,
  };
  resumeRisk(s);
}
function resumeRisk(s: State) {
  const d = s.internal,
    task = d.interruptions;
  if (!task) return;
  while (task.seats.length && s.ranking === null) {
    const i = task.seats.shift()!;
    if (!alive(s).includes(i)) {
      d.out.push("hazard");
      continue;
    }
    if (
      canProtect(s, i) ||
      (s.privateZones[i].blind && s.privateZones[i].cards.length)
    ) {
      d.pending = { type: "danger", seat: i };
      d.event = "藏着的炸弹猫爆出来了，需要拆除";
      return;
    }
    eliminate(s, i);
  }
  d.interruptions = undefined;
  if (s.ranking === null) {
    const next = task.returnTo;
    if (next?.type === "garbage") {
      next.order = next.order.filter(
        (seat, index) => index < next.index || alive(s).includes(seat),
      );
      if (next.index >= next.order.length) {
        d.pile.push(...next.collected);
        shuffle(d.pile, randomInt);
        clearKnown(s);
        d.pending = null;
      } else d.pending = next;
    } else d.pending = next;
    if (task.advance && d.pending === null) advance(s);
  }
}
function loseHeld(s: State, seat: number, lost: Card) {
  const h = s.privateZones[seat].cards;
  let index;
  if (
    lost !== "hold" ||
    (s.internal.dead && s.internal.dead[seat] !== undefined) ||
    h.includes("hold") ||
    (index = h.indexOf("hazard")) < 0
  )
    return [];
  spend(s, seat, index, "hazard");
  return [seat];
}
function checksRiskOnReturn(s: State) {
  const d = s.internal;
  return d.edition === "cross" && d.crossId === "zombie-streaking" && !!d.dead;
}
// Check at the instant this seat returns. The old cause is already reserved
// for reinsertion; a newly exposed card belongs to the returning seat instead.
// This is not a new draw, nor a chance to use another rescue from a blind hand.
function settleExposedReturn(s: State, seat: number) {
  const h = s.privateZones[seat];
  if (!h || s.internal.removed.includes(seat) || h.cards.includes("hold"))
    return false;
  const at = h.cards.indexOf("hazard");
  if (at < 0) return false;
  eliminate(s, seat, spend(s, seat, at, "hazard"));
  return true;
}
function interceptTower(
  s: State,
  from: number,
  to: number,
  rng: (n: number) => number,
) {
  const d = s.internal;
  if (d.towerOwner !== from || !d.stash?.length) return false;
  const [k] = d.stash.splice(rng(d.stash.length), 1);
  if (k === "hazard") queueRisk(s, [to]);
  else s.privateZones[to].cards.push(k);
  d.event = "从密封护塔随机转一张";
  return true;
}
function transfer(s: State, from: number, to: number, index: number) {
  const c = spend(s, from, index);
  const risks = loseHeld(s, from, c);
  if (c === "hazard") risks.push(to);
  else s.privateZones[to].cards.push(c);
  queueRisk(s, risks);
}
// Only a forced take springs a splinter. Drawing or voluntarily giving one
// never exposes a hand. Keep this separate from ordinary risk reinsertion.
function takeSecret(s: State, from: number, to: number, index: number) {
  const d = s.internal;
  if (
    d.edition !== "relay" ||
    s.privateZones[from].cards[index] !== "splinter"
  ) {
    transfer(s, from, to, index);
    return;
  }
  spend(s, from, index, "splinter");
  if (!canProtect(s, to)) eliminate(s, to, "splinter");
  else {
    d.pending = { type: "danger", seat: to, splinter: true };
    d.event = "暗刺被取走，需要化解，不放回牌堆";
  }
}
function choosePair(hand: Card[], indices: unknown, count = 2): number[] {
  need(
    Array.isArray(indices) &&
      indices.length === count &&
      new Set(indices).size === count &&
      indices.every((j) => Number.isInteger(j) && j >= 0 && j < hand.length),
    "请选择足够且不重复的手牌",
  );
  return indices;
}
function hideHand(h: Hand, rng: (n: number) => number) {
  const paired = h.cards.map((c, i) => ({
    c,
    mark: h.marked?.includes(i) ?? false,
  }));
  shuffle(paired, rng);
  h.cards = paired.map((x) => x.c);
  h.marked = paired.flatMap((x, i) => (x.mark ? [i] : []));
  h.blind = true;
}
function responders(s: State) {
  // Only humans respond. In a revival game a defeated seat retains its
  // interruption rights, even when only one human and the companion are alive.
  return s.internal.dead ? s.privateZones.map((_, seat) => seat) : alive(s);
}
// The response order always excludes the person who played the last card
// in the chain, irrespective of PASS progress. Derive that public identity
// so existing saved windows do not need a schema migration.
export function responseAuthor(x: Position<Hand>): number | null {
  const s = state(x), p = s.internal.pending;
  if (p?.type !== "response") return null;
  return responders(s).find(seat => !p.order.includes(seat)) ?? p.play.actor;
}
function mayCounter(s: State, seat: number): boolean {
  const edition = s.internal.edition;
  // These current printings' pictured cards specify another player's action.
  // Do not retroactively change the private legacy or research profiles.
  const otherOnly = [
    "original", "duel", "party120", "imploding", "streaking", "barking", "zombie", "goodEvil", "recipe", "fourth", "nsfwRules",
  ].includes(edition);
  return responders(s).includes(seat) && (!otherOnly || responseAuthor(s) !== seat);
}
function respondTo(s: State, play: Play) {
  const live = responders(s);
  s.internal.pending = {
    type: "response",
    play,
    order: [
      ...live.filter((j) => j > play.actor),
      ...live.filter((j) => j < play.actor),
    ],
    waived: 0,
    blocked: false,
  };
  s.internal.event = "等待其他玩家响应";
}
function resolve(
  s: State,
  play: Play,
  blocked: boolean,
  config: Config,
  rng: (n: number) => number,
) {
  const d = s.internal;
  d.pending = null;
  if (blocked) {
    d.event = "效果已否决";
    return;
  }
  switch (play.kind) {
    case "sample":
    case "toll": {
      if (s.privateZones[play.target!].cards.length) {
        d.pending = {
          type: play.kind === "sample" ? "offer" : "toll",
          seat: play.target!,
          recipient: play.actor,
        };
        d.event =
          play.kind === "sample"
            ? "等待对方私下展示候选牌"
            : "等待对方选择弃牌或让取";
        return;
      }
      break;
    }
    case "round": {
      const order = alive(s);
      const seats = [
        ...order.filter((i) => i > play.actor),
        ...order.filter((i) => i <= play.actor),
      ];
      d.pending = { type: "round", seat: seats[0], rest: seats.slice(1) };
      d.event = "按原座次轮流抽一张或弃一张，发起人最后";
      return;
    }
    case "backdraft":
      d.direction = d.direction === 1 ? -1 : 1;
      s.turn = next(s, play.actor);
      d.credits = (d.pressure ? d.credits : 0) + 2;
      d.pressure = true;
      break;
    case "reclaim":
      // Do not reveal even the list of choices until the response chain closes.
      d.pending = { type: "reclaim", seat: play.actor };
      d.event = "等待出牌人从弃牌中选一张";
      return;
    case "scan5":
    case "scan":
      s.privateZones[play.actor].known = d.pile.slice(
        0,
        play.kind === "scan5" ? 5 : config.scanCount,
      );
      break;
    case "now3":
    case "share3":
    case "arrange5":
    case "arrange":
      const count = play.kind === "arrange5" ? 5 : config.scanCount;
      s.privateZones[play.actor].known = d.pile.slice(0, count);
      d.pending = {
        type: "arrange",
        seat: play.actor,
        count,
        share:
          play.kind === "share3" ? shareRecipient(s, play.actor) : undefined,
      };
      break;
    case "super":
      d.credits = 1;
      advance(s);
      break;
    case "swap":
      if (d.pile.length > 1) {
        [d.pile[0], d.pile[d.pile.length - 1]] = [
          d.pile[d.pile.length - 1],
          d.pile[0],
        ];
        clearKnown(s);
      }
      break;
    case "wipe": {
      const hazards = d.pile.filter((c) => c === "hazard");
      d.pile = shuffle(
        d.pile.filter((c) => c !== "hazard"),
        rng,
      );
      d.pile.unshift(...hazards);
      clearKnown(s);
      advance(s);
      if (d.edition === "recipe") {
        d.event = "公开移到牌顶的普通炸弹猫：" + hazards.length + " 张";
        return;
      }
      break;
    }
    case "mark": {
      const h = s.privateZones[play.target!],
        available = h.cards
          .map((_, i) => i)
          .filter((i) => !h.marked?.includes(i));
      if (available.length)
        h.marked = [...(h.marked || []), available[rng(available.length)]];
      break;
    }
    case "blind":
      hideHand(s.privateZones[play.target!], rng);
      break;
    case "dig": {
      if (d.pile.length > 1) {
        const card = d.pile.shift()!;
        clearKnown(s);
        s.privateZones[play.actor].seenDraw = card;
        d.pending = { type: "dig", seat: play.actor, card };
      }
      break;
    }
    case "deadAttack": {
      const turns = d.removed.length * 3;
      const before = d.credits;
      s.turn = next(s, play.actor);
      d.credits = d.pressure ? before + turns : turns;
      d.pressure = true;
      break;
    }
    case "grave": {
      const order = d.removed.filter((j) => s.privateZones[j].cards.length);
      if (order.length)
        d.pending = { type: "garbage", order, index: 0, collected: [] };
      break;
    }
    case "feed": {
      const order = alive(s).filter(
        (j) => j !== play.actor && s.privateZones[j].cards.length,
      );
      if (order.length)
        d.pending = {
          type: "garbage",
          order,
          index: 0,
          collected: [],
          recipient: play.target,
        };
      break;
    }
    case "armageddon":
      d.pending = {
        type: "armAssign",
        seat: play.actor,
        defender: play.target!,
        firstGod: rng(2) === 0,
      };
      break;
    case "raise": {
      const k = d.pile.pop();
      need(k, "没有可抽的牌");
      clearKnown(s);
      s.privateZones[play.actor].seenDraw = k;
      d.pending = { type: "raise", seat: play.actor, card: k };
      break;
    }
    case "reveal3":
      d.reveal = d.pile.slice(0, 3);
      break;
    case "tower":
      d.towerOwner = play.actor;
      break;
    case "takeThat":
      d.redirects ??= {};
      d.redirects[play.target!] = play.actor;
      break;
    case "personal":
      d.credits = d.pressure ? d.credits + 3 : 3;
      d.pressure = true;
      break;
    case "bury": {
      const k = d.pile.shift();
      need(k, "没有可抽的牌");
      for (const h of s.privateZones) h.known.shift();
      s.privateZones[play.actor].seenDraw = k;
      d.pending = { type: "bury", seat: play.actor, card: k };
      break;
    }
    case "potluck":
    case "garbage": {
      const restricted = offPileReturn(d, play.kind === "potluck");
      const ordered = alive(s).filter((i) => {
        const cards = s.privateZones[i].cards;
        return restricted ? cards.some((k) => k !== "god") : cards.length > 0;
      });
      if (play.kind === "potluck") {
        const rotation = Array.from(
          { length: s.privateZones.length },
          (_, i) =>
            (play.actor + i * d.direction + s.privateZones.length) %
            s.privateZones.length,
        );
        ordered.sort((a, b) => rotation.indexOf(a) - rotation.indexOf(b));
      }
      if (ordered.length)
        d.pending = {
          type: "garbage",
          potluck: play.kind === "potluck",
          order: ordered,
          index: 0,
          collected: [],
        };
      break;
    }
    case "shuffleNow":
    case "mix":
      shuffle(d.pile, rng);
      clearKnown(s);
      break;
    case "request":
      if (interceptTower(s, play.target!, play.actor, rng)) break;
      if (s.privateZones[play.target!].cards.length)
        d.pending = { type: "give", from: play.target!, to: play.actor };
      break;
    case "pair":
    case "trio": {
      if (interceptTower(s, play.target!, play.actor, rng)) break;
      const cards = s.privateZones[play.target!].cards;
      if (cards.length) {
        // The special back can be told apart without seeing any faces.
        // Selecting a normal back never randomly takes the marked one.
        const ordinaryBacks =
          d.edition === "goodEvil" && play.kind === "pair" && play.requested !== "god"
            ? cards.flatMap((k, i) => k === "god" ? [] : [i])
            : [];
        const idx =
          play.kind === "pair"
            ? play.requested === "god" && cards.includes("god")
              ? cards.indexOf("god")
              : ordinaryBacks.length
                ? ordinaryBacks[rng(ordinaryBacks.length)]
                : rng(cards.length)
            : cards.indexOf(play.requested!);
        if (idx >= 0) {
          takeSecret(s, play.target!, play.actor, idx);
          if (
            d.edition === "relay" &&
            (d.pending || d.removed.includes(play.actor))
          )
            return;
        }
        if (play.kind === "trio" && s.privateZones[play.target!].blind)
          hideHand(s.privateZones[play.target!], rng);
      }
      break;
    }
    case "reverse":
      if (alive(s).length > 2) d.direction = d.direction === 1 ? -1 : 1;
      advance(s);
      break;
    case "advance":
      advance(s);
      break;
    case "bottom":
      draw(s, play.actor, true, !!config.original);
      return;
    case "targeted":
    case "targeted3":
    case "pressure": {
      const extra = play.kind === "targeted3" ? 3 : 2;
      s.turn = play.kind === "pressure" ? next(s, play.actor) : play.target!;
      d.credits = (d.pressure ? d.credits : 0) + extra;
      d.pressure = true;
      break;
    }
  }
  d.event = "效果已结算";
}
export function createThreshold(config: Config): TableRules<Hand> {
  const rng = config.rng ?? randomInt;
  need(
    [config.startCards, config.initialRecoveries, config.scanCount].every(
      (n) => Number.isSafeInteger(n) && n >= 0 && n <= 100,
    ),
    "配置有误",
  );
  const scanCount = config.scanCount;
  const copies = Object.fromEntries(
    effects.map((k) => [k, config.copies[k] ?? 0]),
  ) as Record<Card, number>;
  need(
    Object.values(copies).every(
      (n) => Number.isSafeInteger(n) && n >= 0 && n <= 100,
    ) && copies.hazard === 0,
    "配置有误",
  );
  // The two off-deck duel roles exist only in the choice flow. A trigger is
  // an ordinary card and can be dealt or randomly set aside like any other.
  need(
    !config.goodEvil || (copies.god === 0 && copies.devil === 0),
    "对决专用牌不能混入牌堆",
  );
  const relay = config.edition === "relay";
  const kit = relay || config.edition === "journal";
  const companion = config.edition === "zombieCompanion";
  const setup = config.revivalSetup;
  const rules: TableRules<Hand> = {
    deal(n, options) {
      const opt = (
        options && typeof options === "object" && !Array.isArray(options)
          ? options
          : {}
      ) as { starter?: unknown; short?: unknown; dualRisk?: unknown };
      const starter = opt.starter ?? 0;
      if (kit || isTurnKit(config.edition)) {
        const extra = opt as Record<string, unknown>;
        need(
          Object.keys(extra).every(
            (key) =>
              ["edition", "short", "starter", "dualRisk"].includes(key) ||
              extra[key] === undefined,
          ),
          "独立局不接受其他牌组或进度",
        );
        need(
          opt.short === undefined || typeof opt.short === "boolean",
          "短局设置无效",
        );
      }
      const short = kit && n === 2 ? true : opt.short;
      need(
        opt.dualRisk === undefined ||
          (typeof opt.dualRisk === "boolean" &&
            (!opt.dualRisk ||
              (!config.recipe &&
                config.imploding &&
                !config.streaking &&
                n === 2))),
        "双炸弹猫只适用于内爆扩展双人局",
      );
      need(
        Number.isInteger(n) &&
          n >= (config.minSeats ?? 2) &&
          n <= (config.maxSeats ?? 5) &&
          typeof starter === "number" &&
          Number.isInteger(starter) &&
          starter >= 0 &&
          starter < n + (companion ? 1 : 0),
        "座位配置无效",
      );
      need(
        opt.short === undefined ||
          (typeof opt.short === "boolean" &&
            (!opt.short ||
              (!config.recipe &&
                ((kit && n === 2) ||
                  (setup?.trim === "optional" &&
                    (config.edition !== "fourth" || n < 5)) ||
                  config.imploding ||
                  config.streaking ||
                  config.barking ||
                  (config.original &&
                    (!config.edition ||
                      ["original", "burglar", "nsfwRules", "goodEvil"].includes(
                        config.edition,
                      )) &&
                    n <= 3))))),
        "此版本或人数不支持缩短规则",
      );

      const draws = shuffle(
        effects
          .filter(
            (k) =>
              k !== (config.zombie ? "zombie" : "recover") &&
              k !== "tower" &&
              !(setup && k === "recover"),
          )
          .flatMap((k) => Array<Card>(copies[k]).fill(k)),
        rng,
      );
      const recovery: Card = config.zombie ? "zombie" : "recover";
      const recoveries = setup?.protections ?? n * config.initialRecoveries,
        hazard = config.hazardsPerSeat(n);
      if (setup)
        need(
          config.zombie &&
            recoveries <= n &&
            copies.recover === n - recoveries &&
            copies.zombie === recoveries,
          "复归牌与普通拆除配比无效",
        );
      need(
        Number.isSafeInteger(hazard) &&
          (config.recipe
            ? hazard >= 0
            : hazard === n - (config.streaking || companion ? 0 : 1)) &&
          copies[recovery] >= recoveries &&
          draws.length +
            (config.recipe ? copies[recovery] - recoveries : 0) >= n * config.startCards,
        "牌堆配置不足",
      );
      const extra = copies[recovery] - recoveries;
      const earlyExtra = config.original && !config.reserveAfterDeal;
      const extraInUse = config.original
        ? Math.min(extra, config.maxExtraRecoveries ?? 2)
        : extra;
      if (earlyExtra) {
        draws.push(...Array<Card>(extraInUse).fill(recovery));
        shuffle(draws, rng);
      }
      const stash = copies.tower > 0 ? draws.splice(0, 6) : undefined;
      if (copies.tower > 0 && !opt.short) {
        draws.push("tower");
        shuffle(draws, rng);
      }
      const guards = setup
        ? shuffle(
            [
              ...Array<Card>(recoveries).fill("zombie"),
              ...Array<Card>(n - recoveries).fill("recover"),
            ],
            rng,
          )
        : undefined;
      const privateZones = Array.from({ length: n }, (_, seat) => ({
        cards: [
          ...(guards
            ? [guards[seat]]
            : Array<Card>(config.initialRecoveries).fill(recovery)),
          ...draws.splice(0, config.startCards),
        ],
        known: [],
      }));
      // Deal first, trim the already-shuffled stock in secret, then mix in all risks.
      const stock =
        setup && (setup.trim === "always" || opt.short)
          ? setup.stock
          : undefined;
      if (stock !== undefined)
        need(draws.length >= stock, "此底盒余牌不足，不能按表组局");
      const shortened =
        stock !== undefined
          ? draws.splice(stock)
          : short
            ? draws.splice(0, Math.floor(draws.length / 3))
            : [];
      const pile = shuffle(
        [
          ...draws,
          ...(copies.tower > 0 && opt.short ? ["tower" as const] : []),
          ...Array<Card>(earlyExtra ? 0 : extraInUse).fill(recovery),
          ...Array<Card>(
            config.recipe
              ? hazard
              : hazard - (config.imploding && !opt.dualRisk ? 1 : 0),
          ).fill("hazard"),
          ...Array<Card>(
            config.recipe
              ? config.recipe.profile.implodes
              : config.imploding
                ? 1
                : 0,
          ).fill("implodeDown"),
        ],
        rng,
      );
      return {
        privateZones,
        turn: starter,
        ranking: null,
        internal: {
          pile,
          out: [],
          sidelined: shortened,
          short: short === true,
          dualRisk: opt.dualRisk ? true : undefined,
          relaySeat: relay ? (starter + n - 1) % n : undefined,
          stash,
          dead: config.zombie ? {} : undefined,
          companion: companion
            ? { shield: true, flips: [], won: false }
            : undefined,
          direction: 1,
          recipe: config.recipe ? structuredClone(config.recipe) : undefined,
          crossId: config.crossId,
          sharePolicy: config.crossId === "zombie-barking" ? 1 : undefined,
          burglarHolder: config.burglar ? (starter + n - 1) % n : undefined,
          edition: config.edition ?? (config.original ? "original" : "fixture"),
          removed: [],
          credits: 1,
          pressure: false,
          pending: null,
          event: "牌桌已发牌",
        },
      };
    },
    canAct(x, i, input) {
      const s = state(x);
      const attempt = blindAttempt(s, i, input);
      if (attempt !== undefined) return attempt !== false;
      if (
        config.original &&
        s.internal.pending?.type === "response" &&
        input &&
        typeof input === "object" &&
        "op" in input &&
        input.op === "block"
      )
        return mayCounter(s, i);
      if (
        (config.barking || relay) &&
        !s.internal.pending &&
        alive(s).includes(i) &&
        !s.privateZones[i].blind &&
        input &&
        typeof input === "object" &&
        "op" in input &&
        input.op === "play" &&
        "index" in input &&
        typeof input.index === "number" &&
        s.privateZones[i].cards[input.index] === "now3"
      )
        return true;
      if (
        config.zombie &&
        input &&
        typeof input === "object" &&
        "op" in input &&
        "index" in input &&
        typeof input.index === "number"
      ) {
        const k = s.privateZones[i]?.cards[input.index];
        if (
          input.op === "play" &&
          (k === "shuffleNow" || k === "feed") &&
          !s.internal.pending
        )
          return true;
        if (
          input.op === "watch" &&
          k === "clair" &&
          s.internal.pending?.type === "recover" &&
          s.internal.pending.watchers !== undefined &&
          s.internal.pending.seat !== i
        )
          return true;
      }
      return effectiveActor(s) === i;
    },
    ownInfo(x, i) {
      const h = x.privateZones[i];
      const d = state(x).internal;
      const choice = d.pending;
      const projected = h.blind
        ? { ...h, cards: h.cards.map(() => "hidden" as const) }
        : h;
      return {
        ...projected,
        known: untrustedPreview(d, i) ? [] : h.known,
        maySkipReturn: blockedReturn(state(x), i) || undefined,
        blindWindow: blindWindow(state(x), i),
        mimics:
          // Options come from this profile's static capabilities, never
          // from inspecting a live pile, another seat or a pending request.
          (d.edition === "goodEvil" ||
            offPileReturn(d, true) ||
            offPileReturn(d, false) ||
            (d.edition === "cross" && d.crossId === "good-imploding")) &&
          !h.blind &&
          h.cards.includes("god")
            ? effects.filter(
                (k) => godAs(k, copies) && (d.edition !== "goodEvil" || k !== "armageddon"),
              )
            : undefined,
        samples:
          choice?.type === "take" && choice.seat === i
            ? choice.indices.map((j) => x.privateZones[choice.owner].cards[j])
            : undefined,
        observedDepths: d.observed?.[i],
        mayWatch:
          (d.pending?.type === "recover" &&
            d.pending.watchers !== undefined &&
            d.pending.seat !== i &&
            !d.pending.watchers.includes(i) &&
            h.cards.includes("clair") &&
            !h.blind) ||
          undefined,
        reclaimChoices:
          d.pending?.type === "reclaim" && d.pending.seat === i
            ? effects.filter((k) => d.out.includes(k))
            : undefined,
        duelOrder:
          d.pending?.type === "armAssign" && d.pending.seat === i
            ? d.pending.firstGod
            : d.pending?.type === "armChoose" && d.pending.attacker === i
              ? d.pending.attackerGod
              : undefined,
      };
    },
    publicInfo(x, viewer = -1) {
      const s = state(x),
        d = s.internal,
        p = d.pending;
      return {
        edition: d.edition,
        short: d.short === true,
        dualRisk: d.dualRisk === true,
        // Static profile capabilities, never derived from live hands or the discard.
        titles:
          hasReclaim(d.edition) || !!d.dead || kit || d.sealTrial === 1
            ? effects.filter((k) => copies[k] > 0)
            : undefined,
        revealed: d.reveal?.slice() ?? null,
        companion: d.companion
          ? {
              seat: companionSeat,
              shield: d.companion.shield,
              flips: d.companion.flips.slice(),
              dead: d.removed.includes(companionSeat),
              won: d.companion.won,
            }
          : undefined,
        winnerSeat: s.ranking
          ? d.companion?.won
            ? companionSeat
            : s.ranking[0]
          : undefined,
        godOwner: config.goodEvil
          ? s.privateZones.findIndex((h) => h.cards.includes("god"))
          : undefined,
        duel:
          p?.type === "armAssign"
            ? { actor: p.seat, opponent: p.defender }
            : p?.type === "armChoose"
              ? { actor: p.attacker, opponent: p.seat }
              : undefined,
        duelReveal: d.edition === "goodEvil" ? d.duelReveal : undefined,
        recipe: d.recipe?.id,
        crossId: d.crossId,
        relaySeat: d.relaySeat,
        burglarHolder: d.burglarHolder ?? null,
        barkOwners: [d.barkOwner, d.extraBarkOwner].filter(
          (i) => i !== undefined,
        ),
        dead: d.dead
          ? Object.entries(d.dead).map(([seat, cause]) => ({
              seat: Number(seat),
              cause,
            }))
          : undefined,
        towerOwner: d.towerOwner ?? null,
        stashCount: d.towerOwner === undefined ? 0 : (d.stash?.length ?? 0),
        barkOwner: d.barkOwner ?? null,
        redirected: Object.keys(d.redirects ?? {}).map(Number),
        direction: d.direction,
        contribution:
          p?.type === "garbage"
            ? p.recipient !== undefined
              ? "feed"
              : isSiteRevival(d.edition)
                ? "grave"
                : p.potluck
                  ? "potluck"
                  : "gather"
            : undefined,
        returnCount:
          isSiteRevival(d.edition) && p?.type === "recover"
            ? (p.cards?.length ?? 1)
            : undefined,
        threat:
          p?.type === "danger"
            ? p.bark
              ? "bark"
              : p.armActor !== undefined
                ? "devil"
                : undefined
            : undefined,
        visibleTop: d.pile[0] === "implodeUp" ? "implodeUp" : null,
        remaining: d.pile.length,
        counts: s.privateZones.map((h) => h.cards.length),
        marked: s.privateZones.map((h, seat) =>
          (h.marked ?? []).map((i) => (viewer === seat && h.blind ? "hidden" : h.cards[i])),
        ),
        removed: [...d.removed],
        credits: d.credits,
        prompt: p?.type ?? null,
        actionSeat: effectiveActor(s),
        event: d.event,
        // An observer must not infer a private selection by comparing top cards.
        discard: hasReclaim(d.edition) ? null : (d.out.at(-1) ?? null),
        reply:
          (hasReclaim(d.edition) || !!d.dead || kit || d.sealTrial === 1) && p?.type === "response"
            ? {
                actor: p.play.actor,
                target: p.play.target,
                kind: p.play.kind,
                blocked: p.blocked,
                ...(d.sealTrial===1 ? {latest: alive(s).find(seat=>!p.order.includes(seat))} : {}),
              }
            : undefined,
      };
    },
    apply(x, i, input) {
      const s = structuredClone(state(x)),
        d = s.internal,
        p = d.pending;
      need(s.ranking === null, "整局已结束");
      if (!p) d.duelReveal = undefined;
      if (includesRetiredNeighbors(d) && d.sharePolicy !== 1) {
        s.privateZones.forEach((h, j) => {
          if (untrustedPreview(d, j)) h.known = [];
        });
        d.sharePolicy = 1;
      }
      need(
        Number.isInteger(i) && i >= 0 && i < s.privateZones.length,
        "不是可操作的人类座位",
      );
      need(
        input && typeof input === "object" && !Array.isArray(input),
        "操作无效",
      );
      const a = input as {
        op?: unknown;
        index?: unknown;
        target?: unknown;
        depth?: unknown;
        order?: unknown;
        indices?: unknown;
        requested?: unknown;
        as?: unknown;
        swap?: unknown;
      };
      const attempt = blindAttempt(s, i, a);
      need(attempt !== false, "回合或操作无效");
      if (attempt === "play" || attempt === "watch") {
        // A legal attempt is a commitment, not a peek. No test of the
        // selected card comes before the irreversible spend in this copy.
        const card = spend(s, i, a.index);
        // Retired cards are discarded as before. A live seat that turns up
        // its own risk, or loses its protection, still faces the usual risk.
        const live = livingBlind(s, i);
        if (live && card === "hazard") {
          queueRisk(s, [i]);
          return s;
        }
        d.out.push(card);
        if (
          attempt === "watch" &&
          card === "clair" &&
          p?.type === "recover" &&
          p.watchers
        ) {
          p.watchers.push(i);
        } else if (
          attempt === "play" &&
          (card === "shuffleNow" || (card === "feed" && d.removed.length))
        ) {
          respondTo(s, {
            kind: card,
            actor: i,
            target:
              card === "feed"
                ? ((a.target as number | undefined) ??
                  (live ? d.removed[0] : i))
                : undefined,
          });
        } else {
          d.event = "这张盲选牌已弃置";
          if (live) queueRisk(s, loseHeld(s, i, card));
        }
        return s;
      }
      need(
        effectiveActor(s) === i ||
          (!!config.zombie &&
            typeof a.index === "number" &&
            ((!p &&
              a.op === "play" &&
              (s.privateZones[i].cards[a.index] === "shuffleNow" ||
                s.privateZones[i].cards[a.index] === "feed")) ||
              (p?.type === "recover" &&
                p.watchers !== undefined &&
                p.seat !== i &&
                a.op === "watch" &&
                s.privateZones[i].cards[a.index] === "clair"))) ||
          (config.original &&
            p?.type === "response" &&
            a.op === "block" &&
            mayCounter(s, i)) ||
          ((!!config.barking || relay) &&
            !p &&
            alive(s).includes(i) &&
            !s.privateZones[i].blind &&
            a.op === "play" &&
            typeof a.index === "number" &&
            s.privateZones[i].cards[a.index] === "now3"),
        "未轮到你",
      );
      if (p?.type === "offer") {
        need(relay && a.op === "offer", "请私下展示候选牌");
        const h = s.privateZones[i].cards;
        const indices = choosePair(h, a.indices, Math.min(2, h.length));
        d.pending = {
          type: "take",
          seat: p.recipient,
          owner: i,
          indices: [...indices],
        };
        d.event = "对方正在私下选牌";
        return s;
      }
      if (p?.type === "take") {
        need(
          relay &&
            a.op === "take" &&
            typeof a.index === "number" &&
            Number.isInteger(a.index) &&
            a.index >= 0 &&
            a.index < p.indices.length,
          "请取一张候选牌",
        );
        d.pending = null;
        d.event = "已取一张暗牌";
        takeSecret(s, p.owner, i, p.indices[a.index]);
        return s;
      }
      if (p?.type === "toll") {
        need(
          relay && (a.op === "pay" || a.op === "allow"),
          "请选择弃二或让取一张",
        );
        d.pending = null;
        const h = s.privateZones[i].cards;
        if (a.op === "pay") {
          const indices = choosePair(h, a.indices);
          for (const j of indices.slice().sort((a, b) => b - a))
            d.out.push(spend(s, i, j));
          d.event = "已弃两张牌";
        } else {
          d.event = "已让对方随机取一张牌";
          takeSecret(s, i, p.recipient, rng(h.length));
        }
        return s;
      }
      if (p?.type === "round") {
        need(
          relay && (a.op === "draw" || a.op === "shed"),
          "轮到你抽一张或弃一张",
        );
        const [seat, ...rest] = p.rest;
        d.pending = p.rest.length ? { type: "round", seat, rest } : null;
        if (a.op === "shed") {
          d.out.push(spend(s, i, a.index));
          d.event = "已弃一张，不触发牌效";
          if (!p.rest.length) advance(s);
        } else if (!p.rest.length) draw(s, i, false, true);
        else {
          // A non-owner draw is an interruption, not a turn. Restore exactly
          // the unvisited suffix after a rescue, a forfeit or an elimination.
          const k = d.pile.shift();
          need(k, "没有可抽的牌");
          d.reveal = undefined;
          for (const h of s.privateZones) h.known.shift();
          d.event = "抽了一张暗牌";
          if (k === "hazard") queueRisk(s, [i]);
          else s.privateZones[i].cards.push(k);
        }
        return s;
      }
      if (p?.type === "reclaim") {
        need(
          hasReclaim(d.edition) &&
            a.op === "reclaim" &&
            typeof a.requested === "string",
          "请从弃牌中选一张",
        );
        const index = d.out.lastIndexOf(a.requested as Card);
        need(index >= 0, "这张牌不在弃牌里");
        const [card] = d.out.splice(index, 1);
        d.pending = null;
        d.event = "已从弃牌中取回一张牌";
        if (card === "hazard") {
          // Treat a chosen hazard as an immediate exposure, never as a safe hand card.
          if (canProtect(s, i)) {
            d.pending = { type: "danger", seat: i };
            d.event = "需要化解取回的炸弹猫";
          } else eliminate(s, i);
        } else s.privateZones[i].cards.push(card);
        return s;
      }
      if (p?.type === "armAssign") {
        need(
          a.op === "assign" && typeof a.swap === "boolean",
          "请确定暗置分配",
        );
        d.pending = {
          type: "armChoose",
          seat: p.defender,
          attacker: i,
          attackerGod: a.swap ? !p.firstGod : p.firstGod,
        };
        d.event = "另一方在不看牌的情况下决定交换或保留";
        return s;
      }
      if (p?.type === "armChoose") {
        need(
          a.op === "choose" && typeof a.swap === "boolean",
          "请选择交换或保留",
        );
        const attackerGod = a.swap ? !p.attackerGod : p.attackerGod,
          winner = attackerGod ? p.attacker : i,
          loser = attackerGod ? i : p.attacker;
        s.privateZones[winner].cards.push("god");
        if (d.edition === "goodEvil") d.duelReveal = { winner, loser };
        d.event = "善恶已揭晓";
        if (canProtect(s, loser)) {
          d.pending = { type: "danger", seat: loser, armActor: p.attacker };
        } else {
          eliminate(s, loser, d.dead ? "devil" : null);
          if (s.ranking === null && loser !== p.attacker) advance(s);
        }
        return s;
      }
      if (p?.type === "raise") {
        need(a.op === "keep" || a.op === "top", "请选择保留牌底或移到牌顶");
        d.pending = null;
        s.privateZones[i].seenDraw = undefined;
        d.pile.unshift(p.card);
        if (a.op === "keep") draw(s, i, false, true);
        else {
          clearKnown(s);
          advance(s);
        }
        return s;
      }
      if (p?.type === "arrange") {
        const n = Math.min(p.count ?? scanCount, d.pile.length),
          order = a.order;
        need(
          a.op === "arrange" &&
            Array.isArray(order) &&
            order.length === n &&
            new Set(order).size === n &&
            order.every((x) => Number.isInteger(x) && x >= 0 && x < n),
          "顺序无效",
        );
        const top = d.pile.slice(0, n);
        d.pile.splice(0, n, ...order.map((i) => top[i]));
        clearKnown(s);
        if (p.share !== undefined) {
          const trick = d.pile.slice(0, n);
          s.privateZones[i].known = [...trick];
          // Restored pre-fix saves may still point at the next living player.
          s.privateZones[shareRecipient(s, i)].known = [...trick];
        }
        d.pending = null;
        d.event = "已重排牌顶";
        return s;
      }
      if (p?.type === "garbage") {
        let c: Card | undefined;
        if (a.op === "skipReturn") {
          // Only old saves can be waiting on an impossible contribution.
          // The existing queue and any cards already contributed stay intact.
          need(
            blockedReturn(s, i) && Object.keys(a).length === 1,
            "仍有可放回的牌",
          );
        } else {
          need(a.op === "contribute", "请放回一张手牌");
          need(
            typeof a.index === "number" &&
              (p.recipient !== undefined ||
                s.privateZones[i].cards[a.index] !== "god"),
            "神猫不会进入抽牌堆",
          );
          let position = a.index;
          const hand = s.privateZones[i].cards;
          if (
            p.recipient !== undefined &&
            hand[position] === "hazard" &&
            hand.includes("hold")
          ) {
            if (!restrictedGift(s, i) || !livingBlind(s, i))
              throw Error("不能把已拆除的炸弹猫给出局玩家");
            // Local ruling: never identify a forbidden hidden position.
            // Substitute only in this case; a legal selection is kept as-is.
            const eligible = giftIndices(hand);
            need(eligible.length > 0, "手牌无效");
            position = eligible[rng(eligible.length)];
          }
          c = spend(s, i, position);
          if (d.edition === "streaking" && !p.potluck && p.recipient === undefined && s.privateZones[i].blind)
            s.privateZones[i].seenBlind = { kind: "contribution", card: c };
          if (p.recipient !== undefined)
            s.privateZones[p.recipient].cards.push(c);
          else if (p.potluck) {
            d.pile.unshift(c);
            clearKnown(s);
          } else p.collected.push(c);
        }
        p.index++;
        if (p.index === p.order.length) {
          if (!p.potluck && p.recipient === undefined && p.collected.length) {
            d.pile.push(...p.collected);
            shuffle(d.pile, rng);
          }
          clearKnown(s);
          d.pending = null;
        }
        if (c !== undefined) queueRisk(s, loseHeld(s, i, c));
        return s;
      }
      if (p?.type === "bury") {
        need(
          a.op === "insert" &&
            typeof a.depth === "number" &&
            Number.isInteger(a.depth) &&
            a.depth >= 0 &&
            a.depth <= d.pile.length,
          "选埋牌位置",
        );
        d.pile.splice(a.depth, 0, p.card);
        d.pending = null;
        s.privateZones[i].seenDraw = undefined;
        clearKnown(s);
        advance(s);
        return s;
      }
      if (p?.type === "dig") {
        need(a.op === "keep" || a.op === "next", "请选保留或抽下一张");
        d.pending = null;
        s.privateZones[i].seenDraw = undefined;
        if (a.op === "keep") {
          d.pile.unshift(p.card);
          draw(s, i, false, true);
        } else {
          draw(s, i, false, true);
          d.pile.unshift(p.card);
          clearKnown(s);
        }
        return s;
      }
      if (p?.type === "revive") {
        need(
          a.op === "revive" &&
            typeof a.target === "number" &&
            d.dead &&
            a.target in d.dead,
          "请选择一位出局玩家",
        );
        const death = d.dead[a.target],
          revived = a.target;
        delete d.dead[revived];
        d.removed = d.removed.filter((j) => j !== revived);
        const returning: Card[] = [
          ...(p.ownRisk === false ? [] : ["hazard" as const]),
          ...(death === "bark"
            ? ["bark" as const, "bark" as const]
            : death === "devil"
              ? []
              : [death]),
        ];
        const checkNow = checksRiskOnReturn(s);
        const fellAgain = checkNow && settleExposedReturn(s, revived);
        if (returning.length)
          d.pending = {
            type: "recover",
            seat: i,
            cards: returning,
            watchers: [],
            finish: p.finish,
            revived: checkNow ? undefined : revived,
          };
        else {
          d.pending = null;
          if (
            !checkNow &&
            !s.privateZones[revived].cards.includes("hold") &&
            s.privateZones[revived].cards.includes("hazard")
          ) {
            spend(
              s,
              revived,
              s.privateZones[revived].cards.indexOf("hazard"),
              "hazard",
            );
            queueRisk(s, [revived], p.finish !== false);
          } else if (p.finish !== false) advance(s);
        }
        d.event = fellAgain
          ? "复归者再次退场，请继续放回原来的炸弹猫"
          : "出局玩家已复归";
        return s;
      }
      if (p?.type === "recover" && a.op === "watch") {
        need(
          p.watchers !== undefined && p.seat !== i && !p.watchers.includes(i),
          "不能重复窥看",
        );
        d.out.push(spend(s, i, a.index, "clair"));
        p.watchers.push(i);
        return s;
      }
      if (p?.type === "danger") {
        if (p.splinter) {
          need(
            relay && (a.op === "protect" || a.op === "forfeit"),
            "需要先处理暗刺",
          );
          if (a.op === "forfeit") eliminate(s, i, "splinter");
          else {
            d.out.push(spend(s, i, a.index, "recover"), "splinter");
            d.pending = null;
            d.event = "暗刺已化解并弃置，继续本手";
          }
          return s;
        }
        if (a.op === "forfeit") {
          if (p.bark && d.dead) d.barkDiscard = false;
          eliminate(
            s,
            i,
            p.bark
              ? d.dead
                ? "bark"
                : null
              : p.armActor !== undefined
                ? d.dead
                  ? "devil"
                  : null
                : "hazard",
          );
          if (
            p.armActor !== undefined &&
            s.ranking === null &&
            p.armActor !== i
          )
            advance(s);
          resumeRisk(s);
          return s;
        }
        need(a.op === "protect", "选择使用拆除或接受退场");
        const h = s.privateZones[i],
          chosen = typeof a.index === "number" ? h.cards[a.index] : undefined;
        const cloneAsZombie =
          !!d.dead &&
          s.turn === i &&
          chosen === "clone" &&
          d.out.at(-1) === "zombie";
        const cloneAsRecovery =
          !!d.dead &&
          s.turn === i &&
          chosen === "clone" &&
          d.out.at(-1) === "recover";
        const zombieRescue = !!d.dead && (chosen === "zombie" || cloneAsZombie);
        if (zombieRescue) {
          d.out.push(spend(s, i, a.index));
          d.observed = undefined;
          const ownRisk = !(p.bark || p.armActor !== undefined),
            finish = !p.bark;
          if (Object.keys(d.dead!).length)
            d.pending = { type: "revive", seat: i, ownRisk, finish };
          else if (ownRisk)
            d.pending = {
              type: "recover",
              seat: i,
              cards: ["hazard"],
              watchers: [],
              finish,
            };
          else {
            d.pending = null;
            if (finish) advance(s);
          }
          d.event = "玩家使用复归牌化解";
          return s;
        }
        if (chosen === "god" && config.goodEvil) {
          spend(s, i, a.index, "god");
          if (p.armActor !== undefined || p.bark) {
            d.pending = null;
            if (!p.bark) advance(s);
          } else {
            d.pending = { type: "recover", seat: i };
            d.event = "神猫代为化解并归位";
          }
          return s;
        }
        const k = spend(
          s,
          i,
          a.index,
          h.blind ? undefined : cloneAsRecovery ? "clone" : "recover",
        );
        if (k !== "recover" && !cloneAsRecovery) {
          if (k === "hazard") {
            if (!d.interruptions)
              d.interruptions = { seats: [], returnTo: null, advance: true };
            d.interruptions.seats.push(i);
          } else d.out.push(k);
          if (!h.cards.length) {
            eliminate(s, i);
            resumeRisk(s);
          }
          return s;
        }
        h.blind = false;
        d.out.push(k);
        if (p.armActor !== undefined) {
          d.pending = null;
          d.event = "恶猫伤害已化解，无牌放回";
          advance(s);
          return s;
        }
        if (p.bark) {
          d.pending = null;
          d.event = "吠叫威胁已化解";
          return s;
        }
        d.pending = { type: "recover", seat: i };
        d.event = "炸弹猫已化解，请秘密插回";
        return s;
      }
      if (p?.type === "recover" || p?.type === "implode") {
        need(
          a.op === "insert" &&
            typeof a.depth === "number" &&
            Number.isInteger(a.depth) &&
            a.depth >= 0 &&
            a.depth <= d.pile.length,
          "选一个插入位置",
        );
        // An old save may defer this check until the last insertion. Resolve
        // it on the first valid insertion, preserving the actor and observers.
        if (
          p.type === "recover" &&
          p.revived !== undefined &&
          checksRiskOnReturn(s)
        ) {
          settleExposedReturn(s, p.revived);
          delete p.revived;
          d.pending = p;
        }
        const returning =
          p.type === "implode" ? "implodeUp" : (p.cards?.shift() ?? "hazard");
        d.pile.splice(a.depth, 0, returning);
        if (p.type === "recover" && p.watchers) {
          d.observed ??= {};
          for (const w of p.watchers) (d.observed[w] ??= []).push(a.depth);
          if (p.cards?.length) {
            clearKnown(s);
            d.event = "还需暗放回一张";
            return s;
          }
        }
        clearKnown(s);
        d.pending = null;
        d.event = "炸弹猫已放回牌堆";
        if (
          p.type === "recover" &&
          p.revived !== undefined &&
          p.revived < s.privateZones.length
        ) {
          const h = s.privateZones[p.revived];
          if (!h.cards.includes("hold") && h.cards.includes("hazard")) {
            spend(s, p.revived, h.cards.indexOf("hazard"), "hazard");
            queueRisk(s, [p.revived], p.finish !== false);
            return s;
          }
        }
        if (d.interruptions) resumeRisk(s);
        else if (p.type !== "recover" || p.finish !== false) advance(s);
        return s;
      }
      if (p?.type === "blindTarget") {
        need(a.op === "chooseBlindTarget" && typeof a.target === "number" &&
          a.target !== i && alive(s).includes(a.target), "请选择其他在场玩家");
        respondTo(s, { kind: p.kind, actor: i, target: a.target });
        return s;
      }
      if (p?.type === "give") {
        need(a.op === "give", "需要交出一张手牌");
        d.pending = null;
        need(typeof a.index === "number", "请选择手牌");
        const card = s.privateZones[i].cards[a.index];
        transfer(s, i, p.to, a.index);
        const recipient = s.privateZones[p.to];
        if (d.edition === "streaking" && recipient.blind && !d.removed.includes(p.to)) {
          recipient.seenBlind = { kind: "favor", card };
          hideHand(recipient, rng);
        }
        d.event = "已交出一张暗牌";
        return s;
      }
      if (p?.type === "response") {
        need(a.op === "pass" || a.op === "block", "需要确认是否响应");
        if (a.op === "block") {
          if (config.original) need(mayCounter(s, i), "不能否决自己的这张牌");
          const h = s.privateZones[i];
          // On your own turn a Clone can mirror the opposing Nope.
          // The spent physical card stays a Clone in the discard.
          const cloneReply =
            isSiteRevival(d.edition) &&
            s.turn === i &&
            alive(s).includes(i) &&
            !h.blind &&
            typeof a.index === "number" &&
            h.cards[a.index] === "clone" &&
            d.out.at(-1) === "block";
          const k = spend(
            s,
            i,
            a.index,
            h.blind ? undefined : cloneReply ? "clone" : "block",
          );
          if (k !== "block" && !cloneReply) {
            if (k === "hazard") queueRisk(s, [i]);
            else {
              d.out.push(k);
              queueRisk(s, loseHeld(s, i, k));
            }
            return s;
          }
          d.out.push(k);
          p.blocked = !p.blocked;
          p.waived = 0;
          p.order = [
            ...responders(s).filter((j) => j > i),
            ...responders(s).filter((j) => j < i),
          ];
          d.event = "已追加一次响应";
        } else p.waived++;
        if (p.waived >= p.order.length)
          resolve(s, p.play, p.blocked, { ...config, scanCount }, rng);
        return s;
      }
      if (a.op === "draw") {
        draw(s, i, false, !!config.original);
        return s;
      }
      if (
        a.op === "bark" ||
        (a.op === "play" &&
          s.privateZones[i].blind &&
          typeof a.index === "number" &&
          s.privateZones[i].cards[a.index] === "bark")
      ) {
        const face = [d.barkOwner, d.extraBarkOwner].filter(
          (j): j is number => j !== undefined,
        );
        const bothLive =
          face.length === 2 && face.every((j) => alive(s).includes(j));
        const faceStrike = bothLive && face.includes(i);
        need(
          config.barking &&
            (faceStrike ||
              (typeof a.index === "number" &&
                s.privateZones[i].cards[a.index] === "bark")),
          "没有可打的吠叫牌",
        );
        const h = s.privateZones[i],
          otherOwn = h.cards.findIndex((c, j) => j !== a.index && c === "bark");
        const both = face.includes(i) || otherOwn >= 0;
        let target: number | undefined;
        if (faceStrike) target = face.find((j) => j !== i)!;
        else if (both) {
          need(
            typeof a.target === "number" &&
              a.target !== i &&
              alive(s).includes(a.target),
            "请选择其他玩家",
          );
          target = a.target;
        } else
          target =
            face.find((j) => j !== i && alive(s).includes(j)) ??
            alive(s).find(
              (j) => j !== i && s.privateZones[j].cards.includes("bark"),
            );
        if (!faceStrike) spend(s, i, a.index, "bark");
        if (target === undefined) {
          if (d.barkOwner === undefined) d.barkOwner = i;
          else d.extraBarkOwner = i;
          d.event = "一张吠叫牌留在桌前";
          return s;
        }
        if (!faceStrike && both && otherOwn >= 0 && !face.includes(i))
          spend(s, i, h.cards.indexOf("bark"), "bark");
        else if (!faceStrike && !both && !face.includes(target))
          spend(
            s,
            target,
            s.privateZones[target].cards.indexOf("bark"),
            "bark",
          );
        d.barkOwner = undefined;
        d.extraBarkOwner = undefined;
        d.barkDiscard = true;
        if (
          canProtect(s, target) ||
          (s.privateZones[target].blind && s.privateZones[target].cards.length)
        ) {
          d.pending = { type: "danger", seat: target, bark: true };
          d.event = "吠叫威胁需要化解";
        } else {
          if (d.dead) d.barkDiscard = false;
          eliminate(s, target, d.dead ? "bark" : null);
        }
        return s;
      }
      if (a.op === "relay") {
        need(
          relay &&
            s.turn === i &&
            d.relaySeat === i &&
            typeof a.target === "number" &&
            a.target !== i &&
            alive(s).includes(a.target) &&
            s.privateZones[a.target].cards.length,
          "仅持灯者可在自己回合将灯交给有手牌的对手",
        );
        d.relaySeat = a.target;
        d.event = "灯已转交，随机取一张";
        takeSecret(s, a.target, i, rng(s.privateZones[a.target].cards.length));
        return s;
      }
      if (a.op === "burgle") {
        need(
          config.burglar &&
            s.turn === i &&
            d.burglarHolder === i &&
            typeof a.target === "number" &&
            a.target !== i &&
            alive(s).includes(a.target) &&
            typeof a.requested === "string" &&
            /^cat[1-5]$/.test(a.requested),
          "只能在持有猫盗标记的自己的回合索取普通猫牌",
        );
        d.burglarHolder = a.target;
        const index = s.privateZones[a.target].cards.indexOf(
          a.requested as Card,
        );
        if (index >= 0) transfer(s, a.target, i, index);
        d.event = "猫盗标记已转交";
        return s;
      }
      if (a.op === "combo") {
        const indices = a.indices,
          target = a.target,
          requested = a.requested;
        if (Array.isArray(indices) && indices.length === 5) {
          const h = s.privateZones[i];
          need(
            hasReclaim(d.edition) &&
              !h.blind &&
              new Set(indices).size === 5 &&
              indices.every(
                (k) => Number.isInteger(k) && k >= 0 && k < h.cards.length,
              ) &&
              new Set(indices.map((k) => h.cards[k])).size === 5,
            "本局需开放回收，且选择五张不同名手牌",
          );
          // The five paid cards are ordinary discards even if countered.
          for (const k of indices.slice().sort((a, b) => b - a))
            d.out.push(spend(s, i, k));
          respondTo(s, { kind: "reclaim", actor: i });
          return s;
        }
        need(
          config.original &&
            !s.privateZones[i].blind &&
            Array.isArray(indices) &&
            (indices.length === 2 || indices.length === 3) &&
            new Set(indices).size === indices.length,
          "选两张或三张同名牌",
        );
        need(
          typeof target === "number" &&
            target !== i &&
            alive(s).includes(target),
          "目标不可用",
        );
        if (d.edition === "goodEvil" && indices.length === 2 && requested === "god") {
          need(s.privateZones[target].cards.includes("god"), "目标没有可辨认的异背牌");
        }
        const hand = s.privateZones[i].cards;
        need(
          indices.every(
            (k) => Number.isInteger(k) && k >= 0 && k < hand.length,
          ),
          "只能用同名牌",
        );
        const picked = indices.map((k) => hand[k]),
          sample = picked.find(isOrdinaryCat);
        const kinds = picked.map((k) =>
          k === "clone" &&
          (!isSiteRevival(d.edition) || indices.length === 2) &&
          sample &&
          picked.filter((c) => c === "clone").length === 1
            ? sample
            : k === "god" &&
                config.goodEvil &&
                typeof a.as === "string" &&
                godAs(a.as, copies)
              ? (a.as as Card)
              : k,
        );
        const nonWild = kinds.find((k) => k !== "wild");
        need(
          kinds.every(
            (k) =>
              k === nonWild ||
              (k === "wild" && (!nonWild || isOrdinaryCat(nonWild))),
          ),
          "只能用同名牌；通配只能当作普通猫牌",
        );
        need(
          kinds.every(
            (k) =>
              k !== "hazard" && k !== "hold" && k !== "bark" && k !== "god",
          ),
          "炸弹猫及随身拆除不参与同名组合",
        );
        if (indices.length === 3)
          need(
            typeof requested === "string" &&
              (effects as readonly string[]).includes(requested) &&
              (copies[requested as Card] > 0 ||
                requested === "hazard" ||
                (requested === "god" && config.goodEvil)),
            "请选择一张本版存在的牌",
          );
        for (const k of indices.slice().sort((a, b) => b - a)) {
          const c = spend(s, i, k);
          if (c !== "god") d.out.push(c);
        }
        respondTo(s, {
          kind: indices.length === 2 ? "pair" : "trio",
          actor: i,
          target,
          requested: (indices.length === 2 && a.requested === "god"
            ? "god"
            : requested) as Card | undefined,
        });
        return s;
      }
      need(
        a.op === "play" && typeof a.index === "number",
        "请选择要使用的手牌",
      );
      const physical = s.privateZones[i].cards[a.index];
      const previous = d.out.at(-1);
      if (physical === "god")
        need(
          config.goodEvil && typeof a.as === "string" && godAs(a.as, copies),
          "神猫不能模拟这张牌",
        );
      const k =
        physical === "god"
          ? (a.as as Card)
          : physical === "clone" &&
              config.zombie &&
              s.turn === i &&
              alive(s).includes(i)
            ? previous
            : physical;
      // For this blind turn the seat, index and timing have already been
      // validated. Inapplicable actions cost their physical card, not a peek.
      if (
        attempt === "own" &&
        (!k ||
          k === "clone" ||
          k === "zombie" ||
          k === "clair" ||
          (physical === "clone" && (k === "hazard" || k === "hold")) ||
          (!d.removed.length &&
            (k === "grave" || k === "feed" || k === "deadAttack")))
      ) {
        d.out.push(spend(s, i, a.index));
        d.event = "这张盲选牌已弃置";
        return s;
      }
      const giftTarget =
        attempt === "own" &&
        k === "feed" &&
        (typeof a.target !== "number" || !d.removed.includes(a.target))
          ? d.removed[0]
          : a.target;
      need(typeof k === "string" && k !== "clone", "没有可复制的行动牌");
      need(
        (relay &&
          (k === "sample" ||
            k === "toll" ||
            k === "backdraft" ||
            k === "round")) ||
          k === "request" ||
          k === "advance" ||
          k === "pressure" ||
          k === "scan" ||
          k === "arrange" ||
          k === "mix" ||
          k === "bottom" ||
          k === "targeted" ||
          (k === "targeted3" &&
            (d.edition === "party122Slap" || isSourcedSlap(d.edition) || isTurnKit(d.edition))) ||
          k === "reverse" ||
          k === "super" ||
          k === "swap" ||
          k === "wipe" ||
          k === "scan5" ||
          k === "arrange5" ||
          k === "mark" ||
          k === "blind" ||
          k === "garbage" ||
          k === "tower" ||
          k === "now3" ||
          k === "share3" ||
          k === "takeThat" ||
          k === "potluck" ||
          k === "bury" ||
          k === "personal" ||
          k === "dig" ||
          k === "shuffleNow" ||
          k === "grave" ||
          k === "feed" ||
          k === "deadAttack" ||
          k === "armageddon" ||
          k === "raise" ||
          k === "reveal3" ||
          (s.privateZones[i].blind && typeof k === "string"),
        "该牌不能主动使用",
      );
      if (k === "grave" || k === "feed" || k === "deadAttack")
        need(d.removed.length > 0, "尚无出局玩家");
      if (k === "feed")
        need(
          typeof giftTarget === "number" && d.dead && giftTarget in d.dead,
          "请选择出局玩家",
        );
      if (k === "armageddon")
        need(
          (d.edition !== "goodEvil" || physical !== "god") &&
          !s.privateZones.some(
            (h, j) =>
              h.cards.includes("god") && !(physical === "god" && j === i),
          ),
          "神猫不在牌垫上",
        );
      if (k === "bury")
        need(d.redirects?.[i] === undefined, "被拦截的玩家不能埋牌");
      const validTarget =
        typeof a.target === "number" &&
        (a.target !== i || (k === "targeted" && config.imploding)) &&
        alive(s).includes(a.target);
      const chosenTarget = validTarget
        ? (a.target as number)
        : s.privateZones[i].blind
          ? next(s, i)
          : undefined;
      if (k === "sample" || k === "toll")
        need(
          chosenTarget !== undefined &&
            s.privateZones[chosenTarget].cards.length,
          "该目标没有可取的手牌",
        );
      if (d.edition === "streaking" && s.privateZones[i].blind &&
          (k === "request" || k === "mark" || k === "blind")) {
        d.out.push(spend(s, i, a.index, physical));
        d.pending = { type: "blindTarget", seat: i, kind: k };
        d.event = "暗牌已打出，等待指定目标";
        return s;
      }
      const needsTarget =
        k === "sample" ||
        k === "toll" ||
        k === "request" ||
        k === "targeted" ||
        k === "targeted3" ||
        k === "mark" ||
        k === "blind" ||
        k === "takeThat" ||
        k === "armageddon";
      if (needsTarget)
        need(
          chosenTarget !== undefined &&
            (k !== "takeThat" || d.redirects?.[chosenTarget] === undefined),
          "目标不可用",
        );
      if (
        k === "hazard" ||
        k === "hold" ||
        k === "plain" ||
        k === "wild" ||
        k === "block" ||
        k === "recover" ||
        isOrdinaryCat(k)
      ) {
        need(s.privateZones[i].blind, "该牌不能主动使用");
        spend(s, i, a.index);
        if (k === "hazard") queueRisk(s, [i]);
        else {
          d.out.push(k);
          queueRisk(s, loseHeld(s, i, k));
        }
        return s;
      }
      {
        const used = spend(s, i, a.index, physical);
        if (used !== "god") d.out.push(used);
      }
      respondTo(s, {
        kind: k as Play["kind"],
        actor: i,
        target: needsTarget
          ? chosenTarget
          : k === "feed"
            ? (giftTarget as number)
            : undefined,
      });
      return s;
    },
  };
  if (!companion) return rules;
  return {
    ...rules,
    deal(n, options) {
      return finishCompanionTurn(rules.deal(n, options));
    },
    apply(x, i, input) {
      return finishCompanionTurn(rules.apply(x, i, input));
    },
  };
}
export const neutralFixture: Config = {
  copies: {
    scan: 5,
    arrange: 2,
    mix: 4,
    request: 4,
    advance: 4,
    pressure: 4,
    block: 5,
    recover: 6,
    plain: 5,
  },
  startCards: 3,
  initialRecoveries: 1,
  hazardsPerSeat: (n) => n - 1,
  scanCount: 3,
};

// Independent loopback lab only. No public selector, lobby or additional
// physical card: a neutral test ticket can close a pending reply chain.
// This is intentionally not an option on any of the normal rule profiles.
export function createResponseLab(): TableRules<Hand> {
  const config: Config = { ...neutralFixture, original: true, edition: "fixture" };
  const rules = createThreshold(config);
  const asksForSeal = (a: unknown) =>
    a !== null && typeof a === "object" && "op" in a && a.op === "seal";
  function eligible(s: State, seat: number, a: unknown): a is { index: number } {
    if (
      !a || typeof a !== "object" || Array.isArray(a) ||
      !Object.hasOwn(a, "op") || !Object.hasOwn(a, "index") ||
      Object.keys(a).length !== 2 || !("index" in a) ||
      typeof a.index !== "number" || !Number.isSafeInteger(a.index) ||
      a.index < 0 || !Number.isSafeInteger(seat) ||
      s.ranking !== null || s.turn === null || !s.privateZones[seat] ||
      s.privateZones[seat].blind || s.privateZones[seat].cards[a.index] !== "plain"
    ) return false;
    const d = s.internal, p = d?.pending;
    if (d?.edition !== "fixture" || d.sealTrial !== 1 || d.interruptions ||
      p?.type !== "response" || !Array.isArray(p.order) ||
      !Number.isSafeInteger(p.waived) || p.waived < 0 || p.waived >= p.order.length ||
      typeof p.blocked !== "boolean") return false;
    // At every link respondTo / block builds a fresh order containing every
    // live participant EXCEPT the latest author. It is not the original author
    // after an ordinary reply. A pass never edits this order.
    const live = alive(s);
    return p.order.length === live.length - 1 &&
      new Set(p.order).size === p.order.length &&
      p.order.every(i => live.includes(i)) && p.order.includes(seat);
  }
  return {
    ...rules,
    deal(n, options) {
      need(options === undefined || (options && typeof options === "object" &&
          !Array.isArray(options) && Object.keys(options).length===1 &&
          Object.hasOwn(options,"starter")), "演练只接受先手座位");
      const s = state(rules.deal(n, options));
      s.internal.sealTrial = 1;
      return s;
    },
    ownInfo(x,seat) {
      const hand = rules.ownInfo!(x,seat);
      const index = hand.cards.indexOf("plain");
      return eligible(state(x),seat,{op:"seal",index})
        ? {...hand,sealIndex:index} : hand;
    },
    canAct(x, seat, input) {
      return asksForSeal(input)
        ? eligible(state(x), seat, input)
        : rules.canAct!(x, seat, input);
    },
    apply(x, seat, input) {
      if (!asksForSeal(input)) return rules.apply(x, seat, input);
      const s = structuredClone(state(x)), p = s.internal?.pending;
      need(p?.type === "response" && eligible(s, seat, input),
        "只能在他人动作开始前收印");
      s.internal.out.push(spend(s, seat, input.index, "plain"));
      // Use the normal resolver once, not a synthetic pass per seat. Either
      // cancel the current action or revive it when sealing an earlier reply.
      resolve(s, p.play, !p.blocked, config, randomInt);
      return s;
    },
  };
}

// Site-specific turn variants: keep the neutral three-card opening, pair
// material and two spare safeguards. Only turn actions vary across the bands.
// Do not silently select a historical edition or inherit another box's stock.
export function turnKitConfig(edition: TurnKit, n: number): Config {
  need(
    isTurnKit(edition) && Number.isInteger(n) && n >= 2 && n <= 10,
    "点将局需要 2–10 人",
  );
  const small = n <= 3 || n >= 8;
  const large = n >= 4;
  const scale = Number(small) + (large ? 2 : 0);
  const copies: Config["copies"] = {};
  for (const [id, value] of Object.entries(neutralFixture.copies)) {
    if (id !== "pressure" && id !== "recover")
      copies[id as Card] = value * scale;
  }
  copies.recover = n + 2;
  copies.targeted = (small ? 3 : 0) + (large ? 5 : 0);
  if (edition === "partyBend") {
    copies.targeted3 = Number(small) + Number(large);
    if (large) copies.reverse = 4;
  } else {
    copies.targeted3 = Number(small) + (large ? 2 : 0);
  }
  return {
    ...neutralFixture,
    original: true,
    edition,
    copies,
    minSeats: n,
    maxSeats: n,
    maxExtraRecoveries: 2,
  };
}

// The standard 56-card box also contains four hazards; use one fewer than seated players.
export const originalConfig: Config = {
  copies: {
    block: 5,
    mix: 4,
    pressure: 4,
    advance: 4,
    scan: 5,
    request: 4,
    recover: 6,
    cat1: 4,
    cat2: 4,
    cat3: 4,
    cat4: 4,
    cat5: 4,
  },
  edition: "original",
  startCards: 7,
  initialRecoveries: 1,
  hazardsPerSeat: (n) => n - 1,
  scanCount: 3,
  original: true,
};

export const duelConfig: Config = {
  ...originalConfig,
  edition: "duel",
  maxSeats: 2,
  maxExtraRecoveries: 1,
  copies: {
    block: 3,
    mix: 2,
    pressure: 2,
    advance: 3,
    scan: 3,
    request: 3,
    recover: 3,
    cat1: 4,
    cat2: 4,
    cat3: 4,
  },
};
const partyCounts: Record<string, [number, number]> = {
  recover: [3, 7],
  pressure: [2, 3],
  targeted: [2, 3],
  advance: [4, 6],
  scan: [3, 3],
  arrange: [2, 4],
  mix: [2, 4],
  bottom: [3, 4],
  request: [2, 4],
  block: [4, 5],
  cat1: [3, 4],
  cat2: [3, 4],
  cat3: [3, 4],
  cat4: [3, 4],
  cat5: [3, 4],
  wild: [2, 4],
};
// The 122-card turn-order profile has its own marked/unmarked counts.
// In particular, there are no targeted turns in this printing.
const party122AttackCounts: Partial<Record<Card, [number, number]>> = {
  recover: [3, 7],
  pressure: [4, 7],
  advance: [4, 6],
  scan: [3, 3],
  arrange: [2, 4],
  mix: [2, 4],
  bottom: [3, 4],
  request: [2, 4],
  block: [4, 6],
  wild: [2, 4],
  cat1: [3, 4],
  cat2: [3, 4],
  cat3: [3, 4],
  cat4: [3, 4],
  cat5: [3, 4],
};
const partySlapReverseCounts: Partial<Record<Card, [number, number]>> = {
  recover: [3, 7],
  targeted: [3, 5],
  targeted3: [1, 1],
  advance: [4, 6],
  scan: [3, 3],
  arrange: [2, 3],
  mix: [2, 4],
  bottom: [3, 3],
  request: [2, 4],
  block: [4, 6],
  wild: [2, 3],
  reverse: [0, 4],
  cat1: [3, 4],
  cat2: [3, 4],
  cat3: [3, 4],
  cat4: [3, 4],
  cat5: [3, 4],
};
const partySlapNoReverseCounts: Partial<Record<Card, [number, number]>> = {
  ...partySlapReverseCounts,
  targeted3: [1, 2],
  arrange: [2, 4],
  bottom: [3, 4],
  wild: [2, 4],
  reverse: [0, 0],
};
export function partySlapConfig(edition: PartySlapPrint, n: number): Config {
  need(isSourcedSlap(edition), "请明确选择已经核对的定向派对印次");
  return partyConfig(n, edition, edition === "partySlapReverse" ? partySlapReverseCounts : partySlapNoReverseCounts);
}
export function party120Config(n: number): Config {
  return partyConfig(n, "party120", partyCounts);
}
export function party122AttackConfig(n: number): Config {
  return partyConfig(n, "party122Attack", party122AttackCounts);
}
function partyConfig(
  n: number,
  edition: "party120" | "party122Attack" | PartySlapPrint,
  entries: Partial<Record<Card, [number, number]>>,
): Config {
  need(Number.isInteger(n) && n >= 2 && n <= 10, "派对版人数无效");
  return {
    ...originalConfig,
    edition,
    maxSeats: 10,
    maxExtraRecoveries: 10,
    copies: Object.fromEntries(
      Object.entries(entries).map(([card, [paw, plain]]) => [
        card,
        n <= 3 ? paw : n <= 7 ? plain : paw + plain,
      ]),
    ),
  };
}

export const originalImplodingConfig: Config = {
  ...originalConfig,
  edition: "imploding",
  maxSeats: 6,
  imploding: true,
  copies: {
    ...originalConfig.copies,
    wild: 4,
    targeted: 3,
    reverse: 4,
    bottom: 4,
    arrange: 4,
  },
};
const streakingCards = {
  hold: 1,
  wipe: 1,
  mark: 3,
  blind: 2,
  super: 1,
  scan5: 1,
  arrange5: 1,
  swap: 3,
  garbage: 1,
};
export const streakingConfig: Config = {
  ...originalConfig,
  edition: "streaking",
  streaking: true,
  hazardsPerSeat: (n) => n,
  copies: { ...originalConfig.copies, ...streakingCards },
};
export const streakImplodingConfig: Config = {
  ...originalImplodingConfig,
  edition: "streakImploding",
  streaking: true,
  hazardsPerSeat: (n) => n,
  copies: { ...originalImplodingConfig.copies, ...streakingCards },
};
export const barkingConfig: Config = {
  ...originalConfig,
  edition: "barking",
  barking: true,
  maxExtraRecoveries: 6,
  copies: {
    ...originalConfig.copies,
    bark: 2,
    tower: 1,
    now3: 2,
    share3: 2,
    takeThat: 4,
    potluck: 2,
    bury: 2,
    personal: 4,
    super: 1,
  },
};
const zombieCounts: Record<string, [number, number]> = {
  zombie: [2, 3],
  pressure: [2, 0],
  block: [2, 3],
  advance: [1, 2],
  super: [1, 1],
  scan: [2, 2],
  shuffleNow: [1, 1],
  zCat1: [4, 0],
  zCat2: [4, 0],
  zCat3: [0, 4],
  zCat4: [0, 4],
  feed: [0, 2],
  grave: [0, 1],
  clone: [1, 2],
  request: [1, 2],
  dig: [2, 2],
  clair: [1, 1],
  deadAttack: [0, 3],
};
export function zombieConfig(n: number): Config {
  need(Number.isInteger(n) && n >= 2 && n <= 5, "丧尸版需要 2–5 人");
  return {
    ...originalConfig,
    edition: "zombie",
    zombie: true,
    copies: Object.fromEntries(
      Object.entries(zombieCounts).map(([c, [paw, plain]]) => [
        c,
        n === 2 ? paw : n === 3 ? plain : paw + plain,
      ]),
    ),
  };
}
// These are separate additions to the original shoe, not additional copies of
// the standalone revival deck. See the dated source table in docs/threshold.
const fourthAdditions: Partial<Record<Card, number>> = {
  dig: 4,
  clone: 2,
  clair: 2,
  shuffleNow: 1,
  super: 2,
  deadAttack: 3,
  grave: 1,
  feed: 2,
};
type RevivalEdition =
  | "zombieCompanion"
  | "apocalypse"
  | "apocalypseParty"
  | "fourth"
  | "fourthParty";
function isRevivalEdition(id: unknown): id is RevivalEdition {
  return (
    id === "zombieCompanion" ||
    id === "apocalypse" ||
    id === "apocalypseParty" ||
    id === "fourth" ||
    id === "fourthParty"
  );
}
export function revivalConfig(edition: RevivalEdition, n: number): Config {
  need(isRevivalEdition(edition) && Number.isInteger(n), "复归版本无效");
  if (edition === "zombieCompanion") {
    need(n === 2, "公共席只用于两人");
    return {
      ...zombieConfig(2),
      edition,
      maxSeats: 2,
      hazardsPerSeat: () => 2,
    };
  }
  const apocalypse = edition === "apocalypse" || edition === "apocalypseParty";
  const party = edition === "apocalypseParty" || edition === "fourthParty";
  const min = edition === "apocalypseParty" ? 7 : 2,
    max = apocalypse ? (party ? 9 : 6) : 5;
  need(n >= min && n <= max, "该底盒不能按此人数配足余牌");
  const base = party ? party120Config(n) : originalConfig;
  const copies = { ...base.copies };
  // The Apocalypse setup keeps just one box's plain cat groups; the companion
  // wildcard is a cat-only substitute, never a playable action on its own.
  if (apocalypse)
    for (const k of ["cat1", "cat2", "cat3", "cat4", "cat5", "wild"] as const)
      delete copies[k];
  const extra = apocalypse ? zombieConfig(5).copies : { ...fourthAdditions };
  if (!apocalypse && n === 2)
    for (const k of ["grave", "feed", "deadAttack", "super"] as const)
      delete extra[k];
  for (const [key, v] of Object.entries(extra)) {
    const k = key as Card;
    copies[k] = (copies[k] ?? 0) + v;
  }
  copies.zombie = Math.min(5, n);
  copies.recover = n - copies.zombie;
  return {
    ...originalConfig,
    edition,
    minSeats: n,
    maxSeats: n,
    zombie: true,
    copies,
    maxExtraRecoveries: 0,
    revivalSetup: {
      protections: copies.zombie,
      trim: apocalypse ? "always" : "optional",
      stock: Math.min(35, 5 * n + 5),
    },
  };
}
export function recipeConfig(n: number, id: string, custom?: unknown): Config {
  need(Number.isInteger(n) && n >= 2 && n <= 5, "配方人数超出范围");
  const p = (
    id === "custom" ? custom : recipeSheet(id, n)
  ) as RecipeProfile;
  need(
    p &&
      typeof p === "object" &&
      p.copies &&
      typeof p.copies === "object" &&
      !Array.isArray(p.copies),
    "本配方不支持该人数",
  );
  need(
    Number.isInteger(p.start) &&
      p.start >= 0 &&
      p.start <= 12 &&
      Number.isInteger(p.protection) &&
      p.protection >= 0 &&
      p.protection <= 2 &&
      Number.isInteger(p.hazards) &&
      p.hazards >= 0 &&
      p.hazards <= (recipePhysical.hazard ?? 0) &&
      Number.isInteger(p.implodes) &&
      p.implodes >= 0 &&
      p.implodes <= (recipePhysical.implodeDown ?? 0),
    "配方数目无效",
  );
  const copies: Partial<Record<Card, number>> = Object.create(null);
  for (const [k, v] of Object.entries(p.copies)) {
    const max = k === "hazard" || k === "implodeDown" ? undefined : recipePhysical[k as Card];
    need(
      max !== undefined &&
        typeof v === "number" &&
        Number.isInteger(v) &&
        v >= 0 &&
        v <= (id === "custom" ? max : 24),
      "配方有未知牌或数量超出盒内上限",
    );
    copies[k as Card] = v;
  }
  need(
    p.hazards + p.implodes - (copies.hold ?? 0) >= n - 1,
    "总炸弹猫不足以结算",
  );
  const safe = {
    start: p.start,
    protection: p.protection,
    hazards: p.hazards,
    implodes: p.implodes,
    copies,
  };
  return {
    ...originalConfig,
    edition: "recipe",
    recipe: { id, profile: safe },
    copies,
    startCards: p.start,
    initialRecoveries: p.protection,
    hazardsPerSeat: () => p.hazards,
    maxExtraRecoveries: 100,
    imploding: p.implodes > 0,
    streaking: (copies.hold ?? 0) > 0,
    barking: !!(
      (copies.bark ?? 0) +
      (copies.now3 ?? 0) +
      (copies.potluck ?? 0) +
      (copies.bury ?? 0) +
      (copies.takeThat ?? 0)
    ),
  };
}
const godForbidden = new Set<string>([
  "god",
  "devil",
  "hazard",
  "block",
  "implodeDown",
  "implodeUp",
  "hold",
  "bark",
  "tower",
]);
function godAs(card: string, copies: Record<Card, number>) {
  return (
    (effects as readonly string[]).includes(card) &&
    !godForbidden.has(card) &&
    copies[card as Card] > 0
  );
}
export const goodEvilConfig: Config = {
  ...originalConfig,
  edition: "goodEvil",
  goodEvil: true,
  copies: {
    recover: 6,
    block: 5,
    request: 4,
    raise: 2,
    reveal3: 3,
    armageddon: 3,
    pressure: 2,
    targeted: 2,
    mix: 2,
    wild: 4,
    cat1: 4,
    cat2: 4,
    cat3: 4,
    cat4: 4,
  },
};
const crossSpecs: Record<
  string,
  {
    base: "original" | "zombie" | "goodEvil";
    imploding?: boolean;
    streaking?: boolean;
    barking?: boolean;
  }
> = {
  "zombie-imploding": { base: "zombie", imploding: true },
  "zombie-streaking": { base: "zombie", streaking: true },
  "zombie-barking": { base: "zombie", barking: true },
  "good-imploding": { base: "goodEvil", imploding: true },
  "good-streaking": { base: "goodEvil", streaking: true },
  "good-barking": { base: "goodEvil", barking: true },
  "original-imploding-barking": {
    base: "original",
    imploding: true,
    barking: true,
  },
  "original-streaking-barking": {
    base: "original",
    streaking: true,
    barking: true,
  },
  "original-all3": {
    base: "original",
    imploding: true,
    streaking: true,
    barking: true,
  },
};
export function crossConfig(n: number, id: string): Config {
  const d = crossSpecs[id];
  need(Object.hasOwn(crossSpecs, id) && d, "组合尚未接入");
  const base =
    d.base === "zombie"
      ? zombieConfig(n)
      : d.base === "goodEvil"
        ? goodEvilConfig
        : originalConfig;
  const cardCounts = { ...base.copies };
  const add = (m: Config["copies"]) => {
    for (const [k, v] of Object.entries(m)) {
      const a = k as Card;
      cardCounts[a] = (cardCounts[a] ?? 0) + v;
    }
  };
  if (d.imploding)
    add({ wild: 4, targeted: 3, reverse: 4, bottom: 4, arrange: 4 });
  if (d.streaking) add(streakingCards);
  if (d.barking)
    add({
      bark: 2,
      tower: 1,
      now3: 2,
      share3: 2,
      takeThat: 4,
      potluck: 2,
      bury: 2,
      personal: 4,
      super: 1,
    });
  return {
    ...base,
    edition: "cross",
    crossId: id,
    imploding: d.imploding,
    streaking: d.streaking,
    barking: d.barking,
    maxSeats: d.base !== "zombie" && d.imploding ? 6 : base.maxSeats,
    maxExtraRecoveries: d.barking ? 6 : base.maxExtraRecoveries,
    hazardsPerSeat: (n) => n - (d.streaking ? 0 : 1),
    copies: cardCounts,
  };
}
const burglarConfig: Config = {
  ...originalConfig,
  edition: "burglar",
  burglar: true,
};
const nsfwRulesConfig: Config = { ...originalConfig, edition: "nsfwRules" };
// An original relay kit on the site's three-card neutral prototype, not a
// commercial deck. Extra actions, card inventory and opening are local choices.
export function relayConfig(n: number): Config {
  need(Number.isInteger(n) && n >= 2 && n <= 5, "接力只支持 2–5 人");
  return {
    ...neutralFixture,
    original: true,
    edition: "relay",
    maxExtraRecoveries: n === 2 ? 2 : 6,
    copies: {
      ...neutralFixture.copies,
      splinter: 3,
      sample: 3,
      toll: 2,
      backdraft: 3,
      round: 2,
      now3: 2,
    },
  };
}
// Only called from an opt-in server attachment, never selected by ACT input.
// Preserve the existing spend/knowledge and turn-resolution paths.
export function journalAction(
  x: Position<Hand>,
  actor: number,
  cost: { index: unknown; card: "plain" | "mix" | "scan" } | "drawTail",
) {
  const s = state(x), d = s.internal;
  need(d.edition === "journal" && !d.pending && !d.interruptions &&
    !d.removed.includes(actor) && s.turn === actor && s.ranking === null,
    "当前不能使用手帐附加操作");
  if (cost === "drawTail") {
    draw(s, actor, true, true);
    return;
  }
  need(["plain", "mix", "scan"].includes(cost.card), "不可作为入场凭据");
  d.out.push(spend(s, actor, cost.index, cost.card));
  d.event = "已交出一张凭据，等待选择";
}

// For the private workshop's carrying capacity / per-hand participation.
// The extension derives seat and count. Spending an index never plays it.
export function journalDiscard(
  x: Position<Hand>,
  actor: number,
  indices: unknown,
  count: number,
) {
  const s = state(x), d = s.internal;
  need(d.edition === "journal" && !d.pending && !d.interruptions &&
    alive(s).includes(actor) && s.ranking === null &&
    Number.isSafeInteger(count) && count > 0, "暂不能整理手牌");
  const cards = s.privateZones[actor].cards;
  const picks = choosePair(cards, indices, count).toSorted((a,b)=>b-a);
  for (const j of picks) d.out.push(spend(s,actor,j));
  d.event = "已整理手牌";
}

// Recording a win is never an input to the dealer. The optional local
// workshop consumes existing stock; it never creates new deck entries.
export function journalConfig(n: number): Config {
  need(Number.isInteger(n) && n >= 2 && n <= 5, "手帐只支持 2–5 人");
  return {
    ...neutralFixture,
    original: true,
    edition: "journal",
    maxExtraRecoveries: n === 2 ? 2 : 6,
    copies: { ...neutralFixture.copies, bottom: 3, targeted: 3 },
  };
}
export function selectedEditionRules(): TableRules<Hand> {
  const select = (x: Position<Hand>) => {
    const d = state(x).internal;
    need(d.deckCheckKey === undefined, "验牌台存档必须用对应牌表读取");
    // The unversioned fixture never represented a saved playable deck.
    need(d.edition !== "party122Slap", "CHECK_REQUIRED：旧定向标识未区分版本");
    if (isTurnKit(d.edition))
      return createThreshold(turnKitConfig(d.edition, x.privateZones.length));
    if (d.edition === "journal")
      return createThreshold(journalConfig(x.privateZones.length));
    if (d.edition === "relay")
      return createThreshold(relayConfig(x.privateZones.length));
    if (isRevivalEdition(d.edition))
      return createThreshold(revivalConfig(d.edition, x.privateZones.length));
    if (d.edition === "party122Attack")
      return createThreshold(party122AttackConfig(x.privateZones.length));
    if (isSourcedSlap(d.edition))
      return createThreshold(partySlapConfig(d.edition, x.privateZones.length));
    return createThreshold(
      d.edition === "burglar"
        ? burglarConfig
        : d.edition === "nsfwRules"
          ? nsfwRulesConfig
          : d.edition === "cross" && d.crossId
            ? crossConfig(x.privateZones.length, d.crossId)
            : d.edition === "goodEvil"
              ? goodEvilConfig
              : d.edition === "recipe" && d.recipe
                ? recipeConfig(
                    x.privateZones.length,
                    d.recipe.id,
                    d.recipe.profile,
                  )
                : d.edition === "zombie"
                  ? zombieConfig(x.privateZones.length)
                  : d.edition === "barking"
                    ? barkingConfig
                    : d.edition === "streaking"
                      ? streakingConfig
                      : d.edition === "streakImploding"
                        ? streakImplodingConfig
                        : d.edition === "duel"
                          ? duelConfig
                          : d.edition === "imploding"
                            ? originalImplodingConfig
                            : d.edition === "party120"
                              ? party120Config(x.privateZones.length)
                              : originalConfig,
    );
  };
  return {
    recordsFirstWin(x) {
      return state(x).internal.edition === "journal";
    },
    deal(n, options) {
      const opt = (options && typeof options === "object" ? options : {}) as {
        edition?: unknown;
        recipe?: unknown;
        recipeSpec?: unknown;
        crossId?: unknown;
      };
      const edition = opt.edition ?? "original";
      need(edition !== "party122Slap", "CHECK_REQUIRED：旧定向标识未区分版本");
      if (isTurnKit(edition))
        return createThreshold(turnKitConfig(edition, n)).deal(n, options);
      if (edition === "journal")
        return createThreshold(journalConfig(n)).deal(n, options);
      if (edition === "relay")
        return createThreshold(relayConfig(n)).deal(n, options);
      if (isRevivalEdition(edition))
        return createThreshold(revivalConfig(edition, n)).deal(n, options);
      if (edition === "party122Attack")
        return createThreshold(party122AttackConfig(n)).deal(n, options);
      if (isSourcedSlap(edition))
        return createThreshold(partySlapConfig(edition, n)).deal(n, options);
      need(
        [
          "original",
          "duel",
          "party120",
          "imploding",
          "streaking",
          "streakImploding",
          "barking",
          "zombie",
          "recipe",
          "goodEvil",
          "cross",
          "burglar",
          "nsfwRules",
        ].includes(String(edition)) && typeof edition === "string",
        "版本无效",
      );
      const cfg =
        edition === "burglar"
          ? burglarConfig
          : edition === "nsfwRules"
            ? nsfwRulesConfig
            : edition === "cross"
              ? crossConfig(
                  n,
                  typeof opt.crossId === "string" ? opt.crossId : "",
                )
              : edition === "goodEvil"
                ? goodEvilConfig
                : edition === "recipe"
                  ? recipeConfig(
                      n,
                      typeof opt.recipe === "string" ? opt.recipe : "",
                      opt.recipeSpec,
                    )
                  : edition === "zombie"
                    ? zombieConfig(n)
                    : edition === "barking"
                      ? barkingConfig
                      : edition === "duel"
                        ? duelConfig
                        : edition === "party120"
                          ? party120Config(n)
                          : edition === "imploding"
                            ? originalImplodingConfig
                            : edition === "streaking"
                              ? streakingConfig
                              : edition === "streakImploding"
                                ? streakImplodingConfig
                                : originalConfig;
      return createThreshold(cfg).deal(n, options);
    },
    apply(x, i, a) {
      return select(x).apply(x, i, a);
    },
    canAct(x, i, a) {
      return select(x).canAct!(x, i, a);
    },
    ownInfo(x, i) {
      return select(x).ownInfo!(x, i);
    },
    publicInfo(x, viewer) {
      return select(x).publicInfo!(x, viewer);
    },
  };
}
