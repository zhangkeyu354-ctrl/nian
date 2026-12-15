import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { SeatReclaim, seatName } from "./reclaim.ts";
import { partyOwnsRoom } from "./token-room-lifecycle.ts";
import {
  BOARD,
  SHARE_VALUE,
  applyGame,
  createGame,
  findDeal,
  viewFor,
  type Command,
  type Family,
  type State,
} from "../../../packages/im-the-boss/src/index.ts";

interface Player { id: string; name: string; token: string; ready: boolean; bot?: boolean }

export interface ITBAfkVote { target: string; by: string; yes: string[]; need: number; expiresAt: number }
export type ITBAfkAction = { type: "TAKEOVER"; target: string } | { type: "VOTE_KICK"; target: string } | { type: "VOTE_NO" };
export interface Room {
  code: string;
  host: string;
  players: Player[];
  state: State | null;
  version: number;
  receipts: Record<string, string>;
  updated: number;
  vote?: { target: string; by: string; yes: string[]; expiresAt: number } | null;
  kicked?: string[];
}
export function itbHostId(r: Room): string | null {
  return r.players.find(p => !p.bot)?.id ?? null;
}
export function itbVoteNeed(r: Room, target: string): number {
  const others = r.players.filter(p => !p.bot && p.id !== target).length;
  return Math.max(1, Math.floor(others / 2) + 1);
}
export function itbIsKicked(r: Room, tok: unknown): boolean {
  return typeof tok === "string" && !!r.kicked?.includes(tok);
}
export function itbExpireVote(r: Room, now = Date.now()): boolean {
  if (r.vote && now >= r.vote.expiresAt) {
    r.vote = null;
    r.version++;
    return true;
  }
  return false;
}
export function itbTakeover(r: Room, target: string) {
  const p = r.players.find(x => x.id === target);
  ensure(p && !p.bot, "这个座位不能托管");
  r.kicked = [...(r.kicked ?? []), p.token].slice(-40);
  p.bot = true;
  p.token = token();
  r.vote = null;
  r.host = itbHostId(r) ?? r.host;
}
export function itbApplyAfk(r: Room, tok: unknown, action: ITBAfkAction, now = Date.now()) {
  if (r.vote && now >= r.vote.expiresAt) r.vote = null;
  ensure(typeof tok === "string", "请先加入房间");
  const me = r.players.find(x => x.token === tok);
  ensure(me, "座位凭证无效");
  ensure(r.state && r.state.phase !== "finished", "当前不能托管");
  const host = itbHostId(r);
  if (action?.type === "TAKEOVER") {
    ensure(me.id === host, "只有房主可以操作");
    ensure(action.target && action.target !== me.id, "不能托管自己");
    itbTakeover(r, action.target);
    r.version++;
    return;
  }
  if (action?.type === "VOTE_KICK") {
    ensure(action.target && action.target !== me.id, "不能对自己投票");
    const tp = r.players.find(x => x.id === action.target);
    ensure(tp && !tp.bot, "不能对这个座位投票");
    if (r.vote) {
      ensure(r.vote.target === action.target, "当前已有正在进行的托管投票");
      if (!r.vote.yes.includes(me.id)) r.vote.yes.push(me.id);
    } else {
      r.vote = { target: action.target, by: me.id, yes: [me.id], expiresAt: now + 60_000 };
    }
    if (r.vote && r.vote.yes.length >= itbVoteNeed(r, action.target)) itbTakeover(r, action.target);
    r.version++;
    return;
  }
  if (action?.type === "VOTE_NO") {
    if (r.vote) {
      if (r.vote.target === me.id || r.vote.by === me.id) r.vote = null;
      else {
        r.vote.yes = r.vote.yes.filter(id => id !== me.id);
        if (!r.vote.yes.length) r.vote = null;
      }
      r.version++;
    }
    return;
  }
  throw Error("无效操作");
}
/** 有人打出出差/老板/雇佣牌后，其他人有 3 秒决定是否打停止牌（用户 2026-12-09 裁定）。 */
export const STOP_WINDOW_MS = 3_000;
/** 谈判中 3 分钟没有任何操作，视为谈崩，避免老板离开后整局卡住。 */
export const NEGOTIATION_IDLE_MS = 180_000;
type Ack = (value: { ok: boolean; error?: string; code?: string; token?: string; id?: string; version?: number }) => void;

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const BOT_NAMES = ["🤖 巴菲特", "🤖 摩根", "🤖 索罗斯", "🤖 洛克菲勒", "🤖 芒格"];

