// Site wiring for the loopback-only development preview. No production
// registration unless main opts in; no sealed variant or arbitrary deck loading.
import { randomInt } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import {
  type TableData,
  type TableRules,
  PrivateTable,
  privateTableParty,
} from "./private-table.ts";
import { partyOwnsRoom, partyOwnsSeat } from "./token-room-lifecycle.ts";
import { ekClock, ekDefaultMove, type Clock, type TableInfo } from "./ek-assist.ts";
import {
  barkingConfig,
  duelConfig,
  goodEvilConfig,
  originalConfig,
  originalImplodingConfig,
  party120Config,
  party122AttackConfig,
  partySlapConfig,
  recipeConfig,
  revivalConfig,
  responseAuthor,
  selectedEditionRules,
  streakingConfig,
  thresholdWaitingSeat,
  zombieConfig,
} from "../../../packages/threshold/src/engine.ts";

import {
  allowsDoubleRisk,
  allowsSeats,
  allowsShort,
  isHistoricalParty,
  isSourcedSlap,
  siteEditions,
} from "../../../packages/threshold/src/site-editions.ts";
import {
  siteRecipeSave,
} from "../../../packages/threshold/src/site-recipes.ts";
import {
  isReleaseEdition, releaseRecipeStock, releaseRecipeSave,
} from "../../../packages/threshold/src/site-release.ts";

const game = "ek";
const limits = { min: 2, max: 10 };
const base = selectedEditionRules();
type Hand = ReturnType<typeof base.deal>["privateZones"][number];
type Input = {
  code?: unknown;
  token?: unknown;
  name?: unknown;
  version?: unknown;
  command?: unknown;
  requestId?: unknown;
  watch?: unknown;
};
type Binding = { code: string; token?: string; disconnect: () => void };
type Disk = { savedAt: number; table: TableData<Hand> };
function need(condition: unknown, note: string): asserts condition {
  if (!condition) throw Error(note);
}
const roomCode = (x: unknown) =>
  typeof x === "string" ? x.trim().toUpperCase() : "";
