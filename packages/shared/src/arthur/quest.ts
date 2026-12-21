/**
 * Quest — the standard retail rules, not the Director's Cut. Source B: printed
 * rulebook pp. 4–10 https://www.sutherlandshire.nsw.gov.au/__data/assets/pdf_file/0015/121515/Quest-Rulebook.pdf
 * Source C: licensed Chinese publisher rulings https://2plus.com.tw/product/q085-quest-avalon/
 * Four-player double-sided values checked against Chinese rulebook p.5:
 * https://cunlema.cn/rules/317287_316287_quest.html .
 * Magic-token eligibility clarified by the licensed German edition, p. 5, "einem dieser Spieler":
 * https://elznir-games.de/wp-content/uploads/Quest_rulebook_GER_web.pdf .
 * Options here are the two printed roster tables, not unrestricted role mixing.
 * A presentation ACK is not a vote. Do not put this private state in socket payloads.
 */
import type { ArthurAction, ArthurView, Mission, Side } from "./types.ts";

export const QUEST_ROLE = {
  servant: "亚瑟的忠臣",
  minion: "莫德雷德的爪牙",
  morgan: "摩根勒菲",
  scion: "王储",
  changeling: "幻形妖",
  duke: "公爵",
  archduke: "大公",
  hunter: "盲眼杀手",
  cleric: "教士",
  youth: "侍从",
  troublemaker: "捣乱者",
} as const;
type Role = keyof typeof QUEST_ROLE;
export type QuestOptions = {
  preset?: "standard" | "hunter";
  fourBoard?: "A" | "B";
};
export const QUEST_SIZES: Readonly<Record<number, readonly number[]>> = {
  4: [2, 3, 3, 2],
  5: [2, 3, 2, 4, 3],
  6: [2, 3, 4, 3, 4],
  7: [2, 3, 3, 4, 4],
  8: [3, 4, 4, 5, 5],
  9: [3, 4, 4, 5, 5],
  10: [3, 4, 4, 5, 5],
};
type Phase =
  | "team"
  | "mission"
  | "missionResult"
  | "handoff"
  | "amulet"
  | "final-discussion"
  | "huntChoice"
  | "hunt"
  | "accuse"
  | "adjust"
  | "finished";
export interface QuestState {
  mode: "quest";
  phase: Phase;
  players: { name: string }[];
  roles: Role[];
  firstLeader: number;
  leader: number;
  mission: number;
  options: Required<QuestOptions>;
  team: number[];
  magic: number | null;
  veterans: number[];
  holders: number[];
  checked: number[];
  amuletHolder: number | null;
  privateReads: { reader: number; target: number; side: Side }[];
  cards: (boolean | null)[];
  missions: Mission[];
  ack: number[];
  targets: (number[] | null)[];
  arrows: (number | null)[][];
  adjusted: number[];
  huntPassed: boolean;
  winner: Side | null;
  reason: string;
}
const all = (s: QuestState) => s.players.map((_, i) => i);
const side = (r: Role): Side =>
  (["morgan", "scion", "changeling", "minion", "hunter"] as Role[]).includes(r)
    ? "evil"
    : "good";
function check(value: unknown, msg: string): asserts value {
  if (!value) throw Error(msg);
}
const slots = (s: QuestState) =>
  s.players.length === 4 && s.options.fourBoard === "B"
    ? [2, 3, 2, 3]
    : QUEST_SIZES[s.players.length];
const threshold = (s: QuestState) =>
  s.players.length >= 7 && s.mission === 4 ? 2 : 1;
const amuletDue = (s: QuestState) =>
  s.mission >= 2 && s.mission <= Math.min(4, s.players.length - 4);
const hasHunter = (s: QuestState) => s.roles.includes("hunter");
const countFails = (s: QuestState) =>
  s.missions.filter((m) => !m.success).length;
const available = (s: QuestState) =>
  all(s).filter((i) => !s.veterans.includes(i) && !s.holders.includes(i));
