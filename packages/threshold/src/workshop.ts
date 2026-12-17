// Private, server-side progression component. No preset, room registration,
// turn, deck, winner, or client-settable source of permissions lives here.
import { createHash, randomInt } from "node:crypto";

export type Item = {
  id: string;
  effect: "badge" | "move" | "orbit" | "share";
};
export type Exhibit = {
  needs: number[]; // indices of earlier exhibits; prerequisites, not grants
  items: Item[];
  retire?: string[]; // preexisting entries withdrawn on acquisition
};
export type Collection = {
  revision: string;
  history: number[];
};
export type Workshop = {
  collection: Collection;
  start: number;
  live: boolean[];
  used: string[];
  // At most one fresh placement per archived badge this round. This never
  // carries its former owner and is separate from unlocking a new exhibit.
  revisited?: string[];
  badges: { id: string; seat: number }[];
  prompt: null | { seat: number; doors: number[]; door?: number };
};

function guard(condition: unknown, message = "记录不完整"): asserts condition {
  if (!condition) throw Error(message);
}
const index = (n: unknown, size: number): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n < size;
const unique = (keys: readonly unknown[]) => new Set(keys).size === keys.length;
const shape = (cmd: object, ...keys: string[]) =>
  Object.keys(cmd).length === keys.length &&
  keys.every((k) => Object.hasOwn(cmd, k));
const active = (s: Workshop, seat: unknown): seat is number =>
  index(seat, s.live.length) && s.live[seat];

