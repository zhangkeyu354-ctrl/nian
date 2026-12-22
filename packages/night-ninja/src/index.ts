/**
 * 忍者之夜 Night of the Ninja（Brotherwise Games，Justin Gary 设计）规则引擎。纯函数 reduceNN(state, command)。
 * 依据：官方英文规则书（RulesPal 转录）、官方 FAQ（NightOftheNinjaFAQ.pdf 8 问）、中文版实物卡名（栢龙/繁中→简中）。
 * 规则书没写清的地方见 docs/night-ninja/RULINGS.md（NN-R 编号）。
 */

export type Side = "lotus" | "crane" | "ronin";
export interface House { side: Side; rank: number } // 浪人 rank = 0
export type Kind = "spy" | "mystic" | "trickster" | "blind" | "shinobi" | "monk" | "martyr" | "mastermind";
export type Trick = "shapeshifter" | "gravedigger" | "troublemaker" | "merchant" | "thief" | "judge";
export interface CardDef { id: number; kind: Kind; n: number; trick?: Trick }

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 11;
export const WIN_SCORE = 10;
/** 夜晚五个阶段（顺序固定） */
export const STAGES: Kind[] = ["spy", "mystic", "trickster", "blind", "shinobi"];
export const KIND_NAME: Record<Kind, string> = {
  spy: "密探",
  mystic: "隐士",
  trickster: "骗徒",
  blind: "盲眼刺客",
  shinobi: "上忍",
  monk: "还施僧",
  martyr: "殉道者",
  mastermind: "首脑",
};
export const TRICKS: Trick[] = ["shapeshifter", "gravedigger", "troublemaker", "merchant", "thief", "judge"];
export const TRICK_NAME: Record<Trick, string> = {
  shapeshifter: "百变者",
  gravedigger: "掘墓人",
  troublemaker: "捣蛋鬼",
  merchant: "灵魂商贩",
  thief: "窃贼",
  judge: "裁判",
};
export const SIDE_NAME: Record<Side, string> = { lotus: "莲花", crane: "仙鹤", ronin: "浪人" };
export const houseName = (h: House) => (h.side === "ronin" ? "浪人" : `${SIDE_NAME[h.side]} ${h.rank}`);

const defs: CardDef[] = [];
for (const kind of STAGES)
  for (let n = 1; n <= 6; n++) defs.push({ id: defs.length, kind, n, ...(kind === "trickster" ? { trick: TRICKS[n - 1] } : {}) });
for (const kind of ["monk", "martyr", "mastermind"] as Kind[]) defs.push({ id: defs.length, kind, n: 0 });
export const CARDS: readonly CardDef[] = defs;
export const cardName = (id: number) => {
  const c = CARDS[id];
  return c.trick ? TRICK_NAME[c.trick] : KIND_NAME[c.kind];
};
export const CARD_TEXT: Record<string, string> = {
  spy: "查看另一名玩家的流派牌。",
  mystic: "查看另一名玩家的流派牌，并随机查看他一张未打出的忍者牌。",
  shapeshifter: "查看任意两名玩家的流派牌，可以秘密交换这两张牌（被换的人不能再看自己的牌）。",
  gravedigger: "查看弃牌堆顶的 2 张牌，拿走其中 1 张。可以立刻打出，或留到它的阶段再打。",
  troublemaker: "查看另一名玩家的流派牌，可以把它翻开公开。",
  merchant: "查看另一名玩家的 1 枚荣誉标记或流派牌；然后可以用你的 1 枚标记换他的 1 枚。",
  thief: "公开你的流派牌，从一名标记比你多的玩家那里拿走 1 枚荣誉标记。",
  judge: "公开你的流派牌，击杀一名玩家。还施僧和殉道者对裁判无效。",
  blind: "击杀一名玩家（事先不能看）。",
  shinobi: "查看一名玩家的流派牌，然后可以击杀他。",
  monk: "反应：盲眼刺客或上忍要击杀你时打出，改为击杀那名刺客。",
  martyr: "反应：盲眼刺客或上忍击杀你时打出，你仍然死亡，但获得 1 枚荣誉标记。",
  mastermind: "揭示：如果你活到流派揭晓，你的流派直接获胜；浪人打出则本轮没有流派获胜。",
};
export const cardText = (id: number) => CARD_TEXT[CARDS[id].trick ?? CARDS[id].kind];

/** 35 枚荣誉标记：14×2、14×3、7×4 */
export const TOKENS: number[] = [...Array(14).fill(2), ...Array(14).fill(3), ...Array(7).fill(4)];

export function housesFor(n: number): House[] {
  const k = Math.floor(n / 2);
  const out: House[] = [];
  for (let r = 1; r <= k; r++) out.push({ side: "lotus", rank: r }, { side: "crane", rank: r });
  if (n % 2) out.push({ side: "ronin", rank: 0 });
  return out;
}

