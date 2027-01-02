import { alienCount, CELLS, COLORS, GOALS, ITEMS, WORDS, type Color, type Settings } from "./data.ts";
import { TONGUES } from "./tongues.ts";
import type { Phase } from "./pace.ts";

export type Role = { side: "alien"; color: Color } | { side: "human" };
/** 说出去的一个字。not 是上面画了横线，表示“不是” */
export type Sign = { glyph: number; not?: true };
export type Gift = { who: number; cell: number; hit: boolean };
export type Event =
  | { kind: "zero"; round: 0; who: number; word: number; glyph: number }
  | { kind: "teach"; round: number; who: number; cells: number[]; replies: { aliens: number[]; sign: Sign }[] }
  | { kind: "gift"; round: number; who: number; signs: Sign[]; gifts: Gift[]; paid: number; /** 这个外星人原本想要哪件，打完才给人看 */ aim?: number | null; /** 当时每个人把这几个字听成什么，按座位放，打完才给人看 */ heard?: number[][][] };
/** 一个词下面记着哪几个星文。记了两个以上就是还没拿准 */
export type Notes = number[][];
export type Over = { why: "goal" | "chips" | "full"; winners: number[]; aliens: number[]; humans: number[]; score: number[] | null };
export type State = {
  n: number; rules: Settings; coop: boolean; roles: Role[]; aliens: number[]; humans: number[];
  items: number[]; goal: string; tongue: number[]; need: number;
  taken: (Color | null)[]; points: number[]; notes: Notes[];
  chips: number; round: number; phase: Phase; step: number;
  /** 轮到第几个地球人提问、第几个外星人收礼 */ turn: number; cells: number[]; picks: (Sign | null)[]; signs: Sign[];
  votes: (number | null)[]; gifts: Gift[]; tries: number; blackSeen: number[]; blackPaid: boolean; paid: number; /** 该扣的红筹不够 */ broke: boolean; tied: number[]; ready: boolean[];
  /** 正在要礼物的外星人想要哪件 */ aim?: number | null;
  log: Event[]; over: Over | null;
};
export type Move =
  | { type: "ASK"; word: number } | { type: "TEACH"; cells: number[] } | { type: "REPLY"; word: number; not?: boolean } | { type: "SAY"; words: { word: number; not?: boolean }[]; /** 想要哪件，结束后揭晓用 */ cell?: number }
  | { type: "GIVE"; cell: number } | { type: "STOP" } | { type: "READY" }
  | { type: "NOTE"; word: number; glyph: number; on: boolean };
const fail = (m: string): never => { throw Error(m); };
const int = (v: unknown, n: number) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < n;
const shuffle = <T>(a: readonly T[], rand: () => number) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
/** 需求图可以转四个方向 */
const turnMap = (m: string, k: number): string => k ? turnMap(Array.from({ length: CELLS }, (_, i) => m[(4 - i % 5) * 5 + Math.floor(i / 5)]).join(""), k - 1) : m;

