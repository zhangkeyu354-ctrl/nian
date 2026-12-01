/**
 * 奥秘小队 Présages / Omens（Maxime Rambourg，Spiral Éditions 2025）规则引擎。纯函数 reducePS(state, command)。
 * 规则依据：Spiral Éditions 官方法文规则书（含第 2 页「补充说明」）、法 / 英 / 意 / 繁中各版牌面照片。
 * 卡牌效果原文与来源逐张记录在 docs/presages/RULES.md。5 号、16 号未见牌面原文（见 RULES.md 末尾）。
 *
 * 牌号 = 数值（1..35）。一轮（manche）由若干「回合」（tour，即一墩）组成。
 */

export type Color = "green" | "yellow" | "all" | "red" | "blue";
export type Timing = "now" | "end";
export interface CardDef {
  n: number;
  name: string;
  fr: string;
  timing: Timing;
  text: string;
}

export const CARDS: Record<number, CardDef> = {
  1: { n: 1, name: "生命", fr: "La Vie", timing: "end", text: "弃掉数值最高的绿色牌。" },
  2: { n: 2, name: "爱", fr: "L'Amour", timing: "end", text: "若场上还有另一张绿色牌，弃掉这张牌。" },
  3: { n: 3, name: "友谊", fr: "L'Amitié", timing: "end", text: "若场上有黄色牌，弃掉这张牌。" },
  4: { n: 4, name: "平静", fr: "Le Calme", timing: "end", text: "若场上有红色牌，弃掉这张牌。" },
  5: { n: 5, name: "宴会", fr: "Le Festin", timing: "end", text: "若场上有蓝色牌，弃掉这张牌。" },
  6: { n: 6, name: "希望", fr: "L'Espoir", timing: "end", text: "若这张牌是场上数值最低的牌，弃掉它。" },
  7: { n: 7, name: "春", fr: "Le Printemps", timing: "end", text: "若这张牌是场上唯一的绿色牌，弃掉它。" },
  8: { n: 8, name: "死亡", fr: "La Mort", timing: "end", text: "弃掉数值最低的绿色牌。" },
  9: { n: 9, name: "谎言", fr: "Le Mensonge", timing: "end", text: "弃掉数值最高的黄色牌。" },
  10: { n: 10, name: "谜题", fr: "L'Énigme", timing: "end", text: "若场上有「绝对」（30–35），弃掉这张牌。" },
  11: { n: 11, name: "夏", fr: "L'Été", timing: "end", text: "若这张牌是场上唯一的黄色牌，弃掉它。" },
  12: { n: 12, name: "恐惧", fr: "La Peur", timing: "end", text: "这张牌永远不会被弃掉，除非它赢下本回合。" },
  13: { n: 13, name: "幸运", fr: "La Chance", timing: "end", text: "若这张牌被弃掉，你再从手牌弃掉一张。" },
  14: { n: 14, name: "镜子", fr: "Le Miroir", timing: "end", text: "数值最低的牌赢下本回合。" },
  15: { n: 15, name: "律法", fr: "La Loi", timing: "now", text: "选择「低于」或「高于」15。本回合之后出牌的人必须遵守（能遵守时）。" },
  16: { n: 16, name: "正义", fr: "La Justice", timing: "end", text: "弃掉数值最低的黄色牌。" },
  17: { n: 17, name: "狡黠", fr: "La Malice", timing: "end", text: "这张牌同时算作所有颜色。" },
  18: { n: 18, name: "白昼", fr: "Le Jour", timing: "end", text: "弃掉数值最高的红色牌。" },
  19: { n: 19, name: "秋", fr: "L'Automne", timing: "end", text: "若这张牌是场上唯一的红色牌，弃掉它。" },
  20: { n: 20, name: "和谐", fr: "L'Harmonie", timing: "end", text: "弃掉数值最低的牌。" },
  21: { n: 21, name: "梦", fr: "Le Rêve", timing: "now", text: "你可以把这张牌放到一位本回合还没出牌的人面前，他必须立刻出一张牌放到你面前。" },
  22: { n: 22, name: "骄傲", fr: "L'Orgueil", timing: "end", text: "你左手边的人开始下一回合。" },
  23: { n: 23, name: "嫉妒", fr: "La Jalousie", timing: "now", text: "把这张牌与场上另一张牌交换位置。" },
  24: { n: 24, name: "秘密", fr: "Le Secret", timing: "now", text: "你选的一个人给你看一张手牌，或者你给你选的一个人看一张手牌。" },
  25: { n: 25, name: "黑夜", fr: "La Nuit", timing: "end", text: "弃掉数值最低的红色牌。" },
  26: { n: 26, name: "悲伤", fr: "La Tristesse", timing: "end", text: "数值最高的牌不能赢下本回合。" },
  27: { n: 27, name: "冬", fr: "L'Hiver", timing: "end", text: "弃掉场上所有黄色牌。" },
  28: { n: 28, name: "愤怒", fr: "La Colère", timing: "now", text: "让另一个人收回面前的牌，他必须改出另一张牌。" },
  29: { n: 29, name: "背叛", fr: "La Trahison", timing: "now", text: "拿走别人本回合已出的一张牌到你手里，再从手牌出一张放到他面前。" },
  30: { n: 30, name: "绝对", fr: "L'Absolu", timing: "now", text: "和你选的一个人各拿一张手牌，暗中同时交换。" },
};
for (let n = 31; n <= 35; n++) CARDS[n] = { ...CARDS[30], n };
/** 5 号、16 号：未见牌面原文，按评测转述 / 颜色成对规律推定（见 docs/presages/RULES.md） */
export const UNVERIFIED = [5, 16];

