/**
 * 犯人在跳舞 Criminal Dance（鍋野ぺす 设计；日本すごろくや；中文版 愛樂事 2016）规则引擎。纯函数 reduceHD(state, command)。
 * 用户裁定：按中文版规则（神犬 = 被咬者自选一张弃掉，不是犯人则神犬交给他；多局计分）。
 * 依据与歧义裁定见 docs/criminal-dance/RULINGS.md（HD-R 编号）。
 */

export type Kind =
  | "first" | "culprit" | "detective" | "alibi" | "accomplice" | "dog"
  | "witness" | "normal" | "info" | "rumor" | "trade" | "boy";

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 8;
export const HAND = 4;

export const KIND_NAME: Record<Kind, string> = {
  first: "第一发现者",
  culprit: "犯人",
  detective: "侦探",
  alibi: "不在场证明",
  accomplice: "共犯",
  dog: "神犬",
  witness: "目击者",
  normal: "普通人",
  info: "情报交换",
  rumor: "谣言",
  trade: "交易",
  boy: "少年",
};
export const KIND_TEXT: Record<Kind, string> = {
  first: "拿到这张的人第一个打出，讲讲案发经过，游戏开始。",
  culprit: "拿着这张（且没有不在场证明）你就是犯人。只能作为最后一张手牌打出——打出即犯人一方获胜。",
  detective: "手牌 3 张以下时才能用：指定一人问“你是犯人吗？”说中则你获胜。",
  alibi: "拿着它时被侦探问到，犯人也可以说“不是我”。打出没有效果。",
  accomplice: "打出后亮在面前，你成为犯人的同伙：犯人赢你也赢，犯人输你也输。",
  dog: "指定一人，他自选一张手牌弃掉。弃的是犯人，你独自获胜；不是的话，神犬交给他。",
  witness: "指定一人，偷偷看他全部手牌。",
  normal: "没有效果。",
  info: "所有人各选一张手牌，同时传给左手边的人。",
  rumor: "所有人同时从右手边的人手里随机抽一张。",
  trade: "指定一人，你们各选一张手牌偷偷交换。",
  boy: "进阶牌：开局时，你和犯人互相确认身份。打出没有效果。",
};

/** 中文版 32 张基础牌（少年为进阶牌，开启时替换 1 张目击者） */
export const BASE_COUNTS: Record<Kind, number> = {
  first: 1, culprit: 1, detective: 4, alibi: 5, accomplice: 2, dog: 1,
  witness: 3, normal: 2, info: 4, rumor: 4, trade: 5, boy: 0,
};
/** 各人数固定放入的牌（其余从剩下的牌里随机补足，每人 4 张） */
export const FIXED: Record<number, Partial<Record<Kind, number>>> = {
  3: { first: 1, culprit: 1, detective: 1, alibi: 1 },
  4: { first: 1, culprit: 1, detective: 1, alibi: 1, accomplice: 1 },
  5: { first: 1, culprit: 1, detective: 1, alibi: 2, accomplice: 1 },
  6: { first: 1, culprit: 1, detective: 2, alibi: 2, accomplice: 2 },
  7: { first: 1, culprit: 1, detective: 2, alibi: 3, accomplice: 2 },
};

export interface Options {
  seed: number;
  /** 目标分；0 = 只打一局 */
  target?: number;
  /** 进阶：少年替换 1 张目击者 */
  boy?: boolean;
}
export const defaultTarget = (n: number) => (n >= 6 ? 10 : 5);

export interface Card { id: number; kind: Kind }
export interface PlayerState {
  name: string;
  hand: number[];
  /** 本局已打出共犯 */
  accomplice: boolean;
  score: number;
  /** 只给自己看的笔记（目击者看到的、少年确认的…） */
  notes: { round: number; text: string }[];
}
export type Pending =
  | { type: "TARGET"; seat: number; card: number }
  | { type: "DOG_DISCARD"; seat: number; card: number; target: number }
  | { type: "TRADE"; seat: number; card: number; target: number; picks: [number | null, number | null] }
  | { type: "INFO"; seat: number; card: number; picks: (number | null)[]; active: boolean[] };

