import { cutName } from "./name.ts";
import { attachSaves, saveStoreBeside, type SaveLink } from "./saves.ts";
import { tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import {
  BOSSES,
  BOSS_ORDER,
  CLASSES,
  RACES,
  botFor,
  canFight,
  changeHero,
  createGame,
  newCampaign,
  completePendingLoot,
  pickLoot,
  recordResult,
  reduce,
  setRemoved,
  setupFor,
  swapLoot,
  viewFor,
  type Campaign,
  type Command,
  type Difficulty,
  type GameState,
  type SetupOptions,
} from "../../../packages/boss-fighters/src/index.ts";
import {
  BF_EVENTS,
  type BFAfkAction,
  type BFAfkVote,
  type BFClientCommand,
  type BFLobbyAction,
  type BFMode,
  type BFRoomSnapshot,
} from "../../../packages/shared/src/bf-protocol.ts";
import type { Ack } from "../../../packages/shared/src/protocol.ts";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_SEATS = 4;
const MAX_PEOPLE = 8; // 含观战
const DIFFS: Difficulty[] = ["beginner", "advanced", "pro", "insane"];
const BOT_NAMES = ["机器人·阿铁", "机器人·小橡", "机器人·灰灰", "机器人·琥珀"];

interface BFPlayerFile { playerId: string; token: string; name: string; bot?: boolean }
interface BFSeatFile { id: string; name: string; race: string | null; cls: string | null; bot: boolean }

/** 存档：开局参数 + 命令列表，重启后确定性重放 */
export interface BFRoomFile {
  game: "boss-fighters";
  code: string;
  createdAt: string;
  stage: "lobby" | "game";
  hostId: string | null;
  players: BFPlayerFile[];
  seats: BFSeatFile[];
  mode: BFMode;
  bossId: string;
  difficulty: Difficulty;
  campaign: Campaign | null;
  /** 冒险团存档码：平时按人认存档（saves.ts），换了手机才用得上它 */
  campaignCode?: string | null;
  round: number;
  setup: SetupOptions | null;
  recorded: boolean;
  commands: Command[];
  vote?: { target: string; by: string; yes: string[]; expiresAt: number } | null;
  kicked?: string[];
}

const fail = (code: string): never => {
  throw new Error(code);
};

/** 自由对战：当作"刚好打到这一关"的冒险团（解锁到这一关为止，没有战利品） */
function freeSetup(f: BFRoomFile, seed: number): SetupOptions {
  const order = BOSSES[f.bossId].order;
  const c = newCampaign("自由对战", f.seats.map((s) => ({ name: s.name, race: s.race!, cls: s.cls! })));
  c.progress = order - 1;
  return setupFor(c, f.bossId, f.difficulty, seed);
}

/** 真人掉线多久后由机器人托管（毫秒） */
export const AWAY_MS = 25_000;

export class BFRoom {
  /** 掉线开始时间（playerId → 毫秒），重新连上即清除 */
  awaySince = new Map<string, number>();
  now = () => Date.now();
  state: GameState | null = null;
  connections = new Map<string, number>();
  botTimer: NodeJS.Timeout | null = null;
  /** 由房间仓库注入：按存档码读冒险团；used 表示这份存档归这个房间接着写 */
  loadCampaign?: (code: string) => { campaign: Campaign; used(): void } | null;
  constructor(public file: BFRoomFile) {
    if (file.campaign?.pendingLoot) file.campaign = completePendingLoot(file.campaign);
    if (file.setup) {
      let s = createGame(file.setup);
      for (const c of file.commands) s = reduce(s, c);
      this.state = s;
    }
  }
  get code() {
    return this.file.code;
  }
  private me(token: string) {
    return (token ? this.file.players.find((x) => x.token === token) : undefined) ?? fail("NOT_SEATED");
  }
  idByToken(token: string | null | undefined) {
    return token ? (this.file.players.find((p) => p.token === token)?.playerId ?? null) : null;
  }
  hostId(): string | null {
    // 房主跟着人走，读档、换英雄重排座位后不能换人
    const kept = this.file.seats.find((s) => !s.bot && s.id === this.file.hostId);
    if (kept) return kept.id;
    return this.file.seats.find((s) => !s.bot)?.id ?? this.file.players[0]?.playerId ?? null;
  }
  isKicked(token: string | null | undefined): boolean {
    return !!token && !!this.file.kicked?.includes(token);
  }
  voteNeed(target: string): number {
    const others = this.file.seats.filter((s) => !s.bot && s.id !== target).length;
    return Math.max(1, Math.floor(others / 2) + 1);
  }
  expireVote(now = Date.now()): boolean {
    if (this.file.vote && now >= this.file.vote.expiresAt) {
      this.file.vote = null;
      return true;
    }
    return false;
  }
  private takeover(target: string) {
    const s = this.file.seats.find((x) => x.id === target);
    if (!s || s.bot) throw new Error("BAD_ACTION");
    const p = this.file.players.find((x) => x.playerId === target);
    if (p) {
      this.file.kicked = [...(this.file.kicked ?? []), p.token].slice(-40);
      p.token = randomBytes(18).toString("base64url");
      p.bot = true;
    }
    s.bot = true;
    this.file.vote = null;
    this.file.hostId = this.hostId();
  }
  afk(token: string, action: BFAfkAction, now = Date.now()) {
    this.expireVote(now);
    const me = this.me(token).playerId;
    if (this.file.stage !== "game" || !this.state || this.over) fail("BAD_ACTION");
    if (action?.type === "TAKEOVER") {
      if (me !== this.hostId()) fail("HOST_ONLY");
      const target = String(action.target ?? "");
      if (!target || target === me) fail("BAD_ACTION");
      this.takeover(target);
      return;
    }
    if (action?.type === "VOTE_KICK") {
      const target = String(action.target ?? "");
      if (!target || target === me) fail("BAD_ACTION");
      const ts = this.file.seats.find((s) => s.id === target);
      if (!ts || ts.bot) fail("BAD_ACTION");
      const v = this.file.vote;
      if (v) {
        if (v.target !== target) fail("VOTE_ACTIVE");
        if (!v.yes.includes(me)) v.yes.push(me);
      } else {
        this.file.vote = { target, by: me, yes: [me], expiresAt: now + 60_000 };
      }
      if (this.file.vote && this.file.vote.yes.length >= this.voteNeed(target)) this.takeover(target);
      return;
    }
    if (action?.type === "VOTE_NO") {
      const v = this.file.vote;
      if (!v) return;
      if (v.target === me || v.by === me) { this.file.vote = null; return; }
      v.yes = v.yes.filter((id) => id !== me);
      if (!v.yes.length) this.file.vote = null;
      return;
    }
    fail("BAD_ACTION");
  }
  seatOf(id: string | null) {
    return id ? this.file.seats.findIndex((s) => s.id === id) : -1;
  }
  get over() {
    return !!this.state && (this.state.phase === "won" || this.state.phase === "lost");
  }
  claim(name: string) {
    const clean = cutName(name, 12);
    if (!clean) fail("NAME_REQUIRED");
    if (this.file.players.length >= MAX_PEOPLE) fail("ROOM_FULL");
    const playerId = "p" + (this.file.players.length + 1) + randomBytes(2).toString("hex");
    const token = randomBytes(18).toString("base64url");
    this.file.players.push({ playerId, token, name: clean });
    this.file.hostId ??= playerId;
    // 大厅且没开战役时自动入座；否则顶替一个机器人座位；都没有就观战
    if (this.file.stage === "lobby" && !this.file.campaign && this.file.seats.length < MAX_SEATS) {
      this.file.seats.push({ id: playerId, name: clean, race: null, cls: null, bot: false });
    } else if (this.file.stage === "lobby") {
      const bot = this.file.seats.find((s) => s.bot);
      if (bot) Object.assign(bot, { id: playerId, name: clean, bot: false });
    }
    return token;
  }
  lobby(token: string, action: BFLobbyAction) {
    const me = this.me(token);
    const f = this.file;
    const t = action?.type;
    const mySeat = this.seatOf(me.playerId);
    const inLobby = f.stage === "lobby";
    if (t === "PICK") {
      if (!inLobby) fail("ALREADY_STARTED");
      if (mySeat < 0) fail("NOT_SEATED");
      const { race, cls } = action;
      if (race !== null && !RACES.includes(race)) fail("BAD_ACTION");
      if (cls !== null && !CLASSES.includes(cls)) fail("BAD_ACTION");
      if (race && f.seats.some((s, i) => i !== mySeat && s.race === race)) fail("BF_RACE_TAKEN");
      if (f.campaign) {
        // 战役中：两场战斗之间可以换英雄和职业（官方规则）
        if (!race || !cls) fail("BAD_ACTION");
        f.campaign = changeHero(f.campaign, mySeat, race!, cls!);
      }
      f.seats[mySeat].race = race;
      f.seats[mySeat].cls = cls;
      return;
    }
    if (t === "TAKE_HERO") {
      // 读档后换角色：自己坐到第 i 位英雄上（那位是机器人就顶替，是真人就互换）
      if (!inLobby || !f.campaign) fail("BAD_ACTION");
      if (mySeat < 0) fail("NOT_SEATED");
      const i = Number(action.index);
      if (!Number.isInteger(i) || i < 0 || i >= f.seats.length || i === mySeat) fail("BAD_ACTION");
      const a = f.seats[mySeat], b = f.seats[i];
      const pa = { id: a.id, name: a.name, bot: a.bot }, pb = { id: b.id, name: b.name, bot: b.bot };
      Object.assign(a, pb);
      Object.assign(b, pa);
      f.campaign!.heroes[mySeat].name = a.name;
      f.campaign!.heroes[i].name = b.name;
      return;
    }
    if (t === "PICK_LOOT" || t === "SWAP_LOOT" || t === "SET_REMOVED") {
      if (!f.campaign) fail("BAD_ACTION");
      if (mySeat < 0) fail("NOT_SEATED");
      const c = f.campaign as Campaign;
      if (t === "PICK_LOOT") f.campaign = pickLoot(c, mySeat, String(action.card));
      else if (t === "SWAP_LOOT") f.campaign = swapLoot(c, mySeat, String(action.card));
      else f.campaign = setRemoved(c, mySeat, (action.removed ?? []).map(String));
      this.botLoot();
      return;
    }
    if (me.playerId !== this.hostId()) fail("HOST_ONLY");
    if (t === "BACK_TO_LOBBY") {
      f.vote = null;
      f.kicked = [];
      if (!this.over) fail("BF_NOT_OVER");
      f.stage = "lobby";
      return;
    }
    if (!inLobby) fail("ALREADY_STARTED");
    if (t === "ADD_BOT") {
      if (f.campaign) fail("BF_CAMPAIGN_LOCKED");
      if (f.seats.length >= MAX_SEATS) fail("ROOM_FULL");
      const used = new Set(f.seats.map((s) => s.name));
      const name = BOT_NAMES.find((n) => !used.has(n)) ?? "机器人";
      const race = RACES.find((r) => !f.seats.some((s) => s.race === r)) ?? null;
      const cls = CLASSES.find((c) => !f.seats.some((s) => s.cls === c)) ?? CLASSES[0];
      f.seats.push({ id: "bot:" + randomBytes(3).toString("hex"), name, race, cls, bot: true });
    } else if (t === "REMOVE") {
      if (f.campaign) fail("BF_CAMPAIGN_LOCKED");
      if (action.id === me.playerId) fail("BAD_ACTION");
      f.seats = f.seats.filter((s) => s.id !== action.id);
      if (!action.id.startsWith("bot:")) f.players = f.players.filter((p) => p.playerId !== action.id);
    } else if (t === "SET_MODE") {
      if (action.mode !== "single" && action.mode !== "campaign") fail("BAD_ACTION");
      f.mode = action.mode;
      if (f.mode === "campaign" && f.campaign) f.bossId = this.nextBoss();
    } else if (t === "SET_BOSS") {
      if (!BOSSES[action.bossId]) fail("BAD_ACTION");
      if (f.mode === "campaign" && f.campaign && !canFight(f.campaign, action.bossId)) fail("BF_LOCKED_BOSS");
      f.bossId = action.bossId;
    } else if (t === "SET_DIFFICULTY") {
      if (!DIFFS.includes(action.difficulty)) fail("BAD_ACTION");
      f.difficulty = action.difficulty;
    } else if (t === "LOAD_CAMPAIGN") {
      const code = String(action.code ?? "").trim().toUpperCase();
      const saved = this.loadCampaign?.(code) ?? fail("BF_NO_CAMPAIGN");
      this.adoptCampaign(saved.campaign, code);
      saved.used();
    } else if (t === "RESET_CAMPAIGN") {
      f.campaignCode = null;
      f.campaign = null;
      f.bossId = BOSS_ORDER[0];
    } else if (t === "START") {
      this.start();
    } else fail("BAD_ACTION");
  }
  /** 读档：按存档里的英雄重排座位，在房间的真人依次接手，空位由机器人补上。slots 是 playerId → 上次玩的第几位英雄 */
  adoptCampaign(saved: Campaign, code: string, slots = new Map<string, string>()) {
    const f = this.file;
    const humans = f.seats.filter((x) => !x.bot);
    if (humans.length > saved.heroes.length) fail("BF_CAMPAIGN_SIZE");
    // 先认人（上次用这台设备玩的是谁），再对昵称，都对不上的依次补到空着的英雄上
    const owner: (typeof humans[number] | undefined)[] = saved.heroes.map(() => undefined);
    let rest = humans;
    const seat = (match: (p: typeof humans[number], i: number) => boolean) => {
      for (let i = 0; i < owner.length; i++) if (!owner[i]) owner[i] = rest.find((p) => match(p, i));
      rest = rest.filter((p) => !owner.includes(p));
    };
    seat((p, i) => slots.get(p.id) === String(i));
    seat((p, i) => p.name === saved.heroes[i].name);
    for (let i = 0; i < owner.length && rest.length; i++) if (!owner[i]) owner[i] = rest.shift();
    f.seats = saved.heroes.map((h, i) => {
      const p = owner[i];
      return p ? { ...p, race: h.race, cls: h.cls } : { id: "bot:" + randomBytes(3).toString("hex"), name: h.name, race: h.race, cls: h.cls, bot: true };
    });
    saved.heroes.forEach((h, i) => (h.name = f.seats[i].name));
    f.campaign = completePendingLoot(saved);
    f.campaignCode = code;
    f.mode = "campaign";
    f.bossId = this.nextBoss();
    this.botLoot();
  }
  private nextBoss() {
    const c = this.file.campaign;
    if (!c) return BOSS_ORDER[0];
    return BOSS_ORDER.find((id) => BOSSES[id].order === c.progress + 1) ?? BOSS_ORDER[BOSS_ORDER.length - 1];
  }
  private botLoot() {
    const c = this.file.campaign;
    if (!c?.pendingLoot) return;
    this.file.seats.forEach((s, i) => {
      const p = this.file.campaign?.pendingLoot;
      if (!s.bot || !p || p.picked[i]) return;
      const free = p.offer.find((x) => !Object.values(p.picked).includes(x));
      if (free) this.file.campaign = pickLoot(this.file.campaign!, i, free);
    });
  }
  private start() {
    const f = this.file;
    if (f.seats.length < 2) fail("BF_COUNT");
    if (f.seats.some((s) => !s.race || !s.cls)) fail("BF_NOT_PICKED");
    if (new Set(f.seats.map((s) => s.race)).size !== f.seats.length) fail("BF_RACE_TAKEN");
    const seed = randomInt(2 ** 31);
    let setup: SetupOptions;
    if (f.mode === "campaign") {
      if (!f.campaign) {
        f.campaign = newCampaign("冒险团", f.seats.map((s) => ({ name: s.name, race: s.race!, cls: s.cls! })));
        f.campaignCode = Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");
      }
      if (f.campaign.pendingLoot) fail("BF_LOOT_PENDING");
      if (!canFight(f.campaign, f.bossId)) f.bossId = this.nextBoss();
      setup = setupFor(f.campaign, f.bossId, f.difficulty, seed);
      setup.heroes.forEach((h, i) => (h.name = f.seats[i].name));
    } else setup = freeSetup(f, seed);
    f.setup = setup;
    f.commands = [];
    f.recorded = false;
    f.round += 1;
    f.stage = "game";
    this.state = createGame(setup);
  }
  apply(token: string, cmd: BFClientCommand) {
    const me = this.me(token).playerId;
    if (!this.state) fail("NOT_STARTED");
    if (cmd?.version !== this.file.commands.length) fail("BF_STALE");
    const seat = this.seatOf(me);
    if (seat < 0) fail("NOT_SEATED");
    let c: Command;
    switch (cmd.type) {
      case "CHOOSE_STARTER": c = { type: "CHOOSE_STARTER", seat: Number(cmd.starter), by: seat }; break;
      case "PLAY_CARD": c = { type: "PLAY_CARD", seat, card: String(cmd.card), target: cmd.target === undefined ? undefined : Number(cmd.target) }; break;
      case "USE_ITEM": c = { type: "USE_ITEM", seat, item: cmd.item, target: cmd.target === undefined ? undefined : Number(cmd.target) }; break;
      case "END_ACTIONS": c = { type: "END_ACTIONS", seat }; break;
      case "DISCARD": c = { type: "DISCARD", seat, cards: (cmd.cards ?? []).map(String) }; break;
      case "DECIDE": c = { type: "DECIDE", seat, choice: cmd.choice === "burn" ? "burn" : "exile" }; break;
      case "GIVE_UP": c = { type: "GIVE_UP", seat }; break;
      case "PICK": c = { type: "PICK", seat, card: String(cmd.card) }; break;
      case "RETARGET": c = { type: "RETARGET", seat, attack: String(cmd.attack), target: Number(cmd.target) }; break;
      default: return fail("BAD_ACTION");
    }
    this.commit(c);
  }
  commit(c: Command) {
    this.state = reduce(this.state!, c);
    this.file.commands.push(c);
    if (this.over && this.file.mode === "campaign" && this.file.campaign && !this.file.recorded) {
      this.file.campaign = recordResult(this.file.campaign, this.state);
      this.file.recorded = true;
      this.botLoot();
      this.file.bossId = this.nextBoss();
    }
  }
  /** 轮到机器人座位时返回它要执行的命令 */
  botMove(): Command | null {
    const s = this.state;
    if (!s || this.over || this.file.stage !== "game") return null;
    for (let i = 0; i < this.file.seats.length; i++) {
      if (!this.file.seats[i].bot && !this.isAway(this.file.seats[i].id)) continue;
      const c = botFor(s, i);
      if (c) return c;
    }
    return null;
  }
  /** 真人掉线超过 AWAY_MS：轮到他时由机器人代打，回来自动接管 */
  isAway(id: string) {
    const t = this.awaySince.get(id);
    return t !== undefined && (this.connections.get(id) ?? 0) === 0 && this.now() - t >= AWAY_MS;
  }
  snapshot(me: string | null, now = Date.now(), token?: string | null): BFRoomSnapshot {
    this.expireVote(now);
    const f = this.file;
    const kicked = !me && this.isKicked(token);
    const host = this.hostId();
    const seat = !kicked ? this.seatOf(me) : -1;
    const v = f.vote && f.stage === "game" && this.state && !this.over ? f.vote : null;
    const vote: BFAfkVote | null = !kicked && v ? { target: v.target, by: v.by, yes: [...v.yes], need: this.voteNeed(v.target), expiresAt: v.expiresAt } : null;
    return {
      code: this.code,
      stage: f.stage,
      seats: f.seats.map((s) => ({
        id: s.id,
        name: s.name,
        race: s.race,
        cls: s.cls,
        bot: s.bot,
        connected: s.bot || (this.connections.get(s.id) ?? 0) > 0,
        auto: !s.bot && this.isAway(s.id),
        host: s.id === host,
      })),
      me: kicked ? null : me,
      mySeat: !kicked && this.state ? seat : -1,
      mode: f.mode,
      bossId: f.bossId,
      difficulty: f.difficulty,
      campaign: f.campaign,
      campaignCode: f.campaignCode ?? null,
      version: f.commands.length,
      round: f.round,
      view: !kicked && this.state ? viewFor(this.state, seat >= 0 ? seat : null) : null,
      vote,
      ...(kicked ? { kicked: true } : {}),
    };
  }
}

const roomKey = (room: BFRoom) => `bf:${room.code}:${room.file.createdAt}`;
const campaignLabel = (c: Campaign) => {
  // 一场都没打过的不算进度
  if (!Object.keys(c.results).length) return { title: "" };
  const next = BOSS_ORDER.find((id) => BOSSES[id].order === c.progress + 1);
  return { title: next ? `接下来：${BOSSES[next].order === 0 ? "教学关" : `第 ${BOSSES[next].order} 关`} ${BOSSES[next].name}` : "全部通关，还能回头挑战", detail: `打赢了 ${c.progress + 1} 关 · ${c.heroes.length} 位英雄` };
};
const cleanCampaign = (v: unknown): Campaign | null => {
  const c = v as Campaign | null;
  if (!c || typeof c !== "object" || !Array.isArray(c.heroes) || c.heroes.length < 2 || c.heroes.length > MAX_SEATS || !Number.isInteger(c.progress)) return null;
  if (c.heroes.some((h) => !RACES.includes(h?.race) || !CLASSES.includes(h?.cls))) return null;
  return { ...c, results: c.results ?? {}, lootStorage: c.lootStorage ?? [], pendingLoot: c.pendingLoot ?? null, gone: c.gone ?? [], heroes: c.heroes.map((h) => ({ ...h, loot: h.loot ?? [], removed: h.removed ?? [] })) };
};

export class BFRoomStore {
  rooms = new Map<string, BFRoom>();
  touched = new Map<string, number>();
  /** 2026-12-25 以前的冒险团存档，只读；读出来以后写进通用存档，存档码不变 */
  private oldCampaigns: string;
  readonly saves;
  /** 联机时由 attachBossFighters 换成会记下在场的人的那个 */
  link: SaveLink<Campaign>;
  constructor(private dir: string) {
    mkdirSync(dir, { recursive: true });
    this.oldCampaigns = join(dir, "..", "bf-campaigns");
    const saves = (this.saves = saveStoreBeside(dir));
    const key = (code: string) => { const room = this.rooms.get(code); return room && roomKey(room); };
    this.link = {
      write: (code, data, prefer) => { const k = key(code); return k ? saves.write("bf", k, data, campaignLabel(data), [], prefer) : null; },
      release: (code) => { const k = key(code); if (k) saves.release(k); },
    };
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
      try {
        const room = this.wire(new BFRoom(JSON.parse(readFileSync(join(dir, f), "utf8"))));
        // 服务器重启后大家都算掉线，没人回来的座位到时由机器人托管
        for (const s of room.file.seats) if (!s.bot) room.awaySince.set(s.id, Date.now());
        this.rooms.set(room.code, room);
        this.touched.set(room.code, statSync(join(dir, f)).mtimeMs);
      } catch (e) {
        console.warn("跳过无法恢复的魔王试炼房间", f, e instanceof Error ? e.message : e);
      }
    }
  }
  create(): BFRoom {
    let code: string;
    do code = Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");
    while (this.rooms.has(code));
    const room = new BFRoom({
      game: "boss-fighters", code, createdAt: new Date().toISOString(), stage: "lobby", hostId: null,
      players: [], seats: [], mode: "campaign", bossId: BOSS_ORDER[0], difficulty: "advanced",
      campaign: null, round: 0, setup: null, recorded: false, commands: [],
    });
    this.wire(room);
    this.rooms.set(code, room);
    this.save(room);
    return room;
  }
  wire(room: BFRoom) {
    room.loadCampaign = (code) => {
      const saved = this.saves.byCode("bf", code);
      const campaign = cleanCampaign(saved ? this.saves.read(saved.id) : this.oldCampaign(code));
      return campaign && { campaign, used: () => { if (saved) this.saves.bind(saved.id, roomKey(room)); else this.saves.release(roomKey(room)); } };
    };
    return room;
  }
  oldCampaign(code: string): unknown {
    if (!/^[A-Z0-9]{6}$/.test(code)) return null;
    try {
      return JSON.parse(readFileSync(join(this.oldCampaigns, code + ".json"), "utf8"));
    } catch {
      return null;
    }
  }
  save(room: BFRoom) {
    this.touched.set(room.code, Date.now());
    const c = room.file.campaign;
    if (!c) this.link.release(room.code);
    // 这份存档被别的房间接走以后，这里会另存一份，存档码跟着换
    else room.file.campaignCode = this.link.write(room.code, c, room.file.campaignCode) ?? room.file.campaignCode;
    const target = join(this.dir, room.code + ".json");
    writeFileSync(target + ".tmp", JSON.stringify(room.file));
    renameSync(target + ".tmp", target);
  }
  prune(maxIdleMs: number, busy: (code: string) => boolean, now = Date.now()) {
    let n = 0;
    for (const code of [...this.rooms.keys()]) {
      if (busy(code) || now - (this.touched.get(code) ?? now) < maxIdleMs) continue;
      const room = this.rooms.get(code)!;
      if (room.botTimer) clearTimeout(room.botTimer);
      this.rooms.delete(code);
      this.touched.delete(code);
      rmSync(join(this.dir, code + ".json"), { force: true });
      n++;
    }
    return n;
  }
}

