/**
 * 卡波（Cabo）规则引擎：纯函数，不读时钟、不用 Math.random（随机数来自 seed，时间来自命令里的 now）。
 * 规则依据：docs/cabo/规则.md（官方第二版为主体，变体做成房间开关）。
 */

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 5;
/** 抢拍模式：有牌进弃牌堆后，下一位至少等这么久才能行动，给大家抢拍的时间 */
export const SNAP_MS = 2500;
/** 喊错 Cabo 的罚分（第二版） */
export const CABO_PENALTY = 10;
/** 神风：整手正好是两张 12 和两张 13 */
export const KAMIKAZE_SCORE = 50;

/** 牌库：0–13，0 和 13 各 2 张，1–12 各 4 张，共 52 张（来源见规则.md 第 2 节） */
export const DECK_COUNTS: Record<number, number> = { 0: 2, 1: 4, 2: 4, 3: 4, 4: 4, 5: 4, 6: 4, 7: 4, 8: 4, 9: 4, 10: 4, 11: 4, 12: 4, 13: 2 };
export const DECK_SIZE = Object.values(DECK_COUNTS).reduce((a, b) => a + b, 0);

export type Power = "peek" | "spy" | "swap";
export const powerOf = (v: number): Power | null => (v === 7 || v === 8 ? "peek" : v === 9 || v === 10 ? "spy" : v === 11 || v === 12 ? "swap" : null);
export const POWER_NAME: Record<Power, string> = { peek: "偷看", spy: "侦察", swap: "交换" };
export const POWER_HINT: Record<Power, string> = { peek: "看自己一张牌", spy: "看别人一张牌", swap: "和别人盲换一张" };

/** 房间设置（变体） */
export interface CBRules {
  /** 专家模式（官方变体）：从弃牌堆拿的牌也暗放，换牌失败翻开的牌也扣回去 */
  expert: boolean;
  /** 抢拍（民间 Cambio/Kabul 规则）：有牌进弃牌堆，任何人都能抢着把自己同点数的牌拍上去 */
  snap: boolean;
  /** 两个对手互换（说明书可选变体）：交换牌可以换桌上任意两名玩家的牌；两人局无效 */
  swapAny: boolean;
  /** 打到多少分结束：100=官方，50=短局（房规） */
  target: 100 | 50;
  /** 两人局 6 张看 3 张（说明书可选变体）；三人以上无效 */
  six: boolean;
  /** 固定局数（参考官方衍生版 Silver 固定 4 局）：0=不固定，按 target 打；4=打满 4 局结束 */
  rounds: 0 | 4;
  /** 喊错罚分：官方 +10；民间 Cambio/Kabul 有 +5、+20、+25 等房规 */
  penalty: 5 | 10 | 20 | 25;
  /** 平局算喊的人输（Cambio, tabletoptemple）；官方是平局算喊的人赢 */
  tieLoses: boolean;
  /** 喊停锁牌（Cambio, tabletoptemple）：喊了 Cabo 的人，他的牌别人不能再换走 */
  lockCaller: boolean;
  /** 抢拍进阶（nopointtales）：也可以拍别人的牌，拍对后从自己手里挑一张塞给他补位；需开抢拍 */
  snapOthers: boolean;
  /** 拍错罚 2 张（Kaboo 规则 PDF）；默认罚 1 张；需开抢拍 */
  snapTwo: boolean;
}
export const DEFAULT_RULES: CBRules = {
  expert: true, snap: false, swapAny: false, target: 100, six: false,
  rounds: 0, penalty: 10, tieLoses: false, lockCaller: false, snapOthers: false, snapTwo: false,
};
export function normalizeRules(r: Partial<CBRules> | undefined): CBRules {
  return {
    // 默认记忆版（全扣，用户裁定 2026-12-13）；房主可选「明牌版」= expert:false（用户 2026-12-14 要求保留）
    expert: r?.expert !== false,
    snap: !!r?.snap,
    swapAny: !!r?.swapAny,
    target: r?.target === 50 ? 50 : 100,
    six: !!r?.six,
    rounds: r?.rounds === 4 ? 4 : 0,
    penalty: r?.penalty === 5 || r?.penalty === 20 || r?.penalty === 25 ? r.penalty : 10,
    tieLoses: !!r?.tieLoses,
    lockCaller: !!r?.lockCaller,
    snapOthers: !!r?.snapOthers,
    snapTwo: !!r?.snapTwo,
  };
}
/** 本局实际生效的设置（人数不合适的变体自动关掉） */
export const effectiveRules = (r: CBRules, n: number): CBRules => ({
  ...r, swapAny: r.swapAny && n > 2, six: r.six && n === 2, snapOthers: r.snapOthers && r.snap, snapTwo: r.snapTwo && r.snap,
});
export const handSize = (r: CBRules) => (r.six ? 6 : 4);
export const lookCount = (r: CBRules) => (r.six ? 3 : 2);