export type Outcome = "detective" | "dog" | "culprit";
export interface RoundResult {
  outcome: Outcome;
  /** 打出侦探 / 神犬 / 犯人的人 */
  by: number;
  culprit: number;
  accomplices: number[];
  gains: number[];
  /** 本局赢家（共犯玩家抓到犯人时为空：无人获胜） */
  winners: number[];
  hands: number[][];
}
export type Phase = "PLAY" | "ROUND_END" | "FINISHED";
export interface LogEntry { round: number; text: string; seat?: number; kind?: "play" | "info" | "end" }

export interface HDState {
  seed: number;
  rng: number;
  round: number;
  target: number;
  boy: boolean;
  phase: Phase;
  cards: Card[];
  players: PlayerState[];
  turn: number;
  /** 本局已经打过几张（0 = 第一发现者还没出） */
  plays: number;
  pending: Pending | null;
  /** 公开出牌区（按顺序） */
  table: { seat: number; card: number; note?: string }[];
  /** 神犬咬下来的弃牌（公开） */
  bitten: { seat: number; card: number }[];
  log: LogEntry[];
  result: RoundResult | null;
  ack: boolean[];
  winners: number[];
  /** 本局第一发现者 */
  firstSeat: number;
  history: { round: number; outcome: Outcome; by: number; culprit: number; gains: number[] }[];
}

export type Command =
  | { type: "PLAY"; actor: number; card: number }
  | { type: "TARGET"; actor: number; target: number }
  | { type: "PICK"; actor: number; card: number }
  | { type: "ACK"; actor: number };