function plain(x: unknown): x is Record<string, unknown> {
  return x !== null && typeof x === "object" && !Array.isArray(x);
}
const getName = (x: unknown) => {
  need(typeof x === "string", "请填写昵称");
  const name = [...x.trim()].slice(0, 12).join("");
  need(name.length > 0, "请填写昵称");
  return name;
};
function allowedSave(d: TableData<Hand>) {
  if (d.phase === "waiting") return d.internal === undefined;
  const stock = d.internal as
    | {
        edition?: string;
        sealTrial?: number;
        deckCheckKey?: string;
        crossId?: string;
        recipe?: unknown;
      }
    | undefined;
  return (
    !!stock &&
    isReleaseEdition(stock.edition) &&
    allowsSeats(stock.edition, d.seats.length) &&
    stock.sealTrial === undefined &&
    stock.deckCheckKey === undefined &&
    stock.crossId === undefined &&
    (stock.edition === "recipe"
      ? releaseRecipeSave(stock.recipe, d.seats.length)
      : stock.recipe === undefined)
  );
}
export function ekRules(): TableRules<Hand> {
  return {
    ...base,
    waitingSeat: thresholdWaitingSeat,
    publicInfo(x, viewer) {
      const d = x.internal as {
        edition: string;
        recipe?: unknown;
        pending?: {
          type: string;
          play?: { actor: number; kind: string; target?: number };
          order?: number[];
          blocked?: boolean;
        };
      };
      const n = x.privateZones.length;
      const profile =
        d.edition === "recipe" && siteRecipeSave(d.recipe, n)
          ? recipeConfig(n, d.recipe.id)
          : isSourcedSlap(d.edition)
            ? partySlapConfig(d.edition, x.privateZones.length)
            : d.edition === "party122Attack"
              ? party122AttackConfig(x.privateZones.length)
              : d.edition === "duel"
                ? duelConfig
                : d.edition === "party120"
                  ? party120Config(x.privateZones.length)
                  : d.edition === "imploding"
                    ? originalImplodingConfig
                    : d.edition === "streaking"
                      ? streakingConfig
                      : d.edition === "barking"
                        ? barkingConfig
                        : d.edition === "zombie"
                          ? zombieConfig(n)
                          : d.edition === "fourth"
                            ? revivalConfig("fourth", n)
                            : d.edition === "goodEvil"
                              ? goodEvilConfig
                              : originalConfig;
      const p = d.pending;
      // Only static inventory types and an already played public action.
      // Do not look at the draw pile or anybody's live hand.
      return {
        ...(base.publicInfo!(x, viewer) as object),
        catalog: [
          ...Object.entries(profile.copies)
            .filter(([, count]) => count > 0)
            .map(([card]) => card),
          ...(profile.hazardsPerSeat(n) > 0 &&
          (d.edition !== "imploding" ||
            n > 2 ||
            (x.internal as { dualRisk?: boolean }).dualRisk)
            ? ["hazard"]
            : []),
          ...(profile.imploding ? ["implodeDown"] : []),
          ...(d.edition === "goodEvil" ? ["god"] : []),
        ],
        reply:
          p?.type === "response" && p.play
            ? {
                actor: p.play.actor,
                lastActor: responseAuthor(x),
                kind: p.play.kind,
                target: p.play.target,
                blocked: !!p.blocked,
              }
            : undefined,
      };
    },
    canAct(x, actor, input) {
      if (
        isHistoricalParty((x.internal as { edition?: string }).edition) &&
        plain(input) &&
        input.op === "block" &&
        responseAuthor(x) === actor
      )
        return false;
      if (
        (x.internal as { edition?: string }).edition === "streaking" &&
        x.privateZones[actor]?.blind &&
        plain(input) &&
        input.op === "block"
      )
        return false;
      return base.canAct!(x, actor, input);
    },
    deal(n, raw) {
      need(
        plain(raw) &&
          Object.keys(raw).every((k) =>
            ["edition", "starter", "short", "dualRisk", "recipe"].includes(k),
          ) &&
          isReleaseEdition(raw.edition),
        "这个版本暂不开放",
      );
      const { edition, starter, short, dualRisk, recipe } = raw;
      const { title, min, max } = siteEditions[edition];
      need(
        allowsSeats(edition, n),
        min === max
          ? title + "需要 " + min + " 人"
          : title + "需要 " + min + "–" + max + " 人",
      );
      need(
        short === undefined ||
          (typeof short === "boolean" && (!short || allowsShort(edition, n))),
        "此版本或人数不能选短局",
      );
      need(
        dualRisk === undefined ||
          (typeof dualRisk === "boolean" &&
            (!dualRisk || allowsDoubleRisk(edition, n))),
        "双炸弹猫只适用于内爆扩展双人局",
      );
      need(!short || !dualRisk, "短局和双炸弹猫暂不能同时选");
      need(
        edition === "recipe"
          ? releaseRecipeStock(recipe, n)
          : recipe === undefined,
        "该人数不适用此配方，或未选择已核证配方",
      );
      return base.deal(n, { edition, starter, short, dualRisk, recipe });
    },
  };
}