export interface Card { id: number; v: number }
/** up=明牌（所有人都看得见） */
export interface Slot { c: Card; up: boolean }
export interface CBPlayer {
  name: string;
  row: Slot[];
  total: number;
  /** 正好 100 降到 50 用过了（每人每场一次） */
  reset: boolean;
  /** 开局看牌 / 本局结算后：已确认 */
  ready: boolean;
  /** 开局选看的牌（card id） */
  looked: number[];
}

export type Phase = "LOOK" | "TURN" | "DRAWN" | "POWER" | "REVEAL" | "ROUND_END" | "FINISHED";
export interface Pos { owner: number; idx: number }

export type CBEvent =
  | { seq: number; t: "draw"; by: number; from: "deck" | "discard"; v?: number }
  | { seq: number; t: "replace"; by: number; idx: number[]; ok: boolean; out: number[]; v: number | null; from: "deck" | "discard"; penalty: boolean }
  | { seq: number; t: "discard"; by: number; v: number; power: Power | null }
  | { seq: number; t: "peek"; by: number; at: Pos }
  | { seq: number; t: "spy"; by: number; at: Pos }
  | { seq: number; t: "swap"; by: number; a: Pos; b: Pos }
  | { seq: number; t: "skip"; by: number }
  | { seq: number; t: "call"; by: number; auto?: boolean }
  | { seq: number; t: "snap"; by: number; idx: number; v: number; ok: boolean; penalty: boolean; owner?: number; give?: number; penalties?: number }
  | { seq: number; t: "round"; by: number; round: number };

export interface RoundResult {
  round: number;
  endedBy: "cabo" | "deck";
  caller: number | null;
  /** 神风的人 */
  kamikaze: number | null;
  hands: number[][];
  sums: number[];
  /** 本局记分 */
  scores: number[];
  /** 正好 100 降到 50 的人 */
  resets: number[];
  totals: number[];
}

export interface CBState {
  seed: number;
  rules: CBRules;
  round: number;
  players: CBPlayer[];
  /** 摸牌堆（末尾是顶） */
  deck: Card[];
  /** 弃牌堆（末尾是顶） */
  discard: Card[];
  /** 本局先手 */
  start: number;
  turn: number;
  phase: Phase;
  drawn: { c: Card; from: "deck" | "discard" } | null;
  power: Power | null;
  /** 正在看的牌（只给 who 看） */
  reveal: { who: number; at: Pos; c: Card } | null;
  caller: number | null;
  /** 抢拍窗口 */
  snap: { v: number; at: number; done: boolean } | null;
  /** 每人见过的牌（card id），给人机/代打用；不下发给别人 */
  know: number[][];
  log: CBEvent[];
  seq: number;
  results: RoundResult[];
  /** 整场名次（FINISHED 后） */
  ranking: number[] | null;
}

export type Command =
  | { type: "LOOK"; actor: number; idx: number[]; now?: number }
  | { type: "READY"; actor: number; now?: number }
  | { type: "DRAW"; actor: number; now?: number }
  | { type: "TAKE"; actor: number; now?: number }
  | { type: "CALL"; actor: number; now?: number }
  | { type: "REPLACE"; actor: number; idx: number[]; now?: number }
  | { type: "DISCARD"; actor: number; now?: number }
  | { type: "PEEK"; actor: number; idx: number; now?: number }
  | { type: "SPY"; actor: number; owner: number; idx: number; now?: number }
  | { type: "SWAP"; actor: number; a: Pos; b: Pos; now?: number }
  | { type: "SKIP"; actor: number; now?: number }
  | { type: "DONE"; actor: number; now?: number }
  | { type: "SNAP"; actor: number; idx: number; owner?: number; give?: number; now?: number };

