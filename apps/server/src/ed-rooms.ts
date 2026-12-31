import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { apply, applyFilm, cleanTale, feats, GOLEMS as STORY, improve, newTale, tally, TALE, TALE_LEVELS, fits, LEVELS, PERKS, SEATS, setup, STAGES, waiting, type Ev, type Level, type Move, type Seatcol, type Stage, type StarSrc, type State, type Tale } from "../../../packages/eternal-decks/src/engine.ts";
import { hint, rank, think } from "../../../packages/eternal-decks/src/bot.ts";
import { beatMs } from "../../../packages/eternal-decks/src/show.ts";
import { eventFor, framesFor, viewFor } from "../../../packages/eternal-decks/src/view.ts";
import { ED_DEFAULT, ED_EVENTS, EMOTES, type EdAction, type EdProgress, type EdSettings, type EdSnapshot, type Emote, type Pace } from "../../../packages/eternal-decks/src/protocol.ts";
import { afterEmpty } from "./empty-table.ts";
import { onEngineClose } from "./engine-close.ts";
import { attachSaves, saveStoreBeside, type SaveLink, type SaveStore } from "./saves.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";

/** 电脑每一步之间停一下，让真人看清它做了什么。 */
/** 服务器忙的时候，一步最多想这么久 */
const ED_BRAIN_MS = 5000;
export const ED_BOT_MS = 1100;
/** 验收脚本用：把电脑和动画一起调快，正式环境不设。 */
const PACE = Number(process.env.ED_PACE) || 1;
/** 录像时把时间放慢拍，倒计时跟着慢，报出去的秒数不变 */
const DRAG = Math.max(1, PACE);
/** 断线满这么久、且还有真人在桌上，才由电脑代打；回来就停。 */
export const ED_OFFLINE_MS = 45_000;
/** 每一步给多少秒。到点由电脑替他走一步。 */
export const ED_LIMIT = { first: 90, turn: 150, ask: 80 } as const;
export const MIN = 2, MAX = 4;
const RATE: Record<Pace, number> = { none: Infinity, slow: 1.8, normal: 1, fast: .5 };
const GOLEMS: Record<Seatcol, string> = { R: "红魔像", B: "蓝魔像", G: "绿魔像", Y: "黄魔像" }, HEROES: Record<Seatcol, string> = { R: "天马", B: "巴龙", G: "灯神", Y: "九尾狐" };

type Seat = { id: string; name: string; token: string; bot?: true };
type EdFile = { schema: 1; code: string; createdAt: number; updatedAt: number; version: number; hostId: string | null; players: Seat[]; state: State | null; settings: EdSettings; match: number; /** 这桌过了的关，写成 A:beginner */ cleared: string[]; tries: Record<string, number>; /** 每一关做到过的挑战 */ best: Record<string, string[]>; /** 单人故事模式的记录 */ tale?: Tale | null; log: Ev[]; /** 存档码，和存到第几局 */ saveCode?: string | null; saved?: number };
const levelKey = (x: { stage: Stage; level: Level }) => `${x.stage}:${x.level}`;
const okLevel = (stage: unknown, level: unknown): boolean => typeof stage === "string" && Object.hasOwn(STAGES, stage) && STAGES[stage as Stage].levels.includes(level as Level);
const okKey = (k: string) => okLevel(...(k.split(":") as [string, string]));
/** 过了一关接着打哪一关：同一难度的下一章；打完一轮就升一级 */
export function nextLevel(x: { stage: Stage; level: Level }): { stage: Stage; level: Level } {
  const order: Stage[] = ["P", "A", "B", "C", "D", "E", "F"], to = order[order.indexOf(x.stage) + 1];
  if (x.stage === "F") return { stage: "A", level: "standard" }; if (to === "F") return { stage: "F", level: "expert" }; return { stage: to, level: STAGES[to].levels.includes(x.level) ? x.level : "beginner" };
}
/** 桌上只有一个人、选了故事模式 */
const onTale = (f: EdFile) => f.state ? !!f.state.tale : f.settings.tale && f.players.length === 1;
/** 房号会重复用，要带上创建时间才分得清 */
const roomKey = (f: { code: string; createdAt: number }) => `ed:${f.code}:${f.createdAt}`;
const cleanProgress = (raw: unknown): EdProgress | null => {
  const p = raw as Partial<EdProgress> | null; if (!p || typeof p !== "object" || !okLevel(p.stage, p.level) || !Array.isArray(p.cleared)) return null;
  const pickMap = <T>(m: unknown, ok: (v: unknown) => v is T) => m && typeof m === "object" ? Object.fromEntries(Object.entries(m).filter((e): e is [string, T] => okKey(e[0]) && ok(e[1]))) : {};
  return { stage: p.stage!, level: p.level!, cleared: [...new Set(p.cleared.filter(k => typeof k === "string" && okKey(k)))], tries: pickMap(p.tries, (v): v is number => Number.isInteger(v) && (v as number) > 0), best: pickMap(p.best, (v): v is string[] => Array.isArray(v) && v.every(x => typeof x === "string" && x.length < 12)), tale: cleanTale(p.tale), story: p.story === true };
};
type Options = { clock?: () => number; maxRooms?: number; idleMs?: number };

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE = /^[A-HJ-NP-Z2-9]{4}$/;
const channel = (code: string) => "ed:" + code;
const fail = (message: string): never => { throw Error(message); };
const cleanName = (v: unknown) => typeof v === "string" ? Array.from(v.trim().replace(/[\p{Cc}\p{Cf}]/gu, "")).slice(0, 12).join("") : "";
/** 只有开局前改选项才核对版本。局里别人随时在动，能不能做由引擎判断。 */
const strict = (action: unknown) => ["START", "SETTINGS"].includes((action as EdAction | undefined)?.type ?? "");

