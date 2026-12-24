/**
 * 狗运当骰 Spots 规则引擎。纯函数 reduceSP(state, command)，随机数只在这里用种子生成。
 * 规则依据：CMYK 官方规则书 / 快速说明 + Board Game Arena 官方授权数字版（spots-tricks.js 的判定写法）。
 * 详见 docs/spots/RULES.md。
 */
import { DOGS, dog, TRICKS, trick, BEGINNER, COLORS, type TrickId } from "./data.ts";
export * from "./data.ts";

export const BUST_OVER = 7; // 院子总点数超过 7 就爆院
export const MAX_DOGS = 6; // 每人最多 6 张狗卡（含已完成）
export const WIN_DOGS = 6;
/** 每次操作前只留最近这么多条记录；演出靠它分清哪些是新的 */
export const LOG_KEEP = 60;

export interface Dog { card: number; dice: (number | null)[]; scored: boolean }
export interface PlayerState { name: string; dogs: Dog[]; yard: number[]; treats: number }
export interface TrickTile { id: TrickId; up: boolean; treats: number }
/** 放置目标：狗卡上的格子 / 埋进院子 / 弃掉（只有部分把戏允许） */
export type Target = { dog: number; slot: number } | "yard" | "discard";
/** 叠罗汉要拿走的那颗骰：院子第几颗，或某张狗卡的某格 */
export type Source = { yard: number } | { dog: number; slot: number };
type Cont =
  | { k: "end" }
  | { k: "may1"; then: "end" } // 散步、打滚：可以再掷 1 颗
  | { k: "run" } // 奔跑：可反复各掷 1 颗
  | { k: "sprint" }
  | { k: "chase"; last: number }
  | { k: "dogpile" }
  | { k: "bolt"; left: number }
  | { k: "roll2" }; // 叼回来：放完设定的骰子后再掷 2 颗

export type Step =
  | { kind: "PLACE"; trick: TrickId; dice: number[]; cont: Cont; fixed?: boolean; guard?: number; rerolled: number }
  | { kind: "CHOICE"; trick: TrickId; roll: number; cont: Cont };

export interface LogEntry {
  type: "TRICK" | "ROLL" | "REROLL" | "PLACE" | "BUST" | "SCORE" | "TREATS" | "DRAW" | "DIG" | "TROT" | "RESET" | "END" | "WIN" | "AILA";
  seat: number;
  trick?: TrickId;
  dice?: number[];
  n?: number;
  cards?: number[];
  text?: string;
  tile?: number;
  /** PLACE：每颗骰子去了哪；REROLL：重掷了第几颗。只给界面演出用，旧存档没有 */
  targets?: Target[];
  pick?: number[];
}
export interface Aila { treats: number; scored: number[] }
export interface SPState {
  seed: number;
  rng: number;
  phase: "TURN" | "FINISHED";
  players: PlayerState[];
  deck: number[];
  tricks: TrickTile[];
  turn: number;
  first: number;
  step: Step | null;
  /** 本回合用了哪块把戏（结束时翻面） */
  used: number | null;
  aila: Aila | null;
  winner: number | null; // -1 = Aila 赢
  log: LogEntry[];
  /** 每发生一次掷骰 +1，界面用来播放掷骰动画 */
  rollId: number;
}
export type Command =
  | { type: "TRICK"; actor: number; tile: number; guard?: number; bolt?: number; dig?: { seat: number; idx: number; delta: 1 | -1 }[]; trot?: { from: { dog: number; slot: number }; to: { dog: number; slot: number } } | null; retrieve?: number; dogpile?: Source | null }
  | { type: "SCORE"; actor: number }
  | { type: "PLACE"; actor: number; targets: Target[] }
  | { type: "REROLL"; actor: number; pick?: number[] }
  | { type: "CONTINUE"; actor: number; dogpile?: Source | null }
  | { type: "STOP"; actor: number };