/* ---------------- 状态 ---------------- */
/** 情报附带的结构化内容，只发给本人，供「翻牌给你看」的画面使用 */
export interface NoteInfo { why: string; to: number; house?: House; card?: number | null; token?: number; got?: number }
export interface Note { round: number; text: string; info?: NoteInfo }
export interface PlayerState {
  name: string;
  house: House;
  /** 自己最后一次看到的自己的流派（被百变者换过后可能过时） */
  knownHouse: House;
  hand: number[];
  alive: boolean;
  /** 流派牌已公开 */
  revealed: boolean;
  tokens: number[];
  /** 本轮已公开打出的牌 */
  played: number[];
  notes: Note[];
  /** 本轮我知道的别人的流派（座位 → 流派） */
  seen: Record<number, House>;
  /** 本轮被百变者选中过、自己还没再看过：流派可能已被换 */
  doubt?: boolean;
}
export type Pending =
  | { type: "TARGET"; seat: number; card: number }
  | { type: "SHAPESHIFT"; seat: number; card: number; a: number; b: number }
  | { type: "DIG"; seat: number; card: number; options: number[] }
  | { type: "DIG_PLAY"; seat: number; card: number; got: number }
  | { type: "TROUBLE"; seat: number; card: number; target: number }
  | { type: "MERCHANT_LOOK"; seat: number; card: number; target: number }
  | { type: "MERCHANT_SWAP"; seat: number; card: number; target: number; seenIdx: number | null }
  | { type: "SHINOBI"; seat: number; card: number; target: number }
  | { type: "REACT"; seat: number; attacker: number; card: number };
export interface RoundResult {
  winner: Side | "none" | "tie";
  mastermind: number | null;
  gainers: number[];
  houses: House[];
  alive: boolean[];
}
export type Phase = "DRAFT" | "NIGHT" | "ROUND_END" | "FINISHED";
/** 公开事件的结构化内容（与同一条文字说的完全一样，不含任何隐藏信息），供演出使用 */
export type NNEvent =
  | { t: "round" }
  | { t: "nightfall" }
  | { t: "play"; seat: number; card: number; dug?: boolean }
  | { t: "look"; seat: number; to: number[]; card: number; what: "house" | "token" }
  | { t: "aim"; seat: number; to: number; card: number }
  | { t: "spare"; seat: number; to: number }
  | { t: "reveal"; seat: number; house: House }
  | { t: "kill"; seat: number; by: number; card: number; how: "judge" | "blind" | "shinobi" | "monk" }
  | { t: "steal"; seat: number; to: number }
  | { t: "trade"; seat: number; to: number }
  | { t: "dig"; seat: number }
  | { t: "fizzle"; seat: number; card: number }
  | { t: "result" };
export interface LogEntry { round: number; text: string; seat?: number; kind?: "kill" | "reveal" | "play" | "info" | "token"; ev?: NNEvent }
export interface NNState {
  seed: number;
  rng: number;
  round: number;
  phase: Phase;
  players: PlayerState[];
  /** 轮抽：每人当前手上的 3/2 张，pick[seat] = 已选卡（本步） */
  draft: { step: 1 | 2; offers: number[][]; picked: (number | null)[] } | null;
  /** 夜晚：当前阶段 0..4；decided[seat] = 本阶段决定亮出的牌（null=未决定） */
  night: { stage: number; decided: (number[] | null)[]; queue: { seat: number; card: number }[]; pending: Pending | null } | null;
  discard: number[];
  bag: number[];
  log: LogEntry[];
  result: RoundResult | null;
  /** 回合结束：谁已经点了继续 */
  ack: boolean[];
  winners: number[];
  /** 整局统计（结算画面用） */
  stats?: { kills: number[]; survived: number[]; houseWins: number[]; plays: number[] };
  history?: { round: number; winner: RoundResult["winner"]; gainers: number[]; dead: number[] }[];
}

export type Command =
  | { type: "DRAFT_PICK"; actor: number; card: number }
  | { type: "DECIDE"; actor: number; cards: number[] }
  | { type: "TARGET"; actor: number; target: number; target2?: number }
  | { type: "CHOOSE"; actor: number; choice: string; index?: number; give?: number; take?: number }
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
const log = (s: NNState, text: string, extra: Omit<LogEntry, "round" | "text"> = {}) => s.log.push({ round: s.round, text, ...extra });
const nm = (s: NNState, i: number) => `${i + 1}号 ${s.players[i].name}`;
const note = (s: NNState, seat: number, text: string, info?: NoteInfo) => s.players[seat].notes.push({ round: s.round, text, ...(info ? { info } : {}) });
const score = (p: PlayerState) => p.tokens.reduce((a, b) => a + b, 0);
export const scoreOf = score;

export function createNN(names: string[], opts: { seed: number }): NNState {
  ensure(names.length >= MIN_PLAYERS && names.length <= MAX_PLAYERS, `人数须为 ${MIN_PLAYERS}–${MAX_PLAYERS}`);
  const s: NNState = {
    seed: opts.seed >>> 0,
    rng: opts.seed >>> 0,
    round: 0,
    phase: "DRAFT",
    players: names.map((name) => ({ name, house: { side: "ronin", rank: 0 }, knownHouse: { side: "ronin", rank: 0 }, hand: [], alive: true, revealed: false, tokens: [], played: [], notes: [], seen: {} })),
    draft: null,
    night: null,
    discard: [],
    bag: [],
    log: [],
    result: null,
    ack: names.map(() => false),
    winners: [],
    stats: { kills: names.map(() => 0), survived: names.map(() => 0), houseWins: names.map(() => 0), plays: names.map(() => 0) },
    history: [],
  };
  s.bag = shuffle(s, [...TOKENS]);
  startRound(s);
  return s;
}

