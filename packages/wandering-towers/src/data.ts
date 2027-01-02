/** 巫师飞塔：牌、法术、人数表和开局选项。数字出处见 docs/wandering-towers/规则.md。 */
export const MIN = 1, MAX = 6, HAND = 3, CAP = 6;
/** 每型牌：塔走几步、人走几步（0 是不能动它，"d" 是掷骰）、最多掷几次、几张、有没有字页（惊动女巫） */
type Num = number | "d";
export interface CardType { t: Num; w: Num; rolls: number; copies: number; page: boolean }
const T = (t: Num, w: Num, rolls: number, copies: number, page: boolean): CardType => ({ t, w, rolls, copies, page });
export const TYPES: CardType[] = [
  ...[1, 2, 3, 4, 5].map(n => T(0, n, 0, 4, true)), ...[1, 2, 3, 4, 5].map(n => T(n, 0, 0, 4, true)), ...[1, 2, 3, 4].map(n => T(n, n, 0, 3, false)),
  T(5, 1, 0, 6, false), T(4, 2, 0, 6, false), T(2, 4, 0, 6, false), T(1, 5, 0, 6, false), T("d", "d", 1, 6, false), T("d", 0, 2, 3, true), T(0, "d", 2, 3, true), T("d", 0, 3, 1, true), T(0, "d", 3, 1, true),
];
/** 第几张是什么型。牌号 0 到 89 */
export const CARDS: number[] = TYPES.flatMap((t, i) => Array.from({ length: t.copies }, () => i));
export const typeOf = (card: number) => TYPES[CARDS[card]];
export const isDice = (card: number) => typeOf(card).rolls > 0;
export const WIZ = [12, 12, 5, 4, 4, 3, 3], POT = [6, 6, 6, 5, 5, 4, 4], FILL = [3, 3, 3, 2, 2, 2, 1, 1, 1];
export const SHIELD_GROUND = [0, 4, 8, 12];
/** 0 到 8 是开局九座，双数号塔顶有乌鸦盾；9 是魔法塔 */
export const shieldTower = (t: number) => t < 9 && t % 2 === 0;
export const MAGIC = 9;

export type Pack = "base" | "mini" | "tower" | "promo" | "pl2";
/** when：act 是自己动手就能用；mod 是贴在一次移动上用 */
export interface Spell { name: string; cost: number; pack: Pack; need?: "water" | "web" | "hag" | "raven" | "magic"; mod?: true; rival?: true; text: string }
export const SPELLS = {
  stepWizard: { name: "巫师前进", cost: 2, pack: "base", text: "随便哪个看得见的巫师，往前走 1 步" },
  stepTower: { name: "高塔前进", cost: 1, pack: "base", text: "随便哪座塔，往前走 2 步" },
  swapTops: { name: "交换塔", cost: 2, pack: "base", text: "两格最上面的那层塔对换，站在上面的一起走" },
  backWizard: { name: "巫师逆风", cost: 2, pack: "base", text: "随便哪个看得见的巫师，往回走 1 步" },
  backTower: { name: "高塔逆风", cost: 1, pack: "base", text: "随便哪座塔，往回走 2 步" },
  moveKeep: { name: "推动城堡", cost: 2, pack: "base", text: "选个方向，城堡挪到第一处没站人的地方，不用有乌鸦盾" },
  carry: { name: "顺风背人", cost: 2, pack: "base", mod: true, text: "自己的巫师和正要走的巫师站在同一层，就跟着一起走，也能一起进城" },
  rescue: { name: "解救巫师", cost: 1, pack: "base", text: "猜一层塔，底下压着自己的巫师就放到最上面；猜错药水照样用掉" },
  control: { name: "巫师操纵", cost: 3, pack: "tower", text: "随便哪个看得见的巫师，往前走 1 到 3 步" },
  sprintWizard: { name: "巫师冲刺", cost: 2, pack: "tower", text: "随便哪个看得见的巫师，往前走 6 步" },
  sprintTower: { name: "高塔冲刺", cost: 2, pack: "tower", text: "随便哪座塔，往前走 6 步" },
  drinkMore: { name: "泉水充沛", cost: 1, pack: "tower", need: "water", text: "自己的巫师刚停在喷泉上，再多装满 1 瓶" },
  precise: { name: "精准着陆", cost: 2, pack: "tower", need: "web", mod: true, text: "撞上蛛网时，改成再走 1、2 或 3 步" },
  lureHag: { name: "女巫操纵", cost: 2, pack: "tower", need: "hag", text: "把看得见的女巫挪到别的一格，马上算她的效果" },
  callRaven: { name: "渡鸦招来", cost: 1, pack: "tower", need: "raven", text: "渡鸦飞到有自己巫师的一格，那格每种颜色各得 1 根羽毛" },
  fly: { name: "飞向魔塔", cost: 2, pack: "tower", need: "magic", text: "自己一个看得见的巫师直接飞上魔法塔，再免费施一个法术，每回合一次" },
  reuse: { name: "取回一张", cost: 1, pack: "mini", text: "把弃牌堆最上面那张拿回手里" },
  trade: { name: "移动交换", cost: 2, pack: "mini", mod: true, text: "这张牌塔和人的步数对调；只能走塔的改走人，只能走人的改走塔" },
  lock: { name: "封闭城堡", cost: 3, pack: "mini", text: "到自己下回合开始前，谁也进不了城" },
  draw: { name: "抽两张", cost: 1, pack: "mini", text: "从牌堆抽 2 张，手牌能超过 3 张" },
  refill: { name: "装满一瓶", cost: 2, pack: "mini", text: "用掉 2 瓶，把自己 1 个空瓶装满" },
  dice: { name: "额外投骰", cost: 1, pack: "mini", mod: true, text: "数字牌改用骰子的点数；骰子牌多掷一次。掷了就得用新点数" },
  skip: { name: "让人跳过", cost: 1, pack: "promo", rival: true, text: "选一个人，轮到时直接跳过" },
  flipWeb: { name: "翻转蛛网", cost: 1, pack: "promo", need: "web", text: "把一张蛛网翻面。黑网会把撞上来的往回弹 1 格" },
  expel: { name: "驱逐出堡", cost: 3, pack: "pl2", text: "请城里一个巫师出来，站到城堡前一格。不能请走那人在城里的最后一个" },
  double: { name: "双倍速度", cost: 2, pack: "pl2", mod: true, text: "这次巫师走的步数乘 2" },
  both: { name: "塔人同走", cost: 2, pack: "pl2", mod: true, text: "塔和人二选一的牌，两样都走，先后自己定" },
  spill: { name: "打碎药水", cost: 1, pack: "pl2", rival: true, text: "让别人 1 瓶满的药水没得用。那瓶仍算装满过" },
  swapHands: { name: "交换手牌", cost: 1, pack: "pl2", rival: true, text: "和另一个人把整手牌对换" },
} as const satisfies Record<string, Spell>;
export type SpellId = keyof typeof SPELLS;
export const SPELL_IDS = Object.keys(SPELLS) as SpellId[];
export const spell = (id: SpellId): Spell => SPELLS[id];
export const PACKS: [Pack, string][] = [["base", "基础 8 个"], ["tower", "奇妙魔塔 8 个"], ["mini", "迷你包 6 个"], ["promo", "赠品 2 个"], ["pl2", "波兰第二包 5 个"]];

