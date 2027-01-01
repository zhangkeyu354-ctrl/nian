import { cutName } from "./name.ts";
import { tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { randomBytes, randomInt } from "node:crypto";
import { onEngineClose } from "./engine-close.ts";
import { mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { storeSeen, seenBy, forgetSeen } from "./seen.ts";
import type { Server, Socket } from "socket.io";
import {
  createDD,
  reduceDD,
  tickDD,
  viewForDD,
  CARDS,
  cardKey,
  isWordPack,
  type WordPack,
  assertInvariants,
  type DDState,
  type Command,
} from "../../../packages/doodle-dash/src/index.ts";
import { doodleFor, partOf } from "../../../packages/doodle-dash/src/doodles.ts";
import { DD_EVENTS as E, DD_EMOTES, type DDAction, type DDSnapshot } from "../../../packages/shared/src/dd-protocol.ts";

interface Seat { id: string; name: string; token: string; ready: boolean; bot?: boolean }
export interface DDFile {
  schema: 1;
  game: "doodle-dash";
  code: string;
  version: number;
  count: number;
  family: boolean;
  wordPack?: WordPack;
  players: Seat[];
  state: DDState | null;
  seq: Record<string, number>;
  createdAt: number;
  updatedAt: number;
  seen?: Record<string, string[]>;
  usedCards?: number[];
}
interface Options { allowFixedSeed?: boolean }
function ensure(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg);
}
/** 人机一幅画要画多久（h 为 0..999）、中途分几次存档 */
const botDrawMs = (h: number) => 7000 + h * 18;
const BOT_STEPS = 8;
/** 人机猜之前等多久：要够大家看完翻画和笔画重现（网页 dd/staged.ts、dd/Replay） */
const BOT_GUESS_MS = 6000;
const GAME = new Set(["PICK", "FINISH", "ROLL", "GUESS", "JUDGE", "REPORT", "REPORT_VOTE", "NEXT", "SWAP"]);
const BOT_NAMES = ["人机阿涂", "人机小鸦", "人机墨墨", "人机点点", "人机线线", "人机圈圈"];

const KEY_TO_CARD = new Map(CARDS.map((c) => [cardKey(c.id), c.id]));
const seenCards = (keys: string[]) => keys.flatMap((k) => (KEY_TO_CARD.has(k) ? [KEY_TO_CARD.get(k)!] : []));

export class DDRoom {
  get code() { return this.file.code; }
  connections = new Map<string, number>();
  constructor(public file: DDFile, public directory: string, public options: Options = {}) {}
  static create(code: string, directory: string, options: Options = {}) {
    ensure(/^[A-Z2-9]{4}$/.test(code), "房间号无效");
    return new DDRoom(
      { schema: 1, game: "doodle-dash", code, version: 0, count: 4, family: false, players: [], state: null, seq: {}, createdAt: Date.now(), updatedAt: Date.now() },
      directory,
      options,
    );
  }
  me(token: unknown) {
    return typeof token === "string" ? this.file.players.find((p) => p.token === token) : undefined;
  }
  private transaction<T>(fn: () => T): T {
    const previous = this.file;
    this.file = structuredClone(previous);
    try {
      const r = fn();
      this.save();
      return r;
    } catch (e) {
      this.file = previous;
      throw e;
    }
  }
  claim(name: unknown) {
    ensure(!this.file.state, "对局已开始");
    ensure(typeof name === "string" && name.trim().length > 0, "请填写昵称");
    ensure(this.file.players.length < this.file.count, "房间已满");
    return this.transaction(() => {
      const p = { id: randomBytes(12).toString("hex"), token: randomBytes(32).toString("hex"), name: cutName(name, 12), ready: false };
      this.file.players.push(p);
      this.file.version++;
      return { token: p.token, playerId: p.id };
    });
  }
  action(token: string, version: number, seq: number, c: DDAction, now = Date.now()) {
    const me = this.me(token);
    ensure(me, "入座凭证无效");
    ensure(c && typeof c === "object" && typeof c.type === "string", "无效操作");
    ensure(!("actor" in c), "不能指定身份");
    ensure(Number.isSafeInteger(seq) && seq > 0, "seq必须为正整数");
    const previous = this.file.seq[me.id] ?? 0;
    if (seq <= previous) return { changed: false };
    ensure(seq === previous + 1, "操作序号不连续，请同步状态");
    // 对局中的操作由规则引擎按阶段校验，不要求版本号一致（画手和骰子的操作很密集）
    if (c.type !== "SEEN" && (!this.file.state || !GAME.has(c.type))) ensure(version === this.file.version, "状态已更新，请重新同步");
    const seat = this.file.players.findIndex((p) => p.id === me.id);
    if (["SET_SETTINGS", "START", "REMATCH", "ADD_BOT", "REMOVE_BOT", "KICK"].includes(c.type)) ensure(seat === 0, "只有房主可以操作");
    return this.transaction(() => {
      if (c.type === "SEEN") {
        storeSeen(this.file, me.id, (c as { ids: unknown }).ids);
      } else if (c.type === "REMATCH") {
        ensure(this.file.state?.phase === "FINISHED", "本局尚未结束");
        this.file.state = null;
        this.file.players.forEach((p) => (p.ready = !!p.bot));
      } else if (this.file.state) {
        ensure(GAME.has(c.type), "对局进行中不能修改大厅设置");
        this.file.state = reduceDD(this.file.state, { ...(c as object), actor: seat } as Command, now);
      } else
        switch (c.type) {
          case "SET_SETTINGS": {
            const count = c.count ?? this.file.count;
            ensure(Number.isInteger(count) && count >= 3 && count <= 7 && count >= this.file.players.length, "人数须为3至7且不少于已入座人数");
            this.file.count = count;
            if (typeof c.family === "boolean") this.file.family = c.family;
            if (c.wordPack !== undefined) {
              ensure(isWordPack(c.wordPack), "无效的词库");
              this.file.wordPack = c.wordPack;
            }
            break;
          }
          case "ADD_BOT": {
            ensure(this.file.players.length < this.file.count, "房间已满");
            const used = new Set(this.file.players.map((p) => p.name));
            const name = BOT_NAMES.find((n) => !used.has(n)) ?? "人机";
            this.file.players.push({ id: randomBytes(12).toString("hex"), token: "bot:" + randomBytes(16).toString("hex"), name, ready: true, bot: true });
            break;
          }
          case "REMOVE_BOT": {
            ensure(this.file.players[c.seat]?.bot, "这个座位不是人机");
            this.file.players.splice(c.seat, 1);
            break;
          }
          case "READY":
            this.file.players[seat].ready = !this.file.players[seat].ready;
            break;
          case "START":
            ensure(this.file.players.length === this.file.count && this.file.players.every((p) => p.ready), "人数未满或有人尚未准备");
            ensure(c.seed === undefined || this.options.allowFixedSeed, "生产房间不能指定随机种子");
            {
              const prev = this.file.state as { history?: { card?: number }[]; deck?: number[]; round?: number } | null | undefined;
              const fileAny = this.file;
              const used = new Set(fileAny.usedCards ?? []);
              if (prev?.deck) prev.deck.slice(0, (prev.round ?? 0) + 1).forEach((id) => used.add(id));
              prev?.history?.forEach((h) => h.card !== undefined && used.add(h.card));
              fileAny.usedCards = [...used].slice(-600);
              this.file.state = createDD(this.file.players.map((p) => p.name), { seed: c.seed ?? randomInt(0x100000000), family: this.file.family, wordPack: this.file.wordPack ?? "classic", avoid: [...fileAny.usedCards, ...seenCards(seenBy(this.file, this.file.players.map((p) => p.id)))] }, now);
            }
            break;
          case "KICK": {
            ensure(Number.isInteger(c.seat) && c.seat > 0 && this.file.players[c.seat], "不能移出这个座位");
            const gone = this.file.players.splice(c.seat, 1)[0];
            delete this.file.seq[gone.id];
            forgetSeen(this.file, gone.id);
            break;
          }
          case "LEAVE":
            forgetSeen(this.file, me.id);
            this.file.players.splice(seat, 1);
            break;
          default:
            throw Error("请先开始对局");
        }
      this.file.seq[me.id] = seq;
      this.file.version++;
      return { changed: true };
    });
  }
  /** 画手存草稿：不占用操作序号、不广播（画作对别人保密） */
  saveDrawing(token: string, drawing: unknown, now = Date.now()) {
    const me = this.me(token);
    ensure(me && this.file.state, "入座凭证无效");
    const seat = this.file.players.findIndex((p) => p.id === me.id);
    this.file.state = reduceDD(this.file.state, { type: "SAVE", actor: seat, drawing } as Command, now);
    this.dirty = true;
  }
  dirty = false;
  /** 计时与人机；返回是否有需要广播的变化 */
  tick(now = Date.now()) {
    const st = this.file.state;
    if (!st || st.phase === "FINISHED") return false;
    const players = this.file.players;
    const humans = (p: number) => !players[p]?.bot;
    const connected = (p: number) => (this.connections.get(players[p]?.id) ?? 0) > 0;
    const next = tickDD(st, now, { humans, connected }) ?? this.botStep(st, now);
    if (!next) {
      if (this.dirty && now - this.file.updatedAt > 3000) (this.dirty = false), this.save();
      return false;
    }
    this.file.state = next;
    this.file.version++;
    this.dirty = false;
    this.save();
    return true;
  }
  private doodle(st: DDState, bot: number, h: number) {
    return doodleFor(CARDS[st.card].words[st.pick! - 1].forms, h + bot * 1000 + st.card * 7);
  }
  private botStep(st: DDState, now: number): DDState | null {
    const bots = this.file.players.map((p, i) => (p.bot ? i : -1)).filter((i) => i >= 0);
    if (!bots.length) return null;
    const since = now - this.file.updatedAt;
    const hash = (n: number) => ((st.seed ^ Math.imul(st.round + 1, 2654435761) ^ Math.imul(n + 1, 40503)) >>> 0) % 1000;
    const act = (c: Command) => {
      try {
        return reduceDD(st, c, now);
      } catch {
        return null;
      }
    };
    if (st.phase === "PICK" && bots.includes(st.guesser) && since > 1600) {
      const ok = [1, 2, 3, 4, 5, 6, 7].filter((n) => !(st.family && CARDS[st.card].words[n - 1].starred));
      return act({ type: "PICK", actor: st.guesser, number: ok[hash(9) % ok.length] });
    }
    if (st.phase === "DRAW" && !st.stopped) {
      if (st.die !== null && bots.includes(st.die) && now - st.lastRollAt > 650) return act({ type: "ROLL", actor: st.die });
      for (const b of bots)
        if (b !== st.guesser && !st.finished.includes(b) && now - st.drawStart > botDrawMs(hash(b)))
          return act({ type: "FINISH", actor: b, drawing: partOf(this.doodle(st, b, hash(b + 50)), 1, BOT_STEPS + 1) });
      // 人机边画边存，被骰子叫停时留下画到一半的画（和真人一样，不广播）
      for (const b of bots) {
        if (b === st.guesser || st.finished.includes(b)) continue;
        const step = Math.min(BOT_STEPS, Math.floor(((now - st.drawStart) / botDrawMs(hash(b))) * BOT_STEPS));
        if (step <= st.drawings[b].rev) continue;
        this.file.state = reduceDD(this.file.state!, { type: "SAVE", actor: b, drawing: partOf(this.doodle(st, b, hash(b + 50)), step / BOT_STEPS, step) }, now);
        this.dirty = true;
      }
    }
    if (st.phase === "REVEAL") {
      if (st.vote && since > 1800) for (const b of bots) if (b !== st.guesser && !(b in st.vote.votes)) return act({ type: "JUDGE", actor: b, accept: false });
      if (st.violation && since > 1800) for (const b of bots) if (!(b in st.violation.votes) && b !== st.violation.artist) return act({ type: "REPORT_VOTE", actor: b, accept: false });
      if (!st.vote && !st.violation && bots.includes(st.guesser) && since > BOT_GUESS_MS) {
        const pool = CARDS[st.card].words;
        const guess = hash(st.groupIndex + 77) % 3 === 0 ? pool[st.pick! - 1].forms[0] : pool[(st.pick! + st.groupIndex) % 7].forms[0];
        return act({ type: "GUESS", actor: st.guesser, text: guess });
      }
    }
    if (st.phase === "RESULT") for (const b of bots) if (!st.ready.includes(b)) return act({ type: "NEXT", actor: b });
    return null;
  }
  snapshot(token?: string, now = Date.now()): DDSnapshot {
    const me = this.me(token);
    const seat = me ? this.file.players.findIndex((p) => p.id === me.id) : -1;
    return {
      code: this.file.code,
      version: this.file.version,
      mySeat: me?.id ?? null,
      hostId: this.file.players[0]?.id ?? null,
      count: this.file.count,
      family: this.file.family,
      wordPack: this.file.wordPack ?? "classic",
      players: this.file.players.map((p, seat) => ({ id: p.id, name: p.name, seat, ready: p.ready, bot: !!p.bot, connected: (this.connections.get(p.id) ?? 0) > 0 })),
      view: me && this.file.state ? viewForDD(this.file.state, seat) : null,
      serverNow: now,
      ...(me ? { nextSeq: (this.file.seq[me.id] ?? 0) + 1 } : {}),
    };
  }
  save() {
    this.file.updatedAt = Date.now();
    mkdirSync(this.directory, { recursive: true });
    const path = join(this.directory, this.file.code + ".json");
    writeFileSync(path + ".tmp", JSON.stringify(this.file), { mode: 0o600 });
    renameSync(path + ".tmp", path);
  }
}

export function attachDoodleDash(io: Server, directory: string, opts: { maxRooms: number; idleMs: number; allowFixedSeed?: boolean }) {
  mkdirSync(directory, { recursive: true });
  const rooms = new Map<string, DDRoom>();
  for (const name of readdirSync(directory)) {
    if (!/^[A-Z2-9]{4}\.json$/.test(name)) continue;
    try {
      const f = JSON.parse(readFileSync(join(directory, name), "utf8")) as DDFile;
      ensure(f.schema === 1 && f.game === "doodle-dash" && f.code + ".json" === name && f.count >= 3 && f.count <= 7 && Array.isArray(f.players), "存档结构无效");
      if (f.state) assertInvariants(f.state);
      rooms.set(f.code, new DDRoom(f, directory, opts));
    } catch {
      console.warn("无法恢复秒懂房间", name);
    }
  }
  const channel = (code: string) => "dd:" + code;
  const lifecycle = tokenRoomLifecycle(io, "dd", rooms, directory, channel);
  const broadcast = (r: DDRoom) => {
    lifecycle.refresh(r);
    for (const id of io.sockets.adapter.rooms.get(channel(r.file.code)) ?? []) {
      const s = io.sockets.sockets.get(id);
      if (s) s.emit(E.update, r.snapshot(s.data.ddToken));
    }
  };
  const botTimer = setInterval(() => {
    for (const r of rooms.values())
      try {
        if (r.tick()) broadcast(r);
      } catch (e) {
        console.warn("秒懂人机出错", r.file.code, e);
      }
  }, 300);
  botTimer.unref();
  const timer = setInterval(() => {
    for (const [code, r] of rooms)
      if (Date.now() - r.file.updatedAt > opts.idleMs && !io.sockets.adapter.rooms.get(channel(code))?.size) {
        rooms.delete(code);
        rmSync(join(directory, code + ".json"), { force: true });
      }
  }, 60_000);
  timer.unref();
  onEngineClose(io, () => { clearInterval(botTimer); clearInterval(timer); for (const r of rooms.values()) if (r.dirty) { r.dirty = false; r.save(); } });
  io.on("connection", (socket: Socket) => {
    const leave = () => {
      const r = socket.data.ddRoom as DDRoom | undefined;
      if (r) {
        const p = r.me(socket.data.ddToken);
        if (p) r.connections.set(p.id, Math.max(0, (r.connections.get(p.id) ?? 1) - 1));
        socket.leave(channel(r.file.code));
        broadcast(r);
      }
      socket.data.ddRoom = undefined;
      socket.data.ddToken = undefined;
    };
    const attach = (r: DDRoom, token?: string) => {
      leave();
      socket.data.ddRoom = r;
      socket.data.ddToken = token;
      const p = r.me(token);
      if (p) r.connections.set(p.id, (r.connections.get(p.id) ?? 0) + 1);
      socket.join(channel(r.file.code));
    };
    const handle = (event: string, fn: (req: any) => object) =>
      socket.on(event, (req: any, ack: any) => {
        if (typeof ack !== "function") return;
        try {
          ack({ ok: true, ...fn(req ?? {}) });
        } catch (e) {
          ack({ ok: false, error: e instanceof Error ? e.message : "操作失败" });
        }
      });
    const find = (code: unknown) => {
      const r = typeof code === "string" ? rooms.get(code.toUpperCase()) : undefined;
      ensure(r, "房间不存在");
      return r;
    };
    handle(E.create, () => {
      ensure(rooms.size < opts.maxRooms, "房间数量已满");
      let code: string;
      do code = Array.from({ length: 4 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(32)]).join("");
      while (rooms.has(code));
      const r = DDRoom.create(code, directory, opts);
      r.save();
      rooms.set(code, r);
      return { code };
    });
    handle(E.join, (req) => {
      const r = find(req.code);
      if (req.token !== undefined && !r.me(req.token)) {
        attach(r);
        return { ok: false, replaced: true, error: "座位已在其他设备登录", snapshot: r.snapshot() };
      }
      attach(r, req.token);
      broadcast(r);
      return { snapshot: r.snapshot(req.token) };
    });
    handle(E.claim, (req) => {
      const r = find(req.code);
      ensure(!r.me(socket.data.ddToken), "已经入座");
      const name = cutName(String(req.name ?? ""), 12);
      if (lifecycle.forRoom(r).request(name, socket)) return { pending: true };
      const claim = r.claim(req.name);
      attach(r, claim.token);
      broadcast(r);
      return { ...claim, snapshot: r.snapshot(claim.token) };
    });
    lifecycle.attach(socket, broadcast);
    handle(E.action, (req) => {
      const r = find(req.code);
      ensure(socket.data.ddRoom === r && socket.data.ddToken === req.token && r.me(req.token), "请重新连接房间");
      try {
        const change = r.action(req.token, req.version, req.seq, req.action);
        if (change.changed) {
          if (!r.me(req.token)) attach(r);
          broadcast(r);
        }
        return { consumed: change.changed, snapshot: r.snapshot(socket.data.ddToken) };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : "操作失败", consumed: false, snapshot: r.snapshot(req.token) };
      }
    });
    handle("dd:save", (req) => {
      const r = find(req.code);
      ensure(socket.data.ddRoom === r && socket.data.ddToken === req.token, "请重新连接房间");
      r.saveDrawing(req.token, req.drawing);
      return {};
    });
    let lastEmote = 0;
    handle(E.emote, (req) => {
      const r = socket.data.ddRoom as DDRoom | undefined;
      const me = r?.me(socket.data.ddToken);
      ensure(r && me, "请先入座");
      ensure((DD_EMOTES as readonly string[]).includes(req.emoji), "表情无效");
      const now = Date.now();
      ensure(now - lastEmote > 1200, "发太快了");
      lastEmote = now;
      const seat = r.file.players.findIndex((p) => p.id === me.id);
      io.to(channel(r.file.code)).emit(E.emoted, { seat, emoji: req.emoji, at: now });
      return {};
    });
    socket.on("disconnect", leave);
  });
  return { rooms, broadcast, close: () => (clearInterval(timer), clearInterval(botTimer)) };
}