export function bfErrorText(e: unknown): { error: string; code: string } {
  const code = e instanceof Error ? e.message : "ERROR";
  const map: Record<string, string> = {
    NO_ROOM: "房间不存在，请检查房间号。",
    NOT_SEATED: "你在观战，不能操作。",
    ROOM_FULL: "房间已满。",
    ALREADY_STARTED: "战斗已经开始了。",
    HOST_ONLY: "只有房主可以这样做。",
    NOT_STARTED: "战斗还没开始。",
    NAME_REQUIRED: "请填写昵称。",
    BF_STALE: "画面已更新，请再点一次。",
    BF_COUNT: "需要 2–4 名英雄（可以加机器人队友）。",
    BF_NOT_PICKED: "还有人没选好种族和职业。",
    BF_RACE_TAKEN: "这个种族已经有人选了。",
    BF_CAMPAIGN_LOCKED: "冒险团已经组建，英雄不能再换（可以让房主重开冒险团）。",
    BF_LOCKED_BOSS: "这一关还没解锁。",
    BF_LOOT_PENDING: "还有人没选战利品。",
    BF_NO_CAMPAIGN: "找不到这个冒险团存档码。",
    BF_CAMPAIGN_SIZE: "房间里的真人比这份存档的英雄多，坐不下。可以少来几个人，或者从头开始一份新的。",
    BF_NOT_OVER: "战斗还没结束。",
    TOO_MANY_ROOMS: "服务器上的房间太多了，请稍后再试。",
    VOTE_ACTIVE: "当前已有正在进行的托管投票。",
    BAD_ACTION: "操作无效。",
  };
  // 引擎的报错本身就是中文原因，直接给用户
  return { code, error: map[code] ?? code };
}