export class EdRoom {
  connections = new Map<string, number>();
  partyHostId: string | null = null;
  private away = new Map<string, number>();
  private emotes = new Map<string, { k: Emote; at: number }>();
  private emoteKey = 0;
  /** 刚刚这一步的演出，只留在内存里 */
  private film: { seq: number; from: State; list: { e: Ev; s: State }[] } | null = null;
  /** 电脑正在想的那一步：分好多小段想，不耽误别的房间 */
  private brain: { key: string; from: number; run: ReturnType<typeof think>; move?: Move | null } | null = null;
  /** 现在这一步从什么时候开始、到什么时候为止。 */
  private step = { key: "", from: 0, until: 0, total: 0 };
  /** 每个人什么时候会自己动：电脑，还有手里。 */
  private think = new Map<string, number>();
  /** 演到哪件事、什么时候演完。 */
  private shown = { match: -1, seq: 0, until: 0 };
  private empty = false;
  constructor(public file: EdFile, readonly directory: string, readonly now: () => number) {}
  get code() { return this.file.code; }
  get phase() { return this.file.state?.step ?? "lobby"; }
  get playerCount() { return this.file.players.length; }
  live(p: Seat | undefined) { return !!p && (!!p.bot || !!this.connections.get(p.id)); }
  humansHere() { return this.file.players.some(p => !p.bot && !!this.connections.get(p.id)); }
  me(token: unknown) { return typeof token === "string" ? this.file.players.find(x => x.token === token && !x.bot) : undefined; }
  private newBot() {
    const names = ["银杏", "山雀", "陶罐", "风铃"], used = this.file.players.map(p => p.name);
    const name = "电脑·" + (names.find(n => !used.includes("电脑·" + n)) ?? names[0]);
    this.file.players.push({ id: "bot-" + randomBytes(10).toString("hex"), token: randomBytes(24).toString("hex"), name, bot: true });
  }
  /** 派对房开局时补电脑。 */
  addBots(n: number) { for (let i = 0; i < n && this.playerCount < MAX; i++) this.transact(() => this.newBot()); }
  save() {
    const f = this.file, target = join(this.directory, f.code + ".json");
    f.updatedAt = this.now(); mkdirSync(this.directory, { recursive: true });
    try { writeFileSync(target + ".tmp", JSON.stringify(f), { mode: 0o600 }); renameSync(target + ".tmp", target); }
    catch { try { rmSync(target + ".tmp", { force: true }); } catch { /* 临时文件清不掉不影响 */ } fail("保存房间失败，请重试"); }
  }
  transact<T>(change: () => T): T {
    const old = structuredClone(this.file);
    try { const result = change(); this.file.version++; this.save(); return result; } catch (error) { this.file = old; throw error; }
  }
  claim(raw: unknown) {
    if (this.phase !== "lobby") fail("本局已开始，请等待下一局");
    if (this.playerCount >= MAX) fail("房间座位已满");
    const name = cleanName(raw) || fail("请填写昵称");
    return this.transact(() => {
      const seat: Seat = { id: randomBytes(12).toString("hex"), token: randomBytes(24).toString("hex"), name };
      this.file.players.push(seat); this.file.hostId ??= seat.id; return { token: seat.token, playerId: seat.id };
    });
  }
  /** 单人时一个人管三席：轮到哪一席就算哪一席 */
  private seatOf(id: string) { const f = this.file, i = f.players.findIndex(p => p.id === id); return f.state?.cfg.solo && i === 0 ? waiting(f.state)[0] ?? 0 : i; }
  private play(seat: number, move: Move) {
    const f = this.file, s = f.state ?? fail("请先开局"); if (seat < 0) fail("请先坐下");
    const from = structuredClone(s), was = s.step; let list: { e: Ev; s: State }[] = [];
    this.transact(() => {
      list = applyFilm(this.file.state!, seat, move, randomInt); const g = this.file, t = g.state!; g.log = [...g.log, ...list.map(x => x.e).filter(e => !["draw", "turn", "clear"].includes(e.t))].slice(-90);
      if (t.step === "over" && was !== "over" && t.result?.win && !t.tale) { const k = levelKey(t.cfg); if (!g.cleared.includes(k)) g.cleared.push(k); g.best[k] = [...new Set([...(g.best[k] ?? []), ...feats(t)])]; }
    });
    { const g = this.file; if (g.state?.tale) { g.tale = structuredClone(g.state.tale); if (g.state.result && ["LIGHT", "OPEN", "OUT"].includes(move.type)) g.saved = -1; } }
    if (list.length) this.film = { seq: list[0].e.n, from, list };
  }
  /** 闯关进度：接下来打哪关、过了哪些、每关试了几次 */
  progress(): EdProgress { const f = this.file, s = f.state, at = s ? { stage: s.cfg.stage, level: s.cfg.level } : f.settings, to = s?.result?.win && !s.tale ? nextLevel(at) : s?.tale ? f.settings : at; return { stage: to.stage, level: to.level, cleared: [...f.cleared], tries: { ...f.tries }, best: { ...f.best }, tale: f.tale ?? null, story: onTale(f) }; }
  /** 把一份进度装进还没开局的房间 */
  loadProgress(raw: unknown, saveCode: string | null = null) {
    if (this.phase !== "lobby") fail("开局以后不能读档"); const p = cleanProgress(raw) ?? fail("这份存档读不出来");
    this.transact(() => { const f = this.file; f.settings = { ...f.settings, stage: p.stage, level: p.level }; f.cleared = p.cleared; f.tries = p.tries; f.best = p.best; f.saveCode = saveCode; f.tale = p.tale ?? null; f.settings.tale = !!p.story && !!p.tale; if (p.tale) f.settings.taleLevel = p.tale.level; });
  }
  /** 打完一局还没存过就存一次 */
  keep(write: (p: EdProgress) => string | null) {
    const f = this.file; if (f.state?.step !== "over" || f.saved === f.match) return;
    f.saved = f.match; f.saveCode = write(this.progress()) ?? f.saveCode ?? null; this.save();
  }
  /** 每个座位是什么颜色：自己选的优先，撞了或没选就按红蓝绿黄补 */
  colors(): Seatcol[] {
    const f = this.file, out: (Seatcol | undefined)[] = f.players.map(() => undefined), left = new Set(SEATS);
    f.players.forEach((p, i) => { const c = f.settings.colors[p.id]; if (c && left.has(c)) { out[i] = c; left.delete(c); } }); return out.map(c => { if (c) return c; const x = [...left][0]; left.delete(x); return x; });
  }
  command(id: string, action: EdAction, party: boolean) {
    const f = this.file, isHost = id === (party ? this.partyHostId : f.hostId), seat = this.seatOf(id);
    if (!action || typeof action !== "object") fail("请求格式错误");
    const lobby = this.phase === "lobby", target = () => f.players.find(p => p.id === (action as { target?: string }).target) ?? fail("该玩家已离开房间");
    switch (action.type) {
      case "START":
      case "NEXT": {
        const next = action.type === "NEXT", over = this.phase === "over"; if (party && over) fail("请回到房间开始下一局"); if (!isHost || !(next ? over : lobby || over)) fail("仅房主可以开局");
        if (f.players.some(p => !this.live(p))) fail("请等所有玩家进入房间再开局");
        if (next && f.state!.result?.win && !f.state!.tale) f.settings = { ...f.settings, ...nextLevel(f.state!.cfg) };
        { const x = f.settings; if (!onTale(f) && !fits(x.stage, x.level)) fail("这一关没有这个难度"); if (f.players.length < 1) fail("先坐下再开局"); }
        this.transact(() => {
          const f = this.file; if (onTale(f)) {
            if (!f.tale || f.tale.at >= TALE.length) f.tale = newTale(f.settings.taleLevel); const t = f.tale;
            f.state = setup({ stage: TALE[t.at], level: t.level, n: 3, colors: [...STORY.map(g => g.col), "B"], solo: { main: 0 }, tale: true }, randomInt, t); f.match++; f.log = []; return;
          }
          const x = f.settings, solo = f.players.length === 1, mine = this.colors(), colors = [...mine, ...SEATS.filter(c => !mine.includes(c))], n = solo ? 3 : f.players.length, k = levelKey(x), main = Math.min(2, Math.max(0, x.main));
          f.state = setup({ stage: x.stage, level: x.level, n, colors, ...(solo ? { solo: { main } } : { perks: f.players.map(p => x.perks[p.id] ?? null) }), ...(x.first && x.stage === "A" && x.level === "beginner" ? { first: true } : {}), ...(x.stage === "A" ? { goal: x.level === "plus" ? 4 : x.goal, ...(x.less.length ? { less: x.less } : {}) } : {}) }, randomInt);
          f.match++; f.tries[k] = (f.tries[k] ?? 0) + 1; f.log = [];
        }); this.film = null; this.brain = null;
        return;
      }
      case "RESTART":
        if (party) fail("请回到房间开始下一局");
        if (!isHost || this.phase !== "over") fail("仅房主可以重开");
        this.transact(() => { this.file.state = null; }); this.film = null; return;
      case "TALE_NEW": if (!isHost || !lobby) fail("仅房主可以在开局前重来"); this.transact(() => { this.file.tale = null; }); return;
      case "LIGHT": case "OPEN": case "OUT":
        if (seat < 0) fail("请先坐下"); if (!lobby) { this.play(seat, action); return; }
        this.transact(() => improve(this.file.tale ?? fail("故事还没开始"), action)); return;
      case "ADD_BOT":
        if (!isHost || !lobby) fail("只有房主可以在开局前加电脑");
        if (this.playerCount >= MAX) fail("房间座位已满");
        this.transact(() => this.newBot()); return;
      case "REMOVE_BOT":
        if (!isHost || !lobby) fail("开局后不能移出电脑"); if (!target().bot) fail("这个座位不是电脑");
        this.remove(action.target); return;
      case "KICK_OFFLINE":
        if (party || !isHost || !lobby || action.target === id) fail("只能在普通房准备阶段移出离线成员");
        if (this.live(target())) fail("该玩家已重新连接");
        this.remove(action.target); return;
      case "TRANSFER_HOST":
        if (party || !isHost || !lobby && this.phase !== "over") fail("只可在普通房候场或结算时转让房主");
        if (action.target === id || target().bot || !this.live(target())) fail("只能转给在线的其他玩家");
        this.transact(() => { f.hostId = action.target; }); return;
      case "SETTINGS": {
        if (!isHost || !lobby) fail("仅房主可以在开局前调整");
        const raw = action.settings; if (!raw || typeof raw !== "object") fail("开局选项无效");
        const next = { ...f.settings };
        if (raw.stage !== undefined || raw.level !== undefined) { const stage = raw.stage ?? next.stage, level = raw.level ?? (STAGES[stage]?.levels.includes(next.level) ? next.level : STAGES[stage]?.levels[0]); if (!okLevel(stage, level)) fail("没有这一关"); next.stage = stage; next.level = level; }
        if (raw.pace !== undefined) { if (!Object.hasOwn(RATE, raw.pace)) fail("没有这个节奏"); next.pace = raw.pace; }
        if (raw.first !== undefined) next.first = raw.first === true; if (raw.goal !== undefined) { if (![4, 5, 6].includes(raw.goal)) fail("目标是 4 到 6 颗星"); next.goal = raw.goal; }
        if (raw.less !== undefined) { const ok: StarSrc[] = ["j1", "j2", "nine", "r159", "lap4", "abil"]; if (!Array.isArray(raw.less) || !raw.less.every(x => ok.includes(x))) fail("没有这颗星星"); next.less = [...new Set(raw.less)]; }
        if (next.goal + next.less.length > 6) fail("剩下的星星不够过关了"); if (raw.main !== undefined) { if (![0, 1, 2].includes(raw.main)) fail("主魔像只能选一个"); next.main = raw.main; }
        if (raw.tale !== undefined) next.tale = raw.tale === true; if (raw.taleLevel !== undefined) { if (!TALE_LEVELS.includes(raw.taleLevel)) fail("没有这个难度"); if (f.tale && f.tale.at < TALE.length && f.tale.level !== raw.taleLevel) fail("故事打到一半，不能换难度"); next.taleLevel = raw.taleLevel; }
        this.transact(() => { f.settings = next; }); return;
      }
      case "SEAT": {
        if (seat < 0) fail("请先坐下"); if (!lobby) fail("开局后不能换"); const next = { ...f.settings, perks: { ...f.settings.perks }, colors: { ...f.settings.colors } };
        if (action.perk !== undefined) { if (action.perk === null) delete next.perks[id]; else { if (!Object.hasOwn(PERKS, action.perk)) fail("没有这个称号"); if (Object.entries(next.perks).some(([k, v]) => k !== id && v === action.perk && f.players.some(p => p.id === k))) fail("这个称号有人选了"); next.perks[id] = action.perk; } }
        if (action.color !== undefined) { if (!SEATS.includes(action.color)) fail("没有这个颜色"); if (f.players.some(p => p.id !== id && next.colors[p.id] === action.color)) fail("这个颜色有人选了"); next.colors[id] = action.color; }
        this.transact(() => { f.settings = next; }); return;
      }
      case "EMOTE": {
        if (seat < 0) fail("请先坐下"); if (!EMOTES.includes(action.emote)) fail("没有这个表情");
        const now = this.now(); if (now - (this.emotes.get(id)?.at ?? 0) < 1200) fail("慢一点"); this.emotes.set(id, { k: action.emote, at: now }); this.emoteKey++; return;
      }
      case "GIVEUP": if (!isHost) fail("只有房主可以提前结束"); this.play(Math.max(0, seat), action); return;
      case "MARK": { const real = f.players.findIndex(p => p.id === id); this.play(real, action); return; }
      default:
        this.play(seat, action);
    }
  }
  private remove(id: string) { this.transact(() => { const f = this.file; f.players = f.players.filter(p => p.id !== id); delete f.settings.perks[id]; delete f.settings.colors[id]; if (f.hostId === id) f.hostId = f.players.find(p => !p.bot)?.id ?? null; }); }
  leaveLobby(id: string) { this.remove(id); }
  private seconds(at: number) { return Math.max(0, Math.ceil((at - this.now()) / 1000 / DRAG)); }
  /** 全桌都不在时不算任何人掉线多久：从有人回来起，还没到的人重新等满时间。 */
  private trackAway() {
    const empty = !this.humansHere();
    for (const p of this.file.players) if (this.live(p)) this.away.delete(p.id); else if (empty || !this.away.has(p.id)) this.away.set(p.id, this.now());
  }
  private auto(i: number) { const p = this.file.players[i]; return !!p && !!p.bot || !!p && !this.live(p) && this.now() - (this.away.get(p.id) ?? this.now()) >= ED_OFFLINE_MS; }
  private owner(i: number) { return this.file.state?.cfg.solo ? 0 : i; }
  /** 对一下表：新发生的事要演多久，这一步从什么时候开始数。 */
  private clock() {
    const s = this.file.state, now = this.now(); if (!s || s.step === "over") { this.step = { key: "", from: 0, until: 0, total: 0 }; return; }
    // 刚重启时旧事不重演
    if (this.shown.match !== this.file.match) this.shown = { match: this.file.match, seq: s.seq > 60 ? s.seq : 0, until: now };
    if (s.seq > this.shown.seq) { this.shown.until = Math.max(this.shown.until, now) + beatMs(this.film?.list.map(x => x.e).filter(e => e.n > this.shown.seq) ?? []) * PACE; this.shown.seq = s.seq; }
    const key = [this.file.match, s.turn, s.step, s.ask ? s.ask.k + s.seats[s.ask.seat].hand.length + s.awake.length : ""].join(":");
    if (this.step.key !== key) { const total = ED_LIMIT[s.step === "second" || s.step === "after" ? "turn" : s.step] * 1000 * RATE[this.file.settings.pace] * DRAG, from = this.shown.until, end = Number.isFinite(total) && !s.cfg.solo; this.step = { key, from, until: end ? from + total : Infinity, total: end ? total : 0 }; this.think.clear(); }
  }
  /** 想一小会儿。想完了返回要走的那步，没想完返回 undefined */
  private ponder(seat: number, ms: number): Move | null | undefined {
    const s = this.file.state!, key = `${this.file.match}:${s.seq}:${seat}`; if (this.brain?.key !== key) this.brain = { key, from: performance.now(), run: think(s, seat, randomInt) };
    const b = this.brain, end = performance.now() + ms; while (b.move === undefined && performance.now() < end) { const x = b.run.next(performance.now() - b.from > ED_BRAIN_MS); if (x.done) b.move = x.value; } return b.move;
  }
  /** 定时推进：电脑、断线代打、倒计时到点。返回画面有没有变。ms 是这一下最多想多久 */
  tick(think = ED_BOT_MS, ms = 45) {
    const s = this.file.state, now = this.now(); this.trackAway(); this.clock(); if (!s || s.step === "over") return false;
    if (!this.humansHere()) { this.empty = true; return false; }
    if (this.empty) { this.empty = false; if (Number.isFinite(this.step.until)) this.step.until = afterEmpty(this.step.until, now); }
    if (now < this.step.from) { const i = waiting(s)[0]; if (s.step !== "first" && this.auto(this.owner(i))) this.ponder(i, ms); return false; }
    const late = now >= this.step.until; let i = waiting(s)[0];
    if (s.step === "first") { if (!late && !this.file.players.every((p, k) => this.auto(k))) return false; i = randomInt(s.seats.length); this.play(i, { type: "FIRST" }); this.clock(); return true; }
    const p = this.file.players[this.owner(i)]; if (!p) return false; const auto = this.auto(this.owner(i)); if (!auto && !late) return false;
    let at = this.think.get(p.id); if (at === undefined) { at = late ? now : now + ((s.step === "ask" ? 700 : think) + randomInt(500)) * PACE; this.think.set(p.id, at); }
    const move = this.ponder(i, ms); if (move === undefined || now < at) return false; this.think.delete(p.id); this.brain = null;
    try { this.play(i, move ?? rank(s, i)[0].move); } catch (error) { console.warn("ed bot", String(error)); const other = rank(this.file.state!, i).find(x => { try { apply(structuredClone(this.file.state!), i, x.move, randomInt); return true; } catch { return false; } }); if (!other) return false; this.play(i, other.move); }
    // 电脑走完把圆片摆到自己下回合想放的地方
    const t = this.file.state!; if (p.bot && t.step !== "over" && t.markOn && !t.cfg.solo) { const h = hint(t, i); if (t.seats[i].marks[0] !== h) try { this.transact(() => apply(this.file.state!, i, { type: "MARK", i: 0, at: h }, randomInt)); } catch { /* 圆片摆不了就算了 */ } }
    this.clock(); return true;
  }
  /** 在等谁变了才重新发，数字由前端自己数。 */
  waitKey() { const w = this.wait(); return (w ? w.kind + w.seat + this.step.key : "") + "e" + this.emoteKey; }
  private wait(): EdSnapshot["wait"] {
    this.clock(); const s = this.file.state; if (!s || s.step === "over" || !this.step.key) return null; const seat = s.step === "first" ? -1 : waiting(s)[0], total = Math.round(this.step.total / 1000 / DRAG), p = this.file.players[this.owner(seat)];
    if (seat >= 0 && p && !p.bot && !this.live(p) && !this.auto(this.owner(seat))) { const at = Math.min(this.step.until, (this.away.get(p.id) ?? this.now()) + ED_OFFLINE_MS); return { kind: "offline", seat, seconds: this.seconds(at), total: ED_OFFLINE_MS / 1000 }; }
    const kind = s.step === "first" ? "first" : p && this.auto(this.owner(seat)) ? "bot" : s.step === "ask" ? "ask" : "turn"; return { kind, seat, seconds: total ? Math.min(total, this.seconds(this.step.until)) : 0, total };
  }
  /** seq 是对方已经演到哪件事，更早的就不再发 */
  snapshot(p?: Seat, seq = Infinity): EdSnapshot {
    const f = this.file, s = f.state, i = f.players.findIndex(x => x.id === p?.id), solo = !!s?.cfg.solo, mine = this.colors(); this.trackAway();
    const base = f.players.map((x, k) => ({ id: x.id, name: x.name, online: this.live(x), host: x.id === (this.partyHostId ?? f.hostId), color: s && !solo ? s.seats[k].col : mine[k], ...(f.settings.perks[x.id] && !solo ? { perk: f.settings.perks[x.id] } : {}), ...(x.bot ? { bot: true } : {}), ...(!x.bot && s && this.auto(k) ? { auto: true } : {}), ...(this.emotes.has(x.id) && this.now() - this.emotes.get(x.id)!.at < 4000 ? { emote: this.emotes.get(x.id)! } : {}) }));
    const film = this.film && s && this.film.list.length && this.film.seq > seq ? framesFor(this.film.list, this.film.from, i) : null;
    return {
      code: f.code, version: f.version, mySeat: p?.id ?? null, match: f.match, settings: f.settings,
      players: solo ? s!.seats.map((q, k) => ({ ...base[0], id: k ? `golem-${k}` : base[0].id, name: s!.tale ? STORY[k].name : (s!.cfg.stage === "F" ? HEROES : GOLEMS)[q.col], color: q.col, host: k === 0 && base[0].host })) : base,
      cleared: f.cleared, tale: f.tale ?? null, saveCode: f.saveCode ?? null, tries: f.tries[levelKey(f.settings)] ?? 0, feats: s && !s.tale ? feats(s) : [], result: s?.result ?? null,
      view: s ? viewFor(s, i) : null, film, log: f.log.map(e => eventFor(e, i, solo && i >= 0)), wait: this.wait(),
    };
  }
}