const fail = (msg: string): never => { throw new Error(msg); };

/** mulberry32：给定种子的确定性随机数 */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 洗好的一副牌。id 按洗好后的顺序编号，不透露点数 */
export function shuffledDeck(seed: number): Card[] {
  const vals: number[] = [];
  for (const [v, n] of Object.entries(DECK_COUNTS)) for (let i = 0; i < n; i++) vals.push(Number(v));
  const r = rng(seed);
  for (let i = vals.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [vals[i], vals[j]] = [vals[j], vals[i]];
  }
  return vals.map((v, id) => ({ id, v }));
}

export function createCB(names: string[], opts: { seed: number; rules?: Partial<CBRules>; start?: number }): CBState {
  const n = names.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) fail(`卡波需要 ${MIN_PLAYERS}–${MAX_PLAYERS} 人`);
  const rules = effectiveRules(normalizeRules(opts.rules), n);
  const s: CBState = {
    seed: opts.seed, rules, round: 0,
    players: names.map((name) => ({ name, row: [], total: 0, reset: false, ready: false, looked: [] })),
    deck: [], discard: [], start: ((opts.start ?? 0) % n + n) % n, turn: 0, phase: "LOOK",
    drawn: null, power: null, reveal: null, caller: null, snap: null,
    know: names.map(() => []), log: [], seq: 0, results: [], ranking: null,
  };
  return startRound(s, s.start);
}

function startRound(s: CBState, start: number): CBState {
  const round = s.round + 1;
  const deck = shuffledDeck((s.seed + round * 7919) >>> 0);
  const k = handSize(s.rules);
  const players = s.players.map((p) => ({ ...p, row: [] as Slot[], ready: false, looked: [] as number[] }));
  for (let i = 0; i < k; i++) for (const p of players) p.row.push({ c: deck.pop()!, up: false });
  const discard = [deck.pop()!];
  const out: CBState = {
    ...s, round, players, deck, discard, start, turn: start, phase: "LOOK",
    drawn: null, power: null, reveal: null, caller: null, snap: null,
    know: s.players.map(() => [discard[0].id]),
  };
  return event(out, { t: "round", by: start, round });
}

export type DistOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
function event(s: CBState, e: DistOmit<CBEvent, "seq">): CBState {
  const seq = s.seq + 1;
  return { ...s, seq, log: [...s.log, { ...e, seq } as CBEvent].slice(-40) };
}

const clone = (s: CBState): CBState => ({
  ...s,
  players: s.players.map((p) => ({ ...p, row: p.row.map((x) => ({ ...x })), looked: [...p.looked] })),
  deck: [...s.deck], discard: [...s.discard], know: s.know.map((k) => [...k]),
});

/** 让 who（或所有人）记住看到的牌 */
function learn(s: CBState, ids: number[], who?: number) {
  s.know = s.know.map((k, i) => (who === undefined || who === i ? [...new Set([...k, ...ids])] : k));
}

/** 抢拍期间下一位最早能行动的时间 */
export const snapGate = (s: CBState) => (s.snap && !s.snap.done ? s.snap.at + SNAP_MS : 0);

