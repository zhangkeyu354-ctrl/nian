/**
 * B: Indie Boards & Cards, The Resistance: Avalon (2012), pp. 2–8:
 * https://avalon.fun/pdfs/rules.pdf. Classic + named original optional roles +
 * Lady only. Targeting, plot cards, Big Box and Lancelot are not implemented here.
 * NEXT acknowledgement is an interface pause, not a new table decision.
 */
import type {
  ArthurAction,
  ArthurView,
  Mission,
  Proposal,
  Side,
} from "./types.ts";
export const CLASSIC_SIZES: Record<number, number[]> = {
  5: [2, 3, 2, 3, 3],
  6: [2, 3, 4, 3, 4],
  7: [2, 3, 3, 4, 4],
  8: [3, 4, 4, 5, 5],
  9: [3, 4, 4, 5, 5],
  10: [3, 4, 4, 5, 5],
};
export const ROLE = {
  merlin: "梅林",
  servant: "亚瑟的忠臣",
  assassin: "刺客",
  minion: "莫德雷德的爪牙",
  percival: "派西维尔",
  morgana: "莫甘娜",
  mordred: "莫德雷德",
  oberon: "奥伯伦",
} as const;
type Role = keyof typeof ROLE;
const EVIL = new Set<Role>([
  "assassin",
  "minion",
  "morgana",
  "mordred",
  "oberon",
]);
export interface ClassicOptions {
  percival?: boolean;
  morgana?: boolean;
  mordred?: boolean;
  oberon?: boolean;
  lady?: boolean;
}
export interface ClassicState {
  mode: "avalon";
  players: { name: string }[];
  roles: Role[];
  assassinationTarget?: number;
  phase:
    | "team"
    | "vote"
    | "voteResult"
    | "mission"
    | "missionResult"
    | "lady"
    | "assassinate"
    | "finished";
  leader: number;
  mission: number;
  attempt: number;
  team: number[];
  votes: (boolean | null)[];
  cards: (boolean | null)[];
  ack: number[];
  votesHistory: Proposal[];
  missions: Mission[];
  winner: Side | null;
  reason: string;
  lady: null | {
    holder: number;
    used: number[];
    reads: { reader: number; target: number; side: Side }[];
  };
}
function ok(a: unknown, e: string): asserts a {
  if (!a) throw Error(e);
}
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const side = (role: Role): Side => (EVIL.has(role) ? "evil" : "good");
function ids(s: ClassicState) {
  return range(s.players.length);
}
const required = (s: ClassicState) =>
  s.players.length >= 7 && s.mission === 4 ? 2 : 1;
const size = (s: ClassicState) =>
  CLASSIC_SIZES[s.players.length][s.mission - 1];