export function colorOf(n: number): Color {
  if (n <= 8) return "green";
  if (n <= 16) return "yellow";
  if (n === 17) return "all";
  if (n <= 25) return "red";
  return "blue";
}
export const isColor = (n: number, c: Exclude<Color, "all">) => colorOf(n) === c || n === 17;
export const isAbsolute = (n: number) => n >= 30;
export const COLOR_NAMES: Record<Exclude<Color, "all">, string> = { green: "绿", yellow: "黄", red: "红", blue: "蓝" };

/** 每人每轮的手牌数（含开局的绝对牌）。规则书「Distribuez un nombre de cartes」 */
export function handSize(players: number, teamSize: number) {
  if (players === 4) return 5;
  if (players === 6) return 4;
  return teamSize === 3 ? 5 : 4; // 5 人：三人队 5 张，两人队 4 张
}

export interface Slot {
  card: number;
  owner: number;
}
export type Pending =
  /** 梦：target 必须出一张牌放到 at 面前 */
  | { kind: "DREAM"; seat: number; at: number }
  /** 愤怒：seat 收回了 exclude，必须改出另一张 */
  | { kind: "ANGER"; seat: number; exclude: number }
  /** 背叛：seat 已拿走 at 面前的牌，要从手牌出一张放到 at 面前 */
  | { kind: "BETRAY"; seat: number; at: number }
  /** 秘密（看牌）：seat 要给 to 看一张手牌 */
  | { kind: "SECRET"; seat: number; to: number }
  /** 绝对：a、b 各选一张手牌暗中交换 */
  | { kind: "ABSOLUTE"; a: number; b: number; picks: (number | null)[] }
  /** 幸运被弃：seat 从手牌弃一张（不能弃恐惧） */
  | { kind: "CHANCE"; seat: number };

