/** 纸牌版骆驼大赛：2016 版（可加追赶奖杯）和 2023 版。
 *  骆驼 0–4 能押，5 是 2023 版倒着走的黑骆驼。 */
export const sources = {
  2016: { source_level: "B", source_ref: "2016_cards_EN.pdf pp.1–4；五张设置卡实拍 2016_setup_photo.jpg", status: "CONFIRMED" },
  trophies: {
    source_level: "D",
    source_ref: "https://www.rulespal.com/camel-up-cards-catchup-trophies/rulebook",
    status: "CONFIRMED",
  },
  2023: {
    source_level: "D",
    source_ref: "https://www.rulespal.com/camel-up-the-card-game/rulebook；4 人设置卡实拍 2023_setup_photo.jpg",
    /** 只有 4 人的设置卡看得到，2、3、5、6 人的数字缺 */
    status: "CHECK_REQUIRED",
  },
} as const;
export type Rules = { edition: 2016 | 2023; trophies?: boolean };
/** 每段开始怎么分牌：发几张、弃几张、放进公共牌堆几张、公开的情报几张 */
type Deal = { length: number; deal: number; drop: number; give: number; intel: number };
const setups: Record<number, Record<number, Deal>> = {
  2016: {
    2: { length: 15, deal: 12, drop: 5, give: 6, intel: 0 },
    3: { length: 16, deal: 9, drop: 4, give: 3, intel: 1 },
    4: { length: 17, deal: 7, drop: 3, give: 2, intel: 1 },
    5: { length: 18, deal: 6, drop: 3, give: 1, intel: 1 },
    6: { length: 19, deal: 5, drop: 2, give: 1, intel: 1 },
  },
  2023: { 4: { length: 16, deal: 6, drop: 3, give: 2, intel: 0 } },
};
export function settle(r: Rules, count: number): Rules {
  if (!setups[r.edition][count])
    throw Error(
      r.edition === 2023 ? "2023 纸牌版目前只有 4 人的设置，要正好 4 个人" : "纸牌版要 2 到 6 个人",
    );
  return { edition: r.edition, trophies: r.edition === 2016 && !!r.trophies };
}
export const palette = {
  2016: ["白", "蓝", "绿", "黄", "橙", "黑"],
  2023: ["红", "蓝", "绿", "黄", "紫", "黑"],
};
export const CRAZY = 5;
/** 竞赛牌：[颜色, 步数] */
export type RaceCard = [color: number, steps: number];
export type Mark = "fox" | "palm";
type Bet = { kind: "win" | "mid"; color: number; value: number };
export type Got = { kind: "win" | "mid" | Mark; color: number; value: number; got: number };
export type LegResult = {
  leg: number;
  /** 每只骆驼的名次；还没出发的都算第 5 */
  place: number[];
  rows: { before: number; list: Got[]; after: number }[];
};
export type FinalGot = { kind: "first" | "last"; color: number; trophies: number; got: number };
export type Event = {
  by: number;
  kind: "pick" | "deck" | "hand" | Mark | "win" | "mid" | "first" | "last" | "end";
  card?: RaceCard;
  color?: number;
  value?: number;
  steps?: number;
  from?: number;
  /** 依次停过的地方；踩到狐狸、棕榈会多几站 */
  stops?: { at: number; mark?: Mark }[];
  group?: number[];
  space?: number;
  /** 用了谁面前的牌（2023 版要付 1 块） */
  owner?: number;
  /** 换掉的旧预测 */
  back?: number;
  /** 大家同时亮出的情报牌 */
  intel?: RaceCard[];
  leg?: LegResult;
  /** 新一段开始时地图怎么变 */
  storm?: number[][];
  longer?: number;
};
type Player = {
  money: number;
  hand: RaceCard[];
  /** 分牌进行到哪一步 */
  step: "drop" | "give" | "intel" | null;
  bets: Bet[];
  marks: Mark[];
  /** 2023 版每人每段狐狸、棕榈各能放一次 */
  used: Mark[];
  first: number | null;
  last: number | null;
};
export type State = {
  rules: Rules;
  deal: Deal;
  /** 每个能站的位置印的格号；沙暴过后两格并成一格。cells[0] 是起点 */
  cells: number[][];
  /** 与 cells 对应，最后多一个位置是终点。从下到上 */
  track: number[][];
  marks: Partial<Record<Mark, number>>;
  deck: RaceCard[];
  shown: RaceCard[];
  intel: (RaceCard | null)[];
  prep: boolean;
  wins: number[][];
  mids: number[];
  firsts: number[];
  lasts: number[];
  trophies: { left: number; first: number[]; last: number[] };
  turn: number;
  /** 最先开局的人；2016 版同分时从他数起 */
  young: number;
  moved: boolean;
  bet: boolean;
  leg: number;
  done: boolean;
  event: Event | null;
  final: { place: number[]; rows: { list: FinalGot[]; after: number }[] } | null;
  version: number;
  log: string[];
  players: Player[];
};
type Draw = (size: number) => number;
const RACERS = [0, 1, 2, 3, 4];
function check(ok: unknown): asserts ok {
  if (!ok) throw Error("无效操作");
}
function shuffle<T>(list: T[], draw: Draw) {
  const pool = [...list],
    out: T[] = [];
  while (pool.length) out.push(...pool.splice(draw(pool.length), 1));
  return out;
}
const allCards = () =>
  RACERS.flatMap((c) => [1, 1, 1, 1, 1, 2].map((n): RaceCard => [c, n]));
