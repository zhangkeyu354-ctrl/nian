/**
 * Flip 7 复仇版（Flip 7: With a Vengeance，The Op Games，2026）规则引擎。纯函数：reduceFV(state, command) → 新状态。
 * 依据官方规则书和出版社问答，逐条出处与本站裁定见 docs/flip7-vengeance/规则.md。要点：
 * - 108 张牌：数字 13×13、12×12 … 1×1、0×1（共 92，其中一张 7 是倒霉 7、一张 13 是幸运 13、0 是归零）；
 *   减分牌 −2 −4 −6 −8 −10、÷2 各 1（共 6）；行动牌 再来一张、翻四张、交换、偷牌、弃牌 各 2（共 10）。
 * - 翻到行动牌或减分牌：立刻交给一位没爆牌的人（可以是自己，也可以是已经停牌的人），由拿到的人照做。
 * - 停牌的人照样会被偷、被换、被弃、被塞减分牌，也会被逼着翻牌；照做之后不会回到场上。
 * - 特殊数字牌对现在拿着它的人生效，离开就不再生效。
 */

export type NumCard = `n${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13}` | "u7" | "l13";
export type ModCard = "m2" | "m4" | "m6" | "m8" | "m10" | "d2";
export type PickCard = "swap" | "steal" | "toss";
export type ActionCard = "one" | "four" | PickCard;
export type Card = NumCard | ModCard | ActionCard;

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 10;
export const DEFAULT_TARGET = 200;
export const FLIP7_BONUS = 15;
export const SEVEN = 7;

export const MODS: ModCard[] = ["m2", "m4", "m6", "m8", "m10", "d2"];
export const ACTIONS: ActionCard[] = ["one", "four", "swap", "steal", "toss"];
export const isMod = (c: Card): c is ModCard => (MODS as string[]).includes(c);
export const isAction = (c: Card): c is ActionCard => (ACTIONS as string[]).includes(c);
export const isNumber = (c: Card): c is NumCard => !isMod(c) && !isAction(c);
export const isPick = (c: Card): c is PickCard => c === "swap" || c === "steal" || c === "toss";
export const isSpecial = (c: Card) => c === "n0" || c === "u7" || c === "l13";
export const numValue = (c: Card) => (isNumber(c) ? Number(c.slice(1)) : -1);
export const modValue = (c: Card) => (isMod(c) && c !== "d2" ? Number(c.slice(1)) : 0);

const NAME: Partial<Record<Card, string>> = { n0: "归零", u7: "倒霉 7", l13: "幸运 13", d2: "÷2", one: "再来一张", four: "翻四张", swap: "交换", steal: "偷牌", toss: "弃牌" };
export const cardName = (c: Card) => NAME[c] ?? (isMod(c) ? "−" + modValue(c) : String(numValue(c)));
export const CARD_TEXT: Record<ActionCard | "n0" | "u7" | "l13" | "d2", string> = {
  one: "拿到的人必须再翻一张，然后停牌",
  four: "拿到的人必须连翻四张，爆牌或凑满 7 张才提前停",
  swap: "拿到的人挑两个人面前各一张牌，对调",
  steal: "拿到的人从别人面前拿走一张牌，放到自己面前",
  toss: "拿到的人挑桌上任意一张牌弃掉",
  n0: "拿着它本轮算 0 分，除非凑满 7 张；轮到你只能要牌，不能停牌。它也算 7 张里的一张",
  u7: "谁拿到，谁面前其他数字牌和减分牌全部弃掉，只留这张 7。拿到它的那一下不会爆",
  l13: "拿着它可以再收一张 13 不爆，两张都算分，也都算进 7 张；第三张 13 照样爆",
  d2: "本轮数字总和减半（舍去小数），再减别的减分牌",
};

export function buildDeck(): Card[] {
  const d: Card[] = ["n0", "u7", "l13"];
  for (let v = 1; v <= 13; v++) for (let k = 0; k < v - (v === 7 || v === 13 ? 1 : 0); k++) d.push(("n" + v) as Card);
  d.push(...MODS, ...ACTIONS, ...ACTIONS);
  return d;
}
export const DECK_SIZE = 108;

export type Status = "active" | "stayed" | "bust" | "flip7";
export interface PlayerState {
  name: string;
  score: number;
  /** 面前的数字牌（按到手顺序） */
  line: Card[];
  /** 面前的减分牌；爆牌后清空，残酷模式里爆牌后还能再被塞 */
  mods: Card[];
  status: Status;
  /** 撞上的那张重复牌（展示用，牌本身在 dead 里） */
  bustCard?: Card;
  /** 爆牌后扣在面前、这一轮不再使用的减分牌和重复牌 */
  dead: Card[];
}
export interface Choice { seat: number; card: Card }