export function reduceCB(state: CBState, cmd: Command): CBState {
  const s = clone(state);
  const n = s.players.length;
  const a = cmd.actor;
  if (!Number.isInteger(a) || a < 0 || a >= n) fail("座位不对");
  const me = s.players[a];
  const now = cmd.now ?? 0;
  const myTurn = () => { if (s.turn !== a) fail("还没轮到你"); };
  const gate = () => { if (s.snap && !s.snap.done && now < s.snap.at + SNAP_MS) fail("等一下，大家正在抢拍"); };

  switch (cmd.type) {
    case "LOOK": {
      if (s.phase !== "LOOK") fail("现在不是看牌的时候");
      if (me.looked.length) fail("你已经看过了");
      const k = lookCount(s.rules);
      const idx = [...new Set(cmd.idx)];
      if (idx.length !== k || idx.some((i) => !Number.isInteger(i) || i < 0 || i >= me.row.length)) fail(`请选 ${k} 张自己的牌`);
      me.looked = idx.map((i) => me.row[i].c.id);
      learn(s, me.looked, a);
      return s;
    }
    case "READY": {
      if (s.phase === "LOOK") {
        if (!me.looked.length) fail("先选好要看的牌");
        me.ready = true;
        if (s.players.every((p) => p.ready)) {
          s.phase = "TURN";
          s.turn = s.start;
          s.players.forEach((p) => { p.ready = false; });
        }
        return s;
      }
      if (s.phase === "ROUND_END") {
        me.ready = true;
        if (s.players.every((p) => p.ready)) {
          const last = s.results[s.results.length - 1];
          return startRound(s, nextStarter(s, last));
        }
        return s;
      }
      return fail("现在不用确认");
    }
    case "DRAW":
    case "TAKE":
    case "CALL": {
      if (s.phase !== "TURN") fail("现在不能这样做");
      myTurn();
      gate();
      s.snap = null;
      if (cmd.type === "CALL") {
        if (s.caller !== null) fail("这一局已经有人喊过 Cabo 了");
        s.caller = a;
        const out = event(s, { t: "call", by: a });
        return endTurn(out, now, false);
      }
      if (cmd.type === "DRAW") {
        if (!s.deck.length) fail("牌堆空了");
        const c = s.deck.pop()!;
        s.drawn = { c, from: "deck" };
        learn(s, [c.id], a);
        s.phase = "DRAWN";
        return event(s, { t: "draw", by: a, from: "deck" });
      }
      if (!s.discard.length) fail("弃牌堆是空的");
      if (!me.row.length) fail("你没有牌可以换，只能摸牌");
      const c = s.discard.pop()!;
      s.drawn = { c, from: "discard" };
      s.phase = "DRAWN";
      return event(s, { t: "draw", by: a, from: "discard", v: c.v });
    }
    case "REPLACE": {
      if (s.phase !== "DRAWN" || !s.drawn) fail("先摸一张牌");
      myTurn();
      const idx = [...new Set(cmd.idx)].sort((x, y) => x - y);
      if (!idx.length || idx.some((i) => !Number.isInteger(i) || i < 0 || i >= me.row.length)) fail("选自己的牌来换");
      const { c, from } = s.drawn!;
      s.drawn = null;
      const up = from === "discard" && !s.rules.expert;
      const olds = idx.map((i) => me.row[i]);
      const ok = olds.every((o) => o.c.v === olds[0].c.v);
      let penalty = false;
      if (ok) {
        // 全部同点数：都进弃牌堆，新牌放在最前那张的位置
        for (const o of olds) s.discard.push(o.c);
        learn(s, olds.map((o) => o.c.id));
        me.row = me.row.filter((_, i) => !idx.includes(i));
        me.row.splice(idx[0], 0, { c, up });
      } else {
        // 不全相同：翻开的牌留在原位（专家模式扣回去），新牌放到最右边；试了 3 张以上再罚一张暗牌
        for (const o of olds) o.up = !s.rules.expert;
        learn(s, olds.map((o) => o.c.id));
        me.row.push({ c, up });
        if (idx.length >= 3 && s.deck.length) {
          me.row.push({ c: s.deck.pop()!, up: false });
          penalty = true;
        }
      }
      if (from === "discard") learn(s, [c.id]);
      const out = event(s, { t: "replace", by: a, idx, ok, out: olds.map((o) => o.c.v), v: up ? c.v : null, from, penalty });
      return endTurn(out, now, ok);
    }
    case "DISCARD": {
      if (s.phase !== "DRAWN" || !s.drawn) fail("先摸一张牌");
      myTurn();
      if (s.drawn!.from === "discard") fail("从弃牌堆拿的牌必须换进自己的牌里");
      const c = s.drawn!.c;
      s.drawn = null;
      s.discard.push(c);
      learn(s, [c.id]);
      const power = powerOf(c.v);
      const out = event(s, { t: "discard", by: a, v: c.v, power });
      if (power && canUse(out, a, power)) {
        out.phase = "POWER";
        out.power = power;
        return out;
      }
      return endTurn(out, now, true);
    }
    case "PEEK":
    case "SPY": {
      if (s.phase !== "POWER") fail("现在不能用技能");
      myTurn();
      if (cmd.type === "PEEK" ? s.power !== "peek" : s.power !== "spy") fail("这张牌不是这个技能");
      const owner = cmd.type === "PEEK" ? a : cmd.owner;
      if (cmd.type === "SPY" && (owner === a || !Number.isInteger(owner) || owner < 0 || owner >= n)) fail("选别人的一张牌");
      const slot = s.players[owner].row[cmd.idx];
      if (!slot) fail("选一张牌");
      s.reveal = { who: a, at: { owner, idx: cmd.idx }, c: slot.c };
      learn(s, [slot.c.id], a);
      s.phase = "REVEAL";
      s.power = null;
      return event(s, { t: cmd.type === "PEEK" ? "peek" : "spy", by: a, at: { owner, idx: cmd.idx } });
    }
    case "SWAP": {
      if (s.phase !== "POWER" || s.power !== "swap") fail("现在不能交换");
      myTurn();
      const { a: p, b: q } = cmd;
      const valid = (x: Pos) => x && Number.isInteger(x.owner) && x.owner >= 0 && x.owner < n && !!s.players[x.owner].row[x.idx];
      if (!valid(p) || !valid(q) || p.owner === q.owner) fail("选两名不同玩家的牌");
      if (!s.rules.swapAny && p.owner !== a && q.owner !== a) fail("要拿自己的一张牌去换");
      if (s.rules.lockCaller && s.caller !== null && s.caller !== a && (p.owner === s.caller || q.owner === s.caller)) fail("喊了 Cabo 的人的牌锁住了，不能换");
      const x = s.players[p.owner].row[p.idx];
      s.players[p.owner].row[p.idx] = s.players[q.owner].row[q.idx];
      s.players[q.owner].row[q.idx] = x;
      s.power = null;
      const out = event(s, { t: "swap", by: a, a: p, b: q });
      return endTurn(out, now, true);
    }
    case "SKIP": {
      if (s.phase !== "POWER") fail("现在不能跳过");
      myTurn();
      s.power = null;
      const out = event(s, { t: "skip", by: a });
      return endTurn(out, now, true);
    }
    case "DONE": {
      if (s.phase !== "REVEAL" || s.reveal?.who !== a) fail("现在不用确认");
      s.reveal = null;
      return endTurn(s, now, true);
    }
    case "SNAP": {
      if (!s.rules.snap) fail("这个房间没开抢拍");
      const win = s.snap;
      if (s.phase !== "TURN" || !win || win.done) return fail("现在不能抢拍");
      const owner = cmd.owner ?? a;
      const extra = s.rules.snapTwo ? 2 : 1;
      if (owner !== a) {
        // 拍别人的牌（抢拍进阶）：拍对了从自己手里挑一张塞到他那个位置
        if (!s.rules.snapOthers) fail("这个房间只能拍自己的牌");
        if (!Number.isInteger(owner) || owner < 0 || owner >= n) fail("选一张牌");
        if (s.rules.lockCaller && s.caller === owner) fail("喊了 Cabo 的人的牌锁住了，不能动");
        const other = s.players[owner];
        const slot = other.row[cmd.idx];
        if (!slot) fail("选一张牌");
        const give = cmd.give;
        if (give === undefined || !me.row[give]) fail("拍别人的牌要先选好自己补给他的那张");
        learn(s, [slot.c.id]);
        if (slot.c.v === win.v) {
          const g = me.row.splice(give!, 1)[0];
          other.row.splice(cmd.idx, 1, { c: g.c, up: false });
          s.discard.push(slot.c);
          learn(s, [g.c.id], a);
          s.snap = { ...win, done: true };
          return event(s, { t: "snap", by: a, idx: cmd.idx, owner, give: give!, v: slot.c.v, ok: true, penalty: false });
        }
        slot.up = !s.rules.expert;
        let got = 0;
        for (let k = 0; k < extra && s.deck.length; k++) { me.row.push({ c: s.deck.pop()!, up: false }); got++; }
        const out = event(s, { t: "snap", by: a, idx: cmd.idx, owner, v: slot.c.v, ok: false, penalty: got > 0, penalties: got });
        return out.deck.length ? out : endRound(out, "deck");
      }
      const slot = me.row[cmd.idx];
      if (!slot) fail("选自己的一张牌");
      learn(s, [slot.c.id]);
      if (slot.c.v === win.v) {
        me.row.splice(cmd.idx, 1);
        s.discard.push(slot.c);
        s.snap = { ...win, done: true };
        return event(s, { t: "snap", by: a, idx: cmd.idx, v: slot.c.v, ok: true, penalty: false });
      }
      // 拍错：牌已经翻开大家都看到了，留在原位明着放（专家模式扣回去），再罚暗牌（默认 1 张，开了「拍错罚 2 张」罚 2 张）
      slot.up = !s.rules.expert;
      let got = 0;
      for (let k = 0; k < extra && s.deck.length; k++) { me.row.push({ c: s.deck.pop()!, up: false }); got++; }
      const out = event(s, { t: "snap", by: a, idx: cmd.idx, v: slot.c.v, ok: false, penalty: got > 0, penalties: got });
      return out.deck.length ? out : endRound(out, "deck");
    }
  }
  return fail("未知操作");
}

