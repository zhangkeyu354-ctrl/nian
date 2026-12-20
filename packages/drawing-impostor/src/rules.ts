/** Classic web profile. See docs/drawing-impostor/DECISIONS.md: defaults not asserted as original. */
export const RULE_VERSION = 1;
export const ROOM_MIN = 3;
export const ROOM_MAX = 12;
export type Role = "crew" | "impostor";
export type Phase = "ROLE" | "DRAW" | "VOTE" | "DAY" | "NIGHT" | "DAWN" | "RESULT";
export type Winner = Role | "draw";
export type Rules = {
  impostors: number;
  draw: number;
  vote: number;
  night: number;
  reveal: "end" | "immediate";
  prompts: "pack" | "friends";
  pack?: string;
};
export const DEFAULT_RULES: Rules = { impostors: 1, draw: 60, vote: 45, night: 15, reveal: "end", prompts: "pack" };
export const maxImpostors = (players: number) => Math.min(3, Math.max(0, Math.floor((players - 1) / 2)));
export const legalSize = (players: number, impostors: number) =>
  Number.isInteger(players) && players >= ROOM_MIN && players <= ROOM_MAX &&
  Number.isInteger(impostors) && impostors >= 1 && impostors <= maxImpostors(players);
export function validateRules(input: Partial<Rules>): Rules {
  const s = { ...DEFAULT_RULES, ...input };
  const within = (v: number, a: number, b: number) => Number.isInteger(v) && v >= a && v <= b;
  if (!within(s.impostors, 1, 3) || !within(s.draw, 30, 150) || !within(s.vote, 20, 90) || !within(s.night, 8, 45) ||
    !["end", "immediate"].includes(s.reveal) || !["pack", "friends"].includes(s.prompts)) throw Error("房规范围不正确");
  if (s.pack !== undefined && (typeof s.pack !== "string" || Array.from(s.pack).length > 20)) throw Error("题包名称无效");
  return { impostors: s.impostors, draw: s.draw, vote: s.vote, night: s.night, reveal: s.reveal, prompts: s.prompts, ...(s.pack ? { pack: s.pack } : {}) };
}
export type Glyph = string | null;
export type Prompt = { id: string; text: string; pack?: string; /** server only */ author?: string; /** zero-indexed positions for each hint frame */ reveals: number[][] };
export type Person = { id: string; name: string; style: number };
export type Actor = Person & { role: Role; out?: { method: "vote" | "night"; round: number } };
export type Ballot = { target: string | null; locked: boolean; at: number };
export type Verdict = { seat: string | null; counts?: Record<string, number>; skips?: number; reason: "selected" | "tie" | "threshold" | "empty" };
export type RecordRound = {
  index: number;
  prompt: Prompt;
  inkStartedAt: number;
  dayVotes?: Record<string, Ballot>;
  nightVotes?: Record<string, Ballot>;
  day?: Verdict;
  night?: Verdict;
};
export type Match = {
  id: string;
  rules: Rules;
  actors: Record<string, Actor>;
  order: string[];
  phase: Phase;
  epoch: number;
  since: number;
  until: number | null;
  records: RecordRound[];
  used: string[];
  deck: Prompt[];
  seed: number;
  /** cap idle loops, not a turn limit for ordinary progressing rounds */
  stalled: number;
  winner: Winner | null;
  approvals: Record<string, true>;
  lastHintFrame: number;
};

