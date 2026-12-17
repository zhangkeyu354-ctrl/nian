// Transport-independent table core. No registered game, deck or game rules.
import { randomBytes } from "node:crypto";
import type { PartyAdapter } from "./party.ts";

type Seat = { id: string; name: string; token: string; bot?: true };
export interface TableData<Private> {
  code: string;
  party: boolean;
  version: number;
  match: number;
  seats: Seat[];
  hostId: string | null;
  phase: "waiting" | "playing" | "finished";
  turn: number | null;
  privateZones: Private[];
  ranking: number[] | null;
  internal?: unknown;
  // A one-way, table-local record. No client supplies its value or the winner.
  firstWin?: "offered" | "saved" | "expired";
  // A direct party replay seats only the selected online members from the
  // last game. It never fills the leftover seats from the standby line.
  replayOnly?: true;
  // Private, opt-in local extension. No raw extension state in projections.
  supplement?: unknown;
  systemMove?: { seat: number; source: "bot" | "timeout" };
}
function check(ok: unknown, reason: string): asserts ok {
  if (!ok) throw Error(reason);
}
export type Limits = { min: number; max: number };
export type Position<P> = Pick<
  TableData<P>,
  "privateZones" | "turn" | "ranking" | "internal"
>;
export interface TableRules<P> {
  /** Trusted server callbacks only. Nothing from a client can initialize private state. */
  deal(count: number, options?: unknown): Position<P>;
  recordsFirstWin?(state: Position<P>): boolean;
  canAct?(state: Position<P>, actor: number, input?: unknown): boolean;
  /** Optional play-stage owner; engines that omit it retain turn-based waiting. */
  waitingSeat?(state: Position<P>): number | undefined;
  /** An authenticated recipient, or -1 for the public observer projection. */
  publicInfo?(state: Position<P>, viewer?: number): unknown;
  ownInfo?(state: Position<P>, seat: number): P;
  apply(state: Position<P>, actor: number, input: unknown): Position<P>;
}

export interface TableSupplement<P> {
  validate(data: TableData<P>): void;
  sync(data: TableData<P>, previous: Readonly<TableData<P>>): void;
  view(data: TableData<P>, seat: number): unknown;
  locked(data: TableData<P>): boolean;
  waitingSeat?(data: TableData<P>): number | undefined;
  // Runs on the same tentative copy as apply. Invalid moves and failed saves
  // cannot mark a cost paid on the committed table.
  beforeAct?(data: TableData<P>, seat: number, input: unknown): void;
  submit(data: TableData<P>, seat: number, input: unknown): void;
  carry(data: TableData<P>): unknown;
}