/** 技能有没有可用的目标 */
function canUse(s: CBState, a: number, p: Power) {
  const mine = s.players[a].row.length > 0;
  const others = s.players.some((x, i) => i !== a && x.row.length > 0);
  if (p === "peek") return mine;
  if (p === "spy") return others;
  const open = (i: number) => s.players[i].row.length > 0 && !(s.rules.lockCaller && s.caller !== null && s.caller === i && i !== a);
  if (s.rules.swapAny) return s.players.filter((_, i) => open(i)).length >= 2;
  return mine && s.players.some((_, i) => i !== a && open(i));
}

function endTurn(s: CBState, now: number, discarded: boolean): CBState {
  s.phase = "TURN";
  s.power = null;
  s.drawn = null;
  s.reveal = null;
  const n = s.players.length;
  const top = s.discard[s.discard.length - 1];
  s.snap = s.rules.snap && discarded && top ? { v: top.v, at: now, done: false } : null;
  if (!s.deck.length) return endRound(s, "deck");
  let next = (s.turn + 1) % n;
  for (let guard = 0; guard <= n; guard++) {
    if (s.caller !== null && next === s.caller) return endRound(s, "cabo");
    // 手里一张牌都没有：还没人喊就自动喊 Cabo（民间 Kabul 规则，官方没写）
    if (!s.players[next].row.length && s.caller === null) {
      s.caller = next;
      s = event(s, { t: "call", by: next, auto: true });
      next = (next + 1) % n;
      continue;
    }
    break;
  }
  s.turn = next;
  return s;
}

