/**
 * 奥地利大饭店规则引擎（2022 修订版基础规则 + 华尔兹五模块）。
 * 状态是普通 JSON；apply 直接改传入的状态，出错会抛中文错误，调用方要先复制一份。
 *
 * 核心做法：每位玩家有一个「待办」列表 todo。骰子行动、客人奖励、员工效果都变成待办，由玩家自己挑先后。
 * 没有选择余地的（得分、皇帝、克朗、抽牌）当场结算；只有克朗会超过 20 上限、又还有别的待办时才留给玩家自己点。
 */
import { BOARDS, GUESTS, STAFF, type Color, type Fx, type Guest, type Item, type Staff } from "./cards.ts";
import { CELEBRITIES, DOVE, EMPEROR_VP, ENTRANCES, GROUP_BONUS, GROUP_BONUS_PAULWEI, HALLS, OBJECTIVES, OBJECTIVE_VP, REHEARSALS, ROOM_VP, TILES } from "./boards.ts";
import { ELISABETH, LEOPOLD, soloCard, SOLO_HOTELS, type SoloHotelId } from "./solo-cards.ts";

export type Rng = (max: number) => number;
export type Items = Record<Item, number>;
export type Kind = "place" | "any" | "one" | "dishes" | "drinks" | "split" | "room" | "occ" | "hire" | "draw3" | "guest" | "dance" | "act" | "fill" | "bell" | "money" | "dove" | "pay" | "return" | "demolish" | "fire" | "recall" | "payItem" | "bin" | "gift";
export interface Todo {
  id: number; kind: Kind; n: number;
  /** 减价；99 = 免费 */
  disc?: number; maxFloor?: number; occ?: boolean;
  items?: Partial<Items>; cards?: number[]; opts?: string; staff?: number;
  /** 房间格子（拆房）或员工编号（辞退）的候选 */
  from?: number[]; must?: boolean; fill?: boolean; hall?: number; src: string; free?: boolean;
  /** 会场警告：罚则待执行 */
  tile?: string; setup?: boolean;
}
export interface Table { id: number; got: Items }
export interface Player {
  money: number; vp: number; emperor: number; kitchen: Items; hand: number[]; staff: number[];
  /** 本轮用过的每轮一次员工、已翻面的铃铛员工 */
  used: number[]; spent: number[];
  /** 0 没有 1 空房 2 住客 */
  rooms: number[]; groups: number[]; opened: number[];
  cafe: Table[]; board: string; tile: number; dice: number[]; passed: boolean; everPassed: boolean;
  goals: number[]; celebs: string[]; einstein: boolean;
  entrance: string | null; doves: string[]; own: { id: string; done: boolean }[]; ownDone: number; wray: string[];
  rehearsal: number; rest: number[]; pile: number[]; keep: number[]; /** cell = 住进了哪一间，去舞厅的没有 */
  sent: { id: number; round: number; cell?: number }[];
  todo: Todo[]; ready: boolean;
  stats: Record<string, number>;
}
export interface Die { v: number; c?: number }
export interface Options { m1: boolean; m2: boolean; m3: boolean; m4: boolean; m5: boolean; promo: boolean; day: boolean; draft: boolean }
/** 官方单人模式：0 号座是玩家，1 号座是照指令卡走的对手。 */
export interface Solo {
  level: 1 | 2 | 3; deck: number[]; /** 翻过的指令卡，最后一张是最近一次 */ seen: number[]; /** 这张指令卡还剩哪几步 */ left: string[]; /** 还没翻开的 5 名终局员工 */ pile: number[];
  /** 三个公共目标的进度：0 没开始，1 = III，2 = II，3 已完成 */ goals: number[]; hotel: SoloHotelId | null;
  /** 九星客栈的星 */ stars: number; /** 收费桥：每个点数上的收费牌，下标 1–6 */ tolls: number[];
  /** 寿司度假村：带齿轮的房间、带齿轮的客人 */ cells: number[]; gears: number[];
  /** 高定酒店：每个点数上的餐饮（下标 1–6）、剩下的餐饮、给贵客留的房间 */ items: (Item | null)[]; pool: Item[]; kept: { id: number; cell: number }[];
}
export interface Fxe { t: string; p: number; [k: string]: unknown }
export interface Line { label: string; vp: number }
export interface State {
  v: 1; opts: Options; n: number; round: number;
  phase: "draft" | "auction" | "rehearsal" | "guest0" | "rooms0" | "turn" | "emperor" | "review" | "over";
  players: Player[]; start: number; actor: number;
  dice: Die[]; queue: (number | null)[]; guestDeck: number[]; guestDiscard: number[]; staffDeck: number[];
  objectives: { id: string; marks: number[] }[]; tiles: string[]; halls: { id: string; rows: number[][] }[]; balcony: number[];
  lounge: ({ id: string; vp: number } | null)[]; celebDeck: string[]; celebDiscard: string[];
  key: number | null; entrances: string[]; rehearsals: number[]; wrayTiles: string[]; ninas: string[];
  auction: { hotel: string; bid: number; high: number; active: number[]; turn: number } | null;
  packs: number[][]; picked: (number | null)[]; drafted: number[][];
  turn: { guest: number; die: boolean; act: number | null; boosted: boolean; wray: boolean; touched: boolean; acc: { e: number; dish: number; drink: number }; offered: number[] };
  order: number[]; report: { round: number; rows: { /** 结算前的分数，只给演出用 */ from: number; before: number; track: number; good: boolean; bad: boolean; hall: number; ren: number; star?: number }[] } | null;
  solo?: Solo;
  final: Line[][] | null; winners: number[]; nextId: number;
  /** 会露出新信息（抽牌、翻客人、掷骰）就加一，之前的操作不能再撤回 */
  reveal: number;
  /** 最近一次操作产生的演出事件 */
  events: Fxe[]; log: { r: number; p: number; text: string }[];
}

export type Move =
  | { type: "DRAFT"; card: number }
  | { type: "KEEP"; cards: number[] } | { type: "HOTEL"; hotel: string } | { type: "SOLO" }
  | { type: "BID"; hotel?: string; bid: number } | { type: "BID_PASS" }
  | { type: "REHEARSAL"; board: number }
  | { type: "PASS" } | { type: "GUEST"; slot: number }
  | { type: "DIE"; v: number; color?: number | null; boost?: boolean; as?: number; from?: number }
  | { type: "KEY"; item: Item; as: number }
  | { type: "SERVE"; moves: { table: number; item: Item }[] }
  | { type: "CHECKIN"; table: number; cell: number } | { type: "BALL"; table: number; hall: number; row: number; section: number }
  | { type: "GOAL"; slot: number } | { type: "OWN_GOAL"; slot: number }
  | { type: "USE"; staff: number; spend?: Item[]; gain?: Item[] }
  | { type: "EINSTEIN"; spend: Item[]; gain: Item[] } | { type: "WRAY"; tile: string }
  | { type: "END" }
  | { type: "DO"; id: number; items?: Item[]; moves?: { table: number; item: Item }[]; money?: number; cell?: number; card?: number; slot?: number; table?: number; hall?: number; row?: number; section?: number; v?: number; as?: number; from?: number; pick?: string; pay?: boolean }
  | { type: "SKIP"; id: number }
  | { type: "READY" };

export const ITEMS: Item[] = ["S", "C", "W", "K", "H"];
export const FOOD: Item[] = ["S", "C", "W", "K"];
export const ITEM_NAME: Record<Item, string> = { S: "苹果馅饼", C: "蛋糕", W: "红酒", K: "咖啡", H: "香槟" };
export const COLOR_NAME: Record<Color, string> = { B: "蓝", R: "红", Y: "黄", G: "绿" };
export const guest = (id: number): Guest => GUEST_BY.get(id)!;
export const staff = (id: number): Staff => STAFF_BY.get(id)!;
const GUEST_BY = new Map(GUESTS.map(g => [g.id, g])), STAFF_BY = new Map(STAFF.map(s => [s.id, s]));
export const objective = (id: string) => OBJECTIVES.find(o => o.id === id)!;
export const tile = (id: string) => TILES.find(t => t.id === id)!;
export const hall = (id: string) => HALLS.find(h => h.id === id)!;
export const entrance = (id: string) => ENTRANCES.find(h => h.id === id)!;
export const celebrity = (id: string) => CELEBRITIES.find(c => c.id === id)!;

const bad = (message: string): never => { throw Error(message); };
export const noItems = (): Items => ({ S: 0, C: 0, W: 0, K: 0, H: 0 });
export const floorOf = (cell: number) => Math.floor(cell / 5);
export const colorAt = (p: Player, cell: number) => BOARDS[p.board].rows[floorOf(cell)][cell % 5] as "B" | "R" | "Y";
const near = (cell: number) => [cell + 5, cell - 5, cell % 5 < 4 ? cell + 1 : -1, cell % 5 ? cell - 1 : -1].filter(c => c >= 0 && c < 20);
export const total = (i: Items) => ITEMS.reduce((n, k) => n + i[k], 0);
export const has = (p: Player, id: number) => p.staff.includes(id);
export const occupied = (p: Player, color?: string) => p.rooms.filter((r, c) => r === 2 && (!color || colorAt(p, c) === color)).length;
export const tables = (p: Player) => p.entrance === "kaufman" ? 4 : 3;
export const danced = (s: State, who: number) => s.halls.reduce((n, h) => n + h.rows.flat().filter(x => x === who).length, 0) + s.balcony.filter(x => x === who).length;
const inHall = (s: State, h: number, who: number) => [0, 1, 2].map(r => s.halls[h].rows[r].filter(x => x === who).length + (h === 2 && r === 2 ? s.balcony.filter(x => x === who).length : 0));

/** 客人还差哪些。 */
export function missing(t: Table): Items {
  const need = noItems(); for (const c of guest(t.id).order) need[c as Item]++;
  for (const k of ITEMS) need[k] = Math.max(0, need[k] - t.got[k]);
  return need;
}
export const orderSize = (id: number) => guest(id).order.length;
const active = (s: State, who: number) => s.phase === "turn" && s.actor === who;
export const celeb = (s: State, who: number, id: string) => active(s, who) && !isRival(s, who) && s.players[who].celebs.includes(id);
export function complete(s: State, who: number, t: Table) {
  const left = total(missing(t));
  return left === 0 || left === 1 && orderSize(t.id) > 1 && celeb(s, who, "freud");
}

// ───────── 准备房间 ─────────
export function roomCost(s: State, who: number, cell: number, disc = 0) {
  const p = s.players[who], c = colorAt(p, cell);
  if (disc >= 99 || celeb(s, who, "gandhi") || has(p, c === "B" ? 9 : c === "R" ? 10 : 11)) return 0;
  return Math.max(0, floorOf(cell) - disc);
}
export function roomCells(s: State, who: number, disc = 0, maxFloor = 4, broke = false) {
  const p = s.players[who], empty = p.rooms.every(r => !r);
  return p.rooms.flatMap((r, c) => !r && floorOf(c) < maxFloor && (empty ? c === 0 : near(c).some(n => p.rooms[n])) && (broke || roomCost(s, who, c, disc) <= p.money) ? [c] : []);
}
export const vacant = (p: Player, maxFloor = 4) => p.rooms.flatMap((r, c) => r === 1 && floorOf(c) < maxFloor ? [c] : []);
/** 这位客人能住的空房。 */
export const checkinCells = (p: Player, id: number) => vacant(p).filter(c => guest(id).color === "G" || colorAt(p, c) === guest(id).color);

// ───────── 舞厅 ─────────
export interface Seat { hall: number; row: number; cost: number; balcony: boolean }
export function danceSeats(s: State, who: number, disc = 0, rich = false): Seat[] {
  if (!s.opts.m1 || !s.players[who].rest.some(Boolean)) return [];
  const out: Seat[] = [], size = Math.max(2, Math.min(4, s.n)) as 2 | 3 | 4;
  s.halls.forEach((h, i) => [0, 1, 2].forEach(row => {
    const full = h.rows[row].length >= hall(h.id).slots[size][row], balcony = full && i === 2 && row === 2;
    const cost = disc >= 99 ? 0 : Math.max(0, row + 1 - disc);
    if ((!full || balcony) && (rich || cost <= s.players[who].kitchen.H)) out.push({ hall: i, row, cost, balcony });
  }));
  return out;
}

