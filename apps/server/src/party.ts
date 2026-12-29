import { cutName } from "./name.ts";
import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { partyGameRotation, SeatReclaim, seatName, type PartyGameSeat } from "./reclaim.ts";
import { registerPartyOwnership } from "./token-room-lifecycle.ts";

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** 按位数截名字，刚好截在表情中间时丢掉剩下的半个，免得别人看到问号。 */
const IDLE = 2 * 60 * 60_000;
export interface PartyAdapter {
  game: string;
  min: number;
  max: number;
  /** Some games have different capacities by ruleset; adapters without this keep their original max. */
  seatLimit?(settings: unknown): number;
  bots: boolean;
  start(members: { name: string }[], opts: { addBots: number; settings?: unknown; short?: boolean; deckScope?: string; hostIndex?: number }): { code: string; seats: { token: string; playerId: string }[] };
  /** 人不够先开房：后进派对的人自动坐进这个还没开局的游戏房间；失败（满了/已开局）返回 null */
  join?(code: string, name: string): { token: string; playerId: string } | null;
  syncHostSeat?(code:string, playerId:string|null):void;
  replaySettings?(previousCode:string):unknown;
  result(code: string): null | { finished: true; ranking: number[]; points?: number[] };
  syncWaitingHost?(code: string, seat: PartyGameSeat): void;
  /** 候场主动退出时，只有子桌也能同步让座，才可收紧派对积分座次。 */
  prepareWaitingLeave?(seat: PartyGameSeat): { commit(): void; rollback(): void } | undefined;
  /** Optional: a game with fixed human seats can reject a live kick or prepare a waiting/result cleanup. */
  preparePartyKick?(seat: PartyGameSeat, awardsRecorded: boolean): {
    returnToLobby?: boolean;
    commit(): void;
    rollback(): void;
  };
}
interface Member { id: string; name: string; token: string; online: boolean; away?: boolean; seat?: number; offlineAt?: number; points: number; activeSeat?: PartyGameSeat }
interface PartyFile { czDeckKey?: string; selectedGame?: string | null; /** 「公开招人」想玩的游戏；房主随便翻看别的游戏时不变 */ recruitGame?: string | null; code: string; members: Member[]; hostId: string; status: { type: "LOBBY" } | { type: "IN_GAME"; game: string; code: string; seatMemberIds: string[]; awards?: Record<string, number>; briefed?: string[] }; updatedAt: number; version?: number; nextPriority: string[]; publicRoom: boolean; description: string; mode: "voice" | "text"; modeVersion: number }
interface Chat { id: string; memberId: string; text: string; at: number }
type Ack = (value: Record<string, unknown>) => void;