export type Wish = "alien" | "human" | null;
export function setup(rules: Settings, n: number, rand: () => number, wishes: readonly Wish[] = []): State {
  const coop = n <= 3, k = alienCount(rules, n), score = shuffle(Array.from({ length: n }, (_, i) => i), rand).sort((a, b) => w(a) - w(b));
  function w(i: number) { return wishes[i] === "alien" ? 0 : wishes[i] === "human" ? 2 : 1; }
  const al = shuffle(score.slice(0, k), rand), roles: Role[] = Array.from({ length: n }, (_, i) => al.includes(i) ? { side: "alien", color: coop ? "g" : COLORS[al.indexOf(i)] } : { side: "human" });
  const five = coop && rules.coop === "five", side = coop ? five ? "A" : "B" : rules.hard ? "B" : "A", maps = GOALS[side], tongue = TONGUES[Math.floor(rand() * TONGUES.length)];
  const hs = roles.flatMap((r, i) => r.side === "human" ? [i] : []), first = Math.floor(rand() * hs.length);
  return {
    n, rules: { ...rules }, coop, roles, aliens: al, humans: [...hs.slice(first), ...hs.slice(0, first)],
    items: shuffle(ITEMS.map((_, i) => i), rand).slice(0, CELLS), goal: turnMap(maps[Math.floor(rand() * maps.length)], Math.floor(rand() * 4)), tongue: Array.from(tongue, c => c.charCodeAt(0) - 97), need: coop ? five ? 5 : 8 : rules.hard ? 5 : 3,
    taken: Array(CELLS).fill(null), points: Array(n).fill(0), notes: Array.from({ length: n }, () => WORDS.map(() => [])),
    chips: coop ? five ? 10 : 9 : 0, round: 0, phase: "deal", step: 0, turn: 0, cells: [], picks: Array(n).fill(null), signs: [], votes: Array(n).fill(null), gifts: [], tries: 0, blackSeen: [], blackPaid: false, paid: 0, broke: false, tied: [], ready: Array(n).fill(false), log: [], over: null,
  };
}
export const giver = (s: Pick<State, "coop" | "aliens" | "turn">) => s.aliens[s.turn];
/** 这一格是不是这个外星人还没收到的礼物 */
function wanted(s: State, alien: number, cell: number) {
  if (s.taken[cell]) return false; const c = s.goal[cell]; if (c === "K") return false; if (s.coop) return s.rules.coop === "five" || c === "G";
  const r = s.roles[alien]; return r.side === "alien" && r.color.toUpperCase() === c;
}
export const collected = (s: Pick<State, "taken">, c: Color) => s.taken.filter(x => x === c).length;
/** 现在在等谁 */
export function actors(s: State): number[] {
  switch (s.phase) {
    case "zero": case "teach": return [s.humans[s.turn]];
    case "reply": return s.aliens.filter(i => !s.picks[i]);
    case "say": return [giver(s)];
    case "give": return s.humans.filter(i => s.votes[i] === null);
    case "tidy": return s.tied.filter(i => !s.ready[i]);
    default: return [];
  }
}
/** 演出的时候点一下表示看完了，服务器等在场的真人都看完就往下走 */
export const SHOW: readonly Phase[] = ["deal", "answer", "learn", "reveal"];
const sign = (s: State, word: number, not?: boolean): Sign => not ? { glyph: s.tongue[word], not: true } : { glyph: s.tongue[word] };
const go = (s: State, phase: Phase) => { s.phase = phase; s.step++; s.ready.fill(false); };

