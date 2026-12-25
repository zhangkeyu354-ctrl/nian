/** 44 面钟：本体十章四十关，加幻影四关。时段按各盘自己的顺时针顺序写，第 0 个是 1 号时段。
 *  逐关数据照 docs/take-time/规则.md 里列的资料录入，不是凭印象写的。 */
export type Suit = "S" | "M";
export type Rule =
  /** 正好几张 */ | { k: "n"; n: number }
  /** 正好几张日、几张月 */ | { k: "mix"; s: number; m: number }
  /** 数值最靠近，可以并列 */ | { k: "near"; t: number }
  /** 不能有这些点数 */ | { k: "ban"; v: number[] }
  /** 打出的牌里最大、最小的那张 */ | { k: "ext"; hi: boolean; suit?: Suit }
  /** 全队第几张要放这里 */ | { k: "nth"; at: number[] | "last" }
  /** 数值范围，含两头 */ | { k: "sum"; lo: number; hi: number }
  /** 放这里就补一张 */ | { k: "draw" }
  /** 放这里表盘转一格 */ | { k: "spin"; d: 1 | -1 }
  /** 现在不能放 */ | { k: "no" }
  /** 沙影雀走几格 */ | { k: "bird"; d: number };
export interface Clock {
  id: string; ch: string; no: number;
  /** 印在盘上的指针指着 1 号时段；false 是活动指针，大家自己定 */
  printed: boolean;
  /** 活动指针开始时摆在哪，讨论时随便改 */
  hint?: number;
  rules: Rule[][];
  /** 没有 24 的上限 */ uncapped?: boolean;
  /** 全程不能明放 */ dark?: boolean;
  /** 出牌顺序受限 */ pick?: "high" | "low" | "left";
  /** 每个时段正好两张 */ two?: boolean;
  /** 时段的数值是两张牌的差 */ diff?: boolean;
  /** 这两个时段至少差多少 */ gap?: [number, number, number];
  /** 相邻时段至少差多少 */ step?: number;
  /** 这两个时段要相等 */ same?: [number, number][];
  /** 最大最小差多少以内 */ spread?: number;
  /** 第二根指针：每个时段先放的那张也要从这里起不变小 */ second?: number;
  /** 两头的秒针，指着的时段不能放，每放一张往前走一格 */ block?: number;
  /** 沙影雀从哪出发；never 不能越过指针，last 要最后一张时越过 */ bird?: { at: number; cross: "never" | "last" };
}
const n = (n: number): Rule => ({ k: "n", n }), mix = (s: number, m: number): Rule => ({ k: "mix", s, m }), near = (t: number): Rule => ({ k: "near", t }), ban = (...v: number[]): Rule => ({ k: "ban", v });
const max = (suit?: Suit): Rule => ({ k: "ext", hi: true, suit }), min = (suit?: Suit): Rule => ({ k: "ext", hi: false, suit }), nth = (...at: number[]): Rule => ({ k: "nth", at }), sum = (lo: number, hi: number): Rule => ({ k: "sum", lo, hi });
const last: Rule = { k: "nth", at: "last" }, draw: Rule = { k: "draw" }, no: Rule = { k: "no" }, cw: Rule = { k: "spin", d: 1 }, ccw: Rule = { k: "spin", d: -1 }, bird = (d: number): Rule[] => d ? [{ k: "bird", d }] : [];
/** _ 是没有印东西的时段 */
const _: Rule[] = [];
const ban3 = [ban(1, 2, 3)], ban9 = [ban(7, 8, 9)];