// An application builds one immutable catalogue from trusted local content.
// The digest prevents silently rebinding a save to a reordered catalogue.
// It is not client authentication. Snapshots and collections stay server-side.
export function createWorkshop(source: readonly Exhibit[]) {
  const catalog = structuredClone(source);
  guard(catalog.length > 0);
  const revision = createHash("sha256")
    .update(JSON.stringify(catalog))
    .digest("hex");
  const origin = new Map<string, number>();
  const withdrawn = new Set<string>();
  const ancestors: Set<number>[] = [];
  catalog.forEach(({ needs, items, retire = [] }, i) => {
    guard(unique(needs) && needs.every((n) => index(n, i)));
    ancestors[i] = new Set(needs.flatMap((n) => [n, ...ancestors[n]]));
    for (const id of retire) {
      guard(ancestors[i].has(origin.get(id)!) && !withdrawn.has(id));
      withdrawn.add(id);
    }
    guard(items.length > 0);
    for (const { id, effect } of items) {
      guard(typeof id === "string" && id.trim() && !origin.has(id));
      guard(["badge", "orbit", "move", "share"].includes(effect));
      origin.set(id, i);
    }
  });
  function ready(history: number[]) {
    const seen = new Set(history);
    return catalog.flatMap(({ needs }, i) =>
      !seen.has(i) && needs.every((j) => seen.has(j)) ? [i] : [],
    );
  }
  function inventory(collection: Collection) {
    guard(
      collection.revision === revision && Array.isArray(collection.history),
    );
    const seen = new Set<number>();
    const available = new Set<string>();
    for (const id of collection.history) {
      guard(index(id, catalog.length) && !seen.has(id));
      const row = catalog[id];
      guard(row.needs.every((n) => seen.has(n)));
      row.items.forEach((item) => available.add(item.id));
      row.retire?.forEach((key) => available.delete(key));
      seen.add(id);
    }
    return [...available];
  }
  function previousBadges(s: Workshop) {
    const history = s.collection.history.slice(0, s.start);
    return inventory({ revision, history }).filter((id) =>
      catalog[origin.get(id)!].items.some(
        (i) => i.id === id && i.effect === "badge",
      ),
    );
  }
  function validate(s: Workshop) {
    const allowed = new Set(inventory(s.collection));
    const history = s.collection.history;
    guard(
      Array.isArray(s.live) &&
        s.live.length >= 2 &&
        s.live.length <= 64 &&
        s.live.some(Boolean) &&
        s.live.every((v) => typeof v === "boolean"),
    );
    guard(
      index(s.start, history.length + 1) &&
        Array.isArray(s.used) &&
        s.used.length === history.length - s.start,
    );
    const markers = new Set<string>();
    if (s.revisited !== undefined) {
      const previous = new Set(previousBadges(s));
      guard(Array.isArray(s.revisited) && unique(s.revisited));
      for (const id of s.revisited) {
        guard(previous.has(id));
        if (allowed.has(id)) markers.add(id);
      }
    }
    s.used.forEach((key, i) => {
      const selected = catalog[history[s.start + i]].items.find(
        (v) => v.id === key,
      );
      guard(selected);
      if (selected.effect === "badge" && allowed.has(key)) markers.add(key);
    });
    guard(
      Array.isArray(s.badges) &&
        unique(s.badges.map((x) => x.id)) &&
        s.badges.every((b) => markers.has(b.id) && active(s, b.seat)),
    );
    if (s.prompt !== null) {
      const p = s.prompt;
      const eligible = ready(history);
      guard(
        active(s, p.seat) &&
          Array.isArray(p.doors) &&
          p.doors.length > 0 &&
          p.doors.length === eligible.length &&
          unique(p.doors) &&
          p.doors.every((n) => eligible.includes(n)) &&
          (p.door === undefined || p.doors.includes(p.door)),
      );
    }
  }
  function begin(count: number, previous?: Collection) {
    guard(Number.isSafeInteger(count) && count >= 2 && count <= 64);
    const collection = previous
      ? structuredClone(previous)
      : { revision, history: [] };
    const s: Workshop = {
      collection,
      start: collection.history.length,
      live: Array(count).fill(true),
      used: [],
      badges: [],
      prompt: null,
    };
    validate(s);
    return s;
  }
  // Only called upon a verified event by the server. A START or ACT message
  // cannot name a recipient or mint a permission using the submit interface.
  function grant(state: Workshop, seat: number) {
    validate(state);
    guard(state.prompt === null && active(state, seat), "当前无法授权");
    const doors = ready(state.collection.history);
    guard(doors.length, "已全部领取");
    for (let i = doors.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [doors[i], doors[j]] = [doors[j], doors[i]];
    }
    const s = structuredClone(state);
    s.prompt = { seat, doors };
    return s;
  }
  function own(s: Workshop, actor: number) {
    validate(s);
    const p = s.prompt;
    if (!p || p.seat !== actor) return null;
    return p.door === undefined
      ? { available: p.doors.length }
      : {
          // Refer to stable IDs after any retirement. Old array positions
          // could accidentally target a different badge on commit.
          badgeIds: s.badges
            .filter((b) => !catalog[p.door!].retire?.includes(b.id))
            .map((b) => b.id),
          choices: catalog[p.door].items.map(({ id, effect }) => ({
            id,
            effect,
          })),
        };
  }
  function visible(s: Workshop) {
    validate(s);
    return {
      completed: s.collection.history.length,
      badges: s.badges.map(({ id, seat }) => ({ id, seat })),
      waiting: s.prompt?.seat ?? null,
    };
  }
  // The selected entry takes effect in this transaction; unselected entries
  // are recorded separately, never routed through an effect handler.
  function submit(state: Workshop, actor: number, input: unknown) {
    validate(state);
    const s = structuredClone(state);
    const p = s.prompt;
    guard(p && p.seat === actor, "无领取资格");
    guard(
      input && typeof input === "object" && !Array.isArray(input),
      "选择无效",
    );
    const cmd = input as Record<string, unknown>;
    if (p.door === undefined) {
      guard(shape(cmd, "slot") && index(cmd.slot, p.doors.length), "入口无效");
      p.door = p.doors[cmd.slot];
      return s;
    }
    const row = catalog[p.door];
    guard(index(cmd.choice, row.items.length), "选择无效");
    const item = row.items[cmd.choice];
    s.collection.history.push(p.door);
    s.used.push(item.id);
    s.prompt = null;
    // Withdrawal is a catalogue-level event, independent of which item is used.
    s.badges = s.badges.filter((b) => !row.retire?.includes(b.id));
    const seats = s.live.flatMap((alive, i) => (alive ? [i] : []));
    switch (item.effect) {
      case "badge":
        guard(shape(cmd, "choice", "to") && active(s, cmd.to), "指定座位无效");
        s.badges.push({ id: item.id, seat: cmd.to });
        break;
      case "move": {
        if (!s.badges.length || seats.length === 1) {
          guard(shape(cmd, "choice"), "没有可移动的标记");
          break;
        }
        guard(
          shape(cmd, "choice", "badge", "to") &&
            active(s, cmd.to) &&
            typeof cmd.badge === "string",
          "标记或座位无效",
        );
        const mark = s.badges.find((b) => b.id === cmd.badge);
        guard(mark, "标记已不可用");
        guard(mark.seat !== cmd.to, "请改选其他座位");
        mark.seat = cmd.to;
        break;
      }
      case "orbit": {
        guard(
          shape(cmd, "choice", "direction") &&
            (cmd.direction === 1 || cmd.direction === -1),
          "方向无效",
        );
        for (const mark of s.badges)
          mark.seat =
            seats[
              (seats.indexOf(mark.seat) + cmd.direction + seats.length) %
                seats.length
            ];
        break;
      }
      case "share": {
        guard(
          shape(cmd, "choice", "seats", "badges") &&
            Array.isArray(cmd.badges) &&
            cmd.badges.length === s.badges.length &&
            unique(cmd.badges) &&
            Array.isArray(cmd.seats) &&
            cmd.seats.length === s.badges.length,
          "分配数量无效",
        );
        const seen = new Set<number>();
        const byId = new Map(s.badges.map((m) => [m.id, m]));
        for (let i = 0; i < s.badges.length; i++) {
          const mark = byId.get(cmd.badges[i]);
          guard(mark, "标记已不可用");
          const to: unknown = cmd.seats[i];
          guard(active(s, to) && !seen.has(to), "请先分完这一轮");
          seen.add(to);
          if (seen.size === seats.length) seen.clear();
          mark.seat = to;
        }
      }
    }
    validate(s);
    return s;
  }
  function availableAgain(s: Workshop) {
    validate(s);
    const allowed = new Set(inventory(s.collection));
    return previousBadges(s).filter(
      (id) => allowed.has(id) && !s.revisited?.includes(id),
    );
  }
  // Trusted caller checks the turn and consumes the actual ticket atomically.
  function revisit(state: Workshop, seat: number, id: unknown, to: unknown) {
    const eligible = availableAgain(state);
    guard(
      !state.prompt &&
        active(state, seat) &&
        active(state, to) &&
        typeof id === "string" &&
        eligible.includes(id),
      "该旧作本局不能再展",
    );
    const s = structuredClone(state);
    (s.revisited ??= []).push(id);
    s.badges.push({ id, seat: to });
    validate(s);
    return s;
  }
  function leave(state: Workshop, seat: number) {
    validate(state);
    guard(active(state, seat) && !state.prompt, "请先处理本次选择");
    const s = structuredClone(state);
    s.live[seat] = false;
    s.badges = s.badges.filter((m) => m.seat !== seat);
    validate(s);
    return s;
  }
  function finish(s: Workshop): Collection {
    validate(s);
    guard(!s.prompt, "请先处理本次选择");
    // Allowlist only. Never carry hands, connections, owners or current effects.
    return { revision, history: [...s.collection.history] };
  }
  function discarded(s: Workshop) {
    validate(s);
    return s.collection.history
      .slice(s.start)
      .flatMap((n, i) =>
        catalog[n].items
          .filter((item) => item.id !== s.used[i])
          .map((item) => item.id),
      );
  }
  return {
    begin,
    grant,
    own,
    visible,
    submit,
    finish,
    inventory,
    discarded,
    availableAgain,
    revisit,
    leave,
    validate,
  };
}