type Task =
  | { t: "deal"; order: number[]; i: number }
  | { t: "next" }
  /** 再来一张：先翻，再停 */
  | { t: "one"; seat: number }
  | { t: "halt"; seat: number }
  | { t: "four"; seat: number; left: number; queue: Card[] }
  /** 等 seat 把 card 交给一个人 */
  | { t: "give"; seat: number; card: Card }
  /** seat 拿到了 card，等他挑牌 */
  | { t: "pick"; seat: number; card: PickCard };

export type Pending =
  | { type: "GIVE"; seat: number; card: Card; options: number[] }
  | { type: "PICK"; seat: number; card: PickCard; options: Choice[] }
  /** 残酷模式凑满 7 张：自己 +15，还是让别人 −15 */
  | { type: "REVENGE"; seat: number; options: number[] };

export interface RoundResult {
  round: number;
  gains: number[];
  flip7: number | null;
  /** 残酷模式里被扣 15 分的人 */
  revenge: number | null;
  lines: { line: Card[]; mods: Card[]; status: Status; bustCard?: Card }[];
}
export interface LogEntry { round: number; text: string; seat?: number; kind?: "draw" | "bust" | "action" | "stay" | "end" | "flip7" }

/** 牌到了一个人面前之后怎样：keep 留下；wipe 倒霉 7 清场；bust 爆牌；flip7 凑满 */
export type Landed = "keep" | "wipe" | "bust" | "flip7";
export interface BeatSeat { seat: number; line: Card[]; mods: Card[]; status: Status; bustCard?: Card }
/** 一步一步发生了什么：只给界面演出、给人机留时间，不参与规则。p 是这一步之后相关玩家的牌面。 */
export type Beat = { n: number; deck: number; p: BeatSeat[] } & (
  | { t: "round"; round: number; dealer: number }
  /** hold：等着交给谁；defer：翻四张途中先放一边。f4 是翻完这张还剩几张。lost 是被倒霉 7 清掉的牌 */
  | { t: "draw"; seat: number; card: Card; out: Landed | "hold" | "defer"; deal?: boolean; f4?: number; one?: boolean; lost?: Card[] }
  | { t: "give"; seat: number; to: number; card: Card }
  | { t: "steal"; seat: number; from: number; card: Card; out: Landed; lost?: Card[] }
  | { t: "swap"; seat: number; a: Choice; b: Choice; /** a 的牌到 b 面前之后，和反过来 */ outA: Landed; outB: Landed; lost?: Card[] }
  | { t: "toss"; seat: number; from: number; card: Card }
  /** 没人能用，直接弃掉 */
  | { t: "void"; seat: number; card: Card }
  | { t: "stay"; seat: number; forced?: boolean }
  | { t: "shuffle" }
  | { t: "revenge"; seat: number; to: number | null }
  | { t: "end"; flip7: number | null }
);
export type Phase = "PLAY" | "ROUND_END" | "FINISHED";

export interface FVState {
  players: PlayerState[];
  deck: Card[];
  discard: Card[];
  dealer: number;
  turn: number;
  round: number;
  target: number;
  brutal: boolean;
  phase: Phase;
  tasks: Task[];
  pending: Pending | null;
  /** 残酷模式凑满 7 张后选了谁；undefined 还没选，null 是给自己加分 */
  revenge?: number | null;
  /** 每有一步操作就加一，用来判断倒计时要不要重来 */
  moves: number;
  result: RoundResult | null;
  ack: boolean[];
  winners: number[];
  log: LogEntry[];
  rng: number;
  trail: Beat[];
  beats: number;
}

export type Command =
  | { type: "HIT"; actor: number }
  | { type: "STAY"; actor: number }
  | { type: "GIVE"; actor: number; target: number }
  /** 挑牌。自己刚翻到、还没交出去时也可以直接挑，等于交给自己 */
  | { type: "PICK"; actor: number; picks: Choice[] }
  | { type: "REVENGE"; actor: number; target: number | null }
  | { type: "ACK"; actor: number };