function startRound(s: NNState) {
  s.round++;
  s.phase = "DRAFT";
  s.result = null;
  s.discard = [];
  s.ack = s.players.map(() => false);
  const houses = shuffle(s, housesFor(s.players.length));
  const deck = shuffle(s, CARDS.map((c) => c.id));
  s.players.forEach((p, i) => {
    p.house = houses[i];
    p.knownHouse = { ...houses[i] };
    p.hand = [];
    p.alive = true;
    p.revealed = false;
    p.played = [];
    p.seen = {};
    p.doubt = false;
    note(s, i, `第 ${s.round} 轮：你的流派是「${houseName(houses[i])}」。`);
  });
  s.draft = { step: 1, offers: s.players.map((_, i) => deck.slice(i * 3, i * 3 + 3)), picked: s.players.map(() => null) };
  s.night = null;
  log(s, `第 ${s.round} 轮开始：发流派牌，轮抽忍者牌。`, { ev: { t: "round" } });
}

function finishDraftStep(s: NNState) {
  const d = s.draft!;
  const n = s.players.length;
  d.offers.forEach((offer, i) => {
    const c = d.picked[i]!;
    s.players[i].hand.push(c);
    d.offers[i] = offer.filter((x) => x !== c);
  });
  if (d.step === 1) {
    // 剩下两张传给左手边（下一座位）
    const next = d.offers.map((_, i) => d.offers[(i - 1 + n) % n]);
    d.offers = next;
    d.step = 2;
    d.picked = s.players.map(() => null);
  } else {
    d.offers.forEach((o) => s.discard.push(...o));
    s.draft = null;
    s.phase = "NIGHT";
    s.night = { stage: 0, decided: [], queue: [], pending: null };
    log(s, "轮抽结束，夜幕降临。", { ev: { t: "nightfall" } });
    openStage(s);
  }
}

/** 某座位此刻在本阶段可以亮出的牌 */
export function stageCards(s: NNState, seat: number) {
  const nt = s.night;
  if (!nt || s.phase !== "NIGHT") return [];
  const p = s.players[seat];
  if (!p.alive) return [];
  return p.hand.filter((c) => CARDS[c].kind === STAGES[nt.stage]);
}

function openStage(s: NNState) {
  const nt = s.night!;
  for (;;) {
    if (nt.stage >= STAGES.length) return houseReveal(s);
    nt.decided = s.players.map((_, i) => (stageCards(s, i).length ? null : []));
    nt.queue = [];
    nt.pending = null;
    if (nt.decided.some((d) => d === null)) return;
    nt.stage++;
  }
}

function afterDecide(s: NNState) {
  const nt = s.night!;
  if (nt.decided.some((d) => d === null)) return;
  const q: { seat: number; card: number }[] = [];
  nt.decided.forEach((cards, seat) => cards!.forEach((card) => q.push({ seat, card })));
  q.sort((a, b) => CARDS[a.card].n - CARDS[b.card].n);
  if (!q.length) log(s, `${KIND_NAME[STAGES[nt.stage]]}阶段：没有人亮牌。`);
  for (const { seat, card } of q) {
    const p = s.players[seat];
    p.hand = p.hand.filter((c) => c !== card);
    p.played.push(card);
    log(s, `${nm(s, seat)} 亮出【${cardName(card)}${CARDS[card].n ? " " + CARDS[card].n : ""}】`, { seat, kind: "play", ev: { t: "play", seat, card } });
  }
  // 跳过的牌本轮作废（仍留在手里，不能再打）
  nt.queue = q;
  advance(s);
}

/** 处理结算队列，直到需要有人做选择或阶段结束 */
function advance(s: NNState) {
  const nt = s.night!;
  while (!nt.pending) {
    const next = nt.queue.shift();
    if (!next) {
      nt.stage++;
      return openStage(s);
    }
    const { seat, card } = next;
    if (!s.players[seat].alive) {
      log(s, `${nm(s, seat)} 已经死亡，【${cardName(card)}】失效。`, { seat, ev: { t: "fizzle", seat, card } });
      s.discard.push(card);
      continue;
    }
    begin(s, seat, card);
  }
}

function begin(s: NNState, seat: number, card: number) {
  const nt = s.night!;
  const c = CARDS[card];
  if (c.trick === "gravedigger") {
    const options = s.discard.slice(-2).reverse();
    if (!options.length) {
      log(s, `${nm(s, seat)} 的掘墓人：弃牌堆是空的。`, { seat, ev: { t: "fizzle", seat, card } });
      return done(s, card);
    }
    nt.pending = { type: "DIG", seat, card, options };
    return;
  }
  if (c.trick === "thief") {
    const p = s.players[seat];
    p.revealed = true;
    p.knownHouse = { ...p.house };
    log(s, `${nm(s, seat)}（窃贼）公开流派：${houseName(p.house)}`, { seat, kind: "reveal", ev: { t: "reveal", seat, house: { ...p.house } } });
    if (!thiefTargets(s, seat).length) {
      log(s, `没有人的荣誉标记比 ${nm(s, seat)} 多，窃贼没有拿到标记。`, { seat, ev: { t: "fizzle", seat, card } });
      return done(s, card);
    }
  }
  if (c.trick === "judge") {
    const p = s.players[seat];
    p.revealed = true;
    p.knownHouse = { ...p.house };
    log(s, `${nm(s, seat)}（裁判）公开流派：${houseName(p.house)}`, { seat, kind: "reveal", ev: { t: "reveal", seat, house: { ...p.house } } });
  }
  if (!targetsFor(s, seat, card).length) {
    log(s, `${nm(s, seat)} 的【${cardName(card)}】没有可选目标。`, { seat, ev: { t: "fizzle", seat, card } });
    return done(s, card);
  }
  nt.pending = { type: "TARGET", seat, card };
}