/** A waiting or finished table with nobody online is closed after this. */
export const ABANDONED_MS = 30 * 60_000;
export function attachEkPreview(
  io: Server,
  directory: string,
  config: {
    maxRooms: number;
    idleMs: number;
    parentFor: (code: string) => string | undefined;
  },
) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const rooms = new Map<string, PrivateTable<Hand>>();
  const touched = new Map<string, number>();
  const created = new Map<
    string,
    { code: string; name: string; token: string; at: number }
  >();
  const tableRules = ekRules();
  const clocks = new Map<string, Clock>();
  const attempted = new Map<string, { key: string; seat: number; version: number }>();
  function timing(r: PrivateTable<Hand>, now: number) {
    if (r.phase !== "playing" || (r.party && !partyOwnsRoom(io, game, r.code))) {
      clocks.delete(r.code);
      return undefined;
    }
    const current = r.view();
    const info = current.info as TableInfo | null;
    if (!info || info.actionSeat === null) return;
    const clock = ekClock({
      match: current.match, revision: r.gameRevision,
      info, staffed: r.onlineHumans > 0, bot: !!current.seats[info.actionSeat]?.bot,
    }, clocks.get(r.code), now);
    if (clock) clocks.set(r.code, clock);
    return clock;
  }
  function snapshot(r: PrivateTable<Hand>, token?: string) {
    const now = Date.now(), clock = timing(r, now);
    return {
      ...r.view(token),
      ...(clock ? { timing: { kind: clock.kind, seat: clock.seat, deadline: clock.ends,
        left: clock.left, serverAt: now } } : {}),
    };
  }
  function settleDue(r: PrivateTable<Hand>, now: number) {
    let changed = false;
    // All still-pending passes at one deadline are a single scheduler sweep.
    // An actual counter opens a new, full window rather than spending this one.
    for (let pass = 0; pass <= limits.max; pass++) {
      const clock = timing(r, now);
      if (!clock || clock.ends === null) break;
      const expiring = now >= clock.ends;
      if (!expiring && (clock.botAt === null || now < clock.botAt)) break;
      const publicView = r.view();
      const bot = publicView.seats[clock.seat]?.bot === true;
      const tries = attempted.get(r.code);
      const prior = tries?.key === clock.key && tries?.seat === clock.seat && tries?.version === r.version;
      // Allow one ordinary bot consideration per public action. A refusal to
      // counter leaves the same fixed timer as on every other seat.
      if (prior && !expiring) break;
      const own = r.automationView(clock.seat);
      if (!own.privateZone) break;
      const info = own.info as TableInfo;
      const choose = (source: "bot" | "timeout") => ekDefaultMove(info, own.privateZone!, source, n => randomInt(n));
      const move = choose(bot && !(expiring && clock.kind === "response") ? "bot" : "timeout");
      attempted.set(r.code, { key: clock.key, seat: clock.seat, version: r.version });
      if (!move) break;
      try {
        r.automationAct(r.version, clock.seat, bot ? "bot" : "timeout", move);
      } catch (e) {
        // 个别版本不收人机想出的牌：改走一定合法的默认动作，不让整桌等它。
        const safe = bot ? choose("timeout") : null;
        if (!safe) throw e;
        r.automationAct(r.version, clock.seat, "bot", safe);
      }
      changed = true;
    }
    return changed;
  }
  const binding = (s: Socket) => s.data.ek as Binding | undefined;
  const codeChannel = (code: string) => game + ":" + code;
  function detach(s: Socket, expected?: string) {
    const old = binding(s);
    if (!old || (expected && old.code !== expected)) return;
    delete s.data.ek;
    old.disconnect();
    void s.leave(codeChannel(old.code));
    return rooms.get(old.code);
  }
  function entitled(r: PrivateTable<Hand>, token?: string) {
    if (r.party && !partyOwnsRoom(io, game, r.code)) return false;
    if (!token) return true;
    const seat = r.seat(token);
    return (
      seat >= 0 &&
      (!r.party ||
        partyOwnsSeat(io, game, r.code, r.view().seats[seat].id, token))
    );
  }
  function publish(r: PrivateTable<Hand>) {
    timing(r, Date.now());
    for (const id of io.sockets.adapter.rooms.get(codeChannel(r.code)) ?? []) {
      const s = io.sockets.sockets.get(id);
      if (!s) continue;
      const b = binding(s);
      if (!b || b.code !== r.code) continue;
      if (entitled(r, b.token)) {
        s.emit("ek:view", snapshot(r, b.token));
      } else {
        detach(s, r.code);
        s.emit("ek:detached", {
          code: r.code,
          reason: "该座位或游戏子桌已关闭",
        });
      }
    }
  }
  function drop(r: PrivateTable<Hand>) {
    rmSync(join(directory, r.code + ".json"), { force: true });
    rooms.delete(r.code);
    touched.delete(r.code);
    clocks.delete(r.code);
    attempted.delete(r.code);
    for (const id of io.sockets.adapter.rooms.get(codeChannel(r.code)) ?? []) {
      const s = io.sockets.sockets.get(id);
      if (!s || binding(s)?.code !== r.code) continue;
      detach(s, r.code);
      s.emit("room:dissolved:ek", { code: r.code });
    }
  }
  function build(code: string, party: boolean, data?: Disk) {
    const file = join(directory, code + ".json");
    const r = new PrivateTable(
      code,
      party,
      limits,
      tableRules,
      (table) => {
        const savedAt = Date.now();
        try {
          writeFileSync(file + ".tmp", JSON.stringify({ savedAt, table }), {
            mode: 0o600,
          });
          renameSync(file + ".tmp", file);
        } catch {
          throw Error("暂未保存，牌桌操作没有生效");
        }
        touched.set(code, savedAt);
      },
      data?.table,
      undefined,
      true,
    );
    if (data) for (const seat of data.table.seats) r.view(seat.token);
    touched.set(code, data?.savedAt ?? Date.now());
    rooms.set(code, r);
    return r;
  }
  // Nobody online: a table still in play keeps its seats for the full idle
  // period, but a waiting or finished one is only an abandoned lobby.
  const idleLimit = (r: PrivateTable<Hand>) =>
    r.phase === "playing" ? config.idleMs : Math.min(config.idleMs, ABANDONED_MS);
  const disposable = (id: string, r: PrivateTable<Hand>) =>
    r.onlineHumans === 0 && (!r.party || !partyOwnsRoom(io, game, id));
  function create(party: boolean) {
    if (rooms.size >= config.maxRooms) {
      // 满房也不能提前丢掉暂离保座的牌局；进行中桌到期后由定时器清理。
      let oldest: PrivateTable<Hand> | undefined;
      for (const [id, r] of rooms)
        if (r.phase !== "playing" && disposable(id, r) &&
            (!oldest || (touched.get(id) ?? 0) < (touched.get(oldest.code) ?? 0)))
          oldest = r;
      if (oldest) drop(oldest);
    }
    need(rooms.size < config.maxRooms, "房间已满，请稍后再开");
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code: string;
    do {
      code = Array.from(
        { length: 4 },
        () => alphabet[randomInt(alphabet.length)],
      ).join("");
    } while (
      rooms.has(code) ||
      config.parentFor(code) ||
      existsSync(join(directory, code + ".json"))
    );
    return build(code, party);
  }
  const adapter = privateTableParty(
    game,
    limits,
    rooms,
    () => create(true),
    drop,
    publish,
    true,
  );
  function room(code: unknown) {
    const r = rooms.get(roomCode(code));
    need(r && (!r.party || partyOwnsRoom(io, game, r.code)), "房间不存在");
    return r;
  }
  function attach(s: Socket, r: PrivateTable<Hand>, token?: string) {
    need(entitled(r, token), "座位凭证无效");
    const old = binding(s);
    if (old?.code === r.code && old.token === token)
      return { code: r.code, token, snapshot: snapshot(r, token) };
    const leaving = detach(s);
    if (leaving && leaving !== r) publish(leaving);
    s.data.ek = {
      code: r.code,
      token,
      disconnect: token ? r.connect(token) : () => {},
    };
    void s.join(codeChannel(r.code));
    publish(r);
    return { code: r.code, token, snapshot: snapshot(r, token) };
  }
  function attached(s: Socket, code: unknown, requireSeat: boolean) {
    const b = binding(s);
    need(
      b &&
        (code === undefined || b.code === roomCode(code)) &&
        (!requireSeat || b.token),
      "请重新进房或坐回原座",
    );
    const r = room(b.code);
    need(entitled(r, b.token), "原座位已关闭");
    return { r, b };
  }
  let loaded = false;
  function restore() {
    need(!loaded, "开发桌已完成恢复");
    loaded = true;
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (!entry.isFile() || !/^[A-HJ-NP-Z2-9]{4}\.json$/.test(entry.name))
        continue;
      try {
        const file = join(directory, entry.name),
          code = entry.name.slice(0, -5);
        if (statSync(file).size > 2_000_000) continue;
        const d = JSON.parse(readFileSync(file, "utf8")) as Disk;
        if (
          !Number.isSafeInteger(d.savedAt) ||
          d.savedAt < 0 ||
          d.table?.code !== code ||
          !d.table.seats?.length ||
          !allowedSave(d.table) ||
          (d.table.party
            ? !partyOwnsRoom(io, game, code)
            : Date.now() - d.savedAt >
              (d.table.phase === "playing" ? config.idleMs : Math.min(config.idleMs, ABANDONED_MS)))
        )
          continue;
        build(code, d.table.party, d);
      } catch {
        /* Invalid files are never opened as rooms. */
      }
    }
  }
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [id, r] of rooms) {
      try {
        if (r.party && !partyOwnsRoom(io, game, id)) publish(r);
        if (disposable(id, r) && now - (touched.get(id) ?? now) >= idleLimit(r))
          drop(r);
        else if (r.sweepOrdinaryHost(now)) publish(r);
      } catch {
        /* A failed store leaves the committed version in force. */
      }
    }
    for (const [id, a] of created)
      if (a.at + 15 * 60_000 < now || !rooms.has(a.code)) created.delete(id);
  }, 1000);
  timer.unref();
  const gameplay = setInterval(() => {
    const now = Date.now();
    for (const r of rooms.values()) {
      if (r.phase !== "playing") continue;
      try {
        if (settleDue(r, now)) publish(r);
      } catch {
        // A transient save failure never commits the held action. The live
        // timer may try the still-legal default again on a later tick.
      }
    }
  }, 250);
  gameplay.unref();

  io.on("connection", (s) => {
    const handle = (name: string, callback: (p: Input) => object) =>
      s.on(name, (p, ack) => {
        if (typeof ack !== "function") return;
        try {
          ack({ ok: true, ...callback(plain(p) ? p : {}) });
        } catch (e) {
          ack({
            ok: false,
            error: e instanceof Error ? e.message : "牌桌操作失败",
          });
        }
      });
    handle("ek:create", (p) => {
      const name = getName(p.name);
      const id = p.requestId;
      need(
        typeof id === "string" && /^[a-f0-9]{48}$/.test(id),
        "请重新点击创建房间",
      );
      const existing = created.get(id);
      if (existing) {
        const r = room(existing.code);
        need(
          name === existing.name && r.seat(existing.token) >= 0,
          "这个开房请求已失效",
        );
        return attach(s, r, existing.token);
      }
      const r = create(false);
      try {
        const token = r.claim(name).token;
        created.set(id, { code: r.code, name, token, at: Date.now() });
        return attach(s, r, token);
      } catch (e) {
        drop(r);
        throw e;
      }
    });
    handle("ek:join", (p) => {
      const r = room(p.code);
      const token =
        typeof p.token === "string" && p.token ? p.token : undefined;
      if (r.party && !token && p.watch !== true) {
        const parent = config.parentFor(r.code);
        need(parent, "游戏子桌已关闭");
        return { parent };
      }
      return attach(s, r, token);
    });
    handle("ek:claim", (p) => {
      const { r } = attached(s, p.code, false);
      need(!r.party, "请在原房间入座");
      need(!binding(s)?.token, "已在这个座位");
      return attach(s, r, r.claim(getName(p.name)).token);
    });
    handle("room:version:ek", (p) => {
      const { r } = attached(s, p.code, false);
      return { version: r.version };
    });
    handle("ek:act", (p) => {
      const { r, b } = attached(s, p.code, true);
      need(plain(p.command) && p.command.type !== "LEAVE", "请按当前牌桌操作");
      need(typeof p.version === "number", "请重新核对牌桌");
      if (p.command.type === "ACT" && settleDue(r, Date.now())) publish(r);
      r.dispatch(b.token!, p.version, p.command);
      publish(r);
      return { snapshot: snapshot(r, b.token) };
    });
    handle("ek:leave", (p) => {
      const { r, b } = attached(s, p.code, false);
      need(!r.party, "请用房间顶栏返回");
      const preserved = !!b.token && r.phase !== "waiting";
      if (b.token && !preserved) {
        need(typeof p.version === "number", "请重新核对牌桌");
        r.dispatch(b.token, p.version, { type: "LEAVE" });
      }
      detach(s, r.code);
      if (r.size) publish(r);
      else drop(r);
      return { preserved };
    });
    handle("room:dissolve:ek", (p) => {
      const { r, b } = attached(s, p.code, true);
      need(
        r.normalOwner(b.token, p.version ?? r.version),
        "只有普通房房主可确认解散",
      );
      drop(r);
      return {};
    });
    s.on("disconnect", () => {
      const r = detach(s);
      if (r) publish(r);
    });
  });
  return {
    adapter,
    restore,
    rooms,
    locate(code: string, token: string | null) {
      const r = rooms.get(code);
      return (
        !!r &&
        !r.party &&
        r.phase !== "finished" &&
        (!token || r.seat(token) >= 0)
      );
    },
    findOrdinary(code: string) {
      const r = rooms.get(code);
      return !!r && !r.party;
    },
  };
}
