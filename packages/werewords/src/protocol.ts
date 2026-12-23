/** 狼人真言（Werewords）公开协议。规则出处与裁定见 docs/werewords/规则.md。 */
export const WE_MIN = 2, WE_MAX = 20;
/** 双人局里没发出去、扣在桌上的那张牌 */
export const WE_TABLE = "@table";
export const WE_ROLES = ["villager", "werewolf", "seer", "fortune", "minion", "beholder", "apprentice", "mason", "thing", "doppel", "jester", "elder", "mutant", "whisperer"] as const;
export type WeRole = (typeof WE_ROLES)[number];
export const WE_ROLE_NAMES: Record<WeRole, string> = {
  villager: "村民", werewolf: "狼人", seer: "先知", fortune: "算命师", minion: "爪牙", beholder: "魔眼", apprentice: "学徒", mason: "石匠", thing: "夜行怪", doppel: "分身怪",
  jester: "小丑", elder: "长老", mutant: "变异者", whisperer: "低语者",
};
export const WE_ROLE_TEXT: Record<WeRole, string> = {
  villager: "不知道词。多提问，把词猜出来。",
  werewolf: "知道词，也认得其他狼人。把大家带偏，别让人看出来。",
  seer: "知道词。悄悄引导大家，别被狼人认出来。",
  fortune: "只知道词里每个字的拼音首字母。猜中后，狼人也会来找你。",
  minion: "认得狼人，但不知道词。帮狼人打掩护，被投出去就输。",
  beholder: "知道谁是先知、算命师和学徒，但不知道词。替他们打掩护。",
  apprentice: "村长的暗身份是先知或算命师时，由你接替：看到同样的线索，狼人也改为找你。",
  mason: "两名石匠互相认识，都是好人。",
  thing: "夜里拍一下左边或右边的人，让他知道你是好人。",
  doppel: "夜里偷看一个人的牌，变成和他一样的身份，跟着那边算输赢。",
  jester: "不知道词，自己一边。没人猜中时被投出去，就你一个人赢。",
  elder: "知道词，全村都知道你是长老。你说的话大家信得过。",
  mutant: "不知道词。没猜中时你是好人；词一猜中，你就变成狼人。",
  whisperer: "知道词，但只能问一次。多问、问到「很接近」或自己猜中，你个人就输。",
};
/** 民间网站 Somewherewords 加的身份，不是官方的 */
export const WE_FAN = ["jester", "elder", "mutant", "whisperer"] as const;
export type WeTeam = "village" | "wolves" | "jester";
export const WE_DAY_CHOICES = [120, 180, 240, 300, 420] as const;
export const WE_LEVELS = ["入门", "普通", "困难", "挑战"] as const;
export type WeSettings = {
  level: 0 | 1 | 2 | 3;
  day: number;
  /** draw：村长跟身份牌一起抽；rotate：轮流当 */
  mayor: "draw" | "rotate";
  seer: boolean; fortune: boolean; minion: boolean; beholder: boolean; apprentice: boolean; mason: boolean; thing: boolean; doppel: boolean;
  jester: boolean; elder: boolean; mutant: boolean; whisperer: boolean;
  /** 双人局用哪套规则：en 三张牌互相找；de 一人出题、一人猜 */
  duo: "en" | "de";
  /** 极速局：时间减半，狼人挑一个字公开 */
  speed: boolean;
  /** 只用房主自己写的词 */
  custom: boolean;
};
export const WE_DEFAULTS: WeSettings = { level: 1, day: 240, mayor: "draw", seer: true, fortune: false, minion: false, beholder: false, apprentice: false, mason: false, thing: false, doppel: false, jester: false, elder: false, mutant: false, whisperer: false, duo: "en", speed: false, custom: false };
export const WE_CUSTOM_MIN = 5, WE_CUSTOM_MAX = 300, WE_WORD_LEN = 12;
/** 白天有多长（毫秒） */
export const dayMs = (s: WeSettings) => s.day * (s.speed ? 500 : 1000);
/** 极速局只用这么多字以上的词，不然公开一个字就等于报答案 */
export const WE_SPEED_LEN = 3;
export type WePhase = "lobby" | "word" | "night" | "day" | "hunt" | "vote" | "finished";
export type WeToken = "yes" | "no" | "maybe" | "close" | "correct";
export const WE_TOKEN_NAMES: Record<WeToken, string> = { yes: "是", no: "不是", maybe: "可能", close: "很接近", correct: "猜中了" };
/** 一条提问（text 为空表示口头提问，还没人补记）或一句闲聊。noted：口头提问的内容是谁补记的 */
export type WeLine = { n: number; kind: "ask" | "say"; by: string; text: string; answer: WeToken | null; changed?: boolean; noted?: string };
/** 口头提问的内容，这个人现在能不能补记：空着的谁都能记，记好的只有提问人和记的人能改 */
export const canNote = (l: WeLine, id: string | null) => l.kind === "ask" && !!l.answer && (!l.text || (!!l.noted && (id === l.by || id === l.noted)));
export type WeStock = { yesno: number; maybe: number; close: number; far: number };
export type WeAction =
  | { type: "SETTINGS"; settings: WeSettings }
  | { type: "CUSTOM"; words: string }
  | { type: "START" } | { type: "RESTART" } | { type: "ABORT" }
  | { type: "KICK"; target: string }
  | ({ match: number } & (
    | { type: "PICK_WORD"; index: number }
    | { type: "TAP"; side: "left" | "right" }
    | { type: "COPY"; target: string }
    | { type: "CLUE"; index: number }
    | { type: "READY" }
    | { type: "ASK"; text: string } | { type: "UNASK" } | { type: "SAY"; text: string }
    | { type: "ANSWER"; line: number; token: WeToken }
    | { type: "ANSWER_VOICE"; player: string; token: WeToken }
    | { type: "NOTE"; line: number; text: string }
    | { type: "FAR" }
    | { type: "HUNT"; target: string }
    | { type: "VOTE"; target: string }
    | { type: "LATE_CORRECT"; player: string }));