export class PrivateTable<P> {
  #data: TableData<P>;
  #connections = new Map<string, Set<symbol>>();
  #gameRevision = 0;
  #missingHost?: { id: string; since: number };
  readonly limits: Readonly<Limits>;
  constructor(
    code: string,
    party: boolean,
    limits: Limits,
    private readonly rules: TableRules<P>,
    private readonly persist: (snapshot: TableData<P>) => void,
    previous?: TableData<P>,
    private readonly supplement?: TableSupplement<P>,
    private readonly allowBots = false,
  ) {
    check(/^[A-HJ-NP-Z2-9]{4}$/.test(code), "房间号无效");
    check(
      Number.isSafeInteger(limits.min) &&
        limits.min >= 2 &&
        Number.isSafeInteger(limits.max) &&
        limits.max >= limits.min,
      "人数限制无效",
    );
    this.limits = Object.freeze({ ...limits });
    this.#data = previous
      ? structuredClone(previous)
      : {
          code,
          party,
          version: 0,
          match: 0,
          seats: [],
          hostId: null,
          phase: "waiting",
          turn: null,
          privateZones: [],
          ranking: null,
        };
    check(
      this.#data.code === code && this.#data.party === party,
      "存档与房间不符",
    );
    this.validate(this.#data);
    this.observeHost();
  }
  get code() {
    return this.#data.code;
  }
  get party() {
    return this.#data.party;
  }
  get phase() {
    return this.#data.phase;
  }
  get version() {
    return this.#data.version;
  }
  get gameRevision() {
    return this.#gameRevision;
  }
  get size() {
    return this.#data.seats.length;
  }
  get humanCount() {
    return this.#data.seats.filter(s => !s.bot).length;
  }
  get botCount() {
    return this.size - this.humanCount;
  }
  get onlineHumans() {
    return this.#data.seats.filter(s => !s.bot && this.#connections.has(s.id)).length;
  }
  get replayOnly() {
    return this.#data.replayOnly === true;
  }
  private validate(d: TableData<P>) {
    check(Array.isArray(d.seats) && typeof d.party === "boolean" &&
      Number.isSafeInteger(d.version) && d.version >= 0 &&
      Number.isSafeInteger(d.match) && d.match >= 0, "房间存档无效");
    check(d.replayOnly===undefined || (d.party && d.replayOnly===true), "派对接续标记无效");
    if (d.firstWin !== undefined) {
      check(!!this.rules.recordsFirstWin &&
        (d.firstWin === "saved" || d.firstWin === "expired" ||
          (d.firstWin === "offered" && d.phase === "finished" && this.rules.recordsFirstWin(d))),
        "首局记录无效");
    }
    check(this.supplement || d.supplement === undefined, "本存档缺少对应本地配置");
    this.supplement?.validate(d);
    const n = d.seats.length;
    check(
      n <= this.limits.max &&
        (n === 0 ? d.hostId === null : d.seats.some((s) => !s.bot && s.id === d.hostId)) &&
        d.seats.every((s, i) => s.bot === undefined ||
          (this.allowBots && s.bot === true && d.seats.slice(i + 1).every(next => next.bot))),
      "房主无效",
    );
    check(
      d.seats.every(
        (s) =>
          typeof s.name === "string" && s.name.trim().length > 0 &&
          typeof s.id === "string" &&
          s.id.length > 0 &&
          typeof s.token === "string" &&
          s.token.length > 0,
      ) &&
        new Set(d.seats.map((s) => s.id)).size === n &&
        new Set(d.seats.map((s) => s.token)).size === n,
      "座位凭证重复",
    );
    if (d.systemMove !== undefined) {
      check(this.allowBots && d.phase !== "waiting" &&
        Number.isInteger(d.systemMove.seat) && d.systemMove.seat >= 0 && d.systemMove.seat < n &&
        (d.systemMove.source === "bot") === !!d.seats[d.systemMove.seat].bot &&
        (d.systemMove.source === "bot" || d.systemMove.source === "timeout"), "系统动作记录无效");
    }
    check(Array.isArray(d.privateZones), "私有信息无效");
    if (d.phase === "waiting") {
      check(
        d.turn === null && d.ranking === null && d.privateZones.length === 0,
        "候场状态无效",
      );
      return;
    }
    check(
      n >= this.limits.min && d.privateZones.length === n,
      "私有信息与座位不符",
    );
    const valid = (i: unknown) =>
      typeof i === "number" && Number.isInteger(i) && i >= 0 && i < n;
    if (d.phase === "playing")
      check(d.ranking === null && valid(d.turn), "回合无效");
    else
      check(
        d.phase === "finished" &&
          d.turn === null &&
          Array.isArray(d.ranking) &&
          d.ranking.length === n &&
          new Set(d.ranking).size === n &&
          d.ranking.every(valid),
        "名次无效",
      );
  }
  private draft(fn: (d: TableData<P>) => void) {
    const next = structuredClone(this.#data);
    fn(next);
    this.supplement?.sync(next, this.#data);
    next.version++;
    this.validate(next);
    return next;
  }
  private install(next: TableData<P>) {
    this.#data = next;
    this.observeHost();
  }
  private commit(fn: (d: TableData<P>) => void) {
    const next = this.draft(fn);
    this.persist(structuredClone(next));
    this.install(next);
  }
  private observeHost(now = Date.now()) {
    const id = this.#data.hostId;
    if (this.party || !id || this.#connections.has(id)) this.#missingHost = undefined;
    else if (this.#missingHost?.id !== id) this.#missingHost = { id, since: now };
  }
  // Applies only to ordinary room administration. It never performs a move
  // or changes credentials, turn, ranking, hand, or existing player order.
  sweepOrdinaryHost(now = Date.now()) {
    this.observeHost(now);
    if (this.party || !this.#missingHost || now - this.#missingHost.since < 45_000) return false;
    const next = this.#data.seats.find(s => !s.bot && this.#connections.has(s.id));
    if (!next) return false;
    this.commit(d=>{ d.hostId = next.id; });
    return true;
  }
  normalOwner(token: unknown, version: unknown) {
    if (this.party || version !== this.version) return false;
    const i = this.seat(token), id = this.#data.seats[i]?.id;
    return !!id && id===this.#data.hostId && this.#connections.has(id);
  }
  private resetMatch(d: TableData<P>) {
    if (d.firstWin === "offered") d.firstWin = "expired";
    d.phase = "waiting";
    d.turn = null;
    d.privateZones = [];
    d.internal = undefined;
    d.ranking = null;
    d.systemMove = undefined;
  }
  private cutWaitingSeat(d: TableData<P>, id: string) {
    check(d.phase==="waiting" && d.seats.some(s=>s.id===id), "候场座位已变化");
    d.seats = d.seats.filter(s=>s.id!==id);
    if (d.hostId===id) {
      d.hostId = d.seats.find(s=>!s.bot && this.#connections.has(s.id))?.id ??
        d.seats.find(s=>!s.bot)?.id ?? null;
      if (!d.hostId) d.seats = [];
    }
  }
  // Parent and child both persist before the kicked seat is detached. The
  // caller runs a synchronous parent save between stage and commit.
  prepareWaitingPartyKick(id: string, token: string) {
    const previous = this.#data;
    check(this.party && previous.phase==="waiting" &&
      previous.seats[this.seat(token)]?.id===id, "派对候场座位无效");
    const next=this.draft(d=>this.cutWaitingSeat(d,id));
    this.persist(structuredClone(next));
    let staged=true;
    return {
      commit:()=>{
        if (!staged) return;
        staged=false;
        this.#connections.delete(id);
        this.install(next);
      },
      rollback:()=>{
        if (!staged) return;
        staged=false;
        this.persist(structuredClone(previous));
      },
    };
  }
  seat(token: unknown) {
    return typeof token === "string" && token.length > 0
      ? this.#data.seats.findIndex((s) => !s.bot && s.token === token)
      : -1;
  }
  claim(raw: string, replaceBotAtCapacity = false) {
    const name =
      typeof raw === "string"
        ? Array.from(raw.trim()).slice(0, 16).join("")
        : "";
    check(name, "请填写昵称");
    check(
      this.phase === "waiting" && (this.size < this.limits.max ||
        (replaceBotAtCapacity && this.allowBots && this.botCount > 0)),
      "不能加入当前牌桌",
    );
    check(!this.#data.seats.some((s) => s.name === name), "昵称重复");
    const playerId = randomBytes(12).toString("hex"),
      token = randomBytes(32).toString("base64url");
    this.commit((d) => {
      if (d.seats.length >= this.limits.max) {
        check(replaceBotAtCapacity && d.seats.at(-1)?.bot, "没有可让出的机器席");
        d.seats.pop();
      }
      const beforeBots = d.seats.findIndex(s => s.bot);
      d.seats.splice(beforeBots < 0 ? d.seats.length : beforeBots, 0, { name, id: playerId, token });
      d.hostId ??= playerId;
    });
    return { playerId, token };
  }
  private fillBots(d: TableData<P>, count: number) {
    check(this.allowBots && d.phase === "waiting" && d.seats.some(s => !s.bot) &&
      Number.isInteger(count) && count >= 1 && d.seats.length + count <= this.limits.max, "当前不能加入人机");
    for (let i = 0; i < count; i++) {
      let n = 1;
      while (d.seats.some(s => s.name === "人机" + n)) n++;
      d.seats.push({ name: "人机" + n, bot: true,
        id: "bot:" + randomBytes(12).toString("hex"), token: randomBytes(32).toString("base64url") });
    }
  }
  /** Only the parent factory can call this before issuing human credentials. */
  seedBots(count: number) {
    if (count) this.commit(d => this.fillBots(d, count));
  }
  /** Bind independently to each socket; an old tab closing cannot disconnect a new tab. */
  connect(token: string) {
    const i = this.seat(token);
    check(i >= 0, "凭证无效");
    const id = this.#data.seats[i].id,
      handle = Symbol();
    if (!this.#connections.has(id)) this.#connections.set(id, new Set());
    this.#connections.get(id)!.add(handle);
    this.observeHost();
    return () => {
      const group = this.#connections.get(id);
      group?.delete(handle);
      if (!group?.size) this.#connections.delete(id);
      this.observeHost();
    };
  }
  // Count connected seats, not sockets: opening another tab must never
  // satisfy the minimum or compensate for somebody who has gone offline.
  private startGate(d: TableData<P>, actor: number) {
    if (d.phase !== "waiting") return null;
    const minimum = this.limits.min;
    const online = d.seats.filter((s) => !s.bot && this.#connections.has(s.id)).length;
    const bots = d.seats.filter(s => s.bot).length;
    const absent = d.seats.length - online - bots;
    return {
      minimum,
      online,
      absent,
      ready:
        actor >= 0 &&
        d.seats[actor]?.id === d.hostId &&
        online >= 1 && online + bots >= minimum &&
        absent === 0,
    };
  }
  private waitingSeat(d: TableData<P>) {
    return this.supplement?.waitingSeat?.(d) ??
      (d.phase === "playing" ? this.rules.waitingSeat?.(d) : undefined) ?? d.turn;
  }
  private projection(me: number) {
    const d = this.#data, waiting = this.waitingSeat(d);
    return {
      code: d.code,
      phase: d.phase,
      version: d.version,
      match: d.match,
      party: d.party,
      seats: d.seats.map(({ id, name, bot }) => ({
        id,
        name,
        online: !!bot || this.#connections.has(id),
        ...(bot ? { bot } : {}),
      })),
      hostId: d.hostId,
      me,
      startGate: this.startGate(d, me),
      ...(this.supplement ? { supplement: structuredClone(this.supplement.view(d, me)) } : {}),
      turn: d.turn,
      waitingForReconnect:
        waiting !== null && !d.seats[waiting].bot && !this.#connections.has(d.seats[waiting].id),
      ...(d.systemMove ? { systemMove: { ...d.systemMove } } : {}),
      privateZone:
        me >= 0 && d.phase !== "waiting"
          ? structuredClone(this.rules.ownInfo ? this.rules.ownInfo(d, me) : d.privateZones[me])
          : null,
      ranking: d.ranking?.slice() ?? null,
      ...(me >= 0 && d.firstWin && (d.phase === "waiting" || this.rules.recordsFirstWin?.(d))
        ? { firstWin: { state: d.firstWin,
            maySave: d.firstWin === "offered" && d.ranking?.[0] === me } }
        : {}),
      info:
        d.phase === "waiting"
          ? null
          : structuredClone(this.rules.publicInfo?.(d, me) ?? null),
    };
  }
  view(token?: string) {
    return this.projection(this.seat(token));
  }
  /** Internal-only and same redaction as the seat would receive over a link. */
  automationView(i: number) {
    check(this.allowBots && this.phase === "playing" && this.onlineHumans > 0 &&
      i === this.waitingSeat(this.#data), "没有待处理的系统座位");
    return this.projection(i);
  }
  private applyMove(d: TableData<P>, i: number, input: unknown) {
    check(d.phase === "playing" &&
      (this.rules.canAct?.(d, i, input) ?? d.turn === i), "现在不能进行该操作");
    this.supplement?.beforeAct?.(d, i, input);
    return this.rules.apply({
      privateZones: d.privateZones, turn: d.turn, ranking: d.ranking, internal: d.internal,
    }, i, input);
  }
  private installPosition(d: TableData<P>, p: Position<P>) {
    d.privateZones = structuredClone(p.privateZones);
    d.turn = p.turn;
    d.ranking = structuredClone(p.ranking);
    d.internal = structuredClone(p.internal);
    d.phase = d.ranking === null ? "playing" : "finished";
    if (d.phase === "finished" && !d.firstWin && this.rules.recordsFirstWin?.(d)) {
      // Eligibility is not consent. Only an explicit, authenticated action saves it.
      d.firstWin = "offered";
    }
  }
  /** Server housekeeping; never exposed as an action or authenticated as another seat. */
  automationAct(version: number, i: number, source: "bot" | "timeout", input: unknown) {
    check(this.allowBots && version === this.version && this.phase === "playing" &&
      this.onlineHumans > 0 && i === this.waitingSeat(this.#data) &&
      (source === "bot") === !!this.#data.seats[i]?.bot && !this.supplement?.locked(this.#data),
      "系统动作已失效");
    this.commit(d => {
      this.installPosition(d, this.applyMove(d, i, input));
      d.systemMove = { seat: i, source };
    });
    this.#gameRevision++;
  }
  /** A fresh subroom can receive only the result of a trusted, completed predecessor. */
  resumeSeries(previous: PrivateTable<P>) {
    check(this.party && previous.party && this.size === 0 && this.phase === "waiting" &&
      !this.replayOnly && this.#data.firstWin === undefined && previous.phase === "finished", "不能转入首局记录");
    const mark = previous.#data.firstWin;
    this.commit((d) => {
      d.replayOnly = true;
      if (mark) d.firstWin = mark === "saved" ? "saved" : "expired";
      if (mark && previous.#data.supplement !== undefined) {
        check(this.supplement, "新桌未加载接续配置");
        d.supplement = this.supplement.carry(previous.#data);
      }
    });
  }
  syncPartyHost(id: string) {
    check(
      this.party && this.#data.seats.some((s) => !s.bot && s.id === id),
      "派对房主无效",
    );
    if (this.#data.hostId !== id)
      this.commit((d) => {
        d.hostId = id;
      });
  }
  dispatch(token: string, version: number, action: unknown) {
    const i = this.seat(token);
    check(
      i >= 0 && this.#connections.has(this.#data.seats[i].id),
      "请重新入座",
    );
    check(version === this.version, "牌桌已更新");
    check(
      action &&
        typeof action === "object" &&
        !Array.isArray(action) &&
        "type" in action,
      "操作无效",
    );
    if (action.type === "LEAVE" || action.type === "KICK_OFFLINE") {
      const leaving = action.type === "LEAVE";
      check(!this.party && this.phase!=="playing" && (!leaving || this.phase==="waiting"),
        "本局未回候场，请暂离并保留原位");
      const id = leaving ? this.#data.seats[i].id
        : "playerId" in action ? action.playerId : undefined;
      check(typeof id==="string" && this.#data.seats.some(s=>s.id===id), "目标座位已变化");
      check(leaving || (this.normalOwner(token,version) && id!==this.#data.seats[i].id &&
        this.#data.seats.some(s => s.id === id && !s.bot) && !this.#connections.has(id)), "仅房主可移除其他离线玩家");
      this.commit(d => {
        if (d.phase==="finished") this.resetMatch(d);
        this.cutWaitingSeat(d,id);
      });
      this.#connections.delete(id);
      return;
    }
    this.commit((d) => {
      const host = d.hostId === d.seats[i].id;
      if (action.type === "ADD_BOT" || action.type === "REMOVE_BOT") {
        check(this.allowBots && host && d.phase === "waiting", "只有真人房主可在开局前管理人机");
        if (action.type === "ADD_BOT") this.fillBots(d, 1);
        else {
          check("playerId" in action && d.seats.some(s => s.bot && s.id === action.playerId), "这个人机席位不存在");
          this.cutWaitingSeat(d, action.playerId as string);
        }
        return;
      }
      if (action.type === "TRANSFER") {
        check(
          host &&
            !d.party &&
            "playerId" in action &&
            action.playerId !== d.hostId &&
            d.seats.some(
              (s) => !s.bot && s.id === action.playerId && this.#connections.has(s.id),
            ),
          "无法转让房主",
        );
        d.hostId = action.playerId as string;
        return;
      }
      if (action.type === "SUPPLEMENT") {
        check(this.supplement && d.phase === "playing" &&
          Object.keys(action).length === 2 && Object.hasOwn(action,"type") &&
          "input" in action && Object.hasOwn(action,"input"), "没有可用的附加操作");
        this.supplement.submit(d, i, action.input);
        if (d.ranking !== null) d.phase = "finished";
        return;
      }
      check(!this.supplement?.locked(d), "请先完成当前选择");
      if (action.type === "SAVE_FIRST_WIN") {
        check(Object.keys(action).length === 1 && Object.hasOwn(action, "type") &&
          d.phase === "finished" && d.firstWin === "offered" &&
          d.ranking?.[0] === i && this.rules.recordsFirstWin?.(d),
          "只有首局胜者可在本局结束后登记一次");
        d.firstWin = "saved";
        return;
      }
      if (action.type === "REMATCH") {
        check(host && !d.party && d.phase === "finished", "无法重开");
        this.resetMatch(d);
        return;
      }
      let position: Position<P>;
      if (action.type === "START") {
        check(this.startGate(d, i)?.ready, "开局条件不足");
        position = this.rules.deal(
          d.seats.length,
          "options" in action ? action.options : undefined,
        );
        d.match++;
      } else {
        check(action.type === "ACT" && "input" in action, "牌桌当前不接受该操作");
        position = this.applyMove(d, i, action.input);
      }
      this.installPosition(d, position);
      d.systemMove = undefined;
    });
    if (action.type === "ACT" || action.type === "START") this.#gameRevision++;
  }
}

/** Not registered by default. Caller owns storage, code allocation and socket binding. */
export function privateTableParty<P>(
  game: string,
  limits: Limits,
  rooms: Map<string, PrivateTable<P>>,
  create: () => PrivateTable<P>,
  drop: (room: PrivateTable<P>) => void,
  publish: (room: PrivateTable<P>) => void,
  allowBots = false,
): PartyAdapter {
  // replaySettings and start are called synchronously in this process by the
  // parent party. A serialized lookalike from a client cannot serve as proof.
  const series = new WeakMap<object, PrivateTable<P>>();
  function owned(code: string) {
    const room = rooms.get(code);
    return room?.party ? room : undefined;
  }
  return {
    game,
    ...limits,
    bots: allowBots,
    replaySettings(code) {
      const previous = owned(code);
      if (!previous || previous.phase !== "finished") return;
      const proof = Object.freeze({});
      series.set(proof, previous);
      return proof;
    },
    start(members, opts) {
      check(
        Number.isInteger(opts.addBots) && opts.addBots >= 0 && (allowBots || !opts.addBots) &&
          members.length > 0 &&
          members.length + opts.addBots <= limits.max &&
          (opts.short || members.length + opts.addBots >= limits.min),
        "人数不符",
      );
      const room = create();
      try {
        check(
          room.party &&
            room.size === 0 &&
            room.limits.min === limits.min &&
            room.limits.max === limits.max,
          "派对配置错误",
        );
        let botCount = opts.addBots;
        if (opts.settings && typeof opts.settings === "object") {
          const previous = series.get(opts.settings);
          if (previous) {
            series.delete(opts.settings);
            check(owned(previous.code) === previous, "上一桌已关闭");
            room.resumeSeries(previous);
            botCount = Math.min(limits.max - members.length, Math.max(botCount, previous.botCount));
          }
        }
        const seats = members.map((m) => room.claim(m.name));
        room.seedBots(botCount);
        // The current party host can be waiting outside these selected seats.
        // In that case child administration starts with its first real seat.
        if (opts.hostIndex !== undefined && opts.hostIndex!==-1) {
          check(
            Number.isInteger(opts.hostIndex) && seats[opts.hostIndex],
            "房主座位无效",
          );
          room.syncPartyHost(seats[opts.hostIndex].playerId);
        }
        return { code: room.code, seats };
      } catch (e) {
        drop(room);
        throw e;
      }
    },
    join(code, name) {
      const room = owned(code);
      if (!room || room.phase !== "waiting" || room.replayOnly || room.humanCount >= limits.max)
        return null;
      const seat = room.claim(name, allowBots);
      publish(room);
      return seat;
    },
    syncHostSeat(code, id) {
      const room = owned(code);
      if (room && id && room.view().hostId !== id) {
        room.syncPartyHost(id);
        publish(room);
      }
    },
    preparePartyKick(seat, awardsRecorded) {
      const room = owned(seat.code);
      if (!room) return { commit() {}, rollback() {} };
      check(
        room.seat(seat.token) >= 0 &&
          room.view().seats[room.seat(seat.token)].id === seat.playerId,
        "派对座位无效",
      );
      if (room.phase==="playing") throw Error("牌局进行中，暂不能移除已入座玩家");
      if (room.phase==="finished" || room.humanCount===1) {
        check(room.phase!=="finished" || awardsRecorded, "请等派对分数记完再移除");
        return {
          returnToLobby: true,
          commit() { drop(room); },
          rollback() {},
        };
      }
      const change = room.prepareWaitingPartyKick(seat.playerId,seat.token);
      return {
        commit() { change.commit(); publish(room); },
        rollback: change.rollback,
      };
    },
    result(code) {
      const room = owned(code), view = room?.view();
      const ranking = view?.ranking;
      if (!room || !view || !ranking) return null;
      if (!room.botCount) return { finished: true, ranking };
      return {
        finished: true,
        ranking: ranking.filter(i => !view.seats[i].bot),
        points: view.seats.map((seat, i) => seat.bot ? 0 :
          Math.max(0, room.humanCount - ranking.indexOf(i))),
      };
    },
  };
}