function done(s: NNState, card: number) {
  s.discard.push(card);
  s.night!.pending = null;
}

export function thiefTargets(s: NNState, seat: number) {
  const mine = s.players[seat].tokens.length;
  return s.players.map((p, i) => i).filter((i) => i !== seat && s.players[i].tokens.length > mine);
}
/** 某张牌可选的目标座位 */
export function targetsFor(s: NNState, seat: number, card: number): number[] {
  const c = CARDS[card];
  const others = s.players.map((_, i) => i).filter((i) => i !== seat);
  const kills = others.filter((i) => s.players[i].alive);
  switch (c.trick ?? c.kind) {
    case "blind":
    case "shinobi":
    case "judge":
      return kills;
    case "thief":
      return thiefTargets(s, seat);
    case "shapeshifter":
      return s.players.map((_, i) => i);
    default:
      return others;
  }
}

function see(s: NNState, viewer: number, target: number, why: string) {
  const h = s.players[target].house;
  s.players[viewer].seen[target] = { ...h };
  if (viewer === target) {
    s.players[viewer].knownHouse = { ...h };
    s.players[viewer].doubt = false;
  }
  note(s, viewer, `${why}：${target === viewer ? "你自己" : nm(s, target)} 是「${houseName(h)}」。`, { why, to: target, house: { ...h } });
}

function kill(s: NNState, victim: number, by: number, how: string, card: number) {
  const v = s.players[victim];
  if (s.stats) s.stats.kills[by]++;
  v.alive = false;
  log(s, `☠ ${nm(s, victim)} 被${how}击杀（${nm(s, by)}）。`, { seat: victim, kind: "kill", ev: { t: "kill", seat: victim, by, card, how: CARDS[card].trick === "judge" ? "judge" : (CARDS[card].kind as "blind" | "shinobi" | "monk") } });
  // 死者尚未结算的牌全部失效（advance 中处理）
}

function drawToken(s: NNState, seat: number, why: string) {
  const t = s.bag.pop();
  if (t === undefined) {
    log(s, `${nm(s, seat)} 应得一枚荣誉标记，但标记已经抽完了。`, { seat });
    return;
  }
  s.players[seat].tokens.push(t);
  note(s, seat, `${why}：你抽到一枚 ${t} 分的荣誉标记。`, { why, to: seat, token: t });
}

/** 击杀尝试（盲眼刺客/上忍）：目标手里有还施僧或殉道者就让他选择 */
function attempt(s: NNState, attacker: number, target: number, card: number) {
  const nt = s.night!;
  // 不论手里有没有反应牌都让目标确认一次，避免别人从「有没有停顿」看出他有还施僧/殉道者
  nt.pending = { type: "REACT", seat: target, attacker, card };
}