export const roundOf = (m: Match) => m.records[m.records.length - 1]!;
export const scopeOf = (m: Match) => m.id + ":" + m.epoch;
export const living = (m: Match) => m.order.filter(id => !m.actors[id]!.out);
const livingRole = (m: Match, role: Role) => living(m).filter(id => m.actors[id]!.role === role);
const glyphs = (text: string) => Array.from(text);
const genericExposed = /[抱坐吃喝骑戴拿拉推捧睡举用看钓拍划趴钻踩穿摇吹叼开追走站的在把里上下边和着]/u;
export function customPrompt(text: unknown, author: string): Prompt {
  if (typeof text !== "string") throw Error("请先写下题目");
  const clean = text.trim().normalize("NFC").replace(/\s+/gu, "");
  if (!/^[\p{Script=Han}]{4,12}$/u.test(clean)) throw Error("自出题请输入 4 到 12 个汉字");
  const chars = glyphs(clean), n = chars.length;
  // Prefer a simple action/connector. For unheard-of phrases use spaced internal positions,
  // then the ends, so even a phrase with no dictionary hit grows without exposing everything.
  const generic = chars.map((c, i) => genericExposed.test(c) ? i : -1).filter(i => i >= 0);
  const spaced = [Math.floor(n / 2), Math.floor(n / 4), Math.floor(3 * n / 4),
    ...chars.map((_, i) => i).sort((a, b) => Number(a === 0 || a === n - 1) - Number(b === 0 || b === n - 1) || a - b)];
  const order = [...new Set([...generic, ...spaced])];
  const lengths = n === 4 ? [0, 1, 2] : n <= 6 ? [1, 2, 3] : n <= 8 ? [1, 2, 4] : [1, 3, 5];
  return { id: "custom-" + author, text: clean, author, reveals: lengths.map(count => order.slice(0, Math.min(count, n - 2))) };
}
export function hintFrame(m: Match, now: number) {
  if (m.phase === "ROLE") return 0;
  if (m.phase !== "DRAW") return 2;
  const fraction = Math.max(0, now - m.since) / (m.rules.draw * 1_000);
  return fraction >= 0.55 ? 2 : fraction >= 0.25 ? 1 : 0;
}
/** 内鬼加强：开局即给第二档露字，25% 给第三档，55% 再补一个字（始终至少留两个字不露）。 */
export function hintPositions(p: Prompt, frame: number): number[] {
  const n = glyphs(p.text).length, last = p.reveals[p.reveals.length - 1] ?? [];
  if (frame <= 0) return [...(p.reveals[Math.min(1, p.reveals.length - 1)] ?? [])];
  if (frame === 1) return [...last];
  const shown = new Set(last);
  if (n - shown.size > 2) { const extra = glyphs(p.text).findIndex((_, i) => !shown.has(i)); if (extra >= 0) shown.add(extra); }
  return [...shown].sort((a, b) => a - b);
}
export const themeOf = (p: Prompt) => p.author ? "朋友出题" : p.pack ?? null;
export function visibleHint(m: Match, now: number): Glyph[] {
  const p = roundOf(m).prompt;
  const positions = hintPositions(p, hintFrame(m, now));
  return glyphs(p.text).map((g, i) => positions.includes(i) ? g : null);
}
const nextRandom = (m: Match) => {
  m.seed = (Math.imul(m.seed, 1664525) + 1013904223) >>> 0;
  return m.seed / 4294967296;
};
function shuffled<T>(seq: readonly T[], rng: () => number) {
  const items = [...seq];
  for (let index = items.length - 1; index > 0; index--) {
    const other = Math.floor(rng() * (index + 1));
    [items[other], items[index]] = [items[index]!, items[other]!];
  }
  return items;
}
function newPhase(m: Match, phase: Phase, now: number) {
  m.phase = phase;
  m.since = now;
  m.epoch++;
  m.approvals = {};
  const seconds = { ROLE: 7, DRAW: m.rules.draw, VOTE: m.rules.vote, DAY: 4, NIGHT: m.rules.night, DAWN: 4, RESULT: 0 }[phase];
  m.until = phase === "RESULT" ? null : now + seconds * 1000;
}
function putRound(m: Match, now: number, nextPhase: "ROLE" | "DRAW") {
  // An author cannot get their own text as an active impostor, even after a redraw or reconnect.
  const allowed = m.deck.filter(p => !p.author || (m.actors[p.author]?.role === "crew" && !m.actors[p.author]?.out));
  const unused = allowed.filter(p => !m.used.includes(p.text));
  const p = (m.rules.prompts === "friends" ? unused.find(p => p.author) : undefined)
    ?? (m.rules.pack ? unused.find(p => !p.author && p.pack === m.rules.pack) : undefined)
    ?? unused.find(p => !p.author);
  if (!p) {
    m.winner = "draw";
    newPhase(m, "RESULT", now);
    return;
  }
  m.used.push(p.text);
  m.records.push({ index: m.records.length + 1, prompt: p, inkStartedAt: now });
  m.lastHintFrame = 0;
  newPhase(m, nextPhase, now);
}
export function startMatch(persons: Person[], rules: Rules, deck: Prompt[], seed: number, id: string, now: number, recent: string[] = []): Match {
  if (!legalSize(persons.length, rules.impostors)) throw Error("内鬼人数必须少于船员人数，且须有 3 到 12 位玩家");
  if (new Set(persons.map(p => p.id)).size !== persons.length) throw Error("座位信息有重复");
  if (!deck.some(p => !p.author)) throw Error("没有可用题目");
  const m: Match = {
    id, rules: { ...rules }, actors: {}, order: persons.map(p => p.id),
    phase: "ROLE", epoch: 0, since: now, until: null, winner: null,
    deck: [], records: [], used: [], seed: seed >>> 0, approvals: {},
    lastHintFrame: 0, stalled: 0,
  };
  const ghosts = new Set(shuffled(persons, () => nextRandom(m)).slice(0, rules.impostors).map(p => p.id));
  persons.forEach(p => { m.actors[p.id] = { ...p, role: ghosts.has(p.id) ? "impostor" : "crew" }; });
  const order = shuffled(deck, () => nextRandom(m));
  m.deck = [...order.filter(p => !recent.includes(p.text)), ...order.filter(p => recent.includes(p.text))];
  putRound(m, now, "ROLE");
  return m;
}
function eligible(m: Match, id: string, phase: Phase) {
  if (m.phase !== phase) throw Error("操作窗口已关");
  if (!m.actors[id] || m.actors[id]!.out) throw Error("观众不能使用本桌行动");
}
export function putBallot(m: Match, id: string, target: string | null, lock: boolean, now: number) {
  const inNight = m.phase === "NIGHT";
  eligible(m, id, inNight ? "NIGHT" : "VOTE");
  if (m.until === null || now >= m.until) throw Error("这一票已截止");
  if (inNight && m.actors[id]!.role !== "impostor") throw Error("你今晚没有行动");
  if (target !== null && (!m.actors[target] || m.actors[target]!.out || target === id ||
    (inNight && m.actors[target]!.role !== "crew"))) throw Error("不能投给这个座位");
  const r = roundOf(m);
  const votes = inNight ? (r.nightVotes ??= {}) : (r.dayVotes ??= {});
  if (votes[id]?.locked) {
    if (votes[id]!.target === target && lock) return;
    throw Error("你的票已投出，不能更改");
  }
  votes[id] = { target, locked: lock, at: now };
}
function countVotes(m: Match, night: boolean): Verdict {
  const r = roundOf(m);
  const voters = night ? livingRole(m, "impostor") : living(m);
  const votes = (night ? r.nightVotes : r.dayVotes) ?? {};
  const counts: Record<string, number> = {};
  let skips = 0;
  for (const id of voters) {
    const target = votes[id]?.target;
    if (!target) { skips++; continue; }
    counts[target] = (counts[target] ?? 0) + 1;
  }
  const highest = Math.max(0, ...Object.values(counts));
  const top = m.order.filter(id => counts[id] === highest && highest > 0);
  const base = night ? {} : { counts, skips };
  if (!top.length) return { ...base, seat: null, reason: "empty" };
  if (!night && highest < 2) return { ...base, seat: null, reason: "threshold" };
  if (!night && top.length !== 1) return { ...base, seat: null, reason: "tie" };
  return { ...base, seat: top.length === 1 ? top[0]! : top[Math.floor(nextRandom(m) * top.length)]!, reason: "selected" };
}
function checkWinner(m: Match) {
  const impostors = livingRole(m, "impostor").length;
  if (!impostors) return m.winner = "crew";
  if (impostors >= livingRole(m, "crew").length) return m.winner = "impostor";
  return null;
}
export function approve(m: Match, id: string) {
  if (!["ROLE", "DAY", "DAWN"].includes(m.phase)) throw Error("现在无需确认");
  if (!m.actors[id] || (m.phase === "ROLE" && m.actors[id]!.out)) throw Error("你现在在观战");
  m.approvals[id] = true;
}
export function advance(m: Match, now: number) {
  if (m.phase === "RESULT") return false;
  const p = m.phase, r = roundOf(m);
  const allApproved = ["ROLE", "DAY", "DAWN"].includes(p) && now >= m.since + 1_000 &&
    living(m).every(id => m.approvals[id]);
  const allVoted = p === "VOTE" && living(m).every(id => r.dayVotes?.[id]?.locked);
  const allHunted = p === "NIGHT" && livingRole(m, "impostor").every(id => r.nightVotes?.[id]?.locked);
  if (m.until === null || (now < m.until && !allApproved && !allVoted && !allHunted)) return false;
  if (p === "ROLE") { r.inkStartedAt = now; newPhase(m, "DRAW", now); }
  if (p === "DRAW") newPhase(m, "VOTE", now);
  if (p === "VOTE") {
    r.day = countVotes(m, false);
    if (r.day.seat) m.actors[r.day.seat]!.out = { method: "vote", round: r.index };
    checkWinner(m);
    newPhase(m, "DAY", now);
  }
  if (p === "DAY") newPhase(m, m.winner ? "RESULT" : "NIGHT", now);
  if (p === "NIGHT") {
    r.night = countVotes(m, true);
    if (r.night.seat) m.actors[r.night.seat]!.out = { method: "night", round: r.index };
    checkWinner(m);
    if (r.day?.seat || r.night.seat) m.stalled = 0;
    else if (++m.stalled >= 2 && !m.winner) m.winner = "draw";
    newPhase(m, "DAWN", now);
  }
  if (p === "DAWN") {
    if (m.winner) newPhase(m, "RESULT", now);
    else putRound(m, now, "DRAW");
  }
  return true;
}
export function matchView(m: Match, id: string | null, now: number) {
  const r = roundOf(m), actor = id ? m.actors[id] : undefined;
  const result = m.phase === "RESULT", spectator = !actor || !!actor.out;
  const selected = id ? (m.phase === "NIGHT" && !spectator && actor?.role === "impostor" ? r.nightVotes?.[id] : m.phase === "VOTE" && !spectator ? r.dayVotes?.[id] : undefined) : undefined;
  return {
    phase: m.phase, scope: scopeOf(m), match: m.id, round: r.index, since: m.since, until: m.until,
    alive: living(m).length, role: actor?.role ?? null, spectator,
    prompt: result || (actor && (actor.role === "crew" || actor.out)) ? r.prompt.text : null,
    clue: visibleHint(m, now),
    theme: themeOf(r.prompt),
    team: !spectator && actor?.role === "impostor" ? m.order.filter(p => p !== id && m.actors[p]!.role === "impostor") : [],
    actors: m.order.map(a => {
      const x = m.actors[a]!;
      return {
        id: x.id, name: x.name, style: x.style, out: x.out ?? null,
        ...(result || (x.out && m.rules.reveal === "immediate") ? { role: x.role } : {}),
      };
    }),
    selected: selected ? { target: selected.target, locked: selected.locked } : null,
    voted: m.phase === "VOTE" ? Object.values(r.dayVotes ?? {}).filter(v => v.locked).length : null,
    approved: id ? !!m.approvals[id] : false,
    day: r.day ?? null, night: r.night ?? null,
    winner: result ? m.winner : null, replays: result ? m.records.map(x => x.index) : [],
  };
}
export type MatchView = ReturnType<typeof matchView>;

export function awards(m: Match) {
  const hunter: Record<string, number> = {}, blamed: Record<string, number> = {}, unnoticed: Record<string, number> = {};
  for (const id of m.order) {
    if (m.actors[id]!.role === "impostor") unnoticed[id] = 0;
    else { hunter[id] = 0; blamed[id] = 0; }
  }
  for (const r of m.records) {
    for (const [id, vote] of Object.entries(r.dayVotes ?? {})) {
      if (!vote.target) continue;
      if (m.actors[vote.target]?.role === "impostor" && id in hunter) hunter[id]!++;
      if (vote.target in blamed) blamed[vote.target]!++;
    }
    for (const id of Object.keys(unnoticed)) {
      const x = m.actors[id]!;
      if ((!x.out || x.out.round >= r.index) && !(r.day?.counts?.[id])) unnoticed[id]!++;
    }
  }
  const top = (dict: Record<string, number>) => {
    const id = Object.keys(dict).sort((a, b) => dict[b]! - dict[a]!)[0];
    return id && dict[id]! > 0 ? { id, name: m.actors[id]!.name, value: dict[id]! } : null;
  };
  return { hunter: top(hunter), blamed: top(blamed), unnoticed: top(unnoticed) };
}