export const hireCost = (id: number, disc = 0) => disc >= 99 ? 0 : Math.max(0, staff(id).cost - disc);
/** 接第几位客人要多少钱；寿司度假村的齿轮客人就算免费接也要多付 1 克朗。 */
export const guestCost = (s: State, who: number, slot: number, free = false) => (free || has(s.players[who], 25) ? 0 : [3, 2, 1, 0, 0][slot]) + geared(s, s.queue[slot]);
const geared = (s: State, id: number | null) => s.solo?.gears.filter(g => g === id).length ?? 0;

// ───────── 开局 ─────────
export const DEFAULTS: Options = { m1: false, m2: false, m3: false, m4: false, m5: false, promo: false, day: false, draft: false };
function shuffle<T>(list: T[], rng: Rng) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = rng(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

export function setup(n: number, opts: Partial<Options>, rng: Rng, start = rng(n), level: 0 | 1 | 2 | 3 = 0, rival?: SoloHotelId): State {
  if (n < 2 || n > 4) bad("需要 2 到 4 名玩家");
  if (level) { n = 2; start = RIVAL; }
  const o = { ...DEFAULTS, ...opts, ...(level ? { m4: false, draft: false } : {}) };
  const mod = (m: number) => m === 0 || m === 1 && o.m1 || m === 5 && o.m5 || m === 9 && o.promo;
  const guests = shuffle(GUESTS.filter(g => mod(g.mod)).map(g => g.id), rng), deck = shuffle(STAFF.filter(x => mod(x.mod)).map(x => x.id), rng);
  const groups = ["A", "B", "C"] as const;
  const objectives = groups.map(g => shuffle(OBJECTIVES.filter(x => x.group === g && mod(x.mod)).map(x => x.id), rng));
  const tiles = groups.map(g => shuffle(TILES.filter(x => x.group === g && mod(x.mod)).map(x => x.id), rng));
  const boards = o.day ? shuffle(["dayA", "dayB", "dayC", "dayD"], rng) : Array(4).fill("night");
  const celebs = o.m2 ? shuffle(CELEBRITIES.filter(c => !c.m1 || o.m1).map(c => c.id), rng) : [];
  const entrances = o.m3 ? shuffle(ENTRANCES.filter(c => !c.m1 || o.m1).map(c => c.id), rng).slice(0, level ? 3 : n) : [];
  // 单人：先从终局员工里抽 5 张给对手，其余洗回去
  const pile = level ? shuffle(deck.filter(x => staff(x).when === "end"), rng).slice(0, 5) : [];
  if (level) deck.splice(0, deck.length, ...shuffle(deck.filter(x => !pile.includes(x)), rng));
  const s: State = {
    v: 1, opts: o, n, round: 1, phase: "guest0", start, actor: start, players: [], dice: [], queue: [], guestDeck: guests, guestDiscard: [], staffDeck: deck,
    objectives: objectives.map(x => ({ id: x[0], marks: [] })), tiles: tiles.map(x => x[0]),
    halls: o.m1 ? shuffle(HALLS.map(h => h.id), rng).slice(0, 3).map(id => ({ id, rows: [[], [], []] })) : [], balcony: [],
    lounge: celebs.splice(0, 3).map(id => ({ id, vp: 1 })), celebDeck: celebs, celebDiscard: [], key: null,
    entrances, rehearsals: o.m1 ? shuffle([0, 1, 2, 3], rng).slice(0, n) : [],
    ninas: entrances.includes("ninas") ? objectives.map(x => x[1]) : [], wrayTiles: entrances.includes("wray") ? tiles.flatMap(x => x.slice(1, 3)) : [],
    auction: null, packs: [], picked: [], drafted: [], turn: freshTurn(), order: [], report: null, final: null, winners: [], nextId: 1, reveal: 0, events: [], log: [],
  };
  for (let i = 0; i < n; i++) {
    const seat = (i - start + n) % n, kitchen = noItems(), rival = level > 0 && i === RIVAL;
    if (rival) {
      s.players.push({ ...blank(), board: "night", tile: 1, rest: o.m1 ? [1, 2, 3, 4] : [0, 0, 0, 0] }); continue;
    }
    if (!o.m3) for (const k of FOOD) kitchen[k] = 1;
    if (o.m1) kitchen.H = 1;
    s.players.push({
      ...blank(), money: level && o.m3 ? 7 : o.m4 ? 9 + seat : 10, kitchen, hand: deck.splice(0, level ? 10 : 6), board: boards[i], tile: seat + 1,
    });
  }
  if (level) openSolo(s, level, pile, rng, rival);
  while (s.queue.length < 5) s.queue.unshift(drawGuest(s, rng));
  if (level) { s.phase = "draft"; s.packs = [s.players[0].hand, []]; s.players[0].hand = []; s.picked = [null, 0]; s.drafted = [[], []]; }
  else if (o.draft) { s.phase = "draft"; s.packs = s.players.map(p => p.hand); s.players.forEach(p => { p.hand = []; }); s.picked = Array(n).fill(null); s.drafted = s.players.map(() => []); }
  else afterDraft(s, rng);
  return s;
}
const blank = (): Player => ({
  money: 0, vp: 0, emperor: 0, kitchen: noItems(), hand: [], staff: [], used: [], spent: [], rooms: Array(20).fill(0), groups: [], opened: [],
  cafe: [], board: "night", tile: 1, dice: [], passed: false, everPassed: false, goals: [], celebs: [], einstein: false, entrance: null, doves: [], own: [], ownDone: 0, wray: [],
  rehearsal: -1, rest: [0, 0, 0, 0], pile: [], keep: [], sent: [], todo: [], ready: false, stats: {},
});
const freshTurn = (): State["turn"] => ({ guest: 0, die: false, act: null, boosted: false, wray: false, touched: false, acc: { e: 0, dish: 0, drink: 0 }, offered: [] });
function drawGuest(s: State, rng: Rng): number | null {
  if (!s.guestDeck.length) { s.guestDeck = shuffle(s.guestDiscard, rng); s.guestDiscard = []; }
  return s.guestDeck.shift() ?? null;
}
function afterDraft(s: State, _rng: Rng) {
  if (s.opts.m3) { s.phase = "auction"; s.actor = s.solo ? 0 : s.start; s.auction = null; } else beginRehearsal(s);
}
/** 从首位玩家右手边起逆时针。 */
const backwards = (s: State) => Array.from({ length: s.n }, (_, i) => (s.start - 1 - i + 2 * s.n) % s.n).filter(i => !isRival(s, i));
function beginRehearsal(s: State) {
  if (!s.opts.m1) return beginGuests(s);
  if (s.solo) { s.players[0].rehearsal = s.rehearsals[0]; s.players[0].rest = [1, 2, 3, 4]; s.rehearsals = []; return beginGuests(s); }
  s.phase = "rehearsal"; s.order = backwards(s); s.actor = s.order[0];
}
function beginGuests(s: State) { s.phase = "guest0"; s.order = backwards(s); s.actor = s.order[0]; for (const i of s.order) push(s, i, { kind: "guest", n: 1, free: true, must: true, setup: true, src: "第一位客人" }); }
function beginRooms(s: State) {
  s.phase = "rooms0"; s.actor = -1;
  s.players.forEach((p, i) => {
    if (isRival(s, i)) return;
    push(s, i, { kind: "room", n: 3, must: true, setup: true, src: "开局准备 3 间房" });
    if (p.entrance === "paulwei") push(s, i, { kind: "room", n: 2, src: "保尔威城堡：可再准备 2 间" });
    if (p.entrance === "dove") push(s, i, { kind: "room", n: 1, disc: 99, src: "白鸽：免费再准备 1 间" });
  });
}
function gainEntrance(s: State, who: number, id: string) {
  const p = s.players[who], e = entrance(id);
  p.entrance = id; s.entrances = s.entrances.filter(x => x !== id);
  for (const c of e.start) p.kitchen[c as Item]++;
  if (id === "wray") { p.wray = s.wrayTiles; s.wrayTiles = []; p.emperor += 2; }
  if (id === "ninas") { p.own = s.ninas.map(x => ({ id: x, done: false })); s.ninas = []; }
  if (id === "dove") p.doves = DOVE.map(d => d.id);
  if (id === "mayenfels") { drawStaff(s, who, 1); push(s, who, { kind: "hire", n: 1, disc: 3, setup: true, src: "迈恩费尔斯开局雇人" }); }
  note(s, who, `拿下${e.name}`); s.events.push({ t: "entrance", p: who, id });
}

// ───────── 记录与待办 ─────────
function note(s: State, p: number, text: string) { s.log.push({ r: s.round, p, text }); if (s.log.length > 240) s.log.splice(0, s.log.length - 240); }
function push(s: State, who: number, t: Omit<Todo, "id">) { s.players[who].todo.push({ id: s.nextId++, ...t }); }

/** 得分来源：vp>0 时算一次「得分」，卓别林只在自己回合有效。 */
function gainVp(s: State, who: number, n: number, src: string, bonus = true) {
  if (!n) return; const p = s.players[who];
  p.vp += n; p.stats[src] = (p.stats[src] ?? 0) + n; s.events.push({ t: "vp", p: who, n, src });
  if (n > 0 && bonus && celeb(s, who, "chaplin")) gainVp(s, who, 2, "卓别林", false);
}
function gainMoney(s: State, who: number, n: number, src: string) {
  if (n <= 0) return; const p = s.players[who];
  if (p.money + n > 20 && p.todo.some(t => t.kind !== "money" && t.kind !== "place")) return push(s, who, { kind: "money", n, must: true, src });
  takeMoney(s, who, n, src);
}
function takeMoney(s: State, who: number, n: number, src: string) {
  const p = s.players[who], got = Math.min(20, p.money + n) - p.money;
  p.money += got; s.events.push({ t: "money", p: who, n: got, src });
  if (got > 0 && celeb(s, who, "magie")) push(s, who, { kind: "room", n: 1, disc: 1, src: "伊丽莎白·马吉" });
}
function spend(s: State, who: number, n: number) {
  const p = s.players[who]; if (p.money < n) bad(`还差 ${n - p.money} 克朗`);
  p.money -= n; if (n) s.events.push({ t: "money", p: who, n: -n });
}
function gainEmperor(s: State, who: number, n: number, src: string) {
  if (n <= 0) return; const p = s.players[who];
  const steps = n + (celeb(s, who, "churchill") ? 1 : 0), go = Math.min(steps, 13 - p.emperor);
  p.emperor += go; s.events.push({ t: "emperor", p: who, n: go, src });
  if (steps > go) gainVp(s, who, steps - go, "皇帝轨道尽头");
  if (celeb(s, who, "christie")) push(s, who, { kind: "hire", n: 1, disc: 2, src: "阿加莎·克里斯蒂" });
  if (active(s, who)) { s.turn.acc.e += steps; bells(s, who); }
}
function gainItems(s: State, who: number, got: Partial<Items>, src: string) {
  const p = s.players[who], n = ITEMS.reduce((a, k) => a + (got[k] ?? 0), 0); if (!n) return;
  let t = p.todo.find(x => x.kind === "place");
  if (!t) { push(s, who, { kind: "place", n: 0, items: {}, must: true, src }); t = p.todo[p.todo.length - 1]; }
  for (const k of ITEMS) if (got[k]) t.items![k] = (t.items![k] ?? 0) + got[k]!;
  t.n += n; s.events.push({ t: "items", p: who, items: { ...got }, src });
  if (active(s, who)) { s.turn.acc.dish += (got.S ?? 0) + (got.C ?? 0); s.turn.acc.drink += (got.W ?? 0) + (got.K ?? 0); bells(s, who); }
  if (got.H && celeb(s, who, "picasso")) { gainVp(s, who, 1, "毕加索"); push(s, who, { kind: "any", n: 1, must: true, src: "毕加索" }); }
}
function drawStaff(s: State, who: number, n: number) {
  const got = s.staffDeck.splice(0, n); s.players[who].hand.push(...got);
  if (got.length) { s.reveal++; s.events.push({ t: "draw", p: who, n: got.length }); }
}
const bellReady = (s: State, who: number, id: number) => active(s, who) && has(s.players[who], id) && !s.players[who].spent.includes(id) && !s.turn.offered.includes(id);
function ring(s: State, who: number, id: number) { if (bellReady(s, who, id)) { s.turn.offered.push(id); push(s, who, { kind: "bell", n: 1, staff: id, src: staff(id).name }); } }
function bells(s: State, who: number) {
  const a = s.turn.acc;
  if (a.e >= 3) ring(s, who, 166);
  if (a.drink >= 3) ring(s, who, 172);
  if (a.dish >= 3) ring(s, who, 174);
}
const BELL_FX: Record<number, Fx[]> = { 166: ["room:2:99:4:occ"], 167: ["item:S3C3"], 168: ["item:W3K3"], 169: ["m:6"], 172: ["e:5"], 174: ["guestfill"], 178: ["hire:2:99"], 179: ["fill:2"] };

/** 把一串效果发给玩家。mult 给雷恩的翻倍用。 */
export function grant(s: State, who: number, list: Fx[], src: string, mult = 1) {
  const p = s.players[who];
  // 先放需要选择的，再发克朗，这样会溢出的克朗能留给玩家自己决定先后。
  const auto = (f: string) => /^(m|e|v|draw):/.test(f);
  for (const f of [...list.filter(x => !auto(x)), ...list.filter(auto)]) {
    const [k, a, b, c, d] = f.split(":"), n = Number(a) * mult;
    if (k === "m") gainMoney(s, who, n, src);
    else if (k === "e") gainEmperor(s, who, n, src);
    else if (k === "v") gainVp(s, who, n, src);
    else if (k === "draw") drawStaff(s, who, n);
    else if (k === "item") { const got: Partial<Items> = {}; for (const m of a.matchAll(/([SCWKH])(\d)/g)) got[m[1] as Item] = Number(m[2]) * mult; gainItems(s, who, got, src); }
    else if (k === "any") push(s, who, { kind: "any", n, must: true, src });
    else if (k === "one") push(s, who, { kind: "one", n: mult, opts: a, must: true, src });
    else if (k === "room") push(s, who, { kind: "room", n, disc: Number(b), maxFloor: Number(c ?? 4), occ: d === "occ", src });
    else if (k === "occ") push(s, who, { kind: "occ", n, maxFloor: Number(b ?? 4), src });
    else if (k === "hire") push(s, who, { kind: "hire", n, disc: Number(b), src });
    else if (k === "draw3") { const cards = s.staffDeck.splice(0, 3); s.reveal++; if (cards.length) push(s, who, { kind: "draw3", n: 1, disc: Number(a), cards, must: a === "99", src }); }
    else if (k === "guest") push(s, who, { kind: "guest", n, free: true, src });
    else if (k === "guestfill") push(s, who, { kind: "guest", n: 1, free: true, fill: true, src });
    else if (k === "dance") push(s, who, { kind: "dance", n, disc: Number(b), src });
    else if (k === "act") push(s, who, { kind: "act", n: 1, src });
    else if (k === "fill") push(s, who, { kind: "fill", n, src });
    else if (k === "perStaff") gainVp(s, who, n * p.staff.length, src);
    else if (k === "perDancer") gainVp(s, who, n * danced(s, who), src);
    else if (k === "perGoal") gainVp(s, who, n * p.goals.length, src);
    else bad("未知效果 " + f);
  }
}

/** 这条待办现在有没有事可做。 */
export function doable(s: State, who: number, t: Todo): boolean {
  const p = s.players[who];
  switch (t.kind) {
    case "room": return roomCells(s, who, t.disc, t.maxFloor).length > 0;
    case "occ": return vacant(p, t.maxFloor).length > 0;
    case "hire": return p.hand.some(c => hireCost(c, t.disc) <= p.money);
    case "guest": return p.cafe.length < tables(p) && s.queue.some((x, i) => x != null && guestCost(s, who, i, true) <= p.money);
    case "dance": return danceSeats(s, who, t.disc).length > 0;
    case "act": return s.dice.some(d => actCost(s, d.v) <= p.money);
    case "fill": return p.cafe.some(c => total(missing(c)) > 0);
    default: return true;
  }
}
/** 自动结掉没有选择的待办；剩下的都做不了就一起清掉。 */
function settle(s: State, who: number) {
  const p = s.players[who];
  for (let guard = 0; guard < 200; guard++) {
    const place = p.todo.find(t => t.kind === "place");
    if (place && !p.cafe.some(c => { const m = missing(c); return ITEMS.some(k => m[k] && place.items![k]); })) {
      for (const k of ITEMS) p.kitchen[k] += place.items![k] ?? 0;
      p.todo.splice(p.todo.indexOf(place), 1); continue;
    }
    const money = p.todo.find(t => t.kind === "money");
    if (money && p.todo.every(t => t.kind === "money" || t.kind === "place") || money && p.money + money.n <= 20) { p.todo.splice(p.todo.indexOf(money!), 1); takeMoney(s, who, money!.n, money!.src); continue; }
    if (p.todo.length && p.todo.every(t => !doable(s, who, t))) {
      // 开局摆房间一定做得到，不会走到这里
      for (const t of p.todo) if (t.kind === "draw3") s.staffDeck.push(...t.cards!);
      p.todo = []; continue;
    }
    return;
  }
}

// ───────── 房间 ─────────
function prepare(s: State, who: number, cell: number, t: Todo) {
  const p = s.players[who];
  if (!Number.isInteger(cell) || !roomCells(s, who, t.disc, t.maxFloor, true).includes(cell)) bad("这里不能准备房间，要挨着已有的房间");
  const cost = roomCost(s, who, cell, t.disc);
  spend(s, who, cost); p.rooms[cell] = 1; s.events.push({ t: "room", p: who, cell });
  if (ROOM_VP[cell]) gainVp(s, who, ROOM_VP[cell], "准备高层房间");
  if (t.occ) occupy(s, who, cell);
}
function occupy(s: State, who: number, cell: number) {
  const p = s.players[who], color = colorAt(p, cell);
  if (p.rooms[cell] !== 1) bad("请选一间准备好的空房");
  p.rooms[cell] = 2; s.events.push({ t: "occupy", p: who, cell });
  if (celeb(s, who, "tolkien")) gainVp(s, who, 2, "托尔金");
  if (has(p, 23)) gainMoney(s, who, 1, "看门人");
  const groups = BOARDS[p.board].groups, gi = groups.findIndex(g => g.includes(cell)), g = groups[gi];
  if (p.entrance === "stroup" && !p.opened.includes(gi) && g.filter(c => p.rooms[c] === 2).length === 1) {
    p.opened.push(gi); grant(s, who, [color === "B" ? "v:3" : color === "R" ? "m:2" : "e:2"], "斯特鲁普");
  }
  if (s.solo?.stars) {
    const n = Math.min(s.solo.stars, Number([0, 1, 2, 3].every(f => p.rooms[f * 5 + cell % 5] === 2)) + Number([0, 1, 2, 3, 4].every(c => p.rooms[floorOf(cell) * 5 + c] === 2)));
    if (n) { s.solo.stars -= n; s.events.push({ t: "star", p: RIVAL, n: -n }); note(s, who, `摘掉九星客栈 ${n} 颗星`); }
  }
  if (g.every(c => p.rooms[c] === 2) && !p.groups.includes(gi)) {
    p.groups.push(gi);
    const n = (p.entrance === "paulwei" ? GROUP_BONUS_PAULWEI : GROUP_BONUS)[color][g.length - 1];
    s.events.push({ t: "group", p: who, cells: g, color, n });
    note(s, who, `住满一组${COLOR_NAME[color]}色房间`);
    grant(s, who, [`${color === "B" ? "v" : color === "R" ? "m" : "e"}:${n}`], "住满一组");
    if (g.length >= 3) ring(s, who, 178);
  }
  if (p.doves.length) {
    const room = () => p.doves.length > p.todo.filter(t => t.kind === "dove").length;
    if (room() && [0, 1, 2, 3].every(f => p.rooms[f * 5 + cell % 5] === 2)) push(s, who, { kind: "dove", n: 1, opts: "col", must: true, src: "住满一列" });
    if (room() && [0, 1, 2, 3, 4].every(c => p.rooms[floorOf(cell) * 5 + c] === 2)) push(s, who, { kind: "dove", n: 1, opts: "row", must: true, src: "住满一层" });
  }
}

// ───────── 客人与舞者 ─────────
function sendDancer(s: State, who: number, disc: number, h: number, row: number, section: number, src: string) {
  const p = s.players[who], seat = danceSeats(s, who, disc).find(x => x.hall === h && x.row === row) ?? bad("这一排不能去：没有空位或香槟不够");
  if (!p.rest[section]) bad("请选一格还有舞者的排练室");
  p.kitchen.H -= seat.cost;
  if (seat.balcony) s.balcony.push(who); else s.halls[h].rows[row].push(who);
  p.rest[section]--; s.events.push({ t: "dance", p: who, hall: h, row, section, balcony: seat.balcony });
  note(s, who, `送舞者去${hall(s.halls[h].id).name}`);
  return () => {
    grant(s, who, hall(s.halls[h].id).bonus[row], hall(s.halls[h].id).name, p.entrance === "ren" ? 2 : 1);
    if (!p.rest[section]) grant(s, who, REHEARSALS[p.rehearsal][section], "排练室清空一格");
    if (celeb(s, who, "matahari")) { gainVp(s, who, 1, "玛塔·哈里"); gainEmperor(s, who, 1, "玛塔·哈里"); }
    if (has(p, 130)) { gainMoney(s, who, 1, "芭蕾老师"); drawStaff(s, who, 1); }
    void src;
  };
}
/** 客人离桌：先收走卡，再发客人的分数、奖励和各种触发。 */
function leave(s: State, who: number, ti: number) {
  const p = s.players[who], t = p.cafe[ti], g = guest(t.id);
  p.cafe.splice(ti, 1); p.sent.push({ id: g.id, round: s.round });
  const watch = [...s.objectives.map(o => o.id), ...p.own.filter(o => !o.done).map(o => o.id)];
  if (p.entrance === "kaufman") p.pile.push(g.id);
  else if (watch.includes("green") && g.color === "G" || watch.includes("big") && g.order.length >= 3) p.keep.push(g.id);
  else s.guestDiscard.push(g.id);
  return () => {
    gainVp(s, who, g.vp, "客人");
    if (has(p, 33) && g.order.length >= 4) gainVp(s, who, 4, "男楼层管家");
    if (has(p, 8) && g.color === "G") gainVp(s, who, 2, "导游");
    if (has(p, 5) && g.color === "R") gainMoney(s, who, 2, "马夫");
    if (has(p, 6) && g.color === "B") gainEmperor(s, who, 1, "马厩工");
    if (has(p, 7) && g.color === "Y") gainMoney(s, who, 1, "按摩师");
    grant(s, who, g.fx, g.name);
    if (g.order.length >= 3) ring(s, who, g.color === "B" ? 167 : g.color === "R" ? 168 : g.color === "Y" ? 169 : -1);
  };
}
function takeGuest(s: State, who: number, slot: number, free: boolean, rng: Rng) {
  const p = s.players[who], id = Number.isInteger(slot) ? s.queue[slot] : null;
  if (id == null) return bad("请选一位排队的客人");
  if (p.cafe.length >= tables(p)) bad("咖啡厅满座了，先送走一位客人");
  spend(s, who, guestCost(s, who, slot, free));
  if (s.solo) s.solo.gears = s.solo.gears.filter(g => g !== id);
  p.cafe.push({ id, got: noItems() }); s.events.push({ t: "guest", p: who, id, slot }); note(s, who, `接待${guest(id).name}`);
  refill(s, slot, rng);
}
/** 队伍右移补人。带齿轮的客人排到最右边时，寿司度假村得 8 分。 */
function refill(s: State, slot: number, rng: Rng) {
  s.queue.splice(slot, 1); s.queue.unshift(drawGuest(s, rng)); s.reveal++;
  const last = s.queue[4], n = geared(s, last); if (!n) return;
  s.solo!.gears = s.solo!.gears.filter(g => g !== last); gainVp(s, RIVAL, 8 * n, "寿司度假村");
}

// ───────── 雇员工 ─────────
function hire(s: State, who: number, id: number, disc: number, setupHire = false) {
  const p = s.players[who], c = staff(id);
  spend(s, who, hireCost(id, disc));
  p.staff.push(id); s.events.push({ t: "hire", p: who, id }); note(s, who, `雇了${c.name}`);
  if (c.fx) grant(s, who, c.fx, c.name);
  if (p.entrance === "mayenfels" && !setupHire) { gainMoney(s, who, 1, "迈恩费尔斯"); drawStaff(s, who, 1); }
  if (celeb(s, who, "puccini")) { gainVp(s, who, 2, "普契尼"); gainItems(s, who, { H: 1 }, "普契尼"); }
  if (celeb(s, who, "curie")) push(s, who, { kind: "any", n: 2, must: true, src: "居里夫人" });
  if (id !== 133 && has(p, 133) && !p.used.includes(133) && active(s, who) && !p.todo.some(t => t.staff === 133)) push(s, who, { kind: "dance", n: 1, disc: 1, staff: 133, src: "多瑙河船长" });
}

// ───────── 骰子行动 ─────────
function mainAction(s: State, who: number, v: number, n: number, real: number | null) {
  const p = s.players[who];
  if (v === 1) push(s, who, { kind: "dishes", n, must: true, src: "取甜点" });
  else if (v === 2) push(s, who, { kind: "drinks", n, must: true, src: "取饮品" });
  else if (v === 3) push(s, who, { kind: "room", n, src: "准备房间" });
  else if (v === 4) { if (real === 4 && has(p, 15)) { gainMoney(s, who, n, "擦鞋匠"); gainEmperor(s, who, n, "擦鞋匠"); } else push(s, who, { kind: "split", n, must: true, src: "皇帝与克朗" }); }
  else if (v === 5) push(s, who, { kind: "hire", n: 1, disc: n, src: "雇员工" });
  else bad("请选 1 到 5 号行动");
}
export const count = (s: State, v: number) => s.dice.filter(d => d.v === v).length;
/** 科齐宫可以从相邻点数挪一颗。 */
export const kozi = (s: State, who: number, v: number) => s.players[who].entrance === "kozi" ? [v - 1, v + 1].filter(x => x >= 1 && x <= 6 && count(s, x) > 0) : [];
/** 拿这颗骰子的强度（不含加强）和花费。 */
export function dieQuote(s: State, who: number, v: number, color: number | null = null, from?: number) {
  const p = s.players[who], n = count(s, v) + (from ? 1 : 0);
  const extra = (v <= 2 && has(p, 13) ? 1 : 0) + (v === 6 && has(p, 17) ? 1 : 0) + (v === 5 && has(p, 18) ? 2 : 0);
  return { strength: n + extra, cost: (v === 6 && !has(p, 17) ? 1 : 0) + (color != null ? n - 1 : 0) + (tollFree(s, who) ? 0 : toll(s, v)), dice: n };
}
/** 收费桥：这个点数要不要多付 1 克朗。 */
export const toll = (s: State, v: number) => s.solo?.tolls[v] ? 1 : 0;
/** 身无分文、到处都要收费：扣 5 分，这回合免费。 */
export const tollFree = (s: State, who: number) => s.solo?.hotel === "toll" && !isRival(s, who) && s.players[who].money === 0 && s.dice.length > 0 && s.dice.every(d => toll(s, d.v));
/** 不拿骰子、只用一次行动的花费。 */
export const actCost = (s: State, v: number) => (v === 6 ? 1 : 0) + toll(s, v);
function payToll(s: State, v: number) {
  const n = s.solo?.tolls[v] ?? 0; if (!n) return;
  s.solo!.tolls[v]--; note(s, RIVAL, `收过桥费，得 ${n} 分`); gainVp(s, RIVAL, n, "收费桥");
}
function moveDie(s: State, who: number, v: number, from?: number) {
  if (from == null) return;
  if (!kozi(s, who, v).includes(from)) bad("只能从相邻的点数挪骰子");
  const d = s.dice.find(x => x.v === from && x.c == null) ?? s.dice.find(x => x.v === from)!; d.v = v;
}
function takeDie(s: State, who: number, m: Extract<Move, { type: "DIE" }>) {
  const p = s.players[who], v = m.v; if (s.turn.die) bad("这回合已经拿过骰子了");
  if (![1, 2, 3, 4, 5, 6].includes(v)) bad("请选一颗骰子");
  moveDie(s, who, v, m.from);
  const color = m.color ?? null, i = s.dice.findIndex(d => d.v === v && (color == null ? d.c == null : d.c === color));
  if (i < 0) bad(color == null && count(s, v) ? "这里只剩彩色骰子" : "这个点数没有骰子了");
  const q = dieQuote(s, who, v, color), as = v === 6 ? m.as ?? 0 : v;
  const stuck = !m.boost && q.cost > p.money && !canTakeAny(s, who), fined = !stuck && tollFree(s, who);
  if (!stuck) spend(s, who, q.cost + (m.boost ? 1 : 0));
  s.dice.splice(i, 1); s.turn.die = true; s.turn.act = v; s.turn.boosted = !!m.boost; p.dice.push(v);
  s.events.push({ t: "die", p: who, v, color, as }); note(s, who, `拿走 ${v} 点骰子`);
  if (color != null && !stuck) {
    const c = s.lounge[color]; if (c) { s.lounge[color] = null; p.celebs.push(c.id); s.events.push({ t: "celeb", p: who, id: c.id }); note(s, who, `请来${celebrity(c.id).name}`); gainVp(s, who, c.vp, "名人"); }
  }
  if (fined) gainVp(s, who, -5, "付不起过桥费");
  corogari(s, who); gift(s, who, v);
  if (stuck) { note(s, who, "付不起这颗骰子的费用，行动作废"); return; }
  payToll(s, v);
  const n = q.strength + (m.boost ? 1 : 0);
  mainAction(s, who, as, n, v);
  if ((v === 3 || v === 4) && has(p, 12)) gainVp(s, who, 2, "客房总管");
  if (v === 4 && has(p, 16)) gainVp(s, who, 4, "洗衣女工");
  if (v === 3 && has(p, 19)) gainVp(s, who, 5, "室内设计师");
  if (v === 5 && has(p, 20)) gainEmperor(s, who, 2, "侦探");
  if (v <= 2 && has(p, 14)) push(s, who, { kind: "room", n: 1, src: "装潢师" });
  if (v === 3 && has(p, 22)) push(s, who, { kind: "hire", n: 1, disc: 0, src: "人事经理" });
  if (v === 3 && has(p, 119)) { gainMoney(s, who, 1, "舞蹈老师"); push(s, who, { kind: "dance", n: 1, disc: 0, src: "舞蹈老师" }); }
  if (v === 5 && has(p, 125)) push(s, who, { kind: "dance", n: 1, disc: 1, src: "合唱指挥" });
  if (v === 4 && has(p, 124)) { gainMoney(s, who, 1, "女指挥"); gainItems(s, who, { H: 1 }, "女指挥"); }
  if (v === 1 && has(p, 121)) { gainVp(s, who, 1, "乐队首席"); gainItems(s, who, { H: 1 }, "乐队首席"); }
  if (v === 2 && has(p, 131)) { drawStaff(s, who, 1); gainItems(s, who, { H: 1 }, "小号手"); }
}
/** 有没有付得起的骰子。 */
export const canTakeAny = (s: State, who: number) => s.dice.some(d => dieQuote(s, who, d.v, d.c ?? null).cost <= s.players[who].money);
function corogari(s: State, who: number) {
  const p = s.players[who]; if (p.entrance !== "corogari" || p.dice.length !== 2) return;
  const [a, b] = p.dice, sum = (a || b) + (b || a);
  const fx: Record<number, Fx[]> = { 6: ["hire:1:1"], 8: ["hire:1:1"], 5: ["item:S1W1"], 9: ["item:S1W1"], 4: ["m:1", "e:1"], 10: ["m:1", "e:1"], 3: ["item:C1K1"], 11: ["item:C1K1"], 2: ["room:1:99", "v:1"], 12: ["room:1:99", "v:1"] };
  if (fx[sum]) grant(s, who, fx[sum], "科罗加里");
}

// ───────── 目标 ─────────
export function goalMet(s: State, who: number, id: string) {
  const p = s.players[who], occ = (c: string) => occupied(p, c), full = (cells: number[]) => cells.every(c => p.rooms[c] === 2);
  switch (id) {
    case "money": return p.money >= 20;
    case "emperor": return p.emperor >= 10;
    case "staff": return p.staff.length >= 6;
    case "room": return p.rooms.filter(Boolean).length >= 12;
    case "rows": return fullFloors(p) >= 2;
    case "cols": return fullCols(p) >= 2;
    case "groups": return fullGroups(p) >= 6;
    case "color": return ["B", "R", "Y"].some(c => full(p.rooms.flatMap((_, i) => colorAt(p, i) === c ? [i] : [])));
    case "each": return occ("B") >= 3 && occ("R") >= 3 && occ("Y") >= 3;
    case "ry": return occ("R") >= 4 && occ("Y") >= 3;
    case "yb": return occ("Y") >= 4 && occ("B") >= 3;
    case "br": return occ("B") >= 4 && occ("R") >= 3;
    case "champagne": return p.kitchen.H >= 7;
    case "dancers": return danced(s, who) >= 7;
    case "green": return p.sent.filter(x => guest(x.id).color === "G").length >= 4;
    case "kitchen": return FOOD.every(k => p.kitchen[k] >= 3);
    case "top": return [15, 16, 17, 18, 19].filter(c => p.rooms[c] === 2).length >= 3;
    case "big": return p.sent.filter(x => orderSize(x.id) >= 3).length >= 5;
  }
  return false;
}
export const fullFloors = (p: Player) => [0, 1, 2, 3].filter(f => [0, 1, 2, 3, 4].every(c => p.rooms[f * 5 + c] === 2)).length;
export const fullCols = (p: Player) => [0, 1, 2, 3, 4].filter(c => [0, 1, 2, 3].every(f => p.rooms[f * 5 + c] === 2)).length;
export const fullGroups = (p: Player) => BOARDS[p.board].groups.filter(g => g.every(c => p.rooms[c] === 2)).length;
export const canGoal = (s: State, who: number, slot: number) => !!s.objectives[slot] && !s.players[who].goals.includes(slot) && s.objectives[slot].marks.length < OBJECTIVE_VP.length && goalMet(s, who, s.objectives[slot].id);
function releaseKept(s: State, who: number) {
  const p = s.players[who], ids = [...s.objectives.filter((_, i) => !p.goals.includes(i)).map(o => o.id), ...p.own.filter(o => !o.done).map(o => o.id)];
  const stay = p.keep.filter(id => ids.includes("green") && guest(id).color === "G" || ids.includes("big") && orderSize(id) >= 3);
  s.guestDiscard.push(...p.keep.filter(id => !stay.includes(id))); p.keep = stay;
}

// ───────── 主入口 ─────────
const take = (have: Items, list: unknown, allowed: Item[]) => {
  if (!Array.isArray(list) || list.some(k => !allowed.includes(k))) bad("请选餐饮");
  const n = noItems(); for (const k of list as Item[]) n[k]++;
  for (const k of ITEMS) if (n[k] > have[k]) bad(`厨房里${ITEM_NAME[k]}不够`);
  return n;
};
const minus = (a: Items, b: Items) => { for (const k of ITEMS) a[k] -= b[k]; };
function swap(s: State, who: number, spendList: unknown, gainList: unknown, src: string) {
  const p = s.players[who], out = take(p.kitchen, spendList, FOOD), gain = gainList as Item[];
  if (!Array.isArray(gain) || gain.some(k => !FOOD.includes(k)) || gain.length !== (spendList as Item[]).length) bad("换来的份数要和交出的一样多");
  if (gain.some(k => out[k])) bad("要换成别的餐饮，不能换回同一种");
  minus(p.kitchen, out); const got = noItems(); for (const k of gain) got[k]++; gainItems(s, who, got, src);
}

export function canPass(s: State, who: number) { return active(s, who) && !s.turn.touched && !s.players[who].todo.length; }
export function canEnd(s: State, who: number) { return active(s, who) && s.turn.die && !s.players[who].todo.length; }
export const canKey = (s: State, who: number) => s.opts.m4 && s.key == null && active(s, who) && !s.turn.die && !s.players[who].everPassed;
/** 现在需要谁操作。 */
export function waiting(s: State): number[] {
  if (s.phase === "over") return [];
  if (s.phase === "draft") return s.picked.flatMap((c, i) => c == null ? [i] : []);
  if (s.phase === "review") return s.players.flatMap((p, i) => p.ready ? [] : [i]);
  if (s.phase === "rooms0") return s.players.flatMap((p, i) => p.todo.length ? [i] : []);
  if (s.phase === "emperor") { const w = s.order.filter(i => s.players[i].todo.length); return tile(s.tiles[emperorIndex(s)]).id === "B-dance" ? w.slice(0, 1) : w; }
  if (s.phase === "auction") { const hiring = s.players.findIndex(p => p.todo.length); return [hiring >= 0 ? hiring : s.auction ? s.auction.turn : s.actor]; }
  return [s.actor];
}
const emperorIndex = (s: State) => s.round === 3 ? 0 : s.round === 5 ? 1 : 2;

export function apply(s: State, who: number, m: Move, rng: Rng) {
  if (!m || typeof m !== "object") bad("操作格式错误");
  if (!s.players[who]) bad("你不在这局里");
  if (s.phase === "over") bad("这局已经结束");
  if (!waiting(s).includes(who)) bad("现在不是你操作");
  s.events = [];
  const p = s.players[who];
  if (m.type === "READY") { if (s.phase !== "review") bad("现在不需要确认"); p.ready = true; if (s.players.every(x => x.ready)) nextRound(s, rng); return; }
  if (m.type === "KEEP") {
    const pack = s.packs[who]; if (s.phase !== "draft" || !s.solo) bad("现在不能选牌");
    if (!Array.isArray(m.cards) || new Set(m.cards).size !== 6 || m.cards.length !== 6 || m.cards.some(c => !pack.includes(c))) bad("请留下 6 张员工牌");
    p.hand = [...m.cards]; s.staffDeck.push(...pack.filter(c => !m.cards.includes(c))); s.packs = []; s.drafted = []; s.picked = []; s.reveal++; return afterDraft(s, rng);
  }
  if (m.type === "SOLO") { if (!isRival(s, who) || s.phase !== "turn") bad("现在不能这样做"); return rivalStep(s, rng); }
  if (isRival(s, who)) bad("对手只照指令卡行动");
  if (m.type === "DRAFT") { if (s.solo) bad("请一次选好 6 张"); if (s.phase !== "draft") bad("现在不能选牌"); return draft(s, who, m.card, rng); }
  if (m.type === "DO" || m.type === "SKIP") {
    const t = p.todo.find(x => x.id === m.id) ?? bad("这一步已经完成了");
    if (s.phase === "rooms0" && !t.must && p.todo.some(x => x.must)) bad("先准备好开局的 3 间房");
    if (m.type === "SKIP") { if (t.must) bad("这一步不能跳过"); drop(s, who, t); }
    else perform(s, who, t, m, rng);
    settle(s, who); return advance(s, who, rng);
  }
  if (p.todo.length) bad("先处理完手上的奖励");
  if (m.type === "HOTEL") {
    if (!s.solo || s.phase !== "auction" || !s.entrances.includes(m.hotel)) return bad("请选一家酒店");
    gainEntrance(s, who, m.hotel); s.entrances = []; settle(s, who); return auctionNext(s);
  }
  if (m.type === "BID" || m.type === "BID_PASS") { if (s.solo) bad("单人模式直接选酒店，不用出价"); if (s.phase !== "auction") bad("现在不是竞价"); return bid(s, who, m, rng); }
  if (m.type === "REHEARSAL") {
    if (s.phase !== "rehearsal" || !s.rehearsals.includes(m.board)) bad("请选一块排练室");
    s.rehearsals = s.rehearsals.filter(b => b !== m.board); p.rehearsal = m.board; p.rest = [1, 2, 3, 4];
    s.order.shift(); if (s.order.length) s.actor = s.order[0]; else beginGuests(s);
    return;
  }
  if (s.phase !== "turn") bad("现在还不能这样做");
  const T = s.turn;
  if (m.type === "PASS") {
    if (!canPass(s, who)) bad("这回合已经开始了，不能过");
    p.passed = p.everPassed = true; s.events.push({ t: "pass", p: who }); note(s, who, "先过，等重掷"); return nextTurn(s, rng);
  }
  if (m.type === "END") { if (!T.die) bad("要先拿一颗骰子"); return nextTurn(s, rng); }
  // 每个动作单独累计，铃铛员工只看「一次行动里」得到多少
  T.acc = { e: 0, dish: 0, drink: 0 }; T.offered = [];
  switch (m.type) {
    case "GUEST":
      if (T.die) bad("拿骰子之前才能接客");
      if (T.guest >= (p.entrance === "kaufman" ? 2 : 1)) bad("这回合已经接过客了");
      takeGuest(s, who, m.slot, false, rng); T.guest++; break;
    case "DIE": takeDie(s, who, m); break;
    case "KEY": {
      if (!canKey(s, who)) bad("现在不能拿万能钥匙");
      if (!FOOD.includes(m.item)) bad("请选一份餐饮");
      s.key = who; T.die = true; p.dice.push(0); s.events.push({ t: "key", p: who }); note(s, who, "拿走万能钥匙，下一轮先手");
      for (let k = 2; k < s.n; k++) { const o = s.players[(who + k) % s.n]; o.money = Math.min(20, o.money + k - 1); s.events.push({ t: "money", p: (who + k) % s.n, n: k - 1 }); }
      corogari(s, who); mainAction(s, who, m.as, 1, null); gainItems(s, who, { [m.item]: 1 }, "万能钥匙"); break;
    }
    case "SERVE": {
      if (!Array.isArray(m.moves) || !m.moves.length || m.moves.length > 3 && !has(p, 24) || m.moves.length > 40) bad("一次最多上 3 份");
      spend(s, who, has(p, 24) ? 0 : 1);
      for (const x of m.moves) { serve(p, x.table, x.item); if (p.kitchen[x.item] < 1) bad(`厨房里没有${ITEM_NAME[x.item]}了`); p.kitchen[x.item]--; }
      s.events.push({ t: "serve", p: who, moves: m.moves }); break;
    }
    case "CHECKIN": {
      const t = p.cafe[m.table]; if (!t || !complete(s, who, t)) bad("这位客人的单还没上齐");
      if (!checkinCells(p, t.id).includes(m.cell)) bad("要住同色的空房，绿色客人可以住任何空房");
      const reward = leave(s, who, m.table); p.sent[p.sent.length - 1].cell = m.cell; s.events.push({ t: "checkin", p: who, id: t.id, cell: m.cell, table: m.table });
      note(s, who, `${guest(t.id).name}入住`); reward(); occupy(s, who, m.cell); break;
    }
    case "BALL": {
      const t = p.cafe[m.table]; if (!t || !complete(s, who, t)) bad("这位客人的单还没上齐");
      if (guest(t.id).roomOnly) bad(`${guest(t.id).name}只能入住，不能去舞厅`);
      const dance = sendDancer(s, who, 0, m.hall, m.row, m.section, "客人");
      const reward = leave(s, who, m.table); s.events.push({ t: "ball", p: who, id: t.id, table: m.table }); reward(); dance(); break;
    }
    case "GOAL": {
      if (!canGoal(s, who, m.slot)) bad("这个目标还没达成，或已经没有位置");
      const o = s.objectives[m.slot], vp = OBJECTIVE_VP[o.marks.length]; o.marks.push(who); p.goals.push(m.slot); releaseKept(s, who);
      s.events.push({ t: "goal", p: who, id: o.id, n: vp }); note(s, who, `完成目标：${objective(o.id).text}`);
      gainVp(s, who, vp, "目标"); if (has(p, 132)) gainItems(s, who, { H: 2 }, "编曲家"); ring(s, who, 179); break;
    }
    case "OWN_GOAL": {
      const o = p.own[m.slot]; if (!o || o.done || !goalMet(s, who, o.id)) bad("这个目标还没达成");
      o.done = true; releaseKept(s, who); const vp = s.round <= 3 ? 15 : s.round <= 5 ? 10 : 5; s.events.push({ t: "goal", p: who, id: o.id, n: vp }); gainVp(s, who, vp, "个人目标"); break;
    }
    case "USE": use(s, who, m); break;
    case "EINSTEIN":
      if (!celeb(s, who, "einstein") || p.einstein) bad("这轮不能再换了");
      if (!Array.isArray(m.spend) || !m.spend.length || m.spend.length > 4) bad("最多换 4 份");
      swap(s, who, m.spend, m.gain, "爱因斯坦"); p.einstein = true; break;
    case "WRAY": {
      if (p.entrance !== "wray" || T.wray || !p.wray.includes(m.tile)) bad("这回合不能用这块皇帝板块");
      const t = tile(m.tile), back = { A: 1, B: 2, C: 3 }[t.group]; if (p.emperor < back) bad(`皇帝轨道要至少 ${back} 格`);
      p.emperor -= back; T.wray = true; p.wray = p.wray.filter(x => x !== m.tile); s.events.push({ t: "emperor", p: who, n: -back }); grant(s, who, t.good, "雷大酒店"); break;
    }
    default: bad("不认识的操作");
  }
  T.touched = true; settle(s, who);
}
function serve(p: Player, ti: number, item: Item) {
  const t = p.cafe[ti]; if (!t || !ITEMS.includes(item)) return bad("请把餐饮放到客人桌上");
  if (!missing(t)[item]) bad(`${guest(t.id).name}不需要${ITEM_NAME[item]}`);
  t.got[item]++;
}
function drop(s: State, who: number, t: Todo) {
  const p = s.players[who]; p.todo.splice(p.todo.indexOf(t), 1);
  if (t.kind === "draw3") s.staffDeck.push(...t.cards!);
}
/** 用掉一次：次数归零就从待办移除。 */
function tick(s: State, who: number, t: Todo) { if (--t.n <= 0) { const p = s.players[who], i = p.todo.indexOf(t); if (i >= 0) p.todo.splice(i, 1); } }

function use(s: State, who: number, m: Extract<Move, { type: "USE" }>) {
  const p = s.players[who], c = has(p, m.staff) ? staff(m.staff) : bad("你没有雇这名员工");
  if (c.when !== "round" || c.id === 133) bad("这名员工不用手动使用");
  if (p.used.includes(c.id)) bad("这名员工这轮已经用过了");
  const pay = (k: Item, n: number) => { if (p.kitchen[k] < n) bad(`厨房里要有 ${n} 份${ITEM_NAME[k]}`); p.kitchen[k] -= n; };
  p.used.push(c.id); s.events.push({ t: "use", p: who, id: c.id }); note(s, who, `使用${c.name}`);
  switch (c.id) {
    case 1: gainItems(s, who, { S: 1 }, c.name); break;
    case 2: gainItems(s, who, { C: 1 }, c.name); break;
    case 3: gainItems(s, who, { W: 1 }, c.name); break;
    case 4: gainItems(s, who, { K: 1 }, c.name); break;
    case 122: pay("H", 1); gainVp(s, who, 5, c.name); break;
    case 123: spend(s, who, 2); gainVp(s, who, 3, c.name); gainItems(s, who, { H: 1 }, c.name); break;
    case 128: { const out = take(p.kitchen, m.spend, FOOD); if (total(out) !== 1) bad("请选 1 份餐饮"); minus(p.kitchen, out); if (!danceSeats(s, who, 1).length) bad("现在送不了舞者"); push(s, who, { kind: "dance", n: 1, disc: 1, src: c.name }); break; }
    case 129: gainItems(s, who, { H: 1 }, c.name); break;
    case 170: pay("K", 1); push(s, who, { kind: "guest", n: 1, free: true, src: c.name }); gainVp(s, who, 3, c.name); break;
    case 171: pay("C", 1); if (!roomCells(s, who, 2).length) bad("现在没有能准备的房间"); push(s, who, { kind: "room", n: 1, disc: 2, src: c.name }); break;
    case 173: pay("S", 2); gainVp(s, who, 2, c.name); gainMoney(s, who, 2, c.name); break;
    case 175: if (!Array.isArray(m.spend) || m.spend.length !== 2) bad("请选 2 份餐饮来换"); swap(s, who, m.spend, m.gain, c.name); gainVp(s, who, 2, c.name); break;
    case 176: pay("W", 2); gainVp(s, who, 2, c.name); gainEmperor(s, who, 2, c.name); break;
    case 177: if (p.emperor < 2) bad("皇帝轨道要至少 2 格"); if (!p.hand.some(x => hireCost(x, 3) <= p.money)) bad("手上没有雇得起的员工"); p.emperor -= 2; s.events.push({ t: "emperor", p: who, n: -2 }); push(s, who, { kind: "hire", n: 1, disc: 3, src: c.name }); break;
    default: bad("这名员工还不能使用");
  }
}

function perform(s: State, who: number, t: Todo, m: Extract<Move, { type: "DO" }>, rng: Rng) {
  const p = s.players[who], list = (n: number, allowed: Item[]) => { if (!Array.isArray(m.items) || m.items.length !== n || m.items.some(k => !allowed.includes(k))) bad(`请选 ${n} 份`); const r = noItems(); for (const k of m.items!) r[k]++; return r; };
  const gone = () => { const i = p.todo.indexOf(t); if (i >= 0) p.todo.splice(i, 1); };
  switch (t.kind) {
    case "place": {
      const left = { ...noItems(), ...t.items };
      if (!Array.isArray(m.moves) || m.moves.length > t.n) bad("请决定这些餐饮放哪");
      for (const x of m.moves!) { serve(p, x.table, x.item); if (left[x.item] < 1) bad(`没有多的${ITEM_NAME[x.item]}了`); left[x.item]--; }
      for (const k of ITEMS) p.kitchen[k] += left[k];
      if (m.moves!.length) s.events.push({ t: "serve", p: who, moves: m.moves }); gone(); break;
    }
    case "any": { const got = list(t.n, FOOD); gone(); gainItems(s, who, got, t.src); break; }
    case "one": { const got = list(t.n, [...t.opts!] as Item[]); gone(); gainItems(s, who, got, t.src); break; }
    case "dishes": case "drinks": {
      const [a, b] = (t.kind === "dishes" ? ["S", "C"] : ["W", "K"]) as Item[], got = list(t.n, s.opts.m1 ? [a, b, "H"] : [a, b]);
      if (got[a] < got[b] || got[b] < got.H) bad(`${ITEM_NAME[a]}不能比${ITEM_NAME[b]}少${s.opts.m1 ? `，${ITEM_NAME[b]}不能比香槟少` : ""}`);
      gone(); gainItems(s, who, got, t.src); break;
    }
    case "split": { const money = m.money!; if (!Number.isInteger(money) || money < 0 || money > t.n) bad("请分配克朗和皇帝"); gone(); gainMoney(s, who, money, t.src); gainEmperor(s, who, t.n - money, t.src); break; }
    case "room": { const keep = { ...t }; tick(s, who, t); prepare(s, who, m.cell!, keep); break; }
    case "occ": if (!vacant(p, t.maxFloor).includes(m.cell!)) bad("请选一间准备好的空房"); tick(s, who, t); occupy(s, who, m.cell!); break;
    case "hire": { if (!p.hand.includes(m.card!)) bad("请从手牌里选员工"); p.hand.splice(p.hand.indexOf(m.card!), 1); if (t.staff === 133) p.used.push(133); tick(s, who, t); hire(s, who, m.card!, t.disc ?? 0, t.setup); break; }
    case "draw3": { if (!t.cards!.includes(m.card!)) bad("请从抽到的员工里选"); gone(); s.staffDeck.push(...t.cards!.filter(c => c !== m.card)); hire(s, who, m.card!, t.disc ?? 0); break; }
    case "guest": {
      tick(s, who, t); takeGuest(s, who, m.slot!, true, rng);
      if (t.fill) { const g = p.cafe[p.cafe.length - 1]; for (const c of guest(g.id).order) g.got[c as Item]++; s.events.push({ t: "fill", p: who, table: p.cafe.length - 1 }); }
      break;
    }
    case "dance": { if (t.staff === 133) p.used.push(133); tick(s, who, t); sendDancer(s, who, t.disc ?? 0, m.hall!, m.row!, m.section!, t.src)(); break; }
    case "act": {
      const v = m.v!, as = v === 6 ? m.as ?? 0 : v; moveDie(s, who, v, m.from);
      const n = count(s, v); if (!n) bad("要选有骰子的行动");
      if (as < 1 || as > 5) bad("请选 1 到 5 号行动"); spend(s, who, actCost(s, v)); payToll(s, v); gone(); mainAction(s, who, as, n, null); break;
    }
    case "fill": {
      const g = p.cafe[m.table!]; if (!g || !total(missing(g))) return bad("请选一位还没上齐的客人");
      const need = missing(g); for (const k of ITEMS) g.got[k] += need[k]; tick(s, who, t); s.events.push({ t: "fill", p: who, table: m.table }); break;
    }
    case "bell": gone(); p.spent.push(t.staff!); s.events.push({ t: "use", p: who, id: t.staff }); grant(s, who, BELL_FX[t.staff!], t.src); break;
    case "money": gone(); takeMoney(s, who, t.n, t.src); break;
    case "dove": { const d = DOVE.find(x => x.id === m.pick && p.doves.includes(x.id)) ?? bad("请选一枚奖励牌"); p.doves = p.doves.filter(x => x !== d.id); gone(); if (!p.doves.length) p.todo = p.todo.filter(x => x.kind !== "dove"); grant(s, who, [t.opts === "col" ? d.col : d.row], "白鸽"); break; }
    case "pay": { gone(); if (m.pay) { spend(s, who, 1); note(s, who, "会议经理挡下惩罚"); } else punish(s, who, t.tile!); break; }
    case "return": { if (!p.hand.includes(m.card!)) bad("请选要退回的手牌"); p.hand.splice(p.hand.indexOf(m.card!), 1); s.staffDeck.push(m.card!); tick(s, who, t); break; }
    case "demolish": { if (!t.from!.includes(m.cell!)) bad("请选要拆的房间"); gone(); demolish(s, who, m.cell!, t.opts === "occ", t.n - 1); break; }
    case "fire": { if (!t.from!.includes(m.card!)) bad("请选一名终局员工"); gone(); p.staff = p.staff.filter(x => x !== m.card); s.events.push({ t: "fire", p: who, id: m.card }); break; }
    case "recall": { const row = m.row!; if (!(inHall(s, t.hall!, who)[row] > 0)) bad("请选有你舞者的一排"); tick(s, who, t); recall(s, who, t.hall!, row); break; }
    case "payItem": { const got = list(1, FOOD); if (ITEMS.some(k => got[k] > p.kitchen[k])) bad("厨房里没有这份"); minus(p.kitchen, got); gone(); break; }
    case "gift": if (!t.from!.includes(m.table!)) bad("请选对手的一位客人"); gone(); give(s, m.table!, t.opts as Item); break;
    case "bin": { const i = s.dice.findIndex(d => d.c === m.v); if (i < 0) bad("请选要扔掉的骰子"); s.dice.splice(i, 1); gone(); reroll(s, rng); break; }
  }
}
function recall(s: State, who: number, h: number, row: number) {
  const list = h === 2 && row === 2 && s.balcony.includes(who) ? s.balcony : s.halls[h].rows[row];
  list.splice(list.lastIndexOf(who), 1); s.events.push({ t: "recall", p: who, hall: h, row });
}
/** 最高一层里可拆的房间；below 限定更低的楼层。 */
function topRooms(p: Player, kind: 1 | 2, below = 4) { for (let f = Math.min(3, below - 1); f >= 0; f--) { const c = [0, 1, 2, 3, 4].map(x => f * 5 + x).filter(x => p.rooms[x] === kind); if (c.length) return c; } return []; }
function demolish(s: State, who: number, cell: number, occ: boolean, more: number) {
  const p = s.players[who]; p.rooms[cell] = 0; for (const x of p.sent) if (x.cell === cell) delete x.cell; s.events.push({ t: "demolish", p: who, cell });
  if (more > 0) askDemolish(s, who, occ, more, occ ? floorOf(cell) : 4);
}
function askDemolish(s: State, who: number, occ: boolean, n: number, below = 4) {
  const c = topRooms(s.players[who], occ ? 2 : 1, below); if (!c.length) return;
  if (c.length === 1) return demolish(s, who, c[0], occ, n - 1);
  push(s, who, { kind: "demolish", n, from: c, opts: occ ? "occ" : "", must: true, src: occ ? "拆掉一间住客房" : "拆掉一间空房" });
}
function punish(s: State, who: number, id: string) {
  const p = s.players[who], lose = (n: number) => gainVp(s, who, -n, "皇帝惩罚"), wipe = () => { p.kitchen = noItems(); };
  const pay = (n: number) => { p.money -= n; s.events.push({ t: "money", p: who, n: -n }); };
  s.events.push({ t: "punish", p: who, id });
  switch (id) {
    case "A-money": p.money >= 3 ? pay(3) : lose(5); break;
    case "B-money": p.money >= 5 ? pay(5) : lose(7); break;
    case "A-items": wipe(); break;
    case "B-items": wipe(); p.cafe.forEach(t => { t.got = noItems(); }); break;
    case "A-staff": p.hand.length >= 2 ? push(s, who, { kind: "return", n: 2, must: true, src: "退回 2 张员工手牌" }) : lose(5); break;
    case "B-staff": case "B-draw": p.hand.length >= 3 ? push(s, who, { kind: "return", n: 3, must: true, src: "退回 3 张员工手牌" }) : lose(7); break;
    case "A-room": vacant(p).length ? askDemolish(s, who, false, 1) : lose(5); break;
    case "B-room": vacant(p).length >= 2 ? askDemolish(s, who, false, 2) : lose(7); break;
    case "C-points": lose(8); break;
    case "C-room": askDemolish(s, who, true, 2); break;
    case "C-count": if (p.staff.length) lose(2 * p.staff.length); break;
    case "C-free": { const end = p.staff.filter(x => staff(x).when === "end"); if (!end.length) lose(10); else push(s, who, { kind: "fire", n: 1, from: end, must: true, src: "辞退 1 名终局员工" }); break; }
    case "A-champagne": if (p.kitchen.H >= 2) p.kitchen.H -= 2; else lose(5); break;
    case "B-dance": case "C-dance": {
      const h = id === "B-dance" ? 1 : 2, n = h, rows = inHall(s, h, who), sum = rows[0] + rows[1] + rows[2];
      if (sum < n) { lose(h === 1 ? 7 : 10); break; }
      if (rows.filter(Boolean).length === 1) for (let k = 0; k < n; k++) recall(s, who, h, rows.findIndex(Boolean));
      else push(s, who, { kind: "recall", n, hall: h, must: true, src: `撤走 ${n} 名舞者` });
      break;
    }
    case "A-mix": if (p.money >= 2 && FOOD.some(k => p.kitchen[k])) { pay(2); push(s, who, { kind: "payItem", n: 1, must: true, src: "交出 1 份餐饮" }); } else lose(5); break;
    case "C-goals": p.money = 0; wipe(); break;
  }
}

// ───────── 开局选牌、竞价 ─────────
function draft(s: State, who: number, card: number, rng: Rng) {
  if (!s.packs[who].includes(card)) bad("请从这叠牌里选一张");
  s.picked[who] = card; if (s.picked.some(c => c == null)) return;
  s.picked.forEach((c, i) => { s.drafted[i].push(c!); s.packs[i] = s.packs[i].filter(x => x !== c); });
  // 传给左手边（顺时针下一位）
  s.packs = s.packs.map((_, i) => s.packs[(i - 1 + s.n) % s.n]); s.picked = Array(s.n).fill(null); s.reveal++;
  if (s.packs[0].length) return;
  s.players.forEach((p, i) => { p.hand = s.drafted[i]; }); s.packs = []; s.drafted = []; s.picked = []; afterDraft(s, rng);
}
function bid(s: State, who: number, m: Extract<Move, { type: "BID" | "BID_PASS" }>, rng: Rng) {
  const a = s.auction, p = s.players[who]; void rng;
  if (!a) {
    if (m.type !== "BID" || !s.entrances.includes(m.hotel ?? "")) return bad("请先选一家酒店开价");
    if (!Number.isInteger(m.bid) || m.bid < 0 || m.bid > p.money) bad("出价不能超过你的克朗");
    const rest = Array.from({ length: s.n }, (_, i) => (who + i) % s.n).filter(i => !s.players[i].entrance);
    s.auction = { hotel: m.hotel!, bid: m.bid, high: who, active: rest, turn: rest[1] ?? who };
    s.events.push({ t: "bid", p: who, n: m.bid, id: m.hotel }); note(s, who, `为${entrance(m.hotel!).name}开价 ${m.bid}`);
  } else {
    const i = a.active.indexOf(who), next = a.active[(i + 1) % a.active.length];
    if (m.type === "BID") {
      if (!Number.isInteger(m.bid) || m.bid <= a.bid) bad("要比现在的出价高"); if (m.bid > p.money) bad("出价不能超过你的克朗");
      a.bid = m.bid; a.high = who; a.turn = next; s.events.push({ t: "bid", p: who, n: m.bid, id: a.hotel }); note(s, who, `加到 ${m.bid}`);
    } else { a.active = a.active.filter(x => x !== who); a.turn = next; s.events.push({ t: "bidpass", p: who }); note(s, who, "退出竞价"); }
  }
  const b = s.auction!; if (b.active.length > 1) return;
  spend(s, b.high, b.bid); s.auction = null; gainEntrance(s, b.high, b.hotel);
  const left = s.players.flatMap((x, i) => x.entrance ? [] : [i]);
  if (left.length === 1) gainEntrance(s, left[0], s.entrances[0]);
  s.players.forEach((_, i) => settle(s, i)); auctionNext(s);
}
function auctionNext(s: State) {
  if (s.players.some(p => p.todo.length)) return;
  const left = Array.from({ length: s.n }, (_, i) => (s.start + i) % s.n).filter(i => !s.players[i].entrance && !isRival(s, i));
  if (left.length) { s.actor = left[0]; return; }
  beginRehearsal(s);
}

// ───────── 官方单人对手（Dinner for One） ─────────
export const RIVAL = 1;
export const isRival = (s: State, who: number) => !!s.solo && who === RIVAL;
export const RIVAL_NAME = (o: Options) => o.m1 || o.m2 ? "伊丽莎白" : "利奥波德";
function openSolo(s: State, level: 1 | 2 | 3, pile: number[], rng: Rng, rival?: SoloHotelId) {
  const o = s.opts, foe = s.players[RIVAL];
  const x: Solo = s.solo = { level, deck: shuffle(o.m1 || o.m2 ? ELISABETH : LEOPOLD, rng), seen: [], left: [], pile, goals: [0, 0, 0], hotel: o.m3 ? rival ?? SOLO_HOTELS[rng(4)].id : null, stars: 0, tolls: Array(7).fill(0), cells: [], gears: [], items: Array(7).fill(null), pool: [], kept: [] };
  if (x.hotel === "sushi") x.cells = [3, 4, 5, 6, 7, 10];
  if (x.hotel !== "couture") return;
  // 三位 5–7 分、不要香槟的贵客，房间从顶楼左边开始留
  const vip = s.guestDeck.filter(id => [5, 6, 7].includes(guest(id).vp) && !guest(id).order.includes("H")).slice(0, 3);
  s.guestDeck = shuffle(s.guestDeck.filter(id => !vip.includes(id)), rng);
  for (const id of vip) {
    const cell = [3, 2, 1, 0].flatMap(f => [0, 1, 2, 3, 4].map(c => f * 5 + c)).find(c => !foe.rooms[c] && (guest(id).color === "G" || colorAt(foe, c) === guest(id).color))!;
    foe.rooms[cell] = 1; foe.cafe.push({ id, got: noItems() }); x.kept.push({ id, cell }); x.pool.push(...guest(id).order as unknown as Item[]); gainVp(s, RIVAL, ROOM_VP[cell], "高层房间");
  }
  for (let i = 0; x.pool.length < 18; i++) x.pool.push(FOOD[i % 4]);
}
/** 高定酒店：玩家拿骰子时，把那格上的餐饮端给对手的贵客。 */
function gift(s: State, who: number, v: number) {
  const x = s.solo, item = x?.items[v]; if (!x || !item) return;
  x.items[v] = null; const from = s.players[RIVAL].cafe.flatMap((t, i) => missing(t)[item] ? [i] : []);
  if (from.length === 1) give(s, from[0], item); else if (from.length) push(s, who, { kind: "gift", n: 1, opts: item, from, must: true, src: "高定酒店" });
}
function give(s: State, ti: number, item: Item) {
  const foe = s.players[RIVAL], t = foe.cafe[ti], x = s.solo!; t.got[item]++;
  s.events.push({ t: "gift", p: RIVAL, item, table: ti });
  if (total(missing(t))) return;
  const { cell } = x.kept.find(k => k.id === t.id)!; foe.cafe.splice(ti, 1); foe.rooms[cell] = 2; foe.sent.push({ id: t.id, round: s.round, cell }); s.guestDiscard.push(t.id);
  s.events.push({ t: "checkin", p: RIVAL, id: t.id, cell, table: ti }); note(s, RIVAL, `${guest(t.id).name}入住`); gainVp(s, RIVAL, guest(t.id).vp, "客人");
}
/** 对手给这种颜色的客人安排哪一间：蓝红黄从底层最左找起，绿色从最右一列的底层找起。 */
export function rivalCell(s: State, color: Color) {
  const p = s.players[RIVAL], cells = color === "G" ? [4, 3, 2, 1, 0].flatMap(c => [0, 1, 2, 3].map(f => f * 5 + c)) : Array.from({ length: 20 }, (_, i) => i).filter(c => colorAt(p, c) === color);
  return cells.find(c => !p.rooms[c]) ?? -1;
}
/** 从左到右或从右到左，挑数值最大的第一个。 */
function topmost<T>(list: T[], value: (x: T) => number, hand: "L" | "R"): T | undefined { let out: T | undefined; for (const x of hand === "R" ? list : [...list].reverse()) if (out === undefined || value(x) > value(out)) out = x; return out; }
/** 指令卡让对手拿哪位客人；都住不下时返回 -1。 */
export function rivalGuest(s: State, color: string, hand: "L" | "R") {
  const fit = s.queue.flatMap((id, i) => id != null && rivalCell(s, guest(id).color) >= 0 ? [i] : []), same = fit.filter(i => guest(s.queue[i]!).color === color);
  return topmost(same.length ? same : fit, i => guest(s.queue[i]!).vp, hand) ?? -1;
}
/** 指令卡让对手拿几点的骰子，以及哪颗彩色骰子。 */
export function rivalDie(s: State, want: number[] | "color", hand: "L" | "R") {
  const fame = (c: number) => s.lounge[c]?.vp ?? 0, colors = [0, 1, 2].filter(c => s.dice.some(d => d.c === c));
  if (want === "color" && colors.length) { const c = topmost(colors, fame, hand)!; return { v: s.dice.find(d => d.c === c)!.v, c }; }
  const there = (list: number[]) => list.filter(v => count(s, v) > 0), named = want === "color" ? [] : there([...want].sort((a, b) => a - b));
  const v = topmost(named.length ? named : there([1, 2, 3, 4, 5, 6]), x => count(s, x), hand)!;
  return { v, c: topmost(colors.filter(c => s.dice.some(d => d.v === v && d.c === c)), fame, hand) ?? null };
}
/** 推进一个目标；不指定或已经完成就推进进度最少的。 */
function rivalGoal(s: State, slot: number, hand: "L" | "R") {
  const x = s.solo!, at = slot >= 0 && x.goals[slot] < 3 ? slot : topmost([0, 1, 2].filter(i => x.goals[i] < 3), i => -x.goals[i], hand);
  if (at === undefined) return; const o = s.objectives[at], step = ++x.goals[at];
  if (step < 3) { s.events.push({ t: "mark", p: RIVAL, slot: at, step }); return note(s, RIVAL, `推进目标：${objective(o.id).text}，还差 ${3 - step} 步`); }
  const vp = OBJECTIVE_VP[o.marks.length] ?? 0; o.marks.push(RIVAL); s.players[RIVAL].goals.push(at);
  s.events.push({ t: "goal", p: RIVAL, id: o.id, n: vp }); note(s, RIVAL, `完成目标：${objective(o.id).text}`); gainVp(s, RIVAL, vp, "目标");
}
/** 送舞者去下排：1 = 下一座要计分的舞厅，2 = 再下一座；满了按规则往右找。 */
function rivalDance(s: State, far: boolean) {
  const p = s.players[RIVAL], section = p.rest.findIndex(Boolean); if (section < 0) return;
  const next = s.round <= 3 ? 0 : s.round <= 5 ? 1 : 2, room = (h: number) => s.halls[h].rows[0].length < hall(s.halls[h].id).slots[2][0];
  let h = Math.min(2, next + (far ? 1 : 0)); if (!room(h)) h = far ? 2 : [0, 1, 2].find(i => i > h && room(i)) ?? 2;
  const row = room(h) ? 0 : 2, balcony = !room(h); p.rest[section]--; if (balcony) s.balcony.push(RIVAL); else s.halls[h].rows[row].push(RIVAL);
  s.events.push({ t: "dance", p: RIVAL, hall: h, row, section, balcony }); note(s, RIVAL, `送舞者去${hall(s.halls[h].id).name}`);
}
/** 对手的回合分几步走，每步单独播：翻卡、一位位客人、骰子、下段、收尾。 */
function rivalStep(s: State, rng: Rng) {
  const x = s.solo!, step = x.left[0], who = RIVAL;
  if (step === undefined) {
    if (!x.deck.length) x.deck = shuffle(x.seen.splice(0), rng);
    const card = soloCard(x.deck.shift()!); x.seen.push(card.id); s.reveal++;
    x.left = [...(card.guests.match(/[BRYG?][12]?/g) ?? []), "die", "acts", "end"];
    s.events.push({ t: "order", p: who, id: card.id }); return note(s, who, "翻开一张指令卡");
  }
  const card = soloCard(x.seen[x.seen.length - 1]); x.left.shift();
  if (step === "die") rivalTakesDie(s, card.die, card.hand);
  else if (step === "acts") rivalActs(s, card.acts, card.hand);
  else if (step === "end") nextTurn(s, rng);
  else rivalTakesGuest(s, step[0], step[1] ?? "", card.hand, rng);
}
/** 上段：客人。立刻得分并入住；开了舞会、符号上有舞者的去舞厅。 */
function rivalTakesGuest(s: State, color: string, ball: string, hand: "L" | "R", rng: Rng) {
  const x = s.solo!, p = s.players[RIVAL], slot = rivalGuest(s, color, hand); if (slot < 0) return note(s, RIVAL, "没有住得下的客人");
  const id = s.queue[slot]!, g = guest(id), tokens = geared(s, id), dance = !!ball && s.opts.m1 && !g.roomOnly && p.rest.some(Boolean), cell = dance ? undefined : rivalCell(s, g.color);
  x.gears = x.gears.filter(k => k !== id); s.guestDiscard.push(id); p.sent.push({ id, round: s.round, ...(dance ? {} : { cell }) });
  s.events.push({ t: "stay", p: RIVAL, id, slot, ...(dance ? {} : { cell }) }); note(s, RIVAL, dance ? `带${g.name}去舞厅` : `${g.name}入住`);
  gainVp(s, RIVAL, g.vp, "客人"); if (tokens) gainVp(s, RIVAL, 8 * tokens, "寿司度假村");
  refill(s, slot, rng);
  if (cell === undefined) return rivalDance(s, ball === "2");
  p.rooms[cell] = 2; gainVp(s, RIVAL, ROOM_VP[cell], "高层房间");
  if (!x.cells.includes(cell)) return;
  x.cells = x.cells.filter(c => c !== cell);
  if (s.queue[0] != null) { x.gears.push(s.queue[0]); s.events.push({ t: "gear", p: RIVAL, slot: 0, cell }); note(s, RIVAL, `${guest(s.queue[0]).name}带上了齿轮`); }
}
/** 中段：骰子。只拿走，不做行动；彩色骰子另有奖励。 */
function rivalTakesDie(s: State, want: number[] | "color", hand: "L" | "R") {
  if (!s.dice.length) return;
  const x = s.solo!, p = s.players[RIVAL], { v, c } = rivalDie(s, want, hand); s.dice.splice(s.dice.findIndex(d => d.v === v && (d.c ?? null) === c), 1); p.dice.push(v);
  s.events.push({ t: "die", p: RIVAL, v, color: c, as: v }); note(s, RIVAL, `拿走 ${v} 点骰子`);
  if (x.hotel === "toll") { x.tolls[v]++; s.events.push({ t: "toll", p: RIVAL, v }); }
  const star = c == null ? null : s.lounge[c]; if (c == null || !star) return;
  s.lounge[c] = null; p.celebs.push(star.id); s.events.push({ t: "celeb", p: RIVAL, id: star.id }); note(s, RIVAL, `请来${celebrity(star.id).name}`); gainVp(s, RIVAL, star.vp, "名人");
  if (c === 0) rivalGoal(s, -1, hand); else if (c === 1) gainEmperor(s, RIVAL, 2, "名人"); else gainVp(s, RIVAL, 2, "名人");
}
/** 下段：按难度做。 */
function rivalActs(s: State, acts: string, hand: "L" | "R") {
  const x = s.solo!, p = s.players[RIVAL];
  for (const raw of acts.split(" ")) {
    const [act, min] = raw.split("@"), k = act[0], a = act.slice(1); if (x.level < Number(min ?? 1)) continue;
    if (k === "e") { gainEmperor(s, RIVAL, Number(a), "指令卡"); note(s, RIVAL, `皇帝前进 ${a} 格`); }
    else if (k === "s") { const id = x.pile.shift(); if (id !== undefined) { p.staff.push(id); s.events.push({ t: "hire", p: RIVAL, id }); note(s, RIVAL, `翻出${staff(id).name}`); } }
    else if (k === "g") { rivalGoal(s, "ABC".indexOf(a), hand); if (x.hotel === "stars" && x.stars < 9) { x.stars++; s.events.push({ t: "star", p: RIVAL, n: 1 }); } }
    else if (k === "d" && s.opts.m1) rivalDance(s, a === "2");
  }
}

// ───────── 推进 ─────────
function advance(s: State, who: number, rng: Rng) {
  const p = s.players[who];
  if (s.phase === "auction") return auctionNext(s);
  if (s.phase === "guest0" && !p.todo.length) {
    if (p.entrance === "kaufman" && p.cafe.length === 1 && !p.stats.kaufman0) { p.stats.kaufman0 = 0.5; return push(s, who, { kind: "guest", n: 1, free: true, setup: true, src: "考夫曼：可再选 1 位" }); }
    delete p.stats.kaufman0;
    s.order.shift(); if (s.order.length) { s.actor = s.order[0]; return; }
    return beginRooms(s);
  }
  if (s.phase === "rooms0" && s.players.every(x => !x.todo.length)) return beginRound(s, rng);
  if (s.phase === "emperor" && s.players.every(x => !x.todo.length)) return ballScoring(s);
}
function roll(s: State, rng: Rng) { for (const d of s.dice) d.v = rng(6) + 1; s.reveal++; s.events.push({ t: "roll", p: -1, dice: s.dice.map(d => ({ ...d })) }); }
function beginRound(s: State, rng: Rng) {
  s.phase = "turn"; s.key = null;
  s.players.forEach((p, i) => { p.tile = (i - s.start + s.n) % s.n + 1; p.dice = []; p.passed = p.everPassed = false; p.used = []; p.einstein = false; p.ready = false; });
  s.dice = Array.from({ length: { 2: 10, 3: 12, 4: 14 }[s.n]! }, (_, i) => s.opts.m2 && i < 3 ? { v: 1, c: i } : { v: 1 });
  if (s.solo?.hotel === "couture") for (let v = 1; v <= 6; v++) if (!s.solo.items[v] && s.solo.pool.length) s.solo.items[v] = s.solo.pool.splice(rng(s.solo.pool.length), 1)[0];
  s.events.push({ t: "round", p: -1, n: s.round }); roll(s, rng); nextTurn(s, rng);
}
/** 顺位牌上第一、第二个数字。 */
export const turnNumbers = (s: State, p: Player) => s.opts.m4 ? [p.tile, p.tile + s.n] : [p.tile, 2 * s.n + 1 - p.tile];
export function upcoming(s: State) {
  return s.players.flatMap((p, i) => turnNumbers(s, p).slice(p.dice.length).map(n => ({ n, p: i, passed: p.passed }))).sort((a, b) => a.n - b.n);
}
function nextTurn(s: State, rng: Rng) {
  s.turn = freshTurn();
  if (!s.dice.length) return endRound(s, rng);
  const list = upcoming(s); if (!list.length) return endRound(s, rng);
  const next = list.find(x => !x.passed);
  if (next) { s.actor = next.p; return; }
  // 大家都过了：扔掉一颗再重掷，优先扔白骰子
  const white = s.dice.findIndex(d => d.c == null);
  if (white < 0 && s.dice.length > 1) { s.actor = list[0].p; push(s, s.actor, { kind: "bin", n: 1, must: true, src: "扔掉一颗骰子再重掷" }); return; }
  s.dice.splice(Math.max(0, white), 1); reroll(s, rng);
}
function reroll(s: State, rng: Rng) {
  s.players.forEach(p => { p.passed = false; });
  if (!s.dice.length) return endRound(s, rng);
  roll(s, rng); nextTurn(s, rng);
}
function endRound(s: State, rng: Rng) {
  s.actor = -1;
  for (const p of s.players) { s.celebDiscard.push(...p.celebs); p.celebs = []; }
  if (s.opts.m2) {
    s.lounge = s.lounge.map(c => { if (!c) return null; if (c.vp >= 4) { s.celebDiscard.push(c.id); return null; } return { id: c.id, vp: c.vp * 2 }; });
    s.lounge = s.lounge.map(c => { if (c) return c; if (!s.celebDeck.length) { s.celebDeck = shuffle(s.celebDiscard, rng); s.celebDiscard = []; } const id = s.celebDeck.shift(); return id ? { id, vp: 1 } : null; });
  }
  s.players.forEach((p, i) => {
    if (p.entrance !== "kaufman") return;
    const n = p.pile.length; gainVp(s, i, n >= 5 ? 9 : [0, 0, 1, 3, 6][n], "考夫曼");
    p.keep.push(...p.pile); p.pile = []; releaseKept(s, i);
  });
  if (![3, 5, 7].includes(s.round)) return nextRound(s, rng);
  emperorScoring(s);
}
function emperorScoring(s: State) {
  const k = emperorIndex(s), t = tile(s.tiles[k]);
  s.phase = "emperor"; s.order = Array.from({ length: s.n }, (_, i) => (s.start + i) % s.n);
  s.report = { round: s.round, rows: s.players.map(p => ({ from: p.vp, before: p.emperor, track: EMPEROR_VP[p.emperor], good: false, bad: false, hall: 0, ren: 0 })) };
  s.events.push({ t: "scoring", p: -1, n: s.round, tile: t.id });
  for (const i of s.order) {
    const p = s.players[i], r = s.report.rows[i]; gainVp(s, i, r.track, "皇帝轨道"); p.emperor = Math.max(0, p.emperor - [3, 5, 7][k]);
    if (isRival(s, i)) continue; // 单人对手没有赏罚
    if (p.emperor >= 3) { r.good = true; grant(s, i, t.good, "皇帝奖励"); if (has(p, 42)) gainVp(s, i, 5, "园丁"); }
    else if (p.emperor === 0) { r.bad = true; if (has(p, 26) && p.money >= 1) push(s, i, { kind: "pay", n: 1, tile: t.id, must: true, src: "会议经理" }); else punish(s, i, t.id); }
    settle(s, i);
  }
  if (s.players.every(p => !p.todo.length)) ballScoring(s);
}
/** 名次分：并列就把占掉的几名分数加起来平分，向下取整。 */
export function ranked(counts: number[], prizes: number[]) {
  return counts.map(n => { if (!n) return 0; const above = counts.filter(x => x > n).length, same = counts.filter(x => x === n).length; let sum = 0; for (let i = 0; i < same; i++) sum += prizes[above + i] ?? 0; return Math.floor(sum / same); });
}
export function hallScores(s: State, h: number) {
  const rows = s.players.map((_, i) => inHall(s, h, i)), sum = rows.map(r => r[0] + r[1] + r[2]), id = s.halls[h].id;
  let vp = sum.map(() => 0);
  if (id === "apollo") vp = rows.map((r, i) => sum[i] * (r[2] ? 3 : r[1] ? 2 : r[0] ? 1 : 0));
  if (id === "strauss") for (const k of [0, 1, 2]) ranked(rows.map(r => r[k]), [7, 2]).forEach((n, i) => { vp[i] += n; });
  if (id === "odeon") vp = sum.map(n => [0, 1, 4, 9, 16, 25][Math.min(5, n)]);
  if (id === "sperl") vp = ranked(sum, s.n === 2 ? [10, 3] : [15, 10, 5]);
  if (id === "bridge") vp = sum.map(n => 7 * Math.floor(n / 2));
  return sum.map((n, i) => ({ dancers: n, vp: n ? vp[i] : -5, ren: s.players[i].entrance === "ren" && n > 0 && sum.every((x, j) => j === i || x < n) ? 4 : 0 }));
}
function ballScoring(s: State) {
  if (s.solo?.stars) { const n = 5 * Math.ceil(s.solo.stars / 3); s.report!.rows[RIVAL].star = n; gainVp(s, RIVAL, n, "九星客栈"); }
  if (s.opts.m1) hallScores(s, emperorIndex(s)).forEach((r, i) => { gainVp(s, i, r.vp, "舞厅"); gainVp(s, i, r.ren, "雷恩"); s.report!.rows[i].hall = r.vp; s.report!.rows[i].ren = r.ren; });
  s.phase = "review"; s.players.forEach(p => { p.ready = false; });
}
function nextRound(s: State, rng: Rng) {
  if (s.round >= 7) return finish(s);
  s.start = s.key ?? (s.start + 1) % s.n; s.round++; s.report = null; beginRound(s, rng);
}

// ───────── 终局 ─────────
export function endStaffVp(s: State, who: number, id: number): number {
  const p = s.players[who];
  switch (id) {
    case 27: return 3 * occupied(p, "R"); case 28: return 3 * occupied(p, "B"); case 30: return 3 * occupied(p, "Y");
    case 31: return occupied(p); case 32: return 2 * p.staff.length; case 34: return p.rooms.filter(Boolean).length;
    case 37: return 2 * fullGroups(p); case 40: return 5 * p.goals.length; case 41: return 2 * p.emperor;
    case 46: return 5 * fullFloors(p); case 47: return 5 * fullCols(p); case 48: return 4 * Math.min(occupied(p, "B"), occupied(p, "R"), occupied(p, "Y"));
    case 126: return 2 * danced(s, who);
    // 秘书：自动挑对手终局员工里对自己最划算的一张
    case 29: return Math.max(0, ...s.players.flatMap((o, i) => i === who ? [] : o.staff.filter(x => x !== 29 && staff(x).when === "end").map(x => endStaffVp(s, who, x))));
  }
  return 0;
}
/** 终局计分明细，也用来给电脑估分。 */
export function finalLines(s: State, who: number): Line[] {
  const p = s.players[who], lines: Line[] = p.staff.filter(id => staff(id).when === "end").map(id => ({ label: staff(id).name, vp: endStaffVp(s, who, id) }));
  if (p.entrance === "ninas") lines.push({ label: "妮娜之梦", vp: [0, 0, 0, 0, 3, 6, 10][Math.min(6, p.goals.length + p.own.filter(o => o.done).length)] });
  lines.push({ label: "住客房间", vp: p.rooms.reduce((n, r, c) => n + (r === 2 ? floorOf(c) + 1 : 0), 0) });
  if (isRival(s, who)) return lines;
  lines.push({ label: "剩余餐饮和克朗", vp: leftover(p) });
  if (p.cafe.length) lines.push({ label: "没送走的客人", vp: -5 * p.cafe.length });
  return lines;
}
export const leftover = (p: Player) => total(p.kitchen) + p.money;
function finish(s: State) {
  s.final = s.players.map((p, i) => { const l = finalLines(s, i); return [{ label: "局中得分", vp: p.vp }, ...l]; });
  s.players.forEach((p, i) => { p.vp += s.final![i].slice(1).reduce((n, l) => n + l.vp, 0); });
  s.phase = "over"; s.actor = -1; s.report = null;
  const order = ranking(s), best = s.players[order[0]];
  s.winners = s.solo ? [order[0]] : s.players.flatMap((p, i) => p.vp === best.vp && leftover(p) === leftover(best) ? [i] : []);
  s.events.push({ t: "over", p: -1 });
}
/** 单人模式同分算对手赢。 */
export const ranking = (s: State) => s.players.map((_, i) => i).sort((a, b) => s.players[b].vp - s.players[a].vp || (s.solo ? b - a : 0) || leftover(s.players[b]) - leftover(s.players[a]) || a - b);

/** 发给某位玩家的画面：手牌、抽到的牌、牌堆只给本人。 */
export function viewFor(s: State, who: number): State {
  const v = structuredClone(s);
  v.guestDeck = v.guestDeck.map(() => 0); v.staffDeck = v.staffDeck.map(() => 0); v.celebDeck = v.celebDeck.map(() => "");
  if (v.solo) { v.solo.deck = v.solo.deck.map(() => 0); v.solo.pile = v.solo.pile.map(() => 0); v.solo.pool.sort(); }
  v.packs = v.packs.map((c, i) => i === who ? c : c.map(() => 0)); v.drafted = v.drafted.map((c, i) => i === who ? c : c.map(() => 0));
  v.picked = v.picked.map((c, i) => i === who || c == null ? c : 0);
  v.players.forEach((p, i) => { if (i === who || v.phase === "over") return; p.hand = p.hand.map(() => 0); for (const t of p.todo) if (t.cards) t.cards = t.cards.map(() => 0); });
  return v;
}
