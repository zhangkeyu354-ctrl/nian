// Optional local attachment for the original journal experiment. No stock,
// retail preset, route or client-provided configuration is included.
import { createHash } from "node:crypto";
import {
  journalAction,
  journalDiscard,
  type Card,
} from "../../../packages/threshold/src/engine.ts";
import {
  createWorkshop,
  type Workshop,
  type Exhibit,
  type Collection,
} from "../../../packages/threshold/src/workshop.ts";
import type { TableData, TableSupplement } from "./private-table.ts";
type Hand = { cards: Card[]; known: Card[] };
type Data = TableData<Hand>;
type Local = {
  edition: string;
  removed: number[];
  pile: Card[];
  pending: unknown;
  event: string;
  credits: number;
};
type Session = { revision: string } & (
  { round: Workshop; paid?: number } | { archive: Collection }
);
type Power = "lens" | "harbor" | "stamp" | { cap: number };
export type WorkshopOptions = {
  ticket: "plain" | "mix" | "scan";
  exhibits: Exhibit[];
  powers?: Record<string, Power>;
  revisit?: boolean;
};

function guard(ok: unknown, message = "手帐配置或存档不符"): asserts ok {
  if (!ok) throw Error(message);
}
function local(data: Data) {
  return data.internal as Local;
}
function active(data: Data) {
  return (
    data.phase === "playing" &&
    data.firstWin === "saved" &&
    local(data)?.edition === "journal"
  );
}
function session(data: Data) {
  return data.supplement as Session | undefined;
}
function stage(data: Data) {
  const entry = session(data);
  return entry && "round" in entry ? entry.round : undefined;
}
function single(x: unknown, field: string) {
  return (
    !!x &&
    typeof x === "object" &&
    !Array.isArray(x) &&
    Object.keys(x).length === 1 &&
    Object.hasOwn(x, field)
  );
}
export function journalWorkshop(
  settings: WorkshopOptions,
): TableSupplement<Hand> {
  const spec = structuredClone(settings);
  const api = createWorkshop(spec.exhibits);
  const revision = createHash("sha256")
    .update(JSON.stringify(spec))
    .digest("hex");
  const powers = new Map(Object.entries(spec.powers || {}));
  guard(["plain", "mix", "scan"].includes(spec.ticket));
  const items = spec.exhibits.flatMap((e) => e.items);
  const metered = Array.from(powers.values()).includes("stamp");
  guard(spec.revisit === undefined || typeof spec.revisit === "boolean");
  for (const [id, p] of powers)
    guard(
      (p === "lens" ||
        p === "harbor" ||
        p === "stamp" ||
        (p &&
          typeof p === "object" &&
          single(p, "cap") &&
          Number.isSafeInteger(p.cap) &&
          p.cap >= 1 &&
          p.cap <= 20)) &&
        items.some((item) => item.id === id && item.effect === "badge"),
    );
  const held = (w: Workshop, seat: number, capability: Power) =>
    w.badges.some((b) => b.seat === seat && powers.get(b.id) === capability);
  // Recompute these obligations from current ownership, never from a client
  // submission. Lower limits take precedence. Seat order breaks simultaneous
  // overflows after an orbit and survives reconnects, transfers and restarts.
  function overflow(data: Data) {
    const w = stage(data);
    if (!w || w.prompt || local(data).pending) return;
    for (const [seat, h] of data.privateZones.entries()) {
      let cap = Infinity;
      for (const b of w.badges) {
        const p = powers.get(b.id);
        if (seat === b.seat && typeof p === "object")
          cap = Math.min(cap, p.cap);
      }
      if (w.live[seat] && h.cards.length > cap)
        return { seat, count: h.cards.length - cap, cap };
    }
  }
  function due(data: Data, seat: number) {
    const entry = session(data);
    return !!(
      entry &&
      "round" in entry &&
      data.turn === seat &&
      !local(data).pending &&
      !entry.round.prompt &&
      entry.paid !== seat &&
      data.privateZones[seat].cards.length > 0 &&
      held(entry.round, seat, "stamp")
    );
  }
  function beforeAct(data: Data, seat: number, input: unknown) {
    const entry = session(data);
    if (
      !metered ||
      !active(data) ||
      !entry ||
      !("round" in entry) ||
      data.turn !== seat ||
      !input ||
      typeof input !== "object" ||
      !("op" in input)
    )
      return;
    if (input.op === "draw")
      guard(!due(data, seat), "本手请先用一张手牌或选一张弃置");
    if (input.op === "play" || input.op === "combo" || input.op === "block")
      entry.paid = seat;
  }
  function carry(data: Data): Session | undefined {
    const state = session(data);
    if (!state) return;
    guard(state.revision === revision);
    const archive =
      "round" in state
        ? api.finish(state.round)
        : structuredClone(state.archive);
    api.inventory(archive);
    return { revision, archive };
  }
  function validate(data: Data) {
    const entry = session(data);
    if (entry === undefined) return;
    guard(
      entry.revision === revision &&
        data.firstWin === "saved" &&
        Object.hasOwn(entry, "round") !== Object.hasOwn(entry, "archive"),
    );
    if ("archive" in entry) {
      guard(!active(data));
      api.inventory(entry.archive);
      return;
    }
    guard(active(data));
    const w = entry.round;
    api.validate(w);
    guard(spec.revisit || w.revisited === undefined);
    guard(entry.paid === undefined || (metered && entry.paid === data.turn));
    guard(
      w.live.length === data.seats.length &&
        w.live.every((yes, i) => yes === !local(data).removed.includes(i)),
    );
    if (w.prompt) guard(w.prompt.seat === data.turn && !local(data).pending);
  }
  function sync(data: Data, previous: Readonly<Data>) {
    const entry = session(data);
    if (!active(data)) {
      if (entry && "round" in entry) data.supplement = carry(data);
      return;
    }
    if (previous.phase === "waiting") {
      guard(!entry || ("archive" in entry && entry.revision === revision));
      data.supplement = {
        revision,
        round: api.begin(data.seats.length, entry?.archive),
      } satisfies Session;
      return;
    }
    if (entry && "round" in entry) {
      // Under extra turns, the same seat can start another hand immediately.
      // A forced trim at the boundary never pays for the next hand.
      if (
        data.turn !== previous.turn ||
        local(data).credits !== local(previous).credits
      )
        delete entry.paid;
      for (const seat of local(data).removed)
        if (entry.round.live[seat]) entry.round = api.leave(entry.round, seat);
    }
  }
  function view(data: Data, seat: number) {
    if (data.phase === "waiting")
      return seat >= 0 ? { enabled: true } : undefined;
    if (local(data)?.edition !== "journal") return;
    const w = stage(data);
    if (!w) return seat >= 0 ? { enabled: true } : undefined;
    const summary = api.visible(w);
    const own = api.own(w, seat);
    const trimming = overflow(data);
    const free =
      !trimming && !w.prompt && !local(data).pending && data.turn === seat;
    const cost = free ? data.privateZones[seat].cards.indexOf(spec.ticket) : -1;
    const stamp = free && due(data, seat);
    const reprints = spec.revisit && cost >= 0 ? api.availableAgain(w) : [];
    const ticket = free && summary.completed < spec.exhibits.length ? cost : -1;
    // No unopened catalogue, future event, draw order or other seat's hand.
    const publicPart = {
      ...summary,
      waiting: trimming?.seat ?? summary.waiting,
      trimming,
      enabled: true,
      badges: summary.badges.map((b) => ({ ...b, power: powers.get(b.id) })),
    };
    if (seat < 0) return publicPart;
    return {
      ...publicPart,
      ticket,
      cost: spec.ticket,
      needsStamp: stamp || undefined,
      reprints: reprints.length
        ? {
            index: cost,
            choices: reprints.map((id) => ({ id, power: powers.get(id) })),
          }
        : undefined,
      canDrawTail: free && !stamp && held(w, seat, "harbor"),
      bottom: held(w, seat, "lens") ? local(data).pile.at(-1) : undefined,
      own:
        trimming?.seat === seat
          ? { trim: trimming.count }
          : own?.choices
            ? {
                ...own,
                choices: own.choices.map((c) => ({
                  ...c,
                  power: powers.get(c.id),
                })),
              }
            : own,
    };
  }
  function submit(data: Data, seat: number, input: unknown) {
    const entry = session(data);
    guard(entry && "round" in entry && active(data), "本场没有可用的工作坊");
    const w = entry.round;
    const trimming = overflow(data);
    if (trimming) {
      guard(
        trimming.seat === seat && single(input, "trim"),
        "请先由超额玩家整理手牌",
      );
      journalDiscard(
        data,
        seat,
        (input as { trim: unknown }).trim,
        trimming.count,
      );
      return;
    }
    guard(
      data.turn === seat && !local(data).pending && w.live[seat],
      "请等待你的操作时机",
    );
    if (w.prompt) {
      entry.round = api.submit(w, seat, input);
      local(data).event = entry.round.prompt
        ? "等待持有者确认展签"
        : "展签已生效";
      return;
    }
    if (single(input, "stamp")) {
      guard(due(data, seat), "本手不必弃牌");
      journalDiscard(data, seat, [(input as { stamp: unknown }).stamp], 1);
      entry.paid = seat;
      return;
    }
    // Authenticate the physical ticket before looking up any private choices.
    // journalAction checks again at the actual debit in this same transaction.
    const proveTicket = (index: unknown) =>
      guard(
        typeof index === "number" &&
          Number.isSafeInteger(index) &&
          index >= 0 &&
          data.privateZones[seat].cards[index] === spec.ticket,
        "手牌无效",
      );
    if (single(input, "revisit")) {
      const item = (input as { revisit: unknown }).revisit;
      guard(
        spec.revisit &&
          item &&
          typeof item === "object" &&
          !Array.isArray(item) &&
          Object.keys(item).length === 3 &&
          ["id", "to", "index"].every((k) => Object.hasOwn(item, k)),
        "复展申请无效",
      );
      const { id, to, index } = item as Record<string, unknown>;
      proveTicket(index);
      const placed = api.revisit(w, seat, id, to);
      journalAction(data, seat, { index, card: spec.ticket });
      if (metered) entry.paid = seat;
      entry.round = placed;
      local(data).event = "旧作已复展";
      return;
    }
    if (single(input, "redeem")) {
      const index = (input as { redeem: unknown }).redeem;
      proveTicket(index);
      const approved = api.grant(w, seat);
      journalAction(data, seat, { index, card: spec.ticket });
      if (metered) entry.paid = seat;
      entry.round = approved;
      return;
    }
    guard(
      single(input, "tail") &&
        (input as { tail: unknown }).tail === true &&
        !due(data, seat) &&
        held(w, seat, "harbor"),
      "没有相应选择权",
    );
    journalAction(data, seat, "drawTail");
  }
  return {
    validate,
    sync,
    carry,
    submit,
    view,
    beforeAct,
    waitingSeat: (data) => overflow(data)?.seat ?? stage(data)?.prompt?.seat,
    locked: (data) => !!stage(data)?.prompt || !!overflow(data),
  };
}