export class EdRooms {
  readonly rooms = new Map<string, EdRoom>();
  saves?: SaveStore;
  onPartyHostChanged?: (room: EdRoom) => void;
  private intents = new Map<string, { code: string; at: number }>();
  constructor(readonly directory: string, readonly now: () => number = Date.now, readonly maxRooms = 300, readonly idleMs = 6 * 60 * 60 * 1000, private readonly protectedRoom: (code: string) => boolean = () => false) {
    mkdirSync(directory, { recursive: true });
    for (const file of readdirSync(directory)) {
      if (!file.endsWith(".json") || !CODE.test(file.slice(0, -5))) continue;
      try {
        const data = JSON.parse(readFileSync(join(directory, file), "utf8")) as EdFile;
        if (data.schema === 1 && file === data.code + ".json" && Array.isArray(data.players)) { data.cleared ??= []; data.tries ??= {}; data.best ??= {}; data.log ??= []; data.settings = { ...ED_DEFAULT, ...data.settings }; this.rooms.set(data.code, new EdRoom(data, directory, now)); }
      } catch { /* 坏文件跳过，不影响其他房间 */ }
    }
    this.prune();
  }
  get(code: unknown) { return typeof code === "string" ? this.rooms.get(code.toUpperCase()) : undefined; }
  setPartyHost(code: string, id: string | null) { const room = this.get(code); if (!room || room.partyHostId === id) return; room.partyHostId = id; this.onPartyHostChanged?.(room); }
  prune() {
    const now = this.now();
    for (const [k, v] of this.intents) if (now - v.at > 600_000 || !this.get(v.code)) this.intents.delete(k);
    for (const [code, room] of this.rooms) if (!room.connections.size && now - room.file.updatedAt > this.idleMs && !this.protectedRoom(code)) this.drop(code);
  }
  create(requestId?: unknown) {
    const intent = typeof requestId === "string" && /^[a-f0-9]{32}$/.test(requestId) ? requestId : null, old = intent && this.intents.get(intent);
    if (old && this.get(old.code)) return this.get(old.code)!;
    if (this.rooms.size >= this.maxRooms) this.prune();
    if (this.rooms.size >= this.maxRooms) {
      // 还是满：腾出没人连着、10 分钟没动过的旧房（最久没动的先走）。
      const now = this.now(), idle = [...this.rooms.values()].filter(r => !r.connections.size && now - r.file.updatedAt >= 600_000 && !this.protectedRoom(r.code)).sort((a, b) => a.file.updatedAt - b.file.updatedAt);
      for (const r of idle) { if (this.rooms.size < this.maxRooms) break; this.drop(r.code); }
    }
    if (this.rooms.size >= this.maxRooms) fail("房间已满，请稍后再试");
    let code: string; do code = Array.from({ length: 4 }, () => CHARS[randomInt(CHARS.length)]).join(""); while (this.rooms.has(code));
    const now = this.now(), room = new EdRoom({ schema: 1, code, createdAt: now, updatedAt: now, version: 0, hostId: null, players: [], state: null, settings: { ...ED_DEFAULT, perks: {}, colors: {} }, match: 0, cleared: [], tries: {}, best: {}, log: [] }, this.directory, this.now);
    room.save(); this.rooms.set(code, room); if (intent) this.intents.set(intent, { code, at: now });
    return room;
  }
  createParty(names: string[], hostIndex: number, bots = 0) {
    const room = this.create();
    try {
      const seats = names.map(n => room.claim(n)); room.addBots(bots);
      room.file.hostId = seats[hostIndex]?.playerId ?? seats[0]?.playerId ?? null; room.save();
      return { code: room.code, seats, tokens: seats.map(p => p.token) };
    } catch (error) { this.drop(room.code); throw error; }
  }
  /** 派对房再来一局：过了就到下一关，没过就重来；过了的关、颜色和称号都带着 */
  inherit(code: string, from: unknown) {
    const room = this.get(code), old = this.get(from); if (!room || !old || old === room || old.file.state?.step !== "over") return;
    room.transact(() => {
      const f = room.file, o = old.file, p = old.progress(), same = <T>(m: Record<string, T>) => Object.fromEntries(o.players.flatMap(q => { const now = f.players.find(x => x.name === q.name); return now && m[q.id] ? [[now.id, m[q.id]]] : []; }));
      f.settings = { ...o.settings, stage: p.stage, level: p.level, perks: same(o.settings.perks), colors: same(o.settings.colors) }; f.cleared = p.cleared; f.tries = p.tries; f.best = p.best; f.saveCode = o.saveCode ?? null; f.tale = p.tale ?? null;
    });
    // 接着写同一份存档
    const kept = this.saves?.bound(roomKey(old.file)); if (kept) this.saves!.bind(kept.id, roomKey(room.file));
  }
  joinParty(code: string, name: string) { const room = this.get(code); return room?.phase === "lobby" && room.playerCount < MAX ? room.claim(name) : null; }
  drop(code: string) { if (this.rooms.delete(code)) rmSync(join(this.directory, code + ".json"), { force: true }); }
}
export const edResult = (room: EdRoom) => room.file.state?.step === "over" ? room.file.state.result : null;