export function createClassicGame(
  names: string[],
  o: ClassicOptions = {},
  random: () => number = Math.random,
): ClassicState {
  let n = names.length;
  ok(Number.isInteger(n) && n >= 5 && n <= 10, "阿瓦隆需要 5–10 人");
  ok(
    names.every((n) => typeof n === "string" && n.trim()),
    "座位名字不能为空",
  );
  const bad = n <= 6 ? 2 : n === 10 ? 4 : 3;
  const evils: Role[] = [
    "assassin",
    ...(["morgana", "mordred", "oberon"] as const).filter((x) => !!o[x]),
  ];
  ok(evils.length <= bad, "邪恶角色超过本桌邪恶席位，请减少一个");
  while (evils.length < bad) evils.push("minion");
  const roles: Role[] = [
    "merlin",
    ...(o.percival ? ["percival" as const] : []),
    ...evils,
  ];
  while (roles.length < n) roles.push("servant");
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [roles[i], roles[j]] = [roles[j], roles[i]];
  }
  const leader = Math.floor(random() * n);
  const holder = (leader + n - 1) % n;
  return {
    mode: "avalon",
    players: names.map((name) => ({ name })),
    roles,
    phase: "team",
    leader,
    mission: 1,
    attempt: 1,
    team: [],
    votes: Array(n).fill(null),
    cards: Array(n).fill(null),
    ack: [],
    votesHistory: [],
    missions: [],
    winner: null,
    reason: "",
    lady: o.lady ? { holder, used: [holder], reads: [] } : null,
  };
}
export function applyClassicAction(
  prev: ClassicState,
  seat: number,
  a: ArthurAction,
): ClassicState {
  ok(
    Number.isInteger(seat) && seat >= 0 && seat < prev.players.length,
    "座位不存在",
  );
  const s = structuredClone(prev);
  const all = ids(s),
    n = all.length;
  const stepTeam = (advanceMission: boolean) => {
    s.leader = (s.leader + 1) % n;
    s.team = [];
    s.ack = [];
    s.votes = all.map(() => null);
    s.cards = all.map(() => null);
    if (advanceMission) {
      s.mission++;
      s.attempt = 1;
    } else {
      s.attempt++;
    }
    s.phase = "team";
  };
  const finish = (winner: Side, reason: string) => {
    s.phase = "finished";
    s.winner = winner;
    s.reason = reason;
  };
  if (a.type === "PROPOSE" && s.phase === "team") {
    ok(seat === s.leader, "只有队长能组队");
    ok(
      Array.isArray(a.team) &&
        a.team.length === size(s) &&
        new Set(a.team).size === size(s) &&
        a.team.every((i) => all.includes(i)),
      "请选足不重复的任务成员",
    );
    s.team = [...a.team].sort((x, y) => x - y);
    s.phase = "vote";
  } else if (a.type === "VOTE" && s.phase === "vote") {
    ok(
      typeof a.approve === "boolean" && s.votes[seat] === null,
      "已投票或选票无效",
    );
    s.votes[seat] = a.approve;
    if (s.votes.every((x) => x !== null)) {
      const ballots = s.votes as boolean[];
      s.votesHistory.push({
        mission: s.mission,
        attempt: s.attempt,
        leader: s.leader,
        team: [...s.team],
        ballots: [...ballots],
        approved: ballots.filter(Boolean).length > n / 2,
      });
      s.ack = [];
      s.phase = "voteResult";
    }
  } else if (a.type === "MISSION" && s.phase === "mission") {
    ok(
      s.team.includes(seat) && s.cards[seat] === null,
      "不是你的任务操作或已提交",
    );
    ok(
      typeof a.fail === "boolean" &&
        (!a.fail || side(s.roles[seat]) === "evil"),
      "忠臣只能使任务成功",
    );
    s.cards[seat] = a.fail;
    if (s.team.every((i) => s.cards[i] !== null)) {
      const fails = s.cards.filter((x) => x === true).length;
      s.missions.push({
        mission: s.mission,
        team: [...s.team],
        fails,
        required: required(s),
        success: fails < required(s),
      });
      s.cards = all.map(() => null);
      s.ack = [];
      s.phase = "missionResult";
    }
  } else if (
    a.type === "NEXT" &&
    (s.phase === "missionResult" || s.phase === "voteResult")
  ) {
    ok(!s.ack.includes(seat), "你已确认");
    s.ack.push(seat);
    if (s.ack.length === n) {
      s.ack = [];
      if (s.phase === "voteResult") {
        if (s.votesHistory.at(-1)!.approved) {
          s.phase = "mission";
          s.cards = all.map(() => null);
        } else if (s.attempt === 5) {
          finish("evil", "同一任务的五次组队均被否决");
        } else {
          stepTeam(false);
        }
      } else if (s.missions.filter((m) => !m.success).length === 3) {
        finish("evil", "三个任务失败");
      } else if (s.missions.filter((m) => m.success).length === 3) {
        s.phase = "assassinate";
      } else if (s.lady && [2, 3, 4].includes(s.mission)) {
        s.phase = "lady";
      } else stepTeam(true);
    }
  } else if (a.type === "ASSASSINATE" && s.phase === "assassinate") {
    ok(s.roles[seat] === "assassin", "只有刺客可以执行");
    ok(
      all.includes(a.target) &&
        a.target !== seat &&
        (!EVIL.has(s.roles[a.target]) || s.roles[a.target] === "oberon"),
      "请选择圆桌上的正义成员",
    );
    s.assassinationTarget = a.target;
    if (s.roles[a.target] === "merlin") finish("evil", "刺客指认了梅林");
    else finish("good", "刺客没有找到梅林");
  } else if (a.type === "INSPECT" && s.phase === "lady" && s.lady) {
    ok(
      seat === s.lady.holder &&
        all.includes(a.target) &&
        !s.lady.used.includes(a.target),
      "请选择尚未持有过令牌的人",
    );
    s.lady.reads.push({
      reader: seat,
      target: a.target,
      side: side(s.roles[a.target]),
    });
    s.lady.holder = a.target;
    s.lady.used.push(a.target);
    stepTeam(true);
  } else {
    throw Error("当前阶段不能执行这个操作");
  }
  return s;
}
export function viewClassic(s: ClassicState, me: number): ArthurView {
  const all = ids(s);
  ok(all.includes(me), "需要本人座位");
  const r = s.roles[me],
    knowledge: { seat: number; label: string }[] = [];
  s.roles.forEach((v, i) => {
    if (i === me) return;
    if (r === "merlin" && EVIL.has(v) && v !== "mordred")
      knowledge.push({ seat: i, label: "梅林看到的邪恶阵营" });
    else if (r === "percival" && (v === "merlin" || v === "morgana"))
      knowledge.push({ seat: i, label: "梅林候选" });
    else if (EVIL.has(r) && r !== "oberon" && EVIL.has(v) && v !== "oberon")
      knowledge.push({ seat: i, label: "邪恶同伴" });
  });
  s.lady?.reads
    .filter((q) => q.reader === me)
    .forEach((q) =>
      knowledge.push({
        seat: q.target,
        label: "湖中仙女查验：" + (q.side === "good" ? "正义" : "邪恶"),
      }),
    );
  let eligible: number[] = [],
    submitted: number[] = [];
  switch (s.phase) {
    case "team":
      eligible = me === s.leader ? all : [];
      break;
    case "vote":
      submitted = all.filter((i) => s.votes[i] !== null);
      eligible = all.filter((i) => !submitted.includes(i));
      break;
    case "mission":
      submitted = all.filter((i) => s.team.includes(i) && s.cards[i] !== null);
      eligible = s.team.filter((i) => s.cards[i] === null);
      break;
    case "voteResult":
    case "missionResult":
      submitted = [...s.ack].sort((a, b) => a - b);
      eligible = all.filter((i) => !submitted.includes(i));
      break;
    case "assassinate":
      if (r === "assassin")
        eligible = all.filter(
          (i) => i !== me && (!EVIL.has(s.roles[i]) || s.roles[i] === "oberon"),
        );
      break;
    case "lady":
      if (s.lady?.holder === me)
        eligible = all.filter((i) => !s.lady!.used.includes(i));
      break;
  }
  return structuredClone({
    mode: "avalon",
    phase: s.phase,
    me,
    players: s.players,
    leader: s.leader,
    mission: s.mission,
    attempt: s.attempt,
    size: size(s),
    failsRequired: required(s),
    team: s.team,
    submitted,
    votesHistory: s.votesHistory,
    missions: s.missions,
    private: {
      role: ROLE[r],
      side: side(r),
      knowledge,
      canFail: s.phase === "mission" && eligible.includes(me) && EVIL.has(r),
    },
    winner: s.winner,
    reason: s.reason,
    ...(s.phase === "finished" ? { roles: s.roles.map((x) => ROLE[x]) } : {}),
    ...(s.phase === "finished" && s.assassinationTarget != null ? { assassinationTarget: s.assassinationTarget } : {}),
    eligible,
    ...(s.lady ? { lady: { holder: s.lady.holder, used: s.lady.used } } : {}),
  });
}