const inspectable = (s: QuestState) =>
  all(s).filter((i) => !s.holders.includes(i) && !s.checked.includes(i));
const adjusters = (s: QuestState) =>
  all(s).filter(
    (i) =>
      (s.roles[i] === "duke" || s.roles[i] === "archduke") &&
      !s.adjusted.includes(i),
  );
const canSucceed = (s: QuestState, i: number) =>
  s.roles[i] !== "youth" || s.magic !== i;
const canFail = (s: QuestState, i: number) =>
  s.roles[i] === "morgan" ||
  (s.roles[i] === "youth" && s.magic === i) ||
  (side(s.roles[i]) === "evil" && s.magic !== i);
const scanned = (s: QuestState, i: number): Side =>
  s.roles[i] === "troublemaker" ? "evil" : side(s.roles[i]);
const huntIdentity = (r: Role) =>
  QUEST_ROLE[r === "duke" || r === "archduke" ? "servant" : r];
const publicHuntRoles = (s: QuestState) =>
  [
    ...new Set(s.roles.filter((r) => side(r) === "good").map(huntIdentity)),
  ].sort();
const isSeat = (s: QuestState, i: unknown): i is number =>
  Number.isInteger(i) && (i as number) >= 0 && (i as number) < s.players.length;
function printedRoster(n: number, hunter: boolean): Role[] {
  const list: Role[] = ["morgan"];
  if (hunter) {
    list.push("hunter");
    if (n >= 6) list.push("cleric", "duke", "youth", "minion");
    if (n >= 7) list.push("troublemaker");
    if (n >= 9) list.push("archduke");
    if (n === 10) list.push("minion");
  } else {
    list.push(n <= 5 ? "scion" : "changeling");
    if (n >= 6) list.push("minion");
    if (n >= 7) list.push("duke");
    if (n >= 9) list.push("archduke");
    if (n === 10) list.push("minion");
  }
  while (list.length < n) list.push("servant");
  return list;
}
export function createQuest(
  names: string[],
  options: QuestOptions = {},
  random: () => number = Math.random,
): QuestState {
  const n = names.length;
  check(
    n >= 4 &&
      n <= 10 &&
      names.every((x) => typeof x === "string" && !!x.trim()),
    "亚瑟传奇需要 4 至 10 位有名字的玩家",
  );
  const preset = options.preset ?? "standard",
    fourBoard = options.fourBoard ?? "A";
  check(preset === "standard" || preset === "hunter", "不支持该套角色");
  check(fourBoard === "A" || fourBoard === "B", "无此四人版图");
  check(
    preset !== "hunter" || n >= 6,
    "标准猎杀预设支持 6 至 10 人；4、5 人请用标准预设",
  );
  const roles = printedRoster(n, preset === "hunter");
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [roles[i], roles[j]] = [roles[j], roles[i]];
  }
  const leader = Math.floor(random() * n);
  return {
    mode: "quest",
    players: names.map((name) => ({ name })),
    roles,
    phase: "team",
    firstLeader: leader,
    leader,
    mission: 1,
    options: { preset, fourBoard },
    team: [],
    magic: null,
    veterans: [leader],
    holders: [],
    checked: [],
    amuletHolder: null,
    privateReads: [],
    cards: Array(n).fill(null),
    missions: [],
    ack: [],
    targets: Array(n).fill(null),
    arrows: [],
    adjusted: [],
    huntPassed: false,
    winner: null,
    reason: "",
  };
}
function finish(s: QuestState, winner: Side, reason: string) {
  s.phase = "finished";
  s.winner = winner;
  s.reason = reason;
}
function finishAccusations(s: QuestState) {
  const evil = all(s).filter((i) => side(s.roles[i]) === "evil");
  const hits = new Set(s.arrows.flat().filter((x): x is number => x !== null));
  if (hits.size === evil.length && evil.every((i) => hits.has(i)))
    finish(s, "good", "正义方只指认并找齐了所有邪恶成员");
  else if (s.veterans.every((i) => side(s.roles[i]) === "evil"))
    finish(s, "good", "每次任务的领袖全是邪恶成员，正义方反胜");
  else finish(s, "evil", "最后指认未能只找齐邪恶成员");
}
function afterResult(s: QuestState) {
  const wins = s.missions.filter((m) => m.success).length;
  if (wins >= 3) {
    if (hasHunter(s)) s.phase = "hunt";
    else finish(s, "good", "三个任务成功");
  } else if (countFails(s) >= (s.players.length === 4 ? 2 : 3))
    s.phase = "final-discussion";
  else s.phase = "handoff";
}
function nextTeam(s: QuestState) {
  s.mission++;
  s.phase = "team";
  s.team = [];
  s.magic = null;
  s.amuletHolder = null;
}
function doHunt(s: QuestState, guesses: { seat: number; role: string }[]) {
  check(
    Array.isArray(guesses) &&
      guesses.length === 2 &&
      guesses.every(
        (x) => x && isSeat(s, x.seat) && typeof x.role === "string",
      ) &&
      guesses[0].seat !== guesses[1].seat,
    "请选择两名不同的玩家并分别指认角色",
  );
  check(
    guesses.every((x) => publicHuntRoles(s).some((r) => r === x.role)),
    "只能指认本局包括的正义角色",
  );

  check(
    !s.roles.includes("cleric") ||
      guesses.some((x) => x.role === QUEST_ROLE.cleric),
    "本局必须指认一名教士",
  );
  const correct = guesses.every(
    (x) => huntIdentity(s.roles[x.seat]) === x.role,
  );
  finish(
    s,
    correct ? "evil" : "good",
    correct ? "猎杀准确指认了两名角色" : "盲眼杀手没有猜中两个身份",
  );
}
export function applyQuest(
  prev: QuestState,
  seat: number,
  a: ArthurAction,
): QuestState {
  check(isSeat(prev, seat), "座位不存在");
  const s = structuredClone(prev),
    n = s.players.length;
  if (s.phase === "team" && a.type === "PROPOSE") {
    check(seat === s.leader, "只有领袖可以派队");
    check(
      Array.isArray(a.team) &&
        a.team.length === slots(s)[s.mission - 1] &&
        new Set(a.team).size === a.team.length &&
        a.team.every((i) => isSeat(s, i)),
      "请选足不重复的任务成员",
    );
    check(
      isSeat(s, a.magic) && a.team.includes(a.magic),
      "请从本次任务的队员中选择魔法标记持有者",
    );
    s.team = [...a.team].sort((x, y) => x - y);
    s.magic = a.magic;
    s.phase = "mission";
  } else if (s.phase === "mission" && a.type === "MISSION") {
    check(
      s.team.includes(seat) && s.cards[seat] === null,
      "不是你的任务操作或已提交",
    );
    check(
      typeof a.fail === "boolean" &&
        (a.fail ? canFail(s, seat) : canSucceed(s, seat)),
      "角色或魔法标记不允许打出这张牌",
    );
    s.cards[seat] = a.fail;
    if (s.team.every((i) => s.cards[i] !== null)) {
      const fails = s.cards.filter((x) => x === true).length,
        required = threshold(s);
      s.missions.push({
        mission: s.mission,
        team: [...s.team],
        fails,
        required,
        success: fails < required,
      });
      s.cards.fill(null);
      s.phase = "missionResult";
      s.ack = [];
    }
  } else if (
    a.type === "NEXT" &&
    (s.phase === "missionResult" || s.phase === "final-discussion")
  ) {
    check(!s.ack.includes(seat), "已经确认");
    s.ack.push(seat);
    if (s.ack.length === n) {
      s.ack = [];
      if (s.phase === "missionResult") afterResult(s);
      else s.phase = hasHunter(s) ? "huntChoice" : "accuse";
    }
  } else if (s.phase === "handoff" && a.type === "HANDOFF") {
    const open = available(s);
    check(
      seat === s.leader && open.includes(a.leader),
      "请选择还未持有护身符、未当过领袖的人",
    );
    if (amuletDue(s)) {
      check(
        typeof a.amulet === "number" &&
          open.includes(a.amulet) &&
          a.amulet !== a.leader,
        "护身符须交给另一位有资格的玩家",
      );
      s.holders.push(a.amulet);
      s.amuletHolder = a.amulet;
    } else check(a.amulet === undefined, "本轮没有护身符");
    s.leader = a.leader;
    s.veterans.push(a.leader);
    if (s.amuletHolder !== null) s.phase = "amulet";
    else nextTeam(s);
  } else if (s.phase === "amulet" && a.type === "INSPECT") {
    check(
      seat === s.amuletHolder && inspectable(s).includes(a.target),
      "只能查验未持符、未被查验过的玩家",
    );
    s.checked.push(a.target);
    s.privateReads.push({
      reader: seat,
      target: a.target,
      side: scanned(s, a.target),
    });
    nextTeam(s);
  } else if (s.phase === "amulet" && a.type === "NEXT") {
    check(seat === s.amuletHolder, "只有护身符持有者能放弃查验");
    nextTeam(s);
  } else if (
    (s.phase === "hunt" || s.phase === "huntChoice") &&
    a.type === "HUNT"
  ) {
    check(
      s.roles[seat] === "hunter" && !s.huntPassed,
      "只有盲眼杀手可以决定猎杀",
    );
    if (a.guesses === undefined) {
      check(s.phase === "huntChoice", "三次成功后必须猎杀");
      s.huntPassed = true;
      s.phase = "accuse";
    } else doHunt(s, a.guesses);
  } else if (s.phase === "accuse" && a.type === "ACCUSE") {
    check(
      s.targets[seat] === null &&
        Array.isArray(a.targets) &&
        a.targets.length === 2 &&
        a.targets[0] !== a.targets[1] &&
        a.targets.every((i) => isSeat(s, i) && i !== seat),
      "请选择另外两名不同的玩家，不能重复提交",
    );
    s.targets[seat] = [...a.targets];
    if (s.targets.every((x) => x !== null)) {
      s.arrows = s.targets.map((t, i) =>
        side(s.roles[i]) === "good" ? [...t!] : [],
      );
      s.targets = Array(n).fill(null);
      if (adjusters(s).length) s.phase = "adjust";
      else finishAccusations(s);
    }
  } else if (s.phase === "adjust" && a.type === "ADJUST") {
    check(adjusters(s).includes(seat), "只有尚未使用能力的公爵或大公可以行动");
    if (a.from !== undefined || a.hand !== undefined || a.to !== undefined) {
      check(
        isSeat(s, a.from) &&
          s.arrows[a.from].length === 2 &&
          (a.hand === 0 || a.hand === 1) &&
          s.arrows[a.from][a.hand] !== null,
        "请选择仍举着的一只手",
      );
      if (s.roles[seat] === "duke") {
        check(a.to === undefined, "公爵可放下一只手，不能改指");
        s.arrows[a.from][a.hand] = null;
      } else {
        check(
          isSeat(s, a.to) &&
            a.to !== a.from &&
            a.to !== s.arrows[a.from][a.hand],
          "请选择另一个可以改指的座位",
        );
        s.arrows[a.from][a.hand] = a.to;
      }
    }
    s.adjusted.push(seat);
    if (!adjusters(s).length) finishAccusations(s);
  } else throw Error("当前阶段不能执行这个操作");
  return s;
}
export function viewQuest(s: QuestState, me: number): ArthurView {
  check(isSeat(s, me), "需要本人座位");
  const indices = all(s),
    r = s.roles[me],
    knowledge: { seat: number; label: string }[] = [];
  for (const i of indices) {
    if (i === me) continue;
    const other = s.roles[i];
    if (r === "morgan" && other === "scion")
      knowledge.push({ seat: i, label: "王储" });
    else if (
      (r === "morgan" || r === "minion") &&
      side(other) === "evil" &&
      other !== "scion" &&
      other !== "changeling"
    )
      knowledge.push({
        seat: i,
        label: other === "hunter" ? "盲眼杀手" : "邪恶同伴",
      });
  }
  if (r === "cleric")
    knowledge.push({
      seat: s.firstLeader,
      label:
        "初任领袖显示为" +
        (scanned(s, s.firstLeader) === "good" ? "正义" : "邪恶"),
    });
  for (const read of s.privateReads.filter((x) => x.reader === me))
    knowledge.push({
      seat: read.target,
      label: "护身符查验：" + (read.side === "good" ? "正义" : "邪恶"),
    });
  let eligible: number[] = [],
    submitted: number[] = [],
    actor: number | null = null;
  switch (s.phase) {
    case "team":
      actor = s.leader;
      if (me === actor) eligible = indices;
      break;
    case "mission":
      submitted = indices.filter((i) => s.cards[i] !== null);
      eligible = s.team.filter((i) => s.cards[i] === null);
      break;
    case "missionResult":
    case "final-discussion":
      submitted = indices.filter((i) => s.ack.includes(i));
      eligible = indices.filter((i) => !s.ack.includes(i));
      break;
    case "handoff":
      actor = s.leader;
      if (me === actor) eligible = available(s);
      break;
    case "amulet":
      actor = s.amuletHolder;
      if (me === actor) eligible = inspectable(s);
      break;
    case "accuse":
      submitted = indices.filter((i) => s.targets[i] !== null);
      if (!submitted.includes(me)) eligible = indices.filter((i) => i !== me);
      break;
    case "adjust":
      if (adjusters(s).includes(me)) {
        actor = me;
        eligible = indices.filter((i) => s.arrows[i].some((a) => a !== null));
      }
      break;
    case "huntChoice":
      if (r === "hunter") eligible = indices.filter((i) => i !== me);
      break;
    case "hunt":
      actor = s.roles.indexOf("hunter");
      if (me === actor) eligible = indices.filter((i) => i !== me);
      break;
  }
  const personalCard = s.phase === "mission" && eligible.includes(me);
  return structuredClone({
    mode: "quest",
    phase: s.phase,
    me,
    players: s.players,
    leader: s.leader,
    mission: s.mission,
    attempt: 1,
    size: slots(s)[s.mission - 1],
    failsRequired: threshold(s),
    team: s.team,
    submitted,
    votesHistory: [],
    missions: s.missions,
    private: {
      role: QUEST_ROLE[r],
      side: side(r),
      knowledge,
      canFail: personalCard && canFail(s, me),
    },
    winner: s.winner,
    reason: s.reason,
    ...(s.phase === "finished"
      ? { roles: s.roles.map((id) => QUEST_ROLE[id]) }
      : {}),
    eligible,
    quest: {
      magic: s.magic,
      veterans: s.veterans,
      holders: s.holders,
      checked: s.checked,
      amuletHolder: s.amuletHolder,
      amuletDue: s.phase === "handoff" && amuletDue(s),
      actor,
      canSucceed: personalCard && canSucceed(s, me),
      ...(["adjust", "finished"].includes(s.phase) && s.arrows.length
        ? { arrows: s.arrows }
        : {}),
      ...(s.phase === "adjust" && adjusters(s).includes(me)
        ? { adjustRole: QUEST_ROLE[r] }
        : {}),
      ...(r === "hunter" &&
      !s.huntPassed &&
      (s.phase === "hunt" || s.phase === "huntChoice")
        ? {
            canHunt: true,
            canPassHunt: s.phase === "huntChoice",
            huntRoles: publicHuntRoles(s),
          }
        : {}),
    },
  });
}