export function reduceNN(prev: NNState, cmd: Command): NNState {
  const s = structuredClone(prev);
  const a = cmd.actor;
  ensure(Number.isInteger(a) && a >= 0 && a < s.players.length, "座位无效");
  if (cmd.type === "DRAFT_PICK") {
    ensure(s.phase === "DRAFT" && s.draft, "现在不是轮抽");
    ensure(s.draft.picked[a] === null, "你已经选好了");
    ensure(s.draft.offers[a].includes(cmd.card), "这张牌不在你手里");
    s.draft.picked[a] = cmd.card;
    if (s.draft.picked.every((x) => x !== null)) finishDraftStep(s);
    return s;
  }
  if (cmd.type === "ACK") {
    ensure(s.phase === "ROUND_END", "本轮还没结束");
    s.ack[a] = true;
    if (s.ack.every(Boolean)) startRound(s);
    return s;
  }
  ensure(s.phase === "NIGHT" && s.night, "现在不是夜晚");
  const nt = s.night;
  if (cmd.type === "DECIDE") {
    ensure(!nt.pending && nt.queue.length === 0 && nt.decided[a] === null, "现在不需要你决定");
    const ok = stageCards(s, a);
    ensure(Array.isArray(cmd.cards) && cmd.cards.every((c) => ok.includes(c)) && new Set(cmd.cards).size === cmd.cards.length, "不能亮出这张牌");
    nt.decided[a] = [...cmd.cards];
    afterDecide(s);
    return s;
  }
  const pd = nt.pending;
  ensure(pd && pd.seat === a, "现在不是你的操作");
  if (cmd.type === "TARGET") {
    ensure(pd.type === "TARGET", "现在不用选目标");
    const card = pd.card;
    const c = CARDS[card];
    const legal = targetsFor(s, a, card);
    ensure(legal.includes(cmd.target), "不能选这名玩家");
    const t = cmd.target;
    switch (c.trick ?? c.kind) {
      case "spy":
        log(s, `${nm(s, a)} 的密探查看了 ${nm(s, t)} 的流派牌。`, { seat: a, kind: "info", ev: { t: "look", seat: a, to: [t], card, what: "house" } });
        see(s, a, t, "密探");
        done(s, card);
        break;
      case "mystic": {
        log(s, `${nm(s, a)} 的隐士查看了 ${nm(s, t)} 的流派牌和一张手牌。`, { seat: a, kind: "info", ev: { t: "look", seat: a, to: [t], card, what: "house" } });
        see(s, a, t, "隐士");
        const h = s.players[t].hand;
        if (h.length) {
          const pick = h[randInt(s, h.length)];
          note(s, a, `隐士：${nm(s, t)} 手里有一张【${cardName(pick)}${CARDS[pick].n ? " " + CARDS[pick].n : ""}】。`, { why: "隐士", to: t, card: pick });
        } else note(s, a, `隐士：${nm(s, t)} 手里已经没有未打出的忍者牌。`, { why: "隐士", to: t, card: null });
        done(s, card);
        break;
      }
      case "shapeshifter": {
        const t2 = cmd.target2;
        ensure(typeof t2 === "number" && legal.includes(t2) && t2 !== t, "请选两名不同的玩家");
        log(s, `${nm(s, a)} 的百变者查看了 ${nm(s, t)} 和 ${nm(s, t2)} 的流派牌。`, { seat: a, kind: "info", ev: { t: "look", seat: a, to: [t, t2], card, what: "house" } });
        see(s, a, t, "百变者");
        see(s, a, t2, "百变者");
        for (const x of [t, t2]) if (x !== a) s.players[x].doubt = true;
        nt.pending = { type: "SHAPESHIFT", seat: a, card, a: t, b: t2 };
        break;
      }
      case "troublemaker":
        log(s, `${nm(s, a)} 的捣蛋鬼查看了 ${nm(s, t)} 的流派牌。`, { seat: a, kind: "info", ev: { t: "look", seat: a, to: [t], card, what: "house" } });
        see(s, a, t, "捣蛋鬼");
        nt.pending = { type: "TROUBLE", seat: a, card, target: t };
        break;
      case "merchant":
        nt.pending = { type: "MERCHANT_LOOK", seat: a, card, target: t };
        break;
      case "thief": {
        const tp = s.players[t];
        const idx = randInt(s, tp.tokens.length);
        const [tok] = tp.tokens.splice(idx, 1);
        s.players[a].tokens.push(tok);
        log(s, `${nm(s, a)} 的窃贼从 ${nm(s, t)} 那里拿走了 1 枚荣誉标记。`, { seat: a, kind: "token", ev: { t: "steal", seat: a, to: t } });
        note(s, a, `窃贼：你从 ${nm(s, t)} 那里拿到一枚 ${tok} 分的标记。`, { why: "窃贼", to: a, token: tok });
        note(s, t, `窃贼 ${nm(s, a)} 拿走了你一枚 ${tok} 分的标记。`);
        done(s, card);
        break;
      }
      case "judge":
        kill(s, t, a, "裁判", card);
        done(s, card);
        break;
      case "blind":
        log(s, `${nm(s, a)} 的盲眼刺客瞄准了 ${nm(s, t)}。`, { seat: a, ev: { t: "aim", seat: a, to: t, card } });
        attempt(s, a, t, card);
        break;
      case "shinobi":
        log(s, `${nm(s, a)} 的上忍查看了 ${nm(s, t)} 的流派牌。`, { seat: a, kind: "info", ev: { t: "look", seat: a, to: [t], card, what: "house" } });
        see(s, a, t, "上忍");
        nt.pending = { type: "SHINOBI", seat: a, card, target: t };
        break;
      default:
        throw Error("这张牌不用选目标");
    }
    if (!nt.pending) advance(s);
    return s;
  }
  // CHOOSE
  const ch = cmd.choice;
  switch (pd.type) {
    case "TARGET": {
      ensure(ch === "forfeit", "请选目标");
      log(s, `${nm(s, a)} 的【${cardName(pd.card)}】没有发动。`, { seat: a, ev: { t: "fizzle", seat: a, card: pd.card } });
      done(s, pd.card);
      break;
    }
    case "SHAPESHIFT": {
      ensure(ch === "swap" || ch === "keep", "选择无效");
      if (ch === "swap") {
        const A = s.players[pd.a], B = s.players[pd.b];
        [A.house, B.house] = [B.house, A.house];
        // 已经翻开的牌换过去仍是翻开的（实物上大家都看得到）
        [A.revealed, B.revealed] = [B.revealed, A.revealed];
        s.players[a].seen[pd.a] = { ...A.house };
        s.players[a].seen[pd.b] = { ...B.house };
        if (pd.a === a) s.players[a].knownHouse = { ...A.house };
        if (pd.b === a) s.players[a].knownHouse = { ...B.house };
        note(s, a, `百变者：你交换了 ${nm(s, pd.a)} 和 ${nm(s, pd.b)} 的流派牌。`);
      } else note(s, a, `百变者：你没有交换。`);
      done(s, pd.card);
      break;
    }
    case "TROUBLE": {
      ensure(ch === "reveal" || ch === "keep", "选择无效");
      if (ch === "reveal") {
        const t = s.players[pd.target];
        t.revealed = true;
        t.knownHouse = { ...t.house };
        log(s, `${nm(s, a)} 的捣蛋鬼公开了 ${nm(s, pd.target)} 的流派：${houseName(t.house)}`, { seat: pd.target, kind: "reveal", ev: { t: "reveal", seat: pd.target, house: { ...t.house } } });
      }
      done(s, pd.card);
      break;
    }
    case "MERCHANT_LOOK": {
      const t = s.players[pd.target];
      ensure(ch === "house" || (ch === "token" && t.tokens.length > 0), "选择无效");
      let seenIdx: number | null = null;
      if (ch === "house") {
        log(s, `${nm(s, a)} 的灵魂商贩查看了 ${nm(s, pd.target)} 的流派牌。`, { seat: a, kind: "info", ev: { t: "look", seat: a, to: [pd.target], card: pd.card, what: "house" } });
        see(s, a, pd.target, "灵魂商贩");
      } else {
        seenIdx = randInt(s, t.tokens.length);
        log(s, `${nm(s, a)} 的灵魂商贩查看了 ${nm(s, pd.target)} 的一枚荣誉标记。`, { seat: a, kind: "info", ev: { t: "look", seat: a, to: [pd.target], card: pd.card, what: "token" } });
        note(s, a, `灵魂商贩：${nm(s, pd.target)} 的第 ${seenIdx + 1} 枚标记是 ${t.tokens[seenIdx]} 分。`, { why: "灵魂商贩", to: pd.target, token: t.tokens[seenIdx] });
      }
      if (!s.players[a].tokens.length || !t.tokens.length) {
        done(s, pd.card);
        break;
      }
      nt.pending = { type: "MERCHANT_SWAP", seat: a, card: pd.card, target: pd.target, seenIdx };
      break;
    }
    case "MERCHANT_SWAP": {
      ensure(ch === "swap" || ch === "keep", "选择无效");
      if (ch === "swap") {
        const me = s.players[a], t = s.players[pd.target];
        ensure(Number.isInteger(cmd.give) && cmd.give! >= 0 && cmd.give! < me.tokens.length, "请选你要给出的标记");
        ensure(Number.isInteger(cmd.take) && cmd.take! >= 0 && cmd.take! < t.tokens.length, "请选你要拿的标记");
        const g = me.tokens[cmd.give!], k = t.tokens[cmd.take!];
        me.tokens[cmd.give!] = k;
        t.tokens[cmd.take!] = g;
        log(s, `${nm(s, a)} 的灵魂商贩和 ${nm(s, pd.target)} 交换了 1 枚荣誉标记。`, { seat: a, kind: "token", ev: { t: "trade", seat: a, to: pd.target } });
        note(s, a, `灵魂商贩：你给出 ${g} 分，换回 ${k} 分。`);
        note(s, pd.target, `灵魂商贩 ${nm(s, a)} 用一枚 ${g} 分换走了你一枚 ${k} 分的标记。`);
      }
      done(s, pd.card);
      break;
    }
    case "DIG": {
      ensure(typeof cmd.index === "number" && pd.options[cmd.index] !== undefined, "请选一张牌");
      const got = pd.options[cmd.index];
      s.discard = s.discard.filter((c) => c !== got);
      log(s, `${nm(s, a)} 的掘墓人从弃牌堆拿走了一张牌。`, { seat: a, ev: { t: "dig", seat: a } });
      note(s, a, `掘墓人：你拿到【${cardName(got)}${CARDS[got].n ? " " + CARDS[got].n : ""}】。`, { why: "掘墓人", to: a, got });
      const k = CARDS[got].kind;
      if (k === "monk" || k === "martyr" || k === "mastermind") {
        s.players[a].hand.push(got);
        done(s, pd.card);
      } else nt.pending = { type: "DIG_PLAY", seat: a, card: pd.card, got };
      break;
    }
    case "DIG_PLAY": {
      ensure(ch === "now" || ch === "keep", "选择无效");
      s.discard.push(pd.card);
      nt.pending = null;
      if (ch === "keep") s.players[a].hand.push(pd.got);
      else {
        s.players[a].played.push(pd.got);
        log(s, `${nm(s, a)} 立刻亮出掘到的【${cardName(pd.got)}${CARDS[pd.got].n ? " " + CARDS[pd.got].n : ""}】`, { seat: a, kind: "play", ev: { t: "play", seat: a, card: pd.got, dug: true } });
        begin(s, a, pd.got);
      }
      break;
    }
    case "SHINOBI": {
      ensure(ch === "kill" || ch === "spare", "选择无效");
      if (ch === "kill") attempt(s, a, pd.target, pd.card);
      else {
        log(s, `${nm(s, a)} 的上忍放过了 ${nm(s, pd.target)}。`, { seat: a, ev: { t: "spare", seat: a, to: pd.target } });
        done(s, pd.card);
      }
      break;
    }
    case "REACT": {
      const me = s.players[a];
      const monk = me.hand.find((c) => CARDS[c].kind === "monk");
      const martyr = me.hand.find((c) => CARDS[c].kind === "martyr");
      ensure(ch === "none" || (ch === "monk" && monk !== undefined) || (ch === "martyr" && martyr !== undefined), "选择无效");
      if (ch === "monk") {
        me.hand = me.hand.filter((c) => c !== monk);
        me.played.push(monk!);
        s.discard.push(monk!);
        log(s, `${nm(s, a)} 亮出【还施僧】！`, { seat: a, kind: "play", ev: { t: "play", seat: a, card: monk! } });
        kill(s, pd.attacker, a, "还施僧反", monk!);
      } else {
        if (ch === "martyr") {
          me.hand = me.hand.filter((c) => c !== martyr);
          me.played.push(martyr!);
          s.discard.push(martyr!);
          log(s, `${nm(s, a)} 亮出【殉道者】，获得 1 枚荣誉标记。`, { seat: a, kind: "play", ev: { t: "play", seat: a, card: martyr! } });
          drawToken(s, a, "殉道者");
        }
        kill(s, a, pd.attacker, cardName(pd.card), pd.card);
      }
      done(s, pd.card);
      break;
    }
    default:
      throw Error("现在不用做这个选择");
  }
  if (!nt.pending) advance(s);
  return s;
}

