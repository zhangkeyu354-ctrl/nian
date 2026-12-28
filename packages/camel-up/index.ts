/** 赛道版骆驼大赛：初版、第二版，以及初版的超级杯、裁判骆驼、撒哈拉大奖赛。
 *  每格的骆驼按从下到上存。普通骆驼 0–4，第二版的两只倒着走的骆驼是 5（白）和 6（黑）。 */
export const sources = {
  base: { source_level: "B", source_ref: "2014_base_EN.pdf pp.2–4", status: "CONFIRMED" },
  second: { source_level: "B", source_ref: "2018_second_EN.pdf pp.1–6", status: "CONFIRMED" },
  supercup: { source_level: "B", source_ref: "2015_supercup_EN.pdf pp.1–8", status: "CONFIRMED" },
  referee: { source_level: "B", source_ref: "2015_referee_EN.pdf p.1", status: "CONFIRMED" },
  whirl: {
    source_level: "D",
    source_ref: "https://www.rulespal.com/camel-up-grand-prix-of-the-sahara/rulebook",
    status: "CONFIRMED",
  },
} as const;
export type Rules = {
  edition: 1 | 2;
  /** 超级杯一：加长跑道和支援骰；spicy 是规则书里另加的「退票加骰」 */
  long?: boolean;
  spicy?: boolean;
  /** 超级杯二、三、四 */
  camera?: boolean;
  spots?: boolean;
  pals?: boolean;
  referee?: boolean;
  /** 撒哈拉大奖赛：6、7、8 格是旋风 */
  whirl?: boolean;
};
export const WHITE = 5,
  BLACK = 6,
  GREY = 5,
  /** 支援骰在骰子堆里记成颜色 + 10 */
  EXTRA = 10;
const palette = {
  1: ["白", "蓝", "绿", "黄", "橙"],
  2: ["红", "蓝", "绿", "黄", "紫"],
};
export const names = (r: Rules) => [...palette[r.edition], "白", "黑"];
/** 把开局选项整理成能玩的组合；人数不合适时说明原因 */
export function settle(r: Partial<Rules> | undefined, count: number): Rules {
  if (r?.edition === 2) {
    if (count < 3 || count > 8) throw Error("第二版要 3 到 8 个人");
    return { edition: 2, pals: count >= 6 };
  }
  if (count < 2 || count > 10) throw Error("要 2 到 10 个人");
  if (count > 8 && !(r?.long && r.camera && r.spots && r.pals))
    throw Error("9、10 个人要把超级杯四样全打开");
  if (r?.long && r.whirl) throw Error("加长跑道和旋风赛道只能选一个");
  return {
    edition: 1,
    long: !!r?.long,
    spicy: !!(r?.long && r.spicy),
    camera: !!r?.camera,
    spots: !!r?.spots,
    pals: !!r?.pals && count >= 6,
    referee: !!r?.referee,
    whirl: !!r?.whirl,
  };
}
export type Action = string;
type Card = { owner: number; color: number };
type Tile = { space: number; step: number };
/** 赛段票；spot 是盖在上面的名次牌 */
export type Bet = { color: number; value: number; spot?: number };
/** 一张赛段票或终局牌结出的分 */
export type Got = { color: number; value?: number; spot?: number; got: number };
export type LegResult = {
  leg: number;
  order: number[];
  rows: {
    before: number;
    rolls: number;
    list: Got[];
    /** 从搭档那里照抄的一份：color 为 -1 是掷骰票 */
    pal?: Got & { from: number };
    after: number;
  }[];
};
export type FinalBet = { owner: number; color: number; got: number };
export type Event = {
  by: number;
  kind: "roll" | "ticket" | "tile" | "win" | "last" | "cam" | "spot" | "pal" | "ref" | "die" | "pass";
  color?: number;
  value?: number;
  /** 掷骰：从 from 沿 path 走到 hit，踩到 tile 主人的地形后停在 to */
  from?: number;
  path?: number[];
  hit?: number;
  to?: number;
  group?: number[];
  tile?: { owner: number; step: number } | null;
  /** 支援骰 */
  extra?: boolean;
  /** 灰骰上印的颜色；和 color 不同说明被规则改成了另一只 */
  face?: number;
  /** 摄影师拍到了几只 */
  photo?: { owner: number; got: number };
  /** 裁判把这一叠拆开了 */
  split?: boolean;
  space?: number;
  spot?: number;
  with?: number;
  leg?: LegResult;
};
type Player = {
  money: number;
  tile: Tile | null;
  rolls: number;
  bets: Bet[];
  pal: number | null;
};
export type State = {
  rules: Rules;
  /** 终点前最后一格 */
  length: number;
  dice: number[];
  rolled: number[][];
  tickets: number[][];
  spots: number[];
  camera: { owner: number; space: number } | null;
  referee: number | null;
  /** 被裁判拆开、各自站在地上的骆驼 */
  loose: number[];
  /** 普通回合之外要先做完的一步 */
  phase: "ref" | "die" | null;
  track: number[][];
  turn: number;
  leg: number;
  done: boolean;
  event: Event | null;
  final: { win: FinalBet[]; last: FinalBet[] } | null;
  version: number;
  log: string[];
  win: Card[];
  last: Card[];
  players: Player[];
};
type Draw = (size: number) => number;
const RACERS = [0, 1, 2, 3, 4];
const fresh = (r: Rules) => ({
  dice: r.edition === 2 ? [...RACERS, GREY] : [...RACERS],
  rolled: [] as number[][],
  tickets: RACERS.map(() =>
    r.edition === 2 || r.long || r.spots ? [5, 3, 2, 2] : [5, 3, 2],
  ),
  spots: r.spots ? [2, 3, 4, 5] : [],
  camera: null,
  referee: null,
});
function check(ok: unknown): asserts ok {
  if (!ok) throw Error("无效操作");
}
/** 名次，第一名在前；倒着走的骆驼不算 */
export const rank = (s: State) =>
  s.track
    .flat()
    .reverse()
    .filter((c) => c < 5);