/** 从领先到落后，不含还没出发的和黑骆驼 */
export const rank = (s: State) =>
  s.track.slice(1).flat().reverse().filter((c) => c !== CRAZY);
export const places = (s: State) => {
  const order = rank(s);
  return RACERS.map((c) => (order.includes(c) ? order.indexOf(c) + 1 : 5));
};
const where = (s: State, c: number) => s.track.findIndex((row) => row.includes(c));
/** 走一组骆驼，返回依次停过的地方。起点上的骆驼各站各的 */
function move(s: State, color: number, steps: number) {
  const from = where(s, color),
    row = s.track[from],
    group = from === 0 ? [color] : row.slice(row.indexOf(color)),
    dir = color === CRAZY ? -1 : 1,
    finish = s.cells.length;
  s.track[from] = row.filter((c) => !group.includes(c));
  let at = from + dir * steps,
    under = false;
  if (dir < 0) at = Math.max(1, at);
  at = Math.min(finish, at);
  const stops: { at: number; mark?: Mark }[] = [];
  for (;;) {
    const mark = (["palm", "fox"] as Mark[]).find((m) => s.marks[m] === at);
    stops.push({ at, mark });
    if (!mark) break;
    delete s.marks[mark];
    for (const p of s.players) p.marks = p.marks.filter((m) => m !== mark);
    under = mark === "fox";
    at += under ? -dir : dir;
    at = Math.min(finish, Math.max(dir < 0 ? 1 : 0, at));
  }
  if (under) s.track[at].unshift(...group);
  else s.track[at].push(...group);
  // 所有骆驼都走过去了，狐狸和棕榈也收回
  const tail = Math.min(...RACERS.map((c) => where(s, c)));
  for (const m of ["palm", "fox"] as Mark[])
    if (s.marks[m] !== undefined && s.marks[m]! < tail) {
      delete s.marks[m];
      for (const p of s.players) p.marks = p.marks.filter((x) => x !== m);
    }
  return { from, group, stops };
}
function openLeg(s: State, draw: Draw) {
  const e = s.event;
  s.wins = RACERS.map(() => [5, 3, 2, 2]);
  s.mids = [...RACERS];
  s.marks = {};
  s.shown = [];
  s.moved = s.bet = false;
  const front = () => Math.max(...RACERS.map((c) => where(s, c)));
  if (s.leg > 1) {
    // 离终点不到 3 格就把跑道接长，一共只有 24 格
    let last = s.cells[s.cells.length - 1].at(-1)!,
      more = 0;
    while (s.cells.length - 1 - front() < 3 && last < 24) {
      s.cells.push([++last]);
      s.track.push([]);
      more++;
    }
    if (more && e) e.longer = more;
    if (s.rules.trophies) {
      const place = places(s),
        add = (c: number, key: "first" | "last", pool: number[]) => {
          if (c < 0 || !pool.includes(c) || !s.trophies.left) return;
          s.trophies.left--;
          s.trophies[key][c]++;
        };
      const tail = RACERS.filter((c) => place[c] === 5);
      add(tail.length === 1 ? tail[0] : -1, "first", s.firsts);
      add(place.indexOf(1), "last", s.lasts);
    }
  }
  if (s.rules.edition === 2023) {
    const order = s.track.flat().filter((c) => where(s, c) > 0 || c === CRAZY),
      fourth = rank(s)[3];
    // 黑骆驼掉到第四名后面，就搬到领头的前面三格；背上的留在原地
    if (fourth !== undefined && order.indexOf(CRAZY) < order.indexOf(fourth)) {
      const at = where(s, CRAZY);
      s.track[at] = s.track[at].filter((c) => c !== CRAZY);
      // 2023 规则：剩余普通格不足三格时，黑驼可以站在终点格；它自己不触发终局。
      s.track[Math.min(s.cells.length, front() + 3)].push(CRAZY);
    }
  }
  const pool = shuffle(allCards(), draw);
  s.players.forEach((p) => {
    p.hand = pool.splice(0, s.deal.deal).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    p.step = "drop";
    p.bets = [];
    p.marks = [];
    p.used = [];
  });
  s.deck = [];
  s.intel = s.players.map(() => null);
  s.prep = true;
}
function storm(s: State) {
  const tail = Math.min(...RACERS.map((c) => where(s, c))),
    front = Math.max(...RACERS.map((c) => where(s, c))),
    flipped: number[][] = [];
  for (let k = s.cells.length - 1; k > 1; k--) {
    const [a, b] = [s.cells[k - 1], s.cells[k]];
    if (a.length !== 1 || b.length !== 1 || a[0] % 2 !== 1) continue;
    if (k - 1 <= tail || k >= front || s.track[k].length || s.track[k - 1].length) continue;
    flipped.push([a[0], b[0]]);
    s.cells.splice(k - 1, 2, [a[0], b[0]]);
    s.track.splice(k, 1);
  }
  return flipped.reverse();
}
export function start(count: number, turn: number, draw: Draw, wish: Rules): State {
  check(Number.isInteger(count) && Number.isInteger(turn) && turn >= 0 && turn < count);
  const rules = settle(wish, count),
    deal = setups[rules.edition][count];
  const s: State = {
    rules,
    deal,
    cells: [[], ...Array.from({ length: deal.length }, (_, k) => [k + 1])],
    track: [[...RACERS], ...Array.from({ length: deal.length + 1 }, () => [])],
    marks: {},
    deck: [],
    shown: [],
    intel: [],
    prep: true,
    wins: [],
    mids: [],
    firsts: [...RACERS],
    lasts: [...RACERS],
    trophies: { left: rules.trophies ? 6 : 0, first: RACERS.map(() => 0), last: RACERS.map(() => 0) },
    turn,
    young: turn,
    moved: false,
    bet: false,
    leg: 1,
    done: false,
    event: null,
    final: null,
    version: 0,
    log: [],
    players: Array.from({ length: count }, () => ({
      money: 3,
      hand: [],
      step: null,
      bets: [],
      marks: [],
      used: [],
      first: null,
      last: null,
    })),
  };
  for (const [c, n] of shuffle(allCards(), draw).slice(0, 5)) move(s, c, n);
  if (rules.edition === 2023) s.track[7].push(CRAZY);
  openLeg(s, draw);
  return s;
}
/** 分牌时要挑几张 */
export function pick(s: State, i: number) {
  const step = s.done || !s.prep ? null : s.players[i]?.step;
  return step ? { step, count: s.deal[step] } : null;
}
export function actions(s: State, i: number): string[] {
  if (s.done || s.prep || s.turn !== i) return [];
  const me = s.players[i],
    list: string[] = [];
  if (!s.moved) {
    list.push("deck");
    if (s.rules.edition === 2016) {
      if (me.hand.length) list.push(`hand:${i}`);
    } else
      s.players.forEach((p, j) => {
        if (p.hand.length && (j === i || me.money > 0)) list.push(`hand:${j}`);
      });
    const tail = Math.min(...RACERS.map((c) => where(s, c)));
    for (const m of ["fox", "palm"] as Mark[]) {
      if (s.marks[m] !== undefined || (s.rules.edition === 2023 && me.used.includes(m))) continue;
      for (let n = Math.max(1, tail + 1); n < s.cells.length; n++)
        if (!s.track[n].length && !Object.values(s.marks).includes(n)) list.push(`${m}:${n}`);
    }
  }
  if (!s.bet) {
    for (const c of RACERS) {
      if (s.wins[c].length) list.push(`win:${c}`);
      if (s.mids.includes(c)) list.push(`mid:${c}`);
      if (s.firsts.includes(c)) list.push(`first:${c}`);
      if (s.lasts.includes(c)) list.push(`last:${c}`);
    }
    if (s.moved) list.push("end");
  }
  return list;
}
function score(s: State) {
  const place = places(s),
    low = s.rules.edition === 2016 ? 1 : 0,
    word = palette[s.rules.edition];
  s.log.push("第 " + s.leg + " 段名次：" + rank(s).map((c) => word[c]).join("、"));
  const leg: LegResult = { leg: s.leg, place, rows: [] };
  s.event!.leg = leg;
  s.players.forEach((p, i) => {
    const list: Got[] = p.bets.map((b) => {
      const at = place[b.color];
      const got =
        b.kind === "win"
          ? at === 1 ? b.value : at === 2 ? 1 : -1
          : at === 3 ? 2 : at === 2 || at === 4 ? 1 : -1;
      return { ...b, got };
    });
    for (const m of p.marks) list.push({ kind: m, color: -1, value: 0, got: -1 });
    const before = p.money,
      sum = list.reduce((n, t) => n + t.got, 0);
    p.money = Math.max(low, before + sum);
    leg.rows.push({ before, list, after: p.money });
    s.log.push(`${i + 1}号这一段 ${sum > 0 ? "+" : ""}${sum}，手上 ${p.money}`);
  });
  if (!s.done) return;
  s.final = {
    place,
    rows: s.players.map((p) => {
      const list: FinalGot[] = [];
      for (const kind of ["first", "last"] as const) {
        const color = p[kind];
        if (color === null) continue;
        const off = kind === "first" ? place[color] - 1 : 5 - place[color],
          trophies = s.trophies[kind][color];
        list.push({
          kind,
          color,
          trophies,
          got: off === 0 ? 7 + 2 * trophies : off === 1 ? 3 + 2 * trophies : -1,
        });
      }
      p.money = Math.max(low, p.money + list.reduce((n, t) => n + t.got, 0));
      return { list, after: p.money };
    }),
  };
}
function nextLeg(s: State, last: number, draw: Draw) {
  const n = s.players.length;
  if (s.rules.edition === 2023) s.turn = (last + 1) % n;
  else {
    // 钱最少的先走；同分按规则是年纪小的，网站不知道年龄，从最先开局的人顺着数
    const poor = Math.min(...s.players.map((p) => p.money));
    s.turn = s.young;
    while (s.players[s.turn].money !== poor) s.turn = (s.turn + 1) % n;
  }
  s.leg++;
  openLeg(s, draw);
}
export function play(prev: State, i: number, action: string, draw: Draw): State {
  const s = structuredClone(prev),
    p = s.players[i],
    [kind, arg] = action.split(":"),
    who = i + 1 + "号",
    word = palette[s.rules.edition];
  s.version++;
  if (kind === "pick") {
    const need = pick(prev, i),
      at = arg.split(",").map(Number);
    check(
      need &&
        at.length === need.count &&
        new Set(at).size === at.length &&
        at.every((k) => Number.isInteger(k) && k >= 0 && k < p.hand.length),
    );
    const out = p.hand.filter((_, k) => at.includes(k));
    p.hand = p.hand.filter((_, k) => !at.includes(k));
    s.event = { by: i, kind: "pick" };
    if (need.step === "drop") p.step = "give";
    else if (need.step === "give") {
      s.deck.push(...out);
      p.step = s.deal.intel ? "intel" : null;
    } else {
      s.intel[i] = out[0];
      p.step = null;
    }
    if (s.players.every((q) => !q.step)) {
      const intel = s.intel.filter((c): c is RaceCard => !!c);
      if (intel.length) s.event.intel = intel;
      if (s.rules.edition === 2023)
        s.deck.push(
          ...shuffle<RaceCard>([[CRAZY, 0], [CRAZY, 0], [CRAZY, 1], [CRAZY, 1], [CRAZY, 2]], draw).slice(0, 2),
        );
      s.deck = shuffle([...s.deck, ...intel], draw);
      s.intel = s.players.map(() => null);
      s.prep = false;
      const flipped = storm(s);
      if (flipped.length) {
        s.event.storm = flipped;
        s.log.push("沙暴把 " + flipped.map((c) => c.join("、")).join("和 ") + " 并成了一格");
      }
      s.log.push("第 " + s.leg + " 段开始，牌堆 " + s.deck.length + " 张");
    }
    return s;
  }
  check(actions(prev, i).includes(action));
  const c = Number(arg),
    e: Event = (s.event = { by: i, kind: kind as Event["kind"] });
  if (kind === "deck" || kind === "hand") {
    let card: RaceCard;
    if (kind === "deck") card = s.deck.pop()!;
    else {
      card = s.players[c].hand.pop()!;
      e.owner = c;
      if (c !== i) {
        p.money--;
        s.players[c].money++;
      }
    }
    const [color, value] = card;
    let steps = kind === "hand" && s.rules.edition === 2016 ? 1 : value;
    if (color === CRAZY) {
      const row = s.track[where(s, CRAZY)];
      if (row.at(-1) !== CRAZY) steps++;
    }
    // 2016 版从手里打出的牌进弃牌堆，不能翻看；2023 版进翻开的那一堆
    if (kind === "deck" || s.rules.edition === 2023) s.shown.push(card);
    const m = steps ? move(s, color, steps) : { from: where(s, color), group: [color], stops: [] };
    Object.assign(e, { card, color, steps, ...m });
    s.moved = true;
    s.done = s.track[s.cells.length].some((x) => x !== CRAZY);
    s.log.push(
      `${who}${kind === "deck" ? "翻牌" : c === i ? "打自己的牌" : `付 1 块用了${c + 1}号的牌`}，${word[color]}骆驼` +
        (steps ? `走 ${steps} 格` : "没动") +
        m.stops.map((x) => (x.mark === "fox" ? "，碰到狐狸退 1" : x.mark ? "，碰到棕榈进 1" : "")).join("") +
        (s.done ? "，过线了" : ""),
    );
    if (s.done || !s.deck.length) {
      score(s);
      if (!s.done) nextLeg(s, i, draw);
      s.log = s.log.slice(-80);
      return s;
    }
  } else if (kind === "fox" || kind === "palm") {
    s.marks[kind] = c;
    p.marks.push(kind);
    p.used.push(kind);
    s.moved = true;
    e.space = c;
    s.log.push(`${who}把${kind === "fox" ? "狐狸" : "棕榈"}放在第 ${s.cells[c][0]} 格`);
  } else if (kind === "win" || kind === "mid") {
    const value = kind === "win" ? s.wins[c].shift()! : 2;
    if (kind === "mid") s.mids = s.mids.filter((x) => x !== c);
    p.bets.push({ kind, color: c, value });
    s.bet = true;
    Object.assign(e, { color: c, value });
    s.log.push(`${who}拿了${word[c]}${kind === "win" ? "票 " + value : "第三名票"}`);
  } else if (kind === "first" || kind === "last") {
    const key = kind === "first" ? "firsts" : "lasts",
      old = p[kind];
    s[key] = s[key].filter((x) => x !== c);
    if (old !== null) {
      s[key].push(old);
      e.back = old;
    }
    p[kind] = c;
    s.bet = true;
    e.color = c;
    s.log.push(`${who}押${word[c]}${kind === "first" ? "夺冠" : "垫底"}` + (old !== null ? `，退回${word[old]}` : ""));
  }
  if (kind === "end" || (s.moved && s.bet)) {
    s.turn = (i + 1) % s.players.length;
    s.moved = s.bet = false;
  }
  s.log = s.log.slice(-80);
  return s;
}
/** 只给自己能看到的：别人的手牌、牌堆顺序、还没亮的情报都不发 */
export function view(s: State, i: number) {
  const { deck, ...rest } = s,
    open = s.rules.edition === 2023 && !s.prep;
  return {
    ...rest,
    left: deck.length,
    intel: s.intel.map((c, j) => (j === i ? c : null)),
    players: s.players.map((p, j) => ({
      ...p,
      hand: j === i || open ? p.hand : p.hand.map(() => null),
    })),
    pick: pick(s, i),
    legal: actions(s, i),
  };
}
