// Private compositional QA only. No retail inventory or public selector here.
import { createHash } from "node:crypto";
import { createThreshold, type Card, type Config } from "./engine.ts";

const kinds = [
  "scan",
  "arrange",
  "mix",
  "request",
  "advance",
  "block",
  "plain",
  "targeted",
  "targeted3",
  "reverse",
  "bottom",
] as const satisfies readonly Card[];
const layeredKinds = [...kinds, "cat1", "wild"] as const;
type Kind = (typeof layeredKinds)[number];
type Counts = Partial<Record<Kind, number>>;
type Edition = "partyBend" | "partyCall";

export type CheckProfile = {
  version: 1;
  maxSeats: number;
  opening: number;
  spare: number;
  copies: Partial<Record<(typeof kinds)[number], number>>;
};
export type LayeredCheckProfile = Omit<CheckProfile, "version" | "copies"> & {
  version: 2; // file format, not a print-number claim
  turn: "fold" | "line";
  marked: Counts;
  unmarked: Counts;
};
export const deckCheckExample: CheckProfile = {
  version: 1,
  maxSeats: 5,
  opening: 4,
  spare: 1,
  copies: {
    scan: 6,
    arrange: 3,
    mix: 5,
    request: 4,
    advance: 5,
    block: 8,
    plain: 6,
    targeted: 6,
    targeted3: 3,
    reverse: 3,
    bottom: 3,
  },
};

// Synthetic bases. Only the observed substitution delta and eligibility bands
// are mirrored. The quantities, opening, and types below are not retail stock.
const marked = Object.freeze({
  scan: 4,
  arrange: 2,
  mix: 4,
  request: 3,
  advance: 4,
  block: 6,
  plain: 5,
  targeted: 3,
  targeted3: 1,
  bottom: 2,
  cat1: 4,
});
const unmarkedCommon = Object.freeze({
  scan: 6,
  arrange: 3,
  mix: 5,
  request: 4,
  advance: 5,
  block: 8,
  plain: 7,
  targeted: 6,
  targeted3: 3,
  bottom: 3,
  cat1: 5,
});
const layeredBase = {
  version: 2,
  maxSeats: 10,
  opening: 4,
  spare: 1,
  marked,
} as const;
export const deckCheckLayered = Object.freeze({
  fold: Object.freeze({
    ...layeredBase,
    turn: "fold",
    unmarked: Object.freeze({ ...unmarkedCommon, reverse: 4 }),
  }),
  line: Object.freeze({
    ...layeredBase,
    turn: "line",
    unmarked: Object.freeze({
      ...unmarkedCommon,
      arrange: unmarkedCommon.arrange + 1,
      bottom: unmarkedCommon.bottom + 1,
      targeted3: unmarkedCommon.targeted3 + 1,
      wild: 1,
    }),
  }),
} satisfies Readonly<Record<"fold" | "line", LayeredCheckProfile>>);

const err = (msg: string): never => {
  throw Error(msg);
};
const record = (x: unknown): x is Record<string, unknown> =>
  x !== null &&
  typeof x === "object" &&
  !Array.isArray(x) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(x));