function code() { return Array.from({ length: 5 }, () => alphabet[randomInt(alphabet.length)]).join(""); }
function token() { return randomBytes(24).toString("hex"); }
function ensure(v: unknown, msg: string): asserts v { if (!v) throw Error(msg); }
function err(e: unknown) { return e instanceof Error ? e.message : "请求失败"; }
function cleanName(value: unknown) { ensure(typeof value === "string" && value.trim().length >= 1 && value.trim().length <= 16, "昵称应为 1–16 字"); return value.trim(); }

/** 机器人每笔交易只考虑一次抢老板（内存记录，不存档）。 */
const botBossTried = new Set<string>();

function pickBotAction(r: Room): { actor: string; command: Command } | null {
  const s = r.state;
  if (!s || s.phase === "finished") return null;
  const botIds = new Set(r.players.filter(p => p.bot).map(p => p.id));
  if (botIds.size === 0) return null;

  // 1. 响应 pending（停止牌或放行）
  if (s.pending) {
    const responder = s.seats.find(p => botIds.has(p.id) && p.id !== s.pending!.actor && !s.pending!.passes.includes(p.id));
    if (!responder) return null;
    const stop = responder.hand.find(c => c.kind === "stop");
    const pd = s.pending;
    // 只在牌冲着自己来时大概率阻止：自己是老板被抢、自己的投资人被派出差、自己的投资人被雇走
    const hurtsMe =
      (pd.kind === "boss" && s.boss === responder.id) ||
      (pd.kind === "travel" && (pd.target === responder.id || (!pd.target && pd.family !== undefined && responder.investors.includes(pd.family)))) ||
      (pd.kind === "recruit" && pd.target === responder.id);
    if (stop && randomInt(100) < (hurtsMe ? 85 : 8)) return { actor: responder.id, command: { type: "STOP", cardId: stop.id } };
    return { actor: responder.id, command: { type: "PASS" } };
  }

  // 2. 放起点
  if (s.phase === "placement") {
    const placer = s.seats[(s.seats.findIndex(p => p.id === s.turn) + s.seats.length - 1) % s.seats.length];
    if (botIds.has(placer.id)) return { actor: placer.id, command: { type: "PLACE", space: randomInt(16) } };
    return null;
  }

  // 3. 终局骰
  if (s.phase === "end-roll") {
    const roller = s.lastBoss ?? s.seats[(s.seats.findIndex(p => p.id === s.turn) + s.seats.length - 1) % s.seats.length].id;
    if (botIds.has(roller)) return { actor: roller, command: { type: "END_ROLL" } };
    return null;
  }

  // 4. 任何人机手牌超过 12 张都先弃到 12 张
  for (const me of s.seats) {
    const extra = me.hand.length - 12;
    if (botIds.has(me.id) && extra > 0) return { actor: me.id, command: { type: "DISCARD", cardIds: me.hand.slice(0, extra).map(c => c.id) } };
  }

  // 5. 回合开始：若手里有 3 张雇佣牌且有公共投资人，优先雇佣公共投资人；否则直接谈判或掷骰
  if (s.phase === "turn" && botIds.has(s.turn)) {
    const me = s.seats.find(p => p.id === s.turn)!;
    const recruits = me.hand.filter(c => c.kind === "recruit");
    if (recruits.length >= 3 && s.publicInvestors.length > 0) {
      return { actor: me.id, command: { type: "RECRUIT", cardIds: recruits.slice(0, 3).map(c => c.id), family: s.publicInvestors[0] } };
    }
    const space = BOARD[s.marker!];
    const allFams = new Set(space.groups.flatMap(g => g.families));
    const hasUseful = me.investors.some(f => allFams.has(f));
    if (me.hand.length <= 12 && hasUseful && randomInt(100) < 45) {
      return { actor: me.id, command: { type: "OPEN" } };
    }
    return { actor: me.id, command: { type: "ROLL" } };
  }

  // 6. 移动后：发起谈判或抽 3 张牌
  if (s.phase === "moved" && botIds.has(s.turn)) {
    const me = s.seats.find(p => p.id === s.turn)!;
    if (me.hand.length <= 12 && randomInt(100) < 70) return { actor: me.id, command: { type: "OPEN" } };
    return { actor: me.id, command: { type: "DRAW" } };
  }

  // 7. 谈判中
  if (s.phase === "negotiation" && s.marker !== null && s.boss) {
    const space = BOARD[s.marker];
    const total = space.dividends * SHARE_VALUE(s.deal);
    const neededFams = new Set<Family>(space.groups.flatMap(g => g.families));

    // 7.0 手里有老板牌、这笔够大、自己有份参与的机器人，每笔交易最多考虑一次抢老板
    for (const p of s.seats) {
      if (!botIds.has(p.id) || p.id === s.boss) continue;
      const key = `${r.code}:${s.deal}:${p.id}`;
      if (botBossTried.has(key)) continue;
      if (botBossTried.size > 5000) botBossTried.clear();
      botBossTried.add(key);
      const boss = p.hand.find(c => c.kind === "boss");
      const stake = p.investors.filter(f => neededFams.has(f) && !s.traveled.includes(f)).length;
      if (boss && stake > 0 && space.dividends >= 5 && randomInt(100) < 45) return { actor: p.id, command: { type: "BOSS", cardId: boss.id } };
    }
    // 报价按「平均每家应得」上下浮动；同家族已有人报得更低时压价
    const baseAsk = Math.max(1, Math.floor(total / (space.investors + 1)));
    const askFor = (f: Family) => {
      const rival = s.offers.filter(o => o.family === f).map(o => o.ask);
      const jitter = Math.round(baseAsk * (0.8 + randomInt(5) * 0.1));
      return Math.max(1, Math.min(total - 1, rival.length ? Math.min(jitter, Math.min(...rival) - 1) : jitter));
    };

    // 7a. 非老板机器人自动为所需家族报价（含打出所需家族成员牌）
    for (const p of s.seats) {
      if (!botIds.has(p.id) || p.id === s.boss) continue;
      for (const f of p.investors) {
        if (!neededFams.has(f) || s.traveled.includes(f)) continue;
        const alreadyOffered = s.offers.some(o => o.owner === p.id && o.family === f && !o.cardId);
        if (!alreadyOffered) {
          return { actor: p.id, command: { type: "OFFER", family: f, ask: askFor(f) } };
        }
      }
      // 若桌上已有自己打出的成员牌但未报价，先报价
      for (const t of s.table) {
        if (t.owner === p.id && t.card.family && neededFams.has(t.card.family)) {
          if (!s.offers.some(o => o.cardId === t.card.id)) {
            return { actor: p.id, command: { type: "OFFER", family: t.card.family, ask: askFor(t.card.family), cardId: t.card.id } };
          }
        }
      }
      // 若手里有本格需要且场上尚缺的成员牌，打出来参与谈判
      const teamCard = p.hand.find(c => c.kind === "team" && c.family && neededFams.has(c.family) && !s.offers.some(o => o.family === c.family));
      if (teamCard) {
        return { actor: p.id, command: { type: "TEAM", cardId: teamCard.id } };
      }
    }

    // 7b. 老板机器人仅接受本格需要的家族报价，并用纯函数 findDeal 回溯寻找最优合法组合
    if (botIds.has(s.boss)) {
      const bossId = s.boss;
      // 同家族挑最便宜的接；明显高于平均份额的不接
      const pendingOffer = s.offers
        .filter(o => !o.accepted && neededFams.has(o.family) && o.ask <= Math.ceil(baseAsk * 1.5) && !s.offers.some(x => x.accepted && x.family === o.family))
        .sort((a, b) => a.ask - b.ask)[0];
      if (pendingOffer) return { actor: bossId, command: { type: "ACCEPT", offerId: pendingOffer.id } };

      const bestPick = findDeal(s, bossId);
      if (bestPick) {
        return { actor: bossId, command: { type: "CLOSE", offerIds: bestPick } };
      }

      // 当所有可报价都已出现（或因出差不可能凑齐）且 findDeal 仍为 null 时才谈崩
      const allNonBossOfferedOrNoAsset = s.seats.every(p => {
        if (p.id === bossId) return true;
        const availableFams = p.investors.filter(f => neededFams.has(f) && !s.traveled.includes(f));
        return availableFams.every(f => s.offers.some(o => o.owner === p.id && o.family === f && !o.cardId));
      });
      const impossibleDueToTravel = space.groups.some(g => {
        const usable = g.families.filter(f => !s.traveled.includes(f) || s.table.some(t => t.card.family === f));
        return usable.length < g.count;
      });
      if (impossibleDueToTravel || allNonBossOfferedOrNoAsset) {
        return { actor: bossId, command: { type: "FAIL" } };
      }
    }
  }

  return null;
}