function startRound(s: State) {
  // 红筹在轮末交完了，就不再开新的一轮
  if (s.coop && s.chips <= 0) { end(s, "chips"); return; }
  s.round++; s.turn = 0; s.blackSeen = []; s.blackPaid = false; s.cells = []; s.picks.fill(null); s.signs = []; s.gifts = []; go(s, "teach");
}
function toTeach(s: State) { s.cells = []; s.picks.fill(null); s.turn++; if (s.turn < s.humans.length) go(s, "teach"); else toSay(s, 0); }
function toSay(s: State, turn: number) {
  s.turn = turn; s.signs = []; s.gifts = []; s.votes.fill(null); s.tries = 0; s.paid = 0; s.cells = [];
  if (s.coop && payAtStart(s)) { if (s.chips <= 0) { end(s, "chips"); return; } s.chips--; }
  go(s, "say");
}
const payAtStart = (s: State) => s.rules.pay === "start" && s.rules.coop === "eight";
function afterSay(s: State) {
  if (!s.coop && s.turn + 1 < s.aliens.length) { toSay(s, s.turn + 1); return; }
  if (s.coop && !payAtStart(s)) { if (s.chips <= 0) { end(s, "chips"); return; } s.chips--; }
  startRound(s);
}
function reply(s: State) {
  const replies: { aliens: number[]; sign: Sign }[] = [];
  for (const i of s.aliens) { const p = s.picks[i]; if (!p) continue; const same = replies.find(r => r.sign.glyph === p.glyph && !!r.sign.not === !!p.not); if (same) same.aliens.push(i); else replies.push({ aliens: [i], sign: p }); }
  s.log.push({ kind: "teach", round: s.round, who: s.humans[s.turn], cells: s.cells, replies }); go(s, "learn");
}
function reveal(s: State) {
  const alien = giver(s), color = (s.roles[alien] as { color: Color }).color, got = new Set<number>(), black: number[] = [];
  // 同时揭晓：先把这一批都算完，再落到桌上，不分谁先点
  s.gifts = s.humans.flatMap(i => { const cell = s.votes[i]; if (cell === null || cell < 0) return []; const hit = wanted(s, alien, cell); if (hit) got.add(cell); else if (s.goal[cell] === "K") black.push(cell); return [{ who: i, cell, hit }]; });
  for (const g of s.gifts) if (g.hit) s.points[g.who]++;
  for (const c of got) s.taken[c] = color;
  let owe = 0;
  if (s.coop) {
    const mode = s.rules.coop === "five" ? "once" : s.rules.black;
    for (const c of black) { if (mode === "vote" || mode === "cell" && !s.blackSeen.includes(c) || mode === "once" && !s.blackPaid) owe++; s.blackPaid = true; if (!s.blackSeen.includes(c)) s.blackSeen.push(c); }
  }
  s.paid = Math.min(owe, s.chips); s.chips -= s.paid;
  s.log.push({ kind: "gift", round: s.round, who: alien, signs: s.signs, gifts: s.gifts, paid: s.paid, aim: s.aim ?? null, heard: s.roles.map((r, i) => r.side === "human" ? s.signs.map(x => s.notes[i].flatMap((g, w) => g.includes(x.glyph) ? [w] : [])) : []) });
  s.broke = owe > s.paid; s.tries++; go(s, "reveal");
}
function afterReveal(s: State) {
  const done = collected(s, (s.roles[giver(s)] as { color: Color }).color) >= s.need, broke = s.broke;
  if (s.coop && broke && !(done && s.rules.clash === "win")) { end(s, "chips"); return; }
  if (done) { end(s, "goal"); return; }
  if (s.coop && s.rules.coop === "five" && s.chips <= 0) { end(s, "chips"); return; }
  // 两人局有两次机会
  const again = s.humans.length === 1 && s.coop && s.rules.coop === "eight" && s.tries < 2 && s.votes[s.humans[0]] !== -1 && (s.rules.second === "always" || !s.gifts.some(g => g.hit));
  if (again) { s.votes.fill(null); go(s, s.rules.lock ? "give" : "say"); return; }
  if (s.taken.every((t, i) => t || s.goal[i] === "K")) { end(s, "full"); return; }
  afterSay(s);
}
/** 笔记里写对了几个：一个词下面只写了一个、而且写对了才算 */
export const right = (s: Pick<State, "tongue">, notes: Notes) => notes.filter((g, w) => g.length === 1 && g[0] === s.tongue[w]).length;
function end(s: State, why: Over["why"]) {
  const best = Math.max(...s.humans.map(i => s.points[i])), top = best > 0 ? s.humans.filter(i => s.points[i] === best) : []; // 一件都没送对，就没有人赢
  const score = null, aliens = s.aliens.filter(i => collected(s, (s.roles[i] as { color: Color }).color) >= s.need);
  s.over = { why, winners: [], aliens, humans: top, score };
  if (top.length > 1 && s.rules.tie === "notes" && !(s.coop && s.rules.coop === "five")) { s.tied = top; go(s, "tidy"); return; }
  finish(s);
}
function finish(s: State) {
  const o = s.over!;
  if (s.tied.length) { o.score = s.humans.map(i => right(s, s.notes[i])); const best = Math.max(...s.tied.map(i => right(s, s.notes[i]))); o.humans = s.tied.filter(i => right(s, s.notes[i]) === best); }
  // 两人局同进同退；三人局外星人没收齐，也不取消地球人之间的名次（规则书把两边分开算）
  if (s.humans.length === 1 && s.coop) o.humans = o.aliens.length ? s.humans : [];
  o.winners = [...o.aliens, ...o.humans]; go(s, "over");
}
/** who 是 -1、m 是 null 表示时间到了 */
export function advance(old: State, who: number, m: Move | null, _rand?: () => number): State {
  const s = structuredClone(old);
  if (m === null) { timeout(s); return s; }
  if (m.type === "NOTE") {
    if (s.roles[who]?.side !== "human") fail("外星人不用记笔记"); if (s.phase === "over") fail("这局已经结束了");
    if (!int(m.word, WORDS.length) || !int(m.glyph, WORDS.length)) fail("这一格记不了");
    if (s.over) { if (!s.tied.includes(who) || s.ready[who]) fail("笔记已经交了"); if (m.on && s.rules.tidy === "erase") fail("现在只能划掉，不能新写"); }
    const cell = s.notes[who][m.word].filter(g => g !== m.glyph); if (m.on) { if (cell.length >= 3) fail("一个词最多记 3 个，先划掉一个"); cell.push(m.glyph); } s.notes[who][m.word] = cell; return s;
  }
  if (m.type === "READY" && SHOW.includes(s.phase)) { s.ready[who] = true; return s; }
  const late = s.phase === "reply" && m.type === "REPLY" && s.aliens.includes(who);
  if (!late && !actors(s).includes(who)) fail("现在不用你操作");
  switch (m.type) {
    case "ASK": if (s.phase !== "zero") fail("现在不能直接问词"); if (!int(m.word, WORDS.length)) fail("选一个词"); ask(s, m.word); break;
    case "TEACH": {
      if (s.phase !== "teach") fail("现在不能提问"); const c = Array.isArray(m.cells) ? [...new Set(m.cells)] : [], [lo, hi] = s.rules.span === "2-4" ? [2, 4] : [1, 5];
      if (!c.every(x => int(x, CELLS)) || c.length < lo || c.length > hi) fail(`选 ${lo} 到 ${hi} 件东西`); if (!s.rules.reuse && c.some(x => s.taken[x])) fail("送出去的东西不能再拿来提问"); s.cells = c; s.picks.fill(null); go(s, "reply"); break;
    }
    case "REPLY": if (s.phase !== "reply") fail("现在不用回答"); if (!int(m.word, WORDS.length)) fail("选一个字"); if (m.not && !s.rules.teachNot) fail("回答提问时不能说“不是”"); s.picks[who] = sign(s, m.word, m.not); if (!actors(s).length) reply(s); break;
    case "SAY": {
      if (s.phase !== "say") fail("现在不能说话"); const w = Array.isArray(m.words) ? m.words : [];
      if (!w.length || w.length > 6 || !w.every(x => x && int(x.word, WORDS.length)) || new Set(w.map(x => x.word)).size !== w.length) fail("选 1 到 6 个字"); if (m.cell !== undefined && (!int(m.cell, CELLS) || !wanted(s, who, m.cell) || s.taken[m.cell])) fail("挑一件自己想要的"); s.aim = m.cell ?? null; s.signs = w.map(x => sign(s, x.word, x.not)); go(s, "give"); break;
    }
    case "GIVE": if (s.phase !== "give") fail("现在不能送礼物"); if (!int(m.cell, CELLS)) fail("选一件东西"); if (s.taken[m.cell]) fail("这件已经送出去了"); s.votes[who] = m.cell; if (!actors(s).length) reveal(s); break;
    case "STOP": if (s.phase !== "give" || s.tries < 1) fail("现在不能跳过"); afterSay(s); break;
    case "READY": if (s.phase !== "tidy") fail("现在不用交笔记"); s.ready[who] = true; if (!actors(s).length) finish(s); break;
    default: fail("没有这个操作");
  }
  return s;
}
/** 当面问来的字是明说的，替每个地球人记好 */
function ask(s: State, word: number) { for (const h of s.humans) { const c = s.notes[h][word]; if (!c.includes(s.tongue[word])) s.notes[h][word] = [s.tongue[word]]; } s.log.push({ kind: "zero", round: 0, who: s.humans[s.turn], word, glyph: s.tongue[word] }); go(s, "answer"); }
function timeout(s: State) {
  switch (s.phase) {
    case "deal": if (s.rules.zero) go(s, "zero"); else startRound(s); break;
    case "zero": next(s); break;
    case "answer": next(s); break;
    case "teach": toTeach(s); break;
    case "reply": reply(s); break;
    case "learn": toTeach(s); break;
    case "say": afterSay(s); break;
    case "give": for (const i of actors(s)) s.votes[i] = -1; if (s.tries && s.votes[s.humans[0]] === -1) afterSay(s); else reveal(s); break;
    case "reveal": afterReveal(s); break;
    case "tidy": finish(s); break;
  }
}
function next(s: State) { s.turn++; if (s.turn < s.humans.length) go(s, "zero"); else startRound(s); }