const allowed = (obj: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(obj).every((key) => keys.includes(key));
const within = (x: unknown, min: number, max: number): x is number =>
  typeof x === "number" && Number.isSafeInteger(x) && x >= min && x <= max;

function readCounts(raw: unknown, accepted: readonly Kind[]) {
  if (!record(raw) || !allowed(raw, accepted))
    return err("牌表含有未准入动作或不是计数表");
  const result: Counts = {};
  for (const k of accepted) {
    const n = Object.hasOwn(raw, k) ? raw[k] : 0;
    if (!within(n, 0, 16)) return err("每一层、每种动作可放 0–16 张");
    if (n) result[k] = n;
  }
  return Object.freeze(result);
}
const count = (a: Readonly<Counts>) =>
  Object.values(a).reduce((n, k) => n + k, 0);
const common = ["version", "maxSeats", "opening", "spare"];

export function compileDeckCheck(input: unknown) {
  if (
    !record(input) ||
    !common.every((k) => Object.hasOwn(input, k)) ||
    !within(input.maxSeats, 2, 10) ||
    !within(input.opening, 2, 6) ||
    !within(input.spare, 0, 2)
  )
    return err("验牌台座位、起手或备用拆除配置无效");
  const { maxSeats, opening, spare } = input;
  const setup = { maxSeats, opening, spare };
  let edition: Edition = "partyBend";
  let picks: (seats: number) => {
    band: "single" | "marked" | "unmarked" | "combined";
    counts: Readonly<Counts>;
  };
  let spec;
  if (
    input.version === 1 &&
    allowed(input, [...common, "copies"]) &&
    Object.hasOwn(input, "copies")
  ) {
    const counts = readCounts(input.copies, kinds);
    const actionTotal = count(counts);
    // Do not change the persisted fingerprint of a v1 document.
    spec = Object.freeze({ version: 1, ...setup, counts, actionTotal });
    picks = () => ({ band: "single", counts });
  } else if (
    input.version === 2 &&
    allowed(input, [...common, "turn", "marked", "unmarked"]) &&
    ["turn", "marked", "unmarked"].every((k) => Object.hasOwn(input, k)) &&
    (input.turn === "fold" || input.turn === "line")
  ) {
    edition = input.turn === "fold" ? "partyBend" : "partyCall";
    const marked = readCounts(input.marked, layeredKinds);
    const unmarked = readCounts(input.unmarked, layeredKinds);
    if (marked.reverse || (edition === "partyCall" && unmarked.reverse))
      return err("小桌层与直行牌表不得配置折返");
    const combined: Counts = {};
    for (const k of layeredKinds) {
      const amount = (marked[k] ?? 0) + (unmarked[k] ?? 0);
      if (amount) combined[k] = amount;
    }
    const both = Object.freeze(combined);
    if (count(both) > 120) return err("合并最多 120 张动作与素材");
    spec = Object.freeze({
      version: 2,
      ...setup,
      turn: input.turn,
      marked,
      unmarked,
    });
    picks = (n) =>
      n <= 3
        ? { band: "marked", counts: marked }
        : n <= 7
          ? { band: "unmarked", counts: unmarked }
          : { band: "combined", counts: both };
  } else return err("验牌台只接受约定的 v1 单层或 v2 分档牌表");
  const key = createHash("sha256").update(JSON.stringify(spec)).digest("hex");
  const sizes = Object.freeze(
    Array.from({ length: maxSeats - 1 }, (_, i) => {
      const seats = i + 2;
      const { band, counts } = picks(seats);
      const actionTotal = count(counts);
      if (actionTotal < seats * opening + 4 || actionTotal > 120)
        return err(
          "验牌台每一可用人数档都需发足起手，并保留至少四张动作，合计最多 120",
        );
      return Object.freeze({
        seats,
        band,
        counts,
        actionTotal,
        starting: opening + 1,
        guards: seats + spare,
        hazards: seats - 1,
        drawPile: actionTotal - seats * opening + spare + seats - 1,
      });
    }),
  );
  // Public facts about the declared fixture, never a draw or private hand.
  const summary = Object.freeze({
    ...spec,
    key,
    edition,
    counts: sizes[0].counts,
    actionTotal: sizes[0].actionTotal,
    sizes,
  });
  const options: Omit<Config, "copies"> = {
    edition,
    minSeats: 2,
    maxSeats,
    startCards: opening,
    initialRecoveries: 1,
    hazardsPerSeat: (n) => n - 1,
    maxExtraRecoveries: spare,
    reserveAfterDeal: true,
    scanCount: 3,
    original: true,
  };
  const select = (n: number) =>
    createThreshold({
      ...options,
      copies: { ...sizes[n - 2].counts, recover: n + spare },
    });
  type Rules = ReturnType<typeof createThreshold>;
  type State = ReturnType<Rules["deal"]>;
  const meta = (x: State) =>
    x.internal as { edition?: string; deckCheckKey?: string } | undefined;
  const forState = (x: State) => {
    if (
      meta(x)?.deckCheckKey !== key ||
      meta(x)?.edition !== edition ||
      !within(x.privateZones?.length, 2, maxSeats)
    )
      return err("存档不是本验牌台牌表");
    return select(x.privateZones.length);
  };
  const rules: Rules = {
    deal(n, o) {
      if (!within(n, 2, maxSeats)) return err("验牌台人数超出设置");
      if (o !== undefined && (!record(o) || !allowed(o, ["starter"])))
        return err("验牌台不接受客户端改牌表、人数规则或变体");
      const starter = o && Object.hasOwn(o, "starter") ? o.starter : 0;
      if (!within(starter, 0, n - 1)) return err("先手无效");
      const x = select(n).deal(n, { starter });
      meta(x)!.deckCheckKey = key;
      return x;
    },
    canAct: (x, seat, input) => forState(x).canAct!(x, seat, input),
    apply: (x, seat, input) => forState(x).apply(x, seat, input),
    publicInfo: (x) => forState(x).publicInfo!(x),
    ownInfo: (x, seat) => forState(x).ownInfo!(x, seat),
  };
  return {
    rules,
    summary,
    verify: (x: State) => {
      forState(x);
      // This subset never moves a card outside these zones except during
      // a private risk/placement. Validate even a same-key snapshot on load.
      const position = x.internal as {
        pile: Card[];
        out: Card[];
        sidelined: Card[];
        direction: 1 | -1;
        pending?: { type?: string } | null;
      };
      const row = sizes[x.privateZones.length - 2];
      const expected = new Map(
        Object.entries({
          ...row.counts,
          recover: row.guards,
          hazard: row.hazards,
        }),
      );
      const activeRisk = ["danger", "recover"].includes(
        position.pending?.type ?? "",
      );
      for (const k of [
        ...position.pile,
        ...position.out,
        ...position.sidelined,
        ...x.privateZones.flatMap((h) => h.cards),
        ...(activeRisk ? ["hazard"] : []),
      ])
        expected.set(k, (expected.get(k) ?? 0) - 1);
      if (
        [...expected.values()].some((n) => n !== 0) ||
        (!row.counts.reverse && position.direction !== 1)
      )
        err("存档的牌量或方向与本验牌配置不一致");
    },
  };
}