function ensure(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg);
}
function next(state: { rng: number }) {
  let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const d6 = (s: { rng: number }) => 1 + Math.floor(next(s) * 6);
function shuffle<T>(s: { rng: number }, a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(next(s) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

export type TrickSet = "beginner" | "random";
export function pickTricks(s: { rng: number }, set: TrickSet): TrickId[] {
  if (set === "beginner") return [...BEGINNER];
  const pick = COLORS.map((c) => {
    const pool = TRICKS.filter((t) => t.color === c);
    return pool[Math.floor(next(s) * pool.length)].id;
  });
  return ["howl", ...pick.slice(0, 2), "rollover", ...pick.slice(2)];
}

export function createSP(names: string[], opts: { seed: number; tricks?: TrickSet | TrickId[]; first?: number }): SPState {
  ensure(names.length >= 1 && names.length <= 4, "狗运当骰需要 1–4 名玩家");
  const st = { rng: opts.seed >>> 0 };
  const ids = Array.isArray(opts.tricks) ? opts.tricks : pickTricks(st, opts.tricks ?? "beginner");
  ensure(ids.length === 6 && new Set(ids).size === 6, "需要 6 块不同的把戏板");
  const deck = shuffle(st, DOGS.map((d) => d.id));
  const players: PlayerState[] = names.map((name) => ({
    name,
    dogs: [0, 1].map(() => newDog(deck.shift()!)),
    // 开局：每人 1 个骨头，掷 1 颗骰埋进院子（BGA 官方版做法）
    yard: [d6(st)],
    treats: 1,
  }));
  const first = opts.first ?? Math.floor(next(st) * names.length);
  return {
    seed: opts.seed,
    rng: st.rng,
    phase: "TURN",
    players,
    deck,
    tricks: ids.map((id) => ({ id, up: true, treats: 0 })),
    turn: first,
    first,
    step: null,
    used: null,
    aila: names.length === 1 ? { treats: 1, scored: [] } : null,
    winner: null,
    log: [],
    rollId: 0,
  };
}
const newDog = (card: number): Dog => ({ card, dice: dog(card).slots.map(() => null), scored: false });

export const pawsOf = (p: PlayerState) => sum(p.dogs.filter((d) => !d.scored).map((d) => dog(d.card).paws));
export const yardTotal = (p: PlayerState) => sum(p.yard);
export const isComplete = (d: Dog) => d.dice.every((x) => x !== null);
export const scoredCount = (p: PlayerState) => p.dogs.filter((d) => d.scored).length;
export const incompleteDogs = (p: PlayerState) => p.dogs.filter((d) => !d.scored && !isComplete(d)).length;
/** 最大的空格点数（狼吞虎咽用） */
export const highestOpen = (p: PlayerState) =>
  Math.max(0, ...p.dogs.filter((d) => !d.scored).flatMap((d) => dog(d.card).slots.filter((_, i) => d.dice[i] === null)));
/** 能放 value 的空格 */
export function openSlots(p: PlayerState, value: number) {
  const out: { dog: number; slot: number }[] = [];
  p.dogs.forEach((d, di) => {
    if (d.scored) return;
    dog(d.card).slots.forEach((v, si) => {
      if (v === value && d.dice[si] === null) out.push({ dog: di, slot: si });
    });
  });
  return out;
}
/** 是否存在总和正好为 target 的子集 */
export function subsetSums(dice: number[], target = 8) {
  const ok = new Set<number>([0]);
  for (const x of dice) for (const v of [...ok]) if (v + x <= target) ok.add(v + x);
  return ok.has(target);
}

function draw(s: SPState, seat: number, n: number) {
  const p = s.players[seat];
  const got: number[] = [];
  for (let i = 0; i < n && p.dogs.length < MAX_DOGS && s.deck.length; i++) {
    const c = s.deck.shift()!;
    p.dogs.push(newDog(c));
    got.push(c);
  }
  if (got.length) s.log.push({ type: "DRAW", seat, cards: got });
}
/** 计分：把所有完成的狗翻面、弃掉上面的骰子、补抽同样张数（总数不超过 6） */
function scoreDogs(s: SPState, seat: number) {
  const p = s.players[seat];
  const done = p.dogs.filter((d) => !d.scored && isComplete(d));
  if (!done.length) return 0;
  for (const d of done) {
    d.scored = true;
    d.dice = d.dice.map(() => null);
  }
  s.log.push({ type: "SCORE", seat, cards: done.map((d) => d.card) });
  if (scoredCount(p) >= WIN_DOGS) {
    win(s, seat);
    return done.length;
  }
  draw(s, seat, done.length);
  return done.length;
}
function win(s: SPState, seat: number) {
  s.phase = "FINISHED";
  s.winner = seat;
  s.step = null;
  s.log.push({ type: "WIN", seat });
}
function bust(s: SPState, seat: number) {
  const p = s.players[seat];
  const lost = [...p.yard, ...p.dogs.filter((d) => !d.scored).flatMap((d) => d.dice.filter((x): x is number => x !== null))];
  p.yard = [];
  for (const d of p.dogs) if (!d.scored) d.dice = d.dice.map(() => null);
  s.log.push({ type: "BUST", seat, dice: lost });
}
function roll(s: SPState, n: number) {
  const dice = Array.from({ length: n }, () => d6(s));
  s.rollId++;
  return dice;
}
function startRoll(s: SPState, t: TrickId, n: number, cont: Cont, extra: Partial<Extract<Step, { kind: "PLACE" }>> = {}): void {
  if (n <= 0) return afterPlace(s, t, cont);
  const dice = roll(s, n);
  s.log.push({ type: "ROLL", seat: s.turn, trick: t, dice });
  s.step = { kind: "PLACE", trick: t, dice, cont, rerolled: 0, ...extra };
}

/** 一组骰子放完以后：自动计分，然后按把戏决定下一步 */
function afterPlace(s: SPState, t: TrickId, cont: Cont): void {
  const p = s.players[s.turn];
  const live = p.dogs.filter((d) => !d.scored);
  if (live.length && live.every(isComplete)) {
    scoreDogs(s, s.turn);
    if (s.phase === "FINISHED") return;
  }
  switch (cont.k) {
    case "end":
      return endTurn(s);
    case "may1":
      s.step = { kind: "CHOICE", trick: t, roll: 1, cont: { k: "end" } };
      return;
    case "run":
      s.step = { kind: "CHOICE", trick: t, roll: 1, cont };
      return;
    case "sprint": {
      const n = incompleteDogs(p);
      if (!n) return endTurn(s);
      s.step = { kind: "CHOICE", trick: t, roll: n, cont };
      return;
    }
    case "chase":
      s.step = { kind: "CHOICE", trick: t, roll: cont.last + 1, cont };
      return;
    case "dogpile":
      s.step = { kind: "CHOICE", trick: t, roll: 3, cont };
      return;
    case "roll2":
      return startRoll(s, t, 2, { k: "end" });
    case "bolt":
      if (cont.left <= 0) return endTurn(s);
      if (pawsOf(p) >= cont.left) s.step = { kind: "CHOICE", trick: t, roll: 1, cont };
      else startRoll(s, t, 1, { k: "bolt", left: cont.left - 1 });
      return;
  }
}

function endTurn(s: SPState) {
  s.step = null;
  if (s.used !== null) {
    s.tricks[s.used].up = false;
    resetTricks(s, s.turn);
  }
  s.used = null;
  s.log.push({ type: "END", seat: s.turn });
  if (s.aila) return ailaTurn(s);
  s.turn = (s.turn + 1) % s.players.length;
}
/** 只剩 1 块正面朝上的把戏板：在它上面放 1 个骨头，其余全部翻回正面 */
function resetTricks(s: SPState, seat: number) {
  const up = s.tricks.filter((t) => t.up);
  if (up.length > 1) return;
  // 单人模式里 Aila 翻板后可能只剩 1 块、玩家又用掉它：全部背面时直接全部翻回（不放骨头）
  if (up.length === 1) up[0].treats++;
  for (const t of s.tricks) t.up = true;
  s.log.push({ type: "RESET", seat, tile: up.length ? s.tricks.indexOf(up[0]) : -1 });
}

/** 单人模式的假想对手 Aila（规则书单人规则） */
function ailaTurn(s: SPState) {
  const a = s.aila!;
  resetTricks(s, -1);
  const r = d6(s);
  s.rollId++;
  const tile = s.tricks[r - 1];
  if (tile.up) {
    tile.up = false;
    a.treats += tile.treats;
    s.log.push({ type: "AILA", seat: -1, dice: [r], tile: r - 1, n: tile.treats, text: "flip" });
    tile.treats = 0;
  } else {
    ailaScore(s);
    s.log.push({ type: "AILA", seat: -1, dice: [r], tile: r - 1, text: "score" });
  }
  if (s.phase !== "FINISHED" && a.treats >= 2) {
    a.treats -= 2;
    ailaScore(s);
    s.log.push({ type: "AILA", seat: -1, text: "treats" });
  }
}
function ailaScore(s: SPState) {
  const a = s.aila!;
  const c = s.deck.shift();
  if (c !== undefined) a.scored.push(c);
  if (a.scored.length >= WIN_DOGS && s.phase !== "FINISHED") {
    s.phase = "FINISHED";
    s.winner = -1;
    s.step = null;
    s.log.push({ type: "WIN", seat: -1 });
  }
}

function checkTarget(p: PlayerState, v: number, t: { dog: number; slot: number }, taken: Set<string>) {
  const d = p.dogs[t.dog];
  ensure(d && !d.scored, "只能放到自己没完成的狗卡上");
  ensure(dog(d.card).slots[t.slot] === v, "点数和格子不符");
  ensure(d.dice[t.slot] === null, "这个格子已经有骰子");
  const key = t.dog + ":" + t.slot;
  ensure(!taken.has(key), "两颗骰子不能放进同一格");
  taken.add(key);
}

/** 校验一次放置是否合法（界面也用它提前提示）；不合法时抛出中文原因 */
export function checkPlace(p: PlayerState, st: Extract<Step, { kind: "PLACE" }>, targets: Target[]) {
  ensure(Array.isArray(targets) && targets.length === st.dice.length, "每颗骰子都要选去处");
  const kept = st.dice.filter((_, i) => targets[i] !== "discard");
  const discarded = st.dice.filter((_, i) => targets[i] === "discard");
  switch (st.trick) {
    case "fetch": {
      ensure(kept.length > 0, "选一个点数，把这个点数的骰子都放下");
      const v = kept[0];
      ensure(kept.every((x) => x === v), "捡球只能选一个点数");
      ensure(!discarded.includes(v), `点数 ${v} 的骰子必须全部放置或埋下`);
      break;
    }
    case "guard":
      st.dice.forEach((v, i) => ensure((targets[i] === "discard") === (v > st.guard!), v > st.guard! ? `比 ${st.guard} 大的骰子要弃掉` : `不超过 ${st.guard} 的骰子不能弃掉`));
      break;
    case "scavenge": {
      const y = yardTotal(p);
      ensure(discarded.every((v) => v < y), `只能弃掉小于院子总点数（${y}）的骰子`);
      break;
    }
    case "hunt":
      ensure(kept.length === Math.min(2, st.dice.length), "打猎要正好选 2 颗放置或埋下，其余弃掉");
      break;
    case "search":
      if (subsetSums(st.dice)) ensure(sum(kept) === 8, "要选一组总和正好为 8 的骰子，其余弃掉");
      else ensure(kept.length === 0, "凑不出 8，全部弃掉");
      break;
    default:
      ensure(discarded.length === 0, "这个把戏不能弃骰子");
  }
  const taken = new Set<string>();
  targets.forEach((t, i) => {
    if (t !== "yard" && t !== "discard") checkTarget(p, st.dice[i], t, taken);
  });
}
/** 哪些把戏允许弃骰 */
export const CAN_DISCARD: TrickId[] = ["fetch", "guard", "scavenge", "hunt", "search"];

function place(s: SPState, targets: Target[]) {
  const st = s.step;
  ensure(st?.kind === "PLACE", "现在不是放骰子的时候");
  const p = s.players[s.turn];
  checkPlace(p, st, targets);
  const keptIdx = st.dice.map((_, i) => i).filter((i) => targets[i] !== "discard");
  const buried: number[] = [];
  keptIdx.forEach((i) => {
    const t = targets[i];
    if (t === "yard") {
      p.yard.push(st.dice[i]);
      buried.push(st.dice[i]);
    } else {
      const tt = t as { dog: number; slot: number };
      p.dogs[tt.dog].dice[tt.slot] = st.dice[i];
    }
  });
  s.log.push({ type: "PLACE", seat: s.turn, dice: st.dice, n: buried.length, targets });
  if (yardTotal(p) > BUST_OVER) {
    bust(s, s.turn);
    return endTurn(s);
  }
  if (st.trick === "playdead" && buried.length === 1) {
    p.treats += buried[0];
    s.log.push({ type: "TREATS", seat: s.turn, n: buried[0], trick: "playdead" });
  }
  afterPlace(s, st.trick, st.cont);
}

function doTrick(s: SPState, c: Extract<Command, { type: "TRICK" }>) {
  ensure(!s.step, "这回合已经在做把戏了");
  const tile = s.tricks[c.tile];
  ensure(tile?.up, "这块把戏板现在背面朝上");
  const p = s.players[s.turn];
  const id = tile.id;
  s.used = c.tile;
  s.log.push({ type: "TRICK", seat: s.turn, trick: id, n: tile.treats });
  if (tile.treats) {
    p.treats += tile.treats;
    tile.treats = 0;
  }
  const gain = (n: number) => {
    if (n <= 0) return;
    p.treats += n;
    s.log.push({ type: "TREATS", seat: s.turn, n, trick: id });
  };
  switch (id) {
    case "howl":
      if (p.dogs.length < MAX_DOGS) draw(s, s.turn, 1);
      return startRoll(s, id, 1, { k: "end" });
    case "rollover": {
      const n = p.yard.length;
      p.yard = [];
      return startRoll(s, id, n, { k: "may1", then: "end" });
    }
    case "beg":
      gain(1 + pawsOf(p));
      return endTurn(s);
    case "stay":
      gain(s.tricks.filter((t, i) => !t.up && i !== c.tile).length);
      return endTurn(s);
    case "gobble": {
      const back = Math.min(7, highestOpen(p));
      gain(7 - back);
      return endTurn(s);
    }
    case "chew":
      gain(p.treats + 1);
      return endTurn(s);
    case "playdead":
      return startRoll(s, id, 1, { k: "end" });
    case "guard":
      ensure(Number.isInteger(c.guard) && c.guard! >= 1 && c.guard! <= 6, "先说一个 1–6 的数字");
      return startRoll(s, id, 4, { k: "end" }, { guard: c.guard });
    case "scavenge":
      return startRoll(s, id, 4, { k: "end" });
    case "fetch":
      return startRoll(s, id, 8, { k: "end" });
    case "hunt":
      return startRoll(s, id, 2 + pawsOf(p), { k: "end" });
    case "search":
      return startRoll(s, id, 7, { k: "end" });
    case "walk":
      return startRoll(s, id, 2, { k: "may1", then: "end" });
    case "trot": {
      if (c.trot) {
        const { from, to } = c.trot;
        const a = p.dogs[from.dog], b = p.dogs[to.dog];
        ensure(a && !a.scored && a.dice[from.slot] != null, "要挪的格子上没有骰子");
        ensure(b && !b.scored && b.dice[to.slot] === null && dog(b.card).slots[to.slot] !== undefined, "只能挪到空格");
        a.dice[from.slot] = null;
        b.dice[to.slot] = dog(b.card).slots[to.slot];
        s.log.push({ type: "TROT", seat: s.turn });
        const live = p.dogs.filter((d) => !d.scored);
        if (live.every(isComplete)) {
          scoreDogs(s, s.turn);
          if (s.phase === "FINISHED") return;
        }
      }
      return startRoll(s, id, 2, { k: "end" });
    }
    case "track":
      return startRoll(s, id, 3, { k: "end" });
    case "retrieve": {
      const top = s.deck[0];
      const v = c.retrieve;
      ensure(top !== undefined && Number.isInteger(v) && dog(top).slots.includes(v!), "只能设成牌堆顶狗卡上的点数");
      s.rollId++;
      s.step = { kind: "PLACE", trick: id, dice: [v!], cont: { k: "roll2" }, fixed: true, rerolled: 0 };
      return;
    }
    case "dig": {
      const list = c.dig ?? [];
      ensure(Array.isArray(list) && list.length <= pawsOf(p), `最多改 ${pawsOf(p)} 次（等于你的爪印数）`);
      const hit = new Set<number>();
      for (const m of list) {
        const q = s.players[m.seat];
        ensure(q && q.yard[m.idx] > 0 && (m.delta === 1 || m.delta === -1), "只能改院子里埋着的骰子");
        const nv = q.yard[m.idx] + m.delta;
        ensure(nv <= 6, "骰子最大是 6");
        q.yard[m.idx] = nv; // 0 稍后清掉，保证同一回合的下标不乱
        hit.add(m.seat);
      }
      for (const seat of hit) {
        const q = s.players[seat];
        q.yard = q.yard.filter((x) => x > 0);
      }
      if (list.length) s.log.push({ type: "DIG", seat: s.turn, n: list.length });
      // 被刨到超过 7 的院子立即爆院
      for (const seat of hit)
        if (yardTotal(s.players[seat]) > BUST_OVER) {
          bust(s, seat);
          if (seat === s.turn) return endTurn(s);
        }
      return startRoll(s, id, 2, { k: "end" });
    }
    case "sprint": {
      const n = incompleteDogs(p);
      return n ? startRoll(s, id, n, { k: "sprint" }) : endTurn(s);
    }
    case "run":
      return startRoll(s, id, 3, { k: "run" });
    case "dogpile":
      return dogpile(s, c.dogpile ?? null);
    case "chase":
      return startRoll(s, id, 1, { k: "chase", last: 1 });
    case "bolt":
      ensure(Number.isInteger(c.bolt) && c.bolt! >= 3 && c.bolt! <= 12, "狂奔要拿出 3–12 颗骰");
      return startRoll(s, id, 1, { k: "bolt", left: c.bolt! - 1 });
  }
}
/** 叠罗汉：2 颗新骰 + 从自己院子或狗卡上拿 1 颗（有的话必须拿） */
function dogpile(s: SPState, src: Source | null) {
  const p = s.players[s.turn];
  const has = p.yard.length > 0 || p.dogs.some((d) => !d.scored && d.dice.some((x) => x !== null));
  let n = 2;
  if (has) {
    ensure(src, "叠罗汉要从你埋着的或狗卡上的骰子里拿 1 颗");
    if ("yard" in src) {
      ensure(p.yard[src.yard] !== undefined, "院子里没有这颗骰子");
      p.yard.splice(src.yard, 1);
    } else {
      const d = p.dogs[src.dog];
      ensure(d && !d.scored && d.dice[src.slot] != null, "这个格子上没有骰子");
      d.dice[src.slot] = null;
    }
    n = 3;
  }
  startRoll(s, "dogpile", n, { k: "dogpile" });
}

export function reduceSP(prev: SPState, cmd: Command): SPState {
  ensure(prev.phase !== "FINISHED", "对局已经结束");
  ensure(cmd && cmd.actor === prev.turn, "还没轮到你");
  const s: SPState = structuredClone(prev);
  s.log = prev.log.slice(-LOG_KEEP);
  const p = s.players[s.turn];
  switch (cmd.type) {
    case "TRICK":
      doTrick(s, cmd);
      break;
    case "SCORE": {
      ensure(!s.step, "做把戏途中不能主动计分");
      ensure(p.dogs.some((d) => !d.scored && isComplete(d)), "还没有填满的狗卡");
      scoreDogs(s, s.turn);
      if (s.phase !== "FINISHED") endTurn(s);
      break;
    }
    case "PLACE":
      place(s, cmd.targets);
      break;
    case "REROLL": {
      const st = s.step;
      ensure(st?.kind === "PLACE" && !st.fixed, "现在不能重掷");
      ensure(p.treats > 0, "没有骨头了");
      let idx = st.dice.map((_, i) => i);
      if (cmd.pick !== undefined) {
        ensure(st.trick === "track", "只有追踪可以只重掷一部分");
        ensure(Array.isArray(cmd.pick) && cmd.pick.length > 0 && new Set(cmd.pick).size === cmd.pick.length && cmd.pick.every((i) => st.dice[i] !== undefined), "选要重掷的骰子");
        idx = cmd.pick;
      }
      p.treats--;
      for (const i of idx) st.dice[i] = d6(s);
      st.rerolled++;
      s.rollId++;
      s.log.push({ type: "REROLL", seat: s.turn, dice: [...st.dice], ...(cmd.pick ? { pick: idx } : {}) });
      break;
    }
    case "CONTINUE": {
      const st = s.step;
      ensure(st?.kind === "CHOICE", "现在没有可继续的把戏");
      if (st.cont.k === "dogpile") dogpile(s, cmd.dogpile ?? null);
      else if (st.cont.k === "chase") startRoll(s, st.trick, st.roll, { k: "chase", last: st.roll });
      else if (st.cont.k === "bolt") startRoll(s, st.trick, 1, { k: "bolt", left: st.cont.left - 1 });
      else startRoll(s, st.trick, st.roll, st.cont);
      break;
    }
    case "STOP":
      ensure(s.step?.kind === "CHOICE", "现在不能结束");
      endTurn(s);
      break;
    default:
      throw Error("无效操作");
  }
  assertInvariants(s);
  return s;
}

export interface SPView extends Omit<SPState, "rng" | "deck"> {
  deckCount: number;
  top: number | null;
}
/** 狗运当骰没有隐藏信息（牌堆顶狗卡本来就是正面朝上），只藏随机数种子和后面的牌序 */
export function viewForSP(s: SPState): SPView {
  const { rng: _r, deck, seed: _s, ...rest } = s;
  return { ...rest, seed: 0, deckCount: deck.length, top: deck[0] ?? null };
}

export function assertInvariants(s: SPState) {
  const seen = new Set<number>(s.deck);
  ensure(seen.size === s.deck.length, "牌堆重复");
  for (const p of s.players) {
    ensure(p.dogs.length <= MAX_DOGS, "狗卡超过 6 张");
    ensure(p.treats >= 0, "骨头为负");
    ensure(p.yard.every((x) => Number.isInteger(x) && x >= 1 && x <= 6), "院子骰子无效");
    for (const d of p.dogs) {
      ensure(!seen.has(d.card), "狗卡重复");
      seen.add(d.card);
      const slots = dog(d.card).slots;
      ensure(d.dice.length === slots.length, "格子数不符");
      d.dice.forEach((x, i) => ensure(x === null || x === slots[i], "格子点数不符"));
      if (d.scored) ensure(d.dice.every((x) => x === null), "已完成的狗卡上不应有骰子");
    }
  }
  for (const c of s.aila?.scored ?? []) {
    ensure(!seen.has(c), "狗卡重复");
    seen.add(c);
  }
  ensure(seen.size === DOGS.length, "狗卡总数不对");
  ensure(s.tricks.filter((t) => t.up).length >= 1 || s.step !== null || s.used !== null, "把戏板状态无效");
}
export { trick, dog };
