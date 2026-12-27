import { cards } from "./data.ts";
import { norm, judge, majority } from "./judge.ts";
import { settings, type Settings } from "./protocol.ts";
import type { Phase } from "./pace.ts";
type Gift = { card: number; id: string; up: boolean; history: string[] };
export type State = {
  rules: Settings;
  phase: Phase;
  shop: Gift[];
  hands: Gift[][];
  pen: Gift[][];
  fly: Gift | null;
  from: number;
  to: number;
  round: number;
  total: number[];
  ready: boolean[];
  claim: string;
  timeout: boolean;
  votes: number[];
  right: boolean | null;
  used: string[];
  loser: number;
  over: boolean;
  step: number;
  seed: number;
  first: number;
  firstNaming: boolean;
};
export type Move = {
  type: "READY" | "SEND" | "ACCEPT" | "DENY" | "YES" | "NO" | "TARGET" | "BIND";
  text?: string;
  target?: number;
};
export function pool(r: Settings) {
  return cards.flatMap((c, i) =>
    (r.edition === "mixed"
      ? c.edition !== "incognito"
      : r.edition === c.edition) &&
    (r.color === "all" || r.color === c.color) &&
    (r.any || c.direction !== "any")
      ? [i]
      : [],
  );
}
export function problem(raw: Settings, n: number) {
  if (n < 2 || n > 8) return "需要 2 到 8 人，可以加电脑";
  const r = settings(raw, n),
    need = n * (r.holding + 2) + 1,
    count = pool(r).length;
  return count < need
    ? "至少需要 " +
        need +
        " 张，当前只有 " +
        count +
        " 张，请改用双色或减少起手件数。"
    : "";
}
// 初始洗牌与牌背标识分开，服务器传入随机种子和独立编号源。
function random(s: { seed: number }) {
  s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0;
  return s.seed / 4294967296;
}
export function setup(
  raw: Settings,
  n: number,
  seed: number,
  id: () => string,
  first = 0,
  round = 1,
  total = Array(n).fill(0) as number[],
): State {
  const rules = settings(raw, n),
    err = problem(rules, n);
  if (err) throw Error(err);
  const shop = pool(rules).map((card) => ({
    card,
    id: id(),
    up: true,
    history: [] as string[],
  }));
  const rng = { seed };
  for (let i = shop.length - 1; i > 0; i--) {
    const j = Math.floor(random(rng) * (i + 1));
    [shop[i], shop[j]] = [shop[j], shop[i]];
  }
  const hands = Array.from({ length: n }, () => shop.splice(-rules.holding));
  return {
    rules,
    shop,
    hands,
    pen: hands.map(() => []),
    fly: null,
    from: first,
    to: -1,
    round,
    total,
    ready: Array(n).fill(false),
    claim: "",
    timeout: false,
    votes: [],
    right: null,
    used: [],
    loser: -1,
    phase: "memo",
    over: false,
    step: 0,
    seed: rng.seed,
    first,
    firstNaming: false,
  };
}
export function actors(
  s: Pick<State, "phase" | "ready" | "from" | "to" | "votes">,
) {
  switch (s.phase) {
    case "memo":
      return s.ready.flatMap((r, i) => (r ? [] : [i]));
    case "choose":
    case "bind":
    case "write":
    case "appeal":
      return [s.from];
    case "offer":
    case "judge":
      return [s.to];
    case "vote":
      return s.votes.flatMap((v, i) =>
        v === 0 && i !== s.from && i !== s.to ? [i] : [],
      );
    default:
      return [];
  }
}
export function advance(
  old: State,
  seat: number,
  move: Move | null,
  id: () => string,
): State {
  const s = { ...old, step: old.step + 1 },
    n = s.hands.length,
    g = s.fly,
    r = s.rules;
  const ok = (v: unknown, msg = "当前不能这样操作") => {
    if (!v) throw Error(msg);
  };
  const action = move?.type;
  if (move) ok(actors(s).includes(seat));
  const text =
    typeof move?.text === "string"
      ? Array.from(move.text.trim().replace(/[\p{Cc}\p{Cf}]/gu, ""))
          .slice(0, 12)
          .join("")
      : "";
  function draw(from: number, fresh: boolean) {
    s.firstNaming = false;
    s.from = from;
    s.to = -1;
    s.loser = -1;
    s.claim = "";
    s.right = null;
    s.timeout = false;
    s.votes = [];
    if (fresh) {
      s.shop = s.shop.slice();
      s.fly = s.shop.pop()!;
    } else {
      s.fly = s.hands[from][0];
      s.hands = s.hands.map((h, i) => (i === from ? h.slice(1) : h));
    }
    if (s.fly.up) s.phase = "show";
    else flip();
  }
  function offer() {
    s.phase = s.claim ? "offer" : "write";
  }
  function flip() {
    const c = s.fly!,
      d = cards[c.card].direction;
    if (c.up) s.fly = { ...c, up: false, id: id() };
    if (d === "any") {
      s.phase = "choose";
      return;
    }
    s.to = (s.from + (d === "left" ? 1 : n - 1)) % n;
    offer();
  }
  function result(right: boolean) {
    s.right = right;
    s.loser = right ? s.to : s.from;
    s.phase = "penalty";
    s.pen = s.pen.map((h, i) =>
      i === s.loser ? [...h, { ...g!, up: true }] : h,
    );
    s.fly = null;
    s.claim = "";
  }
  switch (s.phase) {
    case "memo":
      ok(move && action === "READY");
      s.ready = s.ready.map((v, i) => i === seat || v);
      if (s.ready.every(Boolean)) draw(s.from, true);
      break;
    case "show":
      if (r.edition === "incognito") s.phase = "bind";
      else flip();
      break;
    case "bind": {
      ok(!move || action === "BIND");
      let label = text;
      if (!move) {
        let i = 1;
        while (s.used.includes("访客" + i)) i++;
        label = "访客" + i;
        s.timeout = true;
      }
      const key = norm(label);
      ok(key && !s.used.includes(key), "这个名字已用过或为空，请换一个");
      s.used = [...s.used, key];
      s.firstNaming = true;
      s.claim = label;
      s.fly = { ...g!, history: [key] };
      s.phase = "named";
      break;
    }
    case "named":
      flip();
      break;
    case "choose": {
      const t = move ? move.target! : (s.from + 1) % n;
      ok(
        (!move || action === "TARGET") &&
          Number.isInteger(t) &&
          t >= 0 &&
          t < n &&
          t !== s.from,
      );
      s.to = t;
      offer();
      break;
    }
    case "write":
      ok(!move || (action === "SEND" && (r.speech || text)));
      s.timeout = !move;
      s.claim = !move ? "想不起来了" : r.speech ? "听他说的" : text;
      offer();
      break;
    case "offer":
      ok(!move || action === "ACCEPT" || action === "DENY");
      if (action === "DENY") {
        s.phase = "pause";
        break;
      }
      {
        const gift =
          r.edition === "incognito" && !r.speech
            ? { ...g!, history: [...g!.history, norm(s.claim)] }
            : g!;
        s.hands = s.hands.map((h, i) => (i === s.to ? [...h, gift] : h));
        s.fly = null;
        s.claim = "";
        s.phase = "accept";
      }
      break;
    case "accept":
      draw(s.to, false);
      break;
    case "pause":
      s.fly = { ...g!, up: true };
      s.phase = "reveal";
      s.right =
        s.firstNaming && !s.timeout && !r.speech
          ? true
          : judge(
              g!.card,
              s.claim,
              s.firstNaming && r.nameMode !== "fixed" ? [] : g!.history,
              s.used,
              r.nameMode,
              r.speech,
              s.timeout,
              r.edition,
            );
      break;
    case "reveal":
      if (s.right === null) s.phase = "judge";
      else result(s.right);
      break;
    case "judge":
      ok(!move || action === "YES" || action === "NO");
      if (action === "NO") s.phase = "appeal";
      else result(true);
      break;
    case "appeal":
      ok(!move || action === "YES" || action === "NO");
      if (action !== "NO") result(false);
      else if (n === 2) result(true);
      else {
        s.phase = "vote";
        s.votes = Array(n).fill(0);
      }
      break;
    case "vote":
      ok(!move || action === "YES" || action === "NO");
      if (move)
        s.votes = s.votes.map((v, i) =>
          i === seat ? (action === "YES" ? 1 : -1) : v,
        );
      if (!move || !actors(s).length) result(majority(s.votes));
      break;
    case "penalty":
      if (s.pen[s.loser].length < 3) draw(s.loser, true);
      else {
        s.total = s.total.map((v, i) => v + s.pen[i].length);
        s.over = !r.series || s.round === n;
        s.phase = s.over ? "end" : "round";
      }
      break;
    case "round":
      return setup(r, n, s.seed, id, (s.first + 1) % n, s.round + 1, s.total);
    default:
      throw Error("本局已结束");
  }
  return s;
}
const show = (g: Gift) => {
  const c = cards[g.card];
  return g.up
    ? { id: g.id, file: c.file, name: c.name }
    : { id: g.id, edition: c.edition, direction: c.direction, color: c.color };
};
export function viewFor(s: State) {
  return {
    phase: s.phase,
    from: s.from,
    to: s.to,
    ready: s.ready,
    round: s.round,
    total: s.total,
    step: s.step,
    loser: s.loser,
    waiting: actors(s),
    shop: s.shop.length,
    top: s.shop.length ? show(s.shop.at(-1)!) : null,
    hands: s.hands.map((h) => h.map(show)),
    pen: s.pen.map((h) => h.map(show)),
    fly: s.fly && show(s.fly),
    claim: [
      "named",
      "offer",
      "pause",
      "reveal",
      "judge",
      "appeal",
      "vote",
    ].includes(s.phase)
      ? s.claim
      : "",
    right: s.right,
    // 翻开以后才告诉大家它原来叫什么
    named: s.fly?.up && s.rules.edition === "incognito" && s.rules.nameMode === "fixed" && !s.rules.speech && ["reveal", "judge", "appeal", "vote"].includes(s.phase) ? (s.fly.history[0] ?? "") : "",
  };
}
export type View = ReturnType<typeof viewFor>;