const TABLE: Record<string, Omit<Clock, "id" | "ch" | "no">[]> = {
  "1": [
    { printed: true, uncapped: true, rules: [[mix(1, 0)], _, _, _, _, [n(3)]] },
    { printed: true, uncapped: true, rules: [_, _, [sum(8, 12)], [n(3)], _, _] },
    { printed: true, uncapped: true, rules: [_, [nth(2)], [nth(1)], _, _, [sum(20, 30)]] },
    { printed: true, rules: [[near(6)], _, _, [mix(1, 1)], _, _] },
  ],
  "2": [
    { printed: true, rules: [ban3, ban3, ban3, _, _, _] },
    { printed: true, rules: [_, _, ban9, ban9, _, _] },
    { printed: true, rules: [ban3, _, [ban(4, 5, 6)], ban9, _, [ban(10, 11, 12)]] },
    { printed: true, dark: true, rules: [_, _, _, _, _, _] },
  ],
  "3": [
    { printed: false, rules: [[max()], _, [near(20)], _, _, _] },
    { printed: false, rules: [[min()], [last], _, [min()], _, _] },
    { printed: false, rules: [[min()], [nth(1, 2)], _, _, [max()], _] },
    { printed: false, rules: [[max("M")], _, [n(2)], [nth(6)], [min("S")], _] },
  ],
  "4": [
    { printed: false, pick: "high", rules: [[nth(1)], _, _, [n(1)], _, _] },
    { printed: false, pick: "low", rules: [[nth(1)], [max()], _, _, _, _] },
    { printed: false, pick: "left", rules: [ban3, _, ban3, _, ban3, _] },
    { printed: false, pick: "left", rules: [[near(12)], [min()], [max()], _, _, _] },
  ],
  "5": [
    { printed: false, two: true, rules: [_, _, _, _, _, _] },
    { printed: false, two: true, rules: [[near(15)], _, [min()], _, _, _] },
    { printed: false, two: true, rules: [[min()], [max()], _, _, _, _] },
    { printed: false, two: true, rules: [[nth(3)], [mix(1, 1)], [mix(1, 1)], [nth(2)], _, _] },
  ],
  "6": [
    { printed: false, two: true, diff: true, rules: [[max()], _, _, _, _, _] },
    { printed: false, two: true, diff: true, rules: [ban3, [mix(1, 1)], _, _, _, _] },
    { printed: false, two: true, diff: true, rules: [[near(12)], _, _, [nth(2, 3)], _, _] },
    { printed: false, two: true, diff: true, rules: [[min("S")], [near(24)], _, [max("M")], _, _] },
  ],
  "7": [
    { printed: false, rules: [[draw], _, ban9, ban9, _, _] },
    { printed: false, rules: [[draw], [last], _, [draw], _, _] },
    { printed: false, rules: [[min("S"), max("M")], [draw], [mix(2, 2)], _, _, _] },
    { printed: false, rules: [[draw], _, [draw], _, [draw], _] },
  ],
  "8": [
    { printed: false, rules: [[cw], _, [no], _, [sum(16, 20)], _] },
    { printed: false, rules: [[no], [cw], [no], [no], [cw], _] },
    { printed: false, rules: [[n(1)], [cw], [cw], [cw], [n(2)], _] },
    { printed: true, rules: [[cw], [cw], _, _, [ccw], [ccw]] },
  ],
  "9": [
    { printed: false, gap: [0, 1, 6], rules: [_, [max()], _, _, _, _] },
    { printed: false, step: 2, rules: [_, _, _, _, _, _] },
    { printed: false, same: [[0, 1], [3, 4]], rules: [[min()], _, _, [min()], _, _] },
    { printed: false, spread: 4, rules: [_, _, _, _, _, _] },
  ],
  "10": [
    { printed: true, second: 5, rules: [_, _, _, _, _, _] },
    { printed: true, second: 4, rules: [_, [n(2)], _, _, _, _] },
    { printed: true, second: 2, rules: [_, [nth(1)], _, [last], _, _] },
    { printed: true, second: 1, block: 2, rules: [_, _, _, _, _, _] },
  ],
  M: [
    { printed: true, bird: { at: 0, cross: "never" }, rules: [1, 1, 0, 1, 0, 0].map(bird) },
    { printed: true, bird: { at: 3, cross: "never" }, rules: [0, 0, 1, 0, -5, 0].map(bird) },
    { printed: true, bird: { at: 5, cross: "never" }, rules: [-2, 0, -2, 0, -2, 0].map(bird) },
    { printed: true, bird: { at: 2, cross: "last" }, rules: [-1, -2, -3, 3, 2, 1].map(bird) },
  ],
};
/** 活动指针开始时先摆在最好数的位置（按参考目标算的），不写就是 1 号时段；讨论时随便改 */
const HINT: Record<string, number> = { "3-1": 3, "3-3": 5, "3-4": 2, "4-1": 1, "4-2": 2, "4-3": 1, "4-4": 3, "5-1": 1, "5-2": 1, "5-3": 4, "6-1": 1, "7-3": 3, "8-2": 2, "9-1": 3 };
/** 苏醒、限制、幻影是官方中文章名，其余按玩法起的名 */
export const CHAPTERS: { id: string; roman: string; name: string; text: string }[] = [
  { id: "1", roman: "I", name: "苏醒", text: "先学会一起数数：六个时段从指针开始，一个不比一个小。" },
  { id: "2", roman: "II", name: "限制", text: "有的时段不收某些点数。" },
  { id: "3", roman: "III", name: "指针", text: "指针可以自己摆。还要猜谁手里有最大、最小的牌。" },
  { id: "4", roman: "IV", name: "顺序", text: "轮到你时，出哪张牌由不得你。" },
  { id: "5", roman: "V", name: "成对", text: "每个时段正好两张。" },
  { id: "6", roman: "VI", name: "落差", text: "不看两张牌加起来多少，看它们差多少。" },
  { id: "7", roman: "VII", name: "补牌", text: "有的时段会让你再摸一张。" },
  { id: "8", roman: "VIII", name: "转盘", text: "表盘会转，桌上的牌不动。" },
  { id: "9", roman: "IX", name: "间隔", text: "时段和时段之间，要拉开或者贴紧。" },
  { id: "10", roman: "X", name: "双针", text: "两根指针，两遍都要过。" },
  { id: "M", roman: "幻", name: "幻影", text: "扩展。放牌会赶着沙影雀走，别让它越过指针。" },
];
export const CLOCKS: Clock[] = CHAPTERS.flatMap(c => TABLE[c.id].map((x, i) => ({ id: `${c.id}-${i + 1}`, ch: c.id, no: i + 1, ...(HINT[`${c.id}-${i + 1}`] ? { hint: HINT[`${c.id}-${i + 1}`] } : {}), ...x })));
export const CLOCK: Record<string, Clock> = Object.fromEntries(CLOCKS.map(c => [c.id, c]));
export const BASE = CLOCKS.filter(c => c.ch !== "M").map(c => c.id), MIRAGE = CLOCKS.filter(c => c.ch === "M").map(c => c.id);