function houseReveal(s: NNState) {
  s.night = null;
  const alive = s.players.map((p) => p.alive);
  const mm = s.players.findIndex((p) => p.alive && p.hand.some((c) => CARDS[c].kind === "mastermind"));
  let winner: RoundResult["winner"];
  if (mm >= 0) {
    const p = s.players[mm];
    p.played.push(p.hand.find((c) => CARDS[c].kind === "mastermind")!);
    p.hand = p.hand.filter((c) => CARDS[c].kind !== "mastermind");
    winner = p.house.side === "ronin" ? "none" : p.house.side;
    log(s, `${nm(s, mm)} 活到了最后，亮出【首脑】！`, { seat: mm, kind: "play", ev: { t: "play", seat: mm, card: p.played[p.played.length - 1] } });
  } else {
    const ranks = (side: Side) => s.players.filter((p) => p.alive && p.house.side === side).map((p) => p.house.rank).sort((x, y) => x - y);
    const L = ranks("lotus"), C = ranks("crane");
    winner = "tie";
    for (let i = 0; i < Math.max(L.length, C.length); i++) {
      if (L[i] === undefined) { winner = "crane"; break; }
      if (C[i] === undefined) { winner = "lotus"; break; }
      if (L[i] !== C[i]) { winner = L[i] < C[i] ? "lotus" : "crane"; break; }
    }
  }
  s.players.forEach((p) => {
    if (p.alive) {
      p.revealed = true;
      p.knownHouse = { ...p.house };
    }
  });
  const gainers: number[] = [];
  if (winner === "lotus" || winner === "crane") s.players.forEach((p, i) => p.house.side === winner && gainers.push(i));
  if (winner === "tie") s.players.forEach((p, i) => p.alive && gainers.push(i));
  s.players.forEach((p, i) => p.house.side === "ronin" && p.alive && !gainers.includes(i) && gainers.push(i));
  // 袋子不够时随机顺序，避免座位先后占优
  const order = shuffle(s, [...gainers]);
  for (const i of order) drawToken(s, i, "流派揭晓");
  if (s.stats) {
    s.players.forEach((p, i) => {
      if (p.alive) s.stats!.survived[i]++;
      if ((winner === "lotus" || winner === "crane") && p.house.side === winner) s.stats!.houseWins[i]++;
      s.stats!.plays[i] += p.played.length;
    });
  }
  s.history?.push({ round: s.round, winner, gainers: [...gainers], dead: s.players.map((p, i) => i).filter((i) => !s.players[i].alive) });
  s.result = { winner, mastermind: mm >= 0 ? mm : null, gainers, houses: s.players.map((p) => ({ ...p.house })), alive };
  log(
    s,
    winner === "tie" ? "两派平手：所有存活者各得 1 枚标记。" : winner === "none" ? "浪人首脑：本轮没有流派获胜。" : `${SIDE_NAME[winner]}派获胜！全派（包括阵亡者）各得 1 枚标记。`,
    { kind: "token", ev: { t: "result" } },
  );
  const top = Math.max(...s.players.map(score));
  if (top >= WIN_SCORE || !s.bag.length) {
    s.winners = s.players.map((p, i) => i).filter((i) => score(s.players[i]) === top);
    s.phase = "FINISHED";
    log(s, `游戏结束：${s.winners.map((i) => nm(s, i)).join("、")} 获胜！`);
  } else s.phase = "ROUND_END";
}