export type Phase = "PLAY" | "ROUND_END" | "FINISHED";
export interface PlayerState {
  name: string;
  team: number;
  hand: number[];
}
export interface LogEntry {
  type:
    | "PLAY"
    | "LAW"
    | "DREAM"
    | "JEALOUSY"
    | "SECRET_SEE"
    | "SECRET_SHOW"
    | "ANGER"
    | "BETRAY"
    | "ABSOLUTE"
    | "NOEFFECT"
    | "DISCARD"
    | "WIN_TURN"
    | "CHANCE"
    | "PRIDE"
    | "ROUND"
    | "GAME";
  seat: number;
  card?: number;
  target?: number;
  at?: number;
  cards?: number[];
  dir?: "LOW" | "HIGH";
  team?: number;
  reason?: string;
}
export interface TurnResult {
  /** 这一回合的先手（画面按出牌顺序排列用） */
  leader: number;
  slots: (Slot | null)[];
  discarded: number[];
  winner: number;
  winCard: number;
  next: number;
}
export interface PSState {
  seed: number;
  rng: number;
  phase: Phase;
  players: PlayerState[];
  teams: number[][];
  wins: number[];
  round: number;
  /** 开局亮出的绝对牌（第一轮分队用） */
  absolutes: number[];
  leader: number;
  slots: (Slot | null)[];
  law: "LOW" | "HIGH" | null;
  /** 本回合出过的、需要被跳过的人（梦的目标已有牌在面前） */
  pending: Pending[];
  /** 在结算 ⌛ 时等待幸运弃牌，结束后完成回合 */
  settling: TurnResult | null;
  /** 本轮没发出去的牌（不参与本轮） */
  discard: number[];
  /** 本轮已经弃掉的牌 */
  spent: number[];
  /** 秘密：谁看过谁的哪张牌（只给相关两人看） */
  peeks: { from: number; to: number; card: number; turn: number }[];
  lastTurn: TurnResult | null;
  turnNo: number;
  roundWinner: { seat: number; team: number } | null;
  log: LogEntry[];
}

export type Command =
  | {
      type: "PLAY";
      actor: number;
      card: number;
      /** 律法 */
      dir?: "LOW" | "HIGH";
      /** 梦 / 嫉妒（目标座位）/ 愤怒 / 背叛 / 秘密 / 绝对 的目标 */
      target?: number;
      /** 秘密：SEE=对方给我看；SHOW=我给对方看 */
      mode?: "SEE" | "SHOW";
      /** 秘密 SHOW：给对方看哪张；绝对：我拿哪张去换 */
      pick?: number;
    }
  | { type: "PICK"; actor: number; card: number }
  | { type: "NEXT_ROUND"; actor: number };