export class PartyStore {
  rooms = new Map<string, PartyFile>();
  chats = new Map<string, Chat[]>();
  revokeVoice: (code: string) => void = () => {};
  constructor(public directory: string, public adapters: Map<string, PartyAdapter>) {
    mkdirSync(directory, { recursive: true });
    for (const name of readdirSync(directory)) {
      if (!/^[A-HJ-NP-Z2-9]{4}\.json$/.test(name)) continue;
      try {
        const file = JSON.parse(readFileSync(join(directory, name), "utf8")) as PartyFile;
        if (Date.now() - file.updatedAt < IDLE && file.code === name.slice(0, 4)) {
          file.members.forEach(m => { m.online = false; m.offlineAt = Date.now(); });
          file.members.forEach((m, i) => { m.seat ??= i; });
          file.publicRoom ??= false; file.description ??= ""; file.mode ??= "voice";
          if (!Number.isSafeInteger(file.modeVersion) || file.modeVersion < 1) file.modeVersion = 1;
          this.rooms.set(file.code, file);
        }
      } catch { /* damaged save cannot grant membership */ }
    }
    try {
      const saved = JSON.parse(readFileSync(join(directory, "chats.json"), "utf8")) as Record<string, Chat[]>;
      for (const [code, chat] of Object.entries(saved)) if (this.rooms.has(code) && Array.isArray(chat)) this.chats.set(code, chat);
    } catch { /* 没有存过聊天 */ }
    rmSync(join(directory, "chats.json"), { force: true });
  }
  /** 聊天平时只在内存里；更新网站停机前存一次，重启后读回 */
  saveChats() {
    const path = join(this.directory, "chats.json");
    writeFileSync(path + ".tmp", JSON.stringify(Object.fromEntries(this.chats)), { mode: 0o600 });
    renameSync(path + ".tmp", path);
  }
  /** 重启后，房间还在但里面那局没读回来：把大家带回房间，否则会一直停在打不开的牌桌上 */
  releaseLost(has: (game: string, code: string) => boolean) {
    const lost: string[] = [];
    for (const room of this.rooms.values()) {
      if (room.status.type !== "IN_GAME" || has(room.status.game, room.status.code)) continue;
      lost.push(room.status.game);
      room.members.forEach(m => { delete m.activeSeat; delete m.away; });
      room.status = { type: "LOBBY" };
      this.save(room);
    }
    return lost;
  }
  save(room: PartyFile) {
    room.version = (room.version ?? 0) + 1;
    room.updatedAt = Date.now();
    const path = join(this.directory, room.code + ".json");
    writeFileSync(path + ".tmp", JSON.stringify(room), { mode: 0o600 });
    renameSync(path + ".tmp", path);
  }
  create(name: string, mode: PartyFile["mode"] = "text", reserved?: (code:string)=>boolean) {
    let code: string;
    do code = Array.from({ length: 4 }, () => CHARS[randomInt(CHARS.length)]).join(""); while (this.rooms.has(code) || reserved?.(code));
    const member = this.member(name);
    member.seat = 0;
    const room: PartyFile = { code, members: [member], hostId: member.id, status: { type: "LOBBY" }, updatedAt: Date.now(), nextPriority: [], publicRoom: false, description: "", mode, modeVersion: 1 };
    this.rooms.set(code, room); this.save(room);
    return { room, member };
  }
  member(name: string): Member {
    if (!name?.trim()) throw Error("请填写昵称");
    return { id: randomBytes(12).toString("hex"), token: randomBytes(32).toString("hex"), name: cutName(name, 16), online: true, points: 0 };
  }
  get(code: string) { const r = this.rooms.get(code?.toUpperCase()); if (!r) throw Error("房间不存在"); return r; }
  auth(code: string, token: string) {
    const room = this.get(code);
    const member = room.members.find(m => m.token === token);
    if (!member) throw Error("房间凭证无效");
    return { room, member };
  }
  publicView(room: PartyFile) {
    return { code: room.code, version: room.version ?? 0, hostId: room.hostId, status: room.status, publicRoom: room.publicRoom, recruitGame: room.recruitGame ?? null, description: room.description, mode: room.mode, modeVersion: room.modeVersion, members: room.members.map(({ id, name, online, away, seat, offlineAt, points }) => ({ id, name, online, away: !!away, seat: seat ?? 0, ...(!online && offlineAt ? { offlineAt } : {}), points })), chat: this.chats.get(room.code) ?? [], games: [...this.adapters.values()].map(({ game, min, max, bots }) => ({ game, min, max, bots })) };
  }
  get capacity() {
    return Math.max(10, ...Array.from(this.adapters.values(), adapter => adapter.max + 1));
  }
  listPublic() {
    return [...this.rooms.values()].filter(room => room.publicRoom && room.members.some(member => member.online)).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 100).map(room => { const game = room.status.type === "IN_GAME" ? room.status.game : room.recruitGame ?? room.selectedGame ?? null; return ({ code: room.code, description: room.description, mode: room.mode, modeVersion: room.modeVersion, online: room.members.filter(member => member.online).length, occupied: room.members.length, capacity: this.capacity, status: room.status.type === "LOBBY" ? "LOBBY" : "IN_GAME", game, min: game ? this.adapters.get(game)?.min : undefined, ...(room.status.type === "LOBBY" && room.recruitGame ? { recruit: true } : {}) }); });
  }
  transfer(room: PartyFile, now = Date.now()) {
    const host = room.members.find(m => m.id === room.hostId);
    if (host && (host.online || now - (host.offlineAt ?? now) < 60_000)) return;
    const next = room.members.find(m => m.online);
    // 全员离线时不能保存：每次轮询都会重置无人房的两小时清理期。
    if (!next) return;
    room.hostId = next.id;
    this.save(room);
  }
  prune(now = Date.now()) {
    for (const [code, room] of this.rooms) {
      this.transfer(room, now);
      if (room.members.some(m => m.online) || now - room.updatedAt < IDLE) continue;
      this.rooms.delete(code); this.chats.delete(code);
      rmSync(join(this.directory, code + ".json"), { force: true });
    }
  }
}

