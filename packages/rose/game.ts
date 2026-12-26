// V4 • 2023 JP final S1 pp.2–11, S3. Identity counts & thresholds: data/boards.csv S1/S7,S8,S7,S6,S7,S23+24.
export const names = ["白蔷薇", "司教", "信者", "巨刃", "双刃", "暗刃", "幽魂"];
export const effects = [
  "遇刃即败，否则进入安全区",
  "花苞 · 遇刃死亡，否则献祭",
  "花苞 · 遇刃死亡，否则献祭",
  "血刃 · 击杀本轮花苞与白蔷薇",
  "血刃 · 击杀本轮花苞与白蔷薇",
  "血刃 · 击杀本轮花苞与白蔷薇",
  "不参与结算，揭示后移出",
];
export const magic = [
  "",
  "指定一人必须出牌",
  "原地翻牌，公开归属",
  "右邻随机出牌",
  "左邻随机出牌",
  "指定两人，后者跟随先者出或过",
  "选择最先或最后行动",
  "赠予一人备用幽魂",
  "左右邻座必须出牌",
  "暗刃得知白蔷薇与司教所在的两席",
  "全员行动后可指定一人换牌",
  "私看一人随机一张手牌",
  "指定一人必须出牌",
];
export const boards = [
  [3, 4],
  [4, 4],
  [4, 6],
  [5, 6],
  [5, 7],
  [6, 7],
];
export const blood = (r: number) => r >= 3 && r <= 5;
export type Phase =
  "夜幕" | "传金币" | "施法" | "暗出" | "指定换牌" | "换牌" | "揭幕" | "终局";
type Reveal = {
  round: number;
  crystal: number;
  coin: number;
  cards: { card: number; seat?: number }[];
  dead: number;
  given: number;
};
export function deal(n: number, random: (max: number) => number) {
  if (!boards[n - 5]) throw Error("需要 5 至 10 人");
  const seats = Array.from({ length: n }, (_, i) => i);
  const pool = [0, 1, 4, 5, 2, 2, 3, 2, 3, 2].slice(0, n);
  const bag = Array.from({ length: 12 }, (_, i) => i + 1);
  const players = seats.map(() => {
    let role = pool.splice(random(pool.length), 1)[0];
    return {
      role,
      crystal: bag.splice(random(bag.length), 1)[0],
      used: false,
      hand: [role, 2, role === 4 ? 4 : 6],
      peek: "",
    };
  });
  return {
    players,
    seats,
    coin: random(n),
    phase: "夜幕" as Phase,
    ready: [] as number[],
    order: [] as number[],
    targets: [] as number[],
    played: seats.map(() => -2),
    history: [] as Reveal[],
    given: 0,
    dead: 0,
    safe: false,
    spare: true,
    reason: "",
    win: "",
  };
}
export type State = ReturnType<typeof deal>;
const power = (s: State) => s.players[s.coin].crystal;
const eligible = (s: State) =>
  s.order.filter((i) => i !== s.coin && s.players[i].hand.length);