function ensure(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg);
}
function rand(state: { rng: number }) {
  let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle<T>(state: { rng: number }, a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand(state) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const ALL = Array.from({ length: 35 }, (_, i) => i + 1);

/** 分队（规则书 Mise en place）：4–5 人最大与最小绝对牌一队、其余一队；6 人 30+35、31+34、32+33 */
export function teamsFromAbsolutes(abs: number[]): number[][] {
  const n = abs.length;
  const order = abs.map((v, seat) => ({ v, seat })).sort((x, y) => x.v - y.v).map((x) => x.seat);
  if (n === 6) return [[order[0], order[5]], [order[1], order[4]], [order[2], order[3]]];
  return [[order[0], order[n - 1]], order.slice(1, n - 1)];
}

export function createPS(names: string[], opts: { seed: number }): PSState {
  ensure(names.length >= 4 && names.length <= 6, "奥秘小队需要 4–6 名玩家");
  const st = { rng: opts.seed >>> 0 };
  const n = names.length;
  const allAbs = shuffle(st, [30, 31, 32, 33, 34, 35]);
  const abs = allAbs.slice(0, n);
  const teams = teamsFromAbsolutes(abs);
  const teamOf = (seat: number) => teams.findIndex((t) => t.includes(seat));
  const players: PlayerState[] = names.map((name, seat) => ({ name, team: teamOf(seat), hand: [abs[seat]] }));
  const deck = shuffle(st, ALL.filter((c) => c < 30));
  for (let seat = 0; seat < n; seat++) {
    const size = handSize(n, teams[players[seat].team].length);
    while (players[seat].hand.length < size) players[seat].hand.push(deck.pop()!);
    players[seat].hand.sort((a, b) => a - b);
  }
  const leader = abs.indexOf(Math.max(...abs));
  return {
    seed: opts.seed >>> 0,
    rng: st.rng,
    phase: "PLAY",
    players,
    teams,
    wins: teams.map(() => 0),
    round: 1,
    absolutes: abs,
    leader,
    slots: Array(n).fill(null),
    law: null,
    pending: [],
    settling: null,
    // 第一轮：没用到的绝对牌放回盒子，和没发出去的牌一起不参与本轮
    discard: [...deck, ...allAbs.slice(n)],
    spent: [],
    peeks: [],
    lastTurn: null,
    turnNo: 1,
    roundWinner: null,
    log: [],
  };
}

const N = (s: PSState) => s.players.length;
const left = (s: PSState, seat: number) => (seat + 1) % N(s);
/** 本回合下一个该出牌的人（从领出者顺时针，第一个面前还没牌的人）；都出了返回 -1 */
export function nextToPlay(s: PSState) {
  for (let i = 0; i < N(s); i++) {
    const seat = (s.leader + i) % N(s);
    if (!s.slots[seat]) return seat;
  }
  return -1;
}
/** 现在等谁操作（可能多人：绝对双方） */
export function waitingFor(s: PSState): number[] {
  if (s.phase === "ROUND_END") return [];
  if (s.phase !== "PLAY") return [];
  const top = s.pending[s.pending.length - 1];
  if (top) {
    if (top.kind === "ABSOLUTE") return [top.a, top.b].filter((x, i) => top.picks[i] === null);
    return [top.seat];
  }
  const nx = nextToPlay(s);
  return nx >= 0 ? [nx] : [];
}
const inPlay = (s: PSState) => s.slots.flatMap((x) => (x ? [x.card] : []));

/** 律法限制：手里有符合方向的牌就只能出那些 */
export function legalCards(s: PSState, seat: number, lawApplies = true): number[] {
  const hand = s.players[seat].hand;
  const top = s.pending[s.pending.length - 1];
  let cands = hand;
  if (top?.kind === "ANGER" && top.seat === seat) cands = hand.filter((c) => c !== top.exclude);
  if (lawApplies && s.law) {
    const ok = cands.filter((c) => (s.law === "LOW" ? c < 15 : c > 15));
    if (ok.length) return ok;
  }
  return cands;
}

function remove(hand: number[], card: number) {
  const i = hand.indexOf(card);
  ensure(i >= 0, "手里没有这张牌");
  hand.splice(i, 1);
}
const sortHand = (h: number[]) => h.sort((a, b) => a - b);

/** 立即效果的可选目标（界面与校验共用） */
export function targetsFor(s: PSState, seat: number, card: number, at?: number): number[] {
  if (at === undefined) {
    const top = s.pending[s.pending.length - 1];
    at = top && (top.kind === "DREAM" || top.kind === "BETRAY") && top.seat === seat ? top.at : seat;
  }
  const others = s.players.map((_, i) => i).filter((i) => i !== seat);
  switch (card) {
    case 21:
      return others.filter((i) => !s.slots[i] && s.players[i].hand.length > 0);
    case 23:
      return s.players.map((_, i) => i).filter((i) => i !== at && !!s.slots[i]);
    case 24:
      return others;
    case 28:
      return others.filter((i) => s.slots[i] && s.slots[i]!.owner === i && s.players[i].hand.length > 0);
    case 29:
      return others.filter((i) => !!s.slots[i]);
    default:
      if (isAbsolute(card)) return others.filter((i) => s.players[i].hand.length > 0);
      return [];
  }
}

/** 把一张牌放到 at 面前，并处理它的立即效果（actor 为出牌人） */
function place(s: PSState, actor: number, at: number, card: number, c: Extract<Command, { type: "PLAY" }> | null) {
  const targets = targetsFor(s, actor, card, at);
  s.slots[at] = { card, owner: actor };
  s.log.push({ type: "PLAY", seat: actor, card, ...(at !== actor ? { at } : {}) });
  if (CARDS[card].timing !== "now") return;
  const opts = c ?? ({} as Partial<Extract<Command, { type: "PLAY" }>>);
  const noEffect = (reason: string) => s.log.push({ type: "NOEFFECT", seat: actor, card, reason });
  if (card === 15) {
    ensure(opts.dir === "LOW" || opts.dir === "HIGH", "请选择「低于」或「高于」");
    s.law = opts.dir;
    s.log.push({ type: "LAW", seat: actor, dir: opts.dir });
    return;
  }
  if (card === 21) {
    // 梦：可以不指定（放在自己面前 = 无效果）
    if (opts.target === undefined || opts.target === actor || at !== actor) return noEffect("放在自己面前");
    ensure(targets.includes(opts.target), "只能放到本回合还没出牌的人面前");
    s.slots[at] = null;
    s.slots[opts.target] = { card, owner: actor };
    s.log.pop();
    s.log.push({ type: "DREAM", seat: actor, card, target: opts.target });
    s.pending.push({ kind: "DREAM", seat: opts.target, at });
    return;
  }
  if (!targets.length) return noEffect("没有可选的目标");
  ensure(opts.target !== undefined && targets.includes(opts.target), "请选择有效的目标");
  const t = opts.target;
  if (card === 23) {
    const other = s.slots[t]!;
    s.slots[t] = s.slots[at];
    s.slots[at] = other;
    s.log.push({ type: "JEALOUSY", seat: actor, target: t, card: other.card });
    return;
  }
  if (card === 24) {
    ensure(opts.mode === "SEE" || opts.mode === "SHOW", "请选择看对方的牌还是给对方看");
    if (opts.mode === "SHOW") {
      const hand = s.players[actor].hand;
      if (!hand.length) return noEffect("手里没有牌");
      ensure(opts.pick !== undefined && hand.includes(opts.pick), "请选择给对方看的牌");
      s.peeks.push({ from: actor, to: t, card: opts.pick, turn: s.turnNo });
      s.log.push({ type: "SECRET_SHOW", seat: actor, target: t });
    } else {
      if (!s.players[t].hand.length) return noEffect("对方手里没有牌");
      s.pending.push({ kind: "SECRET", seat: t, to: actor });
    }
    return;
  }
  if (card === 28) {
    const back = s.slots[t]!;
    s.slots[t] = null;
    s.players[t].hand.push(back.card);
    sortHand(s.players[t].hand);
    s.log.push({ type: "ANGER", seat: actor, target: t, card: back.card });
    s.pending.push({ kind: "ANGER", seat: t, exclude: back.card });
    return;
  }
  if (card === 29) {
    const took = s.slots[t]!;
    s.slots[t] = null;
    s.players[actor].hand.push(took.card);
    sortHand(s.players[actor].hand);
    s.log.push({ type: "BETRAY", seat: actor, target: t, card: took.card });
    s.pending.push({ kind: "BETRAY", seat: actor, at: t });
    return;
  }
  if (isAbsolute(card)) {
    const hand = s.players[actor].hand;
    if (!hand.length) return noEffect("手里没有牌");
    ensure(opts.pick !== undefined && hand.includes(opts.pick), "请选择要交换的牌");
    s.pending.push({ kind: "ABSOLUTE", a: actor, b: t, picks: [opts.pick, null] });
    return;
  }
}

/** ⌛ 回合结束：同时结算所有弃牌效果，然后判定本回合胜者 */
export function resolveEnd(slots: (Slot | null)[]) {
  const cards = slots.flatMap((x) => (x ? [x.card] : []));
  const has = (c: number) => cards.includes(c);
  const of = (col: Exclude<Color, "all">) => cards.filter((c) => isColor(c, col));
  const max = (a: number[]) => (a.length ? Math.max(...a) : null);
  const min = (a: number[]) => (a.length ? Math.min(...a) : null);
  const out = new Set<number>();
  const add = (c: number | null) => c !== null && c !== 12 && out.add(c);
  if (has(1)) add(max(of("green")));
  if (has(8)) add(min(of("green")));
  if (has(9)) add(max(of("yellow")));
  if (has(16)) add(min(of("yellow")));
  if (has(18)) add(max(of("red")));
  if (has(25)) add(min(of("red")));
  if (has(20)) add(min(cards));
  if (has(27)) of("yellow").forEach(add);
  if (has(2) && of("green").filter((c) => c !== 2).length) add(2);
  if (has(3) && of("yellow").length) add(3);
  if (has(4) && of("red").length) add(4);
  if (has(5) && of("blue").length) add(5);
  if (has(6) && min(cards) === 6) add(6);
  if (has(7) && of("green").length === 1) add(7);
  if (has(10) && cards.some(isAbsolute)) add(10);
  if (has(11) && of("yellow").length === 1) add(11);
  if (has(19) && of("red").length === 1) add(19);
  // 胜者：镜子 → 最低；否则悲伤 → 第二高；否则最高
  const sorted = [...cards].sort((a, b) => a - b);
  let win: number;
  if (has(14)) win = sorted[0];
  else if (has(26) && sorted.length > 1) win = sorted[sorted.length - 2];
  else win = sorted[sorted.length - 1];
  out.add(win);
  return { discarded: [...out].sort((a, b) => a - b), winCard: win };
}

function finishTurn(s: PSState) {
  const res = resolveEnd(s.slots);
  const winSeat = s.slots.findIndex((x) => x?.card === res.winCard);
  const pride = s.slots.find((x) => x?.card === 22);
  const next = pride ? left(s, pride.owner) : winSeat;
  s.settling = { leader: s.leader, slots: s.slots.map((x) => (x ? { ...x } : null)), discarded: res.discarded, winner: winSeat, winCard: res.winCard, next };
  s.log.push({ type: "WIN_TURN", seat: winSeat, card: res.winCard });
  if (res.discarded.length) s.log.push({ type: "DISCARD", seat: winSeat, cards: res.discarded });
  if (pride) s.log.push({ type: "PRIDE", seat: pride.owner, target: next });
  // 牌回到主人手里 / 进弃牌堆
  for (const x of s.slots) {
    if (!x) continue;
    if (res.discarded.includes(x.card)) s.spent.push(x.card);
    else {
      s.players[x.owner].hand.push(x.card);
      sortHand(s.players[x.owner].hand);
    }
  }
  const played = s.slots;
  s.slots = Array(N(s)).fill(null);
  s.law = null;
  // 幸运：被弃掉时，主人再弃一张手牌（不能弃恐惧）
  const chance = played.find((x) => x?.card === 13);
  if (chance && res.discarded.includes(13) && s.players[chance.owner].hand.some((c) => c !== 12)) {
    s.pending.push({ kind: "CHANCE", seat: chance.owner });
    return;
  }
  closeTurn(s);
}

function closeTurn(s: PSState) {
  const r = s.settling!;
  s.lastTurn = r;
  s.settling = null;
  s.slots = Array(N(s)).fill(null);
  s.law = null;
  s.leader = r.next;
  s.turnNo++;
  // 本轮是否结束：有人手牌 ≤ 1
  const zero = s.players.map((p, i) => (p.hand.length === 0 ? i : -1)).filter((i) => i >= 0);
  const one = s.players.map((p, i) => (p.hand.length === 1 ? i : -1)).filter((i) => i >= 0);
  let winner = -1;
  if (zero.length) {
    // 幸运让人手牌清空：他赢（规则书补充说明）。多人清空时按出牌顺序取第一个（极少见）
    winner = zero[0];
  } else if (one.length) {
    winner = one.reduce((a, b) => (s.players[a].hand[0] > s.players[b].hand[0] ? a : b));
  }
  if (winner >= 0) {
    const team = s.players[winner].team;
    s.wins[team]++;
    s.roundWinner = { seat: winner, team };
    s.log.push({ type: "ROUND", seat: winner, team });
    if (s.wins[team] >= 2) {
      s.phase = "FINISHED";
      s.log.push({ type: "GAME", seat: winner, team });
    } else s.phase = "ROUND_END";
  }
}

function newRound(s: PSState) {
  const deck = shuffle(s, [...ALL]);
  for (const p of s.players) {
    p.hand = [];
    const size = handSize(N(s), s.teams[p.team].length);
    while (p.hand.length < size) p.hand.push(deck.pop()!);
    sortHand(p.hand);
  }
  s.discard = deck;
  s.spent = [];
  s.leader = s.roundWinner!.seat;
  s.round++;
  s.roundWinner = null;
  s.lastTurn = null;
  s.peeks = [];
  s.phase = "PLAY";
}

function afterAction(s: PSState) {
  if (s.pending.length) return;
  if (s.settling) return closeTurn(s);
  if (nextToPlay(s) < 0) finishTurn(s);
}

export function reducePS(prev: PSState, cmd: Command): PSState {
  const s = structuredClone(prev);
  const a = cmd.actor;
  ensure(Number.isInteger(a) && a >= 0 && a < N(s), "座位无效");
  if (cmd.type === "NEXT_ROUND") {
    ensure(s.phase === "ROUND_END", "本轮还没结束");
    newRound(s);
    return s;
  }
  ensure(s.phase === "PLAY", "现在不能出牌");
  const top = s.pending[s.pending.length - 1];
  if (cmd.type === "PICK") {
    ensure(top, "现在不需要选牌");
    const hand = s.players[a].hand;
    if (top.kind === "ABSOLUTE") {
      const i = top.a === a ? 0 : top.b === a ? 1 : -1;
      ensure(i >= 0 && top.picks[i] === null, "现在不需要你选牌");
      ensure(hand.includes(cmd.card), "手里没有这张牌");
      top.picks[i] = cmd.card;
      if (top.picks[0] !== null && top.picks[1] !== null) {
        const [x, y] = top.picks as number[];
        remove(s.players[top.a].hand, x);
        remove(s.players[top.b].hand, y);
        s.players[top.a].hand.push(y);
        s.players[top.b].hand.push(x);
        sortHand(s.players[top.a].hand);
        sortHand(s.players[top.b].hand);
        s.log.push({ type: "ABSOLUTE", seat: top.a, target: top.b });
        s.pending.pop();
      }
    } else if (top.kind === "SECRET") {
      ensure(top.seat === a && hand.includes(cmd.card), "请选择给对方看的牌");
      s.peeks.push({ from: a, to: top.to, card: cmd.card, turn: s.turnNo });
      s.log.push({ type: "SECRET_SEE", seat: top.to, target: a });
      s.pending.pop();
    } else if (top.kind === "CHANCE") {
      ensure(top.seat === a && hand.includes(cmd.card) && cmd.card !== 12, "请选择要弃掉的牌（不能弃恐惧）");
      remove(hand, cmd.card);
      s.spent.push(cmd.card);
      s.log.push({ type: "CHANCE", seat: a, card: cmd.card });
      s.pending.pop();
    } else throw Error("现在需要出牌");
    afterAction(s);
    return s;
  }
  // PLAY
  const card = cmd.card;
  ensure(Number.isInteger(card) && s.players[a].hand.includes(card), "手里没有这张牌");
  if (top && top.kind !== "ABSOLUTE" && top.kind !== "SECRET" && top.kind !== "CHANCE") {
    ensure(top.seat === a, "还没轮到你");
    const lawApplies = top.kind === "DREAM";
    ensure(legalCards(s, a, lawApplies).includes(card), top.kind === "ANGER" ? "必须改出另一张牌" : "律法限制：这张牌不能出");
    s.pending.pop();
    remove(s.players[a].hand, card);
    const at = top.kind === "DREAM" ? top.at : top.kind === "BETRAY" ? top.at : a;
    place(s, a, at, card, cmd);
  } else {
    ensure(!top, "请等待其他人选牌");
    ensure(nextToPlay(s) === a, "还没轮到你");
    ensure(legalCards(s, a).includes(card), "律法限制：这张牌不能出");
    remove(s.players[a].hand, card);
    place(s, a, a, card, cmd);
  }
  afterAction(s);
  return s;
}

/* ---------- 视角 ---------- */
export interface PSView {
  phase: Phase;
  me: number;
  round: number;
  turnNo: number;
  teams: number[][];
  wins: number[];
  absolutes: number[];
  leader: number;
  law: "LOW" | "HIGH" | null;
  slots: (Slot | null)[];
  hand: number[];
  handCounts: number[];
  names: string[];
  teamOf: number[];
  waiting: number[];
  /** 我现在要做的事 */
  task: null | { kind: "PLAY" | "DREAM" | "ANGER" | "BETRAY" | "SECRET" | "ABSOLUTE" | "CHANCE"; legal: number[]; to?: number; with?: number };
  pending: { kind: Pending["kind"]; seats: number[] } | null;
  /** 秘密：别人给我看过的牌 / 我给别人看过的牌（本轮） */
  peeks: { from: number; to: number; card: number; turn: number }[];
  lastTurn: TurnResult | null;
  roundWinner: { seat: number; team: number } | null;
  /** 本轮已弃掉的牌（公开） */
  spent: number[];
  log: LogEntry[];
}
export function viewForPS(s: PSState, seat: number): PSView {
  const top = s.pending[s.pending.length - 1];
  const waiting = waitingFor(s);
  let task: PSView["task"] = null;
  if (waiting.includes(seat)) {
    if (!top) task = { kind: "PLAY", legal: legalCards(s, seat) };
    else if (top.kind === "DREAM") task = { kind: "DREAM", legal: legalCards(s, seat, true), to: top.at };
    else if (top.kind === "ANGER") task = { kind: "ANGER", legal: legalCards(s, seat, false) };
    else if (top.kind === "BETRAY") task = { kind: "BETRAY", legal: [...s.players[seat].hand], to: top.at };
    else if (top.kind === "SECRET") task = { kind: "SECRET", legal: [...s.players[seat].hand], to: top.to };
    else if (top.kind === "ABSOLUTE") task = { kind: "ABSOLUTE", legal: [...s.players[seat].hand], with: top.a === seat ? top.b : top.a };
    else if (top.kind === "CHANCE") task = { kind: "CHANCE", legal: s.players[seat].hand.filter((c) => c !== 12) };
  }
  return {
    phase: s.phase,
    me: seat,
    round: s.round,
    turnNo: s.turnNo,
    teams: s.teams.map((t) => [...t]),
    wins: [...s.wins],
    absolutes: [...s.absolutes],
    leader: s.leader,
    law: s.law,
    slots: s.slots.map((x) => (x ? { ...x } : null)),
    hand: [...s.players[seat].hand],
    handCounts: s.players.map((p) => p.hand.length),
    names: s.players.map((p) => p.name),
    teamOf: s.players.map((p) => p.team),
    waiting,
    task,
    pending: top ? { kind: top.kind, seats: top.kind === "ABSOLUTE" ? [top.a, top.b] : [top.seat] } : null,
    peeks: s.peeks.filter((p) => p.from === seat || p.to === seat).map((p) => ({ ...p })),
    lastTurn: s.lastTurn,
    roundWinner: s.roundWinner,
    spent: [...s.spent],
    log: s.log.slice(-50),
  };
}

export function assertInvariants(s: PSState) {
  const all = [
    ...s.discard,
    ...s.spent,
    ...s.players.flatMap((p) => p.hand),
    ...s.slots.flatMap((x) => (x ? [x.card] : [])),
  ];
  ensure(all.length === 35 && new Set(all).size === 35, "牌数不对");
  ensure(s.players.length >= 4 && s.players.length <= 6, "人数不对");
}