const isKamikaze = (row: Slot[]) => row.length === 4 && row.map((x) => x.c.v).sort((x, y) => x - y).join() === "12,12,13,13";

function endRound(s: CBState, endedBy: "cabo" | "deck"): CBState {
  const hands = s.players.map((p) => p.row.map((x) => x.c.v));
  const sums = hands.map((h) => h.reduce((x, y) => x + y, 0));
  const kami = s.players.findIndex((p) => isKamikaze(p.row));
  let scores: number[];
  if (kami >= 0) scores = sums.map((_, i) => (i === kami ? 0 : KAMIKAZE_SCORE));
  else {
    scores = [...sums];
    const c = s.caller;
    if (c !== null) {
      const others = sums.filter((_, i) => i !== c);
      const low = Math.min(...others);
      const won = s.rules.tieLoses ? sums[c] < low : sums[c] <= low;
      scores[c] = won ? 0 : sums[c] + s.rules.penalty;
    }
  }
  const resets: number[] = [];
  s.players = s.players.map((p, i) => {
    let total = p.total + scores[i];
    let reset = p.reset;
    if (!s.rules.rounds && s.rules.target === 100 && total === 100 && !reset) { total = 50; reset = true; resets.push(i); }
    return { ...p, total, reset, ready: false, row: p.row.map((x) => ({ ...x, up: true })) };
  });
  const result: RoundResult = {
    round: s.round, endedBy, caller: s.caller, kamikaze: kami >= 0 ? kami : null,
    hands, sums, scores, resets, totals: s.players.map((p) => p.total),
  };
  s.results = [...s.results, result];
  s.snap = null;
  s.drawn = null;
  s.power = null;
  s.reveal = null;
  if (s.rules.rounds ? s.round >= s.rules.rounds : s.players.some((p) => p.total > s.rules.target)) {
    s.phase = "FINISHED";
    s.ranking = s.players.map((_, i) => i).sort((x, y) => s.players[x].total - s.players[y].total || scores[x] - scores[y] || x - y);
  } else s.phase = "ROUND_END";
  return s;
}

