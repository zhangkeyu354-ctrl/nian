import {
  canNote, dayMs, WE_CUSTOM_MAX, WE_CUSTOM_MIN, WE_DAY_CHOICES, WE_DEFAULTS, WE_FAN, WE_LEVELS, WE_MAX, WE_MIN, WE_TABLE, WE_WORD_LEN,
  type WeAction, type WeLine, type WeOutcome, type WePhase, type WeRole, type WeSecret, type WeSettings, type WeStock, type WeToken,
} from "./protocol.ts";
import { initials } from "./pinyin.ts";

export const WE_TIME = { word: 30_000, copy: 15_000, night: 25_000, hunt: 20_000, huntPack: 30_000, vote: 60_000, scene: 4_000, late: 20_000, lead: 3_000 };
const YESNO = 36, VILLAGERS = 8, MAX_LINES = 400;
type Rng = (n: number) => number;
export type WeState = {
  settings: WeSettings; match: number; phase: WePhase; deadline: number | null;
  seats: string[]; roles: Record<string, WeRole>; mayor: string;
  candidates: string[]; word: string; taps: { by: string; target: string; side: "left" | "right" }[];
  /** 双人局桌上那张牌 */
  extra: WeRole | null;
  copy: { target: string; role: WeRole } | null; clue: string | null;
  ready: string[]; lines: WeLine[]; next: number; stock: WeStock;
  guesser: string | null; endedBy: "correct" | "tokens" | "time" | null; lateUntil: number | null;
  picks: Record<string, string>; outcome: WeOutcome | null;
};
export function check(ok: unknown, message: string): asserts ok { if (!ok) throw new Error(message); }
const shuffle = <T>(list: T[], rng: Rng) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = rng(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export const wolfCount = (n: number) => n >= 12 ? 3 : n >= 7 ? 2 : 1;
/** 这么多人时会用到的全部暗身份（不含公开的村长牌）；双人局固定三张。配不出来时说明原因 */
export function buildDeck(n: number, s: WeSettings): { deck: WeRole[]; problem: string | null } {
  if (n === 2 && s.duo === "de") return { deck: ["werewolf", "villager"], problem: null };
  if (n === 2) return { deck: ["werewolf", s.seer ? "seer" : "fortune", "villager"], problem: null };
  const deck: WeRole[] = Array.from({ length: wolfCount(n) }, () => "werewolf" as WeRole);
  if (s.minion) deck.push("minion");
  const evil = deck.length;
  for (const r of ["seer", "fortune", "beholder", "apprentice", "thing", "doppel", ...WE_FAN] as const) if (s[r]) deck.push(r);
  if (s.mason) deck.push("mason", "mason");
  const lack = n - deck.length - VILLAGERS;
  const problem =
    !s.seer && !s.fortune ? "先知和算命师至少要留一个" :
    s.mason && n < 6 ? "石匠要 6 人以上才能用" :
    deck.length > n ? `身份太多了，${n} 个人放不下，请去掉 ${deck.length - n} 张` :
    evil * 2 >= n ? "狼人这边太多了，请去掉爪牙" :
    lack > 0 ? `村民牌只有 ${VILLAGERS} 张，再加 ${lack} 张别的身份` : null;
  while (deck.length < n) deck.push("villager");
  return { deck, problem };
}
export function cleanSettings(raw: unknown): WeSettings {
  const v = raw as WeSettings;
  check(v && typeof v === "object", "设置不正确");
  check(Number.isInteger(v.level) && v.level >= 0 && v.level < WE_LEVELS.length, "难度不正确");
  check((WE_DAY_CHOICES as readonly number[]).includes(v.day), "时间不正确");
  check(v.mayor === "draw" || v.mayor === "rotate", "村长设置不正确");
  check(v.duo === "en" || v.duo === "de", "双人规则不正确");
  const out: WeSettings = { ...WE_DEFAULTS, duo: v.duo, level: v.level, day: v.day, mayor: v.mayor };
  for (const k of ["seer", "fortune", "minion", "beholder", "apprentice", "mason", "thing", "doppel", ...WE_FAN, "speed", "custom"] as const) {
    check(typeof v[k] === "boolean", "设置不正确");
    out[k] = v[k];
  }
  check(out.seer || out.fortune, "先知和算命师至少要留一个");
  return out;
}
const tidy = (v: unknown, n: number, what: string) => {
  check(typeof v === "string", what);
  const text = v.normalize("NFKC").replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim();
  check(text.length > 0 && Array.from(text).length <= n, `${what}，最多 ${n} 个字`);
  return text;
};
export function parseCustom(raw: unknown): string[] {
  check(typeof raw === "string" && raw.length <= 6000, "词太多了，请少放一些");
  const words = [...new Set(raw.normalize("NFKC").split(/[\n\r,，、;；]+/).map((w) => w.replace(/[\p{Cc}\p{Cf}]/gu, "").replace(/\s+/g, " ").trim()).filter(Boolean))];
  const long = words.find((w) => Array.from(w).length > WE_WORD_LEN);
  check(!long, `「${long?.slice(0, 14)}」太长了，每个词最多 ${WE_WORD_LEN} 个字`);
  const odd = words.find((w) => !/[\p{L}\p{N}]/u.test(w));
  check(!odd, `「${odd}」不是词`);
  check(words.length <= WE_CUSTOM_MAX, `最多 ${WE_CUSTOM_MAX} 个词`);
  return words;
}

function enter(s: WeState, phase: WePhase, deadline: number | null) { s.phase = phase; s.deadline = deadline; }

/** 抽村长：n 张暗身份 + 1 张村长牌，每人一张；村长牌留在桌上时由上任村长的左手边接任，首局重抽。 */
export function drawMayor(ids: string[], settings: WeSettings, previous: string | null, order: string[], rng: Rng): string {
  const after = () => {
    const at = previous ? order.indexOf(previous) : -1;
    if (at < 0) return null;
    for (let d = 1; d <= order.length; d++) { const id = order[(at + d) % order.length]; if (ids.includes(id) && id !== previous) return id; }
    return null;
  };
  if (settings.mayor === "rotate") return after() ?? ids[rng(ids.length)];
  const r = rng(ids.length + 1);
  return r < ids.length ? ids[r] : after() ?? ids[rng(ids.length)];
}
export function startWe(ids: string[], settings: WeSettings, match: number, mayor: string, words: (role: WeRole) => string[], now: number, rng: Rng): WeState {
  check(ids.length >= WE_MIN && ids.length <= WE_MAX && new Set(ids).size === ids.length, `需要 ${WE_MIN}–${WE_MAX} 人`);
  const { deck, problem } = buildDeck(ids.length, settings);
  check(!problem, problem ?? "");
  const dealt = shuffle(deck, rng);
  const roles = Object.fromEntries(ids.map((id, i) => [id, dealt[i]]));
  // 德文版双人局：村长一定是好人，只有提问的人抽身份
  const german = ids.length === 2 && settings.duo === "de";
  if (german) for (const id of ids) roles[id] = id === mayor ? "villager" : dealt[0];
  const s: WeState = {
    settings, match, phase: "word", deadline: now + WE_TIME.word + (dealt.includes("doppel") ? WE_TIME.copy : 0), seats: [...ids], roles, mayor,
    candidates: words(roles[mayor]), word: "", taps: [], extra: (german ? dealt[1] : dealt[ids.length]) ?? null, copy: null, clue: null, ready: [], lines: [], next: 1,
    stock: { yesno: YESNO, maybe: ids.length > 10 ? 12 : 10, close: 1, far: 1 },
    guesser: null, endedBy: null, lateUntil: null, picks: {}, outcome: null,
  };
  check(s.candidates.length > 0, "词库里没有词了");
  return s;
}
/** 现在按哪个身份算：分身怪偷看以后就是那个身份 */
export function roleOf(s: WeState, id: string): WeRole {
  const r = s.roles[id] === "doppel" && s.copy ? s.copy.role : s.roles[id];
  return r === "mutant" && s.endedBy === "correct" ? "werewolf" : r;
}
export const elders = (s: WeState) => s.seats.filter((id) => s.roles[id] === "elder");
const german = (s: WeState) => s.extra !== null && s.settings.duo === "de";
/** 低语者犯规：问了不止一次、问到很接近、自己猜中 */
const broke = (s: WeState, id: string) => {
  if (roleOf(s, id) !== "whisperer") return false;
  const asks = s.lines.filter((l) => l.kind === "ask" && l.by === id && l.answer);
  return asks.length > 1 || s.guesser === id || asks.some((l) => l.answer === "close" || l.answer === "correct");
};
const are = (s: WeState, role: WeRole) => s.seats.filter((id) => roleOf(s, id) === role);
const doppel = (s: WeState) => s.seats.find((id) => s.roles[id] === "doppel") ?? null;
/** seats 按顺时针排，左手边是下一位 */
export function neighbours(s: WeState, id: string) {
  const i = s.seats.indexOf(id), n = s.seats.length;
  return { left: s.seats[(i + 1) % n], right: s.seats[(i + n - 1) % n] };
}
export function inherits(s: WeState): "seer" | "fortune" | null {
  const r = roleOf(s, s.mayor);
  return are(s, "apprentice").length && (r === "seer" || r === "fortune") ? r : null;
}
/** 猜中以后狼人要找的人 */
export function targets(s: WeState): string[] {
  const took = inherits(s);
  return s.seats.filter((id) => {
    const r = roleOf(s, id);
    if (r === "apprentice") return !!took;
    return (r === "seer" || r === "fortune") && !(took && id === s.mayor);
  });
}
export const wolvesOf = (s: WeState) => are(s, "werewolf");

export function secretFor(s: WeState, id: string): WeSecret | null {
  if (!s.roles[id]) return null;
  const role = roleOf(s, id), awake = s.phase !== "word", took = inherits(s), copied = s.roles[id] === "doppel" ? s.copy && { id: s.copy.target, role: s.copy.role } : null;
  // 分身怪可能变成同伴：有他在时，名单等天黑后一起给
  const settled = awake || !doppel(s), others = (r: WeRole) => are(s, r).filter((x) => x !== id);
  const reads = role === "werewolf" || ["seer", "elder", "whisperer"].includes(role) || id === s.mayor || (role === "apprentice" && took === "seer");
  const letters = !reads && (role === "fortune" || (role === "apprentice" && took === "fortune"));
  return {
    role: s.roles[id], copied,
    word: s.word && (reads && (awake || id === s.mayor)) ? s.word : null,
    hint: awake && letters ? initials(s.word) : null,
    wolves: settled && (role === "werewolf" || role === "minion") ? others("werewolf") : null,
    known: settled && role === "beholder" ? s.seats.filter((x) => ["seer", "fortune", "apprentice"].includes(s.roles[x])).map((x) => ({ id: x, role: s.roles[x] })) : null,
    masons: settled && role === "mason" ? others("mason") : null,
    pals: settled && (role === "minion" || role === "beholder") && others(role).length ? others(role) : null,
    pending: !settled && ["werewolf", "minion", "beholder", "mason"].includes(role),
    mustClue: s.phase === "night" && s.settings.speed && !s.clue && role === "werewolf",
    tappedBy: awake ? s.taps.filter((t) => t.target === id).map((t) => ({ id: t.by, side: t.side === "left" ? "right" as const : "left" as const })) : [],
    tapped: s.taps.find((t) => t.by === id)?.target ?? null,
    neighbours: role === "thing" ? neighbours(s, id) : null,
    inherits: role === "apprentice" && awake ? took : null,
  };
}

function toNight(s: WeState, now: number) {
  if (s.word && (!doppel(s) || s.copy) && are(s, "thing").every((id) => s.taps.some((t) => t.by === id))) enter(s, "night", now + WE_TIME.night);
}
function tapNeighbour(s: WeState, by: string, side: "left" | "right") { s.taps.push({ by, side, target: neighbours(s, by)[side] }); }
const glyphs = (word: string) => Array.from(word);
/** 极速局白天给大家看的样子：选中的字每次出现都亮出来 */
export const maskOf = (s: WeState) => s.clue ? glyphs(s.word).map((c) => c === s.clue || !c.trim() ? c : null) : null;
function toDay(s: WeState, now: number, rng: Rng) {
  if (s.settings.speed && !s.clue) { const open = glyphs(s.word).filter((c) => c.trim()); s.clue = open[rng(open.length)]; }
  enter(s, "day", now + WE_TIME.lead + dayMs(s.settings));
}
function toHunt(s: WeState, guesser: string, now: number) {
  s.guesser = guesser; s.endedBy = "correct"; s.picks = {}; s.lateUntil = null;
  if (s.extra === "werewolf") return finish(s, "village", "free", [WE_TABLE]);
  if (german(s)) return finish(s, "village", "slip", wolvesOf(s), [], [s.mayor]);
  enter(s, "hunt", now + WE_TIME.scene + (wolvesOf(s).length > 1 ? WE_TIME.huntPack : WE_TIME.hunt));
}
function toVote(s: WeState, why: "tokens" | "time", now: number) {
  s.endedBy = why; s.picks = {}; s.lateUntil = now + WE_TIME.scene + WE_TIME.late;
  enter(s, "vote", now + WE_TIME.scene + WE_TIME.vote);
}
function finish(s: WeState, winner: WeOutcome["winner"], reason: WeOutcome["reason"], shown: string[] = [], counts: WeOutcome["counts"] = [], winners?: string[]) {
  s.outcome = {
    winner, extra: s.extra, winners: winners ?? (winner ? s.seats.filter((id) => teamOf(roleOf(s, id)) === winner && !broke(s, id)) : []), reason, word: s.word, targets: targets(s), shown, counts,
    roles: s.seats.map((id) => ({ id, role: roleOf(s, id), ...(s.roles[id] === "doppel" ? { doppel: true as const } : {}), ...((s.copy && s.roles[id] === "doppel" ? s.copy.role : s.roles[id]) === "mutant" ? { mutant: true as const } : {}), ...(broke(s, id) ? { broke: true as const } : {}) })),
    picks: Object.entries(s.picks).map(([by, target]) => ({ by, target })),
  };
  s.lateUntil = null;
  enter(s, "finished", null);
}
function resolveHunt(s: WeState) {
  const goal: string[] = targets(s);
  if (s.extra === "seer" || s.extra === "fortune") goal.push(WE_TABLE);
  const hit = Object.values(s.picks).some((id) => goal.includes(id));
  finish(s, hit ? "wolves" : "village", hit ? "found" : "hidden", [...new Set(Object.values(s.picks))]);
}
/** 双人局：好人指对狼人才赢，狼人没被指到就赢，各算各的 */
function resolveDuel(s: WeState) {
  if (german(s)) {
    // 村长一个人判断：提问的人是狼人，还是真没猜出来
    const other = s.seats.find((id) => id !== s.mayor)!, bad = roleOf(s, other) === "werewolf", said = s.picks[s.mayor], right = !!said && (said === other) === bad;
    return finish(s, right ? "village" : "wolves", "judge", [other], [], right ? bad ? [s.mayor] : [...s.seats] : bad ? [other] : []);
  }
  const wolf = wolvesOf(s)[0] ?? WE_TABLE, hit = Object.values(s.picks).includes(wolf);
  finish(s, hit ? "village" : "wolves", "duel", [WE_TABLE], [], s.seats.filter((id) => id === wolf ? !hit : s.picks[id] === wolf));
}
function resolveVote(s: WeState) {
  if (s.extra) return resolveDuel(s);
  const counts = s.seats.map((id) => ({ id, votes: Object.values(s.picks).filter((x) => x === id).length }));
  const max = Math.max(...counts.map((c) => c.votes));
  if (max === 0) return finish(s, "wolves", "novote", [], counts);
  if (counts.every((c) => c.votes === 1)) return finish(s, "wolves", "circle", [], counts);
  const shown = counts.filter((c) => c.votes === max).map((c) => c.id);
  const fool = shown.filter((id) => roleOf(s, id) === "jester");
  if (fool.length) return finish(s, "jester", "jester", shown, counts, fool);
  const caught = shown.some((id) => teamOf(roleOf(s, id)) === "wolves");
  finish(s, caught ? "village" : "wolves", caught ? "caught" : "wrong", shown, counts);
}
function pushLine(s: WeState, line: Omit<WeLine, "n">) {
  check(s.lines.length < MAX_LINES, "这局说得太多了，先等一等");
  s.lines.push({ n: s.next++, ...line });
  return s.lines[s.lines.length - 1];
}
const pile = (t: WeToken): keyof WeStock | null => t === "yes" || t === "no" ? "yesno" : t === "maybe" ? "maybe" : t === "close" ? "close" : null;
const EMPTY: Record<keyof WeStock, string> = { yesno: "「是 / 不是」已经用完了", maybe: "「可能」已经用完了", close: "「很接近」只能给一次", far: "「差远了」只能用一次" };
function answer(s: WeState, line: WeLine, token: WeToken, now: number) {
  check(["yes", "no", "maybe", "close", "correct"].includes(token), "没有这种标记");
  if (line.answer === token) return;
  const old = line.answer && pile(line.answer), next = pile(token);
  if (old !== next) {
    if (next) { check(s.stock[next] > 0, EMPTY[next]); s.stock[next]--; }
    if (old) s.stock[old]++;
  }
  if (line.answer) line.changed = true;
  line.answer = token;
  if (token === "correct") toHunt(s, line.by, now);
  else if (s.stock.yesno === 0) toVote(s, "tokens", now);
}
export function applyWe(s: WeState, id: string, a: WeAction, now: number, rng: Rng) {
  check("match" in a && a.match === s.match, "这一局已经更新，请按现在的画面操作");
  check(s.seats.includes(id), "这一局你在旁观");
  const mayor = id === s.mayor;
  switch (a.type) {
    case "PICK_WORD":
      check(s.phase === "word" && mayor, "现在不能选词");
      check(!s.word, "词已经选好了");
      check(s.roles[id] !== "doppel" || s.copy, "你是分身怪，先偷看一个人的牌");
      check(Number.isInteger(a.index) && a.index >= 0 && a.index < s.candidates.length, "没有这个词");
      s.word = s.candidates[a.index];
      return toNight(s, now);
    case "COPY":
      check(s.phase === "word" && s.roles[id] === "doppel", "只有分身怪能偷看");
      check(!s.copy, "已经看过了");
      check(s.seats.includes(a.target) && a.target !== id, "请选另一位玩家");
      s.copy = { target: a.target, role: s.roles[a.target] };
      return toNight(s, now);
    case "CLUE": {
      check(s.phase === "night" && s.settings.speed && roleOf(s, id) === "werewolf", "只有极速局的狼人能挑字");
      check(!s.clue, "同伴已经挑好了");
      const c = glyphs(s.word)[a.index];
      check(c?.trim(), "没有这个字");
      s.clue = c;
      return;
    }
    case "TAP":
      check(s.phase === "word" && roleOf(s, id) === "thing", "现在不能拍人");
      check(!s.taps.some((t) => t.by === id), "已经拍过了");
      check(a.side === "left" || a.side === "right", "只能拍左右两边的人");
      tapNeighbour(s, id, a.side);
      return toNight(s, now);
    case "READY":
      check(s.phase === "night", "现在不用确认");
      check(!s.settings.speed || s.clue || roleOf(s, id) !== "werewolf", "先挑一个字公开");
      if (!s.ready.includes(id)) s.ready.push(id);
      if (s.ready.length === s.seats.length) toDay(s, now, rng);
      return;
    case "ASK": {
      check(s.phase === "day", "白天才能提问");
      check(!mayor, "村长不能提问");
      check(!s.lines.some((l) => l.kind === "ask" && l.by === id && !l.answer), "上一个问题还没回答，可以先撤回");
      pushLine(s, { kind: "ask", by: id, text: tidy(a.text, 40, "请写下问题"), answer: null });
      return;
    }
    case "UNASK": {
      check(s.phase === "day", "现在不能撤回");
      const at = s.lines.findIndex((l) => l.kind === "ask" && l.by === id && !l.answer);
      check(at >= 0, "没有等着回答的问题");
      s.lines.splice(at, 1);
      return;
    }
    case "SAY":
      check(s.phase === "day" || s.phase === "vote", "现在不能说话");
      check(!(s.phase === "day" && mayor), "白天村长只能用标记回答");
      pushLine(s, { kind: "say", by: id, text: tidy(a.text, 60, "请写下要说的话"), answer: null });
      return;
    case "ANSWER": {
      check(s.phase === "day" && mayor, "只有村长能回答");
      const line = s.lines.find((l) => l.kind === "ask" && l.n === a.line);
      check(line, "这个问题已经撤回了");
      return answer(s, line, a.token, now);
    }
    case "ANSWER_VOICE": {
      check(s.phase === "day" && mayor, "只有村长能回答");
      check(s.seats.includes(a.player) && a.player !== id, "请选一位提问的人");
      const before = s.lines.length, line = pushLine(s, { kind: "ask", by: a.player, text: "", answer: null });
      try { return answer(s, line, a.token, now); } catch (e) { s.lines.length = before; s.next--; throw e; }
    }
    case "NOTE": {
      check(s.phase === "day", "白天才能补记");
      check(!mayor, "村长不能补记，让大家来写");
      const line = s.lines.find((l) => l.kind === "ask" && l.n === a.line);
      check(line, "没有这个问题");
      check(line.noted || !line.text, "这个问题是打字问的，不用补记");
      check(canNote(line, id), "已经有人记好了");
      line.text = tidy(a.text, 40, "请写下问了什么");
      line.noted = id;
      return;
    }
    case "FAR":
      check(s.phase === "day" && mayor, "只有村长能用");
      check(s.stock.far > 0, EMPTY.far);
      s.stock.far = 0;
      return;
    case "HUNT":
      check(s.phase === "hunt" && roleOf(s, id) === "werewolf", "只有狼人能指认");
      check(!s.picks[id], "你已经指认过了");
      check((s.seats.includes(a.target) && roleOf(s, a.target) !== "werewolf") || (s.extra && a.target === WE_TABLE), "请指认一位不是狼人的玩家");
      s.picks[id] = a.target;
      if (wolvesOf(s).every((w) => s.picks[w])) resolveHunt(s);
      return;
    case "VOTE":
      check(s.phase === "vote", "现在不能投票");
      check(!german(s) || mayor, "这局只由村长判断");
      check(!s.picks[id], "你已经投过票了");
      check((s.seats.includes(a.target) || (s.extra && a.target === WE_TABLE)) && a.target !== id, "不能投自己");
      s.picks[id] = a.target;
      s.lateUntil = null;
      if (german(s) || s.seats.every((x) => s.picks[x])) resolveVote(s);
      return;
    case "LATE_CORRECT":
      check(s.phase === "vote" && mayor, "只有村长能补判");
      check(s.lateUntil !== null && now < s.lateUntil, "已经过了补判的时间");
      check(s.seats.includes(a.player) && a.player !== id, "请选猜中的人");
      return toHunt(s, a.player, now);
    default:
      throw new Error("现在不能这样操作");
  }
}
export function abortWe(s: WeState) {
  check(s.phase !== "finished" && s.phase !== "lobby", "这一局已经结束");
  s.picks = {};
  finish(s, null, "abort");
}
export function tickWe(s: WeState, now: number, rng: Rng) {
  if (s.deadline === null || now < s.deadline) return false;
  if (s.phase === "word") {
    if (!s.word) s.word = s.candidates[rng(s.candidates.length)];
    const d = doppel(s);
    if (d && !s.copy) { const rest = s.seats.filter((id) => id !== d), target = rest[rng(rest.length)]; s.copy = { target, role: s.roles[target] }; }
    for (const id of are(s, "thing")) if (!s.taps.some((t) => t.by === id)) tapNeighbour(s, id, rng(2) ? "left" : "right");
    toNight(s, now);
  } else if (s.phase === "night") toDay(s, now, rng);
  else if (s.phase === "day") toVote(s, "time", now);
  else if (s.phase === "hunt") resolveHunt(s);
  else if (s.phase === "vote") resolveVote(s);
  else return false;
  return true;
}
export const teamOf = (role: WeRole) => role === "werewolf" || role === "minion" ? "wolves" : role === "jester" ? "jester" : "village";
export { WE_CUSTOM_MIN };
