/** 淡季商队：拍卖先手、挑市场装货、卖货。3 到 5 人，和赛跑没有关系。 */
export const sources = {
  rules: {
    source_level: "B",
    source_ref: "2021_offseason_EN.pdf pp.1–6；附录见 2021_offseason_UA.pdf pp.7–8",
    status: "CONFIRMED",
  },
  auctionDeck: {
    source_level: "D",
    source_ref: "找不到 127 张货物牌背面 8 种拍卖条件各有几张，暂按机会均等",
    status: "CHECK_REQUIRED",
  },
} as const;
/** anyswap：「换明牌」也能换别处的暗牌（附录 B1 的文字）；不开就照招牌图标，只换明牌 */
export type Rules = { edition: 2021; anyswap?: boolean };
export function settle(r: Partial<Rules> | undefined, count: number): Rules {
  if (count < 3 || count > 5) throw Error("淡季商队要 3 到 5 个人");
  return { edition: 2021, anyswap: !!r?.anyswap };
}
/** 0 枣（v 是颗数），1 地毯（v 是颜色），2 陶器（v 是形状，3–5 是二选一），3 水果（v 从便宜到贵） */
export type Good = { k: number; v: number };
const FRONTS: Record<number, number[]> = {
  0: [0, 7, 15, 7, 3],
  1: [8, 7, 6, 5, 4, 3],
  2: [8, 8, 8, 2, 2, 2],
  3: [11, 9, 7, 5],
};
export const KIND = ["枣", "地毯", "陶器", "水果"];
export const NAMES = [
  ["", "1 颗枣", "2 颗枣", "3 颗枣", "4 颗枣"],
  ["红毯", "橙毯", "黄毯", "绿毯", "蓝毯", "紫毯"],
  ["圆罐", "高罐", "花瓶", "圆罐或花瓶", "高罐或花瓶", "圆罐或高罐"],
  ["石榴", "橙子", "香蕉", "菠萝"],
];
/** 二选一的陶器各能当哪两种 */
const EITHER: Record<number, number[]> = { 3: [0, 2], 4: [1, 2], 5: [0, 1] };
export const shapes = (v: number) => EITHER[v] ?? [v];
/** 四只骆驼各能驮几张 */
export const LOAD = [3, 4, 5, 6];
const PRICE = {
  dates: [0, 2, 6, 11, 17, 24],
  carpets: [0, 0, 3, 7, 12, 18, 25],
  pottery: [0, 0, 3, 6, 10, 15, 21],
  fruit: [2, 3, 4, 5],
};
/** 市场牌两面：明牌、暗牌张数。A1…F1 是 0–5，A2…F2 是 6–11 */
export const STALLS = [
  [2, 0], [2, 1], [3, 0], [2, 2], [2, 3], [2, 4],
  [2, 1], [2, 2], [0, 3], [2, 3], [2, 4], [3, 3],
];
export type Auction = "high" | "low" | "dates" | "first" | "zero" | "no2" | "no3" | "few";
export const AUCTIONS: Auction[] = ["high", "low", "dates", "first", "zero", "no2", "no3", "few"];
type Stall = { tile: number; up: Good[]; down: Good[]; coins: number; by: number | null };
type Player = {
  money: number;
  camels: Good[][];
  /** 加卖标记、偷看标记；fresh 是这一轮刚拿、下一轮才能用的偷看标记 */
  extra: number;
  peek: number;
  fresh: number;
  bid: number | null;
  /** 这一轮卖过的次数；最后一轮记卖过哪几只骆驼 */
  sold: number[];
};
export type Event = {
  by: number;
  kind: "bid" | "peek" | "take" | "skip" | "use" | "want" | "pick" | "load" | "sell" | "done";
  stall?: number;
  /** 市场能力展示出来的牌 */
  cards?: Good[];
  from?: number;
  to?: number;
  /** 换来的是暗牌 */
  dark?: boolean;
  got?: Good[];
  camel?: number;
  /** 装货后每只骆驼添了哪些、哪几只被压垮 */
  loaded?: { camel: number; cards: Good[]; fell: boolean }[];
  money?: number;
  bids?: { bids: number[]; score: (number | null)[]; winner: number | null; lost: number[]; again?: boolean };
  round?: number;
  tower?: boolean;
  over?: boolean;
};
export type State = {
  rules: Rules;
  phase: "bid" | "market" | "sell" | "tie";
  round: number;
  /** 牌堆翻空过，下一轮就是最后一轮 */
  ending: boolean;
  final: boolean;
  auction: Auction;
  again: boolean;
  tower: Good[];
  discard: Good[];
  stalls: Stall[];
  first: number;
  turn: number;
  /** 挑市场那一步里还没做完的事 */
  step:
    | null
    | { at: "use"; stall: number }
    /** 点名抽货翻到好几张不一样的，自己挑一张留下 */
    | { at: "want"; stall: number; cards: Good[]; kind: number }
    /** 沙暴市场：大家轮流各拿一张；第一张是扣着的 */
    | { at: "draft"; stall: number; cards: Good[]; hidden: boolean; owner: number }
    /** 把 cards 装上骆驼；then 是抽完牌后接着办的事 */
    | { at: "load"; cards: Good[]; draft?: { stall: number; cards: Good[]; hidden: boolean; owner: number } };
  /** 能力额外拿到、等着一起装的牌 */
  held: Good[];
  tied: number[];
  done: boolean;
  event: Event | null;
  version: number;
  log: string[];
  /** 谁看过哪个市场的暗牌 */
  seen: number[][];
  players: Player[];
};
type Draw = (size: number) => number;
function check(ok: unknown): asserts ok {
  if (!ok) throw Error("无效操作");
}
function shuffle<T>(list: T[], draw: Draw) {
  const pool = [...list],
    out: T[] = [];
  while (pool.length) out.push(...pool.splice(draw(pool.length), 1));
  return out;
}
const say = (g: Good) => NAMES[g.k][g.v];
/** 从塔里抽牌；抽空就把弃牌洗回去，并且定下最后一轮 */
function take(s: State, n: number, draw: Draw) {
  const out: Good[] = [];
  while (out.length < n) {
    if (!s.tower.length) {
      if (!s.discard.length) break;
      s.tower = shuffle(s.discard, draw);
      s.discard = [];
      if (!s.ending && !s.final) {
        s.ending = true;
        s.event!.tower = true;
        s.log.push("货物塔空了，弃牌洗回去，下一轮是最后一轮");
      }
    }
    out.push(s.tower.pop()!);
  }
  return out;
}
function fill(s: State, draw: Draw) {
  for (const m of s.stalls) {
    const [up, down] = STALLS[m.tile];
    if (m.up.length < up) m.up.push(...take(s, up - m.up.length, draw));
    if (m.down.length < down) m.down.push(...take(s, down - m.down.length, draw));
  }
}
function openBid(s: State, draw: Draw) {
  if (s.players.every((p) => !p.money)) {
    for (const p of s.players) p.money = 5;
    s.log.push("大家都没钱了，每人领 5 块");
  }
  s.phase = "bid";
  s.again = false;
  s.auction = s.tower.length ? AUCTIONS[draw(AUCTIONS.length)] : "high";
  for (const p of s.players) {
    p.bid = null;
    p.sold = [];
  }
}
export function start(count: number, turn: number, draw: Draw, _?: Rules): State {
  check(Number.isInteger(count) && Number.isInteger(turn) && turn >= 0 && turn < count);
  const rules = settle(_, count);
  const deck = Object.entries(FRONTS).flatMap(([k, list]) =>
    list.flatMap((n, v) => Array.from({ length: n }, (): Good => ({ k: +k, v }))),
  );
  let tiles = [0, 1, 2, 3, 4, 5];
  if (count === 4) tiles.splice(draw(6), 1);
  if (count === 3) {
    const a = draw(3),
      b = 3 + draw(3);
    tiles = tiles.filter((t) => t !== a && t !== b);
  }
  const s: State = {
    rules,
    phase: "bid",
    round: 1,
    ending: false,
    final: false,
    auction: "high",
    again: false,
    tower: shuffle(deck, draw),
    discard: [],
    stalls: tiles.map((tile) => ({ tile, up: [], down: [], coins: 0, by: null })),
    first: turn,
    turn,
    step: null,
    held: [],
    tied: [],
    done: false,
    event: null,
    version: 0,
    log: [],
    seen: [],
    players: Array.from({ length: count }, () => ({
      money: 5,
      camels: [[], [], [], []],
      extra: 0,
      peek: 0,
      fresh: 0,
      bid: null,
      sold: [],
    })),
  };
  s.seen = s.players.map(() => []);
  fill(s, draw);
  openBid(s, draw);
  return s;
}
export const dates = (cards: Good[]) => cards.reduce((n, c) => n + (c.k ? 0 : c.v), 0);
/** 这些牌一起卖值多少；不能这么卖就是 0 */
export function price(camel: Good[], pick: number[]): number {
  const cards = pick.map((i) => camel[i]),
    n = cards.length;
  if (!n || cards.some((c) => !c) || new Set(pick).size !== n) return 0;
  const k = cards[0].k;
  if (k === 0) return PRICE.dates[Math.min(5, Math.floor(dates(cards) / 3))];
  if (k === 1) return new Set(cards.map((c) => c.v)).size === n ? (PRICE.carpets[n] ?? 0) : 0;
  if (k === 2)
    return [0, 1, 2].some((v) => cards.every((c) => shapes(c.v).includes(v)))
      ? (PRICE.pottery[n] ?? 0)
      : 0;
  const low = Math.min(...camel.map((c) => c.v));
  return cards.every((c) => c.v === low) ? PRICE.fruit[low] * n : 0;
}
/** 卖得最多的一种挑法，给界面当默认 */
export function best(camel: Good[]): number[] {
  const all = camel.map((_, i) => i);
  let win: number[] = [];
  for (let m = 1; m < 1 << all.length; m++) {
    const pick = all.filter((i) => m & (1 << i)),
      a = price(camel, pick),
      b = price(camel, win);
    if (a > b || (a === b && a && pick.length < win.length)) win = pick;
  }
  return win;
}
const canSell = (camel: Good[]) => best(camel).length > 0;
/** 要装的货里，哪几种还得自己挑空骆驼 */
export function choices(camels: Good[][], cards: Good[]) {
  const loaded = camels.flatMap((c) => (c.length ? [c[0].k] : []));
  const kinds = [...new Set(cards.map((c) => c.k))].filter((k) => !loaded.includes(k));
  const free = camels.flatMap((c, i) => (c.length ? [] : [i]));
  return { kinds, free };
}
/** 挑市场时，这个市场的能力现在能做哪些事 */
function powers(s: State, i: number, at: number): string[] {
  const m = s.stalls[at],
    me = s.players[i],
    out: string[] = [],
    others = s.stalls.flatMap((o, j) => (j === at ? [] : o.up.map((c, k) => [j, k, c] as const)));
  switch (m.tile) {
    case 0:
      if (s.tower.length + s.discard.length) KIND.forEach((_, k) => out.push(`use:${k}`));
      break;
    case 1:
      m.up.forEach((_, a) => {
        others.forEach(([j, k]) => out.push(`use:${a}:${j}:${k}`));
        // 暗牌的编号接在明牌后面；没偷看过的分不清哪张，只给一个
        if (s.rules.anyswap)
          s.stalls.forEach((o, j) => {
            if (j !== at)
              o.down.slice(0, s.seen[i].includes(j) ? undefined : 1).forEach((_, k) => out.push(`use:${a}:${j}:${o.up.length + k}`));
          });
      });
      break;
    case 2:
    case 8:
      others.forEach(([j, k, c]) => {
        if (m.tile === 2 ? c.k === 1 || c.k === 3 : c.k === 0 || c.k === 2) out.push(`use:${j}:${k}`);
      });
      break;
    case 3:
      if (s.tower.length + s.discard.length) out.push("use");
      break;
    case 4:
      me.camels.forEach((c, a) => c.forEach((_, k) => out.push(`use:${a}:${k}`)));
      break;
    case 5:
      if (m.down.length) s.stalls.forEach((o, j) => o.by === null && out.push(`use:${j}`));
      break;
    case 6:
      // 标记可以攒着一起用，公用的一共 5 个（附录 A2、F2 的注）
      if (s.players.reduce((n, q) => n + q.extra, 0) < 5) out.push("use");
      break;
    case 7:
      if (me.camels.some((c) => !c.length)) out.push("use");
      break;
    case 9:
      s.stalls.forEach((o, j) => o.up.forEach((_, k) => out.push(`use:${j}:${k}`)));
      break;
    case 10:
      if (m.down.length) others.forEach(([j, k]) => out.push(`use:${j}:${k}`));
      break;
    case 11:
      if (s.players.reduce((n, q) => n + q.peek + q.fresh, 0) < 5) out.push("use");
      break;
  }
  return out;
}
/** 可以卖的次数还剩不剩 */
function sellable(s: State, i: number) {
  const p = s.players[i],
    each = s.final || s.phase === "tie";
  return p.camels.flatMap((c, a) => {
    if (!canSell(c)) return [];
    const free = each ? !p.sold.includes(a) : !p.sold.length;
    return free || (s.phase === "sell" && p.extra > 0) ? [a] : [];
  });
}
/** 出价上限和不许出的数；真正的出价由 play 再查一遍 */
export const bidOk = (s: State, i: number, n: number) =>
  Number.isInteger(n) &&
  n >= 0 &&
  n <= s.players[i].money &&
  !(s.auction === "no2" && n === 2) &&
  !(s.auction === "no3" && n === 3);