const sockRoom = (code: string) => "bf:" + code;
const BOT_DELAY = 900;

export function attachBossFighters(io: Server, dataDir: string, opts: { maxRooms: number; idleMs: number }) {
  const store = new BFRoomStore(dataDir);
  const busy = (code: string) => (io.sockets.adapter.rooms.get(sockRoom(code))?.size ?? 0) > 0;
  setInterval(() => {
    const n = store.prune(opts.idleMs, busy);
    if (n) console.log(`清理闲置魔王试炼房间 ${n} 个`);
  }, 30 * 60_000).unref();

  const lifecycle = tokenRoomLifecycle(io, "bf", store.rooms, dataDir, sockRoom, {
    seatSession: true,
    hostId: room => room.hostId(),
    save: room => store.save(room),
    remove: room => {
      rmSync(join(dataDir, room.code + ".json"), { force: true });
      store.touched.delete(room.code);
      if (room.botTimer) clearTimeout(room.botTimer);
    },
  });
  const broadcast = (room: BFRoom) => {
    lifecycle.refresh(room);
    const now = Date.now();
    for (const id of io.sockets.adapter.rooms.get(sockRoom(room.code)) ?? []) {
      const sock = io.sockets.sockets.get(id);
      if (!sock) continue;
      const tok: string | null = sock.data.bfToken ?? null;
      const seat = tok ? room.idByToken(tok) : (sock.data.bfSeat ?? null);
      sock.data.bfSeat = seat;
      sock.emit(BF_EVENTS.update, room.snapshot(seat, now, tok));
    }
  };
  store.link = attachSaves<Campaign>(io, {
    game: "bf", store: store.saves, channel: sockRoom,
    seat: (socket) => {
      const room: BFRoom | undefined = socket.data.bfRoom, i = room ? room.seatOf(socket.data.bfSeat ?? null) : -1;
      return room && i >= 0 ? { code: room.code, player: room.file.seats[i].id, name: room.file.seats[i].name, slot: String(i) } : null;
    },
    room: (code) => { const room = store.rooms.get(code); return room ? { key: roomKey(room), host: room.hostId(), open: room.file.stage === "lobby" } : null; },
    clean: cleanCampaign, label: campaignLabel, old: (code) => store.oldCampaign(code),
    load: (code, data, slots, saveCode) => {
      const room = store.rooms.get(code)!;
      try { room.adoptCampaign(data, saveCode, slots); } catch (e) { throw Error(bfErrorText(e).error); }
      store.save(room);
      broadcast(room);
    },
  });
  setInterval(() => {
    const now = Date.now();
    for (const room of store.rooms.values()) {
      if (room.expireVote(now)) { store.save(room); broadcast(room); }
    }
  }, 1000).unref();
  /** 机器人一步一步出手，留出时间给画面播放 */
  const runBots = (room: BFRoom) => {
    if (room.botTimer) return;
    if (!room.botMove()) return;
    room.botTimer = setTimeout(() => {
      room.botTimer = null;
      try {
        const c = room.botMove();
        if (c) {
          room.commit(c);
          store.save(room);
          broadcast(room);
        }
      } catch (e) {
        console.warn("魔王试炼机器人出错", room.code, e instanceof Error ? e.message : e);
        return;
      }
      runBots(room);
    }, BOT_DELAY);
    room.botTimer.unref?.();
  };
  for (const room of store.rooms.values()) runBots(room);
  const find = (code: unknown) => store.rooms.get(String(code ?? "").toUpperCase());

  io.on("connection", (socket: Socket) => {
    const leave = () => {
      const room: BFRoom | undefined = socket.data.bfRoom;
      const seat: string | null = socket.data.bfSeat ?? null;
      if (room && seat) {
        room.connections.set(seat, Math.max(0, (room.connections.get(seat) ?? 1) - 1));
        if ((room.connections.get(seat) ?? 0) === 0) {
          room.awaySince.set(seat, Date.now());
          // 到时间还没回来：广播"托管中"并让机器人接手
          setTimeout(() => {
            if (store.rooms.get(room.code) === room && room.isAway(seat)) {
              broadcast(room);
              runBots(room);
            }
          }, AWAY_MS + 200).unref?.();
        }
        broadcast(room);
      }
    };
    const attach = (room: BFRoom, seat: string | null) => {
      if (socket.data.bfRoom && socket.data.bfRoom !== room) {
        leave();
        socket.leave(sockRoom(socket.data.bfRoom.code));
        socket.data.bfSeat = null;
      }
      if (seat && socket.data.bfSeat !== seat) room.connections.set(seat, (room.connections.get(seat) ?? 0) + 1);
      if (seat) room.awaySince.delete(seat);
      socket.data.bfRoom = room;
      socket.data.bfSeat = seat;
      socket.join(sockRoom(room.code));
    };
    const guarded =
      <T>(fn: (req: any) => T) =>
      (req: unknown, ack: (a: Ack<any>) => void) => {
        if (typeof ack !== "function") return;
        try {
          ack({ ok: true, ...(fn(req) as object) });
        } catch (e) {
          ack({ ok: false, ...bfErrorText(e) });
        }
      };
    socket.on(BF_EVENTS.create, guarded(() => {
      if (store.rooms.size >= opts.maxRooms) {
        store.prune(opts.idleMs, busy);
        if (store.rooms.size >= opts.maxRooms) fail("TOO_MANY_ROOMS");
      }
      return { code: store.create().code };
    }));
    lifecycle.attach(socket, broadcast);
    socket.on(BF_EVENTS.join, guarded((req: { code: string; token?: string }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      const me = room.idByToken(req.token);
      socket.data.bfToken = req.token ?? null;
      attach(room, me);
      broadcast(room);
      const snap = room.snapshot(me, Date.now(), req.token ?? null);
      return { snapshot: snap, replaced: !!req.token && !me && !snap.kicked };
    }));
    socket.on(BF_EVENTS.claim, guarded((req: { code: string; name: string }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      const name = cutName(String(req.name ?? ""), 12);
      if (lifecycle.forRoom(room).request(name, socket)) return { pending: true };
      const token = room.claim(name);
      store.save(room);
      socket.data.bfToken = token;
      attach(room, room.idByToken(token));
      broadcast(room);
      return { token };
    }));
    socket.on(BF_EVENTS.afk, guarded((req: { code: string; token: string; action: BFAfkAction }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      room.afk(req.token, req.action);
      store.save(room);
      broadcast(room);
      runBots(room);
      return {};
    }));
    socket.on(BF_EVENTS.lobby, guarded((req: { code: string; token: string; action: BFLobbyAction }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      room.lobby(req.token, req.action);
      store.save(room);
      broadcast(room);
      runBots(room);
      return {};
    }));
    socket.on(BF_EVENTS.command, guarded((req: { code: string; token: string; command: BFClientCommand }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      room.apply(req.token, req.command);
      store.save(room);
      broadcast(room);
      runBots(room);
      return {};
    }));
    socket.on("disconnect", leave);
  });
  return store;
}