function ensure(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg);
}
function rand(s: { rng: number }) {
  let t = (s.rng = (s.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function randInt(s: { rng: number }, n: number) {
  return Math.floor(rand(s) * n);
}
function shuffle<T>(s: { rng: number }, a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(s, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const nm = (s: HDState, i: number) => `${s.players[i].name}`;
const log = (s: HDState, text: string, extra: Omit<LogEntry, "round" | "text"> = {}) => s.log.push({ round: s.round, text, ...extra });
const note = (s: HDState, seat: number, text: string) => s.players[seat].notes.push({ round: s.round, text });
export const kindOf = (s: Pick<HDState, "cards">, id: number) => s.cards[id].kind;
const nameOf = (s: HDState, id: number) => KIND_NAME[kindOf(s, id)];
const left = (s: HDState, i: number) => (i + 1) % s.players.length;
const right = (s: HDState, i: number) => (i - 1 + s.players.length) % s.players.length;

/** 组一副牌（id = 下标） */
export function buildCards(boy: boolean): Card[] {
  const out: Card[] = [];
  for (const k of Object.keys(BASE_COUNTS) as Kind[]) {
    let n = BASE_COUNTS[k];
    if (boy && k === "witness") n--;
    if (boy && k === "boy") n = 1;
    for (let i = 0; i < n; i++) out.push({ id: out.length, kind: k });
  }
  return out;
}

export function createHD(names: string[], opts: Options): HDState {
  ensure(names.length >= MIN_PLAYERS && names.length <= MAX_PLAYERS, `人数须为 ${MIN_PLAYERS}–${MAX_PLAYERS}`);
  const target = opts.target ?? defaultTarget(names.length);
  ensure(target === 0 || target === 5 || target === 10, "目标分只能是 5、10 或只打一局");
  const s: HDState = {
    seed: opts.seed >>> 0,
    rng: opts.seed >>> 0,
    round: 0,
    target,
    boy: !!opts.boy,
    phase: "PLAY",
    cards: buildCards(!!opts.boy),
    players: names.map((name) => ({ name, hand: [], accomplice: false, score: 0, notes: [] })),
    turn: 0,
    plays: 0,
    pending: null,
    table: [],
    bitten: [],
    log: [],
    result: null,
    ack: names.map(() => false),
    winners: [],
    firstSeat: 0,
    history: [],
  };
  startRound(s);
  return s;
}

function startRound(s: HDState) {
  s.round++;
  s.phase = "PLAY";
  s.result = null;
  s.pending = null;
  s.table = [];
  s.bitten = [];
  s.plays = 0;
  s.ack = s.players.map(() => false);
  const n = s.players.length;
  let deal: number[];
  if (n === MAX_PLAYERS) deal = s.cards.map((c) => c.id);
  else {
    const pool = s.cards.map((c) => c.id);
    deal = [];
    for (const [k, cnt] of Object.entries(FIXED[n]) as [Kind, number][])
      for (let i = 0; i < cnt; i++) {
        const at = pool.findIndex((id) => s.cards[id].kind === k);
        deal.push(pool.splice(at, 1)[0]);
      }
    // 进阶牌（少年）不进随机池：开启后也只在 8 人局里自动出现，其余人数单独加入（替换 1 张随机牌）
    const rest = shuffle(s, pool.filter((id) => s.cards[id].kind !== "boy"));
    const boyCard = pool.find((id) => s.cards[id].kind === "boy");
    const need = n * HAND - deal.length - (boyCard !== undefined ? 1 : 0);
    deal.push(...rest.slice(0, need));
    if (boyCard !== undefined) deal.push(boyCard);
  }
  shuffle(s, deal);
  s.players.forEach((p, i) => {
    p.hand = deal.slice(i * HAND, i * HAND + HAND);
    p.accomplice = false;
  });
  s.firstSeat = s.players.findIndex((p) => p.hand.some((c) => kindOf(s, c) === "first"));
  s.turn = s.firstSeat;
  log(s, `第 ${s.round} 局开始，每人 4 张手牌。${nm(s, s.firstSeat)} 是第一发现者。`, { kind: "info" });
  // 进阶：少年 —— 开局闭眼确认（线上：两人各自收到私密提示）
  const boySeat = s.players.findIndex((p) => p.hand.some((c) => kindOf(s, c) === "boy"));
  if (boySeat >= 0) {
    const cul = culpritHolder(s);
    if (cul === boySeat) note(s, boySeat, "开局确认：你自己拿着犯人牌。");
    else {
      note(s, boySeat, `开局确认：犯人牌在 ${nm(s, cul)} 手里。`);
      note(s, cul, `开局确认：少年是 ${nm(s, boySeat)}，他知道犯人牌在你手里。`);
    }
    log(s, "少年在开局时与犯人互相确认了身份。", { kind: "info" });
  }
}

export const culpritHolder = (s: HDState) => s.players.findIndex((p) => p.hand.some((c) => kindOf(s, c) === "culprit"));
const has = (s: HDState, seat: number, k: Kind) => s.players[seat].hand.some((c) => kindOf(s, c) === k);
/** 侦探问到时会被认定为犯人：拿着犯人牌且没有不在场证明 */
export const isCulprit = (s: HDState, seat: number) => has(s, seat, "culprit") && !has(s, seat, "alibi");

/** 这张牌现在能不能打（第二项：打出是否有效果） */
export function playable(s: HDState, seat: number, card: number): [boolean, boolean] {
  const [ok, works] = playableRaw(s, seat, card);
  if (ok || s.plays === 0) return [ok, works];
  // 没有任何牌能正常打时（如手里只剩侦探+犯人且无人可指），犯人以外的牌可以无效打出
  const p = s.players[seat];
  const k = kindOf(s, card);
  if (k !== "culprit" && p.hand.includes(card) && !p.hand.some((c) => playableRaw(s, seat, c)[0])) return [true, false];
  return [false, works];
}
function playableRaw(s: HDState, seat: number, card: number): [boolean, boolean] {
  const p = s.players[seat];
  if (!p.hand.includes(card)) return [false, false];
  const k = kindOf(s, card);
  if (s.plays === 0) return [k === "first", true];
  if (k === "first") return [true, true];
  if (k === "culprit") return [p.hand.length === 1, true];
  if (k === "detective") {
    if (p.hand.length <= 3) return [targetsFor(s, seat, card).length > 0, targetsFor(s, seat, card).length > 0];
    // 手牌 4 张时侦探不能用；只有在没有别的牌能打时，才可以无效打出（设计者 Q&A）
    const others = p.hand.filter((c) => kindOf(s, c) !== "detective" && kindOf(s, c) !== "culprit");
    return [others.length === 0, false];
  }
  if (k === "trade") return [p.hand.length >= 2 && targetsFor(s, seat, card).length > 0, true];
  if (k === "dog" || k === "witness") return [true, targetsFor(s, seat, card).length > 0];
  return [true, true];
}
export const playableCards = (s: HDState, seat: number) => s.players[seat].hand.filter((c) => playable(s, seat, c)[0]);

/** 可以指定的目标：除自己以外、手里有牌的人 */
export function targetsFor(s: HDState, seat: number, _card: number): number[] {
  return s.players.map((_, i) => i).filter((i) => i !== seat && s.players[i].hand.length > 0);
}

function nextTurn(s: HDState) {
  if (s.phase !== "PLAY") return;
  const n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (s.turn + k) % n;
    if (s.players[i].hand.length > 0) {
      s.turn = i;
      return;
    }
  }
}

function endRound(s: HDState, outcome: Outcome, by: number, culprit: number) {
  const n = s.players.length;
  const acc = s.players.map((p, i) => (p.accomplice ? i : -1)).filter((i) => i >= 0);
  const bad = new Set([culprit, ...acc]);
  const gains = s.players.map(() => 0);
  let winners: number[] = [];
  if (outcome === "culprit") {
    for (const i of bad) gains[i] = 2;
    winners = [...bad];
  } else {
    // 侦探 / 神犬 抓到犯人：犯人方 0 分，其余 1 分，立功者 2 / 3 分。
    // 立功者自己是共犯时：共犯优先，他也算输，本局无人立功（设计者 Q&A）。
    for (let i = 0; i < n; i++) gains[i] = bad.has(i) ? 0 : 1;
    if (!bad.has(by)) {
      gains[by] = outcome === "detective" ? 2 : 3;
      winners = [by];
    }
  }
  s.players.forEach((p, i) => (p.score += gains[i]));
  s.result = { outcome, by, culprit, accomplices: acc, gains, winners, hands: s.players.map((p) => [...p.hand]) };
  s.history.push({ round: s.round, outcome, by, culprit, gains });
  s.pending = null;
  const top = Math.max(...s.players.map((p) => p.score));
  if (s.target === 0 || top >= s.target) {
    s.phase = "FINISHED";
    s.winners = s.target === 0 ? winners : s.players.map((_, i) => i).filter((i) => s.players[i].score === top);
  } else s.phase = "ROUND_END";
}

function take(s: HDState, seat: number, card: number) {
  const h = s.players[seat].hand;
  const at = h.indexOf(card);
  ensure(at >= 0, "手里没有这张牌");
  h.splice(at, 1);
}

export function reduceHD(prev: HDState, cmd: Command): HDState {
  const s = structuredClone(prev);
  const a = cmd.actor;
  ensure(Number.isInteger(a) && a >= 0 && a < s.players.length, "座位无效");
  if (cmd.type === "ACK") {
    ensure(s.phase === "ROUND_END", "现在不用确认");
    s.ack[a] = true;
    if (s.ack.every(Boolean)) startRound(s);
    return s;
  }
  ensure(s.phase === "PLAY", "本局已结束");
  if (cmd.type === "PLAY") {
    ensure(!s.pending, "请等待当前效果结算");
    ensure(s.turn === a, "还没轮到你");
    const [ok, works] = playable(s, a, cmd.card);
    ensure(ok, s.plays === 0 ? "第一张必须打出第一发现者" : "这张牌现在不能打");
    const k = kindOf(s, cmd.card);
    take(s, a, cmd.card);
    s.table.push({ seat: a, card: cmd.card, ...(!works ? { note: "无效" } : {}) });
    s.plays++;
    log(s, `${nm(s, a)} 打出【${KIND_NAME[k]}】${works ? "" : "（没有效果）"}`, { seat: a, kind: "play" });
    if (!works) {
      nextTurn(s);
      return s;
    }
    switch (k) {
      case "culprit":
        endRound(s, "culprit", a, a);
        return s;
      case "accomplice":
        s.players[a].accomplice = true;
        break;
      case "detective":
      case "dog":
      case "witness":
      case "trade":
        s.pending = { type: "TARGET", seat: a, card: cmd.card };
        return s;
      case "info": {
        const active = s.players.map((p) => p.hand.length > 0);
        if (active.some(Boolean)) {
          s.pending = { type: "INFO", seat: a, card: cmd.card, picks: s.players.map(() => null), active };
          return s;
        }
        break;
      }
      case "rumor":
        rumor(s);
        break;
    }
    nextTurn(s);
    return s;
  }
  const pd = s.pending;
  ensure(pd, "现在不用做这个选择");
  if (cmd.type === "TARGET") {
    ensure(pd.type === "TARGET" && pd.seat === a, "现在不用选目标");
    const t = cmd.target;
    ensure(targetsFor(s, a, pd.card).includes(t), "不能指定这名玩家");
    const k = kindOf(s, pd.card);
    if (k === "detective") {
      if (isCulprit(s, t)) {
        log(s, `${nm(s, a)}：“${nm(s, t)}，你就是犯人！”——${nm(s, t)} 认罪了！`, { seat: a, kind: "end" });
        endRound(s, "detective", a, t);
        return s;
      }
      log(s, `${nm(s, a)}：“${nm(s, t)}，你是犯人吗？”——“不是我。”`, { seat: a });
      s.pending = null;
    } else if (k === "witness") {
      note(s, a, `目击：${nm(s, t)} 的手牌是 ${s.players[t].hand.map((c) => "【" + nameOf(s, c) + "】").join("")}`);
      log(s, `${nm(s, a)} 偷看了 ${nm(s, t)} 的全部手牌。`, { seat: a });
      s.pending = null;
    } else if (k === "dog") {
      s.pending = { type: "DOG_DISCARD", seat: a, card: pd.card, target: t };
      log(s, `${nm(s, a)} 放出神犬扑向 ${nm(s, t)}！`, { seat: a });
      return s;
    } else if (k === "trade") {
      s.pending = { type: "TRADE", seat: a, card: pd.card, target: t, picks: [null, null] };
      log(s, `${nm(s, a)} 要和 ${nm(s, t)} 交易一张牌。`, { seat: a });
      return s;
    }
    nextTurn(s);
    return s;
  }
  if (cmd.type === "PICK") {
    if (pd.type === "DOG_DISCARD") {
      ensure(pd.target === a, "现在不用你弃牌");
      take(s, a, cmd.card);
      s.bitten.push({ seat: a, card: cmd.card });
      const k = kindOf(s, cmd.card);
      log(s, `${nm(s, a)} 被神犬咬下了【${KIND_NAME[k]}】`, { seat: a, kind: k === "culprit" ? "end" : "play" });
      if (k === "culprit") {
        endRound(s, "dog", pd.seat, a);
        return s;
      }
      // 不是犯人：神犬交给被咬的人（中文版）
      const dogAt = s.table.findIndex((t) => t.card === pd.card);
      if (dogAt >= 0) s.table.splice(dogAt, 1);
      s.players[a].hand.push(pd.card);
      log(s, `神犬留在了 ${nm(s, a)} 手里。`, { seat: a });
      s.pending = null;
      nextTurn(s);
      return s;
    }
    if (pd.type === "TRADE") {
      ensure(a === pd.seat || a === pd.target, "现在不用你选牌");
      const side: 0 | 1 = a === pd.seat ? 0 : 1;
      ensure(pd.picks[side] === null, "已经选好了");
      ensure(s.players[a].hand.includes(cmd.card), "手里没有这张牌");
      pd.picks[side] = cmd.card;
      if (pd.picks[0] !== null && pd.picks[1] !== null) {
        const [x, y] = pd.picks as [number, number];
        take(s, pd.seat, x);
        take(s, pd.target, y);
        s.players[pd.seat].hand.push(y);
        s.players[pd.target].hand.push(x);
        note(s, pd.seat, `交易：你给了 ${nm(s, pd.target)}【${nameOf(s, x)}】，换来【${nameOf(s, y)}】`);
        note(s, pd.target, `交易：你给了 ${nm(s, pd.seat)}【${nameOf(s, y)}】，换来【${nameOf(s, x)}】`);
        log(s, `${nm(s, pd.seat)} 和 ${nm(s, pd.target)} 完成了交易。`, { seat: pd.seat });
        s.pending = null;
        nextTurn(s);
      }
      return s;
    }
    if (pd.type === "INFO") {
      ensure(pd.active[a], "你没有手牌，不用传");
      ensure(pd.picks[a] === null, "已经选好了");
      ensure(s.players[a].hand.includes(cmd.card), "手里没有这张牌");
      pd.picks[a] = cmd.card;
      if (pd.picks.every((c, i) => !pd.active[i] || c !== null)) {
        const moves = pd.picks.map((c, i) => (c === null ? null : { from: i, to: left(s, i), card: c }));
        for (const m of moves) if (m) take(s, m.from, m.card);
        for (const m of moves)
          if (m) {
            s.players[m.to].hand.push(m.card);
            note(s, m.to, `情报交换：从 ${nm(s, m.from)} 收到【${nameOf(s, m.card)}】`);
            note(s, m.from, `情报交换：把【${nameOf(s, m.card)}】传给了 ${nm(s, m.to)}`);
          }
        log(s, "所有人把一张牌传给了左手边。", { kind: "info" });
        s.pending = null;
        nextTurn(s);
      }
      return s;
    }
  }
  throw Error("现在不用做这个选择");
}

function rumor(s: HDState) {
  // 同时：每人从右手边（发动前手里有牌的人）随机抽一张；本次收到的牌不会再被抽走
  const before = s.players.map((p) => [...p.hand]);
  const moves: { from: number; to: number; card: number }[] = [];
  s.players.forEach((_, i) => {
    const r = right(s, i);
    if (before[r].length) moves.push({ from: r, to: i, card: before[r][randInt(s, before[r].length)] });
  });
  for (const m of moves) take(s, m.from, m.card);
  for (const m of moves) {
    s.players[m.to].hand.push(m.card);
    note(s, m.to, `谣言：从 ${nm(s, m.from)} 抽到【${nameOf(s, m.card)}】`);
    note(s, m.from, `谣言：被 ${nm(s, m.to)} 抽走【${nameOf(s, m.card)}】`);
  }
  log(s, "所有人从右手边随机抽了一张牌。", { kind: "info" });
}

/** 倒计时到了：替没操作的人做默认选择 */
export function timeoutHD(prev: HDState): HDState {
  let s = prev;
  for (let guard = 0; guard < 20; guard++) {
    if (s.phase === "ROUND_END") {
      const i = s.ack.findIndex((x) => !x);
      if (i < 0) return s;
      s = reduceHD(s, { type: "ACK", actor: i });
      continue;
    }
    if (s.phase !== "PLAY") return s;
    const cmd = defaultMove(s);
    if (!cmd) return s;
    const before = waiting(s).join();
    s = reduceHD(s, cmd);
    if (waiting(s).join() !== before || !s.pending) return s;
  }
  return s;
}
/** 现在在等谁 */
export function waiting(s: HDState): number[] {
  if (s.phase === "ROUND_END") return s.ack.map((x, i) => (x ? -1 : i)).filter((i) => i >= 0);
  if (s.phase !== "PLAY") return [];
  const pd = s.pending;
  if (!pd) return [s.turn];
  if (pd.type === "TARGET") return [pd.seat];
  if (pd.type === "DOG_DISCARD") return [pd.target];
  if (pd.type === "TRADE") return [pd.seat, pd.target].filter((_, k) => pd.picks[k] === null);
  return pd.picks.map((c, i) => (pd.active[i] && c === null ? i : -1)).filter((i) => i >= 0);
}
/** 默认动作（超时 / 测试用）：随机但合法 */
export function defaultMove(s: HDState): Command | null {
  const w = waiting(s);
  if (!w.length) return null;
  const a = w[0];
  const r = { rng: (s.rng ^ (a * 2654435761) ^ s.log.length) >>> 0 };
  const pick = <T>(l: T[]) => l[randInt(r, l.length)];
  if (s.phase === "ROUND_END") return { type: "ACK", actor: a };
  const pd = s.pending;
  if (!pd) {
    const list = playableCards(s, a);
    const plain = list.filter((c) => ["normal", "alibi"].includes(kindOf(s, c)) && !(kindOf(s, c) === "alibi" && has(s, a, "culprit")));
    return { type: "PLAY", actor: a, card: plain.length ? plain[0] : pick(list) };
  }
  if (pd.type === "TARGET") return { type: "TARGET", actor: a, target: pick(targetsFor(s, a, pd.card)) };
  const hand = s.players[a].hand;
  const safe = hand.filter((c) => kindOf(s, c) !== "culprit");
  return { type: "PICK", actor: a, card: pd.type === "DOG_DISCARD" ? pick(safe.length ? safe : hand) : pick(hand) };
}

/* ---------------- 每个人看到的画面 ---------------- */
export interface HDView {
  me: number;
  round: number;
  target: number;
  boy: boolean;
  phase: Phase;
  turn: number;
  plays: number;
  firstSeat: number;
  hand: { id: number; kind: Kind; ok: boolean; works: boolean }[];
  players: { name: string; count: number; accomplice: boolean; score: number }[];
  table: { seat: number; kind: Kind; note?: string }[];
  bitten: { seat: number; kind: Kind }[];
  pending:
    | null
    | { type: "TARGET"; seat: number; kind: Kind; targets: number[] }
    | { type: "DOG_DISCARD"; seat: number; target: number }
    | { type: "TRADE"; seat: number; target: number; done: [boolean, boolean] }
    | { type: "INFO"; seat: number; done: boolean[]; active: boolean[] };
  waiting: number[];
  log: LogEntry[];
  notes: { round: number; text: string }[];
  result: (Omit<RoundResult, "hands"> & { hands: Kind[][] }) | null;
  ack: boolean[];
  winners: number[];
  history: HDState["history"];
}

export function viewForHD(s: HDState, me: number): HDView {
  const k = (id: number) => kindOf(s, id);
  const pd = s.pending;
  return {
    me,
    round: s.round,
    target: s.target,
    boy: s.boy,
    phase: s.phase,
    turn: s.turn,
    plays: s.plays,
    firstSeat: s.firstSeat,
    hand: s.players[me].hand.map((id) => {
      const [ok, works] = s.phase === "PLAY" && !pd && s.turn === me ? playable(s, me, id) : [false, playable(s, me, id)[1]];
      return { id, kind: k(id), ok, works };
    }),
    players: s.players.map((p) => ({ name: p.name, count: p.hand.length, accomplice: p.accomplice, score: p.score })),
    table: s.table.map((t) => ({ seat: t.seat, kind: k(t.card), ...(t.note ? { note: t.note } : {}) })),
    bitten: s.bitten.map((b) => ({ seat: b.seat, kind: k(b.card) })),
    pending: !pd
      ? null
      : pd.type === "TARGET"
        ? { type: "TARGET", seat: pd.seat, kind: k(pd.card), targets: pd.seat === me ? targetsFor(s, me, pd.card) : [] }
        : pd.type === "DOG_DISCARD"
          ? { type: "DOG_DISCARD", seat: pd.seat, target: pd.target }
          : pd.type === "TRADE"
            ? { type: "TRADE", seat: pd.seat, target: pd.target, done: [pd.picks[0] !== null, pd.picks[1] !== null] }
            : { type: "INFO", seat: pd.seat, done: pd.picks.map((c) => c !== null), active: [...pd.active] },
    waiting: waiting(s),
    log: s.log.slice(-60),
    notes: s.players[me].notes.filter((n) => n.round === s.round),
    result: s.result ? { ...s.result, hands: s.result.hands.map((h) => h.map(k)) } : null,
    ack: [...s.ack],
    winners: [...s.winners],
    history: s.history,
  };
}

export function assertInvariants(s: HDState) {
  const seen = new Set<number>();
  const all = [...s.players.flatMap((p) => p.hand), ...s.table.map((t) => t.card), ...s.bitten.map((b) => b.card)];
  for (const c of all) {
    ensure(c >= 0 && c < s.cards.length, "牌编号无效");
    ensure(!seen.has(c), "同一张牌出现两次");
    seen.add(c);
  }
  ensure(all.length === s.players.length * HAND, "牌数不守恒");
  if (s.phase === "PLAY") ensure(culpritHolder(s) >= 0 || s.table.some((t) => kindOf(s, t.card) === "culprit"), "犯人牌丢失");
}