/** 超时：替没有操作的人做默认选择 */
export function timeoutNN(prev: NNState): NNState {
  let s = prev;
  if (s.phase === "DRAFT" && s.draft) {
    for (let i = 0; i < s.players.length; i++)
      if (s.phase === "DRAFT" && s.draft && s.draft.picked[i] === null) {
        const o = s.draft.offers[i];
        s = reduceNN(s, { type: "DRAFT_PICK", actor: i, card: o[0] });
      }
    return s;
  }
  if (s.phase === "ROUND_END") {
    for (let i = 0; i < s.players.length; i++) if (s.phase === "ROUND_END" && !s.ack[i]) s = reduceNN(s, { type: "ACK", actor: i });
    return s;
  }
  if (s.phase !== "NIGHT" || !s.night) return s;
  const pd = s.night.pending;
  if (!pd) {
    for (let i = 0; i < s.players.length; i++) if (s.night && !s.night.pending && s.night.decided[i] === null) s = reduceNN(s, { type: "DECIDE", actor: i, cards: [] });
    return s;
  }
  return reduceNN(s, defaultChoice(s, pd));
}

/** 超时默认：放弃效果 */
function defaultChoice(s: NNState, pd: Pending): Command {
  const actor = pd.seat;
  switch (pd.type) {
    case "TARGET": {
      // 放弃：直接作废这张牌
      return { type: "CHOOSE", actor, choice: "forfeit" };
    }
    case "SHAPESHIFT":
    case "TROUBLE":
    case "MERCHANT_SWAP":
      return { type: "CHOOSE", actor, choice: "keep" };
    case "MERCHANT_LOOK":
      return { type: "CHOOSE", actor, choice: "house" };
    case "DIG":
      return { type: "CHOOSE", actor, choice: "pick", index: 0 };
    case "DIG_PLAY":
      return { type: "CHOOSE", actor, choice: "keep" };
    case "SHINOBI":
      return { type: "CHOOSE", actor, choice: "spare" };
    case "REACT":
      return { type: "CHOOSE", actor, choice: "none" };
  }
}