function openLeg(s: State) {
  if (s.rules.long) s.dice.push(EXTRA + rank(s)[4]);
  if (s.rules.referee) {
    s.phase = "ref";
    s.turn = (s.turn + s.players.length - 1) % s.players.length;
  }
}
export function start(count: number, turn: number, draw: Draw, wish?: Partial<Rules>): State {
  check(Number.isInteger(count) && Number.isInteger(turn) && turn >= 0 && turn < count);
  const rules = settle(wish, count),
    length = rules.long ? 20 : 16;
  const track = Array.from({ length: length + 5 }, (): number[] => []);
  const pool = [...RACERS];
  while (pool.length) {
    const [color] = pool.splice(draw(pool.length), 1);
    track[1 + draw(3)].push(color);
  }
  if (rules.edition === 2) {
    const first = draw(2);
    for (const c of [WHITE + first, BLACK - first]) track[length - draw(3)].push(c);
  }
  const s: State = {
    rules,
    length,
    ...fresh(rules),
    loose: [],
    phase: null,
    track,
    turn,
    leg: 1,
    done: false,
    event: null,
    final: null,
    version: 0,
    log: [],
    win: [],
    last: [],
    players: Array.from({ length: count }, () => ({
      money: 3,
      tile: null,
      rolls: 0,
      bets: [],
      pal: null,
    })),
  };
  openLeg(s);
  return s;
}
/** 还能往金字塔里加的支援骰 */
function spareDice(s: State) {
  const lead = rank(s)[0];
  return RACERS.filter(
    (c) =>
      c !== lead &&
      !s.dice.includes(EXTRA + c) &&
      !s.rolled.some(([d]) => d === EXTRA + c),
  );
}
export function actions(s: State, i: number): Action[] {
  if (s.done || s.turn !== i) return [];
  const spaces = Array.from({ length: s.length }, (_, k) => k + 1).filter(
    (n) => !s.track[n].length,
  );
  if (s.phase === "ref") return spaces.map((n) => `ref:${n}`);
  if (s.phase === "die") return [...spareDice(s).map((c) => `die:${c}`), "pass"];
  const me = s.players[i],
    list: Action[] = ["roll"];
  for (const c of RACERS) {
    if (s.tickets[c].length) list.push(`ticket:${c}`);
    if (![...s.win, ...s.last].some((b) => b.owner === i && b.color === c))
      list.push(`win:${c}`, `last:${c}`);
  }
  for (const n of spaces) {
    if (n === s.referee) continue;
    const tiled = s.players.some((p) => p.tile?.space === n);
    if (
      s.rules.camera &&
      !tiled &&
      (!s.camera || (s.camera.owner === i && s.camera.space !== n))
    )
      list.push(`cam:${n}`);
    if (
      n > 1 &&
      n !== s.camera?.space &&
      !(s.rules.whirl && n >= 6 && n <= 8) &&
      !s.players.some(
        (p, j) => p.tile && Math.abs(p.tile.space - n) <= (j === i ? 0 : 1),
      )
    )
      list.push(`tile:${n}:1`, `tile:${n}:-1`);
  }
  for (const spot of s.spots) {
    me.bets.forEach((b, k) => b.spot || list.push(`spot:${spot}:own:${k}`));
    for (const c of RACERS) if (s.tickets[c].length) list.push(`spot:${spot}:new:${c}`);
  }
  if (s.rules.pals && me.pal === null)
    s.players.forEach((p, j) => j !== i && p.pal === null && list.push(`pal:${j}`));
  return list;
}
function score(s: State) {
  const order = rank(s),
    word = names(s.rules);
  s.log.push("第 " + s.leg + " 段名次：" + order.map((c) => word[c]).join("、"));
  const leg: LegResult = { leg: s.leg, order, rows: [] };
  s.event!.leg = leg;
  const lists = s.players.map((p) =>
    p.bets.map(({ color, value, spot }): Got => {
      const at = order.indexOf(color) + 1;
      return spot
        ? { color, spot, got: at === spot ? 3 : -1 }
        : { color, value, got: at === 1 ? value : at === 2 ? 1 : -1 };
    }),
  );
  s.players.forEach((p, i) => {
    let pal: LegResult["rows"][number]["pal"];
    if (p.pal !== null) {
      // 照抄搭档最值钱的一张；都不赚就不抄
      const q = s.players[p.pal],
        best = [...lists[p.pal], ...(q.rolls ? [{ color: -1, got: 1 }] : [])].sort(
          (a, b) => b.got - a.got,
        )[0];
      if (best?.got > 0) pal = { ...best, from: p.pal };
    }
    const amount = lists[i].reduce((sum, t) => sum + t.got, p.rolls + (pal?.got ?? 0));
    const before = p.money;
    p.money = Math.max(0, p.money + amount);
    leg.rows.push({ before, rolls: p.rolls, list: lists[i], pal, after: p.money });
    s.log.push(i + 1 + "号这一段 " + (amount > 0 ? "+" : "") + amount + "，手上 " + p.money);
  });
  if (!s.done) {
    for (const p of s.players) Object.assign(p, { tile: null, rolls: 0, bets: [], pal: null });
    Object.assign(s, fresh(s.rules));
    s.leg++;
    openLeg(s);
    return;
  }
  s.final = { win: [], last: [] };
  for (const key of ["win", "last"] as const) {
    let hits = 0;
    for (const { owner, color } of s[key]) {
      const got = color === order[key === "win" ? 0 : 4] ? ([8, 5, 3, 2][hits++] ?? 1) : -1;
      s.final[key].push({ owner, color, got });
      const p = s.players[owner];
      p.money = Math.max(0, p.money + got);
      s.log.push(
        `${owner + 1}号押${key === "win" ? "冠军" : "末名"}${word[color]} ${got}，手上 ${p.money}`,
      );
    }
  }
}
/** 和 c 一起动的骆驼：它自己和压在它上面、没有另外站在地上的 */
function unit(s: State, c: number) {
  const row = s.track.find((r) => r.includes(c))!,
    at = row.indexOf(c);
  let end = at + 1;
  while (end < row.length && !s.loose.includes(row[end])) end++;
  return row.slice(at, end);
}
/** 灰骰该动哪只：叠在一起先动上面那只；只有一只驮着人就动它；否则看颜色 */
function crazy(s: State, face: number) {
  for (const row of s.track) {
    const a = row.indexOf(WHITE),
      b = row.indexOf(BLACK);
    if (a >= 0 && b >= 0 && Math.abs(a - b) === 1) return row[Math.max(a, b)];
  }
  const loaded = [WHITE, BLACK].filter((c) => unit(s, c).some((x) => x < 5));
  return loaded.length === 1 ? loaded[0] : face;
}
function walk(s: State, group: number[], from: number, steps: number, dir: number) {
  const path: number[] = [];
  let at = from;
  for (let k = 0; k < steps; k++) {
    if (s.rules.whirl && at === 6) at = 8;
    else if (s.rules.whirl && at === 7) at = 6;
    else if (s.rules.whirl && at === 8) {
      const others = s.track.flatMap((row, n) =>
        row.filter((c) => !group.includes(c)).map(() => n),
      );
      at = others.some((n) => n >= 6 && n <= 8) || others.every((n) => n >= 9) ? 9 : 7;
    } else at += dir;
    path.push(at);
  }
  return path;
}
export function play(prev: State, i: number, action: Action, draw: Draw): State {
  check(actions(prev, i).includes(action));
  const s = structuredClone(prev),
    p = s.players[i],
    word = names(s.rules);
  const [kind, arg, extra, last] = action.split(":"),
    c = Number(arg),
    who = i + 1 + "号",
    next = (i + 1) % s.players.length;
  s.version++;
  const e: Event = (s.event = { by: i, kind: kind as Event["kind"] });
  if (kind === "ref") {
    s.referee = e.space = c;
    s.phase = null;
    s.turn = next;
    s.log.push(who + "让裁判站在第 " + c + " 格");
    return s;
  }
  if (kind === "die" || kind === "pass") {
    s.phase = null;
    s.turn = next;
    if (kind === "die") {
      p.rolls--;
      s.dice.push(EXTRA + c);
      e.color = c;
      s.log.push(who + "退掉一张掷骰票，加了" + word[c] + "支援骰");
    }
    return s;
  }
  s.turn = next;
  let closed = false;
  if (kind === "roll") {
    const [die] = s.dice.splice(draw(s.dice.length), 1);
    let color = die % EXTRA,
      steps: number,
      dir = 1;
    if (die === GREY) {
      const side = draw(6);
      steps = 1 + (side % 3);
      e.face = side < 3 ? WHITE : BLACK;
      color = crazy(s, e.face);
      dir = -1;
    } else steps = 1 + draw(die >= EXTRA ? 2 : 3);
    p.rolls++;
    s.rolled.push([die, steps, ...(e.face ? [e.face] : [])]);
    const group = unit(s, color),
      from = s.track.findIndex((row) => row.includes(color)),
      path = walk(s, group, from, steps, dir),
      hit = path[path.length - 1];
    s.track[from] = s.track[from].filter((x) => !group.includes(x));
    s.loose = s.loose.filter((x) => x !== color);
    const owner = s.players.findIndex((q) => q.tile?.space === hit),
      offset = s.players[owner]?.tile?.step ?? 0;
    if (offset) s.players[owner].money++;
    const to = Math.max(0, hit + offset * dir),
      row = s.track[to],
      // 被裁判拆开排成一排的格子，来的骆驼一律上最前面那只的背
      lined = row.some((x, k) => k > 0 && s.loose.includes(x));
    // 没有排成一排，就是普通的一叠：最底下那只不再算“另外站着”，不然从它底下钻进去的骆驼驮不动它
    if (!lined) s.loose = s.loose.filter((x) => x !== row[0]);
    if (offset < 0 && !lined) row.unshift(...group);
    else row.push(...group);
    s.done = to > s.length || to < 1;
    Object.assign(e, {
      color,
      value: steps,
      extra: die >= EXTRA,
      group,
      from,
      path: path.map((n) => Math.max(0, n)),
      hit: Math.max(0, hit),
      to,
      tile: offset ? { owner, step: offset } : null,
    });
    s.log.push(
      `${who}掷骰，${word[color]}骆驼走 ${steps} 格，` +
        (s.done ? "过线了" : `到第 ${to} 格`) +
        (offset ? `，${owner + 1}号收 1 块` : ""),
    );
    if (!s.done && s.camera?.space === to) {
      e.photo = { owner: s.camera.owner, got: group.length };
      s.players[s.camera.owner].money += group.length;
      s.log.push(`${s.camera.owner + 1}号拍到 ${group.length} 只，收 ${group.length} 块`);
      s.camera = null;
    }
    if (!s.done && s.referee === to) {
      e.split = group.length > 1;
      if (e.split) s.loose = [...new Set([...s.loose, ...group])];
      s.referee = null;
      if (e.split) s.log.push("裁判把这一叠拆开了");
    }
    closed = s.done || s.rolled.length === (s.rules.edition === 2 ? 5 : Infinity) || !s.dice.length;
    if (closed) score(s);
  } else if (kind === "ticket") {
    const value = s.tickets[c].shift()!;
    p.bets.push({ color: c, value });
    Object.assign(e, { color: c, value });
    s.log.push(who + "拿了" + word[c] + "票 " + value);
  } else if (kind === "tile") {
    p.tile = { space: c, step: Number(extra) };
    Object.assign(e, { space: c, value: Number(extra) });
    s.log.push(who + "在第 " + c + " 格铺了" + tileName(s.rules, Number(extra)));
  } else if (kind === "cam") {
    s.camera = { owner: i, space: c };
    e.space = c;
    s.log.push(who + "把相机架在第 " + c + " 格");
  } else if (kind === "spot") {
    let bet: Bet;
    if (extra === "own") bet = p.bets[Number(last)];
    else {
      const color = Number(last);
      bet = { color, value: s.tickets[color].pop()! };
      p.bets.push(bet);
    }
    bet.spot = c;
    s.spots = s.spots.filter((n) => n !== c);
    Object.assign(e, { color: bet.color, spot: c, value: bet.value });
    s.log.push(who + "押" + word[bet.color] + "这一段第 " + c);
  } else if (kind === "pal") {
    p.pal = c;
    s.players[c].pal = i;
    e.with = c;
    s.log.push(who + "和 " + (c + 1) + "号搭档");
  } else {
    s[kind as "win" | "last"].push({ owner: i, color: c });
    s.log.push(who + "押了" + (kind === "win" ? "冠军" : "末名"));
  }
  if (!closed && s.rules.spicy && p.rolls && spareDice(s).length) {
    s.phase = "die";
    s.turn = i;
  }
  s.log = s.log.slice(-80);
  return s;
}
export const tileName = (r: Rules, step: number) =>
  r.edition === 2 ? (step > 0 ? "喝彩" : "嘘声") : step > 0 ? "绿洲" : "幻影";
export function view(s: State, i: number) {
  const { win, last, ...visible } = s;
  const cards = (deck: Card[]) =>
    deck.map((b) => (s.done || b.owner === i ? b.color : null));
  return {
    ...visible,
    win: cards(win),
    last: cards(last),
    legal: actions(s, i),
  };
}
