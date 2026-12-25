import { cardName, DECK, isCard } from "./cards.ts";
export * from "./cards.ts";

/** 竞争：3–6 人各出一张，对上就得分。合作：2–6 人，主答者出一张，其余人一起猜一张。 */
export type Mode = "versus" | "coop";
export const VERSUS_POINTS = [1, 1, 1, 2, 2] as const, SLOTS = 6, COOP_MAX = 9, SAY_MAX = 24;
export interface Options { mode: Mode; /** 合作打几轮；竞争固定五轮 */ rounds: number }
export type Rng = (n: number) => number;
/** 一轮打完的记录。竞争：每人一张；合作：lead 的那张和大家交的那张 */
export interface Record_ { line: (number | null)[]; picks: (number | null)[]; gains: number[]; lead: number | null; team: number | null; hit: boolean }
export interface State {
  n: number; mode: Mode; rounds: number; round: number;
  /** think 竞争暗选；lead 主答者暗选；team 其余人商量；show 亮牌；over 结束 */
  phase: "think" | "lead" | "team" | "show" | "over";
  deck: number[]; line: (number | null)[]; score: number[];
  /** 竞争和主答者交的牌；null 是时间到了没挂 */
  picks: (number | null)[]; done: boolean[];
  lead: number | null; /** 合作里最后交牌的人 */ pen: number | null;
  /** 猜的人各自的建议，全桌看得见 */ ideas: (number | null)[]; team: number | null;
  says: (string | null)[]; ready: boolean[]; log: Record_[]; winners: number[];
}
export type Move = { type: "PICK"; card: number } | { type: "UNDO" } | { type: "IDEA"; card: number } | { type: "PEN"; seat: number } | { type: "SAY"; text: string } | { type: "NEXT" };
const fail = (m: string): never => { throw Error(m); };
const shuffle = <T,>(a: T[], r: Rng) => { for (let i = a.length - 1; i > 0; i--) { const j = r(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const limits = (mode: Mode) => mode === "versus" ? { min: 3, max: 6 } : { min: 2, max: 6 };

function deal(s: State, r: Rng) {
  // 五张题牌和问号一起洗，再依次翻开，所以问号可能在任何一格
  s.line = shuffle([...s.deck.splice(0, 5), null], r); const empty = <T,>(v: T) => Array.from({ length: s.n }, () => v);
  s.picks = empty(null); s.done = empty(false); s.ideas = empty(null); s.says = empty(null); s.ready = empty(false); s.team = null;
  if (s.mode === "coop") { s.phase = "lead"; s.pen = null; } else s.phase = "think";
}
export function setup(n: number, o: Options, r: Rng, starter = 0): State {
  const { min, max } = limits(o.mode); if (n < min || n > max) fail(o.mode === "versus" ? "各选各的要 3 到 6 个人，两个人请选「一起猜」" : "一起猜要 2 到 6 个人");
  const s: State = { n, mode: o.mode, rounds: o.mode === "versus" ? 5 : Math.min(COOP_MAX, Math.max(1, o.rounds)), round: 1, phase: "think", deck: shuffle(Array.from({ length: DECK }, (_, i) => i), r), line: [], score: Array(n).fill(0), picks: [], done: [], lead: o.mode === "coop" ? starter : null, pen: null, ideas: [], team: null, says: [], ready: [], log: [], winners: [] };
  deal(s, r); return s;
}
/** 台面上已经有的那张不能再选 */
export const taken = (line: (number | null)[], card: number) => line.includes(card);
export const worth = (s: Pick<State, "mode" | "round">) => s.mode === "versus" ? VERSUS_POINTS[s.round - 1] : 1;
/** 至少两个人交了一模一样的才算对上；没交的、交了台面上已有的都不算 */
export function matched(picks: (number | null)[], line: (number | null)[] = []) { return picks.map((c, i) => c !== null && !taken(line, c) && picks.some((d, j) => i !== j && c === d)); }

function reveal(s: State) {
  let gains = Array(s.n).fill(0) as number[], hit = false;
  if (s.mode === "versus") { const w = worth(s); gains = matched(s.picks, s.line).map(ok => ok ? w : 0); hit = gains.some(Boolean); s.score = s.score.map((v, i) => v + gains[i]); }
  else { hit = s.team !== null && s.team === s.picks[s.lead!]; if (hit) { gains = gains.map(() => 1); s.score = s.score.map(v => v + 1); } }
  s.log.push({ line: [...s.line], picks: [...s.picks], gains, lead: s.lead, team: s.team, hit }); s.phase = "show"; s.ready = s.ready.map(() => false);
}
function toTeam(s: State) { s.phase = "team"; s.pen = (s.lead! + 1) % s.n; }
const check = (s: State, c: unknown) => { if (!isCard(c)) fail("没有这张肖像"); if (taken(s.line, c as number)) fail(`${cardName(c as number)}已经挂在墙上了，换一张`); return c as number; };

export function apply(s: State, seat: number, m: Move, r: Rng) {
  if (!Number.isInteger(seat) || seat < 0 || seat >= s.n) fail("请先坐下");
  switch (m.type) {
    case "PICK": {
      const c = check(s, m.card);
      if (s.phase === "think") { s.picks[seat] = c; s.done[seat] = true; if (s.done.every(Boolean)) reveal(s); return; }
      if (s.phase === "lead") { if (seat !== s.lead) fail("现在由主答的人选"); s.picks[seat] = c; s.done[seat] = true; toTeam(s); return; }
      if (s.phase === "team") { if (seat === s.lead) fail("你是主答的人，等大家来猜"); if (seat !== s.pen) fail("这张由拿笔的人来交，你可以先挂出建议"); s.ideas[seat] = c; s.team = c; reveal(s); return; }
      return fail("这一轮已经亮牌了");
    }
    case "UNDO": if (s.phase !== "think" || !s.done[seat]) fail("现在不能改了"); s.done[seat] = false; s.picks[seat] = null; return;
    case "IDEA": if (s.phase !== "team") fail("现在不用提建议"); if (seat === s.lead) fail("你是主答的人，不能提示"); s.ideas[seat] = check(s, m.card); return;
    case "PEN": if (s.phase !== "team" || seat === s.lead) fail("现在不能换人交牌"); if (!Number.isInteger(m.seat) || m.seat < 0 || m.seat >= s.n || m.seat === s.lead) fail("这个人不能交牌"); s.pen = m.seat; return;
    case "SAY": { if (s.phase !== "show") fail("亮牌以后再说理由"); const t = typeof m.text === "string" ? Array.from(m.text.replace(/[\p{Cc}\p{Cf}]/gu, " ").trim()).slice(0, SAY_MAX).join("") : ""; if (!t) fail("先写一句理由"); s.says[seat] = t; return; }
    case "NEXT": if (s.phase !== "show") fail("还没亮牌"); s.ready[seat] = true; if (s.ready.every(Boolean)) next(s, r); return;
    default: fail("没有这个操作");
  }
}
export function next(s: State, r: Rng) {
  if (s.phase !== "show") return;
  if (s.round >= s.rounds) { s.phase = "over"; const best = Math.max(...s.score); s.winners = s.mode === "versus" ? s.score.flatMap((v, i) => v === best ? [i] : []) : s.log.every(x => x.hit) ? s.score.map((_, i) => i) : []; return; }
  s.round++; if (s.mode === "coop") s.lead = (s.lead! + 1) % s.n; deal(s, r);
}
/** 时间到，或者人一直不在：不替人猜。竞争算没挂；主答者没选就换下一个人主答；大家没交就用建议最多的那张。 */
export function pass(s: State, seat: number, r: Rng) {
  if (s.phase === "think" && !s.done[seat]) { s.picks[seat] = null; s.done[seat] = true; if (s.done.every(Boolean)) reveal(s); }
  else if (s.phase === "lead" && seat === s.lead) s.lead = (s.lead + 1) % s.n;
  else if (s.phase === "team") { s.team = popular(s); reveal(s); }
  else if (s.phase === "show" && !s.ready[seat]) { s.ready[seat] = true; if (s.ready.every(Boolean)) next(s, r); }
}
/** 建议最多的一张；一样多就听拿笔的人 */
export function popular(s: Pick<State, "ideas" | "pen">) {
  const m = new Map<number, number>(); for (const c of s.ideas) if (c !== null) m.set(c, (m.get(c) ?? 0) + 1);
  const best = Math.max(0, ...m.values()), top = [...m].filter(x => x[1] === best).map(x => x[0]), mine = s.pen === null ? null : s.ideas[s.pen]; return !top.length ? null : mine !== null && top.includes(mine) ? mine : top[0];
}
/** 还在等谁 */
export function waiting(s: State): number[] {
  const all = Array.from({ length: s.n }, (_, i) => i);
  switch (s.phase) { case "think": return all.filter(i => !s.done[i]); case "lead": return [s.lead!]; case "team": return [s.pen!]; case "show": return all.filter(i => !s.ready[i]); default: return []; }
}
export interface View extends Omit<State, "deck" | "picks"> { /** 亮牌前只有自己那张，别人的是 null */ picks: (number | null)[]; left: number; me: number }
export function viewFor(s: State, me: number): View {
  const { deck, ...rest } = structuredClone(s), open = s.phase === "show" || s.phase === "over";
  return { ...rest, picks: rest.picks.map((c, i) => open || i === me ? c : null), left: deck.length, me };
}
export const ranking = (s: State) => s.score.map((v, i) => [i, v] as const).sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(x => x[0]);