export function attachEd(io: Server, directory: string, options: Options = {}) {
  const store = new EdRooms(directory, options.clock, options.maxRooms, options.idleMs, code => !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "ed", code));
  const life = tokenRoomLifecycle(io, "ed", store.rooms, directory, channel, { socketPrefix: "ed", remove: r => store.drop(r.code) });
  const seen = new Map<string, string>();
  let link: SaveLink<EdProgress> | null = null;
  const broadcast = (r: EdRoom) => {
    try { r.keep(p => link?.write(r.code, p, r.file.saveCode) ?? null); } catch (error) { console.warn("永恒牌存档没写进去", String(error)); }
    for (const id of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) { const socket = io.sockets.sockets.get(id); if (socket?.data.edRoom === r) { socket.emit(ED_EVENTS.update, r.snapshot(r.me(socket.data.edToken), socket.data.edSeq ?? Infinity)); socket.data.edSeq = r.file.state?.seq ?? 0; } }
    seen.set(r.code, r.waitKey());
  };
  store.onPartyHostChanged = broadcast; store.saves = saveStoreBeside(directory);
  link = attachSaves<EdProgress>(io, {
    game: "ed", store: store.saves, channel,
    seat: socket => { const r = socket.data.edRoom as EdRoom | undefined, p = r?.me(socket.data.edToken); return r && p ? { code: r.code, player: p.id, name: p.name } : null; },
    room: code => { const r = store.get(code); return r ? { key: roomKey(r.file), host: r.partyHostId ?? r.file.hostId, open: r.phase === "lobby" } : null; },
    clean: cleanProgress,
    label: p => p.story && p.tale ? { title: p.tale.at >= TALE.length ? `故事打完了，${tally(p.tale).total} 分` : `故事：${STAGES[TALE[p.tale.at]].name}（${LEVELS[p.tale.level].name}）`, detail: `${tally(p.tale).total} 分` } : ({ title: p.cleared.length || Object.keys(p.tries).length ? `接下来：${STAGES[p.stage].name}（${LEVELS[p.level].name}）` : "", detail: p.cleared.length ? `过了 ${p.cleared.length} 关` : "一关还没过" }),
    load: (code, p, _slots, saveCode) => { const r = store.get(code) ?? fail("没有找到房间"); r.loadProgress(p, saveCode); broadcast(r); },
  });
  let nextPrune = 0;
  const loop = setInterval(() => {
    for (const r of store.rooms.values()) {
      try { if (r.tick() || r.file.state && r.humansHere() && seen.get(r.code) !== r.waitKey()) broadcast(r); }
      catch (error) { console.error("ed tick", error instanceof Error ? error.message : "tick failed"); }
    }
    if (Date.now() >= nextPrune) {
      nextPrune = Date.now() + 60_000;
      try { store.prune(); for (const code of seen.keys()) if (!store.rooms.has(code)) seen.delete(code); } catch (error) { console.error("ed cleanup", error instanceof Error ? error.message : "cleanup failed"); }
    }
  }, 200);
  loop.unref(); onEngineClose(io, () => clearInterval(loop));
  io.on("connection", (socket: Socket) => {
    const find = (code: unknown) => store.get(code) ?? fail("没有找到房间");
    const leave = () => {
      const previous = socket.data.edRoom as EdRoom | undefined; if (!previous) return;
      const id = previous.me(socket.data.edToken)?.id;
      if (id) { const n = previous.connections.get(id) ?? 0; if (n <= 1) previous.connections.delete(id); else previous.connections.set(id, n - 1); }
      socket.leave(channel(previous.code)); socket.data.edRoom = null; socket.data.edToken = null; socket.data.edPlayerId = null; broadcast(previous);
    };
    const attach = (r: EdRoom, token: string | null) => {
      if (socket.data.edRoom === r && socket.data.edToken === token) return;
      leave(); socket.data.edRoom = r; socket.data.edToken = token; socket.join(channel(r.code));
      const id = r.me(token)?.id ?? null; socket.data.edPlayerId = id; if (id) r.connections.set(id, (r.connections.get(id) ?? 0) + 1); broadcast(r);
    };
    const on = (event: string, fn: (req: Record<string, unknown>) => object) => socket.on(event, (raw: unknown, ack: unknown) => {
      if (typeof ack !== "function") return;
      try { ack({ ok: true, ...fn(raw && typeof raw === "object" ? raw as Record<string, unknown> : {}) }); }
      catch (e) { const error = e instanceof Error ? e.message : ""; ack({ ok: false, error: /^[\p{Script=Han}「]/u.test(error) ? error : "操作未完成，请重试" }); }
    });
    life.attach(socket, broadcast);
    on(ED_EVENTS.create, req => ({ code: store.create(req.requestId).code }));
    on(ED_EVENTS.join, req => { const r = find(req.code), p = r.me(req.token); attach(r, p?.token ?? null); socket.data.edSeq = r.file.state?.seq ?? 0; return { snapshot: r.snapshot(p), replaced: !!req.token && !p }; });
    on("ed:leave", req => { if (socket.data.edRoom?.code === req.code) leave(); return {}; });
    on(ED_EVENTS.claim, req => {
      const r = find(req.code); if (partyOwnsRoom(io, "ed", r.code)) fail("请从房间进入");
      const seated = socket.data.edRoom === r ? r.me(socket.data.edToken) : null; if (seated) return { token: seated.token };
      const name = cleanName(req.name); if (name && life.forRoom(r).request(name, socket)) return { pending: true };
      const { token } = r.claim(name); attach(r, token); return { token };
    });
    on(ED_EVENTS.act, req => {
      const r = find(req.code), p = r.me(req.token) ?? fail("请先重新确认座位");
      if (socket.data.edRoom !== r || socket.data.edToken !== p.token) fail("请先重新确认座位");
      if (req.version !== r.file.version && strict(req.action)) fail("桌面已更新，请再点一次");
      r.command(p.id, req.action as EdAction, partyOwnsRoom(io, "ed", r.code)); broadcast(r); return {};
    });
    socket.on("disconnect", leave);
  });
  return store;
}
