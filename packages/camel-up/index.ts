/** 2014_base_EN.pdf pp.2–4. Track stacks run bottom to top. */
export const source = {
  source_level: "B",
  source_ref: "2014_base_EN.pdf pp.2–4",
  status: "CONFIRMED",
} as const;
export const colors = ["白", "蓝", "绿", "黄", "橙"];
export type Action =
  | "roll"
  | `ticket:${number}`
  | `win:${number}`
  | `last:${number}`
  | `tile:${number}:${1 | -1}`;
type Card = { owner: number; color: number };
type Tile = { space: number; step: number };
const fresh = () => ({
  dice: colors.map((_, i) => i),
  rolled: [] as number[][],
  tickets: colors.map(() => [5, 3, 2]),
});
function check(ok: unknown): asserts ok {
  if (!ok) throw Error("无效操作");
}
export function start(
  count: number,
  turn: number,
  draw: (size: number) => number,
) {
  check(
    Number.isInteger(count) &&
      count >= 2 &&
      count <= 8 &&
      Number.isInteger(turn) &&
      turn >= 0 &&
      turn < count,
  );
  const track = Array.from({ length: 20 }, (): number[] => []);
  const pool = fresh().dice;
  while (pool.length) {
    const [color] = pool.splice(draw(pool.length), 1);
    track[1 + draw(3)].push(color);
  }
  return {
    ...fresh(),
    track,
    turn,
    leg: 1,
    done: false,
    version: 0,
    log: [] as string[],
    win: [] as Card[],
    last: [] as Card[],
    players: Array.from({ length: count }, () => ({
      money: 3,
      tile: null as Tile | null,
      rolls: 0,
      bets: [] as number[][],
    })),
  };
}
export type State = ReturnType<typeof start>;
export const rank = (s: State) => s.track.flat().reverse();
export function actions(s: State, i: number): Action[] {
  if (s.done || s.turn !== i) return [];
  const list: Action[] = ["roll"];
  colors.forEach((_, c) => {
    if (s.tickets[c].length) list.push(`ticket:${c}`);
    if (![...s.win, ...s.last].some((b) => b.owner === i && b.color === c))
      list.push(`win:${c}`, `last:${c}`);
  });
  for (let n = 2; n <= 16; n++) {
    if (
      !s.track[n].length &&
      !s.players.some(
        (p, j) => p.tile && Math.abs(p.tile.space - n) <= (j === i ? 0 : 1),
      )
    )
      list.push(`tile:${n}:1`, `tile:${n}:-1`);
  }
  return list;
}
function score(s: State) {
  const order = rank(s);
  s.log.push("第" + s.leg + "段排名 " + order.map((c) => colors[c]).join("、"));
  s.players.forEach((p, i) => {
    const amount = p.bets.reduce(
      (sum, [c, v]) => sum + (c === order[0] ? v : c === order[1] ? 1 : -1),
      p.rolls,
    );
    p.money = Math.max(0, p.money + amount);
    s.log.push(i + 1 + "号赛段净额 " + amount + "，余额 " + p.money);
    if (!s.done) Object.assign(p, { tile: null, rolls: 0, bets: [] });
  });
  if (!s.done) {
    Object.assign(s, fresh());
    s.leg++;
    return;
  }
  for (const deck of [s.win, s.last]) {
    let hits = 0;
    for (const { owner, color } of deck) {
      const delta =
        color === order[deck === s.win ? 0 : 4]
          ? ([8, 5, 3, 2][hits++] ?? 1)
          : -1;
      const p = s.players[owner];
      p.money = Math.max(0, p.money + delta);
      s.log.push(
        owner +
          1 +
          "号押" +
          (deck === s.win ? "冠军" : "末名") +
          colors[color] +
          " " +
          delta +
          "，余额 " +
          p.money,
      );
    }
  }
}
export function play(
  prev: State,
  i: number,
  action: Action,
  draw: (size: number) => number,
) {
  check(actions(prev, i).includes(action));
  const s = structuredClone(prev),
    p = s.players[i];
  const [kind, arg, step] = action.split(":"),
    c = Number(arg),
    who = i + 1 + "号";
  s.turn = (i + 1) % s.players.length;
  s.version++;
  if (kind === "roll") {
    const [color] = s.dice.splice(draw(s.dice.length), 1),
      steps = 1 + draw(3);
    p.rolls++;
    s.rolled.push([color, steps]);
    const from = s.track.findIndex((row) => row.includes(color));
    const unit = s.track[from].splice(s.track[from].indexOf(color));
    let to = from + steps;
    const owner = s.players.findIndex((q) => q.tile?.space === to);
    const offset = s.players[owner]?.tile?.step ?? 0;
    if (offset) s.players[owner].money++;
    to += offset;
    if (offset < 0) s.track[to].unshift(...unit);
    else s.track[to].push(...unit);
    s.log.push(
      who +
        "掷出" +
        colors[color] +
        steps +
        "，" +
        from +
        " → " +
        to +
        (offset ? "，" + (owner + 1) + "号地形 +1" : ""),
    );
    s.done = to > 16;
    if (s.done || !s.dice.length) score(s);
  } else if (kind === "ticket") {
    const v = s.tickets[c].shift()!;
    p.bets.push([c, v]);
    s.log.push(who + "取" + colors[c] + v + "票");
  } else if (kind === "tile") {
    p.tile = { space: c, step: Number(step) };
    s.log.push(
      who + "放置" + (Number(step) > 0 ? "绿洲" : "海市蜃楼") + "至" + c,
    );
  } else if (kind === "win" || kind === "last") {
    s[kind].push({ owner: i, color: c });
    s.log.push(who + "封存" + (kind === "win" ? "冠军" : "末名") + "预测");
  }
  s.log = s.log.slice(-80);
  return s;
}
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