/** 下一局先手：本局分最低的人；平局取从本局先手起顺时针最近的 */
function nextStarter(s: CBState, r: RoundResult) {
  const n = s.players.length;
  const low = Math.min(...r.scores);
  for (let k = 0; k < n; k++) {
    const i = (s.start + k) % n;
    if (r.scores[i] === low) return i;
  }
  return s.start;
}

/* ---------------- 视图（隐藏信息只给有权看的人） ---------------- */

export interface ViewSlot { id: number; up: boolean; v: number | null }
export interface CBView {
  rules: CBRules;
  round: number;
  phase: Phase;
  turn: number;
  start: number;
  caller: number | null;
  deck: number;
  discard: number[];
  /** 弃牌堆顶那张的 id（动画用：从哪里飞过来） */
  topId: number | null;
  players: { name: string; total: number; reset: boolean; ready: boolean; looked: boolean; /** 开局已查看的牌位（公开位置，不含点数） */ openingLook?: number[]; row: ViewSlot[] }[];
  /** 摸到的牌：本人看得到点数；从弃牌堆拿的所有人都看得到 */
  drawn: { id: number; from: "deck" | "discard"; v: number | null } | null;
  power: Power | null;
  /** 正在看的牌（只发给本人） */
  reveal: { at: Pos; v: number } | null;
  /** 开局看牌时自己选的牌（确认前可见） */
  peek: { idx: number; v: number }[];
  snap: { v: number; at: number; done: boolean } | null;
  log: CBEvent[];
  results: RoundResult[];
  ranking: number[] | null;
}

export function viewForCB(s: CBState, seat: number): CBView {
  const open = s.phase === "ROUND_END" || s.phase === "FINISHED";
  const me = s.players[seat];
  return {
    rules: s.rules, round: s.round, phase: s.phase, turn: s.turn, start: s.start, caller: s.caller,
    deck: s.deck.length, discard: s.discard.slice(-6).map((c) => c.v), topId: s.discard.at(-1)?.id ?? null,
    players: s.players.map((p) => ({
      name: p.name, total: p.total, reset: p.reset, ready: p.ready, looked: p.looked.length > 0,
      openingLook: s.phase === "LOOK" ? p.row.flatMap((x, idx) => p.looked.includes(x.c.id) ? [idx] : []) : [],
      row: p.row.map((x) => ({ id: x.c.id, up: x.up, v: x.up || open ? x.c.v : null })),
    })),
    drawn: s.drawn ? { id: s.drawn.c.id, from: s.drawn.from, v: s.drawn.from === "discard" || s.turn === seat ? s.drawn.c.v : null } : null,
    power: s.power,
    reveal: s.reveal && s.reveal.who === seat ? { at: s.reveal.at, v: s.reveal.c.v } : null,
    peek: s.phase === "LOOK" && me && !me.ready ? me.row.map((x, idx) => ({ idx, v: x.c.v, id: x.c.id })).filter((x) => me.looked.includes(x.id)).map(({ idx, v }) => ({ idx, v })) : [],
    snap: s.snap,
    log: s.log,
    results: s.results,
    ranking: s.ranking,
  };
}