export function randInt(s: { rng: number }, n: number) {
  let t = (s.rng = (s.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) % n;
}
function shuffle<T>(s: { rng: number }, a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(s, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface Options { seed: number; target?: number; brutal?: boolean; dealer?: number }
export function createFV(names: string[], opts: Options): FVState {
  if (names.length < MIN_PLAYERS || names.length > MAX_PLAYERS) throw Error(`人数须为${MIN_PLAYERS}至${MAX_PLAYERS}`);
  const s: FVState = {
    players: names.map((name) => ({ name, score: 0, line: [], mods: [], status: "active", dead: [] })),
    deck: [], discard: [], dealer: 0, turn: 0, round: 0,
    target: opts.target ?? DEFAULT_TARGET, brutal: !!opts.brutal,
    phase: "PLAY", tasks: [], pending: null, moves: 0, result: null,
    ack: names.map(() => false), winners: [], log: [], rng: opts.seed >>> 0, trail: [], beats: 0,
  };
  s.deck = shuffle(s, buildDeck());
  startRound(s, opts.dealer ?? randInt(s, names.length));
  return s;
}

const N = (s: FVState) => s.players.length;
const seats = (s: { players: unknown[] }) => s.players.map((_, i) => i);
const active = (s: FVState, i: number) => s.players[i].status === "active";
/** 还没爆牌：在场或已停牌 */
const alive = (s: { players: Row[] }, i: number) => s.players[i].status !== "bust";
type Row = { line: Card[]; mods: Card[]; status: Status };
const nm = (s: FVState, i: number) => s.players[i].name;
const log = (s: FVState, text: string, seat?: number, kind?: LogEntry["kind"]) => { s.log.push({ round: s.round, text, seat, kind }); if (s.log.length > 200) s.log.splice(0, s.log.length - 200); };

type NewBeat = Beat extends infer B ? (B extends Beat ? Omit<B, "n" | "deck" | "p"> : never) : never;
const TRAIL = 90;
function beat(s: FVState, b: NewBeat, ...who: number[]) {
  s.beats++;
  const p = [...new Set(who)].map((seat): BeatSeat => { const x = s.players[seat]; return { seat, line: [...x.line], mods: [...x.mods], status: x.status, ...(x.bustCard ? { bustCard: x.bustCard } : {}) }; });
  s.trail = [...s.trail, { ...b, n: s.beats, deck: s.deck.length, p } as Beat].slice(-TRAIL);
}

function startRound(s: FVState, dealer: number) {
  s.round++;
  Object.assign(s, { dealer, phase: "PLAY", result: null, pending: null, revenge: undefined });
  s.ack = s.players.map(() => false);
  for (const p of s.players) Object.assign(p, { line: [], mods: [], dead: [], status: "active", bustCard: undefined });
  const order = Array.from({ length: N(s) }, (_, k) => (dealer + 1 + k) % N(s));
  s.turn = order[0];
  s.tasks = [{ t: "deal", order, i: 0 }];
  log(s, `第 ${s.round} 轮开始，${nm(s, dealer)} 当庄家`, undefined, "end");
  beat(s, { t: "round", round: s.round, dealer });
  advance(s);
}

/** 这排牌再收下 card 会不会爆。倒霉 7 到手那一下不会爆；有幸运 13 可以多收一张 13 */
export function wouldBust(line: Card[], card: Card) {
  if (!isNumber(card) || card === "u7") return false;
  const v = numValue(card), same = line.filter((c) => numValue(c) === v);
  if (!same.length) return false;
  if (v === 13) return !(same.length === 1 && (card === "l13" || same[0] === "l13"));
  return true;
}

/** 一张数字牌或减分牌落到这个人面前。只改这个人；弃掉的牌放进 out */
function land(p: Pick<PlayerState, "line" | "mods" | "status" | "bustCard" | "dead">, card: Card, out: Card[]): Landed {
  if (isMod(card)) { p.mods.push(card); return "keep"; }
  if (card === "u7") {
    out.push(...p.line, ...p.mods);
    p.line = ["u7"]; p.mods = [];
    return "wipe";
  }
  if (wouldBust(p.line, card)) {
    p.status = "bust"; p.bustCard = card;
    p.dead.push(card, ...p.mods); p.mods = [];
    return "bust";
  }
  p.line.push(card);
  if (p.line.length >= SEVEN) { p.status = "flip7"; return "flip7"; }
  return "keep";
}
const lift = (p: { line: Card[]; mods: Card[] }, card: Card) => {
  const a = p.line.includes(card) ? p.line : p.mods, i = a.indexOf(card);
  if (i < 0) throw Error("那张牌不在了");
  a.splice(i, 1);
};
function landText(s: FVState, seat: number, card: Card, r: Landed, lost: Card[]) {
  const p = s.players[seat];
  if (r === "bust") log(s, `${p.name} 撞上重复的 ${numValue(card)}，爆牌！`, seat, "bust");
  if (r === "wipe") log(s, lost.length ? `倒霉 7！${p.name} 弃掉 ${lost.map(cardName).join("、")}，只剩这张 7` : `${p.name} 拿到倒霉 7，好在面前没别的牌`, seat, "action");
  if (r === "flip7") log(s, `${p.name} 凑满 7 张数字牌：FLIP 7！`, seat, "flip7");
}

/** 摸一张：牌堆空了就把弃牌堆洗进来，桌上的牌（包括爆掉的）不动；两边都空返回 null */
function take(s: FVState): Card | null {
  if (!s.deck.length) {
    if (!s.discard.length) return null;
    s.deck = shuffle(s, s.discard);
    s.discard = [];
    log(s, "牌堆摸完了，弃牌堆洗成新牌堆");
    beat(s, { t: "shuffle" });
  }
  return s.deck.pop()!;
}

function draw(s: FVState, seat: number, how: { deal?: boolean; one?: boolean; four?: Extract<Task, { t: "four" }> } = {}) {
  const card = take(s), f = how.four;
  if (card === null) {
    log(s, "没有牌可以翻了，在场的人都停牌");
    for (const p of s.players) if (p.status === "active") p.status = "stayed";
    if (f) f.left = 0;
    return;
  }
  const extra = { ...(how.deal ? { deal: true } : {}), ...(how.one ? { one: true } : {}), ...(f ? { f4: f.left } : {}) };
  if (!isNumber(card)) {
    log(s, `${nm(s, seat)} 翻到【${cardName(card)}】`, seat, "action");
    if (f) f.queue.push(card); else s.tasks.push({ t: "give", seat, card });
    beat(s, { t: "draw", seat, card, out: f ? "defer" : "hold", ...extra }, seat);
    return;
  }
  const lost: Card[] = [], r = land(s.players[seat], card, lost);
  if (r === "wipe" && f) lost.push(...f.queue.splice(0));
  s.discard.push(...lost);
  if (r === "keep" || r === "flip7") log(s, `${nm(s, seat)} 翻到 ${isSpecial(card) ? "【" + cardName(card) + "】" : numValue(card)}`, seat, "draw");
  landText(s, seat, card, r, lost);
  beat(s, { t: "draw", seat, card, out: r, ...extra, ...(lost.length ? { lost } : {}) }, seat);
}

/* ---------- 谁能拿、能挑哪些牌 ---------- */
type Tabled = { players: Row[] };
const cardsOf = (s: Tabled, i: number): Choice[] => (alive(s, i) ? [...s.players[i].line, ...s.players[i].mods].map((card) => ({ seat: i, card })) : []);
/** seat 拿着这张牌时可以挑的牌；交换时返回所有能参与的牌（要挑两个不同的人） */
export function pickOptions(s: Tabled, seat: number, card: PickCard): Choice[] {
  const all = s.players.flatMap((_, i) => cardsOf(s, i));
  if (card === "steal") return all.filter((c) => c.seat !== seat);
  if (card === "swap") return new Set(all.map((c) => c.seat)).size >= 2 ? all : [];
  return all;
}
export function giveOptions(s: FVState, card: Card): number[] {
  if (isMod(card) && s.brutal) return seats(s);
  const ok = seats(s).filter((i) => alive(s, i));
  return isPick(card) ? ok.filter((i) => pickOptions(s, i, card).length) : ok;
}

function give(s: FVState, seat: number, card: Card, to: number) {
  const self = seat === to, who = nm(s, to);
  if (isMod(card)) {
    s.players[to].mods.push(card);
    log(s, self ? `${who} 只好自己留下【${cardName(card)}】` : `${nm(s, seat)} 把【${cardName(card)}】塞给 ${who}`, to, "action");
  } else {
    log(s, self ? `${who} 自己用【${cardName(card)}】` : `${nm(s, seat)} 把【${cardName(card)}】交给 ${who}`, to, "action");
    if (card === "one") { s.discard.push(card); s.tasks.push({ t: "one", seat: to }); }
    else if (card === "four") { s.discard.push(card); s.tasks.push({ t: "four", seat: to, left: 4, queue: [] }); }
    else s.tasks.push({ t: "pick", seat: to, card: card as PickCard });
  }
  // 自己翻到自己挑，不用多演一步
  if (!(self && isPick(card))) beat(s, { t: "give", seat, to, card }, to);
}

function checkPicks(s: FVState, seat: number, card: PickCard, picks: unknown): Choice[] {
  const list = Array.isArray(picks) ? (picks as Choice[]) : [], opts = pickOptions(s, seat, card);
  if (list.length !== (card === "swap" ? 2 : 1)) throw Error(card === "swap" ? "要挑两张牌" : "要挑一张牌");
  if (!list.every((p) => p && opts.some((o) => o.seat === p.seat && o.card === p.card))) throw Error("不能挑这张牌");
  if (card === "swap" && list[0].seat === list[1].seat) throw Error("要挑两个人的牌");
  return list.map(({ seat, card }) => ({ seat, card }));
}
function usePick(s: FVState, seat: number, card: PickCard, picks: Choice[]) {
  s.discard.push(card);
  const [a, b] = picks, by = nm(s, seat), lost: Card[] = [];
  if (card === "toss") {
    lift(s.players[a.seat], a.card); s.discard.push(a.card);
    log(s, `${by} 弃掉了 ${a.seat === seat ? "自己" : nm(s, a.seat)} 的【${cardName(a.card)}】`, a.seat, "action");
    beat(s, { t: "toss", seat, from: a.seat, card: a.card }, a.seat);
  } else if (card === "steal") {
    lift(s.players[a.seat], a.card);
    log(s, `${by} 偷走了 ${nm(s, a.seat)} 的【${cardName(a.card)}】`, seat, "action");
    const out = land(s.players[seat], a.card, lost);
    landText(s, seat, a.card, out, lost); s.discard.push(...lost);
    beat(s, { t: "steal", seat, from: a.seat, card: a.card, out, ...(lost.length ? { lost } : {}) }, seat, a.seat);
  } else {
    lift(s.players[a.seat], a.card); lift(s.players[b.seat], b.card);
    log(s, `${by} 把 ${nm(s, a.seat)} 的【${cardName(a.card)}】和 ${nm(s, b.seat)} 的【${cardName(b.card)}】对调`, seat, "action");
    const outA = land(s.players[b.seat], a.card, lost), k = lost.length, outB = land(s.players[a.seat], b.card, lost);
    landText(s, b.seat, a.card, outA, lost.slice(0, k)); landText(s, a.seat, b.card, outB, lost.slice(k)); s.discard.push(...lost);
    beat(s, { t: "swap", seat, a, b, outA, outB, ...(lost.length ? { lost } : {}) }, a.seat, b.seat);
  }
}

/** 本轮分数。先加数字，÷2 舍去小数，再减减分牌（普通模式最低 0），凑满 7 张再加 15；bonus=false 时不算那 15 */
export function roundPoints(p: Pick<PlayerState, "line" | "mods" | "status">, brutal = false, bonus = true) {
  const minus = p.mods.reduce((a, c) => a + modValue(c), 0);
  if (p.status === "bust") return brutal ? -minus || 0 : 0;
  let x = p.line.reduce((a, c) => a + numValue(c), 0);
  if (p.mods.includes("d2")) x = Math.floor(x / 2);
  if (p.line.includes("n0") && p.status !== "flip7") return 0;
  x -= minus;
  if (!brutal) x = Math.max(0, x);
  return x + (p.status === "flip7" && bonus ? FLIP7_BONUS : 0);
}

function nextActive(s: FVState, from: number) {
  for (let k = 1; k <= N(s); k++) { const i = (from + k) % N(s); if (active(s, i)) return i; }
  return from;
}
/** 拿着归零的人轮到自己时不能停牌 */
export const mustHit = (p: Pick<PlayerState, "line">) => p.line.includes("n0");

/** 一直推进，直到需要有人做选择或本轮结束 */
function advance(s: FVState) {
  for (let guard = 0; guard < 3000; guard++) {
    if (s.pending || s.phase !== "PLAY") return;
    const f7 = s.players.findIndex((p) => p.status === "flip7");
    if (f7 >= 0) {
      if (s.brutal && s.revenge === undefined) { s.pending = { type: "REVENGE", seat: f7, options: seats(s).filter((i) => i !== f7) }; return; }
      return endRound(s);
    }
    const top = s.tasks[s.tasks.length - 1];
    if (!top) {
      if (!s.players.some((p) => p.status === "active")) return endRound(s);
      if (!active(s, s.turn)) s.turn = nextActive(s, s.turn);
      return;
    }
    switch (top.t) {
      case "deal": {
        if (top.i >= top.order.length) { s.tasks.pop(); s.turn = top.order[0]; break; }
        const seat = top.order[top.i++];
        if (active(s, seat)) draw(s, seat, { deal: true });
        break;
      }
      case "next": s.tasks.pop(); s.turn = nextActive(s, s.turn); break;
      case "one":
        s.tasks.pop();
        s.tasks.push({ t: "halt", seat: top.seat });
        if (alive(s, top.seat)) draw(s, top.seat, { one: true });
        break;
      case "halt":
        s.tasks.pop();
        if (active(s, top.seat)) {
          s.players[top.seat].status = "stayed";
          log(s, `${nm(s, top.seat)} 翻完【再来一张】，停牌`, top.seat, "stay");
          beat(s, { t: "stay", seat: top.seat, forced: true }, top.seat);
        }
        break;
      case "four":
        if (top.left > 0 && alive(s, top.seat)) { top.left--; draw(s, top.seat, { four: top }); break; }
        s.tasks.pop();
        // 四张翻完还没爆，先放一边的牌按翻出的顺序一张张处理；爆了就全弃掉
        if (alive(s, top.seat)) for (const card of [...top.queue].reverse()) s.tasks.push({ t: "give", seat: top.seat, card });
        else s.discard.push(...top.queue);
        break;
      case "give": {
        const options = giveOptions(s, top.card);
        if (options.length > 1) { s.pending = { type: "GIVE", seat: top.seat, card: top.card, options }; return; }
        s.tasks.pop();
        if (options.length) give(s, top.seat, top.card, options[0]);
        else { s.discard.push(top.card); log(s, `【${cardName(top.card)}】现在没处用，弃掉`, top.seat, "action"); beat(s, { t: "void", seat: top.seat, card: top.card }); }
        break;
      }
      case "pick": {
        const options = pickOptions(s, top.seat, top.card);
        s.pending = { type: "PICK", seat: top.seat, card: top.card, options };
        return;
      }
    }
  }
  throw Error("推进循环异常");
}

function endRound(s: FVState) {
  // 有人凑满 7 张时，还没处理的牌全部弃掉
  for (const t of s.tasks) { if (t.t === "four") s.discard.push(...t.queue); if (t.t === "give" || t.t === "pick") s.discard.push(t.card); }
  s.tasks = []; s.pending = null;
  const f7 = s.players.findIndex((p) => p.status === "flip7"), hit = s.brutal && f7 >= 0 ? s.revenge ?? null : null;
  const gains = s.players.map((p, i) => roundPoints(p, s.brutal, hit === null) - (i === hit ? FLIP7_BONUS : 0));
  for (const p of s.players) if (p.status === "active") p.status = "stayed";
  s.result = { round: s.round, gains, flip7: f7 < 0 ? null : f7, revenge: hit, lines: s.players.map((p) => ({ line: [...p.line], mods: [...p.mods], status: p.status, ...(p.bustCard ? { bustCard: p.bustCard } : {}) })) };
  beat(s, { t: "end", flip7: s.result.flip7 });
  s.players.forEach((p, i) => { p.score += gains[i]; s.discard.push(...p.line, ...p.mods, ...p.dead); p.line = []; p.mods = []; p.dead = []; });
  log(s, `第 ${s.round} 轮结束：` + s.players.map((p, i) => `${p.name} ${signed(gains[i])}`).join("，"), undefined, "end");
  const top = Math.max(...s.players.map((p) => p.score)), leaders = seats(s).filter((i) => s.players[i].score === top);
  if (top >= s.target && leaders.length === 1) {
    s.phase = "FINISHED"; s.winners = leaders;
    log(s, `${nm(s, leaders[0])} 以 ${top} 分获胜！`, leaders[0], "end");
  } else {
    if (top >= s.target) log(s, `最高分 ${top} 并列，加赛一轮`, undefined, "end");
    s.phase = "ROUND_END";
  }
}
export const signed = (x: number) => (x < 0 ? "−" + -x : "+" + x);

export function reduceFV(prev: FVState, cmd: Command): FVState {
  const s = structuredClone(prev), a = cmd.actor, pd = s.pending;
  if (!Number.isInteger(a) || a < 0 || a >= N(s)) throw Error("座位无效");
  if (cmd.type === "ACK") {
    if (s.phase !== "ROUND_END") throw Error("现在不需要确认");
    s.ack[a] = true;
    if (s.ack.every(Boolean)) { s.moves++; startRound(s, (s.dealer + 1) % N(s)); }
    return s;
  }
  if (s.phase !== "PLAY") throw Error("这一轮已经结束了");
  s.moves++;
  switch (cmd.type) {
    case "GIVE":
      if (pd?.type !== "GIVE" || pd.seat !== a) throw Error("现在不该你选人");
      if (!pd.options.includes(cmd.target)) throw Error("不能给这个人");
      s.pending = null; s.tasks.pop();
      give(s, a, pd.card, cmd.target);
      break;
    case "PICK": {
      if (!pd || pd.seat !== a || pd.type === "REVENGE" || !isPick(pd.card)) throw Error("现在不该你挑牌");
      if (pd.type === "GIVE" && !pd.options.includes(a)) throw Error("这张牌你自己用不了，交给别人");
      const picks = checkPicks(s, a, pd.card, cmd.picks);
      s.pending = null; s.tasks.pop();
      usePick(s, a, pd.card, picks);
      break;
    }
    case "REVENGE":
      if (pd?.type !== "REVENGE" || pd.seat !== a) throw Error("现在不该你选");
      if (cmd.target !== null && !pd.options.includes(cmd.target)) throw Error("不能选这个人");
      s.pending = null; s.revenge = cmd.target;
      log(s, cmd.target === null ? `${nm(s, a)} 选择自己 +${FLIP7_BONUS}` : `${nm(s, a)} 复仇：${nm(s, cmd.target)} −${FLIP7_BONUS}`, cmd.target ?? a, "flip7");
      beat(s, { t: "revenge", seat: a, to: cmd.target });
      break;
    case "HIT":
    case "STAY":
      if (pd || s.tasks.length || s.turn !== a) throw Error("还没轮到你");
      if (!active(s, a)) throw Error("你已经不在本轮了");
      if (cmd.type === "STAY") {
        if (mustHit(s.players[a])) throw Error("拿着【归零】不能停牌，只能继续翻");
        s.players[a].status = "stayed";
        log(s, `${nm(s, a)} 停牌，暂时 ${roundPoints(s.players[a], s.brutal)} 分`, a, "stay");
        beat(s, { t: "stay", seat: a }, a);
        s.turn = nextActive(s, a);
      } else { s.tasks.push({ t: "next" }); draw(s, a); }
      break;
    default: throw Error("未知操作");
  }
  advance(s);
  return s;
}

/** 现在在等谁 */
export function waiting(s: FVState): number[] {
  if (s.phase === "ROUND_END") return s.ack.flatMap((v, i) => (v ? [] : [i]));
  if (s.phase !== "PLAY") return [];
  if (s.pending) return [s.pending.seat];
  return !s.tasks.length && active(s, s.turn) ? [s.turn] : [];
}

/** 把一次挑牌的结果算出来看看，不改原来的局面（人机和界面提示用） */
export function preview<P extends Row>(players: P[], seat: number, card: PickCard, picks: Choice[]) {
  const s = { players: players.map((p) => ({ line: [...p.line], mods: [...p.mods], status: p.status, dead: [] as Card[], bustCard: undefined as Card | undefined })) };
  const [a, b] = picks;
  lift(s.players[a.seat], a.card);
  if (card === "steal") land(s.players[seat], a.card, []);
  if (card === "swap") { lift(s.players[b.seat], b.card); land(s.players[b.seat], a.card, []); land(s.players[a.seat], b.card, []); }
  return s.players;
}

/** 倒计时到了的默认操作：尽量不坑自己；没得选就按规则硬做 */
export function defaultMove(s: FVState): Command | null {
  if (s.phase === "ROUND_END") { const i = s.ack.findIndex((v) => !v); return i < 0 ? null : { type: "ACK", actor: i }; }
  const pd = s.pending;
  if (s.phase !== "PLAY") return null;
  if (!pd) {
    const [a] = waiting(s);
    if (a === undefined) return null;
    return { type: mustHit(s.players[a]) || !s.players[a].line.length ? "HIT" : "STAY", actor: a };
  }
  const a = pd.seat;
  if (pd.type === "REVENGE") return { type: "REVENGE", actor: a, target: null };
  if (pd.type === "GIVE") return { type: "GIVE", actor: a, target: pd.options.find((i) => i !== a) ?? pd.options[0] };
  const others = pd.options.filter((o) => o.seat !== a), pool = others.length ? others : pd.options;
  if (pd.card === "swap") {
    for (const x of pool) for (const y of pool) if (x.seat < y.seat && preview(s.players, a, "swap", [x, y]).every((p) => p.status !== "bust")) return { type: "PICK", actor: a, picks: [x, y] };
    const x = pd.options[0];
    return { type: "PICK", actor: a, picks: [x, pd.options.find((o) => o.seat !== x.seat)!] };
  }
  const safe = pd.card === "steal" ? pool.find((o) => isNumber(o.card) && !isSpecial(o.card) && !wouldBust(s.players[a].line, o.card)) : undefined;
  return { type: "PICK", actor: a, picks: [safe ?? pool[0]] };
}
export function timeoutFV(prev: FVState): FVState {
  let s = prev;
  if (s.phase === "ROUND_END") {
    for (let i = 0; i < N(s) && s.phase === "ROUND_END"; i++) if (!s.ack[i]) s = reduceFV(s, { type: "ACK", actor: i });
    return s;
  }
  const m = defaultMove(s);
  return m ? reduceFV(s, m) : s;
}

/** 牌堆里还剩哪些牌（桌上和弃牌堆都是公开的，数得出来）。顺序不公开。 */
export function unseen(s: Pick<FVState, "deck">): Partial<Record<Card, number>> {
  const out: Partial<Record<Card, number>> = {};
  for (const c of s.deck) out[c] = (out[c] ?? 0) + 1;
  return out;
}
/** 按公开的剩余牌数，这排牌再翻一张会爆的机会 */
export function riskOf(left: Partial<Record<Card, number>>, line: Card[]) {
  let all = 0, bad = 0;
  for (const [c, k] of Object.entries(left) as [Card, number][]) { all += k; if (wouldBust(line, c)) bad += k; }
  return all ? bad / all : 0;
}

export interface FVView {
  me: number;
  phase: Phase;
  round: number;
  target: number;
  brutal: boolean;
  dealer: number;
  turn: number;
  players: (Omit<PlayerState, "dead"> & { points: number })[];
  deckCount: number;
  discardCount: number;
  pending: Pending | null;
  /** 正在翻四张的人、还剩几张、先放一边的牌 */
  four: { seat: number; left: number; queue: Card[] } | null;
  /** 翻四张时先放一边、现在排着队等处理的牌（不含正在处理的那张） */
  later: Card[];
  result: RoundResult | null;
  ack: boolean[];
  winners: number[];
  waiting: number[];
  log: LogEntry[];
  unseen: Partial<Record<Card, number>>;
  trail: Beat[];
}
export function viewForFV(s: FVState, me: number): FVView {
  const f = s.tasks.findLast((t) => t.t === "four") as Extract<Task, { t: "four" }> | undefined;
  return structuredClone({
    me, phase: s.phase, round: s.round, target: s.target, brutal: s.brutal, dealer: s.dealer, turn: s.turn,
    players: s.players.map(({ dead: _, ...p }) => ({ ...p, points: roundPoints(p, s.brutal) })),
    deckCount: s.deck.length, discardCount: s.discard.length, pending: s.pending,
    later: s.tasks.flatMap((t) => (t.t === "give" ? [t.card] : [])).reverse().slice(s.pending?.type === "GIVE" ? 1 : 0),
    four: f ? { seat: f.seat, left: f.left, queue: f.queue } : null,
    result: s.result, ack: s.ack, winners: s.winners, waiting: waiting(s), log: s.log.slice(-60), unseen: unseen(s), trail: s.trail,
  });
}

/* ---------- 演出时长：界面按它播放，服务器按它让人机等，两边同一份 ---------- */
type DrawBeat = Extract<Beat, { t: "draw" }>;
/** 翻之前面前已有 4 张就慢慢掀。只看翻之前，不看结果，免得提前露馅 */
export const slowFlip = (b: DrawBeat) => !b.deal && (b.out === "keep" || b.out === "flip7" ? b.p[0].line.length - 1 : b.out === "wipe" ? (b.lost ?? []).filter(isNumber).length : b.p[0].line.length) >= 4;
const LAND_MS: Record<Landed, number> = { keep: 0, wipe: 1500, bust: 1400, flip7: 3000 };
export function beatMs(b: Beat): number {
  switch (b.t) {
    case "round": return 1100;
    case "shuffle": return 700;
    case "stay": return 750;
    case "void": return 900;
    case "end": return b.flip7 === null ? 1300 : 700;
    case "revenge": return 1700;
    case "give": return isMod(b.card) ? 1300 : 1200;
    case "toss": return 1500;
    case "steal": return 1350 + LAND_MS[b.out];
    case "swap": return 1700 + Math.max(LAND_MS[b.outA], LAND_MS[b.outB]);
    case "draw": {
      const slow = slowFlip(b) ? 500 : 0;
      if (b.out === "keep") return b.deal && !isSpecial(b.card) ? 330 : 950 + slow + (isSpecial(b.card) ? 700 : 0);
      if (b.out === "flip7") return 4200;
      if (b.out === "bust") return 2500;
      if (b.out === "wipe") return 2700 + slow;
      return 1150 + slow;
    }
  }
}
export const trailMs = (trail: Beat[] | undefined, from: number) => (trail ?? []).reduce((a, b) => a + (b.n > from ? beatMs(b) : 0), 0);

/** 存档校验：108 张牌一张不多一张不少 */
export function assertInvariants(s: FVState) {
  const all: Card[] = [...s.deck, ...s.discard];
  for (const p of s.players) all.push(...p.line, ...p.mods, ...p.dead);
  for (const t of s.tasks) { if (t.t === "four") all.push(...t.queue); if (t.t === "give" || t.t === "pick") all.push(t.card); }
  if (all.length !== DECK_SIZE) throw Error(`牌数不守恒：${all.length}`);
  if (all.sort().join() !== buildDeck().sort().join()) throw Error("牌的组成不对");
}