export type View = Omit<State, "goal" | "tongue" | "notes" | "picks" | "votes" | "blackSeen" | "blackPaid" | "aim"> & {
  me: number; side: "alien" | "human" | null;
  /** 外星人和结束后的所有人才有 */ goal: string | null; tongue: number[] | null;
  /** 自己的笔记；结束后能看所有人的 */ mine: Notes | null; notes: Notes[] | null;
  /** 外星人之间互相看得到正在选哪个 */ picks: (Sign | null)[] | null; replied: boolean[]; voted: boolean[]; vote: number | null;
};
/** 发给某个人看的。who 是 -1 表示旁观。没轮到他知道的东西一律不放进来 */
export function viewFor(s: State, who: number): View {
  const { goal, tongue, notes, picks, votes, blackSeen: _a, blackPaid: _b, aim: _c, over, ...rest } = s, side = s.roles[who]?.side ?? null, end = s.phase === "over", all = end || side === "alien";
  return structuredClone({
    ...rest, log: end ? s.log : s.log.map(e => e.kind === "gift" ? { ...e, aim: undefined, heard: undefined } : e), over: end ? over : null, me: who, side, goal: all ? goal : null, tongue: all ? tongue : null,
    mine: side === "human" ? notes[who] : null, notes: end ? notes : null,
    picks: side === "alien" ? picks : null, replied: s.roles.map((r, i) => r.side === "alien" && !!picks[i]), voted: votes.map(v => v !== null), vote: side === "human" ? votes[who] : null,
  });
}