/** 重生标记：前六枚在本体的重生信封里，最后一枚是幻影带的 */
export type TokenId = "span" | "blind" | "sun" | "pass" | "axis" | "wrap" | "bird";
export const TOKENS: Record<TokenId, { name: string; text: string; no: string[] }> = {
  span: { name: "收拢", text: "六个时段的数值，最大和最小不能差过 12。", no: [] },
  blind: { name: "闭眼", text: "全队能明放的牌少 2 张。", no: [] },
  sun: { name: "先日", text: "手里还有日牌，就得先出日牌。", no: ["4"] },
  pass: { name: "托付", text: "轮到你时挑一张牌、定好明暗，交给左手边的人，由对方决定放哪。", no: [] },
  axis: { name: "封轴", text: "讨论时定一对相对的时段不能放。每放一张，封住的位置顺时针走一格。", no: ["8", "10-4"] },
  wrap: { name: "归零", text: "一个时段有两张以上时，里面的 10、11、12 当 0、1、2 算。", no: [] },
  bird: { name: "昼夜", text: "放到沙影雀那里，它顺时针走 2 格，昼夜跟着换。夜里不能明放。它要在最后一张牌时越过指针，早了不行。", no: ["8", "M"] },
};
export const TOKEN_IDS = Object.keys(TOKENS) as TokenId[];
export const tokenFits = (t: TokenId, clock: Clock) => !TOKENS[t].no.some(x => x === clock.ch || x === clock.id) && (t !== "axis" || clock.block === undefined) && !(clock.bird && t === "bird");