export const WE_EVENTS = { create: "we:create", join: "we:join", claim: "we:claim", act: "we:act", update: "we:update" } as const;

/** 只发给本人的夜间信息 */
export type WeSecret = {
  role: WeRole;
  word: string | null;
  /** 每个字的拼音首字母 */
  hint: string[] | null;
  wolves: string[] | null;
  known: { id: string; role: WeRole }[] | null;
  masons: string[] | null;
  /** 和分身怪互相认得的爪牙 / 魔眼 */
  pals: string[] | null;
  /** 分身怪偷看了谁、变成了什么 */
  copied: { id: string; role: WeRole } | null;
  /** 有分身怪时，同伴名单要等天黑后才定 */
  pending: boolean;
  /** 极速局：狼人还要挑一个字公开 */
  mustClue: boolean;
  tappedBy: { id: string; side: "left" | "right" }[];
  tapped: string | null;
  neighbours: { left: string; right: string } | null;
  /** 学徒：接替了哪个身份；没接替为 null */
  inherits: "seer" | "fortune" | null;
};
export type WeOutcome = {
  winner: WeTeam | null;
  /** 这局赢的人；双人局按个人算 */
  winners: string[];
  /** 双人局桌上那张牌 */
  extra: WeRole | null;
  reason: "found" | "hidden" | "caught" | "wrong" | "circle" | "novote" | "abort" | "free" | "duel" | "slip" | "judge" | "jester";
  word: string;
  /** role 是最后按哪个身份算；doppel 表示他原本是分身怪 */
  roles: { id: string; role: WeRole; doppel?: true; mutant?: true; broke?: true }[];
  targets: string[];
  picks: { by: string; target: string }[];
  counts: { id: string; votes: number }[];
  shown: string[];
};
export type WeSnapshot = {
  code: string; version: number; serverNow: number; mySeat: string | null;
  players: { id: string; name: string; online: boolean; host: boolean }[];
  settings: WeSettings; customCount: number; customWords: string[] | null;
  phase: WePhase; match: number; deadline: number | null;
  /** 本局人员，按座位顺序 */
  seats: string[]; mayor: string | null;
  deck: WeRole[];
  candidates: string[] | null; wordPicked: boolean;
  secret: WeSecret | null; myTurnDone: boolean;
  ready: string[];
  /** 极速局公开的字：没公开的位置是 null */
  mask: (string | null)[] | null;
  lines: WeLine[]; stock: WeStock; farUsed: boolean;
  /** 猜中或时间到以后才公开 */
  word: string | null; guesser: string | null; endedBy: "correct" | "tokens" | "time" | null;
  /** 全村都认得的长老 */
  elders: string[];
  wolves: string[]; huntDone: string[]; voted: string[]; myPick: string | null; lateUntil: number | null;
  outcome: WeOutcome | null;
};