/* ---------------- 视角（隐藏信息） ---------------- */
export interface NNView {
  me: number;
  phase: Phase;
  round: number;
  stage: number | null;
  players: {
    name: string;
    alive: boolean;
    house: House | null; // 公开的流派
    tokenCount: number;
    played: number[];
    score: number | null; // 只有结束时公开
  }[];
  myHouse: House;
  myDoubt: boolean;
  /** 自己的流派牌是否可能被换过（只要被百变者选中过就提示） */
  hand: number[];
  playable: number[];
  myTokens: number[];
  offer: number[] | null;
  picked: number | null;
  draftStep: number | null;
  deciding: boolean;
  waitingDecide: boolean;
  pending: (Pending & { mine: boolean; targets?: number[]; targetTokens?: number; seenValue?: number }) | null;
  queue: { seat: number; card: number }[];
  notes: Note[];
  seen: Record<number, House>;
  discardCount: number;
  bagCount: number;
  log: LogEntry[];
  /** 公开记录总条数（log 只带最近 60 条，靠它判断哪些是新的） */
  logTotal: number;
  /** 私密情报总条数 */
  noteTotal: number;
  result: RoundResult | null;
  acked: boolean[];
  winners: number[];
  stats: NNState["stats"] | null;
  history: NonNullable<NNState["history"]>;
}

export function viewForNN(s: NNState, me: number): NNView {
  const p = s.players[me];
  const nt = s.night;
  const pd = nt?.pending ?? null;
  const mine = !!pd && pd.seat === me;
  let pending: NNView["pending"] = null;
  if (pd) {
    if (mine) {
      pending = { ...pd, mine: true };
      if (pd.type === "TARGET") pending.targets = targetsFor(s, me, pd.card);
      if (pd.type === "MERCHANT_LOOK" || pd.type === "MERCHANT_SWAP") pending.targetTokens = s.players[pd.target].tokens.length;
      if (pd.type === "MERCHANT_SWAP" && pd.seenIdx !== null) pending.seenValue = s.players[pd.target].tokens[pd.seenIdx];
    } else {
      // 别人的操作：只公开是谁、哪张牌（亮出的牌本来就公开）；反应不公开手牌
      const pub: any = { type: pd.type === "REACT" ? "REACT" : "BUSY", seat: pd.seat, card: pd.type === "REACT" ? -1 : pd.card, mine: false };
      if (pd.type === "REACT") pub.attacker = pd.attacker;
      pending = pub;
    }
  }
  const end = s.phase === "FINISHED";
  return {
    me,
    phase: s.phase,
    round: s.round,
    stage: nt ? nt.stage : null,
    players: s.players.map((q) => ({
      name: q.name,
      alive: q.alive,
      house: q.revealed || s.phase === "ROUND_END" || end ? (s.result && !q.alive && !q.revealed ? null : { ...q.house }) : null,
      tokenCount: q.tokens.length,
      played: [...q.played],
      score: end ? score(q) : null,
    })),
    myHouse: { ...p.knownHouse },
    myDoubt: !!p.doubt && !p.revealed,
    hand: [...p.hand],
    playable: nt && nt.decided[me] === null && !pd && !nt.queue.length ? stageCards(s, me) : [],
    myTokens: [...p.tokens],
    offer: s.draft ? [...s.draft.offers[me]] : null,
    picked: s.draft ? s.draft.picked[me] : null,
    draftStep: s.draft ? s.draft.step : null,
    deciding: !!nt && !pd && nt.decided[me] === null,
    waitingDecide: !!nt && !pd && nt.decided.some((d) => d === null),
    pending,
    queue: nt ? nt.queue.map((x) => ({ ...x })) : [],
    notes: p.notes.slice(-40),
    seen: { ...p.seen },
    discardCount: s.discard.length,
    bagCount: s.bag.length,
    log: s.log.slice(-60),
    logTotal: s.log.length,
    noteTotal: p.notes.length,
    result: s.result ? { ...s.result, houses: s.result.houses.map((h, i) => (s.players[i].alive || s.players[i].revealed || end ? h : ({ side: "ronin", rank: -1 } as House))) } : null,
    acked: [...s.ack],
    winners: [...s.winners],
    stats: s.phase === "FINISHED" && s.stats ? structuredClone(s.stats) : null,
    history: structuredClone(s.history ?? []),
  };
}

export function assertInvariants(s: NNState) {
  const all = [...s.players.flatMap((p) => p.hand), ...s.discard, ...(s.draft ? s.draft.offers.flat() : [])];
  ensure(new Set(all).size === all.length, "牌重复了");
  const toks = s.players.reduce((n, p) => n + p.tokens.length, 0) + s.bag.length;
  ensure(toks === TOKENS.length, "标记数不对");
}