export function attachParty(io: Server, directory: string, adapters: PartyAdapter[]) {
  const store = new PartyStore(directory, new Map(adapters.map(a => [a.game, a])));
  registerPartyOwnership(io, (game, code, id, token) => [...store.rooms.values()].some(room =>
    room.status.type === "IN_GAME" && room.status.game === game && room.status.code === code &&
    (id === undefined || room.members.some(({ activeSeat }) => activeSeat?.playerId === id && activeSeat.token === token)),
  ));
  const sockets = new Map<string, Socket>();
  const swaps = new Map<string, { room: PartyFile; requester: string; target: string; deadline: number; timer: ReturnType<typeof setTimeout> }>();
  const reclaims = new WeakMap<PartyFile, SeatReclaim>();
  const reclaimFor = (room: PartyFile) => {
    const existing = reclaims.get(room);
    if (existing) return existing;
    const reclaim = new SeatReclaim({ game: "party", code: room.code }, () => room.members,
      () => room.hostId, id => {
        const connection = sockets.get(id);
        return connection ? [connection] : [];
      }, (id, previous) => {
        const member = room.members.find(candidate => candidate.id === id && candidate.token === previous);
        if (!member) throw Error("座位已经变化");
        const token = randomBytes(32).toString("hex");
        const previousSeat = member.activeSeat;
        const saveParty = (gameToken?: string) => {
          member.token = token;
          if (previousSeat && gameToken) member.activeSeat = { ...previousSeat, token: gameToken };
          try { store.save(room); } catch (error) {
            member.token = previous;
            member.activeSeat = previousSeat;
            throw error;
          }
        };
        if (previousSeat) {
          const rotate = partyGameRotation(io, previousSeat.game);
          if (!rotate) throw Error("请等本局结束后再认领房间座位");
          rotate(previousSeat, saveParty);
        } else {
          saveParty();
        }
        const connection = sockets.get(id);
        if (connection) {
          (connection.data.voiceLeave as (() => void) | undefined)?.();
          connection.leave("party:" + room.code);
          sockets.delete(id);
          member.online = false;
          member.offlineAt = Date.now();
          connection.emit("seat:reclaim-replaced", { game: "party", code: room.code });
        }
        return token;
      });
    reclaims.set(room, reclaim);
    return reclaim;
  };
  const lastViews = new Map<string, Record<string, unknown>>();
  // 大厅名单有变化才通知开着大厅的人，一秒最多一次；名单随通知发过去，不用每个人再来查
  let publicTimer: NodeJS.Timeout | null = null, publicSeen = "[]";
  const notifyPublic = () => {
    if (publicTimer) return;
    publicTimer = setTimeout(() => {
      publicTimer = null;
      const rooms = store.listPublic();
      const seen = JSON.stringify([...rooms].sort((a, b) => a.code < b.code ? -1 : 1));
      if (seen === publicSeen) return;
      publicSeen = seen;
      io.to("party-public-watch").emit("party:public-changed", { rooms });
    }, 1000);
    publicTimer.unref();
  };
  const publish = (room: PartyFile) => {
    notifyPublic();
    const status = room.status;
    if (status.type === "IN_GAME" && status.seatMemberIds.includes(room.hostId)) {
      const seat = room.members.find(m => m.id === room.hostId)?.activeSeat;
      if (seat?.game === status.game && seat.code === status.code) {
        try { store.adapters.get(status.game)?.syncWaitingHost?.(status.code, seat); }
        catch (error) {
          // Party ownership is already persisted; retry the child update next publish.
          console.warn("房间候场房主同步失败", status.game, status.code, error);
        }
      }
    }
    if (status.type === "IN_GAME") {
      const sync = store.adapters.get(status.game)?.syncHostSeat;
      const seat = status.seatMemberIds.includes(room.hostId) ? room.members.find(m => m.id === room.hostId)?.activeSeat : undefined;
      sync?.(status.code, seat?.game === status.game && seat.code === status.code ? seat.playerId : null);
    }
    reclaims.get(room)?.refresh();
    const next = store.publicView(room);
    const prev = lastViews.get(room.code);
    lastViews.set(room.code, next);
    if (!prev) return;
    const oldMembers = prev.members as typeof next.members;
    for (const [index, member] of next.members.entries()) {
      const old = oldMembers.find(m => m.id === member.id);
      if (JSON.stringify(old) !== JSON.stringify(member)) io.to("party:" + room.code).emit("party:member", { action: "upsert", index, member });
    }
    for (const old of oldMembers) if (!next.members.some(m => m.id === old.id)) io.to("party:" + room.code).emit("party:member", { action: "remove", id: old.id });
    const patch = Object.fromEntries(Object.entries(next).filter(([key, value]) => key !== "games" && key !== "members" && JSON.stringify(value) !== JSON.stringify(prev[key])));
    if (Object.keys(patch).length) io.to("party:" + room.code).emit("party:patch", patch);
  };
  const settle = (room: PartyFile) => {
    const status = room.status;
    if (status.type !== "IN_GAME" || status.awards) return;
    const result = store.adapters.get(status.game)?.result(status.code);
    if (!result) return;
    const awards: Record<string, number> = {};
    result.ranking.forEach((seat, rank) => {
      const player = room.members.find(m => m.id === status.seatMemberIds[seat]);
      if (!player) return;
      const points = result.points?.[seat] ?? Math.max(0, status.seatMemberIds.length - rank);
      awards[player.id] = points;
      player.points += points;
    });
    room.status = { ...status, awards };
    store.save(room);
  };
  const timer = setInterval(() => { store.prune(); notifyPublic(); for (const room of store.rooms.values()) { settle(room); publish(room); } for (const code of lastViews.keys()) if (!store.rooms.has(code)) lastViews.delete(code); }, 5_000);
  timer.unref();
  // Stop pending writes before a closed server releases its room directory.
  io.httpServer?.once("close", () => {
    clearInterval(timer);
    if (publicTimer) clearTimeout(publicTimer);
    for (const swap of swaps.values()) clearTimeout(swap.timer);
    swaps.clear();
  });
  io.on("connection", socket => {
    // A fresh invitation reserves only its public room code on this socket. It cannot
    // be reissued to a different room while a mic consent button is still on screen.
    let preview: PartyFile | null = null;
    const forgetPreview = () => { if (preview) socket.leave("party-entry:" + preview.code); preview = null; };
    const watchEntry = (room: PartyFile) => { forgetPreview(); preview = room; socket.join("party-entry:" + room.code); };
    let attached: { code: string; id: string } | null = null;
    const handle = (event: string, fn: (req: any) => Record<string, unknown> | void) => socket.on(event, (req: any, ack?: Ack) => {
      try { ack?.({ ok: true, ...fn(req) }); } catch (e) { ack?.({ ok: false, error: e instanceof Error ? e.message : "房间操作失败" }); }
    });
    const bind = (room: PartyFile, member: Member) => {
      forgetPreview();
      if (attached) socket.leave("party:" + attached.code);
      const previous = sockets.get(member.id);
      if (previous && previous !== socket) {
        // The resumed seat can arrive before the old TCP connection times out.
        // Remove its voice peer on the server instead of trusting the replaced tab to acknowledge.
        (previous.data.voiceLeave as (() => void) | undefined)?.();
        previous.emit("party:replaced"); previous.leave("party:" + room.code);
      }
      attached = { code: room.code, id: member.id }; sockets.set(member.id, socket);
      socket.join("party:" + room.code); member.online = true;
      // Refresh does not implicitly end an explicit EK pause on this child.
      if (!(room.status.type === "IN_GAME" && room.status.game === "ek" &&
            member.activeSeat?.code === room.status.code))
        delete member.away;
      delete member.offlineAt;
      store.save(room); publish(room);
    };
    const auth = (req: { code: string; token: string }) => {
      const pair = store.auth(req.code, req.token);
      if (attached?.code !== pair.room.code || attached.id !== pair.member.id || sockets.get(pair.member.id) !== socket) throw Error("请先加入房间");
      return pair;
    };
    handle("room:dissolve:party", req => {
      const room = store.get(String(req?.code ?? ""));
      if (attached?.code !== room.code || attached.id !== room.hostId || sockets.get(attached.id) !== socket) throw Error("只有房主可以解散房间");
      if (room.status.type !== "LOBBY") throw Error("请先回到房间再解散");
      rmSync(join(directory, room.code + ".json"), { force: true });
      io.to("party-entry:" + room.code).emit("party:entry-closed", {code:room.code});
      store.rooms.delete(room.code);
      store.chats.delete(room.code);
      notifyPublic();
      lastViews.delete(room.code);
      reclaims.get(room)?.cancel();
      for (const member of room.members) {
        const connection = sockets.get(member.id);
        if (!connection) continue;
        (connection.data.voiceLeave as (() => void) | undefined)?.();
        connection.leave("party:" + room.code);
        sockets.delete(member.id);
        connection.emit("room:dissolved:party", { code: room.code });
      }
      return {};
    });
    socket.on("party:public-watch", () => socket.join("party-public-watch"));
    handle("party:create", req => { const { room, member } = store.create(String(req?.name ?? ""), req?.mode === "voice" ? "voice" : "text", code=>io.sockets.adapter.rooms.has("party-entry:"+code)); room.publicRoom = req?.publicRoom === true; if (room.publicRoom && store.adapters.has(req?.game)) room.recruitGame = req.game; bind(room, member); return { code: room.code, token: member.token, memberId: member.id, snapshot: store.publicView(room) }; });
    // 邀请页只需要房型；不开座，不暴露成员、聊天或房间状态。
    handle("party:entry-mode", req => { const room = store.get(String(req?.code ?? "")); watchEntry(room); return { mode:room.mode, modeVersion:room.modeVersion }; });
    handle("room:version:party", req => { const { room } = auth(req); return { version: room.version ?? 0 }; });
    handle("party:sync", req => { const { room, member } = auth(req); return { snapshot: store.publicView(room), enter: member.away ? null : member.activeSeat ?? null }; });
    handle("party:join", req => {
      const room = store.get(String(req?.code ?? ""));
      if (!req?.token && (req?.expectedMode !== undefined || req?.expectedModeVersion !== undefined) && (req.expectedMode !== room.mode || req.expectedModeVersion !== room.modeVersion || preview !== room)) {
        watchEntry(room); return { modeChanged: true, mode: room.mode, modeVersion: room.modeVersion };
      }
      const name = cutName(String(req?.name ?? ""), 16);
      const taken = new Set(room.members.map(member => seatName(member.name)));
      let displayName = name;
      if (!req?.token && req?.generatedName === true && taken.has(seatName(name))) {
        for (let suffix = 2; taken.has(seatName(displayName)); suffix++) displayName = cutName(name, 12) + suffix;
      }
      if (!req?.token && taken.has(seatName(displayName))) {
        // 同名不再自动发起「换设备认领」（玩家反馈老弹「新设备想登录」）：先问本人是接回还是换名字
        if (req?.reclaim !== true) return { nameTaken: displayName };
        if (room.members.some(member => member.activeSeat && seatName(member.name) === seatName(name) && !partyGameRotation(io, member.activeSeat.game))) throw Error("请等本局结束后再认领房间座位");
        if (reclaimFor(room).request(name, socket)) return { pending: true };
      }
      const member = req?.token ? store.auth(room.code, req.token).member : store.member(displayName);
      if (!req?.token) { if (room.members.length >= store.capacity) throw Error("房间已满"); member.seat = Array.from({ length: store.capacity }, (_, i) => i).find(i => !room.members.some(m => m.seat === i)) ?? room.members.length; room.members.push(member); room.members.sort((a, b) => (a.seat ?? 0) - (b.seat ?? 0)); }
      if (!room.members.some(m => m.id === room.hostId)) room.hostId = member.id;
      if (room.status.type === "IN_GAME" && !member.activeSeat && !room.status.seatMemberIds.includes(member.id)) {
        const status = room.status; const adapter = store.adapters.get(status.game);
        let seat: { token: string; playerId: string } | null = null;
        try { seat = adapter?.join?.(status.code, member.name) ?? null; } catch { seat = null; }
        if (seat) { member.activeSeat = { game: status.game, code: status.code, ...seat }; status.seatMemberIds.push(member.id); store.save(room); }
      }
      bind(room, member); return { code: room.code, token: member.token, memberId: member.id, snapshot: store.publicView(room), enter: room.status.type === "IN_GAME" && !(room.status.game === "ek" && member.away) ? member.activeSeat ?? null : null };
    });
    socket.on("seat:reclaim-decide:party", (req, ack) => {
      if (typeof ack !== "function") return;
      const room = attached && store.rooms.get(attached.code);
      ack({ ok: !!room && room.code === req?.code && typeof req?.id === "string" && typeof req?.allow === "boolean" && (reclaims.get(room)?.decide(req.id, socket, req.allow) ?? false) });
    });
    handle("party:kick", req => {
      const { room, member } = auth(req);
      if (room.hostId !== member.id) throw Error("只有房主可以踢人");
      const target = room.members.find(m => m.id === req.memberId);
      if (!target || target.id === member.id) throw Error("成员无效");
      const status = room.status;
      const seat = target.activeSeat;
      const hook = status.type === "IN_GAME" && seat?.game === status.game && seat.code === status.code
        ? store.adapters.get(status.game)?.preparePartyKick : undefined;
      const dismissSocket = () => {
        const targetSocket = sockets.get(target.id);
        targetSocket?.emit("party:kicked");
        (targetSocket?.data.voiceLeave as (() => void) | undefined)?.();
        targetSocket?.leave("party:" + room.code);
        sockets.delete(target.id);
      };
      if (!hook || !seat || status.type !== "IN_GAME") {
        // Keep existing game and plain party behaviour when no adapter opted in.
        dismissSocket();
        room.members = room.members.filter(m => m !== target);
        store.save(room);
        publish(room);
        return {};
      }
      settle(room);
      const settled = room.status as typeof status;
      const before = { members: room.members, status: room.status, version: room.version, updatedAt: room.updatedAt };
      const transaction = hook(seat, !!settled.awards);
      const updated = room.members.filter(m => m !== target);
      if (transaction.returnToLobby) {
        room.members = updated.map(m => {const {activeSeat, ...member} = m;return member});
        room.status = { type: "LOBBY" };
      } else {
        room.members = updated;
        room.status = { ...settled, seatMemberIds: settled.seatMemberIds.filter(id => id !== target.id), briefed: settled.briefed?.filter(id => id !== target.id) };
      }
      try { store.save(room); }
      catch (error) {
        Object.assign(room, before);
        transaction.rollback();
        throw error;
      }
      transaction.commit();
      dismissSocket();
      publish(room);
      return {};
    });
    handle("party:transfer-host", req => { const { room, member } = auth(req); if (room.hostId !== member.id) throw Error("只有房主可以转让房主"); const target = room.members.find(m => m.id === req.memberId && m.online); if (!target || target.id === member.id) throw Error("请选择在线的其他成员"); room.hostId = target.id; store.save(room); publish(room); return {}; });
    handle("party:settings", req => {
      const { room, member } = auth(req);
      if (room.hostId !== member.id) throw Error("只有房主可以修改房间设置");
      if (typeof req.publicRoom !== "boolean" || !["voice", "text"].includes(req.mode) || typeof req.description !== "string") throw Error("房间设置无效");
      const changed = req.mode !== room.mode;
      if ((changed || req.modeVersion !== undefined) && req.modeVersion !== room.modeVersion) throw Error("房间类型刚刚更新，请重新确认");
      const before = { publicRoom: room.publicRoom, description: room.description, mode: room.mode, modeVersion: room.modeVersion, version: room.version, updatedAt: room.updatedAt };
      room.publicRoom = req.publicRoom; room.description = req.description.trim().slice(0, 80);
      if (changed) { room.mode = req.mode; room.modeVersion++; }
      try { store.save(room); } catch (error) { Object.assign(room, before); throw error; }
      if (changed) {
        if (room.mode === "text") store.revokeVoice(room.code);
        io.to("party:" + room.code).to("party-entry:" + room.code).emit("party:mode", { code: room.code, mode: room.mode, modeVersion: room.modeVersion });
      }
      publish(room);
      return { mode: room.mode, modeVersion: room.modeVersion };
    });
    handle("party:recruit-stop", req => { const { room, member } = auth(req); if (room.hostId !== member.id) throw Error("只有房主可以修改"); room.recruitGame = null; store.save(room); publish(room); return {}; });
    handle("party:looking", req => { const { room, member } = auth(req); if (room.hostId !== member.id || room.status.type !== "LOBBY") throw Error("只有房主可以选游戏"); if (req.game !== null && !store.adapters.has(req.game)) throw Error("游戏尚未接入房间"); room.selectedGame = req.game; store.save(room); notifyPublic(); socket.to("party:" + room.code).emit("party:looking", { game: req.game }); return {}; });
    // The published snapshot may reference the previous chat array; never mutate it before diffing.
    handle("party:chat", req => { const { room, member } = auth(req); if (room.status.type === "IN_GAME" && room.status.game === "di") throw Error("画里有鬼本局请使用分组聊天"); const value = String(req.text ?? "").trim().slice(0, 300); if (!value) throw Error("消息为空"); const list = store.chats.get(room.code) ?? []; store.chats.set(room.code, [...list, { id: randomBytes(8).toString("hex"), memberId: member.id, text: value, at: Date.now() }].slice(-50)); store.save(room); publish(room); return {}; });
    handle("party:pause", req => {
      const { room, member } = auth(req);
      if (room.status.type !== "IN_GAME" || !member.activeSeat) throw Error("当前没有可暂离的座位");
      if (room.status.game === "ek" && req.gameCode !== room.status.code) throw Error("原牌桌已变更，没有暂离新对局");
      member.away = true; store.save(room); publish(room); return {};
    });
    handle("party:resume", req => {
      const { room, member } = auth(req);
      if (room.status.type !== "IN_GAME" || !member.activeSeat) throw Error("原座位已经关闭");
      if (room.status.game === "ek" && req.gameCode !== room.status.code) throw Error("原牌桌已变更，没有进入新对局");
      delete member.away; store.save(room); publish(room); return { enter: member.activeSeat };
    });
    handle("party:seat-move", req => { const { room, member } = auth(req); if (room.status.type !== "LOBBY") throw Error("只能在开局前换座位"); const seat = Number(req?.seat); if (!Number.isInteger(seat) || seat < 0 || seat >= store.capacity) throw Error("座位无效"); if (room.members.some(m => m.seat === seat)) throw Error("这个座位有人，请发起交换请求"); member.seat = seat; room.members.sort((a, b) => (a.seat ?? 0) - (b.seat ?? 0)); store.save(room); publish(room); return {}; });
    handle("party:swap-request", req => { const { room, member } = auth(req); if (room.status.type !== "LOBBY") throw Error("只能在开局前交换座位"); const target = room.members.find(m => m.id === req?.memberId && m.id !== member.id); if (!target || !target.online || !sockets.get(target.id)) throw Error("对方不在线"); if ([...swaps.values()].some(s => s.room === room && [s.requester, s.target].some(id => id === member.id || id === target.id))) throw Error("已有等待确认的换座请求"); const id = randomBytes(12).toString("hex"), deadline = Date.now() + 30_000; const timer = setTimeout(() => { swaps.delete(id); sockets.get(member.id)?.emit("party:swap-result", { id, ok: false, error: "交换座位请求已超时" }); sockets.get(target.id)?.emit("party:swap-result", { id, ok: false, error: "交换座位请求已超时" }); }, 30_000); timer.unref?.(); swaps.set(id, { room, requester: member.id, target: target.id, deadline, timer }); sockets.get(target.id)?.emit("party:swap-offer", { id, from: member.name, deadline }); return { id }; });
    handle("party:swap-decide", req => { const { room, member } = auth(req); const swap = swaps.get(String(req?.id ?? "")); if (!swap || swap.room !== room || swap.target !== member.id) throw Error("换座请求已失效"); clearTimeout(swap.timer); swaps.delete(String(req.id)); if (!req?.allow) { sockets.get(swap.requester)?.emit("party:swap-result", { id: req.id, ok: false, error: "对方没有同意换座" }); return {}; } if (room.status.type !== "LOBBY") throw Error("对局已开始，不能换座位"); const requester = room.members.find(m => m.id === swap.requester); if (!requester || !requester.online) throw Error("申请人已离线"); const seat = requester.seat; requester.seat = member.seat; member.seat = seat; room.members.sort((a, b) => (a.seat ?? 0) - (b.seat ?? 0)); store.save(room); publish(room); sockets.get(requester.id)?.emit("party:swap-result", { id: req.id, ok: true }); return {}; });
    handle("party:rename", req => { const { room, member } = auth(req); const name = cutName(String(req.name ?? ""), 16); if (!name) throw Error("请填写昵称"); if (room.members.some(m => m.id !== member.id && m.name === name)) throw Error("这个名字已经有人用了，换一个吧"); member.name = name; store.save(room); publish(room); return {}; });
    handle("party:emote", req => { const { room, member } = auth(req); const emojis = ["👍", "👏", "😂", "❤️", "😮", "🤔", "🎉", "🙋"]; if (!Number.isInteger(req.index) || req.index < 0 || req.index >= emojis.length) throw Error("表情无效"); io.to("party:" + room.code).emit("party:emote", { memberId: member.id, emoji: emojis[req.index], at: Date.now() }); return {}; });
    handle("party:mute", req => { const { room, member } = auth(req); if (room.hostId !== member.id) throw Error("只有房主可以静音"); const target = room.members.find(m => m.id === req.memberId); if (!target) throw Error("成员无效"); sockets.get(target.id)?.emit("voice:host-mute", { modeVersion: room.modeVersion }); return {}; });
    const start = (room: PartyFile, member: Member, req: { game: string; addBots?: boolean; settings?: unknown }, previousSeats?: string[]) => { if (room.hostId !== member.id) throw Error("只有房主可以选游戏"); if (room.status.type !== "LOBBY") throw Error("当前已在游戏中");
      const adapter = store.adapters.get(req.game); if (!adapter) throw Error("游戏尚未接入房间");
      const online = room.members.filter(m => m.online && (!previousSeats || previousSeats.includes(m.id)));
      const ordered = [...online].sort((a, b) => {
        const ai = room.nextPriority.indexOf(a.id), bi = room.nextPriority.indexOf(b.id);
        if (ai < 0 && bi < 0) return 0;
        if (ai < 0) return 1;
        if (bi < 0) return -1;
        return ai - bi;
      });
      const seatLimit = adapter.seatLimit?.(req.settings) ?? adapter.max;
      if (!Number.isInteger(seatLimit) || seatLimit < adapter.min || seatLimit > adapter.max)
        throw Error("所选玩法的人数限制无效");
      const playing = ordered.slice(0, seatLimit), waiting = ordered.slice(seatLimit);
      const addBots = req.addBots && adapter.bots ? adapter.game === "dbd" && playing.length === 1 ? 4 : Math.max(0, adapter.min - playing.length) : 0;
      if (!playing.length) throw Error("房间里还没有在线的人");
      // 人不够也能开：先把大家带进游戏房间等人，人齐后在游戏里开始（后进派对的人会自动坐进来）
      // 不再自动开局：所有游戏都先进各自的准备界面，大家看完规则、房主在游戏里点开始才开局（人不够时也在这里等人）
      const short = true;
      let deckScope: string | undefined;
      if (adapter.game === "cz") {
        if (!room.czDeckKey) {
          room.czDeckKey = randomBytes(16).toString("hex");
          // Persist the envelope key before a child room could consume a card.
          store.save(room);
        }
        deckScope = room.czDeckKey;
      }
      const result = adapter.start(playing.map(m => ({ name: m.name })), { addBots, settings: req.settings, short, ...(deckScope ? { deckScope } : {}), ...((adapter.syncWaitingHost || adapter.syncHostSeat) ? { hostIndex: playing.findIndex(m => m.id === room.hostId) } : {}) });
      if (result.seats.length !== playing.length) throw Error("游戏适配器返回的座位数不符");
      io.to("party:" + room.code).emit("party:launch", { game: adapter.game, at: Date.now() });
      if (room.recruitGame !== adapter.game) room.recruitGame = null;
      room.nextPriority = waiting.map(m => m.id); room.status = { type: "IN_GAME", game: adapter.game, code: result.code, seatMemberIds: playing.map(m => m.id) };
      playing.forEach((m, i) => {
        if (adapter.game === "ek") delete m.away;
        m.activeSeat = { game: adapter.game, code: result.code, ...result.seats[i] };
        sockets.get(m.id)?.emit("party:enter", m.activeSeat);
      });
      waiting.forEach(m => sockets.get(m.id)?.emit("party:spectate", { game: adapter.game, code: result.code, message: "本局人满，你在观战，下局优先" }));
      store.save(room);
      publish(room);
      return {};
    };
    handle("party:start", req => { const { room, member } = auth(req); return start(room, member, req); });
    handle("party:briefed", req => {
      const { room, member } = auth(req);
      const status = room.status;
      if (status.type !== "IN_GAME" || status.code !== req.gameCode || !status.seatMemberIds.includes(member.id)) throw Error("规则速览已结束");
      if (status.briefed?.includes(member.id)) return {};
      room.status = { ...status, briefed: [...(status.briefed ?? []), member.id] };
      store.save(room);
      publish(room);
      return {};
    });
    handle("party:back", req => {
      const { room, member } = auth(req);
      if (req.endEkCode !== undefined && (
        room.status.type !== "IN_GAME" || room.status.game !== "ek" || req.endEkCode !== room.status.code
      )) throw Error("原牌桌已变更，没有结束新对局");
      if (req.endArthurCode !== undefined && (
        room.status.type !== "IN_GAME" || !["avalon", "quest"].includes(room.status.game) || req.endArthurCode !== room.status.code
      )) throw Error("原牌桌已变更，没有结束新对局");
      if (room.status.type !== "IN_GAME") return {};
      settle(room);
      const ek = room.status.game === "ek";
      const arthur = room.status.game === "avalon" || room.status.game === "quest";
      if (member.id !== room.hostId && !room.status.awards) throw Error("对局尚未结束，只有房主能返回房间");
      if (ek && !room.status.awards && req.endEkCode !== room.status.code) throw Error("请先确认结束整桌炸弹猫，或选择暂离保座");
      if (arthur && !room.status.awards && req.endArthurCode !== room.status.code) throw Error("请先确认结束本桌");
      room.members.forEach(m => { delete m.activeSeat; if (ek) delete m.away; });
      room.status = { type: "LOBBY" };
      store.save(room); publish(room);
      return {};
    });
    handle("party:again", req => {
      const { room, member } = auth(req);
      if (room.hostId !== member.id) throw Error("请等房主再开一局");
      settle(room);
      const last = room.status;
      if (last.type !== "IN_GAME" || !last.awards) throw Error("这一局还没结束");
      const oldSeats = room.members.map(m => m.activeSeat);
      room.status = { type: "LOBBY" };
      room.members.forEach(m => { delete m.activeSeat; });
      try { return start(room, member, { game: last.game, addBots: true, settings: store.adapters.get(last.game)?.replaySettings?.(last.code) }, last.seatMemberIds); }
      catch (error) {
        room.status = last;
        room.members.forEach((m, i) => { m.activeSeat = oldSeats[i]; });
        throw error;
      }
    });
    handle("party:leave", req => {
      const { room, member } = auth(req);
      const status = room.status, seat = member.activeSeat;
      const pkmWaitingCode = req.pkmWaitingCode;
      // The explicit PKM waiting-room exit must not outlive that child or race its Start button.
      if (pkmWaitingCode !== undefined && (
        status.type !== "IN_GAME" || status.game !== "pkm" || status.code !== pkmWaitingCode || status.awards
      )) throw Error("原牌桌已变化，你没有离开房间");
      let transaction: ReturnType<NonNullable<PartyAdapter["preparePartyKick"]>> | undefined;
      if (status.type === "IN_GAME" && seat?.game === status.game && seat.code === status.code &&
          status.seatMemberIds.includes(member.id)) {
        const adapter = store.adapters.get(status.game);
        if (status.game === "ek") {
          // 保留炸弹猫现有的结算/回大厅处理；局中不能移座，离开后仍由系统代打。
          try { settle(room); transaction = adapter?.preparePartyKick?.(seat, !!(room.status as typeof status).awards); }
          catch { transaction = undefined; }
        } else if (!status.awards) {
          transaction = adapter?.prepareWaitingLeave?.(seat);
        }
      }
      if (pkmWaitingCode !== undefined && !transaction) throw Error("本桌已开局或座位已变化，你没有离开房间");
      const before = { members: room.members, status: room.status, version: room.version, updatedAt: room.updatedAt, hostId: room.hostId };
      room.members = room.members.filter(m => m !== member);
      if (transaction && room.status.type === "IN_GAME") {
        if (transaction.returnToLobby) {
          room.members = room.members.map(({ activeSeat, ...kept }) => kept);
          room.status = { type: "LOBBY" };
        } else {
          room.status = { ...room.status, seatMemberIds: room.status.seatMemberIds.filter(id => id !== member.id),
            briefed: room.status.briefed?.filter(id => id !== member.id) };
        }
      }
      if (room.hostId === member.id) room.hostId = room.members.find(m => m.online)?.id ?? room.members[0]?.id ?? "";
      try { store.save(room); }
      catch (error) { Object.assign(room, before); transaction?.rollback(); throw error; }
      transaction?.commit();
      (socket.data.voiceLeave as (() => void) | undefined)?.();
      sockets.delete(member.id);
      socket.leave("party:" + room.code);
      attached = null;
      publish(room);
      return {};
    });
    socket.on("disconnect", () => { if (!attached) return; const room = store.rooms.get(attached.code); const member = room?.members.find(m => m.id === attached!.id); if (room && member && sockets.get(member.id) === socket) { sockets.delete(member.id); member.online = false; member.offlineAt = Date.now(); store.save(room); publish(room); } });
  });
  return store;
}