export function actions(s: State, i: number): string[] {
  if (s.done) return [];
  const p = s.players[i];
  if (s.phase === "bid")
    return p.bid === null
      ? Array.from({ length: p.money + 1 }, (_, n) => n)
          .filter((n) => bidOk(s, i, n))
          .map((n) => `bid:${n}`)
      : [];
  if (s.turn !== i) return [];
  if (s.phase === "market") {
    if (!s.step) {
      const list = s.stalls.flatMap((m, j) => (m.by === null ? [`take:${j}`] : []));
      if (p.peek)
        s.stalls.forEach((m, j) => {
          if (m.by === null && m.down.length && !s.seen[i].includes(j)) list.push(`peek:${j}`);
        });
      return list;
    }
    if (s.step.at === "use") return [...powers(s, i, s.step.stall), "skip"];
    if (s.step.at === "draft") return s.step.cards.map((_, k) => `pick:${k}`);
    if (s.step.at === "want") {
      const { cards, kind } = s.step;
      return cards.flatMap((c, k) => (c.k === kind ? [`want:${k}`] : []));
    }
    if (s.step.at === "load") {
      const { kinds, free } = choices(p.camels, s.step.cards);
      let sets: number[][] = [[]];
      for (const _ of kinds)
        sets = sets.flatMap((x) => free.filter((a) => !x.includes(a)).map((a) => [...x, a]));
      return sets.map((x) => `load:${x.join(",")}`);
    }
    return [];
  }
  return [...sellable(s, i).map((a) => `sell:${a}`), "done"];
}
/** 大家同时出价，别人先出了不算过期 */
export const bidKey = (s: State) => (s.phase === "bid" ? `${s.round}${s.again ? "r" : ""}` : "");
/** 亮出价：返回赢家和每人折算后的价；没有赢家是 null */
export function settleBids(s: State) {
  const bids = s.players.map((p) => p.bid!),
    lost = s.players.map(() => 0);
  let score: (number | null)[] = [...bids],
    winner: number | null = null;
  const add = (who: boolean[], n: number) => (score = score.map((x, i) => (who[i] ? x! + n : x)));
  if (s.auction === "dates") {
    const d = s.players.map((p) => dates(p.camels.flat())),
      top = Math.max(...d);
    if (top) add(d.map((x) => x === top), 1);
  }
  if (s.auction === "few") {
    const c = s.players.map((p) => p.camels.flat().length);
    if (Math.max(...c)) add(c.map((x) => x === Math.min(...c)), 1);
  }
  if (s.auction === "first" && s.round > 1) add(bids.map((_, i) => i === s.first), -1);
  if (s.auction === "low") score = score.map((x) => (x ? x : null));
  const zeros = bids.flatMap((b, i) => (b ? [] : [i]));
  if (s.auction === "zero" && zeros.length === 1) return { bids, score, winner: zeros[0], lost };
  const single = score.filter((x, i): x is number => x !== null && score.indexOf(x) === score.lastIndexOf(x));
  if (single.length)
    winner = score.indexOf(s.auction === "low" ? Math.min(...single) : Math.max(...single));
  // 两个以上出 0 的各赔 2 块；要重拍就不赔
  if (s.auction === "zero" && winner !== null)
    for (const i of zeros) lost[i] = Math.min(2, s.players[i].money);
  return { bids, score, winner, lost };
}
function openMarket(s: State, first: number) {
  s.first = s.turn = first;
  s.phase = "market";
  s.step = null;
  s.held = [];
  s.log.push(`${first + 1}号先手`);
}
/** 市场的能力办完了，把牌全拿走，等着装 */
function collect(s: State, at: number) {
  const m = s.stalls[at],
    cards = [...m.up, ...m.down, ...s.held];
  s.event!.got = cards;
  m.up = [];
  m.down = [];
  s.held = [];
  s.step = { at: "load", cards };
  s.log.push(`${s.turn + 1}号收下 ${cards.length ? cards.map(say).join("、") : "空市场"}`);
}
/** 不用挑空骆驼的时候直接装上 */
function autoLoad(s: State, draw: Draw) {
  if (s.step?.at !== "load") return;
  const { kinds, free } = choices(s.players[s.turn].camels, s.step.cards);
  if (!kinds.length || free.length === 1) load(s, kinds.length ? free : [], draw);
}
function load(s: State, spots: number[], draw: Draw) {
  if (s.step?.at !== "load") return;
  const p = s.players[s.turn],
    { cards, draft } = s.step,
    { kinds } = choices(p.camels, cards),
    loaded: NonNullable<Event["loaded"]> = [];
  for (const k of [...new Set(cards.map((c) => c.k))]) {
    const own = p.camels.findIndex((c) => c[0]?.k === k),
      a = own >= 0 ? own : spots[kinds.indexOf(k)],
      add = cards.filter((c) => c.k === k),
      fell = p.camels[a].length + add.length > LOAD[a];
    loaded.push({ camel: a, cards: add, fell });
    p.camels[a].push(...add);
    if (fell) {
      s.discard.push(...p.camels[a]);
      p.camels[a] = [];
      s.log.push(`${s.turn + 1}号的骆驼驮不动，${KIND[k]}全掉了`);
    }
  }
  s.event!.loaded = loaded;
  s.event!.from = s.turn;
  if (draft) return nextDraft(s, draft, draw);
  s.step = null;
  s.turn = (s.turn + 1) % s.players.length;
  if (s.turn === s.first) {
    s.phase = "sell";
    skipSell(s, draw);
  }
}
function nextDraft(s: State, d: { stall: number; cards: Good[]; hidden: boolean; owner: number }, draw: Draw) {
  s.turn = (s.turn + 1) % s.players.length;
  if (s.turn === d.owner || !d.cards.length) {
    s.turn = d.owner;
    collect(s, d.stall);
    // 发起的人自己的货由 autoLoad 接着装；事件里保留刚才那位的装货
    return;
  }
  s.step = { at: "draft", ...d };
}
/** 没东西可卖的人自动跳过 */
function skipSell(s: State, draw: Draw) {
  while (!s.done && (s.phase === "sell" || s.phase === "tie") && !sellable(s, s.turn).length) nextSell(s, draw);
}
function nextSell(s: State, draw: Draw) {
  const n = s.players.length;
  do s.turn = (s.turn + 1) % n;
  while (s.phase === "tie" && !s.tied.includes(s.turn) && s.turn !== s.first);
  if (s.turn !== s.first) return;
  if (s.phase === "tie") return end(s);
  if (s.final) {
    const top = Math.max(...s.players.map((p) => p.money));
    s.tied = s.players.flatMap((p, i) => (p.money === top ? [i] : []));
    for (const p of s.players) p.sold = [];
    if (s.tied.length > 1 && s.tied.some((i) => s.players[i].camels.some(canSell))) {
      s.phase = "tie";
      s.log.push("钱最多的人并列，每只骆驼再卖一次");
      if (!s.tied.includes(s.turn)) nextSell(s, draw);
      return;
    }
    return end(s);
  }
  // 新一轮：没人挑的市场放 1 块，挑过的翻面，补货
  s.round++;
  s.event!.round = s.round;
  s.final = s.ending;
  for (const m of s.stalls) {
    if (m.by === null) m.coins++;
    else m.tile = (m.tile + 6) % 12;
    m.by = null;
  }
  const before = s.ending;
  fill(s, draw);
  if (!before && s.ending) s.final = true;
  s.seen = s.players.map(() => []);
  for (const p of s.players) {
    p.peek += p.fresh;
    p.fresh = 0;
  }
  s.log.push(s.final ? `第 ${s.round} 轮，最后一轮` : `第 ${s.round} 轮`);
  openBid(s, draw);
}
function end(s: State) {
  s.done = true;
  s.event!.over = true;
}
export function play(prev: State, i: number, action: string, draw: Draw): State {
  const s = structuredClone(prev),
    p = s.players[i],
    [kind, ...rest] = action.split(":"),
    arg = rest.map(Number),
    who = `${i + 1}号`;
  if (kind === "sell") {
    // sell:骆驼:牌,牌
    const pick = (rest[1] ?? "").split(",").map(Number);
    check(actions(prev, i).includes(`sell:${rest[0]}`) && price(p.camels[arg[0]], pick) > 0);
    s.version++;
    const camel = p.camels[arg[0]],
      money = price(camel, pick),
      cards = pick.map((k) => camel[k]);
    const each = s.final || s.phase === "tie";
    if (each ? p.sold.includes(arg[0]) : p.sold.length) p.extra--;
    p.sold.push(arg[0]);
    p.camels[arg[0]] = camel.filter((_, k) => !pick.includes(k));
    s.discard.push(...cards);
    p.money += money;
    s.event = { by: i, kind: "sell", camel: arg[0], cards, money };
    s.log.push(`${who}卖了${cards.map(say).join("、")}，收 ${money} 块`);
    skipSell(s, draw);
    s.log = s.log.slice(-80);
    return s;
  }
  check(actions(prev, i).includes(action));
  s.version++;
  const e: Event = (s.event = { by: i, kind: kind as Event["kind"] });
  if (kind === "bid") {
    p.bid = arg[0];
    if (s.players.every((q) => q.bid !== null)) {
      const r = settleBids(s);
      e.bids = r;
      s.log.push("出价：" + r.bids.map((b, j) => `${j + 1}号 ${b}`).join("，"));
      if (r.winner === null && !s.again) {
        r.lost.fill(0);
        Object.assign(r, { again: true });
        s.again = true;
        for (const q of s.players) q.bid = null;
        s.log.push("没人赢，重拍一次");
      } else {
        r.lost.forEach((n, j) => (s.players[j].money -= n));
        if (r.winner !== null) s.players[r.winner].money -= r.bids[r.winner];
        openMarket(s, r.winner ?? (s.round === 1 ? draw(s.players.length) : s.first));
      }
    }
  } else if (kind === "peek") {
    p.peek--;
    s.seen[i].push(arg[0]);
    e.stall = arg[0];
    s.log.push(who + "偷看了一个市场");
  } else if (kind === "take") {
    const m = s.stalls[arg[0]];
    m.by = i;
    e.stall = arg[0];
    e.money = m.coins;
    p.money += m.coins;
    m.coins = 0;
    s.log.push(who + "挑了市场" + (e.money ? `，收 ${e.money} 块` : ""));
    if (powers(s, i, arg[0]).length) s.step = { at: "use", stall: arg[0] };
    else {
      collect(s, arg[0]);
      autoLoad(s, draw);
    }
  } else if (kind === "skip" || kind === "use") {
    const { stall } = s.step as { stall: number },
      m = s.stalls[stall];
    e.stall = stall;
    if (kind === "use") {
      const [a, b, c] = arg;
      if (m.tile === 0) {
        const cards = take(s, 3, draw),
          hit = cards.findIndex((x) => x.k === a);
        if (new Set(cards.filter((x) => x.k === a).map((x) => x.v)).size > 1) {
          e.cards = cards.slice();
          e.to = -2;
          s.step = { at: "want", stall, cards, kind: a };
          s.log.push(`${who}找${KIND[a]}，找到好几张，挑一张`);
          s.log = s.log.slice(-80);
          return s;
        }
        e.cards = cards;
        e.to = hit;
        if (hit >= 0) s.held.push(...cards.splice(hit, 1));
        // 只能拿一张，其余弃掉
        s.discard.push(...cards);
        e.cards = hit >= 0 ? [...cards.slice(0, hit), s.held[s.held.length - 1], ...cards.slice(hit)] : [...cards];
        s.log.push(`${who}找${KIND[a]}，${hit >= 0 ? "找到了" : "没找到"}`);
      } else if (m.tile === 1) {
        const o = s.stalls[b],
          dark = c >= o.up.length,
          row = dark ? o.down : o.up,
          at = !dark ? c : s.seen[i].includes(b) ? c - o.up.length : draw(o.down.length);
        [m.up[a], row[at]] = [row[at], m.up[a]];
        e.from = b;
        e.dark = dark;
        e.cards = [m.up[a], row[at]];
        s.log.push(`${who}用${say(row[at])}换来${dark ? "一张暗牌，是" : ""}${say(m.up[a])}`);
      } else if (m.tile === 2 || m.tile === 8) {
        const [x] = s.stalls[a].up.splice(b, 1);
        m.up.push(x);
        e.from = a;
        e.cards = [x];
        s.log.push(`${who}把${say(x)}挪了过来`);
      } else if (m.tile === 3) {
        const cards = take(s, s.players.length, draw);
        s.step = { at: "draft", stall, cards, hidden: true, owner: i };
        s.log.push(who + "叫来一批货，每人挑一张");
        s.log = s.log.slice(-80);
        return s;
      } else if (m.tile === 4) {
        const [x] = p.camels[a].splice(b, 1);
        s.discard.push(x);
        e.camel = a;
        e.cards = [x];
        s.log.push(`${who}扔掉${say(x)}`);
      } else if (m.tile === 5) {
        const [x] = m.down.splice(draw(m.down.length), 1);
        s.stalls[a].down.push(x);
        e.to = a;
        s.log.push(who + "塞了一张暗牌到别的市场");
      } else if (m.tile === 6) {
        p.extra++;
        s.log.push(who + "拿了加卖标记");
      } else if (m.tile === 7) {
        const cards = take(s, p.camels.filter((x) => !x.length).length, draw);
        s.held.push(...cards);
        e.cards = cards;
        s.log.push(`${who}多抽了 ${cards.length} 张`);
      } else if (m.tile === 9) {
        const [x] = s.stalls[a].up.splice(b, 1);
        s.discard.push(x);
        e.from = a;
        e.cards = [x];
        s.log.push(`${who}弃掉市场上的${say(x)}`);
      } else if (m.tile === 10) {
        const o = s.stalls[a],
          x = o.up[b],
          y = m.down.splice(draw(m.down.length), 1)[0];
        o.up.splice(b, 1);
        o.down.push(y);
        m.up.push(x);
        e.from = a;
        e.cards = [x];
        s.log.push(`${who}用一张暗牌换来${say(x)}`);
      } else {
        p.fresh++;
        s.log.push(who + "拿了偷看标记");
      }
    }
    collect(s, stall);
    autoLoad(s, draw);
  } else if (kind === "want") {
    const d = s.step as { stall: number; cards: Good[] },
      [x] = d.cards.splice(arg[0], 1);
    s.held.push(x);
    s.discard.push(...d.cards);
    e.stall = d.stall;
    e.cards = [x];
    e.to = arg[0];
    s.log.push(`${who}留下${say(x)}`);
    collect(s, d.stall);
    autoLoad(s, draw);
  } else if (kind === "pick") {
    const d = s.step as { stall: number; cards: Good[]; hidden: boolean; owner: number };
    const [x] = d.cards.splice(arg[0], 1),
      hidden = d.hidden && arg[0] > 0;
    e.cards = [x];
    e.to = arg[0];
    s.log.push(`${who}挑了${say(x)}`);
    const rest = { stall: d.stall, cards: d.cards, hidden, owner: d.owner };
    if (i === d.owner) {
      s.held.push(x);
      nextDraft(s, rest, draw);
    } else {
      s.step = { at: "load", cards: [x], draft: rest };
      autoLoad(s, draw);
    }
  } else if (kind === "load") {
    load(s, rest[0] ? rest[0].split(",").map(Number) : [], draw);
  } else {
    nextSell(s, draw);
    skipSell(s, draw);
  }
  s.log = s.log.slice(-80);
  return s;
}
export function rankings(s: State) {
  return s.players.map((p) => p.money);
}
/** 钱藏在帐篷里：别人的钱、出价、暗牌都不发 */
export function view(s: State, i: number) {
  const { tower, discard, seen, ...rest } = s,
    hide = (cards: Good[]) => cards.map(() => null),
    step =
      s.step?.at === "draft"
        ? { ...s.step, cards: s.step.cards.map((c, k) => (s.step && "hidden" in s.step && s.step.hidden && !k ? null : c)) }
        : s.step?.at === "load" && s.step.draft
          ? {
              ...s.step,
              draft: { ...s.step.draft, cards: s.step.draft.cards.map((c, k) => (s.step && "draft" in s.step && s.step.draft?.hidden && !k ? null : c)) },
            }
          : s.step;
  return {
    ...rest,
    step,
    left: tower.length,
    key: bidKey(s),
    stalls: s.stalls.map((m, j) => ({ ...m, down: seen[i].includes(j) ? m.down : hide(m.down) })),
    players: s.players.map((p, j) => ({
      ...p,
      money: j === i || s.done ? p.money : null,
      bid: j === i ? p.bid : p.bid === null ? null : -1,
      can: j === i && (s.phase === "sell" || s.phase === "tie") && s.turn === i ? sellable(s, i) : [],
    })),
    best: s.players[i].camels.map(best),
    legal: actions(s, i),
  };
}