export function attachImTheBoss(io: Server, directory: string, options?: { pendingTimeoutMs?: number; negotiationIdleMs?: number; botDelayMs?: number; fixedSeed?: number; maxRooms?: number; idleMs?: number }) {
  mkdirSync(directory, { recursive: true });
  const pendingTimeoutMs = options?.pendingTimeoutMs ?? STOP_WINDOW_MS;
  const negotiationIdleMs = options?.negotiationIdleMs ?? NEGOTIATION_IDLE_MS;
  const maxRooms = options?.maxRooms ?? 200;
  const idleMs = options?.idleMs ?? 24 * 3600_000;
  const idleTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const idleDeadlines = new Map<string, number>();
  const botDelayMs = options?.botDelayMs;
  const fixedSeed = options?.fixedSeed;
  const rooms = new Map<string, Room>();
  const botTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const pendingTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const pendingDeadlines = new Map<string, number>();

  for (const name of readdirSync(directory).filter(x => x.endsWith(".json"))) {
    try {
      const r = JSON.parse(readFileSync(join(directory, name), "utf8")) as Room;
      if (r.code && r.players && r.version >= 0) { delete (r as { autoPassTimeout?: unknown }).autoPassTimeout; rooms.set(r.code, r); }
    } catch { /* 损坏存档不影响其他房间 */ }
  }

  function save(r: Room) {
    r.updated = Date.now();
    const file = join(directory, `${r.code}.json`);
    const temp = file + ".tmp";
    writeFileSync(temp, JSON.stringify(r));
    renameSync(temp, file);
  }
  function get(raw: unknown) {
    ensure(typeof raw === "string" && /^[A-HJ-NP-Z2-9]{5}$/.test(raw.toUpperCase()), "房间号无效");
    const r = rooms.get(raw.toUpperCase());
    ensure(r, "房间不存在");
    return r;
  }
  function seat(r: Room, raw: unknown) {
    ensure(typeof raw === "string", "请先加入房间");
    const p = r.players.find(x => x.token === raw);
    ensure(p, "座位凭证无效");
    return p;
  }
  function snapshot(r: Room, id?: string, tok?: string) {
    const kicked = !id && itbIsKicked(r, tok);
    const self = kicked ? undefined : r.players.find(x => x.id === id);
    const host = itbHostId(r) ?? r.host;
    const onlineIds = new Set<string>();
    for (const sock of io.sockets.sockets.values()) {
      const d = (sock.data.itb ?? {}) as { code?: string; id?: string };
      if (d.code === r.code && d.id) onlineIds.add(d.id);
    }
    const v = r.vote && r.state && r.state.phase !== "finished" && Date.now() < r.vote.expiresAt ? r.vote : null;
    const vote: ITBAfkVote | null = !kicked && v ? { target: v.target, by: v.by, yes: [...v.yes], need: itbVoteNeed(r, v.target), expiresAt: v.expiresAt } : null;
    return {
      code: r.code,
      version: r.version,
      host,
      players: r.players.map(x => ({ id: x.id, name: x.name, ready: x.ready, bot: !!x.bot, connected: !!x.bot || onlineIds.has(x.id) })),
      self: kicked ? null : (id ?? null),
      state: !kicked && r.state ? viewFor(r.state, id ?? "") : null,
      started: !!r.state,
      pendingDeadline: r.state?.pending ? (pendingDeadlines.get(r.code) ?? null) : null,
      negotiationDeadline: r.state?.phase === "negotiation" ? (idleDeadlines.get(r.code) ?? null) : null,
      token: self?.token,
      vote,
      ...(kicked ? { kicked: true } : {}),
    };
  }
  function schedulePendingTimeout(r: Room) {
    const shouldTimeout = !!r.state?.pending;
    if (!shouldTimeout) {
      const old = pendingTimers.get(r.code);
      if (old) clearTimeout(old);
      pendingTimers.delete(r.code);
      pendingDeadlines.delete(r.code);
      return;
    }
    if (pendingTimers.has(r.code)) return;
    pendingDeadlines.set(r.code, Date.now() + pendingTimeoutMs);
    pendingTimers.set(
      r.code,
      setTimeout(() => {
        pendingTimers.delete(r.code);
        pendingDeadlines.delete(r.code);
        if (!r.state?.pending) return;
        try {
          let s = r.state;
          while (s.pending) {
            const p = s.pending;
            const responder = s.seats.find(x => x.id !== p.actor && !p.passes.includes(x.id));
            if (!responder) break;
            s = applyGame(s, responder.id, { type: "PASS" });
          }
          r.state = s;
          r.version++;
          save(r);
          emit(r);
        } catch {
          /* 状态已被其他操作改变 */
        }
      }, pendingTimeoutMs),
    );
  }
  /** 每次状态变化都重新计时；谈判阶段超时由服务器替老板宣布谈崩。 */
  function scheduleNegotiationIdle(r: Room) {
    const old = idleTimers.get(r.code);
    if (old) clearTimeout(old);
    idleTimers.delete(r.code);
    idleDeadlines.delete(r.code);
    if (r.state?.phase !== "negotiation") return;
    const version = r.version;
    idleDeadlines.set(r.code, Date.now() + negotiationIdleMs);
    idleTimers.set(r.code, setTimeout(() => {
      idleTimers.delete(r.code);
      idleDeadlines.delete(r.code);
      if (r.version !== version || r.state?.phase !== "negotiation" || r.state.pending || !r.state.boss) return;
      try {
        r.state = applyGame(r.state, r.state.boss, { type: "FAIL" });
        r.state.log.push("谈判 3 分钟没有进展，自动谈崩");
        r.version++;
        save(r);
        emit(r);
      } catch { /* 状态已变化 */ }
    }, negotiationIdleMs));
  }
  function emit(r: Room) {
    schedulePendingTimeout(r);
    scheduleNegotiationIdle(r);
    for (const sock of io.sockets.sockets.values()) {
      const data = (sock.data.itb ?? {}) as { code?: string; id?: string; token?: string };
      if (data.code === r.code) {
        const cur = data.token ? r.players.find(x => x.token === data.token) : undefined;
        data.id = cur?.id;
        sock.emit("itb:snapshot", snapshot(r, cur?.id, data.token));
      }
    }
    scheduleBot(r);
  }
  function scheduleBot(r: Room) {
    const prev = botTimers.get(r.code);
    if (prev) clearTimeout(prev);
    const nextAction = pickBotAction(r);
    if (!nextAction) return;
    const delay = botDelayMs ?? (r.state?.phase === "moved" ? 2600 : 850);
    botTimers.set(
      r.code,
      setTimeout(() => {
        botTimers.delete(r.code);
        const step = pickBotAction(r);
        if (!step || !r.state) return;
        try {
          r.state = applyGame(r.state, step.actor, step.command);
          r.version++;
          save(r);
          emit(r);
        } catch {
          /* 若玩家抢先操作导致状态变化，忽略本次机器人动作 */
        }
      }, delay),
    );
  }
  function reply(fn: () => Record<string, unknown>, ack?: Ack) {
    try { ack?.({ ok: true, ...fn() }); } catch (e) { ack?.({ ok: false, error: err(e) }); }
  }

  function newRoom(hostName: string) {
    ensure(rooms.size < maxRooms, "房间数已达上限，请稍后再试");
    let c = code();
    while (rooms.has(c)) c = code();
    const p: Player = { id: randomBytes(8).toString("hex"), name: cleanName(hostName), token: token(), ready: true };
    const r: Room = { code: c, host: p.id, players: [p], state: null, version: 0, receipts: {}, updated: Date.now() };
    rooms.set(c, r);
    save(r);
    return { r, p };
  }
  function claim(r: Room, name: unknown, ready = false) {
    ensure(!r.state, "对局已经开始，无法新增座位");
    ensure(r.players.length < 6, "房间已满");
    const p: Player = { id: randomBytes(8).toString("hex"), name: cleanName(name), token: token(), ready };
    r.players.push(p);
    save(r);
    return p;
  }
  function addBot(r: Room) {
    ensure(!r.state, "对局已经开始");
    ensure(r.players.length < 6, "房间已满（最多 6 人）");
    const used = new Set(r.players.map(x => x.name));
    const botName = BOT_NAMES.find(n => !used.has(n)) ?? `🤖 机器人 ${r.players.length}`;
    r.players.push({ id: randomBytes(8).toString("hex"), name: botName, token: token(), ready: true, bot: true });
    save(r);
  }
  function startGame(r: Room) {
    ensure(!r.state, "对局已经开始");
    ensure(r.players.length >= 3 && r.players.length <= 6 && r.players.every(x => x.ready), "需 3–6 名玩家且全部准备");
    r.vote = null;
    r.kicked = [];
    r.state = createGame(r.players.map(x => ({ id: x.id, name: x.name })), fixedSeed ?? randomInt(0x100000000));
    r.version++;
    save(r);
    emit(r);
  }
  const voteTick = setInterval(() => {
    const now = Date.now();
    for (const r of rooms.values()) {
      if (itbExpireVote(r, now)) { save(r); emit(r); }
    }
  }, 1000);
  voteTick.unref();
  const sweep = setInterval(() => {
    for (const [c, r] of rooms) {
      const online = [...io.sockets.sockets.values()].some(x => (x.data.itb as { code?: string } | undefined)?.code === c);
      if (!online && Date.now() - r.updated > idleMs) {
        rooms.delete(c);
        reclaims.get(c)?.cancel(); reclaims.delete(c);
        for (const m of [botTimers, pendingTimers, idleTimers]) { const t = m.get(c); if (t) clearTimeout(t); m.delete(c); }
        rmSync(join(directory, `${c}.json`), { force: true });
      }
    }
  }, 60_000);
  sweep.unref();

  /** 同名换设备接回座位：和其他游戏共用同一套规则（本人在线直接拒绝，离线问房主）。 */
  const socketsOf = (r: Room, id: string) => [...io.sockets.sockets.values()].filter(sock => {
    const d = (sock.data.itb ?? {}) as { code?: string; id?: string };
    return d.code === r.code && d.id === id;
  });
  const reclaims = new Map<string, SeatReclaim>();
  const reclaimFor = (r: Room) => {
    let reclaim = reclaims.get(r.code);
    if (!reclaim) {
      reclaim = new SeatReclaim({ game: "itb", code: r.code },
        () => r.players.map(p => ({ id: p.id, name: p.name, token: p.token, bot: !!p.bot, online: !p.bot && socketsOf(r, p.id).length > 0 })),
        () => itbHostId(r),
        id => socketsOf(r, id),
        (id, previous) => {
          const p = r.players.find(x => x.id === id && x.token === previous && !x.bot);
          ensure(p, "座位信息已变化，请重试");
          const old = socketsOf(r, id);
          p.token = token();
          save(r);
          for (const sock of old) {
            sock.data.itb = { code: r.code, id: undefined, token: undefined };
            sock.emit("seat:reclaim-replaced", { game: "itb", code: r.code });
          }
          emit(r);
          return p.token;
        });
      reclaims.set(r.code, reclaim);
    }
    return reclaim;
  };

  io.on("connection", (socket: Socket) => {
    socket.on("seat:reclaim-decide:itb", (req: { code?: unknown; id?: unknown; allow?: unknown } | undefined, ack?: (value: object) => void) => {
      if (typeof ack !== "function") return;
      const r = typeof req?.code === "string" ? rooms.get(req.code.toUpperCase()) : undefined;
      ack({ ok: !!r && typeof req?.id === "string" && typeof req?.allow === "boolean" && (reclaims.get(r.code)?.decide(req.id, socket, req.allow) ?? false) });
    });
    socket.on("disconnect", () => {
      const d = (socket.data.itb ?? {}) as { code?: string };
      if (d.code) setTimeout(() => reclaims.get(d.code!)?.refresh(), 0);
    });
    socket.on("itb:create", (input: { name?: unknown } | undefined, ack?: Ack) =>
      reply(() => {
        const { r, p } = newRoom(input?.name as string);
        socket.data.itb = { code: r.code, id: p.id, token: p.token };
        socket.join(`itb:${r.code}`);
        socket.emit("itb:snapshot", snapshot(r, p.id, p.token));
        return { code: r.code, id: p.id, token: p.token };
      }, ack),
    );
    socket.on("itb:join", (input: { code?: unknown; name?: unknown; token?: unknown } | undefined, ack?: Ack) =>
      reply(() => {
        const r = get(input?.code);
        if (typeof input?.token === "string" && !r.players.find(x => x.token === input.token) && itbIsKicked(r, input.token)) {
          socket.data.itb = { code: r.code, id: undefined, token: input.token };
          socket.join(`itb:${r.code}`);
          socket.emit("itb:snapshot", snapshot(r, undefined, input.token));
          return { code: r.code, token: input.token };
        }
        const byTok = r.players.find(x => x.token === input?.token);
        if (!byTok && typeof input?.name === "string") {
          const clean = input.name.trim();
          if (r.players.some(x => x.bot && x.name === clean)) {
            throw Error("这个座位现在由人机在打，等这局结束后再用房间号加入");
          }
        }
        // 凭证不对但名字和房里的人一样：绝不再开一个同名座位（刷新/丢凭证会被算成第二个人），
        // 走统一的「换设备接回」：本人在线直接提示名字被占用，离线由房主确认。
        if (!byTok && typeof input?.name === "string" && r.players.some(x => !x.bot && seatName(x.name) === seatName(input.name as string))) {
          ensure(!partyOwnsRoom(io, "itb", r.code), "这是派对房里的对局，请回派对房用原来的设备进入");
          if (reclaimFor(r).request(input.name, socket)) return { pending: true };
        }
        const p = byTok ?? claim(r, input?.name);
        socket.data.itb = { code: r.code, id: p.id, token: p.token };
        reclaims.get(r.code)?.refresh();
        socket.join(`itb:${r.code}`);
        emit(r);
        return { code: r.code, id: p.id, token: p.token };
      }, ack),
    );
    socket.on("itb:add-bot", (input: { code?: unknown; token?: unknown } | undefined, ack?: Ack) =>
      reply(() => {
        const r = get(input?.code);
        const p = seat(r, input?.token);
        ensure(p.id === itbHostId(r), "只有房主能添加人机");
        addBot(r);
        emit(r);
        return {};
      }, ack),
    );
    socket.on("itb:remove-bot", (input: { code?: unknown; token?: unknown; botId?: unknown } | undefined, ack?: Ack) =>
      reply(() => {
        const r = get(input?.code);
        const p = seat(r, input?.token);
        ensure(p.id === itbHostId(r), "只有房主能移除人机");
        ensure(!r.state, "对局已经开始");
        r.players = r.players.filter(x => !(x.id === input?.botId && x.bot));
        save(r);
        emit(r);
        return {};
      }, ack),
    );
    socket.on("itb:ready", (input: { code?: unknown; token?: unknown; ready?: unknown } | undefined, ack?: Ack) =>
      reply(() => {
        const r = get(input?.code);
        ensure(!r.state, "对局已开始");
        const p = seat(r, input?.token);
        ensure(typeof input?.ready === "boolean", "准备状态无效");
        p.ready = input.ready;
        save(r);
        emit(r);
        return {};
      }, ack),
    );
    socket.on("itb:start", (input: { code?: unknown; token?: unknown } | undefined, ack?: Ack) =>
      reply(() => {
        const r = get(input?.code);
        const p = seat(r, input?.token);
        ensure(p.id === itbHostId(r), "只有房主能开始");
        startGame(r);
        return { version: r.version };
      }, ack),
    );
    socket.on("itb:afk", (input: { code?: unknown; token?: unknown; action?: ITBAfkAction } | undefined, ack?: Ack) =>
      reply(() => {
        const r = get(input?.code);
        itbApplyAfk(r, input?.token, input?.action as ITBAfkAction);
        save(r);
        emit(r);
        return { version: r.version };
      }, ack),
    );
    socket.on("itb:command", (input: { code?: unknown; token?: unknown; version?: unknown; requestId?: unknown; command?: Command } | undefined, ack?: Ack) =>
      reply(() => {
        const r = get(input?.code);
        const p = seat(r, input?.token);
        ensure(r.state, "对局未开始");
        ensure(typeof input?.requestId === "string" && /^[a-zA-Z0-9-]{8,80}$/.test(input.requestId), "请求 ID 无效");
        const key = `${p.id}:${input.requestId}`;
        if (r.receipts[key]) return { version: r.version };
        ensure(input.version === r.version, "画面已更新，请重新操作");
        ensure(input.command && typeof input.command === "object" && typeof input.command.type === "string", "指令无效");
        r.state = applyGame(r.state, p.id, input.command);
        r.version++;
        r.receipts[key] = String(r.version);
        save(r);
        emit(r);
        return { version: r.version };
      }, ack),
    );
    socket.on("itb:rematch", (input: { code?: unknown; token?: unknown } | undefined, ack?: Ack) =>
      reply(() => {
        const r = get(input?.code);
        const p = seat(r, input?.token);
        ensure(p.id === itbHostId(r), "只有房主能开启再来一局");
        ensure(r.state?.phase === "finished", "当前对局尚未结束");
        r.vote = null;
        r.kicked = [];
        r.state = createGame(r.players.map(x => ({ id: x.id, name: x.name })), randomInt(0x100000000));
        r.version++;
        r.receipts = {};
        save(r);
        emit(r);
        return { version: r.version };
      }, ack),
    );
  });
  return {
    rooms,
    count: () => rooms.size,
    /** 派对房接入：建房、入座、补人机、开局。 */
    party: {
      create(names: string[], bots: number) {
        const { r, p } = newRoom(names[0]);
        try {
          const seats = [p, ...names.slice(1).map(n => claim(r, n, true))];
          for (let i = 0; i < bots; i++) addBot(r);
          startGame(r);
          return { code: r.code, seats: seats.map(x => ({ token: x.token, playerId: x.id })) };
        } catch (e) {
          rooms.delete(r.code);
          rmSync(join(directory, `${r.code}.json`), { force: true });
          throw e;
        }
      },
      /** 终局名次：按座位（玩家加入顺序）给出名次，1 为第一。 */
      ranking(c: string) {
        const r = rooms.get(c);
        if (r?.state?.phase !== "finished") return null;
        const humans = r.players.filter(x => !x.bot);
        const cash = humans.map(h => r.state!.seats.find(x => x.id === h.id)!.cash);
        return { cash, ids: humans.map(h => h.id) };
      },
    },
  };
}
