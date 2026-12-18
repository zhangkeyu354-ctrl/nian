import { ANIMALS, type Animal, type MarketPair, type Point, type Tile } from "./types.ts";

/** AEG Landmarks rules p.2, p.4; no change to the base-game counts. */
export const QUICK_RULE_SOURCE = "https://www.alderac.com/wp-content/uploads/2023/07/Cascadia_Landmarks_EN_1P_Rules_Rulebook_FINAL_compressed-1.pdf#page=4";
export const QUICK_MARKET_TURNS = 15;
export const QUICK_PAIRS = 5;
/** No verified official rules for combining quick supplies with scenario objectives. */
export const QUICK_SCENARIO_NOTICE = "快速局与官方剧本不能同开";
/** p.4 opens a window when play passes to the next player. Solo timing is not defined there. */
export const QUICK_MIN_PLAYERS = 2;

export type QuickTicket = { readonly afterMarket: number; readonly revision: number };
export type QuickPlace = Point & {
  type: "quick-place"; ticket: QuickTicket; pairId: string; rotation: number;
  wildlifeAt: Point | null; landmarkCardId?: string;
};
export type QuickSwap = {
  type: "quick-swap"; ticket: QuickTicket; firstPairId: string; secondPairId: string;
};
export type QuickAction = QuickPlace | QuickSwap;
export type QuickSeat = {
  readonly seatId: string;
  /** This supply is face-up. A pair is addressed by its unique habitat tile ID. */
  readonly pairs: readonly MarketPair[];
  readonly usedAfter: number;
  readonly revision: number;
};
export type QuickStock = { readonly seats: readonly QuickSeat[] };
export type QuickPosition = {
  readonly phase: "playing" | "ended";
  readonly activeSeatId: string | null;
  readonly setupInProgress: boolean;
  /** Only completed market turns, never bonus placements. */
  readonly players: readonly { seatId: string; turns: number }[];
};
export type QuickBlock = "no-seat" | "ended" | "setup" | "first-market" | "last-market" | "your-market" | "used" | "empty";
export type QuickWindow = { readonly ticket: QuickTicket; readonly blocked: null } | { readonly ticket: null; readonly blocked: QuickBlock };
export type QuickView = {
  marketLimit: typeof QUICK_MARKET_TURNS; bonusLimit: typeof QUICK_PAIRS;
  seats: { seatId: string; pairs: MarketPair[]; window: QuickWindow }[];
};

const errors: Record<QuickBlock, string> = {
  "no-seat": "没有这个席位的个人供应",
  ended: "这局已结算，不能再补放",
  setup: "开局准备时不能从个人供应补放",
  "first-market": "完成第一次市场行动后才能补放",
  "last-market": "最后一次市场行动后不能补放",
  "your-market": "已轮到你的市场回合，上一空档已结束",
  used: "这次空档已经补放过一组",
  empty: "五组个人供应已用完",
};
const int = (value: unknown, lo: number, hi = Number.MAX_SAFE_INTEGER): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= lo && value <= hi;

/**
 * The caller passes the selected, already shuffled 20N+3 deck, after any
 * extra Landmark setup keystones were reserved, BEFORE filling the market.
 * Only tiles are random; every seat receives exactly one token of each species.
 */
export function dealQuickStock(seatIds: readonly string[], deck: readonly Tile[], bag: readonly Animal[]) {
  const n = seatIds.length;
  if (n < QUICK_MIN_PLAYERS || n > 6 || new Set(seatIds).size !== n ||
      seatIds.some(id => typeof id !== "string" || !id.trim()))
    throw Error("快速局目前需要两至六个不同席位");
  if (deck.length !== (QUICK_MARKET_TURNS + QUICK_PAIRS) * n + 3 ||
      new Set(deck.map(t => t.id)).size !== deck.length)
    throw Error("快速局须在市场发牌前，从该人数的完整抽取牌堆发个人地块");
  const remainingDeck = [...deck], remainingBag = [...bag];
  for (const animal of ANIMALS) {
    for (let i = 0; i < n; i++) {
      const at = remainingBag.indexOf(animal);
      if (at === -1) throw Error("袋中缺少足够的成套动物标记");
      remainingBag.splice(at, 1);
    }
  }
  const stock: QuickStock = {
    seats: seatIds.map(seatId => ({
      seatId, usedAfter: 0, revision: 0,
      pairs: ANIMALS.map(animal => ({ tile: structuredClone(remainingDeck.pop()!), animal })),
    })),
  };
  return { stock, deck: remainingDeck, bag: remainingBag };
}