export type Mode = "race" | "team" | "solo" | "coop";
export interface Opts {
  mode: Mode;
  /** first：入门两个；random：随机几个；pick：自己挑 */
  spells: "first" | "random" | "pick"; count: number; packs: Pack[]; picked: SpellId[];
  /** normal：自己回合用一次；master：大师玩法，别人动的时候也能插手 */
  cast: "normal" | "master";
  water: "none" | "fountain" | "mixed" | "webs"; hag: boolean; raven: boolean; magic: boolean;
  /** 单人、合作带不带药水 */
  potions: boolean; coopHand: "open" | "own";
  // 说明书写法不同、或没写清的地方
  fold: boolean; enter: "any" | "own"; bothDice: "one" | "two"; duoKeep: "once" | "each"; stuck: "score" | "none"; teamEnd: "now" | "round"; bothStop: boolean; first: "random" | "host"; memo: boolean;
}
export const BASE: Opts = { mode: "race", spells: "first", count: 3, packs: ["base"], picked: [], cast: "normal", water: "none", hag: false, raven: false, magic: false, potions: true, coopHand: "open", fold: true, enter: "any", bothDice: "one", duoKeep: "once", stuck: "score", teamEnd: "now", bothStop: false, first: "random", memo: false };
const ONE: { [K in keyof Opts]?: readonly unknown[] } = { mode: ["race", "team", "solo", "coop"], spells: ["first", "random", "pick"], count: [3, 4, 5, 6, 8], cast: ["normal", "master"], water: ["none", "fountain", "mixed", "webs"], coopHand: ["open", "own"], enter: ["any", "own"], bothDice: ["one", "two"], duoKeep: ["once", "each"], stuck: ["score", "none"], teamEnd: ["now", "round"], first: ["random", "host"] };
/** 只收认得的选项，别的都不理。 */
export function cleanOpts(raw: unknown, old: Opts): Opts {
  const out: Record<string, unknown> = { ...old }, r = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  for (const k of Object.keys(BASE) as (keyof Opts)[]) {
    const v = r[k]; if (v === undefined) continue;
    if (k === "packs") { if (Array.isArray(v)) { const l = PACKS.map(p => p[0]).filter(p => v.includes(p)); out.packs = l.length ? l : ["base"]; } }
    else if (k === "picked") { if (Array.isArray(v)) out.picked = SPELL_IDS.filter(x => v.includes(x)).slice(0, 8); }
    else if (ONE[k] ? ONE[k]!.includes(v) : typeof v === "boolean") out[k] = v;
  }
  return out as unknown as Opts;
}
/** 人数对不上的玩法自动换成能玩的：1 个人只能单人，组队要 4 或 6 个人。 */
export const modeFor = (o: Opts, n: number): Mode => n === 1 ? "solo" : o.mode === "solo" ? "race" : o.mode === "team" && n !== 4 && n !== 6 ? "race" : o.mode;
export const alone = (m: Mode) => m === "solo" || m === "coop";
/** 这桌能用哪些法术 */
export function usable(o: Opts, m: Mode): SpellId[] {
  const has = { water: o.water === "fountain" || o.water === "mixed", web: o.water === "mixed" || o.water === "webs", hag: o.hag, raven: o.raven, magic: o.magic };
  // 单人、合作的规则书只说从基础法术里选，也没有对手可以捉弄
  return SPELL_IDS.filter(id => { const s = spell(id); return alone(m) ? s.pack === "base" : !s.need || has[s.need]; });
}
export const RATING = [[19, "飞塔宗师"], [23, "大魔法师"], [27, "高塔驯兽师"], [30, "老练的巫师"], [35, "见习巫师"], [40, "扫帚学徒"], [45, "迷路的旅人"], [99, "塔底常客"]] as const;