const together = (s: State) => s.order.filter((i) => s.targets.includes(i));
export function choices(s: State, i: number): number[] {
  const p = s.players[i],
    m = power(s);
  if (!p) return [];
  switch (s.phase) {
    case "夜幕":
    case "揭幕":
      return s.ready.includes(i) ? [] : [-1];
    case "传金币":
      return i === s.coin
        ? s.seats.filter((j) => j !== i && !s.players[j].used)
        : [];
    case "施法":
      return i !== s.coin
        ? []
        : m === 6
          ? [0, 1]
          : m === 7
            ? s.seats.filter((j) => i !== j)
            : eligible(s).filter((j) => !s.targets.includes(j));
    case "指定换牌":
      return i === s.coin
        ? [...eligible(s).filter((j) => s.played[j] >= 0), -1]
        : [];
    case "换牌":
      return i === s.targets[0] ? p.hand.map((_, k) => k) : [];
    case "暗出": {
      if (i !== s.order.find((j) => s.played[j] === -2)) return [];
      const pair = together(s),
        bound = m === 5 && i === pair[1];
      const must = bound || (m !== 5 && s.targets.includes(i));
      return [...p.hand.map((_, k) => k), ...(must ? [] : [-1])];
    }
    default:
      return [];
  }
}
export function score(s: State, random: (max: number) => number) {
  const cards = s.order
    .filter((i) => s.played[i] >= 0)
    .map((i) =>
      power(s) === 2 ? { card: s.played[i], seat: i } : { card: s.played[i] },
    );
  if (power(s) !== 2)
    for (let i = cards.length - 1; i > 0; i--) {
      let j = random(i + 1);
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
  const buds = cards.filter((c) => c.card === 1 || c.card === 2).length,
    blade = cards.some((c) => blood(c.card)),
    rose = cards.some((c) => !c.card);
  const given = blade ? 0 : buds,
    dead = blade ? buds : 0;
  s.given += given;
  s.dead += dead;
  s.safe ||= rose && !blade;
  s.history.push({
    round: s.history.length + 1,
    coin: s.coin,
    crystal: power(s),
    cards,
    given,
    dead,
  });
  const [a, b] = boards[s.players.length - 5];
  if (blade && rose) {
    s.win = "血刃";
    s.reason = "白蔷薇与血刃同时现身";
  } else if (s.dead >= b) {
    s.win = "血刃";
    s.reason = "死亡人数达到上限";
  } else if (s.safe && s.given >= a) {
    s.win = "白方";
    s.reason = "白蔷薇安全，献祭达标";
  } else if (s.history.length === s.players.length) {
    const left = s.players.some(
      (p) => !blood(p.role) && p.hand.some((c) => c <= 2),
    );
    s.win = left ? "血刃" : "白方";
    s.reason = left
      ? "水晶耗尽，白方仍持花苞或白蔷薇"
      : "水晶耗尽，白方已送出所有花苞和白蔷薇";
  }
  s.phase = "揭幕";
  s.ready = [];
}
function advance(s: State, random: (max: number) => number) {
  const m = power(s),
    n = s.players.length;
  s.phase = "暗出";
  for (const i of s.order) {
    if (s.played[i] !== -2) continue;
    const hand = s.players[i].hand,
      pair = together(s);
    if (!hand.length || (m === 5 && pair[1] === i && s.played[pair[0]] === -1))
      s.played[i] = -1;
    else if (
      (m === 3 && i === (s.coin + n - 1) % n) ||
      (m === 4 && i === (s.coin + 1) % n)
    )
      s.played[i] = hand.splice(random(hand.length), 1)[0];
    else return;
  }
  if (m === 10 && eligible(s).some((i) => s.played[i] >= 0))
    s.phase = "指定换牌";
  else score(s, random);
}
export function move(
  old: State,
  i: number,
  x: number,
  random: (max: number) => number,
) {
  if (!choices(old, i).includes(x)) throw Error("当前不能这样行动");
  const s = structuredClone(old),
    n = s.players.length;
  switch (s.phase) {
    case "夜幕":
    case "揭幕":
      s.ready.push(i);
      if (s.ready.length === n) {
        s.ready = [];
        s.phase = s.win ? "终局" : "传金币";
        s.played.fill(-2);
        s.targets = [];
      }
      break;
    case "传金币": {
      s.coin = x;
      s.players[x].used = true;
      s.order = s.seats.map((k) => (x + k) % n);
      const m = power(s),
        count = eligible(s).length;
      if (m === 8) s.targets = [s.order[1], s.order[n - 1]];
      if (m === 9)
        s.players.find((p) => p.role === 5)!.peek +=
          " 白蔷薇与司教在 " +
          seatsText(s.seats.filter((j) => s.players[j].role < 2));
      if (
        m === 6 ||
        (m === 7 && s.spare) ||
        (m === 5 && count >= 2) ||
        ([1, 11, 12].includes(m) && count)
      )
        s.phase = "施法";
      else advance(s, random);
      break;
    }
    case "施法": {
      const m = power(s);
      if (m === 6) {
        if (x) s.order.push(s.order.shift()!);
      } else if (m === 7) {
        s.players[x].hand.push(6);
        s.spare = false;
      } else if (m === 11) {
        const h = s.players[x].hand;
        s.players[i].peek +=
          " " + (x + 1) + " 号手中有 " + names[h[random(h.length)]];
      } else s.targets.push(x);
      if (m !== 5 || s.targets.length === 2) advance(s, random);
      break;
    }
    case "暗出":
      s.played[i] = x < 0 ? -1 : s.players[i].hand.splice(x, 1)[0];
      advance(s, random);
      break;
    case "指定换牌":
      if (x < 0) score(s, random);
      else {
        s.targets = [x];
        s.phase = "换牌";
      }
      break;
    case "换牌":
      s.played[i] = s.players[i].hand.splice(x, 1, s.played[i])[0];
      score(s, random);
  }
  return s;
}
export const seatsText = (ids: number[]) =>
  ids.map((i) => i + 1 + "号").join("、");
export function view(s: State, i: number) {
  const p = s.players[i],
    open = (r: number) => [0, 1, 3, 4].includes(r);
  return {
    me: i,
    own: p,
    awake: open(p.role) ? s.seats.filter((j) => open(s.players[j].role)) : [],
    phase: s.phase,
    coin: s.coin,
    targets: s.targets,
    history: s.history,
    given: s.given,
    dead: s.dead,
    safe: s.safe,
    win: s.win,
    reason: s.reason,
    options: choices(s, i),
    players: s.players.map((q, j) => ({
      count: q.hand.length,
      crystal: q.used ? q.crystal : 0,
      role: s.phase === "终局" ? q.role : -1,
      status: s.played[j] === -2 ? "" : s.played[j] < 0 ? "过" : "已出",
      acting: !!choices(s, j).length,
    })),
  };
}
export type View = ReturnType<typeof view>;