export function quickWindow(stock: QuickStock, table: QuickPosition, seatId: string): QuickWindow {
  const seat = stock.seats.find(s => s.seatId === seatId), player = table.players.find(p => p.seatId === seatId);
  const blocked = (blocked: QuickBlock): QuickWindow => ({ ticket: null, blocked });
  if (!seat || !player) return blocked("no-seat");
  if (table.phase === "ended" || table.activeSeatId === null) return blocked("ended");
  if (table.setupInProgress) return blocked("setup");
  if (!int(player.turns, 1)) return blocked("first-market");
  if (player.turns >= QUICK_MARKET_TURNS) return blocked("last-market");
  if (table.activeSeatId === seatId) return blocked("your-market");
  if (seat.usedAfter >= player.turns) return blocked("used");
  if (!seat.pairs.length) return blocked("empty");
  return { ticket: { afterMarket: player.turns, revision: seat.revision }, blocked: null };
}

function authorize(stock: QuickStock, table: QuickPosition, seatId: string, ticket: QuickTicket) {
  const open = quickWindow(stock, table, seatId);
  if (open.blocked !== null) throw Error(errors[open.blocked]);
  if (!ticket || ticket.afterMarket !== open.ticket.afterMarket || ticket.revision !== open.ticket.revision)
    throw Error("个人供应已变动，请重新选择");
  return stock.seats.find(s => s.seatId === seatId)!;
}
const replace = (stock: QuickStock, next: QuickSeat): QuickStock =>
  ({ seats: stock.seats.map(seat => seat.seatId === next.seatId ? next : seat) });

/** Plan consumption only. The engine must commit it WITH the validated board/animal placement. */
export function planQuickPlacement(stock: QuickStock, table: QuickPosition, seatId: string,
  input: Pick<QuickPlace, "ticket" | "pairId">) {
  const seat = authorize(stock, table, seatId, input.ticket);
  const pair = seat.pairs.find(p => p.tile.id === input.pairId);
  if (!pair) throw Error("这组地块与动物不在你的个人供应里");
  return {
    pair: structuredClone(pair),
    stock: replace(stock, {
      ...seat, pairs: seat.pairs.filter(p => p !== pair), revision: seat.revision + 1,
      usedAfter: input.ticket.afterMarket,
    }),
  };
}

/** One nature token per swap; habitat tiles keep their slots. Swap and cost commit together. */
export function planQuickSwap(stock: QuickStock, table: QuickPosition, seatId: string, nature: number,
  input: Pick<QuickSwap, "ticket" | "firstPairId" | "secondPairId">) {
  const seat = authorize(stock, table, seatId, input.ticket);
  if (!int(nature, 1)) throw Error("交换动物需要一枚自然标记");
  const first = seat.pairs.findIndex(p => p.tile.id === input.firstPairId);
  const second = seat.pairs.findIndex(p => p.tile.id === input.secondPairId);
  if (first < 0 || second < 0 || first === second) throw Error("请选择个人供应中两组不同的配对");
  const pairs = seat.pairs.map((p, i) =>
    i === first ? { tile: p.tile, animal: seat.pairs[second].animal } :
    i === second ? { tile: p.tile, animal: seat.pairs[first].animal } : p);
  return { nature: nature - 1, stock: replace(stock, { ...seat, pairs, revision: seat.revision + 1 }) };
}

/** Reconnect carries the board-derived window and face-up supplies; never expose the deck/bag. */
export function viewQuickStock(stock: QuickStock, table: QuickPosition): QuickView {
  return {
    marketLimit: QUICK_MARKET_TURNS, bonusLimit: QUICK_PAIRS,
    seats: stock.seats.map(seat => ({
      seatId: seat.seatId, pairs: structuredClone([...seat.pairs]),
      window: quickWindow(stock, table, seat.seatId),
    })),
  };
}

/** Local stock invariants after parsing a save. Whole-game inventory still belongs to the room engine. */
export function validateQuickStock(stock: QuickStock, table: QuickPosition): void {
  const bad = () => { throw Error("快速局个人供应存档无效"); };
  const players = table.players;
  if (!Array.isArray(stock?.seats) || players.length < QUICK_MIN_PLAYERS || players.length > 6 ||
      stock.seats.length !== players.length || new Set(stock.seats.map(s => s?.seatId)).size !== players.length) bad();
  const seenTiles = new Set<string>();
  for (const seat of stock.seats) {
    const player = players.find(p => p.seatId === seat?.seatId);
    if (!player || !int(player.turns, 0, QUICK_MARKET_TURNS) || !Array.isArray(seat?.pairs) ||
        seat.pairs.length > QUICK_PAIRS) { bad(); return; }
    const placed = QUICK_PAIRS - seat.pairs.length;
    if (!int(seat.usedAfter, placed, Math.min(player.turns, QUICK_MARKET_TURNS - 1)) ||
        (placed === 0 && seat.usedAfter !== 0) || !int(seat.revision, placed)) bad();
    const seenWildlife = new Set<Animal>();
    for (const p of seat.pairs) {
      if (!p?.tile || typeof p.tile.id !== "string" || !p.tile.id || seenTiles.has(p.tile.id) ||
          !ANIMALS.includes(p.animal) || seenWildlife.has(p.animal)) bad();
      seenTiles.add(p.tile.id); seenWildlife.add(p.animal);
    }
  }
}
